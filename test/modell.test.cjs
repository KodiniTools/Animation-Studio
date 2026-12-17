'use strict';
// Modell je Aufgabe (nach Etappe 14.3): Kleine Aufgaben gehen an ein günstigeres Modell, alles andere bleibt beim
// Hauptmodell. Geprüft werden: die Einstellungen aus .env, welche Route welches Modell fragt, der Rückfall auf das
// Hauptmodell, wenn die API das kleine ablehnt, und die Anzeige auf der Blender-Seite.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-modell-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const ki = require('../ki.cjs');
const B140 = require('../blender140.js');
const seite = require('../testhilfe/seite.cjs');
const wurzel = path.join(__dirname, '..');

const DATEI = path.join(TMP, 'Eins.blend');
const SZENE = {
  name: 'Scene', start: 1, ende: 48, fps: 24, engine: 'CYCLES', kamera: 'Camera', samples: 64,
  ...B140.inhalt({
    objekte: [
      { name: 'Cube', art: 'MESH', ort: [0, 0, 0], drehung: [0, 0, 0], groesse: [1, 1, 1], sichtbar: true, material: [{ name: 'Rot', farbe: '#E73F3F', metall: 0, rauheit: 0.5 }] },
      { name: 'Camera', art: 'CAMERA', ort: [7, -7, 5], brennweite: 50 },
    ],
    welt: { farbe: '#404040', staerke: 1 },
  }),
};
const ANFRAGE = { datei: DATEI, szene: 'Scene', anweisung: 'Mach den Würfel golden', verlauf: [], aktiv: [] };
const gut = (modell) => ({ ok: true, status: 200, json: async () => ({ model: modell, content: [{ type: 'text', text: JSON.stringify({ antwort: 'Gold.', aenderungen: [] }) }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 } }) });
const fehler = (status) => ({ ok: false, status, json: async () => ({ type: 'error', error: { type: 'x', message: 'abgelehnt' } }) });

async function starte(optionen) {
  const handler = ki.erstelle({ blenderSzene: (d, n) => (d === DATEI && n === 'Scene' ? SZENE : null), ...optionen });
  let url = '';
  const server = http.createServer(async (req, res) => { if (!(await handler(req, res, url))) { res.writeHead(404); res.end('nicht-ki'); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  return { url, stop: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}
const ruf = async (url, pfad, body) => { const r = await fetch(url + pfad, { method: 'POST', headers: { Origin: url, 'X-Studio': '6', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
const beide = () => ({ key: 'sk-test', modell: 'claude-sonnet-5-5', modellKlein: 'claude-haiku-5-5' });

test('Modell · Einstellungen: Vorgabe, eigene Wahl, ungültige Namen', () => {
  const datei = path.join(TMP, '.env');
  assert.equal(ki.STANDARD_MODELL, 'claude-sonnet-5-5');
  assert.equal(ki.STANDARD_MODELL_KLEIN, 'claude-haiku-5-5');
  assert.deepEqual(ki.einstellungen({}, path.join(TMP, 'fehlt.env')), { key: '', modell: 'claude-sonnet-5-5', modellKlein: 'claude-haiku-5-5' });
  fs.writeFileSync(datei, 'ANTHROPIC_API_KEY=k\nKODINI_KI_MODELL=claude-opus-5-5\nKODINI_KI_MODELL_KLEIN=claude-sonnet-5-5\n');
  assert.deepEqual(ki.einstellungen({}, datei), { key: 'k', modell: 'claude-opus-5-5', modellKlein: 'claude-sonnet-5-5' });
  assert.equal(ki.einstellungen({ KODINI_KI_MODELL_KLEIN: 'claude-haiku-5-5' }, datei).modellKlein, 'claude-haiku-5-5', 'Umgebung vor Datei');
  fs.writeFileSync(datei, 'ANTHROPIC_API_KEY=k\nKODINI_KI_MODELL_KLEIN=Böses Modell!\n');
  assert.equal(ki.einstellungen({}, datei).modellKlein, 'claude-haiku-5-5');
});

test('Modell · /ki/blender fragt das kleine Modell, /ki/text und /ki/status bleiben wie bisher', async () => {
  const gesendet = [];
  const s = await starte({ konfig: beide, fetch: async (u, o) => { const r = JSON.parse(o.body); gesendet.push(r); return gut(r.model); } });
  try {
    const [st, j] = await ruf(s.url, '/ki/blender', ANFRAGE);
    assert.equal(st, 200);
    assert.equal(gesendet.length, 1);
    assert.equal(gesendet[0].model, 'claude-haiku-5-5');
    assert.equal(j.modell, 'claude-haiku-5-5', 'die Seite erfährt, wer geantwortet hat');
    assert.deepEqual(gesendet[0].output_config.format.schema, B140.SCHEMA, 'die Anfrage selbst ist unverändert');
    assert.equal(gesendet[0].max_tokens, ki.GRENZEN.szeneTokens);
    const [st2, j2] = await ruf(s.url, '/ki/text', { prompt: 'Hallo' });
    assert.equal(st2, 200);
    assert.equal(gesendet[1].model, 'claude-sonnet-5-5');
    assert.equal(j2.modell, 'claude-sonnet-5-5');
    const status = await (await fetch(s.url + '/ki/status')).json();
    assert.equal(status.modell, 'claude-sonnet-5-5');
    assert.equal(status.modellKlein, 'claude-haiku-5-5');
    assert.ok(!JSON.stringify(status).includes('sk-test'));
  } finally { await s.stop(); }
});

test('Modell · lehnt die API das kleine Modell ab, geht dieselbe Anfrage einmal an das Hauptmodell', async () => {
  for (const status of [400, 403, 404]) {
    const gesendet = [];
    const s = await starte({ konfig: beide, fetch: async (u, o) => { const r = JSON.parse(o.body); gesendet.push(r); return r.model === 'claude-haiku-5-5' ? fehler(status) : gut(r.model); } });
    try {
      const [st, j] = await ruf(s.url, '/ki/blender', ANFRAGE);
      assert.equal(st, 200, String(status));
      assert.deepEqual(gesendet.map((r) => r.model), ['claude-haiku-5-5', 'claude-sonnet-5-5']);
      assert.equal(j.modell, 'claude-sonnet-5-5');
      const { model: a, ...restA } = gesendet[0], { model: b, ...restB } = gesendet[1];
      assert.deepEqual(restA, restB, 'bis auf das Modell dieselbe Anfrage');
      // danach ist die nächste Anfrage wieder möglich
      assert.equal((await ruf(s.url, '/ki/blender', ANFRAGE))[0], 200);
    } finally { await s.stop(); }
  }
});

test('Modell · andere Fehler des kleinen Modells und Fehler des Hauptmodells werden nicht wiederholt', async () => {
  for (const status of [401, 429, 500, 529]) {
    let aufrufe = 0;
    const s = await starte({ konfig: beide, fetch: async () => { aufrufe++; return fehler(status); } });
    try {
      const [st] = await ruf(s.url, '/ki/blender', ANFRAGE);
      assert.equal(st, 502, String(status));
      assert.equal(aufrufe, 1, 'kein zweiter Versuch bei ' + status);
    } finally { await s.stop(); }
  }
  // beide Modelle lehnen ab: zwei Aufrufe, dann die gewohnte Meldung
  let aufrufe = 0;
  const s = await starte({ konfig: beide, fetch: async () => { aufrufe++; return fehler(404); } });
  try {
    const [st, j] = await ruf(s.url, '/ki/blender', ANFRAGE);
    assert.equal(st, 502); assert.match(j.error, /Modell unbekannt/); assert.equal(aufrufe, 2);
  } finally { await s.stop(); }
  // Netzfehler beim kleinen Modell: kein zweiter Versuch
  aufrufe = 0;
  const n = await starte({ konfig: beide, fetch: async () => { aufrufe++; throw new TypeError('fetch failed'); } });
  try { assert.equal((await ruf(n.url, '/ki/blender', ANFRAGE))[0], 502); assert.equal(aufrufe, 1); } finally { await n.stop(); }
});

test('Modell · gleiche Namen oder fehlende Angabe schalten die Aufteilung ab', async () => {
  for (const konfig of [() => ({ key: 'sk-test', modell: 'claude-sonnet-5-5', modellKlein: 'claude-sonnet-5-5' }), () => ({ key: 'sk-test', modell: 'claude-sonnet-5-5' })]) {
    const gesendet = [];
    const s = await starte({ konfig, fetch: async (u, o) => { const r = JSON.parse(o.body); gesendet.push(r.model); return fehler(404); } });
    try {
      assert.equal((await ruf(s.url, '/ki/blender', ANFRAGE))[0], 502);
      assert.deepEqual(gesendet, ['claude-sonnet-5-5'], 'ein Aufruf, kein Rückfall auf sich selbst');
    } finally { await s.stop(); }
  }
});

test('Modell · Einbindung: nur /ki/blender ist klein, die Blender-Seite zeigt das Modell', () => {
  const quelle = fs.readFileSync(path.join(wurzel, 'ki.cjs'), 'utf8');
  assert.equal((quelle.match(/klein: true/g) || []).length, 1, 'genau eine Aufgabe läuft über das kleine Modell');
  assert.match(quelle, /schema: B140\.SCHEMA \} \},\s*\}\), \{[^}]*klein: true \}\)/);
  const blender = seite('blender');
  assert.equal((blender.match(/\+modellKurz\(j\.modell\)/g) || []).length, 4, 'drei Antwortzeilen und die Meldung bei abgeschnittenem Skript');
  assert.match(blender, /abgeschnitten'\+\(j\.tokens&&j\.tokens\.aus!=null\?' \(verbraucht: '/);
  assert.match(require('../blender143.js').systemText(), /Halte das Skript kompakt: in der Regel 80 bis 250 Zeilen/);
  const modellKurz = new Function(blender.match(/function modellKurz\(m\)\{.*\}/)[0] + ';return modellKurz')();
  assert.deepEqual(['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5', 'claude-haiku-5-5-20261007', 'anderes-modell', '', null].map(modellKurz),
    [' · Haiku 5.5', ' · Sonnet 5.5', ' · Opus 5', ' · Haiku 5.5', ' · anderes-modell', '', '']);
  assert.match(fs.readFileSync(path.join(wurzel, '.env.beispiel'), 'utf8'), /KODINI_KI_MODELL_KLEIN=claude-haiku-5-5/);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /Modell je Aufgabe/);
});
