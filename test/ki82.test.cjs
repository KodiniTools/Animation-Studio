'use strict';
// Tests für Etappe 8.2: Regeln des KI-Assistenten (ki82.js), Route /ki/szene und Verlauf (ki.cjs)
// und die Einbindung in szene.html. Start: npm test
// Es wird keine echte Verbindung zur Claude API aufgebaut.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const K = require('../ki82.js');
const E = require('../effekte6.js');
const ki = require('../ki.cjs');

const wurzel = path.join(__dirname, '..');
const KEY = 'sk-test-geheim-82';
const szene = () => ({
  seconds: 8, id: 1, bg: { mode: 'grad', one: '#124766', two: '#020b1b', pic: 0 },
  items: [
    { id: 1, x: 960, y: 540, r: 0, opacity: 100, hidden: false, text: 'KodiniTools', size: 100, color: '#ffffff', font: 0 },
    { id: 2, x: 400, y: 300, r: 0, opacity: 80, hidden: false, i: 0, w: 600, fx: { delay: 1, entry: 'fade', tin: 0.5 }, end53: 6, keys: [{ u: 0, x: 0, y: 0, s: 100, r: 0, a: 0, e: 'soft' }, { u: 0.5, x: 0, y: 0, s: 100, r: 0, a: 100, e: 'linear' }] },
    { id: 3, x: 960, y: 700, r: 0, opacity: 100, hidden: false, p: E.partikelStart('funken', 7) },
  ],
});
const eintrag = (art, ebene, extra = {}) => ({ art, ebene, felder: [], schluessel: [], vorlage: '', ...extra });
const feld = (name, wert) => ({ name, wert: String(wert) });
const wirft = (liste, muster, optionen) => assert.throws(() => K.wendeAn(szene(), liste, optionen), (e) => e instanceof K.KiRegelFehler && muster.test(e.message), String(muster));

test('beschreibe: knappe Szenenbeschreibung ohne Bilddaten, Keyframes in Sekunden', () => {
  const s = szene();
  const b = K.beschreibe(s, { name: (o) => (o.i != null ? 'logo.png' : o.p ? 'Partikel' : o.text), schriften: ['Supreme'], gewaehlt: 2, musik: { name: 'lied.mp3', bpm: 120 }, marker: [0.5, 1, 1.5] });
  assert.equal(b.dauer, 8);
  assert.equal(b.gewaehlt, 2);
  assert.deepEqual(b.ebenen.map((e) => [e.nr, e.art]), [[1, 'text'], [2, 'bild'], [3, 'partikel']]);
  assert.equal(b.ebenen[0].schrift, 'Supreme');
  assert.deepEqual([b.ebenen[1].start, b.ebenen[1].ende, b.ebenen[1].name], [1, 6, 'logo.png']);
  assert.deepEqual(b.ebenen[1].keyframes.map((k) => k.t), [1, 3.5]);
  assert.deepEqual(b.ebenen[1].effekte, { entry: 'fade', tin: 0.5 });
  assert.equal(b.ebenen[2].partikel, 'funken');
  assert.deepEqual(b.marker, [0.5, 1, 1.5]);
  assert.ok(JSON.stringify(b).length < 1500);
  // viele Keyframes werden gekürzt und gezählt
  s.items[0].keys = Array.from({ length: 60 }, (_, i) => ({ u: i / 60, x: 0, y: 0, s: 100, r: 0, a: 100, e: 'linear' }));
  const lang = K.beschreibe(s).ebenen[0];
  assert.equal(lang.keyframes.length, K.GRENZEN.keysJeEbene);
  assert.equal(lang.weitereKeyframes, 60 - K.GRENZEN.keysJeEbene);
});

test('systemText und SCHEMA: fest, vollständig, für die strukturierte Ausgabe geeignet', () => {
  const t = K.systemText();
  assert.equal(t, K.systemText());
  for (const wort of ['aendern', 'effekt', 'schluessel', 'vorlage', 'glow', 'entry', 'Pop-up', 'als Daten']) assert.ok(t.includes(wort), wort);
  assert.ok(!t.includes('ß'));
  assert.ok(t.length < ki.GRENZEN.system * 2);
  // jedes Objekt im Schema: additionalProperties false und alle Felder Pflicht; keine Zahlengrenzen
  (function pruefe(s) {
    if (s.type === 'object') {
      assert.equal(s.additionalProperties, false);
      assert.deepEqual(s.required.slice().sort(), Object.keys(s.properties).sort());
      Object.values(s.properties).forEach(pruefe);
    }
    if (s.type === 'array') pruefe(s.items);
    for (const k of ['minimum', 'maximum', 'minLength', 'maxLength', 'maxItems', 'oneOf']) assert.ok(!(k in s), k);
  })(K.SCHEMA);
  for (const k of K.FX_NAMEN) assert.ok(t.includes('- ' + k + ':'), k);
});

test('nachricht: Verlauf, Szene, Aufgabe und Ebene stehen in einer Nachricht', () => {
  const n = K.nachricht({ art: 'ebene', anweisung: 'grösser', szene: K.beschreibe(szene()), verlauf: [{ rolle: 'du', text: 'Hallo' }, { rolle: 'ki', text: 'Guten Tag' }, { rolle: 'notiz', text: 'Vorschlag übernommen' }], ebene: 1, bild: true });
  for (const wort of ['Nutzer: Hallo', 'Assistent: Guten Tag', 'Studio: Vorschlag übernommen', '"nr":1', 'Vorgegebene Ebene: nr 1', 'Anweisung des Nutzers: grösser', 'Das Bild zeigt']) assert.ok(n.includes(wort), wort);
  assert.ok(K.nachricht({ art: 'analyse', anweisung: '', szene: {}, verlauf: [], ebene: null }).includes('Ändere nichts'));
});

test('pruefeAnfrage: Grenzen und Pflichtangaben', () => {
  const s = K.beschreibe(szene());
  const gut = K.pruefeAnfrage({ art: 'frei', anweisung: ' Text gold ', szene: s, verlauf: Array.from({ length: 30 }, (_, i) => ({ rolle: 'du', text: 'x' + i })) });
  assert.equal(gut.anweisung, 'Text gold');
  assert.equal(gut.verlauf.length, K.GRENZEN.verlauf);
  assert.equal(gut.verlauf.at(-1).text, 'x29');
  assert.equal(K.pruefeAnfrage({ art: 'analyse', szene: s }).anweisung, '');
  for (const falsch of [null, [], { art: 'frei', szene: s }, { art: 'frei', anweisung: 'a' }, { art: 'boese', anweisung: 'a', szene: s }, { art: 'frei', anweisung: 'x'.repeat(K.GRENZEN.anweisung + 1), szene: s },
    { art: 'ebene', anweisung: 'a', szene: s }, { art: 'ebene', anweisung: 'a', szene: s, ebene: 99 }, { art: 'frei', anweisung: 'a', szene: s, ebene: 1.5 }, { art: 'frei', anweisung: 'a', szene: s, verlauf: [{ rolle: 'chef', text: 'x' }] },
    { art: 'frei', anweisung: 'a', szene: s, bild: 'kein base64!' }, { art: 'frei', anweisung: 'a', szene: { ebenen: [], text: 'x'.repeat(K.GRENZEN.szene) } }]) {
    assert.throws(() => K.pruefeAnfrage(falsch), K.KiRegelFehler, JSON.stringify(falsch)?.slice(0, 60));
  }
});

test('leseAntwort: liest die feste Form, lehnt alles andere ab', () => {
  const roh = { antwort: ' Fertig. ', aenderungen: [eintrag('aendern', 1, { felder: [{ name: ' groesse ', wert: 140 }] })] };
  const a = K.leseAntwort('```json\n' + JSON.stringify(roh) + '\n```');
  assert.equal(a.antwort, 'Fertig.');
  assert.deepEqual(a.aenderungen[0].felder, [{ name: 'groesse', wert: '140' }]);
  assert.deepEqual(K.leseAntwort(JSON.stringify({ antwort: 'Nur Text', aenderungen: [] })).aenderungen, []);
  for (const falsch of ['kein json', '[]', '{"antwort":1,"aenderungen":[]}', '{"antwort":"a"}', JSON.stringify({ antwort: 'a', aenderungen: [eintrag('loeschen', 1)] }),
    JSON.stringify({ antwort: 'a', aenderungen: [eintrag('aendern', '1')] }), JSON.stringify({ antwort: 'a', aenderungen: [eintrag('aendern', 1, { felder: [{ name: 'x', wert: {} }] })] }),
    JSON.stringify({ antwort: 'a', aenderungen: [eintrag('schluessel', 1, { schluessel: [{ t: '1', x: 0, y: 0, s: 100, r: 0, a: 100, e: 'soft' }] })] }),
    JSON.stringify({ antwort: 'a', aenderungen: Array.from({ length: K.GRENZEN.aenderungen + 1 }, () => eintrag('aendern', 1)) })]) {
    assert.throws(() => K.leseAntwort(falsch), K.KiRegelFehler, falsch.slice(0, 60));
  }
});

test('wendeAn: Eigenschaften, Zeiten, Effekte, Keyframes und Vorlage auf einer Kopie', () => {
  const alt = szene(), vorher = JSON.stringify(alt);
  const r = K.wendeAn(alt, [
    eintrag('aendern', 1, { felder: [feld('groesse', 140), feld('farbe', '#FFD68D'), feld('text', 'Kodini'), feld('x', '100,5'), feld('drehung', -10), feld('deckkraft', 50), feld('start', 1), feld('ende', 6)] }),
    eintrag('effekt', 1, { felder: [feld('entry', 'fade'), feld('tin', 0.8), feld('glow', 30), feld('glowColor', '#6DDED3'), feld('letters', 'rise')] }),
    eintrag('schluessel', 1, { schluessel: [{ t: 3.5, x: 0, y: 0, s: 100, r: 1080, a: 100, e: 'linear' }, { t: 1, x: -300, y: 0, s: 100, r: 0, a: 0, e: 'soft' }] }),
    eintrag('aendern', 2, { felder: [feld('breite', 900)] }),
    eintrag('vorlage', 3, { vorlage: 'pop-up' }),
  ], { name: (o) => (o.i != null ? 'logo.png' : o.p ? 'Funken' : o.text) });
  assert.equal(JSON.stringify(alt), vorher, 'Ausgangsszene bleibt unverändert');
  const [t, b, p] = r.szene.items;
  assert.deepEqual([t.size, t.color, t.text, t.x, t.r, t.opacity, t.end53], [140, '#ffd68d', 'Kodini', 100.5, -10, 50, 6]);
  assert.deepEqual(t.fx, { delay: 1, legacy: false, entry: 'fade', tin: 0.8, glow: 30, glowColor: '#6dded3', letters: 'rise' });
  assert.deepEqual(t.keys.map((k) => [k.u, k.x, k.r]), [[0, -300, 0], [0.5, 0, 1080]]);
  assert.equal(b.w, 900);
  assert.deepEqual(b.keys.length, 2, 'unberührte Keyframes bleiben');
  assert.equal(p.fx.entry, 'small');
  assert.deepEqual(r.ebenen, [1, 2, 3]);
  assert.equal(r.zeilen.length, 5);
  assert.match(r.zeilen[0], /^Ebene 1 «KodiniTools»: Grösse 100 → 140, Farbe #ffffff → #ffd68d/);
  assert.match(r.zeilen[2], /2 Keyframes von 1 bis 3\.5 s/);
  assert.match(r.zeilen[4], /Vorlage «Pop-up»/);
  // Ende am Szenenende wird wie im Editor als „bis zum Schluss“ gespeichert
  assert.equal(K.wendeAn(alt, [eintrag('aendern', 2, { felder: [feld('ende', 8)] })]).szene.items[1].end53, null);
  // leere Keyframe-Liste löscht
  assert.deepEqual(K.wendeAn(alt, [eintrag('schluessel', 2)]).szene.items[1].keys, []);
  // Vorlage mit Spurlänge
  const eigene = [{ id: 'u:1', name: 'Kurz', fx: { entry: 'fade' }, keys: [], span: 2 }];
  assert.equal(K.wendeAn(alt, [eintrag('vorlage', 2, { vorlage: 'Kurz' })], { vorlagen: eigene }).szene.items[1].end53, 3);
});

test('wendeAn: ein ungültiger Eintrag lehnt den ganzen Vorschlag ab', () => {
  wirft([], /keine Änderungen/);
  wirft([eintrag('aendern', 9, { felder: [feld('x', 1)] })], /Ebene 9 gibt es/);
  wirft([eintrag('aendern', 1, { felder: [feld('x', 1)] }), eintrag('aendern', 2, { felder: [feld('x', 1)] })], /verlangt war nur Ebene 1/, { nurEbene: 1 });
  wirft([eintrag('aendern', 1)], /keine Felder/);
  wirft([eintrag('aendern', 1, { felder: [feld('id', 5)] })], /unbekannt/);
  wirft([eintrag('aendern', 1, { felder: [feld('__proto__', 5)] })], /unbekannt/);
  wirft([eintrag('aendern', 1, { felder: [feld('groesse', 'riesig')] })], /braucht eine Zahl/);
  wirft([eintrag('aendern', 1, { felder: [feld('deckkraft', 140)] })], /zwischen 0 und 100/);
  wirft([eintrag('aendern', 1, { felder: [feld('farbe', 'gold')] })], /Farbe wie/);
  wirft([eintrag('aendern', 1, { felder: [feld('text', '   ')] })], /Text fehlt/);
  wirft([eintrag('aendern', 2, { felder: [feld('text', 'x')] })], /nur bei Textebenen/);
  wirft([eintrag('aendern', 1, { felder: [feld('breite', 500)] })], /nur bei Bildebenen/);
  wirft([eintrag('aendern', 3, { felder: [feld('groesse', 50)] })], /nur bei Textebenen/);
  wirft([eintrag('aendern', 1, { felder: [feld('start', 5), feld('ende', 4)] })], /Ende muss nach dem Beginn/);
  wirft([eintrag('aendern', 1, { felder: [feld('ende', 9)] })], /in der Szene liegen/);
  wirft([eintrag('effekt', 1)], /keine Effektfelder/);
  wirft([eintrag('effekt', 1, { felder: [feld('delay', 2)] })], /unbekannt/);
  wirft([eintrag('effekt', 1, { felder: [feld('path', '1')] })], /unbekannt/);
  wirft([eintrag('effekt', 1, { felder: [feld('glow', 900)] })], /zwischen 0 und 200/);
  wirft([eintrag('effekt', 1, { felder: [feld('entry', 'explosion')] })], /kennt nur/);
  wirft([eintrag('effekt', 1, { felder: [feld('glowColor', 'rot')] })], /Farbe wie/);
  wirft([eintrag('schluessel', 2, { schluessel: [{ t: 0.2, x: 0, y: 0, s: 100, r: 0, a: 100, e: 'soft' }] })], /ausserhalb der Ebene \(1 bis 6 s\)/);
  wirft([eintrag('schluessel', 1, { schluessel: [{ t: 1, x: 0, y: 0, s: 100, r: 0, a: 100, e: 'soft' }, { t: 1, x: 5, y: 0, s: 100, r: 0, a: 100, e: 'soft' }] })], /Keyframes sind ungültig/);
  wirft([eintrag('schluessel', 1, { schluessel: [{ t: 1, x: 0, y: 0, s: 0, r: 0, a: 100, e: 'soft' }] })], /Keyframes sind ungültig/);
  wirft([eintrag('schluessel', 1, { schluessel: [{ t: 1, x: 0, y: 0, s: 100, r: 0, a: 100, e: 'bounce' }] })], /Keyframes sind ungültig/);
  wirft([eintrag('vorlage', 1, { vorlage: 'Gibt es nicht' })], /gibt es nicht/);
  wirft([eintrag('vorlage', 1)], /gibt es nicht/);
  wirft([{ art: 'loeschen', ebene: 1 }], /Unbekannte Änderung/);
  // gültiger erster Eintrag ändert nichts, wenn der zweite scheitert
  const alt = szene(), vorher = JSON.stringify(alt);
  assert.throws(() => K.wendeAn(alt, [eintrag('aendern', 1, { felder: [feld('x', 5)] }), eintrag('aendern', 1, { felder: [feld('y', 'oben')] })]), K.KiRegelFehler);
  assert.equal(JSON.stringify(alt), vorher);
});

test('kosten: Schätzung nach Listenpreis, unbekanntes Modell ergibt null', () => {
  assert.equal(K.kosten('claude-sonnet-5-5', 1e6, 1e6), 12);
  assert.equal(K.kosten('claude-opus-5-5', 5000, 2000), 0.06);
  assert.equal(K.kosten('claude-sonnet-5-5-irgendwas', 1000, 0), 0.002);
  assert.equal(K.kosten('anderes-modell', 1, 1), null);
  assert.equal(K.kosten('claude-sonnet-5-5', null, 5), null);
});

// ── Etappe 8.3 · ganze Szenen ───────────────────────────────────────────────────

const BILDER = [{ name: 'K.png', ratio: 0.8 }, { name: 'Zahnrad.png', ratio: 1 }];
const k = (t, x, y, s, r, a, e = 'soft') => ({ t, x, y, s, r, a, e });
/** Das Beispiel aus dem Auftrag: Logoanimation mit Zahnrad, Funken und zweifarbigem Schriftzug. */
const logoListe = () => [
  eintrag('szene', 0, { felder: [feld('dauer', 8), feld('hintergrund', 'verlauf'), feld('farbe1', '#12305c'), feld('farbe2', '#050d1f')] }),
  eintrag('bild_neu', 1001, { felder: [feld('bild', 'k'), feld('x', 860), feld('y', 430), feld('breite', 420)] }),
  eintrag('effekt', 1001, { felder: [feld('entry', 'fade'), feld('tin', 0.8)] }),
  eintrag('bild_neu', 1002, { felder: [feld('bild', 'Zahnrad.png'), feld('x', 1010), feld('y', 430), feld('breite', 260)] }),
  eintrag('schluessel', 1002, { schluessel: [k(0, 1200, 0, 100, 0, 0), k(0.3, 1000, 0, 100, 90, 100, 'linear'), k(3, 0, 0, 100, 1080, 100)] }),
  eintrag('partikel_neu', 1003, { felder: [feld('partikel', 'Funken'), feld('x', 1010), feld('y', 430), feld('start', 3), feld('ende', 4.4), feld('farbe1', '#ffd68d'), feld('farbe2', '#ffb347'), feld('streuung', 180), feld('anzahl', 160.4)] }),
  eintrag('text_neu', 1004, { felder: [feld('text', 'KodiniTools'), feld('x', 820), feld('y', 800), feld('groesse', 110), feld('farbe', '#ffd68d'), feld('start', 4), feld('schrift', 'georgia')] }),
  eintrag('effekt', 1004, { felder: [feld('entry', 'fade'), feld('tin', 0.7), feld('letters', 'rise')] }),
  eintrag('text_neu', 1005, { felder: [feld('text', '.com'), feld('x', 1270), feld('y', 800), feld('groesse', 110), feld('farbe', '#6dded3'), feld('start', 4.6)] }),
  eintrag('kamera', 0, { schluessel: [k(0, 0, 0, 100, 0, 100), k(8, 0, -20, 108, 0, 100)], felder: [feld('wackeln', 0)] }),
];
const opt83 = (extra = {}) => ({ seq: 3, bilder: BILDER, schriften: ['Supreme', 'Arial', 'Georgia'], ...extra });

test('8.3: Logo-Beispiel ergibt eine vollständige, gültige Szene', () => {
  const leer = { items: [], seconds: 5, id: 0, bg: { mode: 'flat', one: '#09192a', two: '#164d6a', pic: 0 } };
  const r = K.wendeAn(leer, logoListe(), opt83());
  const s = r.szene, [bk, zahnrad, funken, t1, t2] = s.items;
  assert.equal(leer.items.length, 0, 'Ausgangsszene bleibt unverändert');
  assert.deepEqual([s.seconds, s.bg], [8, { mode: 'grad', one: '#12305c', two: '#050d1f', pic: 0 }]);
  assert.deepEqual(s.items.map((o) => o.id), [4, 5, 6, 7, 8], 'neue Nummern schliessen an die höchste vergebene an');
  assert.equal(r.seq, 8);
  assert.deepEqual([bk.i, bk.w, bk.x, bk.fx.entry], [0, 420, 860, 'fade']);
  assert.deepEqual([zahnrad.i, zahnrad.w], [1, 260]);
  assert.deepEqual(zahnrad.keys.map((q) => [q.u, q.x, q.r]), [[0, 1200, 0], [0.0375, 1000, 90], [0.375, 0, 1080]], 'von rechts herein, drei Umdrehungen');
  assert.ok(E.pruefePartikel(funken.p));
  assert.deepEqual([funken.p.preset, funken.p.c1, funken.p.spread, funken.p.count, funken.x, funken.y, funken.fx.delay, funken.end53], ['funken', '#ffd68d', 180, 160, 1010, 430, 3, 4.4]);
  assert.deepEqual([t1.text, t1.color, t1.size, t1.font, t1.fx.delay, t1.fx.letters], ['KodiniTools', '#ffd68d', 110, 2, 4, 'rise']);
  assert.deepEqual([t2.text, t2.color, t2.fx.delay, t2.end53 ?? null], ['.com', '#6dded3', 4.6, null]);
  assert.deepEqual(s.camera.keys.map((q) => [q.t, q.y, q.z]), [[0, 0, 100], [8, -20, 108]]);
  assert.equal(r.zeilen.length, 10);
  assert.match(r.zeilen[0], /^Szene: Dauer 5 → 8 s, Hintergrund verlauf, Farbe 1 #12305c/);
  assert.match(r.zeilen[1], /^Neue Bildebene «K\.png» \(Ebene 4\): Lage 860 \/ 430, 0 bis 8 s/);
  assert.match(r.zeilen[5], /^Neue Partikelebene «Funken» \(Ebene 6\): Lage 1010 \/ 430, 3 bis 4\.4 s/);
  assert.match(r.zeilen[9], /^Kamera: 2 Kamerapunkte von 0 bis 8 s/);
  // dieselbe Liste auf eine vorhandene Szene: bisherige Ebenen bleiben, neue liegen davor
  const voll = K.wendeAn(szene(), logoListe(), opt83());
  assert.deepEqual(voll.szene.items.map((o) => o.id), [1, 2, 3, 4, 5, 6, 7, 8]);
  // ersetzen: Grundlage ist die geleerte Szene, Dauer, Hintergrund und Musik bleiben
  const basis = K.leere({ ...szene(), camera: { keys: [{ t: 0, x: 0, y: 0, z: 100, r: 0, e: 'soft' }] }, audio: { ton: 'x' } });
  assert.deepEqual([basis.items, basis.camera, basis.seconds, basis.audio, basis.id], [[], null, 8, { ton: 'x' }, 0]);
  assert.deepEqual(K.wendeAn(basis, logoListe(), opt83()).szene.items.map((o) => o.id), [4, 5, 6, 7, 8]);
  // Beschreibung nennt Bilder, Schriften, Kamera und Partikelwerte
  const b = K.beschreibe(s, { bilder: [{ name: 'K.png', breite: 800, hoehe: 1000 }], schriften: ['Supreme'] });
  assert.deepEqual([b.bilder, b.schriften, b.kamera.length, b.ebenen[2].anzahl, b.ebenen[2].streuung], [[{ name: 'K.png', breite: 800, hoehe: 1000, aufBuehne: true }], ['Supreme'], 2, 160, 180]);
});

test('8.3: Ebenen entfernen, Reihenfolge, Dauer kürzen, Partikel ändern, Kamera entfernen', () => {
  const s = { ...szene(), camera: { keys: [{ t: 0, x: 0, y: 0, z: 100, r: 0, e: 'soft' }, { t: 6, x: 50, y: 0, z: 120, r: 0, e: 'soft' }] } };
  s.items[0].fx = { delay: 5 };
  s.id = 2;
  const r = K.wendeAn(s, [
    eintrag('szene', 0, { felder: [feld('dauer', 4)] }),
    eintrag('entfernen', 2),
    eintrag('reihenfolge', 3, { felder: [feld('position', 1)] }),
    eintrag('aendern', 3, { felder: [feld('anzahl', 300), feld('richtung', -45), feld('farbe1', '#FFFFFF')] }),
  ]);
  assert.deepEqual(r.szene.items.map((o) => o.id), [3, 1]);
  assert.equal(r.szene.id, 0, 'gelöschte Ebene ist nicht mehr gewählt');
  assert.deepEqual([r.szene.seconds, r.szene.items[1].fx.delay, r.szene.camera.keys.map((q) => q.t)], [4, 2.5, [0, 3]], 'wie im Editor: Ebene hinter dem Ende rückt mit, Kamerapunkte werden gestaucht');
  assert.deepEqual([r.szene.items[0].p.count, r.szene.items[0].p.dir, r.szene.items[0].p.c1], [300, -45, '#ffffff']);
  assert.match(r.zeilen[1], /entfernt/);
  assert.match(r.zeilen[2], /Reihenfolge 2 → 1 \(ganz hinten\)/);
  const ohne = K.wendeAn(s, [eintrag('kamera', 0)]);
  assert.equal(ohne.szene.camera, null);
  assert.match(ohne.zeilen[0], /Kamerafahrt entfernt/);
  assert.deepEqual(K.wendeAn(s, [eintrag('kamera', 0, { felder: [feld('wackeln', 12), feld('wackelHz', 6)] })]).szene.camera, { keys: [], shake: 12, shakeHz: 6 });
  assert.equal(K.wendeAn(s, [eintrag('szene', 0, { felder: [feld('hintergrund', 'transparent')] })]).szene.bg.mode, 'alpha');
});

test('8.3: ungültige Einträge lehnen den ganzen Vorschlag ab', () => {
  const w = (liste, muster, o) => assert.throws(() => K.wendeAn(szene(), liste, opt83(o)), (e) => e instanceof K.KiRegelFehler && muster.test(e.message), String(muster));
  w([eintrag('text_neu', 1, { felder: [feld('text', 'x')] })], /Nummer 1 ist schon vergeben/);
  w([eintrag('text_neu', 50, { felder: [feld('text', 'x')] }), eintrag('text_neu', 50, { felder: [feld('text', 'y')] })], /Nummer 50 ist schon vergeben/);
  w([eintrag('text_neu', 50, { felder: [feld('x', 5)] })], /„text“ fehlt/);
  w([eintrag('text_neu', 50, { felder: [feld('text', 'x'), feld('schrift', 'Comic Sans')] })], /Schrift „Comic Sans“ gibt es nicht\. Vorhanden: Supreme, Arial, Georgia/);
  w([eintrag('text_neu', 50, { felder: [feld('text', 'x'), feld('breite', 5)] })], /nur bei Bildebenen/);
  w([eintrag('text_neu', 50, { felder: [feld('text', 'x'), feld('start', 9)] })], /in der Szene liegen/);
  w([eintrag('bild_neu', 50, { felder: [feld('bild', 'Zahnrad-gross.png')] })], /Bild „Zahnrad-gross\.png“ ist nicht geladen\. Zuerst links unter „Bilder hinzufügen“ laden\. Geladen: K\.png, Zahnrad\.png/);
  w([eintrag('bild_neu', 50)], /„bild“ fehlt/);
  w([eintrag('partikel_neu', 50, { felder: [feld('partikel', 'feuerwerk')] })], /gibt es nicht\. Vorhanden: funken, schnee/);
  w([eintrag('partikel_neu', 50, { felder: [feld('partikel', 'funken'), feld('anzahl', 5000)] })], /zwischen 0 und 600/);
  w([eintrag('aendern', 1, { felder: [feld('anzahl', 5)] })], /nur bei Partikelebenen/);
  w([eintrag('entfernen', 2), eintrag('aendern', 2, { felder: [feld('x', 1)] })], /Ebene 2 gibt es/);
  w([eintrag('effekt', 1001, { felder: [feld('glow', 5)] })], /Ebene 1001 gibt es/);
  w([eintrag('reihenfolge', 1, { felder: [feld('position', 9)] })], /zwischen 1 und 3/);
  w([eintrag('reihenfolge', 1)], /genau das Feld „position“/);
  w([eintrag('szene', 0)], /keine Felder/);
  w([eintrag('szene', 0, { felder: [feld('dauer', 0)] })], /zwischen 1 und 60/);
  w([eintrag('szene', 0, { felder: [feld('dauer', 90)] })], /zwischen 1 und 60/);
  w([eintrag('szene', 0, { felder: [feld('hintergrund', 'bild')] })], /kennt nur verlauf, farbe, transparent/);
  w([eintrag('szene', 0, { felder: [feld('farbe1', 'blau')] })], /Farbe wie/);
  w([eintrag('szene', 0, { felder: [feld('seq', 1)] })], /unbekannt/);
  w([eintrag('kamera', 0, { schluessel: [k(9, 0, 0, 100, 0, 100)] })], /Kamerapunkte sind ungültig/);
  w([eintrag('kamera', 0, { schluessel: [k(1, 0, 0, 2000, 0, 100)] })], /Kamerapunkte sind ungültig/);
  w([eintrag('kamera', 0, { felder: [feld('wackeln', 900)] })], /Kamerapunkte sind ungültig/);
  w([eintrag('kamera', 0, { felder: [feld('zoom', 2)] })], /unbekannt/);
  // „Ebene bearbeiten“ darf nichts anlegen, entfernen oder an der Szene drehen
  for (const a of [eintrag('text_neu', 50, { felder: [feld('text', 'x')] }), eintrag('entfernen', 1), eintrag('szene', 0, { felder: [feld('dauer', 5)] }), eintrag('kamera', 0)]) w([a], /mehr als die gewählte Ebene/, { nurEbene: 1 });
  // Obergrenze der Ebenen
  const voll = szene();
  voll.items = Array.from({ length: K.GRENZEN.ebenen }, (_, i) => ({ id: i + 1, x: 0, y: 0, r: 0, opacity: 100, text: 'a', size: 10, color: '#ffffff', font: 0 }));
  assert.throws(() => K.wendeAn(voll, [eintrag('text_neu', 5000, { felder: [feld('text', 'x')] })]), /zu viele Ebenen/);
});

test('8.3: Anfrage „erstellen“ braucht eine Anweisung, Modus steht in der Nachricht', () => {
  const s = K.beschreibe(szene());
  assert.equal(K.pruefeAnfrage({ art: 'erstellen', anweisung: 'Logo', szene: s }).modus, 'ergaenzen');
  assert.equal(K.pruefeAnfrage({ art: 'erstellen', anweisung: 'Logo', szene: s, modus: 'ersetzen' }).modus, 'ersetzen');
  assert.throws(() => K.pruefeAnfrage({ art: 'erstellen', anweisung: ' ', szene: s }), /Anweisung fehlt/);
  assert.throws(() => K.pruefeAnfrage({ art: 'erstellen', anweisung: 'a', szene: s, modus: 'loeschen' }), /Modus unbekannt/);
  const n = (modus) => K.nachricht({ art: 'erstellen', modus, anweisung: 'Logo', szene: s, verlauf: [], ebene: null });
  assert.match(n('ersetzen'), /vollständige Animation[^]*Die Szene wird neu aufgebaut/);
  assert.match(n('ergaenzen'), /Die vorhandenen Ebenen bleiben erhalten/);
  const t = K.systemText();
  for (const wort of ['text_neu', 'bild_neu', 'partikel_neu', 'entfernen', 'reihenfolge', 'art "szene"', 'art "kamera"', 'funken (Funken)', 'Liste bilder', 'mehrere Textebenen']) assert.ok(t.includes(wort), wort);
  assert.deepEqual(K.SCHEMA.properties.aenderungen.items.properties.art.enum, K.ARTEN);
  assert.equal(K.leseAntwort(JSON.stringify({ antwort: 'a', aenderungen: [eintrag('text_neu', 1001, { felder: [feld('text', 'x')] })] })).aenderungen[0].art, 'text_neu');
});

// ── Server ──────────────────────────────────────────────────────────────────────

async function starte(optionen) {
  const handler = ki.erstelle(optionen);
  let url = '';
  const server = http.createServer(async (req, res) => {
    if (!(await handler(req, res, url))) { res.writeHead(404); res.end('nicht-ki'); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  return { url, stop: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}
function rufe(url, pfad, { method = 'GET', headers = {}, body, abbruchNach = 0 } = {}) {
  return new Promise((ok, bad) => {
    const req = http.request(url + pfad, { method, headers }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (text += c));
      res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch {} ok({ status: res.statusCode, json, text }); });
    });
    req.on('error', (e) => (abbruchNach ? ok({ abgebrochen: true }) : bad(e)));
    req.end(body);
    if (abbruchNach) setTimeout(() => req.destroy(), abbruchNach);
  });
}
const kopf = (url, extra = {}) => ({ Origin: url, 'X-Studio': '6', 'Content-Type': 'application/json', ...extra });
const mitKey = () => ({ key: KEY, modell: 'claude-sonnet-5-5' });
const api = (daten, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => daten });
const antwort = (inhalt, extra = {}) => ({ model: 'claude-sonnet-5-5', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(inhalt) }], stop_reason: 'end_turn', usage: { input_tokens: 40, cache_creation_input_tokens: 1500, cache_read_input_tokens: 0, output_tokens: 220 }, ...extra });
const anfrage = (extra = {}) => JSON.stringify({ art: 'frei', anweisung: 'Mach den Text gold', szene: K.beschreibe(szene()), verlauf: [{ rolle: 'du', text: 'Hallo' }], ebene: null, ...extra });

test('POST /ki/szene: Anfrage an die API mit Vorgabe, Schema und Verlauf, Antwort als Änderungsliste', async () => {
  const rufeApi = [];
  const s = await starte({ konfig: mitKey, fetch: async (url, o) => { rufeApi.push({ url, o, rumpf: JSON.parse(o.body) }); return api(antwort({ antwort: 'Der Text ist jetzt gold.', aenderungen: [eintrag('aendern', 1, { felder: [feld('farbe', '#ffd68d')] })] })); } });
  try {
    const r = await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage({ bild: 'QUJD' }) });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { text: 'Der Text ist jetzt gold.', aenderungen: [eintrag('aendern', 1, { felder: [feld('farbe', '#ffd68d')] })], modell: 'claude-sonnet-5-5', stopp: 'end_turn', tokens: { ein: 1540, aus: 220 } });
    assert.ok(!r.text.includes(KEY));
    const { url, o, rumpf } = rufeApi[0];
    assert.equal(url, ki.API_URL);
    assert.equal(o.headers.Authorization, 'Bearer ' + KEY, 'Anmeldung unverändert');
    assert.equal(o.headers['anthropic-version'], ki.API_VERSION);
    assert.equal(rumpf.model, 'claude-sonnet-5-5');
    assert.equal(rumpf.max_tokens, ki.GRENZEN.szeneTokens);
    assert.deepEqual(rumpf.system, [{ type: 'text', text: K.systemText(), cache_control: { type: 'ephemeral' } }]);
    assert.deepEqual(rumpf.output_config, { effort: 'medium', format: { type: 'json_schema', schema: K.SCHEMA } });
    assert.equal(rumpf.messages.length, 1);
    assert.deepEqual(rumpf.messages[0].content[0], { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } });
    const text = rumpf.messages[0].content[1].text;
    for (const wort of ['Nutzer: Hallo', 'KodiniTools', 'Anweisung des Nutzers: Mach den Text gold', 'Das Bild zeigt']) assert.ok(text.includes(wort), wort);
    for (const k of ['temperature', 'top_p', 'top_k', 'thinking', 'tool_choice']) assert.ok(!(k in rumpf), k);
    // die gelieferte Liste lässt sich anwenden
    assert.equal(K.wendeAn(szene(), r.json.aenderungen).szene.items[0].color, '#ffd68d');
    // ohne Bild nur der Textblock
    await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage() });
    assert.deepEqual(rufeApi[1].rumpf.messages[0].content.map((b) => b.type), ['text']);
  } finally {
    await s.stop();
  }
});

test('POST /ki/szene: ungültige Anfragen kommen nicht bis zur API', async () => {
  let aufrufe = 0;
  const s = await starte({ konfig: mitKey, fetch: async () => { aufrufe++; return api(antwort({ antwort: '', aenderungen: [] })); } });
  const ohne = await starte({ konfig: () => ({ key: '', modell: 'claude-sonnet-5-5' }), fetch: async () => { aufrufe++; return api({}); } });
  try {
    assert.equal((await rufe(s.url, '/ki/szene')).status, 405);
    assert.equal((await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url, { Origin: 'http://boese.example' }), body: anfrage() })).status, 403);
    assert.equal((await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url, { 'X-Studio': '' }), body: anfrage() })).status, 403);
    assert.equal((await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url, { 'Content-Type': 'text/plain' }), body: anfrage() })).status, 415);
    assert.equal((await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: '{kaputt' })).status, 400);
    assert.equal((await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: 'x'.repeat(ki.GRENZEN.szeneInhalt + 10) })).status, 413);
    const leer = await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage({ anweisung: '  ' }) });
    assert.deepEqual([leer.status, leer.json.error], [400, 'Anweisung fehlt.']);
    assert.equal((await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage({ art: 'ebene' }) })).json.error, 'Keine Ebene gewählt.');
    const r = await rufe(ohne.url, '/ki/szene', { method: 'POST', headers: kopf(ohne.url), body: anfrage() });
    assert.deepEqual([r.status, r.json.error], [503, 'Kein API-Schlüssel hinterlegt. Datei .env anlegen.']);
    assert.equal(aufrufe, 0);
  } finally {
    await s.stop();
    await ohne.stop();
  }
});

test('POST /ki/szene: abgeschnitten, abgelehnt, unlesbar, Fehler der API, Zeitüberschreitung, gleichzeitig', async () => {
  let naechste;
  const s = await starte({ konfig: mitKey, wartezeitMs: 150, fetch: (u, o) => naechste(u, o) });
  const sende = () => rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage() });
  try {
    naechste = async () => api(antwort({}, { content: [{ type: 'text', text: '{"antwort":"halb' }], stop_reason: 'max_tokens' }));
    let r = await sende();
    assert.deepEqual([r.status, r.json.stopp, r.json.aenderungen, r.json.text, r.json.tokens.aus], [200, 'max_tokens', [], '', 220]);
    naechste = async () => api(antwort({}, { content: [], stop_reason: 'refusal' }));
    r = await sende();
    assert.deepEqual([r.status, r.json.stopp, r.json.aenderungen], [200, 'refusal', []]);
    naechste = async () => api(antwort({}, { content: [{ type: 'text', text: 'Gern! Hier ist mein Vorschlag.' }] }));
    r = await sende();
    assert.deepEqual([r.status, r.json.error], [502, 'Die Antwort der KI ist nicht lesbar.']);
    naechste = async () => api(antwort({ antwort: 'a', aenderungen: [eintrag('loeschen', 1)] }));
    assert.equal((await sende()).status, 502);
    naechste = async () => api({ error: { type: 'invalid_request_error', message: 'output_config.format: schema too complex' } }, 400);
    r = await sende();
    assert.deepEqual([r.status, r.json.error], [502, 'Claude API hat die Anfrage abgelehnt. Grund: output_config.format: schema too complex']);
    naechste = async () => api({ error: { type: 'rate_limit_error', message: 'x' } }, 429);
    assert.equal((await sende()).json.error, 'Limit der Claude API erreicht. Später erneut versuchen.');
    naechste = async () => api({ error: { message: 'geheim' } }, 401);
    assert.equal((await sende()).json.error, 'API-Schlüssel abgelehnt. Datei .env prüfen.');
    // Zeitüberschreitung: die Wartezeit für /ki/szene ist doppelt so lang wie für /ki/text
    const start = Date.now();
    naechste = (u, o) => new Promise((ok, bad) => o.signal.addEventListener('abort', () => bad(o.signal.reason)));
    r = await sende();
    assert.deepEqual([r.status, r.json.error], [504, 'Claude API antwortet nicht rechtzeitig.']);
    assert.ok(Date.now() - start >= 280, 'doppelte Wartezeit');
    // gleichzeitig: die zweite Anfrage wird abgewiesen, danach geht es weiter
    let frei;
    naechste = () => new Promise((ok) => { frei = () => ok(api(antwort({ antwort: 'ok', aenderungen: [] }))); });
    const erste = sende();
    await new Promise((ok) => setTimeout(ok, 30));
    r = await sende();
    assert.deepEqual([r.status, r.json.error], [409, 'Es läuft bereits eine KI-Anfrage.']);
    frei();
    assert.equal((await erste).json.text, 'ok');
    naechste = async () => api(antwort({ antwort: 'wieder frei', aenderungen: [] }));
    assert.equal((await sende()).json.text, 'wieder frei');
  } finally {
    await s.stop();
  }
});

test('POST /ki/szene: bricht der Browser ab, endet auch die Anfrage an die API', async () => {
  let abgebrochen = false, naechste;
  const s = await starte({ konfig: mitKey, wartezeitMs: 5000, fetch: (u, o) => naechste(u, o) });
  try {
    naechste = (u, o) => new Promise((ok, bad) => o.signal.addEventListener('abort', () => { abgebrochen = true; bad(Object.assign(Error('abort'), { name: 'AbortError' })); }));
    const r = await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage(), abbruchNach: 60 });
    assert.equal(r.abgebrochen, true);
    await new Promise((ok) => setTimeout(ok, 80));
    assert.equal(abgebrochen, true);
    naechste = async () => api(antwort({ antwort: 'frei', aenderungen: [] }));
    assert.equal((await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage() })).json.text, 'frei');
  } finally {
    await s.stop();
  }
});

test('Verlauf: speichern, lesen, löschen als Datei unter StudioDaten/KI', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-ki82-'));
  const vorher = process.env.KODINI_DATEN;
  process.env.KODINI_DATEN = dir;
  const s = await starte({ konfig: mitKey, fetch: async () => api({}) });
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e', pfad = '/ki/verlauf/' + id;
  try {
    assert.deepEqual((await rufe(s.url, pfad)).json, { eintraege: [] });
    const eintraege = [{ rolle: 'du', text: 'Mach den Text gold', zeit: 1, ein: null, aus: null }, { rolle: 'ki', text: 'Erledigt.', zeit: 2, ein: 1500, aus: 200 }, { rolle: 'notiz', text: 'Vorschlag übernommen', zeit: 3, ein: null, aus: null }, { rolle: 'fehler', text: 'Zeit abgelaufen', zeit: 4, ein: null, aus: null }];
    assert.deepEqual((await rufe(s.url, pfad, { method: 'PUT', headers: kopf(s.url), body: JSON.stringify({ eintraege: eintraege.map((e) => ({ ...e, fremd: 'weg' })) }) })).json, { gespeichert: 4 });
    assert.deepEqual(fs.readdirSync(path.join(dir, 'KI')), [id + '.json']);
    assert.ok(!fs.readFileSync(path.join(dir, 'KI', id + '.json'), 'utf8').includes(KEY));
    assert.deepEqual((await rufe(s.url, pfad)).json, { eintraege });
    assert.equal((await rufe(s.url, pfad, { method: 'PUT', headers: kopf(s.url, { Origin: 'http://boese.example' }), body: '{"eintraege":[]}' })).status, 403);
    assert.equal((await rufe(s.url, pfad, { method: 'DELETE' })).status, 403);
    assert.equal((await rufe(s.url, pfad, { method: 'PUT', headers: kopf(s.url), body: JSON.stringify({ eintraege: [{ rolle: 'chef', text: 'x' }] }) })).status, 400);
    assert.equal((await rufe(s.url, pfad, { method: 'PUT', headers: kopf(s.url), body: JSON.stringify({ eintraege: Array.from({ length: ki.GRENZEN.verlaufEintraege + 1 }, () => ({ rolle: 'du', text: 'x' })) }) })).status, 400);
    assert.equal((await rufe(s.url, pfad, { method: 'POST', headers: kopf(s.url), body: '{}' })).status, 405);
    for (const boese of ['/ki/verlauf/..%2F..%2Fserver', '/ki/verlauf/neu', '/ki/verlauf/' + id + '/x', '/ki/verlauf/']) assert.equal((await rufe(s.url, boese)).status, 400, boese);
    assert.deepEqual((await rufe(s.url, pfad)).json, { eintraege }, 'abgewiesene Schreibversuche ändern nichts');
    fs.writeFileSync(path.join(dir, 'KI', id + '.json'), 'kaputt');
    assert.deepEqual((await rufe(s.url, pfad)).json, { eintraege: [] });
    assert.deepEqual((await rufe(s.url, pfad, { method: 'DELETE', headers: kopf(s.url) })).json, { eintraege: [] });
    assert.deepEqual(fs.readdirSync(path.join(dir, 'KI')), []);
  } finally {
    await s.stop();
    if (vorher === undefined) delete process.env.KODINI_DATEN; else process.env.KODINI_DATEN = vorher;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('/ki/text und /ki/status arbeiten wie vor 8.2', async () => {
  let rumpf;
  const s = await starte({ konfig: mitKey, fetch: async (u, o) => { rumpf = JSON.parse(o.body); return api({ model: 'claude-sonnet-5-5', content: [{ type: 'text', text: 'bereit' }], stop_reason: 'end_turn', usage: { input_tokens: 9, output_tokens: 2 } }); } });
  try {
    const r = await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ prompt: 'Antworte mit: bereit', maxTokens: 64 }) });
    assert.deepEqual(r.json, { text: 'bereit', modell: 'claude-sonnet-5-5', stopp: 'end_turn', tokens: { ein: 9, aus: 2 } });
    assert.deepEqual(rumpf, { model: 'claude-sonnet-5-5', max_tokens: 64, messages: [{ role: 'user', content: 'Antworte mit: bereit' }] });
    assert.deepEqual((await rufe(s.url, '/ki/status')).json, { bereit: true, modell: 'claude-sonnet-5-5', apiVersion: ki.API_VERSION, ordner: require('node:path').join(__dirname, '..') });
  } finally {
    await s.stop();
  }
});

test('Einbindung 8.2 und 8.3: Szeneneditor, Server, Version und Anleitung', () => {
  const html = require('../testhilfe/seite.cjs')('szene');
  const srv = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.match(html, /<script src=\/ki82\.js><\/script>/);
  assert.match(srv, /'\/ki82\.js'/);
  for (const id of ['regAuf91', 'ki82', 'kiStatus82', 'kiTest82', 'kiVerlauf82', 'kiVorschlag82', 'kiZeilen82', 'kiSchau82', 'kiOk82', 'kiNein82', 'kiText82', 'kiSenden82', 'kiStopp82', 'kiAnalyse82', 'kiEbene82', 'kiAnim82', 'kiBild82', 'kiTokens82', 'kiLeeren82', 'kiBand82']) assert.ok(html.includes('id=' + id), id);
  assert.match(html, /remember\(\);S=r\.szene;seq=r\.seq;kiVor82=null/, 'Übernehmen ist ein Rückgängig-Schritt');
  assert.equal((html.match(/structuredClone\(vor82\?vor82\.alt:S\)/g) || []).length, 3, 'während der Vorschau wird der alte Stand gesichert');
  assert.match(html, /function rechne82\(v\)\{[\s\S]{0,700}?const r=v\.regie\?K82\.wendeRegieAn\([^\n]*K82\.wendeAn\([\s\S]{0,300}?inspect56\(\{scene:r\.szene,seq:r\.seq/, 'jeder Vorschlag läuft durch die Regeln und durch inspect56');
  assert.equal((html.match(/rechne82\(/g) || []).length, 6, 'Vorschlag, Vorschau, Übernehmen und die Einträge der Prüfliste (9.3) rechnen auf dieselbe Weise');
  assert.ok(!/kiVerlauf82[^\n]*innerHTML|innerHTML[^\n]*kiListe82/.test(html), 'Antworten der KI werden nur als Text eingesetzt');
  assert.ok(!/ANTHROPIC_API_KEY=[A-Za-z0-9_-]{8,}|sk-ant-/.test(html + srv + fs.readFileSync(path.join(wurzel, 'ki82.js'), 'utf8')), 'kein Schlüssel im Code');
  assert.match(html, /indexedDB\.open\('KodiniSzene51',2\)/, 'Datenbank bleibt bei Version 2');
  assert.match(fs.readFileSync(path.join(wurzel, 'ki.cjs'), 'utf8'), /Authorization: 'Bearer ' \+ key/, 'Anmeldung unverändert');
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /^KODINI ANIMATION STUDIO · ETAPPE 8\.2/m);
  for (const id of ['kiSzene83', 'kiFrage83', 'kiDazu83', 'kiErsetzen83', 'kiLassen83']) assert.ok(html.includes('id=' + id), id);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /^KODINI ANIMATION STUDIO · ETAPPE 8\.3/m);
  assert.equal(typeof E.feldGueltig, 'function');
  assert.ok(Object.isFrozen(E.FX_FELDER));
});

test('8.3 Server: „erstellen“ bekommt mehr Antwortlänge und Wartezeit, andere Aufgaben bleiben wie in 8.2', async () => {
  const ruempfe = [];
  let haengt = false;
  const s = await starte({ konfig: mitKey, wartezeitMs: 100, fetch: (u, o) => { ruempfe.push(JSON.parse(o.body)); return haengt ? new Promise((ok, bad) => o.signal.addEventListener('abort', () => bad(o.signal.reason))) : Promise.resolve(api(antwort({ antwort: 'Die Szene steht.', aenderungen: logoListe() }))); } });
  try {
    const r = await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage({ art: 'erstellen', modus: 'ersetzen', anweisung: 'Logoanimation', szene: K.beschreibe(K.leere(szene()), { bilder: [{ name: 'K.png', breite: 800, hoehe: 1000 }] }) }) });
    assert.equal(r.status, 200);
    assert.equal(r.json.aenderungen.length, 10);
    assert.equal(K.wendeAn(K.leere(szene()), r.json.aenderungen, opt83()).szene.items.length, 5);
    assert.equal(ruempfe[0].max_tokens, ki.GRENZEN.erstellenTokens);
    assert.match(ruempfe[0].messages[0].content[0].text, /"bilder":\[\{"name":"K\.png"[^]*Die Szene wird neu aufgebaut[^]*Anweisung des Nutzers: Logoanimation/);
    await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage() });
    assert.equal(ruempfe[1].max_tokens, ki.GRENZEN.szeneTokens);
    haengt = true;
    const t0 = Date.now();
    assert.equal((await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: anfrage({ art: 'erstellen', anweisung: 'x' }) })).status, 504);
    assert.ok(Date.now() - t0 >= 280, 'dreifache Wartezeit für ganze Szenen');
  } finally {
    await s.stop();
  }
});
