'use strict';
// Etappe 9.4 · Filme aus mehreren Szenen (Regeln, Dateien, Verbinden mit FFmpeg) und „Neues Projekt erstellen“
// (Schema, Antwort, Route /ki/film). Es wird keine echte Verbindung zur Claude API aufgebaut.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const DATEN = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-film94-'));
process.env.KODINI_DATEN = DATEN;
const F = require('../film94.js');
const film94 = require('../film94.cjs');
const K = require('../ki82.js');
const R = require('../regie90.js');
const ki = require('../ki.cjs');

const wurzel = path.join(__dirname, '..');
const KEY = 'sk-test-geheim-94';
const ID = '11111111-1111-4111-8111-111111111111', ID2 = '22222222-2222-4222-8222-222222222222';
const SZ = (n) => 'aaaaaaaa-aaaa-4aaa-8aaa-' + String(n).padStart(12, '0');
const wirft = (fn, muster) => assert.throws(fn, (e) => e instanceof F.FilmFehler && muster.test(e.message), String(muster));
const wirftKi = (fn, muster) => assert.throws(fn, (e) => e instanceof K.KiRegelFehler && muster.test(e.message), String(muster));
const film = (...teile) => { const f = F.neu(ID, 'Probe', 5); teile.forEach((t) => F.hinzu(f, t)); return f; };
const hatFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;

test.after(() => fs.rmSync(DATEN, { recursive: true, force: true }));

test('Neuer Film, Teile anhängen: Kennungen zählen hoch, Vorgaben für Übergang und Blende', () => {
  const f = F.neu(ID, '  Werbefilm ', 5);
  assert.deepEqual(f, { format: 1, id: ID, name: 'Werbefilm', erstellt: 5, geaendert: 5, teile: [], ausgabe: null });
  const a = F.hinzu(f, { szene: SZ(1), name: 'Auftakt', dauer: 6 });
  const b = F.hinzu(f, { video: 'Kodini-Szene-1-abc123.mp4', name: 'Clip', dauer: 4.25, uebergang: 'none', blende: 1 });
  assert.deepEqual(a, { id: 1, szene: SZ(1), name: 'Auftakt', video: '', stand: '', dauer: 6, uebergang: 'fade', blende: F.GRENZEN.blende });
  assert.deepEqual([b.id, b.szene, b.video, b.uebergang, b.blende], [2, null, 'Kodini-Szene-1-abc123.mp4', 'none', 1]);
  const c = F.hinzu(f, { szene: SZ(3), name: 'Vorn', dauer: 3 }, 0);
  assert.deepEqual(f.teile.map((t) => t.id), [3, 1, 2]);
  assert.equal(c.id, 3);
  assert.deepEqual(F.pruefe(JSON.parse(JSON.stringify(f))), f, 'ein gültiger Film übersteht Speichern und Laden unverändert');
});

test('Ordnen, entfernen, setzen: nur erlaubte Felder und Werte', () => {
  const f = film({ szene: SZ(1), name: 'A', dauer: 5 }, { szene: SZ(2), name: 'B', dauer: 5 }, { szene: SZ(3), name: 'C', dauer: 5 });
  F.verschieben(f, 3, -1);
  assert.deepEqual(f.teile.map((t) => t.name), ['A', 'C', 'B']);
  wirft(() => F.verschieben(f, 1, -1), /schon am Anfang/);
  wirft(() => F.verschieben(f, 2, 1), /schon am Ende/);
  F.setzen(f, 1, 'uebergang', 'wischen'); F.setzen(f, 1, 'blende', '1.25'); F.setzen(f, 1, 'name', ' Anfang ');
  assert.deepEqual([f.teile[0].uebergang, f.teile[0].blende, f.teile[0].name], ['wischen', 1.25, 'Anfang']);
  wirft(() => F.setzen(f, 1, 'uebergang', 'iris'), /Übergang gibt es nicht/);
  wirft(() => F.setzen(f, 1, 'blende', 5), /zwischen 0.2 und 2 s/);
  wirft(() => F.setzen(f, 1, 'blende', 'abc'), /zwischen/);
  wirft(() => F.setzen(f, 1, 'name', ''), /Name/);
  wirft(() => F.setzen(f, 1, 'video', 'x.mp4'), /lässt sich nicht setzen/);
  wirft(() => F.setzen(f, 99, 'name', 'x'), /gibt es nicht mehr/);
  assert.deepEqual([f.teile[0].uebergang, f.teile[0].blende, f.teile[0].name], ['wischen', 1.25, 'Anfang'], 'abgelehnte Werte ändern nichts');
  assert.equal(F.entfernen(f, 3).name, 'C');
  assert.deepEqual(f.teile.map((t) => t.id), [1, 2]);
  assert.equal(F.hinzu(f, { szene: SZ(4), name: 'D', dauer: 2 }).id, 3);
});

test('Blenden, Dauer und Zeiten: Blenden verkürzen den Film und sind höchstens halb so lang wie der kürzere Nachbar', () => {
  const f = film({ szene: SZ(1), name: 'A', dauer: 6, blende: 1 }, { szene: SZ(2), name: 'B', dauer: 1, blende: 2 }, { szene: SZ(3), name: 'C', dauer: 4, uebergang: 'none' }, { szene: SZ(4), name: 'D', dauer: 3, blende: 2 });
  assert.deepEqual(F.blenden(f), [0.5, 0.5, 0, 0]);
  assert.equal(F.dauer(f), 13);
  assert.deepEqual(F.zeiten(f), [0, 5.5, 6, 10]);
  assert.equal(F.dauer(F.neu(ID, 'leer')), 0);
  assert.deepEqual([F.dauerText(8), F.dauerText(17.64), F.dauerText(92), F.dauerText(59.6)], ['8 s', '17.6 s', '1:32 min', '1:00 min']);
});

test('Zustand eines Teils: bereit, neu exportieren oder fehlend', () => {
  const kat = [{ id: SZ(1), rev: 'r2' }], da = ['a.mp4'];
  const t = (x) => ({ id: 1, szene: SZ(1), name: 'A', video: '', stand: '', dauer: 5, uebergang: 'fade', blende: 0.6, ...x });
  assert.equal(F.zustand(t(), kat, da), 'export', 'noch nie exportiert');
  assert.equal(F.zustand(t({ video: 'a.mp4', stand: 'r2' }), kat, da), 'bereit');
  assert.equal(F.zustand(t({ video: 'a.mp4', stand: 'r1' }), kat, da), 'export', 'Szene seither geändert');
  assert.equal(F.zustand(t({ video: 'weg.mp4', stand: 'r2' }), kat, da), 'export', 'MP4 gelöscht, Szene noch da');
  assert.equal(F.zustand(t({ video: 'a.mp4', stand: 'r1' }), [], da), 'bereit', 'Szene gelöscht, MP4 bleibt verwendbar');
  assert.equal(F.zustand(t({ video: 'weg.mp4' }), [], da), 'fehlt');
  assert.equal(F.zustand(t({ szene: null, video: 'a.mp4' }), kat, da), 'bereit');
  assert.equal(F.zustand(t({ szene: null, video: 'weg.mp4' }), kat, da), 'fehlt');
});

test('Abdruck: ändert sich mit Reihenfolge, Übergang, Stand und Bildrate, nicht mit dem Namen', () => {
  const f = film({ szene: SZ(1), name: 'A', dauer: 5 }, { szene: SZ(2), name: 'B', dauer: 5 });
  f.teile[0].video = 'a.mp4'; f.teile[0].stand = 'r1'; f.teile[1].video = 'b.mp4'; f.teile[1].stand = 'r1';
  const a = F.abdruck(f, 30);
  F.setzen(f, 1, 'name', 'Anders'); assert.equal(F.abdruck(f, 30), a);
  assert.notEqual(F.abdruck(f, 25), a);
  F.setzen(f, 1, 'blende', 1); assert.notEqual(F.abdruck(f, 30), a);
  F.setzen(f, 1, 'blende', 0.6); F.setzen(f, 1, 'uebergang', 'none'); const hart = F.abdruck(f, 30); assert.notEqual(hart, a);
  F.setzen(f, 1, 'blende', 1.5); assert.equal(F.abdruck(f, 30), hart, 'bei hartem Schnitt zählt die Blende nicht');
  F.setzen(f, 1, 'uebergang', 'fade'); F.setzen(f, 1, 'blende', 0.6); assert.equal(F.abdruck(f, 30), a);
  f.teile[1].stand = 'r2'; assert.notEqual(F.abdruck(f, 30), a);
  f.teile[1].stand = 'r1'; F.verschieben(f, 1, 1); assert.notEqual(F.abdruck(f, 30), a);
});

test('Prüfung der Filmdatei: Pfade, Grenzen und fremde Felder', () => {
  const gut = film({ szene: SZ(1), name: 'A', dauer: 5 });
  const mit = (x) => ({ ...JSON.parse(JSON.stringify(gut)), ...x }), teil = (x) => mit({ teile: [{ ...gut.teile[0], ...x }] });
  assert.equal('fremd' in F.pruefe(mit({ fremd: 1 })), false);
  for (const v of ['../geheim.mp4', 'a/b.mp4', 'a\\b.mp4', 'C:x.mp4', 'film.exe', 'x.mp4\u0000', '.mp4']) wirft(() => F.pruefe(teil({ video: v })), /Video/);
  for (const v of ['Kodini-Szene-1797376052563-7443fb.mp4', 'Mein Video (2).MOV', 'clip.webm']) assert.equal(F.pruefe(teil({ video: v })).teile[0].video, v);
  wirft(() => F.pruefe(teil({ szene: null, video: '' })), /Video fehlt/);
  wirft(() => F.pruefe(teil({ szene: 'keine-uuid' })), /Szene/);
  wirft(() => F.pruefe(teil({ dauer: 0 })), /Dauer/);
  wirft(() => F.pruefe(teil({ dauer: F.GRENZEN.teilDauer + 1 })), /Dauer/);
  wirft(() => F.pruefe(teil({ dauer: NaN })), /Dauer/);
  wirft(() => F.pruefe(teil({ id: 0 })), /Teil ungültig/);
  wirft(() => F.pruefe(teil({ uebergang: 'constructor' })), /Übergang/);
  wirft(() => F.pruefe(mit({ format: 2 })), /ungültig/);
  wirft(() => F.pruefe(mit({ id: 'x' })), /Kennung/);
  wirft(() => F.pruefe(mit({ name: '   ' })), /Namen/);
  wirft(() => F.pruefe(mit({ name: 'x'.repeat(81) })), /Namen/);
  wirft(() => F.pruefe(mit({ teile: [gut.teile[0], gut.teile[0]] })), /doppelt/);
  wirft(() => F.pruefe(mit({ ausgabe: { datei: '../x.mp4', zeit: 1, dauer: 1, abdruck: '' } })), /Ausgabe/);
  wirft(() => F.pruefe(null), /ungültig/);
  const voll = F.neu(ID, 'Voll');
  for (let i = 0; i < F.GRENZEN.teile; i++) F.hinzu(voll, { szene: SZ(i), name: 'T' + i, dauer: 10 });
  wirft(() => F.hinzu(voll, { szene: SZ(99), name: 'zu viel', dauer: 10 }), /höchstens 24 Teile/);
  const lang = F.neu(ID, 'Lang');
  for (let i = 0; i < 3; i++) F.hinzu(lang, { video: 'v' + i + '.mp4', name: 'V' + i, dauer: 600, uebergang: 'none' });
  wirft(() => F.hinzu(lang, { video: 'v9.mp4', name: 'V9', dauer: 5, uebergang: 'none' }), /höchstens 30 Minuten/);
  assert.equal(lang.teile.length, 3);
});

test('FFmpeg-Aufruf: gemessene Längen, Übergänge als xfade, harter Schnitt als concat, Stille für Teile ohne Ton', () => {
  const f = film({ szene: SZ(1), name: 'A', dauer: 4 }, { szene: SZ(2), name: 'B', dauer: 3, uebergang: 'none' }, { szene: SZ(3), name: 'C', dauer: 5, uebergang: 'wischen', blende: 1 }, { szene: SZ(4), name: 'D', dauer: 2 });
  const q = [{ datei: '/v/a.mp4', dauer: 4.04, ton: true }, { datei: '/v/b.mp4', dauer: 3, ton: false }, { datei: '/v/c.mp4', dauer: 5, ton: true }, { datei: '/v/d.mp4', dauer: 2, ton: false }];
  const r = F.ffmpeg(f, q, { breite: 1920, hoehe: 1080, bildrate: 30, ziel: '/v/x.part' });
  const fc = r.args[r.args.indexOf('-filter_complex') + 1];
  assert.deepEqual(r.args.slice(0, 8), ['-i', '/v/a.mp4', '-i', '/v/b.mp4', '-i', '/v/c.mp4', '-i', '/v/d.mp4']);
  assert.equal(r.dauer, 4.04 - 0.6 + 3 + 5 - 1 + 2);
  assert.equal(r.ton, true);
  assert.match(fc, /\[v0\]\[v1\]xfade=transition=fade:duration=0\.6:offset=3\.44\[vv1\]/);
  assert.match(fc, /\[vv1\]\[v2\]concat=n=2:v=1:a=0/);
  assert.match(fc, /\[vv2\]\[v3\]xfade=transition=wipeleft:duration=1:offset=10\.44\[vv3\]/);
  assert.match(fc, /\[a0\]\[a1\]acrossfade=d=0\.6/);
  assert.equal((fc.match(/anullsrc/g) || []).length, 2, 'zwei Teile ohne Ton bekommen Stille');
  assert.match(fc, /scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080/);
  assert.deepEqual(r.args.slice(-3), ['-f', 'mp4', '/v/x.part']);
  assert.equal(r.args[r.args.indexOf('-t') + 1], String(r.dauer));
  const stumm = F.ffmpeg(f, q.map((x) => ({ ...x, ton: false })), { breite: 1280, hoehe: 720, bildrate: 24, ziel: 'x' });
  assert.ok(stumm.args.includes('-an') && !/anullsrc|acrossfade/.test(stumm.args.join(' ')), 'ohne jede Tonspur entsteht ein Film ohne Ton');
  wirft(() => F.ffmpeg(F.neu(ID, 'leer'), [], { breite: 1920, hoehe: 1080, bildrate: 30, ziel: 'x' }), /noch keine Teile/);
  wirft(() => F.ffmpeg(f, q.slice(1), { breite: 1920, hoehe: 1080, bildrate: 30, ziel: 'x' }), /nicht lesbar/);
  wirft(() => F.ffmpeg(f, q, { breite: 1921, hoehe: 1080, bildrate: 30, ziel: 'x' }), /Bildgrösse/);
  wirft(() => F.ffmpeg(f, q, { breite: 1920, hoehe: 1080, bildrate: 17, ziel: 'x' }), /Bildrate/);
});

test('Server: Filme als Dateien speichern, lesen, auflisten; Zeiten und Ausgabe bestimmt der Server', () => {
  const f = film({ szene: SZ(1), name: 'A', dauer: 5 });
  const a = film94.speichere(ID, { ...f, erstellt: 999, geaendert: 999, ausgabe: { datei: 'fremd.mp4', zeit: 1, dauer: 1, abdruck: 'x' } }, 1000);
  assert.deepEqual([a.erstellt, a.geaendert, a.ausgabe], [1000, 1000, null], 'die Oberfläche kann keine Ausgabe unterschieben');
  assert.ok(fs.existsSync(path.join(DATEN, 'Filme', ID + '.json')));
  const b = film94.speichere(ID, { ...a, name: 'Neu' }, 2000);
  assert.deepEqual([b.erstellt, b.geaendert, b.name], [1000, 2000, 'Neu']);
  assert.deepEqual(film94.lies(ID), b);
  film94.speichere(ID2, F.neu(ID2, 'Zweiter'), 3000);
  assert.deepEqual(film94.liste().map((x) => [x.name, x.teile, x.dauer]), [['Zweiter', 0, 0], ['Neu', 1, 5]]);
  assert.throws(() => film94.speichere(ID2, f), (e) => e.status === 422 && /Kennung/.test(e.message));
  assert.throws(() => film94.speichere(ID, { ...f, name: '' }), (e) => e.status === 422);
  assert.equal(film94.lies('../' + ID), null);
  fs.writeFileSync(path.join(DATEN, 'Filme', SZ(7) + '.json'), '{kaputt');
  assert.equal(film94.lies(SZ(7)), null);
  assert.equal(film94.liste().length, 2, 'eine beschädigte Datei fällt aus der Liste, ohne die anderen zu stören');
  assert.deepEqual(fs.readdirSync(path.join(DATEN, 'Filme')).filter((n) => n.endsWith('.part')), []);
});

async function mitServer(folder, fn) {
  let url = '';
  const server = http.createServer(async (req, res) => { if (!(await film94(req, res, url, folder, () => fs.readdirSync(folder)))) { res.writeHead(404); res.end('nicht-film'); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  try { await fn(url); } finally { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); }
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

test('Routen /film94: nur vom Studio aus schreibbar, Fehler als Meldung, Löschen entfernt nie ein Video', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-film94-v-'));
  fs.writeFileSync(path.join(folder, 'bleibt.mp4'), 'x');
  try {
    await mitServer(folder, async (url) => {
      const id = '33333333-3333-4333-8333-333333333333', f = F.neu(id, 'Über HTTP');
      F.hinzu(f, { video: 'bleibt.mp4', name: 'Clip', dauer: 2 });
      const kopf = { Origin: url, 'Content-Type': 'application/json' };
      assert.equal((await rufe(url, '/film94/film/' + id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })).status, 403);
      assert.equal((await rufe(url, '/film94/film/' + id, { method: 'PUT', headers: { ...kopf, Origin: 'http://boese.example' }, body: JSON.stringify(f) })).status, 403);
      assert.equal(film94.lies(id), null);
      const put = await rufe(url, '/film94/film/' + id, { method: 'PUT', headers: kopf, body: JSON.stringify(f) });
      assert.equal(put.status, 200); assert.equal(put.json.teile.length, 1); assert.ok(put.json.geaendert > 0);
      assert.deepEqual((await rufe(url, '/film94/film/' + id)).json, put.json);
      assert.ok((await rufe(url, '/film94/liste')).json.some((x) => x.id === id));
      assert.equal((await rufe(url, '/film94/film/' + id, { method: 'PUT', headers: kopf, body: '{kein json' })).status, 422);
      assert.equal((await rufe(url, '/film94/film/' + id, { method: 'PUT', headers: kopf, body: JSON.stringify({ ...f, teile: [{ ...f.teile[0], video: '../x.mp4' }] }) })).status, 422);
      assert.equal((await rufe(url, '/film94/film/' + id, { method: 'PUT', headers: kopf, body: JSON.stringify({ ...f, name: 'x'.repeat(F.GRENZEN.bytes + 10) }) })).status, 413);
      assert.equal((await rufe(url, '/film94/film/..%2Fx')).status, 404);
      assert.equal((await rufe(url, '/film94/film/' + SZ(9))).status, 404);
      assert.equal((await rufe(url, '/film94/bauen/' + SZ(9) + '/30', { method: 'POST', headers: kopf })).status, 404);
      assert.equal((await rufe(url, '/film94/bauen/' + id + '/17', { method: 'POST', headers: kopf })).status, 422);
      fs.renameSync(path.join(folder, 'bleibt.mp4'), path.join(folder, 'weg.mp4'));
      const fehlt = await rufe(url, '/film94/bauen/' + id + '/30', { method: 'POST', headers: kopf });
      assert.equal(fehlt.status, 422); assert.match(fehlt.json.error, /Das Video zu «Clip» fehlt/);
      fs.renameSync(path.join(folder, 'weg.mp4'), path.join(folder, 'bleibt.mp4'));
      assert.deepEqual((await rufe(url, '/film94/stand')).json.laeuft, false);
      assert.equal((await rufe(url, '/film94/stopp', { method: 'POST', headers: kopf })).status, 200);
      assert.equal((await rufe(url, '/film94/film/' + id, { method: 'DELETE' })).status, 403);
      assert.equal((await rufe(url, '/film94/film/' + id, { method: 'DELETE', headers: kopf })).status, 200);
      assert.equal(film94.lies(id), null);
      assert.ok(fs.existsSync(path.join(folder, 'bleibt.mp4')), 'das Video bleibt');
      assert.equal((await rufe(url, '/andere')).text, 'nicht-film');
    });
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

test('Verbinden mit echtem FFmpeg: drei Teile mit Blende und Schnitt ergeben ein MP4 der berechneten Länge', { skip: !hatFfmpeg && 'FFmpeg ist auf diesem Rechner nicht installiert' }, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-film94-b-'));
  try {
    const clip = (name, farbe, s, extra = []) => execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=' + farbe + ':s=' + s + ':r=25:d=2', ...extra, '-pix_fmt', 'yuv420p', '-shortest', path.join(folder, name)]);
    clip('a.mp4', 'red', '320x180'); clip('b.mp4', 'green', '160x120', ['-f', 'lavfi', '-i', 'sine=f=440:d=2']); clip('c.mp4', 'blue', '320x180');
    const id = '44444444-4444-4444-8444-444444444444', f = F.neu(id, 'Echt');
    F.hinzu(f, { video: 'a.mp4', name: 'A', dauer: 2, uebergang: 'fade', blende: 0.5 });
    F.hinzu(f, { video: 'b.mp4', name: 'B', dauer: 2, uebergang: 'none' });
    F.hinzu(f, { video: 'c.mp4', name: 'C', dauer: 2 });
    film94.speichere(id, f);
    const videos = () => fs.readdirSync(folder);
    await film94.baue(id, 30, folder, videos);
    assert.equal(film94.stand().laeuft, true);
    await assert.rejects(film94.baue(id, 30, folder, videos), (e) => e.status === 409);
    await film94.fertig();
    const st = film94.stand();
    assert.equal(st.fehler, ''); assert.equal(st.anteil, 1); assert.match(st.datei, /^Kodini-Film-\d+-444444\.mp4$/);
    const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,avg_frame_rate:format=duration', '-of', 'json', path.join(folder, st.datei)]).toString());
    const bild = p.streams.find((s) => s.codec_type === 'video');
    assert.deepEqual([bild.width, bild.height, bild.avg_frame_rate], [320, 180, '30/1'], 'Grösse des ersten Teils, gewählte Bildrate');
    assert.ok(p.streams.some((s) => s.codec_type === 'audio'), 'hat ein Teil Ton, hat der Film eine Tonspur');
    assert.ok(Math.abs(Number(p.format.duration) - 5.5) < 0.15, 'Länge ' + p.format.duration);
    const danach = film94.lies(id);
    assert.equal(danach.ausgabe.datei, st.datei); assert.equal(danach.ausgabe.abdruck, F.abdruck(danach, 30));
    assert.deepEqual(videos().filter((n) => n.endsWith('.part')), []);
    // Abbruch hinterlässt keine Teildatei und keinen neuen Film.
    await film94.baue(id, 30, folder, videos); film94.stopp(); await film94.fertig();
    assert.equal(film94.stand().fehler, 'Abgebrochen.');
    assert.equal(videos().filter((n) => /^Kodini-Film-/.test(n)).length, 1);
    assert.deepEqual(videos().filter((n) => n.endsWith('.part')), []);
    assert.equal(film94.lies(id).ausgabe.datei, st.datei);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

// ── Neues Projekt erstellen
const sz = (name, dauer, extra = {}) => ({ name, dauer, absicht: 'Zeigt ' + name, text: '', uebergang: 'fade', blende: 0.6, ...extra });
const plan = (szenen = [sz('Auftakt', 6, { text: 'Willkommen' }), sz('Mitte', 8, { uebergang: 'wischen', blende: 0.8 }), sz('Schluss', 5, { uebergang: 'none' })], extra = {}) => ({ antwort: 'Drei Szenen.', titel: 'Werkstattfilm', szenen, ...extra });

test('Filmplan lesen: Grenzen für Szenenzahl, Dauer und Übergang, Texte werden gekürzt', () => {
  const p = K.leseFilm(JSON.stringify(plan()));
  assert.deepEqual([p.antwort, p.titel, p.szenen.length], ['Drei Szenen.', 'Werkstattfilm', 3]);
  assert.deepEqual(p.szenen[1], { name: 'Mitte', dauer: 8, absicht: 'Zeigt Mitte', text: '', uebergang: 'wischen', blende: 0.8 });
  assert.equal(K.leseFilm('```json\n' + JSON.stringify(plan()) + '\n```').szenen.length, 3);
  const kurz = K.leseFilm(JSON.stringify(plan([sz('  Viel\n Raum  ', 5, { absicht: 'x'.repeat(900), text: 'y'.repeat(900), blende: 9 })], { titel: ' ' })));
  assert.deepEqual([kurz.titel, kurz.szenen[0].name, kurz.szenen[0].absicht.length, kurz.szenen[0].text.length, kurz.szenen[0].blende], ['Film', 'Viel Raum', K.FILM_GRENZEN.absicht, K.FILM_GRENZEN.text, F.GRENZEN.blendeMax]);
  assert.deepEqual(K.leseFilm(JSON.stringify(plan([]))).szenen, [], 'ein Rat ohne Plan ist erlaubt');
  wirftKi(() => K.leseFilm(JSON.stringify(plan(Array.from({ length: 7 }, (_, i) => sz('S' + i, 5))))), /7 Szenen, erlaubt sind höchstens 6/);
  wirftKi(() => K.leseFilm(JSON.stringify(plan([sz('Lang', 61)]))), /ganze Sekunden von 3 bis 60/);
  wirftKi(() => K.leseFilm(JSON.stringify(plan([sz('Kurz', 2)]))), /ganze Sekunden/);
  wirftKi(() => K.leseFilm(JSON.stringify(plan([sz('Krumm', 5.5)]))), /ganze Sekunden/);
  wirftKi(() => K.leseFilm(JSON.stringify(plan([sz('Iris', 5, { uebergang: 'iris' })]))), /Übergang «iris» gibt es nicht/);
  wirftKi(() => K.leseFilm(JSON.stringify(plan([sz('Proto', 5, { uebergang: 'constructor' })]))), /gibt es nicht/);
  wirftKi(() => K.leseFilm(JSON.stringify(plan([{ name: 'x' }]))), /erwartete Form/);
  wirftKi(() => K.leseFilm(JSON.stringify({ antwort: 'x', szenen: [] })), /erwartete Form/);
  wirftKi(() => K.leseFilm('kein json'), /nicht lesbar/);
});

test('Schema, Vorgabe und Anfrage für den Filmplan', () => {
  const s = K.SCHEMA_FILM;
  assert.deepEqual(s.required, ['antwort', 'titel', 'szenen']);
  assert.equal(s.additionalProperties, false);
  assert.deepEqual(s.properties.szenen.items.properties.uebergang.enum, Object.keys(F.UEBERGAENGE));
  assert.equal(s.properties.szenen.items.properties.dauer.type, 'integer');
  assert.equal(s.properties.szenen.items.additionalProperties, false);
  const vorgabe = K.systemFilm();
  for (const wort of ['höchstens ' + K.FILM_GRENZEN.szenen, String(K.FILM_GRENZEN.dauerMax), ...Object.keys(F.UEBERGAENGE)]) assert.ok(vorgabe.includes(wort), wort);
  assert.ok(!vorgabe.includes('ß'));
  const a = K.pruefeFilmAnfrage({ stufe: 'co', anweisung: '  Werbefilm  ', bilder: ['logo.png', 'foto.jpg'] });
  assert.deepEqual([a.stufe, a.anweisung, a.bilder], ['co', 'Werbefilm', ['logo.png', 'foto.jpg']]);
  const n = K.nachrichtFilm(a);
  assert.ok(n.includes('Werbefilm') && n.includes('logo.png'));
  assert.match(K.nachrichtFilm(K.pruefeFilmAnfrage({ stufe: 'assistent', anweisung: 'Rat' })), /berat|Assistent|keinen Plan|leere/i);
  wirftKi(() => K.pruefeFilmAnfrage({ stufe: 'co', anweisung: '   ' }), /./);
  wirftKi(() => K.pruefeFilmAnfrage({ stufe: 'chef', anweisung: 'x' }), /./);
  wirftKi(() => K.pruefeFilmAnfrage({ stufe: 'co', anweisung: 'x', bilder: 'logo' }), /./);
  assert.equal(K.pruefeFilmAnfrage({ stufe: 'co', anweisung: 'x', bilder: Array.from({ length: K.FILM_GRENZEN.bilder + 5 }, (_, i) => 'b' + i) }).bilder.length, K.FILM_GRENZEN.bilder, 'eine lange Bilderliste wird gekürzt, nicht abgelehnt');
  wirftKi(() => K.pruefeFilmAnfrage(null), /./);
});

test('Gerüstszene, Auftrag je Szene und Zahl der Anfragen', () => {
  const p = K.leseFilm(JSON.stringify(plan()));
  const s = K.filmSzene(p.szenen[0]);
  assert.deepEqual([s.seconds, s.items.length, s.regie.abschnitte.length], [6, 0, 1]);
  assert.deepEqual([s.regie.abschnitte[0].name, s.regie.abschnitte[0].start, s.regie.abschnitte[0].ende, s.regie.abschnitte[0].text, s.regie.abschnitte[0].absicht], ['Auftakt', 0, 6, 'Willkommen', 'Zeigt Auftakt']);
  assert.ok(R.pruefe(s.regie, s.seconds));
  assert.ok(K.leere(s), 'die Gerüstszene gilt als leer');
  const a = K.filmAuftrag('Werbefilm für eine Werkstatt', p.titel, p.szenen, 1);
  for (const wort of ['Teil 2 von 3', '«Werkstattfilm»', 'Werbefilm für eine Werkstatt', '«Mitte»', '8 s', 'Zeigt Mitte', '«Auftakt»', '«Schluss»']) assert.ok(a.includes(wort), wort);
  assert.ok(!K.filmAuftrag('x', p.titel, p.szenen, 0).includes('Davor'), 'die erste Szene hat keinen Vorgänger');
  assert.ok(a.length <= K.GRENZEN.anweisung);
  assert.ok(K.filmAuftrag('x'.repeat(5000), p.titel, p.szenen, 1).length <= K.GRENZEN.anweisung);
  const z = K.filmPlan(3, 'claude-sonnet-5-5');
  assert.deepEqual([z.anfragen, z.anfragenMax, z.hoechstens], [9, 18, 24]);
  assert.ok(z.kosten.von > 0 && z.kosten.bis > z.kosten.von);
  assert.equal(K.filmPlan(2, 'unbekanntes-modell').kosten, null);
});

async function starte(optionen) {
  const handler = ki.erstelle(optionen);
  let url = '';
  const server = http.createServer(async (req, res) => { if (!(await handler(req, res, url))) { res.writeHead(404); res.end('nicht-ki'); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  return { url, stop: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}
const kopf = (url, extra = {}) => ({ Origin: url, 'X-Studio': '6', 'Content-Type': 'application/json', ...extra });
const mitKey = () => ({ key: KEY, modell: 'claude-sonnet-5-5' });
const api = (daten, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => daten });
const antwort = (inhalt, extra = {}) => ({ model: 'claude-sonnet-5-5', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt) }], stop_reason: 'end_turn', usage: { input_tokens: 60, cache_creation_input_tokens: 0, cache_read_input_tokens: 900, output_tokens: 300 }, ...extra });
const anfrage = (extra = {}) => JSON.stringify({ stufe: 'co', anweisung: 'Werbefilm für eine Werkstatt', bilder: ['logo.png'], ...extra });

test('POST /ki/film: Anfrage an die API mit eigener Vorgabe und eigenem Schema, Antwort als geprüfter Plan', async () => {
  const rufeApi = [];
  const s = await starte({ konfig: mitKey, fetch: async (url, o) => { rufeApi.push({ url, o, rumpf: JSON.parse(o.body) }); return api(antwort(plan())); } });
  try {
    const r = await rufe(s.url, '/ki/film', { method: 'POST', headers: kopf(s.url), body: anfrage() });
    assert.equal(r.status, 200);
    assert.deepEqual([r.json.text, r.json.titel, r.json.szenen.length, r.json.stopp], ['Drei Szenen.', 'Werkstattfilm', 3, 'end_turn']);
    assert.deepEqual(r.json.tokens, { ein: 960, aus: 300 });
    const q = rufeApi[0];
    assert.equal(rufeApi.length, 1);
    assert.equal(q.url, ki.API_URL);
    assert.equal(q.o.headers.Authorization, 'Bearer ' + KEY);
    assert.equal(q.rumpf.model, 'claude-sonnet-5-5');
    assert.deepEqual(q.rumpf.output_config, { effort: 'medium', format: { type: 'json_schema', schema: K.SCHEMA_FILM } });
    assert.equal(q.rumpf.system[0].text, K.systemFilm());
    assert.ok(q.rumpf.messages[0].content[0].text.includes('Werbefilm für eine Werkstatt'));
    assert.ok(!('temperature' in q.rumpf) && !('thinking' in q.rumpf));
    assert.ok(!r.text.includes(KEY), 'der Schlüssel erreicht die Oberfläche nie');
  } finally { await s.stop(); }
});

test('POST /ki/film: Stufe Assistent gibt nie einen Plan weiter', async () => {
  const s = await starte({ konfig: mitKey, fetch: async () => api(antwort(plan())) });
  try {
    const r = await rufe(s.url, '/ki/film', { method: 'POST', headers: kopf(s.url), body: anfrage({ stufe: 'assistent' }) });
    assert.deepEqual([r.status, r.json.text, r.json.titel, r.json.szenen], [200, 'Drei Szenen.', '', []]);
  } finally { await s.stop(); }
});

test('POST /ki/film: ungültige Anfragen kommen nicht bis zur API, ein ungültiger Plan wird als Fehler gemeldet', async () => {
  let n = 0, naechste = () => api(antwort(plan()));
  const s = await starte({ konfig: mitKey, fetch: async () => { n++; return naechste(); } });
  try {
    assert.equal((await rufe(s.url, '/ki/film')).status, 405);
    assert.equal((await rufe(s.url, '/ki/film', { method: 'POST', headers: kopf(s.url, { Origin: 'http://boese.example' }), body: anfrage() })).status, 403);
    assert.equal((await rufe(s.url, '/ki/film', { method: 'POST', headers: kopf(s.url, { 'X-Studio': '' }), body: anfrage() })).status, 403);
    assert.equal((await rufe(s.url, '/ki/film', { method: 'POST', headers: kopf(s.url, { 'Content-Type': 'text/plain' }), body: anfrage() })).status, 415);
    for (const extra of [{ anweisung: '' }, { stufe: 'chef' }, { bilder: 'x' }]) assert.equal((await rufe(s.url, '/ki/film', { method: 'POST', headers: kopf(s.url), body: anfrage(extra) })).status, 400, JSON.stringify(extra));
    assert.equal(n, 0, 'keine dieser Anfragen hat die API erreicht');
    naechste = () => api(antwort(plan([sz('Zu lang', 90)])));
    const lang = await rufe(s.url, '/ki/film', { method: 'POST', headers: kopf(s.url), body: anfrage() });
    assert.equal(lang.status, 502); assert.match(lang.json.error, /ganze Sekunden von 3 bis 60/);
    naechste = () => api(antwort('kein json'));
    assert.equal((await rufe(s.url, '/ki/film', { method: 'POST', headers: kopf(s.url), body: anfrage() })).status, 502);
    naechste = () => api(antwort(plan(), { stop_reason: 'max_tokens' }));
    const kurz = await rufe(s.url, '/ki/film', { method: 'POST', headers: kopf(s.url), body: anfrage() });
    assert.deepEqual([kurz.status, kurz.json.stopp, kurz.json.szenen], [200, 'max_tokens', []]);
  } finally { await s.stop(); }
  const ohne = await starte({ konfig: () => ({ key: '', modell: 'claude-sonnet-5-5' }), fetch: async () => { throw new Error('darf nicht rufen'); } });
  try {
    const r = await rufe(ohne.url, '/ki/film', { method: 'POST', headers: kopf(ohne.url), body: anfrage() });
    assert.ok(r.status >= 400 && r.status < 600 && typeof r.json.error === 'string', 'ohne Schlüssel gibt es eine Meldung statt einer Anfrage');
  } finally { await ohne.stop(); }
});

test('Einbindung 9.4: Dateien, Dialog, Knöpfe, Version und Anleitung', () => {
  const html = require('../testhilfe/seite.cjs')('szene');
  const srv = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  const studio = require('../testhilfe/seite.cjs')('studio');
  assert.match(html, /<script src=\/film94\.js><\/script>/);
  assert.ok(html.indexOf('<script src=/film94.js>') < html.indexOf('<script src=/ki82.js>'), 'film94.js wird vor ki82.js geladen');
  assert.match(srv, /'\/film94\.js'/);
  assert.match(srv, /require\("\.\/film94\.cjs"\)\(req,res,url,folder,list\)/);
  for (const id of ['film94btn', 'film94', 'filmWahl94', 'filmNeu94', 'filmName94', 'filmWeg94', 'filmTeile94', 'filmSzene94', 'filmPlus94', 'filmVideo94', 'filmVideoPlus94', 'filmInfo94', 'filmStand94', 'filmOeffnen94', 'filmFps94', 'filmStopp94', 'filmBau94', 'filmZu94', 'filmFrage94', 'filmFragePlan94', 'filmFrageKosten94', 'filmFrageAus94', 'filmFrageAn94', 'filmFrageLassen94', 'regProjekt94', 'regFilm94']) assert.match(html, new RegExp('id=' + id + '[ >]'), id);
  for (const wort of ['F94.zustand(', 'F94.abdruck(', 'K82.leseFilm(', 'K82.filmSzene(', 'K82.filmAuftrag(', 'K82.filmPlan(', "fetch('/ki/film'", 'async function ablauf92(o)', 'await ablauf92(o)']) assert.ok(html.includes(wort), wort);
  assert.ok(!/filmTeile94[^\n]*innerHTML|filmFragePlan94[^\n]*innerHTML/.test(html), 'Namen und Texte der KI werden nur als Text eingesetzt');
  assert.ok(studio.includes('/^Kodini-(Szene|Film)-\\d+-[a-f0-9]{6}\\.mp4$/.test(e.data?.scene54)'), 'der Videoschnitt nimmt auch einen Film entgegen');
  for (const datei of ['film94.js', 'film94.cjs']) assert.ok(!fs.readFileSync(path.join(wurzel, datei), 'utf8').includes('ß'), datei);
  const quelle = fs.readFileSync(path.join(wurzel, 'film94.js'), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|require\(|document\.|window\./.test(quelle.replace(/require\('\.\/[a-z0-9]+\.js'\)/g, '')), 'film94.js rechnet nur: kein Netz, keine Dateien, keine Seite');
  assert.match(studio, require('../testhilfe/stand.cjs').ANZEIGE);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /ETAPPE 9\.4/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Etappe 9\.4/);
});
