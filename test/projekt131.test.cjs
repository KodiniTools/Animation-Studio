'use strict';
// Etappe 13.1 · Projektdatei (.kodini): Export, Import, Ablehnung beschädigter Dateien und
// Lesbarkeit von Dateien älterer Etappen. Die Dateien in test/daten131 stammen unverändert aus den
// Szeneneditoren der Etappen 6.2, 8.1, 9.5 und 12.3 (dort über „Aktuellen Stand exportieren“ erzeugt).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const P = require('../projekt131.js');
const V = require('../versionen62.js');
const D110 = require('../drei110.js');

const wurzel = path.join(__dirname, '..');
const alt = (name) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'daten131', name)));
const BILD = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const szene = () => ({
  items: [
    { id: 1, x: 960, y: 540, r: 0, opacity: 100, hidden: false, i: 4, w: 800 },
    { id: 2, x: 960, y: 700, r: 0, opacity: 90, hidden: false, text: 'Grüsse aus Zürich · 你好', size: 96, color: '#ffffff', font: 5, fx: { entry: 'fade', tin: 1 }, keys: [{ u: 0, x: 960, y: 700, r: 0, s: 100, a: 100, e: 'soft' }, { u: 1, x: 900, y: 600, r: 10, s: 120, a: 50, e: 'linear' }] },
  ],
  id: 2, bg: { mode: 'pic', one: '#124766', two: '#020b1b', pic: 4 }, seconds: 8,
});
const projekt = () => ({ scene: szene(), seq: 2, images: [[BILD, 'Eigenes Bild.png']] });
const SCHRIFT = [Buffer.from('keine echte Schrift, nur Bytes').toString('base64')];
/** Baut eine Datei mit beliebigem Rumpf und gültiger Prüfsumme (für Fälle, die der Export nie erzeugt). */
function roh(rumpf) {
  const body = Buffer.from(typeof rumpf === 'string' ? rumpf : JSON.stringify(rumpf));
  return new Uint8Array(Buffer.concat([Buffer.from('KODINI-1\n' + createHash('sha256').update(body).digest('hex') + '\n'), body]));
}
const voll = (aendern = () => {}) => { const d = { version: 1, name: 'Probe', preview: BILD, ...projekt(), fonts: SCHRIFT }; aendern(d); return d; };

test('13.1 Export und Import: was exportiert wird, kommt unverändert zurück', async () => {
  const bytes = await P.baue('Meine Szene · Zürich', BILD, projekt(), SCHRIFT);
  assert.ok(bytes instanceof Uint8Array);
  const teile = V.kodiniTeile(bytes);
  assert.ok(teile, 'Kopf KODINI-1, 64 Hex-Zeichen, Zeilenende');
  assert.equal(teile.hash, createHash('sha256').update(teile.body).digest('hex'), 'die Prüfsumme gehört zum Rumpf');
  const { d, ohneDrehbuch } = await P.lies(bytes);
  assert.equal(ohneDrehbuch, false);
  assert.deepEqual([d.version, d.name, d.preview, d.seq], [1, 'Meine Szene · Zürich', BILD, 2]);
  assert.deepEqual(d.scene, szene());
  assert.deepEqual(d.images, [[BILD, 'Eigenes Bild.png']]);
  assert.deepEqual(d.fonts, SCHRIFT);
  assert.deepEqual(Buffer.from(await P.baue(d.name, d.preview, { scene: d.scene, seq: d.seq, images: d.images }, d.fonts)), Buffer.from(bytes), 'erneuter Export ergibt dieselben Bytes');
  assert.equal(await P.hash(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(P.GRENZE, 200 * 1024 * 1024);
});

test('13.1 Alte Projektversionen bleiben lesbar: Dateien aus 6.2, 8.1, 9.5 und 12.3', async () => {
  const erwartet = {
    'szene-6.2.kodini': (s) => { assert.equal(s.camera.keys.length, 2); assert.deepEqual([s.camera.keys[1].x, s.camera.keys[1].z], [120, 130]); assert.equal(s.items.find((o) => o.p).p.preset, 'funken'); assert.equal(s.items[2].fx.letters, 'typewriter'); assert.equal(s.seconds, 6); assert.equal(s.regie, undefined); assert.equal(s.audio, undefined); },
    'szene-8.1.kodini': (s) => { assert.deepEqual([s.audio.name, s.audio.start, s.audio.gain, s.audio.marker, s.audio.teil, s.audio.rasten], ['Probe Musik.mp3', 1.5, 80, 'takt', 2, true]); assert.deepEqual(s.audio.eigene, [0.5, 2.25, 4]); assert.equal(s.seconds, 10); },
    'szene-9.5.kodini': (s) => { assert.deepEqual(s.regie.abschnitte.map((a) => [a.name, a.start, a.ende, a.kamera]), [['Auftakt', 0, 3, 'heran'], ['Abschnitt 2', 3, 6, 'ruhig'], ['Abschnitt 3', 6, 8, 'ruhig']]); assert.deepEqual(s.items.map((o) => o.abschnitt ?? null), [null, 1, 2, null]); assert.equal(s.audio.marker, 'schlag'); },
    'szene-12.3.kodini': (s) => { const d = s.items.find((o) => o.d).d; assert.deepEqual(d.objekte.map((o) => o.art), ['wuerfel', 'kugel']); assert.equal(d.objekte[0].keys.length, 2); assert.equal(d.kamera.keys.length, 2); assert.equal(d.lichter.length, 2); assert.equal(D110.stimmung(d), 'licht'); assert.equal(s.regie.abschnitte.length, 2); },
  };
  const dateien = fs.readdirSync(path.join(__dirname, 'daten131')).filter((n) => n.endsWith('.kodini')).sort();
  assert.deepEqual(dateien, Object.keys(erwartet).sort(), 'jede Prüfdatei hat eine Erwartung');
  for (const name of dateien) {
    const bytes = alt(name), { d, ohneDrehbuch } = await P.lies(bytes);
    assert.equal(ohneDrehbuch, false, name);
    assert.match(d.name, /^Alt \d+$/, name);
    assert.match(d.preview, /^data:image\/webp;base64,/, name);
    assert.ok(d.scene.items.length >= 4, name + ': die Ebenen der Beispielszene sind da');
    erwartet[name](d.scene);
    // Öffnen und erneut exportieren verliert nichts: die Szene bleibt Feld für Feld gleich
    const neu = await P.lies(await P.baue(d.name, d.preview, { scene: d.scene, seq: d.seq, images: d.images }, d.fonts));
    assert.deepEqual(neu.d, d, name);
  }
});

test('13.1 Beschädigte und fremde Dateien werden mit verständlicher Meldung abgelehnt', async () => {
  const gut = await P.baue('Probe', BILD, projekt(), SCHRIFT);
  const fall = async (bytes, meldung, was) => assert.rejects(P.lies(bytes), (e) => e instanceof P.ProjektFehler && meldung.test(e.message), was);
  await fall(new Uint8Array(Buffer.from('PK\u0003\u0004 keine Kodini-Datei')), /Keine unterstützte Kodini-Projektdatei/, 'fremde Datei');
  await fall(new Uint8Array(0), /Keine unterstützte Kodini-Projektdatei/, 'leere Datei');
  assert.equal((await P.lies(Buffer.from(gut))).d.name, 'Probe', 'ein Buffer aus Node ist ebenfalls lesbar');
  await fall('KODINI-1', /Maximale Dateigrösse/, 'Text statt Bytes');
  await fall(gut.subarray(0, gut.length - 10), /Datei beschädigt oder unvollständig/, 'abgeschnitten');
  const gekippt = gut.slice(); gekippt[200] ^= 1;
  await fall(gekippt, /Datei beschädigt oder unvollständig/, 'ein Bit im Rumpf gekippt');
  const kopf = gut.slice(); kopf[20] = kopf[20] === 48 ? 49 : 48;
  await fall(kopf, /Datei beschädigt oder unvollständig/, 'Prüfsumme im Kopf geändert');
  await fall(roh('{"version":1,'), /Projektdatei nicht lesbar/, 'kein JSON');
  await fall(roh('{"version":1,"name":"x","__proto__":{"a":1}}'), /Projektdatei nicht lesbar/, 'gefährlicher Schlüssel');
  await fall(roh(JSON.stringify(voll()).replace('"hidden":false', '"constructor":{},"hidden":false')), /Projektdatei nicht lesbar/, 'gefährlicher Schlüssel in einer Ebene');
  await fall(roh('null'), /ungültige oder fehlende Daten/);
  for (const [was, aendern] of [
    ['künftige Version', (d) => { d.version = 2; }], ['ohne Version', (d) => { delete d.version; }],
    ['leerer Name', (d) => { d.name = '   '; }], ['Name zu lang', (d) => { d.name = 'x'.repeat(81); }], ['Name keine Zeichenkette', (d) => { d.name = 5; }],
    ['ohne Szene', (d) => { delete d.scene; }], ['ohne Bilderliste', (d) => { delete d.images; }], ['ohne Schriften', (d) => { delete d.fonts; }],
    ['Vorschau fehlt', (d) => { delete d.preview; }], ['Vorschau aus dem Netz', (d) => { d.preview = 'https://example.org/bild.png'; }], ['Vorschau als SVG', (d) => { d.preview = 'data:image/svg+xml;base64,AAAA'; }],
    ['Bild aus dem Netz', (d) => { d.images = [['https://example.org/bild.png', 'x']]; }], ['Bild ohne Namen', (d) => { d.images = [[BILD]]; }], ['Bild als Skript', (d) => { d.images = [['data:text/html;base64,AAAA', 'x']]; }], ['Bild kein Paar', (d) => { d.images = [BILD]; }],
    ['Schrift keine Zeichenkette', (d) => { d.fonts = [{ bytes: 1 }]; }],
  ]) await fall(roh(voll(aendern)), /ungültige oder fehlende Daten/, was);
  // SVG als eigenes Bild ist erlaubt; ob es Skripte enthält, prüft die Oberfläche mit dem Browser
  const svg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"/>');
  assert.equal((await P.lies(roh(voll((d) => { d.images = [[svg, 'Logo.svg']]; })))).d.images[0][0], svg);
  assert.deepEqual([P.istSvg(svg), P.istSvg(BILD), P.istSvg(null)], [true, false, false]);
});

test('13.1 Prüfung der Szene: jede Regel lehnt ab, bevor etwas gespeichert oder importiert wird', () => {
  const ok = (aendern = () => {}) => { const d = { ...projekt(), fonts: SCHRIFT }; aendern(d, d.scene); return d; };
  assert.doesNotThrow(() => P.pruefe(ok()));
  assert.doesNotThrow(() => P.pruefe(ok((d, s) => { s.items = []; d.seq = 0; s.bg.pic = 0; })), 'leere Szene');
  assert.doesNotThrow(() => P.pruefe(ok((d, s) => { s.items[1].keys = null; delete s.items[1].fx; s.camera = null; s.regie = undefined; s.audio = null; })), 'alles Wahlfreie fehlt');
  const allgemein = /ungültige oder fehlende Daten/;
  for (const [was, aendern, meldung = allgemein] of [
    ['Dauer 0', (d, s) => { s.seconds = 0; }], ['Dauer 61', (d, s) => { s.seconds = 61; }], ['Dauer fehlt', (d, s) => { delete s.seconds; }],
    ['gewählte Ebene keine Zahl', (d, s) => { s.id = 'a'; }], ['seq negativ', (d) => { d.seq = -1; }], ['seq Kommazahl', (d) => { d.seq = 2.5; }],
    ['Ebenen keine Liste', (d, s) => { s.items = {}; }], ['Ebene null', (d, s) => { s.items[0] = null; }, /Drehbuch der Szene ist ungültig/],
    ['Hintergrundart', (d, s) => { s.bg.mode = 'video'; }], ['Hintergrundfarbe', (d, s) => { s.bg.one = 'rot'; }], ['Hintergrundbild fehlt', (d, s) => { s.bg.pic = 5; }], ['Hintergrund fehlt', (d, s) => { delete s.bg; }],
    ['Nummer doppelt', (d, s) => { s.items[1].id = 1; }], ['Nummer über seq', (d, s) => { s.items[1].id = 3; }], ['Nummer 0', (d, s) => { s.items[0].id = 0; }],
    ['Deckkraft 101', (d, s) => { s.items[0].opacity = 101; }], ['Lage unendlich', (d, s) => { s.items[0].x = Infinity; }], ['Lage fehlt', (d, s) => { delete s.items[0].y; }],
    ['Bild fehlt', (d, s) => { s.items[0].i = 5; }], ['Bildbreite 0', (d, s) => { s.items[0].w = 0; }],
    ['Text ohne Grösse', (d, s) => { delete s.items[1].size; }], ['Textfarbe', (d, s) => { s.items[1].color = '#fff'; }], ['Schrift fehlt', (d, s) => { s.items[1].font = 6; }], ['Text keine Zeichenkette', (d, s) => { s.items[1].text = 5; }],
    ['Keyframes keine Liste', (d, s) => { s.items[1].keys = 'x'; }], ['Keyframes ungeordnet', (d, s) => { s.items[1].keys.reverse(); }], ['Keyframe ausserhalb', (d, s) => { s.items[1].keys[1].u = 1.2; }], ['Keyframe-Verlauf', (d, s) => { s.items[1].keys[0].e = 'bounce'; }],
    ['Effekte als Liste', (d, s) => { s.items[1].fx = []; }], ['Effektwert keine Zahl', (d, s) => { s.items[1].fx.tin = '1'; }], ['Pfad mit drei Werten', (d, s) => { s.items[1].fx.path = [0, 0, 1]; }],
    ['Kamera ohne Keys', (d, s) => { s.camera = { shake: 0 }; }], ['Kamera-Key nach dem Ende', (d, s) => { s.camera = { keys: [{ t: 9, x: 0, y: 0, z: 100, r: 0, e: 'soft' }] }; }],
    ['Partikel unbekannt', (d, s) => { s.items[0] = { id: 1, x: 0, y: 0, r: 0, opacity: 100, p: { preset: 'gibtsnicht' } }; }],
    ['Musik unvollständig', (d, s) => { s.audio = { ton: 'x.wav' }; }],
    ['Drehbuch mit Lücke', (d, s) => { s.regie = { abschnitte: [{ id: 1, name: 'A', start: 0, ende: 3, absicht: '', text: '', kamera: 'ruhig', uebergang: 'fade', blende: 0.6 }] }; }, /Drehbuch der Szene ist ungültig/],
    ['Zuordnung ohne Drehbuch', (d, s) => { s.items[0].abschnitt = 1; }, /Drehbuch der Szene ist ungültig/],
    ['3D-Ebene ungültig', (d, s) => { s.items[0] = { id: 1, x: 960, y: 540, r: 0, opacity: 100, d: { objekte: 'x' } }; }, /3D-Ebene der Szene ist ungültig/],
    ['3D-Ebene mit Bild zugleich', (d, s) => { s.items[0] = { id: 1, x: 960, y: 540, r: 0, opacity: 100, i: 0, w: 5, d: D110.neu() }; }, /3D-Ebene der Szene ist ungültig/],
    ['zu viele 3D-Ebenen', (d, s) => { s.items = Array.from({ length: D110.GRENZEN.ebenen + 1 }, (_, i) => ({ id: i + 1, x: 960, y: 540, r: 0, opacity: 100, d: D110.neu() })); d.seq = s.items.length; s.id = 1; s.bg.pic = 0; }, /zu viele 3D-Ebenen/],
  ]) assert.throws(() => P.pruefe(ok(aendern)), (e) => e instanceof P.ProjektFehler && meldung.test(e.message), was);
  assert.equal(Object.isFrozen(P.FX_VORGABE), true);
  assert.deepEqual([P.FX_VORGABE.entry, P.FX_VORGABE.tin, P.FX_VORGABE.zoom, P.FX_VORGABE.path], ['none', 1, 100, null]);
});

test('13.1 Beschädigtes Drehbuch: die Szene wird trotzdem importiert, das Drehbuch entfällt', async () => {
  const d = voll((x) => { x.scene.regie = { abschnitte: [{ id: 1, start: 2 }] }; x.scene.items[0].abschnitt = 7; });
  const r = await P.lies(roh(d));
  assert.equal(r.ohneDrehbuch, true);
  assert.equal(r.d.scene.regie, undefined);
  assert.equal(r.d.scene.items[0].abschnitt, undefined);
  assert.equal(r.d.scene.items.length, 2, 'die Ebenen bleiben');
  await assert.rejects(P.baue('x', BILD, { ...projekt(), scene: d.scene }, SCHRIFT), /Drehbuch der Szene ist ungültig/, 'der Export selbst schreibt kein beschädigtes Drehbuch');
});

test('13.1 Einbindung: der Szeneneditor nutzt das Modul, der Server liefert es aus', () => {
  const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
  const html = lies('szene.html'), i = (n) => html.indexOf('<script src=/' + n + '></script>');
  for (const n of ['effekte6.js', 'regie90.js', 'ton80.js', 'drei110.js']) assert.ok(i(n) > 0 && i(n) < i('projekt131.js'), n + ' lädt vor projekt131.js');
  assert.ok(i('projekt131.js') < i('skripte/szene-grundlage.js'), 'das Modul lädt vor dem Code des Szeneneditors (seit 13.3 im Ordner Skripte)');
  const s = require('../testhilfe/seite.cjs')('szene');
  assert.match(lies('Skripte/szene-grundlage.js'), /const defaults52=Projekt131\.FX_VORGABE;/);
  assert.match(s, /const inspect56=P131\.pruefe,digest56=P131\.hash;/);
  assert.match(s, /await P131\.baue\(name,preview,d,fonts\)/);
  assert.match(s, /await P131\.lies\(new Uint8Array\(await file\.arrayBuffer\(\)\)\)/);
  assert.match(s, /!xml\.querySelector\('script,foreignObject,parsererror'\)/, 'die SVG-Prüfung mit dem Browser bleibt im Szeneneditor');
  assert.doesNotMatch(s, /function inspect56\(/, 'die Regeln stehen nur noch an einer Stelle');
  assert.match(lies('server.cjs'), /req\.url==='\/projekt131\.js'/);
  assert.match(lies('.gitignore'), /!test\/daten131\/\*\.kodini/, 'die Prüfdateien gehören ins Repo, eigene .kodini-Dateien nicht');
  assert.doesNotMatch(lies('projekt131.js'), /ß/);
});
