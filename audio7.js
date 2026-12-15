/*
 * Kodini Animation Studio · Etappe 7.0 · Rechenmodul für den Audio-Visualizer
 *
 * Reine Funktionen ohne DOM. Die Seite visualizer.html zeichnet damit,
 * die Tests (test/audio7.test.cjs) prüfen sie in Node.
 *
 * Grundsatz: Die Musik wird einmal zu einer Analysespur verrechnet (ein
 * Datensatz je 1/60 s). Vorschau, Scrubben und MP4-Export lesen danach nur
 * noch diese Spur zur Bildzeit. Gleiche Zeit ergibt deshalb immer dasselbe
 * Bild, auch die Glättung ist vorberechnet.
 */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === 'object' && module.exports) module.exports = modul;
  else wurzel.Audio7 = modul;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const zahl = (n) => typeof n === 'number' && Number.isFinite(n);

  /** Analysebilder je Sekunde. */
  const RATE = 60;
  /** Fensterlänge der FFT in Samples (bei 48 kHz rund 85 ms, 11,7 Hz je Bin). */
  const FFT_N = 4096;
  /** Anzahl der Spektrumwerte je Analysebild (logarithmisch 30 Hz bis 16 kHz). */
  const SPEKTRUM_N = 64;
  const SPEKTRUM_VON = 30;
  const SPEKTRUM_BIS = 16000;
  /** Abtastrate, in die der Tonimport (/ton) alle Dateien wandelt. */
  const SAMPLE_RATE = 48000;
  /** Auswahlknöpfe für die Dauer des Ausschnitts in Sekunden. */
  const DAUERN = Object.freeze([15, 20, 30, 60]);
  const DAUER_MAX = 60;
  const BLENDE_MAX = 5;

  /** Frequenzbereiche der Analysespur. Der letzte ist die Gesamtlautstärke. */
  const BEREICHE = Object.freeze([
    Object.freeze({ id: 'subbass', name: 'Subbass', von: 20, bis: 60 }),
    Object.freeze({ id: 'bass', name: 'Bass', von: 60, bis: 250 }),
    Object.freeze({ id: 'tiefmitten', name: 'Tiefmitten', von: 250, bis: 500 }),
    Object.freeze({ id: 'mitten', name: 'Mitten', von: 500, bis: 2000 }),
    Object.freeze({ id: 'hochmitten', name: 'Hochmitten', von: 2000, bis: 6000 }),
    Object.freeze({ id: 'hoehen', name: 'Höhen', von: 6000, bis: 16000 }),
    Object.freeze({ id: 'gesamt', name: 'Gesamtlautstärke', von: 20, bis: 16000 }),
  ]);
  const B = BEREICHE.length;
  const GESAMT = B - 1;
  /** Anteil eines Nachbarbereichs, der als Streuung des Fensters gilt (−24 dB). */
  const STREUUNG = 0.06;

  // ───────────────────────── FFT ─────────────────────────

  const tabellen = new Map();
  function tabelle(n) {
    let t = tabellen.get(n);
    if (t) return t;
    if (!Number.isInteger(n) || n < 2 || (n & (n - 1)) !== 0) throw Error('FFT-Länge muss eine Zweierpotenz sein.');
    const bits = Math.log2(n);
    const rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >>> b) & 1) << (bits - 1 - b);
      rev[i] = r;
    }
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      cos[i] = Math.cos((TAU * i) / n);
      sin[i] = Math.sin((TAU * i) / n);
    }
    t = { rev, cos, sin };
    tabellen.set(n, t);
    return t;
  }

  /**
   * Schnelle Fourier-Transformation an Ort und Stelle.
   * @param {Float64Array|Float32Array} re Realteil, Länge Zweierpotenz
   * @param {Float64Array|Float32Array} im Imaginärteil, gleiche Länge
   */
  function fft(re, im) {
    const n = re.length;
    if (im.length !== n) throw Error('Real- und Imaginärteil müssen gleich lang sein.');
    const { rev, cos, sin } = tabelle(n);
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let k = 0, w = 0; k < half; k++, w += step) {
          const a = start + k, b = a + half;
          const xr = re[b] * cos[w] + im[b] * sin[w];
          const xi = im[b] * cos[w] - re[b] * sin[w];
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  }

  /** Blackman-Harris-Fenster: sehr geringe Nebenkeulen, saubere Bereichstrennung. */
  function fenster(n) {
    const w = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const x = (TAU * i) / n;
      w[i] = 0.35875 - 0.48829 * Math.cos(x) + 0.14128 * Math.cos(2 * x) - 0.01168 * Math.cos(3 * x);
    }
    return w;
  }

  // ───────────────────────── Analyse ─────────────────────────

  /** Wert an der Stelle q (0…1) der sortierten Werte. */
  function quantil(werte, q) {
    if (!werte.length) return 0;
    const s = Float32Array.from(werte).sort();
    return s[clamp(Math.round(q * (s.length - 1)), 0, s.length - 1)];
  }

  /**
   * Beginnt eine Analyse. Mit analyseSchritt() in Portionen rechnen (die
   * Oberfläche bleibt bedienbar) und mit analyseEnde() abschliessen.
   * @param {Float32Array} samples Mono-Signal, Werte −1…1
   * @param {number} sampleRate z. B. 48000
   */
  function analyseStart(samples, sampleRate) {
    if (!samples || !zahl(samples.length)) throw Error('Tonsignal fehlt.');
    if (!zahl(sampleRate) || sampleRate < 8000 || sampleRate > 192000) throw Error('Abtastrate ungültig.');
    const dauer = samples.length / sampleRate;
    const n = samples.length ? Math.floor(dauer * RATE) + 1 : 0;
    const w = fenster(FFT_N);
    let sum = 0, sum2 = 0;
    for (let i = 0; i < FFT_N; i++) { sum += w[i]; sum2 += w[i] * w[i]; }
    const binHz = sampleRate / FFT_N, nyquist = FFT_N / 2 - 1;
    const bereiche = BEREICHE.map((b) => ({
      a: clamp(Math.ceil(b.von / binHz), 1, nyquist),
      b: clamp(Math.ceil(b.bis / binHz) - 1, 1, nyquist),
    }));
    const kanten = [];
    for (let j = 0; j <= SPEKTRUM_N; j++) kanten.push((SPEKTRUM_VON * Math.pow(SPEKTRUM_BIS / SPEKTRUM_VON, j / SPEKTRUM_N)) / binHz);
    return {
      samples, sampleRate, dauer, n, i: 0, w, sum, sum2, binHz, nyquist, bereiche, kanten,
      re: new Float64Array(FFT_N), im: new Float64Array(FFT_N), mag: new Float64Array(FFT_N / 2),
      amp: new Float32Array(n * B), spek: new Float32Array(n * SPEKTRUM_N),
      streu: new Float64Array(B),
    };
  }

  /**
   * Rechnet höchstens `anzahl` weitere Analysebilder.
   * @returns {boolean} true, wenn alle Bilder gerechnet sind
   */
  function analyseSchritt(z, anzahl = Infinity) {
    const { samples, sampleRate, w, re, im, mag, nyquist } = z;
    const ende = Math.min(z.n, z.i + anzahl), len = samples.length;
    for (; z.i < ende; z.i++) {
      const i = z.i, start = Math.round((i * sampleRate) / RATE) - FFT_N / 2;
      for (let j = 0; j < FFT_N; j++) {
        const p = start + j;
        re[j] = p >= 0 && p < len ? samples[p] * w[j] : 0;
        im[j] = 0;
      }
      fft(re, im);
      for (let k = 1; k <= nyquist; k++) mag[k] = re[k] * re[k] + im[k] * im[k];
      // Bereichspegel: Amplitude eines Sinustons mit gleicher Leistung.
      for (let b = 0; b < B; b++) {
        let s = 0;
        for (let k = z.bereiche[b].a; k <= z.bereiche[b].b; k++) s += mag[k];
        z.amp[i * B + b] = Math.sqrt((4 * s) / (FFT_N * z.sum2));
      }
      // Ein Ton nahe einer Bereichsgrenze streut in den Nachbarbereich (Fensterbreite).
      // Dieser Anteil wird abgezogen, sonst zieht die Normierung ihn auf volle Höhe.
      for (let b = 0; b < GESAMT; b++) z.streu[b] = STREUUNG * Math.max(b ? z.amp[i * B + b - 1] : 0, b < GESAMT - 1 ? z.amp[i * B + b + 1] : 0);
      for (let b = 0; b < GESAMT; b++) z.amp[i * B + b] = Math.max(0, z.amp[i * B + b] - z.streu[b]);
      // Spektrum: Spitzenwert je logarithmischem Band, mit 3 dB je Oktave angehoben.
      for (let j = 0; j < SPEKTRUM_N; j++) {
        const k0 = z.kanten[j], k1 = z.kanten[j + 1];
        let m = 0;
        if (Math.floor(k1) < Math.ceil(k0)) {
          const kc = clamp((k0 + k1) / 2, 1, nyquist - 1), u = Math.floor(kc), f = kc - u;
          m = Math.sqrt(mag[u]) * (1 - f) + Math.sqrt(mag[u + 1]) * f;
        } else {
          for (let k = Math.max(1, Math.ceil(k0)); k <= Math.min(nyquist, Math.floor(k1)); k++) if (mag[k] > m) m = mag[k];
          m = Math.sqrt(m);
        }
        const hz = ((k0 + k1) / 2) * z.binHz;
        z.spek[i * SPEKTRUM_N + j] = ((2 * m) / z.sum) * Math.sqrt(hz / 1000);
      }
    }
    return z.i >= z.n;
  }

  function glaetten(ziel, quelle, n, breite, auf, ab) {
    for (let k = 0; k < breite; k++) {
      let s = 0;
      for (let i = 0; i < n; i++) {
        const v = quelle[i * breite + k];
        s += (v - s) * (v > s ? auf : ab);
        ziel[i * breite + k] = s;
      }
    }
  }

  /**
   * Schliesst die Analyse ab: Normierung auf das Stück, Glättung, Anschlagskurve, Tempo.
   * @returns {{rate:number,n:number,dauer:number,roh:Float32Array,glatt:Float32Array,spektrum:Uint8Array,anschlag:Float32Array,bpm:number,versatz:number,stumm:boolean}}
   */
  function analyseEnde(z) {
    if (z.i < z.n) throw Error('Analyse ist noch nicht fertig.');
    const n = z.n;
    const roh = new Float32Array(n * B), glatt = new Float32Array(n * B);
    const spektrum = new Uint8Array(n * SPEKTRUM_N), anschlag = new Float32Array(n);
    // Bezugspegel je Bereich: der Wert, den nur 2 % der Bilder übertreffen.
    const bezug = [];
    const spalte = new Float32Array(n);
    for (let b = 0; b < B; b++) {
      for (let i = 0; i < n; i++) spalte[i] = z.amp[i * B + b];
      bezug.push(quantil(spalte, 0.98));
    }
    const lautester = Math.max(...bezug.slice(0, GESAMT));
    const stumm = !(lautester > 1e-4);
    if (!stumm) {
      // Sehr leise Bereiche werden nicht auf volle Höhe gezogen (Rauschen bleibt unten).
      const boden = lautester * 0.05;
      for (let b = 0; b < B; b++) {
        const r = Math.max(bezug[b], boden);
        for (let i = 0; i < n; i++) roh[i * B + b] = clamp(z.amp[i * B + b] / r, 0, 1);
      }
      glaetten(glatt, roh, n, B, 0.65, 0.14);
      const schritt = Math.max(1, Math.floor(z.spek.length / 200000));
      const probe = [];
      for (let i = 0; i < z.spek.length; i += schritt) probe.push(z.spek[i]);
      const ref = Math.max(quantil(probe, 0.995), 1e-6);
      const s0 = new Float32Array(z.spek.length), s1 = new Float32Array(z.spek.length);
      for (let i = 0; i < z.spek.length; i++) s0[i] = Math.pow(clamp(z.spek[i] / ref, 0, 1), 0.7);
      glaetten(s1, s0, n, SPEKTRUM_N, 0.7, 0.2);
      for (let i = 0; i < s1.length; i++) spektrum[i] = Math.round(s1[i] * 255);
      // Anschlagskurve: Zuwachs des Spektrums von Bild zu Bild, unabhängig vom Pegel des Stücks.
      const vorher = new Float32Array(SPEKTRUM_N);
      for (let i = 0; i < n; i++) {
        let fluss = 0;
        for (let j = 0; j < SPEKTRUM_N; j++) {
          const c = Math.log1p((50 * z.spek[i * SPEKTRUM_N + j]) / ref), d = c - vorher[j];
          if (d > 0) fluss += d;
          vorher[j] = c;
        }
        anschlag[i] = fluss;
      }
      // Untergrenze 1: Ein gleichmässiger Ton ohne Anschläge ergibt keine Beats.
      const fr = Math.max(quantil(anschlag, 0.98), 1);
      for (let i = 0; i < n; i++) anschlag[i] /= fr;
    }
    const spur = { rate: RATE, n, dauer: z.dauer, roh, glatt, spektrum, anschlag, bpm: 0, versatz: (0.25 * FFT_N) / z.sampleRate, stumm };
    spur.bpm = stumm ? 0 : tempo(spur);
    return spur;
  }

  /** Vollständige Analyse in einem Aufruf (für Tests und kurze Signale). */
  function analyse(samples, sampleRate) {
    const z = analyseStart(samples, sampleRate);
    analyseSchritt(z);
    return analyseEnde(z);
  }

  /** Tempo in BPM (60…200) aus der Selbstähnlichkeit der Anschlagskurve, 0 wenn unklar. */
  function tempo(spur) {
    const o = spur.anschlag, n = spur.n, r = spur.rate;
    const von = Math.floor((r * 60) / 200), bis = Math.ceil((r * 60) / 60);
    if (n < bis * 4) return 0;
    let mittel = 0;
    for (let i = 0; i < n; i++) mittel += Math.min(o[i], 4);
    mittel /= n;
    const kor = (lag) => {
      let s = 0;
      for (let i = lag; i < n; i++) s += (Math.min(o[i], 4) - mittel) * (Math.min(o[i - lag], 4) - mittel);
      return s / (n - lag);
    };
    const eigen = kor(0);
    if (!(eigen > 1e-9)) return 0;
    let best = 0, bestLag = 0;
    const werte = new Map();
    for (let lag = von - 1; lag <= bis + 1; lag++) werte.set(lag, kor(lag));
    for (let lag = von; lag <= bis; lag++) {
      const v = werte.get(lag);
      if (v < werte.get(lag - 1) || v < werte.get(lag + 1)) continue;
      // Bei gleich starken Vielfachen gewinnt das Tempo näher an 120 BPM.
      const oktaven = Math.log2((60 * r) / lag / 120);
      const g = v * Math.exp(-0.5 * oktaven * oktaven);
      if (g > best) { best = g; bestLag = lag; }
    }
    if (!bestLag || werte.get(bestLag) < eigen * 0.08) return 0;
    const a = werte.get(bestLag - 1), b = werte.get(bestLag), c = werte.get(bestLag + 1);
    const nenner = a - 2 * b + c;
    const fein = bestLag + (nenner < 0 ? clamp((0.5 * (a - c)) / nenner, -0.5, 0.5) : 0);
    return Math.round((600 * r) / fein) / 10;
  }

  /**
   * Beats aus der Anschlagskurve.
   * @param {object} spur Analysespur
   * @param {number} [empfindlichkeit] 0 (nur starke Schläge) … 1 (auch schwache)
   * @returns {Array<{t:number,s:number}>} Zeit in Sekunden und Stärke 0…1, aufsteigend
   */
  function beats(spur, empfindlichkeit = 0.5) {
    const o = spur.anschlag, n = spur.n, r = spur.rate;
    if (spur.stumm || !n) return [];
    const e = clamp(zahl(empfindlichkeit) ? empfindlichkeit : 0.5, 0, 1);
    const faktor = 2.6 - 2.1 * e, sockel = 0.3 - 0.24 * e;
    const halb = Math.round(r * 0.4), nah = Math.round(r * 0.05), abstand = r * 0.18;
    const summe = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) summe[i + 1] = summe[i] + Math.min(o[i], 4);
    const liste = [];
    for (let i = 0; i < n; i++) {
      const v = o[i];
      if (v < sockel) continue;
      const a = Math.max(0, i - halb), b = Math.min(n, i + halb + 1);
      if (v < ((summe[b] - summe[a]) / (b - a)) * faktor + sockel) continue;
      let spitze = true;
      for (let j = Math.max(0, i - nah); j <= Math.min(n - 1, i + nah) && spitze; j++) if (o[j] > v || (o[j] === v && j < i)) spitze = false;
      if (!spitze) continue;
      const letzter = liste[liste.length - 1];
      if (letzter && i - letzter.i < abstand) {
        if (v > letzter.v) liste[liste.length - 1] = { i, v };
        continue;
      }
      liste.push({ i, v });
    }
    return liste.map((x) => ({ t: Math.min(spur.dauer, x.i / r + spur.versatz), s: clamp(x.v / 2, 0.15, 1) }));
  }

  /**
   * Abklingender Impuls des letzten Beats zur Zeit t (0…1).
   * @param {Array<{t:number,s:number}>} liste Ergebnis von beats()
   * @param {number} t Sekunden ab Beginn des Stücks
   * @param {number} [abkling] Zeitkonstante in Sekunden
   */
  function beatPuls(liste, t, abkling = 0.22) {
    let a = 0, b = liste.length - 1, k = -1;
    while (a <= b) {
      const m = (a + b) >> 1;
      if (liste[m].t <= t) { k = m; a = m + 1; } else b = m - 1;
    }
    return k < 0 ? 0 : liste[k].s * Math.exp(-(t - liste[k].t) / Math.max(abkling, 0.01));
  }

  // ───────────────────────── Werte zur Zeit t ─────────────────────────

  function stelle(spur, t) {
    const x = clamp(zahl(t) ? t * spur.rate : 0, 0, Math.max(0, spur.n - 1));
    const i = Math.floor(x);
    return { i, j: Math.min(spur.n - 1, i + 1), f: x - i };
  }

  /**
   * Bereichswerte zur Zeit t, linear zwischen den Analysebildern.
   * @param {object} spur Analysespur
   * @param {number} t Sekunden ab Beginn des Stücks
   * @param {boolean} [rohwerte] true für ungeglättete Werte
   * @returns {number[]} ein Wert 0…1 je Eintrag in BEREICHE
   */
  function baender(spur, t, rohwerte = false) {
    const q = rohwerte ? spur.roh : spur.glatt, aus = new Array(B).fill(0);
    if (!spur.n) return aus;
    const { i, j, f } = stelle(spur, t);
    for (let b = 0; b < B; b++) aus[b] = q[i * B + b] * (1 - f) + q[j * B + b] * f;
    return aus;
  }

  /**
   * Spektrum zur Zeit t.
   * @param {Float32Array} [aus] Zielfeld der Länge SPEKTRUM_N
   * @returns {Float32Array} SPEKTRUM_N Werte 0…1, tiefe Frequenzen zuerst
   */
  function spektrum(spur, t, aus = new Float32Array(SPEKTRUM_N)) {
    if (!spur.n) return aus.fill(0);
    const { i, j, f } = stelle(spur, t);
    for (let k = 0; k < SPEKTRUM_N; k++) aus[k] = (spur.spektrum[i * SPEKTRUM_N + k] * (1 - f) + spur.spektrum[j * SPEKTRUM_N + k] * f) / 255;
    return aus;
  }

  // ───────────────────────── Ausschnitt, Blenden, Wellenform ─────────────────────────

  /**
   * Lautstärke 0…1 der Ein- und Ausblendung, linear wie der FFmpeg-Filter afade.
   * @param {number} t Sekunden ab Beginn des Ausschnitts
   */
  function blende(t, dauer, ein, aus) {
    let g = 1;
    if (ein > 0) g = Math.min(g, t / ein);
    if (aus > 0) g = Math.min(g, (dauer - t) / aus);
    return clamp(g, 0, 1);
  }

  /**
   * Bringt einen Ausschnitt in gültige Grenzen.
   * @param {{start?:number,dauer?:number,ein?:number,aus?:number}} a Wünsche in Sekunden
   * @param {number} gesamt Länge des Stücks in Sekunden
   * @returns {{start:number,dauer:number,ein:number,aus:number,startSample:number}}
   */
  function ausschnitt(a, gesamt) {
    if (!zahl(gesamt) || gesamt < 1) throw Error('Das Stück ist kürzer als 1 Sekunde.');
    const w = a || {};
    const dauer = clamp(Math.round(zahl(w.dauer) ? w.dauer : 30), 1, Math.min(DAUER_MAX, Math.floor(gesamt)));
    const startSample = Math.round(clamp(zahl(w.start) ? w.start : 0, 0, gesamt - dauer) * SAMPLE_RATE);
    let ein = clamp(zahl(w.ein) ? w.ein : 0, 0, BLENDE_MAX), aus = clamp(zahl(w.aus) ? w.aus : 0, 0, BLENDE_MAX);
    if (ein + aus > dauer) { const f = dauer / (ein + aus); ein *= f; aus *= f; }
    const runden = (x) => Math.round(x * 100) / 100;
    return { start: startSample / SAMPLE_RATE, dauer, ein: runden(ein), aus: runden(aus), startSample };
  }

  /**
   * Kleinster und grösster Wert je Spalte für die Wellenformanzeige.
   * @returns {Float32Array} 2 Werte je Spalte: Minimum, Maximum
   */
  function huellkurve(samples, spalten) {
    const aus = new Float32Array(Math.max(0, spalten) * 2), len = samples.length;
    for (let x = 0; x < spalten; x++) {
      const a = Math.floor((x * len) / spalten), b = Math.max(a + 1, Math.floor(((x + 1) * len) / spalten));
      let lo = 0, hi = 0;
      for (let i = a; i < b && i < len; i++) { const v = samples[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      aus[x * 2] = lo; aus[x * 2 + 1] = hi;
    }
    return aus;
  }

  /**
   * Ausschnitt des Tonsignals zur Zeit t für die Wellenform-Darstellung (Etappe 7.1).
   * Der Ausschnitt beginnt am nächsten Nulldurchgang nach oben, damit die Linie ruhig steht.
   * @param {Float32Array} samples Mono-Signal
   * @param {number} t Sekunden ab Beginn des Stücks (Mitte des Ausschnitts)
   * @param {number} punkte Anzahl der Werte
   * @param {Float32Array} [aus] Zielfeld
   * @param {number} [spanne] Länge des Ausschnitts in Sekunden
   * @returns {Float32Array} `punkte` Werte −1…1, ausserhalb des Stücks 0
   */
  function welle(samples, sampleRate, t, punkte, aus, spanne = 0.03) {
    const ziel = aus || new Float32Array(punkte), len = samples ? samples.length : 0;
    if (!len) return ziel.fill(0);
    const breite = spanne * sampleRate, such = Math.round(sampleRate * 0.012);
    let start = Math.round((zahl(t) ? t : 0) * sampleRate - breite / 2);
    for (let i = Math.max(1, start); i < start + such && i < len; i++) {
      if (samples[i - 1] <= 0 && samples[i] > 0) { start = i; break; }
    }
    for (let p = 0; p < punkte; p++) {
      const x = start + (punkte > 1 ? p / (punkte - 1) : 0) * breite, i = Math.floor(x), f = x - i;
      ziel[p] = i >= 0 && i + 1 < len ? samples[i] * (1 - f) + samples[i + 1] * f : 0;
    }
    return ziel;
  }

  /** Zeit als m:ss,d für Anzeigen. */
  function zeitText(t) {
    const z = Math.max(0, Math.round((zahl(t) ? t : 0) * 10)), m = Math.floor(z / 600), s = Math.floor((z % 600) / 10);
    return m + ':' + String(s).padStart(2, '0') + ',' + (z % 10);
  }

  return {
    RATE, FFT_N, SPEKTRUM_N, SAMPLE_RATE, DAUERN, DAUER_MAX, BLENDE_MAX, BEREICHE,
    fft, fenster, quantil, analyseStart, analyseSchritt, analyseEnde, analyse, tempo, beats, beatPuls,
    baender, spektrum, blende, ausschnitt, huellkurve, welle, zeitText,
  };
});
