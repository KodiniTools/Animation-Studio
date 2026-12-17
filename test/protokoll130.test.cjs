'use strict';
// Etappe 13.0 · Fehlerprotokoll: sammeln, begrenzen, bereinigen, anzeigen, leeren.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-protokoll130-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const P = require('../protokoll130.cjs');
const wurzel = path.join(__dirname, '..');
const zeilen = () => fs.readFileSync(P.datei(), 'utf8').trim().split('\n').map((z) => JSON.parse(z));

test('13.0 Einträge: neueste zuerst, Wiederholungen zählen hoch, Datei auf der Platte', () => {
  assert.deepEqual(P.eintraege(), []);
  const a = P.melde('server', 'Erster Fehler', { ort: 'GET /x' });
  P.melde('szene', 'Zweiter', { stufe: 'warnung' });
  P.melde('szene', 'Zweiter', { stufe: 'warnung' });
  P.melde('szene', 'Zweiter', { stufe: 'warnung' });
  P.melde('unbekannt', '   ', { stufe: 'laut' });
  const l = P.eintraege();
  assert.deepEqual(l.map((e) => [e.quelle, e.stufe, e.text, e.ort, e.zahl]), [['server', 'fehler', 'Unbekannter Fehler', '', 1], ['szene', 'warnung', 'Zweiter', '', 3], ['server', 'fehler', 'Erster Fehler', 'GET /x', 1]]);
  assert.equal(a.nr, 1);
  assert.ok(Math.abs(l[0].zeit - Date.now()) < 5000);
  assert.deepEqual(zeilen().map((e) => e.text), ['Erster Fehler', 'Zweiter', 'Unbekannter Fehler'], 'Wiederholungen stehen nur einmal in der Datei');
  assert.match(P.alsText(), /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d {2}FEHLER {2}server\n {2}Unbekannter Fehler\n\n.* WARNUNG {2}szene {2}\(3×\)\n {2}Zweiter\n\n.*\n {2}Erster Fehler\n {2}Ort: GET \/x$/);
});

test('13.0 Sicherheit: Schlüssel und Steuerzeichen kommen nicht ins Protokoll, Längen sind begrenzt', () => {
  P.leere();
  const e = P.melde('server', 'Anfrage mit sk-ant-api03-GEHEIMGEHEIMGEHEIM123 und Authorization: Bearer abcdefghijklmnopqrstuvwxyz und \u0007Klingel\n\tneue Zeile ' + 'x'.repeat(5000), { ort: 'y'.repeat(900) });
  assert.doesNotMatch(e.text, /GEHEIM|abcdefghijklmnop|\u0007/);
  assert.match(e.text, /sk-ant-… und Authorization: Bearer … und  Klingel\n\tneue Zeile x/);
  assert.equal(e.text.length, 2000);
  assert.equal(e.ort.length, 400);
  assert.doesNotMatch(fs.readFileSync(P.datei(), 'utf8'), /GEHEIM/);
  assert.equal(P.sauber(null, 10), '');
  assert.equal(P.sauber({ toString: () => 'Ding' }, 10), 'Ding');
});

test('13.0 Grenzen und Neustart: höchstens 300 Einträge, Datei wird ab 1 MB gewechselt, Laden übersteht kaputte Zeilen', () => {
  P.leere();
  for (let i = 1; i <= 320; i++) P.melde('server', 'Fehler ' + i);
  let l = P.eintraege();
  assert.deepEqual([l.length, l[0].text, l[299].text], [300, 'Fehler 320', 'Fehler 21']);
  // Neustart: die letzten 300 Zeilen der Datei kommen wieder, kaputte Zeilen werden übersprungen
  fs.appendFileSync(P.datei(), 'kein JSON\n{"zeit":"gestern","stufe":"fehler","text":"x"}\n{"zeit":5,"stufe":"panik","text":"x"}\n' + JSON.stringify({ zeit: 1765900000000, stufe: 'warnung', quelle: 'blender', text: 'Von gestern', ort: '' }) + '\n');
  P.neuLaden();
  l = P.eintraege();
  assert.deepEqual([l.length, l[0].text, l[0].quelle, l[0].stufe, l[1].text], [297, 'Von gestern', 'blender', 'warnung', 'Fehler 320']);
  // Dateiwechsel
  fs.writeFileSync(P.datei(), 'x'.repeat(1048577) + '\n');
  P.melde('server', 'Nach dem Wechsel');
  assert.ok(fs.statSync(path.join(path.dirname(P.datei()), 'protokoll.alt.log')).size > 1048576);
  assert.deepEqual(zeilen().map((e) => e.text), ['Nach dem Wechsel']);
  P.leere();
  assert.deepEqual([P.eintraege().length, fs.existsSync(P.datei()), fs.existsSync(path.join(path.dirname(P.datei()), 'protokoll.alt.log'))], [0, false, false]);
});

test('13.0 Server schreibt mit: console.error, console.warn, unerwartetes Ende', async () => {
  P.leere();
  const alt = { error: console.error, warn: console.warn };
  const gedruckt = [], vorher = process.listenerCount('unhandledRejection');
  console.error = (...a) => gedruckt.push(['error', ...a]); console.warn = (...a) => gedruckt.push(['warn', ...a]);
  try {
    P.haengeEin(); P.haengeEin(); // zweimal einhängen darf nicht doppelt schreiben
    console.error('Export fehlgeschlagen', new Error('FFmpeg weg'), { code: 1 });
    console.warn('Nur eine Warnung');
    process.emit('uncaughtExceptionMonitor', new Error('Hintergrund'), 'unhandledRejection');
    assert.equal(process.listenerCount('unhandledRejection'), vorher, 'kein eigener Lauscher: Node verhält sich bei Ablehnungen wie bisher');
  } finally { console.error = alt.error; console.warn = alt.warn; }
  const l = P.eintraege();
  assert.deepEqual(l.map((e) => [e.stufe, e.quelle, e.zahl]), [['fehler', 'server', 1], ['warnung', 'server', 1], ['fehler', 'server', 1]]);
  assert.match(l[2].text, /^Export fehlgeschlagen Error: FFmpeg weg\n\s+at .*\{"code":1\}$/s);
  assert.equal(l[1].text, 'Nur eine Warnung');
  assert.match(l[0].text, /^Der Server wurde durch einen unerwarteten Fehler beendet: Error: Hintergrund/);
  assert.deepEqual(gedruckt.map((g) => g[0]), ['error', 'warn'], 'die Konsole bekommt weiterhin alles');
});

test('13.0 Routen: lesen, melden nur mit Origin, Zahl neuer Einträge, Textdatei, leeren, Drosselung', async () => {
  P.leere(); P.neuLaden();
  const server = http.createServer(async (req, res) => { if (!(await P(req, res, 'http://test.lokal'))) { res.writeHead(404); res.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const post = async (route, body, kopf = { Origin: 'http://test.lokal', 'Content-Type': 'application/json' }) => { const r = await fetch(basis + route, { method: 'POST', headers: kopf, body: typeof body === 'string' ? body : JSON.stringify(body) }); return [r.status, await r.json()]; };
  try {
    let r = await (await fetch(basis + '/protokoll130')).json();
    assert.deepEqual([r.eintraege, r.neu, r.datei], [[], 0, P.datei()]);
    assert.equal((await post('/protokoll130/melden', { text: 'x' }, { 'Content-Type': 'application/json' }))[0], 403, 'ohne Origin');
    assert.equal((await post('/protokoll130/melden', { text: 'x' }, { Origin: 'http://fremd.example', 'Content-Type': 'application/json' }))[0], 403, 'fremde Origin');
    assert.equal((await post('/protokoll130/melden', { text: 'x' }, { Origin: 'http://test.lokal', 'Content-Type': 'text/plain' }))[0], 403, 'kein JSON');
    assert.equal((await post('/protokoll130/leeren', {}, { 'Content-Type': 'application/json' }))[0], 403);
    assert.deepEqual(await post('/protokoll130/melden', { text: '' }), [400, { error: 'Meldung leer.' }]);
    assert.equal((await post('/protokoll130/melden', 'kein json'))[0], 400);
    assert.equal((await post('/protokoll130/melden', { text: 'y'.repeat(9000) }))[0], 400, 'zu grosse Anfrage');
    const vorher = Date.now() - 1;
    assert.equal((await post('/protokoll130/melden', { seite: 'szene', text: 'TypeError: x is undefined\n    at draw (/szene:10:5)', ort: '/szene:10:5' }))[0], 200);
    assert.equal((await post('/protokoll130/melden', { seite: 'server', text: 'Gibt sich als Server aus', stufe: 'hinweis' }))[0], 200);
    assert.equal((await post('/protokoll130/melden', { seite: 'visualizer', text: 'Datei nicht geladen: /audio7.js', ort: '<script>', stufe: 'warnung' }))[0], 200);
    r = await (await fetch(basis + '/protokoll130?seit=' + vorher)).json();
    assert.deepEqual(r.eintraege.map((e) => [e.quelle, e.stufe, e.ort]), [['visualizer', 'warnung', '<script>'], ['studio', 'fehler', ''], ['szene', 'fehler', '/szene:10:5']], 'eine Seite kann sich nicht als Server ausgeben');
    assert.equal(r.neu, 3);
    assert.equal((await (await fetch(basis + '/protokoll130?seit=' + (r.jetzt + 1000))).json()).neu, 0);
    const t = await fetch(basis + '/protokoll130/text');
    assert.match(t.headers.get('content-disposition'), /Kodini-Protokoll\.txt/);
    assert.match(await t.text(), /WARNUNG {2}visualizer\n {2}Datei nicht geladen: \/audio7\.js\n {2}Ort: <script>/);
    const js = await fetch(basis + '/protokoll130.js');
    assert.match(js.headers.get('content-type'), /javascript/);
    assert.match(await js.text(), /addEventListener\('unhandledrejection'/);
    assert.equal((await fetch(basis + '/protokoll130/gibtsnicht')).status, 403);
    // Drosselung: nach 60 Meldungen in einer Minute ist Schluss
    let abgewiesen = 0;
    for (let i = 0; i < 70; i++) if ((await post('/protokoll130/melden', { text: 'Flut ' + i }))[0] === 429) abgewiesen++;
    assert.equal(abgewiesen, 14, 'vier Meldungen kamen in dieser Minute schon vorher');
    assert.deepEqual(await post('/protokoll130/leeren', {}), [200, { leer: true }]);
    assert.deepEqual((await (await fetch(basis + '/protokoll130')).json()).eintraege, []);
  } finally { server.close(); }
});

test('13.0 Einbindung: alle vier Seiten melden Fehler, Server protokolliert, Version, Anleitung', () => {
  const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
  for (const seite of ['studio.html', 'szene.html', 'visualizer.html', 'blender.html']) {
    const s = lies(seite), i = s.indexOf('protokoll130.js'), erstes = s.search(/<script(?![^>]*importmap)(?![^>]*src=)[^>]*>|<script src=\/skripte\//);
    assert.ok(i > 0, seite + ' bindet protokoll130.js ein');
    assert.ok(i < erstes, seite + ': das Protokoll lädt vor dem Code der Seite, damit auch frühe Fehler ankommen');
  }
  const server = lies('server.cjs');
  assert.match(server, /protokoll\.haengeEin\(\)/);
  assert.match(server, /if\(await protokoll\(req,res,url\)\)return;/);
  assert.match(server, /protokoll\.melde\('server',/);
  assert.doesNotMatch(server, /\}catch\{if\(!res\.headersSent/, 'Fehler einer Anfrage verschwinden nicht mehr spurlos');
  const studio = require('../testhilfe/seite.cjs')('studio');
  assert.match(studio, /id=protokoll130btn/);
  assert.match(studio, require('../testhilfe/stand.cjs').ANZEIGE);
  const js = lies('protokoll130.js');
  assert.doesNotMatch(js, /ß/);
  assert.match(js, /\^\(data\|blob\):/, 'eingebettete Bilder werden nicht gemeldet');
  assert.equal(JSON.parse(lies('package.json')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(lies('Anleitung.txt'), /KODINI ANIMATION STUDIO · ETAPPE 13\.0 · FEHLERPROTOKOLL IM STUDIO/);
  assert.match(lies('README.md'), /## Fehlerprotokoll \(13\.0\)/);
});
