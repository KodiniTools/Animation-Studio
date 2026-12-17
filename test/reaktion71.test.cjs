'use strict';
// Tests für reaktion71.js und arten71.js (Etappe 7.1). Start: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../audio7.js');
const R = require('../reaktion71.js');
const V = require('../arten71.js');

const wurzel = path.join(__dirname, '..');
const SR = A.SAMPLE_RATE;
const N = R.WIRKUNGEN.length;
const kanal = (id) => R.WIRKUNGEN.findIndex((w) => w.id === id);
const ton = (hz, sek, amp = 0.5) => {
  const s = new Float32Array(Math.round(SR * sek));
  for (let i = 0; i < s.length; i++) s[i] = amp * Math.sin((2 * Math.PI * hz * i) / SR);
  return s;
};
const klicks = (sek, abstand) => {
  const s = new Float32Array(SR * sek);
  for (let k = 0; k * abstand < sek; k++) {
    const p = Math.round(k * abstand * SR);
    for (let i = 0; i < 240 && p + i < s.length; i++) s[p + i] = 0.8 * Math.sin((2 * Math.PI * 1000 * i) / SR) * Math.exp(-i / 40);
  }
  return s;
};
/** Künstliche Analysespur: je Bild sieben Bereichswerte aus einer Funktion. */
const kunstspur = (n, wert) => {
  const roh = new Float32Array(n * 7);
  for (let i = 0; i < n; i++) for (let b = 0; b < 7; b++) roh[i * 7 + b] = wert(i, b);
  return { rate: 60, n, dauer: n / 60, roh, glatt: roh, spektrum: new Uint8Array(n * A.SPEKTRUM_N), anschlag: new Float32Array(n), bpm: 0, versatz: 0, stumm: false };
};
const spitze = (h, k, von = 0, bis = h.n) => {
  let m = 0;
  for (let i = von; i < bis; i++) m = Math.max(m, h.werte[i * N + k]);
  return m;
};
const nur = (id, mehr = {}) => R.standard().map((r) => ({ ...r, an: r.wirkung === id, ...(r.wirkung === id ? mehr : {}) }));

test('Voreinstellung: acht Regeln nach Kodinis Tabelle', () => {
  const s = R.standard();
  assert.equal(s.length, 8);
  assert.deepEqual(s.map((r) => r.wirkung + '←' + r.quelle), [
    'kamera←subbass', 'puls←bass', 'hintergrund←tiefmitten', 'formen←mitten',
    'reflexe←hochmitten', 'funken←hoehen', 'leuchten←gesamt', 'farbe←beat',
  ]);
  assert.ok(s.every((r) => r.an && r.staerke === 100 && r.schwelle === 0 && r.abklingen === 'mittel'));
  assert.notEqual(R.standard(), R.standard());
});

test('pruefen: Ungültiges wird ersetzt, Grenzen und Reihenfolge bleiben', () => {
  assert.deepEqual(R.pruefen(null), R.standard());
  assert.deepEqual(R.pruefen('x'), R.standard());
  const p = R.pruefen([
    null, 5,
    { wirkung: 'farbe', quelle: 'bass', an: false, staerke: 999, schwelle: -4, abklingen: 'langsam' },
    { wirkung: 'kamera', quelle: 'gibtsnicht', an: 'ja', staerke: NaN, schwelle: 120, abklingen: 'toString' },
    { wirkung: 'unbekannt', quelle: 'bass' },
  ]);
  assert.equal(p.length, 8);
  assert.deepEqual(p.map((r) => r.wirkung), R.WIRKUNGEN.map((w) => w.id));
  assert.deepEqual(p[7], { wirkung: 'farbe', quelle: 'bass', an: false, staerke: 200, schwelle: 0, abklingen: 'langsam' });
  assert.deepEqual(p[0], { wirkung: 'kamera', quelle: 'subbass', an: true, staerke: 100, schwelle: 90, abklingen: 'mittel' });
  assert.deepEqual(p[1], R.standard()[1]);
});

test('zufall, wackeln, rauschen: wiederholbar und im Bereich', () => {
  let summe = 0;
  for (let i = 0; i < 2000; i++) {
    const z = R.zufall(i, 3, 9);
    assert.ok(z >= 0 && z < 1);
    summe += z;
    assert.equal(z, R.zufall(i, 3, 9));
    assert.ok(Math.abs(R.wackeln(i / 37, 2)) <= 1.0001);
    const r = R.rauschen(i / 13, i / 29, 4);
    assert.ok(r >= 0 && r <= 1);
  }
  assert.ok(Math.abs(summe / 2000 - 0.5) < 0.05);
  assert.notEqual(R.zufall(1, 2, 3), R.zufall(1, 2, 4));
});

test('Hüllkurven: Testton bewegt nur die Wirkung seines Bereichs', () => {
  const faelle = [[40, 'kamera'], [120, 'puls'], [350, 'hintergrund'], [1000, 'formen'], [4000, 'reflexe'], [9000, 'funken']];
  for (const [hz, wirkung] of faelle) {
    const spur = A.analyse(ton(hz, 3), SR);
    const h = R.huellen(spur, A.beats(spur), R.standard().map((r) => ({ ...r, an: r.wirkung !== 'leuchten' && r.wirkung !== 'farbe' })));
    for (const w of R.WIRKUNGEN.slice(0, 6)) {
      const m = spitze(h, kanal(w.id), 30, h.n - 30);
      if (w.id === wirkung) assert.ok(m > 0.6, hz + ' Hz: ' + w.id + ' zu schwach (' + m + ')');
      else assert.ok(m < 0.12, hz + ' Hz: ' + w.id + ' reagiert mit (' + m + ')');
    }
  }
});

test('Hüllkurven: aus, Stärke 0 und Stille bleiben auf null', () => {
  const spur = kunstspur(240, () => 0.8);
  const aus = R.huellen(spur, [{ t: 1, s: 1 }], R.standard().map((r) => ({ ...r, an: false })));
  assert.ok(aus.werte.every((x) => x === 0));
  assert.ok(aus.zaehler.every((x) => x === 0) && aus.ausloeser.every((x) => x === -1));
  const null0 = R.huellen(spur, [{ t: 1, s: 1 }], R.standard().map((r) => ({ ...r, staerke: 0 })));
  assert.deepEqual(null0.werte, aus.werte);
  assert.deepEqual(null0.zaehler, aus.zaehler);
  const stille = A.analyse(new Float32Array(SR * 2), SR);
  assert.ok(stille.stumm);
  assert.ok(R.huellen(stille, [], R.standard()).werte.every((x) => x === 0));
  assert.equal(R.huellen({ rate: 60, n: 0, roh: new Float32Array(0), stumm: false }, [], R.standard()).werte.length, 0);
});

test('Hüllkurven: Stärke skaliert, Schwelle unterdrückt leise Stellen', () => {
  const spur = kunstspur(360, (i) => (i < 180 ? 0.3 : 0.95));
  const k = kanal('formen');
  const h100 = R.huellen(spur, [], nur('formen'));
  const h200 = R.huellen(spur, [], nur('formen', { staerke: 200 }));
  assert.ok(Math.abs(h100.werte[170 * N + k] - 0.3) < 0.01);
  assert.ok(Math.abs(h200.werte[170 * N + k] - 0.6) < 0.02);
  assert.ok(spitze(h200, k) <= 2);
  const h90 = R.huellen(spur, [], nur('formen', { schwelle: 90 }));
  assert.equal(spitze(h90, k, 0, 180), 0);
  assert.ok(Math.abs(h90.werte[350 * N + k] - 0.5) < 0.02);
  for (const w of R.WIRKUNGEN) if (w.id !== 'formen') assert.equal(spitze(h100, kanal(w.id)), 0);
});

test('Hüllkurven: Abklingen schnell fällt rascher als langsam', () => {
  const spur = kunstspur(240, (i) => (i < 60 ? 1 : 0));
  const k = kanal('puls');
  const rest = (art) => R.huellen(spur, [], nur('puls', { abklingen: art })).werte[72 * N + k];
  const s = rest('schnell'), m = rest('mittel'), l = rest('langsam');
  assert.ok(s < m && m < l, [s, m, l].join(' '));
  assert.ok(s < 0.12 && l > 0.6);
});

test('Farbwechsel: zählt Beats im Bild des Schlags', () => {
  const spur = kunstspur(600, () => 0.2);
  const beats = [1, 1.5, 2, 2.5].map((t) => ({ t, s: 1 }));
  const h = R.huellen(spur, beats, R.standard());
  assert.deepEqual(R.farbstand(h, 0.5), { nummer: 0, seit: Infinity });
  assert.equal(R.farbstand(h, 1).nummer, 1);
  assert.ok(R.farbstand(h, 1).seit < 1e-6);
  assert.equal(R.farbstand(h, 1 - 1 / 60).nummer, 0);
  assert.equal(R.farbstand(h, 2.2).nummer, 3);
  assert.ok(Math.abs(R.farbstand(h, 2.2).seit - 0.2) < 1e-6);
  assert.equal(R.farbstand(h, 99).nummer, 4);
  assert.deepEqual(R.farbstand(null, 1), { nummer: 0, seit: Infinity });
  // Beat-Impuls in der Hüllkurve
  assert.ok(h.werte[60 * N + kanal('farbe')] > 0.6);
  assert.ok(h.werte[59 * N + kanal('farbe')] === 0);
});

test('Farbwechsel aus einem Frequenzbereich: Auslöser beim Überschreiten, mit Sperrzeit', () => {
  const spur = kunstspur(600, (i) => (Math.floor(i / 60) % 2 ? 0.9 : 0.1));
  const h = R.huellen(spur, [], R.standard().map((r) => (r.wirkung === 'farbe' ? { ...r, quelle: 'bass' } : r)));
  assert.equal(R.farbstand(h, 9.9).nummer, 5);
  const flattern = kunstspur(120, (i) => (i % 2 ? 0.9 : 0.1));
  const f = R.huellen(flattern, [], R.standard().map((r) => (r.wirkung === 'farbe' ? { ...r, quelle: 'bass' } : r)));
  assert.ok(R.farbstand(f, 1.99).nummer <= 14, 'Sperrzeit 0,15 s begrenzt die Wechsel');
});

test('Klicktrack: Farbwechsel im Bild des Klicks oder im nächsten', () => {
  const spur = A.analyse(klicks(8, 0.5), SR), beats = A.beats(spur);
  const h = R.huellen(spur, beats, R.standard());
  for (let k = 2; k < 14; k++) {
    const i = Math.round(k * 0.5 * 60);
    const vor = h.zaehler[i - 2], nach = h.zaehler[i + 1];
    assert.equal(nach - vor, 1, 'Klick ' + k);
  }
});

test('werte: Zwischenwerte und Grenzen', () => {
  const spur = kunstspur(120, (i) => i / 120);
  const h = R.huellen(spur, [], nur('formen', { abklingen: 'schnell' }));
  const a = R.werte(h, 1), b = R.werte(h, 1 + 1 / 60), m = R.werte(h, 1 + 1 / 120);
  const k = kanal('formen');
  assert.ok(Math.abs(m[k] - (a[k] + b[k]) / 2) < 1e-6);
  assert.equal(R.werte(h, -5)[k], h.werte[k]);
  assert.equal(R.werte(h, 500)[k], h.werte[119 * N + k]);
  assert.equal(R.werte(h, NaN)[k], h.werte[k]);
});

test('weg: läuft mit der Lautstärke, in Stille langsam, ohne Hüllkurven die Zeit', () => {
  const spur = kunstspur(600, (i) => (i < 300 ? 1 : 0));
  const h = R.huellen(spur, [], R.standard());
  assert.ok(Math.abs(R.weg(h, 5) - 5) < 1e-9);
  assert.ok(Math.abs(R.weg(h, 10) - 6) < 1e-9);
  assert.ok(Math.abs(R.weg(h, 2.5 + 1 / 120) - (2.5 + 1 / 120)) < 1e-9);
  assert.equal(R.weg(h, -3), 0);
  assert.equal(R.weg(h, 99), R.weg(h, 10));
  assert.equal(R.weg(null, 4.2), 4.2);
  assert.deepEqual(R.huellen(spur, [], R.standard().map((r) => ({ ...r, an: false }))).weg, h.weg);
});

test('anzahl: gleiche Eingabe, gleiche Zahl; Mittel entspricht der Menge', () => {
  assert.equal(R.anzahl(0, 5), 0);
  assert.equal(R.anzahl(-1, 5), 0);
  assert.equal(R.anzahl(3, 5), 3);
  let summe = 0;
  for (let i = 0; i < 4000; i++) {
    const a = R.anzahl(2.3, i, 1);
    assert.ok(a === 2 || a === 3);
    assert.equal(a, R.anzahl(2.3, i, 1));
    summe += a;
  }
  assert.ok(Math.abs(summe / 4000 - 2.3) < 0.05);
});

test('Audio7.welle: ruhige Linie, Stille ausserhalb des Stücks', () => {
  const s = ton(200, 1, 0.5);
  const a = A.welle(s, SR, 0.5, 256), b = A.welle(s, SR, 0.5 + 1 / 60, 256);
  assert.equal(a.length, 256);
  let max = 0, diff = 0;
  for (let i = 0; i < 256; i++) { max = Math.max(max, Math.abs(a[i])); diff = Math.max(diff, Math.abs(a[i] - b[i])); }
  assert.ok(max > 0.45 && max <= 0.5001);
  assert.ok(diff < 0.08, 'Linie springt zwischen zwei Bildern: ' + diff);
  assert.ok(A.welle(s, SR, 50, 64).every((x) => x === 0));
  assert.ok(A.welle(null, SR, 0, 64).every((x) => x === 0));
  const ziel = new Float32Array(64);
  assert.equal(A.welle(s, SR, 0.3, 64, ziel), ziel);
});

// ───────── arten71.js mit nachgebautem Canvas ─────────
/** Zeichenfläche, die alle Aufrufe und Zuweisungen mitschreibt. */
function leinwand() {
  const log = [];
  const verlauf = () => ({ addColorStop(p, f) { assert.ok(p >= 0 && p <= 1 && typeof f === 'string', 'Farbstopp ' + p + ' ' + f); log.push('stop ' + p.toFixed(4) + ' ' + f); } });
  const ziel = { tiefe: 0 };
  const c = new Proxy(ziel, {
    get(_, name) {
      if (name === 'log') return log;
      if (name === 'tiefe') return ziel.tiefe;
      if (name === 'canvas') return { width: V.W, height: V.H };
      if (name === 'measureText') return (t) => ({ width: String(t).length * 0.55 * parseFloat(/([\d.]+)px/.exec(ziel.font || '10px')[1]) });
      if (name === 'createLinearGradient' || name === 'createRadialGradient' || name === 'createConicGradient') return (...a) => { pruefeZahlen(name, a); log.push(name); return verlauf(); };
      if (name in ziel) return ziel[name];
      return (...a) => {
        if (name === 'save') ziel.tiefe++;
        if (name === 'restore') ziel.tiefe--;
        pruefeZahlen(name, a);
        log.push(name + '(' + a.map((x) => (typeof x === 'number' ? x.toFixed(3) : typeof x === 'string' ? x : '·')).join(',') + ')');
      };
    },
    set(_, name, wert) {
      if (typeof wert === 'number') assert.ok(Number.isFinite(wert), String(name) + ' = ' + wert);
      ziel[name] = wert;
      log.push(String(name) + '=' + (typeof wert === 'object' ? '·' : wert));
      return true;
    },
  });
  return c;
}
function pruefeZahlen(name, a) {
  for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), name + ' mit ' + x);
}
const musik = (() => {
  const sek = 6, s = new Float32Array(SR * sek);
  for (let i = 0; i < s.length; i++) {
    const t = i / SR, bt = t % 0.5;
    s[i] = 0.5 * Math.sin(2 * Math.PI * 60 * bt) * Math.exp(-bt * 9) + 0.15 * Math.sin(2 * Math.PI * 440 * t) + 0.12 * Math.sin(2 * Math.PI * 1000 * t) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 1.5 * t)) + 0.1 * Math.sin(2 * Math.PI * 3000 * t) * Math.exp(-(t % 0.25) * 10) + 0.05 * Math.sin(2 * Math.PI * 9000 * t);
  }
  return s;
})();
const umgebung = (mehr = {}, regeln = R.standard()) => {
  const spur = A.analyse(musik, SR), beats = A.beats(spur);
  const S = {
    a: { start: 0, dauer: 5, ein: 0.5, aus: 0.5 }, fadeImg: true, beatFx: true, c1: '#ffb347', c2: '#ffe9b8', bg1: '#0b0a10', bg2: '#231405',
    count: 48, gain: 100, mirror: true, art: 'balken', vorlage: 'gold', bgDim: 40, logoPos: 'unten-rechts', logoSize: 18, coverPos: 'mitte', coverSize: 38,
    titel: '', interpret: '', textPos: 'unten-links', textSize: 100, textFarbe: '#ffffff', textAb: 0, funken: false, reflexe: false, kamera: 'aus', regeln, ...mehr,
  };
  return { A, R, S, spur, beats, mono: musik, rate: SR, spitze: 0.7, huellen: R.huellen(spur, beats, regeln), bilder: { bg: null, logo: null, cover: null } };
};
const zeichnen = (K, t) => { const c = leinwand(); V.bild(c, t, K); assert.equal(c.tiefe, 0, 'save und restore unausgeglichen'); return c.log; };

test('Arten: Liste, Vorlagen und Auswahlfelder vollständig', () => {
  assert.deepEqual(V.ARTEN.filter((a) => !a.gpu).map((a) => a.id), ['balken', 'kreis', 'welle', 'vinyl', 'partikel', 'feuer', 'formen']);
  assert.deepEqual(Object.keys(V.VORLAGEN), ['gold', 'neon', 'eis']);
  for (const v of Object.values(V.VORLAGEN)) assert.ok(v.name && v.bg.length === 2 && v.farben.length === 3 && v.farben.every((f) => f.length === 2 && f.every((x) => /^#[0-9a-f]{6}$/.test(x))));
  for (const liste of [V.ARTEN, V.BILD_POSITIONEN, V.TEXT_POSITIONEN, V.KAMERAS]) {
    assert.ok(liste.length >= 3);
    for (const e of liste) assert.ok(typeof e.id === 'string' && typeof e.name === 'string' && e.name.length > 1);
  }
  assert.equal(V.W, 1920);
  assert.equal(V.H, 1080);
});

test('Arten: jede zeichnet ohne Fehler, gleiche Zeit ergibt dasselbe Bild', () => {
  for (const art of V.ARTEN.filter((a) => !a.gpu)) {
    const K = umgebung({ art: art.id, funken: true, reflexe: true, kamera: 'hinein', titel: 'Über den Dächern', interpret: 'Kodini' });
    const a = zeichnen(K, 2.4);
    zeichnen(K, 0.7);
    const b = zeichnen(K, 2.4);
    assert.ok(a.length > 40, art.id + ' zeichnet zu wenig');
    assert.deepEqual(a, b, art.id + ' ist nicht wiederholbar');
    assert.notDeepEqual(a, zeichnen(K, 2.9), art.id + ' bewegt sich nicht');
    for (const t of [0, 0.01, 4.99, 5, 7, -1]) zeichnen(K, t);
  }
});

test('Arten: ohne Musik und bei Stille entsteht ein ruhiges Bild', () => {
  for (const art of V.ARTEN.filter((a) => !a.gpu)) {
    const leer = umgebung({ art: art.id, funken: true, reflexe: true });
    leer.spur = null; leer.beats = []; leer.mono = null; leer.huellen = null;
    assert.ok(zeichnen(leer, 1).length > 5);
    const still = umgebung({ art: art.id });
    still.spur = A.analyse(new Float32Array(SR * 6), SR); still.beats = []; still.mono = new Float32Array(SR * 6);
    still.huellen = R.huellen(still.spur, [], R.standard());
    zeichnen(still, 1);
  }
});

test('Bilder und Text: Hintergrund, Logo, Cover und Titel werden gezeichnet', () => {
  const bildQuer = { width: 4000, height: 1000 }, bildHoch = { width: 600, height: 1800 };
  for (const art of V.ARTEN.filter((a) => !a.gpu)) {
    const K = umgebung({ art: art.id, titel: 'Ein sehr langer Songtitel '.repeat(6), interpret: 'Jörg Müßig & die Ölgötzen', textPos: 'oben-mitte' });
    const ohne = zeichnen(K, 2);
    assert.equal(ohne.filter((x) => x.startsWith('drawImage')).length, 0);
    assert.ok(ohne.filter((x) => x.startsWith('fillText')).length >= 2);
    K.bilder = { bg: bildHoch, logo: bildQuer, cover: bildHoch };
    const mit = zeichnen(K, 2);
    assert.ok(mit.filter((x) => x.startsWith('drawImage')).length >= 3, art.id + ': Bilder fehlen');
  }
});

test('Hintergrundbild: füllt das Format ohne Verzerrung', () => {
  for (const [w, h] of [[600, 1800], [4000, 1000], [1920, 1080]]) {
    const K = umgebung();
    K.bilder.bg = { width: w, height: h };
    const zeile = zeichnen(K, 1).find((x) => x.startsWith('drawImage'));
    const z = zeile.slice(10, -1).split(',').slice(1).map(Number); // sx, sy, sw, sh, dx, dy, dw, dh
    assert.ok(Math.abs(z[2] / z[3] - z[6] / z[7]) < 0.01, 'Seitenverhältnis ' + w + '×' + h);
    assert.ok(z[0] >= -0.01 && z[1] >= -0.01 && z[0] + z[2] <= w + 0.01 && z[1] + z[3] <= h + 0.01);
    assert.ok(z[4] <= 0 && z[5] <= 0 && z[4] + z[6] >= V.W && z[5] + z[7] >= V.H, 'Bild deckt das Format nicht');
  }
});

test('Text: ab der gewählten Sekunde, langer Titel bleibt im Bild', () => {
  const K = umgebung({ titel: 'Ü'.repeat(120), interpret: 'Ö'.repeat(120), textAb: 3 });
  assert.equal(zeichnen(K, 2.5).filter((x) => x.startsWith('fillText')).length, 0);
  const spaet = zeichnen(K, 4);
  const texte = spaet.filter((x) => x.startsWith('fillText'));
  assert.equal(texte.length, 2);
  const inhalte = texte.map((z) => z.slice(9, z.indexOf(',')));
  assert.ok(inhalte.some((x) => x.length < 120 && x.endsWith('…')), 'Titel nicht gekürzt');
  assert.ok(inhalte.every((x) => x.length <= 120));
  const leer = umgebung({ titel: '   ', interpret: '' });
  assert.equal(zeichnen(leer, 1).filter((x) => x.startsWith('fillText')).length, 0);
});

test('Regeln: einzelne Regel ändert das Bild, ausgeschaltet nicht', () => {
  const aus = R.standard().map((r) => ({ ...r, an: false }));
  const faelle = [
    ['kamera', { art: 'balken' }], ['puls', { art: 'kreis' }], ['hintergrund', { art: 'balken' }], ['formen', { art: 'welle' }],
    ['reflexe', { art: 'balken', reflexe: true }], ['funken', { art: 'balken', funken: true }], ['leuchten', { art: 'kreis' }], ['farbe', { art: 'balken' }],
  ];
  for (const [wirkung, mehr] of faelle) {
    const basis = zeichnen(umgebung({ ...mehr, beatFx: false }, aus), 2.52);
    const mit = zeichnen(umgebung({ ...mehr, beatFx: false }, nur(wirkung, { staerke: 200 })), 2.52);
    const null0 = zeichnen(umgebung({ ...mehr, beatFx: false }, nur(wirkung, { staerke: 0 })), 2.52);
    assert.notDeepEqual(mit, basis, wirkung + ' wirkt nicht');
    assert.deepEqual(null0, basis, wirkung + ': Stärke 0 ist nicht gleich aus');
  }
});

test('Einbindung: Server liefert die Module, Seite lädt sie', () => {
  const server = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.ok(server.includes("'/reaktion71.js'") && server.includes("'/arten71.js'"));
  const seite = require('../testhilfe/seite.cjs')('visualizer');
  for (const s of ['<script src="/audio7.js"></script>', '<script src="/reaktion71.js"></script>', '<script src="/arten71.js"></script>', 'id=rules', 'id=bgPick', 'id=titel']) assert.ok(seite.includes(s), s + ' fehlt');
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  for (const d of ['reaktion71.js', 'arten71.js']) assert.ok(fs.readFileSync(path.join(wurzel, d), 'utf8').includes("typeof module === 'object'"), d + ' ist nicht in Node ladbar');
});
