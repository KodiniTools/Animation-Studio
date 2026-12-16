'use strict';
// Etappe 12.0 · Blender-Integration, Serverteil.
// Findet das installierte Blender, liest die Szenendaten einer .blend-Datei und rendert ein
// Vorschaubild. Blender läuft als eigener Prozess im Hintergrund, immer nur einer gleichzeitig.
// Grundsätze:
// - Welches Programm startet, bestimmt nur der Server (Suche unten oder KODINI_BLENDER), nie eine Anfrage.
// - Start ohne Shell mit fester Argumentliste. Pfade und Werte stehen in einer Auftragsdatei.
// - Die .blend-Datei bleibt an ihrem Ort und wird nie gespeichert. Skripte in der Datei bleiben aus,
//   ausser der Auftrag erlaubt sie ausdrücklich (Haken «Skripte dieser Datei erlauben»).
// - Geschrieben wird nur unter StudioDaten/Blender.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn, execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const B = require('./blender120.js');

const daten = () => path.join(process.env.KODINI_DATEN || path.join(__dirname, 'StudioDaten'), 'Blender');
const skript = path.join(__dirname, 'blender120.py');
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ZULETZT = 12;

// ───────────── Blender finden ─────────────
/** Mögliche Programmpfade, bester zuerst: KODINI_BLENDER, Programmordner (neueste Version zuerst), PATH. */
function kandidaten() {
  const aus = [];
  if (process.env.KODINI_BLENDER) aus.push(process.env.KODINI_BLENDER);
  if (process.platform === 'win32') {
    for (const wurzel of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramW6432]) {
      if (!wurzel) continue;
      const basis = path.join(wurzel, 'Blender Foundation');
      let ordner = [];
      try { ordner = fs.readdirSync(basis, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { /* nicht installiert */ }
      const nr = (n) => (B.version(n) || [0, 0, 0]);
      ordner.sort((a, b) => { const x = nr(a), y = nr(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; });
      for (const o of ordner) { const exe = path.join(basis, o, 'blender.exe'); if (fs.existsSync(exe) && !aus.includes(exe)) aus.push(exe); }
    }
  }
  aus.push('blender');
  return aus;
}
/** Programm und Argumente für einen Start. Eine .cjs-Datei als «Blender» ist die Attrappe der Tests. */
function befehl(pfad, args) {
  return /\.cjs$/i.test(pfad) ? [process.execPath, [pfad, ...args]] : [pfad, args];
}
function frage(pfad) {
  return new Promise((fertig) => {
    const [cmd, args] = befehl(pfad, ['--version']);
    execFile(cmd, args, { windowsHide: true, timeout: 40000, maxBuffer: 262144 }, (err, stdout) => {
      const zeile = err ? '' : String(stdout).split(/\r?\n/).find((z) => /^Blender \d/.test(z.trim())) || '';
      fertig(zeile ? zeile.trim().slice(0, 60) : null);
    });
  });
}
let gefunden = null, gesucht = 0;
/** Das Blender dieses Rechners: { pfad, version, genug } oder null. Das Ergebnis gilt eine Minute. */
async function finde(neu) {
  if (!neu && gesucht && Date.now() - gesucht < 60000) return gefunden;
  let aus = null;
  for (const pfad of kandidaten()) {
    const version = await frage(pfad);
    if (version) { aus = { pfad, version, genug: B.versionGenug(version) }; break; }
  }
  gefunden = aus; gesucht = Date.now();
  return aus;
}

// ───────────── Dateien und Ordner ─────────────
function pruefeDatei(p) {
  if (!B.pfadGueltig(p) || !path.isAbsolute(p)) throw Error('Bitte den vollständigen Pfad einer .blend-Datei angeben.');
  let st;
  try { st = fs.statSync(p); } catch { throw Error('Die Datei wurde nicht gefunden: ' + p); }
  if (!st.isFile()) throw Error('Das ist keine Datei: ' + p);
  return { datei: path.normalize(p), groesse: st.size, geaendert: st.mtimeMs };
}
function laufwerke() {
  if (process.platform !== 'win32') return [];
  const aus = [];
  for (let c = 67; c <= 90; c++) { const l = String.fromCharCode(c) + ':\\'; try { if (fs.existsSync(l)) aus.push(l); } catch { /* nicht bereit */ } }
  return aus;
}
/** Inhalt eines Ordners für den Ordnerdialog: nur Unterordner und .blend-Dateien, keine anderen Namen. */
function ordner(p) {
  let pfad = typeof p === 'string' && p ? p : '';
  if (!pfad) { const z = zuletzt()[0]; pfad = z && fs.existsSync(path.dirname(z.datei)) ? path.dirname(z.datei) : os.homedir(); }
  if (pfad.length > B.GRENZEN.pfad || /[\0\r\n]/.test(pfad) || !path.isAbsolute(pfad)) throw Error('Ordner ungültig.');
  pfad = path.normalize(pfad);
  let eintraege;
  try { eintraege = fs.readdirSync(pfad, { withFileTypes: true }); } catch { throw Error('Der Ordner lässt sich nicht lesen: ' + pfad); }
  const sicht = (n) => !/^[.$]/.test(n);
  const de = (a, b) => a.localeCompare(b, 'de', { numeric: true, sensitivity: 'base' });
  const ist = (e, art) => { try { return art === 'o' ? e.isDirectory() || (e.isSymbolicLink() && fs.statSync(path.join(pfad, e.name)).isDirectory()) : e.isFile() || (e.isSymbolicLink() && fs.statSync(path.join(pfad, e.name)).isFile()); } catch { return false; } };
  const eltern = path.dirname(pfad);
  return {
    pfad, eltern: eltern === pfad ? null : eltern, laufwerke: laufwerke(),
    ordner: eintraege.filter((e) => sicht(e.name) && ist(e, 'o')).map((e) => e.name).sort(de).slice(0, 2000),
    dateien: eintraege.filter((e) => /\.blend$/i.test(e.name) && ist(e, 'd')).map((e) => e.name).sort(de).slice(0, 2000),
  };
}
const zuletztDatei = () => path.join(daten(), 'zuletzt.json');
function zuletzt() {
  try {
    const l = JSON.parse(fs.readFileSync(zuletztDatei(), 'utf8'));
    return Array.isArray(l) ? l.filter((x) => x && B.pfadGueltig(x.datei) && Number.isFinite(x.zeit)).slice(0, ZULETZT) : [];
  } catch { return []; }
}
function merke(datei) {
  const liste = [{ datei, zeit: Date.now() }, ...zuletzt().filter((x) => x.datei !== datei)].slice(0, ZULETZT);
  fs.mkdirSync(daten(), { recursive: true });
  fs.writeFileSync(zuletztDatei() + '.tmp', JSON.stringify(liste, null, 1));
  fs.renameSync(zuletztDatei() + '.tmp', zuletztDatei());
}
function vergiss(datei) {
  const liste = zuletzt().filter((x) => x.datei !== datei);
  fs.mkdirSync(daten(), { recursive: true });
  fs.writeFileSync(zuletztDatei(), JSON.stringify(liste, null, 1));
}

// ───────────── Blender ausführen ─────────────
let lauf = null;      // der eine laufende Blender-Prozess: { art, kind, abgebrochen }
let vorschau = null;  // Zustand der letzten Vorschau für die Seite
const infos = new Map(); // Datei → { groesse, geaendert, info } · Grundlage für die Prüfung der Einstellungen

function beende(l) {
  if (!l || l.kind.exitCode !== null) return;
  l.abgebrochen = true;
  if (process.platform === 'win32') {
    // Blender startet unter Windows Unterprozesse; /T beendet den ganzen Baum.
    execFile('taskkill', ['/PID', String(l.kind.pid), '/T', '/F'], { windowsHide: true }, () => {});
  } else l.kind.kill('SIGKILL');
}
process.on('exit', () => { if (lauf) try { lauf.kind.kill('SIGKILL'); } catch { /* schon beendet */ } });

/**
 * Blender mit einem Auftrag starten. `beiZeile` bekommt jede gelesene Zeile (schon ausgewertet).
 * Liefert { code, meldungen, protokoll, abgebrochen }.
 */
async function starte(art, auftrag, { skripte = false, beiZeile, zeit } = {}) {
  if (lauf) throw Error('Blender arbeitet gerade. Bitte warten oder den laufenden Vorgang abbrechen.');
  const blender = await finde();
  if (!blender) throw Error('Blender wurde nicht gefunden. Bitte Blender installieren oder den Pfad in der Umgebungsvariable KODINI_BLENDER angeben.');
  if (!blender.genug) throw Error('Gefunden wurde ' + blender.version + '. Die Arbeitsfläche braucht Blender ' + B.MINDEST.join('.') + ' oder neuer.');
  if (lauf) throw Error('Blender arbeitet gerade. Bitte warten oder den laufenden Vorgang abbrechen.');
  fs.mkdirSync(daten(), { recursive: true });
  const datei = path.join(daten(), 'auftrag-' + randomUUID() + '.json');
  fs.writeFileSync(datei, JSON.stringify({ art, ...auftrag }));
  const [cmd, args] = befehl(blender.pfad, ['--background', skripte ? '--enable-autoexec' : '--disable-autoexec', auftrag.datei, '--python', skript, '--', datei]);
  const kind = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const l = lauf = { art, kind, abgebrochen: false };
  const meldungen = [];
  let protokoll = [], rest = '';
  const zeile = (z) => {
    if (!z.trim()) return;
    const g = B.liesZeile(z);
    if (g && g.art === 'meldung') meldungen.push(g.daten);
    else if (!g || g.art !== 'bild') { protokoll.push(z.slice(0, 300)); if (protokoll.length > 40) protokoll = protokoll.slice(-40); }
    if (g && beiZeile) beiZeile(g);
  };
  kind.stdout.setEncoding('utf8');
  kind.stdout.on('data', (t) => { const teile = (rest + t).split('\n'); rest = teile.pop(); teile.forEach(zeile); });
  kind.stderr.setEncoding('utf8');
  kind.stderr.on('data', (t) => { for (const z of String(t).split('\n')) if (z.trim()) { protokoll.push(z.slice(0, 300)); if (protokoll.length > 40) protokoll = protokoll.slice(-40); } });
  const uhr = zeit ? setTimeout(() => beende(l), zeit) : null;
  try {
    const code = await new Promise((fertig, fehler) => { kind.on('error', fehler); kind.on('close', fertig); });
    if (rest) zeile(rest);
    return { code, meldungen, protokoll, abgebrochen: l.abgebrochen };
  } catch (e) {
    throw Error('Blender liess sich nicht starten: ' + e.message);
  } finally {
    clearTimeout(uhr);
    if (lauf === l) lauf = null;
    fs.rmSync(datei, { force: true });
  }
}
const letzte = (protokoll) => protokoll.slice(-6).join('\n');

/** Szenendaten einer .blend-Datei lesen (Skripte der Datei bleiben dabei immer aus). */
async function oeffne(p) {
  const d = pruefeDatei(p);
  const r = await starte('info', { datei: d.datei }, { zeit: 120000 });
  const fehler = r.meldungen.find((m) => m.fehler);
  if (fehler) throw Error(String(fehler.fehler).slice(0, 400));
  const m = r.meldungen.find((x) => x.info);
  if (!m) throw Error(r.abgebrochen ? 'Blender hat nach zwei Minuten nicht geantwortet.' : 'Blender hat die Datei nicht gelesen.' + (r.protokoll.length ? '\n' + letzte(r.protokoll) : ''));
  const info = B.pruefeInfo(m.info);
  infos.set(d.datei, { groesse: d.groesse, geaendert: d.geaendert, info });
  merke(d.datei);
  return { datei: d.datei, groesse: d.groesse, info };
}

function raeume(behalte) {
  const o = path.join(daten(), 'Vorschau');
  let namen = [];
  try { namen = fs.readdirSync(o); } catch { return; }
  for (const n of namen) if (n !== behalte + '.png') fs.rmSync(path.join(o, n), { force: true });
}

/** Ein Vorschaubild rendern. Kehrt sofort zurück; der Fortschritt steht in `vorschau`. */
async function starteVorschau(p, einstellungen) {
  const d = pruefeDatei(p);
  const bekannt = infos.get(d.datei);
  if (!bekannt || bekannt.groesse !== d.groesse || bekannt.geaendert !== d.geaendert) throw Error('Die Datei wurde geändert oder noch nicht geöffnet. Bitte das Projekt neu öffnen.');
  const e = B.pruefe(einstellungen, bekannt.info);
  if (lauf) throw Error('Blender arbeitet gerade. Bitte warten oder den laufenden Vorgang abbrechen.');
  const id = randomUUID(), ziel = path.join(daten(), 'Vorschau', id + '.png');
  fs.mkdirSync(path.dirname(ziel), { recursive: true });
  const v = vorschau = { id, zustand: 'laeuft', datei: d.datei, bild: e.bild, engine: e.engine, sample: null, von: null, rest: null, beginn: Date.now(), sekunden: null, fehler: null, breite: null, hoehe: null };
  const auftrag = { datei: d.datei, szene: e.szene, engine: e.engine, bild: e.bild, halb: e.halb, mass: B.AUFLOESUNGEN[e.aufloesung].mass, ziel };
  const arbeit = starte('bild', auftrag, {
    skripte: e.skripte,
    beiZeile: (g) => { if (g.art === 'bild' && g.von) { v.sample = g.sample; v.von = g.von; v.rest = g.rest; } },
  });
  arbeit.then((r) => {
    v.sekunden = Math.round((Date.now() - v.beginn) / 100) / 10;
    const fehler = r.meldungen.find((m) => m.fehler), fertig = r.meldungen.find((m) => m.fertig);
    if (r.abgebrochen) v.zustand = 'abgebrochen';
    else if (fehler) { v.zustand = 'fehler'; v.fehler = String(fehler.fehler).slice(0, 400); }
    else if (fertig && fs.existsSync(ziel)) { v.zustand = 'fertig'; v.breite = fertig.breite | 0; v.hoehe = fertig.hoehe | 0; raeume(id); }
    else { v.zustand = 'fehler'; v.fehler = 'Blender hat kein Bild geliefert (Ende mit Code ' + r.code + ').' + (r.protokoll.length ? '\n' + letzte(r.protokoll) : ''); }
    if (v.zustand !== 'fertig') fs.rmSync(ziel, { force: true });
  }, (err) => { v.zustand = 'fehler'; v.fehler = err.message; });
  return { id };
}
function abbrechen() {
  if (!lauf) return false;
  beende(lauf);
  return true;
}
const sicht = (v) => v && { id: v.id, zustand: v.zustand, datei: v.datei, bild: v.bild, engine: v.engine, sample: v.sample, von: v.von, rest: v.rest, sekunden: v.zustand === 'laeuft' ? Math.round((Date.now() - v.beginn) / 100) / 10 : v.sekunden, fehler: v.fehler, breite: v.breite, hoehe: v.hoehe };

// ───────────── Routen ─────────────
async function rumpf(req) {
  let text = '';
  req.setEncoding('utf8');
  for await (const teil of req) { text += teil; if (text.length > 6000) throw Error('Anfrage zu gross.'); }
  try { const j = JSON.parse(text || '{}'); if (j === null || typeof j !== 'object') throw 0; return j; } catch { throw Error('Anfrage unlesbar.'); }
}
module.exports = async function blender120(req, res, url) {
  const [route] = req.url.split('?');
  if (route === '/blender') {
    if (req.method !== 'GET') return false;
    res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(fs.readFileSync(path.join(__dirname, 'blender.html'))); return true;
  }
  if (route === '/blender120.js') {
    if (req.method !== 'GET') return false;
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); res.end(fs.readFileSync(path.join(__dirname, 'blender120.js'))); return true;
  }
  if (!route.startsWith('/blender120/')) return false;
  const sende = (aus, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(aus)); return true; };
  const teil = route.slice(12);
  try {
    if (req.method === 'GET' && teil === 'stand') {
      const b = await finde();
      return sende({ blender: b && { version: b.version, pfad: b.pfad, genug: b.genug }, mindest: B.MINDEST.join('.'), zuletzt: zuletzt(), beschaeftigt: !!lauf, vorschau: sicht(vorschau) });
    }
    const m = /^bild\/([a-f0-9-]{36})\.png$/.exec(teil);
    if (req.method === 'GET' && m && UUID.test(m[1])) {
      const datei = path.join(daten(), 'Vorschau', m[1] + '.png');
      if (!fs.existsSync(datei)) return sende({ error: 'Bild nicht mehr vorhanden.' }, 404);
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': fs.statSync(datei).size });
      fs.createReadStream(datei).pipe(res); return true;
    }
    if (req.method !== 'POST' || req.headers.origin !== url || !String(req.headers['content-type'] || '').startsWith('application/json')) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
    const p = await rumpf(req);
    if (teil === 'suche') { const b = await finde(true); return sende({ blender: b && { version: b.version, pfad: b.pfad, genug: b.genug } }); }
    if (teil === 'ordner') return sende(ordner(p.pfad));
    if (teil === 'oeffne') return sende(await oeffne(p.datei));
    if (teil === 'vergiss') { if (B.pfadGueltig(p.datei)) vergiss(p.datei); return sende({ zuletzt: zuletzt() }); }
    if (teil === 'vorschau') return sende(await starteVorschau(p.datei, p.einstellungen));
    if (teil === 'abbrechen') return sende({ abgebrochen: abbrechen() });
    return sende({ error: 'Unbekannte Anfrage.' }, 404);
  } catch (e) {
    return sende({ error: e.message }, 400);
  }
};
Object.assign(module.exports, { finde, kandidaten, ordner, oeffne, starteVorschau, abbrechen, zuletzt, daten, zustand: () => sicht(vorschau), beschaeftigt: () => !!lauf });
