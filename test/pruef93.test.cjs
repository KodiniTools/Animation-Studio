'use strict';
// Etappe 9.3 · Qualitätsprüfung und Leistungsprüfung (lokal, ohne KI), „Szene verbessern“ (Schema, Antwort, Route)
// und der Abdruck, an dem veraltete Vorschläge erkannt werden. Es wird keine echte Verbindung zur Claude API aufgebaut.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../pruef93.js');
const K = require('../ki82.js');
const E = require('../effekte6.js');
const ki = require('../ki.cjs');

const wurzel = path.join(__dirname, '..');
const KEY = 'sk-test-geheim-93';
const text = (id, inhalt, extra = {}) => ({ id, x: 960, y: 540, r: 0, opacity: 100, hidden: false, text: inhalt, size: 80, color: '#ffffff', font: 0, fx: { delay: 0 }, ...extra });
const teilchen = (id, anzahl, extra = {}) => ({ id, x: 960, y: 540, r: 0, opacity: 100, hidden: false, p: { ...E.partikelStart('funken', 5), count: anzahl }, fx: { delay: 0 }, ...extra });
const bild = (id, w, extra = {}) => ({ id, x: 960, y: 540, r: 0, opacity: 100, hidden: false, i: 0, w, fx: { delay: 0 }, ...extra });
const szene = (items, extra = {}) => ({ seconds: 8, id: items[0] ? items[0].id : 0, bg: { mode: 'grad', one: '#124766', two: '#020b1b', pic: 0 }, camera: null, items, ...extra });
const ab = (id, start, ende, extra = {}) => ({ id, name: 'Teil ' + id, start, ende, absicht: '', text: '', kamera: 'ruhig', uebergang: 'fade', blende: 0.6, ...extra });
const regeln = (b) => b.map((x) => x.regel);
const wirft = (fn, muster) => assert.throws(fn, (err) => err instanceof K.KiRegelFehler && muster.test(err.message), String(muster));
const BILDER = [{ name: 'foto.jpg', ratio: 1.5 }];

test('Eine saubere Szene hat keine Befunde, die Prüfung verändert nichts und braucht keine Angaben', () => {
  const s = szene([text(1, 'Guten Tag zusammen')]), vorher = JSON.stringify(s);
  assert.deepEqual(P.qualitaet(s), []);
  assert.deepEqual(P.leistung(s).befunde, []);
  assert.equal(JSON.stringify(s), vorher);
  assert.deepEqual(P.qualitaet(szene([])), []);
  assert.deepEqual(P.qualitaet({ items: [] }), []);
});

test('Text ausserhalb des Bildes: Seite und Mass werden genannt, die Abhilfe schiebt oder verkleinert', () => {
  const s = szene([text(1, 'Titel am Rand', { x: 1800 })]);
  const [b] = P.qualitaet(s, { masse: { 1: [600, 96] } });
  assert.deepEqual([b.regel, b.stufe, b.ebene, b.abschnitt], ['text_aussen', 'warnung', 1, null]);
  assert.match(b.text, /ragt rechts um 180 px über den Bildrand/);
  assert.equal(b.abhilfe.titel, 'Ins Bild schieben');
  const neu = K.wendeAn(s, b.abhilfe.liste).szene;
  assert.equal(neu.items[0].x, 1920 - P.GRENZEN.rand - 300);
  assert.deepEqual(P.qualitaet(neu, { masse: { 1: [600, 96] } }), []);
  // zu breit für das Bild: Schrift verkleinern und mittig setzen
  const [g] = P.qualitaet(s, { masse: { 1: [3680, 96] } });
  assert.match(g.abhilfe.titel, /^Schrift auf 40 px verkleinern/);
  const klein = K.wendeAn(s, g.abhilfe.liste).szene.items[0];
  assert.deepEqual([klein.size, klein.x], [40, 960]);
  // oben und links zugleich
  assert.match(P.qualitaet(szene([text(1, 'Ecke', { x: 100, y: 20 })]), { masse: { 1: [400, 96] } })[0].text, /links um 100 px und oben um 28 px/);
  // mit Keyframes hängt die Lage von der Zeit ab: keine Prüfung auf den Rand
  assert.ok(!regeln(P.qualitaet(szene([text(1, 'Fliegt herein', { x: 2400, keys: [{ u: 0, x: 0, y: 0, s: 100, r: 0, a: 100, e: 'soft' }, { u: 1, x: -1400, y: 0, s: 100, r: 0, a: 100, e: 'soft' }] })]))).includes('text_aussen'));
  // ohne gemessene Masse wird die Breite geschätzt
  assert.deepEqual(P.mass(text(1, 'abcd', { size: 100 }), {}), [234, 120]);
  assert.deepEqual(P.mass(bild(2, 600), { bilder: [{ breite: 3000, hoehe: 2000 }] }), [600, 400]);
});

test('Zu kleine Schrift und zu kurze Lesezeit, je mit Abhilfe', () => {
  const s = szene([text(1, 'Sieben kurze Wörter stehen hier zum Lesen', { size: 18, fx: { delay: 3, entry: 'fade', tin: 0.5 }, end53: 4 })]);
  const b = P.qualitaet(s);
  assert.deepEqual(regeln(b), ['lesezeit', 'schrift_klein', 'sprung'], 'Warnungen zuerst; der Text endet mitten in der Szene ohne Abgang');
  assert.match(b[0].text, /\(7 Wörter\) steht nur 0\.5 s ruhig\. Zum Lesen braucht es etwa 2\.9 s\./);
  assert.equal(b[0].abhilfe.titel, 'Ende auf 6.4 s legen');
  assert.equal(K.wendeAn(s, b[0].abhilfe.liste).szene.items[0].end53, 6.4);
  assert.match(b[1].text, /hat 18 px\. Unter 28 px/);
  assert.equal(K.wendeAn(s, b[1].abhilfe.liste).szene.items[0].size, 28);
  // bei 2160 px Bildhöhe gilt die doppelte Grenze
  assert.ok(regeln(P.qualitaet(szene([text(1, 'Wort', { size: 40 })]), { hoehe: 2160 })).includes('schrift_klein'));
  // reicht die Zeit bis zum Szenenende nicht, gibt es keine Abhilfe, aber einen Rat
  const spaet = P.qualitaet(szene([text(1, 'Sieben kurze Wörter stehen hier zum Lesen', { fx: { delay: 7 } })]))[0];
  assert.equal(spaet.regel, 'lesezeit');
  assert.equal(spaet.abhilfe, null);
  assert.match(spaet.text, /früher beginnen lassen/);
  // gesperrt gesetzte Schrift zählt als ein Wort
  assert.equal(P.wortzahl('K O D I N I T O O L S . C O M'), 1);
  assert.equal(P.wortzahl('  Ein  Tag am\nSee '), 4);
  assert.deepEqual(P.qualitaet(szene([text(1, 'K O D I N I T O O L S . C O M', { end53: 2 })])).filter((x) => x.regel === 'lesezeit'), []);
});

test('Ebenen ohne Wirkung: versteckt, leer, unsichtbar, zu kurz, ausserhalb. Abhilfe entfernt die Ebene', () => {
  const s = szene([
    text(1, 'Versteckt', { hidden: true }), text(2, '   '), text(3, 'Durchsichtig', { opacity: 0 }), text(4, 'Blitz', { fx: { delay: 2 }, end53: 2.05 }),
    text(5, 'Weit weg', { x: 5000 }), teilchen(6, 0), text(7, 'Gut sichtbar und lange genug'),
  ]);
  const b = P.qualitaet(s, { masse: { 5: [300, 96] } }).filter((x) => x.regel === 'ohne_wirkung');
  assert.deepEqual(b.map((x) => x.ebene).sort(), [1, 2, 3, 4, 5, 6]);
  assert.equal(b.find((x) => x.ebene === 1).stufe, 'hinweis', 'versteckt kann Absicht sein');
  assert.equal(b.find((x) => x.ebene === 5).stufe, 'warnung');
  for (const [nr, wort] of [[1, /ausgeblendet/], [2, /keinen Text/], [3, /Deckkraft 0/], [4, /nur 0\.05 s lang/], [5, /ganz ausserhalb/], [6, /keine Teilchen/]]) assert.match(b.find((x) => x.ebene === nr).text, wort);
  const neu = K.wendeAn(s, b.find((x) => x.ebene === 5).abhilfe.liste).szene;
  assert.deepEqual(neu.items.map((o) => o.id), [1, 2, 3, 4, 6, 7]);
  // eine wirkungslose Ebene bekommt keine weiteren Befunde
  assert.equal(P.qualitaet(s, { masse: { 5: [300, 96] } }).filter((x) => x.ebene === 5).length, 1);
});

test('Leere Abschnitte und harte Sprünge richten sich nach dem Drehbuch', () => {
  const regie = { abschnitte: [ab(1, 0, 3), ab(2, 3, 6, { uebergang: 'none' }), ab(3, 6, 8)] };
  const s = szene([text(1, 'Erster Teil mit Text', { end53: 3, abschnitt: 1 }), text(2, 'Zweiter Teil mit Text', { fx: { delay: 3 }, end53: 6 }), text(3, 'Versteckt', { hidden: true, fx: { delay: 6 } })], { regie });
  const b = P.qualitaet(s);
  const leer = b.find((x) => x.regel === 'abschnitt_leer');
  assert.deepEqual([leer.abschnitt, leer.ebene, leer.zeit, leer.abhilfe, leer.stufe], [3, null, 6, null, 'warnung']);
  assert.match(leer.text, /Im Abschnitt «Teil 3» \(6 s bis 8 s\) ist keine Ebene sichtbar/);
  const sprung = b.filter((x) => x.regel === 'sprung');
  assert.deepEqual(sprung.map((x) => [x.ebene, x.abschnitt]), [[1, 1], [2, 2]]);
  assert.match(sprung[0].text, /verschwindet bei 3 s ohne Abgang\.$/);
  assert.match(sprung[1].text, /erscheint bei 3 s ohne Auftritt\.$/, 'das Ende bei 6 s ist ein gewollter harter Schnitt');
  assert.equal(sprung[1].abschnitt, 2, 'ohne Zuordnung gilt der Abschnitt, in dem die Ebene beginnt');
  const fx = K.wendeAn(s, sprung[0].abhilfe.liste).szene.items[0].fx;
  assert.deepEqual([fx.exit, fx.tout, fx.entry], ['fade', 0.4, undefined]);
  // Auftritt, Buchstabeneffekt oder Keyframes gelten nicht als Sprung
  const ruhig = szene([text(1, 'Mit Auftritt und Abgang', { fx: { delay: 2, entry: 'fade', exit: 'fade', tin: 0.4, tout: 0.4 }, end53: 7 }), text(2, 'Buchstaben erscheinen hier', { fx: { delay: 2, letters: 'typewriter' }, end53: 7.5 })]);
  assert.deepEqual(P.qualitaet(ruhig).filter((x) => x.regel === 'sprung'), []);
  // Warnungen vor Hinweisen, dann nach Zeit
  assert.deepEqual(b.map((x) => x.stufe), [...b.filter((x) => x.stufe === 'warnung').map(() => 'warnung'), ...b.filter((x) => x.stufe === 'hinweis').map(() => 'hinweis')]);
});

test('Leistung: Teilchen gleichzeitig und je Ebene, Abhilfe hält die Grenze ein', () => {
  const s = szene([teilchen(1, 500, { end53: 4 }), teilchen(2, 400, { fx: { delay: 2 } }), teilchen(3, 100, { fx: { delay: 6 } }), teilchen(4, 600, { hidden: true })]);
  const { befunde, kennzahlen } = P.leistung(s);
  assert.deepEqual(regeln(befunde), ['partikel_gleich', 'partikel', 'partikel']);
  assert.deepEqual([kennzahlen.partikel, kennzahlen.partikelZeit], [900, 2]);
  assert.match(befunde[0].text, /Bei 2 s fliegen 900 Teilchen aus 2 Ebenen gleichzeitig/);
  const neu = K.wendeAn(s, befunde[0].abhilfe.liste).szene;
  assert.deepEqual(neu.items.map((o) => o.p.count), [333, 266, 100, 600]);
  assert.ok(P.leistung(neu).kennzahlen.partikel <= P.GRENZEN.partikelGleich);
  assert.equal(K.wendeAn(s, befunde[1].abhilfe.liste).szene.items[0].p.count, 300);
  assert.equal(JSON.stringify(s.items.map((o) => o.p.count)), '[500,400,100,600]', 'die Szene selbst bleibt unverändert');
});

test('Leistung: grosse Bilder, gleichzeitige Masken und Lichteffekte', () => {
  const gross = [{ name: 'foto.jpg', breite: 6000, hoehe: 4000 }];
  const s = szene([bild(1, 500), bild(2, 800, { fx: { delay: 0, zoom: 150 } })]);
  const b = P.leistung(s, { bilder: gross });
  assert.deepEqual(regeln(b.befunde), ['bild_gross']);
  assert.equal(b.befunde[0].ebene, 2, 'gemeldet wird einmal, an der Ebene mit der grössten Darstellung');
  assert.match(b.befunde[0].text, /6000 × 4000 px, gezeigt wird es höchstens 1200 px breit\. Eine Fassung mit etwa 1800 px/);
  assert.equal(b.kennzahlen.bilderGross, 1);
  assert.deepEqual(P.leistung(szene([bild(1, 3500)]), { bilder: gross }).befunde, [], 'fast in voller Grösse gezeigt');
  assert.deepEqual(P.leistung(szene([bild(1, 300)]), { bilder: [{ breite: 1600, hoehe: 1200 }] }).befunde, [], 'kleines Bild');
  assert.deepEqual(P.leistung(szene([bild(1, 300)])).befunde, [], 'ohne Angaben zu den Bildern keine Aussage');

  const m = szene(Array.from({ length: 5 }, (_, i) => text(i + 1, 'Zeile ' + i, { fx: { delay: 2, entry: 'iris', tin: 1, glow: 20 } })));
  const l = P.leistung(m);
  assert.deepEqual(regeln(l.befunde), ['masken', 'licht']);
  assert.deepEqual([l.kennzahlen.masken, l.kennzahlen.licht], [5, 5]);
  assert.match(l.befunde[0].abhilfe.titel, /^Bei 2 Ebenen die Maske durch Überblenden ersetzen/);
  const neu = K.wendeAn(m, l.befunde[0].abhilfe.liste).szene;
  assert.deepEqual(neu.items.map((o) => o.fx.entry), ['iris', 'iris', 'iris', 'fade', 'fade']);
  assert.equal(P.leistung(neu).kennzahlen.masken, 3);
  assert.equal(l.befunde[1].abhilfe, null);
  // Masken nacheinander stören nicht
  const folge = szene(Array.from({ length: 5 }, (_, i) => text(i + 1, 'Zeile ' + i, { fx: { delay: i * 1.2, entry: 'wipeL', tin: 1 } })));
  assert.equal(P.leistung(folge).kennzahlen.masken, 1);
});

test('Exportzeit: nur mit gemessener Zeit je Bild, Kennzeile in Klartext', () => {
  const s = szene([text(1, 'Guten Tag zusammen')]);
  const ohne = P.leistung(s).kennzahlen;
  assert.deepEqual([ohne.bilder, ohne.bildMs, ohne.exportSekunden], [240, null, null]);
  assert.match(P.kennzeile(ohne), /Exportzeit nicht gemessen$/);
  const mit = P.leistung(s, { bildMs: 200, fps: 25 }).kennzahlen;
  assert.deepEqual([mit.bilder, mit.bildMs, mit.exportSekunden], [200, 200, 60]);
  assert.equal(P.kennzeile(mit), 'Teilchen gleichzeitig höchstens 0 · Masken 0 · Lichteffekte 0 · grosse Bilder 0 · Export etwa 1 min für 200 Bilder (gemessen 200 ms je Bild, mit Zuschlag)');
  assert.equal(P.leistung(s, { bildMs: NaN }).kennzahlen.exportSekunden, null);
  assert.deepEqual([P.dauerText(45), P.dauerText(130), P.dauerText(120)], ['45 s', '2 min 10 s', '2 min']);
});

test('zeilen: Befunde als Text für die Anfrage, mit Nummern von Ebene und Abschnitt', () => {
  const regie = { abschnitte: [ab(1, 0, 4), ab(2, 4, 8)] };
  const z = P.zeilen(P.qualitaet(szene([text(7, 'Kurz', { size: 12, abschnitt: 1, end53: 4 })], { regie })));
  assert.ok(z.some((t) => /^Hinweis · Schrift sehr klein: .*\(Ebene nr 7\) \(Abschnitt nr 1\)$/.test(t)), z.join('\n'));
  assert.ok(z.some((t) => /^Warnung · Abschnitt ohne Inhalt: .*\(Abschnitt nr 2\)$/.test(t)));
  assert.equal(P.zeilen(Array.from({ length: 50 }, () => ({ stufe: 'hinweis', titel: 't', text: 'x', ebene: null, abschnitt: null })), 5).length, 5);
});

// ── Szene verbessern: Regeln in ki82.js ─────────────────────────────────────────

const e = (art, ebene, x = {}) => ({ art, ebene, felder: [], schluessel: [], vorlage: '', ...x });
const f = (name, wert) => ({ name, wert: String(wert) });
const V = (titel, dringlichkeit, abschnitt, aenderungen = [], grund = 'Weil es besser wirkt.') => ({ titel, grund, abschnitt, dringlichkeit, aenderungen });

test('Aufgabe verbessern: Schema, Anfrage mit Befunden und Text der Nachricht', () => {
  assert.ok(K.AUFGABEN.includes('verbessern'));
  assert.deepEqual(K.DRINGLICH, ['hoch', 'mittel', 'niedrig']);
  const v = K.SCHEMA_BESSER.properties.vorschlaege.items;
  assert.equal(K.SCHEMA_BESSER.additionalProperties, false);
  assert.deepEqual(K.SCHEMA_BESSER.required, ['antwort', 'vorschlaege']);
  assert.deepEqual(v.required, ['titel', 'grund', 'abschnitt', 'dringlichkeit', 'aenderungen']);
  assert.equal(v.additionalProperties, false);
  assert.deepEqual(v.properties.dringlichkeit.enum, K.DRINGLICH);
  assert.equal(v.properties.aenderungen, K.SCHEMA.properties.aenderungen, 'jeder Vorschlag trägt eine Änderungsliste in derselben Form');
  const sz = K.beschreibe(szene([text(1, 'Titel')]));
  const a = K.pruefeAnfrage({ art: 'verbessern', szene: sz, befunde: ['  Warnung ·  Text\nsteht zu kurz ', '', 'x'.repeat(900)] });
  assert.deepEqual(a.befunde.map((b) => b.length), [28, K.GRENZEN.befundText]);
  assert.equal(K.pruefeAnfrage({ art: 'verbessern', szene: sz, befunde: Array.from({ length: 90 }, (_, i) => 'Befund ' + i) }).befunde.length, K.GRENZEN.befunde);
  assert.deepEqual(K.pruefeAnfrage({ art: 'verbessern', szene: sz }).befunde, []);
  wirft(() => K.pruefeAnfrage({ art: 'verbessern', szene: sz, befunde: 'x' }), /Befunde ungültig/);
  wirft(() => K.pruefeAnfrage({ art: 'verbessern', szene: sz, befunde: [1] }), /Befunde ungültig/);
  wirft(() => K.pruefeAnfrage({ art: 'analyse', szene: sz, befunde: ['x'] }), /kennt keine Befunde/);
  const t = K.nachricht(a);
  for (const wort of ['höchstens 10 Verbesserungsvorschläge', 'für sich allein anwendbar', 'Befunde der lokalen Prüfung des Studios:', '- Warnung · Text steht zu kurz']) assert.ok(t.includes(wort), wort);
  assert.ok(K.nachricht({ ...a, stufe: 'assistent' }).includes('Die Listen aenderungen aller Vorschläge bleiben leer'));
  assert.ok(!K.nachricht({ ...a, befunde: [] }).includes('Befunde der lokalen Prüfung des Studios:'));
});

test('leseBesser: Form wird geprüft, höchstens zehn Vorschläge, Texte gekürzt', () => {
  const liste = [e('aendern', 1, { felder: [f('groesse', 120)] })];
  const b = K.leseBesser(JSON.stringify({ antwort: ' Solide. ', vorschlaege: [V('  Titel   grösser ', 'hoch', 1, liste), V('Hinweis', 'niedrig', 0)] }));
  assert.deepEqual(b, { antwort: 'Solide.', vorschlaege: [{ titel: 'Titel grösser', grund: 'Weil es besser wirkt.', abschnitt: 1, dringlichkeit: 'hoch', aenderungen: liste }, { titel: 'Hinweis', grund: 'Weil es besser wirkt.', abschnitt: 0, dringlichkeit: 'niedrig', aenderungen: [] }], gekuerzt: 0 });
  const viele = K.leseBesser(JSON.stringify({ antwort: '', vorschlaege: Array.from({ length: 14 }, (_, i) => V('Nr ' + i, 'mittel', 0)) }));
  assert.deepEqual([viele.vorschlaege.length, viele.gekuerzt], [10, 4]);
  assert.equal(K.leseBesser(JSON.stringify({ antwort: '', vorschlaege: [V('x'.repeat(300), 'hoch', 0, [], 'g'.repeat(2000))] })).vorschlaege[0].grund.length, 600);
  assert.equal(K.leseBesser('```json\n' + JSON.stringify({ antwort: 'a', vorschlaege: [] }) + '\n```').vorschlaege.length, 0);
  for (const [kaputt, muster] of [
    ['kein json', /nicht lesbar/], [JSON.stringify({ antwort: 'a' }), /erwartete Form/], [JSON.stringify({ antwort: 'a', vorschlaege: [V('x', 'sofort', 0)] }), /erwartete Form/],
    [JSON.stringify({ antwort: 'a', vorschlaege: [V('x', 'hoch', -1)] }), /erwartete Form/], [JSON.stringify({ antwort: 'a', vorschlaege: [V('  ', 'hoch', 0)] }), /ohne Titel/],
    [JSON.stringify({ antwort: 'a', vorschlaege: [V('x', 'hoch', 0, [{ art: 'zaubern', ebene: 1 }])] }), /unbekannten Eintrag/], [JSON.stringify({ antwort: 'a', vorschlaege: [{ ...V('x', 'hoch', 0), aenderungen: 'viel' }] }), /erwartete Form/],
    [JSON.stringify({ antwort: 'a', vorschlaege: Array.from({ length: 101 }, () => V('x', 'hoch', 0)) }), /zu viele Verbesserungen/],
  ]) wirft(() => K.leseBesser(kaputt), muster);
  // leseAntwort arbeitet unverändert
  assert.deepEqual(K.leseAntwort(JSON.stringify({ antwort: 'a', aenderungen: liste })), { antwort: 'a', aenderungen: liste });
});

test('abdruck: ändert sich nur, wenn sich etwas ändert, worauf sich die Liste stützt', () => {
  const s = szene([text(1, 'Titel'), text(2, 'Zeile'), text(3, 'Fuss')]);
  const liste = [e('aendern', 1, { felder: [f('groesse', 120)] }), e('effekt', 1, { felder: [f('glow', 20)] })];
  const a = K.abdruck(s, liste);
  assert.equal(typeof a, 'string');
  assert.equal(K.abdruck(structuredClone(s), liste), a);
  const andere = structuredClone(s); andere.items[1].x = 5; andere.items.push(text(4, 'Neu')); andere.bg.one = '#000000'; andere.camera = { keys: [] };
  assert.equal(K.abdruck(andere, liste), a, 'andere Ebenen, Hintergrund und Kamera berühren den Vorschlag nicht');
  const selbe = structuredClone(s); selbe.items[0].color = '#ffd68d';
  assert.notEqual(K.abdruck(selbe, liste), a, 'die genannte Ebene wurde geändert');
  const weg = structuredClone(s); weg.items.shift();
  assert.notEqual(K.abdruck(weg, liste), a, 'die genannte Ebene gibt es nicht mehr');
  const laenger = structuredClone(s); laenger.seconds = 12;
  assert.notEqual(K.abdruck(laenger, liste), a, 'Zeiten hängen an der Szenendauer');
  // Szene und Kamera
  const bg = structuredClone(s); bg.bg.one = '#000000';
  assert.notEqual(K.abdruck(bg, [e('szene', 0, { felder: [f('farbe1', '#111111')] })]), K.abdruck(s, [e('szene', 0, { felder: [f('farbe1', '#111111')] })]));
  const kam = structuredClone(s); kam.camera = { keys: [] };
  assert.notEqual(K.abdruck(kam, [e('kamera', 0)]), K.abdruck(s, [e('kamera', 0)]));
  // neue Ebenen und Reihenfolge stützen sich auf die Reihe der Ebenen
  const neu = [e('text_neu', 1001, { felder: [f('text', 'Neu')] })];
  const mehr = structuredClone(s); mehr.items.push(text(4, 'Dazu'));
  assert.notEqual(K.abdruck(mehr, neu), K.abdruck(s, neu));
  const belegt = structuredClone(s); belegt.items[2].id = 1001;
  assert.notEqual(K.abdruck(belegt, neu), K.abdruck(s, neu), 'die neue Nummer ist inzwischen vergeben');
  // ein übernommener Vorschlag macht einen zweiten zur selben Ebene veraltet
  const zweiter = [e('aendern', 1, { felder: [f('farbe', '#ffd68d')] })], vorher = K.abdruck(s, zweiter);
  assert.notEqual(K.abdruck(K.wendeAn(s, liste).szene, zweiter), vorher);
  assert.equal(K.abdruck(K.wendeAn(s, [e('aendern', 2, { felder: [f('x', 100)] })]).szene, zweiter), vorher);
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
function rufe(url, pfad, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((ok, bad) => {
    const req = http.request(url + pfad, { method, headers }, (res) => {
      let t = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (t += c));
      res.on('end', () => { let json = null; try { json = JSON.parse(t); } catch {} ok({ status: res.statusCode, json, text: t }); });
    });
    req.on('error', bad);
    req.end(body);
  });
}
const kopf = (url) => ({ Origin: url, 'X-Studio': '6', 'Content-Type': 'application/json' });
const api = (daten) => ({ ok: true, status: 200, json: async () => daten });
const antwort = (inhalt, extra = {}) => ({ model: 'claude-sonnet-5-5', content: [{ type: 'text', text: typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt) }], stop_reason: 'end_turn', usage: { input_tokens: 60, output_tokens: 30 }, ...extra });

test('POST /ki/szene mit verbessern: eigenes Schema, grosser Rahmen, Vorschläge in der Antwort, Stufe Assistent ohne Listen', async () => {
  const ruempfe = [];
  const liste = [e('aendern', 1, { felder: [f('groesse', 120)] })];
  let naechste = () => api(antwort({ antwort: 'Solide.', vorschlaege: [V('Titel grösser', 'hoch', 0, liste), V('Hinweis', 'niedrig', 0)] }));
  const s = await starte({ konfig: () => ({ key: KEY, modell: 'claude-sonnet-5-5' }), fetch: async (url, o) => { ruempfe.push(JSON.parse(o.body)); return naechste(); } });
  try {
    const sz = K.beschreibe(szene([text(1, 'Titel')]));
    const sende = (extra) => rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ art: 'verbessern', szene: sz, befunde: ['Warnung · Text steht zu kurz'], ...extra }) });
    const r = await sende({});
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { text: 'Solide.', aenderungen: [], modell: 'claude-sonnet-5-5', stopp: 'end_turn', tokens: { ein: 60, aus: 30 }, vorschlaege: [V('Titel grösser', 'hoch', 0, liste), V('Hinweis', 'niedrig', 0)], gekuerzt: 0 });
    assert.ok(!r.text.includes(KEY));
    assert.deepEqual(ruempfe[0].output_config, { effort: 'medium', format: { type: 'json_schema', schema: K.SCHEMA_BESSER } });
    assert.equal(ruempfe[0].max_tokens, ki.GRENZEN.erstellenTokens);
    assert.deepEqual(ruempfe[0].system, [{ type: 'text', text: K.systemText(), cache_control: { type: 'ephemeral' } }], 'Vorgabetext bleibt derselbe');
    assert.ok(ruempfe[0].messages[0].content.at(-1).text.includes('- Warnung · Text steht zu kurz'));
    // die gelieferte Liste lässt sich anwenden
    assert.equal(K.wendeAn(szene([text(1, 'Titel')]), r.json.vorschlaege[0].aenderungen).szene.items[0].size, 120);
    const a = await sende({ stufe: 'assistent' });
    assert.deepEqual(a.json.vorschlaege.map((v) => [v.titel, v.aenderungen.length]), [['Titel grösser', 0], ['Hinweis', 0]]);
    // andere Aufgaben bleiben beim bisherigen Schema und liefern keine Vorschläge
    naechste = () => api(antwort({ antwort: 'Gut.', aenderungen: [] }));
    const an = await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ art: 'analyse', szene: sz }) });
    assert.ok(!('vorschlaege' in an.json));
    assert.deepEqual(ruempfe.at(-1).output_config.format.schema, K.SCHEMA);
    // unlesbare Antwort, abgeschnittene Antwort, ungültige Anfrage
    naechste = () => api(antwort({ antwort: 'x', aenderungen: [] }));
    const kaputt = await sende({});
    assert.equal(kaputt.status, 502);
    assert.match(kaputt.json.error, /erwartete Form/);
    naechste = () => api(antwort('{"antwort":"x","vorschl', { stop_reason: 'max_tokens' }));
    const schnitt = await sende({});
    assert.deepEqual([schnitt.status, schnitt.json.stopp, schnitt.json.aenderungen], [200, 'max_tokens', []]);
    const n = ruempfe.length;
    const falsch = await sende({ befunde: [5] });
    assert.equal(falsch.status, 400);
    assert.equal(ruempfe.length, n, 'ungültige Anfragen erreichen die API nicht');
  } finally {
    await s.stop();
  }
});

test('Einbindung 9.3: Datei, Knöpfe, Liste, Version und Anleitung', () => {
  const html = require('../testhilfe/seite.cjs')('szene');
  const srv = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.match(html, /<script src=\/pruef93\.js><\/script>/);
  assert.match(srv, /'\/pruef93\.js'/);
  for (const id of ['pruefQ93', 'pruefL93', 'regBesser93', 'kenn93', 'befunde93', 'befKopf93', 'befLeer93', 'befListe93']) assert.match(html, new RegExp('id=' + id + '[ >]'), id);
  for (const wort of ['P93.qualitaet(', 'P93.leistung(', 'P93.zeilen(', 'K82.abdruck(', "frage82('verbessern')", 'veraltet93']) assert.ok(html.includes(wort), wort);
  assert.match(html, /\$\('pruefQ93'\)\.disabled=\$\('pruefL93'\)\.disabled=lauf\|\|!!vor82;/, 'die lokalen Prüfungen hängen nicht an der KI');
  assert.match(html, /function rechne82\(v\)\{\n if\(v\.aus93&&v\.aus93\.abdruck!==K82\.abdruck\(S,v\.liste\)\)throw/, 'ein veralteter Eintrag wird vor dem Anwenden abgelehnt');
  assert.ok(!/befListe93[^\n]*innerHTML/.test(html), 'Texte der KI werden nur als Text eingesetzt');
  const quelle = fs.readFileSync(path.join(wurzel, 'pruef93.js'), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|require\('(node:)?(http|https|fs)'\)|document\.|window\./.test(quelle), 'pruef93.js rechnet nur: kein Netz, keine Dateien, keine Seite');
  assert.ok(!quelle.includes('ß'));
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /ETAPPE 9\.3/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Etappe 9\.3/);
});
