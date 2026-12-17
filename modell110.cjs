'use strict';
/**
 * Kodini Animation Studio · Etappe 11.2 · Dateien für die 3D-Ebene: Modelle, SVG-Logos und Schriften
 *
 * Der Server hält die Dateien, die Oberfläche lädt nur hoch und zeigt an:
 *   StudioDaten/Modelle/<inhalt>.glb|.gltf|.svg     StudioDaten/Schriften/<inhalt>.ttf
 * Gleicher Inhalt ergibt denselben Dateinamen: Eine Datei liegt nur einmal auf der Platte.
 *
 *   POST /modell110/import            Rumpf = Datei, Kopf x-name = Dateiname (URI-kodiert)
 *                                     → { art: 'modell'|'svg'|'schrift', datei, quelle, bytes }
 *   GET  /modell110/datei/<datei>     Inhalt der Datei
 *   GET  /modell110/schriften         → { schriften: [{ id, name }], vorgabe }   id = 'datei:<datei>' oder 'system:<name>'
 *   POST /modell110/schrift           Rumpf = { id } → { datei, quelle }   (übernimmt eine Schrift des Rechners in StudioDaten)
 *   GET  /modell110/umriss/<datei>?text=…  → Umrisse des Textes (schrift110.js), gerechnet im Server
 *
 * Sicherheit: Ein Modell darf auf keine weitere Datei und keine Adresse verweisen (nur eingebettete Daten).
 * SVG wird bereinigt (marke100.js). Dateinamen kommen nie vom Aufrufer, nur aus dem Inhalt.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const S = require('./schrift110.js');
const M = require('./marke100.js');

const GRENZEN = { modell: 100 * 1024 * 1024, svg: 2 * 1024 * 1024, schrift: S.GRENZEN.bytes, json: 64 * 1024 * 1024, schriften: 600 };
const ENDUNGEN = { glb: 'modell', gltf: 'modell', svg: 'svg', ttf: 'schrift' };
const DATEI = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(glb|gltf|svg|ttf)$/;
const TYP = { glb: 'model/gltf-binary', gltf: 'model/gltf+json', svg: 'image/svg+xml', ttf: 'font/ttf' };
/** Erweiterungen, die ein Modell voraussetzen darf. Alles andere kann der Zeichner nicht lesen. */
const ERWEITERUNGEN = /^(KHR_draco_mesh_compression|KHR_mesh_quantization|KHR_texture_transform|KHR_lights_punctual|KHR_materials_[a-z_]+|EXT_meshopt_compression|EXT_texture_webp|EXT_texture_avif|EXT_mesh_gpu_instancing)$/;
/** Schriften des Rechners, die als Vorgabe für neuen 3D-Text taugen, in dieser Reihenfolge. */
const LIEBLINGE = ['arialbd.ttf', 'segoeuib.ttf', 'LiberationSans-Bold.ttf', 'DejaVuSans-Bold.ttf', 'Arial Bold.ttf', 'arial.ttf'];

const mitStatus = (text, status) => Object.assign(Error(text), { status });
const daten = () => process.env.KODINI_DATEN || path.join(__dirname, 'StudioDaten');
const ordner = (art) => path.join(daten(), art === 'schrift' ? 'Schriften' : 'Modelle');
const lokal = (datei) => path.join(ordner(datei.endsWith('.ttf') ? 'schrift' : 'modell'), datei);
const dateiname = (hex, endung) => [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join('-') + '.' + endung;
const anzeige = (name, ersatz) => String(name || '').replace(/[\u0000-\u001f]/g, '').replace(/^.*[\\/]/, '').slice(0, 120) || ersatz;

/**
 * Prüft die Beschreibung eines glTF-Modells (das JSON aus .gltf oder aus dem ersten Teil einer .glb).
 * Wirft mit Klartext, wenn das Modell weitere Dateien braucht oder etwas voraussetzt, das nicht gelesen werden kann.
 */
function pruefeGltf(json) {
  let g;
  try { g = typeof json === 'string' ? JSON.parse(json) : json; } catch { throw mitStatus('Das Modell ist beschädigt (die Beschreibung ist nicht lesbar).', 422); }
  if (!g || typeof g !== 'object' || !g.asset || !/^2\./.test(String(g.asset.version))) throw mitStatus('Das Modell ist kein glTF 2.0. Bitte als GLB (glTF 2.0) exportieren.', 422);
  for (const liste of [g.buffers, g.images]) {
    if (liste === undefined) continue;
    if (!Array.isArray(liste)) throw mitStatus('Das Modell ist beschädigt.', 422);
    for (const e of liste) {
      if (e && e.uri !== undefined && !/^data:/i.test(String(e.uri))) throw mitStatus('Das Modell verweist auf weitere Dateien («' + String(e.uri).slice(0, 60) + '»). Bitte als eine einzige GLB-Datei exportieren, in der alles eingebettet ist.', 422);
    }
  }
  for (const e of Array.isArray(g.extensionsRequired) ? g.extensionsRequired : []) {
    if (e === 'KHR_texture_basisu') throw mitStatus('Das Modell verwendet KTX2-Texturen (KHR_texture_basisu). Bitte mit PNG-, JPG- oder WebP-Texturen exportieren.', 422);
    if (!ERWEITERUNGEN.test(String(e))) throw mitStatus('Das Modell setzt die Erweiterung «' + String(e).slice(0, 60) + '» voraus, die das Studio nicht lesen kann.', 422);
  }
  const netze = Array.isArray(g.meshes) ? g.meshes.length : 0;
  if (!netze) throw mitStatus('Das Modell enthält keine Flächen.', 422);
  return { netze, animationen: Array.isArray(g.animations) ? g.animations.length : 0 };
}

/** Liest und prüft den Kopf einer GLB-Datei und ihre Beschreibung. */
function pruefeGlb(datei) {
  const fd = fs.openSync(datei, 'r');
  try {
    const kopf = Buffer.alloc(20), n = fs.readSync(fd, kopf, 0, 20, 0);
    if (n < 20 || kopf.readUInt32LE(0) !== 0x46546c67) throw mitStatus('Das ist keine GLB-Datei.', 422);
    if (kopf.readUInt32LE(4) !== 2) throw mitStatus('Das Modell ist kein glTF 2.0. Bitte als GLB (glTF 2.0) exportieren.', 422);
    const lang = kopf.readUInt32LE(12);
    if (kopf.readUInt32LE(16) !== 0x4e4f534a || lang > GRENZEN.json || 20 + lang > fs.fstatSync(fd).size) throw mitStatus('Das Modell ist beschädigt.', 422);
    const json = Buffer.alloc(lang);
    fs.readSync(fd, json, 0, lang, 20);
    return pruefeGltf(json.toString('utf8'));
  } finally { fs.closeSync(fd); }
}

/**
 * Nimmt eine hochgeladene Datei an: schreibt sie in eine Zwischendatei, prüft sie und legt sie nach Inhalt ab.
 * @param {import('node:stream').Readable} quelle
 * @param {string} name Dateiname des Nutzers (nur für Endung und Anzeige)
 */
async function importiere(quelle, name) {
  const endung = (/\.([a-z0-9]+)$/i.exec(String(name)) || [])[1]?.toLowerCase();
  const art = ENDUNGEN[endung];
  if (!art) throw mitStatus('Bitte GLB, GLTF, SVG oder TTF wählen.', 415);
  const grenze = GRENZEN[art];
  fs.mkdirSync(ordner(art), { recursive: true });
  const tmp = path.join(ordner(art), 'import-' + randomUUID() + '.part');
  try {
    const hash = createHash('sha256'), aus = fs.createWriteStream(tmp);
    let bytes = 0;
    await new Promise((ok, bad) => {
      quelle.on('data', (b) => {
        bytes += b.length;
        if (bytes > grenze) { quelle.destroy?.(); aus.destroy(); bad(mitStatus(art === 'modell' ? 'Das Modell ist grösser als 100 MB.' : art === 'svg' ? 'Das SVG ist grösser als 2 MB.' : 'Die Schrift ist grösser als 30 MB.', 413)); return; }
        hash.update(b); if (!aus.write(b)) { quelle.pause(); aus.once('drain', () => quelle.resume()); }
      });
      quelle.once('end', () => aus.end(ok)); quelle.once('error', bad); aus.once('error', bad);
    });
    if (!bytes) throw mitStatus('Die Datei ist leer.', 422);
    let hex = hash.digest('hex'), quelleName = anzeige(name, 'Datei'), mehr = {};
    if (endung === 'glb') mehr = pruefeGlb(tmp);
    else if (endung === 'gltf') mehr = pruefeGltf(fs.readFileSync(tmp, 'utf8'));
    else if (art === 'svg') {
      const sauber = M.svgSauber(fs.readFileSync(tmp, 'utf8'));
      if (!sauber) throw mitStatus('Das ist kein lesbares SVG.', 422);
      fs.writeFileSync(tmp, sauber);
      hex = createHash('sha256').update(sauber).digest('hex'); bytes = Buffer.byteLength(sauber);
    } else {
      let schrift;
      try { schrift = S.lese(fs.readFileSync(tmp)); } catch (e) { throw mitStatus(e instanceof S.SchriftFehler ? e.message : 'Die Schrift ist nicht lesbar.', 422); }
      quelleName = schrift.name || quelleName.replace(/\.ttf$/i, '');
    }
    const datei = dateiname(hex, endung);
    if (fs.existsSync(lokal(datei))) fs.rmSync(tmp, { force: true }); else fs.renameSync(tmp, lokal(datei));
    return { art, datei, quelle: quelleName, bytes, ...mehr };
  } finally { fs.rmSync(tmp, { force: true }); }
}

/** Pfad einer abgelegten Datei oder null. */
function finde(datei) {
  if (typeof datei !== 'string' || !DATEI.test(datei)) return null;
  const p = lokal(datei);
  try { return fs.statSync(p).isFile() ? p : null; } catch { return null; }
}

// ───────────────────────── Schriften ─────────────────────────
function schriftOrdner() {
  if (process.env.KODINI_SCHRIFTEN !== undefined) return process.env.KODINI_SCHRIFTEN.split(path.delimiter).filter(Boolean);
  const heim = os.homedir();
  if (process.platform === 'win32') return [path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts'), path.join(process.env.LOCALAPPDATA || path.join(heim, 'AppData', 'Local'), 'Microsoft', 'Windows', 'Fonts')];
  if (process.platform === 'darwin') return ['/System/Library/Fonts', '/Library/Fonts', path.join(heim, 'Library', 'Fonts')];
  return ['/usr/share/fonts', '/usr/local/share/fonts', path.join(heim, '.fonts'), path.join(heim, '.local', 'share', 'fonts')];
}
const namen = new Map(); // Pfad|Grösse|Zeit → Name, damit die Liste nur einmal gelesen wird
/** Name einer Schriftdatei, ohne die ganze Datei zu lesen. Leer, wenn es keine TrueType-Schrift mit Umrissen ist. */
function schriftName(datei) {
  let st;
  try { st = fs.statSync(datei); } catch { return ''; }
  const key = datei + '|' + st.size + '|' + st.mtimeMs;
  if (namen.has(key)) return namen.get(key);
  let name = '';
  try {
    const fd = fs.openSync(datei, 'r');
    try {
      const kopf = Buffer.alloc(12 + 16 * 64), n = fs.readSync(fd, kopf, 0, kopf.length, 0);
      const zahl = n >= 12 && (kopf.readUInt32BE(0) === 0x00010000 || kopf.toString('latin1', 0, 4) === 'true') ? Math.min(64, kopf.readUInt16BE(4)) : 0;
      let ab = 0, lang = 0, glyf = false;
      for (let i = 0; i < zahl && 12 + i * 16 + 16 <= n; i++) {
        const tag = kopf.toString('latin1', 12 + i * 16, 16 + i * 16);
        if (tag === 'glyf') glyf = true;
        if (tag === 'name') { ab = kopf.readUInt32BE(20 + i * 16); lang = Math.min(kopf.readUInt32BE(24 + i * 16), 262144); }
      }
      if (glyf && lang >= 6 && ab + lang <= st.size) {
        // Ein Verzeichnis mit einer einzigen Tabelle bauen, damit schrift110.js den Namen lesen kann.
        const teil = Buffer.alloc(28 + lang + 16);
        teil.writeUInt32BE(0x00010000, 0); teil.writeUInt16BE(2, 4);
        teil.write('glyf', 12, 'latin1'); teil.writeUInt32BE(28 + 16 + lang, 20); teil.writeUInt32BE(0, 24);
        teil.write('name', 28, 'latin1'); teil.writeUInt32BE(44, 36); teil.writeUInt32BE(lang, 40);
        fs.readSync(fd, teil, 44, lang, ab);
        name = S.name(teil) || path.basename(datei).replace(/\.ttf$/i, '');
      }
    } finally { fs.closeSync(fd); }
  } catch { name = ''; }
  namen.set(key, name);
  return name;
}
/** TrueType-Schriften des Rechners: Dateiname → Pfad. Gesucht wird bis drei Ordner tief. */
function systemSchriften() {
  const aus = new Map();
  const geh = (o, tiefe) => {
    let liste;
    try { liste = fs.readdirSync(o, { withFileTypes: true }); } catch { return; }
    for (const e of liste) {
      if (aus.size >= GRENZEN.schriften) return;
      const p = path.join(o, e.name);
      if (e.isDirectory()) { if (tiefe < 3) geh(p, tiefe + 1); } else if (/\.ttf$/i.test(e.name) && !aus.has(e.name)) aus.set(e.name, p);
    }
  };
  for (const o of schriftOrdner()) geh(o, 0);
  return aus;
}
/** Liste für die Auswahl: zuerst die im Studio abgelegten Schriften, dann die des Rechners, nach Namen. */
function schriften() {
  const liste = [], gesehen = new Set();
  let eigene = [];
  try { eigene = fs.readdirSync(ordner('schrift')).filter((n) => DATEI.test(n) && n.endsWith('.ttf')); } catch { /* noch keine */ }
  for (const n of eigene) { const name = schriftName(lokal(n)); if (name && !gesehen.has(name)) { gesehen.add(name); liste.push({ id: 'datei:' + n, name }); } }
  const system = systemSchriften();
  for (const [n, p] of system) { const name = schriftName(p); if (name && !gesehen.has(name)) { gesehen.add(name); liste.push({ id: 'system:' + n, name }); } }
  liste.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const liebling = LIEBLINGE.map((n) => liste.find((s) => s.id === 'system:' + n)).find(Boolean);
  return { schriften: liste, vorgabe: (liebling || liste.find((s) => /bold|fett/i.test(s.name)) || liste[0] || { id: null }).id };
}
/** Macht aus einer Auswahl eine im Studio abgelegte Schrift. Schriften des Rechners werden dafür kopiert. */
async function nimmSchrift(id) {
  const m = /^(datei|system):(.+)$/.exec(String(id || ''));
  if (!m) throw mitStatus('Diese Schrift gibt es nicht.', 404);
  if (m[1] === 'datei') {
    const p = finde(m[2]);
    if (!p || !m[2].endsWith('.ttf')) throw mitStatus('Diese Schrift gibt es nicht mehr.', 404);
    return { datei: m[2], quelle: schriftName(p) || 'Schrift' };
  }
  const p = systemSchriften().get(m[2]); // nur Namen aus der eigenen Liste, nie ein Pfad des Aufrufers
  if (!p) throw mitStatus('Diese Schrift gibt es auf diesem Rechner nicht.', 404);
  const r = await importiere(fs.createReadStream(p), path.basename(p));
  return { datei: r.datei, quelle: r.quelle };
}

const gelesen = new Map(); // Datei → gelesene Schrift (höchstens 8)
/** Umrisse eines Textes in einer abgelegten Schrift. */
function umriss(datei, text) {
  const p = finde(datei);
  if (!p || !datei.endsWith('.ttf')) throw mitStatus('Die Schrift fehlt.', 404);
  let s = gelesen.get(datei);
  if (!s) {
    try { s = S.lese(fs.readFileSync(p)); } catch (e) { throw mitStatus(e instanceof S.SchriftFehler ? e.message : 'Die Schrift ist nicht lesbar.', 422); }
    if (gelesen.size >= 8) gelesen.delete(gelesen.keys().next().value);
    gelesen.set(datei, s);
  }
  try { return S.umriss(s, text); } catch (e) { throw mitStatus(e instanceof S.SchriftFehler ? e.message : 'Der Text konnte nicht gesetzt werden.', 422); }
}

async function rumpf(req, grenze = 4096) {
  const teile = [];
  let n = 0;
  for await (const b of req) { n += b.length; if (n > grenze) throw mitStatus('Die Anfrage ist zu gross.', 413); teile.push(b); }
  try { return JSON.parse(Buffer.concat(teile).toString('utf8')); } catch { throw mitStatus('Die Anfrage ist nicht lesbar.', 400); }
}

module.exports = async (req, res, url) => {
  if (!req.url.startsWith('/modell110/')) return false;
  const antwort = (d, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(d)); return true; };
  const [pfad, frage = ''] = req.url.split('?');
  const [, , aktion, id] = pfad.split('/');
  try {
    if (req.method === 'POST') {
      if (req.headers.origin !== url) { req.resume(); return antwort({ error: 'Lokalen Studio-Server verwenden.' }, 403); }
      if (aktion === 'import') {
        let name = '';
        try { name = decodeURIComponent(String(req.headers['x-name'] || '')); } catch { name = ''; }
        const art = ENDUNGEN[(/\.([a-z0-9]+)$/i.exec(name) || [])[1]?.toLowerCase()];
        if (!art) { req.resume(); return antwort({ error: 'Bitte GLB, GLTF, SVG oder TTF wählen.' }, 415); }
        if (Number(req.headers['content-length']) > GRENZEN[art]) { req.resume(); return antwort({ error: art === 'modell' ? 'Das Modell ist grösser als 100 MB.' : art === 'svg' ? 'Das SVG ist grösser als 2 MB.' : 'Die Schrift ist grösser als 30 MB.' }, 413); }
        return antwort(await importiere(req, name));
      }
      if (aktion === 'schrift') return antwort(await nimmSchrift((await rumpf(req)).id));
      return antwort({ error: 'Unbekannte Anfrage.' }, 404);
    }
    if (req.method !== 'GET') return antwort({ error: 'Nicht erlaubt.' }, 405);
    if (aktion === 'schriften') return antwort(schriften());
    if (aktion === 'umriss') {
      let text = null;
      try { text = new URLSearchParams(frage).get('text'); } catch { text = null; }
      return antwort(umriss(id, text));
    }
    if (aktion === 'datei') {
      const p = finde(id);
      if (!p) return antwort({ error: 'Die Datei fehlt.' }, 404);
      res.writeHead(200, { 'Content-Type': TYP[id.split('.').pop()], 'Content-Length': fs.statSync(p).size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
      await new Promise((ok, bad) => fs.createReadStream(p).once('error', bad).pipe(res).once('finish', ok).once('error', bad));
      return true;
    }
    return antwort({ error: 'Unbekannte Anfrage.' }, 404);
  } catch (e) {
    if (res.headersSent) { res.destroy(); return true; }
    return antwort({ error: e.status ? e.message : 'Die Datei konnte nicht verarbeitet werden.' }, e.status || 500);
  }
};
Object.assign(module.exports, { GRENZEN, DATEI, ordner, importiere, finde, pruefeGltf, pruefeGlb, schriften, nimmSchrift, umriss, schriftName });
