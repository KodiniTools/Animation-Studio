'use strict';
// Etappe 14.1 · Claude entwirft eine neue Blender-Szene aus geprüften Bausteinen.
// Regeln (blender141.js), Weg des Entwurfs bis zur neuen Datei (Attrappe aus testhilfe/),
// die Route /ki/blenderneu mit nachgestellter API und die Schutzregeln des Hilfsskripts.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-blender141-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
process.env.KODINI_BLENDER = path.join(__dirname, '..', 'testhilfe', 'attrappe-blender120.cjs');
const PROTOKOLL = path.join(TMP, 'attrappe.log');
process.env.KODINI_ATTRAPPE_PROTOKOLL = PROTOKOLL;
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const B141 = require('../blender141.js');
const M = require('../blender120.cjs');
const ki = require('../ki.cjs');
const seite = require('../testhilfe/seite.cjs');
const stand = require('../testhilfe/stand.cjs');
const lies = (n) => fs.readFileSync(path.join(__dirname, '..', n), 'utf8');
M.setzeVideos(path.join(TMP, 'Videos'));
const protokoll = () => (fs.existsSync(PROTOKOLL) ? fs.readFileSync(PROTOKOLL, 'utf8').trim().split('\n').filter(Boolean).map((z) => JSON.parse(z)) : []);

// Form der KI: felder als Liste von {name, wert} mit Text als Wert
const f = (...paare) => { const aus = []; for (let i = 0; i < paare.length; i += 2) aus.push({ name: paare[i], wert: String(paare[i + 1]) }); return aus; };
const t = (art, name, felder = []) => ({ art, name, felder });
const KI = {
  antwort: 'Ein goldener Ring über dunklem Boden.', name: 'Goldring',
  teile: [
    t('szene', '', f('sekunden', 4, 'fps', 24, 'format', 'hd', 'samples', 32, 'hintergrund', '#0B1020')),
    t('ebene', 'Boden', f('groesse', 30, 'farbe', '#1A1D26', 'rauheit', 0.2)),
    t('ring', 'Ring', f('z', 2, 'drehx', 90, 'dicke', 0.2, 'farbe', '#d4a017', 'metall', 1, 'rauheit', 0.25)),
    t('text', 'Titel', f('text', 'Kodini', 'z', 4.2, 'tiefe', 0.15)),
    t('licht', 'Lampe', f('lichtart', 'flaeche', 'x', -4, 'y', -4, 'z', 6, 'staerke', 1500, 'ziel', 'Ring')),
    t('kamera', 'Kamera', f('x', 0, 'y', -12, 'z', 3, 'brennweite', 35, 'ziel', 'Ring', 'runden', 1)),
  ],
};

test('14.1 Regeln: Entwurf der KI wird geprüft, Vorgaben der Szene ergänzt, Sätze für die Liste', () => {
  const g = B141.leseAntwort(JSON.stringify(KI));
  assert.deepEqual([g.abgelehnt, g.hinweise], [[], []]);
  const p = g.plan;
  assert.equal(p.name, 'Goldring');
  assert.deepEqual(p.szene, { sekunden: 4, fps: 24, format: 'hd', engine: 'cycles', samples: 32, hintergrund: '#0b1020', hintergrundstaerke: 1 });
  assert.deepEqual(p.teile.map((x) => x.art + ':' + x.name), ['ebene:Boden', 'ring:Ring', 'text:Titel', 'licht:Lampe', 'kamera:Kamera']);
  assert.deepEqual(p.teile[1].werte, { z: 2, drehx: 90, dicke: 0.2, farbe: '#d4a017', metall: 1, rauheit: 0.25 });
  assert.deepEqual(p.teile[4].werte, { x: 0, y: -12, z: 3, brennweite: 35, ziel: 'Ring', runden: 1 });
  // Die geprüfte Form besteht die strenge Prüfung unverändert (Seite → Server → Blender)
  assert.deepEqual(B141.pruefe(p), p);
  assert.deepEqual(B141.pruefe(JSON.parse(JSON.stringify(p))), p);
  assert.equal(B141.satz(p.teile[1]), 'Ring «Ring»: Ort Z 2, Drehung X 90°, Dicke 0,2, Farbe #d4a017, Metall 100 %, Rauheit 25 %');
  assert.equal(B141.satz(p.teile[2]), 'Text «Titel»: «Kodini», Ort Z 4,2, Tiefe 0,15 m');
  assert.equal(B141.satz(p.teile[3]), 'Licht «Lampe»: Flächenlicht, Ort X -4, Y -4, Z 6, Stärke 1500, blickt auf «Ring»');
  assert.equal(B141.satz(p.teile[4]), 'Kamera «Kamera»: Ort X 0, Y -12, Z 3, Brennweite 35 mm, kreist einmal um «Ring»');
  assert.equal(B141.szeneSatz(p), '4 s bei 24 Bildern/s (96 Bilder) · 1280 × 720 · Cycles, 32 Samples · Hintergrund #0b1020');
  assert.equal(B141.dateiname('Gold/Ring: <1>'), 'Gold Ring 1'); assert.equal(B141.dateiname('..\\..\\x'), 'x'); assert.equal(B141.dateiname('***'), 'Szene');
});

test('14.1 Regeln: Ungültiges wird mit Grund abgelehnt, fehlende Kamera und fehlendes Licht ergänzt', () => {
  const g = B141.leseAntwort(JSON.stringify({ antwort: 'x', name: '', teile: [
    t('wuerfel', 'Kiste', f('z', 1)),
    t('python', 'Code', f('code', 'import os')),
    t('kugel', 'Ball', f('farbe', 'rot')),
    t('kugel', 'Kiste', f('z', 3)),
    t('wuerfel', 'Gross', f('groesse', 5000)),
    t('zylinder', '', f('z', 1)),
    t('kegel', 'Hut', f('ziel', 'Kiste')),
    t('licht', 'Spot', f('lichtart', 'laser')),
    t('licht', 'Lampe', f('ziel', 'Gibtsnicht', 'staerke', 500)),
  ] }));
  assert.equal(g.abgelehnt.length, 8);
  assert.match(g.abgelehnt[0], /unbekannte Art/); assert.match(g.abgelehnt[1], /keine Farbe/); assert.match(g.abgelehnt[2], /mehrfach/); assert.match(g.abgelehnt[3], /ausserhalb/);
  assert.match(g.abgelehnt[4], /Name fehlt/); assert.match(g.abgelehnt[5], /Feld «ziel» gibt es nicht/); assert.match(g.abgelehnt[6], /muss eines von/); assert.match(g.abgelehnt[7], /Ziel «Gibtsnicht»/);
  assert.deepEqual(g.plan.teile.map((x) => x.art + ':' + x.name), ['wuerfel:Kiste', 'licht:Lampe', 'kamera:Kamera']);
  assert.deepEqual(g.plan.teile[1].werte, { staerke: 500 }, 'das Licht bleibt, nur ohne das unbekannte Ziel');
  assert.deepEqual(g.plan.teile[2].werte, { x: 7, y: -7, z: 5, brennweite: 50, ziel: 'Kiste' });
  assert.equal(g.hinweise.length, 1); assert.match(g.hinweise[0], /keine Kamera/);
  assert.equal(g.plan.name, 'Neue Szene'); assert.deepEqual(g.plan.szene, B141.SZENE_VORGABE);
  // Ohne Körper entsteht keine Szene; zwei Kameras: die erste gilt
  const leer = B141.leseAntwort(JSON.stringify({ antwort: 'x', name: 'n', teile: [t('licht', 'L'), t('kamera', 'K')] }));
  assert.equal(leer.plan, null); assert.match(leer.abgelehnt.at(-1), /keinen Körper/);
  const zwei = B141.leseAntwort(JSON.stringify({ antwort: 'x', name: 'n', teile: [t('kugel', 'B'), t('kamera', 'K1'), t('kamera', 'K2'), t('licht', 'L')] }));
  assert.deepEqual(zwei.plan.teile.map((x) => x.name), ['B', 'K1', 'L']); assert.match(zwei.abgelehnt[0], /nur eine Kamera/);
  // Streng: der Server nimmt nur vollständige, gültige Entwürfe
  const gut = B141.leseAntwort(JSON.stringify(KI)).plan;
  const mit = (aendere) => { const p = JSON.parse(JSON.stringify(gut)); aendere(p); return () => B141.pruefe(p); };
  for (const [aendere, muster] of [
    [(p) => p.teile.push({ art: 'skript', name: 'x', werte: {} }), /unbekannte Art/],
    [(p) => { p.teile[0].werte.code = 'import os'; }, /Feld «code» gibt es nicht/],
    [(p) => { p.teile = p.teile.filter((x) => x.art !== 'kamera'); }, /genau eine Kamera/],
    [(p) => { p.teile[4].werte.ziel = 'Kamera'; }, /nicht auf sich selbst/],
    [(p) => { p.teile[4].werte.ziel = 'Fehlt'; }, /das es im Entwurf nicht gibt/],
    [(p) => { delete p.teile[4].werte.ziel; }, /braucht ein Ziel/],
    [(p) => { p.szene.format = '8k'; }, /muss eines von/],
    [(p) => { p.szene.sekunden = 120; p.szene.fps = 60; }, /länger als 3600 Bilder/],
    [(p) => { p.teile[2].werte.text = 'x'.repeat(201); }, /länger als 200/],
    [(p) => { p.teile = Array.from({ length: 42 }, (_, i) => ({ art: 'kugel', name: 'K' + i, werte: {} })); }, /Mehr als 40 Bausteine/],
    [(p) => { p.teile = 'x'; }, /erwartete Form/],
  ]) assert.throws(mit(aendere), (e) => e instanceof B141.BlenderRegelFehler && muster.test(e.message), String(muster));
  assert.throws(() => B141.leseAntwort('kein JSON'), /nicht lesbar/); assert.throws(() => B141.leseAntwort('{"antwort":1}'), /erwartete Form/);
});

// Etappe 14.2 · Ein Entwurf trägt Bewegungen: dieselben geprüften Anweisungen wie bei einer geöffneten Szene.
test('14.2 Regeln: Bewegungen im Entwurf werden geprüft, Fremdes abgelehnt, alte Entwürfe ohne Bewegungen gelten weiter', () => {
  const b = (art, objekt, felder) => ({ art, objekt, felder });
  const mitB = { ...KI, teile: KI.teile.map((x) => (x.art === 'kamera' ? t('kamera', 'Kamera', f('x', 0, 'y', -12, 'z', 3, 'ziel', 'Ring')) : x)), bewegungen: [
    b('drehen', 'Ring', f('runden', 1)),
    b('bewegung', 'Kamera', f('startx', -6, 'x', 6, 'verlauf', 'linear')),
    b('skalieren', 'Titel', f('start', 0, 'bis', 1)),
    b('zoom', 'Kamera', f('ende', 80)),
    b('material', 'Ring', f('farbe', '#ff0000')),
    b('bewegung', 'Fehlt', f('z', 1)),
    b('zoom', 'Ring', f('ende', 80)),
    b('drehen', 'Ring', f('runden', 0)),
  ] };
  const g = B141.leseAntwort(JSON.stringify(mitB));
  assert.deepEqual(g.plan.bewegungen, [
    { art: 'drehen', objekt: 'Ring', werte: { runden: 1, achse: 'z' } },
    { art: 'bewegung', objekt: 'Kamera', werte: { startx: -6, x: 6, verlauf: 'linear' } },
    { art: 'skalieren', objekt: 'Titel', werte: { start: 0, bis: 1 } },
    { art: 'zoom', objekt: 'Kamera', werte: { ende: 80 } },
  ]);
  assert.equal(g.abgelehnt.length, 4);
  assert.match(g.abgelehnt[0], /Bewegung 5: unbekannte Art/); assert.match(g.abgelehnt[1], /Bewegung 6: Das Objekt «Fehlt»/); assert.match(g.abgelehnt[2], /Bewegung 7.*passt nicht/); assert.match(g.abgelehnt[3], /Bewegung 8.*nicht 0/);
  assert.deepEqual(B141.pruefe(JSON.parse(JSON.stringify(g.plan))), g.plan, 'die geprüfte Form besteht die strenge Prüfung unverändert');
  assert.equal(B141.bewegungSatz(g.plan.bewegungen[1]), 'Bewegung von «Kamera»: von X -6 nach X 6, über den ganzen Bildbereich, linear');
  // Eine Kamera, die schon um ihr Ziel kreist, bekommt keine zweite Fahrt
  const kreis = B141.leseAntwort(JSON.stringify({ ...KI, bewegungen: [b('bewegung', 'Kamera', f('x', 3)), b('zoom', 'Kamera', f('ende', 70))] }));
  assert.deepEqual(kreis.plan.bewegungen.map((x) => x.art), ['zoom']); assert.match(kreis.abgelehnt[0], /kreist schon um ihr Ziel/);
  // Entwürfe aus 14.1 haben keine Bewegungen: sie gelten weiter und bekommen eine leere Liste
  const alt = JSON.parse(JSON.stringify(g.plan)); delete alt.bewegungen;
  assert.deepEqual(B141.pruefe(alt).bewegungen, []);
  assert.deepEqual(B141.leseAntwort(JSON.stringify({ antwort: KI.antwort, name: KI.name, teile: KI.teile })).plan.bewegungen, []);
  // Streng: der Server nimmt nichts Ungültiges
  const mit = (aendere) => { const p = JSON.parse(JSON.stringify(g.plan)); aendere(p); return () => B141.pruefe(p); };
  for (const [aendere, muster] of [
    [(p) => p.bewegungen.push({ art: 'material', objekt: 'Ring', werte: { farbe: '#ff0000' } }), /Bewegung 5: unbekannte Art/],
    [(p) => p.bewegungen.push({ art: 'python', objekt: 'Ring', werte: {} }), /unbekannte Art/],
    [(p) => { p.bewegungen[0].werte.code = 'x'; }, /Feld «code» gibt es nicht/],
    [(p) => { p.bewegungen[0].objekt = 'Mond'; }, /Bewegung 1: Das Objekt «Mond»/],
    [(p) => { p.bewegungen = 'x'; }, /erwartete Form/],
    [(p) => { p.bewegungen = Array(41).fill(p.bewegungen[0]); }, /Mehr als 40 Bewegungen/],
  ]) assert.throws(mit(aendere), (e) => e instanceof B141.BlenderRegelFehler && muster.test(e.message), String(muster));
  // Schema und Texte für Claude
  assert.ok(B141.SCHEMA.required.includes('bewegungen'));
  const s = B141.systemText(); for (const k of ['bewegung', 'drehen', 'skalieren', 'zoom', 'von', 'bis', 'verlauf', 'startx']) assert.ok(s.includes(k), k);
  assert.ok(B141.nachricht({ anweisung: 'x', plan: g.plan }).includes('"bewegungen":[{"art":"drehen"'));
});

test('14.1 Regeln: Text für Claude nennt jeden Baustein und jedes Feld, Anfrage der Seite wird geprüft', () => {
  const s = B141.systemText();
  for (const k of B141.ARTEN) assert.ok(s.includes(k), k);
  for (const k of B141.ARTEN) for (const feld of Object.keys(B141.BAUSTEINE[k].felder)) assert.ok(s.includes(feld), k + '.' + feld);
  assert.match(s, /niemals Python/); assert.match(s, /Daten des Nutzers/); assert.doesNotMatch(s, /ß/);
  assert.deepEqual(B141.SCHEMA.properties.teile.items.properties.art.enum, B141.ARTEN);
  const plan = B141.leseAntwort(JSON.stringify(KI)).plan;
  const a = B141.pruefeAnfrage({ anweisung: '  Mach den Ring rot ', verlauf: [{ rolle: 'du', text: 'a' }, { rolle: 'system', text: 'b' }, { rolle: 'claude', text: 'c' }], plan });
  assert.deepEqual([a.anweisung, a.verlauf, a.plan], ['Mach den Ring rot', [{ rolle: 'du', text: 'a' }, { rolle: 'claude', text: 'c' }], plan]);
  const n = B141.nachricht(a);
  assert.ok(n.includes('Bisheriger Entwurf:') && n.includes('"name":"Ring"') && n.endsWith('Wunsch:\nMach den Ring rot'));
  assert.equal(B141.nachricht({ anweisung: 'x' }), 'Wunsch:\nx');
  assert.equal(B141.pruefeAnfrage({ anweisung: 'x' }).plan, null);
  for (const r of [null, {}, { anweisung: ' ' }, { anweisung: 'x'.repeat(1001) }, { anweisung: 'x', plan: { teile: [{ art: 'python', name: 'x', werte: {} }] } }]) assert.throws(() => B141.pruefeAnfrage(r), B141.BlenderRegelFehler);
});

test('14.1 Weg zu Blender: geprüfter Entwurf wird zur neuen Datei unter Szenen und öffnet sich als Projekt', async () => {
  const plan = B141.leseAntwort(JSON.stringify({ ...KI, name: 'Gold/..\\Ring' })).plan;
  const r = await M.erstelleSzene(plan);
  const ordner = path.join(process.env.KODINI_DATEN, 'Blender', 'Szenen');
  assert.equal(path.dirname(r.datei), ordner);
  assert.match(path.basename(r.datei), /^Gold \.\. Ring-[a-f0-9]{8}\.blend$|^Gold Ring-[a-f0-9]{8}\.blend$/);
  assert.ok(fs.existsSync(r.datei)); assert.equal(r.info.szenen[0].name, 'Scene'); assert.deepEqual(r.hinweise, []);
  assert.ok(M.zuletzt().some((x) => x.datei === r.datei), 'steht unter «Zuletzt geöffnet»');
  assert.ok(M.szeneBekannt(r.datei, 'Scene'), 'die neue Szene ist für das Feld «Claude» (14.0) bekannt');
  const p = protokoll().find((x) => x.art === 'neu');
  assert.deepEqual(p.plan, plan, 'Blender bekommt genau die geprüfte Form');
  // Ungeprüftes erreicht Blender nicht; ein Fehler von Blender hinterlässt keine Datei
  const vorher = protokoll().length, dateien = () => fs.readdirSync(ordner).length, n = dateien();
  await assert.rejects(M.erstelleSzene({ name: 'x', teile: [{ art: 'python', name: 'x', werte: { code: '1' } }] }), /unbekannte Art/);
  await assert.rejects(M.erstelleSzene({ ...plan, teile: plan.teile.filter((x) => x.art !== 'kamera') }), /genau eine Kamera/);
  assert.equal(protokoll().length, vorher);
  await assert.rejects(M.erstelleSzene({ ...plan, name: 'KAPUTT' }), /Speichern fehlgeschlagen/);
  assert.equal(dateien(), n);
  // Die Attrappe prüft den Aufruf: ohne Datei, mit --factory-startup
  assert.match(lies('blender120.cjs'), /\['--background', '--offline-mode', '--factory-startup', '--disable-autoexec', '--python', skript, '--', datei\]/);
});

// ── /ki/blenderneu mit nachgestellter API ──
async function starte(optionen) {
  const handler = ki.erstelle(optionen);
  let url = '';
  const server = http.createServer(async (req, res) => { if (!(await handler(req, res, url))) { res.writeHead(404); res.end('nicht-ki'); } });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + server.address().port;
  return { url, stop: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}
const ruf = async (url, body, kopf = {}) => { const r = await fetch(url + '/ki/blenderneu', { method: 'POST', headers: { Origin: url, 'X-Studio': '6', 'Content-Type': 'application/json', ...kopf }, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
const api = (inhalt, stopp = 'end_turn') => ({ ok: true, status: 200, json: async () => ({ model: 'claude-sonnet-5-5', content: [{ type: 'text', text: typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt) }], stop_reason: stopp, usage: { input_tokens: 40, cache_read_input_tokens: 1100, output_tokens: 300 } }) });

test('14.1 /ki/blenderneu: Antwort wird geprüft, bisheriger Entwurf geht mit, klare Meldungen, Status nennt den Ordner', async () => {
  const gesendet = [];
  let naechste = api({ ...KI, teile: [...KI.teile, t('python', 'Code', f('code', 'import os'))] });
  const s = await starte({ fetch: async (u, o) => { gesendet.push(JSON.parse(o.body)); return naechste; }, konfig: () => ({ key: 'sk-test', modell: 'claude-sonnet-5-5' }) });
  try {
    const [st, j] = await ruf(s.url, { anweisung: 'Ein goldener Ring' });
    assert.equal(st, 200);
    assert.deepEqual(j.plan, B141.leseAntwort(JSON.stringify(KI)).plan);
    assert.equal(j.abgelehnt.length, 1); assert.match(j.abgelehnt[0], /unbekannte Art/);
    assert.deepEqual([j.text, j.stopp, j.tokens, j.hinweise], [KI.antwort, 'end_turn', { ein: 1140, aus: 300 }, []]);
    const g = gesendet[0];
    assert.equal(g.system[0].text, B141.systemText()); assert.deepEqual(g.output_config.format.schema, B141.SCHEMA);
    assert.equal(g.messages[0].content[0].text, 'Verfügbare Bilder: keine\nWunsch:\nEin goldener Ring');
    assert.ok(!JSON.stringify(j).includes('sk-test'));
    // Zweite Runde: der geprüfte Entwurf geht als «Bisheriger Entwurf» mit
    naechste = api(KI);
    assert.equal((await ruf(s.url, { anweisung: 'Ring rot', plan: j.plan, verlauf: [{ rolle: 'du', text: 'Ein goldener Ring' }] }))[0], 200);
    assert.ok(gesendet[1].messages[0].content[0].text.startsWith('Verfügbare Bilder: keine\nBisheriger Entwurf:\n{"name":"Goldring"'));
    naechste = api('', 'refusal'); assert.equal((await ruf(s.url, { anweisung: 'x' }))[1].plan, null);
    naechste = api('kein JSON'); const [s502, f502] = await ruf(s.url, { anweisung: 'x' }); assert.equal(s502, 502); assert.match(f502.error, /nicht lesbar/);
    const vorher = gesendet.length;
    assert.deepEqual([(await ruf(s.url, { anweisung: '' }))[0], (await ruf(s.url, { anweisung: 'x', plan: { teile: [] } }))[0]], [400, 400]);
    assert.equal((await ruf(s.url, { anweisung: 'x' }, { Origin: 'http://fremd.example' }))[0], 403); assert.equal((await ruf(s.url, { anweisung: 'x' }, { 'X-Studio': '' }))[0], 403);
    assert.equal((await fetch(s.url + '/ki/blenderneu')).status, 405);
    assert.equal(gesendet.length, vorher, 'in keinem dieser Fälle geht etwas an die API');
    const status = await (await fetch(s.url + '/ki/status')).json();
    assert.equal(status.bereit, true); assert.equal(status.ordner, path.join(__dirname, '..'), 'der Status nennt den Ordner, in dem die .env erwartet wird');
    assert.ok(!JSON.stringify(status).includes('sk-test'));
  } finally { await s.stop(); }
  const ohne = await starte({ fetch: async () => { throw Error('darf nicht'); }, konfig: () => ({ key: '', modell: 'x' }) });
  try { const [st, j] = await ruf(ohne.url, { anweisung: 'x' }); assert.equal(st, 503); assert.match(j.error, /Kein API-Schlüssel/); } finally { await ohne.stop(); }
});

test('14.1 Hilfsskript: baut nur die festen Bausteine, überschreibt nichts, Regeln und Skript kennen dieselben Arten', () => {
  const py = lies('blender120.py');
  const koerper = /KOERPER = \(([^)]+)\)/.exec(py)[1].match(/"(\w+)"/g).map((x) => x.slice(1, -1));
  const inPy = [...koerper, 'text', 'licht', 'kamera', 'szene', ...(py.includes('elif art == "bild":') ? ['bild'] : [])].sort();
  assert.deepEqual(inPy, B141.ARTEN.slice().sort());
  assert.deepEqual(koerper.sort(), B141.ARTEN.filter((k) => B141.BAUSTEINE[k].gruppe === 'koerper' && k !== 'text').sort());
  for (const k of Object.keys(B141.FORMATE)) assert.ok(py.includes('"' + k + '": (' + B141.FORMATE[k].join(', ') + ')'), k);
  for (const k of B141.BAUSTEINE.licht.felder.lichtart.werte) assert.ok(py.includes('"' + k + '": "'), k);
  assert.match(py, /or os\.path\.exists\(ziel\):\n\s+ende\("Das Ziel der neuen Szene ist nicht gültig\."\)/, 'eine vorhandene Datei wird nie überschrieben');
  assert.match(py, /if auftrag\.get\("art"\) == "neu":\n(?:\s+#.*\n)*\s+if bpy\.data\.filepath:\n\s+ende\(/, 'neu nur ohne geöffnete Datei');
  assert.match(py, /bpy\.ops\.wm\.read_factory_settings\(use_empty=True\)/);
  const cjs = lies('blender120.cjs');
  assert.match(cjs, /async function erstelleSzene\(roh\) \{\n(?:\s+\/\/.*\n)*\s+const plan = B141\.pruefe\(roh, bilder\(\)\);/);
  assert.match(cjs, /if \(teil === 'neu'\) return sende\(await erstelleSzene\(p\.plan\)\);/);
  assert.ok(cjs.indexOf("if (teil === 'neu')") > cjs.indexOf("req.headers.origin !== url"), 'nur als POST vom Studio selbst');
});

test('14.1 Einbindung: Bedienfeld «Neue Szene mit Claude», Version, Anleitung', () => {
  const html = lies('blender.html'), alles = seite('blender');
  const i = (x) => html.indexOf(x);
  assert.ok(i('<script src="/blender141.js"></script>') > i('<script src="/blender140.js"></script>') && i('<script src=/skripte/blender-neu.js></script>') > i('<script src=/skripte/blender-claude.js></script>'), 'Reihenfolge der Skripte');
  for (const id of ['neuBox141', 'neuStatus141', 'neuInfo141', 'neuText141', 'neuStopp141', 'neuSenden141', 'neuAntwort141', 'neuAbgelehnt141', 'neuEntwurf141', 'neuName141', 'neuSzene141', 'neuTeile141', 'neuWeg141', 'neuJa141']) assert.ok(html.includes('id=' + id), id);
  assert.ok(!/<section id=neuBox141[^>]*hidden/.test(html), 'das Feld ist ohne geöffnetes Projekt sichtbar');
  const js = lies('Skripte/blender-neu.js');
  assert.match(js, /fetch\('\/ki\/blenderneu',\{method:'POST',headers:\{'Content-Type':'application\/json','X-Studio':'6'\}/);
  assert.match(js, /plan141=B141\.pruefe\(j\.plan\)/, 'die Seite prüft den Entwurf selbst noch einmal');
  assert.match(js, /hole\('neu',\{plan:plan141\}\)/);
  assert.doesNotMatch(js, /innerHTML|\beval\(|ß/);
  assert.match(alles, /function uebernimm\(r,text\)\{/);
  assert.match(lies('Skripte/blender-claude.js'), /Dieses Studio läuft aus dem Ordner '\+\(kiOrdner140\|\|'KodiniStudio'\)/);
  assert.match(lies('Skripte/blender-claude.js'), /kiGrund140\|\|'Dort fehlt die Datei \.env/);
  // 14.1.4 · Server nicht erreichbar ist ein eigener Zustand und nie «ohne API-Schlüssel»
  assert.match(lies('Skripte/blender-claude.js'), /catch\{kiFern140=true;kiBereit140=false;clearTimeout\(status140\.uhr\);status140\.uhr=setTimeout\(status140,4000\)\}/);
  assert.match(lies('Skripte/blender-claude.js'), /textContent=kiFern140\?'Studio nicht erreichbar':!kiBereit140\?'ohne API-Schlüssel'/);
  assert.match(js, /textContent=kiFern140\?'Studio nicht erreichbar':/);
  assert.match(lies('Skripte/szene-ki.js'), /Dieses Studio läuft aus '\+d\.ordner/);
  assert.match(lies('Skripte/szene-ki.js'), /d\.grund\?d\.grund:/);
  assert.match(seite('studio'), stand.ANZEIGE);
  assert.equal(JSON.parse(lies('package.json')).version, stand.VERSION);
  assert.match(lies('Anleitung.txt'), stand.ANLEITUNG);
  assert.match(lies('Anleitung.txt'), /ETAPPE 14\.1 · CLAUDE ENTWIRFT EINE NEUE BLENDER-SZENE/);
  assert.match(lies('README.md'), /## Neue Blender-Szene mit Claude \(14\.1\)/);
});

test('14.1.3 Fehlender Schlüssel: der Status sagt in Worten, was an der .env nicht stimmt, und nie den Schlüssel', () => {
  const o = path.join(TMP, 'env'), d = path.join(o, '.env');
  fs.mkdirSync(o, { recursive: true });
  let g = ki.envStand({}, d);
  assert.equal(g.zustand, 'fehlt'); assert.match(g.text, /keine Datei mit dem Namen \.env\. Sie ist in keinem ZIP/);
  fs.writeFileSync(path.join(o, '.env.txt'), 'ANTHROPIC_API_KEY=sk-geheim'); fs.writeFileSync(path.join(o, '.env.beispiel'), 'x'); fs.writeFileSync(path.join(o, 'environment.md'), 'x');
  g = ki.envStand({}, d);
  assert.equal(g.zustand, 'fehlt'); assert.match(g.text, /Dort liegt aber «\.env\.txt»\. Die Datei muss genau \.env heissen/); assert.ok(!g.text.includes('beispiel') && !g.text.includes('environment') && !g.text.includes('sk-geheim'));
  fs.writeFileSync(d, '# ANTHROPIC_API_KEY=sk-geheim\nKODINI_KI_MODELL=claude-sonnet-5-5\n');
  g = ki.envStand({}, d); assert.equal(g.zustand, 'ohne'); assert.match(g.text, /keine Zeile, die mit ANTHROPIC_API_KEY= beginnt/);
  fs.writeFileSync(d, 'ANTHROPIC_API_KEY=\n');
  g = ki.envStand({}, d); assert.equal(g.zustand, 'leer'); assert.match(g.text, /steht kein Schlüssel/);
  fs.writeFileSync(d, 'ANTHROPIC_API_KEY=sk-geheim\n');
  assert.deepEqual(ki.envStand({}, d), { zustand: 'ok', text: '' });
  assert.deepEqual(ki.envStand({ ANTHROPIC_API_KEY: 'aus-umgebung' }, path.join(o, 'gibt-es-nicht')), { zustand: 'ok', text: '' });
  // Als UTF-16 gespeichert (PowerShell «>»): früher war dann keine Zeile lesbar
  fs.writeFileSync(d, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('ANTHROPIC_API_KEY=sk-sechzehn\r\n', 'utf16le')]));
  assert.equal(ki.einstellungen({}, d).key, 'sk-sechzehn'); assert.equal(ki.envStand({}, d).zustand, 'ok');
  fs.writeFileSync(d, Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from('ANTHROPIC_API_KEY=sk-gross\n', 'utf16le').swap16()]));
  assert.equal(ki.einstellungen({}, d).key, 'sk-gross');
  assert.match(lies('ki.cjs'), /\.\.\.\(key \? \{\} : \{ grund: envStand\(\)\.text \}\)/);
});
