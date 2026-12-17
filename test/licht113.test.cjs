'use strict';
// Etappe 11.3 · Licht und Schatten: Regeln in drei110.js (Lichtarten, Schatten je Licht und Objekt, Schattenfänger)
// und die Einbindung in Zeichner und Szeneneditor. Die Tests brauchen kein Three.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const D = require('../drei110.js');
const wurzel = path.join(__dirname, '..');
const wirft = (fn) => assert.throws(fn, D.DreiFehler);

test('11.3 Lichtarten: vier Arten, jede mit ihren Feldern und Vorgaben', () => {
  assert.deepEqual(Object.keys(D.LICHTARTEN), ['richtung', 'punkt', 'spot', 'grund']);
  let d = D.neu();
  for (const art of ['punkt', 'spot', 'grund']) { const r = D.hinzuLicht(d, art); d = r.d; assert.equal(d.lichter[r.nr].art, art); }
  assert.equal(d.lichter.length, 4);
  assert.ok(D.pruefe(d));
  assert.deepEqual(D.licht(d.lichter[0]), { ziel: [0, 0, 0], schatten: false, ...d.lichter[0] });
  assert.equal(D.licht(d.lichter[1]).reichweite, 0);
  assert.deepEqual([D.licht(d.lichter[2]).winkel, D.licht(d.lichter[2]).rand], [30, 0.3]);
  assert.deepEqual(Object.keys(d.lichter[3]).sort(), ['art', 'farbe', 'staerke']);
  wirft(() => D.hinzuLicht(d, 'laser'));
});

test('11.3 Lichter aus 11.0 bleiben gültig und unverändert', () => {
  const alt = D.neu();
  assert.deepEqual(Object.keys(alt.lichter[0]).sort(), ['art', 'farbe', 'lage', 'staerke']);
  assert.equal(alt.schatten, undefined);
  assert.deepEqual(D.schatten(alt), { weich: 2, staerke: 1 });
  assert.ok(D.pruefe(JSON.parse(JSON.stringify(alt))));
});

test('11.3 setzeLicht: nur Felder der Art, Grenzen, Lage und Ziel verschieden', () => {
  let d = D.hinzuLicht(D.hinzuLicht(D.hinzuLicht(D.neu(), 'punkt').d, 'spot').d, 'grund').d;
  d = D.setzeLicht(d, 0, 'ziel', [1, 0, 0]);
  d = D.setzeLicht(d, 2, 'winkel', 12);
  d = D.setzeLicht(d, 2, 'rand', 1);
  d = D.setzeLicht(d, 1, 'reichweite', 7.5);
  assert.deepEqual([d.lichter[0].ziel, d.lichter[2].winkel, d.lichter[2].rand, d.lichter[1].reichweite], [[1, 0, 0], 12, 1, 7.5]);
  wirft(() => D.setzeLicht(d, 1, 'ziel', [1, 1, 1]));      // Punktlicht hat kein Ziel
  wirft(() => D.setzeLicht(d, 0, 'winkel', 20));           // Richtungslicht hat keinen Kegel
  wirft(() => D.setzeLicht(d, 3, 'lage', [1, 1, 1]));      // Grundlicht hat keinen Ort
  wirft(() => D.setzeLicht(d, 3, 'schatten', true));
  wirft(() => D.setzeLicht(d, 2, 'winkel', 0));
  wirft(() => D.setzeLicht(d, 2, 'winkel', 90));
  wirft(() => D.setzeLicht(d, 2, 'rand', 1.2));
  wirft(() => D.setzeLicht(d, 1, 'reichweite', -1));
  wirft(() => D.setzeLicht(d, 2, 'ziel', d.lichter[2].lage)); // Ziel auf dem Ort
  wirft(() => D.setzeLicht(d, 0, 'lage', [1, 0, 0]));         // Ort auf dem Ziel
  wirft(() => D.setzeLicht(D.neu(), 0, 'lage', [0, 0, 0]));   // 11.0-Licht ohne Ziel: Ort im Nullpunkt
  wirft(() => D.setzeLicht(d, 0, 'schatten', 'ja'));
  wirft(() => D.setzeLicht(d, 9, 'staerke', 1));
});

test('11.3 Grenzen: 8 Lichter, höchstens 2 mit Schatten', () => {
  let d = D.neu();
  for (let i = 0; i < 7; i++) d = D.hinzuLicht(d, 'punkt').d;
  assert.equal(d.lichter.length, D.GRENZEN.lichter);
  wirft(() => D.hinzuLicht(d, 'punkt'));
  d = D.setzeLicht(D.setzeLicht(d, 0, 'schatten', true), 3, 'schatten', true);
  assert.throws(() => D.setzeLicht(d, 5, 'schatten', true), /Höchstens 2 Lichter/);
  d = D.setzeLicht(d, 0, 'schatten', false);
  d = D.setzeLicht(d, 5, 'schatten', true);
  assert.equal(d.lichter.filter((l) => l.schatten).length, 2);
  const zuviel = JSON.parse(JSON.stringify(d)); zuviel.lichter[1].schatten = true;
  assert.equal(D.pruefe(zuviel), false);
  d = D.entferneLicht(d, 0);
  assert.equal(d.lichter.length, 7);
  wirft(() => D.entferneLicht(d, 7));
  let leer = D.neu(); leer = D.entferneLicht(leer, 0);
  assert.ok(D.pruefe(leer)); assert.equal(leer.lichter.length, 0);
});

test('11.3 Schatten der Ebene: Weichheit und Stärke', () => {
  let d = D.setzeSchatten(D.neu(), 'weich', 6);
  d = D.setzeSchatten(d, 'staerke', 0.4);
  assert.deepEqual(D.schatten(d), { weich: 6, staerke: 0.4 });
  wirft(() => D.setzeSchatten(d, 'weich', 11));
  wirft(() => D.setzeSchatten(d, 'staerke', 1.5));
  wirft(() => D.setzeSchatten(d, 'farbe', '#000000'));
  const falsch = JSON.parse(JSON.stringify(d)); falsch.schatten.fremd = 1;
  assert.equal(D.pruefe(falsch), false);
});

test('11.3 Schatten je Objekt: Vorgabe wird nicht gespeichert', () => {
  let d = D.neu(); const id = d.objekte[0].id;
  assert.deepEqual(Object.keys(D.SCHATTEN), ['beide', 'wirft', 'faengt', 'aus']);
  for (const art of ['wirft', 'faengt', 'aus']) { d = D.setze(d, id, 'schatten', art); assert.equal(d.objekte[0].schatten, art); }
  d = D.setze(d, id, 'schatten', 'beide');
  assert.equal('schatten' in d.objekte[0], false);
  wirft(() => D.setze(d, id, 'schatten', 'halb'));
  const r = D.doppeln(D.setze(d, id, 'schatten', 'aus'), id);
  assert.equal(r.d.objekte.find((o) => o.id === r.id).schatten, 'aus');
});

test('11.3 Schattenfänger: feste Art, nur Farbe und Deckkraft', () => {
  assert.equal(D.GRUNDFORMEN.includes('faenger'), false);
  const r = D.hinzu(D.neu(), 'faenger'), id = r.id;
  let d = r.d; const f = d.objekte.find((o) => o.id === id);
  assert.deepEqual([f.art, f.lage, f.drehung, f.groesse, f.material], ['faenger', [0, -0.5, 0], [-90, 0, 0], [20, 20, 1], { farbe: '#000000', deckkraft: 0.5 }]);
  d = D.setze(d, id, 'farbe', '#102030');
  d = D.setzeMaterial(d, id, 'deckkraft', 0.8);
  d = D.setze(d, id, 'lage', [0, -1, 0]);
  assert.deepEqual(d.objekte.find((o) => o.id === id).material, { farbe: '#102030', deckkraft: 0.8 });
  wirft(() => D.setzeMaterial(d, id, 'metall', 1));
  wirft(() => D.vorgabe(d, id, 'gold'));
  wirft(() => D.setze(d, id, 'art', 'wuerfel'));
  wirft(() => D.setze(d, d.objekte[0].id, 'art', 'faenger'));
  wirft(() => D.setze(d, id, 'schatten', 'aus'));
  assert.equal(D.doppeln(d, id).d.objekte.filter((o) => o.art === 'faenger').length, 2);
  assert.ok(D.pruefe(JSON.parse(JSON.stringify(d))));
});

test('11.3 Einbindung: Zeichner, Bedienfeld, Version und Anleitung', () => {
  const seite = fs.readFileSync(path.join(wurzel, 'drei110-seite.js'), 'utf8');
  for (const teil of ['shadowMap.enabled = true', 'THREE.PointLight', 'THREE.SpotLight', 'THREE.AmbientLight', 'THREE.ShadowMaterial', 'D.schatten(d)', 'D.licht(roh)', 'castShadow', 'receiveShadow', 'aendereLicht', 'waehleLicht']) assert.ok(seite.includes(teil), teil);
  assert.doesNotMatch(seite, /https?:\/\//);
  const szene = require('../testhilfe/seite.cjs')('szene');
  for (const id of ['dLichtNeu110', 'dLichter110', 'dLicht110', 'dLichtFarbe110', 'dWinkel110', 'dRand110', 'dReich110', 'dLichtSchatten110', 'dLichtWeg110', 'dWeich110', 'dSchStaerke110', 'dSchatten110', 'dFaenger110', 'dOhneSchatten110', 'dKeinLicht110']) assert.ok(szene.includes('id=' + id), id);
  for (const teil of ['wahlLicht110', 'griffLicht110', 'sichtNeu110', 'waehleLicht110', 'aendereLicht110', 'D110.hinzuLicht', 'D110.entferneLicht', 'D110.setzeSchatten', 'value=faenger']) assert.ok(szene.includes(teil), teil);
  assert.doesNotMatch(szene, /lichter\[0\]/); // kein Feld hängt mehr am ersten Licht
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /ETAPPE 11\.3 · LICHT UND SCHATTEN/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Licht und Schatten \(11\.3\)/);
});

test('11.4.1 Lichtstimmung: stellt Grundhelligkeit und Spiegelung zusammen ein', () => {
  assert.deepEqual(Object.keys(D.STIMMUNGEN), ['hell', 'licht', 'dunkel']);
  const d = D.neu();
  assert.equal(D.stimmung(d), 'hell'); // neue Ebenen bleiben wie bisher
  const vorher = JSON.stringify(d);
  const e = D.setzeStimmung(d, 'licht');
  assert.equal(JSON.stringify(d), vorher); // Eingabe bleibt unverändert
  assert.equal(e.umgebung.staerke, 0.3);
  assert.equal(D.spiegelung(e), 0.4);
  assert.equal(D.stimmung(e), 'licht');
  assert.ok(D.pruefe(e));
  assert.equal(D.stimmung(D.setzeSpiegelung(e, 0.5)), ''); // eigene Werte
  assert.equal(D.stimmung(D.setzeStimmung(e, 'dunkel')), 'dunkel');
  wirft(() => D.setzeStimmung(d, 'gibtsnicht'));
  wirft(() => D.setzeStimmung(d, 'constructor'));
  const alt = JSON.parse(JSON.stringify(d)); delete alt.umgebung.spiegelung; // Szene aus 11.0
  assert.equal(D.stimmung(alt), '');
  const szene = require('../testhilfe/seite.cjs')('szene');
  for (const id of ['dStimmung110', 'dZuHell110', 'dMetallLicht110']) assert.ok(szene.includes('id=' + id), id);
  assert.ok(szene.includes('D110.setzeStimmung'));
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /KODINI ANIMATION STUDIO · ETAPPE 11\.4\.1 · LICHT WIRKT SICHTBAR/);
});
