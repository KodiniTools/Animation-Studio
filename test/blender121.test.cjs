'use strict';
// Etappe 12.1 · Blender: Bildbereich rendern, Fortschritt, Abbrechen, Fortsetzen, MP4 für die Videothek.
// Blender wird durch testhilfe/attrappe-blender120.cjs ersetzt; FFmpeg ist echt (wie beim Szenenexport).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-blender121-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
process.env.KODINI_BLENDER = path.join(__dirname, '..', 'testhilfe', 'attrappe-blender120.cjs');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const B = require('../blender120.js');
const M = require('../blender120.cjs');
const wurzel = path.join(__dirname, '..');
const VIDEOS = path.join(TMP, 'Videos');
M.setzeVideos(VIDEOS);
const proj = path.join(TMP, 'Projekte');
fs.mkdirSync(proj, { recursive: true });
const datei = (name, inhalt) => { const p = path.join(proj, name); fs.writeFileSync(p, inhalt); return p; };
const GUT = datei('Intro (Gold).blend', 'BLENDER'), LANGSAM = datei('Langsam.blend', 'LANGSAM'), ABSTURZ = datei('Absturz.blend', 'ABSTURZ'), HALB = datei('Halb.blend', 'HALB');
const E = (mehr = {}) => ({ szene: 'Scene', aufloesung: 'hd', start: 1, ende: 6, engine: 'cycles', bild: 1, halb: true, skripte: false, ...mehr });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function bis(wahr, text = 'Bedingung') {
  for (let i = 0; i < 600; i++) { const a = M.auftrag(); if (wahr(a)) return a; await warte(25); }
  throw Error(text + ' trat nicht ein: ' + JSON.stringify(M.auftrag()));
}
const ende = () => bis((a) => a && a.zustand !== 'laeuft', 'Ende des Auftrags');
const folge = (id) => path.join(M.daten(), 'Folgen', id);
let ffmpeg = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }
const ohneFfmpeg = ffmpeg ? false : 'FFmpeg ist auf diesem Rechner nicht im PATH';

test('12.1 Regeln: Bildnummern, Dateinamen, Restzeit, Videoname', () => {
  assert.deepEqual(B.bildnummern(1, 7, 2), [1, 3, 5, 7]);
  assert.deepEqual(B.bildnummern(5, 5, 1), [5]);
  assert.equal(B.bildname(12), 'b_0012.png');
  assert.equal(B.bildname(12345), 'b_12345.png');
  assert.equal(B.bildAusPfad('C:\\Studio\\Folgen\\x\\b_0012.png'), 12);
  assert.equal(B.bildAusPfad('/tmp/x/b_12345.png'), 12345);
  assert.equal(B.bildAusPfad('/tmp/x/ab_0001.png'), null);
  assert.equal(B.bildAusPfad('/tmp/x/b_0001.jpg'), null);
  assert.deepEqual(B.restzeit([9, 2, 4], 10), { jeBild: 5, rest: 50 });
  assert.deepEqual(B.restzeit([100, ...Array(10).fill(2)], 30), { jeBild: 2, rest: 60 }, 'nur die letzten zehn Bilder zählen');
  assert.equal(B.restzeit([], 10), null);
  assert.equal(B.restzeit([0, NaN], 10), null);
  assert.equal(B.videoname('C:\\A\\KodiniDock-1A-Gold.blend', '7a701269-8f97-4f55'), 'Blender-KodiniDock-1A-Gold-7a701269.mp4');
  assert.match(B.videoname('/a/Böse <Datei>|"*.blend', 'abcdef12-0000'), B.VIDEONAME);
  assert.match(B.videoname('/a/' + 'x'.repeat(200) + '.blend', 'abcdef12-0000'), B.VIDEONAME);
  assert.doesNotMatch('Blender-../../x-abcdef12.mp4', B.VIDEONAME);
});

test('12.1 Rendern: Bilder, Fortschritt, MP4 in der Videothek, Einzelbilder weg', { skip: ohneFfmpeg }, async () => {
  await M.oeffne(GUT);
  const vorher = fs.readFileSync(GUT, 'utf8');
  const { id } = await M.starteRender(GUT, E(), false);
  let a = M.auftrag();
  assert.deepEqual([a.id, a.zustand, a.bilder, a.breite, a.hoehe, a.fps], [id, 'laeuft', 6, 1280, 720, 24]);
  await assert.rejects(M.starteVorschau(GUT, E()), /Blender arbeitet gerade/);
  const spaeter = await M.starteRender(GUT, E(), false);
  assert.equal(spaeter.eingereiht, true, 'seit 12.2: ein zweiter Start reiht sich ein');
  assert.equal(M.verwerfe(spaeter.id), true);
  a = await ende();
  assert.equal(a.zustand, 'fertig', a.fehler || '');
  assert.equal(a.video, 'Blender-Intro (Gold)-' + id.slice(0, 8) + '.mp4');
  assert.deepEqual([a.fertig, a.fortsetzbar, a.phase, a.rest], [6, false, null, null]);
  const video = path.join(VIDEOS, a.video);
  const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=codec_name,r_frame_rate,nb_read_frames,pix_fmt', '-of', 'csv=p=0', video]).toString().trim();
  assert.equal(probe, 'h264,yuv420p,24/1,6');
  assert.equal(fs.existsSync(folge(id)), false, 'Einzelbilder werden nach dem Video entfernt');
  assert.deepEqual(fs.readdirSync(VIDEOS), [a.video], 'keine .part-Datei bleibt zurück');
  assert.equal(fs.readFileSync(GUT, 'utf8'), vorher);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(M.daten(), 'auftraege.json'), 'utf8')).auftraege.map((x) => x.zustand), ['fertig']);
  assert.equal(M.beschaeftigt(), false);
  // Einzelbilder behalten, Bereich mittendrin
  const zwei = await M.starteRender(GUT, E({ start: 10, ende: 12 }), true);
  a = await ende();
  assert.equal(a.zustand, 'fertig', a.fehler || '');
  assert.deepEqual(fs.readdirSync(folge(zwei.id)).sort(), ['b_0010.png', 'b_0011.png', 'b_0012.png']);
  assert.equal(a.letztes, 12);
  assert.equal(fs.readdirSync(VIDEOS).length, 2, 'das erste Video bleibt in der Videothek');
});

test('12.1 Abbrechen und Fortsetzen: fertige Bilder bleiben, nur fehlende werden gerendert', { skip: ohneFfmpeg }, async () => {
  await M.oeffne(LANGSAM);
  const { id } = await M.starteRender(LANGSAM, E({ ende: 8 }), false);
  let a = await bis((x) => x.fertig >= 3, 'drei fertige Bilder');
  assert.equal(a.zustand, 'laeuft');
  assert.equal(a.phase, 'bilder');
  assert.ok(a.jeBild > 0 && a.rest >= 0, 'ab dem zweiten Bild gibt es eine Restzeit');
  assert.ok(a.letztes >= 3);
  assert.equal(M.abbrechen(), true);
  a = await ende();
  assert.deepEqual([a.zustand, a.fortsetzbar, a.fehler], ['abgebrochen', true, null]);
  assert.ok(a.fertig >= 3 && a.fertig < 8);
  const erstes = path.join(folge(id), 'b_0001.png'), zeit = fs.statSync(erstes).mtimeMs, hatte = a.fertig;
  await assert.rejects(M.fortsetzen('00000000-0000-4000-8000-000000000000'), /gibt es nicht mehr/);
  await M.fortsetzen(id);
  assert.equal(M.auftrag().fertig, hatte, 'der Zähler beginnt bei den vorhandenen Bildern');
  a = await ende();
  assert.equal(a.zustand, 'fertig', a.fehler || '');
  assert.equal(a.fertig, 8);
  assert.ok(fs.existsSync(path.join(VIDEOS, a.video)));
  assert.equal(fs.existsSync(erstes), false);
  assert.ok(zeit > 0);
  await assert.rejects(M.fortsetzen(id), /lässt sich nicht fortsetzen/);
});

test('12.1 Störungen: halbes Bild, Absturz von Blender, geänderte Datei, Neustart des Studios', { skip: ohneFfmpeg }, async () => {
  // Blender bleibt mit einem halb geschriebenen Bild hängen → Abbruch räumt es weg
  await M.oeffne(HALB);
  let r = await M.starteRender(HALB, E(), false);
  await bis((x) => x.fertig >= 2 && fs.existsSync(path.join(folge(r.id), 'b_0003.png')), 'halbes drittes Bild');
  M.abbrechen();
  let a = await ende();
  assert.deepEqual([a.zustand, a.fertig], ['abgebrochen', 2]);
  assert.deepEqual(fs.readdirSync(folge(r.id)).sort(), ['b_0001.png', 'b_0002.png'], 'das unvollständige Bild ist entfernt');
  assert.equal(M.verwerfe(r.id), true);
  assert.equal(M.auftraege().some((x) => x.id === r.id), false);
  assert.equal(fs.existsSync(folge(r.id)), false);
  // Blender endet mit Fehler → verständliche Meldung, Bilder bleiben, Fortsetzen bringt es zu Ende
  await M.oeffne(ABSTURZ);
  r = await M.starteRender(ABSTURZ, E({ ende: 5 }), false);
  a = await ende();
  assert.equal(a.zustand, 'fehler');
  assert.match(a.fehler, /Blender endete vorzeitig nach 3 von 5 Bildern \(Code 1\)/);
  assert.match(a.fehler, /out of memory/);
  assert.equal(a.fortsetzbar, true);
  // Neustart des Studios mitten im Lauf: Auftrag gilt als unterbrochen
  const ablage = path.join(M.daten(), 'auftraege.json'), stand = JSON.parse(fs.readFileSync(ablage, 'utf8'));
  stand.auftraege.find((x) => x.id === r.id).zustand = 'laeuft';
  fs.writeFileSync(ablage, JSON.stringify(stand));
  M.neuLaden();
  a = M.auftraege().find((x) => x.id === r.id);
  assert.deepEqual([a.id, a.zustand, a.fertig, a.fortsetzbar, a.letztes], [r.id, 'unterbrochen', 3, true, 3]);
  await M.fortsetzen(r.id);
  a = await ende();
  assert.equal(a.zustand, 'fertig', a.fehler || '');
  // geänderte .blend-Datei: fertige Bilder passen nicht mehr
  await M.oeffne(LANGSAM);
  r = await M.starteRender(LANGSAM, E(), false);
  await bis((x) => x.fertig >= 1, 'ein Bild');
  M.abbrechen();
  await ende();
  fs.writeFileSync(LANGSAM, 'LANGSAM, in Blender neu gespeichert');
  await assert.rejects(M.fortsetzen(r.id), /seit dem Start geändert/);
  await assert.rejects(M.starteRender(LANGSAM, E(), false), /neu öffnen/);
  fs.writeFileSync(LANGSAM, 'LANGSAM');
  // Eingaben
  await M.oeffne(GUT);
  await assert.rejects(M.starteRender(GUT, E({ szene: 'Hochformat', start: 10, ende: 20 }), false), /hat keine Kamera/);
  await assert.rejects(M.starteRender(GUT, E({ start: 9, ende: 2 }), false), /Endbild liegt vor dem Startbild/);
  await assert.rejects(M.starteRender(GUT, E({ start: 0, ende: 200000 }), false), /Mehr als 100 000 Bilder/);
  assert.equal(M.auftrag().id, r.id, 'abgewiesene Aufträge ersetzen den vorhandenen nicht');
});

test('12.1 Routen: rendern, Stand, Bild der Folge, verwerfen', { skip: ohneFfmpeg }, async () => {
  const server = http.createServer(async (req, res) => { if (!(await M(req, res, 'http://test.lokal', VIDEOS))) { res.writeHead(404); res.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const post = (route, body, kopf = { Origin: 'http://test.lokal', 'Content-Type': 'application/json' }) => fetch(basis + route, { method: 'POST', headers: kopf, body: JSON.stringify(body) });
  try {
    await post('/blender120/oeffne', { datei: LANGSAM });
    assert.equal((await post('/blender120/render', { datei: LANGSAM, einstellungen: E() }, { 'Content-Type': 'application/json' })).status, 403);
    let r = await post('/blender120/render', { datei: LANGSAM, einstellungen: E(), behalten: true });
    assert.equal(r.status, 200);
    const { id } = await r.json();
    await bis((x) => x.fertig >= 2, 'zwei Bilder');
    const s = await (await fetch(basis + '/blender120/stand')).json();
    assert.equal(s.beschaeftigt, true);
    assert.deepEqual([s.auftrag.id, s.auftrag.zustand, s.auftrag.bilder], [id, 'laeuft', 6]);
    r = await fetch(basis + '/blender120/folge/' + id + '/1.png');
    assert.equal(r.headers.get('content-type'), 'image/png');
    await r.arrayBuffer();
    assert.equal((await fetch(basis + '/blender120/folge/' + id + '/999.png')).status, 404);
    assert.equal((await fetch(basis + '/blender120/folge/00000000-0000-4000-8000-000000000000/1.png')).status, 404);
    r = await post('/blender120/verwerfen', { id });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /zuerst abbrechen/);
    assert.equal((await (await post('/blender120/abbrechen', {})).json()).abgebrochen, true);
    await ende();
    r = await post('/blender120/fortsetzen', { id });
    assert.equal(r.status, 200);
    const a = await ende();
    assert.equal(a.zustand, 'fertig', a.fehler || '');
    assert.equal((await (await post('/blender120/verwerfen', { id })).json()).verworfen, true);
    assert.equal((await (await fetch(basis + '/blender120/stand')).json()).auftraege.some((x) => x.id === id), false);
    assert.ok(fs.existsSync(path.join(VIDEOS, a.video)), 'das fertige Video bleibt nach dem Verwerfen');
  } finally { server.close(); }
});

test('12.1 Einbindung: Hilfsskript, Seite, Studio, Anleitung', () => {
  const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
  const py = lies('blender120.py');
  assert.match(py, /r\.use_overwrite = False/);
  assert.match(py, /bpy\.ops\.render\.render\(animation=True, scene=s\.name\)/);
  assert.doesNotMatch(py, /save_mainfile\(|wm\.save(?!_as_mainfile\(filepath=ziel)/);
  const seite = require('../testhilfe/seite.cjs')('blender');
  for (const id of ['rStart', 'rStopp', 'rWeiter', 'rWeg', 'rOeffnen', 'rBalken', 'behalten', 'film']) assert.match(seite, new RegExp('id=' + id + '[ >]'), id);
  assert.doesNotMatch(seite, /ß/);
  assert.doesNotMatch(seite, /folgt mit Etappe 12\.1/);
  const studio = require('../testhilfe/seite.cjs')('studio');
  assert.match(studio, /e\.data\?\.blender120/);
  assert.match(studio, require('../testhilfe/stand.cjs').ANZEIGE);
  assert.match(lies('server.cjs'), /blender120\.cjs"\)\(req,res,url,folder\)/);
  assert.equal(JSON.parse(lies('package.json')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(lies('Anleitung.txt'), /KODINI ANIMATION STUDIO · ETAPPE 12\.1 · BLENDER: BEREICH RENDERN, FORTSCHRITT, ABBRECHEN, IMPORT/);
});
