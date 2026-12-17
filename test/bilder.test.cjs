'use strict';
// Eigene Bilder (nach Etappe 14.3): PNG hochladen und als Baustein «Bild» in einer neuen Blender-Szene verwenden.
// Geprüft werden: die Regeln des Bausteins (blender141.js), die PNG-Prüfung und Ablage (blender120.cjs), die Routen,
// der Weg zum Bauen (der Server gibt Blender die Pfade, nie die Seite), /ki/blenderneu und die Einbindung.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-bilder-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
process.env.KODINI_BLENDER = path.join(__dirname, '..', 'testhilfe', 'attrappe-blender120.cjs');
const PROTOKOLL = path.join(TMP, 'attrappe.log');
process.env.KODINI_ATTRAPPE_PROTOKOLL = PROTOKOLL;
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const B141 = require('../blender141.js');
const M = require('../blender120.cjs');
const ki = require('../ki.cjs');
const seite = require('../testhilfe/seite.cjs');
const wurzel = path.join(__dirname, '..');
const BILDER = path.join(process.env.KODINI_DATEN, 'Blender', 'Bilder');
const protokoll = () => (fs.existsSync(PROTOKOLL) ? fs.readFileSync(PROTOKOLL, 'utf8').trim().split('\n').filter(Boolean).map((z) => JSON.parse(z)) : []);

/** Ein kleines, gültiges PNG. farbart 6 = mit Alphakanal, 2 = ohne; trns fügt eine durchsichtige Farbe hinzu. */
function png(breite = 4, hoehe = 2, farbart = 6, { trns = false, kopfBreite = breite, kopfHoehe = hoehe } = {}) {
  const stueck = (art, daten) => { const l = Buffer.alloc(4); l.writeUInt32BE(daten.length); const t = Buffer.concat([Buffer.from(art, 'latin1'), daten]); const c = Buffer.alloc(4); c.writeUInt32BE(zlib.crc32(t) >>> 0); return Buffer.concat([l, t, c]); };
  const kopf = Buffer.alloc(13); kopf.writeUInt32BE(kopfBreite, 0); kopf.writeUInt32BE(kopfHoehe, 4); kopf[8] = 8; kopf[9] = farbart;
  const kanaele = farbart === 6 ? 4 : 3, roh = Buffer.alloc(hoehe * (1 + breite * kanaele), 200);
  for (let y = 0; y < hoehe; y++) roh[y * (1 + breite * kanaele)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), stueck('IHDR', kopf), ...(trns ? [stueck('tRNS', Buffer.from([0, 0, 0, 0, 0, 0]))] : []), stueck('IDAT', zlib.deflateSync(roh)), stueck('IEND', Buffer.alloc(0))]);
}
const f = (name, wert) => ({ name, wert: String(wert) });
const entwurf = (bild = 'Logo', mehr = []) => ({ name: 'Mit Bild', teile: [{ art: 'bild', name: 'Schild', felder: [f('bild', bild), f('breite', 3), f('z', 1), ...mehr] }, { art: 'kamera', name: 'Kamera', felder: [f('ziel', 'Schild'), f('y', -8)] }, { art: 'licht', name: 'Licht', felder: [f('lichtart', 'flaeche'), f('ziel', 'Schild')] }], bewegungen: [{ art: 'drehen', objekt: 'Schild', felder: [f('runden', 1)] }] });

test('Bilder · Regeln: der Baustein «bild», Namen, Grenzen und die Liste der vorhandenen Bilder', () => {
  assert.ok(B141.ARTEN.includes('bild'));
  assert.deepEqual(Object.keys(B141.BAUSTEINE.bild.felder).filter((k) => !['x', 'y', 'z', 'drehx', 'drehy', 'drehz', 'groesse', 'gx', 'gy', 'gz'].includes(k)), ['bild', 'breite', 'rauheit', 'leuchten']);
  assert.ok(B141.SCHEMA.properties.teile.items.properties.art.enum.includes('bild'), 'Claude darf die Art liefern');
  // ohne Liste (auf der Seite) wird nur die Form geprüft
  const frei = B141.pruefe(entwurf());
  assert.deepEqual(frei.teile[0], { art: 'bild', name: 'Schild', werte: { bild: 'Logo', breite: 3, z: 1 } });
  assert.equal(frei.bewegungen.length, 1, 'ein Bild lässt sich bewegen wie ein Körper');
  assert.equal(B141.satz(frei.teile[0]), 'Bild «Schild»: «Logo», Breite 3 m, Ort Z 1');
  // mit Liste: Schreibweise der Liste, unbekannte Bilder scheitern
  assert.equal(B141.pruefe(entwurf('logo'), [{ name: 'Logo' }]).teile[0].werte.bild, 'Logo');
  assert.equal(B141.pruefe(entwurf('LOGO'), ['Logo']).teile[0].werte.bild, 'Logo');
  assert.throws(() => B141.pruefe(entwurf('Anderes'), [{ name: 'Logo' }]), /Das Bild «Anderes» gibt es nicht\. Vorhanden: «Logo»\./);
  assert.throws(() => B141.pruefe(entwurf(), []), /Es ist noch kein Bild hochgeladen/);
  // Pflicht, Grenzen, fremde Felder
  const ohne = entwurf(); ohne.teile[0].felder = [f('breite', 2)];
  assert.throws(() => B141.pruefe(ohne), /«bild» fehlt/);
  assert.throws(() => B141.pruefe(entwurf('Logo', [f('breite', 0)])), /ausserhalb/);
  assert.throws(() => B141.pruefe(entwurf('Logo', [f('farbe', '#ff0000')])), /Das Feld «farbe» gibt es nicht/, 'ein Bild hat keine Farbe');
  assert.throws(() => B141.pruefe(entwurf('Logo', [f('metall', 1)])), /gibt es nicht/);
  assert.throws(() => B141.pruefe(entwurf('///')), /Der Name des Bildes fehlt/);
  // Namen: nie Pfadzeichen
  assert.equal(B141.bildname('..\\..\\Mein Logo (neu).png'), 'Mein Logo neu.png'.replace('.', ''));
  assert.equal(B141.bildname('../../etc/passwd'), 'etc passwd');
  assert.equal(B141.bildname('  Würfel_1-a  '), 'Würfel_1-a');
  assert.equal(B141.pruefe(entwurf('../Logo'), ['Logo']).teile[0].werte.bild, 'Logo');
  // ein Bild allein genügt als sichtbarer Baustein; ohne Kamera ergänzt das Studio eine, die auf das Bild blickt
  const a = B141.leseAntwort(JSON.stringify({ antwort: 'ok', name: 'N', teile: [{ art: 'bild', name: 'Schild', felder: [f('bild', 'Logo')] }], bewegungen: [] }), [{ name: 'Logo' }]);
  assert.ok(a.plan && a.plan.teile.some((t) => t.art === 'kamera' && t.werte.ziel === 'Schild'));
});

test('Bilder · Antwort der KI: ein unbekanntes Bild wird abgelehnt, der Rest bleibt', () => {
  const antwort = { antwort: 'Fertig.', name: 'Zwei', teile: [...entwurf('Logo').teile, { art: 'bild', name: 'Geist', felder: [f('bild', 'Erfunden')] }], bewegungen: [] };
  const g = B141.leseAntwort(JSON.stringify(antwort), [{ name: 'Logo' }]);
  assert.deepEqual(g.plan.teile.filter((t) => t.art === 'bild').map((t) => t.name), ['Schild']);
  assert.equal(g.abgelehnt.length, 1); assert.match(g.abgelehnt[0], /Baustein 4 «Geist»: Das Bild «Erfunden» gibt es nicht/);
  // nur ein erfundenes Bild: kein Entwurf
  const leer = B141.leseAntwort(JSON.stringify({ antwort: 'x', name: 'N', teile: [{ art: 'bild', name: 'Geist', felder: [f('bild', 'Erfunden')] }], bewegungen: [] }), []);
  assert.equal(leer.plan, null);
});

test('Bilder · Anweisung und Nachricht an Claude', () => {
  const s = B141.systemText();
  assert.match(s, /^- bild: .*bild \(Name aus «Verfügbare Bilder»\), breite \(Zahl 0\.01 bis 1000\).*Pflicht: bild$/m);
  assert.match(s, /Verwende als bild nur einen Namen aus «Verfügbare Bilder»/);
  assert.ok(!/Körper \([^)]*bild/.test(s), 'ein Bild zählt nicht zu den Körpern mit Materialfeldern');
  assert.ok(!s.includes('fertige Modelle, Bilder'), 'Bilder gelten nicht mehr als unmöglich');
  assert.equal(B141.nachricht({ anweisung: 'Zeig das Logo' }), 'Wunsch:\nZeig das Logo', 'ohne Liste wie bisher');
  assert.equal(B141.nachricht({ anweisung: 'Zeig das Logo', bilder: [] }), 'Verfügbare Bilder: keine\nWunsch:\nZeig das Logo');
  assert.equal(B141.nachricht({ anweisung: 'Zeig das Logo', bilder: [{ name: 'Logo', breite: 1200, hoehe: 800, transparent: true }, { name: 'Foto', breite: 500, hoehe: 500, transparent: false }] }),
    'Verfügbare Bilder:\n- «Logo»: 1200 × 800 Pixel, Verhältnis 1.5\n- «Foto»: 500 × 500 Pixel, Verhältnis 1, ohne durchsichtige Stellen\nWunsch:\nZeig das Logo');
});

test('Bilder · PNG-Prüfung: Masse, Transparenz und alles, was kein vollständiges PNG ist', () => {
  assert.deepEqual(M.pngInfo(png(4, 2, 6)), { breite: 4, hoehe: 2, transparent: true });
  assert.deepEqual(M.pngInfo(png(3, 3, 2)), { breite: 3, hoehe: 3, transparent: false });
  assert.deepEqual(M.pngInfo(png(3, 3, 2, { trns: true })), { breite: 3, hoehe: 3, transparent: true });
  const gut = png();
  assert.throws(() => M.pngInfo(gut.subarray(0, gut.length - 5)), /unvollständig/);
  assert.throws(() => M.pngInfo(Buffer.concat([gut, Buffer.from('Anhang')])), /unvollständig/, 'nichts hinter dem Ende');
  assert.throws(() => M.pngInfo(Buffer.from('GIF89a' + 'x'.repeat(100))), /keine PNG-Datei/);
  assert.throws(() => M.pngInfo(Buffer.from('<svg onload=alert(1)>' + ' '.repeat(100))), /keine PNG-Datei/);
  assert.throws(() => M.pngInfo(Buffer.alloc(10)), /keine PNG-Datei/);
  assert.throws(() => M.pngInfo('text'), /keine PNG-Datei/);
  assert.throws(() => M.pngInfo(png(2, 2, 6, { kopfBreite: M.BILD.kante + 1 })), /höchstens 8192 Pixel/);
  assert.throws(() => M.pngInfo(png(2, 2, 6, { kopfHoehe: 0 })), /höchstens/);
});

test('Bilder · Ablage: Namen aus dem Dateinamen, keine Pfade, Nummern bei gleichen Namen, löschen', () => {
  assert.deepEqual(M.bilder(), []);
  const a = M.speichereBild('Mein Logo.png', png(8, 4, 6));
  assert.deepEqual([a.name, a.breite, a.hoehe, a.transparent], ['Mein Logo', 8, 4, true]);
  assert.ok(fs.existsSync(path.join(BILDER, 'Mein Logo.png')));
  assert.equal(M.speichereBild('mein logo.PNG', png(2, 2, 2)).name, 'mein logo 2', 'gleicher Name ohne Rücksicht auf Gross und Klein');
  assert.equal(M.speichereBild('..\\..\\Windows\\böse.png', png()).name, 'Windows böse');
  assert.equal(M.speichereBild('../../aussen.png', png()).name, 'aussen');
  assert.equal(M.speichereBild('', png()).name, 'Bild');
  assert.equal(M.speichereBild('???.png', png()).name, 'Bild 2');
  assert.ok(!fs.existsSync(path.join(TMP, 'aussen.png')) && !fs.existsSync(path.join(process.env.KODINI_DATEN, 'aussen.png')));
  assert.deepEqual(fs.readdirSync(BILDER).filter((n) => !n.endsWith('.png')), [], 'keine halben Dateien');
  assert.throws(() => M.speichereBild('kaputt.png', Buffer.from('kein Bild')), /keine PNG-Datei/);
  assert.deepEqual(M.bilder().map((b) => b.name), ['aussen', 'Bild', 'Bild 2', 'Mein Logo', 'mein logo 2', 'Windows böse']);
  assert.deepEqual(M.bilder().find((b) => b.name === 'mein logo 2').transparent, false);
  // fremde Dateien im Ordner werden nicht angeboten
  fs.writeFileSync(path.join(BILDER, 'notiz.txt'), 'x'); fs.writeFileSync(path.join(BILDER, 'falsch.png'), 'kein png'); fs.mkdirSync(path.join(BILDER, 'Ordner.png'));
  assert.equal(M.bilder().length, 6);
  // löschen: nur vorhandene Namen, nie Pfade
  for (const boese of ['../notiz', 'notiz.txt', '..', '', 'Ordner', 'falsch', 'gibt es nicht']) assert.throws(() => M.loescheBild(boese), /gibt es nicht mehr/, boese);
  assert.equal(M.loescheBild('aussen'), true);
  assert.ok(!fs.existsSync(path.join(BILDER, 'aussen.png')) && fs.existsSync(path.join(BILDER, 'notiz.txt')));
  for (const n of ['Bild', 'Bild 2', 'mein logo 2', 'Windows böse']) M.loescheBild(n);
  assert.deepEqual(M.bilder().map((b) => b.name), ['Mein Logo']);
});

test('Bilder · Szene bauen: der Server prüft die Namen und gibt Blender die Pfade', async () => {
  const plan = entwurf('mein logo');
  const r = await M.erstelleSzene(plan);
  assert.ok(fs.existsSync(r.datei));
  const p = protokoll().at(-1);
  assert.equal(p.art, 'neu');
  assert.equal(p.plan.teile[0].werte.bild, 'Mein Logo', 'Schreibweise der Ablage');
  assert.deepEqual(p.bilder, { 'Mein Logo': path.join(BILDER, 'Mein Logo.png') });
  // ein mitgeschickter Pfad im Entwurf hat keine Wirkung: unbekannte Felder und fremde Namen scheitern vor Blender
  const vorher = protokoll().length;
  await assert.rejects(M.erstelleSzene(entwurf('Logo', [f('datei', 'C:\\Windows\\system.ini')])), /Das Feld «datei» gibt es nicht/);
  await assert.rejects(M.erstelleSzene(entwurf('C:\\Windows\\system.ini')), /Das Bild «C Windows system\.ini» gibt es nicht|gibt es nicht/);
  await assert.rejects(M.erstelleSzene({ ...plan, bilder: { 'Mein Logo': '/etc/passwd' }, teile: entwurf('Fehlt').teile }), /Das Bild «Fehlt» gibt es nicht/);
  assert.equal(protokoll().length, vorher, 'Blender wurde dafür nicht gestartet');
  // ein Entwurf ohne Bild schickt keine Pfade mit
  await M.erstelleSzene({ name: 'Ohne', teile: [{ art: 'wuerfel', name: 'W', felder: [] }, { art: 'kamera', name: 'K', felder: [f('ziel', 'W')] }], bewegungen: [] });
  assert.equal(protokoll().at(-1).bilder, undefined);
});

test('Bilder · Routen: hochladen, auflisten, ausliefern, entfernen', async () => {
  let url = '';
  const server = http.createServer(async (req, res) => { if (!(await M(req, res, url, path.join(TMP, 'Videos')))) { res.writeHead(404); res.end(); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  const hoch = async (name, inhalt, kopf = {}) => { const r = await fetch(url + '/blender120/bild?name=' + encodeURIComponent(name), { method: 'POST', headers: { Origin: url, 'Content-Type': 'image/png', ...kopf }, body: inhalt }); return [r.status, await r.json()]; };
  const json = async (teil, inhalt) => { const r = await fetch(url + '/blender120/' + teil, inhalt === undefined ? {} : { method: 'POST', headers: { Origin: url, 'Content-Type': 'application/json' }, body: JSON.stringify(inhalt) }); return [r.status, await r.json()]; };
  try {
    const [st, j] = await hoch('Rose rot.png', png(6, 3, 6));
    assert.equal(st, 200);
    assert.deepEqual([j.bild.name, j.bild.breite, j.bild.hoehe, j.bild.transparent], ['Rose rot', 6, 3, true]);
    assert.deepEqual(j.bilder.map((b) => b.name), ['Mein Logo', 'Rose rot']);
    assert.equal((await hoch('x.png', png(), { Origin: 'http://fremd.example' }))[0], 403);
    assert.equal((await hoch('x.png', png(), { 'Content-Type': 'application/octet-stream' }))[0], 403);
    const [s400, f400] = await hoch('x.png', Buffer.from('<html>kein Bild</html>'.repeat(5))); assert.equal(s400, 400); assert.match(f400.error, /keine PNG-Datei/);
    const [s413, f413] = await hoch('gross.png', Buffer.alloc(M.BILD.bytes + 10)); assert.equal(s413, 413); assert.match(f413.error, /25 MB/);
    const [, l] = await json('bilder');
    assert.deepEqual(l.bilder.map((b) => b.name), ['Mein Logo', 'Rose rot']); assert.equal(l.grenzen.kante, 8192);
    const d = await fetch(url + '/blender120/bilddatei/' + encodeURIComponent('Rose rot') + '.png?t=1');
    assert.equal(d.status, 200); assert.equal(d.headers.get('content-type'), 'image/png');
    assert.ok(Buffer.from(await d.arrayBuffer()).equals(png(6, 3, 6)));
    for (const boese of ['..%2F..%2Fauftraege', 'notiz', 'gibt%20es%20nicht', '%E0%A4%A']) assert.equal((await fetch(url + '/blender120/bilddatei/' + boese + '.png')).status, 404, boese);
    const [sw, jw] = await json('bildweg', { name: 'Rose rot' });
    assert.equal(sw, 200); assert.deepEqual(jw.bilder.map((b) => b.name), ['Mein Logo']);
    assert.equal((await json('bildweg', { name: '../notiz' }))[0], 400);
    assert.equal((await json('bildweg', {}))[0], 400);
  } finally { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); }
});

test('Bilder · /ki/blenderneu: Claude erfährt Namen und Masse vom Server, erfundene Bilder fallen weg', async () => {
  const gesendet = [];
  let naechste = { antwort: 'Das Logo dreht sich.', name: 'Logo', ...(({ teile, bewegungen }) => ({ teile: [...teile, { art: 'bild', name: 'Geist', felder: [f('bild', 'Erfunden')] }], bewegungen }))(entwurf('mein logo')) };
  const handler = ki.erstelle({ konfig: () => ({ key: 'sk-test', modell: 'claude-sonnet-5-5' }), blenderBilder: () => M.bilder(),
    fetch: async (u, o) => { gesendet.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ model: 'claude-sonnet-5-5', content: [{ type: 'text', text: JSON.stringify(naechste) }], stop_reason: 'end_turn', usage: { input_tokens: 5, output_tokens: 5 } }) }; } });
  let url = '';
  const server = http.createServer(async (req, res) => { if (!(await handler(req, res, url))) { res.writeHead(404); res.end(); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  const ruf = async (body) => { const r = await fetch(url + '/ki/blenderneu', { method: 'POST', headers: { Origin: url, 'X-Studio': '6', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
  try {
    const [st, j] = await ruf({ anweisung: 'Das Bild «Mein Logo» dreht sich', verlauf: [], plan: null, bilder: [{ name: 'Untergeschoben', breite: 1, hoehe: 1 }] });
    assert.equal(st, 200);
    const text = gesendet[0].messages[0].content[0].text;
    assert.ok(text.startsWith('Verfügbare Bilder:\n- «Mein Logo»: 8 × 4 Pixel, Verhältnis 2\nWunsch:'), text);
    assert.ok(!text.includes('Untergeschoben') && !text.includes(BILDER), 'keine Liste von der Seite, keine Pfade');
    assert.equal(gesendet[0].system[0].text, B141.systemText());
    assert.deepEqual(j.plan.teile.filter((t) => t.art === 'bild').map((t) => [t.name, t.werte.bild]), [['Schild', 'Mein Logo']]);
    assert.equal(j.abgelehnt.length, 1); assert.match(j.abgelehnt[0], /Erfunden/);
    // ein mitgesandter bisheriger Entwurf mit einem Bild, das es nicht mehr gibt: klare Meldung, kein Aufruf
    const [s400, f400] = await ruf({ anweisung: 'grösser', verlauf: [], plan: B141.pruefe(entwurf('Gelöscht')) });
    assert.equal(s400, 400); assert.match(f400.error, /Das Bild «Gelöscht» gibt es nicht/); assert.equal(gesendet.length, 1);
  } finally { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); }
});

test('Bilder · Einbindung: Blender-Skript, Seite, Anleitung', () => {
  const py = fs.readFileSync(path.join(wurzel, 'blender120.py'), 'utf8');
  for (const w of ['def lade_bild(', 'def bild_netz(', 'def bild_material(', 'elif art == "bild":', 'img.pack()', '"use_transparent_shadow", True', 'tex.outputs["Alpha"]', 'auftrag.get("bilder")']) assert.ok(py.includes(w), w);
  assert.match(py, /90\.0 if art in \("text", "bild"\) else 0\.0/, 'ein Bild steht ohne Angabe aufrecht wie ein Text');
  const blender = seite('blender');
  for (const id of ['bildBox', 'bildTitel', 'bildListe', 'bildDatei', 'bildWahl']) assert.ok(blender.includes('id=' + id), id);
  assert.match(blender, /accept="\.png,image\/png"/);
  assert.match(blender, /fetch\('\/blender120\/bild\?name='\+encodeURIComponent\(f\.name\),\{method:'POST',headers:\{'Content-Type':'image\/png'\},body:f\}\)/);
  assert.equal((blender.match(/' Ausgabe':''\)\+modellKurz\(j\.modell\)/g) || []).length, 3, 'das Modell steht hinter den Tokens, nicht im Sonst-Zweig');
  assert.ok(!blender.includes("':''+modellKurz("));
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /Eigene Bilder/);
});
