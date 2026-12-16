'use strict';
// Etappe 11.2 · Schriftleser (schrift110.js) und Ablage für Modelle, SVG-Logos und Schriften (modell110.cjs).
// Die Tests brauchen weder Three.js noch Schriften des Rechners: Schrift, Modell und SVG werden hier gebaut.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-modell110-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
process.env.KODINI_SCHRIFTEN = path.join(TMP, 'schriften');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const S = require('../schrift110.js');
const M = require('../modell110.cjs');
const D = require('../drei110.js');
const drei110 = require('../drei110.cjs');

// ───────────── Bausteine: eine kleine TrueType-Schrift, ein GLB-Quader ─────────────
const u16 = (...n) => { const b = Buffer.alloc(n.length * 2); n.forEach((v, i) => b.writeUInt16BE(v & 0xffff, i * 2)); return b; };
const u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32BE(v >>> 0, i * 4)); return b; };
/** Einfache Glyphe aus Konturen; jeder Punkt ist [x, y, aufDerKurve]. */
function glyphe(konturen) {
  const punkte = konturen.flat(), enden = [];
  let n = 0;
  for (const k of konturen) { n += k.length; enden.push(n - 1); }
  const dx = [], dy = [];
  let x = 0, y = 0;
  for (const p of punkte) { dx.push(p[0] - x); dy.push(p[1] - y); x = p[0]; y = p[1]; }
  return Buffer.concat([u16(konturen.length, 0, 0, 1000, 1000), u16(...enden), u16(0), Buffer.from(punkte.map((p) => (p[2] ? 1 : 0))), u16(...dx), u16(...dy)]);
}
/**
 * Baut eine Schrift mit vier Zeichen: A (Quadrat mit Loch), o (nur Kurvenpunkte), Ä (zusammengesetzt aus A und o) und Leerzeichen.
 * @param {{name?:string, ohne?:string}} o ohne = Tabelle, die fehlen soll
 */
function schrift({ name = 'Kodini Test Fett', ohne = '' } = {}) {
  const A = glyphe([[[0, 0, 1], [0, 700, 1], [600, 700, 1], [600, 0, 1]], [[150, 150, 1], [450, 150, 1], [450, 550, 1], [150, 550, 1]]]);
  const o = glyphe([[[0, 0, 0], [0, 400, 0], [400, 400, 0], [400, 0, 0]]]);
  const AE = Buffer.concat([u16(0xffff, 0, 0, 1000, 1000), u16(0x0001 | 0x0002 | 0x0020, 1, 0, 0), u16(0x0001 | 0x0002 | 0x0008, 2, 100, 800), u16(0x2000)]); // zweiter Teil halb so gross
  const gl = [Buffer.alloc(0), A, o, AE, Buffer.alloc(0)].map((b) => (b.length % 2 ? Buffer.concat([b, Buffer.alloc(1)]) : b));
  const orte = [0];
  for (const b of gl) orte.push(orte[orte.length - 1] + b.length);
  const codes = [[32, 4], [65, 1], [111, 2], [196, 3], [0xffff, 0]];
  const cmap4 = Buffer.concat([u16(4, 16 + codes.length * 8, 0, codes.length * 2, 0, 0, 0), u16(...codes.map((c) => c[0])), u16(0), u16(...codes.map((c) => c[0])), u16(...codes.map((c) => (c[0] === 0xffff ? 1 : c[1] - c[0]))), u16(...codes.map(() => 0))]);
  const text = Buffer.from(name, 'utf16le').swap16();
  const head = Buffer.alloc(54); head.writeUInt32BE(0x00010000, 0); head.writeUInt16BE(1000, 18); head.writeInt16BE(0, 50);
  const hhea = Buffer.alloc(36); hhea.writeInt16BE(800, 4); hhea.writeInt16BE(-200, 6); hhea.writeInt16BE(200, 8); hhea.writeUInt16BE(5, 34);
  const maxp = Buffer.alloc(32); maxp.writeUInt32BE(0x00010000, 0); maxp.writeUInt16BE(5, 4);
  const tab = {
    cmap: Buffer.concat([u16(0, 1), u16(3, 1), u32(12), cmap4]),
    glyf: Buffer.concat(gl), head, hhea,
    hmtx: u16(500, 0, 700, 0, 500, 0, 700, 0, 300, 0),
    loca: u16(...orte.map((n) => n / 2)), maxp,
    name: Buffer.concat([u16(0, 1, 18), u16(3, 1, 0x409, 4, text.length, 0), text]),
  };
  if (ohne) delete tab[ohne];
  const namen = Object.keys(tab), teile = [];
  let ab = 12 + namen.length * 16;
  const verz = namen.map((n) => { const b = tab[n], e = Buffer.concat([Buffer.from(n, 'latin1'), u32(0, ab, b.length)]); teile.push(b, Buffer.alloc((4 - (b.length % 4)) % 4)); ab += b.length + ((4 - (b.length % 4)) % 4); return e; });
  return Buffer.concat([u32(0x00010000), u16(namen.length, 0, 0, 0), ...verz, ...teile]);
}
/** Kleinstes Modell: ein Dreieck als GLB. */
function glb({ uri, erweiterung, version = '2.0', netze = true } = {}) {
  const bin = Buffer.concat([Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer)]);
  const g = { asset: { version }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: netze ? [{ primitives: [{ attributes: { POSITION: 0 } }] }] : [],
    buffers: [uri ? { byteLength: 36, uri } : { byteLength: 36 }], bufferViews: [{ buffer: 0, byteLength: 36 }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }] };
  if (erweiterung) g.extensionsRequired = [erweiterung];
  let j = Buffer.from(JSON.stringify(g)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const le = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32LE(v, i * 4)); return b; };
  return { datei: Buffer.concat([le(0x46546c67, 2, 28 + j.length + bin.length), le(j.length, 0x4e4f534a), j, le(bin.length, 0x004e4942), bin]), json: g };
}
const strom = (b) => Readable.from([b]);
const lehntAb = async (fn, status, muster) => assert.rejects(fn, (e) => e.status === status && muster.test(e.message), String(muster));
const TTF = schrift();

// ───────────────────────── schrift110.js ─────────────────────────
test('Schrift lesen: Name, Masse, Zuordnung der Zeichen', () => {
  const s = S.lese(TTF);
  assert.equal(s.name, 'Kodini Test Fett');
  assert.deepEqual([s.einheiten, s.auf, s.ab, s.luft, s.glyphen], [1000, 800, -200, 200, 5]);
  assert.deepEqual([65, 111, 196, 32, 90, 0x1f600].map((c) => s.glyphe(c)), [1, 2, 3, 4, 0, 0]);
  assert.deepEqual([s.vorschub(1), s.vorschub(4), s.vorschub(99)], [700, 300, 300]);
  assert.equal(S.name(TTF), 'Kodini Test Fett');
  assert.equal(S.lese(new Uint8Array(TTF)).name, 'Kodini Test Fett', 'auch aus Uint8Array');
});

test('Umrisse: Geraden, Loch, Kurven aus reinen Kurvenpunkten, zusammengesetzte Zeichen', () => {
  const s = S.lese(TTF);
  const a = S.umriss(s, 'A');
  assert.equal(a.pfade.length, 2, 'Aussenkante und Loch');
  assert.deepEqual([a.breite, a.hoehe], [0.6, 0.7]);
  assert.deepEqual(a.pfade[0].map((b) => b[0]).join(''), 'MLLLL');
  assert.deepEqual(a.pfade[0][0], ['M', -0.3, -0.35], 'Schrifthöhe 1, Block mittig um den Nullpunkt');
  assert.deepEqual(a.pfade[0][4].slice(1), [-0.3, -0.35], 'Kontur schliesst am Anfang');
  const o = S.umriss(s, 'o');
  assert.equal(o.pfade[0].map((b) => b[0]).join(''), 'MQQQQ', 'fehlende Punkte auf der Kurve werden ergänzt');
  assert.deepEqual(o.pfade[0][0], ['M', 0, -0.2]);
  assert.deepEqual(o.pfade[0][4].slice(3), [0, -0.2]);
  const ae = S.umriss(s, 'Ä');
  assert.equal(ae.pfade.length, 3, 'A mit Loch und ein Punkt darüber');
  assert.equal(ae.hoehe, 1, 'Teil 2 liegt halb so gross bei y 800 bis 1000');
  const zwei = S.umriss(s, 'A A');
  assert.equal(zwei.pfade.length, 4);
  assert.equal(zwei.breite, 1.6, 'Vorschub von A und Leerzeichen');
  const zeilen = S.umriss(s, 'A\no');
  assert.equal(zeilen.pfade.length, 3);
  assert.ok(Math.abs(zeilen.hoehe - 1.9) < 1e-9, 'Zeilenabstand aus der Schrift (1,2)');
  assert.deepEqual(S.umriss(s, 'AZ€').fehlend, ['Z', '€']);
  assert.equal(JSON.stringify(S.umriss(s, 'AoÄ')), JSON.stringify(S.umriss(s, 'AoÄ')), 'gleicher Text ergibt gleiche Umrisse');
  // Etappe 11.4.2 · Zuordnung der Pfade zu den Zeichen, für die Buchstaben-Animation
  const zu = S.umriss(s, 'A o\nA');
  assert.equal(zu.anzahl, 4, 'Leerzeichen zählen mit, Zeilenwechsel nicht');
  assert.deepEqual(zu.zeichen.map((z) => z[0]), [0, 2, 3], 'das Leerzeichen hat keine Pfade');
  assert.equal(zu.zeichen.reduce((n, z) => n + z[2], 0), zu.pfade.length, 'jeder Pfad gehört zu genau einem Zeichen');
  zu.zeichen.reduce((ab, z) => { assert.equal(z[1], ab); return ab + z[2]; }, 0);
  assert.deepEqual(S.umriss(s, 'A').pfade, a.pfade, 'die Pfade selbst sind unverändert');
});

test('Umrisse: Grenzen für Text und klare Meldungen', () => {
  const s = S.lese(TTF), wirft = (fn, m) => assert.throws(fn, (e) => e instanceof S.SchriftFehler && m.test(e.message), String(m));
  wirft(() => S.umriss(s, ''), /Text eingeben/);
  wirft(() => S.umriss(s, ' \n '), /Text eingeben/);
  wirft(() => S.umriss(s, 5), /Text eingeben/);
  wirft(() => S.umriss(s, 'A'.repeat(201)), /länger als 200/);
  wirft(() => S.umriss(s, 'A\nA\nA\nA\nA'), /mehr als 4 Zeilen/);
  wirft(() => S.umriss(s, 'ZZZ'), /keines dieser Zeichen/);
  assert.equal(S.umriss(s, 'A'.repeat(200)).pfade.length, 400);
  assert.equal(S.ordne('A\r\nA\u0007'), 'A\nA');
});

test('Schrift lesen: fremde und beschädigte Dateien werden mit Klartext abgewiesen', () => {
  const wirft = (b, m) => assert.throws(() => S.lese(b), (e) => e instanceof S.SchriftFehler && m.test(e.message), String(m));
  wirft(Buffer.concat([Buffer.from('OTTO'), Buffer.alloc(40)]), /CFF-Umrissen/);
  wirft(Buffer.concat([Buffer.from('ttcf'), Buffer.alloc(40)]), /Schriftsammlungen/);
  wirft(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), /keine TrueType-Schrift/);
  wirft(Buffer.alloc(4), /beschädigt/);
  wirft(schrift({ ohne: 'glyf' }), /keine TrueType-Umrisse/);
  wirft(schrift({ ohne: 'cmap' }), /beschädigt/);
  for (const n of [20, 100, 200, TTF.length - 40]) wirft(TTF.subarray(0, n), /beschädigt/);
  assert.throws(() => S.lese('text'), S.SchriftFehler);
  // Zufällig veränderte Bytes dürfen nie etwas anderes als einen SchriftFehler auslösen.
  for (let i = 0; i < 300; i++) {
    const b = Buffer.from(TTF); b[(i * 7919) % b.length] ^= 0xff; b[(i * 104729) % b.length] = i & 0xff;
    try { const s = S.lese(b); S.umriss(s, 'AoÄ A'); } catch (e) { assert.ok(e instanceof S.SchriftFehler, 'Lauf ' + i + ': ' + e); }
  }
});

// ───────────────────────── modell110.cjs ─────────────────────────
test('Modell: GLB wird geprüft und nach Inhalt abgelegt, gleiche Datei nur einmal', async () => {
  const m = glb();
  const r = await M.importiere(strom(m.datei), 'Mein Auto.GLB');
  assert.match(r.datei, /^[a-f0-9-]{36}\.glb$/);
  assert.deepEqual([r.art, r.quelle, r.bytes, r.netze, r.animationen], ['modell', 'Mein Auto.GLB', m.datei.length, 1, 0]);
  assert.ok(D.DATEI.test(r.datei), 'Regeln und Ablage verwenden dieselbe Namensform');
  assert.deepEqual(fs.readFileSync(M.finde(r.datei)), m.datei);
  const nochmal = await M.importiere(strom(m.datei), 'anderer-name.glb');
  assert.equal(nochmal.datei, r.datei);
  assert.deepEqual(fs.readdirSync(M.ordner('modell')), [r.datei], 'keine Zwischendatei bleibt liegen');
  const gltf = await M.importiere(strom(Buffer.from(JSON.stringify({ ...m.json, buffers: [{ byteLength: 36, uri: 'data:application/octet-stream;base64,AAAA' }] }))), 'C:\\Modelle\\a.gltf');
  assert.equal(gltf.quelle, 'a.gltf', 'Pfade des Nutzers werden nicht übernommen');
  assert.match(gltf.datei, /\.gltf$/);
  D.hinzuDatei(D.neu(), 'modell', r); // die Antwort passt unverändert in die Regeln
});

test('Modell: Verweise nach aussen, fremde Erweiterungen und beschädigte Dateien werden abgewiesen', async () => {
  const vorher = fs.readdirSync(M.ordner('modell')).length;
  await lehntAb(() => M.importiere(strom(glb({ uri: 'quader.bin' }).datei), 'a.glb'), 422, /verweist auf weitere Dateien \(«quader\.bin»\)/);
  await lehntAb(() => M.importiere(strom(glb({ uri: 'https://example.com/a.bin' }).datei), 'a.glb'), 422, /verweist auf weitere Dateien/);
  await lehntAb(() => M.importiere(strom(glb({ erweiterung: 'KHR_texture_basisu' }).datei), 'a.glb'), 422, /KTX2/);
  await lehntAb(() => M.importiere(strom(glb({ erweiterung: 'FIRMA_geheim' }).datei), 'a.glb'), 422, /«FIRMA_geheim»/);
  await lehntAb(() => M.importiere(strom(glb({ version: '1.0' }).datei), 'a.glb'), 422, /kein glTF 2\.0/);
  await lehntAb(() => M.importiere(strom(glb({ netze: false }).datei), 'a.glb'), 422, /keine Flächen/);
  await lehntAb(() => M.importiere(strom(Buffer.from('kein modell, nur text und noch mehr text')), 'a.glb'), 422, /keine GLB-Datei/);
  await lehntAb(() => M.importiere(strom(glb().datei.subarray(0, 60)), 'a.glb'), 422, /beschädigt/);
  await lehntAb(() => M.importiere(strom(Buffer.from('{kaputt')), 'a.gltf'), 422, /nicht lesbar/);
  await lehntAb(() => M.importiere(strom(Buffer.alloc(0)), 'a.glb'), 422, /leer/);
  await lehntAb(() => M.importiere(strom(glb().datei), 'a.obj'), 415, /GLB, GLTF, SVG oder TTF/);
  assert.ok((await M.importiere(strom(glb({ erweiterung: 'KHR_draco_mesh_compression' }).datei), 'd.glb')).datei, 'Draco ist erlaubt');
  assert.ok((await M.importiere(strom(glb({ erweiterung: 'KHR_materials_transmission' }).datei), 'm.glb')).datei);
  assert.equal(fs.readdirSync(M.ordner('modell')).length, vorher + 2, 'abgewiesene Dateien hinterlassen nichts');
  for (const n of ['../x.glb', 'a.glb', '0a1b2c3d-0000-1111-2222-333344445555.exe', '', null, '0a1b2c3d-0000-1111-2222-333344445555.glb']) assert.equal(M.finde(n), null, String(n));
});

test('SVG: wird bereinigt abgelegt, Grösse begrenzt', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><script>alert(1)</script><image href="https://example.com/a.png"/><rect width="10" height="10" fill="#ff0000"/></svg>';
  const r = await M.importiere(strom(Buffer.from(svg)), 'logo.svg');
  assert.deepEqual([r.art, r.quelle], ['svg', 'logo.svg']);
  const text = fs.readFileSync(M.finde(r.datei), 'utf8');
  assert.ok(!/script|onload|example\.com/.test(text) && /<rect/.test(text), text);
  assert.equal(r.bytes, Buffer.byteLength(text));
  assert.equal((await M.importiere(strom(Buffer.from(text)), 'sauber.svg')).datei, r.datei, 'Name folgt dem bereinigten Inhalt');
  await lehntAb(() => M.importiere(strom(Buffer.from('nur text')), 'a.svg'), 422, /kein lesbares SVG/);
  await lehntAb(() => M.importiere(strom(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">' + ' '.repeat(M.GRENZEN.svg) + '</svg>')), 'gross.svg'), 413, /grösser als 2 MB/);
  D.hinzuDatei(D.neu(), 'svg', r);
});

test('Schriften: Liste des Rechners, Übernahme nach StudioDaten, Umrisse im Server', async () => {
  const o = process.env.KODINI_SCHRIFTEN;
  fs.mkdirSync(path.join(o, 'unter'), { recursive: true });
  fs.writeFileSync(path.join(o, 'unter', 'arialbd.ttf'), TTF);
  fs.writeFileSync(path.join(o, 'zweite.ttf'), schrift({ name: 'Andere Schrift' }));
  fs.writeFileSync(path.join(o, 'kaputt.ttf'), 'keine schrift');
  fs.writeFileSync(path.join(o, 'cff.ttf'), Buffer.concat([Buffer.from('OTTO'), Buffer.alloc(60)]));
  fs.writeFileSync(path.join(o, 'bild.png'), 'x');
  let l = M.schriften();
  assert.deepEqual(l.schriften, [{ id: 'system:zweite.ttf', name: 'Andere Schrift' }, { id: 'system:arialbd.ttf', name: 'Kodini Test Fett' }], 'nach Namen, nur lesbare TrueType-Schriften');
  assert.equal(l.vorgabe, 'system:arialbd.ttf');
  const s = await M.nimmSchrift('system:arialbd.ttf');
  assert.match(s.datei, /^[a-f0-9-]{36}\.ttf$/);
  assert.equal(s.quelle, 'Kodini Test Fett');
  assert.deepEqual(fs.readFileSync(M.finde(s.datei)), TTF);
  assert.ok(M.finde(s.datei).startsWith(path.join(process.env.KODINI_DATEN, 'Schriften')));
  assert.deepEqual(await M.nimmSchrift('datei:' + s.datei), s);
  l = M.schriften();
  assert.deepEqual(l.schriften.map((x) => x.id), ['system:zweite.ttf', 'datei:' + s.datei], 'übernommene Schrift steht nur einmal in der Liste');
  for (const id of ['system:../../etc/passwd', 'system:gibtsnicht.ttf', 'datei:0a1b2c3d-0000-1111-2222-333344445555.ttf', 'x', null]) await lehntAb(() => M.nimmSchrift(id), 404, /Schrift/);
  const u = M.umriss(s.datei, 'A');
  assert.deepEqual(u, S.umriss(S.lese(TTF), 'A'));
  assert.throws(() => M.umriss(s.datei, ''), (e) => e.status === 422 && /Text eingeben/.test(e.message));
  assert.throws(() => M.umriss('0a1b2c3d-0000-1111-2222-333344445555.ttf', 'A'), (e) => e.status === 404);
  const hoch = await M.importiere(strom(schrift({ name: 'Hochgeladen' })), 'meine.ttf');
  assert.deepEqual([hoch.art, hoch.quelle], ['schrift', 'Hochgeladen']);
  await lehntAb(() => M.importiere(strom(Buffer.from('keine schrift')), 'a.ttf'), 422, /keine TrueType-Schrift/);
  D.hinzuDatei(D.neu(), 'text', { datei: s.datei, quelle: s.quelle });
  process.env.KODINI_SCHRIFTEN = path.join(TMP, 'leer');
  assert.equal(M.schriften().schriften.every((x) => x.id.startsWith('datei:')), true, 'ohne Schriften des Rechners bleiben die abgelegten');
  process.env.KODINI_SCHRIFTEN = o;
});

test('Routen: Hochladen nur vom Studio selbst, Dateien, Umrisse, Fehler als Klartext', async () => {
  let basis = '';
  const server = http.createServer(async (req, res) => { if (!(await M(req, res, basis))) { res.writeHead(404); res.end('nicht zuständig'); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  basis = 'http://127.0.0.1:' + server.address().port;
  const sende = (pfad, kopf, rumpf, method = 'POST') => new Promise((ok, bad) => {
    const r = http.request(basis + pfad, { method, headers: kopf }, (a) => { const t = []; a.on('data', (b) => t.push(b)); a.on('end', () => ok({ status: a.statusCode, kopf: a.headers, rumpf: Buffer.concat(t) })); });
    r.on('error', bad); r.end(rumpf);
  });
  try {
    const m = glb().datei;
    assert.equal((await sende('/modell110/import', { 'x-name': 'a.glb' }, m)).status, 403, 'ohne Herkunft');
    assert.equal((await sende('/modell110/import', { origin: 'http://boese.example', 'x-name': 'a.glb' }, m)).status, 403);
    const r = await sende('/modell110/import', { origin: basis, 'x-name': encodeURIComponent('Würfel.glb') }, m);
    assert.equal(r.status, 200);
    const j = JSON.parse(r.rumpf);
    assert.deepEqual([j.art, j.quelle], ['modell', 'Würfel.glb']);
    assert.equal((await sende('/modell110/import', { origin: basis, 'x-name': 'a.exe' }, m)).status, 415);
    const zuGross = await fetch(basis + '/modell110/import', { method: 'POST', headers: { origin: basis, 'x-name': 'a.svg' }, body: Buffer.alloc(M.GRENZEN.svg + 1, 0x20) }).then((x) => x.status);
    assert.equal(zuGross, 413);
    const schlecht = await sende('/modell110/import', { origin: basis, 'x-name': 'a.glb' }, glb({ uri: 'x.bin' }).datei);
    assert.equal(schlecht.status, 422);
    assert.match(JSON.parse(schlecht.rumpf).error, /verweist auf weitere Dateien/);
    const d = await fetch(basis + '/modell110/datei/' + j.datei);
    assert.deepEqual([d.status, d.headers.get('content-type'), d.headers.get('x-content-type-options')], [200, 'model/gltf-binary', 'nosniff']);
    assert.deepEqual(Buffer.from(await d.arrayBuffer()), m);
    for (const p of ['/modell110/datei/..%2Fx.glb', '/modell110/datei/a.glb', '/modell110/datei/', '/modell110/unbekannt']) assert.equal((await fetch(basis + p)).status, 404, p);
    const liste = await (await fetch(basis + '/modell110/schriften')).json();
    assert.ok(Array.isArray(liste.schriften) && liste.schriften.length >= 1);
    const s = JSON.parse((await sende('/modell110/schrift', { origin: basis, 'content-type': 'application/json' }, JSON.stringify({ id: liste.schriften[0].id }))).rumpf);
    assert.match(s.datei, /\.ttf$/);
    assert.equal((await sende('/modell110/schrift', { 'content-type': 'application/json' }, JSON.stringify({ id: liste.schriften[0].id }))).status, 403);
    assert.equal((await sende('/modell110/schrift', { origin: basis }, '{kaputt')).status, 400);
    const u = await fetch(basis + '/modell110/umriss/' + s.datei + '?text=' + encodeURIComponent('A o'));
    assert.equal(u.status, 200);
    assert.equal((await u.json()).pfade.length, 3);
    const leer = await fetch(basis + '/modell110/umriss/' + s.datei);
    assert.equal(leer.status, 422);
    assert.match((await leer.json()).error, /Text eingeben/);
    assert.equal((await fetch(basis + '/modell110/umriss/' + j.datei + '?text=A')).status, 404, 'ein Modell ist keine Schrift');
    assert.equal((await sende('/modell110/schriften', {}, '', 'PUT')).status, 405);
    assert.equal(await (await fetch(basis + '/anderes')).text(), 'nicht zuständig');
  } finally { await new Promise((ok) => server.close(ok)); }
});

// ───────────────────────── Regeln und Einbindung ─────────────────────────
test('Regeln: Modell, Text und Logo in der 3D-Ebene', () => {
  const wirft = (fn, m) => assert.throws(fn, (e) => e instanceof D.DreiFehler && m.test(e.message), String(m));
  const h = '0a1b2c3d-0000-1111-2222-333344445555';
  let d = D.neu();
  assert.deepEqual(D.GRUNDFORMEN, ['wuerfel', 'kugel', 'zylinder', 'kegel', 'ring', 'flaeche']);
  let r = D.hinzuDatei(d, 'modell', { datei: h + '.glb', quelle: 'Auto.glb' }); d = r.d; const modell = r.id;
  r = D.hinzuDatei(d, 'text', { datei: h + '.ttf', quelle: 'Arial Fett' }); d = r.d; const text = r.id;
  r = D.hinzuDatei(d, 'svg', { datei: h + '.svg', quelle: 'logo.svg' }); d = r.d; const logo = r.id;
  assert.equal(D.pruefe(d), true);
  const [m, t, l] = [modell, text, logo].map((id) => d.objekte.find((o) => o.id === id));
  assert.deepEqual([m.name, m.groesse, m.material.aus, m.datei], ['Modell', [2, 2, 2], 'datei', h + '.glb']);
  assert.deepEqual([t.name, t.text, t.schrift, t.quelle, t.tiefe, t.fase, t.material.aus], ['Text', 'KODINI', h + '.ttf', 'Arial Fett', 0.2, 0.01, undefined]);
  assert.deepEqual([l.name, l.tiefe, l.fase, l.material.aus], ['Logo', 0.15, 0, 'datei']);
  assert.deepEqual(D.dateien(d), [h + '.glb', h + '.ttf', h + '.svg']);
  assert.deepEqual(D.dateien(D.doppeln(d, modell).d), D.dateien(d), 'eine Kopie teilt die Datei');
  // Text, Tiefe, Fase, Schrift
  let x = D.setze(d, text, 'text', 'Hallo\r\nWelt');
  assert.equal(x.objekte.find((o) => o.id === text).text, 'Hallo\nWelt');
  x = D.setze(x, text, 'schrift', { datei: 'ff' + h.slice(2) + '.ttf', quelle: 'Andere' });
  assert.deepEqual([x.objekte[2].schrift, x.objekte[2].quelle], ['ff' + h.slice(2) + '.ttf', 'Andere']);
  assert.equal(D.setze(d, logo, 'tiefe', 5).objekte[3].tiefe, 5);
  assert.equal(D.setze(d, logo, 'fase', 0.2).objekte[3].fase, 0.2);
  wirft(() => D.setze(d, text, 'text', '  '), /nicht leer/);
  wirft(() => D.setze(d, text, 'text', 'A'.repeat(201)), /höchstens 200 Zeichen/);
  wirft(() => D.setze(d, text, 'text', 'a\nb\nc\nd\ne'), /4 Zeilen/);
  wirft(() => D.setze(d, text, 'tiefe', 5.1), /tiefe/);
  wirft(() => D.setze(d, text, 'fase', 0.3), /fase/);
  wirft(() => D.setze(d, text, 'schrift', { datei: h + '.glb', quelle: 'x' }), /schrift/);
  wirft(() => D.setze(d, text, 'schrift', null), /schrift/);
  wirft(() => D.setze(d, modell, 'tiefe', 1), /Feld gibt es nicht/);
  wirft(() => D.setze(d, d.objekte[0].id, 'text', 'x'), /Feld gibt es nicht/);
  // Form wechseln nur zwischen Grundkörpern
  wirft(() => D.setze(d, modell, 'art', 'kugel'), /nur zwischen Grundkörpern/);
  wirft(() => D.setze(d, d.objekte[0].id, 'art', 'text'), /nur zwischen Grundkörpern/);
  wirft(() => D.hinzu(d, 'modell'), /Objektart gibt es nicht/);
  wirft(() => D.hinzuDatei(d, 'kugel', {}), /Objektart gibt es nicht/);
  // Dateien müssen zur Art passen und dürfen kein Pfad sein
  wirft(() => D.hinzuDatei(d, 'modell', { datei: h + '.svg', quelle: 'a' }), /passt nicht/);
  wirft(() => D.hinzuDatei(d, 'svg', { datei: '../' + h + '.svg', quelle: 'a' }), /passt nicht/);
  wirft(() => D.hinzuDatei(d, 'svg', { datei: h + '.svg', quelle: '' }), /passt nicht/);
  wirft(() => D.hinzuDatei(d, 'text', { datei: h + '.ttf', quelle: 'a', text: '' }), /Text oder Schrift/);
  wirft(() => D.hinzuDatei(d, 'modell', undefined), /passt nicht/);
  // «Wie in der Datei»
  let g = D.vorgabe(d, modell, 'gold');
  assert.equal(g.objekte[1].material.aus, undefined, 'eine Vorgabe ersetzt das Material der Datei');
  g = D.wieDatei(g, modell);
  assert.deepEqual(g.objekte[1].material, { farbe: '#ffc94d', aus: 'datei' });
  assert.equal(D.setzeMaterial(d, logo, 'metall', 1).objekte[3].material.aus, 'datei', 'ein Wert lässt die Farben des Logos stehen');
  assert.equal(D.setzeMaterial(d, logo, 'farbe', '#ff0000').objekte[3].material.aus, undefined, 'eine eigene Farbe ersetzt sie');
  assert.equal(D.setze(d, logo, 'farbe', '#ff0000').objekte[3].material.aus, undefined);
  assert.equal(D.material(m).aus, 'datei');
  wirft(() => D.wieDatei(d, text), /Nur Modelle und Logos/);
  // strenge Prüfung
  const mit = (fn) => { const k = JSON.parse(JSON.stringify(d)); fn(k); return D.pruefe(k); };
  assert.equal(mit((k) => { delete k.objekte[1].datei; }), false, 'Modell ohne Datei');
  assert.equal(mit((k) => { k.objekte[1].datei = 'C:\\x.glb'; }), false);
  assert.equal(mit((k) => { k.objekte[1].tiefe = 1; }), false, 'fremdes Feld am Modell');
  assert.equal(mit((k) => { k.objekte[0].datei = h + '.glb'; }), false, 'Datei an einem Würfel');
  assert.equal(mit((k) => { k.objekte[0].material.aus = 'datei'; }), false, '«Wie in der Datei» an einem Würfel');
  assert.equal(mit((k) => { k.objekte[2].material.aus = 'datei'; }), false, 'und an einem Text');
  assert.equal(mit((k) => { k.objekte[1].material = { farbe: '#ffffff', aus: 'datei', vorgabe: 'gold' }; }), false);
  assert.equal(mit((k) => { k.objekte[2].text = 'a\u0000b'; }), false);
  assert.equal(mit((k) => { k.objekte[2].quelle = 'a\nb'; }), false);
  assert.equal(mit((k) => { k.objekte[3].fase = -0.1; }), false);
});

test('Einbindung 11.2: Server, Freigabeliste, Szeneneditor, Anleitung', () => {
  const wurzel = path.join(__dirname, '..');
  const server = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.match(server, /require\("\.\/modell110\.cjs"\)\(req,res,url\)/);
  assert.ok(!server.includes("'/schrift110.js'"), 'der Schriftleser läuft im Server, die Seite lädt ihn nicht');
  const frei = (rel) => drei110.FREI.some((r) => r.test(rel));
  for (const rel of ['examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/loaders/DRACOLoader.js', 'examples/jsm/loaders/SVGLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js', 'examples/jsm/utils/SkeletonUtils.js',
    'examples/jsm/libs/meshopt_decoder.module.js', 'examples/jsm/libs/draco/gltf/draco_decoder.wasm', 'examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js', 'examples/jsm/libs/draco/gltf/draco_decoder.js']) assert.ok(frei(rel), rel);
  for (const rel of ['examples/jsm/loaders/TTFLoader.js', 'examples/jsm/loaders/FontLoader.js', 'examples/jsm/loaders/KTX2Loader.js', 'examples/jsm/libs/opentype.module.js', 'examples/jsm/libs/draco/draco_decoder.js', 'examples/jsm/libs/draco/gltf/x.wasm']) assert.ok(!frei(rel), rel);
  const seite = fs.readFileSync(path.join(wurzel, 'drei110-seite.js'), 'utf8');
  const nachgeladen = [...seite.matchAll(/import\('(three\/addons\/[^']+)'\)/g)].map((m) => m[1]);
  assert.equal(nachgeladen.length, 5, 'Lader werden erst bei Bedarf geladen');
  for (const n of nachgeladen) assert.ok(frei(n.replace('three/addons/', 'examples/jsm/')), n);
  assert.ok(!/^import .*(GLTFLoader|SVGLoader|DRACOLoader)/m.test(seite));
  assert.ok(!/https?:\/\//.test(seite.replace(/\/\/.*$/gm, '')), 'der Zeichner nennt keine fremde Adresse');
  assert.ok(seite.includes("setURLModifier((u) => (/^(data:|blob:)/i.test(u) ? u : 'data:,'))"), 'Modelle dürfen nichts nachladen');
  const szene = fs.readFileSync(path.join(wurzel, 'szene.html'), 'utf8');
  for (const id of ['dDazu110', 'dDatei110', 'dStatus110', 'dText110', 'dSchrift110', 'dTiefe110', 'dFase110', 'dQuelle110', 'dEigen110']) assert.ok(szene.includes('id=' + id), id);
  assert.ok(szene.includes('await mod110.bereit(o.id,o.d)'), 'vor dem Export müssen alle Dateien geladen sein');
  // 11.2.1: Gibt es Objekte, ist immer eines gewählt; die Auswahl wird nirgends mehr aufgehoben.
  assert.ok(szene.includes('w=o.d.objekte[o.d.objekte.length-1];wahl110.set(o.id,w.id)') && !szene.includes('if(nr==null)wahl110.delete') && !szene.includes('wahl110.get(o.id)??null'));
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /ETAPPE 11\.2\.1 · MATERIAL BLEIBT SICHTBAR/);
  const alle = ['schrift110.js', 'modell110.cjs', 'drei110.js', 'drei110-seite.js'].map((f) => fs.readFileSync(path.join(wurzel, f), 'utf8')).join('');
  assert.ok(!/ß/.test(alle));
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /ETAPPE 11\.2 · MODELLE, 3D-TEXT UND SVG-LOGOS/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Modelle, 3D-Text und SVG-Logos \(11\.2\)/);
  assert.match(fs.readFileSync(path.join(wurzel, '.gitignore'), 'utf8'), /StudioDaten/);
});
