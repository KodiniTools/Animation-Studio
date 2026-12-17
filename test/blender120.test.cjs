'use strict';
// Etappe 12.0 · Blender-Integration: Regeln (blender120.js) und Servermodul (blender120.cjs).
// Blender selbst wird nicht gebraucht: testhilfe/attrappe-blender120.cjs bildet seine Kommandozeile nach.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-blender120-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
process.env.KODINI_BLENDER = path.join(__dirname, '..', 'testhilfe', 'attrappe-blender120.cjs');
process.env.ATTRAPPE120_LOG = path.join(TMP, 'aufrufe.log');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const B = require('../blender120.js');
const M = require('../blender120.cjs');
const wurzel = path.join(__dirname, '..');
const proj = path.join(TMP, 'Projekte');
fs.mkdirSync(path.join(proj, 'Unterordner'), { recursive: true });
fs.mkdirSync(path.join(proj, '.versteckt'));
const datei = (name, inhalt = 'BLENDER') => { const p = path.join(proj, name); fs.writeFileSync(p, inhalt); return p; };
const GUT = datei('Intro.blend'), KAPUTT = datei('Kaputt.blend', 'KAPUTT'), LANGSAM = datei('Langsam.blend', 'LANGSAM');
datei('notiz.txt'); datei('Zweites.BLEND');
const summe = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const aufrufe = () => fs.readFileSync(process.env.ATTRAPPE120_LOG, 'utf8').trim().split('\n').map((z) => JSON.parse(z));
const E = (mehr = {}) => ({ szene: 'Scene', aufloesung: 'hd', start: 1, ende: 48, engine: 'cycles', bild: 12, halb: true, skripte: false, ...mehr });
async function warteVorschau() {
  for (let i = 0; i < 400; i++) { const z = M.zustand(); if (z && z.zustand !== 'laeuft') return z; await new Promise((r) => setTimeout(r, 25)); }
  throw Error('Vorschau endet nicht');
}

test('12.0 Regeln: Version, Pfad, Auflösung, Bereich', () => {
  assert.deepEqual(B.version('Blender 4.5.18 LTS'), [4, 5, 18]);
  assert.equal(B.versionGenug('Blender 4.2.0'), true);
  assert.equal(B.versionGenug('Blender 5.3.1'), true);
  assert.equal(B.versionGenug('Blender 4.1.1'), false);
  assert.equal(B.versionGenug('irgendwas'), false);
  assert.equal(B.pfadGueltig('C:\\Projekte\\Intro.blend'), true);
  assert.equal(B.pfadGueltig('/home/a/b.BLEND'), true);
  for (const p of ['C:\\a.txt', '', 'x.blend\n', 5, null, '/a/' + 'x'.repeat(1100) + '.blend']) assert.equal(B.pfadGueltig(p), false, String(p).slice(0, 20));
  assert.equal(B.engineKurz('BLENDER_EEVEE_NEXT'), 'eevee');
  assert.equal(B.engineKurz('BLENDER_EEVEE'), 'eevee');
  assert.equal(B.engineKurz('CYCLES'), 'cycles');
  assert.equal(B.engineKurz('BLENDER_WORKBENCH'), null);
  const quer = { name: 'S', start: 1, ende: 48, schritt: 1, fps: 24, breite: 1920, hoehe: 1080, prozent: 50, engine: 'CYCLES' };
  assert.deepEqual(B.masse('datei', quer), [960, 540]);
  assert.deepEqual(B.masse('uhd', quer), [3840, 2160]);
  assert.equal(B.andererAusschnitt('hd', quer), false);
  assert.equal(B.andererAusschnitt('hd', { ...quer, breite: 1080, hoehe: 1920 }), true);
  assert.equal(B.andererAusschnitt('datei', { ...quer, breite: 1080, hoehe: 1920 }), false);
  assert.deepEqual(B.umfang({ start: 1, ende: 48 }, quer), { bilder: 48, sekunden: 2 });
  assert.deepEqual(B.vorgabe(quer), { szene: 'S', aufloesung: 'datei', start: 1, ende: 48, engine: 'cycles', bild: 1, halb: true, skripte: false, ton: false, geraet: 'datei' });
  assert.equal(B.zeitText(7.42), '7,4 s');
  assert.equal(B.zeitText(125), '2 min 05 s');
  assert.equal(B.zeitText(3725), '1 h 02 min');
});

test('12.0 Regeln: Einstellungen werden geprüft, nichts wird still korrigiert', () => {
  const info = B.pruefeInfo({ blender: '4.5.0', dateiVersion: '4.5', szene: 'Scene', szenen: [{ name: 'Scene', start: 1, ende: 48, schritt: 1, fps: 24, breite: 1920, hoehe: 1080, prozent: 100, engine: 'CYCLES', kamera: 'Camera' }] });
  assert.deepEqual(B.pruefe(E(), info), { ...E(), ton: false, geraet: 'datei' });
  assert.equal(B.pruefe({ ...E(), bild: undefined }, info).bild, 1);
  assert.throws(() => B.pruefe(E({ szene: 'Fehlt' }), info), /gibt es in dieser Datei nicht/);
  assert.throws(() => B.pruefe(E({ aufloesung: '8k' }), info), /Auflösung unbekannt/);
  assert.throws(() => B.pruefe(E({ engine: 'workbench' }), info), /Renderengine unbekannt/);
  assert.throws(() => B.pruefe(E({ start: 50, ende: 10 }), info), /Endbild liegt vor dem Startbild/);
  assert.throws(() => B.pruefe(E({ start: 1.5 }), info), /ganze Zahlen/);
  assert.throws(() => B.pruefe(E({ bild: -1 }), info), /Vorschaubild/);
  assert.throws(() => B.pruefe(E({ aufloesung: '__proto__' }), info), /Auflösung unbekannt/);
  assert.throws(() => B.pruefeInfo({ szenen: [] }), /keine Szenendaten/);
  assert.throws(() => B.pruefeInfo({ szenen: [{ name: 'S', start: 5, ende: 1, breite: 10, hoehe: 10, fps: 24 }] }), /Bildbereich/);
  assert.throws(() => B.pruefeInfo({ szenen: [{ name: 'S', start: 1, ende: 2, breite: 10, hoehe: 10, fps: 0 }] }), /Bildrate/);
});

test('12.0 Regeln: Blenders Ausgabe lesen (Zeilen aus einem echten Lauf mit Blender 4.5)', () => {
  assert.deepEqual(B.liesZeile('Fra:1 Mem:75.15M (Peak 75.15M) | Time:00:00.45 | Remaining:00:06.74 | Mem:66.89M, Peak:66.89M | Scene, ViewLayer | Sample 1/16'),
    { art: 'bild', bild: 1, sample: 1, von: 16, rest: 6.74 });
  assert.deepEqual(B.liesZeile('Fra:3 Mem:8.31M (Peak 9.09M) | Time:00:00.00 | Mem:0.00M, Peak:0.00M | Scene, ViewLayer | Updating Scene BVH | Building BVH 0%'),
    { art: 'bild', bild: 3, sample: null, von: null, rest: null });
  assert.deepEqual(B.liesZeile("Saved: '/tmp/bl/p/c/b_0003.png'\r"), { art: 'gespeichert', pfad: '/tmp/bl/p/c/b_0003.png' });
  assert.deepEqual(B.liesZeile('Time: 00:07.58 (Saving: 00:00.18)'), { art: 'zeit', sekunden: 7.58 });
  assert.deepEqual(B.liesZeile(' Time: 01:02:03.50 (Saving: 00:00.18)'), { art: 'zeit', sekunden: 3723.5 });
  assert.deepEqual(B.liesZeile('KODINI120 {"fertig":"x.png"}'), { art: 'meldung', daten: { fertig: 'x.png' } });
  assert.equal(B.liesZeile('KODINI120 kein json'), null);
  assert.equal(B.liesZeile('Read blend: "/tmp/x.blend"'), null);
});

test('12.0 Blender finden: KODINI_BLENDER zuerst, zu alte Version wird erkannt', async () => {
  assert.equal(M.kandidaten()[0], process.env.KODINI_BLENDER);
  assert.equal(M.kandidaten().at(-1), 'blender');
  let b = await M.finde(true);
  assert.deepEqual(b, { pfad: process.env.KODINI_BLENDER, version: 'Blender 4.5.0 LTS', genug: true });
  process.env.ATTRAPPE120_VERSION = 'Blender 3.6.2';
  b = await M.finde(true);
  assert.equal(b.genug, false);
  await assert.rejects(M.oeffne(GUT), /braucht Blender 4\.2 oder neuer/);
  delete process.env.ATTRAPPE120_VERSION;
  const eigen = process.env.KODINI_BLENDER;
  process.env.KODINI_BLENDER = path.join(TMP, 'gibt-es-nicht.cjs');
  const ohne = await M.finde(true);
  if (!ohne) await assert.rejects(M.oeffne(GUT), /Blender wurde nicht gefunden/); // ausser auf dem Rechner ist ein Blender im PATH
  process.env.KODINI_BLENDER = eigen;
  assert.equal((await M.finde(true)).genug, true);
});

test('12.0 Ordnerdialog: nur Ordner und .blend-Dateien', () => {
  const o = M.ordner(proj);
  assert.deepEqual(o.ordner, ['Unterordner']);
  assert.deepEqual(o.dateien, ['Intro.blend', 'Kaputt.blend', 'Langsam.blend', 'Zweites.BLEND']);
  assert.equal(o.eltern, TMP);
  assert.equal(o.pfad, proj);
  assert.throws(() => M.ordner('relativ/pfad'), /Ordner ungültig/);
  assert.throws(() => M.ordner(path.join(TMP, 'fehlt')), /lässt sich nicht lesen/);
  assert.ok(M.ordner('').pfad, 'ohne Angabe beginnt der Dialog in einem vorhandenen Ordner');
});

test('12.0 Projekt öffnen: Szenendaten, Skripte aus, Datei unverändert', async () => {
  const vorher = summe(GUT);
  const r = await M.oeffne(GUT);
  assert.equal(r.datei, GUT);
  assert.equal(r.info.szene, 'Scene');
  assert.deepEqual(r.info.szenen.map((s) => s.name), ['Scene', 'Hochformat']);
  assert.equal(r.info.szenen[1].kamera, null);
  assert.equal(summe(GUT), vorher);
  const a = aufrufe().at(-1);
  assert.deepEqual(a.slice(0, 5), ['--background', '--offline-mode', '--disable-autoexec', GUT, '--python']); // 14.3 · immer im Offline-Modus
  assert.equal(a[5], path.join(wurzel, 'blender120.py'));
  assert.equal(a[6], '--');
  assert.equal(fs.existsSync(a[6]), false, 'Auftragsdatei wird nach dem Lauf entfernt');
  assert.equal(M.zuletzt()[0].datei, GUT);
  await assert.rejects(M.oeffne(KAPUTT), /konnte die Datei nicht öffnen/);
  await assert.rejects(M.oeffne(path.join(proj, 'fehlt.blend')), /nicht gefunden/);
  await assert.rejects(M.oeffne(path.join(proj, 'notiz.txt')), /vollständigen Pfad einer \.blend-Datei/);
  await assert.rejects(M.oeffne('Intro.blend'), /vollständigen Pfad/);
  assert.equal(M.zuletzt().length, 1, 'nur lesbare Projekte kommen in die Liste');
});

test('12.0 Vorschau: Bild entsteht, Fortschritt wird gelesen, Fehler bleiben verständlich', async () => {
  await M.oeffne(GUT);
  const vorher = summe(GUT);
  const { id } = await M.starteVorschau(GUT, E());
  await assert.rejects(M.starteVorschau(GUT, E()), /Blender arbeitet gerade/);
  let z = await warteVorschau();
  assert.equal(z.zustand, 'fertig', z.fehler || '');
  assert.deepEqual([z.breite, z.hoehe, z.sample, z.von, z.bild, z.engine], [640, 360, 4, 4, 12, 'cycles']);
  const bild = path.join(M.daten(), 'Vorschau', id + '.png');
  assert.ok(fs.existsSync(bild));
  assert.equal(summe(GUT), vorher);
  assert.equal(aufrufe().at(-1)[2], '--disable-autoexec');
  // Skripte nur auf ausdrücklichen Wunsch
  const zweite = await M.starteVorschau(GUT, E({ skripte: true, aufloesung: 'datei', halb: false }));
  z = await warteVorschau();
  assert.deepEqual([z.zustand, z.breite, z.hoehe], ['fertig', 1920, 1080]);
  assert.equal(aufrufe().at(-1)[2], '--enable-autoexec');
  assert.deepEqual(fs.readdirSync(path.join(M.daten(), 'Vorschau')), [zweite.id + '.png'], 'ältere Vorschaubilder werden entfernt');
  // Szene ohne Kamera
  await M.starteVorschau(GUT, E({ szene: 'Hochformat', start: 10, ende: 20, bild: 10 }));
  z = await warteVorschau();
  assert.equal(z.zustand, 'fehler');
  assert.match(z.fehler, /hat keine Kamera/);
  // ungültige Einstellungen und geänderte Datei
  await assert.rejects(M.starteVorschau(GUT, E({ engine: 'x' })), /Renderengine unbekannt/);
  await assert.rejects(M.starteVorschau(LANGSAM, E()), /neu öffnen/);
  fs.writeFileSync(GUT, 'BLENDER geändert');
  await assert.rejects(M.starteVorschau(GUT, E()), /neu öffnen/);
  fs.writeFileSync(GUT, 'BLENDER');
});

test('12.0 Abbrechen: Blender endet, kein Bild bleibt zurück', async () => {
  await M.oeffne(LANGSAM);
  const { id } = await M.starteVorschau(LANGSAM, E());
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(M.zustand().zustand, 'laeuft');
  assert.ok(M.zustand().von === 400 && M.zustand().sample >= 0);
  assert.equal(M.beschaeftigt(), true);
  assert.equal(M.abbrechen(), true);
  const z = await warteVorschau();
  assert.equal(z.zustand, 'abgebrochen');
  assert.equal(M.beschaeftigt(), false);
  assert.equal(fs.existsSync(path.join(M.daten(), 'Vorschau', id + '.png')), false);
  assert.equal(M.abbrechen(), false);
  assert.deepEqual(fs.readdirSync(M.daten()).filter((n) => n.startsWith('auftrag-')), []);
});

test('12.0 Routen: Seite, Stand, Schutz der schreibenden Anfragen', async () => {
  const server = http.createServer(async (req, res) => { if (!(await M(req, res, 'http://test.lokal'))) { res.writeHead(404); res.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const post = (route, body, kopf = { Origin: 'http://test.lokal', 'Content-Type': 'application/json' }) => fetch(basis + route, { method: 'POST', headers: kopf, body: JSON.stringify(body) });
  try {
    let r = await fetch(basis + '/blender');
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Kodini <em>Blender<\/em>/);
    assert.match(await (await fetch(basis + '/blender120.js')).text(), /Blender120/);
    const s = await (await fetch(basis + '/blender120/stand')).json();
    assert.equal(s.blender.version, 'Blender 4.5.0 LTS');
    assert.equal(s.mindest, '4.2');
    assert.equal(s.beschaeftigt, false);
    assert.ok(Array.isArray(s.zuletzt));
    assert.equal((await post('/blender120/oeffne', { datei: GUT }, { 'Content-Type': 'application/json' })).status, 403);
    assert.equal((await post('/blender120/oeffne', { datei: GUT }, { Origin: 'http://fremd.example', 'Content-Type': 'application/json' })).status, 403);
    assert.equal((await post('/blender120/oeffne', { datei: GUT }, { Origin: 'http://test.lokal', 'Content-Type': 'text/plain' })).status, 403);
    r = await post('/blender120/oeffne', { datei: GUT });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).info.szenen.length, 2);
    r = await post('/blender120/oeffne', { datei: KAPUTT });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /nicht öffnen/);
    r = await post('/blender120/ordner', { pfad: proj });
    assert.deepEqual((await r.json()).ordner, ['Unterordner']);
    r = await post('/blender120/vorschau', { datei: GUT, einstellungen: E() });
    const { id } = await r.json();
    await warteVorschau();
    r = await fetch(basis + '/blender120/bild/' + id + '.png');
    assert.equal(r.headers.get('content-type'), 'image/png');
    assert.equal((await r.arrayBuffer()).byteLength > 60, true);
    assert.equal((await fetch(basis + '/blender120/bild/..%2f..%2fzuletzt.json')).status, 403);
    assert.equal((await fetch(basis + '/blender120/bild/00000000-0000-0000-0000-000000000000.png')).status, 404);
    assert.equal((await post('/blender120/gibtsnicht', {})).status, 404);
    r = await post('/blender120/vergiss', { datei: GUT });
    assert.equal((await r.json()).zuletzt.some((x) => x.datei === GUT), false);
    assert.equal((await post('/blender120/abbrechen', {})).status, 200);
  } finally { server.close(); }
});

test('12.0 Einbindung: Server, Studio, Hilfsskript, Anleitung', () => {
  const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
  assert.match(lies('server.cjs'), /require\("\.\/blender120\.cjs"\)\(req,res,url,folder\)/);
  assert.match(lies('medien.cjs'), /require\('\.\/blender120\.cjs'\)\.finde\(\)/);
  const studio = require('../testhilfe/seite.cjs')('studio');
  assert.match(studio, /<button id=blender120btn[^>]*>Blender<\/button>/);
  assert.match(studio, /<iframe hidden title="Blender" id=blender120 /);
  assert.match(studio, require('../testhilfe/stand.cjs').ANZEIGE);
  const py = lies('blender120.py');
  assert.doesNotMatch(py, /save_mainfile\(|wm\.save(?!_as_mainfile\(filepath=ziel)/, 'das Hilfsskript speichert die geöffnete .blend-Datei nie (seit 14.1 nur eine neu gebaute Szene an ihr Ziel)');
  assert.match(py, /BLENDER_EEVEE_NEXT/);
  assert.match(py, /gleiche_datei\(bpy\.data\.filepath, auftrag\["datei"\]\)/);
  const seite = require('../testhilfe/seite.cjs')('blender');
  assert.doesNotMatch(seite, /ß/);
  assert.match(seite, /<script src="\/blender120\.js"><\/script>/);
  assert.equal(JSON.parse(lies('package.json')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(lies('Anleitung.txt'), /KODINI ANIMATION STUDIO · ETAPPE 12\.0 · BLENDER: PROJEKT ÖFFNEN UND VORSCHAU/);
  assert.match(lies('.gitignore'), /^StudioDaten\/$/m);
});
