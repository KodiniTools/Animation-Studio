'use strict';
// Etappe 7.3 · Formate und 4K: arten71.js mit nachgebauter Zeichenfläche, Grössen in export54.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../audio7.js');
const R = require('../reaktion71.js');
const V = require('../arten71.js');
const G = require('../gpu72.js');

const wurzel = path.join(__dirname, '..');
const SR = A.SAMPLE_RATE;

/** Zeichenfläche, die Aufrufe und Zuweisungen mitschreibt. */
function leinwand() {
  const log = [], ziel = {};
  const verlauf = () => ({ addColorStop(p, f) { log.push(['stop', p, f]); } });
  return new Proxy(ziel, {
    get(_, name) {
      if (name === 'log') return log;
      if (name === 'measureText') return (t) => ({ width: String(t).length * 0.55 * parseFloat(/([\d.]+)px/.exec(ziel.font || '10px')[1]) });
      if (name === 'createLinearGradient' || name === 'createRadialGradient' || name === 'createConicGradient') return (...a) => { log.push([name, ...a]); return verlauf(); };
      if (name in ziel) return ziel[name];
      return (...a) => { for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), name + ' mit ' + x); log.push([name, ...a]); };
    },
    set(_, name, wert) {
      if (typeof wert === 'number') assert.ok(Number.isFinite(wert), String(name) + ' = ' + wert);
      ziel[name] = wert; log.push(['=' + String(name), typeof wert === 'object' ? '·' : wert]);
      return true;
    },
  });
}
const musik = (() => {
  const s = new Float32Array(SR * 6);
  for (let i = 0; i < s.length; i++) {
    const t = i / SR, bt = t % 0.5;
    s[i] = 0.5 * Math.sin(2 * Math.PI * 60 * bt) * Math.exp(-bt * 9) + 0.15 * Math.sin(2 * Math.PI * 440 * t) + 0.12 * Math.sin(2 * Math.PI * 1000 * t) + 0.1 * Math.sin(2 * Math.PI * 3000 * t) * Math.exp(-(t % 0.25) * 10);
  }
  return s;
})();
const spur = A.analyse(musik, SR), beats = A.beats(spur);
const umgebung = (mehr = {}, zusatz = {}) => {
  const regeln = R.standard();
  const S = {
    a: { start: 0, dauer: 5, ein: 0, aus: 0 }, fadeImg: true, beatFx: true, c1: '#ffb347', c2: '#ffe9b8', bg1: '#0b0a10', bg2: '#231405',
    count: 48, gain: 100, mirror: true, art: 'balken', vorlage: 'gold', bgDim: 40, logoPos: 'unten-rechts', logoSize: 18, coverPos: 'unten-links', coverSize: 20,
    titel: 'Titel', interpret: 'Interpret', textPos: 'unten-links', textSize: 100, textFarbe: '#ffffff', textAb: 0, funken: true, reflexe: true, kamera: 'hinein', regeln, ...mehr,
  };
  return { A, R, S, spur, beats, mono: musik, rate: SR, spitze: 0.7, huellen: R.huellen(spur, beats, regeln), bilder: { bg: null, logo: null, cover: null }, ...zusatz };
};
const zeichnen = (K, t = 2.4) => { const c = leinwand(); V.bild(c, t, K); return c.log; };
const klassisch = V.ARTEN.filter((a) => !a.gpu);
const text = (log) => JSON.stringify(log);

test('Formate: drei Formate, die kurze Seite misst immer 1080', () => {
  assert.deepEqual(V.FORMATE.map((f) => [f.id, f.w, f.h]), [['quer', 1920, 1080], ['hoch', 1080, 1920], ['quadrat', 1080, 1080]]);
  for (const f of V.FORMATE) assert.equal(Math.min(f.w, f.h), 1080);
  assert.equal(V.format('hoch').h, 1920);
  assert.equal(V.format('gibt-es-nicht').id, 'quer');
  assert.equal(V.format(undefined).id, 'quer');
});

test('Einstellungen aus 7.2 ohne Format zeichnen dasselbe wie Querformat', () => {
  for (const art of klassisch) {
    const alt = zeichnen(umgebung({ art: art.id })), neu = zeichnen(umgebung({ art: art.id, format: 'quer' }));
    assert.equal(text(alt), text(neu), art.id);
    assert.deepEqual(alt.find((e) => e[0] === 'setTransform'), ['setTransform', 1, 0, 0, 1, 0, 0]);
    assert.deepEqual(alt.find((e) => e[0] === 'fillRect'), ['fillRect', 0, 0, 1920, 1080]);
  }
});

test('Jede Art füllt jedes Format, das Format wirkt nicht auf das nächste Bild nach', () => {
  for (const art of klassisch) {
    const quer = text(zeichnen(umgebung({ art: art.id })));
    for (const f of V.FORMATE) {
      const log = zeichnen(umgebung({ art: art.id, format: f.id }));
      assert.deepEqual(log.find((e) => e[0] === 'fillRect'), ['fillRect', 0, 0, f.w, f.h], art.id + ' ' + f.id);
      if (f.id !== 'quer') assert.notEqual(text(log), quer, art.id + ' ' + f.id + ' zeichnet wie Querformat');
      assert.equal(text(zeichnen(umgebung({ art: art.id, format: f.id }))), text(log), 'gleiche Zeit, gleiches Bild');
    }
    assert.equal(text(zeichnen(umgebung({ art: art.id }))), quer, art.id + ': Querformat nach Hochformat verändert');
  }
});

test('Hochformat und Quadrat: Mitte, Text und Ecken liegen im Bild', () => {
  const bild = { width: 400, height: 200 };
  for (const f of V.FORMATE) {
    const K = umgebung({ art: 'kreis', format: f.id, kamera: 'aus', funken: false, reflexe: false, logoSize: 20 });
    K.bilder.logo = bild; K.bilder.cover = { width: 300, height: 300 }; K.S.art = 'balken';
    const log = zeichnen(K);
    const logo = log.filter((e) => e[0] === 'drawImage' && e[1] === bild).pop();
    // Logo: grösste Seite 20 % der kurzen Bildseite, unten rechts mit 70 Pixeln Rand
    const breite = logo[4];
    assert.ok(breite >= 216 - 1e-6 && breite <= 216 * 1.2, f.id + ' Logobreite ' + breite);
    assert.ok(logo[2] + breite <= f.w - 70 + breite * 0.1 && logo[2] > f.w / 2, f.id + ' Logo rechts');
    assert.ok(logo[3] > f.h / 2 && logo[3] + logo[5] <= f.h, f.id + ' Logo unten');
    for (const e of log.filter((x) => x[0] === 'fillText')) {
      assert.ok(e[2] >= 70 && e[2] <= f.w - 70, f.id + ' Text x ' + e[2]);
      assert.ok(e[3] > f.h - 300 && e[3] < f.h, f.id + ' Text y ' + e[3]);
    }
  }
  const mitte = zeichnen(umgebung({ art: 'vinyl', format: 'hoch', kamera: 'aus', funken: false, reflexe: false, titel: '', interpret: '' }));
  assert.ok(mitte.some((e) => e[0] === 'arc' && e[1] === 540 && e[2] === 960 && e[3] === 405), 'Schallplatte nicht in der Bildmitte');
});

test('4K: doppelter Massstab, Schatten doppelt, sonst dieselben Zeichenbefehle', () => {
  for (const art of klassisch) {
    for (const f of V.FORMATE) {
      const hd = zeichnen(umgebung({ art: art.id, format: f.id })), k4 = zeichnen(umgebung({ art: art.id, format: f.id }, { q: 2 }));
      assert.equal(hd.length, k4.length, art.id);
      assert.deepEqual(k4.find((e) => e[0] === 'setTransform'), ['setTransform', 2, 0, 0, 2, 0, 0]);
      let schatten = 0;
      for (let i = 0; i < hd.length; i++) {
        const a = hd[i], b = k4[i];
        if (a[0] === 'setTransform') continue;
        if (a[0] === '=shadowBlur' || a[0] === '=shadowOffsetY') { assert.ok(Math.abs(b[1] - 2 * a[1]) < 1e-9, art.id + ' ' + a[0]); if (a[1]) schatten++; continue; }
        assert.equal(text(a), text(b), art.id + ' ' + f.id + ' Befehl ' + i);
      }
      assert.ok(schatten > 0, art.id + ': kein Schatten geprüft');
    }
  }
  // Ein anderer Wert als 2 gilt als Full HD
  assert.deepEqual(zeichnen(umgebung({}, { q: 3 })).find((e) => e[0] === 'setTransform'), ['setTransform', 1, 0, 0, 1, 0, 0]);
});

test('GPU-Arten bekommen die Bildgrösse des Formats, in 4K die doppelte', () => {
  for (const f of V.FORMATE) {
    for (const q of [1, 2]) {
      const rufe = [];
      const K = umgebung({ art: 'gpuGalaxy', format: f.id }, { q, G, gpuSpeicher: G.speicher(), halb: false, gpu: { zeichne: (...a) => { rufe.push(a); return null; } } });
      zeichnen(K);
      assert.equal(rufe.length, 1);
      assert.deepEqual([rufe[0][0], rufe[0][2], rufe[0][3], rufe[0][4]], ['gpuGalaxy', false, f.w * q, f.h * q]);
      assert.equal(K.gpuFehlt, true, 'ohne Grafikkarte zeigt die Seite Spectrum Bars');
    }
  }
});

test('Export: erlaubte Bildgrössen, ohne Angabe 1920 × 1080', () => {
  const { groesse, GROESSEN } = require('../export54.cjs');
  assert.deepEqual(groesse({}), [1920, 1080]);
  assert.deepEqual(groesse({ ton: 'x' }), [1920, 1080]);
  assert.deepEqual(groesse(null), [1920, 1080]);
  assert.equal(GROESSEN.length, 6);
  for (const f of V.FORMATE) for (const q of [1, 2]) assert.deepEqual(groesse({ breite: f.w * q, hoehe: f.h * q }), [f.w * q, f.h * q]);
  for (const p of [{ breite: 1920 }, { hoehe: 1080 }, { breite: 1280, hoehe: 720 }, { breite: '1920', hoehe: '1080' }, { breite: 1920, hoehe: 1920 }, { breite: 7680, hoehe: 4320 }, { breite: 0, hoehe: 0 }, { breite: -1920, hoehe: 1080 }, { breite: 1920.5, hoehe: 1080 }]) {
    assert.throws(() => groesse(p), /Bildgrösse ungültig/, JSON.stringify(p));
  }
  for (const g of GROESSEN) assert.ok(g[0] % 2 === 0 && g[1] % 2 === 0, 'H.264 mit yuv420p braucht gerade Masse');
});

test('Einbindung 7.3: Bedienfelder, Version, Shader messen an der kurzen Seite', () => {
  const seite = require('../testhilfe/seite.cjs')('visualizer');
  assert.match(seite, /<select id=format>/);
  assert.match(seite, /<select id=aufl>/);
  assert.match(seite, /breite:EW,hoehe:EH/);
  assert.ok(!/getImageData\(0,0,W,H\)/.test(seite));
  const SH = require('../shader72.js');
  assert.match(SH.KOPF, /float kurz\(\)/);
  for (const art of SH.ARTEN) assert.ok(!/uResolution\.y\s*\/\s*1080/.test(art.frag), art.id + ' misst an der Bildhöhe');
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /^KODINI ANIMATION STUDIO · ETAPPE 7\.3/m);
});
