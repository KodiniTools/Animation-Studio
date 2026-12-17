'use strict';
// Etappe 12.0 bis 12.3 · Blender-Integration, Serverteil.
// Findet das installierte Blender, liest die Szenendaten einer .blend-Datei, rendert ein Vorschaubild
// und (12.1) einen Bildbereich als PNG-Folge, aus der FFmpeg das MP4 für die Videothek baut.
// Blender läuft als eigener Prozess im Hintergrund. Gerendert wird immer nur ein Auftrag gleichzeitig;
// weitere warten in der Warteschlange (12.2).
// Grundsätze:
// - Welches Programm startet, bestimmt nur der Server (Suche unten oder KODINI_BLENDER), nie eine Anfrage.
// - Start ohne Shell mit fester Argumentliste. Pfade und Werte stehen in einer Auftragsdatei.
// - Die .blend-Datei bleibt an ihrem Ort und wird nie gespeichert. Skripte in der Datei bleiben aus,
//   ausser der Auftrag erlaubt sie ausdrücklich (Haken «Skripte dieser Datei erlauben»).
// - Geschrieben wird nur unter StudioDaten/Blender und, für das fertige Video, im Ordner Videos.
// - Etappe 14.1: Eine neue Szene entsteht aus einem geprüften Entwurf als neue Datei unter
//   StudioDaten/Blender/Szenen. Blender startet dafür ohne Datei; vorhandene Dateien bleiben unberührt.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn, execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const B = require('./blender120.js');
const B140 = require('./blender140.js'); // Etappe 14.0 · Anweisungen von Claude: Inhalt der Szene und Prüfung
const B141 = require('./blender141.js'); // Etappe 14.1 · neue Szene aus geprüften Bausteinen
const B143 = require('./blender143.js'); // Etappe 14.3 · neue Szene aus einem geprüften Python-Skript
const { createHash } = require('node:crypto');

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
/** Datei an die Spitze der Liste «Zuletzt geöffnet» setzen. `einst` merkt die Einstellungen des letzten Auftrags dieser Datei. */
function merke(datei, einst) {
  const alt = zuletzt().find((x) => x.datei === datei);
  const neu = { datei, zeit: Date.now() };
  if (einst || (alt && alt.einst)) neu.einst = einst || alt.einst;
  const liste = [neu, ...zuletzt().filter((x) => x.datei !== datei)].slice(0, ZULETZT);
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
let neben = null;     // ein kurzer Lese-Lauf (Projekt öffnen) neben dem Rendern
let liste = [];       // alle Renderaufträge in ihrer Reihenfolge (12.2)
let schlange = false; // true: wartende Aufträge starten von selbst nacheinander
let letzter = null;   // id des zuletzt angefassten Auftrags, für die Anzeige
const laufender = () => liste.find((a) => a.zustand === 'laeuft') || null;
const infos = new Map(); // Datei → { groesse, geaendert, info } · Grundlage für die Prüfung der Einstellungen

function beende(l) {
  if (!l || l.kind.exitCode !== null) return;
  l.abgebrochen = true;
  if (process.platform === 'win32') {
    // Blender startet unter Windows Unterprozesse; /T beendet den ganzen Baum.
    execFile('taskkill', ['/PID', String(l.kind.pid), '/T', '/F'], { windowsHide: true }, () => {});
  } else l.kind.kill('SIGKILL');
}
process.on('exit', () => { for (const l of [lauf, neben]) if (l) try { l.kind.kill('SIGKILL'); } catch { /* schon beendet */ } });

const BELEGT = 'Blender arbeitet gerade. Bitte warten oder den laufenden Vorgang abbrechen.';
/** Wirft, solange eine Vorschau oder ein Renderauftrag läuft. */
function frei() {
  if (belegt()) throw Error(BELEGT);
}
const belegt = () => !!lauf || !!(vorschau && vorschau.zustand === 'laeuft') || !!laufender();

/**
 * Blender mit einem Auftrag starten. `beiZeile` bekommt jede gelesene Zeile (schon ausgewertet).
 * `daneben` erlaubt einen kurzen Lauf neben dem Rendern (nur zum Lesen der Szenendaten).
 * Liefert { code, meldungen, protokoll, abgebrochen }.
 */
async function starte(art, auftrag, { skripte = false, beiZeile, zeit, daneben = false } = {}) {
  const besetzt = () => (daneben ? neben : lauf);
  if (besetzt()) throw Error(daneben ? 'Blender liest gerade eine andere Datei. Bitte einen Moment warten.' : BELEGT);
  const blender = await finde();
  if (!blender) throw Error('Blender wurde nicht gefunden. Bitte Blender installieren oder den Pfad in der Umgebungsvariable KODINI_BLENDER angeben.');
  if (!blender.genug) throw Error('Gefunden wurde ' + blender.version + '. Die Arbeitsfläche braucht Blender ' + B.MINDEST.join('.') + ' oder neuer.');
  if (besetzt()) throw Error(BELEGT);
  fs.mkdirSync(daten(), { recursive: true });
  const datei = path.join(daten(), 'auftrag-' + randomUUID() + '.json');
  fs.writeFileSync(datei, JSON.stringify({ art, ...auftrag }));
  // Art «neu» (14.1) startet Blender ohne Datei und ohne Benutzereinstellungen; alle anderen Arten öffnen die Datei des Auftrags.
  // 14.3 · «--offline-mode» (ab Blender 4.2) sperrt Blenders eigenen Onlinezugriff für jeden Lauf, gleich was in den Einstellungen steht.
  // Die Art «skript» startet wie «neu» ohne Datei und ohne Benutzereinstellungen.
  const [cmd, args] = befehl(blender.pfad, art === 'neu' || art === 'skript'
    ? ['--background', '--offline-mode', '--factory-startup', '--disable-autoexec', '--python', skript, '--', datei]
    : ['--background', '--offline-mode', skripte ? '--enable-autoexec' : '--disable-autoexec', auftrag.datei, '--python', skript, '--', datei]);
  const kind = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const l = { art, kind, abgebrochen: false };
  if (daneben) neben = l; else lauf = l;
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
    if (neben === l) neben = null;
    fs.rmSync(datei, { force: true });
  }
}
const letzte = (protokoll) => protokoll.slice(-6).join('\n');
/** Hinweise des Skripts zu ausgeführten Anweisungen (14.0), zum Beispiel ein Material ohne Standard-Shader. */
const hinweise140 = (meldungen) => { const m = meldungen.find((x) => x && Array.isArray(x.hinweise)); return m ? m.hinweise.filter((t) => typeof t === 'string').slice(0, 8).map((t) => t.slice(0, 200)) : []; };

/** Szenendaten einer .blend-Datei lesen (Skripte der Datei bleiben dabei immer aus). */
async function oeffne(p) {
  const d = pruefeDatei(p);
  // Lesen darf neben einem laufenden Rendern geschehen, damit sich weitere Projekte einreihen lassen.
  const r = await starte('info', { datei: d.datei }, { zeit: 120000, daneben: !!laufender() });
  const fehler = r.meldungen.find((m) => m.fehler);
  if (fehler) throw Error(String(fehler.fehler).slice(0, 400));
  const m = r.meldungen.find((x) => x.info);
  if (!m) throw Error(r.abgebrochen ? 'Blender hat nach zwei Minuten nicht geantwortet.' : 'Blender hat die Datei nicht gelesen.' + (r.protokoll.length ? '\n' + letzte(r.protokoll) : ''));
  const info = B.pruefeInfo(m.info);
  // Etappe 14.0 · Inhalt jeder Szene (Objekte, Materialien, Lichter, Kameras, Hintergrund), bereinigt
  info.szenen.forEach((s, i) => Object.assign(s, B140.inhalt(m.info.szenen[i])));
  infos.set(d.datei, { groesse: d.groesse, geaendert: d.geaendert, info });
  const alt = zuletzt().find((x) => x.datei === d.datei);
  merke(d.datei);
  return { datei: d.datei, groesse: d.groesse, info, einst: (alt && alt.einst) || null };
}

/**
 * Etappe 14.1 · Aus einem Entwurf eine neue Szene bauen und als Projekt öffnen. Der Entwurf wird hier noch
 * einmal streng geprüft; Blender bekommt nur die geprüfte Form. Die Datei entsteht unter
 * StudioDaten/Blender/Szenen mit einem Namen, den nur der Server bildet.
 * @returns {Promise<{datei:string, groesse:number, info:object, einst:null, hinweise:string[]}>}
 */
async function erstelleSzene(roh) {
  // Eigene Bilder: Der Entwurf nennt nur Namen. Ob es sie gibt, prüft der Server, und nur er gibt Blender die Pfade.
  const plan = B141.pruefe(roh, bilder());
  const pfade = Object.fromEntries(plan.teile.filter((t) => t.art === 'bild').map((t) => [t.werte.bild, bildDatei(t.werte.bild)]));
  const ordnerSzenen = path.join(daten(), 'Szenen');
  fs.mkdirSync(ordnerSzenen, { recursive: true });
  const ziel = path.join(ordnerSzenen, B141.dateiname(plan.name) + '-' + randomUUID().slice(0, 8) + '.blend');
  const r = await starte('neu', { ziel, plan, bilder: pfade }, { zeit: 120000, daneben: !!laufender() });
  const fehler = r.meldungen.find((m) => m.fehler), fertig = r.meldungen.find((m) => m.neu);
  if (fehler || !fertig || !fs.existsSync(ziel)) {
    fs.rmSync(ziel, { force: true });
    throw Error(fehler ? String(fehler.fehler).slice(0, 400) : r.abgebrochen ? 'Blender hat nach zwei Minuten nicht geantwortet.' : 'Blender hat die neue Szene nicht gebaut.' + (r.protokoll.length ? '\n' + letzte(r.protokoll) : ''));
  }
  fs.rmSync(ziel + '1', { force: true }); // Blender legt beim Speichern unter Umständen eine Sicherung .blend1 an
  return { ...(await oeffne(ziel)), hinweise: hinweise140(r.meldungen) };
}

/**
 * Etappe 14.3 · Neue Szene aus einem Python-Skript. Reihenfolge wie in Blender selbst: zuerst die Vorschau, dann speichern.
 * - skriptVorschau: Vorprüfung hier, genaue Prüfung und Ausführung in Blender (blender143.py), ein Bild in halber Grösse.
 *   Es entsteht keine .blend-Datei.
 * - skriptSpeichern: nur für genau das Skript, dessen Vorschau zuletzt gelang. Führt es noch einmal aus und legt die
 *   Szene als neue Datei unter StudioDaten/Blender/Szenen ab (Name vom Server, nie eine vorhandene Datei), daneben das Skript.
 */
let geprueft143 = null; // Fingerabdruck des Skripts mit der letzten gelungenen Vorschau
const abdruck = (t) => createHash('sha256').update(t).digest('hex');
const SKRIPT_ZEIT = 15 * 60000;
function skriptErgebnis(r, was) {
  const fehler = r.meldungen.find((m) => m.fehler);
  if (r.abgebrochen) throw Error(was === 'abbruch' ? 'Abgebrochen.' : 'Blender wurde abgebrochen oder hat nach 15 Minuten nicht geantwortet.');
  if (fehler) throw Error(String(fehler.fehler).slice(0, 600));
}
const ausgabe143 = (meldungen) => { const m = meldungen.find((x) => x && Array.isArray(x.ausgabe)); return m ? m.ausgabe.filter((t) => typeof t === 'string').slice(0, 20).map((t) => t.slice(0, 200)) : []; };
async function skriptVorschau(roh) {
  const e = B143.pruefe(roh);
  frei();
  const id = randomUUID(), ziel = path.join(daten(), 'Vorschau', id + '.png');
  fs.mkdirSync(path.dirname(ziel), { recursive: true });
  geprueft143 = null;
  const beginn = Date.now();
  let rechnet = null;
  const r = await starte('skript', { zweck: 'vorschau', skript: e.skript, ziel, bild: Number.isFinite(roh.bild) ? Math.round(roh.bild) : null },
    { zeit: SKRIPT_ZEIT, beiZeile: (g) => { if (g.art === 'meldung' && g.daten && g.daten.rechnet) rechnet = B.rechnet(g.daten.rechnet); } });
  const fertig = r.meldungen.find((m) => m.fertig);
  try {
    skriptErgebnis(r);
    if (!fertig || !fs.existsSync(ziel)) throw Error('Blender hat kein Bild geliefert (Ende mit Code ' + r.code + ').' + (r.protokoll.length ? '\n' + letzte(r.protokoll) : ''));
  } catch (err) { fs.rmSync(ziel, { force: true }); setImmediate(weiter); throw err; }
  raeume(id);
  geprueft143 = abdruck(e.skript);
  setImmediate(weiter);
  return { id, bild: fertig.bild | 0, breite: fertig.breite | 0, hoehe: fertig.hoehe | 0, sekunden: Math.round((Date.now() - beginn) / 100) / 10, inhalt: B143.inhalt(fertig.inhalt), hinweise: hinweise140(r.meldungen), ausgabe: ausgabe143(r.meldungen), rechnet };
}
async function skriptSpeichern(roh) {
  const e = B143.pruefe(roh);
  if (geprueft143 !== abdruck(e.skript)) throw Error('Zuerst die Vorschau ansehen: Gespeichert wird nur das Skript, dessen Vorschau zuletzt gelungen ist.');
  frei();
  const ordnerSzenen = path.join(daten(), 'Szenen');
  fs.mkdirSync(ordnerSzenen, { recursive: true });
  const stamm = path.join(ordnerSzenen, B143.dateiname(e.name) + '-' + randomUUID().slice(0, 8)), ziel = stamm + '.blend';
  const r = await starte('skript', { zweck: 'speichern', skript: e.skript, ziel }, { zeit: SKRIPT_ZEIT });
  const fertig = r.meldungen.find((m) => m.neu);
  try {
    skriptErgebnis(r);
    if (!fertig || !fs.existsSync(ziel)) throw Error('Blender hat die neue Szene nicht gebaut.' + (r.protokoll.length ? '\n' + letzte(r.protokoll) : ''));
  } catch (err) { fs.rmSync(ziel, { force: true }); setImmediate(weiter); throw err; }
  fs.rmSync(ziel + '1', { force: true });
  // Das Skript liegt als Text neben der Szene, damit sich später nachlesen lässt, woraus sie entstand. «wx»: nie überschreiben.
  try { fs.writeFileSync(stamm + '.py', e.skript, { flag: 'wx' }); } catch { /* die Szene ist gespeichert; ohne Skriptkopie geht es auch */ }
  geprueft143 = null;
  setImmediate(weiter);
  return { ...(await oeffne(ziel)), hinweise: hinweise140(r.meldungen), skript: stamm + '.py' };
}

// ───────────── Eigene Bilder (nach Etappe 14.3) · PNG hochladen und im Baustein «Bild» verwenden ─────────────
// Die Bilder liegen unter StudioDaten/Blender/Bilder als <Name>.png. Der Name ist zugleich das, was Claude im Entwurf
// nennt. Blender bekommt den Pfad nur vom Server (Auftrag «neu», Feld bilder) und packt das Bild in die .blend-Datei;
// eine fertige Szene bleibt deshalb ganz, auch wenn das Bild hier später gelöscht wird.
const BILD = Object.freeze({ bytes: 25 * 1048576, kante: 8192, anzahl: 200 });
const bilderOrdner = () => path.join(daten(), 'Bilder');
const PNG_KOPF = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/**
 * Ein PNG prüfen und seine Masse lesen. Wirft bei allem, was kein vollständiges PNG in den Grenzen ist.
 * transparent: Das Bild hat einen Alphakanal oder eine durchsichtige Farbe (tRNS).
 * @returns {{breite:number, hoehe:number, transparent:boolean}}
 */
function pngInfo(b) {
  if (!Buffer.isBuffer(b) || b.length < 57 || !b.subarray(0, 8).equals(PNG_KOPF) || b.readUInt32BE(8) !== 13 || b.toString('latin1', 12, 16) !== 'IHDR') throw Error('Das ist keine PNG-Datei.');
  const breite = b.readUInt32BE(16), hoehe = b.readUInt32BE(20), farbart = b[25];
  if (!breite || !hoehe || breite > BILD.kante || hoehe > BILD.kante) throw Error('Das Bild ist ' + breite + ' × ' + hoehe + ' Pixel gross. Erlaubt sind höchstens ' + BILD.kante + ' Pixel je Seite.');
  let transparent = farbart === 4 || farbart === 6, ende = false;
  for (let i = 8; i + 12 <= b.length;) {
    const lang = b.readUInt32BE(i), art = b.toString('latin1', i + 4, i + 8);
    if (art === 'tRNS') transparent = true;
    if (art === 'IEND') { ende = i + 12 === b.length; break; }
    i += 12 + lang;
  }
  if (!ende) throw Error('Die PNG-Datei ist unvollständig oder beschädigt.');
  return { breite, hoehe, transparent };
}
const bildInfos = new Map(); // Datei|Grösse|Zeit → Angaben, damit die Liste nicht jedes Mal alle Dateien liest
/** Alle eigenen Bilder nach Namen: { name, breite, hoehe, transparent, groesse, geaendert }. Unlesbare Dateien fehlen. */
function bilder() {
  let namen = [];
  try { namen = fs.readdirSync(bilderOrdner()); } catch { return []; }
  const aus = [];
  for (const n of namen) {
    const name = n.replace(/\.png$/i, '');
    if (!/\.png$/i.test(n) || B141.bildname(name) !== name) continue;
    const datei = path.join(bilderOrdner(), n);
    try {
      const st = fs.lstatSync(datei);
      if (!st.isFile() || st.size > BILD.bytes) continue;
      const key = datei + '|' + st.size + '|' + st.mtimeMs;
      if (!bildInfos.has(key)) bildInfos.set(key, pngInfo(fs.readFileSync(datei)));
      aus.push({ name, ...bildInfos.get(key), groesse: st.size, geaendert: Math.round(st.mtimeMs) });
    } catch { /* kein lesbares PNG: nicht anbieten */ }
  }
  return aus.sort((a, b) => a.name.localeCompare(b.name, 'de')).slice(0, BILD.anzahl);
}
const bildDatei = (name) => path.join(bilderOrdner(), name + '.png');
/** Ein hochgeladenes PNG ablegen. Der Name kommt aus dem Dateinamen; ein vorhandener Name bekommt eine Nummer. */
function speichereBild(nameRoh, inhalt) {
  const info = pngInfo(inhalt);
  if (inhalt.length > BILD.bytes) throw Error('Die Datei ist grösser als 25 MB.');
  const vorhanden = bilder();
  if (vorhanden.length >= BILD.anzahl) throw Error('Es liegen schon ' + BILD.anzahl + ' Bilder vor. Bitte zuerst welche entfernen.');
  const basis = B141.bildname(String(nameRoh || '').replace(/\.png$/i, '')).slice(0, 34) || 'Bild';
  const belegt = new Set(vorhanden.map((b) => b.name.toLowerCase()));
  let name = basis;
  for (let i = 2; belegt.has(name.toLowerCase()) || fs.existsSync(bildDatei(name)); i++) name = basis + ' ' + i;
  fs.mkdirSync(bilderOrdner(), { recursive: true });
  const tmp = path.join(bilderOrdner(), randomUUID() + '.part');
  try { fs.writeFileSync(tmp, inhalt, { flag: 'wx' }); fs.renameSync(tmp, bildDatei(name)); } finally { fs.rmSync(tmp, { force: true }); }
  return { name, ...info, groesse: inhalt.length };
}
/** Ein eigenes Bild löschen. Schon gebaute Szenen tragen ihre Kopie in der .blend-Datei und bleiben ganz. */
function loescheBild(nameRoh) {
  const b = bilder().find((x) => x.name === nameRoh);
  if (!b) throw Error('Dieses Bild gibt es nicht mehr.');
  fs.rmSync(bildDatei(b.name));
  return true;
}

// ───────────── Endgültig löschen (nach Etappe 14.3) · Eigene Szenen auflisten und endgültig löschen ─────────────
const szenenOrdner = () => path.join(daten(), 'Szenen');
/** Derselbe Pfad? Unter Windows ohne Unterschied zwischen Gross- und Kleinschreibung. */
const gleich = (a, b) => { const x = path.resolve(String(a)), y = path.resolve(String(b)); return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y; };
const inSzenen = (datei) => gleich(path.dirname(path.resolve(datei)), szenenOrdner());
const hatVideo = (a) => !!a.video && B.VIDEONAME.test(a.video) && fs.existsSync(path.join(videos, a.video));
const rendertGerade = (datei) => liste.some((a) => a.zustand === 'laeuft' && gleich(a.datei, datei)) || !!(vorschau && vorschau.zustand === 'laeuft' && gleich(vorschau.datei, datei));
/**
 * Alle Szenen, die das Studio selbst unter StudioDaten/Blender/Szenen gebaut hat, die neueste zuerst.
 * `groesse` zählt die .blend-Datei samt Skript daneben und den Einzelbildern ihrer Aufträge.
 */
function szenen() {
  lade();
  let namen = [];
  try { namen = fs.readdirSync(szenenOrdner()); } catch { return []; }
  const aus = [];
  for (const n of namen) {
    if (!/\.blend$/i.test(n)) continue;
    const datei = path.join(szenenOrdner(), n);
    let st;
    try { st = fs.lstatSync(datei); } catch { continue; }
    if (!st.isFile() || !B.pfadGueltig(datei)) continue;
    const zu = liste.filter((a) => gleich(a.datei, datei));
    let groesse = st.size;
    for (const f of [datei + '1', datei.replace(/\.blend$/i, '.py')]) { try { groesse += fs.statSync(f).size; } catch { /* gibt es nicht */ } }
    for (const a of zu) groesse += ordnerGroesse(folgenOrdner(a.id));
    aus.push({ datei, name: n.replace(/\.blend$/i, ''), groesse, geaendert: Math.round(st.mtimeMs), auftraege: zu.length, videos: zu.filter(hatVideo).length, laeuft: rendertGerade(datei) });
  }
  return aus.sort((a, b) => b.geaendert - a.geaendert).slice(0, 500);
}
/**
 * Eine eigene Szene endgültig löschen: die .blend-Datei, Blenders Sicherung (.blend1), das Skript daneben, alle
 * Aufträge dieser Szene samt Einzelbildern und ihr Vorschaubild. Mit `mitVideos` auch die fertigen Videos dieser
 * Aufträge aus der Videothek. Gelöscht wird nur unter StudioDaten/Blender/Szenen; andere .blend-Dateien nie.
 * @returns {{geloescht:true, dateien:number, auftraege:number, videos:number, frei:number, hinweise:string[]}}
 */
function loescheSzene(p, mitVideos) {
  lade();
  if (!B.pfadGueltig(p) || !path.isAbsolute(p) || !inSzenen(p)) throw Error('Gelöscht werden nur Szenen, die das Studio selbst unter StudioDaten\\Blender\\Szenen angelegt hat. Andere .blend-Dateien fasst das Studio nicht an; «×» nimmt sie nur aus der Liste.');
  const datei = path.join(szenenOrdner(), path.basename(path.resolve(p)));
  if (rendertGerade(datei)) throw Error('Blender rendert diese Szene gerade. Bitte zuerst abbrechen.');
  let frei = 0, dateien = 0;
  /** Eine einzelne Datei löschen (nie einen Ordner, nie über eine Verknüpfung hinweg). */
  const weg = (f, pflicht) => {
    let st;
    try { st = fs.lstatSync(f); } catch { return; }
    if (!st.isFile()) { if (pflicht) throw Error('Das ist keine Datei: ' + f); return; }
    try { fs.rmSync(f); frei += st.size; dateien++; }
    catch (e) { if (pflicht) throw Error(['EBUSY', 'EPERM', 'EACCES'].includes(e.code) ? 'Die Datei wird gerade verwendet. Bitte Blender schliessen und erneut versuchen.' : 'Die Datei liess sich nicht löschen: ' + e.message); }
  };
  weg(datei, true); // scheitert das, bleibt alles andere unberührt
  weg(datei + '1');
  weg(datei.replace(/\.blend$/i, '.py'));
  const zu = liste.filter((a) => gleich(a.datei, datei)), hinweise = [];
  let videosWeg = 0;
  for (const a of zu) {
    frei += ordnerGroesse(folgenOrdner(a.id));
    fs.rmSync(folgenOrdner(a.id), { recursive: true, force: true });
    if (mitVideos === true && hatVideo(a)) {
      try { frei += require('./medien.cjs').loesche(a.video, videos).frei; videosWeg++; }
      catch (e) { hinweise.push(a.video + ': ' + e.message); }
    }
  }
  if (zu.length) { liste = liste.filter((a) => !zu.includes(a)); if (zu.some((a) => a.id === letzter)) letzter = null; sichere(); }
  const rest = zuletzt().filter((x) => !gleich(x.datei, datei));
  if (rest.length !== zuletzt().length) { fs.mkdirSync(daten(), { recursive: true }); fs.writeFileSync(zuletztDatei(), JSON.stringify(rest, null, 1)); }
  for (const k of [...infos.keys()]) if (gleich(k, datei)) infos.delete(k);
  if (vorschau && gleich(vorschau.datei, datei)) { fs.rmSync(path.join(daten(), 'Vorschau', vorschau.id + '.png'), { force: true }); vorschau = null; }
  return { geloescht: true, dateien, auftraege: zu.length, videos: videosWeg, frei, hinweise };
}

function raeume(behalte) {
  const o = path.join(daten(), 'Vorschau');
  let namen = [];
  try { namen = fs.readdirSync(o); } catch { return; }
  for (const n of namen) if (n !== behalte + '.png') fs.rmSync(path.join(o, n), { force: true });
}

/** Ein Vorschaubild rendern. Kehrt sofort zurück; der Fortschritt steht in `vorschau`. */
/**
 * 14.2.3 · Vom Studio gebaute Szenen (StudioDaten/Blender/Szenen) rendern immer mit den schnellen Einstellungen aus
 * `schnell()` im Hilfsskript, auch wenn sie vor 14.2.3 mit den Werkseinstellungen von Blender gebaut wurden.
 * Fremde Dateien behalten ihre eigenen Einstellungen.
 */
const eigeneSzene = (datei) => path.dirname(path.resolve(datei)) === path.resolve(path.join(daten(), 'Szenen'));
async function starteVorschau(p, einstellungen, aenderungen) {
  const d = pruefeDatei(p);
  const bekannt = infos.get(d.datei);
  if (!bekannt || bekannt.groesse !== d.groesse || bekannt.geaendert !== d.geaendert) throw Error('Die Datei wurde geändert oder noch nicht geöffnet. Bitte das Projekt neu öffnen.');
  const e = B.pruefe(einstellungen, bekannt.info);
  const liste140 = B140.pruefe(aenderungen, bekannt.info.szenen.find((s) => s.name === e.szene));
  frei();
  const id = randomUUID(), ziel = path.join(daten(), 'Vorschau', id + '.png');
  fs.mkdirSync(path.dirname(ziel), { recursive: true });
  const v = vorschau = { id, zustand: 'laeuft', datei: d.datei, bild: e.bild, engine: e.engine, sample: null, von: null, rest: null, beginn: Date.now(), sekunden: null, fehler: null, breite: null, hoehe: null, aenderungen: liste140.length, hinweise: [], rechnet: null };
  const auftrag = { datei: d.datei, szene: e.szene, engine: e.engine, geraet: e.geraet, schnell: eigeneSzene(d.datei), bild: e.bild, halb: e.halb, mass: B.AUFLOESUNGEN[e.aufloesung].mass, ziel, bereich: [e.start, e.ende], aenderungen: liste140 };
  const arbeit = starte('bild', auftrag, {
    skripte: e.skripte,
    beiZeile: (g) => { if (g.art === 'bild' && g.von) { v.sample = g.sample; v.von = g.von; v.rest = g.rest; } else if (g.art === 'meldung' && g.daten && g.daten.rechnet) v.rechnet = B.rechnet(g.daten.rechnet); },
  });
  arbeit.then((r) => {
    v.sekunden = Math.round((Date.now() - v.beginn) / 100) / 10;
    const fehler = r.meldungen.find((m) => m.fehler), fertig = r.meldungen.find((m) => m.fertig);
    v.hinweise = hinweise140(r.meldungen);
    if (r.abgebrochen) v.zustand = 'abgebrochen';
    else if (fehler) { v.zustand = 'fehler'; v.fehler = String(fehler.fehler).slice(0, 400); }
    else if (fertig && fs.existsSync(ziel)) { v.zustand = 'fertig'; v.breite = fertig.breite | 0; v.hoehe = fertig.hoehe | 0; raeume(id); }
    else { v.zustand = 'fehler'; v.fehler = 'Blender hat kein Bild geliefert (Ende mit Code ' + r.code + ').' + (r.protokoll.length ? '\n' + letzte(r.protokoll) : ''); }
    if (v.zustand !== 'fertig') fs.rmSync(ziel, { force: true });
  }, (err) => { v.zustand = 'fehler'; v.fehler = err.message; }).then(() => setImmediate(weiter));
  return { id };
}
function abbrechen() {
  if (!lauf) return false;
  beende(lauf);
  return true;
}
const sicht = (v) => v && { id: v.id, zustand: v.zustand, datei: v.datei, bild: v.bild, engine: v.engine, sample: v.sample, von: v.von, rest: v.rest, sekunden: v.zustand === 'laeuft' ? Math.round((Date.now() - v.beginn) / 100) / 10 : v.sekunden, fehler: v.fehler, breite: v.breite, hoehe: v.hoehe, aenderungen: v.aenderungen || 0, hinweise: v.hinweise || [], rechnet: v.rechnet || null };

// ───────────── Bereich rendern (12.1) und Warteschlange (12.2) ─────────────
let videos = path.join(__dirname, 'Videos');
const folgenOrdner = (id) => path.join(daten(), 'Folgen', id);
const auftraegeDatei = () => path.join(daten(), 'auftraege.json');
const altDatei = () => path.join(daten(), 'auftrag.json'); // 12.1 kannte genau einen Auftrag
const FELDER = ['id', 'datei', 'groesse', 'geaendert', 'szene', 'engine', 'aufloesung', 'mass', 'start', 'ende', 'schritt', 'fps', 'bilder', 'skripte', 'behalten', 'zustand', 'fehler', 'video', 'breite', 'hoehe', 'erstellt', 'sekunden', 'ton', 'hinweis', 'aenderungen', 'geraet'];
const tonDatei = (id) => path.join(folgenOrdner(id), 'ton.wav');
const ZUSTAENDE = ['wartet', 'laeuft', 'fertig', 'abgebrochen', 'unterbrochen', 'fehler'];
const OFFEN = ['wartet', 'unterbrochen']; // diese Aufträge nimmt die Warteschlange der Reihe nach
const naechster = () => liste.find((a) => OFFEN.includes(a.zustand)) || null;
function sichere() {
  fs.mkdirSync(daten(), { recursive: true });
  const aus = { auftraege: liste.map((a) => Object.fromEntries(FELDER.map((k) => [k, a[k] ?? null]))) };
  fs.writeFileSync(auftraegeDatei() + '.tmp', JSON.stringify(aus, null, 1));
  fs.renameSync(auftraegeDatei() + '.tmp', auftraegeDatei());
  fs.rmSync(altDatei(), { force: true });
}
const gueltig = (a) => !!a && typeof a === 'object' && UUID.test(a.id) && B.pfadGueltig(a.datei) && Number.isInteger(a.start) && Number.isInteger(a.ende) && a.ende >= a.start
  && Number.isInteger(a.schritt) && a.schritt > 0 && Number.isInteger(a.bilder) && a.bilder > 0 && ZUSTAENDE.includes(a.zustand) && Object.hasOwn(B.ENGINES, a.engine) && Number(a.fps) > 0;
let geladen = false;
/**
 * Die Aufträge der letzten Sitzung holen. Lief einer beim Beenden noch, gilt er als unterbrochen.
 * Die Warteschlange steht nach einem Neustart still, bis sie wieder gestartet wird.
 */
function lade() {
  if (geladen) return;
  geladen = true; liste = []; schlange = false; letzter = null;
  let roh = [], gelesen = false;
  try { roh = JSON.parse(fs.readFileSync(auftraegeDatei(), 'utf8')).auftraege; gelesen = Array.isArray(roh); }
  catch { try { roh = [JSON.parse(fs.readFileSync(altDatei(), 'utf8'))]; gelesen = true; } catch { /* keine Aufträge */ } }
  for (const a of Array.isArray(roh) ? roh : []) {
    if (!gueltig(a) || liste.length >= B.GRENZEN.auftraege || liste.some((x) => x.id === a.id)) continue;
    if (a.zustand === 'laeuft') { a.zustand = 'unterbrochen'; a.fehler = null; }
    if (!Array.isArray(a.aenderungen)) a.aenderungen = []; // Aufträge aus der Zeit vor 14.0
    liste.push(a);
  }
  raeumeReste(gelesen);
}
/**
 * Reste früherer Sitzungen entfernen (12.3): Einzelbilder ohne Auftrag, liegen gebliebene Auftragsdateien
 * und halbe Videos. Einzelbilder nur, wenn die Auftragsliste lesbar war; sonst bleibt alles liegen.
 */
function raeumeReste(listeGelesen) {
  const alt = (f) => { try { return Date.now() - fs.statSync(f).mtimeMs > 3600000; } catch { return false; } };
  const namen = (o) => { try { return fs.readdirSync(o); } catch { return []; } };
  let weg = 0;
  if (listeGelesen) for (const n of namen(path.join(daten(), 'Folgen'))) if (UUID.test(n) && !liste.some((a) => a.id === n)) { fs.rmSync(folgenOrdner(n), { recursive: true, force: true }); weg++; }
  for (const n of namen(daten())) if (/^auftrag-[a-f0-9-]{36}\.json$/.test(n) && alt(path.join(daten(), n))) { fs.rmSync(path.join(daten(), n), { force: true }); weg++; }
  for (const n of namen(videos)) if (/^[a-f0-9-]{36}\.part$/.test(n) && UUID.test(n.slice(0, 36)) && alt(path.join(videos, n))) { fs.rmSync(path.join(videos, n), { force: true }); weg++; }
  return weg;
}
/** Freier Platz in Bytes auf den Laufwerken von StudioDaten und Videos (der kleinere Wert), oder null. */
function freierPlatz() {
  if (/^\d+$/.test(process.env.KODINI_BLENDER_FREI || '')) return Number(process.env.KODINI_BLENDER_FREI); // Prüfhilfe für die Tests
  let min = null;
  for (let o of [daten(), videos]) {
    try {
      while (!fs.existsSync(o) && path.dirname(o) !== o) o = path.dirname(o);
      const s = fs.statfsSync(o), f = Number(s.bavail) * Number(s.bsize);
      if (Number.isFinite(f) && (min === null || f < min)) min = f;
    } catch { /* Laufwerk nicht abfragbar */ }
  }
  return min;
}
let ffmpegDa = null, ffmpegZeit = 0;
/** Ist FFmpeg erreichbar? Das Ergebnis gilt eine Minute. */
function hatFfmpeg() {
  if (ffmpegDa !== null && Date.now() - ffmpegZeit < 60000) return Promise.resolve(ffmpegDa);
  return new Promise((fertig) => execFile('ffmpeg', ['-version'], { windowsHide: true, timeout: 10000 }, (err) => { ffmpegDa = !err; ffmpegZeit = Date.now(); fertig(ffmpegDa); }));
}
/** Bytes aller Dateien eines Ordners (nicht rekursiv). */
function ordnerGroesse(o) {
  let n = 0;
  try { for (const e of fs.readdirSync(o)) { try { n += fs.statSync(path.join(o, e)).size; } catch { /* eben gelöscht */ } } } catch { /* kein Ordner */ }
  return n;
}
/** Ein PNG gilt als vollständig, wenn es mit dem Schlussblock IEND endet. */
function pngGanz(datei) {
  try {
    const st = fs.statSync(datei);
    if (st.size < 45) return false;
    const fd = fs.openSync(datei, 'r'), b = Buffer.alloc(12);
    try { fs.readSync(fd, b, 0, 12, st.size - 12); } finally { fs.closeSync(fd); }
    return b.toString('latin1', 4, 8) === 'IEND';
  } catch { return false; }
}
/** Fertige Bilder eines Auftrags zählen. Unvollständige Dateien (harter Abbruch) werden entfernt. */
function pruefeFolge(a) {
  const da = new Set(), o = folgenOrdner(a.id);
  for (const n of B.bildnummern(a.start, a.ende, a.schritt)) {
    const f = path.join(o, B.bildname(n));
    if (!fs.existsSync(f)) continue;
    if (pngGanz(f)) da.add(n); else fs.rmSync(f, { force: true });
  }
  return da;
}
/** PNG-Folge an FFmpeg geben und das MP4 in den Ordner Videos legen. */
async function baueVideo(a, ton) {
  const name = B.videoname(a.datei, a.id), tmp = path.join(videos, a.id + '.part');
  fs.mkdirSync(videos, { recursive: true });
  fs.rmSync(tmp, { force: true });
  // Mit Ton: das WAV aus Blender als zweite Eingabe, als AAC ins MP4, auf die Länge der Bilder begrenzt.
  const tonArgs = ton ? [['-i', ton], ['-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-b:a', '192k', '-t', (a.bilder / a.fps).toFixed(4)]] : [[], ['-an']];
  const kind = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(a.fps), '-c:v', 'png', '-i', 'pipe:0', ...tonArgs[0], ...tonArgs[1],
    '-vf', 'scale=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-threads', '4', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-f', 'mp4', tmp],
  { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  const l = lauf = { art: 'video', kind, abgebrochen: false };
  let log = '';
  kind.stderr.on('data', (b) => { log = (log + b).slice(-600); });
  kind.stdin.on('error', () => {});
  const ende = new Promise((fertig, fehler) => { kind.on('error', fehler); kind.on('close', fertig); });
  try {
    try {
      const platz = () => new Promise((weiter) => { const los = () => { kind.stdin.off('drain', los); kind.off('close', los); weiter(); }; kind.stdin.once('drain', los); kind.once('close', los); });
      aussen: for (const n of B.bildnummern(a.start, a.ende, a.schritt)) {
        for await (const stueck of fs.createReadStream(path.join(folgenOrdner(a.id), B.bildname(n)))) {
          if (kind.exitCode !== null || l.abgebrochen) break aussen;
          if (!kind.stdin.write(stueck)) await platz();
        }
      }
      kind.stdin.end();
    } catch (e) { if (kind.exitCode === null && !l.abgebrochen) { beende(l); l.abgebrochen = false; log += '\n' + e.message; } }
    let code;
    try { code = await ende; } catch (e) { throw Error(e.code === 'ENOENT' ? 'FFmpeg wurde nicht gefunden. Die Bilder sind fertig; nach der Installation von FFmpeg «Fortsetzen» wählen.' : 'FFmpeg liess sich nicht starten: ' + e.message); }
    if (l.abgebrochen) { const e = Error('abgebrochen'); e.abbruch = true; throw e; }
    if (code !== 0 || !fs.existsSync(tmp)) throw Error('FFmpeg konnte das Video nicht schreiben.' + (log.trim() ? '\n' + log.trim().slice(-300) : ''));
    fs.renameSync(tmp, path.join(videos, name));
    return name;
  } finally {
    if (lauf === l) lauf = null;
    fs.rmSync(tmp, { force: true });
  }
}
/** Einen Auftrag ausführen: fehlende Bilder rendern, dann das Video bauen. Läuft im Hintergrund. */
async function rendere(a) {
  const nummern = new Set(B.bildnummern(a.start, a.ende, a.schritt));
  Object.assign(a, { zustand: 'laeuft', phase: 'bilder', fehler: null, hinweis: null, zeiten: [], bild: null, sample: null, von: null, letztes: null, beginn: Date.now(), vorhanden: pruefeFolge(a), platzStopp: false, belegtBytes: null, rechnen: [] });
  const tonDa = () => { try { return fs.statSync(tonDatei(a.id)).size > 44; } catch { return false; } };
  let tonFehler = null, gezaehlt = 0;
  sichere();
  try {
    if (a.vorhanden.size) a.letztes = Math.max(...a.vorhanden);
    if (a.vorhanden.size < a.bilder || (a.ton && !tonDa())) {
      fs.mkdirSync(folgenOrdner(a.id), { recursive: true });
      let t0 = Date.now(), erstes = true, tSample = null;
      const r = await starte('folge', { datei: a.datei, szene: a.szene, engine: a.engine, geraet: a.geraet || 'datei', schnell: eigeneSzene(a.datei), mass: a.mass, start: a.start, ende: a.ende, ordner: folgenOrdner(a.id), tonDatei: a.ton ? tonDatei(a.id) : null, aenderungen: a.aenderungen || [] }, {
        skripte: a.skripte,
        beiZeile: (g) => {
          if (g.art === 'meldung') { if (g.daten && g.daten.tonFehler) tonFehler = String(g.daten.tonFehler).slice(0, 200); if (g.daten && g.daten.rechnet) a.rechnet = B.rechnet(g.daten.rechnet); }
          else if (g.art === 'bild') { a.bild = g.bild; a.sample = g.sample; a.von = g.von; if (g.von && tSample === null) tSample = Date.now(); }
          else if (g.art === 'gespeichert') {
            const n = B.bildAusPfad(g.pfad);
            if (n === null || !nummern.has(n)) return;
            const jetzt = Date.now();
            // Das erste Bild eines Laufs zählt nicht: darin steckt die Ladezeit von Blender.
            if (!erstes) a.zeiten.push((jetzt - t0) / 1000);
            // 14.2.2 · Anteil des eigentlichen Rechnens (ab dem ersten Sample); der Rest je Bild ist Vorbereitung der Szene.
            if (!erstes && tSample !== null) a.rechnen.push((jetzt - tSample) / 1000);
            tSample = null;
            erstes = false; t0 = jetzt;
            a.vorhanden.add(n); a.letztes = n; a.sample = a.von = null;
            // Gemessene Bildgrösse verbessert die Platzschätzung; wird der Platz knapp, hält das Studio an, bevor das Laufwerk voll ist.
            try { const gr = fs.statSync(g.pfad).size; gezaehlt++; a.jeBildBytes = a.jeBildBytes ? a.jeBildBytes + (gr - a.jeBildBytes) / Math.min(gezaehlt, 20) : gr; } catch { /* Bild eben nicht lesbar */ }
            if (gezaehlt % 5 === 0) { const f = freierPlatz(); if (f !== null && f < B.MINDEST_FREI / 2 && lauf) { a.platzStopp = true; beende(lauf); } }
          }
        },
      });
      a.vorhanden = pruefeFolge(a);
      const h140 = hinweise140(r.meldungen);
      if (h140.length) a.hinweis140 = h140.join(' ');
      if (a.platzStopp) {
        a.zustand = 'fehler';
        a.fehler = 'Angehalten, weil der Speicherplatz fast aufgebraucht ist (' + B.groesseText(freierPlatz() ?? 0) + ' frei). ' + a.vorhanden.size + ' von ' + a.bilder + ' Bildern sind fertig.\nBitte Platz schaffen und «Fortsetzen» wählen.';
        return;
      }
      if (r.abgebrochen) { a.zustand = 'abgebrochen'; return; }
      const f = r.meldungen.find((m) => m.fehler);
      if (f) { a.zustand = 'fehler'; a.fehler = String(f.fehler).slice(0, 400); return; }
      if (a.vorhanden.size < a.bilder) {
        a.zustand = 'fehler';
        a.fehler = 'Blender endete vorzeitig nach ' + a.vorhanden.size + ' von ' + a.bilder + ' Bildern (Code ' + r.code + ').' + (r.protokoll.length ? '\n' + letzte(r.protokoll) : '');
        return;
      }
    }
    a.phase = 'video'; a.bild = a.sample = a.von = null;
    const mitTon = a.ton && tonDa();
    if (a.ton && !mitTon) a.hinweis = 'Der Ton der Szene liess sich nicht schreiben' + (tonFehler ? ' (' + tonFehler + ')' : '') + '. Das Video hat keinen Ton.';
    if (a.hinweis140) a.hinweis = (a.hinweis ? a.hinweis + ' ' : '') + a.hinweis140;
    a.video = await baueVideo(a, mitTon ? tonDatei(a.id) : null);
    a.zustand = 'fertig';
    if (!a.behalten) { fs.rmSync(folgenOrdner(a.id), { recursive: true, force: true }); a.vorhanden = null; a.letztes = null; }
  } catch (e) {
    a.zustand = e.abbruch ? 'abgebrochen' : 'fehler';
    a.fehler = e.abbruch ? null : e.message;
  } finally {
    a.phase = null; a.bild = a.sample = a.von = null;
    a.sekunden = Math.round((a.sekunden || 0) + (Date.now() - a.beginn) / 1000);
    sichere();
  }
}
/** Einen Auftrag ausführen. Vorher wird geprüft, ob die .blend-Datei noch dieselbe ist. */
async function laufe(a) {
  letzter = a.id;
  try {
    const d = pruefeDatei(a.datei);
    if (d.groesse !== a.groesse || d.geaendert !== a.geaendert) throw Error('Die .blend-Datei wurde seit dem Einreihen geändert. Bitte das Projekt neu öffnen und neu einreihen.');
  } catch (e) { a.zustand = 'fehler'; a.fehler = e.message; sichere(); return; }
  const f = freierPlatz();
  if (f !== null && f < B.MINDEST_FREI) {
    a.zustand = 'fehler'; a.platzStopp = true;
    a.fehler = 'Auf dem Laufwerk des Studios sind nur noch ' + B.groesseText(f) + ' frei. Das Studio rendert erst ab ' + B.groesseText(B.MINDEST_FREI) + ' freiem Platz.\nBitte Platz schaffen und «Fortsetzen» wählen.';
    sichere(); return;
  }
  a.platzStopp = false;
  await rendere(a);
  letzter = a.id; // der eben beendete Auftrag steht in der grossen Anzeige, auch wenn inzwischen weitere eingereiht wurden
}
/**
 * Den nächsten Auftrag starten, wenn Blender frei ist: den genannten, sonst (bei laufender Warteschlange)
 * den ersten wartenden. Ein Fehler hält die Warteschlange nicht an, ein Abbruch von Hand schon.
 */
function weiter(a) {
  lade();
  if (belegt()) return;
  const n = a && a.id ? a : (schlange ? naechster() : null);
  if (!n) { schlange = false; return; }
  // Bei Platzmangel würde jeder weitere Auftrag gleich scheitern: auch dann steht die Warteschlange.
  laufe(n).catch(() => {}).then(() => { if (n.zustand === 'abgebrochen' || n.platzStopp) schlange = false; setImmediate(weiter); });
}
/**
 * Einen Bildbereich als Auftrag anlegen. Kehrt sofort zurück; der Fortschritt steht im Auftrag.
 * `warten` true: nur einreihen. Sonst startet der Auftrag sofort; arbeitet Blender schon, kommt er
 * in die Warteschlange und startet danach von selbst.
 */
async function starteRender(p, einstellungen, behalten, warten, aenderungen) {
  lade();
  const d = pruefeDatei(p);
  const bekannt = infos.get(d.datei);
  if (!bekannt || bekannt.groesse !== d.groesse || bekannt.geaendert !== d.geaendert) throw Error('Die Datei wurde geändert oder noch nicht geöffnet. Bitte das Projekt neu öffnen.');
  const e = B.pruefe(einstellungen, bekannt.info);
  const szene = bekannt.info.szenen.find((s) => s.name === e.szene);
  const liste140 = B140.pruefe(aenderungen, szene);
  if (!szene.kamera && !liste140.some((x) => x.art === 'kamerakreis' || (x.art === 'kamera' && x.werte.aktiv))) throw Error('Die Szene «' + szene.name + '» hat keine Kamera. Bitte in Blender eine Kamera als aktive Kamera setzen.');
  const bilder = B.umfang(e, szene).bilder;
  if (bilder > 100000) throw Error('Der Bereich hat ' + bilder + ' Bilder. Mehr als 100 000 Bilder rendert das Studio nicht in einem Auftrag.');
  const voll = () => { if (liste.length >= B.GRENZEN.auftraege) throw Error('Die Warteschlange hat schon ' + B.GRENZEN.auftraege + ' Aufträge. Bitte zuerst erledigte Aufträge entfernen.'); };
  voll();
  const blender = await finde();
  if (!blender) throw Error('Blender wurde nicht gefunden. Bitte Blender installieren oder den Pfad in der Umgebungsvariable KODINI_BLENDER angeben.');
  if (!blender.genug) throw Error('Gefunden wurde ' + blender.version + '. Die Arbeitsfläche braucht Blender ' + B.MINDEST.join('.') + ' oder neuer.');
  voll();
  const mass = B.masse(e.aufloesung, szene);
  const a = {
    id: randomUUID(), datei: d.datei, groesse: d.groesse, geaendert: d.geaendert, szene: e.szene, engine: e.engine, geraet: e.geraet, aufloesung: e.aufloesung,
    mass: B.AUFLOESUNGEN[e.aufloesung].mass, start: e.start, ende: e.ende, schritt: szene.schritt, fps: szene.fps, bilder, skripte: e.skripte,
    behalten: behalten === true, ton: e.ton, hinweis: null, zustand: 'wartet', fehler: null, video: null, breite: mass[0], hoehe: mass[1], erstellt: Date.now(), sekunden: 0, aenderungen: liste140,
  };
  liste.push(a); letzter = a.id;
  merke(d.datei, { szene: e.szene, aufloesung: e.aufloesung, start: e.start, ende: e.ende, engine: e.engine, geraet: e.geraet, skripte: e.skripte, behalten: a.behalten, ton: e.ton });
  const eingereiht = warten === true || belegt();
  if (warten !== true && eingereiht) schlange = true;
  sichere();
  if (!eingereiht) weiter(a);
  return { id: a.id, eingereiht };
}
const FORTSETZBAR = ['abgebrochen', 'fehler', 'unterbrochen'];
const finde1 = (id) => liste.find((a) => a.id === id) || null;
/**
 * Einen abgebrochenen, unterbrochenen oder fehlgeschlagenen Auftrag fortsetzen: nur fehlende Bilder werden gerendert.
 * Arbeitet Blender gerade, wartet der Auftrag in der Warteschlange.
 */
async function fortsetzen(id) {
  lade();
  const a = finde1(id);
  if (!a) throw Error('Diesen Auftrag gibt es nicht mehr.');
  if (!FORTSETZBAR.includes(a.zustand)) throw Error('Dieser Auftrag lässt sich nicht fortsetzen.');
  const d = pruefeDatei(a.datei);
  if (d.groesse !== a.groesse || d.geaendert !== a.geaendert) throw Error('Die .blend-Datei wurde seit dem Start geändert. Fertige Bilder passen nicht mehr dazu. Bitte das Projekt neu öffnen und neu rendern.');
  letzter = a.id;
  if (belegt()) { a.zustand = 'wartet'; a.fehler = null; schlange = true; sichere(); return { id: a.id, eingereiht: true }; }
  weiter(a);
  return { id: a.id, eingereiht: false };
}
/** Auftrag und seine Bilder entfernen. Ein fertiges Video in der Videothek bleibt. */
function verwerfe(id) {
  lade();
  const a = finde1(id);
  if (!a) return false;
  if (a.zustand === 'laeuft') throw Error('Der Auftrag läuft noch. Bitte zuerst abbrechen.');
  fs.rmSync(folgenOrdner(a.id), { recursive: true, force: true });
  liste = liste.filter((x) => x !== a);
  sichere();
  return true;
}
/** Alle fertigen Aufträge aus der Liste nehmen (samt behaltenen Einzelbildern). Die Videos bleiben. */
function raeumeFertige() {
  lade();
  const weg = liste.filter((a) => a.zustand === 'fertig');
  for (const a of weg) fs.rmSync(folgenOrdner(a.id), { recursive: true, force: true });
  liste = liste.filter((a) => a.zustand !== 'fertig');
  if (weg.length) sichere();
  return weg.length;
}
/** Behaltene Einzelbilder fertiger Aufträge löschen. Aufträge und Videos bleiben. Liefert die frei gewordenen Bytes. */
function loescheBilder() {
  lade();
  let frei = 0;
  for (const a of liste) {
    if (a.zustand !== 'fertig' || !fs.existsSync(folgenOrdner(a.id))) continue;
    frei += ordnerGroesse(folgenOrdner(a.id));
    fs.rmSync(folgenOrdner(a.id), { recursive: true, force: true });
    a.vorhanden = null; a.letztes = null; a.belegtBytes = null; a.behalten = false;
  }
  if (frei) sichere();
  return frei;
}
/** Einen wartenden Auftrag um einen Platz nach vorn (-1) oder hinten (1) rücken. */
function verschiebe(id, um) {
  lade();
  if (um !== -1 && um !== 1) throw Error('Richtung ungültig.');
  const offen = liste.filter((a) => OFFEN.includes(a.zustand)), i = offen.findIndex((a) => a.id === id);
  if (i < 0) throw Error('Nur wartende Aufträge lassen sich verschieben.');
  const j = i + um;
  if (j < 0 || j >= offen.length) return false;
  const x = liste.indexOf(offen[i]), y = liste.indexOf(offen[j]);
  [liste[x], liste[y]] = [liste[y], liste[x]];
  sichere();
  return true;
}
/** Warteschlange starten oder anhalten. Anhalten lässt den laufenden Auftrag zu Ende rendern. */
function setzeSchlange(an) {
  lade();
  if (an === true) {
    if (!naechster()) throw Error('In der Warteschlange wartet kein Auftrag.');
    schlange = true; weiter();
  } else schlange = false;
  return schlange;
}
function sichtAuftrag(a) {
  if (!a) return null;
  if (!a.vorhanden) a.vorhanden = a.zustand === 'fertig' && !fs.existsSync(folgenOrdner(a.id)) ? null : pruefeFolge(a);
  const fertig = a.vorhanden ? a.vorhanden.size : a.bilder;
  if (a.vorhanden && a.letztes == null && a.vorhanden.size) a.letztes = Math.max(...a.vorhanden);
  const z = a.zustand === 'laeuft' && a.phase === 'bilder' ? B.restzeit(a.zeiten || [], a.bilder - fertig) : null;
  const offen = OFFEN.includes(a.zustand);
  // Platz: was der Rest des Auftrags noch braucht, und was liegen gebliebene Einzelbilder eines fertigen Auftrags belegen
  const bedarf = a.zustand === 'fertig' ? 0 : B.platzBedarf(a.breite, a.hoehe, a.bilder - fertig, a.jeBildBytes).bilder + B.platzBedarf(a.breite, a.hoehe, a.bilder).video;
  if (a.zustand === 'fertig' && a.vorhanden && a.belegtBytes == null) a.belegtBytes = ordnerGroesse(folgenOrdner(a.id));
  return {
    geraet: a.geraet || 'datei', rechnet: a.rechnet || null,
    ton: a.ton === true, hinweis: a.hinweis || null, aenderungen: Array.isArray(a.aenderungen) ? a.aenderungen.length : 0, bedarf, belegt: a.zustand === 'fertig' && a.vorhanden ? a.belegtBytes || 0 : 0,
    id: a.id, zustand: a.zustand, phase: a.phase || null, datei: a.datei, szene: a.szene, engine: a.engine, start: a.start, ende: a.ende,
    bilder: a.bilder, fertig, bild: a.bild ?? null, sample: a.sample ?? null, von: a.von ?? null, letztes: a.vorhanden && a.letztes != null ? a.letztes : null,
    jeBild: z ? z.jeBild : null, rest: z ? z.rest : null, rechnen: z && a.rechnen && a.rechnen.length ? Math.min(z.jeBild, B.restzeit(a.rechnen, 0).jeBild) : null, sekunden: a.zustand === 'laeuft' ? Math.round((a.sekunden || 0) + (Date.now() - a.beginn) / 1000) : a.sekunden || 0,
    fehler: a.fehler || null, video: a.video || null, breite: a.breite, hoehe: a.hoehe, fps: a.fps, behalten: !!a.behalten, fortsetzbar: FORTSETZBAR.includes(a.zustand),
    platz: offen ? liste.filter((x) => OFFEN.includes(x.zustand)).indexOf(a) + 1 : null,
  };
}
/** Der Auftrag für die grosse Anzeige: der laufende, sonst der zuletzt angefasste. */
function aktueller() {
  lade();
  return laufender() || finde1(letzter) || liste[liste.length - 1] || null;
}
const sichtSchlange = () => { lade(); return { aktiv: schlange, offen: liste.filter((a) => OFFEN.includes(a.zustand)).length, anzahl: liste.length }; };

// Etappe 13.4 · Blender führt seine Aufträge selbst (gespeicherte Liste, Warteschlange, Fortsetzen). Das gemeinsame
// Register (auftraege134.cjs) liest diese Liste nur mit, damit das Studio alle Renderaufträge an einer Stelle zeigt.
require('./auftraege134.cjs').quelle('blender', {
  liste() {
    lade();
    return liste.map((a) => {
      const s = sichtAuftrag(a);
      let was = '';
      if (s.zustand === 'laeuft') was = s.phase === 'bilder' ? 'Bild ' + Math.min(s.bilder, s.fertig + 1) + ' von ' + s.bilder + (s.rest != null ? ' · noch etwa ' + B.zeitText(s.rest) : '') : 'Video wird gebaut';
      else if (s.zustand === 'wartet' && s.platz) was = 'Platz ' + s.platz + ' in der Warteschlange';
      else if (s.zustand !== 'wartet') was = s.fertig + ' von ' + s.bilder + ' Bildern' + (s.sekunden ? ' · Rechenzeit ' + B.zeitText(s.sekunden) : '');
      return {
        id: s.id, art: 'blender', titel: path.basename(s.datei) + ' · Bilder ' + s.start + ' bis ' + s.ende, zustand: s.zustand, anteil: s.bilder ? s.fertig / s.bilder : null, text: was,
        beginn: a.beginn || a.erstellt || 0, ende: null, datei: s.video || '', fehler: s.fehler || '', abbrechbar: s.zustand === 'laeuft',
      };
    });
  },
  abbrechen(id) { const a = laufender(); return !!a && a.id === id && abbrechen(); },
});

// ───────────── Routen ─────────────
async function rumpf(req) {
  let text = '';
  req.setEncoding('utf8');
  for await (const teil of req) { text += teil; if (text.length > 120000) throw Error('Anfrage zu gross.'); }
  try { const j = JSON.parse(text || '{}'); if (j === null || typeof j !== 'object') throw 0; return j; } catch { throw Error('Anfrage unlesbar.'); }
}
module.exports = async function blender120(req, res, url, ordnerVideos) {
  if (ordnerVideos) videos = ordnerVideos;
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
  if (route === '/blender140.js') {
    if (req.method !== 'GET') return false;
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); res.end(fs.readFileSync(path.join(__dirname, 'blender140.js'))); return true;
  }
  if (route === '/blender141.js') {
    if (req.method !== 'GET') return false;
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); res.end(fs.readFileSync(path.join(__dirname, 'blender141.js'))); return true;
  }
  if (route === '/blender143.js') {
    if (req.method !== 'GET') return false;
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); res.end(fs.readFileSync(path.join(__dirname, 'blender143.js'))); return true;
  }
  if (!route.startsWith('/blender120/')) return false;
  const sende = (aus, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(aus)); return true; };
  const teil = route.slice(12);
  try {
    if (req.method === 'GET' && teil === 'bilder') return sende({ bilder: bilder(), grenzen: BILD });
    const bm = /^bilddatei\/([^/\\]{1,60})\.png$/.exec(teil);
    if (req.method === 'GET' && bm) {
      let name = ''; try { name = decodeURIComponent(bm[1]); } catch { /* bleibt leer */ }
      const b = bilder().find((x) => x.name === name);
      if (!b) return sende({ error: 'Bild nicht vorhanden.' }, 404);
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': b.groesse });
      fs.createReadStream(bildDatei(b.name)).pipe(res); return true;
    }
    if (req.method === 'POST' && teil === 'bild') {
      // Das PNG kommt als Rumpf der Anfrage, der Dateiname in der Adresse (?name=…).
      if (req.headers.origin !== url || !String(req.headers['content-type'] || '').startsWith('image/png')) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
      if (Number(req.headers['content-length']) > BILD.bytes) return sende({ error: 'Die Datei ist grösser als 25 MB.' }, 413);
      const teile = []; let n = 0;
      for await (const t of req) { n += t.length; if (n <= BILD.bytes) teile.push(t); else teile.length = 0; }
      if (n > BILD.bytes) return sende({ error: 'Die Datei ist grösser als 25 MB.' }, 413);
      let name = ''; try { name = new URLSearchParams(req.url.split('?')[1] || '').get('name') || ''; } catch { /* ohne Namen */ }
      return sende({ bild: speichereBild(name, Buffer.concat(teile)), bilder: bilder() });
    }
    if (req.method === 'GET' && teil === 'szenen') return sende({ szenen: szenen(), ordner: szenenOrdner() }); // Löschen
    if (req.method === 'GET' && teil === 'stand') {
      lade();
      const b = await finde(), sichten = liste.map(sichtAuftrag);
      return sende({ frei: freierPlatz(), ffmpeg: await hatFfmpeg(), belegt: sichten.reduce((n, a) => n + a.belegt, 0), ordner: path.join(daten(), 'Folgen'),
        blender: b && { version: b.version, pfad: b.pfad, genug: b.genug }, mindest: B.MINDEST.join('.'), zuletzt: zuletzt(), beschaeftigt: belegt() || (schlange && !!naechster()), vorschau: sicht(vorschau), auftrag: sichtAuftrag(aktueller()), auftraege: sichten, schlange: sichtSchlange() });
    }
    const m = /^bild\/([a-f0-9-]{36})\.png$/.exec(teil);
    if (req.method === 'GET' && m && UUID.test(m[1])) {
      const datei = path.join(daten(), 'Vorschau', m[1] + '.png');
      if (!fs.existsSync(datei)) return sende({ error: 'Bild nicht mehr vorhanden.' }, 404);
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': fs.statSync(datei).size });
      fs.createReadStream(datei).pipe(res); return true;
    }
    const fm = /^folge\/([a-f0-9-]{36})\/(\d{1,7})\.png$/.exec(teil);
    if (req.method === 'GET' && fm && UUID.test(fm[1])) {
      const datei = path.join(folgenOrdner(fm[1]), B.bildname(Number(fm[2])));
      if (!finde1(fm[1]) || !pngGanz(datei)) return sende({ error: 'Bild nicht vorhanden.' }, 404);
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': fs.statSync(datei).size });
      fs.createReadStream(datei).pipe(res); return true;
    }
    if (req.method !== 'POST' || req.headers.origin !== url || !String(req.headers['content-type'] || '').startsWith('application/json')) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
    const p = await rumpf(req);
    if (teil === 'suche') { const b = await finde(true); return sende({ blender: b && { version: b.version, pfad: b.pfad, genug: b.genug } }); }
    if (teil === 'ordner') return sende(ordner(p.pfad));
    if (teil === 'oeffne') return sende(await oeffne(p.datei));
    if (teil === 'neu') return sende(await erstelleSzene(p.plan));
    if (teil === 'skriptvorschau') return sende(await skriptVorschau(p));
    if (teil === 'skriptneu') return sende(await skriptSpeichern(p));
    if (teil === 'vergiss') { if (B.pfadGueltig(p.datei)) vergiss(p.datei); return sende({ zuletzt: zuletzt() }); }
    if (teil === 'vorschau') return sende(await starteVorschau(p.datei, p.einstellungen, p.aenderungen));
    if (teil === 'abbrechen') return sende({ abgebrochen: abbrechen() });
    if (teil === 'render') return sende(await starteRender(p.datei, p.einstellungen, p.behalten, p.warten === true, p.aenderungen));
    if (teil === 'schlange') return sende({ aktiv: setzeSchlange(p.an === true) });
    if (teil === 'verschieben') return sende({ verschoben: verschiebe(String(p.id), p.um) });
    if (teil === 'aufraeumen') return sende({ entfernt: raeumeFertige() });
    if (teil === 'bilderweg') return sende({ frei: loescheBilder() });
    if (teil === 'fortsetzen') return sende(await fortsetzen(String(p.id)));
    if (teil === 'verwerfen') return sende({ verworfen: verwerfe(String(p.id)) });
    if (teil === 'bildweg') return sende({ geloescht: loescheBild(String(p.name)), bilder: bilder() });
    if (teil === 'szeneweg') return sende({ ...loescheSzene(p.datei, p.videos === true), szenen: szenen(), zuletzt: zuletzt() }); // Löschen
    return sende({ error: 'Unbekannte Anfrage.' }, 404);
  } catch (e) {
    return sende({ error: e.message }, 400);
  }
};
Object.assign(module.exports, {
  finde, kandidaten, ordner, oeffne, erstelleSzene, skriptVorschau, skriptSpeichern, starteVorschau, abbrechen, zuletzt, daten, zustand: () => sicht(vorschau), beschaeftigt: belegt,
  starteRender, fortsetzen, verwerfe, auftrag: () => sichtAuftrag(aktueller()), auftraege: () => { lade(); return liste.map(sichtAuftrag); },
  szenen, loescheSzene, bilder, speichereBild, loescheBild, pngInfo, BILD, schlange: sichtSchlange, setzeSchlange, verschiebe, raeumeFertige, loescheBilder, freierPlatz, hatFfmpeg, setzeVideos: (o) => { videos = o; },
  /** Etappe 14.0 · Die gelesene Szene einer geöffneten, seither unveränderten Datei (für /ki/blender), sonst null. */
  szeneBekannt: (datei, name) => { try { const d = pruefeDatei(datei), b = infos.get(d.datei); return b && b.groesse === d.groesse && b.geaendert === d.geaendert ? b.info.szenen.find((s) => s.name === name) || null : null; } catch { return null; } },
  neuLaden: () => { geladen = false; liste = []; schlange = false; letzter = null; },
});
