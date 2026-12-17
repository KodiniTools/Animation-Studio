'use strict';
// Etappe 13.4 · Einheitliche Verwaltung aller Renderaufträge (auftraege134.cjs):
// Regeln des Registers, Routen, und dass jeder Bereich seine Aufträge wirklich meldet
// (MP4-Export, Schnitt und Film mit echtem FFmpeg; Blender mit der Attrappe aus testhilfe/).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-auftraege134-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
process.env.KODINI_EXPORTS = path.join(TMP, 'exports');
process.env.KODINI_BLENDER = path.join(__dirname, '..', 'testhilfe', 'attrappe-blender120.cjs');
const VIDEOS = path.join(TMP, 'Videos');
fs.mkdirSync(VIDEOS, { recursive: true });
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const A = require('../auftraege134.cjs');
const wurzel = path.join(__dirname, '..');
const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
const seite = require('../testhilfe/seite.cjs');
const stand = require('../testhilfe/stand.cjs');
const hatFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
const ohne = !hatFfmpeg && 'FFmpeg ist auf diesem Rechner nicht installiert';
const URL0 = 'http://test.lokal';
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const von = (art) => A.liste().filter((a) => a.art === art);
const ID = (n) => '00000000-0000-4000-8000-00000000000' + n;

async function mitServer(bediene, fn) {
  const server = http.createServer(async (req, res) => { try { if (!(await bediene(req, res))) { res.writeHead(418); res.end('{}'); } } catch (e) { res.writeHead(500); res.end(JSON.stringify({ error: e.message })); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const ruf = async (route, { methode = 'GET', kopf = {}, rumpf } = {}) => { const r = await fetch(basis + route, { method: methode, headers: kopf, body: rumpf }); return [r.status, await r.json()]; };
  try { return await fn(ruf); } finally { server.close(); }
}

test('13.4 Register: Beginn, Fortschritt und Ende; wer zuerst meldet, gilt; laufende stehen oben', async () => {
  A.leere();
  assert.deepEqual(A.liste(), []);
  assert.throws(() => A.beginne({ art: 'gibtsnicht' }), /Unbekannte Art/);
  assert.throws(() => A.beginne(), /Unbekannte Art/);
  const a = A.beginne({ art: 'szene', titel: '  Mein   Export\n ' + 'x'.repeat(300) });
  let [e] = A.liste();
  assert.deepEqual([e.id, e.art, e.zustand, e.anteil, e.ende, e.datei, e.ordner, e.fehler, e.abbrechbar], [a.id, 'szene', 'laeuft', null, null, '', 'Videos', '', false]);
  assert.match(a.id, /^[0-9a-f-]{36}$/);
  assert.equal(e.titel.length, 120, 'Titel wird gekürzt'); assert.ok(e.titel.startsWith('Mein Export x'), 'Leerraum wird zusammengezogen');
  assert.ok(Math.abs(e.beginn - Date.now()) < 2000);
  a.fortschritt(0.25, 'Bild 6 von 24'); [e] = A.liste();
  assert.deepEqual([e.anteil, e.text], [0.25, 'Bild 6 von 24']);
  a.fortschritt(7); assert.equal(A.liste()[0].anteil, 1, 'Anteil bleibt zwischen 0 und 1');
  a.fortschritt(NaN); a.fortschritt('viel'); a.fortschritt(null); assert.equal(A.liste()[0].anteil, 1, 'unbrauchbare Werte ändern nichts');
  a.fortschritt(0.5); assert.equal(A.liste()[0].text, 'Bild 6 von 24', 'ohne neuen Text bleibt der alte');
  a.fertig({ datei: 'Kodini-Szene-1.mp4' }); [e] = A.liste();
  assert.deepEqual([e.zustand, e.anteil, e.datei, e.ordner, e.text, e.abbrechbar], ['fertig', 1, 'Kodini-Szene-1.mp4', 'Videos', '', false]);
  assert.ok(e.ende >= e.beginn);
  a.fehler('zu spät'); a.abgebrochen(); a.fortschritt(0.1, 'nochmal');
  assert.deepEqual([A.liste()[0].zustand, A.liste()[0].fehler, A.liste()[0].anteil], ['fertig', '', 1], 'nach dem Ende ändert sich nichts mehr');
  // Fehler und Abbruch
  const b = A.beginne({ art: 'film', titel: 'B' }); b.fehler();
  assert.deepEqual([von('film')[0].zustand, von('film')[0].fehler], ['fehler', 'Der Auftrag ist fehlgeschlagen.']);
  const c = A.beginne({ art: 'schnitt', titel: 'C' }); c.fortschritt(0.4); c.fehler('FFmpeg\n  fehlt ' + 'y'.repeat(900));
  assert.equal(von('schnitt')[0].fehler.length, 500); assert.equal(von('schnitt')[0].anteil, 0.4, 'der erreichte Stand bleibt sichtbar');
  // Reihenfolge: laufende zuerst (älteste oben), dann beendete, neueste zuerst
  await warte(5);
  const d = A.beginne({ art: 'animation', titel: 'D' }), f = A.beginne({ art: 'visualizer', titel: 'F' });
  assert.deepEqual(A.liste().map((x) => x.titel.slice(0, 1)), ['D', 'F', 'C', 'B', 'M']);
  await warte(5); d.abgebrochen();
  assert.deepEqual(A.liste().map((x) => [x.titel.slice(0, 1), x.zustand]), [['F', 'laeuft'], ['D', 'abgebrochen'], ['C', 'fehler'], ['B', 'fehler'], ['M', 'fertig']]);
  const s = A.stand();
  assert.deepEqual([s.laufend, s.wartend, s.auftraege.length, s.arten.blender], [1, 0, 5, 'Blender']);
  // aufräumen nimmt nur beendete
  assert.equal(A.raeume(), 4); assert.deepEqual(A.liste().map((x) => x.titel), ['F']);
  f.fertig({ datei: 'x.mp4', ordner: 'Exports' }); assert.equal(A.liste()[0].ordner, 'Exports');
  // der Verlauf wächst nicht unbegrenzt, laufende bleiben immer
  A.leere();
  const lang = A.beginne({ art: 'film', titel: 'läuft lange' });
  for (let i = 0; i < 60; i++) A.beginne({ art: 'szene', titel: 'Nr ' + i }).fertig({ datei: i + '.mp4' });
  const l = A.liste();
  assert.equal(l.length, 41); assert.equal(l[0].titel, 'läuft lange');
  assert.ok(l.some((x) => x.titel === 'Nr 59') && !l.some((x) => x.titel === 'Nr 19'), 'die ältesten beendeten fallen heraus');
  lang.abgebrochen();
  assert.equal(Object.isFrozen(A.ARTEN), true);
});

test('13.4 Abbrechen und Quellen: das Register ruft nur die Funktion des Bereichs, fremde Listen werden geprüft übernommen', () => {
  A.leere();
  let gerufen = 0;
  const a = A.beginne({ art: 'szene', titel: 'mit Abbruch', abbrechen: () => { gerufen++; a.abgebrochen(); } });
  const b = A.beginne({ art: 'schnitt', titel: 'ohne Abbruch' });
  assert.deepEqual(A.liste().map((x) => x.abbrechbar), [true, false]);
  assert.equal(A.abbrechen(b.id), false, 'ohne Funktion des Bereichs kein Abbruch');
  assert.equal(A.abbrechen(a.id), true); assert.equal(gerufen, 1);
  assert.equal(A.abbrechen(a.id), false, 'ein beendeter Auftrag wird nicht noch einmal abgebrochen'); assert.equal(gerufen, 1);
  for (const x of [undefined, null, 7, '', 'gibtsnicht', {}, 'blender:' + ID(1), ':' + ID(1), 'constructor:' + ID(1), '__proto__']) assert.equal(A.abbrechen(x), false, String(x));
  b.fertig();
  // Quelle
  assert.throws(() => A.quelle('Blender!', { liste: () => [] }), /Quelle ungültig/);
  assert.throws(() => A.quelle('blender', {}), /Quelle ungültig/);
  const rufe = [];
  A.quelle('blender', {
    liste: () => [
      { id: ID(1), art: 'blender', titel: 'Dock.blend · Bilder 1 bis 240', zustand: 'laeuft', anteil: 0.5, text: 'Bild 121 von 240', beginn: 1000, abbrechbar: true, geheim: 'bleibt drin' },
      { id: ID(2), art: 'blender', titel: 'Zwei', zustand: 'wartet', anteil: 0, beginn: 2000, abbrechbar: true },
      { id: ID(3), art: 'blender', titel: 'Drei', zustand: 'unterbrochen', anteil: 0.2, beginn: 500 },
      { id: ID(4), art: 'erfunden', titel: 'Vier', zustand: 'erfunden', anteil: 'x', beginn: 'gestern' },
      null, 'Unsinn',
    ],
    abbrechen: (id) => { rufe.push(id); return id === ID(1); },
  });
  const l = A.liste();
  assert.deepEqual(l.map((x) => [x.id, x.zustand, x.abbrechbar]), [['blender:' + ID(1), 'laeuft', true], ['blender:' + ID(2), 'wartet', false], [b.id, 'fertig', false], [a.id, 'abgebrochen', false], ['blender:' + ID(3), 'unterbrochen', false], ['blender:' + ID(4), 'fehler', false]]);
  assert.deepEqual(Object.keys(l[0]).sort(), ['abbrechbar', 'anteil', 'art', 'beginn', 'datei', 'ende', 'fehler', 'id', 'ordner', 'text', 'titel', 'zustand'], 'nur die gemeinsamen Felder gehen hinaus');
  assert.deepEqual([l[5].art, l[5].anteil, l[5].beginn], ['szene', null, 0], 'Unbekanntes wird auf sichere Werte gesetzt');
  assert.deepEqual([A.stand().laufend, A.stand().wartend], [1, 1]);
  assert.equal(A.abbrechen('blender:' + ID(1)), true); assert.equal(A.abbrechen('blender:' + ID(2)), false);
  assert.equal(A.abbrechen('blender:../../x'), false); assert.equal(A.abbrechen('film:' + ID(1)), false);
  assert.deepEqual(rufe, [ID(1), ID(2)], 'nur gültige Kennungen erreichen den Bereich');
  assert.equal(A.raeume(), 2); assert.equal(A.liste().length, 4, 'Aufträge einer Quelle räumt nur die Quelle selbst auf');
  // eine Quelle, die nicht antwortet, legt die Liste nicht lahm
  const alt = console.error; let gemeldet = '';
  console.error = (x) => { gemeldet += x; };
  try { A.quelle('kaputt', { liste: () => { throw Error('Platte weg'); } }); assert.equal(A.liste().length, 4); } finally { console.error = alt; }
  assert.match(gemeldet, /Auftragsliste «kaputt» nicht lesbar: Platte weg/);
  A.leere();
});

test('13.4 Routen: Liste für alle Seiten, Abbrechen und Aufräumen nur vom Studio selbst', async () => {
  A.leere();
  let gestoppt = 0;
  const a = A.beginne({ art: 'film', titel: 'Film 1', abbrechen: () => { gestoppt++; a.abgebrochen(); } });
  A.beginne({ art: 'szene', titel: 'Alt' }).fertig({ datei: 'alt.mp4' });
  await mitServer((req, res) => A(req, res, URL0), async (ruf) => {
    const json = { Origin: URL0, 'Content-Type': 'application/json' };
    let [s, j] = await ruf('/auftraege134');
    assert.equal(s, 200); assert.deepEqual([j.laufend, j.wartend, j.auftraege.map((x) => x.titel), j.arten.film], [1, 0, ['Film 1', 'Alt'], 'Film']);
    assert.ok(Math.abs(j.jetzt - Date.now()) < 3000);
    assert.equal((await ruf('/auftraege134?x=1'))[0], 200);
    assert.equal((await ruf('/auftraege134/abbrechen'))[0], 404, 'Abbrechen nie per GET');
    assert.equal((await ruf('/auftraege134x'))[0], 418, 'andere Adressen übernimmt das Modul nicht');
    const rumpf = JSON.stringify({ id: a.id });
    assert.deepEqual(await ruf('/auftraege134/abbrechen', { methode: 'POST', kopf: { 'Content-Type': 'application/json' }, rumpf }), [403, { error: 'Lokalen Studio-Server verwenden.' }]);
    assert.equal((await ruf('/auftraege134/abbrechen', { methode: 'POST', kopf: { ...json, Origin: 'http://fremd.example' }, rumpf }))[0], 403);
    assert.equal((await ruf('/auftraege134/abbrechen', { methode: 'POST', kopf: { Origin: URL0, 'Content-Type': 'text/plain' }, rumpf }))[0], 403, 'kein Formular einer fremden Seite');
    assert.equal(gestoppt, 0);
    assert.equal((await ruf('/auftraege134/abbrechen', { methode: 'POST', kopf: json, rumpf: '{kaputt' }))[0], 400);
    assert.equal((await ruf('/auftraege134/abbrechen', { methode: 'POST', kopf: json, rumpf: JSON.stringify({ id: 'x'.repeat(3000) }) }))[0], 413);
    assert.equal((await ruf('/auftraege134/loeschen', { methode: 'POST', kopf: json, rumpf: '{}' }))[0], 404);
    [s, j] = await ruf('/auftraege134/abbrechen', { methode: 'POST', kopf: json, rumpf: JSON.stringify({ id: 'gibtsnicht' }) });
    assert.deepEqual([s, j.abgebrochen, j.laufend], [200, false, 1]);
    [s, j] = await ruf('/auftraege134/abbrechen', { methode: 'POST', kopf: json, rumpf });
    assert.deepEqual([s, j.abgebrochen, j.laufend, gestoppt, j.auftraege[0].zustand], [200, true, 0, 1, 'abgebrochen']);
    [s, j] = await ruf('/auftraege134/aufraeumen', { methode: 'POST', kopf: json, rumpf: '{}' });
    assert.deepEqual([s, j.entfernt, j.auftraege], [200, 2, []]);
  });
});

test('13.4 MP4-Export meldet Beginn, Fortschritt, Ergebnis, Abbruch und Fehler', { skip: ohne }, async () => {
  A.leere();
  const export54 = require('../export54.cjs');
  const BILD = Buffer.alloc(1920 * 1080 * 4, 90);
  await mitServer((req, res) => export54(req, res, VIDEOS, URL0).then(() => true), async (ruf) => {
    const post = (route, rumpf) => ruf(route, { methode: 'POST', kopf: { Origin: URL0 }, rumpf });
    let [, start] = await post('/export54/start/24/1');
    let [e] = von('szene');
    assert.deepEqual([e.zustand, e.anteil, e.abbrechbar, e.titel], ['laeuft', null, true, '1920 × 1080 · 1 s · 24 Bilder/s']);
    for (let i = 0; i < 12; i++) await post('/export54/frame/' + start.token + '/' + i, BILD);
    assert.equal(von('szene')[0].anteil, 0.5);
    for (let i = 12; i < 24; i++) await post('/export54/frame/' + start.token + '/' + i, BILD);
    const [, ende] = await post('/export54/finish/' + start.token);
    [e] = von('szene');
    assert.deepEqual([e.zustand, e.anteil, e.datei, e.ordner, e.abbrechbar], ['fertig', 1, ende.file, 'Videos', false]);
    assert.ok(fs.existsSync(path.join(VIDEOS, e.datei)));
    // Abbruch aus der Auftragsliste beendet den Export wirklich
    [, start] = await post('/export54/start/24/1');
    await post('/export54/frame/' + start.token + '/0', BILD);
    const lauf = von('szene').find((x) => x.zustand === 'laeuft');
    assert.equal(A.abbrechen(lauf.id), true);
    assert.equal(von('szene').find((x) => x.id === lauf.id).zustand, 'abgebrochen');
    assert.equal((await post('/export54/frame/' + start.token + '/1', BILD))[0], 404, 'der Export ist beendet');
    // Fehler: Bild in falscher Reihenfolge
    [, start] = await post('/export54/start/24/1');
    assert.equal((await post('/export54/frame/' + start.token + '/3', BILD))[0], 500);
    const f = von('szene').find((x) => x.zustand === 'fehler');
    assert.equal(f.fehler, 'Bildfolge unvollständig.');
    // abgelehnte Anfragen legen keinen Auftrag an
    const vorher = A.liste().length;
    assert.equal((await post('/export54/start/23/1'))[0], 500);
    assert.equal(A.liste().length, vorher);
    await warte(300);
    assert.deepEqual(A.liste().map((x) => x.zustand).sort(), ['abgebrochen', 'fehler', 'fertig']);
    assert.deepEqual(fs.readdirSync(VIDEOS).filter((n) => n.endsWith('.part')), []);
  });
});

test('13.4 Schnitt und Film melden ihre Aufträge', { skip: ohne }, async () => {
  A.leere();
  const schnitt = require('../schnitt.cjs');
  await mitServer((req, res) => schnitt(req, res, () => [], URL0), async (ruf) => {
    const post = (route, rumpf) => ruf(route, { methode: 'POST', kopf: { Origin: URL0, 'X-Studio': '3' }, rumpf: JSON.stringify(rumpf) });
    const m = { a: 1, b: 2, vi: 0, vo: 0, ai: 0, ao: 0, g: 1, tracks: [] };
    const [s, ziel] = await post('/ausgabe', { id: 'gold', m });
    assert.equal(s, 200);
    const [e] = von('schnitt');
    assert.deepEqual([e.zustand, e.titel, e.datei, e.ordner, e.abbrechbar], ['fertig', 'gold · 1.0 s', path.basename(ziel), 'Exports', false]);
    assert.equal((await post('/ausgabe', { id: 'file:gibtsnicht.mp4', m }))[0], 400);
    assert.equal((await post('/ausgabe', { id: 'gold', m: { ...m, g: 2 } }))[0], 400);
    assert.equal(von('schnitt').length, 1, 'abgelehnte Anfragen legen keinen Auftrag an');
  });
  const film94 = require('../film94.cjs'), F = require('../film94.js');
  const clip = (name, farbe) => execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=' + farbe + ':s=320x180:r=25:d=2', '-pix_fmt', 'yuv420p', path.join(VIDEOS, name)]);
  clip('a.mp4', 'red'); clip('b.mp4', 'blue');
  const id = '55555555-5555-4555-8555-555555555555', f = F.neu(id, 'Mein Film');
  F.hinzu(f, { video: 'a.mp4', name: 'A', dauer: 2, uebergang: 'fade', blende: 0.5 }); F.hinzu(f, { video: 'b.mp4', name: 'B', dauer: 2 });
  film94.speichere(id, f);
  const videos = () => fs.readdirSync(VIDEOS);
  await film94.baue(id, 30, VIDEOS, videos);
  let [e] = von('film');
  assert.deepEqual([e.zustand, e.titel, e.abbrechbar], ['laeuft', 'Mein Film · 2 Teile', true]);
  await film94.fertig();
  [e] = von('film');
  assert.deepEqual([e.zustand, e.anteil, e.datei], ['fertig', 1, film94.stand().datei]);
  await film94.baue(id, 30, VIDEOS, videos);
  assert.equal(A.abbrechen(von('film').find((x) => x.zustand === 'laeuft').id), true, 'Abbruch aus der Auftragsliste');
  await film94.fertig();
  assert.deepEqual(von('film').map((x) => x.zustand).sort(), ['abgebrochen', 'fertig']);
  assert.equal(film94.stand().fehler, 'Abgebrochen.');
  await assert.rejects(film94.baue('66666666-6666-4666-8666-666666666666', 30, VIDEOS, videos));
  assert.equal(von('film').length, 2, 'ein Film, der gar nicht startet, erscheint nicht als Auftrag');
});

test('13.4 Blender: die eigene Warteschlange erscheint in der gemeinsamen Liste', async () => {
  A.leere();
  delete require.cache[require.resolve('../blender120.cjs')]; // neu laden, damit sich Blender nach leere() wieder anbindet
  const M = require('../blender120.cjs');
  M.setzeVideos(VIDEOS);
  const proj = path.join(TMP, 'Projekte'); fs.mkdirSync(proj, { recursive: true });
  const EINS = path.join(proj, 'Eins.blend'); fs.writeFileSync(EINS, 'BLENDER');
  const E = (mehr = {}) => ({ szene: 'Scene', aufloesung: 'hd', start: 1, ende: 4, engine: 'cycles', bild: 1, halb: true, skripte: false, ...mehr });
  await M.oeffne(EINS);
  const a = await M.starteRender(EINS, E(), false, true), b = await M.starteRender(EINS, E({ start: 10, ende: 11 }), false, true);
  const l = von('blender');
  assert.deepEqual(l.map((x) => [x.id, x.zustand, x.titel, x.text, x.anteil, x.abbrechbar]), [
    ['blender:' + a.id, 'wartet', 'Eins.blend · Bilder 1 bis 4', 'Platz 1 in der Warteschlange', 0, false],
    ['blender:' + b.id, 'wartet', 'Eins.blend · Bilder 10 bis 11', 'Platz 2 in der Warteschlange', 0, false]]);
  assert.deepEqual([A.stand().laufend, A.stand().wartend], [0, 2]);
  assert.equal(A.abbrechen('blender:' + a.id), false, 'ein wartender Auftrag wird auf der Blender-Seite entfernt, nicht hier abgebrochen');
  assert.equal(A.raeume(), 0); assert.equal(von('blender').length, 2);
  M.verwerfe(a.id); M.verwerfe(b.id);
  assert.deepEqual(von('blender'), []);
});

test('13.4 Einbindung: alle Bereiche melden, Studio zeigt die Liste, Version, Anleitung', () => {
  for (const [datei, muster] of [['export54.cjs', /auftraege\.beginne\(\{art:ton&&!szene\?'visualizer':'szene'/], ['schnitt.cjs', /auftraege\.beginne\(\{art:'schnitt'/], ['film94.cjs', /auftraege\.beginne\(\{ art: 'film'/], ['animation.cjs', /p\.mode==='video'\?auftraege\.beginne\(\{art:'animation'/], ['blender120.cjs', /require\('\.\/auftraege134\.cjs'\)\.quelle\('blender'/]])
    assert.match(lies(datei), muster, datei);
  const server = lies('server.cjs');
  assert.ok(server.indexOf('blender120.cjs') < server.indexOf('auftraege134.cjs') && server.indexOf('auftraege134.cjs') < server.indexOf('animation.cjs'), 'die Route steht hinter Blender (dessen Liste ist dann angebunden)');
  const modul = lies('auftraege134.cjs');
  assert.doesNotMatch(modul, /require\('node:(fs|child_process)'\)|spawn|writeFile/, 'das Register startet und speichert selbst nichts');
  assert.doesNotMatch(modul, /ß/);
  const studio = seite('studio');
  assert.match(studio, /<button id=auftraege134btn title="Alle Renderaufträge des Studios anzeigen">Aufträge<\/button><button id=protokoll130btn/);
  assert.match(studio, /<script src=\/skripte\/studio-auftraege\.js><\/script>/);
  assert.match(studio, /fetch\('\/auftraege134'\+pfad/);
  assert.match(studio, /\.a134\.laeuft\{border-color:var\(--cyan\)\}/);
  assert.match(studio, /prefers-reduced-motion:reduce\)\{\.a134 \.balken134\.offen i\{animation:none/);
  assert.doesNotMatch(lies('Skripte/studio-auftraege.js'), /innerHTML|ß/, 'Titel und Meldungen kommen nur als Text in die Seite');
  assert.match(studio, stand.ANZEIGE);
  assert.equal(JSON.parse(lies('package.json')).version, stand.VERSION);
  assert.match(lies('Anleitung.txt'), /KODINI ANIMATION STUDIO · ETAPPE 13\.4 · /);
  assert.match(lies('README.md'), /## Renderaufträge \(13\.4\)/);
});
