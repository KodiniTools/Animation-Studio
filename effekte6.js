/*
 * Kodini Animation Studio · Etappe 6.1 · Rechenmodul für Effekte und Vorlagen
 *
 * Reine Funktionen ohne DOM. Der Szeneneditor (szene.html) zeichnet damit,
 * die Tests (test/effekte6.test.cjs) prüfen sie in Node.
 * Alle Effekte sind deterministisch: gleiche Eingaben und gleiche Zeit ergeben
 * immer dasselbe Bild. Darauf beruhen Scrubben, Vorschau und MP4-Export.
 */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === 'object' && module.exports) module.exports = modul;
  else wurzel.Effekte6 = modul;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const sanft = (v) => v * v * (3 - 2 * v);
  const zahl = (n) => typeof n === 'number' && Number.isFinite(n);
  const imBereich = (n, a, b) => zahl(n) && n >= a && n <= b;
  const farbe = (c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c);
  const objekt = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);

  /** Deterministischer Zufall 0 ≤ x < 1 aus drei ganzen Zahlen. */
  function zufall(a, b, c) {
    let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  // ───────────────────────── Kamera ─────────────────────────

  const VERLAEUFE = ['linear', 'soft', 'hold'];
  const KAMERA_START = Object.freeze({ x: 0, y: 0, z: 100, r: 0, e: 'soft' });

  /** Glattes, wiederholbares Rauschen im Bereich etwa −1 … 1. */
  function welle(u, k) {
    return (Math.sin(TAU * u + k * 1.7) + 0.6 * Math.sin(TAU * u * 2.13 + k * 4.1) + 0.35 * Math.sin(TAU * u * 3.71 + k * 2.3)) / 1.95;
  }

  /**
   * Kamerawerte zur Zeit t.
   * @param {{keys?:Array<{t:number,x:number,y:number,z:number,r:number,e:string}>,shake?:number,shakeHz?:number}|null} cam
   * @param {number} t Sekunden ab Szenenbeginn
   * @param {boolean} [ohneWackeln] true für Bearbeitungswerte
   * @returns {{x:number,y:number,z:number,r:number,e:string}}
   */
  function kamera(cam, t, ohneWackeln = false) {
    const keys = (cam && cam.keys) || [];
    let v;
    if (!keys.length) v = { ...KAMERA_START };
    else {
      const b = keys.findIndex((k) => k.t >= t);
      if (b < 0) v = { ...keys[keys.length - 1] };
      else if (b === 0) v = { ...keys[0] };
      else {
        const A = keys[b - 1], B = keys[b], span = B.t - A.t;
        const q = span > 0 ? clamp((t - A.t) / span, 0, 1) : 1;
        const p = A.e === 'hold' ? 0 : A.e === 'soft' ? sanft(q) : q;
        v = { e: A.e };
        for (const k of ['x', 'y', 'z', 'r']) v[k] = A[k] + p * (B[k] - A[k]);
      }
    }
    const staerke = (cam && cam.shake) || 0;
    if (staerke > 0 && !ohneWackeln) {
      const hz = (cam && cam.shakeHz) || 8;
      v.x += staerke * welle(t * hz, 1);
      v.y += staerke * welle(t * hz, 2);
      v.r += staerke * 0.04 * welle(t * hz, 3);
    }
    return { x: v.x, y: v.y, z: v.z, r: v.r, e: v.e || 'soft' };
  }

  /** true, wenn die Kamera das Bild verändern kann. */
  function kameraAktiv(cam) {
    return !!cam && ((cam.keys && cam.keys.length > 0) || cam.shake > 0);
  }

  /**
   * Wirkung der Kamera auf eine Ebene mit Tiefe in Prozent.
   * Ergebnis als Faktoren für translate/rotate/scale um die Bildmitte.
   */
  function kameraFuerTiefe(cam, tiefe) {
    const f = tiefe / 100;
    return { x: cam.x * f, y: cam.y * f, r: cam.r * f, z: Math.max(0.05, 1 + (cam.z / 100 - 1) * f) };
  }

  function pruefeKamera(cam, sekunden) {
    if (!objekt(cam) || !Array.isArray(cam.keys) || cam.keys.length > 500) return false;
    if (cam.shake != null && !imBereich(cam.shake, 0, 200)) return false;
    if (cam.shakeHz != null && !imBereich(cam.shakeHz, 0.1, 20)) return false;
    let vorher = -1;
    for (const k of cam.keys) {
      if (!objekt(k) || !imBereich(k.t, 0, sekunden) || k.t <= vorher) return false;
      if (![k.x, k.y].every((n) => imBereich(n, -20000, 20000)) || !imBereich(k.z, 5, 1000) || !imBereich(k.r, -36000, 36000)) return false;
      if (!VERLAEUFE.includes(k.e)) return false;
      vorher = k.t;
    }
    return true;
  }

  // ───────────────────────── Partikel ─────────────────────────

  /** Vorlagen. `start` sind die Startwerte der Ebene, der Rest ist fest. */
  const PARTIKEL = {
    funken: { label: 'Funken', form: 'spark', hell: true, leben: 1.3, schwerkraft: 520, ausblenden: 'out', drehen: 0, wiegen: 0, funkeln: false,
      start: { count: 140, c1: '#ffd68d', c2: '#ff8a3d', size: 4, speed: 430, dir: -90, spread: 35, w: 160, h: 20, y: 700 } },
    schnee: { label: 'Schnee', form: 'dot', hell: false, leben: 12, schwerkraft: 0, ausblenden: 'soft', drehen: 0, wiegen: 28, funkeln: false,
      start: { count: 260, c1: '#ffffff', c2: '#d4ecff', size: 5, speed: 95, dir: 90, spread: 12, w: 2100, h: 40, y: 0 } },
    konfetti: { label: 'Konfetti', form: 'rect', hell: false, leben: 3.2, schwerkraft: 380, ausblenden: 'soft', drehen: 7, wiegen: 18, funkeln: false,
      start: { count: 180, c1: '#ffd68d', c2: '#6dded3', size: 14, speed: 650, dir: -90, spread: 40, w: 300, h: 20, y: 1000 } },
    glitzer: { label: 'Glitzer', form: 'star', hell: true, leben: 2, schwerkraft: 0, ausblenden: 'soft', drehen: 1, wiegen: 0, funkeln: true,
      start: { count: 90, c1: '#fff6dc', c2: '#ffd68d', size: 16, speed: 12, dir: -90, spread: 180, w: 1200, h: 600, y: 540 } },
    blasen: { label: 'Blasen', form: 'ring', hell: false, leben: 6, schwerkraft: -8, ausblenden: 'soft', drehen: 0, wiegen: 22, funkeln: false,
      start: { count: 70, c1: '#bff6ff', c2: '#6dded3', size: 22, speed: 110, dir: -90, spread: 10, w: 1800, h: 40, y: 1080 } },
    glut: { label: 'Glut', form: 'dot', hell: true, leben: 4, schwerkraft: -20, ausblenden: 'out', drehen: 0, wiegen: 30, funkeln: true,
      start: { count: 160, c1: '#ffb347', c2: '#ff5a1f', size: 5, speed: 70, dir: -90, spread: 25, w: 1400, h: 60, y: 1000 } },
  };
  const MAX_PARTIKEL = 600;

  /** Neue Partikeldaten für eine Ebene (ohne Position). */
  function partikelStart(vorlage, seed) {
    const d = PARTIKEL[vorlage] || PARTIKEL.funken;
    const { y, ...rest } = d.start;
    return { preset: PARTIKEL[vorlage] ? vorlage : 'funken', ...rest, seed: seed | 0 };
  }

  /**
   * Zustand aller Partikel zur lokalen Zeit t (Sekunden ab Ebenenstart).
   * Koordinaten relativ zur Ebenenmitte. Die Anzeige ist ab t = 0 bereits gefüllt.
   */
  function partikel(p, t) {
    const d = PARTIKEL[p.preset] || PARTIKEL.funken;
    const n = clamp(Math.floor(p.count), 0, MAX_PARTIKEL), aus = [];
    for (let i = 0; i < n; i++) {
      const L = d.leben * (0.6 + 0.4 * zufall(p.seed, i, 1));
      const tt = Math.max(0, t) + zufall(p.seed, i, 2) * L;
      const zyklus = Math.floor(tt / L), alter = tt - zyklus * L, k = i * 7919 + zyklus * 104729;
      const R = (j) => zufall(p.seed, k, j + 10);
      const winkel = (p.dir + (R(2) - 0.5) * 2 * p.spread) * Math.PI / 180, v = p.speed * (0.45 + 0.55 * R(3));
      const vx = Math.cos(winkel) * v, vy = Math.sin(winkel) * v;
      let x = (R(0) - 0.5) * p.w + vx * alter;
      const y = (R(1) - 0.5) * p.h + vy * alter + 0.5 * d.schwerkraft * alter * alter;
      if (d.wiegen) x += d.wiegen * Math.sin(alter * (1.3 + R(4)) * 2 + R(5) * TAU);
      const leben = alter / L;
      let a = Math.min(1, leben / 0.08) * (d.ausblenden === 'out' ? 1 - leben : Math.min(1, (1 - leben) / 0.25));
      if (d.funkeln) a *= 0.35 + 0.65 * Math.abs(Math.sin(alter * (3 + 4 * R(6)) + R(7) * TAU));
      aus.push({ x, y, s: p.size * (0.5 + R(8)), a: clamp(a, 0, 1), rot: (R(9) - 0.5) * 2 * d.drehen * alter + R(10) * TAU,
        c: R(11) < 0.5 ? p.c1 : p.c2, vx, vy: vy + d.schwerkraft * alter });
    }
    return aus;
  }

  function pruefePartikel(p) {
    return objekt(p) && Object.hasOwn(PARTIKEL, p.preset) && Number.isInteger(p.count) && p.count >= 0 && p.count <= MAX_PARTIKEL &&
      farbe(p.c1) && farbe(p.c2) && imBereich(p.size, 1, 200) && imBereich(p.speed, 0, 3000) && imBereich(p.dir, -360, 360) &&
      imBereich(p.spread, 0, 180) && imBereich(p.w, 10, 4000) && imBereich(p.h, 10, 4000) && Number.isInteger(p.seed) && p.seed >= 0 && p.seed <= 999999;
  }

  // ───────────────────────── Licht ─────────────────────────

  /** Glühradius in px zur lokalen Zeit t. t = null: Bearbeitungsansicht ohne Puls. */
  function gluehen(f, t) {
    if (!(f.glow > 0)) return 0;
    if (t == null) return f.glow;
    const puls = (f.glowPulse || 0) / 100;
    return f.glow * (1 - puls * (0.5 + 0.5 * Math.cos(TAU * f.hz * t)));
  }

  /**
   * Position des Lichtreflexes von −0,25 (vor der Ebene) bis 1,25 (dahinter)
   * oder null, wenn gerade kein Reflex läuft. Erster Durchlauf ab 0,3 s.
   */
  function glanz(f, t) {
    if (!(f.shine > 0) || t == null || t < 0.3) return null;
    const dauer = clamp(f.shine * 0.45, 0.25, 1.2), phase = (t - 0.3) % f.shine;
    return phase > dauer ? null : -0.25 + 1.5 * phase / dauer;
  }

  /** Verlauf des Reflexstreifens in Ebenenkoordinaten (Mitte = 0,0). */
  function glanzStreifen(f, u, w, h) {
    const a = f.shineAngle * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    const L = Math.abs(w * dx) + Math.abs(h * dy), mitte = -L / 2 + u * L, breite = Math.max(1, L * f.shineWidth / 100);
    return { x0: dx * (mitte - breite / 2), y0: dy * (mitte - breite / 2), x1: dx * (mitte + breite / 2), y1: dy * (mitte + breite / 2) };
  }

  // ───────────────────────── Buchstaben ─────────────────────────

  const BUCHSTABEN = { none: 'Ohne', typewriter: 'Schreibmaschine', fade: 'Einblenden', rise: 'Aufsteigen', drop: 'Fallen', zoom: 'Zoomen', spin: 'Drehen', wave: 'Welle' };
  const REIHENFOLGE = { forward: 'Vorwärts', backward: 'Rückwärts', center: 'Von der Mitte', random: 'Zufällig' };

  /** Startrang je Buchstabe. Rang × Versatz = Startzeit. */
  function raenge(reihenfolge, n) {
    const r = [];
    for (let i = 0; i < n; i++) r.push(reihenfolge === 'backward' ? n - 1 - i : reihenfolge === 'center' ? Math.abs(i - (n - 1) / 2) : i);
    if (reihenfolge === 'random') {
      const sortiert = r.slice().sort((a, b) => zufall(n, a, 5) - zufall(n, b, 5));
      sortiert.forEach((i, rang) => (r[i] = rang));
    }
    return r;
  }

  /**
   * Zustand je Buchstabe zur lokalen Zeit t.
   * @returns {Array<{a:number,dx:number,dy:number,s:number,r:number}>}
   */
  function buchstaben(f, n, t, groesse) {
    const r = raenge(f.lorder, n), aus = [];
    for (let i = 0; i < n; i++) {
      const s = { a: 1, dx: 0, dy: 0, s: 1, r: 0 };
      if (f.letters === 'wave') s.dy = -Math.sin(TAU * (f.hz * t - r[i] * 0.08)) * groesse * f.lamp / 100;
      else if (f.letters !== 'none') {
        const beginn = r[i] * f.lstep, p = clamp((t - beginn) / Math.max(0.001, f.ldur), 0, 1), e = 1 - (1 - p) ** 3;
        switch (f.letters) {
          case 'typewriter': s.a = t >= beginn ? 1 : 0; break;
          case 'fade': s.a = e; break;
          case 'rise': s.a = e; s.dy = (1 - e) * groesse * 0.6; break;
          case 'drop': s.a = e; s.dy = (e - 1) * groesse * 0.8; break;
          case 'zoom': s.a = Math.min(1, p * 3); s.s = e; break;
          case 'spin': s.a = e; s.r = (e - 1) * Math.PI; s.s = 0.4 + 0.6 * e; break;
          default: break;
        }
      }
      aus.push(s);
    }
    return aus;
  }

  // ───────────────────────── Übergänge ─────────────────────────

  const MASKEN = { wipeL: 'Wischen →', wipeR: 'Wischen ←', wipeD: 'Wischen ↓', wipeU: 'Wischen ↑', iris: 'Kreis', clock: 'Uhr', blinds: 'Jalousie' };
  const ist_maske = (m) => Object.hasOwn(MASKEN, m);

  /**
   * Sichtbarer Bereich einer Ebene für eine Maske, k = 0 (unsichtbar) … 1 (ganz).
   * Koordinaten relativ zur Ebenenmitte.
   * @returns {Array<{rect?:number[],circle?:number,wedge?:number[]}>}
   */
  function maske(modus, k, w, h) {
    k = clamp(k, 0, 1);
    const l = -w / 2, o = -h / 2;
    switch (modus) {
      case 'wipeL': return [{ rect: [l, o, w * k, h] }];
      case 'wipeR': return [{ rect: [w / 2 - w * k, o, w * k, h] }];
      case 'wipeD': return [{ rect: [l, o, w, h * k] }];
      case 'wipeU': return [{ rect: [l, h / 2 - h * k, w, h * k] }];
      case 'iris': return [{ circle: k * Math.hypot(w, h) / 2 }];
      case 'clock': return [{ wedge: [Math.hypot(w, h), k] }];
      case 'blinds': {
        const aus = [];
        for (let j = 0; j < 8; j++) aus.push({ rect: [l, o + j * h / 8, w, h / 8 * k] });
        return aus;
      }
      default: return [{ rect: [l, o, w, h] }];
    }
  }

  const FOLGE_UEBERGAENGE = { fade: 'Überblenden', push: 'Schieben', ...MASKEN, none: 'Harter Schnitt' };

  /**
   * Zeitplan für eine Bilderfolge mit n Bildern.
   * Jedes Bild ist `hold` Sekunden ganz sichtbar, der Übergang dauert `trans`.
   * Das nächste Bild liegt darüber und deckt das vorige während des Übergangs ab.
   */
  function bilderfolge(n, { hold, trans, mode, start = 0 }) {
    const T = mode === 'none' ? 0 : trans, schritt = hold + T, liste = [];
    for (let j = 0; j < n; j++) {
      const s = start + j * schritt, letzte = j === n - 1;
      liste.push({
        start: s,
        end: letzte ? s + T + hold : s + schritt + T,
        entry: mode === 'none' ? 'none' : j === 0 ? 'fade' : mode === 'push' ? 'right' : mode,
        exit: !letzte && mode === 'push' ? 'left' : 'none',
        tin: T || 1,
        tout: T || 1,
      });
    }
    return { liste, ende: start + n * schritt };
  }

  // ───────────────────────── Effektfelder und Vorlagen ─────────────────────────

  const EINTRITTE = ['none', 'fade', 'left', 'right', 'top', 'bottom', 'small', 'large', ...Object.keys(MASKEN)];

  /** Neue Felder in o.fx ab 6.1 mit Standardwert. */
  const FX6_STANDARD = Object.freeze({
    depth: 100, glow: 0, glowColor: '#ffd68d', glowPulse: 0,
    shine: 0, shineWidth: 25, shineAngle: 20, shineColor: '#ffffff',
    letters: 'none', lorder: 'forward', lstep: 0.06, ldur: 0.5, lamp: 30,
  });

  const ZAHLEN = {
    tin: [0.05, 60], tout: [0.05, 60], spin: [-720, 720], zoom: [5, 500], float: [0, 500], pulse: [0, 90], hz: [0.1, 5],
    depth: [0, 300], glow: [0, 200], glowPulse: [0, 100], shine: [0, 30], shineWidth: [5, 100], shineAngle: [-90, 90],
    lstep: [0, 2], ldur: [0.05, 5], lamp: [0, 100],
  };
  const AUSWAHL = {
    entry: EINTRITTE, exit: EINTRITTE, ease: ['soft', 'linear', 'out'], axis: ['z', 'x', 'y'],
    letters: Object.keys(BUCHSTABEN), lorder: Object.keys(REIHENFOLGE),
  };
  const FARBEN = ['glowColor', 'shineColor'];
  const NEU6 = Object.keys(FX6_STANDARD);

  function feldGueltig(k, v) {
    if (Object.hasOwn(ZAHLEN, k)) return imBereich(v, ZAHLEN[k][0], ZAHLEN[k][1]);
    if (Object.hasOwn(AUSWAHL, k)) return AUSWAHL[k].includes(v);
    if (FARBEN.includes(k)) return farbe(v);
    if (k === 'path') return v === null || (Array.isArray(v) && v.length === 4 && v.every((n) => imBereich(n, -1e6, 1e6)));
    return false;
  }

  /** Prüft nur die ab 6.1 neuen Felder eines gespeicherten o.fx. */
  function pruefeFx6(fx) {
    if (fx == null) return true;
    if (!objekt(fx)) return false;
    return NEU6.every((k) => fx[k] === undefined || feldGueltig(k, fx[k]));
  }

  const SCHLUESSEL_FELDER = ['u', 'x', 'y', 's', 'r', 'a'];
  function pruefeSchluessel(keys) {
    if (!Array.isArray(keys) || keys.length > 200) return false;
    let vorher = -1;
    for (const k of keys) {
      if (!objekt(k) || !SCHLUESSEL_FELDER.every((f) => imBereich(k[f], -1e6, 1e6))) return false;
      if (k.u < 0 || k.u > 1 || k.u <= vorher || k.a < 0 || k.a > 100 || k.s < 1 || k.s > 1000 || !VERLAEUFE.includes(k.e)) return false;
      vorher = k.u;
    }
    return true;
  }

  /**
   * Prüft eine Animationsvorlage und gibt eine bereinigte Kopie zurück.
   * Unbekannte Felder führen zum Abbruch, damit nichts Fremdes in Szenen gelangt.
   * @throws {Error}
   */
  function pruefeVorlage(v) {
    const fehler = (m) => { throw new Error('Vorlage ungültig: ' + m); };
    if (!objekt(v)) fehler('kein Objekt');
    if (typeof v.name !== 'string' || !v.name.trim() || v.name.trim().length > 60) fehler('Name');
    if (!objekt(v.fx)) fehler('Effekte');
    const fx = {};
    for (const [k, wert] of Object.entries(v.fx)) {
      if (!feldGueltig(k, wert)) fehler('Feld ' + String(k).slice(0, 20));
      fx[k] = Array.isArray(wert) ? wert.slice() : wert;
    }
    const keys = v.keys == null ? [] : v.keys;
    if (!pruefeSchluessel(keys)) fehler('Keyframes');
    if (v.span != null && !imBereich(v.span, 0.01, 60)) fehler('Spurlänge');
    return { name: v.name.trim(), fx, keys: keys.map((k) => ({ u: k.u, x: k.x, y: k.y, s: k.s, r: k.r, a: k.a, e: k.e })), span: v.span ?? null };
  }

  const DATEI_FORMAT = 'kodini-animationsvorlagen';

  /** Liest eine Vorlagendatei. Ungültige Einträge werden gezählt, nicht übernommen. */
  function pruefeVorlagenDatei(d) {
    if (!objekt(d) || d.format !== DATEI_FORMAT || d.version !== 1 || !Array.isArray(d.items) || d.items.length > 500)
      throw new Error('Keine Kodini-Vorlagendatei.');
    const gut = [];
    let schlecht = 0;
    for (const v of d.items) {
      try { gut.push(pruefeVorlage(v)); } catch { schlecht++; }
    }
    return { gut, schlecht };
  }

  function vorlagenDatei(liste) {
    return { format: DATEI_FORMAT, version: 1, items: liste.map(({ name, fx, keys, span }) => ({ name, fx, keys, span })) };
  }

  /** Mitgelieferte Vorlagen. `nurText` markiert Vorlagen, die nur bei Text wirken. */
  const VORLAGEN = [
    { id: 'b:sanft', name: 'Sanft auftauchen', fx: { entry: 'fade', tin: 0.9, exit: 'fade', tout: 0.6, zoom: 104, float: 6, hz: 0.4 } },
    { id: 'b:popup', name: 'Pop-up', fx: { entry: 'small', tin: 0.45, ease: 'out', exit: 'small', tout: 0.35, pulse: 3, hz: 0.8 } },
    { id: 'b:neon', name: 'Neon-Puls', fx: { entry: 'fade', tin: 0.5, exit: 'fade', tout: 0.5, glow: 40, glowColor: '#6dded3', glowPulse: 70, hz: 1.2 } },
    { id: 'b:gold', name: 'Goldglanz', fx: { entry: 'fade', tin: 0.6, shine: 2.5, shineWidth: 22, shineAngle: 25, shineColor: '#fff4d6', glow: 18, glowColor: '#ffd68d' } },
    { id: 'b:schreib', name: 'Schreibmaschine', nurText: true, fx: { letters: 'typewriter', lstep: 0.07, exit: 'fade', tout: 0.5 } },
    { id: 'b:steigen', name: 'Buchstaben steigen auf', nurText: true, fx: { letters: 'rise', lorder: 'forward', lstep: 0.05, ldur: 0.55, exit: 'fade', tout: 0.5 } },
    { id: 'b:welle', name: 'Textwelle', nurText: true, fx: { entry: 'fade', tin: 0.5, letters: 'wave', lamp: 25, hz: 0.8 } },
    { id: 'b:ken', name: 'Ken Burns', fx: { entry: 'fade', tin: 1, exit: 'fade', tout: 1, zoom: 115, ease: 'linear' } },
    { id: 'b:wisch', name: 'Wischen rein und raus', fx: { entry: 'wipeL', tin: 0.8, exit: 'wipeL', tout: 0.6 } },
    { id: 'b:flug', name: 'Von links einfliegen', fx: {},
      keys: [{ u: 0, x: -600, y: 0, s: 100, r: -8, a: 0, e: 'soft' }, { u: 0.25, x: 0, y: 0, s: 100, r: 0, a: 100, e: 'linear' }] },
  ].map((v) => Object.freeze({ ...v, keys: v.keys || [], span: null }));

  return {
    zufall, clamp, welle,
    KAMERA_START, kamera, kameraAktiv, kameraFuerTiefe, pruefeKamera,
    PARTIKEL, MAX_PARTIKEL, partikel, partikelStart, pruefePartikel,
    gluehen, glanz, glanzStreifen,
    BUCHSTABEN, REIHENFOLGE, raenge, buchstaben,
    MASKEN, ist_maske, maske, FOLGE_UEBERGAENGE, bilderfolge, EINTRITTE,
    FX6_STANDARD, FX_FELDER: Object.freeze({ zahlen: ZAHLEN, auswahl: AUSWAHL, farben: FARBEN }), feldGueltig, pruefeFx6, pruefeSchluessel, pruefeVorlage, pruefeVorlagenDatei, vorlagenDatei, VORLAGEN,
  };
});
