'use strict';
// Tests für effekte6.js (Etappe 6.1). Start: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../effekte6.js');

const wurzel = path.join(__dirname, '..');
const nah = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, a + ' ≠ ' + b);
const fxStandard = { delay: 0, entry: 'none', exit: 'none', tin: 1, tout: 1, ease: 'soft', axis: 'z', spin: 0, zoom: 100, pulse: 0, float: 0, hz: 0.6, path: null, ...E.FX6_STANDARD };

test('zufall ist deterministisch und liegt in [0, 1)', () => {
  for (let i = 0; i < 2000; i++) {
    const v = E.zufall(7, i, 3);
    assert.ok(v >= 0 && v < 1);
    assert.equal(v, E.zufall(7, i, 3));
  }
  assert.notEqual(E.zufall(1, 2, 3), E.zufall(1, 2, 4));
});

test('kamera: ohne Punkte Startwerte, Interpolation, Halten, Ränder', () => {
  assert.deepEqual(E.kamera(null, 3), { ...E.KAMERA_START });
  const cam = { keys: [{ t: 1, x: 0, y: 0, z: 100, r: 0, e: 'linear' }, { t: 3, x: 200, y: -100, z: 150, r: 10, e: 'hold' }, { t: 5, x: 0, y: 0, z: 100, r: 0, e: 'soft' }] };
  assert.equal(E.kamera(cam, 0).z, 100);
  const m = E.kamera(cam, 2);
  nah(m.x, 100); nah(m.y, -50); nah(m.z, 125); nah(m.r, 5);
  assert.equal(E.kamera(cam, 4).x, 200, 'Halten bleibt bis zum nächsten Punkt');
  assert.equal(E.kamera(cam, 9).x, 0);
});

test('kamera: Wackeln ist wiederholbar und abschaltbar', () => {
  const cam = { keys: [], shake: 20, shakeHz: 6 };
  assert.deepEqual(E.kamera(cam, 1.234), E.kamera(cam, 1.234));
  assert.notEqual(E.kamera(cam, 1.234).x, 0);
  assert.equal(E.kamera(cam, 1.234, true).x, 0);
  assert.ok(Math.abs(E.kamera(cam, 0.77).x) <= 20 * 1.01);
  assert.equal(E.kameraAktiv(cam), true);
  assert.equal(E.kameraAktiv({ keys: [], shake: 0 }), false);
});

test('kameraFuerTiefe: 0 % hält fest, 100 % voll, 200 % Parallaxe', () => {
  const cam = { x: 100, y: 50, z: 150, r: 10 };
  assert.deepEqual(E.kameraFuerTiefe(cam, 0), { x: 0, y: 0, r: 0, z: 1 });
  assert.deepEqual(E.kameraFuerTiefe(cam, 100), { x: 100, y: 50, r: 10, z: 1.5 });
  assert.deepEqual(E.kameraFuerTiefe(cam, 200), { x: 200, y: 100, r: 20, z: 2 });
});

test('pruefeKamera', () => {
  const k = (t, extra = {}) => ({ t, x: 0, y: 0, z: 100, r: 0, e: 'soft', ...extra });
  assert.equal(E.pruefeKamera({ keys: [k(0), k(2)], shake: 0, shakeHz: 8 }, 8), true);
  for (const falsch of [null, [], { keys: 'x' }, { keys: [k(2), k(1)] }, { keys: [k(9)] }, { keys: [k(1, { z: 0 })] }, { keys: [k(1, { e: 'boom' })] }, { keys: [], shake: 500 }, { keys: [k(1, { x: NaN })] }]) {
    assert.equal(E.pruefeKamera(falsch, 8), false, JSON.stringify(falsch));
  }
});

test('partikel: deterministisch, Grenzen, alle Vorlagen gültig', () => {
  for (const name of Object.keys(E.PARTIKEL)) {
    const p = E.partikelStart(name, 4711);
    assert.equal(E.pruefePartikel(p), true, name);
    const a = E.partikel(p, 2.5), b = E.partikel(p, 2.5);
    assert.equal(a.length, p.count);
    assert.deepEqual(a, b, name + ' gleiches Bild bei gleicher Zeit');
    for (const q of a) {
      assert.ok([q.x, q.y, q.s, q.a, q.rot].every(Number.isFinite), name);
      assert.ok(q.a >= 0 && q.a <= 1);
    }
    assert.notDeepEqual(E.partikel(p, 2.5), E.partikel(p, 2.6), name + ' bewegt sich');
  }
  assert.equal(E.partikel({ ...E.partikelStart('schnee', 1), count: 5000 }, 1).length, E.MAX_PARTIKEL);
  assert.equal(E.partikelStart('gibtsnicht', 1).preset, 'funken');
  assert.equal(E.pruefePartikel({ ...E.partikelStart('glut', 1), count: 601 }), false);
  assert.equal(E.pruefePartikel({ ...E.partikelStart('glut', 1), preset: '__proto__' }), false);
  assert.equal(E.pruefePartikel({ ...E.partikelStart('glut', 1), c1: 'red' }), false);
});

test('gluehen und glanz', () => {
  const f = { ...fxStandard, glow: 40, glowPulse: 50, hz: 1 };
  assert.equal(E.gluehen(f, null), 40);
  nah(E.gluehen(f, 0), 20);
  nah(E.gluehen(f, 0.5), 40);
  assert.equal(E.gluehen({ ...f, glow: 0 }, 1), 0);
  const s = { ...fxStandard, shine: 2 };
  assert.equal(E.glanz(s, 0.1), null);
  nah(E.glanz(s, 0.3), -0.25);
  assert.equal(E.glanz(s, 2.0), null);
  nah(E.glanz(s, 2.4), -0.25 + 1.5 * 0.1 / 0.9, 1e-9);
  assert.equal(E.glanz({ ...s, shine: 0 }, 1), null);
  const g = E.glanzStreifen({ ...s, shineAngle: 0, shineWidth: 10 }, 0.5, 400, 100);
  nah(g.x0, -20); nah(g.x1, 20); nah(g.y0, 0);
});

test('buchstaben: Reihenfolgen, Schreibmaschine, Welle, Endzustand', () => {
  assert.deepEqual(E.raenge('forward', 4), [0, 1, 2, 3]);
  assert.deepEqual(E.raenge('backward', 4), [3, 2, 1, 0]);
  assert.deepEqual(E.raenge('center', 5), [2, 1, 0, 1, 2]);
  const zufall = E.raenge('random', 12);
  assert.deepEqual(zufall.slice().sort((a, b) => a - b), [...Array(12).keys()]);
  assert.deepEqual(zufall, E.raenge('random', 12));
  const f = { ...fxStandard, letters: 'typewriter', lstep: 0.1 };
  assert.deepEqual(E.buchstaben(f, 5, 0.25, 100).map((s) => s.a), [1, 1, 1, 0, 0]);
  for (const art of Object.keys(E.BUCHSTABEN).filter((a) => a !== 'wave')) {
    const ende = E.buchstaben({ ...fxStandard, letters: art }, 6, 60, 100);
    for (const s of ende) assert.deepEqual(s, { a: 1, dx: 0, dy: 0, s: 1, r: 0 }, art);
  }
  const anfang = E.buchstaben({ ...fxStandard, letters: 'rise' }, 3, 0, 100);
  assert.equal(anfang[0].a, 0);
  nah(anfang[0].dy, 60);
  const w = E.buchstaben({ ...fxStandard, letters: 'wave', lamp: 50 }, 3, 0.3, 100);
  assert.ok(w.every((s) => s.a === 1 && Math.abs(s.dy) <= 50));
});

test('maske: Flächen je Modus und Grenzen', () => {
  assert.deepEqual(E.maske('wipeL', 0.25, 400, 200), [{ rect: [-200, -100, 100, 200] }]);
  assert.deepEqual(E.maske('wipeR', 0.25, 400, 200), [{ rect: [100, -100, 100, 200] }]);
  assert.deepEqual(E.maske('wipeD', 1, 400, 200), [{ rect: [-200, -100, 400, 200] }]);
  assert.deepEqual(E.maske('wipeU', 0.5, 400, 200), [{ rect: [-200, 0, 400, 100] }]);
  nah(E.maske('iris', 1, 300, 400)[0].circle, 250);
  assert.equal(E.maske('blinds', 0.5, 400, 160).length, 8);
  assert.deepEqual(E.maske('wipeL', 7, 10, 10), [{ rect: [-5, -5, 10, 10] }], 'k wird begrenzt');
  assert.equal(E.maske('clock', 0.5, 30, 40)[0].wedge[1], 0.5);
});

test('bilderfolge: lückenlos, richtige Gesamtdauer, Schieben paarweise', () => {
  const { liste, ende } = E.bilderfolge(4, { hold: 2, trans: 0.5, mode: 'wipeL', start: 1 });
  assert.equal(ende, 11);
  assert.equal(liste.at(-1).end, 11);
  assert.deepEqual(liste.map((x) => x.entry), ['fade', 'wipeL', 'wipeL', 'wipeL']);
  for (let j = 1; j < liste.length; j++) {
    assert.ok(liste[j].start < liste[j - 1].end, 'Überlappung, keine Lücke');
    nah(liste[j - 1].end - liste[j].start, 0.5);
  }
  const schieben = E.bilderfolge(3, { hold: 1, trans: 1, mode: 'push' }).liste;
  assert.deepEqual(schieben.map((x) => [x.entry, x.exit]), [['fade', 'left'], ['right', 'left'], ['right', 'none']]);
  const hart = E.bilderfolge(3, { hold: 2, trans: 1, mode: 'none' });
  assert.equal(hart.ende, 6);
  assert.deepEqual(hart.liste.map((x) => [x.start, x.end, x.entry]), [[0, 2, 'none'], [2, 4, 'none'], [4, 6, 'none']]);
});

test('pruefeFx6: alte Szenen gültig, neue Felder streng', () => {
  assert.equal(E.pruefeFx6(undefined), true);
  assert.equal(E.pruefeFx6({ entry: 'fade', legacy: true, delay: 3 }), true);
  assert.equal(E.pruefeFx6({ ...E.FX6_STANDARD }), true);
  for (const falsch of [[], 'x', { glow: -1 }, { glowColor: 'red' }, { letters: 'boom' }, { depth: 301 }, { shine: Infinity }]) {
    assert.equal(E.pruefeFx6(falsch), false, JSON.stringify(falsch));
  }
});

test('Vorlagen: mitgelieferte gültig, Prüfung streng, Datei-Rundlauf', () => {
  assert.ok(E.VORLAGEN.length >= 8);
  for (const v of E.VORLAGEN) assert.doesNotThrow(() => E.pruefeVorlage(v), v.name);
  const eigene = E.pruefeVorlage({ name: '  Meine  ', fx: { entry: 'iris', tin: 0.7, glow: 12, glowColor: '#ABCDEF', path: [1, 2, 3, 4] }, keys: [{ u: 0, x: 1, y: 2, s: 100, r: 0, a: 100, e: 'soft', extra: 1 }], span: 3 });
  assert.equal(eigene.name, 'Meine');
  assert.deepEqual(Object.keys(eigene.keys[0]).sort(), ['a', 'e', 'r', 's', 'u', 'x', 'y']);
  for (const falsch of [
    null, { name: '', fx: {} }, { name: 'x'.repeat(61), fx: {} }, { name: 'a', fx: [] }, { name: 'a', fx: { delay: 1 } },
    { name: 'a', fx: { legacy: true } }, { name: 'a', fx: { entry: 'boom' } }, { name: 'a', fx: { zoom: 9999 } },
    { name: 'a', fx: {}, keys: [{ u: 2, x: 0, y: 0, s: 100, r: 0, a: 100, e: 'soft' }] }, { name: 'a', fx: {}, span: 0 },
  ]) {
    assert.throws(() => E.pruefeVorlage(falsch), /Vorlage ungültig/, JSON.stringify(falsch));
  }
  const datei = JSON.parse(JSON.stringify(E.vorlagenDatei([eigene, ...E.VORLAGEN])));
  datei.items.push({ name: 'kaputt', fx: { glow: 'viel' } });
  const { gut, schlecht } = E.pruefeVorlagenDatei(datei);
  assert.equal(gut.length, E.VORLAGEN.length + 1);
  assert.equal(schlecht, 1);
  assert.throws(() => E.pruefeVorlagenDatei({ format: 'anderes', version: 1, items: [] }), /Keine Kodini-Vorlagendatei/);
});

test('szene.html bindet effekte6.js ein und server.cjs liefert es aus', () => {
  const html = fs.readFileSync(path.join(wurzel, 'szene.html'), 'utf8');
  assert.match(html, /<script src=\/effekte6\.js><\/script>/);
  const server = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.ok(server.includes("req.url==='/effekte6.js'"));
});
