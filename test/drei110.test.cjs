'use strict';
// Etappe 11.0 und 11.1 · 3D-Ebene und Materialien: Regeln (drei110.js) und Auslieferung von Three.js (drei110.cjs).
// Die Tests brauchen kein Three.js: Der Paketordner wird als Attrappe in einem Temp-Ordner angelegt.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const D = require('../drei110.js');
const drei110 = require('../drei110.cjs');
const K = require('../ki82.js');
const P = require('../pruef93.js');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-drei110-'));
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const wirft = (fn, muster) => assert.throws(fn, (e) => e instanceof D.DreiFehler && muster.test(e.message), String(muster));

function attrappe(name, version, dateien = ['build/three.module.js', 'build/three.core.js', 'examples/jsm/controls/OrbitControls.js', 'examples/jsm/controls/TransformControls.js', 'examples/jsm/loaders/FontLoader.js']) {
  const o = path.join(TMP, name);
  fs.mkdirSync(o, { recursive: true });
  if (version !== null) fs.writeFileSync(path.join(o, 'package.json'), JSON.stringify({ name: 'three', version }));
  for (const d of dateien) { fs.mkdirSync(path.dirname(path.join(o, d)), { recursive: true }); fs.writeFileSync(path.join(o, d), '// ' + d + '\n'); }
  return o;
}
async function mitServer(wurzel, fn) {
  const r = drei110.erstelle({ wurzel });
  const server = http.createServer(async (req, res) => { if (!(await r.route(req, res))) { res.writeHead(404); res.end('nicht zuständig'); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  try { await fn('http://127.0.0.1:' + server.address().port); } finally { await new Promise((ok) => server.close(ok)); }
}

test('neu() liefert eine gültige 3D-Ebene mit Würfel, Licht und Kamera', () => {
  const d = D.neu();
  assert.equal(D.pruefe(d), true);
  assert.equal(d.objekte.length, 1);
  assert.deepEqual([d.objekte[0].art, d.objekte[0].name, d.objekte[0].id], ['wuerfel', 'Würfel', 1]);
  assert.equal(d.lichter.length, 1);
  assert.equal(d.kamera.brennweite, 35);
  assert.equal(D.beschreibe(d), '3D-Ebene · 1 Objekt');
});

test('hinzu, doppeln und entfernen liefern Kopien und vergeben Namen und Nummern eindeutig', () => {
  const a = D.neu(), eingefroren = JSON.stringify(a);
  const { d: b, id } = D.hinzu(a, 'kugel');
  assert.equal(JSON.stringify(a), eingefroren, 'Ausgang bleibt unverändert');
  assert.equal(id, 2);
  const { d: c, id: id3 } = D.hinzu(b, 'wuerfel');
  assert.equal(c.objekte[2].name, 'Würfel 2');
  const { d: e, id: id4 } = D.doppeln(c, id);
  assert.deepEqual([e.objekte[3].name, e.objekte[3].lage[0], id4], ['Kugel 2', 0.5, 4]);
  const f = D.entfernen(e, id3);
  assert.deepEqual(f.objekte.map((o) => o.id), [1, 2, 4]);
  assert.equal(D.hinzu(f, 'ring').id, 5, 'Nummern werden nicht wiederverwendet');
  assert.equal(D.beschreibe(f), '3D-Ebene · 3 Objekte');
  wirft(() => D.entfernen(f, 99), /gibt es nicht mehr/);
  wirft(() => D.hinzu(f, 'pyramide'), /Objektart/);
  const flaeche = D.hinzu(a, 'flaeche').d.objekte[1];
  assert.deepEqual([flaeche.drehung, flaeche.groesse], [[-90, 0, 0], [4, 4, 1]]);
});

test('setze prüft jeden Wert und lässt die Daten bei Fehlern unberührt', () => {
  const a = D.neu();
  const b = D.setze(a, 1, 'lage', [1.23456, 0, -2]);
  assert.deepEqual(b.objekte[0].lage, [1.235, 0, -2]);
  assert.equal(D.setze(a, 1, 'farbe', '#00ff88').objekte[0].material.farbe, '#00ff88');
  assert.equal(D.setze(a, 1, 'name', '  Logo  ').objekte[0].name, 'Logo');
  assert.equal(D.setze(a, 1, 'art', 'kegel').objekte[0].art, 'kegel');
  wirft(() => D.setze(a, 1, 'groesse', [0, 1, 1]), /groesse/);
  wirft(() => D.setze(a, 1, 'lage', [1, 2]), /lage/);
  wirft(() => D.setze(a, 1, 'lage', [1, 2, NaN]), /lage/);
  wirft(() => D.setze(a, 1, 'lage', [1, 2, 5000]), /lage/);
  wirft(() => D.setze(a, 1, 'farbe', 'rot'), /farbe/);
  wirft(() => D.setze(a, 1, 'art', 'toString'), /art/);
  wirft(() => D.setze(a, 1, 'name', '   '), /Name/);
  wirft(() => D.setze(a, 1, 'material', {}), /Feld/);
  wirft(() => D.setze(a, 7, 'lage', [0, 0, 0]), /gibt es nicht mehr/);
  assert.deepEqual(a, D.neu());
});

test('Kamera, Licht und Grundhelligkeit haben Grenzen', () => {
  const a = D.neu();
  assert.deepEqual(D.setzeKamera(a, 'lage', [0, 2, 9]).kamera.lage, [0, 2, 9]);
  assert.equal(D.setzeKamera(a, 'brennweite', 85).kamera.brennweite, 85);
  wirft(() => D.setzeKamera(a, 'brennweite', 5), /Kamera/);
  wirft(() => D.setzeKamera(a, 'lage', [0, 0, 0]), /zusammenfallen/);
  wirft(() => D.setzeKamera(a, 'fov', 50), /Feld/);
  assert.equal(D.setzeLicht(a, 0, 'staerke', 5).lichter[0].staerke, 5);
  wirft(() => D.setzeLicht(a, 0, 'staerke', 21), /Licht/);
  wirft(() => D.setzeLicht(a, 3, 'staerke', 1), /Licht/);
  assert.equal(D.setzeUmgebung(a, 0).umgebung.staerke, 0);
  wirft(() => D.setzeUmgebung(a, 6), /Grundhelligkeit/);
  assert.ok(Math.abs(D.bildwinkel(35) - 37.85) < 0.01);
});

test('pruefe weist beschädigte und fremde Daten ab', () => {
  const gut = D.neu();
  const mit = (fn) => { const d = JSON.parse(JSON.stringify(gut)); fn(d); return D.pruefe(d); };
  assert.equal(mit(() => {}), true);
  assert.equal(D.pruefe(null), false);
  assert.equal(D.pruefe([]), false);
  assert.equal(mit((d) => { d.fremd = 1; }), false);
  assert.equal(mit((d) => { d.objekte[0].skript = 'x'; }), false);
  assert.equal(mit((d) => { d.objekte[0].material.url = 'http://example.com/a.png'; }), false);
  assert.equal(mit((d) => { d.objekte.push({ ...d.objekte[0] }); }), false, 'doppelte Nummer');
  assert.equal(mit((d) => { d.objekte[0].id = 9; }), false, 'Nummer über dem Zähler');
  assert.equal(mit((d) => { d.objekte[0].art = '__proto__'; }), false);
  assert.equal(mit((d) => { d.lichter[0].art = 'laser'; }), false);
  assert.equal(mit((d) => { d.kamera.ziel = d.kamera.lage.slice(); }), false);
  assert.equal(mit((d) => { d.umgebung.staerke = '1'; }), false);
  assert.equal(mit((d) => { d.lichter = Array.from({ length: 9 }, () => ({ ...d.lichter[0] })); }), false);
});

test('Grenze von 60 Objekten und Zählung der 3D-Ebenen', () => {
  let d = D.neu();
  for (let i = 1; i < D.GRENZEN.objekte; i++) d = D.hinzu(d, 'kugel').d;
  assert.equal(d.objekte.length, 60);
  wirft(() => D.hinzu(d, 'kugel'), /höchstens 60/);
  wirft(() => D.doppeln(d, 1), /höchstens 60/);
  assert.equal(D.zaehle({ items: [{ d: D.neu() }, { text: 'a' }, { d: D.neu() }] }), 2);
  assert.equal(D.zaehle(null), 0);
});

test('versionGenug vergleicht Zahlen, nicht Zeichen', () => {
  assert.equal(D.versionGenug('0.187.0'), true);
  assert.equal(D.versionGenug('0.160.0'), true);
  assert.equal(D.versionGenug('0.159.9'), false);
  assert.equal(D.versionGenug('0.99.0'), false);
  assert.equal(D.versionGenug('1.0.0'), true);
  assert.equal(D.versionGenug('0.170.0-beta'), true);
  assert.equal(D.versionGenug(''), false);
  assert.equal(D.versionGenug(undefined), false);
});

test('Server: Stand meldet fehlende, zu alte und unvollständige Installation', async () => {
  assert.equal(drei110.erstelle({ wurzel: path.join(TMP, 'gibt-es-nicht') }).stand().da, false);
  const alt = drei110.erstelle({ wurzel: attrappe('alt', '0.150.0') }).stand();
  assert.deepEqual([alt.da, alt.genug], [true, false]);
  assert.match(alt.grund, /zu alt/);
  const halb = drei110.erstelle({ wurzel: attrappe('halb', '0.187.0', []) }).stand();
  assert.equal(halb.genug, false);
  assert.match(halb.grund, /unvollständig/);
  const gut = drei110.erstelle({ wurzel: attrappe('gut', '0.187.0') }).stand();
  assert.deepEqual([gut.da, gut.genug, gut.version, gut.grund], [true, true, '0.187.0', '']);
});

test('Server: liefert nur freigegebene Dateien, nichts ausserhalb des Ordners', async () => {
  const wurzel = attrappe('frei', '0.187.0');
  fs.writeFileSync(path.join(TMP, 'geheim.js'), 'geheim');
  try { fs.symlinkSync(path.join(TMP, 'geheim.js'), path.join(wurzel, 'build', 'three.core.min.js')); } catch { /* ohne Verknüpfungen */ }
  await mitServer(wurzel, async (basis) => {
    const stand = await (await fetch(basis + '/drei110/stand')).json();
    assert.equal(stand.genug, true);
    const kern = await fetch(basis + '/drei110/three/build/three.module.js');
    assert.equal(kern.status, 200);
    assert.match(kern.headers.get('content-type'), /^text\/javascript/);
    assert.equal(await kern.text(), '// build/three.module.js\n');
    assert.equal((await fetch(basis + '/drei110/three/examples/jsm/controls/OrbitControls.js')).status, 200);
    for (const pfad of ['examples/jsm/loaders/FontLoader.js', 'package.json', 'build/../package.json', '..%2Fgeheim.js', 'build/three.module.js%00', 'build/three.core.min.js', '']) {
      const r = await fetch(basis + '/drei110/three/' + pfad);
      assert.equal(r.status, 404, pfad);
    }
    assert.equal((await fetch(basis + '/drei110/stand', { method: 'POST' })).status, 405);
    assert.equal((await fetch(basis + '/drei110x')).status, 404);
    assert.equal(await (await fetch(basis + '/anderes')).text(), 'nicht zuständig');
  });
});

test('Server: ohne Installation gibt es keine Dateien, aber eine klare Meldung', async () => {
  await mitServer(path.join(TMP, 'leer'), async (basis) => {
    const stand = await (await fetch(basis + '/drei110/stand')).json();
    assert.equal(stand.genug, false);
    assert.match(stand.grund, /nicht gefunden/);
    const r = await fetch(basis + '/drei110/three/build/three.module.js');
    assert.equal(r.status, 404);
    assert.match((await r.json()).error, /nicht gefunden/);
  });
});

test('KI und Prüfungen kennen die 3D-Ebene und lassen ihren Inhalt in Ruhe', () => {
  const szene = { seconds: 6, bg: { mode: 'flat', one: '#000000', two: '#000000', pic: 0 }, items: [
    { id: 1, x: 960, y: 540, r: 0, opacity: 100, hidden: false, d: D.neu() },
    { id: 2, x: 960, y: 800, r: 0, opacity: 100, hidden: false, text: 'Titel', size: 90, color: '#ffffff', font: 0 },
  ] };
  const b = K.beschreibe(szene);
  assert.deepEqual([b.ebenen[0].art, b.ebenen[0].name, b.ebenen[0].objekte], ['drei', '3D-Ebene', 1]);
  assert.match(b.ebenen[0].hinweis, /nicht änderbar/);
  assert.equal(b.ebenen[1].art, 'text');
  assert.doesNotThrow(() => P.qualitaet(szene));
  assert.doesNotThrow(() => P.leistung(szene));
  // Felder nur für Text gibt es bei der 3D-Ebene nicht; allgemeine Felder wirken, der 3D-Inhalt bleibt gleich.
  const vorher = JSON.stringify(szene.items[0].d);
  assert.throws(() => K.wendeAn(szene, [{ art: 'aendern', ebene: 1, felder: [{ name: 'text', wert: 'x' }] }], { seq: 2 }), (e) => e instanceof K.KiRegelFehler && /nur bei Textebenen/.test(e.message));
  const r = K.wendeAn(szene, [{ art: 'aendern', ebene: 1, felder: [{ name: 'deckkraft', wert: '80' }] }], { seq: 2 });
  const neu = r.szene.items.find((o) => o.id === 1);
  assert.equal(neu.opacity, 80);
  assert.equal(JSON.stringify(neu.d), vorher);
});

test('11.1 Material: Vorgabewerte, Bereiche und Kopien', () => {
  const d = D.neu();
  const id = d.objekte[0].id;
  assert.deepEqual(Object.keys(d.objekte[0].material), ['farbe'], 'neue Objekte tragen nur die Farbe');
  const m = D.material(d.objekte[0]);
  assert.deepEqual([m.metall, m.rauheit, m.durchlass, m.brechung, m.leuchten, m.deckkraft, m.vorgabe], [0.1, 0.45, 0, 1.5, 0, 1, '']);
  assert.equal(m.leuchtfarbe, m.farbe, 'Leuchtfarbe folgt der Farbe, solange sie nicht gesetzt ist');
  for (const [feld, [von, bis]] of Object.entries(D.MATERIAL_BEREICH)) {
    assert.equal(D.material(D.setzeMaterial(d, id, feld, von).objekte[0])[feld], von);
    assert.equal(D.material(D.setzeMaterial(d, id, feld, bis).objekte[0])[feld], bis);
    wirft(() => D.setzeMaterial(d, id, feld, bis + 0.01), /ungültig/);
    wirft(() => D.setzeMaterial(d, id, feld, von - 0.01), /ungültig/);
    wirft(() => D.setzeMaterial(d, id, feld, 'viel'), /ungültig/);
  }
  wirft(() => D.setzeMaterial(d, id, 'glanz', 1), /Materialwert gibt es nicht/);
  wirft(() => D.setzeMaterial(d, 99, 'metall', 1), /gibt es nicht mehr/);
  wirft(() => D.setzeMaterial(d, id, 'leuchtfarbe', 'rot'), /ungültig/);
  assert.equal(D.setzeMaterial(d, id, 'leuchtfarbe', '#00ff00').objekte[0].material.leuchtfarbe, '#00ff00');
  assert.deepEqual(Object.keys(d.objekte[0].material), ['farbe'], 'Ausgangsdaten bleiben unberührt');
});

test('11.1 Material: Vorgaben setzen Werte, eigene Werte lösen die Vorgabe', () => {
  const d = D.neu();
  const id = d.objekte[0].id;
  assert.deepEqual(Object.keys(D.VORGABEN), ['gold', 'chrom', 'metall', 'glas', 'matt', 'glanz', 'leuchtend']);
  for (const [name, v] of Object.entries(D.VORGABEN)) {
    const n = D.vorgabe(d, id, name);
    assert.equal(D.pruefe(n), true, name);
    const m = D.material(n.objekte[0]);
    assert.equal(m.vorgabe, name);
    for (const feld of Object.keys(D.MATERIAL_BEREICH)) assert.equal(m[feld], feld in v ? v[feld] : D.MATERIAL[feld], name + ' ' + feld);
    assert.equal(m.farbe, v.farbe || d.objekte[0].material.farbe, name + ': Vorgabe ohne Farbe lässt die Objektfarbe stehen');
  }
  const gold = D.vorgabe(d, id, 'gold');
  const glas = D.vorgabe(gold, id, 'glas');
  assert.deepEqual([D.material(glas.objekte[0]).metall, D.material(glas.objekte[0]).durchlass], [0, 1], 'ein Wechsel hinterlässt keine Reste der alten Vorgabe');
  const eigen = D.setzeMaterial(gold, id, 'rauheit', 0.5);
  assert.equal(D.material(eigen.objekte[0]).vorgabe, '', 'eigener Wert löst die Vorgabe');
  assert.equal(D.material(eigen.objekte[0]).metall, 1, 'die übrigen Werte bleiben');
  assert.equal(D.material(D.setzeMaterial(gold, id, 'leuchtfarbe', '#00ff00').objekte[0]).vorgabe, 'gold');
  assert.equal(D.doppeln(gold, id).d.objekte[1].material.vorgabe, 'gold', 'Verdoppeln übernimmt das Material');
  wirft(() => D.vorgabe(d, id, 'holz'), /Materialvorgabe gibt es nicht/);
});

test('11.1 Spiegelung: neue Ebenen 1, Szenen aus 11.0 bleiben ohne Spiegelung gültig', () => {
  const d = D.neu();
  assert.equal(D.spiegelung(d), 1);
  const alt = JSON.parse(JSON.stringify(d));
  delete alt.umgebung.spiegelung;
  assert.equal(D.pruefe(alt), true, 'Daten aus 11.0 bleiben gültig');
  assert.equal(D.spiegelung(alt), 0, 'und sehen aus wie bisher');
  assert.equal(D.spiegelung(D.setzeSpiegelung(alt, 2)), 2);
  assert.equal(D.spiegelung(D.setzeSpiegelung(d, 0)), 0);
  wirft(() => D.setzeSpiegelung(d, D.GRENZEN.spiegelung[1] + 1), /Spiegelung/);
  wirft(() => D.setzeSpiegelung(d, -1), /Spiegelung/);
  const mit = (fn) => { const k = JSON.parse(JSON.stringify(d)); fn(k); return D.pruefe(k); };
  assert.equal(mit((k) => { k.objekte[0].material.holz = 1; }), false, 'fremdes Feld');
  assert.equal(mit((k) => { k.objekte[0].material.vorgabe = 'holz'; }), false, 'fremde Vorgabe');
  assert.equal(mit((k) => { k.objekte[0].material.metall = '1'; }), false, 'Text statt Zahl');
  assert.equal(mit((k) => { k.objekte[0].material.deckkraft = 1.5; }), false, 'ausserhalb des Bereichs');
  assert.equal(mit((k) => { k.umgebung.spiegelung = -1; }), false);
});

test('11.1 Einbindung: Umgebung freigegeben, Bedienfeld und Zeichner', () => {
  const wurzel = path.join(__dirname, '..');
  assert.ok(drei110.FREI.some((r) => r.test('examples/jsm/environments/RoomEnvironment.js')));
  assert.ok(!drei110.FREI.some((r) => r.test('examples/jsm/environments/DebugEnvironment.js') || r.test('examples/jsm/loaders/FontLoader.js')), 'nur was gebraucht wird');
  const szene = require('../testhilfe/seite.cjs')('szene');
  for (const id of ['dVorgabe110', 'dSpiegel110', 'dGlas110', 'dOhneSpiegel110']) assert.ok(szene.includes('id=' + id), id);
  for (const feld of Object.keys(D.MATERIAL_BEREICH)) assert.ok(szene.includes("z('" + feld + "',"), 'Feld für ' + feld);
  assert.ok(szene.includes('data-m=leuchtfarbe'));
  const seite = fs.readFileSync(path.join(wurzel, 'drei110-seite.js'), 'utf8');
  assert.ok(seite.includes('MeshPhysicalMaterial') && seite.includes('RoomEnvironment') && seite.includes('D.material('));
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /ETAPPE 11\.1 · MATERIALIEN/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Materialien \(11\.1\)/);
});

test('Einbindung 11.0: Server, Szeneneditor, Version und Anleitung', () => {
  const wurzel = path.join(__dirname, '..');
  const server = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.match(server, /require\("\.\/drei110\.cjs"\)\(req,res,url\)/);
  assert.ok(server.includes("req.url==='/drei110.js'") && server.includes("req.url==='/drei110-seite.js'"));
  const szene = require('../testhilfe/seite.cjs')('szene'); // Seite samt Gestaltung (seit 13.2 in Ressourcen/szene.css)
  assert.ok(szene.indexOf('type=importmap') > 0 && szene.indexOf('type=importmap') < szene.indexOf('<link rel=stylesheet') && szene.indexOf('type=importmap') < szene.indexOf('<script src'), 'Import Map steht vor allen Skripten');
  assert.ok(szene.includes('"three":"/drei110/three/build/three.module.js"') && szene.includes('"three/addons/":"/drei110/three/examples/jsm/"'));
  for (const id of ['addDrei110', 'sicht110']) assert.ok(szene.includes('id=' + id), id);
  assert.ok(szene.includes('src=/drei110.js') && szene.includes("import('/drei110-seite.js')"));
  assert.ok(!/<script[^>]*src=[^>]*three/.test(szene), 'Three.js wird nicht beim Start geladen');
  const seite = fs.readFileSync(path.join(wurzel, 'drei110-seite.js'), 'utf8');
  for (const m of seite.matchAll(/from '(three[^']*)'/g)) {
    const rel = m[1] === 'three' ? 'build/three.module.js' : m[1].replace('three/addons/', 'examples/jsm/');
    assert.ok(drei110.FREI.some((r) => r.test(rel)), rel + ' ist freigegeben');
  }
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), require('../testhilfe/stand.cjs').ANLEITUNG);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /3D-Ebene im Szeneneditor \(11\.0\)/);
  // 11.0.1: rechte Spalte mit einer Scrollleiste, Bühne bleibt stehen
  assert.ok(szene.includes('id=rechts111') && /#rechts111\{position:sticky[^}]*overflow-y:auto/.test(szene) && /\.middle>section:first-child\{position:sticky/.test(szene));
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /ETAPPE 11\.0 · 3D-EBENE/);
  assert.ok(!/ß/.test(fs.readFileSync(path.join(wurzel, 'drei110.js'), 'utf8') + fs.readFileSync(path.join(wurzel, 'drei110.cjs'), 'utf8') + seite));
});
