'use strict';
// Etappe 13.2 · Gemeinsame Ressourcen: Gestaltung, Schrift, Logo und Vorschaubilder liegen einmal im
// Ordner Ressourcen statt als Text in jeder Seite. Geprüft werden die Auslieferung und die Einbindung.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../ressourcen132.cjs');
const stand = require('../testhilfe/stand.cjs');
const seite = require('../testhilfe/seite.cjs'); // HTML, CSS und Skripte einer Seite (seit 13.3 liegt der Code im Ordner Skripte)

const wurzel = path.join(__dirname, '..');
const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
const SEITEN = ['studio', 'szene', 'visualizer', 'blender'];

test('13.2 Auslieferung: richtige Art, nur Dateien aus dem Ordner, erneutes Laden ohne Übertragung', async () => {
  const server = http.createServer(async (req, res) => { if (!(await R(req, res))) { res.writeHead(418); res.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  // rohe Anfrage, damit auch Pfade mit ".." unverändert beim Server ankommen
  const roh = (pfad, methode = 'GET', kopf = {}) => new Promise((ok, no) => { const q = http.request(basis + '/', { method: methode, path: pfad, headers: kopf }, (a) => { const t = []; a.on('data', (x) => t.push(x)); a.on('end', () => ok({ status: a.statusCode, kopf: a.headers, rumpf: Buffer.concat(t) })); }); q.on('error', no); q.end(); });
  try {
    for (const [name, art, anfang] of [['basis.css', 'text/css; charset=utf-8', '/* Kodini'], ['studio.css', 'text/css; charset=utf-8', '/* Kodini'], ['supreme.woff2', 'font/woff2', 'wOF2'], ['kodini-logo.webp', 'image/webp', 'RIFF'], ['poster-gold.jpg', 'image/jpeg', 'ÿØ']]) {
      const a = await roh('/ressourcen/' + name);
      assert.deepEqual([a.status, a.kopf['content-type'], a.kopf['cache-control'], a.kopf['x-content-type-options']], [200, art, 'no-cache', 'nosniff'], name);
      assert.equal(a.rumpf.length, fs.statSync(path.join(R.ORDNER, name)).size, name);
      assert.equal(a.rumpf.subarray(0, anfang.length).toString('latin1'), anfang, name + ': Inhalt passt zur Endung');
      assert.match(a.kopf.etag, /^"[0-9a-f]+-[0-9a-f]+"$/);
      const b = await roh('/ressourcen/' + name, 'GET', { 'If-None-Match': a.kopf.etag });
      assert.deepEqual([b.status, b.rumpf.length], [304, 0], name + ': unverändert, also keine erneute Übertragung');
      assert.equal((await roh('/ressourcen/' + name, 'GET', { 'If-None-Match': '"alt"' })).status, 200);
    }
    assert.equal((await roh('/ressourcen/kodini-logo.webp?x=1')).status, 200, 'Zusatz hinter dem Namen stört nicht');
    for (const pfad of ['/ressourcen/', '/ressourcen/gibtsnicht.css', '/ressourcen/../server.cjs', '/ressourcen/..%2fserver.cjs', '/ressourcen/%2e%2e/package.json', '/ressourcen/unter/basis.css', '/ressourcen/BASIS.CSS', '/ressourcen/basis.css/', '/ressourcen/.env', '/ressourcen/basis.css%00.jpg', '/ressourcen/ressourcen132.cjs'])
      assert.equal((await roh(pfad)).status, 404, pfad);
    assert.equal((await roh('/ressourcen/basis.css', 'POST')).status, 405);
    assert.equal((await roh('/ressourcen/basis.css', 'DELETE')).status, 405);
    const kopf = await roh('/ressourcen/basis.css', 'HEAD');
    assert.deepEqual([kopf.status, kopf.rumpf.length], [200, 0]);
    assert.equal((await roh('/ressourcenx/basis.css')).status, 418, 'andere Adressen übernimmt das Modul nicht');
    assert.equal((await roh('/szene')).status, 418);
  } finally { server.close(); }
  assert.equal(R.pfad('../server.cjs'), null);
  assert.equal(R.pfad(undefined), null);
  assert.equal(R.pfad('basis.css'), path.join(R.ORDNER, 'basis.css'));
});

test('13.2 Ordner Ressourcen: alles Nötige ist da, einmal, und nichts verweist nach aussen', () => {
  assert.deepEqual(R.liste(), ['basis.css', 'blender.css', 'kodini-logo.webp', 'poster-gold.jpg', 'poster-orbit.jpg', 'studio.css', 'supreme.woff2', 'szene.css', 'visualizer.css']);
  assert.deepEqual(fs.readdirSync(R.ORDNER).sort(), R.liste(), 'keine Datei im Ordner, die nicht ausgeliefert würde');
  const basis = lies('Ressourcen/basis.css');
  assert.match(basis, /@font-face\{font-family:Supreme;src:url\(\/ressourcen\/supreme\.woff2\) format\("woff2"\)\}/);
  for (const seite of SEITEN) {
    const css = lies('Ressourcen/' + seite + '.css');
    assert.doesNotMatch(css, /@font-face|@import|https?:\/\/|<\/?style|<script/i, seite + '.css: Schrift nur in basis.css, keine fremden Adressen, kein HTML');
    assert.equal(css.split('{').length, css.split('}').length, seite + '.css: Klammern vollständig');
    assert.match(css, /\*\{box-sizing:border-box\}body\{--bg:#/, seite + '.css beginnt mit den Grundregeln der Seite');
    assert.match(css, /body\.light\{/, seite + '.css: helles Design enthalten');
    for (const m of css.matchAll(/url\(([^)]+)\)/g)) assert.match(m[1], /^("?)(data:image\/svg\+xml|\/ressourcen\/[a-z0-9-]+\.[a-z0-9]+)/, seite + '.css: ' + m[1].slice(0, 60));
  }
  assert.match(lies('Ressourcen/szene.css'), /#rechts111\{position:sticky/, 'Regeln späterer Etappen sind mitgekommen');
  assert.match(lies('Ressourcen/studio.css'), /\.neu130\{color:var\(--gold\)/);
});

test('13.2 Seiten: keine eingebetteten Ressourcen mehr, Gestaltung vor dem ersten Skript, alle Verweise gültig', () => {
  const grenze = { studio: 80000, szene: 300000, visualizer: 60000, blender: 45000 };
  for (const seite of SEITEN) {
    const s = lies(seite + '.html');
    assert.doesNotMatch(s, /<style/i, seite + ': kein CSS mehr in der Seite');
    assert.doesNotMatch(s, /base64,[A-Za-z0-9+/=]{2000}/, seite + ': keine eingebettete Schrift, kein eingebettetes Bild');
    const basis = s.indexOf('<link rel=stylesheet href=/ressourcen/basis.css>'), eigen = s.indexOf('<link rel=stylesheet href=/ressourcen/' + seite + '.css>');
    assert.ok(basis > 0 && eigen > basis, seite + ': erst die gemeinsame Grundlage, dann die eigene Gestaltung');
    assert.ok(eigen < s.indexOf('<script src'), seite + ': die Gestaltung steht vor den Skripten, die Seite erscheint nie ungestaltet');
    assert.ok(eigen < s.indexOf('<header'), seite);
    assert.equal(s.match(/<link rel=stylesheet/g).length, 2, seite);
    for (const m of s.matchAll(/\/ressourcen\/([A-Za-z0-9._-]+)/g)) assert.ok(R.liste().includes(m[1]), seite + ' verweist auf ' + m[1]);
    assert.ok(Buffer.byteLength(s) < grenze[seite], seite + '.html ist ' + Buffer.byteLength(s) + ' Bytes gross');
  }
  assert.match(lies('studio.html'), /<header><img src="\/ressourcen\/kodini-logo\.webp" alt="">/);
  assert.match(seite('studio'), /poster:'\/ressourcen\/poster-gold\.jpg'/);
  assert.match(seite('studio'), /poster:'\/ressourcen\/poster-orbit\.jpg'/);
  assert.match(seite('szene'), /logo='\/ressourcen\/kodini-logo\.webp';/);
  assert.match(seite('visualizer'), /\$\('brand'\)\.src='\/ressourcen\/kodini-logo\.webp';/);
  // Projektdateien und Sicherungen enthalten nur eigene Bilder (ab Nummer 4), nie die mitgelieferten
  assert.equal((seite('szene').match(/images:assets\.slice\(4\)\.map\(a=>\[a\.img\.src,a\.name\]\)/g) || []).length, 4);
});

test('13.2 Einbindung: Server, Version, Anleitung', () => {
  const server = lies('server.cjs');
  assert.match(server, /if\(await require\("\.\/ressourcen132\.cjs"\)\(req,res\)\)return;/);
  assert.ok(server.indexOf('ressourcen132.cjs') < server.indexOf("req.url==='/szene'"));
  assert.equal(JSON.parse(lies('package.json')).version, stand.VERSION);
  assert.match(lies('studio.html'), stand.ANZEIGE);
  assert.match(lies('Anleitung.txt'), /KODINI ANIMATION STUDIO · ETAPPE 13\.2 · /);
  assert.match(lies('README.md'), /## Ressourcen und Gestaltung \(13\.2\)/);
  assert.doesNotMatch(lies('ressourcen132.cjs'), /ß/);
});
