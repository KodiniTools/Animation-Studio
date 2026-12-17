'use strict';
// Etappe 9.2 · KI-Regisseur: Abschnitt umsetzen, Animation je Abschnitt, Zeiten abstimmen, Audioassistent
// und der Ablauf „Regie übernehmen“. Es wird keine echte Verbindung zur Claude API aufgebaut. Start: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const K = require('../ki82.js');
const R = require('../regie90.js');
const ki = require('../ki.cjs');

const wurzel = path.join(__dirname, '..');
const KEY = 'sk-test-geheim-92';
const szene = () => ({
  seconds: 8, id: 3, bg: { mode: 'grad', one: '#124766', two: '#020b1b', pic: 0 }, camera: null,
  items: [
    { id: 1, x: 960, y: 540, r: 0, opacity: 100, hidden: false, text: 'Titel', size: 100, color: '#ffffff', font: 0, fx: { delay: 0 }, end53: 3 },
    { id: 2, x: 400, y: 300, r: 0, opacity: 100, hidden: false, text: 'Mitte', size: 60, color: '#ffffff', font: 0, fx: { delay: 3.2 }, end53: 5.8 },
    { id: 3, x: 960, y: 700, r: 0, opacity: 100, hidden: false, text: 'Adresse', size: 40, color: '#ffffff', font: 0, fx: { delay: 6 } },
  ],
});
const ab = (nr, start, ende, extra = {}) => ({ nr, name: 'Teil ' + nr, start, ende, absicht: 'Absicht ' + nr, text: '', kamera: 'ruhig', uebergang: 'fade', blende: 0.6, ...extra });
const drei = () => [ab(1, 0, 3, { name: 'Auftakt', kamera: 'heran' }), ab(2, 3, 6, { name: 'Mitte', uebergang: 'iris', blende: 0.8 }), ab(3, 6, 8, { name: 'Schluss' })];
const mitDrehbuch = () => K.wendeRegieAn(szene(), 'storyboard', drei()).szene;
const e = (art, ebene, x = {}) => ({ art, ebene, felder: [], schluessel: [], vorlage: '', ...x });
const f = (name, wert) => ({ name, wert: String(wert) });
const wirft = (fn, muster) => assert.throws(fn, (err) => err instanceof K.KiRegelFehler && muster.test(err.message), String(muster));
const neuText = (nr, text, start, ende) => e('text_neu', nr, { felder: [f('text', text), f('start', start), f('ende', ende), f('y', 300)] });

test('Aufgaben 9.2: abschnitt, abstimmen und takt sind bekannt, Stufe Regisseur ist aktiv', () => {
  for (const a of ['abschnitt', 'abstimmen', 'takt']) assert.ok(K.AUFGABEN.includes(a), a);
  assert.deepEqual(K.AUFGABEN_ZEIT, ['abstimmen', 'takt']);
  assert.ok(K.STUFEN_AKTIV.includes('regisseur'));
  assert.deepEqual(K.REGIE_GRENZEN, { abschnitte: 12, wiederholungen: 3 });
  assert.ok(Object.isFrozen(K.REGIE_GRENZEN));
});

test('aufMarker: innere Grenzen rücken auf den nächsten Marker, zu weite oder zu enge Marker bleiben ohne Wirkung', () => {
  const s = mitDrehbuch();
  const bewegt = R.aufMarker(s, [0.5, 2.8, 6.9, 7.8]);
  assert.equal(bewegt.length, 1, '6.9 liegt weiter als 0,5 s von 6 entfernt');
  assert.deepEqual([bewegt[0].von, bewegt[0].nach], [3, 2.8]);
  assert.deepEqual(s.regie.abschnitte.map((a) => [a.start, a.ende]), [[0, 2.8], [2.8, 6], [6, 8]]);
  assert.ok(R.pruefe(s.regie, s.seconds));
  assert.ok(R.pruefeZuordnung(s));
  const t = mitDrehbuch();
  assert.deepEqual(R.aufMarker(t, [3, 6]), [], 'Grenzen liegen schon auf den Markern');
  assert.deepEqual(R.aufMarker(t, [0, 8, -1, NaN, 'x']), []);
  assert.deepEqual(R.aufMarker(t, null), []);
  const eng = K.wendeRegieAn(szene(), 'storyboard', [ab(1, 0, 0.6), ab(2, 0.6, 8)]).szene;
  assert.deepEqual(R.aufMarker(eng, [0.3]), [], 'der erste Abschnitt würde kürzer als die Mindestdauer');
});

test('pruefeAnfrage: Abschnitt nur für abschnitt und animation, muss im Drehbuch stehen, takt braucht Marker', () => {
  const ohne = K.beschreibe(szene()), mit = K.beschreibe(mitDrehbuch());
  assert.equal(K.pruefeAnfrage({ art: 'abschnitt', szene: mit, abschnitt: 2 }).abschnitt, 2);
  assert.equal(K.pruefeAnfrage({ art: 'animation', szene: mit, abschnitt: 1 }).abschnitt, 1);
  assert.equal(K.pruefeAnfrage({ art: 'animation', szene: mit }).abschnitt, null);
  assert.equal(K.pruefeAnfrage({ art: 'abstimmen', szene: mit, stufe: 'regisseur' }).stufe, 'regisseur');
  wirft(() => K.pruefeAnfrage({ art: 'abschnitt', szene: mit }), /Kein Abschnitt gewählt/);
  wirft(() => K.pruefeAnfrage({ art: 'abschnitt', szene: mit, abschnitt: 9 }), /gibt es im Drehbuch nicht/);
  wirft(() => K.pruefeAnfrage({ art: 'abschnitt', szene: ohne, abschnitt: 1 }), /gibt es im Drehbuch nicht/);
  wirft(() => K.pruefeAnfrage({ art: 'abschnitt', szene: mit, abschnitt: 1.5 }), /Abschnitt ungültig/);
  wirft(() => K.pruefeAnfrage({ art: 'analyse', szene: mit, abschnitt: 1 }), /kennt keinen Abschnitt/);
  wirft(() => K.pruefeAnfrage({ art: 'animation', szene: mit, abschnitt: 1, ebene: 1 }), /nicht beides/);
  wirft(() => K.pruefeAnfrage({ art: 'takt', szene: mit }), /Marker|Takt|Musik/);
  const text = K.nachricht(K.pruefeAnfrage({ art: 'abschnitt', szene: mit, abschnitt: 2, anweisung: 'Ruhig', stufe: 'regisseur' }));
  for (const wort of ['Vorgegebener Abschnitt: nr 2.', 'Aufgabe: Setze den vorgegebenen Abschnitt', 'Stufe Regisseur: Dies ist ein Teilschritt', 'Anweisung des Nutzers: Ruhig']) assert.ok(text.includes(wort), wort);
});

test('wendeAn mit nurAbschnitt: nur Ebenen des Abschnitts, neue Ebenen werden zugeordnet, Zeiten bleiben im Abschnitt', () => {
  const s = mitDrehbuch();
  const mitte = s.regie.abschnitte[1], auftakt = s.regie.abschnitte[0];
  assert.deepEqual(s.items.map((o) => o.abschnitt), [auftakt.id, mitte.id, s.regie.abschnitte[2].id]);
  const r = K.wendeAn(s, [neuText(1001, 'Neue Zeile', 3.4, 5.6), e('effekt', 2, { felder: [f('entry', 'fade'), f('tin', 0.4)] })], { nurAbschnitt: mitte.id });
  const neu = r.szene.items.find((o) => o.text === 'Neue Zeile');
  assert.equal(neu.abschnitt, mitte.id, 'neue Ebene gehört zum Abschnitt');
  assert.deepEqual(r.szene.items.filter((o) => o.id !== neu.id).map((o) => o.abschnitt), s.items.map((o) => o.abschnitt));
  assert.deepEqual(r.szene.items.find((o) => o.id === 1), s.items.find((o) => o.id === 1), 'Ebenen anderer Abschnitte bleiben unberührt');
  assert.deepEqual(r.szene.regie, s.regie);
  assert.ok(R.pruefeZuordnung(r.szene));
  assert.equal(s.items.length, 3, 'die übergebene Szene bleibt unverändert');
  wirft(() => K.wendeAn(s, [e('aendern', 1, { felder: [f('x', 100)] })], { nurAbschnitt: mitte.id }), /gehört nicht zum Abschnitt «Mitte»/);
  wirft(() => K.wendeAn(s, [neuText(1001, 'Zu spät', 7, 7.9)], { nurAbschnitt: mitte.id }), /ausserhalb des Abschnitts «Mitte»/);
  wirft(() => K.wendeAn(s, [e('szene', 0, { felder: [f('dauer', 12)] })], { nurAbschnitt: mitte.id }), /Dauer oder Hintergrund/);
  wirft(() => K.wendeAn(s, [e('kamera', 0)], { nurAbschnitt: mitte.id }), /die Kamera/);
  wirft(() => K.wendeAn(s, [neuText(1001, 'x', 3.4, 5)], { nurAbschnitt: 999 }), /gibt es im Drehbuch nicht/);
  // am Rand ist eine Überlappung für den Übergang erlaubt
  assert.equal(K.wendeAn(s, [neuText(1001, 'Rand', 2.2, 6.9)], { nurAbschnitt: mitte.id }).szene.items.length, 4);
});

test('wendeAn mit nurAnimation und nurZeit: nur Effekte und Keyframes beziehungsweise nur Zeiten', () => {
  const s = mitDrehbuch(), mitte = s.regie.abschnitte[1].id;
  const a = K.wendeAn(s, [e('effekt', 2, { felder: [f('glow', 30)] })], { nurAbschnitt: mitte, nurAnimation: true });
  assert.equal(a.szene.items.find((o) => o.id === 2).x, 400);
  assert.notDeepEqual(a.szene.items.find((o) => o.id === 2).fx, s.items.find((o) => o.id === 2).fx);
  wirft(() => K.wendeAn(s, [e('aendern', 2, { felder: [f('x', 200)] })], { nurAbschnitt: mitte, nurAnimation: true }), /mehr als die Animation/);
  wirft(() => K.wendeAn(s, [neuText(1001, 'x', 3.4, 5)], { nurAbschnitt: mitte, nurAnimation: true }), /mehr als die Animation/);
  wirft(() => K.wendeAn(s, [e('effekt', 1, { felder: [f('glow', 30)] })], { nurAbschnitt: mitte, nurAnimation: true }), /gehört nicht zum Abschnitt/);

  const z = K.wendeAn(s, [e('aendern', 2, { felder: [f('start', 3.1), f('ende', 5.9)] }), e('effekt', 2, { felder: [f('tin', 0.3)] })], { nurZeit: true });
  const o = z.szene.items.find((x) => x.id === 2);
  assert.deepEqual([o.fx.delay, o.end53, o.x, o.text], [3.1, 5.9, 400, 'Mitte']);
  assert.deepEqual(z.szene.regie, s.regie);
  wirft(() => K.wendeAn(s, [e('aendern', 2, { felder: [f('start', 3.2), f('farbe', '#ff0000')] })], { nurZeit: true }), /mehr als Zeiten/);
  wirft(() => K.wendeAn(s, [e('effekt', 2, { felder: [f('glow', 30)] })], { nurZeit: true }), /mehr als Zeiten/);
  wirft(() => K.wendeAn(s, [e('entfernen', 2)], { nurZeit: true }), /mehr als Zeiten/);
  wirft(() => K.wendeAn(s, [neuText(1001, 'x', 1, 2)], { nurZeit: true }), /mehr als Zeiten/);
});

test('regiePlan: Schritte, Zahl der Anfragen, Obergrenze und Kostenschätzung, mit und ohne Drehbuch', () => {
  const mit = K.regiePlan(mitDrehbuch(), 'claude-sonnet-5-5');
  assert.deepEqual(mit.schritte.map((s) => [s.art, s.ki]), [['abschnitt', true], ['abschnitt', true], ['abschnitt', true], ['regie', false], ['abstimmen', true], ['pruefen', false]]);
  assert.match(mit.schritte[0].text, /Abschnitt «Auftakt» umsetzen/);
  assert.deepEqual([mit.anfragen, mit.anfragenMax, mit.hoechstens, mit.offen], [4, 4, 7, false]);
  assert.ok(mit.kosten.von > 0 && mit.kosten.bis > mit.kosten.von && mit.kosten.bis < 2);
  const ohne = K.regiePlan(szene(), 'claude-opus-5-5');
  assert.deepEqual(ohne.schritte.map((s) => s.art), ['storyboard', 'abschnitte', 'regie', 'abstimmen', 'pruefen']);
  assert.deepEqual([ohne.anfragen, ohne.anfragenMax, ohne.hoechstens, ohne.offen], [3, 14, 17, true]);
  assert.ok(ohne.kosten.bis > K.regiePlan(szene(), 'claude-sonnet-5-5').kosten.bis, 'Opus kostet mehr als Sonnet');
  assert.equal(K.regiePlan(szene(), 'unbekanntes-modell').kosten, null);
  assert.equal(K.regiePlan(szene()).kosten, null);
  const viele = K.wendeRegieAn({ ...szene(), seconds: 26, items: [] }, 'storyboard', Array.from({ length: 13 }, (_, i) => ab(i + 1, i * 2, i * 2 + 2))).szene;
  wirft(() => K.regiePlan(viele, 'claude-sonnet-5-5'), /höchstens 12 Abschnitte/);
});

test('regieNochmal: hängt den Ablehnungsgrund an und bleibt in der Längengrenze', () => {
  const t = K.regieNochmal('Ruhig und edel', 'Ebene 1 gehört nicht zum Abschnitt «Mitte».');
  assert.ok(t.startsWith('Ruhig und edel\n\n'));
  for (const wort of ['vom Studio abgelehnt', 'gehört nicht zum Abschnitt «Mitte»', 'korrigierte, vollständige Liste']) assert.ok(t.includes(wort), wort);
  assert.ok(K.regieNochmal('', 'x').startsWith('Dein voriger Vorschlag'));
  assert.ok(K.regieNochmal('a'.repeat(K.GRENZEN.anweisung), 'g'.repeat(5000)).length <= K.GRENZEN.anweisung);
});

test('regieLokal: Kamera und Übergänge aus dem Drehbuch, ohne KI, Eingabe bleibt unverändert', () => {
  const s = mitDrehbuch(), vorher = JSON.stringify(s);
  const r = K.regieLokal(s);
  assert.equal(JSON.stringify(s), vorher);
  assert.ok(r.szene.camera && r.szene.camera.keys.length >= 2, 'Kamerafahrt gesetzt, weil ein Abschnitt heranfährt');
  assert.deepEqual(r.zeilen, ['Kamerafahrt in 3 Abschnitten gesetzt', '2 Übergänge gesetzt']);
  assert.notDeepEqual(r.szene.items.map((o) => o.fx), s.items.map((o) => o.fx));
  assert.deepEqual(r.szene.regie, s.regie);
  const ruhig = K.wendeRegieAn({ ...szene(), items: [] }, 'storyboard', [ab(1, 0, 4), ab(2, 4, 8)]).szene;
  const l = K.regieLokal(ruhig);
  assert.equal(l.szene.camera, null);
  assert.deepEqual(l.zeilen, ['Kamera bleibt ruhig', '0 Übergänge gesetzt']);
  wirft(() => K.regieLokal(szene()), /noch kein Drehbuch/);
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
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (text += c));
      res.on('end', () => { let json = null; try { json = JSON.parse(text); } catch {} ok({ status: res.statusCode, json, text }); });
    });
    req.on('error', bad);
    req.end(body);
  });
}
const kopf = (url) => ({ Origin: url, 'X-Studio': '6', 'Content-Type': 'application/json' });
const api = (daten) => ({ ok: true, status: 200, json: async () => daten });
const antwort = (inhalt) => ({ model: 'claude-sonnet-5-5', content: [{ type: 'text', text: JSON.stringify(inhalt) }], stop_reason: 'end_turn', usage: { input_tokens: 60, output_tokens: 30 } });

test('POST /ki/szene: Abschnitt umsetzen bekommt den grossen Rahmen, Abstimmen den kleinen, ungültige Abschnitte erreichen die API nicht', async () => {
  const ruempfe = [];
  const liste = [neuText(1001, 'Neue Zeile', 3.4, 5.6)];
  const s = await starte({ konfig: () => ({ key: KEY, modell: 'claude-sonnet-5-5' }), fetch: async (url, o) => { ruempfe.push(JSON.parse(o.body)); return api(antwort({ antwort: 'Umgesetzt.', aenderungen: liste })); } });
  try {
    const mit = K.beschreibe(mitDrehbuch());
    const sende = (extra) => rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ szene: mit, anweisung: 'Ruhig', ...extra }) });
    const a = await sende({ art: 'abschnitt', abschnitt: 2, stufe: 'regisseur' });
    assert.deepEqual([a.status, a.json.text, a.json.aenderungen], [200, 'Umgesetzt.', liste]);
    assert.ok(!a.text.includes(KEY));
    assert.equal(ruempfe[0].max_tokens, ki.GRENZEN.erstellenTokens);
    assert.deepEqual(ruempfe[0].output_config, { effort: 'medium', format: { type: 'json_schema', schema: K.SCHEMA } });
    assert.ok(ruempfe[0].messages[0].content.at(-1).text.includes('Vorgegebener Abschnitt: nr 2.'));
    assert.equal(K.wendeAn(mitDrehbuch(), a.json.aenderungen, { nurAbschnitt: mitDrehbuch().regie.abschnitte[1].id }).szene.items.length, 4);
    const z = await sende({ art: 'abstimmen', stufe: 'regisseur' });
    assert.equal(z.status, 200);
    assert.equal(ruempfe[1].max_tokens, ki.GRENZEN.szeneTokens);
    for (const [extra, muster] of [[{ art: 'abschnitt' }, /Kein Abschnitt gewählt/], [{ art: 'abschnitt', abschnitt: 7 }, /gibt es im Drehbuch nicht/], [{ art: 'abstimmen', abschnitt: 1 }, /kennt keinen Abschnitt/], [{ art: 'takt' }, /Marker|Takt|Musik/]]) {
      const r = await sende(extra);
      assert.equal(r.status, 400);
      assert.match(r.json.error, muster);
    }
    assert.equal(ruempfe.length, 2, 'abgelehnte Anfragen kosten nichts');
  } finally {
    await s.stop();
  }
});

test('Einbindung 9.2: Knöpfe, Ankündigung vor dem Start, Entwurf als eigene Szene, Version und Anleitung', () => {
  const html = require('../testhilfe/seite.cjs')('szene');
  for (const id of ['regWahl92', 'regAbschnitt92', 'regZeit92', 'regTakt92', 'regRegie92', 'regEntwurf92', 'regFrage92', 'regZiel92', 'regPlan92', 'regAnfragen92', 'regKosten92', 'regStart92', 'regLassen92', 'stufeR91']) assert.match(html, new RegExp('id=' + id + '[ >]'), id);
  assert.ok(!/id=stufeR91[^>]* disabled/.test(html), 'Stufe Regisseur ist wählbar');
  for (const wort of ['K82.regiePlan', 'K82.regieNochmal', 'K82.regieLokal', 'R90.aufMarker', 'nurAbschnitt', 'nurZeit', 'Entwurf · ', '(unvollständig)']) assert.ok(html.includes(wort), wort);
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /ETAPPE 9\.2/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Etappe 9\.2/);
});
