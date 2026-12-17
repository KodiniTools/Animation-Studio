'use strict';
// Etappe 11.4 · Keyframes in der 3D-Ebene: Regeln in drei110.js (Objekte, Material, Licht, Kamera, Bahn,
// Modell-Animation) und die Einbindung in Zeichner und Szeneneditor. Die Tests brauchen kein Three.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const D = require('../drei110.js');
const wurzel = path.join(__dirname, '..');
const wirft = (fn) => assert.throws(fn, D.DreiFehler);
const O = { typ: 'objekt', id: 1 }, K = { typ: 'kamera' }, L = { typ: 'licht', nr: 0 };

test('11.4 ohne Keyframes: stand() gibt dieselben Daten zurück, Szenen aus 11.3 bleiben gültig', () => {
  const d = D.neu();
  assert.equal(D.stand(d, 0.4), d);
  assert.equal(D.animiert(d), false);
  assert.deepEqual(D.zeiten(d), []);
  assert.deepEqual(D.keys(d, O), []);
  assert.deepEqual(D.pfad(d, K), []);
});

test('11.4 keySetzen hält alle Werte fest, setzeBei legt bei Bedarf einen Keyframe an', () => {
  let d = D.keySetzen(D.neu(), O, 0);
  const k = d.objekte[0].keys[0];
  assert.deepEqual([k.u, k.e], [0, 'soft']);
  assert.deepEqual(Object.keys(k.w).sort(), ['brechung', 'deckkraft', 'drehung', 'durchlass', 'farbe', 'groesse', 'lage', 'leuchten', 'metall', 'rauheit']);
  assert.equal(D.keySetzen(d, O, 0.0001), d); // dieselbe Stelle
  d = D.setzeBei(d, O, 0.5, 'lage', [3, 0, 0]);
  d = D.setzeBei(d, O, 0.5, 'farbe', '#ff0000');
  d = D.setzeBei(d, O, 0.5, 'metall', 1);
  assert.equal(d.objekte[0].keys.length, 2);
  assert.deepEqual(d.objekte[0].lage, [0, 0, 0]);          // Grundwert unverändert
  assert.equal(d.objekte[0].material.farbe, '#e0b050');
  assert.ok(D.pruefe(JSON.parse(JSON.stringify(d))));
  const s = D.stand(d, 0.25).objekte[0];
  assert.deepEqual(s.lage, [1.5, 0, 0]);
  assert.equal(s.material.farbe, '#f05828');
  assert.equal(s.material.metall, 0.55);
  assert.equal(s.keys, undefined);
  assert.ok(D.pruefe(D.stand(d, 0.25)));
  assert.deepEqual(D.stand(d, 0.9).objekte[0].lage, [3, 0, 0]); // nach dem letzten Keyframe bleibt der Wert
  assert.deepEqual(D.zeiten(d), [0, 0.5]);
  wirft(() => D.setzeBei(d, O, 0.5, 'lage', [5000, 0, 0]));
  wirft(() => D.setzeBei(d, O, 0.5, 'metall', 2));
  wirft(() => D.keySetzen(d, O, 1.2));
  // Felder ohne Keyframe (Name) ändern weiter den Grundwert
  assert.equal(D.setzeBei(d, O, 0.5, 'name', 'Kiste').objekte[0].name, 'Kiste');
});

test('11.4 Kurven: weich, gleichmässig, anfahren, abbremsen, halten', () => {
  assert.deepEqual(Object.keys(D.KURVEN), ['soft', 'linear', 'ein', 'aus', 'hold']);
  let d = D.setzeBei(D.keySetzen(D.neu(), O, 0), O, 1, 'lage', [8, 0, 0]);
  const x = (e, u) => D.stand(D.keyKurve(d, O, 0, e), u).objekte[0].lage[0];
  assert.equal(x('linear', 0.25), 2);
  assert.equal(x('soft', 0.25), 1.25);
  assert.equal(x('ein', 0.5), 2);
  assert.equal(x('aus', 0.5), 6);
  assert.equal(x('hold', 0.99), 0);
  assert.equal(x('hold', 1), 8);
  wirft(() => D.keyKurve(d, O, 0, 'wild'));
  wirft(() => D.keyKurve(d, O, 0.5, 'linear'));
});

test('11.4 Keyframe verschieben und löschen: der letzte hinterlässt seine Werte', () => {
  let d = D.setzeBei(D.keySetzen(D.neu(), O, 0), O, 0.5, 'lage', [3, 0, 0]);
  d = D.keyZeit(d, O, 0.5, 0.75);
  assert.deepEqual(d.objekte[0].keys.map((k) => k.u), [0, 0.75]);
  wirft(() => D.keyZeit(d, O, 0.75, 0));
  d = D.keyZeit(d, O, 0, 1);
  assert.deepEqual(d.objekte[0].keys.map((k) => k.w.lage[0]), [3, 0]); // neu sortiert
  d = D.keyEntfernen(d, O, 1);
  assert.equal(d.objekte[0].keys.length, 1);
  wirft(() => D.keyEntfernen(d, O, 0.2));
  d = D.keyEntfernen(d, O, 0.75);
  assert.equal(d.objekte[0].keys, undefined);
  assert.deepEqual(d.objekte[0].lage, [3, 0, 0]);
  // Alle löschen: bleibt, wie es an der Stelle aussieht
  let e = D.setzeBei(D.keySetzen(D.neu(), O, 0), O, 1, 'lage', [4, 0, 0]);
  e = D.keysLoeschen(D.keyKurve(e, O, 0, 'linear'), O, 0.5);
  assert.deepEqual([e.objekte[0].keys, e.objekte[0].lage], [undefined, [2, 0, 0]]);
  assert.equal(D.keysLoeschen(e, O, 0.5), e);
});

test('11.4 Grenze 40 Keyframes, doppeln nimmt Keyframes mit, Vorgabe löst Material aus den Keyframes', () => {
  let d = D.neu();
  for (let i = 0; i < D.GRENZEN.keys; i++) d = D.keySetzen(d, O, i / 40);
  assert.throws(() => D.keySetzen(d, O, 0.99), /höchstens 40 Keyframes/);
  let e = D.setzeBei(D.keySetzen(D.neu(), O, 0), O, 1, 'metall', 1);
  const r = D.doppeln(e, 1);
  assert.equal(r.d.objekte[1].keys.length, 2);
  e = D.vorgabe(e, 1, 'gold');
  assert.deepEqual(Object.keys(e.objekte[0].keys[0].w).sort(), ['drehung', 'groesse', 'lage']);
  assert.equal(D.stand(e, 0.5).objekte[0].material.vorgabe, 'gold');
  // Die Leuchtfarbe folgt der Farbe, solange sie nicht eigens gesetzt ist
  let f = D.setzeBei(D.keySetzen(D.neu(), O, 0), O, 1, 'farbe', '#00ff00');
  assert.equal(D.material(D.stand(f, 1).objekte[0]).leuchtfarbe, '#00ff00');
});

test('11.4 Kamerafahrt: Bogen läuft ohne Knick durch die Punkte, Gerade verbindet sie', () => {
  let d = D.keySetzen(D.neu(), K, 0);
  d = D.setzeBei(d, K, 0.5, 'lage', [0, 3, 9]);
  d = D.setzeBei(d, K, 1, 'lage', [-4, 3, 7]);
  d = D.setzeBei(d, K, 1, 'brennweite', 70);
  for (const k of d.kamera.keys) d = D.keyKurve(d, K, k.u, 'linear');
  assert.equal(D.bahn(d), 'bogen');
  const bogen = D.stand(d, 0.25).kamera;
  assert.deepEqual(bogen.lage, [2.25, 3, 8.125]);
  assert.equal(bogen.keys, undefined);
  assert.deepEqual(D.stand(d, 0.5).kamera.lage, [0, 3, 9]); // durch den Punkt
  assert.equal(D.stand(d, 0.75).kamera.brennweite, 52.5);
  const g = D.setzeBahn(d, 'gerade');
  assert.equal(g.kamera.bahn, 'gerade');
  assert.deepEqual(D.stand(g, 0.25).kamera.lage, [2, 3, 8]);
  assert.equal(D.stand(g, 0.25).kamera.bahn, undefined);
  assert.equal(D.setzeBahn(g, 'bogen').kamera.bahn, undefined);
  wirft(() => D.setzeBahn(d, 'kreis'));
  wirft(() => D.setzeBei(d, K, 0.5, 'lage', [0, 0, 0])); // Standort auf dem Blickziel
  const p = D.pfad(d, K, 4);
  assert.equal(p.length, 5);
  assert.deepEqual([p[0], p[2], p[4]], [[4, 3, 7], [0, 3, 9], [-4, 3, 7]]);
  assert.ok(D.pruefe(D.stand(d, 0.33)));
});

test('11.4 Licht: Stärke, Farbe und Lage mit Keyframes; Schatten bleibt Grundwert', () => {
  let d = D.keySetzen(D.neu(), L, 0);
  assert.deepEqual(Object.keys(d.lichter[0].keys[0].w).sort(), ['farbe', 'lage', 'staerke', 'ziel']);
  d = D.setzeBei(d, L, 1, 'staerke', 0);
  d = D.keyKurve(d, L, 0, 'linear');
  assert.equal(D.stand(d, 0.5).lichter[0].staerke, 1.5);
  d = D.setzeBei(d, L, 0.5, 'schatten', true);
  assert.equal(d.lichter[0].schatten, true);
  assert.equal(d.lichter[0].keys.length, 2);
  wirft(() => D.setzeBei(d, L, 1, 'winkel', 20)); // Richtungslicht hat keinen Kegel
  wirft(() => D.keySetzen(d, { typ: 'licht', nr: 4 }, 0));
  assert.equal(D.entferneLicht(d, 0).lichter.length, 0);
});

test('11.4 Modell-Animation: clip, tempo, schleife nur am Modell', () => {
  const r = D.hinzuDatei(D.neu(), 'modell', { datei: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.glb', quelle: 'figur.glb' });
  let d = D.setze(r.d, r.id, 'clip', 2);
  d = D.setze(d, r.id, 'tempo', 2);
  d = D.setze(d, r.id, 'schleife', false);
  const o = d.objekte[1];
  assert.deepEqual([o.clip, o.tempo, o.schleife], [2, 2, false]);
  assert.equal(D.stand(D.keySetzen(d, { typ: 'objekt', id: r.id }, 0), 0.5).objekte[1].clip, 2);
  d = D.setze(D.setze(D.setze(d, r.id, 'clip', null), r.id, 'tempo', 1), r.id, 'schleife', true);
  assert.deepEqual(['clip', 'tempo', 'schleife'].filter((f) => f in d.objekte[1]), []);
  wirft(() => D.setze(d, r.id, 'clip', -1));
  wirft(() => D.setze(d, r.id, 'clip', 1.5));
  wirft(() => D.setze(d, r.id, 'tempo', 9));
  wirft(() => D.setze(d, r.id, 'schleife', 'ja'));
  wirft(() => D.setze(d, 1, 'clip', 0)); // Würfel
});

test('11.4 pruefe weist kaputte Keyframes ab', () => {
  const gut = D.setzeBei(D.keySetzen(D.neu(), O, 0), O, 1, 'lage', [1, 0, 0]);
  const mit = (fn) => { const d = JSON.parse(JSON.stringify(gut)); fn(d.objekte[0].keys, d); return D.pruefe(d); };
  assert.equal(mit(() => {}), true);
  assert.equal(mit((k) => { k[1].u = 0; }), false);          // gleiche Stelle
  assert.equal(mit((k) => { k.reverse(); }), false);          // falsche Reihenfolge
  assert.equal(mit((k) => { k[0].e = 'x'; }), false);
  assert.equal(mit((k) => { k[0].w = {}; }), false);
  assert.equal(mit((k) => { k[0].w.fremd = 1; }), false);
  assert.equal(mit((k) => { k[0].w.lage = [1, 2]; }), false);
  assert.equal(mit((k) => { k[0].w.farbe = 'rot'; }), false);
  assert.equal(mit((k) => { k[0].u = 1.5; }), false);
  assert.equal(mit((k, d) => { d.objekte[0].keys = []; }), false);
  assert.equal(mit((k, d) => { d.kamera.keys = [{ u: 0, e: 'soft', w: { winkel: 20 } }]; }), false);
  assert.equal(mit((k, d) => { d.kamera.bahn = 'bogen'; }), false);
  assert.equal(mit((k, d) => { d.objekte[0].clip = 0; }), false); // nur Modelle
});

test('11.4 Einbindung: Zeichner, Bedienfeld, Version und Anleitung', () => {
  const seite = fs.readFileSync(path.join(wurzel, 'drei110-seite.js'), 'utf8');
  for (const teil of ['function zeichne(id, d, zeit = 0', 'THREE.AnimationMixer', 'setTime(', 'function clips(o)', 'w.lichtSig', 'sicht.wege', 'k.name = k.uuid']) assert.ok(seite.includes(teil), teil);
  assert.doesNotMatch(seite, /Clock|performance\.now|Date\.now/); // keine laufende Uhr
  const szene = require('../testhilfe/seite.cjs')('szene'); // Seite samt Gestaltung (seit 13.2 in Ressourcen/szene.css)
  for (const teil of ['zeit110=time??0', 'const u110=', 'auge110', 'function refresh110()', 'function kf110(o)', 'function clip110(o)', 'function sync110()', 'D110.stand(o.d,u110(o,zeit110))', 'D110.setzeBei(', 'D110.keySetzen(', 'D110.keyEntfernen(', 'D110.keysLoeschen(', 'D110.keyKurve(', 'D110.keyZeit(', 'D110.setzeBahn(', 'D110.zeiten(o.d)', 'class=kf110 data-z=objekt', 'class=kf110 data-z=kamera', 'class=kf110 data-z=licht', 'id=dClipBox110', 'id=dClip110', 'id=dTempo110', 'id=dSchleife110', '.dia.drei']) assert.ok(szene.includes(teil), teil);
  assert.doesNotMatch(szene, /mod110\.zeichne\(o\.id,o\.d\)/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /KODINI ANIMATION STUDIO · ETAPPE 11\.4 · KEYFRAMES UND KAMERAFAHRTEN IN 3D/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Keyframes und Kamerafahrten \(11\.4\)/);
});
