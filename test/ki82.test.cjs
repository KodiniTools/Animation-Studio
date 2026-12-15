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
    assert.deepEqual((await rufe(s.url, '/ki/status')).json, { bereit: true, modell: 'claude-sonnet-5-5', apiVersion: ki.API_VERSION });
  } finally {
    await s.stop();
  }
});

test('Einbindung 8.2: Szeneneditor, Server, Version und Anleitung', () => {
  const html = fs.readFileSync(path.join(wurzel, 'szene.html'), 'utf8');
  const srv = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.match(html, /<script src=\/ki82\.js><\/script>/);
  assert.match(srv, /'\/ki82\.js'/);
  for (const id of ['kiTab', 'ki82', 'kiStatus82', 'kiTest82', 'kiVerlauf82', 'kiVorschlag82', 'kiZeilen82', 'kiSchau82', 'kiOk82', 'kiNein82', 'kiText82', 'kiSenden82', 'kiStopp82', 'kiAnalyse82', 'kiEbene82', 'kiAnim82', 'kiBild82', 'kiTokens82', 'kiLeeren82', 'kiBand82']) assert.ok(html.includes('id=' + id), id);
  assert.match(html, /remember\(\);S=r\.szene;kiVor82=null/, 'Übernehmen ist ein Rückgängig-Schritt');
  assert.equal((html.match(/structuredClone\(vor82\?vor82\.alt:S\)/g) || []).length, 3, 'während der Vorschau wird der alte Stand gesichert');
  assert.match(html, /K82\.wendeAn\(S,[^)]*\)\);pruef82\(r\.szene\)/, 'jeder Vorschlag läuft durch die Regeln und durch inspect56');
  assert.ok(!/kiVerlauf82[^\n]*innerHTML|innerHTML[^\n]*kiListe82/.test(html), 'Antworten der KI werden nur als Text eingesetzt');
  assert.ok(!/ANTHROPIC_API_KEY=[A-Za-z0-9_-]{8,}|sk-ant-/.test(html + srv + fs.readFileSync(path.join(wurzel, 'ki82.js'), 'utf8')), 'kein Schlüssel im Code');
  assert.match(html, /indexedDB\.open\('KodiniSzene51',2\)/, 'Datenbank bleibt bei Version 2');
  assert.match(fs.readFileSync(path.join(wurzel, 'ki.cjs'), 'utf8'), /Authorization: 'Bearer ' \+ key/, 'Anmeldung unverändert');
  assert.match(fs.readFileSync(path.join(wurzel, 'studio.html'), 'utf8'), /Lokal · Etappe 8\.2/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, '8.2.0');
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8').slice(0, 200), /ETAPPE 8\.2/);
  assert.equal(typeof E.feldGueltig, 'function');
  assert.ok(Object.isFrozen(E.FX_FELDER));
});
