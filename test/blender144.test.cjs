'use strict';
// Etappe 14.4 · Studio-Bausteine für Skripte: das Modul «kodini» (blender144.py).
// Fester Code des Studios, den geprüfte Skripte mit «import kodini» laden. Geprüft wird: Skripte sehen nur die Sammlung
// API (kein bpy, keine Module), das Modul selbst hält die Sicherheitsregeln ein, Regeln, Hilfe und Modul nennen
// dieselben Funktionen, und die Einbindung in Prüfung, Hilfsskript, Seite und Anleitung.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const B143 = require('../blender143.js');
const seite = require('../testhilfe/seite.cjs');
const stand = require('../testhilfe/stand.cjs');
const wurzel = path.join(__dirname, '..');
const lies = (n) => fs.readFileSync(path.join(wurzel, n), 'utf8');

test('14.4 Modul kodini: Regeln, Hilfe und Modul nennen dieselben Funktionen und Vorlagen', () => {
  const py = lies('blender144.py');
  const api = /API = SimpleNamespace\(([^)]+)\)/.exec(py)[1].match(/(\w+)=(\w+)/g).map((x) => x.split('='));
  for (const [aussen, innen] of api) { assert.equal(aussen, innen); assert.match(py, new RegExp('^def ' + innen + '\\(', 'm'), innen); }
  assert.deepEqual(api.map((x) => x[0]).sort(), B143.KODINI.map((k) => k[0]).sort());
  for (const [name, aufruf, zweck] of B143.KODINI) { assert.ok(aufruf.startsWith('kodini.' + name + '('), name); assert.ok(zweck.length > 10); }
  const vorlagen = py.slice(py.indexOf('VORLAGEN = {'), py.indexOf('# Lichtstimmungen')).match(/^ {4}"(\w+)":/gm).map((x) => x.trim().slice(1, -2));
  const hilfe = B143.KODINI.find((k) => k[0] === 'material')[2];
  for (const v of vorlagen) assert.ok(hilfe.includes(v), v);
  assert.equal(vorlagen.length, 14);
  for (const s of ['neutral', 'warm', 'kuehl', 'dramatisch']) { assert.ok(py.includes('"' + s + '": {"fuehrung"'), s); assert.ok(B143.KODINI.find((k) => k[0] === 'studiolicht')[2].includes(s), s); }
  const sys = B143.systemText();
  for (const [, aufruf] of B143.KODINI) assert.ok(sys.includes(aufruf), aufruf);
  assert.match(sys, /Verwende sie immer für Szene, Licht, Boden, Hintergrund, Materialien, Kanten und Kamera/);
});

test('14.4 Modul kodini: hält die Sicherheitsregeln selbst ein und zeigt Skripten nur die Sammlung API', () => {
  const py = lies('blender144.py');
  assert.deepEqual(py.match(/^(?:import|from) .+$/gm), ['import math', 'from types import SimpleNamespace', 'import bpy', 'from mathutils import Vector']);
  assert.doesNotMatch(py, /\bopen\(|\bexec\(|\beval\(|compile\(|__import__|subprocess|socket|urllib|winreg|\bos\.|\bsys\.|filepath|\.save|\.load\(|bpy\.ops\.|bpy\.app|bpy\.utils|preferences|\.texts|driver/, 'keine Dateien, kein Netz, keine Befehle, keine Einstellungen');
  // getattr nur mit festen Namen, nie mit Text aus dem Skript
  for (const m of py.matchAll(/getattr\(([^)]*)\)/g)) assert.match(m[1], /^\w+(?:\.\w+)*, "\w+", None$/, m[0]);
  // Die Prüfung kennt das Modul; ausgeführt wird mit der Sammlung, nicht mit dem Modul
  assert.ok(B143.MODULE.includes('kodini')); assert.ok(B143.ATTRIBUTE.includes('bpy'));
  assert.match(lies('blender120.py'), /blender143\.fuehre_aus\(quelle, ausgabe, \{"kodini": blender144\.API\}\)/);
  assert.match(lies('blender143.py'), /if name == "kodini":\n\s+if not zusatz or "kodini" not in zusatz:\n\s+raise ImportError/);
  for (const q of ['import kodini\nkodini.bpy.data', 'import kodini\nkodini.szene.__globals__', 'from kodini import bpy', 'import kodini as bpy']) assert.ok(B143.vorpruefung(q).length > 0, q);
  assert.deepEqual(B143.vorpruefung('import bpy, kodini\ns = kodini.szene(sekunden=4)\nkodini.material("gold", objekt=bpy.context.object)\nfrom kodini import kanten\n'), []);
});

test('14.4 Ausführen: das Skript bekommt die Sammlung des Studios, ohne sie gibt es kein kodini', (t) => {
  const python = ['python3', 'python'].find((p) => { try { return spawnSync(p, ['-c', 'import ast'], { timeout: 20000 }).status === 0; } catch { return false; } });
  if (!python) { t.skip('auf diesem Rechner ist kein Python ausserhalb von Blender installiert'); return; }
  const lauf = spawnSync(python, ['-B', '-c', [
    'import sys, json', 'from types import SimpleNamespace', 'sys.path.insert(0, sys.argv[1])', 'import blender143 as P', 'erg = {}', 'aus = []',
    'P.fuehre_aus("import kodini\\nfrom kodini import bild\\nprint(kodini.bild(2), bild(1))", aus, {"kodini": SimpleNamespace(bild=lambda s: s * 24 + 1)})', 'erg["aus"] = aus',
    'for name, q, z in (("ohne", "import kodini", None), ("bpy", "import kodini\\nkodini.bpy", {"kodini": SimpleNamespace(bpy=1)}), ("innen", "import kodini\\nkodini.bild.__globals__", {"kodini": SimpleNamespace(bild=len)})):',
    '    try:', '        P.fuehre_aus(q, None, z)', '        erg[name] = "lief"', '    except P.SkriptFehler as e:', '        erg[name] = str(e)',
    'erg["pruefung"] = [len(P.pruefe(q)) for q in ("import kodini", "import kodini as bpy", "from kodini import bpy", "import kodini\\nx = kodini.bpy")]',
    'print(json.dumps(erg))',
  ].join('\n'), wurzel], { encoding: 'utf8', timeout: 20000 });
  assert.equal(lauf.status, 0, lauf.stderr);
  const erg = JSON.parse(lauf.stdout);
  assert.deepEqual(erg.aus, ['49 25']);
  assert.match(erg.ohne, /Die Studio-Bausteine «kodini» gibt es nur in Blender/);
  assert.match(erg.bpy, /verstösst gegen die Sicherheitsregeln.*«\.bpy» ist gesperrt/); assert.match(erg.innen, /verstösst gegen die Sicherheitsregeln/);
  assert.deepEqual(erg.pruefung.map((n) => n > 0), [false, true, true, true]);
});

test('14.4 Einbindung: Hilfe im Feld «Python-Szene mit Claude», Version, Anleitung', () => {
  const html = lies('blender.html'), js = lies('Skripte/blender-python.js');
  assert.match(html, /<details><summary class=cat>Studio-Bausteine \(import kodini\)<\/summary>.*<dl id=pyHilfe144 class=k144><\/dl><\/details>/);
  assert.match(js, /\$\('pyHilfe144'\)\.replaceChildren\(\.\.\.B143\.KODINI\.flatMap\(k=>\[el\('dt',k\[1\]\),el\('dd',k\[2\]\)\]\)\)/);
  assert.match(lies('Ressourcen/blender.css'), /dl\.k144\{/);
  assert.doesNotMatch(seite('blender'), /innerHTML\s*=/);
  assert.equal(require('../package.json').version, stand.VERSION); assert.equal(stand.VERSION, '14.4.0');
  assert.match(lies('studio.html'), stand.ANZEIGE); assert.match(lies('Anleitung.txt'), stand.ANLEITUNG);
  const anl = lies('Anleitung.txt'), neu = anl.slice(0, anl.indexOf('====='));
  for (const w of ['ETAPPE 14.4', 'import kodini', 'kodini.studiolicht', 'kodini.material', 'Rundhorizont', 'Sicherheitsregeln']) assert.ok(neu.includes(w), w);
  assert.doesNotMatch(neu + lies('blender144.py').replace(/Führung/g, ''), /ß/, 'Schweizer Schreibweise');
  assert.ok(lies('README.md').includes('## Studio-Bausteine für Skripte (14.4)'));
});
