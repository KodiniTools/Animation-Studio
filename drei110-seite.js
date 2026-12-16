// Etappe 11.0 · 3D-Ebene: Zeichner. Baut aus den Daten einer 3D-Ebene (drei110.js) eine Three.js-Szene und
// zeichnet sie für das Filmbild oder für die Arbeitsansicht. Die Datei wird vom Szeneneditor erst geladen,
// wenn eine 3D-Ebene vorhanden ist. Three.js kommt über die Import Map in szene.html vom Studio-Server
// (drei110.cjs), also aus der vorhandenen Remotion-Installation.
// Es gibt keine laufende Uhr: Jedes Bild entsteht allein aus den Daten, deshalb ist es wiederholbar.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const GRAD = Math.PI / 180;
const FORMEN = {
  wuerfel: () => new THREE.BoxGeometry(1, 1, 1),
  kugel: () => new THREE.SphereGeometry(0.5, 48, 32),
  zylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 48),
  kegel: () => new THREE.ConeGeometry(0.5, 1, 48),
  ring: () => new THREE.TorusGeometry(0.4, 0.12, 24, 64),
  flaeche: () => new THREE.PlaneGeometry(1, 1),
};
const MODI = { verschieben: 'translate', drehen: 'rotate', skalieren: 'scale' };

/**
 * @param {object} D Regeln aus drei110.js (window.Drei110)
 * @returns Zeichner mit zeichne(), sichtAn(), sichtAus(), sichtNeu(), kameraAusSicht(), behalte()
 */
export function erstelle(D) {
  const B = 1920, H = 1080;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(B, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
  let verloren = false;
  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); verloren = true; });
  renderer.domElement.addEventListener('webglcontextrestored', () => { verloren = false; });

  // Etappe 11.1 · Umgebung für Spiegelungen: ein neutraler Raum mit hellen Flächen, einmal berechnet und von
  // allen 3D-Ebenen geteilt. Sie ist nicht sichtbar, nur Metall, Glas und Glanz spiegeln sie.
  let raum = null;
  function umgebung() {
    if (raum) return raum;
    const pm = new THREE.PMREMGenerator(renderer), quelle = new RoomEnvironment();
    raum = pm.fromScene(quelle, 0.04).texture;
    quelle.traverse?.((k) => { k.geometry?.dispose?.(); k.material?.dispose?.(); });
    pm.dispose();
    return raum;
  }
  /** Überträgt die Materialwerte eines Objekts auf sein Three.js-Material. */
  function faerbe(n, o, spiegel) {
    const m = D.material(o), mat = n.material;
    mat.color.set(m.farbe);
    mat.metalness = m.metall; mat.roughness = m.rauheit;
    mat.transmission = m.durchlass; mat.ior = m.brechung; mat.thickness = m.durchlass > 0 ? 0.6 : 0;
    mat.emissive.set(m.leuchtfarbe); mat.emissiveIntensity = m.leuchten;
    mat.opacity = m.deckkraft; mat.transparent = m.deckkraft < 1;
    mat.envMapIntensity = alteStaerke ? spiegel : 1;
    mat.needsUpdate = true;
  }
  // Vor Three.js 0.163 gibt es scene.environmentIntensity nicht; dann trägt das Material die Stärke.
  const alteStaerke = !('environmentIntensity' in new THREE.Scene());

  /** Zustand je 3D-Ebene, Schlüssel ist die Nummer der Ebene im Editor. */
  const welten = new Map();

  function welt(id) {
    let w = welten.get(id);
    if (w) return w;
    const szene = new THREE.Scene();
    const kamera = new THREE.PerspectiveCamera(35, B / H, 0.05, 5000);
    const grund = new THREE.HemisphereLight(0xffffff, 0x3a4150, 1);
    const lichter = new THREE.Group(), objekte = new THREE.Group();
    szene.add(grund, lichter, objekte);
    w = { szene, kamera, grund, lichter, objekte, netze: new Map(), stand: '' };
    welten.set(id, w);
    return w;
  }
  function leere(gruppe) {
    for (const k of [...gruppe.children]) { gruppe.remove(k); k.dispose?.(); }
  }
  function entsorge(netz) {
    netz.geometry.dispose(); netz.material.dispose();
  }
  /** Gleicht die Three.js-Szene mit den Daten ab. Unveränderte Daten kosten nichts. */
  function gleiche(id, d) {
    const w = welt(id), stand = JSON.stringify(d);
    if (w.stand === stand) return w;
    const spiegel = D.spiegelung(d);
    w.szene.environment = spiegel > 0 ? umgebung() : null;
    if (!alteStaerke) w.szene.environmentIntensity = spiegel;
    const da = new Set();
    for (const o of d.objekte) {
      da.add(o.id);
      let n = w.netze.get(o.id);
      if (n && n.userData.art !== o.art) { w.objekte.remove(n); entsorge(n); w.netze.delete(o.id); n = null; }
      if (!n) {
        n = new THREE.Mesh(FORMEN[o.art](), new THREE.MeshPhysicalMaterial({ side: o.art === 'flaeche' ? THREE.DoubleSide : THREE.FrontSide }));
        n.userData = { art: o.art, id: o.id };
        w.netze.set(o.id, n); w.objekte.add(n);
      }
      n.position.set(...o.lage);
      n.rotation.set(o.drehung[0] * GRAD, o.drehung[1] * GRAD, o.drehung[2] * GRAD, 'XYZ');
      n.scale.set(...o.groesse);
      faerbe(n, o, spiegel);
    }
    for (const [nr, n] of [...w.netze]) if (!da.has(nr)) { w.objekte.remove(n); entsorge(n); w.netze.delete(nr); }
    leere(w.lichter);
    for (const l of d.lichter) {
      const licht = new THREE.DirectionalLight(l.farbe, l.staerke);
      licht.position.set(...l.lage);
      w.lichter.add(licht);
    }
    w.grund.intensity = d.umgebung.staerke;
    w.kamera.fov = D.bildwinkel(d.kamera.brennweite);
    w.kamera.aspect = B / H;
    w.kamera.position.set(...d.kamera.lage);
    w.kamera.lookAt(...d.kamera.ziel);
    w.kamera.updateProjectionMatrix();
    w.kamera.updateMatrixWorld(true);
    w.stand = stand;
    return w;
  }

  /**
   * Zeichnet das Filmbild einer 3D-Ebene (1920 × 1080, durchsichtiger Grund) und gibt die Zeichenfläche zurück.
   * Das Ergebnis muss sofort übernommen werden; der nächste Aufruf überschreibt es.
   */
  function zeichne(id, d) {
    if (verloren) return null;
    const w = gleiche(id, d);
    const hilfen = sicht && sicht.id === id ? sicht.hilfen : null;
    if (hilfen) hilfen.visible = false;
    renderer.setClearColor(0x000000, 0);
    renderer.render(w.szene, w.kamera);
    if (hilfen) hilfen.visible = true;
    return renderer.domElement;
  }

  /** Entfernt die Welten gelöschter Ebenen. ids = Nummern der vorhandenen 3D-Ebenen. */
  function behalte(ids) {
    for (const [id, w] of [...welten]) {
      if (ids.includes(id)) continue;
      if (sicht && sicht.id === id) sichtAus();
      for (const n of w.netze.values()) entsorge(n);
      leere(w.lichter);
      welten.delete(id);
    }
  }

  // ───────────────────────── Arbeitsansicht ─────────────────────────
  // Frei drehbare Arbeitskamera mit Griffen zum Verschieben, Drehen und Skalieren. Sie ändert das Video nicht.
  let sicht = null;

  function male() {
    if (!sicht || verloren) return;
    sicht.faellig = false;
    const { w, ziel, kamera } = sicht;
    sicht.filmHilfe.update();
    renderer.setClearColor(0x10192b, 1);
    renderer.render(w.szene, kamera);
    const c = ziel.getContext('2d');
    c.clearRect(0, 0, ziel.width, ziel.height);
    c.drawImage(renderer.domElement, 0, 0, ziel.width, ziel.height);
  }
  function plane() {
    if (!sicht || sicht.faellig) return;
    sicht.faellig = true;
    requestAnimationFrame(male);
  }
  const zehntel = (n) => Math.round(n * 1000) / 1000;

  /**
   * Schaltet die Arbeitsansicht für eine 3D-Ebene ein.
   * @param {HTMLCanvasElement} ziel sichtbare 2D-Zeichenfläche über der Bühne
   * @param {number} id Nummer der Ebene
   * @param {object} d Daten der 3D-Ebene
   * @param {{wahl:number|null, modus:string, waehle:(nr:number|null)=>void, aendere:(nr:number, werte:{lage:number[],drehung:number[],groesse:number[]})=>void}} o
   */
  function sichtAn(ziel, id, d, o) {
    sichtAus();
    const w = gleiche(id, d);
    const kamera = new THREE.PerspectiveCamera(45, B / H, 0.05, 5000);
    const k = d.kamera;
    kamera.position.set(k.ziel[0] + (k.lage[0] - k.ziel[0]) * 1.6 + 2, k.ziel[1] + Math.abs(k.lage[1] - k.ziel[1]) * 1.6 + 2, k.ziel[2] + (k.lage[2] - k.ziel[2]) * 1.6 + 2);
    const bahn = new OrbitControls(kamera, ziel);
    bahn.target.set(...k.ziel); bahn.update();
    const griff = new TransformControls(kamera, ziel);
    const griffBild = typeof griff.getHelper === 'function' ? griff.getHelper() : griff;
    const hilfen = new THREE.Group();
    const raster = new THREE.GridHelper(20, 20, 0x5fa8c9, 0x2c3f5c);
    const achsen = new THREE.AxesHelper(1.5);
    const filmHilfe = new THREE.CameraHelper(w.kamera);
    hilfen.add(raster, achsen, filmHilfe, griffBild);
    w.szene.add(hilfen);
    sicht = { id, w, ziel, kamera, bahn, griff, hilfen, filmHilfe, o, faellig: false, unten: null, zieht: false };
    bahn.addEventListener('change', plane);
    griff.addEventListener('change', plane);
    griff.addEventListener('dragging-changed', (e) => {
      bahn.enabled = !e.value; sicht.zieht = e.value;
      if (e.value || !griff.object) return;
      const n = griff.object;
      sicht.o.aendere(n.userData.id, {
        lage: n.position.toArray().map(zehntel),
        drehung: [n.rotation.x, n.rotation.y, n.rotation.z].map((r) => Math.round(r / GRAD * 10) / 10),
        groesse: n.scale.toArray().map((g) => zehntel(Math.min(D.GRENZEN.groesse[1], Math.max(D.GRENZEN.groesse[0], Math.abs(g))))),
      });
    });
    // Klick ohne Ziehen wählt ein Objekt.
    const strahl = new THREE.Raycaster();
    sicht.runter = (e) => { sicht.unten = [e.clientX, e.clientY]; };
    sicht.hoch = (e) => {
      const u = sicht.unten; sicht.unten = null;
      if (!u || sicht.zieht || griff.axis || Math.hypot(e.clientX - u[0], e.clientY - u[1]) > 4) return;
      const r = ziel.getBoundingClientRect();
      strahl.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), kamera);
      const t = strahl.intersectObjects([...w.netze.values()], false)[0];
      sicht.o.waehle(t ? t.object.userData.id : null);
    };
    ziel.addEventListener('pointerdown', sicht.runter);
    ziel.addEventListener('pointerup', sicht.hoch);
    sichtNeu(d, o.wahl, o.modus);
  }
  /** Übernimmt geänderte Daten, Auswahl und Griffart in die Arbeitsansicht. */
  function sichtNeu(d, wahl, modus) {
    if (!sicht) return;
    gleiche(sicht.id, d);
    const n = wahl != null ? sicht.w.netze.get(wahl) : null;
    if (n) sicht.griff.attach(n); else sicht.griff.detach();
    sicht.griff.setMode(MODI[modus] || 'translate');
    plane();
  }
  function sichtAus() {
    if (!sicht) return;
    const s = sicht; sicht = null;
    s.ziel.removeEventListener('pointerdown', s.runter);
    s.ziel.removeEventListener('pointerup', s.hoch);
    s.griff.detach(); s.griff.dispose(); s.bahn.dispose();
    s.w.szene.remove(s.hilfen);
    s.hilfen.traverse((k) => { k.geometry?.dispose?.(); k.material?.dispose?.(); });
  }
  /** Standort und Blickziel der Arbeitskamera, um sie als Filmkamera zu übernehmen. */
  function kameraAusSicht() {
    if (!sicht) return null;
    return { lage: sicht.kamera.position.toArray().map(zehntel), ziel: sicht.bahn.target.toArray().map(zehntel) };
  }
  /** Für Prüfskripte: Bildpunkt eines Objekts in der Arbeitsansicht (Anteil 0 bis 1 der Fläche). */
  function ortInSicht(nr) {
    const n = sicht && sicht.w.netze.get(nr);
    if (!n) return null;
    const p = n.getWorldPosition(new THREE.Vector3()).project(sicht.kamera);
    return [(p.x + 1) / 2, (1 - p.y) / 2];
  }

  return { version: THREE.REVISION, zeichne, behalte, sichtAn, sichtNeu, sichtAus, kameraAusSicht, ortInSicht, aktiv: () => (sicht ? sicht.id : null), verloren: () => verloren };
}
