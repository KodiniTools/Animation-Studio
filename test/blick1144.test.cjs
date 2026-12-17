'use strict';
// Etappe 11.4.4 · Der KI-Regisseur betrachtet die Szene, die jetzt auf der Bühne liegt:
// 3D-Inhalt wird beschrieben, Bibliotheksbilder sind von Bildern auf der Bühne getrennt, eine leere Bühne ist als leer gekennzeichnet.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const K = require('../ki82.js');
const D = require('../drei110.js');
const wurzel = path.join(__dirname, '..');
const BILDER = [{ name: 'Kodini Logo', breite: 2048, hoehe: 2048 }, { name: 'Lichtwellen', breite: 1920, hoehe: 1080 }, { name: 'Sternenstaub', breite: 1920, hoehe: 1080 }];
const leer = () => ({ items: [], seconds: 8, id: 0, bg: { mode: 'flat', one: '#09192a', two: '#164d6a', pic: 0 } });
const ebene = (x) => ({ id: 1, x: 960, y: 540, r: 0, opacity: 100, fx: {}, ...x });

test('11.4.4 Leere Bühne: als leer gekennzeichnet, Bibliotheksbilder gehören nicht zur Szene', () => {
  const b = K.beschreibe(leer(), { bilder: BILDER });
  assert.equal(b.leer, true);
  assert.deepEqual(b.ebenen, []);
  assert.deepEqual(b.bilder.map((x) => x.aufBuehne), [false, false, false]);
  const bestand = K.bestand(b);
  assert.equal(bestand.leer, true);
  assert.deepEqual(bestand.texte, []);
  const t = K.nachrichtRegie({ aufgabe: 'ideen', stufe: 'co', anweisung: '', szene: b, verlauf: [{ rolle: 'ki', text: 'Frühere Idee zum Kodini Logo' }] });
  assert.match(t, /Stand der Bühne jetzt \(massgeblich/);
  assert.ok(t.indexOf('Frühere Idee') < t.indexOf('Stand der Bühne jetzt'), 'der Stand der Bühne steht nach dem Gespräch');
  assert.match(t, /"leer":true/);
});

test('11.4.4 Bilder: aufBuehne nennt Bildebenen und das Hintergrundbild', () => {
  const s = leer();
  s.items.push(ebene({ id: 1, i: 1, w: 400 }), ebene({ id: 2, text: 'Hallo', size: 80, color: '#ffffff', font: 0 }));
  let b = K.beschreibe(s, { bilder: BILDER });
  assert.equal(b.leer, undefined);
  assert.deepEqual(b.bilder.map((x) => x.aufBuehne), [false, true, false]);
  s.bg = { mode: 'pic', one: '#000000', two: '#000000', pic: 2 };
  b = K.beschreibe(s, { bilder: BILDER });
  assert.deepEqual(b.bilder.map((x) => x.aufBuehne), [false, true, true]);
  assert.deepEqual(Object.keys(b.bilder[0]), ['name', 'breite', 'hoehe', 'aufBuehne']);
});

test('11.4.4 3D-Ebene: Claude sieht, was in ihr steht, und 3D-Texte nennen das Thema', () => {
  let d = D.neu();
  const r = D.hinzuDatei(d, 'text', { datei: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.ttf', quelle: 'Testschrift', text: 'VELO MEIER' });
  d = D.setzeBuchstaben(D.vorgabe(r.d, r.id, 'gold'), r.id, 'effekt', 'schreib');
  d = D.keySetzen(d, { typ: 'objekt', id: r.id }, 0);
  const s = leer();
  s.items.push(ebene({ id: 7, d }));
  const b = K.beschreibe(s, { bilder: BILDER });
  assert.equal(b.leer, undefined, 'eine Bühne mit 3D-Ebene ist nicht leer');
  const e = b.ebenen[0];
  assert.equal(e.art, 'drei');
  assert.equal(e.objekte, 2);
  assert.deepEqual(e.inhalt.map((w) => w.art), ['Würfel', '3D-Text']);
  assert.deepEqual(e.inhalt[1], { art: '3D-Text', name: e.inhalt[1].name, text: 'VELO MEIER', farbe: e.inhalt[1].farbe, material: 'gold', bewegt: true, buchstaben: 'schreib' });
  assert.match(e.hinweis, /nicht änderbar/);
  assert.deepEqual(K.bestand(b).texte, ['VELO MEIER']);
  // viele Objekte: höchstens 30 in der Beschreibung, Zahl bleibt richtig
  let viele = D.neu();
  for (let i = 0; i < 40; i++) viele = D.hinzu(viele, 'kugel').d;
  const s2 = leer();
  s2.items.push(ebene({ id: 1, d: viele }));
  const e2 = K.beschreibe(s2).ebenen[0];
  assert.equal(e2.objekte, 41);
  assert.equal(e2.inhalt.length, 30);
  // beschädigte 3D-Daten werfen nicht
  const s3 = leer();
  s3.items.push(ebene({ id: 1, d: { objekte: [null, 5, { art: 'gibtsnicht' }] } }));
  assert.deepEqual(K.beschreibe(s3).ebenen[0].inhalt, [{ art: '3D-Objekt', name: '' }]);
  // die Anfrage bleibt gültig
  assert.ok(K.pruefeRegieAnfrage({ aufgabe: 'ideen', stufe: 'co', anweisung: '', szene: b, verlauf: [] }));
});

test('11.4.4 Vorgaben und Einbindung: aktuelle Szene ist massgeblich, Anzeige im Bedienfeld', () => {
  for (const text of [K.systemText(), K.systemRegie()]) {
    assert.match(text, /Massgeblich ist allein die Szene in dieser Nachricht/);
    assert.match(text, /aufBuehne false liegen nur in der Medienbibliothek/);
    assert.match(text, /leer true .* ist die Bühne neu und leer/);
    assert.match(text, /Ebenen der Art drei sind 3D-Ebenen\. Unter inhalt/);
    assert.doesNotMatch(text, /ß/);
  }
  const szene = require('../testhilfe/seite.cjs')('szene');
  for (const teil of ['id=kiBlick1144', 'Claude betrachtet: «', 'Bühne leer, bereit für eine eigene Idee']) assert.ok(szene.includes(teil), teil);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /KODINI ANIMATION STUDIO · ETAPPE 11\.4\.4 · REGISSEUR BETRACHTET DIE GEÖFFNETE SZENE/);
});
