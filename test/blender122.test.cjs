'use strict';
// Etappe 12.2 · Blender: Warteschlange. Mehrere Aufträge vorbereiten, nacheinander rendern, Reihenfolge ändern,
// anhalten, Neustart des Studios. Blender ist die Attrappe aus testhilfe/, FFmpeg ist echt.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-blender122-'));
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
const EINS = datei('Eins.blend', 'BLENDER'), ZWEI = datei('Zwei.blend', 'BLENDER'), LANGSAM = datei('Langsam.blend', 'LANGSAM'), ABSTURZ = datei('Absturz.blend', 'ABSTURZ');
const E = (mehr = {}) => ({ szene: 'Scene', aufloesung: 'hd', start: 1, ende: 4, engine: 'cycles', bild: 1, halb: true, skripte: false, ...mehr });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const alle = () => M.auftraege();
const einer = (id) => alle().find((a) => a.id === id);
async function bis(wahr, text = 'Bedingung') {
  for (let i = 0; i < 800; i++) { if (wahr()) return; await warte(25); }
  throw Error(text + ' trat nicht ein: ' + JSON.stringify(alle().map((a) => [a.zustand, a.fertig])));
}
const ruhe = () => bis(() => !M.beschaeftigt() && !alle().some((a) => a.zustand === 'laeuft'), 'Ende aller Läufe');
async function leere() { await ruhe(); M.setzeSchlange(false); for (const a of alle()) M.verwerfe(a.id); }
let ffmpeg = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }
const ohneFfmpeg = ffmpeg ? false : 'FFmpeg ist auf diesem Rechner nicht im PATH';

test('12.2 Vorbereiten: mehrere Aufträge warten, nichts startet von selbst, Reihenfolge lässt sich ändern', async () => {
  await M.oeffne(EINS); await M.oeffne(ZWEI);
  const a = await M.starteRender(EINS, E(), false, true), b = await M.starteRender(ZWEI, E({ ende: 3 }), true, true), c = await M.starteRender(EINS, E({ start: 10, ende: 11 }), false, true);
  assert.deepEqual([a.eingereiht, b.eingereiht, c.eingereiht], [true, true, true]);
  await warte(80);
  assert.deepEqual(alle().map((x) => [x.id, x.zustand, x.platz, x.fertig]), [[a.id, 'wartet', 1, 0], [b.id, 'wartet', 2, 0], [c.id, 'wartet', 3, 0]]);
  assert.equal(M.beschaeftigt(), false);
  assert.deepEqual(M.schlange(), { aktiv: false, offen: 3, anzahl: 3 });
  assert.equal(M.auftrag().id, c.id, 'die grosse Anzeige zeigt den zuletzt angelegten Auftrag');
  // verschieben
  assert.equal(M.verschiebe(c.id, -1), true);
  assert.deepEqual(alle().map((x) => x.id), [a.id, c.id, b.id]);
  assert.equal(M.verschiebe(a.id, -1), false, 'der erste bleibt der erste');
  assert.equal(M.verschiebe(b.id, 1), false, 'der letzte bleibt der letzte');
  assert.equal(M.verschiebe(c.id, 1), true);
  assert.deepEqual(alle().map((x) => x.id), [a.id, b.id, c.id]);
  assert.throws(() => M.verschiebe(a.id, 2), /Richtung ungültig/);
  assert.throws(() => M.verschiebe('00000000-0000-4000-8000-000000000000', 1), /Nur wartende Aufträge/);
  // die Liste liegt auf der Platte
  const ablage = JSON.parse(fs.readFileSync(path.join(M.daten(), 'auftraege.json'), 'utf8'));
  assert.deepEqual(ablage.auftraege.map((x) => [x.id, x.zustand, x.behalten]), [[a.id, 'wartet', false], [b.id, 'wartet', true], [c.id, 'wartet', false]]);
  // Einstellungen des letzten Auftrags je Datei
  assert.deepEqual((await M.oeffne(EINS)).einst, { szene: 'Scene', aufloesung: 'hd', start: 10, ende: 11, engine: 'cycles', skripte: false, behalten: false, ton: false, geraet: 'datei' });
  assert.deepEqual((await M.oeffne(ZWEI)).einst.behalten, true);
  assert.equal((await M.oeffne(LANGSAM)).einst, null);
  // entfernen
  assert.equal(M.verwerfe(b.id), true);
  assert.deepEqual(alle().map((x) => [x.id, x.platz]), [[a.id, 1], [c.id, 2]]);
  M.verwerfe(a.id); M.verwerfe(c.id);
  assert.throws(() => M.setzeSchlange(true), /wartet kein Auftrag/);
});

test('12.2 Warteschlange starten: Aufträge laufen einzeln in ihrer Reihenfolge, jedes Video landet in der Videothek', { skip: ohneFfmpeg }, async () => {
  await leere();
  await M.oeffne(EINS); await M.oeffne(ZWEI); await M.oeffne(LANGSAM);
  const a = await M.starteRender(LANGSAM, E({ ende: 3 }), false, true), b = await M.starteRender(ZWEI, E(), true, true), c = await M.starteRender(EINS, E({ start: 5, ende: 6 }), false, true);
  M.verschiebe(c.id, -1); // Reihenfolge a, c, b
  const folge = [];
  let zugleich = 0;
  const uhr = setInterval(() => { const l = alle().filter((x) => x.zustand === 'laeuft'); zugleich = Math.max(zugleich, l.length); if (l[0] && folge.at(-1) !== l[0].id) folge.push(l[0].id); }, 5);
  assert.equal(M.setzeSchlange(true), true);
  assert.equal(einer(a.id).zustand, 'laeuft', 'der erste startet sofort');
  assert.equal(M.auftrag().id, a.id);
  assert.deepEqual([einer(c.id).platz, einer(b.id).platz], [1, 2]);
  await assert.rejects(M.starteVorschau(EINS, E()), /Blender arbeitet gerade/);
  // Öffnen bleibt während des Renderns möglich, und ein neuer Auftrag reiht sich hinten ein
  assert.equal((await M.oeffne(ZWEI)).info.szenen.length, 2);
  const d = await M.starteRender(ZWEI, E({ ende: 2 }), false);
  assert.equal(d.eingereiht, true);
  await bis(() => !M.schlange().aktiv, 'Ende der Warteschlange');
  clearInterval(uhr);
  await ruhe();
  assert.deepEqual(folge, [a.id, c.id, b.id, d.id]);
  assert.equal(zugleich, 1, 'nie zwei Aufträge gleichzeitig');
  assert.deepEqual(alle().map((x) => [x.zustand, x.fertig, x.platz]), [['fertig', 3, null], ['fertig', 2, null], ['fertig', 4, null], ['fertig', 2, null]]);
  assert.equal(fs.readdirSync(VIDEOS).filter((n) => B.VIDEONAME.test(n)).length, 4);
  assert.deepEqual(M.schlange(), { aktiv: false, offen: 0, anzahl: 4 });
  assert.equal(M.auftrag().id, d.id);
  // Erledigte entfernen: Videos bleiben, behaltene Bilder gehen mit dem Auftrag
  const bilderB = path.join(M.daten(), 'Folgen', b.id);
  assert.equal(fs.readdirSync(bilderB).length, 4);
  assert.equal(M.raeumeFertige(), 4);
  assert.deepEqual(alle(), []);
  assert.equal(fs.existsSync(bilderB), false);
  assert.equal(fs.readdirSync(VIDEOS).length, 4);
  assert.equal(M.auftrag(), null);
});

test('12.2 Fehler, Abbruch und Anhalten: ein Fehler hält die Schlange nicht auf, ein Abbruch schon', { skip: ohneFfmpeg }, async () => {
  await leere();
  await M.oeffne(EINS); await M.oeffne(ABSTURZ); await M.oeffne(LANGSAM);
  // Fehler in der Mitte
  let a = await M.starteRender(EINS, E({ ende: 2 }), false, true), b = await M.starteRender(ABSTURZ, E({ ende: 6 }), false, true), c = await M.starteRender(EINS, E({ ende: 3 }), false, true);
  M.setzeSchlange(true);
  await bis(() => !M.schlange().aktiv); await ruhe();
  assert.deepEqual(alle().map((x) => x.zustand), ['fertig', 'fehler', 'fertig']);
  assert.match(einer(b.id).fehler, /Blender endete vorzeitig nach 3 von 6 Bildern/);
  // «Fortsetzen» bei freiem Blender startet sofort und zieht keine Schlange nach
  const w = await M.starteRender(EINS, E({ ende: 2 }), false, true);
  assert.equal((await M.fortsetzen(b.id)).eingereiht, false);
  await ruhe();
  assert.deepEqual([einer(b.id).zustand, einer(w.id).zustand, M.schlange().aktiv], ['fertig', 'wartet', false]);
  // «Bereich rendern» bei freiem Blender rendert nur diesen Auftrag; wartende bleiben liegen
  const s = await M.starteRender(EINS, E({ start: 7, ende: 8 }), false);
  assert.equal(s.eingereiht, false);
  await ruhe();
  assert.deepEqual([einer(s.id).zustand, einer(w.id).zustand], ['fertig', 'wartet']);
  M.raeumeFertige();
  // Abbruch von Hand: der laufende ist abgebrochen, der Rest wartet weiter
  a = await M.starteRender(LANGSAM, E({ ende: 8 }), false, true);
  M.verschiebe(a.id, -1);
  M.setzeSchlange(true);
  await bis(() => einer(a.id).fertig >= 2);
  assert.equal(M.abbrechen(), true);
  await ruhe(); await warte(60);
  assert.deepEqual(alle().map((x) => x.zustand), ['abgebrochen', 'wartet']);
  assert.equal(M.schlange().aktiv, false);
  assert.equal(M.beschaeftigt(), false);
  // Fortsetzen während ein anderer läuft: reiht sich ein und behält seine Bilder
  M.setzeSchlange(true);
  await bis(() => einer(w.id).zustand === 'laeuft');
  const hatte = einer(a.id).fertig;
  assert.equal((await M.fortsetzen(a.id)).eingereiht, true);
  assert.deepEqual([einer(a.id).zustand, einer(a.id).fertig, einer(a.id).platz], ['wartet', hatte, 1]);
  // Anhalten: der laufende rendert zu Ende, der nächste startet nicht
  assert.equal(M.setzeSchlange(false), false);
  await ruhe(); await warte(60);
  assert.deepEqual([einer(w.id).zustand, einer(a.id).zustand, M.beschaeftigt()], ['fertig', 'wartet', false]);
  M.setzeSchlange(true);
  await bis(() => !M.schlange().aktiv); await ruhe();
  assert.deepEqual([einer(a.id).zustand, einer(a.id).fertig], ['fertig', 8]);
});

test('12.2 Neustart des Studios: Aufträge bleiben, die Schlange steht still, geänderte Dateien fallen auf', { skip: ohneFfmpeg }, async () => {
  await leere();
  await M.oeffne(EINS); await M.oeffne(ZWEI); await M.oeffne(LANGSAM);
  const a = await M.starteRender(LANGSAM, E({ ende: 5 }), false, true), b = await M.starteRender(ZWEI, E({ ende: 2 }), false, true), c = await M.starteRender(EINS, E({ ende: 2 }), false, true);
  M.setzeSchlange(true);
  await bis(() => einer(a.id).fertig >= 2);
  // Studio «stürzt ab»: der Zustand auf der Platte sagt noch «läuft»
  const ablage = path.join(M.daten(), 'auftraege.json'), platte = fs.readFileSync(ablage, 'utf8');
  assert.equal(JSON.parse(platte).auftraege[0].zustand, 'laeuft');
  M.abbrechen(); await ruhe(); await warte(60);
  fs.writeFileSync(ablage, platte);
  fs.writeFileSync(ZWEI, 'BLENDER, inzwischen in Blender neu gespeichert');
  M.neuLaden();
  assert.deepEqual(alle().map((x) => [x.id, x.zustand, x.platz]), [[a.id, 'unterbrochen', 1], [b.id, 'wartet', 2], [c.id, 'wartet', 3]]);
  assert.ok(einer(a.id).fertig >= 2);
  assert.deepEqual([M.schlange().aktiv, M.beschaeftigt()], [false, false]);
  await warte(80);
  assert.equal(alle().some((x) => x.zustand === 'laeuft'), false, 'nach dem Neustart rendert nichts von selbst');
  M.setzeSchlange(true);
  await bis(() => !M.schlange().aktiv); await ruhe();
  assert.deepEqual(alle().map((x) => x.zustand), ['fertig', 'fehler', 'fertig']);
  assert.match(einer(b.id).fehler, /seit dem Einreihen geändert/);
  assert.equal(einer(a.id).fertig, 5);
  fs.writeFileSync(ZWEI, 'BLENDER');
  // unlesbare und fremde Einträge werden beim Laden übergangen
  const gut = JSON.parse(fs.readFileSync(ablage, 'utf8')).auftraege;
  fs.writeFileSync(ablage, JSON.stringify({ auftraege: [null, 7, { id: 'x' }, { ...gut[0], datei: '/etc/passwd' }, { ...gut[0], zustand: 'irgendwas' }, { ...gut[0], engine: 'workbench' }, gut[2], gut[2]] }));
  M.neuLaden();
  assert.deepEqual(alle().map((x) => x.id), [c.id]);
  fs.writeFileSync(ablage, 'kein JSON');
  M.neuLaden();
  assert.deepEqual(alle(), []);
  // Übernahme des einen Auftrags aus 12.1 (auftrag.json)
  fs.rmSync(ablage);
  fs.writeFileSync(path.join(M.daten(), 'auftrag.json'), JSON.stringify({ ...gut[0], zustand: 'laeuft' }));
  M.neuLaden();
  assert.deepEqual(alle().map((x) => [x.id, x.zustand]), [[a.id, 'unterbrochen']]);
  M.verwerfe(a.id);
  assert.equal(fs.existsSync(path.join(M.daten(), 'auftrag.json')), false);
  // Obergrenze
  await M.oeffne(EINS);
  for (let i = 0; i < B.GRENZEN.auftraege; i++) await M.starteRender(EINS, E({ start: i + 1, ende: i + 1 }), false, true);
  await assert.rejects(M.starteRender(EINS, E(), false, true), /schon 40 Aufträge/);
  for (const x of alle()) M.verwerfe(x.id);
});

test('12.2 Routen: einreihen, Stand, verschieben, starten, anhalten, aufräumen', { skip: ohneFfmpeg }, async () => {
  await leere();
  const server = http.createServer(async (req, res) => { if (!(await M(req, res, 'http://test.lokal', VIDEOS))) { res.writeHead(404); res.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const post = async (route, body, kopf = { Origin: 'http://test.lokal', 'Content-Type': 'application/json' }) => { const r = await fetch(basis + '/blender120/' + route, { method: 'POST', headers: kopf, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
  const stand = async () => (await fetch(basis + '/blender120/stand')).json();
  try {
    await post('oeffne', { datei: EINS }); await post('oeffne', { datei: LANGSAM });
    for (const route of ['schlange', 'verschieben', 'aufraeumen']) assert.equal((await post(route, {}, { 'Content-Type': 'application/json' }))[0], 403, route + ' ohne Origin');
    const [, a] = await post('render', { datei: LANGSAM, einstellungen: E({ ende: 3 }), warten: true });
    const [, b] = await post('render', { datei: EINS, einstellungen: E({ ende: 2 }), warten: true });
    assert.deepEqual([a.eingereiht, b.eingereiht], [true, true]);
    let s = await stand();
    assert.deepEqual([s.beschaeftigt, s.schlange, s.auftraege.map((x) => [x.id, x.zustand, x.platz])], [false, { aktiv: false, offen: 2, anzahl: 2 }, [[a.id, 'wartet', 1], [b.id, 'wartet', 2]]]);
    assert.deepEqual(await post('verschieben', { id: b.id, um: -1 }), [200, { verschoben: true }]);
    assert.equal((await post('verschieben', { id: b.id, um: 'hoch' }))[0], 400);
    assert.deepEqual((await stand()).auftraege.map((x) => x.id), [b.id, a.id]);
    assert.deepEqual(await post('verschieben', { id: b.id, um: 1 }), [200, { verschoben: true }]);
    assert.deepEqual(await post('schlange', { an: true }), [200, { aktiv: true }]);
    s = await stand();
    assert.deepEqual([s.beschaeftigt, s.schlange.aktiv, s.auftrag.id, s.auftrag.zustand], [true, true, a.id, 'laeuft']);
    assert.deepEqual(await post('schlange', { an: false }), [200, { aktiv: false }]);
    await ruhe(); await warte(60);
    s = await stand();
    assert.deepEqual([s.beschaeftigt, s.auftraege.map((x) => x.zustand)], [false, ['fertig', 'wartet']]);
    assert.deepEqual(await post('aufraeumen', {}), [200, { entfernt: 1 }]);
    assert.deepEqual((await stand()).auftraege.map((x) => x.id), [b.id]);
    assert.deepEqual(await post('verwerfen', { id: b.id }), [200, { verworfen: true }]);
    const [status, antwort] = await post('schlange', { an: true });
    assert.equal(status, 400);
    assert.match(antwort.error, /wartet kein Auftrag/);
  } finally { server.close(); }
});

test('12.2 Einbindung: Seite, Version, Anleitung', () => {
  const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
  const seite = require('../testhilfe/seite.cjs')('blender');
  for (const id of ['qNeu', 'qStart', 'qHalt', 'qLeer', 'qListe', 'qBox', 'qZeile', 'qInfo']) assert.match(seite, new RegExp('id=' + id + '[ >]'), id);
  assert.doesNotMatch(seite, /ß/);
  assert.match(seite, /warten:warten===true/);
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.equal(JSON.parse(lies('package.json')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(lies('Anleitung.txt'), /KODINI ANIMATION STUDIO · ETAPPE 12\.2 · BLENDER: WARTESCHLANGE/);
  assert.match(lies('README.md'), /### Warteschlange \(12\.2\)/);
});
