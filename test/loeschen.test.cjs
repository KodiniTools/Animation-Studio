'use strict';
// Endgültig löschen (nach Etappe 14.3) · Endgültig löschen. Bisher liess sich ein Video nur aus der Liste nehmen (es blieb auf der Platte),
// und für vom Studio gebaute Blender-Szenen gab es gar keinen Weg. Geprüft werden:
// - schnitt.cjs «vergiss»: Schnitt, Versionen und nur die Tonspuren, die sonst niemand verwendet
// - medien.cjs «loesche» und POST /project mit op «delete»: Datei, Analyse, Titel und Marken; Beispielvideos nie
// - blender120.cjs «szenen» und «loescheSzene»: nur unter StudioDaten/Blender/Szenen, samt Aufträgen und Bildern
// - die Einbindung in die beiden Seiten
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-loeschen-'));
const DATEN = path.join(TMP, 'daten'), VIDEOS = path.join(TMP, 'Videos');
process.env.KODINI_DATEN = DATEN;
process.env.KODINI_VIDEOS = VIDEOS;
process.env.KODINI_BLENDER = path.join(__dirname, '..', 'testhilfe', 'attrappe-blender120.cjs');
delete process.env.KODINI_BLENDER_FREI;
fs.mkdirSync(VIDEOS, { recursive: true });
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const schnitt = require('../schnitt.cjs');
const medien = require('../medien.cjs');
const M = require('../blender120.cjs');
const seite = require('../testhilfe/seite.cjs');
M.setzeVideos(VIDEOS);

const SCHNITT = path.join(DATEN, 'Schnitt');
const sha = (t) => createHash('sha256').update(t).digest('hex');
const wav = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0') + '.wav';
const spur = (file) => ({ file, name: 'Musik', start: 0, offset: 0, end: 1, g: 1 });
const stand = (...dateien) => JSON.stringify({ a: 0, b: 1, vi: 0, vo: 0, ai: 0, ao: 0, g: 1, tracks: dateien.map(spur) });
const gibt = (...teile) => fs.existsSync(path.join(...teile));
const schreibe = (datei, inhalt) => { fs.mkdirSync(path.dirname(datei), { recursive: true }); fs.writeFileSync(datei, inhalt); return datei; };
const video = (name, inhalt = 'VIDEO') => schreibe(path.join(VIDEOS, name), inhalt);
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
let ffmpeg = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }

test('Löschen · Schnitt vergessen: Stand, Versionen und nur die eigenen Tonspuren verschwinden', () => {
  const A = 'file:A.mp4', B = 'file:B.mp4';
  for (let i = 1; i <= 4; i++) schreibe(path.join(SCHNITT, wav(i)), 'W'.repeat(100 * i));
  schreibe(path.join(SCHNITT, sha(A) + '.json'), stand(wav(1), wav(2)));          // A nutzt 1 und 2
  schreibe(path.join(SCHNITT, 'Versionen', sha(A), '2026-12-01_10-00-00-000.json'), stand(wav(3))); // alte Version von A nutzt 3
  schreibe(path.join(SCHNITT, sha(B) + '.json'), stand(wav(2)));                  // B nutzt 2 ebenfalls
  schreibe(path.join(SCHNITT, 'Versionen', sha(B), '2026-12-01_10-00-00-000.json'), stand(wav(4)));
  const r = schnitt.vergiss(A);
  assert.deepEqual(r, { schnitt: true, versionen: 1, ton: 2, frei: 100 + 300 });
  assert.ok(!gibt(SCHNITT, sha(A) + '.json') && !gibt(SCHNITT, 'Versionen', sha(A)));
  assert.deepEqual([1, 2, 3, 4].map((i) => gibt(SCHNITT, wav(i))), [false, true, false, true], 'Spur 2 gehört auch B, Spur 4 einer Version von B');
  assert.ok(gibt(SCHNITT, sha(B) + '.json') && gibt(SCHNITT, 'Versionen', sha(B)), 'der Schnitt von B bleibt unberührt');
  // ein zweites Mal und für ein unbekanntes Video: nichts zu tun, kein Fehler
  assert.deepEqual(schnitt.vergiss(A), { schnitt: false, versionen: 0, ton: 0, frei: 0 });
  assert.deepEqual(schnitt.vergiss('file:nie-gesehen.mp4'), { schnitt: false, versionen: 0, ton: 0, frei: 0 });
  assert.equal(schnitt.beschaeftigt(), false);
  // ein unlesbarer Stand eines anderen Videos darf das Löschen nicht aufhalten
  schreibe(path.join(SCHNITT, sha('file:C.mp4') + '.json'), '{kaputt');
  schreibe(path.join(SCHNITT, sha('file:D.mp4') + '.json'), stand(wav(4)));
  assert.equal(schnitt.vergiss('file:D.mp4').ton, 0, 'Spur 4 gehört weiterhin einer Version von B');
  assert.ok(gibt(SCHNITT, wav(4)));
});

test('Löschen · Video löschen: Datei, Analyse und Schnitt sind weg; fremde Namen und Ordner werden abgelehnt', () => {
  const name = 'Clip-Test-0123abcd.mp4', datei = video(name, 'V'.repeat(5000)), st = fs.statSync(datei);
  const analyse = schreibe(path.join(DATEN, sha(name + '|' + st.size + '|' + st.mtimeMs) + '.json'), '{"duration":1}');
  schreibe(path.join(SCHNITT, sha('file:' + name) + '.json'), stand());
  const nachbar = video('Bleibt.mp4');
  const r = medien.loesche(name, VIDEOS);
  assert.equal(r.name, name);
  assert.equal(r.frei, 5000 + 14);
  assert.equal(r.schnitt.schnitt, true);
  assert.ok(!fs.existsSync(datei) && !fs.existsSync(analyse) && !gibt(SCHNITT, sha('file:' + name) + '.json'));
  assert.ok(fs.existsSync(nachbar));
  assert.throws(() => medien.loesche(name, VIDEOS), /nicht mehr vorhanden/);
  // nichts ausserhalb des Ordners, keine Ordner
  const aussen = schreibe(path.join(TMP, 'aussen.mp4'), 'X');
  fs.mkdirSync(path.join(VIDEOS, 'Ordner.mp4'), { recursive: true });
  for (const boese of ['../aussen.mp4', '..\\aussen.mp4', '..', '.', '', 'a/b.mp4', 'a\\b.mp4', 'x\0.mp4', path.join(TMP, 'aussen.mp4'), null, 7, undefined]) {
    assert.throws(() => medien.loesche(boese, VIDEOS), /Video unbekannt/, String(boese));
  }
  assert.throws(() => medien.loesche('Ordner.mp4', VIDEOS), /keine Videodatei/);
  assert.ok(fs.existsSync(aussen) && gibt(VIDEOS, 'Ordner.mp4'));
  fs.rmSync(path.join(VIDEOS, 'Ordner.mp4'), { recursive: true });
});

test('Löschen · POST /project mit op «delete»: löscht ein Video samt Titel und Marken, Beispielvideos nie', async () => {
  const liste = () => fs.readdirSync(VIDEOS).filter((n) => n.endsWith('.mp4'));
  let url = '';
  const server = http.createServer(async (req, res) => { if (!(await medien(req, res, liste, url))) { res.writeHead(404); res.end(); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  const sende = (pfad, inhalt, kopf = { Origin: url, 'Content-Type': 'application/json' }) => new Promise((ok, schlecht) => {
    const q = http.request(url + pfad, { method: inhalt === undefined ? 'GET' : 'POST', headers: inhalt === undefined ? {} : kopf }, (a) => {
      let t = ''; a.setEncoding('utf8'); a.on('data', (c) => { t += c; }); a.on('end', () => { let j = null; try { j = JSON.parse(t); } catch { /* leer */ } ok({ status: a.statusCode, j }); });
    });
    q.on('error', schlecht); q.end(inhalt === undefined ? undefined : JSON.stringify(inhalt));
  });
  try {
    const name = 'Clip-Weg-89abcdef.mp4';
    video(name);
    assert.equal((await sende('/project', { id: 'file:' + name, op: 'title', value: 'Mein Titel' })).j.title, 'Mein Titel');
    assert.equal((await sende('/project', { id: 'file:' + name, op: 'hide' })).j.hidden, true);
    assert.ok((await sende('/catalog')).j.some((p) => p.id === 'file:' + name && p.hidden && p.title === 'Mein Titel'));
    // ohne passenden Absender wie bisher abgelehnt
    assert.equal((await sende('/project', { id: 'file:' + name, op: 'delete' }, { Origin: 'http://fremd.example', 'Content-Type': 'application/json' })).status, 403);
    assert.ok(gibt(VIDEOS, name));
    // Beispielvideos gehören zum Studio
    for (const id of ['gold', 'orbit']) {
      const r = await sende('/project', { id, op: 'delete' });
      assert.equal(r.status, 400); assert.match(r.j.error, /Beispielvideos/);
    }
    assert.equal((await sende('/project', { id: 'file:gibt-es-nicht.mp4', op: 'delete' })).status, 404);
    assert.equal((await sende('/project', { id: 'file:../aussen.mp4', op: 'delete' })).status, 404);
    // löschen
    const r = await sende('/project', { id: 'file:' + name, op: 'delete' });
    assert.equal(r.status, 200);
    assert.equal(r.j.deleted, true); assert.equal(r.j.name, name);
    assert.ok(!gibt(VIDEOS, name));
    assert.ok(!(await sende('/catalog')).j.some((p) => p.id === 'file:' + name));
    assert.ok(!JSON.parse(fs.readFileSync(path.join(DATEN, 'projekte.json'), 'utf8')).some(([id]) => id === 'file:' + name), 'Titel und Marken sind aus projekte.json entfernt');
    // derselbe Name später wieder importiert: ein neues, leeres Projekt (nicht mehr versteckt, kein alter Titel)
    video(name);
    assert.deepEqual((await sende('/catalog')).j.find((p) => p.id === 'file:' + name), { id: 'file:' + name, title: '', marks: [], hidden: false });
    assert.equal((await sende('/project', { id: 'file:' + name, op: 'delete' })).status, 200);
  } finally { await new Promise((ok) => server.close(ok)); }
});

const SZENEN = path.join(DATEN, 'Blender', 'Szenen');
const E = (mehr = {}) => ({ szene: 'Scene', aufloesung: 'hd', start: 1, ende: 6, engine: 'cycles', bild: 1, halb: true, skripte: false, ton: false, ...mehr });
async function ruhe() {
  for (let i = 0; i < 800; i++) { if (!M.beschaeftigt() && !M.auftraege().some((a) => a.zustand === 'laeuft')) return; await warte(25); }
  throw Error('Die Läufe enden nicht.');
}

test('Löschen · Eigene Szenen: Liste, Grenzen des Löschens und fremde Dateien bleiben unberührt', async () => {
  assert.deepEqual(M.szenen(), [], 'ohne Ordner eine leere Liste');
  const eins = schreibe(path.join(SZENEN, 'Rose-11111111.blend'), 'BLENDER');
  schreibe(path.join(SZENEN, 'Rose-11111111.py'), 'import bpy\n');
  schreibe(path.join(SZENEN, 'Rose-11111111.blend1'), 'ALT');
  schreibe(path.join(SZENEN, 'notiz.txt'), 'keine Szene');
  fs.mkdirSync(path.join(SZENEN, 'Ordner.blend'), { recursive: true });
  const liste = M.szenen();
  assert.deepEqual(liste.map((s) => [s.name, s.datei, s.auftraege, s.videos, s.laeuft]), [['Rose-11111111', eins, 0, 0, false]]);
  assert.equal(liste[0].groesse, 7 + 11 + 3, 'Szene, Skript und Sicherung zählen zur Grösse');
  // fremde .blend-Dateien und alles ausserhalb des Ordners: nie
  const fremd = schreibe(path.join(TMP, 'Projekte', 'Eigen.blend'), 'BLENDER');
  const tiefer = schreibe(path.join(SZENEN, 'Unter', 'Tief.blend'), 'BLENDER');
  for (const p of [fremd, tiefer, path.join(SZENEN, '..', '..', '..', 'Projekte', 'Eigen.blend'), path.join(SZENEN, '..', 'Szenen', '..', 'x.blend'), 'Rose-11111111.blend', path.join(SZENEN, 'notiz.txt'), SZENEN, '', null, 5]) {
    assert.throws(() => M.loescheSzene(p, true), /nur Szenen, die das Studio selbst/, String(p));
  }
  assert.throws(() => M.loescheSzene(path.join(SZENEN, 'Ordner.blend'), false), /keine Datei/);
  assert.ok(fs.existsSync(fremd) && fs.existsSync(tiefer) && fs.existsSync(eins) && gibt(SZENEN, 'Ordner.blend'));
  // über einen Umweg im Pfad auf dieselbe Datei: erlaubt, denn sie liegt im Ordner
  const r = M.loescheSzene(path.join(SZENEN, '..', 'Szenen', 'Rose-11111111.blend'), false);
  assert.deepEqual([r.geloescht, r.dateien, r.auftraege, r.videos, r.frei, r.hinweise], [true, 3, 0, 0, 21, []]);
  assert.ok(!fs.existsSync(eins) && !gibt(SZENEN, 'Rose-11111111.py') && !gibt(SZENEN, 'Rose-11111111.blend1'));
  assert.ok(gibt(SZENEN, 'notiz.txt') && fs.existsSync(tiefer), 'andere Dateien im Ordner bleiben');
  assert.deepEqual(M.szenen(), []);
  // noch einmal: nichts mehr da, kein Fehler
  assert.deepEqual(M.loescheSzene(eins, true).dateien, 0);
});

test('Löschen · Szene löschen: Aufträge, Einzelbilder, Vorschaubild und «Zuletzt geöffnet» gehen mit; Videos nur auf Wunsch', { skip: ffmpeg ? false : 'FFmpeg ist auf diesem Rechner nicht im PATH' }, async () => {
  const a = schreibe(path.join(SZENEN, 'Erste-aaaaaaaa.blend'), 'BLENDER'), b = schreibe(path.join(SZENEN, 'Zweite-bbbbbbbb.blend'), 'BLENDER');
  const fremd = schreibe(path.join(TMP, 'Projekte', 'Fremd.blend'), 'BLENDER');
  for (const d of [a, b, fremd]) await M.oeffne(d);
  const ja = await M.starteRender(a, E(), true), jb = await M.starteRender(b, E(), true, true), jf = await M.starteRender(fremd, E(), true, true);
  M.setzeSchlange(true);
  await ruhe();
  const einer = (id) => M.auftraege().find((x) => x.id === id);
  assert.deepEqual([ja, jb, jf].map((j) => einer(j.id).zustand), ['fertig', 'fertig', 'fertig'], JSON.stringify(M.auftraege().map((x) => x.fehler)));
  const folge = (id) => path.join(M.daten(), 'Folgen', id);
  const va = einer(ja.id).video, vb = einer(jb.id).video, vf = einer(jf.id).video;
  assert.ok(gibt(VIDEOS, va) && gibt(VIDEOS, vb) && fs.readdirSync(folge(ja.id)).length >= 6);
  let liste = M.szenen();
  assert.deepEqual(liste.map((s) => [s.name, s.auftraege, s.videos]).sort(), [['Erste-aaaaaaaa', 1, 1], ['Zweite-bbbbbbbb', 1, 1]], 'die fremde Datei steht nicht in der Liste');
  assert.ok(liste.find((s) => s.datei === a).groesse > 7, 'Einzelbilder zählen mit');
  // Vorschaubild von a
  const v = await M.starteVorschau(a, E());
  await ruhe();
  const png = path.join(M.daten(), 'Vorschau', v.id + '.png');
  assert.ok(fs.existsSync(png));
  assert.ok(M.zuletzt().some((z) => z.datei === a));

  // a ohne Videos löschen
  const r = M.loescheSzene(a, false);
  assert.deepEqual([r.geloescht, r.dateien, r.auftraege, r.videos, r.hinweise], [true, 1, 1, 0, []]);
  assert.ok(r.frei > 7);
  assert.ok(!fs.existsSync(a) && !fs.existsSync(folge(ja.id)) && !fs.existsSync(png));
  assert.ok(gibt(VIDEOS, va), 'das Video bleibt in der Videothek');
  assert.equal(einer(ja.id), undefined);
  assert.equal(M.zustand(), null, 'die Vorschau der gelöschten Szene wird nicht mehr gemeldet');
  assert.ok(!M.zuletzt().some((z) => z.datei === a) && M.zuletzt().some((z) => z.datei === b) && M.zuletzt().some((z) => z.datei === fremd));
  assert.equal(M.szeneBekannt(a, 'Scene'), null);
  await assert.rejects(M.starteVorschau(a, E()), /nicht gefunden/);
  // die anderen Aufträge und ihre Bilder sind unberührt, auch nach einem Neustart des Studios
  assert.ok(fs.existsSync(folge(jb.id)) && fs.existsSync(folge(jf.id)));
  M.neuLaden();
  assert.deepEqual(M.auftraege().map((x) => x.id).sort(), [jb.id, jf.id].sort());

  // b mit Videos löschen: Video samt Schnitt verschwindet
  schreibe(path.join(SCHNITT, sha('file:' + vb) + '.json'), stand());
  const r2 = M.loescheSzene(b, true);
  assert.deepEqual([r2.auftraege, r2.videos, r2.hinweise], [1, 1, []]);
  assert.ok(!fs.existsSync(b) && !gibt(VIDEOS, vb) && !fs.existsSync(folge(jb.id)) && !gibt(SCHNITT, sha('file:' + vb) + '.json'));
  // die fremde Datei, ihr Auftrag und ihr Video bleiben
  assert.ok(fs.existsSync(fremd) && gibt(VIDEOS, vf) && fs.existsSync(folge(jf.id)));
  assert.deepEqual(M.auftraege().map((x) => x.id), [jf.id]);
  assert.deepEqual(M.szenen(), []);
});

test('Löschen · Szene löschen: nicht, solange Blender sie rendert', async () => {
  const lang = schreibe(path.join(SZENEN, 'Langsam-cccccccc.blend'), 'LANGSAM');
  await M.oeffne(lang);
  const j = await M.starteRender(lang, E({ ende: 40 }), false);
  for (let i = 0; i < 200 && !M.auftraege().some((x) => x.id === j.id && x.zustand === 'laeuft'); i++) await warte(10);
  assert.equal(M.szenen().find((s) => s.datei === lang).laeuft, true);
  assert.throws(() => M.loescheSzene(lang, true), /rendert diese Szene gerade/);
  assert.ok(fs.existsSync(lang));
  M.abbrechen();
  await ruhe();
  const r = M.loescheSzene(lang, true);
  assert.equal(r.auftraege, 1);
  assert.ok(!fs.existsSync(lang) && M.auftraege().every((x) => x.id !== j.id));
});

test('Löschen · Routen: GET szenen und POST szeneweg', async () => {
  let url = '';
  const server = http.createServer(async (req, res) => { if (!(await M(req, res, url, VIDEOS))) { res.writeHead(404); res.end(); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  const hole = async (teil, inhalt, kopf) => {
    const r = await fetch(url + '/blender120/' + teil, inhalt === undefined ? {} : { method: 'POST', headers: kopf || { 'Content-Type': 'application/json', Origin: url }, body: JSON.stringify(inhalt) });
    return { status: r.status, j: await r.json() };
  };
  try {
    const d = schreibe(path.join(SZENEN, 'Route-dddddddd.blend'), 'BLENDER');
    const l = await hole('szenen');
    assert.equal(l.status, 200);
    assert.equal(l.j.ordner, SZENEN);
    assert.deepEqual(l.j.szenen.map((s) => s.datei), [d]);
    assert.equal((await hole('szeneweg', { datei: d }, { 'Content-Type': 'application/json', Origin: 'http://fremd.example' })).status, 403);
    const fremd = schreibe(path.join(TMP, 'Projekte', 'Route.blend'), 'BLENDER');
    const nein = await hole('szeneweg', { datei: fremd, videos: true });
    assert.equal(nein.status, 400); assert.match(nein.j.error, /nur Szenen, die das Studio selbst/);
    assert.ok(fs.existsSync(fremd) && fs.existsSync(d));
    const ja = await hole('szeneweg', { datei: d, videos: 'ja' });
    assert.equal(ja.status, 200);
    assert.deepEqual([ja.j.geloescht, ja.j.dateien, ja.j.videos, ja.j.szenen], [true, 1, 0, []]);
    assert.ok(Array.isArray(ja.j.zuletzt) && !fs.existsSync(d));
  } finally { await new Promise((ok) => server.close(ok)); }
});

test('Löschen · Einbindung: beide Seiten bieten das endgültige Löschen mit Rückfrage an', () => {
  const blender = seite('blender'), studio = seite('studio');
  for (const id of ['szenenBox', 'szenenTitel', 'szenenListe', 'szeneWeg']) assert.ok(blender.includes('id=' + id), id);
  assert.match(blender, /hole\('szeneweg',\{datei:z\.datei,videos\}\)/);
  assert.match(blender, /confirm\('Szene endgültig löschen\?/);
  assert.match(blender, /nicht in den Papierkorb/);
  assert.match(studio, /op:'delete'/);
  assert.match(studio, /Video endgültig löschen\?/);
  assert.match(studio, /if\(p\.file\)/, 'Beispielvideos bekommen den Knopf nicht');
});
