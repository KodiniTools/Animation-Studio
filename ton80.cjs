'use strict';
/**
 * Kodini Animation Studio · Etappe 8.0 · Musikdateien für den Szeneneditor
 *
 * Der Server hält die Musik als Datei: WAV 48 kHz Stereo unter StudioDaten/Ton,
 * daneben eine kleine JSON-Datei mit Name, Dauer und den Spitzenwerten der Wellenform.
 * Die Oberfläche lädt nur hoch, zeigt an und spielt ab.
 *
 *   POST /ton80/import            Rumpf = Musikdatei, Kopf x-name = Dateiname (URI-kodiert)
 *                                 → { ton, name, dauer }
 *   GET  /ton80/info/<ton>        → { ton, name, dauer, rate, spitzen, takt }
 *                                 takt (Etappe 8.1) = { bpm, periode, phase, schlaege: [[t, stärke], …] }
 *   GET  /ton80/datei/<ton>       WAV zur Wiedergabe, mit Range
 *
 * Gleicher Inhalt ergibt denselben Dateinamen: ein Stück liegt nur einmal auf der Platte.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { Transform } = require('node:stream');
const T = require('./ton80.js');
const A = require('./audio7.js');

const ordner = () => path.join(process.env.KODINI_DATEN || path.join(__dirname, 'StudioDaten'), 'Ton');
const lokal = (name) => path.join(ordner(), name);
const FORMATE = 'wav,mp3,flac,ogg,mov,aac,matroska,webm';

function ffmpeg(args) {
  return new Promise((ok, bad) => {
    const kind = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let log = '';
    kind.stderr.on('data', (b) => { log = (log + b).slice(-400); });
    kind.once('error', () => bad(Object.assign(Error('FFmpeg konnte nicht gestartet werden. Bitte Systemcheck öffnen.'), { status: 500 })));
    kind.once('close', (code) => (code === 0 ? ok() : bad(Object.assign(Error('Die Datei enthält keinen lesbaren Ton.'), { status: 422, log }))));
  });
}

/** Liest eine WAV-Datei (PCM 16 Bit) in Stücken und rechnet Dauer und Spitzenwerte. */
async function vermessen(datei) {
  const fd = await fs.promises.open(datei, 'r');
  try {
    const kopf = Buffer.alloc(4096);
    const { bytesRead } = await fd.read(kopf, 0, 4096, 0);
    if (bytesRead < 44 || kopf.toString('latin1', 0, 4) !== 'RIFF' || kopf.toString('latin1', 8, 12) !== 'WAVE') throw Error('Keine WAV-Datei.');
    let pos = 12, kanaele = 2, rate = T.SAMPLE_RATE, daten = -1, laenge = 0;
    while (pos + 8 <= bytesRead) {
      const id = kopf.toString('latin1', pos, pos + 4), n = kopf.readUInt32LE(pos + 4);
      if (id === 'fmt ') { kanaele = kopf.readUInt16LE(pos + 10); rate = kopf.readUInt32LE(pos + 12); if (kopf.readUInt16LE(pos + 22) !== 16) throw Error('WAV nicht in 16 Bit.'); }
      if (id === 'data') { daten = pos + 8; laenge = n; break; }
      pos += 8 + n + (n & 1);
    }
    if (daten < 0 || !(kanaele >= 1 && kanaele <= 2)) throw Error('WAV ohne Daten.');
    const groesse = (await fd.stat()).size;
    // FFmpeg trägt bei Ausgabe in eine Datei die echte Länge ein; zur Sicherheit an der Dateigrösse begrenzen.
    laenge = Math.min(laenge, groesse - daten);
    const rahmen = 2 * kanaele, lauf = T.spitzenStart(kanaele, rate);
    const stueck = Buffer.alloc(rahmen * 65536);
    let gelesen = 0;
    while (gelesen < laenge) {
      const want = Math.min(stueck.length, laenge - gelesen);
      const r = await fd.read(stueck, 0, want, daten + gelesen);
      if (!r.bytesRead) break;
      const ganz = r.bytesRead - (r.bytesRead % rahmen);
      T.spitzenWeiter(new Int16Array(stueck.buffer, stueck.byteOffset, ganz / 2), lauf);
      gelesen += r.bytesRead;
    }
    return { dauer: laenge / rahmen / rate, spitzen: T.spitzenEnde(lauf), kanaele };
  } finally { await fd.close(); }
}

/**
 * Etappe 8.1 · Takterkennung: liest die WAV-Datei als Mono, lässt audio7.js Anschläge und Tempo rechnen
 * (dieselbe Analyse wie im Visualizer) und legt ein gleichmässiges Raster dazu. Gerechnet wird in Portionen,
 * damit der Server währenddessen antwortet.
 * @returns {Promise<{bpm:number, periode:number, phase:number, schlaege:Array<[number,number]>}>}
 */
async function taktMessen(datei) {
  const fd = await fs.promises.open(datei, 'r');
  let mono, rate = T.SAMPLE_RATE;
  try {
    const kopf = Buffer.alloc(4096);
    const { bytesRead } = await fd.read(kopf, 0, 4096, 0);
    if (bytesRead < 44 || kopf.toString('latin1', 0, 4) !== 'RIFF') throw Error('Keine WAV-Datei.');
    let pos = 12, kanaele = 2, daten = -1, laenge = 0;
    while (pos + 8 <= bytesRead) {
      const id = kopf.toString('latin1', pos, pos + 4), n = kopf.readUInt32LE(pos + 4);
      if (id === 'fmt ') { kanaele = kopf.readUInt16LE(pos + 10); rate = kopf.readUInt32LE(pos + 12); }
      if (id === 'data') { daten = pos + 8; laenge = n; break; }
      pos += 8 + n + (n & 1);
    }
    if (daten < 0 || !(kanaele >= 1 && kanaele <= 2)) throw Error('WAV ohne Daten.');
    laenge = Math.min(laenge, (await fd.stat()).size - daten);
    const rahmen = 2 * kanaele, stueck = Buffer.alloc(rahmen * 65536);
    mono = new Float32Array(Math.floor(laenge / rahmen));
    let gelesen = 0, i = 0;
    while (gelesen < laenge) {
      const r = await fd.read(stueck, 0, Math.min(stueck.length, laenge - gelesen), daten + gelesen);
      if (!r.bytesRead) break;
      const pcm = new Int16Array(stueck.buffer, stueck.byteOffset, (r.bytesRead - (r.bytesRead % rahmen)) / 2);
      if (kanaele === 2) for (let j = 0; j + 1 < pcm.length && i < mono.length; j += 2) mono[i++] = (pcm[j] + pcm[j + 1]) / 65536;
      else for (let j = 0; j < pcm.length && i < mono.length; j++) mono[i++] = pcm[j] / 32768;
      gelesen += r.bytesRead;
    }
  } finally { await fd.close(); }
  const z = A.analyseStart(mono, rate);
  while (!A.analyseSchritt(z, 600)) await new Promise((weiter) => setImmediate(weiter));
  const spur = A.analyseEnde(z);
  const schlaege = A.beats(spur, 0.5).map((b) => [Math.round(b.t * 1000) / 1000, Math.round(b.s * 100) / 100]);
  const r = T.raster(schlaege, spur.bpm);
  return { bpm: r ? r.bpm : 0, periode: r ? Math.round(r.periode * 1e6) / 1e6 : 0, phase: r ? Math.round(r.phase * 1e4) / 1e4 : 0, schlaege };
}

/** Taktangaben eines Stücks; für Stücke aus 8.0 werden sie beim ersten Abruf gerechnet und zur Wellenform gelegt. */
const laufend = new Map();
async function mitTakt(d) {
  if (d.takt && Array.isArray(d.takt.schlaege)) return d;
  if (!laufend.has(d.ton)) laufend.set(d.ton, (async () => {
    try {
      const takt = await taktMessen(lokal(d.ton)), neu = { ...d, takt }, json = lokal(d.ton.replace(/\.wav$/, '.json'));
      fs.writeFileSync(json + '.part', JSON.stringify(neu)); fs.renameSync(json + '.part', json);
      return neu;
    } finally { laufend.delete(d.ton); }
  })());
  return laufend.get(d.ton);
}

/**
 * Nimmt eine hochgeladene Datei an, wandelt sie in WAV 48 kHz Stereo und legt die Wellenform ab.
 * @param {import('node:stream').Readable} quelle
 * @param {string} name ursprünglicher Dateiname
 * @returns {Promise<{ton:string,name:string,dauer:number}>}
 */
async function importiere(quelle, name) {
  fs.mkdirSync(ordner(), { recursive: true });
  const tmp = lokal(randomUUID() + '.part'), roh = lokal(randomUUID() + '.part.wav'), mono = lokal(randomUUID() + '.part.wav');
  const hash = createHash('sha256');
  let bytes = 0;
  const zaehler = new Transform({
    transform(chunk, _, weiter) {
      bytes += chunk.length;
      if (bytes > T.GRENZEN.bytesMax) return weiter(Object.assign(Error('Die Datei ist grösser als 100 MB.'), { status: 413 }));
      hash.update(chunk); weiter(null, chunk);
    },
  });
  try {
    await pipeline(quelle, zaehler, fs.createWriteStream(tmp, { flags: 'wx' }));
    if (!bytes) throw Object.assign(Error('Die Datei ist leer.'), { status: 422 });
    const h = hash.digest('hex');
    const ton = [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20, 32)].join('-') + '.wav';
    const anzeige = String(name || 'Musik').replace(/[\u0000-\u001f]/g, '').slice(0, T.GRENZEN.nameMax) || 'Musik';
    const info = lies(ton);
    if (info) return { ton, name: info.name, dauer: info.dauer };
    await ffmpeg(['-protocol_whitelist', 'file', '-format_whitelist', FORMATE, '-i', tmp, '-map', '0:a:0', '-t', String(T.GRENZEN.dauerMax + 1), '-ar', String(T.SAMPLE_RATE), '-af', 'aformat=channel_layouts=stereo|mono', '-c:a', 'pcm_s16le', '-f', 'wav', roh]);
    const m = await vermessen(roh);
    // Mono in voller Lautstärke auf beide Kanäle legen. Die übliche Umrechnung (-ac 2) würde das Stück um 3 dB leiser machen.
    if (m.kanaele === 1) { fs.renameSync(roh, mono); await ffmpeg(['-protocol_whitelist', 'file', '-format_whitelist', 'wav', '-i', mono, '-af', 'pan=stereo|c0=c0|c1=c0', '-c:a', 'pcm_s16le', '-f', 'wav', roh]); }
    if (m.dauer > T.GRENZEN.dauerMax + 0.5) throw Object.assign(Error('Das Stück ist länger als 10 Minuten.'), { status: 413 });
    if (!(m.dauer >= 0.1)) throw Object.assign(Error('Die Datei enthält keinen lesbaren Ton.'), { status: 422 });
    const takt = await taktMessen(roh);
    fs.writeFileSync(lokal(ton.replace(/\.wav$/, '.json') + '.part'), JSON.stringify({ ton, name: anzeige, dauer: Math.round(m.dauer * 1000) / 1000, rate: T.SPITZEN_RATE, spitzen: m.spitzen, takt }));
    fs.renameSync(roh, lokal(ton));
    fs.renameSync(lokal(ton.replace(/\.wav$/, '.json') + '.part'), lokal(ton.replace(/\.wav$/, '.json')));
    return { ton, name: anzeige, dauer: Math.round(m.dauer * 1000) / 1000 };
  } finally {
    fs.rmSync(tmp, { force: true }); fs.rmSync(roh, { force: true }); fs.rmSync(mono, { force: true });
  }
}

/** Angaben zu einem Stück oder null, wenn Datei oder Wellenform fehlen. */
function lies(ton) {
  if (!T.dateiGueltig(ton)) return null;
  try {
    if (!fs.existsSync(lokal(ton))) return null;
    const d = JSON.parse(fs.readFileSync(lokal(ton.replace(/\.wav$/, '.json')), 'utf8'));
    if (d.ton !== ton || !Array.isArray(d.spitzen) || !(d.dauer > 0)) return null;
    return d;
  } catch { return null; }
}

module.exports = async (req, res, url) => {
  if (!req.url.startsWith('/ton80/')) return false;
  const antwort = (daten, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(daten)); return true; };
  const [, , aktion, id] = req.url.split('/');
  try {
    if (aktion === 'import') {
      if (req.method !== 'POST' || req.headers.origin !== url) return antwort({ error: 'Lokalen Studio-Server verwenden.' }, 403);
      let name = '';
      try { name = decodeURIComponent(String(req.headers['x-name'] || '')); } catch { name = ''; }
      if (!T.endungErlaubt(name)) { req.resume(); return antwort({ error: 'Bitte MP3, WAV, FLAC, AAC, M4A oder OGG wählen.' }, 415); }
      if (Number(req.headers['content-length']) > T.GRENZEN.bytesMax) { req.resume(); return antwort({ error: 'Die Datei ist grösser als 100 MB.' }, 413); }
      return antwort(await importiere(req, name));
    }
    if (req.method !== 'GET') return antwort({ error: 'Nicht erlaubt.' }, 405);
    if (aktion === 'info') {
      const d = lies(id);
      return d ? antwort(await mitTakt(d)) : antwort({ error: 'Musikdatei fehlt.' }, 404);
    }
    if (aktion === 'datei') {
      if (!T.dateiGueltig(id) || !fs.existsSync(lokal(id))) return antwort({ error: 'Musikdatei fehlt.' }, 404);
      const datei = lokal(id), groesse = fs.statSync(datei).size;
      let start = 0, ende = groesse - 1;
      if (req.headers.range) {
        const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
        if (!m || +m[1] >= groesse) { res.writeHead(416); res.end(); return true; }
        start = +m[1]; if (m[2]) ende = Math.min(ende, +m[2]);
        if (ende < start) { res.writeHead(416); res.end(); return true; }
        res.statusCode = 206; res.setHeader('Content-Range', 'bytes ' + start + '-' + ende + '/' + groesse);
      }
      res.setHeader('Accept-Ranges', 'bytes'); res.setHeader('Content-Length', ende - start + 1); res.setHeader('Content-Type', 'audio/wav');
      await pipeline(fs.createReadStream(datei, { start, end: ende }), res);
      return true;
    }
    return antwort({ error: 'Unbekannte Anfrage.' }, 404);
  } catch (e) {
    if (res.headersSent) { res.destroy(); return true; }
    return antwort({ error: e.status ? e.message : 'Die Musik konnte nicht verarbeitet werden.' }, e.status || 500);
  }
};
module.exports.ordner = ordner;
module.exports.importiere = importiere;
module.exports.vermessen = vermessen;
module.exports.lies = lies;
module.exports.taktMessen = taktMessen;
module.exports.mitTakt = mitTakt;
