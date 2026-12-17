'use strict';
// Etappe 14.2.1 · Rechengerät für Cycles. Eine von Claude entworfene Szene rechnete mit dem Prozessor
// (Werkseinstellung von Blender) und brauchte in Full HD Minuten je Bild statt Sekunden.
// Blender ist die Attrappe aus testhilfe/.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-blender1421-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
process.env.KODINI_BLENDER = path.join(__dirname, '..', 'testhilfe', 'attrappe-blender120.cjs');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const B = require('../blender120.js');
const M = require('../blender120.cjs');
const seite = require('../testhilfe/seite.cjs');
const lies = (n) => fs.readFileSync(path.join(__dirname, '..', n), 'utf8');
M.setzeVideos(path.join(TMP, 'Videos'));
fs.mkdirSync(path.join(TMP, 'Projekte'), { recursive: true });
const EINS = path.join(TMP, 'Projekte', 'Eins.blend'); fs.writeFileSync(EINS, 'BLENDER');
const E = (mehr = {}) => ({ szene: 'Scene', aufloesung: 'hd', start: 1, ende: 2, engine: 'cycles', bild: 1, halb: true, skripte: false, ...mehr });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function bis(wahr, text) { for (let i = 0; i < 800; i++) { if (wahr()) return; await warte(25); } throw Error(text + ' trat nicht ein'); }

test('14.2.1 Regeln: Rechengerät wird geprüft, alte Einstellungen ohne Angabe gelten weiter', () => {
  const roh = { blender: '4.5.0', dateiVersion: '4.5', szene: 'S', szenen: [
    { name: 'S', start: 1, ende: 10, schritt: 1, fps: 30, breite: 1920, hoehe: 1080, prozent: 100, engine: 'CYCLES', kamera: 'K', samples: 128, ton: false, geraet: 'CPU' },
    { name: 'G', start: 1, ende: 10, schritt: 1, fps: 30, breite: 1920, hoehe: 1080, prozent: 100, engine: 'CYCLES', kamera: 'K', samples: 48, ton: false, geraet: 'GPU' },
    { name: 'X', start: 1, ende: 10, schritt: 1, fps: 30, breite: 1920, hoehe: 1080, prozent: 100, engine: 'CYCLES', kamera: 'K', samples: 48, ton: false, geraet: 'import os' }] };
  const info = B.pruefeInfo(roh);
  assert.deepEqual(info.szenen.map((s) => s.geraet), ['cpu', 'gpu', null]);
  assert.deepEqual(Object.keys(B.GERAETE), ['datei', 'gpu', 'cpu']);
  assert.equal(B.vorgabe(info.szenen[0]).geraet, 'datei');
  const e = { szene: 'S', aufloesung: 'datei', start: 1, ende: 10, engine: 'cycles' };
  assert.equal(B.pruefe(e, info).geraet, 'datei', 'Aufträge aus der Zeit vor 14.2.1');
  assert.equal(B.pruefe({ ...e, geraet: 'gpu' }, info).geraet, 'gpu'); assert.equal(B.pruefe({ ...e, geraet: 'cpu' }, info).geraet, 'cpu');
  for (const g of ['GPU', '', null, 5, 'constructor']) assert.throws(() => B.pruefe({ ...e, geraet: g }, info), /Rechengerät unbekannt/, String(g));
  assert.deepEqual(B.rechnet({ geraet: 'gpu', art: 'OPTIX', mehr: 1 }), { geraet: 'gpu', art: 'OPTIX', ersatz: false });
  assert.deepEqual(B.rechnet({ geraet: 'gpu', art: '<b>' }), { geraet: 'gpu', art: null, ersatz: false });
  assert.deepEqual(B.rechnet({ geraet: 'cpu', ersatz: true }), { geraet: 'cpu', art: null, ersatz: true });
  for (const x of [null, 'gpu', {}, { geraet: 'tpu' }]) assert.equal(B.rechnet(x), null);
  assert.equal(B.rechnetText(B.rechnet({ geraet: 'gpu', art: 'OPTIX' })), 'Grafikkarte (OptiX)');
  assert.equal(B.rechnetText(B.rechnet({ geraet: 'gpu' })), 'Grafikkarte');
  assert.equal(B.rechnetText(B.rechnet({ geraet: 'cpu' })), 'Prozessor');
  assert.equal(B.rechnetText(B.rechnet({ geraet: 'cpu', ersatz: true })), 'Prozessor, weil Blender keine Grafikkarte für Cycles fand');
  assert.equal(B.rechnetText(null), '');
});

test('14.2.1 Weg zu Blender: Vorschau und Auftrag nennen das Rechengerät und zeigen, womit gerechnet wurde', async () => {
  await M.oeffne(EINS);
  const vorschau = async (e) => { await M.starteVorschau(EINS, e); await bis(() => !M.beschaeftigt(), 'Ende der Vorschau'); return M.zustand(); };
  assert.deepEqual((await vorschau(E({ geraet: 'gpu' }))).rechnet, { geraet: 'gpu', art: 'OPTIX', ersatz: false });
  assert.deepEqual((await vorschau(E())).rechnet, { geraet: 'cpu', art: null, ersatz: false }, 'die Datei der Attrappe rechnet mit dem Prozessor');
  assert.equal((await vorschau(E({ engine: 'eevee' }))).rechnet, null, 'Eevee meldet kein Rechengerät');
  process.env.KODINI_ATTRAPPE_OHNE_GPU = '1';
  try { assert.deepEqual((await vorschau(E({ geraet: 'gpu' }))).rechnet, { geraet: 'cpu', art: null, ersatz: true }); } finally { delete process.env.KODINI_ATTRAPPE_OHNE_GPU; }
  await assert.rejects(M.starteVorschau(EINS, E({ geraet: 'schnell' })), /Rechengerät unbekannt/);
  // Auftrag: merkt die Wahl, auch für das nächste Öffnen der Datei
  const { id } = await M.starteRender(EINS, E({ geraet: 'gpu' }), false, true);
  const a = M.auftraege().find((x) => x.id === id);
  assert.equal(a.geraet, 'gpu');
  assert.equal((await M.oeffne(EINS)).einst.geraet, 'gpu');
  assert.equal(JSON.parse(fs.readFileSync(path.join(TMP, 'daten', 'Blender', 'auftraege.json'), 'utf8')).auftraege.find((x) => x.id === id).geraet, 'gpu');
  M.verwerfe(id);
});

test('14.2.1 Hilfsskript und Seite: neue Szenen mit Grafikkarte, Auswahl in den Einstellungen', () => {
  const py = lies('blender120.py');
  const baue = py.slice(py.indexOf('def baue(auftrag):'));
  assert.match(baue, /s\.cycles\.device = "GPU"/, 'eine neu gebaute Szene verlangt die Grafikkarte');
  assert.equal(py.match(/rechengeraet\(s, auftrag\.get\("geraet"\)\)/g).length, 2, 'Vorschau und Bereich');
  assert.match(py, /"geraet": geraet_der_szene\(s\),/);
  assert.match(py, /melde\(\{"rechnet": \{"geraet": "cpu", "ersatz": True\}\}\)/, 'ohne Grafikkarte rechnet der Prozessor und das Skript sagt es');
  assert.doesNotMatch(py, /save_userpref|wm\.save_userpref/, 'die Einstellungen von Blender werden nie gespeichert');
  const html = lies('blender.html'), alles = seite('blender');
  assert.ok(html.includes('<select id=geraet>') && html.includes('id=geraetHinweis'));
  assert.match(alles, /geraet:\$\('geraet'\)\.value/); assert.match(alles, /function zeigeGeraet\(\)\{/);
  assert.match(alles, /B\.rechnetText\(v\.rechnet\)/); assert.match(alles, /B\.rechnetText\(a\.rechnet\)/);
  assert.doesNotMatch(alles, /ß/);
});

// Etappe 14.2.2 · Renderzeit: schnelle Einstellungen in neuen Szenen, Daten zwischen den Bildern behalten,
// und die Anzeige trennt Rechnen von Vorbereitung, damit sichtbar ist, wo die Zeit je Bild bleibt.
test('14.2.2 Renderzeit: Anteil des Rechnens je Bild, schnelle Einstellungen neuer Szenen', async () => {
  const LANGSAM = path.join(TMP, 'Projekte', 'Langsam.blend'); fs.writeFileSync(LANGSAM, 'LANGSAM');
  await M.oeffne(LANGSAM);
  const { id } = await M.starteRender(LANGSAM, E({ ende: 6 }), false, false);
  const einer = () => M.auftraege().find((x) => x.id === id);
  await bis(() => einer().rechnen != null || einer().zustand !== 'laeuft', 'Messung des Rechnens');
  const a = einer();
  assert.ok(a.rechnen > 0 && a.rechnen <= a.jeBild, JSON.stringify([a.rechnen, a.jeBild, a.zustand]));
  M.abbrechen(); await bis(() => !M.beschaeftigt(), 'Ende'); M.verwerfe(id);
  const py = lies('blender120.py');
  const folge = py.slice(py.indexOf('def folge('), py.indexOf('def schnell('));
  assert.ok(folge.indexOf('r.use_persistent_data = True') > 0 && folge.indexOf('r.use_persistent_data = True') < folge.indexOf('bpy.ops.render.render(animation=True'), 'vor dem Rendern des Bereichs');
  // 14.2.3 · Werte aus Kodinis Datei KodiniDock-1A-Gold; ab Werk entrauscht Blender auf dem Prozessor mit genauem Vorfilter.
  assert.match(py, /\("adaptive_threshold", 0\.018\)/); assert.match(py, /\("max_bounces", 3\)/); assert.match(py, /\("sample_clamp_indirect", 3\.0\)/);
  assert.match(py, /\("denoising_use_gpu", True\)/); assert.match(py, /\("denoising_prefilter", "FAST"\)/);
  assert.equal(py.match(/if auftrag\.get\("schnell"\):\n\s+schnell\(s\)\n/g).length, 2, 'Vorschau und Bereich');
  const cjs = lies('blender120.cjs');
  assert.match(cjs, /const eigeneSzene = \(datei\) => path\.dirname\(path\.resolve\(datei\)\) === path\.resolve\(path\.join\(daten\(\), 'Szenen'\)\);/);
  assert.equal(cjs.match(/schnell: eigeneSzene\(/g).length, 2);
  assert.equal(require('../blender141.js').SZENE_VORGABE.samples, 48);
  assert.match(require('../blender141.js').systemText(), /48 reichen fast immer/);
  assert.match(py.slice(py.indexOf('def baue(auftrag):')), /\n    schnell\(s\)\n/, 'neue Szenen bekommen die schnellen Einstellungen');
  assert.match(seite('blender'), /davon Rechnen /);
});

// Etappe 14.2.4 · Die Kamera folgte einem bewegten Ziel (Kolben): der Kolben stand im Video still, alles andere wanderte.
test('14.2.4 Blick: Kamera und Licht blicken auf den Ort des Ziels und folgen ihm nicht', () => {
  const py = lies('blender120.py');
  const fest = py.slice(py.indexOf('def blick_fest(s):'), py.indexOf('def a_kamera('));
  assert.match(fest, /if not any\(k\.data_path == "location" for k in kurven_von\(c\.target\)\):\n\s+continue/, 'nur Ziele mit animiertem Ort');
  assert.match(fest, /leer\.location = c\.target\.matrix_world\.translation\.copy\(\)/); assert.match(fest, /leer\.hide_render = True/); assert.match(fest, /c\.target = leer/);
  const baue = py.slice(py.indexOf('def baue(auftrag):'));
  assert.ok(baue.indexOf('blick_fest(s)') > baue.indexOf('wende_an(s, plan.get("bewegungen"), BEWEGT)') && baue.indexOf('blick_fest(s)') < baue.indexOf('save_as_mainfile'), 'nach den Bewegungen, vor dem Speichern');
  assert.equal(py.match(/if auftrag\.get\("schnell"\):\n\s+schnell\(s\)\n\s+blick_fest\(s\)/g).length, 2, 'auch für schon gebaute Szenen, bei Vorschau und Bereich');
  assert.match(require('../blender141.js').systemText(), /folgt ihm nicht/);
});
