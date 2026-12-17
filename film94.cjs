'use strict';
/**
 * Kodini Animation Studio · Etappe 9.4 · Filme aus mehreren Szenen
 *
 * Der Server hält jeden Film als Datei unter StudioDaten/Filme/<id>.json und verbindet
 * die Videos der Teile mit FFmpeg zu einem MP4 im Ordner Videos. Die Oberfläche stellt
 * nur zusammen und zeigt den Fortschritt. Die Regeln stehen in film94.js.
 *
 *   GET    /film94/liste             → [{ id, name, teile, dauer, geaendert, ausgabe }]
 *   GET    /film94/film/<id>         → Film
 *   PUT    /film94/film/<id>         Rumpf = Film als JSON → gespeicherter Film
 *   DELETE /film94/film/<id>         löscht die Filmdatei, nie ein Video
 *   POST   /film94/bauen/<id>/<fps>  startet das Verbinden → { film }
 *   GET    /film94/stand             → { laeuft, film, anteil, datei, dauer, fehler }
 *   POST   /film94/stopp             bricht das Verbinden ab
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const F = require('./film94.js');

const ordner = () => path.join(process.env.KODINI_DATEN || path.join(__dirname, 'StudioDaten'), 'Filme');
const lokal = (id) => path.join(ordner(), id + '.json');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SICHER = ['-protocol_whitelist', 'file', '-format_whitelist', 'mov,matroska,webm'];
const mit = (status, text) => Object.assign(Error(text), { status });

/** Liest einen Film oder null, wenn die Datei fehlt oder beschädigt ist. */
function lies(id) {
  if (!UUID.test(id)) return null;
  try { const f = F.pruefe(JSON.parse(fs.readFileSync(lokal(id), 'utf8'))); return f.id === id ? f : null; } catch { return null; }
}

function schreibe(film) {
  fs.mkdirSync(ordner(), { recursive: true });
  const datei = lokal(film.id), tmp = datei + '.' + randomUUID().slice(0, 8) + '.part';
  try { fs.writeFileSync(tmp, JSON.stringify(film)); fs.renameSync(tmp, datei); } finally { fs.rmSync(tmp, { force: true }); }
  return film;
}

function liste() {
  let namen = [];
  try { namen = fs.readdirSync(ordner()); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return namen.filter((n) => n.endsWith('.json')).map((n) => lies(n.slice(0, -5))).filter(Boolean)
    .sort((a, b) => b.geaendert - a.geaendert)
    .map((f) => ({ id: f.id, name: f.name, teile: f.teile.length, dauer: F.dauer(f), geaendert: f.geaendert, ausgabe: f.ausgabe }));
}

/**
 * Speichert einen Film. Zeiten und die Angabe zum fertigen MP4 bestimmt der Server, nicht die Oberfläche.
 * @throws {Error} mit status
 */
function speichere(id, daten, jetzt = Date.now()) {
  let film;
  try { film = F.pruefe(daten); } catch (e) { throw mit(422, e.message); }
  if (film.id !== id) throw mit(422, 'Filmdatei ungültig: Kennung.');
  const alt = lies(id);
  if (!alt && liste().length >= F.GRENZEN.filme) throw mit(422, 'Es gibt schon ' + F.GRENZEN.filme + ' Filme. Bitte zuerst einen löschen.');
  return schreibe({ ...film, erstellt: alt ? alt.erstellt : jetzt, geaendert: jetzt, ausgabe: alt ? alt.ausgabe : null });
}

/** Misst ein Video: Dauer, Bildgrösse, Tonspur. */
function messe(datei) {
  return new Promise((ok, bad) => {
    execFile('ffprobe', ['-v', 'error', ...SICHER, '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', datei], { windowsHide: true }, (fehler, aus) => {
      if (fehler) return bad(mit(fehler.code === 'ENOENT' ? 500 : 422, fehler.code === 'ENOENT' ? 'FFmpeg konnte nicht gestartet werden. Bitte Systemcheck öffnen.' : 'Das Video ' + path.basename(datei) + ' ist nicht lesbar.'));
      try {
        const d = JSON.parse(aus), bild = d.streams.find((s) => s.codec_type === 'video'), dauer = Number(d.format.duration);
        if (!bild || !(dauer > 0) || !(bild.width > 0) || !(bild.height > 0)) throw 0;
        ok({ datei, dauer, breite: bild.width, hoehe: bild.height, ton: d.streams.some((s) => s.codec_type === 'audio') });
      } catch { bad(mit(422, 'Das Video ' + path.basename(datei) + ' ist nicht lesbar.')); }
    });
  });
}

const auftraege = require('./auftraege134.cjs'); // Etappe 13.4 · gemeinsames Register der Renderaufträge
let lauf = null; // { film, anteil, laeuft, datei, dauer, fehler, kind, tmp, gestoppt }

function stopp() {
  if (!lauf || !lauf.laeuft) return false;
  lauf.gestoppt = true;
  if (lauf.kind) lauf.kind.kill('SIGKILL');
  return true;
}

/**
 * Verbindet die Teile eines Films zu einem MP4 im Ordner Videos. Kehrt zurück, sobald FFmpeg läuft.
 * Der Fortschritt steht in stand(), das Ende in lauf.fertig (für Tests).
 */
async function baue(id, bildrate, folder, videos) {
  if (lauf && lauf.laeuft) throw mit(409, 'Es wird bereits ein Film erstellt.');
  const film = lies(id);
  if (!film) throw mit(404, 'Diesen Film gibt es nicht mehr.');
  if (!F.BILDRATEN.includes(bildrate)) throw mit(422, 'Bildrate ungültig.');
  if (!film.teile.length) throw mit(422, 'Der Film hat noch keine Teile.');
  const da = videos();
  for (const t of film.teile) if (!t.video || !da.includes(t.video)) throw mit(422, 'Das Video zu «' + t.name + '» fehlt. Bitte die Szene exportieren.');
  const j = lauf = { film: id, anteil: 0, laeuft: true, datei: '', dauer: 0, fehler: '', kind: null, tmp: path.join(folder, randomUUID() + '.part'), gestoppt: false, fertig: null };
  let plan;
  try {
    const quellen = [];
    for (const t of film.teile) quellen.push(await messe(path.join(folder, t.video)));
    if (j.gestoppt) throw mit(499, 'Abgebrochen.');
    const gerade = (x) => Math.max(16, Math.min(3840, x - (x % 2)));
    plan = F.ffmpeg(film, quellen, { breite: gerade(quellen[0].breite), hoehe: gerade(quellen[0].hoehe), bildrate, ziel: j.tmp });
  } catch (e) {
    j.laeuft = false; j.fehler = e.message;
    throw e.status ? e : mit(422, e.message);
  }
  const auftrag = auftraege.beginne({ art: 'film', titel: film.name + ' · ' + film.teile.length + (film.teile.length === 1 ? ' Teil' : ' Teile'), abbrechen: stopp });
  const kind = j.kind = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-n', '-progress', 'pipe:1', '-nostats', ...SICHER, ...plan.args], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '', wache;
  const wecke = () => { clearTimeout(wache); wache = setTimeout(() => { log = 'FFmpeg antwortet nicht mehr.'; kind.kill('SIGKILL'); }, 120000); };
  wecke();
  kind.stdout.on('data', (b) => {
    wecke();
    const m = /out_time_(?:us|ms)=(\d+)/g; let x, letzter = null;
    while ((x = m.exec(String(b)))) letzter = +x[1];
    if (letzter != null) { j.anteil = Math.max(j.anteil, Math.min(0.99, letzter / 1e6 / plan.dauer)); auftrag.fortschritt(j.anteil); }
  });
  kind.stderr.on('data', (b) => { log = (log + b).slice(-500); });
  j.fertig = new Promise((ok) => {
    let startFehler = false;
    kind.once('error', () => { startFehler = true; });
    kind.once('close', (code) => {
      clearTimeout(wache); j.kind = null; j.laeuft = false;
      try {
        if (startFehler) throw Error('FFmpeg konnte nicht gestartet werden. Bitte Systemcheck öffnen.');
        if (j.gestoppt) throw Error('Abgebrochen.');
        if (code !== 0) { console.error('Film', log); throw Error('Der Film konnte nicht erstellt werden. ' + (/xfade|No such filter/i.test(log) ? 'FFmpeg ist zu alt für Übergänge (nötig ist Version 4.3 oder neuer).' : 'FFmpeg und freien Speicher prüfen.')); }
        const datei = 'Kodini-Film-' + Date.now() + '-' + id.slice(0, 6) + '.mp4';
        fs.renameSync(j.tmp, path.join(folder, datei));
        j.datei = datei; j.dauer = plan.dauer; j.anteil = 1;
        // Die Zusammenstellung kann sich während des Verbindens geändert haben: Der Abdruck gehört zum verwendeten Stand.
        const jetzt = lies(id);
        if (jetzt) schreibe({ ...jetzt, ausgabe: { datei, zeit: Date.now(), dauer: plan.dauer, abdruck: F.abdruck(film, bildrate) } });
      } catch (e) { j.fehler = e.message; fs.rmSync(j.tmp, { force: true }); }
      if (j.datei) auftrag.fertig({ datei: j.datei }); else if (j.gestoppt) auftrag.abgebrochen(); else auftrag.fehler(j.fehler);
      ok();
    });
  });
  return { film: id };
}

const stand = () => (lauf ? { laeuft: lauf.laeuft, film: lauf.film, anteil: Math.round(lauf.anteil * 1000) / 1000, datei: lauf.datei, dauer: lauf.dauer, fehler: lauf.fehler } : { laeuft: false, film: '', anteil: 0, datei: '', dauer: 0, fehler: '' });

async function rumpf(req) {
  let text = '';
  req.setEncoding('utf8');
  for await (const stueck of req) { text += stueck; if (text.length > F.GRENZEN.bytes) throw mit(413, 'Die Filmdatei ist zu gross.'); }
  try { return JSON.parse(text); } catch { throw mit(422, 'Filmdatei ungültig.'); }
}

module.exports = async (req, res, url, folder, videos) => {
  if (!req.url.startsWith('/film94/')) return false;
  const antwort = (daten, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(daten)); return true; };
  const [, , aktion, id, zusatz] = req.url.split('/');
  try {
    if (req.method !== 'GET' && req.headers.origin !== url) { req.resume(); return antwort({ error: 'Lokalen Studio-Server verwenden.' }, 403); }
    if (aktion === 'liste' && req.method === 'GET') return antwort(liste());
    if (aktion === 'stand' && req.method === 'GET') return antwort(stand());
    if (aktion === 'stopp' && req.method === 'POST') { stopp(); return antwort({}); }
    if (aktion === 'bauen' && req.method === 'POST') { req.resume(); return antwort(await baue(String(id), Number(zusatz), folder, videos)); }
    if (aktion === 'film') {
      if (!UUID.test(String(id))) return antwort({ error: 'Diesen Film gibt es nicht.' }, 404);
      if (req.method === 'GET') { const f = lies(id); return f ? antwort(f) : antwort({ error: 'Diesen Film gibt es nicht mehr.' }, 404); }
      if (req.method === 'PUT') return antwort(speichere(id, await rumpf(req)));
      if (req.method === 'DELETE') {
        if (lauf && lauf.laeuft && lauf.film === id) return antwort({ error: 'Dieser Film wird gerade erstellt.' }, 409);
        fs.rmSync(lokal(id), { force: true }); return antwort({});
      }
    }
    return antwort({ error: 'Unbekannte Anfrage.' }, req.method === 'GET' || req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE' ? 404 : 405);
  } catch (e) {
    if (res.headersSent) { res.destroy(); return true; }
    if (!e.status) console.error('Film', e);
    return antwort({ error: e.status ? e.message : 'Der Film konnte nicht verarbeitet werden.' }, e.status || 500);
  }
};
module.exports.ordner = ordner;
module.exports.lies = lies;
module.exports.liste = liste;
module.exports.speichere = speichere;
module.exports.messe = messe;
module.exports.baue = baue;
module.exports.stand = stand;
module.exports.stopp = stopp;
module.exports.fertig = () => (lauf && lauf.fertig) || Promise.resolve();
