'use strict';
// Etappe 11.0 · 3D-Ebene: Der Studio-Server liefert Three.js aus der vorhandenen Remotion-Installation
// (../Remotion/node_modules/three) an den Szeneneditor aus. Es wird nichts kopiert und nichts installiert.
// Ausgeliefert wird nur eine feste Liste von Dateien. Fehlt die Installation oder ist sie zu alt, meldet
// /drei110/stand den Grund; alle anderen Funktionen des Studios laufen unverändert weiter.
// Zum Testen lässt sich der Ordner über die Umgebungsvariable KODINI_THREE oder über erstelle({wurzel}) wählen.
const fs = require('node:fs');
const path = require('node:path');
const D = require('./drei110.js');

/** Dateien von Three.js, die der Szeneneditor laden darf (relativ zum Paketordner). */
const FREI = [
  /^build\/three\.(module|core)(\.min)?\.js$/,
  /^examples\/jsm\/controls\/(TransformControls|OrbitControls)\.js$/,
  /^examples\/jsm\/environments\/RoomEnvironment\.js$/, // 11.1 · Umgebung für Spiegelungen
  // 11.2 · Modelle (GLB/GLTF, auch Draco und Meshopt) und SVG-Logos
  /^examples\/jsm\/loaders\/(GLTFLoader|DRACOLoader|SVGLoader)\.js$/,
  /^examples\/jsm\/utils\/(BufferGeometryUtils|SkeletonUtils)\.js$/,
  /^examples\/jsm\/libs\/meshopt_decoder\.module\.js$/,
  /^examples\/jsm\/libs\/draco\/gltf\/(draco_decoder\.js|draco_wasm_wrapper\.js|draco_decoder\.wasm)$/,
];
const standardWurzel = () => process.env.KODINI_THREE || path.join(__dirname, '..', 'Remotion', 'node_modules', 'three');

function erstelle({ wurzel } = {}) {
  const ordner = () => wurzel || standardWurzel();

  /** Zustand der Installation: vorhanden, Version, ausreichend, sonst Grund in Klartext. */
  function stand() {
    const o = ordner();
    let version = null;
    try { version = JSON.parse(fs.readFileSync(path.join(o, 'package.json'), 'utf8')).version; } catch { /* fehlt */ }
    if (typeof version !== 'string') return { da: false, version: null, genug: false, mindest: D.MINDEST, grund: 'Three.js wurde nicht gefunden. Erwartet wird die Installation im Ordner Remotion (Remotion\\node_modules\\three).' };
    if (!D.versionGenug(version)) return { da: true, version, genug: false, mindest: D.MINDEST, grund: 'Three.js ' + version + ' ist zu alt. Das 3D-Studio braucht mindestens ' + D.MINDEST + '.' };
    if (!fs.existsSync(path.join(o, 'build', 'three.module.js'))) return { da: true, version, genug: false, mindest: D.MINDEST, grund: 'Die Installation von Three.js ist unvollständig (build\\three.module.js fehlt).' };
    return { da: true, version, genug: true, mindest: D.MINDEST, grund: '' };
  }

  /** Liefert den Pfad einer freigegebenen Datei oder null. */
  function datei(rel) {
    if (typeof rel !== 'string' || !FREI.some((r) => r.test(rel))) return null;
    try {
      const basis = fs.realpathSync(ordner()), ziel = fs.realpathSync(path.join(basis, rel));
      if (!ziel.startsWith(basis + path.sep) || !fs.statSync(ziel).isFile()) return null;
      return ziel;
    } catch { return null; }
  }

  async function route(req, res, url) {
    const pfad = (url && url.pathname) || req.url.split('?')[0];
    if (pfad !== '/drei110/stand' && !pfad.startsWith('/drei110/three/')) return false;
    const json = (daten, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(daten)); return true;
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'Nur Lesen ist erlaubt.' }, 405);
    if (pfad === '/drei110/stand') return json(stand());
    const s = stand();
    if (!s.genug) return json({ error: s.grund }, 404);
    let rel;
    try { rel = decodeURIComponent(pfad.slice('/drei110/three/'.length)); } catch { rel = null; }
    const ziel = datei(rel);
    if (!ziel) return json({ error: 'Diese Datei ist nicht freigegeben.' }, 404);
    res.writeHead(200, { 'Content-Type': ziel.endsWith('.wasm') ? 'application/wasm' : 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(ziel));
    return true;
  }
  return { stand, datei, route };
}

const standard = erstelle();
module.exports = (req, res, url) => standard.route(req, res, url);
module.exports.erstelle = erstelle;
module.exports.stand = () => standard.stand();
module.exports.FREI = FREI;
