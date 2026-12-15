'use strict';
// Tests für sicherung62.cjs und die Schnittversionen in schnitt.cjs (Etappe 6.2).
// Alles läuft in einem temporären Ordner, StudioDaten bleibt unberührt.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini62-'));
process.env.KODINI_DATEN = tmp;
const sicherung = require('../sicherung62.cjs');
const schnitt = require('../schnitt.cjs');
const V = require('../versionen62.js');
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

async function starte(handler) {
  let url = '';
  const server = http.createServer(async (req, res) => {
    if (!(await handler(req, res, url))) { res.writeHead(404); res.end('frei'); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  return { url, stop: () => new Promise(ok => server.close(ok)) };
}
function rufe(url, pfad, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((ok, bad) => {
    const req = http.request(url + pfad, { method, headers }, res => {
      const teile = [];
      res.on('data', c => teile.push(c));
      res.on('end', () => {
        const roh = Buffer.concat(teile);
        let json = null;
        try { json = JSON.parse(roh.toString('utf8')); } catch {}
        ok({ status: res.statusCode, json, roh });
      });
    });
    req.on('error', bad);
    if (body) req.end(body); else req.end();
  });
}
function kodini(inhalt) {
  const body = Buffer.from(JSON.stringify(inhalt));
  return Buffer.concat([Buffer.from('KODINI-1\n' + createHash('sha256').update(body).digest('hex') + '\n'), body]);
}

test('ordner: Standard, .env und Umgebung', () => {
  const env = path.join(tmp, 'env-test');
  fs.writeFileSync(env, 'SICHERUNG_ORDNER=D:\\\\Sicherung\nANTHROPIC_API_KEY=x\n');
  assert.equal(sicherung.ordner({ KODINI_DATEN: tmp }, path.join(tmp, 'fehlt')), path.join(tmp, 'Sicherungen'));
  assert.equal(sicherung.ordner({ SICHERUNG_ORDNER: 'Backup' }, env, '/app'), path.resolve('/app', 'Backup'));
  fs.writeFileSync(env, 'SICHERUNG_ORDNER="/mnt/backup"\n');
  assert.equal(sicherung.ordner({}, env, '/app'), '/mnt/backup');
});

test('Sicherung schreiben, identische überspringen, auflisten und laden', async () => {
  const basis = path.join(tmp, 'S1');
  const s = await starte(sicherung.erstelle({ ordner: () => basis }));
  try {
    const id = randomUUID(), datei = kodini({ version: 1, name: 'Szene A' });
    const kopf = { origin: s.url, 'x-studio': '62', 'x-name': encodeURIComponent('Szene Ä'), 'content-length': datei.length };
    const a = await rufe(s.url, '/sicherung62/schreiben/' + id, { method: 'POST', headers: kopf, body: datei });
    assert.equal(a.status, 200);
    assert.equal(a.json.uebersprungen, false);
    assert.ok(V.zeitAusName(a.json.datei));
    const b = await rufe(s.url, '/sicherung62/schreiben/' + id, { method: 'POST', headers: kopf, body: datei });
    assert.equal(b.json.uebersprungen, true);
    const l = await rufe(s.url, '/sicherung62/liste');
    assert.equal(l.json.ordner, basis);
    assert.equal(l.json.szenen.length, 1);
    assert.equal(l.json.szenen[0].name, 'Szene Ä');
    assert.equal(l.json.szenen[0].dateien.length, 1);
    const d = await rufe(s.url, '/sicherung62/datei/' + id + '/' + a.json.datei);
    assert.equal(d.status, 200);
    assert.ok(d.roh.equals(datei));
  } finally { await s.stop(); }
});

test('Sicherung: fremde Origin, fehlender Kopf, kaputte Datei und Pfade werden abgewiesen', async () => {
  const basis = path.join(tmp, 'S2');
  const s = await starte(sicherung.erstelle({ ordner: () => basis }));
  try {
    const id = randomUUID(), datei = kodini({ version: 1 });
    const gut = { origin: s.url, 'x-studio': '62', 'x-name': 'A', 'content-length': datei.length };
    assert.equal((await rufe(s.url, '/sicherung62/schreiben/' + id, { method: 'POST', headers: { ...gut, origin: 'http://evil' }, body: datei })).status, 403);
    assert.equal((await rufe(s.url, '/sicherung62/schreiben/' + id, { method: 'POST', headers: { ...gut, 'x-studio': '3' }, body: datei })).status, 403);
    assert.equal((await rufe(s.url, '/sicherung62/schreiben/..%2F..%2Fx', { method: 'POST', headers: gut, body: datei })).status, 400);
    assert.equal((await rufe(s.url, '/sicherung62/schreiben/' + id, { method: 'POST', headers: { ...gut, 'x-name': '' }, body: datei })).status, 400);
    const kaputt = Buffer.from(datei); kaputt[kaputt.length - 2] ^= 1;
    const k = await rufe(s.url, '/sicherung62/schreiben/' + id, { method: 'POST', headers: gut, body: kaputt });
    assert.equal(k.status, 400);
    assert.match(k.json.error, /beschädigt/);
    assert.equal((await rufe(s.url, '/sicherung62/datei/' + id + '/..%2F..%2Fserver.cjs')).status, 400);
    assert.equal((await rufe(s.url, '/sicherung62/datei/' + id + '/2026-12-15T08-33-59-123Z.kodini')).status, 404);
    assert.equal(fs.existsSync(path.join(basis, 'Szenen')), false);
  } finally { await s.stop(); }
});

test('Sicherung: Aufbewahrung räumt alte Dateien weg', () => {
  const basis = path.join(tmp, 'S3'), id = randomUUID();
  const jetzt = Date.UTC(2026, 11, 15, 12);
  for (let i = 80; i >= 0; i--) sicherung.schreibe(basis, id, 'X', new Uint8Array(kodini({ i })), jetzt - i * V.TAG);
  const dateien = sicherung.dateienIn(path.join(basis, 'Szenen', id));
  assert.ok(dateien.length >= 10 && dateien.length <= 19, String(dateien.length));
  assert.equal(dateien[0].zeit, jetzt);
  assert.ok(dateien.every(d => jetzt - d.zeit <= 8 * V.WOCHE));
  assert.equal(fs.readdirSync(path.join(basis, 'Szenen', id)).filter(n => n.endsWith('.part')).length, 0);
});

const schnittStand = (b, spuren = 0) => ({ a: 0, b, vi: 0, vo: 0, ai: 0, ao: 0, g: 1, tracks: Array.from({ length: spuren }, () => ({ file: randomUUID() + '.wav', start: 0, offset: 0, end: 1, g: 1, name: 'Ton' })) });

test('Schnitt: Versionen beim Sichern, höchstens alle 5 min, Liste und Laden', async () => {
  const s = await starte((req, res, url) => schnitt(req, res, () => [], url));
  const post = (pfad, daten) => rufe(s.url, pfad, { method: 'POST', headers: { origin: s.url, 'x-studio': '3' }, body: JSON.stringify(daten) });
  try {
    const id = 'gold';
    assert.equal((await post('/sichern', { id, m: schnittStand(1) })).status, 200);
    assert.deepEqual((await post('/versionen', { id })).json, []); // erster Stand: noch nichts zu bewahren
    assert.equal((await post('/sichern', { id, m: schnittStand(2) })).status, 200);
    let liste = (await post('/versionen', { id })).json;
    assert.equal(liste.length, 1);
    assert.equal(liste[0].b, 1);
    assert.equal((await post('/sichern', { id, m: schnittStand(3) })).status, 200);
    assert.equal((await post('/versionen', { id })).json.length, 1, 'innerhalb von 5 min keine weitere Version');
    const v = await post('/version', { id, t: liste[0].t });
    assert.equal(v.status, 200);
    assert.deepEqual(v.json, schnittStand(1));
    assert.equal((await post('/version', { id, t: 123 })).status, 404);
    assert.equal((await rufe(s.url, '/versionen', { method: 'POST', headers: { origin: 'http://evil', 'x-studio': '3' }, body: JSON.stringify({ id }) })).status, 403);
    assert.deepEqual((await post('/laden', { id })).json, schnittStand(3));
  } finally { await s.stop(); }
});

test('Schnitt: keepVersion behält 30 und überspringt gleiche Inhalte', () => {
  const key = createHash('sha256').update('orbit').digest('hex');
  const save = path.join(tmp, 'Schnitt', key + '.json');
  const t0 = Date.UTC(2026, 0, 1);
  for (let i = 0; i < 40; i++) {
    fs.writeFileSync(save, JSON.stringify(schnittStand(i + 1)));
    assert.equal(schnitt.keepVersion(save, key, t0 + i * 6 * V.MINUTE), true);
  }
  assert.equal(schnitt.versions(key).length, 30);
  assert.equal(schnitt.keepVersion(save, key, t0 + 50 * 6 * V.MINUTE), false, 'gleicher Inhalt wie neueste Version');
});
