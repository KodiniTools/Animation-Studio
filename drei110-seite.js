// Etappe 11.0 bis 11.4 · 3D-Ebene: Zeichner. Baut aus den Daten einer 3D-Ebene (drei110.js) eine Three.js-Szene und
// zeichnet sie für das Filmbild oder für die Arbeitsansicht. Die Datei wird vom Szeneneditor erst geladen,
// wenn eine 3D-Ebene vorhanden ist. Three.js kommt über die Import Map in szene.html vom Studio-Server
// (drei110.cjs), also aus der vorhandenen Remotion-Installation.
// Es gibt keine laufende Uhr: Jedes Bild entsteht allein aus den Daten, deshalb ist es wiederholbar.
// Seit 11.2 kommen Modelle (GLB/GLTF), 3D-Text und extrudierte SVG-Logos dazu. Ihre Dateien liefert
// modell110.cjs aus StudioDaten; die Lader von Three.js werden erst geladen, wenn sie gebraucht werden.
// Seit 11.3 gibt es vier Lichtarten, Schatten und den Schattenfänger.
// Seit 11.4 bekommt der Zeichner den Stand der Ebene für einen Augenblick (Drei110.stand) und die Zeit seit
// Beginn der Ebene; daraus stellt er auch die Animation eines Modells ein. Es läuft weiterhin keine Uhr.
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
  faenger: () => new THREE.PlaneGeometry(1, 1),
};
// Punkt- und Spotlicht nehmen mit dem Abstand ab. Der Faktor macht Stärke 3 in etwa 3,5 Einheiten Abstand
// ungefähr so hell wie ein Richtungslicht der Stärke 3.
const NAH = 12;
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
  renderer.shadowMap.enabled = true; // ohne Licht mit Schatten ändert das kein Bild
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
  function faerbe(mat, o, spiegel) {
    const m = D.material(o);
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
    w = { szene, kamera, grund, lichter, objekte, netze: new Map(), nurSicht: new Set(), stand: '' };
    welten.set(id, w);
    return w;
  }
  function leere(gruppe) {
    for (const k of [...gruppe.children]) { gruppe.remove(k); k.dispose?.(); }
  }
  /** Gibt frei, was einem Objekt allein gehört. Geteilte Formen aus dem Vorrat bleiben. */
  function entsorge(netz) {
    netz.traverse((k) => { for (const w of welten.values()) w.nurSicht.delete(k); if (k.userData.eigenGeo) k.geometry.dispose(); if (k.userData.eigenMat) k.material.dispose(); });
    netz.userData.mat?.dispose();
  }

  // ───────────────────────── Etappe 11.2 · Modelle, 3D-Text, SVG-Logos ─────────────────────────
  // Der Vorrat hält jede geladene Form einmal: Schlüssel → { zustand: 'laedt'|'da'|'fehler', wert, fehler, hinweis, fertig }.
  // Objekte mit gleicher Datei teilen sich die Form. Solange etwas lädt, steht ein Drahtwürfel an seiner Stelle.
  const vorrat = new Map(), rohdaten = new Map();
  let beiNeu = null;
  const DATEI = '/modell110/datei/';
  async function hole(adresse, art) {
    const r = await fetch(adresse);
    if (!r.ok) { let t = ''; try { t = (await r.json()).error; } catch { /* kein JSON */ } throw Error(t || 'Die Datei konnte nicht geladen werden.'); }
    return art === 'bytes' ? r.arrayBuffer() : art === 'json' ? r.json() : r.text();
  }
  /** Lädt Rohdaten (SVG-Text, Umrisse) einmal, auch wenn Tiefe und Fase sich ändern. */
  function roh(key, lade) {
    if (!rohdaten.has(key)) { const v = lade(); rohdaten.set(key, v); v.catch(() => rohdaten.delete(key)); }
    return rohdaten.get(key);
  }
  let gltfLader = null;
  async function ladeModell(datei) {
    if (!gltfLader) {
      gltfLader = (async () => {
        const [g, dr, mo] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
        // Ein Modell darf nichts nachladen: nur eingebettete Daten. Alles andere wird durch eine leere Adresse ersetzt.
        const wache = new THREE.LoadingManager();
        wache.setURLModifier((u) => (/^(data:|blob:)/i.test(u) ? u : 'data:,'));
        const lader = new g.GLTFLoader(wache);
        lader.setDRACOLoader(new dr.DRACOLoader().setDecoderPath('/drei110/three/examples/jsm/libs/draco/gltf/'));
        lader.setMeshoptDecoder(mo.MeshoptDecoder);
        const { clone } = await import('three/addons/utils/SkeletonUtils.js');
        return { lader, clone };
      })();
      gltfLader.catch(() => { gltfLader = null; });
    }
    const { lader, clone } = await gltfLader;
    modellKopie = clone; // kopiert auch Modelle mit Skelett richtig
    const gltf = await lader.parseAsync(await hole(DATEI + datei, 'bytes'), '');
    const inhalt = gltf.scene || gltf.scenes?.[0];
    if (!inhalt) throw Error('Das Modell enthält keine Szene.');
    const fremd = [];
    let dreiecke = 0;
    inhalt.traverse((k) => {
      if (!k.name) k.name = k.uuid; // Animationen finden namenlose Knoten sonst in einer Kopie nicht wieder
      if (k.isLight || k.isCamera) fremd.push(k);
      if (k.isMesh && k.geometry) dreiecke += (k.geometry.index ? k.geometry.index.count : k.geometry.attributes.position?.count || 0) / 3;
    });
    for (const k of fremd) k.removeFromParent(); // Licht und Kamera kommen aus der 3D-Ebene, nicht aus dem Modell
    inhalt.updateMatrixWorld(true);
    const kasten = new THREE.Box3().setFromObject(inhalt);
    if (kasten.isEmpty()) throw Error('Das Modell enthält keine sichtbaren Flächen.');
    const mass = kasten.getSize(new THREE.Vector3()), mitte = kasten.getCenter(new THREE.Vector3());
    inhalt.position.sub(mitte);
    const huelle = new THREE.Group();
    huelle.add(inhalt);
    huelle.scale.setScalar(1 / Math.max(mass.x, mass.y, mass.z, 1e-9)); // grösste Kante = 1, Mitte im Nullpunkt
    return { wert: huelle, clips: (gltf.animations || []).slice(0, D.GRENZEN.clips), hinweis: dreiecke > 1500000 ? 'Das Modell hat ' + Math.round(dreiecke / 100000) / 10 + ' Mio. Dreiecke und rechnet langsam.' : '' };
  }
  const kanten = (tiefe, fase, groesse) => ({ depth: Math.max(tiefe, 0), bevelEnabled: fase > 0, bevelThickness: fase, bevelSize: fase / groesse, bevelOffset: -fase / groesse, bevelSegments: 3 });
  async function ladeText(o) {
    const u = await roh('u|' + o.schrift + '|' + o.text, () => hole('/modell110/umriss/' + o.schrift + '?text=' + encodeURIComponent(o.text), 'json'));
    const flach = o.tiefe === 0 && o.fase === 0;
    const form = (pfade) => {
      const weg = new THREE.ShapePath();
      for (const p of pfade) for (const b of p) {
        if (b[0] === 'M') weg.moveTo(b[1], b[2]); else if (b[0] === 'L') weg.lineTo(b[1], b[2]); else weg.quadraticCurveTo(b[1], b[2], b[3], b[4]);
      }
      const formen = weg.toShapes(false);
      if (!formen.length) return null;
      const geo = flach ? new THREE.ShapeGeometry(formen, 8) : new THREE.ExtrudeGeometry(formen, { ...kanten(o.tiefe, o.fase, 1), curveSegments: 8 });
      geo.translate(0, 0, -o.tiefe / 2);
      return geo;
    };
    const hinweis = u.fehlend.length ? 'Diese Zeichen fehlen in der Schrift: ' + u.fehlend.slice(0, 12).join(' ') : '';
    if (D.buchstabenAn(o) && Array.isArray(u.zeichen)) {
      // Etappe 11.4.2 · Ein Netz je Buchstabe. Jedes dreht und wächst um seine eigene Mitte; zusammen ergeben sie dasselbe Bild wie das eine Netz.
      const gruppe = new THREE.Group();
      gruppe.userData.anzahl = u.anzahl;
      for (const [nr, ab, zahl] of u.zeichen) {
        const geo = form(u.pfade.slice(ab, ab + zahl));
        if (!geo) continue;
        geo.computeBoundingBox();
        const mitte = geo.boundingBox.getCenter(new THREE.Vector3());
        mitte.z = 0;
        geo.translate(-mitte.x, -mitte.y, 0);
        const netz = new THREE.Mesh(geo);
        netz.position.copy(mitte);
        netz.userData = { nr, ruhe: [mitte.x, mitte.y, 0] };
        gruppe.add(netz);
      }
      if (!gruppe.children.length) throw Error('Der Text ergibt keine Fläche.');
      return { wert: gruppe, hinweis };
    }
    const geo = form(u.pfade);
    if (!geo) throw Error('Der Text ergibt keine Fläche.');
    return { wert: geo, hinweis };
  }
  async function ladeLogo(o) {
    const daten = await roh('s|' + o.datei, async () => {
      const { SVGLoader } = await import('three/addons/loaders/SVGLoader.js');
      const teile = [];
      for (const p of new SVGLoader().parse(await hole(DATEI + o.datei, 'text')).paths) {
        const stil = p.userData?.style || {};
        if (!stil.fill || stil.fill === 'none') continue; // nur gefüllte Flächen
        const formen = SVGLoader.createShapes(p);
        if (formen.length) teile.push({ formen, farbe: '#' + p.color.getHexString(), deckkraft: stil.fillOpacity ?? 1 });
        if (teile.length > 1500) throw Error('Das SVG hat mehr als 1500 Flächen. Bitte vereinfachen.');
      }
      if (!teile.length) throw Error('Das SVG enthält keine gefüllten Flächen. Konturen bitte vor dem Export in Flächen umwandeln.');
      const kasten = new THREE.Box2();
      for (const t of teile) for (const f of t.formen) for (const punkt of f.getPoints(6)) kasten.expandByPoint(punkt);
      const mass = kasten.getSize(new THREE.Vector2());
      return { teile, mitte: kasten.getCenter(new THREE.Vector2()), mass: 1 / Math.max(mass.x, mass.y, 1e-9) };
    });
    const gruppe = new THREE.Group(), flach = o.tiefe === 0 && o.fase === 0;
    daten.teile.forEach((t, i) => {
      const geo = flach ? new THREE.ShapeGeometry(t.formen, 10) : new THREE.ExtrudeGeometry(t.formen, { ...kanten(o.tiefe, o.fase, daten.mass), curveSegments: 10 });
      geo.translate(-daten.mitte.x, -daten.mitte.y, -o.tiefe / 2);
      const netz = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide }));
      netz.userData = { farbe: t.farbe, deckkraft: t.deckkraft };
      netz.position.z = i * 0.0006; // spätere Flächen liegen eine Spur weiter vorn, damit sie nicht flimmern
      gruppe.add(netz);
    });
    gruppe.scale.set(daten.mass, -daten.mass, 1); // grösste Kante = 1; SVG zählt y nach unten
    return { wert: gruppe, hinweis: '' };
  }
  const schluessel = (o) => (o.art === 'modell' ? 'm|' + o.datei : o.art === 'text' ? (D.buchstabenAn(o) ? 'b|' : 't|') + o.schrift + '|' + o.tiefe + '|' + o.fase + '|' + o.text : 's|' + o.datei + '|' + o.tiefe + '|' + o.fase);
  /** Eintrag im Vorrat für ein Objekt; beginnt beim ersten Aufruf zu laden. */
  function eintrag(o) {
    const key = schluessel(o);
    let e = vorrat.get(key);
    if (e) return e;
    e = { zustand: 'laedt', wert: null, clips: [], fehler: '', hinweis: '', fertig: null };
    e.fertig = (o.art === 'modell' ? ladeModell(o.datei) : o.art === 'text' ? ladeText(o) : ladeLogo(o)).then(
      (r) => { e.zustand = 'da'; e.wert = r.wert; e.clips = r.clips || []; e.hinweis = r.hinweis; },
      (x) => { e.zustand = 'fehler'; e.fehler = (x && x.message) || 'Die Datei konnte nicht gelesen werden.'; },
    ).then(() => { for (const w of welten.values()) w.stand = ''; plane(); beiNeu?.(); });
    vorrat.set(key, e);
    return e;
  }
  function platzhalter(farbe) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: farbe, wireframe: true }));
    k.userData = { eigenGeo: true, eigenMat: true, platzhalter: true };
    return k;
  }
  /** Füllt den Knoten eines Datei-Objekts mit der geladenen Form oder mit dem Platzhalter. */
  function fuelle(n, o) {
    const key = schluessel(o);
    if (n.userData.key !== key) { n.userData.key = key; n.userData.voll = null; }
    const e = eintrag(o);
    if (n.userData.voll === e.zustand) return;
    for (const k of [...n.children]) { n.remove(k); entsorge(k); }
    n.userData.mat?.dispose(); n.userData.mat = null;
    n.userData.mixer = null; n.userData.clip = null;
    n.userData.voll = e.zustand;
    if (e.zustand !== 'da') { n.add(platzhalter(e.zustand === 'fehler' ? 0xff5566 : 0x7f8aa3)); return; }
    if (o.art === 'text' && e.wert.isGroup) {
      n.userData.anzahl = e.wert.userData.anzahl;
      for (const vorlage of e.wert.children) {
        const netz = new THREE.Mesh(vorlage.geometry, new THREE.MeshPhysicalMaterial({ side: o.tiefe === 0 && o.fase === 0 ? THREE.DoubleSide : THREE.FrontSide }));
        netz.position.copy(vorlage.position);
        netz.userData = { eigenMat: true, nr: vorlage.userData.nr, ruhe: vorlage.userData.ruhe };
        n.add(netz);
      }
    } else if (o.art === 'text') {
      const netz = new THREE.Mesh(e.wert, new THREE.MeshPhysicalMaterial({ side: o.tiefe === 0 && o.fase === 0 ? THREE.DoubleSide : THREE.FrontSide }));
      netz.userData = { eigenMat: true };
      n.add(netz);
    } else if (o.art === 'svg') {
      const kopie = e.wert.clone(true);
      kopie.traverse((k) => { if (k.isMesh) { k.material = k.material.clone(); k.userData.eigenMat = true; } });
      n.add(kopie);
    } else {
      const kopie = modellKopie(e.wert);
      kopie.traverse((k) => { if (k.isMesh) k.userData.eigen = k.material; });
      n.add(kopie);
    }
  }
  let modellKopie = (quelle) => quelle.clone(true);
  /** Etappe 11.4 · Stellt die Animation eines Modells auf einen Augenblick. zeit = Sekunden seit Beginn der Ebene. */
  function bewege(n, o, zeit) {
    if (n.userData.voll !== 'da') return;
    const clip = o.clip !== undefined ? eintrag(o).clips[o.clip] : null;
    if (!clip) { if (n.userData.mixer) { n.userData.mixer.stopAllAction(); n.userData.mixer = null; n.userData.clip = null; } return; }
    if (!n.userData.mixer) n.userData.mixer = new THREE.AnimationMixer(n.children[0]);
    const m = n.userData.mixer, key = o.clip + '|' + (o.schleife === false);
    if (n.userData.clip !== key) {
      m.stopAllAction();
      const a = m.clipAction(clip);
      a.setLoop(o.schleife === false ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      a.clampWhenFinished = true;
      a.play();
      n.userData.clip = key;
    }
    m.setTime(Math.max(0, zeit) * (o.tempo ?? 1));
  }
  /** Animationen eines Modells: Name und Dauer in Sekunden. Leer, solange es lädt oder wenn es keine hat. */
  function clips(o) {
    if (o.art !== 'modell') return [];
    return eintrag(o).clips.map((c, i) => ({ name: c.name || 'Animation ' + (i + 1), dauer: Math.round(c.duration * 100) / 100 }));
  }
  /** Überträgt das Material auf ein Datei-Objekt. «Wie in der Datei» lässt Modellen ihr Material und Logos ihre Farben. */
  /** Etappe 11.4.2 · Stellt die Buchstaben eines 3D-Textes für die Zeit (Sekunden seit Beginn der Ebene). Nach faerbeDatei aufrufen. */
  function buchstabiere(n, o, zeit, ruhe, laenge) {
    if (n.userData.voll !== 'da' || !D.buchstabenAn(o) || n.userData.anzahl === undefined) return;
    // ruhe: der Editor steht still (keine Vorschau, keine Zeitmarke gesetzt) und zeigt den fertigen Text.
    const st = ruhe ? [] : D.buchstabenBei(o, zeit, n.userData.anzahl, laenge), fertig = { a: 1, dx: 0, dy: 0, dz: 0, s: 1, rx: 0, ry: 0, rz: 0 };
    for (const k of n.children) {
      const s = ruhe ? fertig : st[k.userData.nr], r = k.userData.ruhe;
      if (!s || !r) continue;
      k.visible = s.a > 0.002 && s.s > 0.002;
      k.position.set(r[0] + s.dx, r[1] + s.dy, r[2] + s.dz);
      k.rotation.set(s.rx, s.ry, s.rz);
      k.scale.setScalar(Math.max(s.s, 0.002));
      if (s.a < 1) { k.material.opacity *= s.a; k.material.transparent = true; }
    }
  }
  function faerbeDatei(n, o, spiegel) {
    if (n.userData.voll !== 'da') return;
    const wieDatei = D.material(o).aus === 'datei';
    if (o.art === 'modell') {
      if (!wieDatei && !n.userData.mat) n.userData.mat = new THREE.MeshPhysicalMaterial();
      if (!wieDatei) faerbe(n.userData.mat, o, spiegel);
      n.traverse((k) => { if (k.isMesh && k.userData.eigen) k.material = wieDatei ? k.userData.eigen : n.userData.mat; });
      return;
    }
    n.traverse((k) => {
      if (!k.isMesh) return;
      faerbe(k.material, o, spiegel);
      if (o.art !== 'svg') return;
      if (wieDatei) { k.material.color.set(k.userData.farbe); if (!o.material.leuchtfarbe) k.material.emissive.set(k.userData.farbe); }
      const deck = D.material(o).deckkraft * (k.userData.deckkraft ?? 1);
      k.material.opacity = deck; k.material.transparent = deck < 1;
    });
  }
  /** Was an einer 3D-Ebene noch lädt, fehlt oder auffällt. Für Hinweise im Editor. */
  function zustand(d) {
    const aus = { laedt: 0, fehler: [], hinweise: [] };
    for (const o of d.objekte) {
      if (!D.ARTEN[o.art].felder) continue;
      const e = eintrag(o);
      if (e.zustand === 'laedt') aus.laedt++;
      else if (e.zustand === 'fehler') aus.fehler.push(o.name + ': ' + e.fehler);
      else if (e.hinweis) aus.hinweise.push(o.name + ': ' + e.hinweis);
    }
    return aus;
  }
  /** Wartet, bis alle Dateien einer 3D-Ebene geladen sind. Wirft, wenn eine fehlt oder nicht lesbar ist. Vor jedem Export. */
  async function bereit(id, d) {
    const offen = d.objekte.filter((o) => D.ARTEN[o.art].felder).map((o) => eintrag(o));
    await Promise.all(offen.map((e) => e.fertig));
    const z = zustand(d);
    if (z.fehler.length) throw Error(z.fehler[0]);
    gleiche(id, d);
  }
  /** Räumt den Vorrat auf: Formen, die keine 3D-Ebene mehr verwendet, werden ab 40 Einträgen freigegeben. */
  function raeume() {
    if (vorrat.size <= 40) return;
    const gebraucht = new Set();
    for (const w of welten.values()) for (const n of w.netze.values()) if (n.userData.key) gebraucht.add(n.userData.key);
    for (const [key, e] of [...vorrat]) {
      if (vorrat.size <= 40) break;
      if (gebraucht.has(key) || e.zustand === 'laedt') continue;
      vorrat.delete(key);
      if (e.wert?.isBufferGeometry) e.wert.dispose();
      else e.wert?.traverse?.((k) => { k.geometry?.dispose?.(); for (const m of [].concat(k.material || [])) { for (const t of Object.values(m)) if (t?.isTexture) t.dispose(); m.dispose?.(); } });
    }
  }
  // ───────────────────────── Etappe 11.3 · Licht und Schatten ─────────────────────────
  /** Der Schattenfänger: eine Fläche, die selbst unsichtbar ist und nur den Schatten zeigt. Ihr Rand ist nur in der Arbeitsansicht zu sehen. */
  function faenger(w) {
    const n = new THREE.Mesh(FORMEN.faenger(), new THREE.ShadowMaterial({ transparent: true }));
    const rand = new THREE.LineSegments(new THREE.EdgesGeometry(n.geometry), new THREE.LineBasicMaterial({ color: 0x5fa8c9 }));
    rand.userData = { eigenGeo: true, eigenMat: true };
    rand.raycast = () => {};
    rand.visible = false;
    n.add(rand); w.nurSicht.add(rand);
    return n;
  }
  /** Kugel um alles, was Schatten wirft. Danach richten sich die Schattenbilder der Lichter. */
  function huelle(w, werfer) {
    const kasten = new THREE.Box3();
    w.objekte.updateMatrixWorld(true);
    for (const n of werfer) kasten.expandByObject(n);
    if (kasten.isEmpty()) return new THREE.Sphere(new THREE.Vector3(), 5);
    const kugel = kasten.getBoundingSphere(new THREE.Sphere());
    kugel.radius = Math.max(kugel.radius, 0.5);
    return kugel;
  }
  /**
   * Richtet die Lichter einer 3D-Ebene ein. Neu gebaut wird nur, wenn sich Zahl, Art oder «Wirft Schatten» ändern;
   * sonst bekommen die vorhandenen Lichter neue Werte. So entstehen bei bewegtem Licht keine neuen Schattenbilder je Bild.
   */
  function beleuchte(w, d, werfer) {
    const sig = d.lichter.map((l) => l.art + (l.schatten ? 1 : 0)).join();
    if (w.lichtSig !== sig) {
      leere(w.lichter);
      w.lampen = d.lichter.map((l) => {
        const licht = l.art === 'grund' ? new THREE.AmbientLight() : l.art === 'richtung' ? new THREE.DirectionalLight() : l.art === 'spot' ? new THREE.SpotLight() : new THREE.PointLight();
        if (l.schatten) { licht.castShadow = true; const kante = l.art === 'punkt' ? 1024 : 2048; licht.shadow.mapSize.set(kante, kante); licht.shadow.bias = -0.0004; licht.shadow.normalBias = 0.02; }
        w.lichter.add(licht);
        if (licht.target) w.lichter.add(licht.target);
        return licht;
      });
      w.lichtSig = sig;
    }
    const sch = D.schatten(d);
    let kugel = null;
    d.lichter.forEach((roh, nr) => {
      const l = D.licht(roh), licht = w.lampen[nr];
      licht.color.set(l.farbe);
      if (l.art === 'grund') { licht.intensity = l.staerke; return; }
      if (l.schatten) {
        kugel = kugel || huelle(w, werfer);
        licht.shadow.radius = sch.weich;
        if ('intensity' in licht.shadow) licht.shadow.intensity = sch.staerke; // ältere Three.js-Versionen kennen den Wert nicht
      }
      const ort = new THREE.Vector3(...l.lage);
      licht.position.copy(ort);
      if (licht.target) licht.target.position.set(...l.ziel);
      if (l.art === 'richtung') {
        licht.intensity = l.staerke;
        if (l.schatten) {
          // Ein Richtungslicht hat keinen Ort, nur eine Richtung. Für den Schatten rückt es so weit zurück,
          // dass sein Schattenbild alle werfenden Objekte und ihre Umgebung fasst.
          const richtung = ort.clone().sub(licht.target.position).normalize(), r = kugel.radius, ab = r * 3 + 10, halb = r * 3 + 2;
          licht.position.copy(kugel.center).addScaledVector(richtung, ab);
          licht.target.position.copy(kugel.center);
          Object.assign(licht.shadow.camera, { left: -halb, right: halb, top: halb, bottom: -halb, near: 0.1, far: ab + r * 6 + 20 });
          licht.shadow.camera.updateProjectionMatrix();
        }
        return;
      }
      licht.intensity = l.staerke * NAH; licht.distance = l.reichweite; licht.decay = 2;
      if (l.art === 'spot') { licht.angle = l.winkel * GRAD; licht.penumbra = l.rand; }
      if (l.schatten) {
        licht.shadow.camera.near = 0.1;
        licht.shadow.camera.far = l.reichweite || ort.distanceTo(kugel.center) + kugel.radius * 6 + 20;
        licht.shadow.camera.updateProjectionMatrix();
      }
    });
  }

  /** Gleicht die Three.js-Szene mit den Daten ab. Unveränderte Daten kosten nichts. */
  function gleiche(id, d, zeit = 0, ruhe = false, laenge = undefined) {
    const w = welt(id), stand = JSON.stringify(d) + (d.objekte.some((o) => o.clip !== undefined) ? '|' + zeit : '') + (d.objekte.some((o) => D.buchstabenAn(o)) ? '|b' + (ruhe ? 'ruhe' : zeit + '/' + laenge) : '');
    if (w.stand === stand) return w;
    const spiegel = D.spiegelung(d);
    w.szene.environment = spiegel > 0 ? umgebung() : null;
    if (!alteStaerke) w.szene.environmentIntensity = spiegel;
    const da = new Set(), werfer = [];
    for (const o of d.objekte) {
      da.add(o.id);
      let n = w.netze.get(o.id);
      if (n && n.userData.art !== o.art) { w.objekte.remove(n); entsorge(n); w.netze.delete(o.id); n = null; }
      const ausDatei = !!D.ARTEN[o.art].felder;
      if (!n) {
        if (ausDatei) n = new THREE.Group();
        else if (o.art === 'faenger') n = faenger(w);
        else n = new THREE.Mesh(FORMEN[o.art](), new THREE.MeshPhysicalMaterial({ side: o.art === 'flaeche' ? THREE.DoubleSide : THREE.FrontSide }));
        n.userData = { art: o.art, id: o.id, eigenGeo: !ausDatei, eigenMat: !ausDatei };
        w.netze.set(o.id, n); w.objekte.add(n);
      }
      if (ausDatei) fuelle(n, o);
      if (o.art === 'modell') bewege(n, o, zeit);
      n.position.set(...o.lage);
      n.rotation.set(o.drehung[0] * GRAD, o.drehung[1] * GRAD, o.drehung[2] * GRAD, 'XYZ');
      n.scale.set(...o.groesse);
      if (ausDatei) { faerbeDatei(n, o, spiegel); if (o.art === 'text') buchstabiere(n, o, zeit, ruhe, laenge); }
      else if (o.art === 'faenger') { const m = D.material(o); n.material.color.set(m.farbe); n.material.opacity = m.deckkraft; }
      else faerbe(n.material, o, spiegel);
      // Etappe 11.3 · Schatten je Objekt. Der Schattenfänger empfängt nur, Platzhalter nehmen nicht teil.
      const art = o.art === 'faenger' ? 'faengt' : o.schatten || 'beide';
      const wirft = art === 'beide' || art === 'wirft', faengt = art === 'beide' || art === 'faengt';
      n.traverse((k) => { if (k.isMesh) { const echt = !k.userData.platzhalter; k.castShadow = wirft && echt; k.receiveShadow = faengt && echt; } });
      if (wirft) werfer.push(n);
    }
    for (const [nr, n] of [...w.netze]) if (!da.has(nr)) { w.objekte.remove(n); entsorge(n); w.netze.delete(nr); }
    beleuchte(w, d, werfer);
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
  function zeichne(id, d, zeit = 0, ruhe = false, laenge = undefined) {
    if (verloren) return null;
    const w = gleiche(id, d, zeit, ruhe, laenge);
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
      w.nurSicht.clear();
      for (const n of w.netze.values()) entsorge(n);
      leere(w.lichter); w.lichtSig = null;
      welten.delete(id);
    }
    raeume();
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
    for (const k of w.nurSicht) k.visible = true;
    linien();
    renderer.render(w.szene, kamera);
    for (const k of w.nurSicht) k.visible = false;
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
   * @param {{wahl:number|null, modus:string, waehle:(nr:number|null)=>void, aendere:(nr:number, werte:{lage:number[],drehung:number[],groesse:number[]})=>void, licht?:{nr:number,teil:string}|null, waehleLicht?:(nr:number, teil:string)=>void, aendereLicht?:(nr:number, teil:string, ort:number[])=>void}} o
   */
  function sichtAn(ziel, id, d, o) {
    sichtAus();
    const w = gleiche(id, d, o.zeit || 0, !!o.ruhe, o.laenge);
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
    const marken = new THREE.Group(), wege = new THREE.Group();
    hilfen.add(raster, achsen, filmHilfe, marken, wege, griffBild);
    w.szene.add(hilfen);
    sicht = { id, w, ziel, kamera, bahn, griff, hilfen, filmHilfe, marken, wege, o, faellig: false, unten: null, zieht: false };
    bahn.addEventListener('change', plane);
    griff.addEventListener('change', plane);
    griff.addEventListener('dragging-changed', (e) => {
      bahn.enabled = !e.value; sicht.zieht = e.value;
      if (e.value || !griff.object) return;
      const n = griff.object;
      if (n.userData.licht !== undefined) { sicht.o.aendereLicht?.(n.userData.licht, n.userData.teil, n.position.toArray().map(zehntel)); return; }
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
      const marke = strahl.intersectObjects(sicht.marken.children.filter((k) => k.isMesh), false)[0]?.object;
      if (marke) { sicht.o.waehleLicht?.(marke.userData.licht, marke.userData.teil); return; }
      let t = strahl.intersectObjects([...w.netze.values()], true)[0]?.object || null;
      while (t && t.parent !== w.objekte) t = t.parent; // Treffer in einem Modell gehört zum ganzen Objekt
      sicht.o.waehle(t ? t.userData.id : null);
    };
    ziel.addEventListener('pointerdown', sicht.runter);
    ziel.addEventListener('pointerup', sicht.hoch);
    sichtNeu(d, o.wahl, o.modus, o.licht || null, o.zeit || 0, o.wege || []);
  }
  /**
   * Übernimmt geänderte Daten, Auswahl und Griffart in die Arbeitsansicht.
   * @param {{nr:number, teil:'lage'|'ziel'}|null} [licht] Seit 11.3: Hält der Griff ein Licht (oder sein Ziel), steht es hier.
   * @param {number} [zeit] Seit 11.4: Sekunden seit Beginn der Ebene (für Modell-Animationen).
   * @param {{punkte:number[][], farbe?:string}[]} [wege] Seit 11.4: Bahnen, die als Linien erscheinen.
   */
  function sichtNeu(d, wahl, modus, licht, zeit = 0, wege = [], ruhe = false, laenge = undefined) {
    if (!sicht) return;
    gleiche(sicht.id, d, zeit, ruhe, laenge);
    markiere(d);
    // Etappe 11.4 · Wege: die Bahn der Kamera und des gewählten Objekts oder Lichts durch die Keyframes.
    for (const k of [...sicht.wege.children]) { sicht.wege.remove(k); k.geometry.dispose(); k.material.dispose(); }
    for (const weg of wege) {
      if (!weg.punkte || weg.punkte.length < 2) continue;
      const linie = new THREE.Line(new THREE.BufferGeometry().setFromPoints(weg.punkte.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: weg.farbe || '#ffd98a', depthTest: false, transparent: true, opacity: 0.85 }));
      linie.renderOrder = 4; linie.raycast = () => {};
      sicht.wege.add(linie);
    }
    const marke = licht ? sicht.marken.children.find((k) => k.isMesh && k.userData.licht === licht.nr && k.userData.teil === licht.teil) : null;
    const n = marke || (wahl != null ? sicht.w.netze.get(wahl) : null);
    if (n) sicht.griff.attach(n); else sicht.griff.detach();
    sicht.griff.setMode(marke ? 'translate' : MODI[modus] || 'translate');
    plane();
  }
  /** Etappe 11.3 · Marken für die Lichter: eine Kugel am Ort, ein Würfel am Ziel, dazwischen eine Linie. */
  function markiere(d) {
    const g = sicht.marken;
    for (const k of [...g.children]) { g.remove(k); k.geometry.dispose(); k.material.dispose(); }
    const marke = (geo, farbe, nr, teil, ort) => {
      const k = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: farbe, depthTest: false, transparent: true }));
      k.renderOrder = 5; k.position.set(...ort); k.userData = { licht: nr, teil };
      g.add(k);
      return k;
    };
    d.lichter.forEach((roh, nr) => {
      const l = D.licht(roh);
      if (!l.lage) return;
      const a = marke(new THREE.SphereGeometry(0.14, 16, 12), l.farbe, nr, 'lage', l.lage);
      if (!l.ziel) return;
      const b = marke(new THREE.BoxGeometry(0.14, 0.14, 0.14), l.farbe, nr, 'ziel', l.ziel);
      const linie = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a.position, b.position]), new THREE.LineBasicMaterial({ color: l.farbe, depthTest: false, transparent: true }));
      linie.renderOrder = 5; linie.userData = { von: a, bis: b };
      linie.raycast = () => {};
      g.add(linie);
    });
  }
  /** Zieht die Linien zwischen Licht und Ziel nach, auch während eine Marke gezogen wird. */
  function linien() {
    for (const k of sicht.marken.children) if (k.isLine && k.userData.von) { k.geometry.setFromPoints([k.userData.von.position, k.userData.bis.position]); }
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
    const n = sicht && (typeof nr === 'object' ? sicht.marken.children.find((k) => k.isMesh && k.userData.licht === nr.licht && k.userData.teil === (nr.teil || 'lage')) : sicht.w.netze.get(nr));
    if (!n) return null;
    const p = n.getWorldPosition(new THREE.Vector3()).project(sicht.kamera);
    return [(p.x + 1) / 2, (1 - p.y) / 2];
  }

  return { version: THREE.REVISION, zustand, clips, bereit, beiNeu: (fn) => { beiNeu = fn; }, zeichne, behalte, sichtAn, sichtNeu, sichtAus, kameraAusSicht, ortInSicht, aktiv: () => (sicht ? sicht.id : null), verloren: () => verloren };
}
