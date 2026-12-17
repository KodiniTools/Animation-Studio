'use strict';
// Etappe 9.0 · Drehbuch: Regeln ohne Browser, ohne Netz und ohne KI.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../regie90.js');
const E = require('../effekte6.js');

const wurzel = path.join(__dirname, '..');
const ebene = (id, start, ende, extra = {}) => ({ id, x: 960, y: 540, r: 0, opacity: 100, text: 'E' + id, size: 80, color: '#ffffff', font: 0, fx: { delay: start }, end53: ende, ...extra });
const szene = () => ({ items: [ebene(1, 0, null), ebene(2, 0, 3), ebene(3, 3, 6), ebene(4, 6.5, null)], seconds: 9, id: 0, bg: { mode: 'flat', one: '#09192a', two: '#164d6a', pic: 0 } });
/** Szene mit drei Abschnitten 0–3, 3–6, 6–9 und zugeordneten Ebenen 2, 3, 4. */
function drei() {
  const s = szene();
  R.anlegen(s); R.teilen(s, 3); R.teilen(s, 6);
  R.zuordnenNachZeit(s);
  return s;
}
const zeiten = (s) => s.regie.abschnitte.map((a) => [a.id, a.start, a.ende]);
const wirft = (fn, muster) => assert.throws(fn, (e) => e instanceof R.RegieFehler && muster.test(e.message), String(muster));

test('Drehbuch anlegen: ein Abschnitt über die ganze Szene, gültig, kein zweites', () => {
  const s = szene();
  assert.equal(R.pruefe(undefined, 9), true, 'Szene ohne Drehbuch ist gültig');
  const a = R.anlegen(s);
  assert.deepEqual([a.id, a.name, a.start, a.ende, a.kamera, a.uebergang, a.blende], [1, 'Abschnitt 1', 0, 9, 'ruhig', 'fade', 0.6]);
  assert.ok(R.pruefe(s.regie, 9) && R.pruefeZuordnung(s));
  wirft(() => R.anlegen(s), /schon ein Drehbuch/);
});

test('Teilen: lückenlos, neue Nummer, Ebenen im hinteren Teil wechseln mit', () => {
  const s = szene();
  R.anlegen(s);
  for (const o of s.items) o.abschnitt = 1;
  const neu = R.teilen(s, 3.004);
  assert.deepEqual(zeiten(s), [[1, 0, 3], [2, 3, 9]]);
  assert.equal(neu.name, 'Abschnitt 2');
  assert.deepEqual(s.items.map((o) => o.abschnitt), [1, 1, 2, 2], 'Ebenen, die ab 3 s beginnen, gehören zum neuen Abschnitt');
  R.teilen(s, 6);
  assert.deepEqual(zeiten(s), [[1, 0, 3], [2, 3, 6], [3, 6, 9]]);
  assert.ok(R.pruefe(s.regie, 9) && R.pruefeZuordnung(s));
  wirft(() => R.teilen(s, 3), /am Rand/);
  wirft(() => R.teilen(s, 8.99), /am Rand/);
  wirft(() => R.teilen(s, NaN), /Zeitpunkt/);
  const voll = szene(); R.anlegen(voll);
  for (let i = 1; i < R.GRENZEN.abschnitte; i++) R.teilen(voll, i * 0.4);
  assert.equal(voll.regie.abschnitte.length, 20);
  wirft(() => R.teilen(voll, 8.5), /Mehr als 20/);
  wirft(() => R.teilen(szene(), 2), /noch kein Drehbuch/);
});

test('Abschnitt an einer Zeit: die Grenze gehört zum folgenden Abschnitt', () => {
  const s = drei();
  assert.deepEqual([0, 2.99, 3, 5.999, 6, 9, 99].map((t) => R.bei(s.regie, t).id), [1, 1, 2, 2, 3, 3, 3]);
  assert.equal(R.bei(null, 1), null);
});

test('Verbinden und Löschen: Zeit geht an den Nachbarn, Ebenen bleiben erhalten', () => {
  let s = drei();
  s.regie.abschnitte[0].text = 'Hallo'; s.regie.abschnitte[1].text = 'Welt'; s.regie.abschnitte[1].uebergang = 'iris';
  R.verbinden(s, 1);
  assert.deepEqual(zeiten(s), [[1, 0, 6], [3, 6, 9]]);
  assert.deepEqual([s.regie.abschnitte[0].text, s.regie.abschnitte[0].uebergang], ['Hallo\nWelt', 'iris'], 'der Übergang an der verbleibenden Grenze bleibt');
  assert.deepEqual(s.items.map((o) => o.abschnitt), [undefined, 1, 1, 3]);
  wirft(() => R.verbinden(s, 3), /keinen Nachfolger/);

  s = drei();
  R.loeschen(s, 2);
  assert.deepEqual(zeiten(s), [[1, 0, 6], [3, 6, 9]]);
  assert.deepEqual(s.items.map((o) => [o.id, o.abschnitt]), [[1, undefined], [2, 1], [3, undefined], [4, 3]], 'Ebene 3 bleibt und ist frei');
  R.loeschen(s, 1);
  assert.deepEqual(zeiten(s), [[3, 0, 9]]);
  assert.equal(R.loeschen(s, 3), null);
  assert.ok(!('regie' in s) && s.items.every((o) => !('abschnitt' in o)) && s.items.length === 4, 'letzter Abschnitt: Drehbuch entfernt, Ebenen unverändert');
  wirft(() => R.loeschen(drei(), 99), /Abschnitt 99 gibt es nicht/);
});

test('Grenze verschieben: bleibt zwischen den Nachbarn, Ebenen unverändert', () => {
  const s = drei(), vorher = JSON.stringify(s.items);
  assert.equal(R.grenze(s, 1, 4.1274), 4.127, 'auf Millisekunden, damit ein Marker genau getroffen wird');
  assert.deepEqual(zeiten(s), [[1, 0, 4.127], [2, 4.127, 6], [3, 6, 9]]);
  assert.equal(R.grenze(s, 1, 99), 5.95, 'nicht über den nächsten Abschnitt hinaus');
  assert.equal(R.grenze(s, 1, -5), 0.05);
  assert.ok(R.pruefe(s.regie, 9));
  assert.equal(JSON.stringify(s.items), vorher);
  wirft(() => R.grenze(s, 3, 7), /Szenenende/);
});

test('Tauschen: Abschnitte wechseln den Platz, ihre Ebenen wandern zeitlich mit', () => {
  const s = drei();
  s.regie.abschnitte[0].uebergang = 'iris';
  R.grenze(s, 2, 7); // 0–3, 3–7, 7–9
  s.items[3].fx.delay = 7.5;
  R.tauschen(s, 2, -1); // Abschnitt 2 (4 s) nach vorn
  assert.deepEqual(zeiten(s), [[2, 0, 4], [1, 4, 7], [3, 7, 9]]);
  assert.deepEqual(s.items.map((o) => [o.id, o.fx.delay, o.end53]), [[1, 0, null], [2, 4, 7], [3, 0, 3], [4, 7.5, null]], 'freie Ebene 1 und Abschnitt 3 bleiben');
  assert.equal(s.regie.abschnitte[0].uebergang, 'iris', 'der Übergang bleibt an der ersten Grenze');
  assert.ok(R.pruefe(s.regie, 9));
  R.tauschen(s, 1, 1); // Abschnitt 1 hinter Abschnitt 3
  assert.deepEqual(zeiten(s), [[2, 0, 4], [3, 4, 6], [1, 6, 9]]);
  assert.deepEqual(s.items.map((o) => [o.id, o.fx.delay, o.end53]), [[1, 0, null], [2, 6, null], [3, 0, 3], [4, 4.5, 6]], 'eine Ebene bis zum Szenenende endet nach dem Tausch am Ende ihres Abschnitts');
  wirft(() => R.tauschen(s, 2, -1), /schon der erste/);
  wirft(() => R.tauschen(s, 1, 1), /schon der letzte/);
});

test('Dauer ändern: Abschnitte behalten ihren Anteil, bei zu kurzer Szene werden alle gleich lang', () => {
  const s = drei();
  s.seconds = 18; R.dauer(s, 9, 18);
  assert.deepEqual(zeiten(s), [[1, 0, 6], [2, 6, 12], [3, 12, 18]]);
  s.seconds = 5; R.dauer(s, 18, 5);
  assert.deepEqual(zeiten(s), [[1, 0, 1.67], [2, 1.67, 3.33], [3, 3.33, 5]]);
  assert.ok(R.pruefe(s.regie, 5));
  const eng = szene(); R.anlegen(eng);
  for (let i = 1; i < 20; i++) R.teilen(eng, i * 0.06);
  eng.seconds = 1; R.dauer(eng, 9, 1);
  assert.ok(R.pruefe(eng.regie, 1), 'zwanzig Abschnitte passen in eine Sekunde');
  assert.equal(eng.regie.abschnitte[0].ende, 0.05);
  const ohne = szene(); R.dauer(ohne, 9, 4); assert.ok(!('regie' in ohne));
});

test('Zuordnen: von Hand, nach Zeit, Lösen; Ebenen über mehrere Abschnitte bleiben frei', () => {
  const s = szene(); R.anlegen(s); R.teilen(s, 3); R.teilen(s, 6);
  assert.equal(R.zuordnenNachZeit(s), 3);
  assert.deepEqual(s.items.map((o) => o.abschnitt), [undefined, 1, 2, 3]);
  assert.equal(R.zuordnenNachZeit(s), 0, 'zweiter Lauf ändert nichts');
  R.zuordnen(s, 1, 2);
  assert.deepEqual(R.ebenen(s, 2).map((o) => o.id), [1, 3]);
  R.zuordnen(s, 1, null);
  assert.ok(!('abschnitt' in s.items[0]));
  wirft(() => R.zuordnen(s, 99, 1), /Ebene 99/);
  wirft(() => R.zuordnen(s, 1, 99), /Abschnitt 99/);
  assert.ok(R.pruefeZuordnung(s));
});

test('Übergang anwenden: Überblenden, Schieben, Maske und harter Schnitt setzen Zeiten und Effekte', () => {
  let s = drei();
  let r = R.uebergangAnwenden(s, 1);
  assert.deepEqual(r, { geht: 1, kommt: 1, zeit: 3, art: 'fade' });
  const [, e2, e3] = s.items;
  assert.deepEqual([e2.fx.delay, e2.end53, e2.fx.exit, e2.fx.tout], [0, 3.3, 'fade', 0.6], 'gehende Ebene läuft eine halbe Blende über die Grenze');
  assert.deepEqual([e3.fx.delay, e3.end53, e3.fx.entry, e3.fx.tin], [2.7, 6, 'fade', 0.6], 'kommende Ebene beginnt eine halbe Blende vorher');

  s = drei(); R.setzen(s, 2, 'uebergang', 'push'); R.setzen(s, 2, 'blende', 1);
  R.uebergangAnwenden(s, 2);
  assert.deepEqual([s.items[2].fx.exit, s.items[2].end53, s.items[3].fx.entry, s.items[3].fx.delay, s.items[3].fx.tin], ['left', 6.5, 'right', 5.5, 1]);

  s = drei(); R.setzen(s, 1, 'uebergang', 'iris');
  R.uebergangAnwenden(s, 1);
  assert.deepEqual([s.items[1].fx.exit, s.items[2].fx.entry], ['none', 'iris'], 'bei einer Maske deckt die kommende Ebene die gehende ab');
  assert.ok(E.ist_maske(s.items[2].fx.entry));

  s = drei(); R.setzen(s, 1, 'uebergang', 'none'); s.items[1].fx.exit = 'fade'; s.items[2].fx.entry = 'fade';
  R.uebergangAnwenden(s, 1);
  assert.deepEqual([s.items[1].end53, s.items[1].fx.exit, s.items[2].fx.delay, s.items[2].fx.entry], [3, 'none', 3, 'none']);

  s = drei(); R.setzen(s, 1, 'blende', 3); R.grenze(s, 1, 1); // Abschnitt 1 ist nur 1 s lang
  R.uebergangAnwenden(s, 1);
  assert.equal(s.items[1].fx.tout, 1, 'die Blende ist nie länger als der kürzere Abschnitt');

  wirft(() => R.uebergangAnwenden(drei(), 3), /keinen Übergang/);
  const leer = szene(); R.anlegen(leer); R.teilen(leer, 3);
  wirft(() => R.uebergangAnwenden(leer, 1), /keine Ebenen zugeordnet/);
});

test('Kamera anwenden: zwei Punkte je Abschnitt, Punkte ausserhalb bleiben, Ergebnis gültig', () => {
  const s = drei();
  s.camera = { keys: [{ t: 1, x: 5, y: 5, z: 120, r: 0, e: 'soft' }, { t: 4, x: 0, y: 0, z: 100, r: 0, e: 'soft' }, { t: 8, x: 9, y: 0, z: 100, r: 0, e: 'soft' }], shake: 3 };
  R.setzen(s, 2, 'kamera', 'heran');
  assert.equal(R.kameraAnwenden(s, 2), 4);
  assert.deepEqual(s.camera.keys.map((k) => [k.t, k.z]), [[1, 120], [3, 100], [5.98, 112], [8, 100]]);
  assert.equal(s.camera.shake, 3, 'übrige Kameraeinstellungen bleiben');
  R.setzen(s, 3, 'kamera', 'links'); R.kameraAnwenden(s, 3);
  assert.deepEqual(s.camera.keys.slice(-2).map((k) => [k.t, k.x, k.z]), [[6, 70, 110], [9, -70, 110]], 'der letzte Abschnitt endet genau am Szenenende');
  assert.ok(E.pruefeKamera(s.camera, 9));
  for (const v of Object.keys(R.KAMERA)) { const [p, q] = R.fahrt(v); assert.ok([p, q].every((k) => k.z >= 100 && Math.abs(k.x) <= 70 && Math.abs(k.y) <= 70), v); }
  const ohne = drei(); R.kameraAnwenden(ohne, 1);
  assert.deepEqual(ohne.camera.keys.map((k) => [k.t, k.z]), [[0, 100], [2.98, 100]]);
});

test('Felder setzen: nur bekannte Felder und erlaubte Werte', () => {
  const s = drei();
  R.setzen(s, 1, 'name', '  Auftakt '); R.setzen(s, 1, 'absicht', 'Logo erscheint'); R.setzen(s, 1, 'text', 'Kodini\nTools'); R.setzen(s, 1, 'blende', 99);
  assert.deepEqual([s.regie.abschnitte[0].name, s.regie.abschnitte[0].absicht, s.regie.abschnitte[0].text, s.regie.abschnitte[0].blende], ['Auftakt', 'Logo erscheint', 'Kodini\nTools', 3]);
  wirft(() => R.setzen(s, 1, 'name', '   '), /Name/);
  wirft(() => R.setzen(s, 1, 'name', 'x'.repeat(61)), /Name/);
  wirft(() => R.setzen(s, 1, 'text', 'x'.repeat(501)), /höchstens 500/);
  wirft(() => R.setzen(s, 1, 'kamera', 'kreisen'), /Kameravorgabe/);
  wirft(() => R.setzen(s, 1, 'uebergang', 'explosion'), /Übergang/);
  wirft(() => R.setzen(s, 1, 'blende', 'x'), /Dauer des Übergangs/);
  wirft(() => R.setzen(s, 1, 'start', 2), /unbekannt/);
  assert.ok(R.pruefe(s.regie, 9));
});

test('Prüfung lehnt beschädigte Drehbücher ab', () => {
  const gut = () => drei().regie;
  const kaputt = (aendern) => { const r = gut(); aendern(r); return R.pruefe(r, 9); };
  assert.equal(R.pruefe(gut(), 9), true);
  assert.equal(R.pruefe(gut(), 10), false, 'endet nicht mit der Szene');
  assert.equal(R.pruefe({}, 9), false);
  assert.equal(R.pruefe({ abschnitte: [] }, 9), false);
  assert.equal(R.pruefe([], 9), false);
  assert.equal(kaputt((r) => { r.abschnitte[1].start = 3.5; }), false, 'Lücke');
  assert.equal(kaputt((r) => { r.abschnitte[1].id = 1; }), false, 'doppelte Nummer');
  assert.equal(kaputt((r) => { r.abschnitte[0].id = 0; }), false);
  assert.equal(kaputt((r) => { r.abschnitte[0].name = ''; }), false);
  assert.equal(kaputt((r) => { r.abschnitte[0].kamera = 'toString'; }), false);
  assert.equal(kaputt((r) => { r.abschnitte[0].uebergang = '__proto__'; }), false);
  assert.equal(kaputt((r) => { r.abschnitte[0].blende = 0; }), false);
  assert.equal(kaputt((r) => { r.abschnitte[0].text = 5; }), false);
  assert.equal(kaputt((r) => { r.abschnitte[0].ende = NaN; }), false);
  assert.equal(kaputt((r) => { r.abschnitte.push(null); }), false);
});

test('Bereinigen: beschädigtes Drehbuch wird entfernt, die Szene bleibt', () => {
  const gut = drei(), vorher = JSON.stringify(gut);
  assert.equal(R.bereinige(gut), false);
  assert.equal(JSON.stringify(gut), vorher, 'gültige Szene bleibt unberührt');
  const alt = szene(), altText = JSON.stringify(alt);
  assert.equal(R.bereinige(alt), false);
  assert.equal(JSON.stringify(alt), altText, 'Szene ohne Drehbuch bleibt unberührt');
  const a = drei(); a.regie.abschnitte[1].start = 4;
  assert.equal(R.bereinige(a), true);
  assert.ok(!('regie' in a) && a.items.length === 4 && a.items.every((o) => !('abschnitt' in o)));
  const b = drei(); b.items[0].abschnitt = 77;
  assert.equal(R.bereinige(b), true, 'Zuordnung zu einem fehlenden Abschnitt');
  const c = szene(); c.items[0].abschnitt = 1;
  assert.equal(R.bereinige(c), true, 'Zuordnung ohne Drehbuch');
  assert.ok(!('abschnitt' in c.items[0]));
  assert.equal(R.bereinige(null), false);
});

test('Drehbuch arbeitet ohne Netz und ohne KI: keine Abhängigkeit zu ki82, fetch oder Browser', () => {
  const text = fs.readFileSync(path.join(wurzel, 'regie90.js'), 'utf8');
  assert.ok(!/ki82|ki\.cjs|fetch\(|XMLHttpRequest|document\.|window\.|indexedDB|localStorage/.test(text));
  assert.deepEqual(Object.keys(R.UEBERGAENGE), Object.keys(E.FOLGE_UEBERGAENGE), 'dieselben Übergänge wie die Bilderfolge');
});

test('Einbindung 9.0: Szeneneditor, Server, Assistent, Version und Anleitung', () => {
  const html = require('../testhilfe/seite.cjs')('szene');
  const srv = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.match(html, /<script src=\/regie90\.js><\/script>\n<script src=\/ki82\.js>/, 'regie90.js wird vor ki82.js geladen');
  assert.match(srv, /'\/regie90\.js'/);
  for (const id of ['regieTab', 'regie90', 'regNeu90', 'regListe90', 'regTeilen90', 'regVerbinden90', 'regSpielen90', 'regVor90', 'regNach90', 'regWeg90', 'regName90', 'regAbsicht90', 'regText90', 'regKamera90', 'regKameraTun90', 'regUe90', 'regBlende90', 'regUeTun90', 'regEbenen90', 'regAuto90', 'regAus90']) assert.ok(html.includes('id=' + id), id);
  assert.match(html, /root\.append\(zeileBau90\(\)\)/, 'Zeile „Drehbuch“ in der Zeitleiste');
  // Seit 13.1 stehen die Regeln der Projektdatei in projekt131.js; szene.html ruft sie über inspect56 und unpack56 auf.
  const projekt = fs.readFileSync(path.join(__dirname, '..', 'projekt131.js'), 'utf8');
  assert.match(projekt, /gilt\(R90\.pruefe\(s\.regie, s\.seconds\)/, 'gespeicherte und importierte Szenen werden geprüft');
  assert.match(html, /const inspect56=P131\.pruefe/);
  assert.equal((html.match(/R90\.bereinige\(/g) || []).length + (projekt.match(/R90\.bereinige\(/g) || []).length, 2, 'beim Öffnen und beim Import wird ein beschädigtes Drehbuch entfernt');
  assert.match(html, /R90\.dauer\(S,old,S\.seconds\)/, 'Dauer der Szene führt das Drehbuch mit');
  assert.match(html, /try\{fn\(structuredClone\(S\)\)\}catch\(e\)\{note\(e\.message\);return false\}\n remember\(\);/, 'jede Änderung wird zuerst an einer Kopie geprüft und ist ein Rückgängig-Schritt');
  const regie = html.slice(html.indexOf('Etappe 9.0 · Drehbuch: Abschnitte'), html.indexOf('Etappe 8.2 · KI-Assistent: Reiter'));
  assert.ok(regie.length > 3000 && !/fetch\(|\/ki\//.test(regie), 'das Bedienfeld Drehbuch ruft weder den Server noch die KI');
  assert.match(html, /indexedDB\.open\('KodiniSzene51',2\)/, 'Datenbank bleibt bei Version 2');
  assert.match(fs.readFileSync(path.join(wurzel, 'ki82.js'), 'utf8'), /if \(neu\.regie && v !== alt\) R\.dauer\(neu, alt, v\);/);
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /^KODINI ANIMATION STUDIO · ETAPPE 9\.0/m);
});

test('Assistent und Drehbuch: eine neue Dauer aus einer Änderungsliste führt die Abschnitte mit', () => {
  const K = require('../ki82.js');
  const s = drei();
  const r = K.wendeAn(s, [{ art: 'szene', ebene: 0, felder: [{ name: 'dauer', wert: '18' }], schluessel: [], vorlage: '' }], {});
  assert.deepEqual(zeiten(r.szene), [[1, 0, 6], [2, 6, 12], [3, 12, 18]]);
  assert.deepEqual(zeiten(s), [[1, 0, 3], [2, 3, 6], [3, 6, 9]], 'Ausgangsszene bleibt unverändert');
  assert.ok(R.pruefe(r.szene.regie, 18) && R.pruefeZuordnung(r.szene));
});
