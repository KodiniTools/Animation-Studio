'use strict';
// Alle Projekte (nach Etappe 14.3): Vorschaubilder und «Löschen …» in der Übersicht des Studios.
// Das Löschen selbst läuft über Wege, die eigene Tests haben (Videos: test/loeschen.test.cjs) oder im Browser
// liegen (Szenen im Speicher des Szeneneditors). Hier wird geprüft, dass die Übersicht diese Wege richtig und nur
// nach Rückfrage benutzt, dass sie den Szenenspeicher nie anlegt und dass der Server Filme wie erwartet löscht.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-projekte-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const wurzel = path.join(__dirname, '..');
const quelle = fs.readFileSync(path.join(wurzel, 'Skripte', 'studio-projekte.js'), 'utf8');
const css = fs.readFileSync(path.join(wurzel, 'Ressourcen', 'studio.css'), 'utf8');

test('Projekte · Vorschaubilder: je Art die richtige Quelle, ohne Bild die Art als Text', () => {
  assert.match(quelle, /function bild\(p,x,videos\)\{/);
  assert.match(quelle, /if\(p\.art==='szene'\)return p\.vorschau\?mit\(p\.vorschau\):leer\(\)/);
  assert.match(quelle, /vorschau:typeof e\.preview==='string'&&e\.preview\.startsWith\('data:image\/'\)\?e\.preview:''/, 'nur Bilddaten aus dem Katalog des Editors');
  assert.match(quelle, /fetch\('\/analysis\?name='\+encodeURIComponent\(datei\)\)/);
  assert.match(quelle, /i\.onerror=\(\)=>i\.replaceWith\(leer\(\)\)/, 'ein kaputtes Bild wird zum Platzhalter');
  assert.match(quelle, /k\.append\(bild\(p,x,videos\),i\)/);
  for (const regel of ['.p135{display:flex', '.inhalt135{flex:1;min-width:0', '.bild135{flex:none;width:96px;height:54px']) assert.ok(css.includes(regel), regel);
});

test('Projekte · Löschen: jede Art hat ihren Weg, immer mit Rückfrage, Beispielvideos nie', () => {
  assert.match(quelle, /if\(x&&x\.file\)knoepfe\.append\(loeschen\(\(\)=>frageVideoLoeschen\(x\)\)\)/, 'Videos über den geprüften Weg der Videothek');
  assert.match(quelle, /Beispielvideo des Studios/);
  assert.match(quelle, /loeschen\(\(\)=>frageSzeneLoeschen\(p\)\)/);
  assert.match(quelle, /loeschen\(\(\)=>frageFilmLoeschen\(p\)\)/);
  assert.match(quelle, /dialog\('Szene endgültig löschen\?'\)/);
  assert.match(quelle, /dialog\('Film endgültig löschen\?'\)/);
  assert.match(quelle, /fetch\('\/film94\/film\/'\+encodeURIComponent\(p\.id\),\{method:'DELETE'\}\)/);
  // Gelöscht wird erst im Knopf «Endgültig löschen» des zweiten Dialogs, nie direkt aus der Liste
  assert.equal((quelle.match(/await loescheSzene\(/g) || []).length, 1);
  assert.ok(quelle.indexOf('await loescheSzene(') > quelle.indexOf("const ja=action('Endgültig löschen',async()=>{"));
});

test('Projekte · Szenenspeicher: nie anlegen, alles in einem Schritt, Schutz bei offenem Editor', () => {
  const teil = quelle.slice(quelle.indexOf(' function loescheSzene(id){'), quelle.indexOf(' async function raeumeMedien(){'));
  assert.match(teil, /indexedDB\.open\('KodiniSzene51'\)/, 'ohne Versionsnummer: keine Umstellung des Speichers');
  assert.match(teil, /req\.onupgradeneeded=\(\)=>req\.transaction\.abort\(\)/, 'gibt es den Speicher nicht, entsteht er auch nicht');
  assert.match(teil, /d\.transaction\(\['editor','versionen62'\]\.filter\(hat\),'readwrite'\)/, 'Katalog, Szene und Versionen in einer Transaktion');
  assert.match(teil, /if\(c\.last===id\)c\.last=null/, 'der Editor öffnet danach keine gelöschte Szene');
  assert.match(teil, /tab\.delete\(id\)/);
  assert.match(teil, /index\('szene'\)\.getAllKeys\(id\)/);
  assert.match(teil, /\/\^\[0-9a-f\]\{8\}-\[0-9a-f-\]\{27\}\$\/i\.test\(id\)/, 'nur Kennungen von Szenen, nie der Katalog selbst');
  assert.ok(!/\.clear\(\)|deleteDatabase/.test(quelle), 'nie den ganzen Speicher leeren');
  assert.match(quelle, /ungesichert:!!k&&k\.textContent\.includes\('•'\)/);
  assert.match(quelle, /if\(ed&&ed\.ungesichert\)\{/);
  assert.match(quelle, /Im Szeneneditor dieses Tabs gibt es ungesicherte Änderungen/);
  // Aufräumen der Medien nach derselben Regel wie der Editor (gc62 in szene-versionen.js)
  const editor = fs.readFileSync(path.join(wurzel, 'Skripte', 'szene-versionen.js'), 'utf8');
  assert.match(editor, /const used=V62\.referenzen\(\[\.\.\.v\.result,\.\.\.r\.result\]\.map\(x=>x\.data\)\)/);
  assert.match(quelle, /const benutzt=V\.referenzen\(\[\.\.\.v\.result,\.\.\.r\.result\]\.map\(e=>e\.data\)\)/);
  assert.equal(typeof require('../versionen62.js').referenzen, 'function');
});

test('Projekte · Server: ein Film lässt sich löschen, Videos fasst dieser Weg nie an', async () => {
  const F = require('../film94.js');
  const film94 = require('../film94.cjs');
  const videos = path.join(TMP, 'Videos'); fs.mkdirSync(videos, { recursive: true });
  fs.writeFileSync(path.join(videos, 'Film-fertig.mp4'), 'VIDEO');
  let url = '';
  const server = http.createServer(async (req, res) => { try { if (!(await film94(req, res, url, videos, () => ['Film-fertig.mp4']))) { res.writeHead(404); res.end(); } } catch { res.writeHead(500); res.end(); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  const id = '11111111-2222-4333-8444-555555555555';
  const ruf = async (methode, pfad, inhalt, origin = url) => { const r = await fetch(url + pfad, { method: methode, headers: { Origin: origin, 'Content-Type': 'application/json' }, body: inhalt === undefined ? undefined : JSON.stringify(inhalt) }); let j = null; try { j = await r.json(); } catch { /* leer */ } return [r.status, j]; };
  try {
    const film = F.neu(id, 'Testfilm', 1);
    F.hinzu(film, { video: 'Film-fertig.mp4', name: 'Teil', dauer: 4 });
    assert.equal((await ruf('PUT', '/film94/film/' + id, film))[0], 200);
    assert.equal((await ruf('GET', '/film94/liste'))[1].length, 1);
    assert.equal((await ruf('DELETE', '/film94/film/' + id, undefined, 'http://fremd.example'))[0], 403, 'nur vom Studio selbst');
    assert.equal((await ruf('DELETE', '/film94/film/..%2F..%2Fprojekte'))[0], 404);
    assert.equal((await ruf('DELETE', '/film94/film/' + id))[0], 200);
    assert.deepEqual((await ruf('GET', '/film94/liste'))[1], []);
    assert.ok(fs.existsSync(path.join(videos, 'Film-fertig.mp4')), 'das Video des Films bleibt');
    assert.equal((await ruf('DELETE', '/film94/film/' + id))[0], 200, 'ein zweites Mal schadet nicht');
  } finally { server.closeAllConnections(); await new Promise((ok) => server.close(ok)); }
});

test('Projekte · Anleitung nennt den neuen Weg', () => {
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /Alle Projekte: Vorschaubilder und Löschen/);
});
