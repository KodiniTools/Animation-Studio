/*
 * Kodini Animation Studio · Etappe 7.1 · Reaktionsmatrix des Audio-Visualizers
 *
 * Reine Funktionen ohne DOM. Eine Regel verbindet eine Quelle aus der Musik
 * (Frequenzbereich oder Beat) mit einer Wirkung in der Animation.
 *
 * Abklingen braucht ein Gedächtnis. Damit das Zeichnen trotzdem nur von der
 * Zeit abhängt, wird die Hüllkurve jeder Regel einmal über das ganze Stück
 * gerechnet (huellen). Vorschau, Scrubben und MP4-Export lesen nur daraus.
 */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === 'object' && module.exports) module.exports = modul;
  else wurzel.Reaktion71 = modul;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const zahl = (n) => typeof n === 'number' && Number.isFinite(n);

  /** Quellen in der Reihenfolge der Analysespur (audio7.js BEREICHE), zuletzt der Beat. */
  const QUELLEN = Object.freeze([
    Object.freeze({ id: 'subbass', name: 'Subbass' }),
    Object.freeze({ id: 'bass', name: 'Bass' }),
    Object.freeze({ id: 'tiefmitten', name: 'Tiefmitten' }),
    Object.freeze({ id: 'mitten', name: 'Mitten' }),
    Object.freeze({ id: 'hochmitten', name: 'Hochmitten' }),
    Object.freeze({ id: 'hoehen', name: 'Höhen' }),
    Object.freeze({ id: 'gesamt', name: 'Gesamtlautstärke' }),
    Object.freeze({ id: 'beat', name: 'Erkannter Beat' }),
  ]);
  const BEAT = QUELLEN.length - 1;

  /** Wirkungen mit ihrer voreingestellten Quelle. Die Reihenfolge ist die der Hüllkurven. */
  const WIRKUNGEN = Object.freeze([
    Object.freeze({ id: 'kamera', name: 'Kameravibration', quelle: 'subbass' }),
    Object.freeze({ id: 'puls', name: 'Logo und Cover pulsieren', quelle: 'bass' }),
    Object.freeze({ id: 'hintergrund', name: 'Hintergrundbewegung', quelle: 'tiefmitten' }),
    Object.freeze({ id: 'formen', name: 'Wellen und Formen', quelle: 'mitten' }),
    Object.freeze({ id: 'reflexe', name: 'Lichtreflexe', quelle: 'hochmitten' }),
    Object.freeze({ id: 'funken', name: 'Funken und Partikel', quelle: 'hoehen' }),
    Object.freeze({ id: 'leuchten', name: 'Leuchtintensität', quelle: 'gesamt' }),
    Object.freeze({ id: 'farbe', name: 'Farbwechsel und Impuls', quelle: 'beat' }),
  ]);
  const N = WIRKUNGEN.length;
  const FARBE = N - 1;

  /** Zeitkonstanten des Abklingens in Sekunden. */
  const ABKLINGEN = Object.freeze({ schnell: 0.08, mittel: 0.22, langsam: 0.6 });
  const STAERKE_MAX = 200;
  const SCHWELLE_MAX = 90;

  /** Deterministischer Zufall 0 ≤ x < 1 aus drei ganzen Zahlen (wie effekte6.js). */
  function zufall(a, b, c) {
    let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  /** Glattes, wiederholbares Zittern im Bereich etwa −1 … 1. */
  function wackeln(u, k) {
    return (Math.sin(TAU * u + k * 1.7) + 0.6 * Math.sin(TAU * u * 2.13 + k * 4.1) + 0.35 * Math.sin(TAU * u * 3.71 + k * 2.3)) / 1.95;
  }

  /** Glattes Rauschen 0…1 in zwei Richtungen, wiederholbar. */
  function rauschen(x, y, k = 0) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = zufall(xi, yi, k), b = zufall(xi + 1, yi, k), c = zufall(xi, yi + 1, k), d = zufall(xi + 1, yi + 1, k);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }

  /** Voreinstellung: jede Wirkung folgt ihrer Quelle aus Kodinis Tabelle. */
  function standard() {
    return WIRKUNGEN.map((w) => ({ wirkung: w.id, quelle: w.quelle, an: true, staerke: 100, schwelle: 0, abklingen: 'mittel' }));
  }

  /**
   * Bringt gespeicherte Regeln in gültige Form. Fehlendes und Ungültiges wird
   * durch die Voreinstellung ersetzt, die Reihenfolge ist immer die von WIRKUNGEN.
   * @param {unknown} regeln
   * @returns {Array<{wirkung:string,quelle:string,an:boolean,staerke:number,schwelle:number,abklingen:string}>}
   */
  function pruefen(regeln) {
    const liste = Array.isArray(regeln) ? regeln : [];
    return standard().map((vor) => {
      const r = liste.find((x) => x !== null && typeof x === 'object' && x.wirkung === vor.wirkung);
      if (!r) return vor;
      return {
        wirkung: vor.wirkung,
        quelle: QUELLEN.some((q) => q.id === r.quelle) ? r.quelle : vor.quelle,
        an: typeof r.an === 'boolean' ? r.an : vor.an,
        staerke: zahl(r.staerke) ? clamp(Math.round(r.staerke), 0, STAERKE_MAX) : vor.staerke,
        schwelle: zahl(r.schwelle) ? clamp(Math.round(r.schwelle), 0, SCHWELLE_MAX) : vor.schwelle,
        abklingen: Object.hasOwn(ABKLINGEN, r.abklingen) ? r.abklingen : vor.abklingen,
      };
    });
  }

  /**
   * Hüllkurven aller Regeln über das ganze Stück.
   * @param {{rate:number,n:number,roh:Float32Array,stumm:boolean}} spur Analysespur aus audio7.js
   * @param {Array<{t:number,s:number}>} beats Ergebnis von Audio7.beats()
   * @param {unknown} regeln
   * @returns {{rate:number,n:number,werte:Float32Array,zaehler:Uint32Array,ausloeser:Int32Array,weg:Float64Array}}
   *   werte: je Analysebild ein Wert 0…2 je Wirkung; zaehler und ausloeser gehören zur
   *   Wirkung „farbe“: Anzahl bisheriger Auslöser und Bild des letzten (−1 = noch keiner).
   */
  function huellen(spur, beats, regeln) {
    const liste = pruefen(regeln), n = spur.n, rate = spur.rate, B = spur.roh.length && n ? spur.roh.length / n : 7;
    const werte = new Float32Array(n * N), zaehler = new Uint32Array(n), ausloeser = new Int32Array(n).fill(-1);
    const schlag = new Float32Array(n);
    for (const b of beats || []) {
      const i = Math.round(b.t * rate);
      if (i >= 0 && i < n && b.s > schlag[i]) schlag[i] = b.s;
    }
    const eingang = new Float32Array(n), sperre = Math.round(rate * 0.15);
    liste.forEach((r, k) => {
      if (!r.an || !r.staerke || spur.stumm) return;
      const q = QUELLEN.findIndex((x) => x.id === r.quelle), s0 = r.schwelle / 100, st = r.staerke / 100;
      const ab = 1 - Math.exp(-1 / (rate * ABKLINGEN[r.abklingen]));
      let e = 0;
      for (let i = 0; i < n; i++) {
        const s = q === BEAT ? schlag[i] : spur.roh[i * B + q];
        const x = s > s0 ? ((s - s0) / (1 - s0)) * st : 0;
        eingang[i] = x;
        e += (x - e) * (x > e ? 0.7 : ab);
        if (x === 0 && e < 0.002) e = 0; // ausgeklungen: genau null, damit Stille wirklich ruhig bleibt
        werte[i * N + k] = e;
      }
      if (k !== FARBE) return;
      // Auslöser für den Farbwechsel: jeder Beat, sonst jedes Überschreiten der halben Höhe.
      let anzahl = 0, letzter = -1;
      for (let i = 0; i < n; i++) {
        const feuert = q === BEAT ? eingang[i] > 0 : eingang[i] >= 0.5 * st && (i === 0 || eingang[i - 1] < 0.5 * st);
        if (feuert && (letzter < 0 || i - letzter >= sperre)) { anzahl++; letzter = i; }
        zaehler[i] = anzahl; ausloeser[i] = letzter;
      }
    });
    // Zurückgelegter Weg für gleichmässige Bewegungen: läuft mit der Gesamtlautstärke, in Stille nur langsam.
    const weg = new Float64Array(n + 1), G = Math.min(B, 7) - 1;
    for (let i = 0; i < n; i++) weg[i + 1] = weg[i] + (0.2 + 0.8 * (spur.stumm ? 0 : clamp(spur.roh[i * B + G], 0, 1))) / rate;
    return { rate, n, werte, zaehler, ausloeser, weg };
  }

  function stelle(h, t) {
    const x = clamp(zahl(t) ? t * h.rate : 0, 0, Math.max(0, h.n - 1));
    const i = Math.floor(x);
    return { i, j: Math.min(h.n - 1, i + 1), f: x - i };
  }

  /**
   * Werte aller Wirkungen zur Zeit t, linear zwischen den Analysebildern.
   * @returns {number[]} ein Wert 0…2 je Eintrag in WIRKUNGEN
   */
  function werte(h, t) {
    const aus = new Array(N).fill(0);
    if (!h || !h.n) return aus;
    const { i, j, f } = stelle(h, t);
    for (let k = 0; k < N; k++) aus[k] = h.werte[i * N + k] * (1 - f) + h.werte[j * N + k] * f;
    return aus;
  }

  /**
   * Weg der gleichmässigen Bewegung bis zur Zeit t in Sekunden: bei voller Lautstärke
   * eine Sekunde je Sekunde, in Stille ein Fünftel. Ohne Hüllkurven die Zeit selbst.
   */
  function weg(h, t) {
    if (!h || !h.n || !h.weg) return zahl(t) ? t : 0;
    const x = clamp(zahl(t) ? t * h.rate : 0, 0, h.n), i = Math.min(h.n - 1, Math.floor(x));
    return h.weg[i] + (h.weg[i + 1] - h.weg[i]) * (x - i);
  }

  /**
   * Stand des Farbwechsels zur Zeit t.
   * @returns {{nummer:number,seit:number}} Anzahl der Auslöser bis t und Sekunden seit dem letzten (Infinity = keiner)
   */
  function farbstand(h, t) {
    if (!h || !h.n) return { nummer: 0, seit: Infinity };
    const i = clamp(Math.floor((zahl(t) ? t : 0) * h.rate + 1e-6), 0, h.n - 1);
    const a = h.ausloeser[i];
    return { nummer: h.zaehler[i], seit: a < 0 ? Infinity : Math.max(0, t - a / h.rate) };
  }

  /**
   * Anzahl neuer Partikel in einem Analysebild: Menge mal Wert, der Rest wird
   * mit festem Zufall auf- oder abgerundet (gleiches Bild, gleiche Anzahl).
   */
  function anzahl(menge, i, kanal = 0) {
    if (!(menge > 0)) return 0;
    const g = Math.floor(menge);
    return g + (zufall(i, kanal, 7919) < menge - g ? 1 : 0);
  }

  return {
    QUELLEN, WIRKUNGEN, ABKLINGEN, STAERKE_MAX, SCHWELLE_MAX,
    zufall, wackeln, rauschen, standard, pruefen, huellen, werte, weg, farbstand, anzahl,
  };
});
