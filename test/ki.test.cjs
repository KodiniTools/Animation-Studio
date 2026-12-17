'use strict';
// Tests für ki.cjs. Start: npm test  (oder: node --test)
// Es wird keine echte Verbindung zur Claude API aufgebaut.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ki = require('../ki.cjs');

const KEY = 'sk-test-geheim-123';

/** Startet einen kleinen Server mit dem KI-Handler auf einem freien Port. */
async function starte(optionen) {
  const handler = ki.erstelle(optionen);
  let url = '';
  const server = http.createServer(async (req, res) => {
    if (!(await handler(req, res, url))) {
      res.writeHead(404);
      res.end('nicht-ki');
    }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  return { url, stop: () => new Promise((ok) => server.close(ok)) };
}

/** Anfrage ohne fetch, damit Origin frei gesetzt werden kann. */
function rufe(url, pfad, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((ok, bad) => {
    const req = http.request(url + pfad, { method, headers }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (text += c));
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {}
        ok({ status: res.statusCode, json, text });
      });
    });
    req.on('error', bad);
    req.end(body);
  });
}

const kopf = (url, extra = {}) => ({ Origin: url, 'X-Studio': '6', 'Content-Type': 'application/json', ...extra });
const mitKey = () => ({ key: KEY, modell: 'claude-sonnet-5-5' });
const ohneKey = () => ({ key: '', modell: 'claude-sonnet-5-5' });
const antwortOk = (daten, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => daten });
const gut = { model: 'claude-sonnet-5-5', content: [{ type: 'text', text: 'Hallo ' }, { type: 'thinking', thinking: 'x' }, { type: 'text', text: 'Kodini' }], stop_reason: 'end_turn', usage: { input_tokens: 12, output_tokens: 5 } };

test('leseEnv versteht Kommentare, Anführungszeichen, export, CRLF und BOM', () => {
  const env = ki.leseEnv('﻿# Kommentar\r\nANTHROPIC_API_KEY = "abc=123"\r\n\r\nexport KODINI_KI_MODELL=\'claude-haiku-5-5\'\r\nohne gleich\r\n1FALSCH=x\r\nLEER=\r\n');
  assert.deepEqual(env, { ANTHROPIC_API_KEY: 'abc=123', KODINI_KI_MODELL: 'claude-haiku-5-5', LEER: '' });
});

test('einstellungen: Umgebung vor Datei, fehlende Datei, ungültiges Modell', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-ki-'));
  const datei = path.join(dir, '.env');
  try {
    assert.deepEqual(ki.einstellungen({}, datei), { key: '', modell: ki.STANDARD_MODELL, modellKlein: ki.STANDARD_MODELL_KLEIN });
    fs.writeFileSync(datei, 'ANTHROPIC_API_KEY=aus-datei\nKODINI_KI_MODELL=claude-haiku-5-5\n');
    assert.deepEqual(ki.einstellungen({}, datei), { key: 'aus-datei', modell: 'claude-haiku-5-5', modellKlein: ki.STANDARD_MODELL_KLEIN });
    assert.equal(ki.einstellungen({ ANTHROPIC_API_KEY: 'aus-umgebung' }, datei).key, 'aus-umgebung');
    fs.writeFileSync(datei, 'ANTHROPIC_API_KEY=k\nKODINI_KI_MODELL=Böses Modell!\n');
    assert.equal(ki.einstellungen({}, datei).modell, ki.STANDARD_MODELL);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('pruefe: Grenzen und Standardwerte', () => {
  assert.deepEqual(ki.pruefe({ prompt: 'Hallo' }), { prompt: 'Hallo', system: '', maxTokens: ki.GRENZEN.standardTokens });
  for (const falsch of [null, [], 'text', {}, { prompt: '   ' }, { prompt: 5 }, { prompt: 'x'.repeat(ki.GRENZEN.prompt + 1) }, { prompt: 'a', system: 7 }, { prompt: 'a', system: 'x'.repeat(ki.GRENZEN.system + 1) }, { prompt: 'a', maxTokens: 0 }, { prompt: 'a', maxTokens: 1.5 }, { prompt: 'a', maxTokens: ki.GRENZEN.maxTokens + 1 }]) {
    assert.throws(() => ki.pruefe(falsch), (e) => e.status === 400, JSON.stringify(falsch)?.slice(0, 40));
  }
});

test('fremde Routen bleiben unberührt', async () => {
  const s = await starte({ konfig: ohneKey });
  try {
    for (const pfad of ['/', '/catalog', '/kino', '/ki']) {
      const r = await rufe(s.url, pfad);
      assert.equal(r.text, 'nicht-ki', pfad);
    }
  } finally {
    await s.stop();
  }
});

test('GET /ki/status zeigt Bereitschaft, aber nie den Schlüssel', async () => {
  const a = await starte({ konfig: ohneKey });
  const b = await starte({ konfig: mitKey });
  try {
    assert.deepEqual((await rufe(a.url, '/ki/status')).json, { bereit: false, modell: 'claude-sonnet-5-5', apiVersion: ki.API_VERSION, ordner: require('node:path').join(__dirname, '..'), grund: ki.envStand().text });
    const r = await rufe(b.url, '/ki/status?x=1');
    assert.equal(r.json.bereit, true);
    assert.ok(!r.text.includes(KEY));
    assert.equal((await rufe(b.url, '/ki/status', { method: 'POST' })).status, 405);
    assert.equal((await rufe(b.url, '/ki/anderes')).status, 404);
  } finally {
    await a.stop();
    await b.stop();
  }
});

test('POST /ki/text weist ungültige Anfragen ab, ohne die API aufzurufen', async () => {
  let aufrufe = 0;
  const s = await starte({ konfig: mitKey, fetch: async () => (aufrufe++, antwortOk(gut)) });
  const body = JSON.stringify({ prompt: 'Hallo' });
  try {
    assert.equal((await rufe(s.url, '/ki/text')).status, 405);
    assert.equal((await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url, { Origin: 'http://boese.example' }), body })).status, 403);
    assert.equal((await rufe(s.url, '/ki/text', { method: 'POST', headers: { 'X-Studio': '6', 'Content-Type': 'application/json' }, body })).status, 403);
    assert.equal((await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url, { 'X-Studio': '4' }), body })).status, 403);
    assert.equal((await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url, { 'Content-Type': 'text/plain' }), body })).status, 415);
    assert.equal((await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: '{kaputt' })).status, 400);
    assert.equal((await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ prompt: '' }) })).status, 400);
    assert.equal((await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ prompt: 'a', maxTokens: 999999 }) })).status, 400);
    assert.equal((await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ prompt: 'ä'.repeat(ki.GRENZEN.inhalt) }) })).status, 413);
    assert.equal(aufrufe, 0);
  } finally {
    await s.stop();
  }
});

test('POST /ki/text ohne Schlüssel liefert 503', async () => {
  let aufrufe = 0;
  const s = await starte({ konfig: ohneKey, fetch: async () => (aufrufe++, antwortOk(gut)) });
  try {
    const r = await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ prompt: 'Hallo' }) });
    assert.equal(r.status, 503);
    assert.match(r.json.error, /\.env/);
    assert.equal(aufrufe, 0);
  } finally {
    await s.stop();
  }
});

test('POST /ki/text sendet korrekt an die Claude API und liefert den Text', async () => {
  const gesehen = [];
  const s = await starte({ konfig: mitKey, fetch: async (adresse, init) => (gesehen.push({ adresse, init }), antwortOk(gut)) });
  try {
    const r = await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url, { 'Content-Type': 'application/json; charset=utf-8' }), body: JSON.stringify({ prompt: 'Schreibe einen Titel', system: '  Kurz antworten.  ', maxTokens: 200 }) });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { text: 'Hallo Kodini', modell: 'claude-sonnet-5-5', stopp: 'end_turn', tokens: { ein: 12, aus: 5 } });
    assert.ok(!r.text.includes(KEY));
    assert.equal(gesehen.length, 1);
    const { adresse, init } = gesehen[0];
    assert.equal(adresse, 'https://api.anthropic.com/v1/messages');
    assert.equal(init.method, 'POST');
    assert.deepEqual(init.headers, { 'Content-Type': 'application/json', 'anthropic-version': '2026-10-21', Authorization: 'Bearer ' + KEY });
    assert.deepEqual(JSON.parse(init.body), { model: 'claude-sonnet-5-5', max_tokens: 200, system: 'Kurz antworten.', messages: [{ role: 'user', content: 'Schreibe einen Titel' }] });
    assert.ok(init.signal instanceof AbortSignal);
    // Ohne Vorgabe darf kein system-Feld gesendet werden.
    await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ prompt: 'x' }) });
    assert.deepEqual(Object.keys(JSON.parse(gesehen[1].init.body)).sort(), ['max_tokens', 'messages', 'model']);
  } finally {
    await s.stop();
  }
});

test('Fehler der Claude API werden verständlich gemeldet', async () => {
  const faelle = [
    [401, /Schlüssel abgelehnt/],
    [402, /Guthaben/],
    [404, /Modell/],
    [429, /Limit/],
    [529, /vorübergehend/],
    [400, /abgelehnt/],
  ];
  for (const [status, muster] of faelle) {
    const s = await starte({ konfig: mitKey, fetch: async () => antwortOk({ type: 'error', error: { type: 'x', message: 'intern ' + KEY } }, status) });
    try {
      const r = await rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ prompt: 'Hallo' }) });
      assert.equal(r.status, 502, String(status));
      assert.match(r.json.error, muster, String(status));
      assert.ok(!r.text.includes(KEY), 'Details der API gehen nicht an den Browser');
    } finally {
      await s.stop();
    }
  }
});

test('Zeitüberschreitung, Netzfehler und unerwartete Antwort', async () => {
  const langsam = (adresse, init) => new Promise((_, bad) => init.signal.addEventListener('abort', () => bad(init.signal.reason)));
  const a = await starte({ konfig: mitKey, wartezeitMs: 30, fetch: langsam });
  const b = await starte({ konfig: mitKey, fetch: async () => { throw new TypeError('fetch failed'); } });
  const c = await starte({ konfig: mitKey, fetch: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('kein JSON'); } }) });
  const frage = (s) => rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ prompt: 'Hallo' }) });
  try {
    assert.equal((await frage(a)).status, 504);
    assert.equal((await frage(b)).status, 502);
    assert.equal((await frage(c)).status, 502);
    // Nach einem Fehler ist die nächste Anfrage wieder möglich (kein hängendes „aktiv“).
    assert.equal((await frage(b)).status, 502);
  } finally {
    await a.stop();
    await b.stop();
    await c.stop();
  }
});

test('nur eine KI-Anfrage gleichzeitig', async () => {
  let freigeben;
  const warte = new Promise((ok) => (freigeben = ok));
  let gestartet;
  const laeuft = new Promise((ok) => (gestartet = ok));
  const s = await starte({ konfig: mitKey, fetch: async () => (gestartet(), await warte, antwortOk(gut)) });
  const frage = () => rufe(s.url, '/ki/text', { method: 'POST', headers: kopf(s.url), body: JSON.stringify({ prompt: 'Hallo' }) });
  try {
    const erste = frage();
    await laeuft;
    assert.equal((await frage()).status, 409);
    freigeben();
    assert.equal((await erste).status, 200);
    assert.equal((await frage()).status, 200);
  } finally {
    await s.stop();
  }
});
