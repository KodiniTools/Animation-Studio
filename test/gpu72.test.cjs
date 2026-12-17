'use strict';
// Tests für gpu72.js und shader72.js (Etappe 7.2). Start: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../audio7.js');
const R = require('../reaktion71.js');
const V = require('../arten71.js');
const G = require('../gpu72.js');
const SH = require('../shader72.js');

const wurzel = path.join(__dirname, '..');
const SR = A.SAMPLE_RATE;
const klicks = (sek, abstand, von = 0) => {
  const s = new Float32Array(SR * sek);
  for (let k = 0; von + k * abstand < sek; k++) {
    const p = Math.round((von + k * abstand) * SR);
    for (let i = 0; i < 240 && p + i < s.length; i++) s[p + i] = 0.8 * Math.sin((2 * Math.PI * 1000 * i) / SR) * Math.exp(-i / 40);
  }
  return s;
};
const musik = (() => {
  const s = new Float32Array(SR * 6);
  for (let i = 0; i < s.length; i++) {
    const t = i / SR, bt = t % 0.5;
    s[i] = 0.5 * Math.sin(2 * Math.PI * 60 * bt) * Math.exp(-bt * 9) + 0.15 * Math.sin(2 * Math.PI * 1000 * t) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 1.5 * t)) + 0.05 * Math.sin(2 * Math.PI * 9000 * t);
  }
  return s;
})();
const kontext = () => {
  const spur = A.analyse(musik, SR), beats = A.beats(spur);
  return { A, R, spur, beats, huellen: R.huellen(spur, beats, R.standard()) };
};
const bilddaten = (K, T, mehr = {}) => ({ T, t: T, b: A.baender(K.spur, T), c1: [255, 179, 71], c2: [255, 233, 184], k: 1.2, leucht: 0.5, puls: A.beatPuls(K.beats, T), weg: R.weg(K.huellen, T), ...mehr });

test('baender4: sieben Bereiche werden zu Bass, Mitten, Höhen, Gesamt', () => {
  assert.deepEqual([...G.baender4([0.2, 0.8, 0.3, 0.6, 0.9, 0.4, 0.5])].map((x) => +x.toFixed(4)), [0.8, 0.6, 0.4, 0.5]);
  assert.deepEqual([...G.baender4([0.9, 0.1, 0, 0, 0, 0, 0])].map((x) => +x.toFixed(4)), [0.9, 0, 0, 0]);
  assert.deepEqual([...G.baender4([])], [0, 0, 0, 0]);
  const ziel = new Float32Array(4);
  assert.equal(G.baender4([1, 1, 1, 1, 1, 1, 1], ziel), ziel);
});

test('textur: Zeile 0 ist jetzt, Zeile r liegt r Analysebilder zurück', () => {
  const K = kontext(), T = 3.2, tex = G.textur(A, K.spur, T);
  assert.equal(tex.length, G.TEX_B * G.TEX_H);
  assert.equal(G.TEX_B, A.SPEKTRUM_N);
  for (const r of [0, 1, 17, 60, 127]) {
    const soll = A.spektrum(K.spur, T - r / K.spur.rate);
    for (let k = 0; k < G.TEX_B; k++) assert.equal(tex[r * G.TEX_B + k], Math.round(soll[k] * 255), 'Zeile ' + r + ', Wert ' + k);
  }
  assert.ok(tex.some((x) => x > 60), 'Textur ist leer');
});

test('textur: vor Beginn des Stücks und bei Stille steht null', () => {
  const K = kontext(), tex = G.textur(A, K.spur, 0.5);
  const zeilen = Math.floor(0.5 * K.spur.rate) + 1;
  assert.ok(tex.subarray(zeilen * G.TEX_B).every((x) => x === 0));
  assert.ok(tex.subarray(0, zeilen * G.TEX_B).some((x) => x > 0));
  const still = A.analyse(new Float32Array(SR * 3), SR);
  assert.ok(G.textur(A, still, 2).every((x) => x === 0));
  assert.ok(G.textur(A, null, 2).every((x) => x === 0));
  // ein benutzter Speicher wird vollständig überschrieben
  const alt = new Uint8Array(G.TEX_B * G.TEX_H).fill(200);
  assert.ok(G.textur(A, K.spur, 0.1, alt).subarray(8 * G.TEX_B).every((x) => x === 0));
});

test('textur: ein einzelner Klick wandert nach hinten', () => {
  const s = new Float32Array(SR * 4);
  // Ein kurzer, abklingender Ton (0,2 s). Kürzere Klicks wertet die Analyse als Stille.
  for (let i = 0; i < SR * 0.2; i++) s[SR + i] = 0.8 * Math.sin((2 * Math.PI * 1000 * i) / SR) * Math.exp(-i / 2500);
  const spur = A.analyse(s, SR);
  const hellste = (T) => {
    const tex = G.textur(A, spur, T);
    let best = -1, wert = 0;
    for (let r = 0; r < G.TEX_H; r++) { let z = 0; for (let k = 0; k < G.TEX_B; k++) z += tex[r * G.TEX_B + k]; if (z > wert) { wert = z; best = r; } }
    return best;
  };
  const a = hellste(1.3), b = hellste(1.8), c = hellste(2.3);
  assert.ok(a >= 0 && b > a && c > b, [a, b, c].join(' '));
  assert.ok(Math.abs(b - a - 30) <= 2 && Math.abs(c - b - 30) <= 2, 'Schritt entspricht nicht 0,5 s: ' + [a, b, c].join(' '));
});

test('blitze: je Beat ein Blitz im Bild des Beats, feste Kennzahl, Leben läuft ab', () => {
  const beats = [1, 1.5, 2, 2.1, 2.2, 2.3, 2.35].map((t) => ({ t, s: 1 }));
  let b = G.blitze(beats, 0.99);
  assert.ok(b.saat.every((x) => x === 0) && b.leben.every((x) => x === 0));
  b = G.blitze(beats, 1);
  assert.equal(b.saat[0], 1);
  assert.equal(b.leben[0], 1);
  assert.equal(b.saat[1], 0);
  b = G.blitze(beats, 1.2);
  assert.equal(b.saat[0], 1, 'Kennzahl bleibt über die Lebenszeit gleich');
  assert.ok(Math.abs(b.leben[0] - (1 - 0.2 / G.BLITZ_LEBEN)) < 1e-6);
  assert.ok(G.blitze(beats, 1 + G.BLITZ_LEBEN + 1e-9).leben.every((x) => x === 0));
  b = G.blitze(beats, 2.36);
  assert.deepEqual([...b.saat], [7, 6, 5, 4], 'höchstens vier, jüngster zuerst');
  assert.ok(b.leben[0] > b.leben[1] && b.leben[3] > 0);
  assert.ok(G.blitze([], 1).saat.every((x) => x === 0));
  assert.ok(G.blitze(null, 1).saat.every((x) => x === 0));
  assert.ok(G.blitze(beats, NaN).saat.every((x) => x === 0));
});

test('Klicktrack: zu jedem erkannten Beat lebt im selben Analysebild ein Blitz', () => {
  const spur = A.analyse(klicks(8, 0.5), SR), beats = A.beats(spur);
  assert.ok(beats.length >= 14);
  for (const beat of beats) {
    const b = G.blitze(beats, beat.t);
    assert.equal(b.leben[0], 1);
    assert.ok(G.blitze(beats, beat.t + 1 / 30).leben[0] > 0.8);
  }
});

test('anschlag: Anstieg im Bass schlägt nur im Bass an, Stille bleibt null', () => {
  const K = kontext();
  let maxBass = 0, maxHoch = 0;
  for (let T = 1; T < 5; T += 1 / 60) { const o = G.anschlag(K.spur, T); maxBass = Math.max(maxBass, o[0]); maxHoch = Math.max(maxHoch, o[2]); assert.ok(o.every((x) => x >= 0 && x <= 1)); assert.equal(o[3], 0); }
  assert.ok(maxBass > 0.5, 'Bass-Anschlag fehlt: ' + maxBass);
  assert.ok(maxHoch < 0.2, 'Höhen schlagen an: ' + maxHoch);
  const still = A.analyse(new Float32Array(SR * 3), SR);
  assert.ok(G.anschlag(still, 1.5).every((x) => x === 0));
  assert.ok(G.anschlag(null, 1).every((x) => x === 0));
  // zwischen zwei Analysebildern linear
  const a = G.anschlag(K.spur, 2), b = G.anschlag(K.spur, 2 + 1 / 60), m = G.anschlag(K.spur, 2 + 1 / 120);
  assert.ok(Math.abs(m[0] - (a[0] + b[0]) / 2) < 1e-6);
});

test('eingaben: vollständig, im Wertebereich, gleiche Zeit ergibt gleiche Eingaben', () => {
  const K = kontext();
  const kopie = (E) => JSON.stringify([E.zeit, E.weg, E.gain, E.leucht, E.puls, [...E.baender], [...E.anschlag], [...E.c1], [...E.c2], [...E.blitzSaat], [...E.blitzLeben], [...E.textur]]);
  const a = kopie(G.eingaben(K, bilddaten(K, 2.4)));
  const speicher = G.speicher();
  G.eingaben(K, bilddaten(K, 4.1), speicher);
  const b = kopie(G.eingaben(K, bilddaten(K, 2.4), speicher));
  assert.equal(a, b, 'Speicher aus einem anderen Bild wirkt nach');
  assert.notEqual(a, kopie(G.eingaben(K, bilddaten(K, 2.9))));
  const E = G.eingaben(K, bilddaten(K, 2.4));
  assert.ok([...E.baender, ...E.anschlag, ...E.c1, ...E.c2, ...E.blitzLeben].every((x) => Number.isFinite(x) && x >= 0 && x <= 1));
  assert.ok(Math.abs(E.c1[1] - 179 / 255) < 1e-6 && Math.abs(E.c2[2] - 184 / 255) < 1e-6);
  assert.equal(E.gain, 1.2);
  assert.ok(Math.abs(E.anschlag[3] - E.puls) < 1e-6);
});

test('eingaben: ohne Musik und bei Stille ruhig', () => {
  const leer = { A, R, spur: null, beats: [], huellen: null };
  const E = G.eingaben(leer, { T: 1, t: 1, b: [0, 0, 0, 0, 0, 0, 0], c1: [1, 2, 3], c2: [4, 5, 6], k: 1, leucht: 0, puls: 0, weg: 1 });
  assert.ok(E.textur.every((x) => x === 0) && E.baender.every((x) => x === 0) && E.blitzSaat.every((x) => x === 0));
  const still = A.analyse(new Float32Array(SR * 3), SR);
  const K = { A, R, spur: still, beats: [{ t: 1, s: 1 }], huellen: R.huellen(still, [], R.standard()) };
  const S = G.eingaben(K, bilddaten(K, 1.01));
  assert.ok(S.textur.every((x) => x === 0) && S.blitzSaat.every((x) => x === 0) && S.anschlag.slice(0, 3).every((x) => x === 0));
});

test('Weg: der Flug springt nicht, auch wenn die Lautstärke wechselt', () => {
  const K = kontext();
  let vorher = R.weg(K.huellen, 0);
  for (let i = 1; i <= 150; i++) {
    const w = R.weg(K.huellen, i / 30), d = w - vorher;
    assert.ok(d > 0 && d <= 1 / 30 + 1e-9, 'Schritt ' + d + ' bei Bild ' + i);
    vorher = w;
  }
});

test('Shader: sieben Arten, vollständig und nur mit bekannten Eingaben', () => {
  assert.deepEqual(SH.ARTEN.map((a) => a.id), ['gpuTunnel', 'gpuGalaxy', 'gpuLiquid', 'gpuLandscape', 'gpuElectric', 'gpuWaves', 'gpuEqualizer']);
  assert.deepEqual(V.ARTEN.filter((a) => a.gpu).map((a) => [a.id, a.name]), SH.ARTEN.map((a) => [a.id, a.name]), 'arten71.js und shader72.js nennen verschiedene Arten');
  const deklariert = [...SH.KOPF.matchAll(/^uniform\s+\w+\s+(\w+);/gm)].map((m) => m[1]);
  assert.deepEqual(deklariert.sort(), [...SH.EINGABEN].sort());
  assert.ok(SH.KOPF.startsWith('#version 300 es') && SH.ECKEN.startsWith('#version 300 es'));
  for (const art of SH.ARTEN) {
    const q = SH.quelle(art.frag);
    assert.equal((art.frag.match(/void main\(\)/g) || []).length, 1, art.id + ': main fehlt');
    assert.ok(/fragColor = ausgabe\(/.test(art.frag), art.id + ': schreibt nicht über ausgabe()');
    assert.ok(!/^\s*uniform\s/m.test(art.frag), art.id + ': eigene Eingabe ausserhalb von EINGABEN');
    for (const m of art.frag.matchAll(/\bu[A-Z]\w*/g)) assert.ok(SH.EINGABEN.includes(m[0]), art.id + ': unbekannte Eingabe ' + m[0]);
    assert.ok(/uGain/.test(art.frag), art.id + ': Regel „Wellen und Formen“ wirkt nicht');
    assert.ok(/spectrum\(|history\(|uBands|uOnset/.test(art.frag), art.id + ': reagiert nicht auf die Musik');
    assert.ok(!/gl_FragCoord|uDt|iTime/.test(q));
    // Klammern ausgeglichen
    for (const [auf, zu] of [['(', ')'], ['{', '}']]) assert.equal(q.split(auf).length, q.split(zu).length, art.id + ': Klammern ' + auf + zu);
  }
  assert.ok(/uBoltSeed/.test(SH.ARTEN[4].frag));
});

test('flaeche: ohne Browser nicht verfügbar, GPU-Art zeigt dann Spectrum Bars', () => {
  const F = G.flaeche(SH);
  assert.equal(F.ok, false);
  assert.equal(F.kann('gpuTunnel'), false);
  assert.equal(F.zeichne('gpuTunnel', G.speicher()), null);
  assert.ok(F.grund.length > 5);
});

test('Einbindung: Server liefert die Module, Seite lädt sie, Version 7.2', () => {
  const server = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.ok(server.includes("'/gpu72.js'") && server.includes("'/shader72.js'"));
  const seite = require('../testhilfe/seite.cjs')('visualizer');
  for (const s of ['<script src="/gpu72.js"></script>', '<script src="/shader72.js"></script>', 'id=gpuNote', 'id=halb']) assert.ok(seite.includes(s), s + ' fehlt');
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  for (const d of ['gpu72.js', 'shader72.js']) assert.ok(fs.readFileSync(path.join(wurzel, d), 'utf8').includes("typeof module === 'object'"), d + ' ist nicht in Node ladbar');
});
