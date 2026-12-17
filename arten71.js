/*
 * Kodini Animation Studio · Etappe 7.1 · Zeichenfunktionen des Audio-Visualizers
 *
 * bild(c, t, K) zeichnet ein vollständiges Bild zur Zeit t (Format aus K.S.format,
 * Etappe 7.3: 1920 × 1080, 1080 × 1920 oder 1080 × 1080; K.q = 2 rechnet in 4K)
 * (Sekunden ab Beginn des Ausschnitts). Es gibt keinen Zustand zwischen den
 * Bildern: gleiche Zeit und gleiche Einstellungen ergeben dasselbe Bild.
 * Darauf beruhen Vorschau, Scrubben und MP4-Export.
 *
 * K = { A, R, S, spur, beats, mono, rate, spitze, huellen, bilder, gpu, G, halb }
 *   A, R     Module Audio7 und Reaktion71
 *   S        Einstellungen der Seite
 *   spur     Analysespur, beats Liste der Beats, huellen Hüllkurven der Regeln
 *   mono     Tonsignal (für Audio Waveform), rate Abtastrate, spitze grösster Betrag
 *   bilder   { bg, logo, cover } als ImageBitmap oder null
 *   gpu, G   ab 7.2: WebGL2-Fläche und Modul Gpu72 (fehlen sie, zeigen GPU-Arten Spectrum Bars)
 *   halb     ab 7.2: GPU-Ebene in halber Auflösung rechnen (nur laufende Vorschau)
 *
 * Partikel und Funken entstehen je Analysebild in fester Anzahl mit festem
 * Zufall. Zur Bildzeit werden die Partikel der letzten Sekunden per Formel
 * platziert, nichts wird von Bild zu Bild mitgezählt.
 */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === 'object' && module.exports) module.exports = modul;
  else wurzel.Arten71 = modul;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  /** Etappe 7.3 · Formate. Die kurze Seite misst immer 1080, deshalb gelten alle festen Masse der Arten weiter. */
  const FORMATE = Object.freeze([
    Object.freeze({ id: 'quer', name: 'Querformat 16:9', w: 1920, h: 1080 }),
    Object.freeze({ id: 'hoch', name: 'Hochformat 9:16', w: 1080, h: 1920 }),
    Object.freeze({ id: 'quadrat', name: 'Quadrat 1:1', w: 1080, h: 1080 }),
  ]);
  const format = (id) => FORMATE.find((f) => f.id === id) || FORMATE[0];
  // Masse des Bildes, das gerade gezeichnet wird. bild() setzt sie zu Beginn jedes Bildes;
  // zwischen zwei Bildern trägt das Modul keinen Zustand. Q ist der Massstab der Zeichenfläche
  // (1 = Full HD, 2 = 4K). Schatten rechnet der Browser in Pixeln der Fläche, deshalb × Q.
  let W = 1920, H = 1080, Q = 1;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const ARTEN = Object.freeze([
    Object.freeze({ id: 'balken', name: 'Spectrum Bars' }),
    Object.freeze({ id: 'kreis', name: 'Circular Spectrum' }),
    Object.freeze({ id: 'welle', name: 'Audio Waveform' }),
    Object.freeze({ id: 'vinyl', name: 'Vinyl Record' }),
    Object.freeze({ id: 'partikel', name: 'Particle Explosion' }),
    Object.freeze({ id: 'feuer', name: 'Fire & Sparks' }),
    Object.freeze({ id: 'formen', name: 'Geometric Motion' }),
    // Etappe 7.2 · Arten, die gpu72.js auf der Grafikkarte rechnet (Shader in shader72.js)
    Object.freeze({ id: 'gpuTunnel', name: 'Neon Tunnel', gpu: true }),
    Object.freeze({ id: 'gpuGalaxy', name: 'Galaxy', gpu: true }),
    Object.freeze({ id: 'gpuLiquid', name: 'Liquid Motion', gpu: true }),
    Object.freeze({ id: 'gpuLandscape', name: 'Audio Landscape', gpu: true }),
    Object.freeze({ id: 'gpuElectric', name: 'Electric Energy', gpu: true }),
    Object.freeze({ id: 'gpuWaves', name: 'Neon Waves', gpu: true }),
    Object.freeze({ id: 'gpuEqualizer', name: '3D Equalizer', gpu: true }),
  ]);

  /** Farbvorlagen: Hintergrund oben/unten und Farbpaare (Balken unten/oben) für den Farbwechsel. */
  const VORLAGEN = Object.freeze({
    gold: { name: 'Gold', bg: ['#0b0a10', '#231405'], farben: [['#ffb347', '#ffe9b8'], ['#ff8a3c', '#ffd9a0'], ['#ffd24a', '#fff3c4']] },
    neon: { name: 'Neon', bg: ['#05010f', '#12052b'], farben: [['#00e5ff', '#b388ff'], ['#ff3df2', '#7cf7ff'], ['#39ff88', '#e6ff6a']] },
    eis: { name: 'Eis', bg: ['#020a14', '#0a2238'], farben: [['#6fb8ff', '#e8f6ff'], ['#8ad7e8', '#ffffff'], ['#a6a8ff', '#e6e9ff']] },
  });

  const BILD_POSITIONEN = Object.freeze([
    Object.freeze({ id: 'mitte', name: 'Mitte' }),
    Object.freeze({ id: 'oben-links', name: 'Oben links' }),
    Object.freeze({ id: 'oben-rechts', name: 'Oben rechts' }),
    Object.freeze({ id: 'unten-links', name: 'Unten links' }),
    Object.freeze({ id: 'unten-rechts', name: 'Unten rechts' }),
  ]);
  const TEXT_POSITIONEN = Object.freeze([
    Object.freeze({ id: 'unten-links', name: 'Unten links' }),
    Object.freeze({ id: 'unten-mitte', name: 'Unten Mitte' }),
    Object.freeze({ id: 'oben-mitte', name: 'Oben Mitte' }),
  ]);
  const KAMERAS = Object.freeze([
    Object.freeze({ id: 'aus', name: 'Aus' }),
    Object.freeze({ id: 'hinein', name: 'Langsam hinein' }),
    Object.freeze({ id: 'heraus', name: 'Langsam heraus' }),
  ]);

  // ───────────────────────── Farben ─────────────────────────

  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mische = (a, b, f) => [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
  const css = (f, alpha = 1) => (alpha >= 1 ? 'rgb(' + f[0] + ',' + f[1] + ',' + f[2] + ')' : 'rgba(' + f[0] + ',' + f[1] + ',' + f[2] + ',' + alpha + ')');

  /** Farbpaare für den Farbwechsel: zuerst die eingestellten Farben, dann die übrigen der Vorlage. */
  function palette(S) {
    const v = VORLAGEN[S.vorlage];
    const paare = v ? [[S.c1, S.c2], ...v.farben.slice(1)] : [[S.c1, S.c2], [S.c2, S.c1]];
    return paare.map((p) => [rgb(p[0]), rgb(p[1])]);
  }

  /** Aktuelles Farbpaar: springt bei jedem Auslöser weiter, mit kurzem Überblenden. */
  function farben(K, T) {
    const p = palette(K.S), stand = K.huellen ? K.R.farbstand(K.huellen, T) : { nummer: 0, seit: Infinity };
    const jetzt = p[stand.nummer % p.length];
    if (!stand.nummer || stand.seit >= 0.12) return jetzt;
    const davor = p[(stand.nummer - 1) % p.length], f = stand.seit / 0.12;
    return [mische(davor[0], jetzt[0], f), mische(davor[1], jetzt[1], f)];
  }

  // ───────────────────────── Bilder und Text ─────────────────────────

  /** Zeichnet ein Bild bildfüllend in ein Rechteck (Überstand wird beschnitten, nichts verzerrt). */
  function fuellend(c, bild, x, y, w, h) {
    const f = Math.max(w / bild.width, h / bild.height), sw = w / f, sh = h / f;
    c.drawImage(bild, (bild.width - sw) / 2, (bild.height - sh) / 2, sw, sh, x, y, w, h);
  }

  function ecke(pos, w, h) {
    const rand = 70;
    if (pos === 'mitte') return [W / 2, H / 2];
    return [pos.endsWith('links') ? rand + w / 2 : W - rand - w / 2, pos.startsWith('oben') ? rand + h / 2 : H - rand - h / 2];
  }

  /** Logo: ganzes Bild im Seitenverhältnis, grösste Seite = Anteil der kurzen Bildseite. */
  function logo(c, bild, pos, groesse, skala) {
    const m = (Math.min(W, H) * groesse) / 100, f = m / Math.max(bild.width, bild.height), w = bild.width * f, h = bild.height * f;
    const [x, y] = ecke(pos, w, h);
    c.drawImage(bild, x - (w * skala) / 2, y - (h * skala) / 2, w * skala, h * skala);
  }

  /** Cover: Quadrat mit runden Ecken und Schatten. */
  function cover(c, bild, pos, groesse, skala) {
    const s = (Math.min(W, H) * groesse) / 100, [x, y] = ecke(pos, s, s), k = s * skala;
    c.save();
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = Q * 40; c.shadowOffsetY = Q * 14;
    c.beginPath(); c.roundRect(x - k / 2, y - k / 2, k, k, k * 0.045); c.fillStyle = '#000'; c.fill();
    c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.clip(); fuellend(c, bild, x - k / 2, y - k / 2, k, k);
    c.restore();
  }

  function kuerzen(c, text, breite) {
    if (c.measureText(text).width <= breite) return text;
    let t = text;
    while (t.length > 1 && c.measureText(t + '…').width > breite) t = t.slice(0, -1);
    return t.trimEnd() + '…';
  }

  /** Titel und Interpret. Lange Texte werden erst verkleinert, dann gekürzt. */
  function text(c, t, S) {
    const titel = (S.titel || '').trim(), interpret = (S.interpret || '').trim();
    if (!titel && !interpret) return;
    const alpha = S.textAb > 0 ? clamp((t - S.textAb) / 0.6, 0, 1) : 1;
    if (alpha <= 0) return;
    const f = S.textSize / 100, rand = W < 1920 ? 70 : 110, breite = W - 2 * rand, mitte = S.textPos !== 'unten-links';
    const x = mitte ? W / 2 : rand, oben = S.textPos === 'oben-mitte';
    c.save();
    c.globalAlpha = alpha; c.textAlign = mitte ? 'center' : 'left'; c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = Q * 14; c.shadowOffsetY = Q * 2; c.fillStyle = S.textFarbe;
    const zeile = (inhalt, px, gewicht, y, deck) => {
      let p = px;
      c.font = gewicht + ' ' + p + 'px Supreme, Arial, sans-serif';
      while (c.measureText(inhalt).width > breite && p > px * 0.55) { p *= 0.94; c.font = gewicht + ' ' + p + 'px Supreme, Arial, sans-serif'; }
      c.globalAlpha = alpha * deck;
      c.fillText(kuerzen(c, inhalt, breite), x, y);
    };
    const gt = 66 * f, gi = 38 * f, abstand = 14 * f;
    if (oben) {
      let y = 70 + gt;
      if (titel) { zeile(titel, gt, 600, y, 1); y += gi + abstand; } else y = 70 + gi;
      if (interpret) zeile(interpret, gi, 400, y, 0.85);
    } else {
      let y = H - 84;
      if (interpret) { zeile(interpret, gi, 400, y, 0.85); y -= gi + abstand; }
      if (titel) zeile(titel, gt, 600, y, 1);
    }
    c.restore();
  }

  // ───────────────────────── Funken und Lichtreflexe ─────────────────────────

  /**
   * Aufsteigende Funken. menge(i) liefert die mittlere Anzahl neuer Funken im Analysebild i.
   * @param {number} kanal trennt die Zufallsfolgen verschiedener Ebenen
   */
  function funken(c, K, T, menge, farbe, kanal, basisY = H + 10) {
    const R = K.R, rate = K.spur.rate, leben = 2.2, jetzt = Math.floor(T * rate);
    c.save();
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (let i = Math.max(0, jetzt - Math.ceil(leben * rate)); i <= jetzt && i < K.spur.n; i++) {
      const anzahl = R.anzahl(menge(i), i, kanal);
      for (let p = 0; p < anzahl; p++) {
        const alter = T - i / rate - R.zufall(i, p, kanal + 1) / rate;
        if (alter < 0) continue;
        const dauer = leben * (0.55 + 0.45 * R.zufall(i, p, kanal + 2));
        if (alter >= dauer) continue;
        const vy = 170 + 330 * R.zufall(i, p, kanal + 3), phase = TAU * R.zufall(i, p, kanal + 4);
        const x = R.zufall(i, p, kanal + 5) * W + Math.sin(alter * 2.6 + phase) * 34;
        const y = basisY - vy * alter * (1 - 0.12 * alter);
        const a = Math.pow(1 - alter / dauer, 1.4), dicke = 1.4 + 2.6 * R.zufall(i, p, kanal + 6);
        c.strokeStyle = css(farbe, 0.9 * a); c.lineWidth = dicke;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x - Math.cos(alter * 2.6 + phase) * 4, y + vy * 0.035); c.stroke();
      }
    }
    c.restore();
  }

  /** Weiche Lichtflecken an festen Stellen, die mit dem Wert aufblitzen. */
  function reflexe(c, K, T, wert, farbe) {
    if (!(wert > 0.004)) return;
    const R = K.R;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const x = W * (0.08 + 0.84 * R.zufall(i, 11, 71)), y = H * (0.08 + 0.6 * R.zufall(i, 12, 71));
      const r = 110 + 190 * R.zufall(i, 13, 71);
      const a = clamp(wert * (0.45 + 0.55 * (0.5 + 0.5 * R.wackeln(T * (0.7 + 0.9 * R.zufall(i, 14, 71)), i))), 0, 1) * 0.42;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, css(farbe, a)); g.addColorStop(0.25, css(farbe, a * 0.45)); g.addColorStop(1, css(farbe, 0));
      c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
      // feiner Lichtstrahl quer durch den Fleck
      const s = c.createLinearGradient(x - r * 1.6, 0, x + r * 1.6, 0);
      s.addColorStop(0, css(farbe, 0)); s.addColorStop(0.5, css(farbe, a * 0.9)); s.addColorStop(1, css(farbe, 0));
      c.fillStyle = s; c.fillRect(x - r * 1.6, y - 1.5, r * 3.2, 3);
    }
    c.restore();
  }

  // ───────────────────────── Die sieben Arten ─────────────────────────
  // D = { sp, b, puls, k, c1, c2, leucht, T, t, bild, skala }

  /** Spectrum Bars (Etappe 7.0, unverändertes Bild bei abgeschalteten Regeln). */
  function balken(c, K, D) {
    const S = K.S, basis = H / 2 + 230, maxH = 560, N = K.A.SPEKTRUM_N, k = D.k;
    const schein = clamp(0.1 + 0.5 * D.b[1] * k + 0.4 * D.puls, 0, 1);
    let g = c.createRadialGradient(W / 2, basis, 40, W / 2, basis, 900 * (1 + 0.12 * D.puls));
    g.addColorStop(0, css(D.c1, 0.5 * schein)); g.addColorStop(1, css(D.c1, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const n = S.count, x0 = 140, schritt = (W - 280) / n, bw = schritt * 0.68, r = Math.min(bw / 2, 10);
    const hoehe = (i) => {
      const p = (i / (n - 1)) * (N - 1), u = Math.floor(p), f = p - u;
      const v = D.sp[u] * (1 - f) + D.sp[Math.min(N - 1, u + 1)] * f;
      return 6 + clamp(v * k, 0, 1) * maxH;
    };
    c.beginPath();
    for (let i = 0; i < n; i++) { const h = hoehe(i); c.roundRect(x0 + i * schritt + (schritt - bw) / 2, basis - h, bw, h, [r, r, 0, 0]); }
    g = c.createLinearGradient(0, basis, 0, basis - maxH); g.addColorStop(0, css(D.c1)); g.addColorStop(1, css(D.c2));
    c.shadowColor = css(D.c1); c.shadowBlur = Q * (14 + 26 * D.b[6] * k + 34 * D.puls + 30 * D.leucht); c.fillStyle = g; c.fill(); c.shadowBlur = 0;
    if (S.mirror) {
      c.beginPath();
      for (let i = 0; i < n; i++) { const h = hoehe(i) * 0.34; c.roundRect(x0 + i * schritt + (schritt - bw) / 2, basis + 10, bw, h, [0, 0, r, r]); }
      g = c.createLinearGradient(0, basis + 10, 0, basis + 10 + maxH * 0.34); g.addColorStop(0, css(D.c1, 0.3)); g.addColorStop(1, css(D.c1, 0));
      c.fillStyle = g; c.fill();
    }
    c.fillStyle = css(D.c2, 0.35 + 0.4 * D.puls); c.fillRect(x0, basis + 3, W - 280, 2);
  }

  /** Runde Bildfläche; ohne Bild eine Scheibe im Farbverlauf. */
  function scheibe(c, D, x, y, r) {
    c.save();
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
    if (D.bild) fuellend(c, D.bild, x - r, y - r, 2 * r, 2 * r);
    else {
      const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      g.addColorStop(0, css(D.c2, 0.9)); g.addColorStop(1, css(mische(D.c1, [0, 0, 0], 0.55)));
      c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    c.restore();
  }

  /** Circular Spectrum: Balken im Kreis um Logo oder Cover. */
  function kreis(c, K, D) {
    const N = K.A.SPEKTRUM_N, x = W / 2, y = H / 2, r0 = 205 * D.skala, n = K.S.count * 2, k = D.k;
    let g = c.createRadialGradient(x, y, r0 * 0.6, x, y, r0 + 520);
    g.addColorStop(0, css(D.c1, clamp(0.16 + 0.4 * D.b[1] * k + 0.3 * D.puls, 0, 0.9))); g.addColorStop(1, css(D.c1, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save();
    c.lineCap = 'round'; c.lineWidth = Math.max(2, ((TAU * (r0 + 18)) / n) * 0.55);
    g = c.createRadialGradient(x, y, r0 + 10, x, y, r0 + 330); g.addColorStop(0, css(D.c1)); g.addColorStop(1, css(D.c2));
    c.strokeStyle = g; c.shadowColor = css(D.c1); c.shadowBlur = Q * (12 + 22 * D.b[6] * k + 28 * D.puls + 30 * D.leucht);
    c.beginPath();
    for (let i = 0; i < n; i++) {
      // gespiegelt: tiefe Frequenzen unten, hohe oben, links wie rechts
      const h = i < n / 2 ? i : n - 1 - i, p = (h / (n / 2 - 1)) * (N - 1), u = Math.floor(p), f = p - u;
      const v = D.sp[u] * (1 - f) + D.sp[Math.min(N - 1, u + 1)] * f;
      const len = 8 + clamp(v * k, 0, 1) * 290, w = Math.PI / 2 + ((i + 0.5) / n) * TAU;
      c.moveTo(x + Math.cos(w) * (r0 + 18), y + Math.sin(w) * (r0 + 18));
      c.lineTo(x + Math.cos(w) * (r0 + 18 + len), y + Math.sin(w) * (r0 + 18 + len));
    }
    c.stroke();
    c.restore();
    scheibe(c, D, x, y, r0 - 12);
    c.lineWidth = 4; c.strokeStyle = css(D.c2, 0.7 + 0.3 * D.puls); c.beginPath(); c.arc(x, y, r0 - 4, 0, TAU); c.stroke();
  }

  /** Audio Waveform: schwingende Linie aus dem Tonsignal selbst. */
  function welle(c, K, D) {
    const P = 420, y0 = H / 2, x0 = 110, breite = W - 220, k = D.k;
    const hub = (330 * k) / Math.max(K.spitze || 1, 0.05);
    let g = c.createRadialGradient(W / 2, y0, 30, W / 2, y0, 880);
    g.addColorStop(0, css(D.c1, clamp(0.1 + 0.32 * D.b[6] * k + 0.3 * D.puls, 0, 0.85))); g.addColorStop(1, css(D.c1, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (!K.mono) return;
    const linie = (T, deck, dicke, fuellen) => {
      const w = K.A.welle(K.mono, K.rate, T, P);
      c.beginPath();
      for (let p = 0; p < P; p++) {
        // zu den Rändern hin auslaufend
        const rand = Math.sin((Math.PI * p) / (P - 1)), y = y0 - clamp(w[p] * hub, -420, 420) * Math.pow(rand, 0.6);
        if (p) c.lineTo(x0 + (p / (P - 1)) * breite, y); else c.moveTo(x0, y);
      }
      if (fuellen) {
        // Fläche ohne Leuchten (ein weichgezeichneter Schatten je Bild genügt)
        c.save(); c.shadowBlur = 0; c.shadowColor = 'transparent'; c.lineTo(x0 + breite, y0); c.lineTo(x0, y0); c.closePath();
        const f = c.createLinearGradient(0, y0 - 380, 0, y0 + 380);
        f.addColorStop(0, css(D.c2, 0.22)); f.addColorStop(0.5, css(D.c1, 0.03)); f.addColorStop(1, css(D.c2, 0.22));
        c.fillStyle = f; c.fill(); c.restore();
        c.beginPath();
        for (let p = 0; p < P; p++) {
          const rand = Math.sin((Math.PI * p) / (P - 1)), y = y0 - clamp(w[p] * hub, -420, 420) * Math.pow(rand, 0.6);
          if (p) c.lineTo(x0 + (p / (P - 1)) * breite, y); else c.moveTo(x0, y);
        }
      }
      c.globalAlpha = deck; c.lineWidth = dicke; c.stroke(); c.globalAlpha = 1;
    };
    c.save();
    c.lineJoin = 'round'; c.lineCap = 'round';
    const verlauf = c.createLinearGradient(x0, 0, x0 + breite, 0);
    verlauf.addColorStop(0, css(D.c1)); verlauf.addColorStop(0.5, css(D.c2)); verlauf.addColorStop(1, css(D.c1));
    c.strokeStyle = verlauf;
    linie(D.T - 0.06, 0.22, 3, false);
    linie(D.T - 0.03, 0.4, 3, false);
    c.shadowColor = css(D.c1); c.shadowBlur = Q * (16 + 24 * D.b[6] * k + 26 * D.puls + 30 * D.leucht);
    linie(D.T, 1, 5, true);
    c.restore();
  }

  /** Vinyl Record: drehende Schallplatte mit 33⅓ Umdrehungen je Minute, Cover als Etikett. */
  function vinyl(c, K, D) {
    const N = K.A.SPEKTRUM_N, x = W / 2, y = H / 2, r = 405, k = D.k, winkel = (D.t * TAU * 100) / 3 / 60;
    let g = c.createRadialGradient(x, y, r * 0.8, x, y, r + 480);
    g.addColorStop(0, css(D.c1, clamp(0.14 + 0.4 * D.b[1] * k + 0.3 * D.puls, 0, 0.9))); g.addColorStop(1, css(D.c1, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // kurzer Spektrumkranz aussen
    c.save();
    c.lineCap = 'round'; c.lineWidth = 5; c.strokeStyle = css(D.c2, 0.85); c.shadowColor = css(D.c1); c.shadowBlur = Q * (10 + 26 * D.leucht + 20 * D.puls);
    c.beginPath();
    for (let i = 0; i < 96; i++) {
      const h = i < 48 ? i : 95 - i, v = D.sp[Math.min(N - 1, Math.round((h / 47) * (N - 1)))];
      const len = 4 + clamp(v * k, 0, 1) * 105, w = Math.PI / 2 + ((i + 0.5) / 96) * TAU;
      c.moveTo(x + Math.cos(w) * (r + 16), y + Math.sin(w) * (r + 16)); c.lineTo(x + Math.cos(w) * (r + 16 + len), y + Math.sin(w) * (r + 16 + len));
    }
    c.stroke();
    c.restore();
    // Platte
    // Schlagschatten als Verlauf (deutlich schneller als ein weichgezeichneter Schatten)
    g = c.createRadialGradient(x, y + 18, r * 0.9, x, y + 18, r + 60); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y + 18, r + 60, 0, TAU); c.fill();
    g = c.createRadialGradient(x, y, 60, x, y, r); g.addColorStop(0, '#17171b'); g.addColorStop(0.6, '#0b0b0e'); g.addColorStop(1, '#141418');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    // Rillen: jede leuchtet mit einem Teil des Spektrums
    c.lineWidth = 1.6;
    for (let j = 0; j < 40; j++) {
      const rr = 168 + j * 5.8, v = clamp(D.sp[Math.min(N - 1, Math.round((j / 39) * (N - 1)))] * k, 0, 1);
      c.strokeStyle = css(mische([255, 255, 255], D.c1, 0.75), 0.05 + 0.5 * v * (0.6 + 0.4 * D.leucht));
      c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke();
    }
    // feststehender Lichtschein auf dem Lack
    if (typeof c.createConicGradient === 'function') {
      const a = 0.1 + 0.06 * D.b[6] + 0.08 * Math.min(1, D.leucht);
      g = c.createConicGradient(-0.6, x, y);
      for (const [p, s] of [[0, 0], [0.06, a], [0.12, 0], [0.5, 0], [0.56, a], [0.62, 0], [1, 0]]) g.addColorStop(p, 'rgba(255,255,255,' + s + ')');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r - 6, 0, TAU); c.arc(x, y, 150, 0, TAU, true); c.fill();
    }
    // Etikett dreht mit
    const re = Math.min(146 * D.skala, 160);
    c.save();
    c.translate(x, y); c.rotate(winkel); c.translate(-x, -y);
    scheibe(c, D, x, y, re);
    c.strokeStyle = css(D.c2, 0.8); c.lineWidth = 3; c.beginPath(); c.arc(x, y, re, 0, TAU); c.stroke();
    // Marke am Rand, damit die Drehung auch ohne Cover sichtbar ist
    c.fillStyle = css(D.c2, 0.9); c.beginPath(); c.arc(x + r - 26, y, 5, 0, TAU); c.fill();
    c.restore();
    c.fillStyle = '#050507'; c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill();
  }

  /** Particle Explosion: Partikelstösse aus der Mitte bei jedem Beat, dazu ein Strom aus dem Bass. */
  function partikel(c, K, D) {
    const R = K.R, x = W / 2, y = H / 2, k = D.k, leben = 2.4, rate = K.spur ? K.spur.rate : 60;
    const kern = 70 + 90 * clamp(D.b[1] * k, 0, 1) + 50 * D.puls;
    let g = c.createRadialGradient(x, y, 0, x, y, kern * 4.2);
    g.addColorStop(0, css(D.c2, 0.85)); g.addColorStop(0.14, css(D.c1, 0.55 + 0.25 * Math.min(1, D.leucht))); g.addColorStop(1, css(D.c1, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (!K.spur) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    const punkt = (alter, dauer, tempo, w, groesse, mix) => {
      const weg = tempo * alter * (1 - (0.3 * alter) / dauer), a = Math.pow(1 - alter / dauer, 1.6);
      c.fillStyle = css(mische(D.c1, D.c2, mix), 0.85 * a);
      c.beginPath(); c.arc(x + Math.cos(w) * (kern * 0.4 + weg), y + Math.sin(w) * (kern * 0.4 + weg), groesse * (0.5 + 0.5 * a), 0, TAU); c.fill();
    };
    // Stösse: jeder Beat der letzten Sekunden
    K.beats.forEach((b, nr) => {
      const alter0 = D.T - b.t;
      if (alter0 < 0 || alter0 >= leben) return;
      const anzahl = Math.round(90 * b.s * clamp(k, 0.3, 2));
      for (let p = 0; p < anzahl; p++) {
        const dauer = leben * (0.5 + 0.5 * R.zufall(nr, p, 31));
        if (alter0 < dauer) punkt(alter0, dauer, 300 + 620 * R.zufall(nr, p, 32), TAU * R.zufall(nr, p, 33), 2.5 + 5 * R.zufall(nr, p, 34), R.zufall(nr, p, 35));
      }
    });
    // Strom: je Analysebild einige Partikel nach Basspegel
    const jetzt = Math.floor(D.T * rate), B = K.A.BEREICHE.length;
    for (let i = Math.max(0, jetzt - Math.ceil(leben * rate)); i <= jetzt && i < K.spur.n; i++) {
      const anzahl = R.anzahl(K.spur.roh[i * B + 1] * 2.6 * k, i, 41);
      for (let p = 0; p < anzahl; p++) {
        const alter = D.T - i / rate, dauer = leben * (0.45 + 0.5 * R.zufall(i, p, 42));
        if (alter >= 0 && alter < dauer) punkt(alter, dauer, 140 + 300 * R.zufall(i, p, 43), TAU * R.zufall(i, p, 44), 1.5 + 3 * R.zufall(i, p, 45), R.zufall(i, p, 46));
      }
    }
    c.restore();
  }

  /** Fire & Sparks: Flammen am unteren Rand, Höhe aus dem Bass, Funken aus den Höhen. */
  function feuer(c, K, D) {
    const R = K.R, N = K.A.SPEKTRUM_N, k = D.k, boden = H + 20;
    const kraft = clamp(0.12 + 0.9 * D.b[1] * k + 0.25 * D.puls, 0, 1.4);
    let g = c.createLinearGradient(0, H, 0, H - 760);
    g.addColorStop(0, css(D.c1, clamp(0.3 + 0.35 * kraft + 0.2 * Math.min(1, D.leucht), 0, 0.95))); g.addColorStop(1, css(D.c1, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let lage = 0; lage < 3; lage++) {
      const spalten = Math.round(((54 - lage * 12) * W) / 1920), b = W / spalten, tempo = 1.5 + lage * 0.5;
      const farbe = lage === 2 ? mische(D.c2, [255, 255, 255], 0.35) : lage === 1 ? D.c2 : D.c1;
      for (let i = -1; i <= spalten; i++) {
        const mitte = (i + 0.5) * b, v = D.sp[clamp(Math.round((Math.abs(mitte - W / 2) / (W / 2)) * (N - 1) * 0.7), 0, N - 1)];
        const n = R.rauschen(i * 0.45 + lage * 9, D.T * tempo, 51 + lage);
        const h = (110 + 510 * kraft) * (0.35 + 0.65 * n) * (0.55 + 0.6 * clamp(v * k, 0, 1)) * (1 - lage * 0.24);
        const schwenk = (R.rauschen(i * 0.3, D.T * 1.1 + lage, 57) - 0.5) * 70;
        g = c.createLinearGradient(0, boden, 0, boden - h);
        g.addColorStop(0, css(farbe, 0.5)); g.addColorStop(0.55, css(farbe, 0.2)); g.addColorStop(1, css(farbe, 0));
        c.fillStyle = g;
        c.beginPath(); c.moveTo(mitte - b * 0.95, boden);
        c.quadraticCurveTo(mitte - b * 0.75, boden - h * 0.55, mitte + schwenk, boden - h);
        c.quadraticCurveTo(mitte + b * 0.75, boden - h * 0.55, mitte + b * 0.95, boden);
        c.closePath(); c.fill();
      }
    }
    c.restore();
    if (K.spur) {
      const B = K.A.BEREICHE.length;
      funken(c, K, D.T, (i) => (0.25 + K.spur.roh[i * B + 5] * 3.2) * clamp(k, 0.3, 2), mische(D.c2, [255, 255, 255], 0.3), 60, H - 60);
    }
  }

  /** Geometric Motion: drehende Vielecke und Ringe, Grösse und Drehung aus den Mitten. */
  function formen(c, K, D) {
    const N = K.A.SPEKTRUM_N, x = W / 2, y = H / 2, k = D.k, mitten = clamp(D.b[3] * k, 0, 1.5);
    let g = c.createRadialGradient(x, y, 20, x, y, 860);
    g.addColorStop(0, css(D.c1, clamp(0.12 + 0.3 * D.b[6] * k + 0.3 * D.puls, 0, 0.85))); g.addColorStop(1, css(D.c1, 0));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save();
    c.lineJoin = 'round';
    const ecken = [3, 4, 5, 6, 8];
    const vieleck = (e, i) => {
      const band = clamp(D.b[Math.min(5, i + 1)] * k, 0, 1.5);
      const r = (95 + i * 82) * (1 + 0.16 * mitten + 0.08 * band + 0.05 * D.puls);
      const w = D.weg * (0.5 - i * 0.055) * (i % 2 ? -1 : 1) + 0.35 * D.puls * (i % 2 ? -1 : 1) + i * 0.4;
      for (let j = 0; j <= e; j++) { const a = w + (j / e) * TAU; if (j) c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      c.closePath();
      return band;
    };
    // Leuchten für alle Vielecke in einem Zug, die farbigen Linien danach ohne Schatten
    c.shadowColor = css(D.c1); c.shadowBlur = Q * (12 + 20 * D.b[6] * k + 26 * D.puls + 30 * D.leucht);
    c.strokeStyle = css(D.c1, 0.5); c.lineWidth = 5;
    c.beginPath(); ecken.forEach(vieleck); c.stroke();
    c.shadowBlur = 0; c.shadowColor = 'transparent';
    ecken.forEach((e, i) => {
      c.beginPath();
      const band = vieleck(e, i);
      c.strokeStyle = css(mische(D.c1, D.c2, i / (ecken.length - 1)), 0.55 + 0.45 * clamp(band, 0, 1)); c.lineWidth = 3 + 7 * clamp(band, 0, 1);
      c.stroke();
    });
    c.shadowColor = css(D.c1); c.shadowBlur = Q * 10;
    // Punkte auf einer äusseren Bahn, Grösse aus dem Spektrum
    const bahn = 500 * (1 + 0.06 * mitten);
    for (let j = 0; j < 24; j++) {
      const v = clamp(D.sp[Math.min(N - 1, Math.round((j / 23) * (N - 1)))] * k, 0, 1), a = -D.weg * 0.28 + (j / 24) * TAU;
      c.fillStyle = css(mische(D.c1, D.c2, v), 0.5 + 0.5 * v);
      c.beginPath(); c.arc(x + Math.cos(a) * bahn, y + Math.sin(a) * bahn * 0.98, 4 + 15 * v, 0, TAU); c.fill();
    }
    c.restore();
  }

  const ZEICHNER = { balken, kreis, welle, vinyl, partikel, feuer, formen };
  /** Arten, die Logo oder Cover selbst in ihre Mitte nehmen. */
  const MIT_MITTE = Object.freeze(['kreis', 'vinyl']);

  // ───────────────────────── Ganzes Bild ─────────────────────────

  /**
   * Zeichnet das vollständige Bild zur Zeit t.
   * @param {CanvasRenderingContext2D} c Zeichenfläche in der Grösse des Formats mal K.q
   * @param {number} t Sekunden ab Beginn des Ausschnitts
   * @param {object} K siehe Dateikopf
   */
  function bild(c, t, K) {
    const { A, R, S } = K, T = S.a.start + t, bilder = K.bilder || {};
    const v = K.huellen ? R.werte(K.huellen, T) : [0, 0, 0, 0, 0, 0, 0, 0];
    const [vKamera, vPuls, vHintergrund, vFormen, vReflexe, vFunken, vLeuchten, vFarbe] = v;
    const b = K.spur ? A.baender(K.spur, T) : [0, 0, 0, 0, 0, 0, 0];
    const sp = K.sp || (K.sp = new Float32Array(A.SPEKTRUM_N));
    if (K.spur) A.spektrum(K.spur, T, sp); else sp.fill(0);
    const [c1, c2] = farben(K, T);
    const gpuArt = ARTEN.some((a) => a.gpu && a.id === S.art);
    const art = Object.hasOwn(ZEICHNER, S.art) ? S.art : 'balken';
    const mitte = MIT_MITTE.includes(art) ? (bilder.cover ? 'cover' : bilder.logo ? 'logo' : null) : null;
    const skala = 1 + 0.12 * Math.min(1.5, vPuls);

    const fm = format(S.format);
    W = fm.w; H = fm.h; Q = K.q === 2 ? 2 : 1;
    c.setTransform(Q, 0, 0, Q, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0; c.shadowOffsetX = 0; c.shadowOffsetY = 0;
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, S.bg1); g.addColorStop(1, S.bg2);
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    // Kamera: Vibration und langsame Fahrt. Text und Bilder in den Ecken bleiben fest.
    const lauf = clamp(t / S.a.dauer, 0, 1);
    const zoom = S.kamera === 'hinein' ? 1 + 0.08 * lauf : S.kamera === 'heraus' ? 1.08 - 0.08 * lauf : 1;
    const dx = vKamera ? R.wackeln(T * 9, 1) * vKamera * 9 : 0, dy = vKamera ? R.wackeln(T * 9, 2) * vKamera * 9 : 0;
    c.save();
    if (zoom !== 1 || dx || dy) { c.translate(W / 2 + dx, H / 2 + dy); c.scale(zoom, zoom); c.translate(-W / 2, -H / 2); }

    if (bilder.bg) {
      // Überstand, damit Vibration und Bewegung keine Ränder zeigen
      const z = 1.05 + 0.05 * Math.min(1.5, vHintergrund), w = W * z, h = H * z;
      const ox = R.wackeln(T * 0.11, 3) * 22 * Math.min(1.5, vHintergrund), oy = R.wackeln(T * 0.09, 4) * 14 * Math.min(1.5, vHintergrund);
      fuellend(c, bilder.bg, (W - w) / 2 + ox, (H - h) / 2 + oy, w, h);
      if (S.bgDim > 0) { c.fillStyle = 'rgba(0,0,0,' + S.bgDim / 100 + ')'; c.fillRect(-60, -60, W + 120, H + 120); }
    } else if (vHintergrund > 0.004) {
      // ohne Bild: ein weiches Licht wandert im Hintergrund
      const x = W / 2 + R.wackeln(T * 0.11, 3) * 520 * (W / 1920), y = H * 0.38 + R.wackeln(T * 0.09, 4) * 180;
      g = c.createRadialGradient(x, y, 0, x, y, 760);
      g.addColorStop(0, css(c1, 0.16 * Math.min(1.5, vHintergrund))); g.addColorStop(1, css(c1, 0));
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }

    const D = {
      sp, b, T, t, c1, c2, skala,
      weg: K.huellen ? R.weg(K.huellen, T) - R.weg(K.huellen, S.a.start) : t,
      puls: K.spur && S.beatFx ? A.beatPuls(K.beats, T) : 0,
      k: (S.gain / 100) * (1 + 0.6 * Math.min(1.5, vFormen)),
      leucht: vLeuchten,
      bild: mitte ? bilder[mitte] : null,
    };
    // Etappe 7.2 · GPU-Art: Bild von der Grafikkarte holen. Ist sie nicht verfügbar,
    // zeigt die Seite Spectrum Bars und merkt sich das in K.gpuFehlt.
    const ebene = gpuArt && K.gpu && K.G ? K.gpu.zeichne(S.art, K.G.eingaben(K, D, K.gpuSpeicher), !!K.halb, W * Q, H * Q) : null;
    if (ebene) c.drawImage(ebene, 0, 0, W, H);
    else {
      if (gpuArt) K.gpuFehlt = true;
      ZEICHNER[art](c, K, D);
    }

    if (S.funken && K.spur) funken(c, K, T, (i) => 0.35 + (K.huellen ? 3.2 * K.huellen.werte[i * 8 + 5] : 0), mische(c2, [255, 255, 255], 0.25), 80);
    if (S.reflexe) reflexe(c, K, T, vReflexe, mische(c2, [255, 255, 255], 0.4));
    if (bilder.cover && mitte !== 'cover' && S.coverPos === 'mitte') cover(c, bilder.cover, 'mitte', S.coverSize, skala);
    if (bilder.logo && mitte !== 'logo' && S.logoPos === 'mitte') logo(c, bilder.logo, 'mitte', S.logoSize, skala);
    c.restore();

    if (vFarbe > 0.004) {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.fillStyle = css(c2, 0.1 * Math.min(1.5, vFarbe)); c.fillRect(0, 0, W, H);
      c.restore();
    }
    if (bilder.cover && mitte !== 'cover' && S.coverPos !== 'mitte') cover(c, bilder.cover, S.coverPos, S.coverSize, skala);
    if (bilder.logo && mitte !== 'logo' && S.logoPos !== 'mitte') logo(c, bilder.logo, S.logoPos, S.logoSize, skala);
    text(c, t, S);
    if (S.fadeImg) {
      const f = A.blende(t, S.a.dauer, S.a.ein, S.a.aus);
      if (f < 1) { c.fillStyle = 'rgba(0,0,0,' + (1 - f) + ')'; c.fillRect(0, 0, W, H); }
    }
  }

  return { W: 1920, H: 1080, FORMATE, format, ARTEN, VORLAGEN, BILD_POSITIONEN, TEXT_POSITIONEN, KAMERAS, MIT_MITTE, palette, bild };
});
