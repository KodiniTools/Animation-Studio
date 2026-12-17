'use strict';
// Etappe 12.3 · Blender: Ton der Szene im Video, Speicherplatzprüfung, Aufräumen.
// Blender ist die Attrappe aus testhilfe/ (sie schreibt ein echtes WAV), FFmpeg ist echt.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-blender123-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
process.env.KODINI_BLENDER = path.join(__dirname, '..', 'testhilfe', 'attrappe-blender120.cjs');
delete process.env.KODINI_BLENDER_FREI;
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const B = require('../blender120.js');
const M = require('../blender120.cjs');
const wurzel = path.join(__dirname, '..');
const VIDEOS = path.join(TMP, 'Videos');
M.setzeVideos(VIDEOS);
const proj = path.join(TMP, 'Projekte');
fs.mkdirSync(proj, { recursive: true });
const datei = (name, inhalt) => { const p = path.join(proj, name); fs.writeFileSync(p, inhalt); return p; };
const GUT = datei('Klang.blend', 'BLENDER'), STUMM = datei('Stumm.blend', 'STUMM'), LANGSAM = datei('Langsam.blend', 'LANGSAM');
const E = (mehr = {}) => ({ szene: 'Scene', aufloesung: 'hd', start: 1, ende: 12, engine: 'cycles', bild: 1, halb: true, skripte: false, ton: true, ...mehr });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const einer = (id) => M.auftraege().find((a) => a.id === id);
async function ruhe() {
  for (let i = 0; i < 800; i++) { if (!M.beschaeftigt() && !M.auftraege().some((a) => a.zustand === 'laeuft')) return; await warte(25); }
  throw Error('Die Läufe enden nicht: ' + JSON.stringify(M.auftraege().map((a) => [a.zustand, a.fertig])));
}
const folge = (id) => path.join(M.daten(), 'Folgen', id);
const spuren = (video) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name', '-of', 'csv=p=0', path.join(VIDEOS, video)]).toString().trim().split(/\r?\n/).sort();
const dauer = (video, art) => Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', art, '-show_entries', 'stream=duration', '-of', 'csv=p=0', path.join(VIDEOS, video)]).toString().trim());
let ffmpeg = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }
const ohneFfmpeg = ffmpeg ? false : 'FFmpeg ist auf diesem Rechner nicht im PATH';

test('12.3 Regeln: Ton nur wo möglich, Platzbedarf, Grössenangaben', () => {
  const szene = (mehr = {}) => ({ name: 'S', start: 1, ende: 48, schritt: 1, fps: 24, breite: 1920, hoehe: 1080, prozent: 100, engine: 'CYCLES', kamera: 'Camera', samples: 64, ...mehr });
  const info = B.pruefeInfo({ blender: '4.5.0', dateiVersion: '4.5', szene: 'S', szenen: [szene({ ton: true }), szene({ name: 'Leise' }), szene({ name: 'Schritt', ton: true, schritt: 2 }), szene({ name: 'Unsinn', ton: 'ja' })] });
  assert.deepEqual(info.szenen.map((s) => s.ton), [true, false, true, false], 'nur ein echtes true gilt als Ton');
  assert.deepEqual(info.szenen.map(B.tonMoeglich), [true, false, false, false]);
  assert.deepEqual(info.szenen.map((s) => B.vorgabe(s).ton), [true, false, false, false]);
  const e = (mehr) => ({ szene: 'S', aufloesung: 'datei', start: 1, ende: 10, engine: 'cycles', ...mehr });
  assert.equal(B.pruefe(e({ ton: true }), info).ton, true);
  assert.equal(B.pruefe(e({ ton: 'ja' }), info).ton, false);
  assert.equal(B.pruefe(e({}), info).ton, false);
  assert.throws(() => B.pruefe(e({ szene: 'Leise', ton: true }), info), /enthält keinen Ton/);
  assert.throws(() => B.pruefe(e({ szene: 'Schritt', ton: true }), info), /Bildschritt 1/);
  // Platz: 1920 × 1080, 100 Bilder ≈ 311 MB Bilder + 31 MB Video
  const p = B.platzBedarf(1920, 1080, 100);
  assert.deepEqual([p.bilder, p.video, p.summe], [311040000, 31104000, 342144000]);
  assert.equal(B.platzBedarf(1920, 1080, 100, 2000000).bilder, 200000000, 'gemessene Bildgrösse ersetzt die Schätzung');
  assert.equal(B.platzBedarf(3840, 2160, 0).summe, 0);
  assert.equal(B.groesseText(342144000), '326 MB');
  assert.equal(B.groesseText(1288490189), '1,2 GB');
  assert.equal(B.groesseText(53687091200), '50 GB');
  assert.equal(B.groesseText(10), '1 MB');
  assert.equal(B.groesseText(NaN), '–');
  assert.equal(B.MINDEST_FREI, 500 * 1048576);
});

test('12.3 Ton: das Video bekommt die Tonspur der Szene, auf die Länge der Bilder begrenzt', { skip: ohneFfmpeg }, async () => {
  const offen = await M.oeffne(GUT);
  assert.deepEqual(offen.info.szenen.map((s) => s.ton), [true, false]);
  // mit Ton
  const a = await M.starteRender(GUT, E(), false);
  await ruhe();
  let s = einer(a.id);
  assert.deepEqual([s.zustand, s.ton, s.hinweis], ['fertig', true, null], s.fehler || '');
  assert.deepEqual(spuren(s.video), ['aac,audio', 'h264,video']);
  assert.ok(Math.abs(dauer(s.video, 'v:0') - 0.5) < 0.01, '12 Bilder bei 24 Bildern/s');
  assert.ok(Math.abs(dauer(s.video, 'a:0') - 0.5) < 0.06, 'Ton so lang wie das Bild: ' + dauer(s.video, 'a:0'));
  assert.equal(fs.existsSync(folge(a.id)), false, 'Ton-Datei geht mit den Einzelbildern weg');
  // ohne Haken: kein Ton, Blender bekommt keinen Ton-Auftrag
  const b = await M.starteRender(GUT, E({ ton: false }), true);
  await ruhe();
  s = einer(b.id);
  assert.deepEqual([s.zustand, s.ton], ['fertig', false]);
  assert.deepEqual(spuren(s.video), ['h264,video']);
  assert.equal(fs.existsSync(path.join(folge(b.id), 'ton.wav')), false);
  // Szene ohne Ton: Haken wird abgewiesen statt still ignoriert
  await assert.rejects(M.starteRender(GUT, E({ szene: 'Hochformat', start: 10, ende: 12 }), false), /enthält keinen Ton/);
  // Ton lässt sich nicht mischen: Video entsteht trotzdem, mit Hinweis
  await M.oeffne(STUMM);
  const c = await M.starteRender(STUMM, E({ ende: 3 }), false);
  await ruhe();
  s = einer(c.id);
  assert.equal(s.zustand, 'fertig', s.fehler || '');
  assert.match(s.hinweis, /Der Ton der Szene liess sich nicht schreiben \(Error: no audio device\)\. Das Video hat keinen Ton\./);
  assert.deepEqual(spuren(s.video), ['h264,video']);
  // Abbrechen und Fortsetzen: Ton wird nur einmal gemischt und bleibt
  await M.oeffne(LANGSAM);
  const d = await M.starteRender(LANGSAM, E({ ende: 8 }), false);
  for (let i = 0; i < 400 && einer(d.id).fertig < 2; i++) await warte(25);
  M.abbrechen(); await ruhe();
  const wav = path.join(folge(d.id), 'ton.wav'), zeit = fs.statSync(wav).mtimeMs;
  assert.equal(einer(d.id).fertig < 8, true);
  assert.equal(einer(d.id).fertig, fs.readdirSync(folge(d.id)).filter((n) => /\.png$/.test(n)).length, 'die Ton-Datei zählt nicht als Bild');
  await M.fortsetzen(d.id); await ruhe();
  s = einer(d.id);
  assert.equal(s.zustand, 'fertig', s.fehler || '');
  assert.deepEqual(spuren(s.video), ['aac,audio', 'h264,video']);
  assert.ok(zeit > 0);
  // die Einstellung «Ton» wird je Datei gemerkt
  assert.equal((await M.oeffne(GUT)).einst.ton, false);
  assert.equal((await M.oeffne(LANGSAM)).einst.ton, true);
  M.raeumeFertige();
});

test('12.3 Speicherplatz: kein Start bei zu wenig Platz, Anhalten wenn er knapp wird, Warteschlange steht', { skip: ohneFfmpeg }, async () => {
  await ruhe();
  assert.ok(M.freierPlatz() > 0, 'echter Wert des Laufwerks');
  await M.oeffne(GUT); await M.oeffne(LANGSAM);
  // zu wenig Platz vor dem Start
  process.env.KODINI_BLENDER_FREI = String(300 * 1048576);
  assert.equal(M.freierPlatz(), 300 * 1048576);
  const a = await M.starteRender(GUT, E({ ende: 3 }), false, true), b = await M.starteRender(GUT, E({ start: 5, ende: 6 }), false, true);
  M.setzeSchlange(true);
  await ruhe(); await warte(60);
  assert.deepEqual(M.auftraege().map((x) => [x.zustand, x.fertig]), [['fehler', 0], ['wartet', 0]], 'der zweite wird gar nicht erst versucht');
  assert.match(einer(a.id).fehler, /nur noch 300 MB frei\. Das Studio rendert erst ab 500 MB freiem Platz\.\nBitte Platz schaffen und «Fortsetzen» wählen\./);
  assert.equal(M.schlange().aktiv, false);
  assert.equal(einer(a.id).fortsetzbar, true);
  // genug Platz: Fortsetzen und Schlange laufen durch
  delete process.env.KODINI_BLENDER_FREI;
  await M.fortsetzen(a.id); await ruhe();
  M.setzeSchlange(true); await ruhe();
  assert.deepEqual(M.auftraege().map((x) => x.zustand), ['fertig', 'fertig']);
  M.raeumeFertige();
  // Platz wird während des Renderns knapp: angehalten, fertige Bilder bleiben, fortsetzbar
  const c = await M.starteRender(LANGSAM, E({ ende: 30 }), false);
  for (let i = 0; i < 400 && einer(c.id).fertig < 2; i++) await warte(25);
  assert.ok(einer(c.id).bedarf > 0);
  process.env.KODINI_BLENDER_FREI = String(100 * 1048576);
  await ruhe();
  delete process.env.KODINI_BLENDER_FREI;
  let s = einer(c.id);
  assert.equal(s.zustand, 'fehler');
  assert.match(s.fehler, /Angehalten, weil der Speicherplatz fast aufgebraucht ist \(100 MB frei\)\. \d+ von 30 Bildern sind fertig\./);
  assert.ok(s.fertig >= 5 && s.fertig < 30, 'nach höchstens fünf weiteren Bildern: ' + s.fertig);
  assert.equal(fs.readdirSync(folge(c.id)).filter((n) => /\.png$/.test(n)).length, s.fertig);
  await M.fortsetzen(c.id); await ruhe();
  s = einer(c.id);
  assert.deepEqual([s.zustand, s.fertig, s.bedarf], ['fertig', 30, 0], s.fehler || '');
  M.raeumeFertige();
});

test('12.3 Aufräumen: behaltene Einzelbilder löschen, Reste früherer Sitzungen entfernen', { skip: ohneFfmpeg }, async () => {
  await ruhe();
  await M.oeffne(GUT);
  const a = await M.starteRender(GUT, E({ ende: 4 }), true);
  await ruhe();
  const b = await M.starteRender(GUT, E({ start: 5, ende: 6, ton: false }), true, true); // wartet, ohne Bilder
  let s = einer(a.id);
  assert.deepEqual([s.zustand, s.behalten, s.fertig], ['fertig', true, 4]);
  assert.ok(s.belegt > 4 * 60, 'vier Bilder und die Ton-Datei: ' + s.belegt);
  assert.equal(einer(b.id).belegt, 0);
  const frei = M.loescheBilder();
  assert.equal(frei, s.belegt);
  s = einer(a.id);
  assert.deepEqual([s.zustand, s.behalten, s.belegt, s.fertig, s.letztes], ['fertig', false, 0, 4, null]);
  assert.equal(fs.existsSync(folge(a.id)), false);
  assert.ok(fs.existsSync(path.join(VIDEOS, s.video)), 'das Video bleibt');
  assert.equal(M.loescheBilder(), 0);
  // Reste: verwaister Bildordner, alte Auftragsdatei, halbes Video; frische Dateien bleiben
  const alt = new Date(Date.now() - 2 * 3600000);
  const waise = folge('11111111-2222-4333-8444-555555555555');
  fs.mkdirSync(waise, { recursive: true }); fs.writeFileSync(path.join(waise, 'b_0001.png'), 'x');
  fs.mkdirSync(path.join(M.daten(), 'Folgen', 'Eigenes'), { recursive: true });
  const jAlt = path.join(M.daten(), 'auftrag-11111111-2222-4333-8444-555555555555.json'), jNeu = path.join(M.daten(), 'auftrag-21111111-2222-4333-8444-555555555555.json');
  const pAlt = path.join(VIDEOS, '11111111-2222-4333-8444-555555555555.part'), pNeu = path.join(VIDEOS, '21111111-2222-4333-8444-555555555555.part'), fremd = path.join(VIDEOS, 'Urlaub.part');
  for (const f of [jAlt, jNeu, pAlt, pNeu, fremd]) fs.writeFileSync(f, '{}');
  for (const f of [jAlt, pAlt, fremd]) fs.utimesSync(f, alt, alt);
  M.neuLaden();
  assert.deepEqual(M.auftraege().map((x) => x.id), [a.id, b.id]);
  assert.deepEqual([waise, jAlt, pAlt].map((f) => fs.existsSync(f)), [false, false, false]);
  assert.deepEqual([jNeu, pNeu, fremd, path.join(M.daten(), 'Folgen', 'Eigenes'), path.join(VIDEOS, s.video)].map((f) => fs.existsSync(f)), [true, true, true, true, true], 'Frisches und Fremdes bleibt');
  // unlesbare Auftragsliste: Bildordner bleiben liegen
  fs.mkdirSync(waise, { recursive: true });
  const ablage = path.join(M.daten(), 'auftraege.json'), gut = fs.readFileSync(ablage);
  fs.writeFileSync(ablage, 'kaputt');
  M.neuLaden();
  assert.deepEqual(M.auftraege(), []);
  assert.equal(fs.existsSync(waise), true, 'ohne lesbare Liste wird kein Bildordner gelöscht');
  fs.writeFileSync(ablage, gut);
  M.neuLaden();
  assert.equal(M.auftraege().length, 2);
  assert.equal(fs.existsSync(waise), false);
  for (const x of M.auftraege()) M.verwerfe(x.id);
  for (const f of [jNeu, pNeu, fremd]) fs.rmSync(f, { force: true });
});

test('12.3 Routen und Programme: Stand nennt Platz, FFmpeg und belegte Bilder', { skip: ohneFfmpeg }, async () => {
  await ruhe();
  const server = http.createServer(async (req, res) => { if (!(await M(req, res, 'http://test.lokal', VIDEOS))) { res.writeHead(404); res.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const post = async (route, body, kopf = { Origin: 'http://test.lokal', 'Content-Type': 'application/json' }) => { const r = await fetch(basis + '/blender120/' + route, { method: 'POST', headers: kopf, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
  const stand = async () => (await fetch(basis + '/blender120/stand')).json();
  try {
    const [, offen] = await post('oeffne', { datei: GUT });
    assert.equal(offen.info.szenen[0].ton, true);
    let s = await stand();
    assert.deepEqual([typeof s.frei, s.frei > 0, s.ffmpeg, s.belegt, s.ordner], ['number', true, true, 0, path.join(M.daten(), 'Folgen')]);
    assert.equal((await post('bilderweg', {}, { 'Content-Type': 'application/json' }))[0], 403);
    assert.match((await post('render', { datei: GUT, einstellungen: E({ szene: 'Hochformat', start: 10, ende: 11 }) }))[1].error, /keine Kamera|keinen Ton/);
    const [, a] = await post('render', { datei: GUT, einstellungen: E({ ende: 3 }), behalten: true });
    await ruhe();
    s = await stand();
    const x = s.auftraege.find((y) => y.id === a.id);
    assert.deepEqual([x.zustand, x.ton, x.hinweis, x.bedarf], ['fertig', true, null, 0]);
    assert.ok(s.belegt > 0 && s.belegt === x.belegt);
    const [status, weg] = await post('bilderweg', {});
    assert.deepEqual([status, weg.frei], [200, s.belegt]);
    assert.equal((await stand()).belegt, 0);
    await post('verwerfen', { id: a.id });
    process.env.KODINI_BLENDER_FREI = '12345';
    assert.equal((await stand()).frei, 12345);
  } finally { delete process.env.KODINI_BLENDER_FREI; server.close(); }
  // «Programme prüfen» im Studio meldet Blender
  assert.match(fs.readFileSync(path.join(wurzel, 'medien.cjs'), 'utf8'), /b\.genug\?'':' · zu alt, die Blender-Arbeitsfläche braucht 4\.2 oder neuer'/);
});

test('12.3 Einbindung: Hilfsskript, Seite, Version, Anleitung', () => {
  const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
  const py = lies('blender120.py');
  assert.match(py, /bpy\.ops\.sound\.mixdown\(filepath=ton, check_existing=False, relative_path=False, container="WAV", codec="PCM", format="S16"\)/);
  assert.match(py, /getattr\(se, "strips_all", None\)/, 'Blender 5 nennt die Spuren strips_all');
  assert.doesNotMatch(py, /save_mainfile\(|wm\.save(?!_as_mainfile\(filepath=ziel)/);
  const seite = require('../testhilfe/seite.cjs')('blender');
  for (const id of ['ton', 'tonHinweis', 'platz', 'qBilder', 'qPlatz', 'ffmpegInfo']) assert.match(seite, new RegExp('id=' + id + '[ >]'), id);
  assert.doesNotMatch(seite, /ß/);
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.equal(JSON.parse(lies('package.json')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(lies('Anleitung.txt'), /KODINI ANIMATION STUDIO · ETAPPE 12\.3 · BLENDER: TON, SPEICHERPLATZ, AUFRÄUMEN/);
  assert.match(lies('README.md'), /### Ton, Speicherplatz, Aufräumen \(12\.3\)/);
});
