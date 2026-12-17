'use strict';
// Etappe 13.3 · Das JavaScript der Seiten liegt nach Funktionsbereichen getrennt im Ordner Skripte.
// Geprüft werden die Auslieferung, die Einbindung in fester Reihenfolge und dass jede Datei für sich gültig ist.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('../skripte133.cjs');
const R = require('../ressourcen132.cjs');
const seite = require('../testhilfe/seite.cjs');
const stand = require('../testhilfe/stand.cjs');

const wurzel = path.join(__dirname, '..');
const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
const SEITEN = ['studio', 'szene', 'visualizer', 'blender'];
const ERWARTET = {
  studio: ['studio-videothek.js', 'studio-schnitt.js', 'studio-animation.js', 'studio-start.js', 'studio-szeneneditor.js', 'studio-visualizer.js', 'studio-blender.js', 'studio-protokoll.js', 'studio-auftraege.js', 'studio-projekte.js'],
  szene: ['szene-grundlage.js', 'szene-ton.js', 'szene-zeitleiste.js', 'szene-zeichnen.js', 'szene-bedienung.js', 'szene-ablage.js', 'szene-kamera.js', 'szene-versionen.js', 'szene-export.js', 'szene-drei.js', 'szene-drehbuch.js', 'szene-ki.js', 'szene-pruefung.js', 'szene-regie.js', 'szene-film.js', 'szene-marke.js', 'szene-projekt.js'],
  visualizer: ['visualizer-seite.js'],
  blender: ['blender-seite.js', 'blender-claude.js', 'blender-neu.js', 'blender-python.js'],
};

test('13.3 Auslieferung: nur .js-Dateien direkt aus dem Ordner Skripte, erneutes Laden ohne Übertragung', async () => {
  const server = http.createServer(async (req, res) => { if (!(await S(req, res)) && !(await R(req, res))) { res.writeHead(418); res.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const roh = (pfad, methode = 'GET', kopf = {}) => new Promise((ok, no) => { const q = http.request(basis + '/', { method: methode, path: pfad, headers: kopf }, (a) => { const t = []; a.on('data', (x) => t.push(x)); a.on('end', () => ok({ status: a.statusCode, kopf: a.headers, rumpf: Buffer.concat(t) })); }); q.on('error', no); q.end(); });
  try {
    for (const name of ['szene-grundlage.js', 'studio-start.js', 'blender-seite.js']) {
      const a = await roh('/skripte/' + name);
      assert.deepEqual([a.status, a.kopf['content-type'], a.kopf['cache-control'], a.kopf['x-content-type-options']], [200, 'text/javascript; charset=utf-8', 'no-cache', 'nosniff'], name);
      assert.equal(a.rumpf.toString('utf8'), lies('Skripte/' + name), name);
      assert.deepEqual([(await roh('/skripte/' + name, 'GET', { 'If-None-Match': a.kopf.etag })).status, (await roh('/skripte/' + name, 'HEAD')).rumpf.length], [304, 0]);
    }
    assert.equal((await roh('/skripte/szene-drei.js?v=1')).status, 200);
    for (const pfad of ['/skripte/', '/skripte/gibtsnicht.js', '/skripte/../server.cjs', '/skripte/..%2fki.cjs', '/skripte/%2e%2e/protokoll130.js', '/skripte/unter/szene-ton.js', '/skripte/SZENE-TON.JS', '/skripte/szene-ton.js/', '/skripte/.env', '/skripte/szene-ton.js%00.css', '/skripte/basis.css', '/skripte/skripte133.cjs'])
      assert.equal((await roh(pfad)).status, 404, pfad);
    assert.equal((await roh('/skripte/szene-ton.js', 'POST')).status, 405);
    assert.equal((await roh('/ressourcen/szene-ton.js')).status, 404, 'Skripte gibt es nur unter /skripte/');
    assert.equal((await roh('/ressourcen/basis.css')).status, 200, 'die Ressourcen bleiben erreichbar');
    assert.equal((await roh('/skriptex/szene-ton.js')).status, 418, 'andere Adressen übernimmt das Modul nicht');
  } finally { server.close(); }
  assert.equal(S.pfad('../server.cjs'), null);
  assert.equal(S.pfad('szene-ton.css'), null);
  assert.equal(S.pfad('szene-ton.js'), path.join(wurzel, 'Skripte', 'szene-ton.js'));
  assert.equal(R.pfad('szene-ton.js'), null);
});

test('13.3 Seiten: kein JavaScript mehr in den HTML-Dateien, Skripte in fester Reihenfolge, nichts fehlt und nichts ist übrig', () => {
  const alle = [];
  for (const name of SEITEN) {
    const html = lies(name + '.html');
    assert.deepEqual(seite.skripte(name), ERWARTET[name], name + ': Dateien und Reihenfolge');
    const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/g)].map((m) => m[0]);
    assert.deepEqual(inline, name === 'szene' ? ['<script type=importmap>'] : [], name + ': kein Code in der Seite (nur die Zuordnung der Three.js-Module im Szeneneditor)');
    assert.doesNotMatch(html, /\son[a-z]+=["']?[a-zA-Z$_]/, name + ': auch keine Ereignisse im HTML');
    const letztesModul = Math.max(...[...html.matchAll(/<script src="?\/(?!skripte\/)[^>]+>/g)].map((m) => m.index));
    assert.ok(letztesModul > 0 && letztesModul < html.indexOf('<script src=/skripte/'), name + ': die Regel-Module und das Fehlerprotokoll laden vor dem Code der Seite');
    assert.ok(html.indexOf('<link rel=stylesheet href=/ressourcen/' + name + '.css>') < html.indexOf('<script src'), name);
    alle.push(...ERWARTET[name]);
  }
  assert.deepEqual(S.liste(), [...alle].sort(), 'jede Datei im Ordner gehört zu genau einer Seite');
  assert.deepEqual(fs.readdirSync(S.ORDNER).sort(), S.liste(), 'keine Datei im Ordner, die nicht ausgeliefert würde');
  assert.equal(new Set(alle).size, alle.length);
  const gross = { studio: 20000, szene: 40000, visualizer: 12000, blender: 14000 };
  for (const name of SEITEN) assert.ok(Buffer.byteLength(lies(name + '.html')) < gross[name], name + '.html ist ' + Buffer.byteLength(lies(name + '.html')) + ' Bytes gross');
});

test('13.3 Skripte: jede Datei ist für sich gültig, strenge Seiten bleiben streng, oberste Namen sind eindeutig', () => {
  for (const name of SEITEN) {
    const streng = name === 'visualizer' || name === 'blender';
    const namen = new Map();
    for (const datei of ERWARTET[name]) {
      const text = lies('Skripte/' + datei);
      assert.doesNotThrow(() => new vm.Script(text, { filename: datei }), datei + ': Syntax');
      assert.equal(/^'use strict';\n/.test(text), streng, datei + ': ' + (streng ? 'beginnt mit' : 'ohne') + " 'use strict' wie der frühere Block");
      assert.match(text, /^(?:'use strict';\n)?\/\/ Kodini Animation Studio · /, datei + ': Kopfzeile nennt den Bereich');
      assert.doesNotMatch(text, /<\/script/i, datei);
      assert.doesNotMatch(text, /\bimport\s+[\w{*]|\bexport\s+(default|const|function)|\brequire\(/, datei + ': klassisches Skript ohne Modulsystem');
      assert.ok(Buffer.byteLength(text) < 50000, datei + ' ist ' + Buffer.byteLength(text) + ' Bytes gross');
      // Zwei Dateien einer Seite teilen sich die obersten Namen. Doppelt angelegte const/let/function wären ein Ladefehler.
      for (const m of text.matchAll(/^(?:async )?function\*? ([\w$]+)\(|^(?:const|let) ([\w$]+)\s*=/gm)) {
        const n = m[1] || m[2];
        assert.ok(!namen.has(n), name + ': «' + n + '» steht in ' + namen.get(n) + ' und in ' + datei);
        namen.set(n, datei);
      }
    }
    assert.ok(namen.size >= (name === 'szene' ? 300 : 20), name + ': ' + namen.size + ' oberste Namen gefunden');
  }
  // Stichproben: der Code steht im passenden Bereich
  for (const [datei, muster] of [['szene-drei.js', /function panel110\(/], ['szene-ton.js', /function musik80\(/], ['szene-ablage.js', /function save55\(/], ['szene-versionen.js', /function auto62\(/], ['szene-ki.js', /function frage82\(/], ['szene-film.js', /function rendere94\(/], ['szene-marke.js', /function profil100\(/], ['szene-grundlage.js', /function draw\(/], ['studio-schnitt.js', /^const editor=\(\(\)=>\{/m], ['studio-protokoll.js', /protokoll130/]])
    assert.match(lies('Skripte/' + datei), muster, datei);
});

test('13.3 Einbindung: Server, Testhilfe, Version, Anleitung', () => {
  const server = lies('server.cjs');
  assert.match(server, /if\(await require\("\.\/skripte133\.cjs"\)\(req,res\)\)return;/);
  assert.ok(server.indexOf('skripte133.cjs') < server.indexOf("req.url==='/szene'"));
  const s = seite('szene');
  assert.ok(s.indexOf('<canvas') < s.indexOf('#rechts111{position:sticky') && s.indexOf('#rechts111{position:sticky') < s.indexOf('function panel110('), 'seite(): HTML, dann CSS, dann Skripte');
  assert.equal(JSON.parse(lies('package.json')).version, stand.VERSION);
  assert.match(lies('studio.html'), stand.ANZEIGE);
  assert.match(lies('Anleitung.txt'), /KODINI ANIMATION STUDIO · ETAPPE 13\.3 · /);
  assert.match(lies('README.md'), /## Skripte der Seiten \(13\.3\)/);
  for (const n of ['skripte133.cjs', 'Anleitung.txt']) assert.doesNotMatch(lies(n).split('─────')[0], /ß/, n);
});
