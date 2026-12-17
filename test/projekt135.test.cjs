'use strict';
// Etappe 13.5 · Gemeinsame Datenstruktur für Szenen, Videoprojekte und Filme (projekt135.js) und die
// Projektübersicht des Servers (projekt135.cjs). Kern der Prüfung: Beim Umwandeln geht nichts verloren,
// und alle alten Projektdateien (6.2 bis 12.3) lassen sich in die gemeinsame Form bringen.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../projekt135.js');
const P131 = require('../projekt131.js');
const F = require('../film94.js');
const seite = require('../testhilfe/seite.cjs');
const stand = require('../testhilfe/stand.cjs');

const wurzel = path.join(__dirname, '..');
const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');
const gleich = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
const SCHNITT = { a: 1, b: 6.5, vi: 0.5, vo: 0, ai: 0, ao: 1, g: 0.8, tracks: [{ file: '0a1b2c3d-1111-4222-8333-444455556666.wav', name: 'Musik', start: 2, offset: 0.5, end: 5, g: 0.6 }] };
const EINTRAG = { title: 'Mein Clip', marks: [{ label: 'Klick', time: 5.23, key: 'k2' }, { label: 'Start', time: 0, key: 'k1' }], hidden: false };
function film() {
  const f = F.neu('44444444-4444-4444-8444-444444444444', 'Mein Film', 1700000000000);
  F.hinzu(f, { video: 'a.mp4', name: 'Auftakt', dauer: 2, uebergang: 'fade', blende: 0.5 });
  F.hinzu(f, { video: 'b.mp4', name: 'Mitte', dauer: 2, uebergang: 'none' });
  F.hinzu(f, { video: 'c.mp4', name: 'Schluss', dauer: 3 });
  f.ausgabe = { datei: 'Kodini-Film-1-444444.mp4', zeit: 1700000005000, dauer: 6.5, abdruck: 'x' };
  return f;
}

test('13.5 Alte Projektdateien: jede Szene aus 6.2 bis 12.3 wird zur gemeinsamen Form, der Inhalt bleibt Zeichen für Zeichen', async () => {
  for (const v of ['6.2', '8.1', '9.5', '12.3']) {
    const { d } = await P131.lies(new Uint8Array(fs.readFileSync(path.join(__dirname, 'daten131', 'szene-' + v + '.kodini'))));
    const vorher = JSON.stringify(d.scene);
    const p = P.ausSzene({ id: 'szene-' + v, name: d.name, scene: d.scene, seq: d.seq, geaendert: 1700000000000, bilder: ['Kodini Logo', 'Lichtwellen', 'Sternenstaub', 'Orbit', ...d.images.map((x) => x[1])] });
    assert.equal(JSON.stringify(d.scene), vorher, v + ': die Szene selbst wird nicht verändert');
    assert.deepEqual([p.format, p.version, p.art, p.id, p.name], ['kodini-projekt', 1, 'szene', 'szene-' + v, d.name], v);
    assert.equal(p.dauer, d.scene.seconds || 8, v + ': Dauer');
    assert.equal(p.spuren.filter((s) => s.art !== 'ton').length, d.scene.items.length, v + ': eine Spur je Ebene');
    for (const s of p.spuren) assert.ok(s.von >= 0 && s.bis >= s.von && s.bis <= p.dauer, v + ': ' + JSON.stringify(s));
    gleich(P.inhalt(p), { scene: d.scene, seq: d.seq });
    gleich(P.lies(JSON.stringify(p)), p);
    if (d.scene.regie) assert.deepEqual(p.marken.map((m) => m.name), d.scene.regie.abschnitte.map((a) => a.name), v + ': Abschnitte des Drehbuchs als Marken');
    if (d.scene.audio) assert.equal(p.spuren.filter((s) => s.art === 'ton').length, 1, v + ': Musikspur');
  }
  // die Arten der Ebenen
  const { d } = await P131.lies(new Uint8Array(fs.readFileSync(path.join(__dirname, 'daten131', 'szene-12.3.kodini'))));
  const p = P.ausSzene({ id: 'x', name: d.name, scene: d.scene, seq: d.seq, bilder: ['Kodini Logo', 'Lichtwellen', 'Sternenstaub', 'Orbit'] });
  assert.deepEqual(p.spuren.map((s) => s.art), ['bild', 'bild', 'text', 'text', 'drei']);
  assert.deepEqual(p.spuren.slice(0, 2).map((s) => s.name), ['Lichtwellen', 'Kodini Logo'], 'Bilder tragen den Namen aus der Bibliothek'); assert.equal(p.spuren[2].name, d.scene.items[2].text);
  assert.deepEqual(P.uebersicht(p).spuren, { bild: 2, text: 2, drei: 1 });
  assert.equal(P.spurenText(P.uebersicht(p).spuren), '2 Bilder, 2 Texte, 1 3D-Ebene');
  assert.equal('inhalt' in P.uebersicht(p), false, 'die Kurzfassung trägt keine Bilddaten');
});

test('13.5 Szene: Ebenenzeiten, Partikel, Ton, leere Szene und Szenen ohne Dauer (älteste Stände)', () => {
  const scene = { items: [{ id: 1, text: 'Hallo', fx: { delay: 1.5 }, end53: 4 }, { id: 2, i: 5, fx: { delay: 0 } }, { id: 3, p: { preset: 'funken' } }, { id: 4, d: { objekte: [] }, fx: { delay: 99 }, end53: 200 }], id: 4, bg: { mode: 'flat' }, seconds: 6, audio: { ton: 'abc.wav', name: 'Stück', start: 0 } };
  const p = P.ausSzene({ id: 7, name: '  Meine   Szene ', scene, seq: 4 });
  assert.deepEqual([p.id, p.name, p.dauer, p.geaendert], ['7', 'Meine Szene', 6, 0]);
  assert.deepEqual(p.spuren, [
    { art: 'text', name: 'Hallo', von: 1.5, bis: 4, quelle: '' }, { art: 'bild', name: 'Bild 6', von: 0, bis: 6, quelle: '' }, { art: 'partikel', name: 'Partikel', von: 0, bis: 6, quelle: '' },
    { art: 'drei', name: '3D-Ebene', von: 6, bis: 6, quelle: '' }, { art: 'ton', name: 'Stück', von: 0, bis: 6, quelle: 'abc.wav' }], 'Zeiten bleiben innerhalb der Szene');
  const leer = P.ausSzene({ scene: { items: [], id: 0, bg: {} } });
  assert.deepEqual([leer.id, leer.name, leer.dauer, leer.spuren, leer.marken, leer.ausgabe], ['', 'Ohne Namen', 8, [], [], null], 'Stände vor der einstellbaren Dauer hatten 8 Sekunden');
  for (const x of [null, {}, { scene: {} }, { scene: { items: 'x' } }, 'Szene']) assert.throws(() => P.ausSzene(x), P.ProjektFehler);
});

test('13.5 Videoprojekt: Schnitt, Tonspuren und Marken in gemeinsamer Form, ohne Schnitt und ohne Eintrag', () => {
  const p = P.ausVideo({ id: 'file:Clip-Test.mp4', eintrag: EINTRAG, schnitt: SCHNITT, dauer: 8, geaendert: 1700000000123.7 });
  assert.deepEqual([p.art, p.id, p.name, p.dauer, p.geaendert], ['video', 'file:Clip-Test.mp4', 'Mein Clip', 8, 1700000000124]);
  assert.deepEqual(p.spuren, [{ art: 'video', name: 'Clip-Test.mp4', von: 1, bis: 6.5, quelle: 'Clip-Test.mp4' }, { art: 'ton', name: 'Musik', von: 2, bis: 5, quelle: SCHNITT.tracks[0].file }]);
  assert.deepEqual(p.marken, [{ zeit: 0, name: 'Start' }, { zeit: 5.23, name: 'Klick' }], 'Marken nach Zeit geordnet');
  gleich(P.inhalt(p), { eintrag: EINTRAG, schnitt: SCHNITT });
  const roh = P.ausVideo({ id: 'file:Neu.mp4', dauer: 3.2 });
  assert.deepEqual([roh.name, roh.dauer, roh.spuren, roh.marken], ['Neu', 3.2, [{ art: 'video', name: 'Neu.mp4', von: 0, bis: 3.2, quelle: 'Neu.mp4' }], []]);
  gleich(P.inhalt(roh), { eintrag: { title: '', marks: [], hidden: false }, schnitt: null });
  const bsp = P.ausVideo({ id: 'gold', name: 'Gold Edition', dauer: 8 });
  assert.deepEqual([bsp.name, bsp.spuren[0].quelle], ['Gold Edition', 'gold.mp4']);
  const unbekannt = P.ausVideo({ id: 'file:Lang.mp4', schnitt: SCHNITT });
  assert.equal(unbekannt.dauer, 6.5, 'ohne bekannte Länge gilt das Ende des Schnitts');
  for (const x of [null, {}, { id: '' }, { id: 5 }]) assert.throws(() => P.ausVideo(x), P.ProjektFehler);
});

test('13.5 Film: Teile mit ihren Zeiten wie in film94.js, fertiges Video, Inhalt unverändert', () => {
  const f = film(), vorher = JSON.stringify(f), p = P.ausFilm(f);
  assert.equal(JSON.stringify(f), vorher);
  assert.deepEqual([p.art, p.id, p.name, p.dauer, p.geaendert], ['film', f.id, 'Mein Film', F.dauer(f), f.geaendert]);
  assert.deepEqual(p.spuren.map((s) => s.von), F.zeiten(f), 'Beginn jedes Teils wie im fertigen Film');
  assert.deepEqual(p.spuren.map((s) => [s.art, s.name, s.bis, s.quelle]), [['video', 'Auftakt', 2, 'a.mp4'], ['video', 'Mitte', 3.5, 'b.mp4'], ['video', 'Schluss', 6.5, 'c.mp4']]);
  assert.deepEqual(p.marken, [{ zeit: 0, name: 'Auftakt' }, { zeit: 1.5, name: 'Mitte' }, { zeit: 3.5, name: 'Schluss' }]);
  assert.deepEqual(p.ausgabe, { datei: 'Kodini-Film-1-444444.mp4', zeit: 1700000005000 });
  gleich(P.inhalt(p), f);
  gleich(F.pruefe(P.inhalt(p)), f);
  const leer = P.ausFilm(F.neu('55555555-5555-4555-8555-555555555555', 'Leer', 5));
  assert.deepEqual([leer.dauer, leer.spuren, leer.ausgabe], [0, [], null]);
  for (const x of [null, {}, { teile: [] }, { id: 'x', teile: 'y' }]) assert.throws(() => P.ausFilm(x), P.ProjektFehler);
});

test('13.5 Prüfen und Lesen: beschädigte, fremde und neuere Projekte werden mit klarer Meldung abgelehnt', () => {
  const p = P.ausFilm(film());
  assert.equal(P.pruefe(p), p);
  const mit = (aendern) => { const k = JSON.parse(JSON.stringify(p)); aendern(k); return k; };
  for (const [aendern, meldung] of [
    [(k) => { k.format = 'fremd'; }, /kein Kodini-Projekt/], [(k) => { k.version = 0; }, /Projektversion ist ungültig/], [(k) => { k.version = 1.5; }, /Projektversion ist ungültig/],
    [(k) => { k.version = 2; }, /neueren Version des Studios \(Format 2\)\. Bitte das Studio aktualisieren/], [(k) => { k.art = 'tabelle'; }, /Unbekannte Art/], [(k) => { k.art = 'constructor'; }, /Unbekannte Art/],
    [(k) => { k.name = ' '; }, /Name/], [(k) => { k.name = 'x'.repeat(121); }, /Name/], [(k) => { k.dauer = -1; }, /Dauer/], [(k) => { k.dauer = null; }, /Dauer/], [(k) => { k.id = 5; }, /Kennung/],
    [(k) => { k.spuren = {}; }, /Spuren/], [(k) => { k.spuren[0].art = 'geruch'; }, /Spur des Projekts/], [(k) => { k.spuren[0].bis = 99; }, /ausserhalb der Dauer/], [(k) => { k.spuren[1].von = 5; k.spuren[1].bis = 4; }, /ausserhalb der Dauer/],
    [(k) => { k.marken[0].zeit = 'früh'; }, /Marke/], [(k) => { k.marken.push(null); }, /Marke/], [(k) => { k.ausgabe = { datei: '' }; }, /fertigen Video/], [(k) => { delete k.inhalt; }, /fehlt der Inhalt/],
    [(k) => { k.inhalt = { name: 'ohne Teile' }; }, /passt nicht zu einem Film/], [(k) => { k.art = 'szene'; }, /passt nicht zu einer Szene/], [(k) => { k.art = 'video'; }, /passt nicht zu einem Videoprojekt/], [(k) => { k.geaendert = -5; }, /Änderungsdatum/],
  ]) assert.throws(() => P.pruefe(mit(aendern)), (e) => e instanceof P.ProjektFehler && meldung.test(e.message), String(meldung));
  for (const x of [null, 5, [], 'kein JSON {', '[]', '{"format":"kodini-projekt"}']) assert.throws(() => P.lies(x), P.ProjektFehler, String(x));
  const gelesen = P.lies(p);
  assert.notEqual(gelesen, p, 'lies arbeitet auf einer Kopie'); gleich(gelesen, p);
  assert.equal(Object.keys(P.MIGRATIONEN).length, P.VERSION - 1, 'für jede frühere Formatversion gibt es einen Umwandlungsschritt');
  assert.ok(Object.isFrozen(P.ARTEN) && Object.isFrozen(P.SPUREN) && Object.isFrozen(P.GRENZEN) && Object.isFrozen(P.MIGRATIONEN));
});

test('13.5 Projektübersicht des Servers: Videos und Filme in einer Liste, nur lesend, ein kaputtes Projekt stört die anderen nicht', async () => {
  const kaputt = { id: 'kaputt', teile: 'nein' };
  const quellen = {
    videos: () => ['Clip-Test.mp4', 'Neu.mp4'],
    eintrag: (id) => (id === 'file:Clip-Test.mp4' ? EINTRAG : { title: '', marks: [], hidden: id === 'orbit' }),
    schnitt: (id) => (id === 'file:Clip-Test.mp4' ? { m: SCHNITT, zeit: 1700000009000 } : { m: null, zeit: 0 }),
    bekannt: (name) => (name === 'Clip-Test.mp4' ? { dauer: 8, zeit: 1700000001000 } : { dauer: 0, zeit: 1700000002000 }),
    filme: () => [film(), kaputt],
  };
  const dienst = require('../projekt135.cjs')(quellen);
  const alt = console.error; let gemeldet = '';
  console.error = (x) => { gemeldet += x; };
  const server = http.createServer(async (req, res) => { if (!(await dienst(req, res))) { res.writeHead(418); res.end('{}'); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const ruf = async (route, methode = 'GET') => { const r = await fetch(basis + route, { method: methode }); return [r.status, await r.json()]; };
  try {
    const [s, j] = await ruf('/projekte135');
    assert.equal(s, 200);
    assert.deepEqual([j.format, j.version, j.arten, j.uebersprungen], ['kodini-projekt', 1, { szene: 'Szene', video: 'Videoprojekt', film: 'Film' }, 1]);
    assert.deepEqual(j.projekte.map((p) => [p.art, p.id, p.name, p.dauer, p.geaendert, p.marken]), [
      ['video', 'gold', 'Gold Edition', 8, 0, 0], ['video', 'orbit', 'Kodini Orbit', 10, 0, 0], ['video', 'file:Clip-Test.mp4', 'Mein Clip', 8, 1700000009000, 2], ['video', 'file:Neu.mp4', 'Neu', 0, 1700000002000, 0],
      ['film', '44444444-4444-4444-8444-444444444444', 'Mein Film', 6.5, 1700000000000, 3]]);
    assert.deepEqual(j.projekte[2].spuren, { video: 1, ton: 1 }); assert.deepEqual(j.projekte[4].ausgabe, { datei: 'Kodini-Film-1-444444.mp4', zeit: 1700000005000 });
    assert.ok(j.projekte.every((p) => !('inhalt' in p)));
    assert.match(gemeldet, /Projektübersicht: Das ist kein Film\./);
    const [s2, ganz] = await ruf('/projekte135/projekt?art=video&id=' + encodeURIComponent('file:Clip-Test.mp4'));
    assert.equal(s2, 200); gleich(P.inhalt(P.lies(ganz)), { eintrag: EINTRAG, schnitt: SCHNITT });
    const [s3, f] = await ruf('/projekte135/projekt?art=film&id=44444444-4444-4444-8444-444444444444');
    assert.equal(s3, 200); gleich(P.inhalt(f), film());
    for (const frage of ['art=video&id=file:gibtsnicht.mp4', 'art=video&id=', 'art=film&id=x', 'art=szene&id=1', '', 'art=video&id=file:../server.cjs'])
      assert.equal((await ruf('/projekte135/projekt?' + frage))[0], 404, frage);
    assert.equal((await ruf('/projekte135/projekt?art=film&id=kaputt'))[0], 422);
    assert.equal((await ruf('/projekte135', 'POST'))[0], 405); assert.equal((await ruf('/projekte135', 'DELETE'))[0], 405);
    assert.equal((await ruf('/projekte135x'))[0], 418); assert.equal((await ruf('/projekte135/loeschen'))[0], 418);
  } finally { server.close(); console.error = alt; }
});

test('13.5 Einbindung: Server liest nur, Studio zeigt «Alle Projekte», Version, Anleitung', () => {
  const server = lies('server.cjs');
  assert.match(server, /const projekte135=require\('\.\/projekt135\.cjs'\)\(\{videos:\(\)=>list\(\),eintrag:media\.eintrag,bekannt:media\.bekannt/);
  assert.match(server, /if\(await projekte135\(req,res\)\)return;/);
  assert.match(server, /req\.url==='\/projekt135\.js'\|\|/);
  for (const n of ['projekt135.js', 'projekt135.cjs']) {
    assert.doesNotMatch(lies(n), /writeFile|renameSync|rmSync|unlink|mkdirSync|appendFile/, n + ' ändert keine Datei');
    assert.doesNotMatch(lies(n), /ß/);
  }
  assert.doesNotMatch(lies('projekt135.js'), /require\(|document\.|window\.|fetch\(/, 'reine Regeln, laufen in Seite und Node');
  assert.match(lies('medien.cjs'), /module\.exports\.eintrag=get;/);
  assert.match(lies('schnitt.cjs'), /module\.exports\.gespeichert=id=>\{/);
  const html = lies('studio.html'), studio = seite('studio');
  assert.ok(html.indexOf('<script src=/projekt135.js></script>') > 0 && html.indexOf('<script src=/projekt135.js></script>') < html.indexOf('<script src=/skripte/'), 'das Modul lädt vor dem Code der Seite');
  assert.match(html, /<button id=projekte135btn class=wide[^>]*>Alle Projekte<\/button>/);
  assert.match(html, /<script src=\/skripte\/studio-projekte\.js><\/script>/);
  const js = lies('Skripte/studio-projekte.js');
  assert.match(js, /req\.onupgradeneeded=\(\)=>req\.transaction\.abort\(\)/, 'der Speicher des Szeneneditors wird nie angelegt');
  assert.match(js, /d\.transaction\('editor','readonly'\)/, 'und nur gelesen');
  // Seit «Alle Projekte: Löschen» (nach 14.3) schreibt die Datei an genau einer Stelle: beim bestätigten Löschen.
  // Das Lesen der Übersicht (alles vor dem Abschnitt «Vorschaubilder und endgültiges Löschen») ändert weiterhin nichts.
  const lesen = js.slice(0, js.indexOf('Vorschaubilder und endgültiges Löschen (nach Etappe 14.3)'));
  assert.ok(lesen.length > 1500 && lesen.includes('function szenen(){'));
  assert.doesNotMatch(lesen, /\.put\(|\.delete\(|readwrite/);
  assert.doesNotMatch(js, /innerHTML|deleteDatabase|\.clear\(\)|ß/);
  assert.match(studio, /\.p135\{border:1px solid var\(--line\)/);
  assert.match(studio, stand.ANZEIGE);
  assert.equal(JSON.parse(lies('package.json')).version, stand.VERSION);
  assert.match(lies('Anleitung.txt'), stand.ANLEITUNG);
  assert.match(lies('Anleitung.txt'), /KODINI ANIMATION STUDIO · ETAPPE 13\.5 · /);
  assert.match(lies('README.md'), /## Gemeinsame Datenstruktur \(13\.5\)/);
});
