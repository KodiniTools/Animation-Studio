// Etappe 11.0 bis 11.4 · 3D-Ebene: Regeln für die Daten einer 3D-Ebene (Objekte, Materialien, Licht, Kamera,
// seit 11.2 auch Modelle, 3D-Text und extrudierte SVG-Logos).
// Die Datei läuft in Node und in der Seite und kennt Three.js nicht. Sie prüft die Daten, setzt die
// Grenzen durch und liefert bei jeder Änderung eine neue, geprüfte Kopie. Gezeichnet wird in
// drei110-seite.js; ausgeliefert wird Three.js von drei110.cjs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Drei110 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class DreiFehler extends Error {}
  const fehler = (text) => { throw new DreiFehler(text); };

  /** Älteste Version von Three.js, mit der das 3D-Studio arbeitet. */
  const MINDEST = '0.160.0';
  const GRENZEN = {
    ebenen: 2, objekte: 60, lichter: 8, name: 60,
    lage: 1000, groesse: [0.01, 1000], brennweite: [10, 200], staerke: [0, 20], umgebung: [0, 5], spiegelung: [0, 5],
    tiefe: [0, 5], fase: [0, 0.2], quelle: 120, zeichen: 200, zeilen: 4,
    // Etappe 11.3 · Licht und Schatten
    schattenlichter: 2, winkel: [1, 89], rand: [0, 1], reichweite: [0, 1000], weich: [0, 10], schattenstaerke: [0, 1],
    // Etappe 11.4 · Keyframes und Modell-Animationen
    keys: 40, tempo: [0.1, 5], clips: 64,
  };
  // Etappe 11.1 · Materialien. Jeder Wert ist freiwillig; fehlt er, gilt die Vorgabe aus MATERIAL
  // (so sehen Szenen aus 11.0 unverändert aus). Bereiche als [von, bis].
  const MATERIAL = { metall: 0.1, rauheit: 0.45, durchlass: 0, brechung: 1.5, leuchten: 0, deckkraft: 1 };
  const MATERIAL_BEREICH = { metall: [0, 1], rauheit: [0, 1], durchlass: [0, 1], brechung: [1, 2.33], leuchten: [0, 10], deckkraft: [0, 1] };
  /** Fertige Materialien. Mit `farbe` setzt die Vorgabe auch die Farbe, sonst bleibt die Farbe des Objekts. */
  const VORGABEN = {
    gold: { label: 'Gold', farbe: '#ffc94d', metall: 1, rauheit: 0.22 },
    chrom: { label: 'Chrom', farbe: '#ffffff', metall: 1, rauheit: 0.05 },
    metall: { label: 'Metall gebürstet', farbe: '#b8bcc4', metall: 1, rauheit: 0.45 },
    glas: { label: 'Glas', farbe: '#ffffff', metall: 0, rauheit: 0.05, durchlass: 1, brechung: 1.5 },
    matt: { label: 'Kunststoff matt', metall: 0, rauheit: 0.9 },
    glanz: { label: 'Kunststoff glänzend', metall: 0, rauheit: 0.15 },
    leuchtend: { label: 'Leuchtend', metall: 0, rauheit: 0.5, leuchten: 2 },
  };
  const ARTEN = {
    wuerfel: { label: 'Würfel' }, kugel: { label: 'Kugel' }, zylinder: { label: 'Zylinder' },
    kegel: { label: 'Kegel' }, ring: { label: 'Ring' }, flaeche: { label: 'Fläche' },
    // Etappe 11.2 · Objekte aus Dateien. `felder` nennt, was sie zusätzlich tragen.
    modell: { label: 'Modell', felder: ['datei', 'quelle'], endung: /\.(glb|gltf)$/ },
    text: { label: 'Text', felder: ['text', 'schrift', 'quelle', 'tiefe', 'fase'], endung: /\.ttf$/ },
    svg: { label: 'Logo', felder: ['datei', 'quelle', 'tiefe', 'fase'], endung: /\.svg$/ },
  };
  // Etappe 11.3 · Schattenfänger: unsichtbare Fläche, die nur den Schatten zeigt (auch über 2D-Ebenen dahinter).
  ARTEN.faenger = { label: 'Schattenfänger', fest: true };
  /** Grundkörper: Objektarten ohne Datei, zwischen denen die Form gewechselt werden kann. */
  const GRUNDFORMEN = Object.keys(ARTEN).filter((a) => !ARTEN[a].felder && !ARTEN[a].fest);
  /** Schatten je Objekt: fehlt das Feld, wirft und empfängt das Objekt Schatten. */
  const SCHATTEN = { beide: 'wirft und empfängt', wirft: 'wirft nur', faengt: 'empfängt nur', aus: 'kein Schatten' };
  const DATEI = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(glb|gltf|svg|ttf)$/;
  const textGueltig = (t) => typeof t === 'string' && t.trim().length > 0 && [...t].length <= GRENZEN.zeichen && t.split('\n').length <= GRENZEN.zeilen && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(t);
  // Etappe 11.3 · Lichtarten. `felder` nennt, was die Art ausser Farbe und Stärke trägt; `vorgabe` ergänzt fehlende Werte,
  // damit Lichter aus 11.0 (nur Farbe, Stärke, Lage) gültig bleiben und gleich aussehen.
  const LICHTARTEN = {
    richtung: { label: 'Richtungslicht', felder: ['lage', 'ziel', 'schatten'], vorgabe: { ziel: [0, 0, 0], schatten: false } },
    punkt: { label: 'Punktlicht', felder: ['lage', 'reichweite', 'schatten'], vorgabe: { reichweite: 0, schatten: false } },
    spot: { label: 'Spotlicht', felder: ['lage', 'ziel', 'winkel', 'rand', 'reichweite', 'schatten'], vorgabe: { ziel: [0, 0, 0], winkel: 30, rand: 0.3, reichweite: 0, schatten: false } },
    grund: { label: 'Grundlicht', felder: [], vorgabe: {} },
  };
  const SCHATTEN_VORGABE = { weich: 2, staerke: 1 };

  const zahl = (n) => typeof n === 'number' && Number.isFinite(n);
  const zwischen = (n, a, b) => zahl(n) && n >= a && n <= b;
  const farbe = (c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c);
  const drei = (v, a, b) => Array.isArray(v) && v.length === 3 && v.every((n) => zwischen(n, a, b));
  const nurFelder = (o, erlaubt) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => erlaubt.includes(k));
  const kopie = (d) => JSON.parse(JSON.stringify(d));
  const rund = (n) => Math.round(n * 1000) / 1000;

  // ───────────────────────── Etappe 11.4.2 · Buchstaben-Animation für 3D-Text ─────────────────────────
  // Optionales Feld «buchstaben» am 3D-Text: { effekt, folge, beginn, versatz, dauer, hoehe, tempo }, dünn besetzt.
  // Fehlt es oder ist der Effekt «ohne», bleibt der Text ein einziges Netz wie bisher.
  const BUCHSTABEN = {
    ohne: 'Ohne', schreib: 'Schreibmaschine', blenden: 'Einblenden', steigen: 'Aufsteigen', fallen: 'Fallen', zoom: 'Zoomen', drehen: 'Drehen', welle: 'Welle',
    kippen: 'Kippen (3D)', wirbel: 'Wirbeln (3D)', anflug: 'Anflug aus der Tiefe (3D)',
  };
  // Etappe 11.4.3 · Verschwinden je Buchstabe. Jeder Abgang ist der Lauf eines Auftritts rückwärts (form).
  const ABGAENGE = {
    ohne: { label: 'Ohne' }, schreib: { label: 'Löschen (Schreibmaschine)', form: 'schreib' }, blenden: { label: 'Ausblenden', form: 'blenden' },
    sinken: { label: 'Absinken', form: 'steigen' }, steigen: { label: 'Aufsteigen', form: 'fallen' }, zoom: { label: 'Schrumpfen', form: 'zoom' }, drehen: { label: 'Wegdrehen', form: 'drehen' },
    kippen: { label: 'Umkippen (3D)', form: 'kippen' }, wirbel: { label: 'Wegwirbeln (3D)', form: 'wirbel' }, anflug: { label: 'Abflug nach vorn (3D)', form: 'anflug' },
  };
  const FOLGEN = { vor: 'Vorwärts', rueck: 'Rückwärts', mitte: 'Von der Mitte', zufall: 'Zufällig' };
  const BUCHSTABEN_VORGABE = { effekt: 'ohne', folge: 'vor', beginn: 0, versatz: 0.06, dauer: 0.5, hoehe: 30, tempo: 0.8, ab: 'ohne', abFolge: 'vor', abVersatz: 0.06, abDauer: 0.5 };
  const BUCHSTABEN_BEREICH = { beginn: [0, 60], versatz: [0, 2], dauer: [0.05, 5], hoehe: [0, 100], tempo: [0.1, 5], abVersatz: [0, 2], abDauer: [0.05, 5] };
  const hat = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function buchstabenGueltig(b) {
    if (!nurFelder(b, Object.keys(BUCHSTABEN_VORGABE))) return false;
    if (b.effekt !== undefined && !(typeof b.effekt === 'string' && hat(BUCHSTABEN, b.effekt))) return false;
    if (b.folge !== undefined && !(typeof b.folge === 'string' && hat(FOLGEN, b.folge))) return false;
    if (b.ab !== undefined && !(typeof b.ab === 'string' && hat(ABGAENGE, b.ab))) return false;
    if (b.abFolge !== undefined && !(typeof b.abFolge === 'string' && hat(FOLGEN, b.abFolge))) return false;
    return Object.keys(BUCHSTABEN_BEREICH).every((k) => b[k] === undefined || zwischen(b[k], BUCHSTABEN_BEREICH[k][0], BUCHSTABEN_BEREICH[k][1]));
  }
  /** Die Buchstaben-Animation eines Objekts mit allen Vorgaben. */
  const buchstaben = (o) => ({ ...BUCHSTABEN_VORGABE, ...(o.buchstaben || {}) });
  /** true, wenn der 3D-Text je Buchstabe bewegt wird. */
  const buchstabenAn = (o) => o.art === 'text' && (buchstaben(o).effekt !== 'ohne' || buchstaben(o).ab !== 'ohne');
  /** Zahl der Zeichen eines Textes, wie die Reihenfolge sie zählt: alle Zeichen ohne Zeilenwechsel, Leerzeichen zählen mit. */
  const zeichenZahl = (text) => Array.from(String(text).replace(/\n/g, '')).length;
  const streu = (n, i) => { const x = Math.sin((n + 1) * 12.9898 + (i + 1) * 78.233) * 43758.5453; return x - Math.floor(x); };
  /** Startrang je Zeichen. Rang × Versatz = Startzeit. */
  function raenge(folge, n) {
    const r = [];
    for (let i = 0; i < n; i++) r.push(folge === 'rueck' ? n - 1 - i : folge === 'mitte' ? Math.abs(i - (n - 1) / 2) : i);
    if (folge === 'zufall') { const sortiert = r.slice().sort((a, b) => streu(n, a) - streu(n, b) || a - b); sortiert.forEach((i, rang) => { r[i] = rang; }); }
    return r;
  }
  /** Ein Buchstabe auf dem Weg zu seinem Platz: p = 0 (Anfang) … 1 (fertig); da = false heisst, die Schreibmaschine hat ihn noch nicht gesetzt. */
  function unterwegs(form, p, da) {
    const s = { a: 1, dx: 0, dy: 0, dz: 0, s: 1, rx: 0, ry: 0, rz: 0 }, e = 1 - (1 - p) ** 3;
    switch (form) {
      case 'schreib': s.a = da ? 1 : 0; break;
      case 'blenden': s.a = e; break;
      case 'steigen': s.a = e; s.dy = (e - 1) * 0.6; break;
      case 'fallen': s.a = e; s.dy = (1 - e) * 0.8; break;
      case 'zoom': s.a = Math.min(1, p * 3); s.s = e; break;
      case 'drehen': s.a = e; s.rz = (1 - e) * Math.PI; s.s = 0.4 + 0.6 * e; break;
      case 'kippen': s.a = Math.min(1, p * 3); s.rx = (e - 1) * Math.PI / 2; break;
      case 'wirbel': s.a = Math.min(1, p * 3); s.ry = (1 - e) * 2 * Math.PI; s.s = 0.3 + 0.7 * e; break;
      case 'anflug': s.a = Math.min(1, p * 3); s.dz = (1 - e) * 4; break;
      default: break;
    }
    return s;
  }
  /** Sekunden, die das Verschwinden aller Buchstaben braucht. Es endet mit der Ebene. */
  function abgangDauer(o, anzahl) {
    const b = buchstaben(o);
    if (b.ab === 'ohne') return 0;
    const n = anzahl === undefined ? zeichenZahl(o.text) : anzahl, max = Math.max(0, ...raenge(b.abFolge, n));
    return rund(b.ab === 'schreib' ? (max + 1) * b.abVersatz : max * b.abVersatz + b.abDauer);
  }
  /**
   * Zustand je Zeichen eines 3D-Textes zur Zeit t (Sekunden seit Beginn der Ebene).
   * Längen in Schrifthöhen (1 = Geviert), Winkel im Bogenmass, y zeigt nach oben, z zum Betrachter.
   * @param {number} [anzahl] Zahl der Zeichen, wenn der Zeichner sie kennt
   * @param {number} [laenge] Dauer der Ebene in Sekunden; nur damit gibt es das Verschwinden, es endet mit der Ebene
   * @returns {Array<{a:number,dx:number,dy:number,dz:number,s:number,rx:number,ry:number,rz:number}>}
   */
  function buchstabenBei(o, t, anzahl, laenge) {
    const b = buchstaben(o), n = anzahl === undefined ? zeichenZahl(o.text) : anzahl, r = raenge(b.folge, n), aus = [], zeit = t - b.beginn;
    const geht = b.ab !== 'ohne' && zahl(laenge), rAb = geht ? raenge(b.abFolge, n) : null, abStart = geht ? laenge - abgangDauer(o, n) : 0;
    for (let i = 0; i < n; i++) {
      let s;
      if (b.effekt === 'welle') { s = unterwegs('', 1, true); s.dy = Math.sin(2 * Math.PI * (b.tempo * zeit - r[i] * 0.08)) * b.hoehe / 100; }
      else { const start = r[i] * b.versatz; s = unterwegs(b.effekt, Math.min(1, Math.max(0, (zeit - start) / b.dauer)), zeit >= start); }
      if (geht) {
        const start = abStart + rAb[i] * b.abVersatz, q = Math.min(1, Math.max(0, (t - start) / b.abDauer));
        const w = unterwegs(ABGAENGE[b.ab].form, 1 - q, t < start);
        s.a *= w.a; s.dx += w.dx; s.dy += w.dy; s.dz += w.dz; s.s *= w.s; s.rx += w.rx; s.ry += w.ry; s.rz += w.rz;
      }
      aus.push(s);
    }
    return aus;
  }
  /** Sekunden, bis die Buchstaben-Animation fertig ist (Welle: 0, sie läuft durch). */
  function buchstabenDauer(o) {
    const b = buchstaben(o);
    if (b.effekt === 'ohne' || b.effekt === 'welle') return 0;
    const n = zeichenZahl(o.text), max = Math.max(0, ...raenge(b.folge, n));
    return rund(b.beginn + max * b.versatz + (b.effekt === 'schreib' ? 0 : b.dauer));
  }
  /** Ändert ein Feld der Buchstaben-Animation eines 3D-Textes: effekt, folge, beginn, versatz, dauer, hoehe, tempo. */
  function setzeBuchstaben(alt, id, feld, wert) {
    const d = kopie(alt), o = finde(d, id);
    if (o.art !== 'text') fehler('Buchstaben-Animationen gibt es nur für 3D-Text.');
    if (!hat(BUCHSTABEN_VORGABE, feld)) fehler('Dieses Feld gibt es nicht.');
    const b = { ...(o.buchstaben || {}) };
    b[feld] = zahl(wert) ? rund(wert) : wert;
    if (b[feld] === BUCHSTABEN_VORGABE[feld]) delete b[feld];
    if (Object.keys(b).length) o.buchstaben = b; else delete o.buchstaben;
    if (!objektGueltig(o)) fehler('Der Wert für «' + feld + '» ist ungültig.');
    return sicher(d);
  }

  function objektGueltig(o) {
    if (o === null || typeof o !== 'object' || !Object.prototype.hasOwnProperty.call(ARTEN, o.art)) return false;
    const mehr = ARTEN[o.art].felder || [];
    if (!nurFelder(o, ['id', 'art', 'name', 'lage', 'drehung', 'groesse', 'material', 'schatten', 'keys', ...(o.art === 'modell' ? ['clip', 'tempo', 'schleife'] : []), ...(o.art === 'text' ? ['buchstaben'] : []), ...mehr]) || mehr.some((f) => o[f] === undefined)) return false;
    if (o.schatten !== undefined && (!Object.prototype.hasOwnProperty.call(SCHATTEN, o.schatten) || o.schatten === 'beide' || o.art === 'faenger')) return false;
    const ablage = mehr.includes('schrift') ? o.schrift : o.datei;
    if (mehr.length && !(typeof ablage === 'string' && DATEI.test(ablage) && ARTEN[o.art].endung.test(ablage)
      && typeof o.quelle === 'string' && o.quelle.length >= 1 && o.quelle.length <= GRENZEN.quelle && !/[\u0000-\u001f]/.test(o.quelle))) return false;
    if (mehr.includes('tiefe') && !(zwischen(o.tiefe, GRENZEN.tiefe[0], GRENZEN.tiefe[1]) && zwischen(o.fase, GRENZEN.fase[0], GRENZEN.fase[1]))) return false;
    if (mehr.includes('text') && !textGueltig(o.text)) return false;
    if (o.material && o.material.aus !== undefined && o.art !== 'modell' && o.art !== 'svg') return false;
    if (o.keys !== undefined && !keysGueltig(o.keys, 'objekt')) return false;
    if (o.clip !== undefined && !(Number.isSafeInteger(o.clip) && o.clip >= 0 && o.clip < GRENZEN.clips)) return false;
    if (o.tempo !== undefined && !zwischen(o.tempo, GRENZEN.tempo[0], GRENZEN.tempo[1])) return false;
    if (o.schleife !== undefined && o.schleife !== false) return false;
    if (o.buchstaben !== undefined && !buchstabenGueltig(o.buchstaben)) return false;
    return Number.isSafeInteger(o.id) && o.id > 0
      && typeof o.name === 'string' && o.name.length >= 1 && o.name.length <= GRENZEN.name
      && drei(o.lage, -GRENZEN.lage, GRENZEN.lage)
      && drei(o.drehung, -3600, 3600)
      && drei(o.groesse, GRENZEN.groesse[0], GRENZEN.groesse[1])
      && materialGueltig(o.material);
  }
  function materialGueltig(m) {
    return nurFelder(m, ['farbe', 'vorgabe', 'leuchtfarbe', 'aus', ...Object.keys(MATERIAL)]) && farbe(m.farbe)
      && (m.aus === undefined || (m.aus === 'datei' && m.vorgabe === undefined))
      && (m.vorgabe === undefined || Object.prototype.hasOwnProperty.call(VORGABEN, m.vorgabe))
      && (m.leuchtfarbe === undefined || farbe(m.leuchtfarbe))
      && Object.keys(MATERIAL).every((k) => m[k] === undefined || zwischen(m[k], MATERIAL_BEREICH[k][0], MATERIAL_BEREICH[k][1]));
  }
  /** Vollständige Materialwerte eines Objekts: gespeicherte Werte, ergänzt um die Vorgaben. */
  function material(o) {
    const m = o.material;
    return { ...MATERIAL, ...m, leuchtfarbe: m.leuchtfarbe || m.farbe, vorgabe: m.vorgabe || '', aus: m.aus || '' };
  }
  function lichtGueltig(l) {
    if (l === null || typeof l !== 'object' || !Object.prototype.hasOwnProperty.call(LICHTARTEN, l.art)) return false;
    const f = LICHTARTEN[l.art].felder, ort = (v) => drei(v, -GRENZEN.lage, GRENZEN.lage), b = (n, g) => zwischen(n, g[0], g[1]);
    return nurFelder(l, ['art', 'farbe', 'staerke', 'keys', ...f]) && (l.keys === undefined || keysGueltig(l.keys, 'licht')) && farbe(l.farbe) && b(l.staerke, GRENZEN.staerke)
      && (!f.includes('lage') || ort(l.lage))
      && (l.ziel === undefined || (ort(l.ziel) && l.lage.some((n, i) => Math.abs(n - l.ziel[i]) > 1e-6)))
      && (l.ziel !== undefined || !f.includes('ziel') || l.lage.some((n) => Math.abs(n) > 1e-6))
      && (l.winkel === undefined || b(l.winkel, GRENZEN.winkel)) && (l.rand === undefined || b(l.rand, GRENZEN.rand))
      && (l.reichweite === undefined || b(l.reichweite, GRENZEN.reichweite))
      && (l.schatten === undefined || typeof l.schatten === 'boolean');
  }
  /** Vollständige Werte eines Lichts: gespeicherte Werte, ergänzt um die Vorgaben seiner Art. */
  const licht = (l) => ({ ...LICHTARTEN[l.art].vorgabe, ...l });
  /** Weichheit und Stärke der Schatten einer 3D-Ebene. */
  const schatten = (d) => ({ ...SCHATTEN_VORGABE, ...(d.schatten || {}) });
  function kameraGueltig(k) {
    return nurFelder(k, ['lage', 'ziel', 'brennweite', 'keys', 'bahn']) && (k.keys === undefined || keysGueltig(k.keys, 'kamera')) && (k.bahn === undefined || k.bahn === 'gerade')
      && drei(k.lage, -GRENZEN.lage, GRENZEN.lage) && drei(k.ziel, -GRENZEN.lage, GRENZEN.lage)
      && zwischen(k.brennweite, GRENZEN.brennweite[0], GRENZEN.brennweite[1])
      && k.lage.some((n, i) => Math.abs(n - k.ziel[i]) > 1e-6);
  }
  /** Prüft die Daten einer 3D-Ebene vollständig. Unbekannte Felder gelten als ungültig. */
  function pruefe(d) {
    if (!nurFelder(d, ['seq', 'objekte', 'lichter', 'kamera', 'umgebung', 'schatten'])) return false;
    if (d.schatten !== undefined && !(nurFelder(d.schatten, ['weich', 'staerke'])
      && (d.schatten.weich === undefined || zwischen(d.schatten.weich, GRENZEN.weich[0], GRENZEN.weich[1]))
      && (d.schatten.staerke === undefined || zwischen(d.schatten.staerke, GRENZEN.schattenstaerke[0], GRENZEN.schattenstaerke[1])))) return false;
    if (!Number.isSafeInteger(d.seq) || d.seq < 0) return false;
    if (!Array.isArray(d.objekte) || d.objekte.length > GRENZEN.objekte || !d.objekte.every(objektGueltig)) return false;
    const ids = new Set(d.objekte.map((o) => o.id));
    if (ids.size !== d.objekte.length || d.objekte.some((o) => o.id > d.seq)) return false;
    if (!Array.isArray(d.lichter) || d.lichter.length > GRENZEN.lichter || !d.lichter.every(lichtGueltig)) return false;
    if (d.lichter.filter((l) => l.schatten === true).length > GRENZEN.schattenlichter) return false;
    if (!kameraGueltig(d.kamera)) return false;
    return nurFelder(d.umgebung, ['staerke', 'spiegelung']) && zwischen(d.umgebung.staerke, GRENZEN.umgebung[0], GRENZEN.umgebung[1])
      && (d.umgebung.spiegelung === undefined || zwischen(d.umgebung.spiegelung, GRENZEN.spiegelung[0], GRENZEN.spiegelung[1]));
  }
  const sicher = (d) => { if (!pruefe(d)) fehler('Die 3D-Ebene ist ungültig.'); return d; };

  function name(d, art) {
    const label = ARTEN[art].label, vergeben = new Set(d.objekte.map((o) => o.name));
    if (!vergeben.has(label)) return label;
    for (let n = 2; ; n++) if (!vergeben.has(label + ' ' + n)) return label + ' ' + n;
  }
  /** Neue 3D-Ebene: ein Würfel, ein Richtungslicht, Kamera schräg von vorn. */
  function neu() {
    const d = { seq: 0, objekte: [], lichter: [{ art: 'richtung', farbe: '#ffffff', staerke: 3, lage: [3, 5, 4] }],
      kamera: { lage: [4, 3, 7], ziel: [0, 0, 0], brennweite: 35 }, umgebung: { staerke: 1, spiegelung: 1 } };
    return hinzu(d, 'wuerfel').d;
  }
  /** Fügt einen Grundkörper hinzu. Liefert die neue Kopie und die Nummer des Objekts. */
  function hinzu(alt, art) {
    if (!GRUNDFORMEN.includes(art) && art !== 'faenger') fehler('Diese Objektart gibt es nicht.');
    if (alt.objekte.length >= GRENZEN.objekte) fehler('Eine 3D-Ebene fasst höchstens ' + GRENZEN.objekte + ' Objekte.');
    const d = kopie(alt), id = ++d.seq;
    if (art === 'faenger') d.objekte.push({ id, art, name: name(d, art), lage: [0, -0.5, 0], drehung: [-90, 0, 0], groesse: [20, 20, 1], material: { farbe: '#000000', deckkraft: 0.5 } });
    else d.objekte.push({ id, art, name: name(d, art), lage: [0, 0, 0], drehung: art === 'flaeche' ? [-90, 0, 0] : [0, 0, 0],
      groesse: art === 'flaeche' ? [4, 4, 1] : [1, 1, 1], material: { farbe: art === 'flaeche' ? '#8a94a6' : '#e0b050' } });
    return { d: sicher(d), id };
  }
  /**
   * Etappe 11.2 · Fügt ein Objekt aus einer Datei hinzu: ein Modell, einen 3D-Text oder ein extrudiertes SVG-Logo.
   * @param {'modell'|'text'|'svg'} art
   * @param {{datei:string, quelle:string, text?:string}} werte datei = abgelegte Datei (bei Text die Schrift), quelle = Name zur Anzeige
   */
  function hinzuDatei(alt, art, werte) {
    if (!ARTEN[art] || !ARTEN[art].felder) fehler('Diese Objektart gibt es nicht.');
    if (alt.objekte.length >= GRENZEN.objekte) fehler('Eine 3D-Ebene fasst höchstens ' + GRENZEN.objekte + ' Objekte.');
    const d = kopie(alt), id = ++d.seq, w = werte || {};
    const quelle = typeof w.quelle === 'string' ? w.quelle.replace(/[\u0000-\u001f]/g, '').trim().slice(0, GRENZEN.quelle) : w.quelle;
    const o = { id, art, name: name(d, art), lage: [0, 0, 0], drehung: [0, 0, 0], groesse: art === 'modell' ? [2, 2, 2] : [1, 1, 1], material: { farbe: '#e0b050' }, quelle };
    if (art === 'text') Object.assign(o, { text: w.text === undefined ? 'KODINI' : w.text, schrift: w.datei, tiefe: 0.2, fase: 0.01 });
    else { o.datei = w.datei; o.material.aus = 'datei'; if (art === 'svg') Object.assign(o, { tiefe: 0.15, fase: 0 }); }
    if (!objektGueltig(o)) fehler(art === 'text' ? 'Text oder Schrift sind ungültig.' : 'Die Datei passt nicht zu dieser Objektart.');
    d.objekte.push(o);
    return { d: sicher(d), id };
  }
  /** Alle Dateien, die eine 3D-Ebene braucht (Modelle, SVG, Schriften), jede einmal. */
  const dateien = (d) => [...new Set(d.objekte.map((o) => o.datei || o.schrift).filter(Boolean))];
  const finde = (d, id) => d.objekte.find((o) => o.id === id) || fehler('Dieses Objekt gibt es nicht mehr.');
  function entfernen(alt, id) {
    const d = kopie(alt); finde(d, id);
    d.objekte = d.objekte.filter((o) => o.id !== id);
    return sicher(d);
  }
  function doppeln(alt, id) {
    if (alt.objekte.length >= GRENZEN.objekte) fehler('Eine 3D-Ebene fasst höchstens ' + GRENZEN.objekte + ' Objekte.');
    const d = kopie(alt), o = kopie(finde(d, id));
    o.id = ++d.seq; o.name = name(d, o.art); o.lage[0] = Math.min(GRENZEN.lage, rund(o.lage[0] + 0.5));
    d.objekte.push(o);
    return { d: sicher(d), id: o.id };
  }
  /**
   * Ändert ein Feld eines Objekts: name, art, lage, drehung, groesse, farbe, seit 11.2 auch text, tiefe, fase
   * und schrift (als { datei, quelle }). Die Form lässt sich nur zwischen Grundkörpern wechseln.
   * Bei einem ungültigen Wert wird ein DreiFehler geworfen und nichts verändert.
   */
  function setze(alt, id, feld, wert) {
    const d = kopie(alt), o = finde(d, id);
    const eigen = ARTEN[o.art].felder || [];
    if (feld === 'farbe') { o.material.farbe = wert; delete o.material.aus; }
    else if (feld === 'schatten') { if (wert === 'beide') delete o.schatten; else o.schatten = wert; }
    else if (feld === 'art' && (eigen.length || ARTEN[o.art].fest || (Object.prototype.hasOwnProperty.call(ARTEN, wert) && (ARTEN[wert].felder || ARTEN[wert].fest)))) fehler('Die Form lässt sich nur zwischen Grundkörpern wechseln.');
    else if (feld === 'text' && eigen.includes('text')) o.text = typeof wert === 'string' ? wert.replace(/\r\n?/g, '\n') : wert;
    else if ((feld === 'tiefe' || feld === 'fase') && eigen.includes(feld)) o[feld] = zahl(wert) ? rund(wert) : wert;
    else if (feld === 'schrift' && eigen.includes('schrift')) { o.schrift = wert && wert.datei; o.quelle = wert && wert.quelle; }
    else if (o.art === 'modell' && feld === 'clip') { if (wert === null || wert === '') delete o.clip; else o.clip = wert; }
    else if (o.art === 'modell' && feld === 'tempo') { if (wert === 1) delete o.tempo; else o.tempo = zahl(wert) ? rund(wert) : wert; }
    else if (o.art === 'modell' && feld === 'schleife') { if (wert === false) o.schleife = false; else if (wert === true) delete o.schleife; else o.schleife = wert; }
    else if (feld === 'name') o.name = typeof wert === 'string' ? wert.trim().slice(0, GRENZEN.name) : wert;
    else if (['art', 'lage', 'drehung', 'groesse'].includes(feld)) o[feld] = Array.isArray(wert) ? wert.map((n) => (zahl(n) ? rund(n) : n)) : wert;
    else fehler('Dieses Feld gibt es nicht.');
    if (!objektGueltig(o)) fehler(feld === 'name' ? 'Der Name darf nicht leer sein.' : feld === 'text' ? 'Der Text darf nicht leer sein und höchstens ' + GRENZEN.zeichen + ' Zeichen in ' + GRENZEN.zeilen + ' Zeilen haben.' : 'Der Wert für «' + feld + '» ist ungültig.');
    return sicher(d);
  }
  /**
   * Ändert einen Materialwert: farbe, leuchtfarbe, metall, rauheit, durchlass, brechung, leuchten, deckkraft.
   * Eine von Hand geänderte Zahl löst das Material von seiner Vorgabe.
   */
  function setzeMaterial(alt, id, feld, wert) {
    const d = kopie(alt), o = finde(d, id);
    if (feld !== 'farbe' && feld !== 'leuchtfarbe' && !Object.prototype.hasOwnProperty.call(MATERIAL, feld)) fehler('Diesen Materialwert gibt es nicht.');
    if (o.art === 'faenger' && feld !== 'farbe' && feld !== 'deckkraft') fehler('Der Schattenfänger hat nur Farbe und Deckkraft des Schattens.');
    o.material[feld] = zahl(wert) ? rund(wert) : wert;
    if (feld === 'farbe') delete o.material.aus;
    if (feld !== 'farbe' && feld !== 'leuchtfarbe') delete o.material.vorgabe;
    if (!materialGueltig(o.material)) fehler('Der Wert für «' + feld + '» ist ungültig.');
    return sicher(d);
  }
  /** Weist dem Objekt ein fertiges Material zu. Ohne eigene Farbe der Vorgabe bleibt die Farbe des Objekts. */
  function vorgabe(alt, id, name) {
    if (!Object.prototype.hasOwnProperty.call(VORGABEN, name)) fehler('Diese Materialvorgabe gibt es nicht.');
    if (finde(alt, id).art === 'faenger') fehler('Der Schattenfänger hat nur Farbe und Deckkraft des Schattens.');
    const d = kopie(alt), o = finde(d, id), v = VORGABEN[name], m = { farbe: v.farbe || o.material.farbe, vorgabe: name };
    for (const k of Object.keys(MATERIAL)) if (v[k] !== undefined) m[k] = v[k];
    o.material = m;
    ohneMaterial(o);
    return sicher(d);
  }
  /**
   * Etappe 11.2 · «Wie in der Datei»: Ein Modell behält seine eigenen Materialien, ein SVG-Logo seine Farben.
   * Eine Vorgabe oder eine eigene Farbe hebt das wieder auf.
   */
  function wieDatei(alt, id) {
    const d = kopie(alt), o = finde(d, id);
    if (o.art !== 'modell' && o.art !== 'svg') fehler('Nur Modelle und Logos bringen eigene Farben mit.');
    o.material = { farbe: o.material.farbe, aus: 'datei' };
    ohneMaterial(o);
    return sicher(d);
  }
  /** Stärke der Spiegelungen aus der Umgebung, 0 = keine. Szenen aus 11.0 haben keine. */
  const spiegelung = (d) => (d.umgebung.spiegelung === undefined ? 0 : d.umgebung.spiegelung);
  function setzeSpiegelung(alt, wert) {
    const d = kopie(alt); d.umgebung.spiegelung = wert;
    if (!pruefe(d)) fehler('Der Wert für die Spiegelung ist ungültig.');
    return d;
  }
  /** Ändert die Filmkamera: lage, ziel oder brennweite. */
  function setzeKamera(alt, feld, wert) {
    const d = kopie(alt);
    if (!['lage', 'ziel', 'brennweite'].includes(feld)) fehler('Dieses Feld gibt es nicht.');
    d.kamera[feld] = Array.isArray(wert) ? wert.map((n) => (zahl(n) ? rund(n) : n)) : wert;
    if (!kameraGueltig(d.kamera)) fehler('Der Wert für die Kamera ist ungültig. Standort und Blickziel dürfen nicht zusammenfallen.');
    return sicher(d);
  }
  /** Ändert ein Licht: farbe, staerke, lage, seit 11.3 je nach Art auch ziel, winkel, rand, reichweite und schatten. */
  function setzeLicht(alt, nr, feld, wert) {
    const d = kopie(alt), l = d.lichter[nr];
    if (!l) fehler('Dieses Licht gibt es nicht.');
    if (!['farbe', 'staerke', ...LICHTARTEN[l.art].felder].includes(feld)) fehler(LICHTARTEN[l.art].label + ' hat diesen Wert nicht.');
    l[feld] = Array.isArray(wert) ? wert.map((n) => (zahl(n) ? rund(n) : n)) : zahl(wert) ? rund(wert) : wert;
    if (!lichtGueltig(l)) fehler(feld === 'lage' || feld === 'ziel' ? 'Der Wert für das Licht ist ungültig. Lage und Ziel dürfen nicht zusammenfallen.' : 'Der Wert für das Licht ist ungültig.');
    if (feld === 'schatten' && wert === true && d.lichter.filter((x) => x.schatten === true).length > GRENZEN.schattenlichter) fehler('Höchstens ' + GRENZEN.schattenlichter + ' Lichter werfen Schatten. Bitte zuerst bei einem anderen Licht ausschalten.');
    return sicher(d);
  }
  /** Etappe 11.3 · Fügt ein Licht hinzu. Liefert die neue Kopie und die Nummer des Lichts. */
  function hinzuLicht(alt, art) {
    if (!Object.prototype.hasOwnProperty.call(LICHTARTEN, art)) fehler('Diese Lichtart gibt es nicht.');
    if (alt.lichter.length >= GRENZEN.lichter) fehler('Eine 3D-Ebene fasst höchstens ' + GRENZEN.lichter + ' Lichter.');
    const d = kopie(alt), l = { art, farbe: '#ffffff', staerke: art === 'grund' ? 0.5 : 3 };
    if (art !== 'grund') l.lage = art === 'richtung' ? [3, 5, 4] : [0, 3, 2];
    if (art === 'spot') Object.assign(l, { ziel: [0, 0, 0], winkel: 30, rand: 0.3 });
    d.lichter.push(l);
    return { d: sicher(d), nr: d.lichter.length - 1 };
  }
  function entferneLicht(alt, nr) {
    const d = kopie(alt);
    if (!d.lichter[nr]) fehler('Dieses Licht gibt es nicht.');
    d.lichter.splice(nr, 1);
    return sicher(d);
  }
  /** Weichheit (0–10) oder Stärke (0–1) der Schatten der ganzen 3D-Ebene. */
  function setzeSchatten(alt, feld, wert) {
    if (feld !== 'weich' && feld !== 'staerke') fehler('Diesen Schattenwert gibt es nicht.');
    const d = kopie(alt); d.schatten = { ...(d.schatten || {}), [feld]: wert };
    if (!pruefe(d)) fehler('Der Wert für den Schatten ist ungültig.');
    return d;
  }
  function setzeUmgebung(alt, staerke) {
    const d = kopie(alt); d.umgebung.staerke = staerke;
    if (!pruefe(d)) fehler('Der Wert für die Grundhelligkeit ist ungültig.');
    return d;
  }

  // ───────────────────────── Etappe 11.4 · Keyframes ─────────────────────────
  // Objekte, Lichter und die Kamera können Keyframes tragen (`keys`). Ein Keyframe steht an der Stelle u
  // (0 = Beginn der Ebene, 1 = Ende, wie bei den 2D-Keyframes) und hält unter `w` Werte, dazu die Kurve `e`
  // für die Strecke bis zum nächsten Keyframe. Ohne Keyframes gilt alles wie bisher.
  // Ein Ziel wird so benannt: { typ: 'objekt', id } · { typ: 'licht', nr } · { typ: 'kamera' }.
  const KURVEN = { soft: 'weich', linear: 'gleichmässig', ein: 'anfahren', aus: 'abbremsen', hold: 'halten' };
  const ORT = ['v', -GRENZEN.lage, GRENZEN.lage];
  const KEYFELDER = {
    objekt: { lage: ORT, drehung: ['v', -3600, 3600], groesse: ['v', GRENZEN.groesse[0], GRENZEN.groesse[1]], farbe: ['f'], leuchtfarbe: ['f'],
      ...Object.fromEntries(Object.keys(MATERIAL).map((k) => [k, ['n', MATERIAL_BEREICH[k][0], MATERIAL_BEREICH[k][1]]])) },
    licht: { farbe: ['f'], staerke: ['n', ...GRENZEN.staerke], lage: ORT, ziel: ORT, winkel: ['n', ...GRENZEN.winkel], rand: ['n', ...GRENZEN.rand], reichweite: ['n', ...GRENZEN.reichweite] },
    kamera: { lage: ORT, ziel: ORT, brennweite: ['n', ...GRENZEN.brennweite] },
  };
  const NAH = 0.0005; // so nah beieinander gelten zwei Stellen als derselbe Keyframe
  const wertGueltig = (regel, v) => (regel[0] === 'f' ? farbe(v) : regel[0] === 'n' ? zwischen(v, regel[1], regel[2]) : drei(v, regel[1], regel[2]));
  function keysGueltig(keys, typ) {
    if (!Array.isArray(keys) || keys.length < 1 || keys.length > GRENZEN.keys) return false;
    let davor = -1;
    for (const k of keys) {
      if (!nurFelder(k, ['u', 'e', 'w']) || !zwischen(k.u, 0, 1) || k.u < davor + NAH || !Object.prototype.hasOwnProperty.call(KURVEN, k.e)) return false;
      if (!nurFelder(k.w, Object.keys(KEYFELDER[typ])) || !Object.keys(k.w).length || !Object.keys(k.w).every((f) => wertGueltig(KEYFELDER[typ][f], k.w[f]))) return false;
      davor = k.u;
    }
    return true;
  }
  /** Nimmt Materialwerte aus den Keyframes eines Objekts (nach einer Vorgabe oder «Wie in der Datei»). */
  function ohneMaterial(o) {
    if (!o.keys) return;
    for (const k of o.keys) for (const f of Object.keys(k.w)) if (!['lage', 'drehung', 'groesse'].includes(f)) delete k.w[f];
    o.keys = o.keys.filter((k) => Object.keys(k.w).length);
    if (!o.keys.length) delete o.keys;
  }
  function traeger(d, z) {
    if (z && z.typ === 'kamera') return d.kamera;
    if (z && z.typ === 'licht') return d.lichter[z.nr] || fehler('Dieses Licht gibt es nicht.');
    if (z && z.typ === 'objekt') return finde(d, z.id);
    return fehler('Dieses Ziel gibt es nicht.');
  }
  /** Felder, die bei diesem Ziel einen Keyframe tragen können. */
  function keyFelder(d, z) {
    const t = traeger(d, z);
    if (z.typ === 'kamera') return ['lage', 'ziel', 'brennweite'];
    if (z.typ === 'licht') return ['farbe', 'staerke', ...LICHTARTEN[t.art].felder.filter((f) => f !== 'schatten')];
    if (t.art === 'faenger') return ['lage', 'drehung', 'groesse', 'farbe', 'deckkraft'];
    return t.material.aus === 'datei' ? ['lage', 'drehung', 'groesse'] : Object.keys(KEYFELDER.objekt);
  }
  /** Grundwerte eines Ziels: was ohne Keyframes gilt. */
  function grundwerte(d, z) {
    const t = traeger(d, z);
    if (z.typ === 'kamera') return { lage: t.lage, ziel: t.ziel, brennweite: t.brennweite };
    if (z.typ === 'licht') return licht(t);
    return { lage: t.lage, drehung: t.drehung, groesse: t.groesse, ...material(t) };
  }
  const tempo = (e, p) => (e === 'hold' ? 0 : e === 'soft' ? p * p * (3 - 2 * p) : e === 'ein' ? p * p : e === 'aus' ? 1 - (1 - p) * (1 - p) : p);
  const rund4 = (n) => Math.round(n * 10000) / 10000;
  const hex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  const kanaele = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  /** Wert eines Feldes an der Stelle u. Nur Keyframes, die das Feld tragen, zählen. */
  function wertBei(keys, typ, feld, u, grund, bogen) {
    const K = keys.filter((k) => k.w[feld] !== undefined);
    if (!K.length) return grund;
    if (u <= K[0].u) return K[0].w[feld];
    if (u >= K[K.length - 1].u) return K[K.length - 1].w[feld];
    let i = 0;
    while (K[i + 1].u <= u) i++;
    const p = tempo(K[i].e, (u - K[i].u) / (K[i + 1].u - K[i].u)), a = K[i].w[feld], b = K[i + 1].w[feld], regel = KEYFELDER[typ][feld];
    if (p === 0) return a;
    if (regel[0] === 'f') { const x = kanaele(a), y = kanaele(b); return '#' + x.map((n, j) => hex(n + (y[j] - n) * p)).join(''); }
    if (regel[0] === 'n') return rund4(a + (b - a) * p);
    if (!bogen || K.length < 3) return a.map((n, j) => rund4(n + (b[j] - n) * p));
    // Bogen (Catmull-Rom): Die Bahn läuft ohne Knick durch die Keyframes.
    const v = (K[i - 1] || K[i]).w[feld], n = (K[i + 2] || K[i + 1]).w[feld];
    return a.map((p1, j) => {
      const p0 = v[j], p2 = b[j], p3 = n[j];
      const x = 0.5 * (2 * p1 + (p2 - p0) * p + (2 * p0 - 5 * p1 + 4 * p2 - p3) * p * p + (3 * p1 - p0 - 3 * p2 + p3) * p * p * p);
      return rund4(Math.max(regel[1], Math.min(regel[2], x)));
    });
  }
  const bahn = (d) => (d.kamera.bahn === 'gerade' ? 'gerade' : 'bogen');
  /** Alle Werte eines Ziels an der Stelle u: Grundwerte, überschrieben durch die Keyframes. */
  function werteBei(d, z, u) {
    const t = traeger(d, z), w = { ...grundwerte(d, z) };
    if (t.keys) for (const f of keyFelder(d, z)) w[f] = wertBei(t.keys, z.typ, f, u, w[f], z.typ === 'kamera' && bahn(d) === 'bogen');
    return w;
  }
  const keys = (d, z) => traeger(d, z).keys || [];
  const keyBei = (d, z, u) => keys(d, z).find((k) => Math.abs(k.u - u) < NAH) || null;
  const animiert = (d) => !!(d.kamera.keys || d.objekte.some((o) => o.keys) || d.lichter.some((l) => l.keys));
  /** Stellen (0 bis 1) aller Keyframes einer 3D-Ebene, jede einmal, aufsteigend. Für die Zeitleiste. */
  function zeiten(d) {
    const alle = [...(d.kamera.keys || []), ...d.objekte.flatMap((o) => o.keys || []), ...d.lichter.flatMap((l) => l.keys || [])].map((k) => k.u).sort((a, b) => a - b);
    return alle.filter((u, i) => !i || u - alle[i - 1] >= NAH);
  }
  /**
   * Die 3D-Ebene an der Stelle u als Daten ohne Keyframes: So sieht sie in diesem Augenblick aus.
   * Ohne Keyframes kommt dasselbe Objekt zurück.
   */
  function stand(d, u) {
    if (!animiert(d)) return d;
    const fest = (t, z) => {
      if (!t.keys) return t;
      const { keys: _k, bahn: _b, ...rest } = t, w = werteBei(d, z, u), tragen = new Set(t.keys.flatMap((k) => Object.keys(k.w)));
      if (z.typ !== 'objekt') { for (const f of keyFelder(d, z)) if (tragen.has(f)) rest[f] = w[f]; return rest; }
      rest.material = { ...t.material };
      for (const f of keyFelder(d, z)) {
        if (!tragen.has(f)) continue;
        if (f === 'lage' || f === 'drehung' || f === 'groesse') rest[f] = w[f];
        else { rest.material[f] = w[f]; if (f !== 'farbe' && f !== 'leuchtfarbe') delete rest.material.vorgabe; }
      }
      return rest;
    };
    return { ...d, objekte: d.objekte.map((o) => fest(o, { typ: 'objekt', id: o.id })), lichter: d.lichter.map((l, nr) => fest(l, { typ: 'licht', nr })), kamera: fest(d.kamera, { typ: 'kamera' }) };
  }
  const stelle = (u) => (zwischen(u, 0, 1) ? Math.round(u * 100000) / 100000 : fehler('Die Stelle des Keyframes ist ungültig.'));
  /** Setzt an der Stelle u einen Keyframe mit allen Werten des Ziels, wie sie dort gerade gelten. */
  function keySetzen(alt, z, u) {
    u = stelle(u);
    if (keyBei(alt, z, u)) return alt;
    const d = kopie(alt), t = traeger(d, z), w = werteBei(d, z, u), k = { u, e: 'soft', w: {} };
    if ((t.keys || []).length >= GRENZEN.keys) fehler('Hier sind höchstens ' + GRENZEN.keys + ' Keyframes möglich.');
    // Die Leuchtfarbe folgt der Farbe, solange sie nicht eigens gesetzt ist; dann gehört sie nicht in den Keyframe.
    const frei = z.typ === 'objekt' && t.material.leuchtfarbe === undefined && !(t.keys || []).some((x) => x.w.leuchtfarbe !== undefined);
    for (const f of keyFelder(d, z)) if (!(frei && f === 'leuchtfarbe')) k.w[f] = w[f];
    t.keys = [...(t.keys || []), k].sort((a, b) => a.u - b.u);
    return sicher(d);
  }
  /** Übernimmt Werte als Grundwerte eines Ziels (wenn der letzte Keyframe verschwindet, springt nichts). */
  function alsGrund(d, z, w, tragen) {
    const t = traeger(d, z);
    for (const f of keyFelder(d, z)) {
      if (w[f] === undefined || !tragen.has(f)) continue;
      if (z.typ === 'objekt' && !['lage', 'drehung', 'groesse'].includes(f)) { if (t.material[f] !== w[f]) { t.material[f] = w[f]; if (f !== 'farbe' && f !== 'leuchtfarbe') delete t.material.vorgabe; } } else t[f] = w[f];
    }
  }
  function keyEntfernen(alt, z, u) {
    const d = kopie(alt), t = traeger(d, z), k = keyBei(d, z, u);
    if (!k) fehler('An dieser Stelle steht kein Keyframe.');
    if (t.keys.length === 1) { const w = werteBei(d, z, u), tragen = new Set(Object.keys(k.w)); delete t.keys; alsGrund(d, z, w, tragen); } else t.keys.splice(t.keys.indexOf(k), 1);
    return sicher(d);
  }
  /** Entfernt alle Keyframes eines Ziels. Es bleibt stehen, wie es an der Stelle u aussieht. */
  function keysLoeschen(alt, z, u) {
    const d = kopie(alt), t = traeger(d, z);
    if (!t.keys) return alt;
    const w = werteBei(d, z, stelle(u)), tragen = new Set(t.keys.flatMap((k) => Object.keys(k.w))); delete t.keys; alsGrund(d, z, w, tragen);
    return sicher(d);
  }
  function keyKurve(alt, z, u, e) {
    const d = kopie(alt), k = keyBei(d, z, u);
    if (!k) fehler('An dieser Stelle steht kein Keyframe.');
    if (!Object.prototype.hasOwnProperty.call(KURVEN, e)) fehler('Diese Kurve gibt es nicht.');
    k.e = e;
    return sicher(d);
  }
  /** Verschiebt einen Keyframe von u nach uNeu. */
  function keyZeit(alt, z, u, uNeu) {
    uNeu = stelle(uNeu);
    const d = kopie(alt), t = traeger(d, z), k = keyBei(d, z, u);
    if (!k) fehler('An dieser Stelle steht kein Keyframe.');
    if (t.keys.some((x) => x !== k && Math.abs(x.u - uNeu) < NAH)) fehler('An dieser Stelle steht schon ein Keyframe.');
    k.u = uNeu; t.keys.sort((a, b) => a.u - b.u);
    return sicher(d);
  }
  /**
   * Ändert einen Wert an der Stelle u. Hat das Ziel Keyframes und kann das Feld einen tragen, landet der Wert im
   * Keyframe an dieser Stelle (er wird bei Bedarf angelegt). Sonst ändert sich der Grundwert wie bisher.
   */
  function setzeBei(alt, z, u, feld, wert) {
    const t = traeger(alt, z);
    if (!t.keys || !keyFelder(alt, z).includes(feld)) {
      if (z.typ === 'kamera') return setzeKamera(alt, feld, wert);
      if (z.typ === 'licht') return setzeLicht(alt, z.nr, feld, wert);
      return feld === 'farbe' ? setze(alt, z.id, feld, wert) : feld === 'leuchtfarbe' || Object.prototype.hasOwnProperty.call(MATERIAL, feld) ? setzeMaterial(alt, z.id, feld, wert) : setze(alt, z.id, feld, wert);
    }
    const d = kopie(keySetzen(alt, z, u)), k = keyBei(d, z, stelle(u));
    k.w[feld] = Array.isArray(wert) ? wert.map((n) => (zahl(n) ? rund(n) : n)) : zahl(wert) ? rund(wert) : wert;
    if (!wertGueltig(KEYFELDER[z.typ][feld], k.w[feld])) fehler('Der Wert für «' + feld + '» ist ungültig.');
    if (k.w.lage && k.w.ziel && !k.w.lage.some((n, i) => Math.abs(n - k.w.ziel[i]) > 1e-6)) fehler(z.typ === 'kamera' ? 'Standort und Blickziel dürfen nicht zusammenfallen.' : 'Lage und Ziel dürfen nicht zusammenfallen.');
    return sicher(d);
  }
  // 11.4.1 · Lichtstimmung: Die Umgebung (Spiegelung) und die Grundhelligkeit beleuchten die Objekte auch ohne Lichter.
  // Sind beide hoch, ändern Lichter das Bild kaum. Die Stimmungen stellen beides in einem Schritt ein.
  const STIMMUNGEN = {
    hell: { label: 'Hell und gleichmässig', staerke: 1, spiegelung: 1 },
    licht: { label: 'Lichter bestimmen das Bild', staerke: 0.3, spiegelung: 0.4 },
    dunkel: { label: 'Dunkel, fast nur Lichter', staerke: 0.05, spiegelung: 0.15 },
  };
  /** Name der Stimmung, die zu den Werten passt, sonst ''. */
  const stimmung = (d) => Object.keys(STIMMUNGEN).find((k) => STIMMUNGEN[k].staerke === d.umgebung.staerke && STIMMUNGEN[k].spiegelung === spiegelung(d)) || '';
  function setzeStimmung(alt, name) {
    if (!Object.prototype.hasOwnProperty.call(STIMMUNGEN, name)) fehler('Diese Lichtstimmung gibt es nicht.');
    const d = kopie(alt);
    d.umgebung.staerke = STIMMUNGEN[name].staerke; d.umgebung.spiegelung = STIMMUNGEN[name].spiegelung;
    return sicher(d);
  }
  /** Bahn der Kamera zwischen den Keyframes: 'bogen' (ohne Knick, Vorgabe) oder 'gerade'. */
  function setzeBahn(alt, art) {
    if (art !== 'bogen' && art !== 'gerade') fehler('Diese Bahn gibt es nicht.');
    const d = kopie(alt);
    if (art === 'gerade') d.kamera.bahn = 'gerade'; else delete d.kamera.bahn;
    return sicher(d);
  }
  /** Der Weg eines Ziels durch den Raum als Punkte, für die Arbeitsansicht. Leer, wenn die Lage keine Keyframes hat. */
  function pfad(d, z, schritte = 64) {
    const t = traeger(d, z);
    if (!t.keys || t.keys.filter((k) => k.w.lage).length < 2) return [];
    const aus = [];
    for (let i = 0; i <= schritte; i++) aus.push(werteBei(d, z, i / schritte).lage);
    return aus;
  }

  /** Senkrechter Bildwinkel in Grad für eine Brennweite in mm (Kleinbild, 24 mm Bildhöhe). */
  const bildwinkel = (brennweite) => 2 * Math.atan(12 / brennweite) * 180 / Math.PI;

  /** Vergleicht Versionsnummern wie 0.187.0 mit der Mindestversion. */
  function versionGenug(version, mindest = MINDEST) {
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+/.test(version)) return false;
    const a = version.split('.').map((n) => parseInt(n, 10)), b = mindest.split('.').map((n) => parseInt(n, 10));
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
    return true;
  }
  /** Anzahl der 3D-Ebenen einer Szene. */
  const zaehle = (szene) => (szene && Array.isArray(szene.items) ? szene.items.filter((o) => o && o.d != null).length : 0);
  /** Kurzer Text für Listen und für die Beschreibung der Szene. */
  function beschreibe(d) {
    const n = d.objekte.length;
    return '3D-Ebene · ' + (n === 1 ? '1 Objekt' : n + ' Objekte');
  }

  return { DreiFehler, MINDEST, GRENZEN, ARTEN, BUCHSTABEN, ABGAENGE, abgangDauer, FOLGEN, BUCHSTABEN_VORGABE, BUCHSTABEN_BEREICH, buchstaben, buchstabenAn, buchstabenBei, buchstabenDauer, setzeBuchstaben, zeichenZahl, STIMMUNGEN, stimmung, setzeStimmung, KURVEN, KEYFELDER, keyFelder, werteBei, keys, keyBei, animiert, zeiten, stand, keySetzen, keyEntfernen, keysLoeschen, keyKurve, keyZeit, setzeBei, bahn, setzeBahn, pfad, SCHATTEN, licht, schatten, hinzuLicht, entferneLicht, setzeSchatten, GRUNDFORMEN, DATEI, hinzuDatei, dateien, wieDatei, LICHTARTEN, MATERIAL, MATERIAL_BEREICH, VORGABEN, material, setzeMaterial, vorgabe, spiegelung, setzeSpiegelung, pruefe, neu, hinzu, entfernen, doppeln, setze, setzeKamera, setzeLicht, setzeUmgebung, bildwinkel, versionGenug, zaehle, beschreibe };
});
