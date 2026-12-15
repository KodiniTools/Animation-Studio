'use strict';
// Tests für versionen62.js (Etappe 6.2). Start: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const V = require('../versionen62.js');

const { TAG, STUNDE, MINUTE } = V;
const jetzt = Date.UTC(2026, 11, 15, 12, 0, 0);
const sha = async w => createHash('sha256').update(typeof w === 'string' ? w : Buffer.from(w)).digest('hex');
const v = (vid, alter, kind, pinned = false) => ({ vid, time: jetzt - alter, kind, pinned });

test('aufbewahren: die letzten 30 gesicherten bleiben, ältere fallen weg', () => {
  const liste = Array.from({ length: 35 }, (_, i) => v('g' + i, i * STUNDE, 'gesichert'));
  const { behalten, loeschen } = V.aufbewahren(liste, jetzt);
  assert.equal(behalten.size, 30);
  assert.deepEqual(loeschen, ['g30', 'g31', 'g32', 'g33', 'g34']);
});

test('aufbewahren: angeheftete bleiben immer, auch sehr alte', () => {
  const liste = [v('alt', 400 * TAG, 'auto', true), v('absturz', 30 * TAG, 'absturz', true), v('weg', 30 * TAG, 'absturz')];
  const { behalten } = V.aufbewahren(liste, jetzt);
  assert.ok(behalten.has('alt') && behalten.has('absturz'));
  assert.ok(!behalten.has('weg'));
});

test('aufbewahren: automatische Versionen 24 h vollständig, danach eine je Tag bis 14 Tage', () => {
  const liste = [];
  // alle 10 min über 3 Tage
  for (let i = 0; i < 3 * 144; i++) liste.push(v('a' + i, i * 10 * MINUTE, 'auto'));
  liste.push(v('a15tage', 15 * TAG, 'auto'));
  const { behalten } = V.aufbewahren(liste, jetzt);
  const voll = liste.filter(x => jetzt - x.time <= TAG).length;
  // Tag 2 und 3 liefern je eine Version, aber der Kalendertag von „vor 24 h + 10 min“
  // ist schon durch eine ältere Version des gleichen Tages vertreten.
  const tageDanach = new Set(liste.filter(x => jetzt - x.time > TAG && jetzt - x.time <= 14 * TAG).map(x => V.tagNummer(x.time)));
  assert.equal(behalten.size, voll + tageDanach.size);
  assert.ok(!behalten.has('a15tage'));
  // je Tag die neueste
  const tag = V.tagNummer(jetzt - 2 * TAG);
  const amTag = liste.filter(x => jetzt - x.time > TAG && V.tagNummer(x.time) === tag).sort((a, b) => b.time - a.time);
  assert.ok(behalten.has(amTag[0].vid));
  assert.ok(!behalten.has(amTag[1].vid));
});

test('aufbewahren: Tagesgrenze folgt der Zeitzone', () => {
  // 23:30 UTC und 00:30 UTC: in UTC zwei Tage, in MEZ (UTC+1) derselbe Tag
  const a = Date.UTC(2026, 11, 10, 23, 30), b = Date.UTC(2026, 11, 11, 0, 30);
  const liste = [{ vid: 'a', time: a, kind: 'auto' }, { vid: 'b', time: b, kind: 'auto' }];
  assert.equal(V.aufbewahren(liste, jetzt, 0).behalten.size, 2);
  assert.equal(V.aufbewahren(liste, jetzt, -60).behalten.size, 1);
});

test('aufbewahren: „vor“ höchstens 20 und 14 Tage, „absturz“ 7 Tage', () => {
  const liste = Array.from({ length: 25 }, (_, i) => v('v' + i, i * MINUTE, 'vor'));
  liste.push(v('valt', 15 * TAG, 'vor'), v('r6', 6 * TAG, 'absturz'), v('r8', 8 * TAG, 'absturz'));
  const { behalten } = V.aufbewahren(liste, jetzt);
  assert.equal([...behalten].filter(x => x.startsWith('v')).length, 20);
  assert.ok(behalten.has('r6') && !behalten.has('r8') && !behalten.has('valt'));
});

test('aufbewahren: harte Obergrenze 200 ohne angeheftete', () => {
  const liste = Array.from({ length: 260 }, (_, i) => v('a' + i, i * 1000, 'auto'));
  liste.push(v('pin', 500 * 1000, 'auto', true));
  const { behalten } = V.aufbewahren(liste, jetzt);
  assert.equal(behalten.size, 201);
  assert.ok(behalten.has('pin') && behalten.has('a0') && !behalten.has('a259'));
});

test('aufbewahren: leere Liste', () => {
  const r = V.aufbewahren([], jetzt);
  assert.equal(r.behalten.size, 0);
  assert.deepEqual(r.loeschen, []);
});

test('isoWoche: bekannte Daten', () => {
  assert.equal(V.isoWoche(Date.UTC(2026, 0, 1)), 202601); // Donnerstag
  assert.equal(V.isoWoche(Date.UTC(2027, 0, 1)), 202653); // Freitag → Woche 53 von 2026
  assert.equal(V.isoWoche(Date.UTC(2026, 11, 15)), 202651);
  assert.equal(V.isoWoche(Date.UTC(2024, 11, 30)), 202501);
});

test('sicherungenBehalten: letzte 10 plus eine je Woche für 8 Wochen', () => {
  const dateien = [];
  for (let i = 0; i < 70; i++) { const zeit = jetzt - i * TAG; dateien.push({ name: V.zeitName(zeit, '.kodini'), zeit }); }
  const { behalten, loeschen } = V.sicherungenBehalten(dateien, jetzt);
  const neueste10 = dateien.slice(0, 10).map(d => d.name);
  for (const n of neueste10) assert.ok(behalten.has(n));
  const wochen = new Set(dateien.filter(d => jetzt - d.zeit <= 8 * V.WOCHE).map(d => V.isoWoche(d.zeit)));
  const extra = [...behalten].filter(n => !neueste10.includes(n));
  assert.ok(extra.length > 0 && extra.length <= wochen.size);
  assert.ok(!behalten.has(dateien[69].name));
  assert.equal(behalten.size + loeschen.length, 70);
});

test('zeitName und zeitAusName sind umkehrbar, fremde Namen ergeben null', () => {
  const t = Date.UTC(2026, 11, 15, 8, 33, 59, 123);
  const n = V.zeitName(t, '.kodini');
  assert.equal(n, '2026-12-15T08-33-59-123Z.kodini');
  assert.equal(V.zeitAusName(n), t);
  assert.equal(V.zeitAusName(V.zeitName(t, '.json')), t);
  for (const bad of ['../x.kodini', '2026-13-15T08-33-59-123Z.kodini', '2026-12-15T08-33-59-123Z.exe', '', 'a/2026-12-15T08-33-59-123Z.kodini'])
    assert.equal(V.zeitAusName(bad), null, bad);
});

test('zerlegen und zusammensetzen ergeben den Stand unverändert, gleiche Bilder einmal', async () => {
  const bild = 'data:image/png;base64,' + 'A'.repeat(1000);
  const schrift = new Uint8Array([1, 2, 3, 4]).buffer;
  const stand = { scene: { items: [{ id: 1 }], seconds: 5 }, seq: 1, images: [[bild, 'Logo'], [bild, 'Logo Kopie']], fonts: [['Eigene Schrift 5', schrift]] };
  const { zerlegt, medien } = await V.zerlegen(stand, sha);
  assert.equal(medien.size, 2);
  assert.ok(V.pruefeZerlegt(zerlegt));
  assert.equal(zerlegt.images[0][0], zerlegt.images[1][0]);
  const zurueck = V.zusammensetzen(zerlegt, h => medien.get(h));
  assert.deepEqual(zurueck.images, stand.images);
  assert.equal(zurueck.fonts[0][1], schrift);
  assert.deepEqual(zurueck.scene, stand.scene);
  assert.deepEqual([...V.referenzen([zerlegt, null])].sort(), [...medien.keys()].sort());
});

test('zusammensetzen meldet fehlende Medien verständlich', async () => {
  const { zerlegt } = await V.zerlegen({ scene: { items: [] }, seq: 0, images: [['data:image/png;base64,AA', 'x']], fonts: [] }, sha);
  assert.throws(() => V.zusammensetzen(zerlegt, () => undefined), /Version unvollständig/);
});

test('pruefeZerlegt weist kaputte Daten ab', () => {
  assert.equal(V.pruefeZerlegt(null), false);
  assert.equal(V.pruefeZerlegt({ scene: { items: [] }, seq: -1, images: [], fonts: [] }), false);
  assert.equal(V.pruefeZerlegt({ scene: { items: [] }, seq: 0, images: [['kein-hash', 'x']], fonts: [] }), false);
  assert.equal(V.pruefeZerlegt({ scene: { items: [] }, seq: 0, images: [], fonts: [] }), true);
});

test('kodiniTeile erkennt Kopf und Hash', () => {
  const body = Buffer.from('{"version":1}');
  const hash = createHash('sha256').update(body).digest('hex');
  const datei = new Uint8Array(Buffer.concat([Buffer.from('KODINI-1\n' + hash + '\n'), body]));
  const t = V.kodiniTeile(datei);
  assert.equal(t.hash, hash);
  assert.equal(Buffer.from(t.body).toString(), '{"version":1}');
  assert.equal(V.kodiniTeile(new Uint8Array(Buffer.from('KODINI-2\n' + hash + '\n{}'))), null);
  assert.equal(V.kodiniTeile(new Uint8Array(10)), null);
  assert.equal(V.kodiniTeile('KODINI-1'), null);
});

test('autoWarten: 30 s Ruhe, spätestens 2 min nach der ersten Änderung', () => {
  const t0 = 1_000_000;
  assert.equal(V.autoWarten(t0, t0, t0), 30_000);
  assert.equal(V.autoWarten(t0 + 100_000, t0, t0 + 100_000), 20_000);
  assert.equal(V.autoWarten(t0 + 130_000, t0, t0 + 130_000), 0);
});
