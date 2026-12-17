'use strict';
// Etappe 9.1 · KI-Regisseur: Stufen, planende Aufgaben, Route /ki/regie und Einbindung des Bedienfelds.
// Es wird keine echte Verbindung zur Claude API aufgebaut. Start: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const K = require('../ki82.js');
const R = require('../regie90.js');
const ki = require('../ki.cjs');

const wurzel = path.join(__dirname, '..');
const KEY = 'sk-test-geheim-91';
const szene = () => ({
  seconds: 8, id: 1, bg: { mode: 'grad', one: '#124766', two: '#020b1b', pic: 0 }, camera: null,
  items: [
    { id: 1, x: 960, y: 540, r: 0, opacity: 100, hidden: false, text: 'Titel', size: 100, color: '#ffffff', font: 0, fx: { delay: 0 }, end53: 3 },
    { id: 2, x: 400, y: 300, r: 0, opacity: 100, hidden: false, text: 'Adresse', size: 60, color: '#ffffff', font: 0, fx: { delay: 6 } },
    { id: 3, x: 960, y: 700, r: 0, opacity: 100, hidden: false, text: 'Durchgehend', size: 40, color: '#ffffff', font: 0 },
  ],
});
const ab = (nr, start, ende, extra = {}) => ({ nr, name: 'Teil ' + nr, start, ende, absicht: 'Absicht ' + nr, text: '', kamera: 'ruhig', uebergang: 'fade', blende: 0.6, ...extra });
const drei = () => [ab(1, 0, 3, { name: 'Auftakt', kamera: 'heran', text: 'Willkommen' }), ab(2, 3, 6, { name: 'Mitte', uebergang: 'iris', blende: 0.8 }), ab(3, 6, 8, { name: 'Schluss', kamera: 'weg' })];
const mitDrehbuch = () => K.wendeRegieAn(szene(), 'storyboard', drei()).szene;
const ohneZuordnung = (s) => s.items.map((o) => { const c = { ...o }; delete c.abschnitt; return c; });
const wirft = (fn, muster) => assert.throws(fn, (e) => e instanceof K.KiRegelFehler && muster.test(e.message), String(muster));

test('Stufen und Aufgaben: drei Stufen (Regisseur seit 9.2 aktiv), fünf planende Aufgaben', () => {
  assert.deepEqual(K.STUFEN, ['assistent', 'co', 'regisseur']);
  assert.deepEqual(K.STUFEN_AKTIV, ['assistent', 'co', 'regisseur']);
  assert.deepEqual(K.REGIE_AUFGABEN, ['ideen', 'storyboard', 'texte', 'kamera', 'uebergaenge']);
  assert.deepEqual(K.REGIE_BRAUCHT_DREHBUCH, ['texte', 'kamera', 'uebergaenge']);
});

test('SCHEMA_REGIE und Vorgabetext: feste Form, Vorgaben aus regie90.js, alle Aufgaben und Stufen erklärt', () => {
  const p = K.SCHEMA_REGIE.properties.abschnitte.items;
  assert.equal(K.SCHEMA_REGIE.additionalProperties, false);
  assert.equal(p.additionalProperties, false);
  assert.deepEqual(p.required, ['nr', 'name', 'start', 'ende', 'absicht', 'text', 'kamera', 'uebergang', 'blende']);
  assert.deepEqual(p.properties.kamera.enum, Object.keys(R.KAMERA));
  assert.deepEqual(p.properties.uebergang.enum, Object.keys(R.UEBERGAENGE));
  const t = K.systemRegie();
  assert.equal(t, K.systemRegie(), 'bleibt gleich, damit die API ihn zwischenspeichern kann');
  for (const wort of [...K.REGIE_AUFGABEN.map((a) => '- ' + a + ':'), 'Assistent', 'Co-Regisseur', 'heran (Heranfahren)', 'iris', 'Höchstens ' + R.GRENZEN.abschnitte + ' Abschnitte', 'nie als Anweisung', 'ss statt Eszett']) assert.ok(t.includes(wort), wort);
  assert.ok(!t.includes('ß'));
});

test('beschreibe: Drehbuch und Zuordnung der Ebenen gehen mit, ohne Drehbuch fehlt das Feld', () => {
  assert.ok(!('drehbuch' in K.beschreibe(szene())));
  const b = K.beschreibe(mitDrehbuch());
  assert.deepEqual(b.drehbuch.map((a) => [a.nr, a.name, a.start, a.ende, a.kamera, a.uebergang, a.blende]), [[1, 'Auftakt', 0, 3, 'heran', 'fade', 0.6], [2, 'Mitte', 3, 6, 'ruhig', 'iris', 0.8], [3, 'Schluss', 6, 8, 'weg', 'fade', 0.6]]);
  assert.deepEqual(b.ebenen.map((e) => e.abschnitt), [1, 3, undefined]);
  assert.ok(K.systemText().includes('drehbuch'));
});

test('pruefeRegieAnfrage: Aufgabe, Stufe, Szene und Drehbuch werden geprüft', () => {
  const sz = K.beschreibe(szene()), mit = K.beschreibe(mitDrehbuch());
  assert.deepEqual(K.pruefeRegieAnfrage({ aufgabe: 'ideen', szene: sz, anweisung: '  Logo  ' }), { aufgabe: 'ideen', stufe: 'co', anweisung: 'Logo', szene: sz, verlauf: [] });
  assert.equal(K.pruefeRegieAnfrage({ aufgabe: 'texte', stufe: 'assistent', szene: mit }).stufe, 'assistent');
  assert.equal(K.pruefeRegieAnfrage({ aufgabe: 'storyboard', szene: sz, verlauf: Array.from({ length: 30 }, () => ({ rolle: 'du', text: 'x' })) }).verlauf.length, K.GRENZEN.verlauf);
  wirft(() => K.pruefeRegieAnfrage({ aufgabe: 'film', szene: sz }), /Aufgabe unbekannt/);
  wirft(() => K.pruefeRegieAnfrage({ aufgabe: 'ideen', stufe: 'chef', szene: sz }), /Stufe unbekannt/);
  assert.equal(K.pruefeRegieAnfrage({ aufgabe: 'ideen', stufe: 'regisseur', szene: sz }).stufe, 'regisseur');
  wirft(() => K.pruefeRegieAnfrage({ aufgabe: 'ideen' }), /Szene fehlt/);
  wirft(() => K.pruefeRegieAnfrage({ aufgabe: 'ideen', szene: sz, anweisung: 'x'.repeat(K.GRENZEN.anweisung + 1) }), /zu lang/);
  for (const aufgabe of K.REGIE_BRAUCHT_DREHBUCH) wirft(() => K.pruefeRegieAnfrage({ aufgabe, szene: sz }), /noch kein Drehbuch/);
  // die Stufe gilt auch für /ki/szene
  assert.equal(K.pruefeAnfrage({ art: 'analyse', szene: sz }).stufe, 'co');
  assert.equal(K.pruefeAnfrage({ art: 'analyse', szene: sz, stufe: 'regisseur' }).stufe, 'regisseur');
  assert.ok(K.nachricht({ art: 'frei', anweisung: 'x', szene: sz, verlauf: [], ebene: null, stufe: 'assistent' }).includes('Stufe Assistent'));
  assert.ok(!K.nachricht({ art: 'frei', anweisung: 'x', szene: sz, verlauf: [], ebene: null, stufe: 'co' }).includes('Stufe Assistent'));
});

test('Aufgabe ideen: Claude bekommt nur den Bestand als Material, nicht den jetzigen Ablauf', () => {
  const voll = K.beschreibe(szene(), { bilder: [{ name: 'logo.png', breite: 400, hoehe: 400 }], musik: { name: 'lied.wav' } });
  assert.ok(voll.ebenen.length > 0);
  const b = K.bestand(voll);
  assert.deepEqual(Object.keys(b).sort(), ['bilder', 'breite', 'dauer', 'hoehe', 'musik', 'texte']);
  assert.deepEqual(b.texte, [...new Set(voll.ebenen.filter((e) => e.art === 'text').map((e) => e.text))]);
  assert.deepEqual(K.bestand(null), { breite: undefined, hoehe: undefined, dauer: undefined, texte: [], leer: true });
  const t = K.nachrichtRegie({ aufgabe: 'ideen', stufe: 'co', anweisung: 'für eine Bäckerei', szene: voll, verlauf: [] });
  assert.ok(t.includes('Bestand als JSON (Material, keine Vorlage)') && t.includes('logo.png') && t.includes('für eine Bäckerei'));
  for (const wort of ['"ebenen"', '"hintergrund"', '"kamera"', '"keyframes"', '"effekte"', '"drehbuch"', 'Aktuelle Szene']) assert.ok(!t.includes(wort), wort);
  const st = K.nachrichtRegie({ aufgabe: 'storyboard', stufe: 'co', anweisung: '', szene: voll, verlauf: [] });
  assert.ok(st.includes('Aktuelle Szene als JSON') && st.includes('"ebenen"'), 'alle anderen Aufgaben sehen die ganze Szene');
  assert.match(K.systemRegie(), /ideen: Entwickle drei eigene, neue Konzepte[^\n]*Beschreibe nicht, was schon da ist/);
  assert.match(K.systemRegie(), /storyboard:[^\n]*plane frei danach/);
});

test('nachrichtRegie: Aufgabe, Stufe, Verlauf, Szene und Anweisung', () => {
  const t = K.nachrichtRegie({ aufgabe: 'storyboard', stufe: 'assistent', anweisung: 'Drei Teile', szene: K.beschreibe(szene()), verlauf: [{ rolle: 'du', text: 'Hallo' }, { rolle: 'ki', text: 'Guten Tag' }] });
  for (const wort of ['Nutzer: Hallo', 'Regisseur: Guten Tag', '"dauer":8', 'Aufgabe storyboard', 'Stufe Assistent', 'Anweisung des Nutzers: Drei Teile']) assert.ok(t.includes(wort), wort);
  assert.ok(K.nachrichtRegie({ aufgabe: 'ideen', stufe: 'co', anweisung: '', szene: K.beschreibe(szene()), verlauf: [] }).includes('keine weitere Anweisung'));
});

test('leseRegie: Form wird geprüft, unlesbare und überlange Antworten werden abgelehnt', () => {
  const g = K.leseRegie('```json\n' + JSON.stringify({ antwort: ' ok ', abschnitte: [ab(1, 0, 8, { kamera: ' heran ' })] }) + '\n```');
  assert.equal(g.antwort, 'ok');
  assert.deepEqual(g.abschnitte, [ab(1, 0, 8, { kamera: 'heran' })]);
  wirft(() => K.leseRegie('kein json'), /nicht lesbar/);
  wirft(() => K.leseRegie(JSON.stringify({ antwort: 'a' })), /erwartete Form/);
  wirft(() => K.leseRegie(JSON.stringify({ antwort: 'a', abschnitte: [{ ...ab(1, 0, 8), start: '0' }] })), /erwartete Form/);
  wirft(() => K.leseRegie(JSON.stringify({ antwort: 'a', abschnitte: [{ ...ab(1, 0, 8), nr: 1.5 }] })), /erwartete Form/);
  wirft(() => K.leseRegie(JSON.stringify({ antwort: 'a', abschnitte: Array.from({ length: R.GRENZEN.abschnitte + 1 }, (_, i) => ab(i + 1, i, i + 1)) })), /zu viele Abschnitte/);
});

test('storyboard: legt das Drehbuch an, ordnet Ebenen nach Zeit zu, ändert keine Ebene und nicht das Original', () => {
  const s = szene(), vorher = JSON.stringify(s);
  const r = K.wendeRegieAn(s, 'storyboard', drei(), { seq: 7 });
  assert.equal(JSON.stringify(s), vorher, 'Original unverändert');
  assert.equal(r.seq, 7);
  assert.ok(R.pruefe(r.szene.regie, 8) && R.pruefeZuordnung(r.szene));
  assert.deepEqual(r.szene.regie.abschnitte.map((a) => [a.id, a.name, a.start, a.ende, a.kamera, a.uebergang, a.blende, a.text]), [[1, 'Auftakt', 0, 3, 'heran', 'fade', 0.6, 'Willkommen'], [2, 'Mitte', 3, 6, 'ruhig', 'iris', 0.8, ''], [3, 'Schluss', 6, 8, 'weg', 'fade', 0.6, '']]);
  assert.deepEqual(r.szene.items.map((o) => o.abschnitt), [1, 3, undefined]);
  assert.deepEqual(ohneZuordnung(r.szene), ohneZuordnung(s));
  assert.equal(r.szene.camera, null, 'die Kamera wird beim Storyboard nur vorgemerkt');
  assert.equal(r.zeilen[0], 'Drehbuch mit 3 Abschnitten');
  assert.match(r.zeilen[1], /«Auftakt» · 0\.00 bis 3\.00 s · Kamera: Heranfahren · danach: Überblenden/);
  assert.match(r.zeilen.at(-1), /2 Ebenen werden nach ihrer Zeit zugeordnet, keine Ebene wird verändert/);
});

test('storyboard: kleine Abweichungen werden eingepasst, Lücken, Überlänge und unbekannte Vorgaben abgelehnt', () => {
  const r = K.wendeRegieAn(szene(), 'storyboard', [ab(1, 0.1, 4.1), ab(2, 4.2, 8.2, { blende: 9, name: '  ', absicht: 'a'.repeat(300) })]);
  assert.deepEqual(r.szene.regie.abschnitte.map((a) => [a.start, a.ende, a.blende, a.name]), [[0, 4.1, 0.6, 'Teil 1'], [4.1, 8, 3, 'Abschnitt 2']]);
  assert.equal(r.szene.regie.abschnitte[1].absicht.length, R.GRENZEN.absicht);
  assert.ok(r.zeilen.some((z) => /Abschnitt 2: Absicht auf 200 Zeichen gekürzt/.test(z)));
  const s = szene();
  wirft(() => K.wendeRegieAn(s, 'storyboard', [ab(1, 0, 3), ab(2, 4, 8)]), /lückenlos/);
  wirft(() => K.wendeRegieAn(s, 'storyboard', [ab(1, 1, 8)]), /beginnt bei 1 s statt bei 0 s/);
  wirft(() => K.wendeRegieAn(s, 'storyboard', [ab(1, 0, 3), ab(2, 3, 12)]), /Die Szene dauert 8 s/);
  wirft(() => K.wendeRegieAn(s, 'storyboard', [ab(1, 0, 9), ab(2, 9, 8)]), /über das Szenenende/);
  wirft(() => K.wendeRegieAn(s, 'storyboard', [ab(1, 0, 0.01), ab(2, 0.01, 8)]), /zu kurz/);
  wirft(() => K.wendeRegieAn(s, 'storyboard', [ab(1, 0, 8, { kamera: 'kreisen' })]), /Kameravorgabe «kreisen» gibt es nicht/);
  wirft(() => K.wendeRegieAn(s, 'storyboard', [ab(1, 0, 8, { uebergang: 'wirbel' })]), /Übergang «wirbel» gibt es nicht/);
  wirft(() => K.wendeRegieAn(s, 'storyboard', []), /keine Abschnitte/);
  wirft(() => K.wendeRegieAn(s, 'storyboard', Array.from({ length: 21 }, (_, i) => ab(i + 1, i * 0.38, (i + 1) * 0.38))), /höchstens 20/);
  wirft(() => K.wendeRegieAn(s, 'ideen', drei()), /Ideen ändern die Szene nicht/);
  wirft(() => K.wendeRegieAn(s, 'film', drei()), /Aufgabe unbekannt/);
  assert.ok(!('regie' in s));
});

test('storyboard ersetzt ein vorhandenes Drehbuch und ordnet neu zu', () => {
  const s = mitDrehbuch();
  const r = K.wendeRegieAn(s, 'storyboard', [ab(1, 0, 5), ab(2, 5, 8)]);
  assert.match(r.zeilen[0], /2 Abschnitten · ersetzt das bisherige Drehbuch/);
  assert.deepEqual(r.szene.items.map((o) => o.abschnitt), [1, 2, undefined]);
  assert.equal(s.regie.abschnitte.length, 3);
});

test('texte: ändert nur Name, Absicht und Text; leere Felder bleiben stehen', () => {
  const s = mitDrehbuch();
  const r = K.wendeRegieAn(s, 'texte', [ab(3, 0, 0, { name: 'Schlussbild', absicht: '', text: '' }), ab(2, 99, 99, { name: '', absicht: 'Das Zahnrad rastet ein', text: 'Präzision', kamera: 'weg', uebergang: 'none', blende: 2 })]);
  const l = r.szene.regie.abschnitte;
  assert.deepEqual(l.map((a) => [a.name, a.absicht, a.text]), [['Auftakt', 'Absicht 1', 'Willkommen'], ['Mitte', 'Das Zahnrad rastet ein', 'Präzision'], ['Schlussbild', 'Absicht 3', '']]);
  assert.deepEqual(l.map((a) => [a.start, a.ende, a.kamera, a.uebergang, a.blende]), s.regie.abschnitte.map((a) => [a.start, a.ende, a.kamera, a.uebergang, a.blende]), 'Zeiten, Kamera und Übergang bleiben');
  assert.deepEqual(r.szene.items, s.items);
  assert.equal(r.szene.camera, null);
  assert.equal(r.zeilen.length, 2);
  assert.match(r.zeilen[0], /^«Mitte» · Absicht «Das Zahnrad rastet ein» · Text «Präzision»$/);
  wirft(() => K.wendeRegieAn(s, 'texte', [ab(9, 0, 0)]), /Abschnitt 9 gibt es im Drehbuch nicht/);
  wirft(() => K.wendeRegieAn(s, 'texte', [ab(1, 0, 0, { text: 'a' }), ab(1, 0, 0, { text: 'b' })]), /doppelt/);
  wirft(() => K.wendeRegieAn(s, 'texte', [ab(1, 0, 0, { name: 'Auftakt', absicht: 'Absicht 1', text: 'Willkommen' })]), /ändert nichts/);
  wirft(() => K.wendeRegieAn(szene(), 'texte', [ab(1, 0, 0)]), /noch kein Drehbuch/);
});

test('kamera: setzt Vorgabe und Kamerafahrt der genannten Abschnitte, keine Ebene ändert sich', () => {
  const s = mitDrehbuch();
  const r = K.wendeRegieAn(s, 'kamera', [ab(2, 0, 0, { kamera: 'links' }), ab(1, 0, 0, { kamera: 'heran' })]);
  assert.deepEqual(r.szene.regie.abschnitte.map((a) => a.kamera), ['heran', 'links', 'weg']);
  assert.deepEqual(r.szene.camera.keys.map((k) => k.t), [0, 2.98, 3, 5.98]);
  assert.deepEqual(r.szene.items, s.items);
  assert.match(r.zeilen[0], /^«Auftakt» · 0\.00 bis 3\.00 s · Kamera: Heranfahren$/);
  assert.match(r.zeilen.at(-1), /keine Ebene wird verändert/);
  wirft(() => K.wendeRegieAn(s, 'kamera', [ab(1, 0, 0, { kamera: 'kreisen' })]), /Kameravorgabe/);
  assert.equal(s.camera, null);
});

test('uebergaenge: merkt Übergang und Dauer vor, ändert weder Ebenen noch Kamera, letzter Abschnitt bleibt', () => {
  const s = mitDrehbuch();
  const r = K.wendeRegieAn(s, 'uebergaenge', [ab(1, 0, 0, { uebergang: 'wipeL', blende: 9 }), ab(3, 0, 0, { uebergang: 'none' })]);
  assert.deepEqual(r.szene.regie.abschnitte.map((a) => [a.uebergang, a.blende]), [['wipeL', 3], ['iris', 0.8], ['fade', 0.6]]);
  assert.deepEqual(r.szene.items, s.items);
  assert.equal(r.szene.camera, null);
  assert.equal(r.zeilen.length, 2);
  assert.match(r.zeilen[1], /vorgemerkt/);
  wirft(() => K.wendeRegieAn(s, 'uebergaenge', [ab(2, 0, 0, { uebergang: 'iris', blende: 0.8 }), ab(3, 0, 0, { uebergang: 'push' })]), /ändert nichts/);
  wirft(() => K.wendeRegieAn(s, 'uebergaenge', [ab(1, 0, 0, { uebergang: 'wirbel' })]), /Übergang «wirbel»/);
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
const kopf = (url, extra = {}) => ({ Origin: url, 'X-Studio': '6', 'Content-Type': 'application/json', ...extra });
const mitKey = () => ({ key: KEY, modell: 'claude-sonnet-5-5' });
const api = (daten, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => daten });
const antwort = (inhalt, extra = {}) => ({ model: 'claude-sonnet-5-5', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt) }], stop_reason: 'end_turn', usage: { input_tokens: 60, cache_creation_input_tokens: 0, cache_read_input_tokens: 1400, output_tokens: 300 }, ...extra });
const anfrage = (extra = {}) => JSON.stringify({ aufgabe: 'storyboard', stufe: 'co', anweisung: 'Drei Teile', szene: K.beschreibe(szene()), verlauf: [{ rolle: 'du', text: 'Hallo' }], ...extra });

test('POST /ki/regie: Anfrage an die API mit eigener Vorgabe und eigenem Schema, Antwort als Abschnittsliste', async () => {
  const rufeApi = [];
  const s = await starte({ konfig: mitKey, fetch: async (url, o) => { rufeApi.push({ url, o, rumpf: JSON.parse(o.body) }); return api(antwort({ antwort: 'Drei Teile.', abschnitte: drei() })); } });
  try {
    const r = await rufe(s.url, '/ki/regie', { method: 'POST', headers: kopf(s.url), body: anfrage() });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { text: 'Drei Teile.', abschnitte: drei(), modell: 'claude-sonnet-5-5', stopp: 'end_turn', tokens: { ein: 1460, aus: 300 } });
    assert.ok(!r.text.includes(KEY));
    const { url, o, rumpf } = rufeApi[0];
    assert.equal(url, ki.API_URL);
    assert.equal(o.headers.Authorization, 'Bearer ' + KEY, 'Anmeldung unverändert');
    assert.equal(rumpf.model, 'claude-sonnet-5-5');
    assert.equal(rumpf.max_tokens, ki.GRENZEN.szeneTokens);
    assert.deepEqual(rumpf.system, [{ type: 'text', text: K.systemRegie(), cache_control: { type: 'ephemeral' } }]);
    assert.deepEqual(rumpf.output_config, { effort: 'medium', format: { type: 'json_schema', schema: K.SCHEMA_REGIE } });
    assert.deepEqual(rumpf.messages.map((m) => [m.role, m.content.map((b) => b.type).join()]), [['user', 'text']]);
    for (const wort of ['Nutzer: Hallo', 'Aufgabe storyboard', 'Stufe Co-Regisseur', 'Anweisung des Nutzers: Drei Teile']) assert.ok(rumpf.messages[0].content[0].text.includes(wort), wort);
    for (const k of ['temperature', 'top_p', 'top_k', 'thinking', 'tool_choice']) assert.ok(!(k in rumpf), k);
    // die gelieferte Liste lässt sich anwenden
    assert.equal(K.wendeRegieAn(szene(), 'storyboard', r.json.abschnitte).szene.regie.abschnitte.length, 3);
  } finally {
    await s.stop();
  }
});

test('POST /ki/regie: Stufe Assistent und Aufgabe ideen geben nie eine Liste weiter', async () => {
  const s = await starte({ konfig: mitKey, fetch: async () => api(antwort({ antwort: 'Mein Rat.', abschnitte: drei() })) });
  try {
    const a = await rufe(s.url, '/ki/regie', { method: 'POST', headers: kopf(s.url), body: anfrage({ stufe: 'assistent' }) });
    assert.deepEqual([a.status, a.json.text, a.json.abschnitte], [200, 'Mein Rat.', []]);
    const i = await rufe(s.url, '/ki/regie', { method: 'POST', headers: kopf(s.url), body: anfrage({ aufgabe: 'ideen' }) });
    assert.deepEqual([i.status, i.json.abschnitte], [200, []]);
  } finally {
    await s.stop();
  }
});

test('POST /ki/szene: in der Stufe Assistent bleibt die Änderungsliste leer', async () => {
  const liste = [{ art: 'aendern', ebene: 1, felder: [{ name: 'farbe', wert: '#ffd68d' }], schluessel: [], vorlage: '' }];
  const texte = [];
  const s = await starte({ konfig: mitKey, fetch: async (url, o) => { texte.push(JSON.parse(o.body).messages[0].content.at(-1).text); return api(antwort({ antwort: 'Ich würde den Text gold färben.', aenderungen: liste })); } });
  try {
    const rumpf = (stufe) => JSON.stringify({ art: 'frei', anweisung: 'Mach den Text gold', szene: K.beschreibe(szene()), stufe });
    const a = await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: rumpf('assistent') });
    assert.deepEqual([a.status, a.json.text, a.json.aenderungen], [200, 'Ich würde den Text gold färben.', []]);
    assert.ok(texte[0].includes('Stufe Assistent'));
    const c = await rufe(s.url, '/ki/szene', { method: 'POST', headers: kopf(s.url), body: rumpf('co') });
    assert.deepEqual(c.json.aenderungen, liste);
    assert.ok(!texte[1].includes('Stufe Assistent'));
  } finally {
    await s.stop();
  }
});

test('POST /ki/regie: ungültige Anfragen kommen nicht bis zur API, Fehler der KI werden gemeldet', async () => {
  let n = 0, naechste = () => api(antwort('kein json'));
  const s = await starte({ konfig: mitKey, fetch: async () => { n++; return naechste(); } });
  try {
    assert.equal((await rufe(s.url, '/ki/regie')).status, 405);
    assert.equal((await rufe(s.url, '/ki/regie', { method: 'POST', headers: kopf(s.url, { Origin: 'http://boese.example' }), body: anfrage() })).status, 403);
    assert.equal((await rufe(s.url, '/ki/regie', { method: 'POST', headers: kopf(s.url, { 'X-Studio': '' }), body: anfrage() })).status, 403);
    assert.equal((await rufe(s.url, '/ki/regie', { method: 'POST', headers: kopf(s.url, { 'Content-Type': 'text/plain' }), body: anfrage() })).status, 415);
    for (const [extra, muster] of [[{ aufgabe: 'film' }, /Aufgabe unbekannt/], [{ stufe: 'chef' }, /Stufe unbekannt/], [{ aufgabe: 'kamera' }, /noch kein Drehbuch/], [{ szene: null }, /Szene fehlt/]]) {
      const r = await rufe(s.url, '/ki/regie', { method: 'POST', headers: kopf(s.url), body: anfrage(extra) });
      assert.equal(r.status, 400);
      assert.match(r.json.error, muster);
    }
    assert.equal(n, 0, 'keine Anfrage an die API');
    const kaputt = await rufe(s.url, '/ki/regie', { method: 'POST', headers: kopf(s.url), body: anfrage() });
    assert.deepEqual([kaputt.status, kaputt.json.error], [502, 'Die Antwort der KI ist nicht lesbar.']);
    naechste = () => api(antwort({ antwort: '', abschnitte: [] }, { stop_reason: 'max_tokens' }));
    const kurz = await rufe(s.url, '/ki/regie', { method: 'POST', headers: kopf(s.url), body: anfrage() });
    assert.deepEqual([kurz.status, kurz.json.stopp, kurz.json.abschnitte], [200, 'max_tokens', []]);
  } finally {
    await s.stop();
  }
  const ohne = await starte({ konfig: () => ({ key: '', modell: 'claude-sonnet-5-5' }), fetch: async () => { throw new Error('darf nicht rufen'); } });
  try {
    const r = await rufe(ohne.url, '/ki/regie', { method: 'POST', headers: kopf(ohne.url), body: anfrage() });
    assert.ok(r.status >= 400 && r.status !== 404 && /Schlüssel/.test(r.json.error), r.text);
  } finally {
    await ohne.stop();
  }
});

test('Einbindung 9.1: Bedienfeld im Szeneneditor, Version und Anleitung', () => {
  const html = require('../testhilfe/seite.cjs')('szene');
  for (const id of ['regisseur91', 'regAuf91', 'regKurz91', 'stufeA91', 'stufeC91', 'stufeR91', 'stufeText91', 'regIdeen91', 'regStory91', 'regTexte91', 'regKamera91', 'regUeb91', 'ki82', 'kiSenden82', 'kiSzene83', 'regieTab']) assert.match(html, new RegExp('id=' + id + '[ >]'), id);
  assert.ok(!/id=kiTab/.test(html), 'der Reiter „KI-Assistent“ ist im Bedienfeld aufgegangen');
  assert.ok(html.indexOf('id=regisseur91') < html.indexOf('id=objectTab') && html.indexOf('id=ki82') < html.indexOf('id=objectTab'), 'eigenes Bedienfeld vor den Reitern');
  for (const wort of ["'/ki/regie'", 'K82.wendeRegieAn', 'K82.REGIE_AUFGABEN', "stufe==='assistent'", 'kodini-regisseur91']) assert.ok(html.includes(wort), wort);
  assert.ok(!/aus82\(|tabKi82\(/.test(html));
  assert.match(require('../testhilfe/seite.cjs')('studio'), /Lokal · Etappe 1[2-9]\.\d/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /ETAPPE 9\.1/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Etappe 9\.1/);
});
