'use strict';
// Etappe 11.4.2 · Buchstaben-Animation für 3D-Text: Regeln in drei110.js und die Einbindung in Zeichner und Szeneneditor.
// Die Tests brauchen kein Three.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const D = require('../drei110.js');
const wurzel = path.join(__dirname, '..');
const wirft = (fn) => assert.throws(fn, D.DreiFehler);
const mitText = (text = 'KODINI') => {
  const r = D.hinzuDatei(D.neu(), 'text', { datei: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.ttf', quelle: 'Testschrift', text });
  return { d: r.d, id: r.id, o: () => r.d.objekte.find((x) => x.id === r.id) };
};
const obj = (d, id) => d.objekte.find((x) => x.id === id);

test('11.4.2 Daten: Feld buchstaben ist optional, dünn besetzt und nur am 3D-Text erlaubt', () => {
  const { d, id } = mitText();
  assert.equal(obj(d, id).buchstaben, undefined);
  assert.deepEqual(D.buchstaben(obj(d, id)), D.BUCHSTABEN_VORGABE);
  assert.equal(D.buchstabenAn(obj(d, id)), false);
  const vorher = JSON.stringify(d);
  let e = D.setzeBuchstaben(d, id, 'effekt', 'schreib');
  assert.equal(JSON.stringify(d), vorher, 'die Eingabe bleibt unverändert');
  assert.deepEqual(obj(e, id).buchstaben, { effekt: 'schreib' });
  assert.equal(D.buchstabenAn(obj(e, id)), true);
  e = D.setzeBuchstaben(e, id, 'versatz', 0.1234);
  assert.equal(obj(e, id).buchstaben.versatz, 0.123);
  e = D.setzeBuchstaben(e, id, 'versatz', 0.06);
  assert.deepEqual(obj(e, id).buchstaben, { effekt: 'schreib' }, 'Vorgabewerte werden nicht gespeichert');
  e = D.setzeBuchstaben(e, id, 'effekt', 'ohne');
  assert.equal(obj(e, id).buchstaben, undefined, 'ohne Effekt verschwindet das Feld');
  assert.equal(JSON.stringify(e), vorher);
  for (const [feld, wert] of [['effekt', 'gibtsnicht'], ['effekt', 'constructor'], ['folge', 'quer'], ['versatz', 3], ['versatz', -1], ['dauer', 0], ['dauer', '1'], ['beginn', 61], ['hoehe', 101], ['tempo', 0], ['tempo', NaN], ['gibtsnicht', 1], ['__proto__', 1]]) wirft(() => D.setzeBuchstaben(d, id, feld, wert));
  wirft(() => D.setzeBuchstaben(d, 1, 'effekt', 'schreib')); // der Würfel ist kein Text
  const falsch = JSON.parse(JSON.stringify(D.setzeBuchstaben(d, id, 'effekt', 'welle')));
  assert.ok(D.pruefe(falsch));
  obj(falsch, id).buchstaben.fremd = 1;
  assert.equal(D.pruefe(falsch), false);
  const wuerfel = JSON.parse(vorher);
  wuerfel.objekte[0].buchstaben = { effekt: 'schreib' };
  assert.equal(D.pruefe(wuerfel), false);
});

test('11.4.2 Reihenfolge und Zeit: Schreibmaschine setzt Zeichen für Zeichen', () => {
  const { d, id } = mitText('KODINI');
  let e = D.setzeBuchstaben(d, id, 'effekt', 'schreib');
  const sichtbar = (dd, t) => D.buchstabenBei(obj(dd, id), t).map((s) => s.a).join('');
  assert.equal(sichtbar(e, 0), '100000');
  assert.equal(sichtbar(e, 0.13), '111000');
  assert.equal(sichtbar(e, 0.31), '111111');
  assert.equal(D.buchstabenDauer(obj(e, id)), 0.3);
  assert.equal(sichtbar(D.setzeBuchstaben(e, id, 'folge', 'rueck'), 0.07), '000011');
  assert.equal(sichtbar(D.setzeBuchstaben(e, id, 'folge', 'mitte'), 0.04), '001100');
  const zufall = D.setzeBuchstaben(e, id, 'folge', 'zufall');
  assert.equal(sichtbar(zufall, 0.13).replace(/0/g, '').length, 3);
  assert.equal(sichtbar(zufall, 0.13), sichtbar(zufall, 0.13), 'zufällig heisst: gemischt, aber jedes Mal gleich');
  e = D.setzeBuchstaben(e, id, 'beginn', 2);
  assert.equal(sichtbar(e, 1.9), '000000');
  assert.equal(sichtbar(e, 2), '100000');
  assert.equal(D.buchstabenDauer(obj(e, id)), 2.3);
  // Leerzeichen zählen als Schritt, Zeilenwechsel nicht
  assert.equal(D.zeichenZahl('AB CD\nEF'), 7);
  assert.equal(D.buchstabenBei(obj(D.setze(e, id, 'text', 'AB CD\nEF'), id), 0).length, 7);
  assert.equal(D.buchstabenBei(obj(e, id), 0, 3).length, 3, 'die Zahl der Zeichen kann der Zeichner vorgeben');
});

test('11.4.2 Effekte: jeder beginnt verändert und endet im fertigen Text', () => {
  const { d, id } = mitText('AB');
  const fertig = { a: 1, dx: 0, dy: 0, dz: 0, s: 1, rx: 0, ry: 0, rz: 0 };
  assert.deepEqual(Object.keys(D.BUCHSTABEN), ['ohne', 'schreib', 'blenden', 'steigen', 'fallen', 'zoom', 'drehen', 'welle', 'kippen', 'wirbel', 'anflug']);
  assert.deepEqual(Object.keys(D.FOLGEN), ['vor', 'rueck', 'mitte', 'zufall']);
  for (const effekt of Object.keys(D.BUCHSTABEN)) {
    if (effekt === 'ohne') { assert.deepEqual(D.buchstabenBei(obj(d, id), 0), [fertig, fertig]); continue; }
    const o = obj(D.setzeBuchstaben(d, id, 'effekt', effekt), id);
    if (effekt === 'welle') {
      const a = D.buchstabenBei(o, 0.3), b = D.buchstabenBei(o, 0.6);
      assert.notEqual(a[0].dy, b[0].dy);
      assert.notEqual(a[0].dy, a[1].dy, 'die Buchstaben laufen versetzt');
      assert.ok(Math.abs(a[0].dy) <= 0.3 + 1e-9, 'Höhe 30 % der Schrifthöhe');
      assert.equal(D.buchstabenDauer(o), 0);
      continue;
    }
    const start = D.buchstabenBei(o, 0.01), ende = D.buchstabenBei(o, D.buchstabenDauer(o));
    assert.notDeepEqual(start[1], fertig, effekt + ' beginnt verändert');
    for (const s of ende) for (const k of Object.keys(fertig)) assert.ok(Math.abs(s[k] - fertig[k]) < 1e-9, effekt + ' endet fertig: ' + k);
    for (const s of D.buchstabenBei(o, 0.2)) for (const k of Object.keys(fertig)) assert.ok(Number.isFinite(s[k]));
  }
  const st = D.buchstabenBei(obj(D.setzeBuchstaben(d, id, 'effekt', 'steigen'), id), 0.05)[0], fa = D.buchstabenBei(obj(D.setzeBuchstaben(d, id, 'effekt', 'fallen'), id), 0.05)[0];
  assert.ok(st.dy < 0 && fa.dy > 0, 'Aufsteigen kommt von unten, Fallen von oben (y zeigt nach oben)');
  assert.ok(D.buchstabenBei(obj(D.setzeBuchstaben(d, id, 'effekt', 'anflug'), id), 0.05)[0].dz > 0, 'Anflug kommt von vorn');
});

test('11.4.2 Zusammenspiel: Keyframes, Verdoppeln und Material lassen die Buchstaben stehen', () => {
  const { d, id } = mitText();
  let e = D.setzeBuchstaben(D.setzeBuchstaben(d, id, 'effekt', 'drehen'), id, 'dauer', 1);
  const ziel = { typ: 'objekt', id };
  e = D.setzeBei(D.keySetzen(e, ziel, 0), ziel, 1, 'lage', [2, 0, 0]);
  assert.ok(D.pruefe(e));
  assert.deepEqual(obj(D.stand(e, 0.5), id).buchstaben, { effekt: 'drehen', dauer: 1 });
  assert.deepEqual(obj(D.vorgabe(e, id, 'gold'), id).buchstaben, { effekt: 'drehen', dauer: 1 });
  const zwei = D.doppeln(e, id);
  assert.deepEqual(obj(zwei.d, zwei.id).buchstaben, { effekt: 'drehen', dauer: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(e)), e, 'speicherbar als JSON');
});

test('11.4.3 Verschwinden: endet mit der Ebene, je Buchstabe, mit eigener Reihenfolge', () => {
  const { d, id } = mitText('KODINI');
  assert.deepEqual(Object.keys(D.ABGAENGE), ['ohne', 'schreib', 'blenden', 'sinken', 'steigen', 'zoom', 'drehen', 'kippen', 'wirbel', 'anflug']);
  const fertig = { a: 1, dx: 0, dy: 0, dz: 0, s: 1, rx: 0, ry: 0, rz: 0 };
  let e = D.setzeBuchstaben(d, id, 'ab', 'schreib');
  assert.deepEqual(obj(e, id).buchstaben, { ab: 'schreib' });
  assert.equal(D.buchstabenAn(obj(e, id)), true, 'auch nur mit Verschwinden wird der Text je Buchstabe gezeichnet');
  const sichtbar = (dd, t, laenge) => D.buchstabenBei(obj(dd, id), t, undefined, laenge).map((s) => (s.a > 0 ? 1 : 0)).join('');
  assert.equal(D.abgangDauer(obj(e, id)), 0.36);
  assert.equal(sichtbar(e, 7.6, 8), '111111');
  assert.equal(sichtbar(e, 7.65, 8), '011111');
  assert.equal(sichtbar(e, 7.8, 8), '000111');
  assert.equal(sichtbar(e, 8, 8), '000000', 'am Ende der Ebene ist der Text weg');
  assert.equal(sichtbar(e, 7.99, undefined), '111111', 'ohne Dauer der Ebene gibt es kein Verschwinden');
  assert.equal(sichtbar(D.setzeBuchstaben(e, id, 'abFolge', 'rueck'), 7.65, 8), '111110');
  assert.equal(sichtbar(e, 3.8, 4), '000111', 'kürzere Ebene: das Verschwinden rückt mit');
  for (const ab of Object.keys(D.ABGAENGE)) {
    if (ab === 'ohne') continue;
    const o = obj(D.setzeBuchstaben(d, id, 'ab', ab), id), weg = D.abgangDauer(o);
    assert.ok(weg > 0);
    for (const s of D.buchstabenBei(o, 8 - weg - 0.01, undefined, 8)) assert.deepEqual(s, fertig, ab + ': vorher steht der Text');
    const mitte = D.buchstabenBei(o, 8 - weg + 0.3, undefined, 8)[0];
    assert.notDeepEqual(mitte, fertig, ab + ' verändert den ersten Buchstaben');
    for (const s of D.buchstabenBei(o, 8, undefined, 8)) assert.ok(s.a < 1e-9 || s.s < 1e-9, ab + ': am Ende unsichtbar');
    for (const s of D.buchstabenBei(o, 8 - weg / 2, undefined, 8)) for (const k of Object.keys(fertig)) assert.ok(Number.isFinite(s[k]));
  }
  const o1 = obj(D.setzeBuchstaben(d, id, 'ab', 'sinken'), id), o2 = obj(D.setzeBuchstaben(d, id, 'ab', 'steigen'), id), o3 = obj(D.setzeBuchstaben(d, id, 'ab', 'anflug'), id);
  assert.ok(D.buchstabenBei(o1, 7.6, undefined, 8)[0].dy < 0 && D.buchstabenBei(o2, 7.6, undefined, 8)[0].dy > 0 && D.buchstabenBei(o3, 7.6, undefined, 8)[0].dz > 0);
  // Erscheinen und Verschwinden zusammen, auch mit Welle
  e = D.setzeBuchstaben(D.setzeBuchstaben(d, id, 'effekt', 'schreib'), id, 'ab', 'blenden');
  assert.equal(sichtbar(e, 0, 8), '100000');
  assert.equal(sichtbar(e, 4, 8), '111111');
  assert.ok(D.buchstabenBei(obj(e, id), 7.7, undefined, 8)[0].a < 1);
  const welle = obj(D.setzeBuchstaben(D.setzeBuchstaben(d, id, 'effekt', 'welle'), id, 'ab', 'blenden'), id);
  assert.notEqual(D.buchstabenBei(welle, 7.7, undefined, 8)[0].dy, 0);
  assert.ok(D.buchstabenBei(welle, 7.7, undefined, 8)[0].a < 1);
  for (const [feld, wert] of [['ab', 'welle'], ['ab', 'toString'], ['abFolge', 'x'], ['abVersatz', 2.1], ['abDauer', 0]]) wirft(() => D.setzeBuchstaben(d, id, feld, wert));
  assert.equal(obj(D.setzeBuchstaben(e, id, 'ab', 'ohne'), id).buchstaben.ab, undefined);
  const szene = require('../testhilfe/seite.cjs')('szene');
  for (const teil of ["wahl('ab',D110.ABGAENGE,'Verschwinden')", 'abFolge', 'abVersatz', 'abDauer', 'end53(o)-start53(o)']) assert.ok(szene.includes(teil), teil);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /KODINI ANIMATION STUDIO · ETAPPE 11\.4\.3 · BUCHSTABENWEISES VERSCHWINDEN/);
});

test('11.4.2 Einbindung: Zeichner, Bedienfelder, Version und Anleitung', () => {
  const seite = fs.readFileSync(path.join(wurzel, 'drei110-seite.js'), 'utf8');
  for (const teil of ['D.buchstabenAn(o)', 'D.buchstabenBei(o, zeit, n.userData.anzahl, laenge)', 'function buchstabiere', "'b|'", 'ruhe']) assert.ok(seite.includes(teil), teil);
  assert.doesNotMatch(seite, /https?:\/\//);
  const szene = require('../testhilfe/seite.cjs')('szene');
  for (const teil of ['function buchst110', 'function bindeBuchst110', 'D110.setzeBuchstaben', 'id=\'fxBuch110\'', 'ruhe110', 'data-b=']) assert.ok(szene.includes(teil), teil);
  assert.ok(fs.readFileSync(path.join(wurzel, 'schrift110.js'), 'utf8').includes('zeichen: zeichenListe, anzahl'));
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /KODINI ANIMATION STUDIO · ETAPPE 11\.4\.2 · BUCHSTABEN-ANIMATION FÜR 3D-TEXT/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Buchstaben-Animation für 3D-Text \(11\.4\.2\)/);
});
