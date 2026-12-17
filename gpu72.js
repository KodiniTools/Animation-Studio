/*
 * Kodini Animation Studio · Etappe 7.2 · GPU-Ebene des Audio-Visualizers
 *
 * Zwei Teile:
 *  1. Rechnung (auch in Node testbar): eingaben(K, D) bildet aus der Analysespur
 *     alle Werte, die ein Shader zur Zeit t braucht. Kein Zustand zwischen den
 *     Bildern: gleiche Zeit und gleiche Einstellungen ergeben gleiche Eingaben.
 *  2. WebGL2-Fläche (nur im Browser): flaeche(Shader72) übersetzt die Shader,
 *     prüft sie einmal und rechnet je Aufruf ein Bild. arten71.js kopiert es
 *     mit drawImage zwischen Hintergrund und Text.
 */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === 'object' && module.exports) module.exports = modul;
  else wurzel.Gpu72 = modul;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Audio-Textur: Breite = Spektrumwerte, Höhe = Analysebilder Verlauf (gut zwei Sekunden). */
  const TEX_B = 64, TEX_H = 128;
  /** Electric Energy: höchstens so viele Blitze zugleich, jeder lebt so viele Sekunden. */
  const BLITZE = 4, BLITZ_LEBEN = 0.45;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /** Sieben Bereichswerte → Bass, Mitten, Höhen, Gesamtlautstärke. */
  function baender4(b, aus = new Float32Array(4)) {
    aus[0] = Math.max(b[0] || 0, b[1] || 0);
    aus[1] = ((b[2] || 0) + (b[3] || 0) + (b[4] || 0)) / 3;
    aus[2] = b[5] || 0;
    aus[3] = b[6] || 0;
    return aus;
  }

  /** Anstieg der vier Bandwerte in einem Analysebild: Maximum der letzten Bilder, abklingend. */
  function anstieg(spur, i, aus) {
    const B = spur.roh.length / spur.n, a = new Float32Array(4), b = new Float32Array(4), roh = (n) => spur.roh.subarray(n * B, n * B + B);
    aus[0] = aus[1] = aus[2] = 0;
    for (let j = 0; j < 9; j++) {
      const n = i - j;
      if (n < 3) break;
      baender4(roh(n), a); baender4(roh(n - 3), b);
      const d = Math.exp(-j / 4);
      for (let k = 0; k < 3; k++) aus[k] = Math.max(aus[k], clamp((a[k] - b[k]) * 1.6, 0, 1) * d);
    }
    return aus;
  }

  /**
   * Anschlagswerte Bass, Mitten, Höhen zur Zeit T (Sekunden ab Beginn des Stücks),
   * linear zwischen zwei Analysebildern. Der vierte Wert (Beat) kommt vom Aufrufer.
   */
  function anschlag(spur, T, aus = new Float32Array(4)) {
    aus.fill(0);
    if (!spur || !spur.n || spur.stumm) return aus;
    const x = clamp(Number.isFinite(T) ? T * spur.rate : 0, 0, spur.n - 1), i = Math.floor(x), f = x - i;
    const p = anstieg(spur, i, new Float32Array(3)), q = anstieg(spur, Math.min(spur.n - 1, i + 1), new Float32Array(3));
    for (let k = 0; k < 3; k++) aus[k] = p[k] * (1 - f) + q[k] * f;
    return aus;
  }

  /**
   * Audio-Textur zur Zeit T: Zeile 0 ist das Spektrum jetzt, Zeile r das Spektrum
   * r Analysebilder früher. Vor Beginn des Stücks steht Stille.
   * @param {object} A Modul Audio7
   * @returns {Uint8Array} TEX_B × TEX_H Werte 0…255
   */
  function textur(A, spur, T, aus = new Uint8Array(TEX_B * TEX_H), zeile = new Float32Array(TEX_B)) {
    if (!spur || !spur.n || spur.stumm) return aus.fill(0);
    for (let r = 0; r < TEX_H; r++) {
      const t = T - r / spur.rate;
      if (t < 0) { aus.fill(0, r * TEX_B); break; }
      A.spektrum(spur, t, zeile);
      for (let k = 0; k < TEX_B; k++) aus[r * TEX_B + k] = Math.round(clamp(zeile[k], 0, 1) * 255);
    }
    return aus;
  }

  /**
   * Blitze zur Zeit T: die jüngsten Beats, deren Blitz noch lebt.
   * Kennzahl = Nummer des Beats (fest je Beat), Leben läuft von 1 auf 0.
   * @param {Array<{t:number,s:number}>} beats aufsteigend nach Zeit
   */
  function blitze(beats, T, saat = new Float32Array(BLITZE), leben = new Float32Array(BLITZE)) {
    saat.fill(0); leben.fill(0);
    if (!beats || !beats.length || !Number.isFinite(T)) return { saat, leben };
    let a = 0, b = beats.length - 1, k = -1;
    while (a <= b) { const m = (a + b) >> 1; if (beats[m].t <= T) { k = m; a = m + 1; } else b = m - 1; }
    for (let n = 0; n < BLITZE && k - n >= 0; n++) {
      const alter = T - beats[k - n].t;
      if (alter >= BLITZ_LEBEN) break;
      saat[n] = ((k - n) % 997) + 1;
      leben[n] = 1 - alter / BLITZ_LEBEN;
    }
    return { saat, leben };
  }

  /**
   * Alle Eingaben eines Shaders für ein Bild.
   * @param {object} K Zeichenkontext aus visualizer.html (A, spur, beats …)
   * @param {object} D Bilddaten aus arten71.js (T, t, b, c1, c2, k, leucht, puls, weg)
   * @param {object} [aus] wiederverwendbarer Speicher aus speicher()
   */
  function eingaben(K, D, aus = speicher()) {
    const spur = K.spur;
    aus.zeit = D.t;
    aus.weg = D.weg;
    baender4(D.b, aus.baender);
    anschlag(spur, D.T, aus.anschlag);
    aus.anschlag[3] = D.puls;
    for (let i = 0; i < 3; i++) { aus.c1[i] = D.c1[i] / 255; aus.c2[i] = D.c2[i] / 255; }
    aus.gain = D.k;
    aus.leucht = D.leucht;
    aus.puls = D.puls;
    textur(K.A, spur, D.T, aus.textur, aus.zeile);
    blitze(spur && !spur.stumm ? K.beats : null, D.T, aus.blitzSaat, aus.blitzLeben);
    return aus;
  }

  function speicher() {
    return {
      zeit: 0, weg: 0, gain: 1, leucht: 0, puls: 0,
      baender: new Float32Array(4), anschlag: new Float32Array(4), c1: new Float32Array(3), c2: new Float32Array(3),
      blitzSaat: new Float32Array(BLITZE), blitzLeben: new Float32Array(BLITZE),
      textur: new Uint8Array(TEX_B * TEX_H), zeile: new Float32Array(TEX_B),
    };
  }

  // ───────────────────────── WebGL2-Fläche (Browser) ─────────────────────────

  /**
   * Legt die unsichtbare WebGL2-Fläche an und übersetzt alle Shader.
   * @param {object} Shader72 Modul mit ECKEN, ARTEN, quelle()
   * @param {{breite?:number,hoehe?:number,melde?:(ereignis:'verloren'|'zurueck')=>void}} [opt]
   * @returns {{ok:boolean,grund:string,gesperrt:Map<string,string>,verloren:boolean,erholen:boolean,
   *   zeichne:(id:string,E:object,halb?:boolean)=>HTMLCanvasElement|null,kann:(id:string)=>boolean,canvas:HTMLCanvasElement|null}}
   */
  function flaeche(Shader72, opt = {}) {
    const BREITE = opt.breite || 1920, HOEHE = opt.hoehe || 1080;
    const F = { ok: false, grund: '', gesperrt: new Map(), verloren: false, erholen: true, canvas: null, zeichne, kann };
    let gl = null, programme = new Map(), tex = null, letzterVersuch = -1e9;

    function uebersetze(art, typ, text) {
      const s = gl.createShader(typ);
      gl.shaderSource(s, text); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) || 'unbekannter Fehler';
        gl.deleteShader(s);
        throw Error(log.trim().split('\n')[0]);
      }
      return s;
    }

    function aufbau() {
      const canvas = document.createElement('canvas');
      canvas.width = BREITE; canvas.height = HOEHE;
      let kontext = null;
      try {
        kontext = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      } catch { kontext = null; }
      if (!kontext) { F.ok = false; F.grund = 'Dieser Browser stellt WebGL2 nicht bereit.'; F.canvas = null; gl = null; return false; }
      gl = kontext; F.canvas = canvas; programme = new Map(); F.gesperrt = new Map();
      canvas.addEventListener('webglcontextlost', (e) => {
        if (canvas !== F.canvas) return;
        e.preventDefault(); F.verloren = true;
        if (opt.melde) opt.melde('verloren');
      });
      canvas.addEventListener('webglcontextrestored', () => {
        if (canvas !== F.canvas) return;
        if (aufbauInhalt()) { F.verloren = false; if (opt.melde) opt.melde('zurueck'); }
      });
      return aufbauInhalt();
    }

    function aufbauInhalt() {
      programme = new Map(); F.gesperrt = new Map();
      try {
        const ecken = uebersetze(null, gl.VERTEX_SHADER, Shader72.ECKEN);
        const puffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, puffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        for (const art of Shader72.ARTEN) {
          try {
            const frag = uebersetze(art, gl.FRAGMENT_SHADER, Shader72.quelle(art.frag));
            const p = gl.createProgram();
            gl.attachShader(p, ecken); gl.attachShader(p, frag);
            gl.bindAttribLocation(p, 0, 'aPos');
            gl.linkProgram(p);
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error((gl.getProgramInfoLog(p) || 'Verbinden fehlgeschlagen').trim().split('\n')[0]);
            const orte = {};
            for (const name of Shader72.EINGABEN) orte[name] = gl.getUniformLocation(p, name);
            programme.set(art.id, { p, orte });
          } catch (e) {
            F.gesperrt.set(art.id, String(e.message || e));
          }
        }
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, TEX_B, TEX_H, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(TEX_B * TEX_H));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
        F.ok = programme.size > 0;
        F.grund = F.ok ? '' : 'Die Grafikkarte konnte keinen der Shader übersetzen.';
      } catch (e) {
        F.ok = false; F.grund = 'WebGL2 ist nicht nutzbar: ' + String(e.message || e);
      }
      return F.ok;
    }

    /** true, wenn diese Art gerechnet werden kann. */
    function kann(id) { return F.ok && programme.has(id); }

    /**
     * Rechnet ein Bild. Liefert die Zeichenfläche oder null, wenn die Art gesperrt
     * oder die Grafikkarte nicht verfügbar ist.
     * @param {boolean} [halb] halbe Auflösung (nur für die laufende Vorschau)
     * @param {number} [breite] Bildgrösse in Pixeln (Etappe 7.3: Formate und 4K)
     * @param {number} [hoehe]
     */
    function zeichne(id, E, halb = false, breite = BREITE, hoehe = HOEHE) {
      if (F.verloren || (gl && gl.isContextLost())) {
        F.verloren = true;
        // Neuaufbau mit frischer Fläche, höchstens einmal je Sekunde und nie während eines Exports.
        const jetzt = typeof performance !== 'undefined' ? performance.now() : 0;
        if (!F.erholen || jetzt - letzterVersuch < 1000) return null;
        letzterVersuch = jetzt;
        if (!aufbau()) return null;
        F.verloren = false;
        if (opt.melde) opt.melde('zurueck');
      }
      const prog = F.ok ? programme.get(id) : null;
      if (!prog) return null;
      const w = halb ? breite / 2 : breite, h = halb ? hoehe / 2 : hoehe, c = F.canvas, o = prog.orte;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      gl.viewport(0, 0, w, h);
      gl.useProgram(prog.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEX_B, TEX_H, gl.RED, gl.UNSIGNED_BYTE, E.textur);
      gl.uniform1i(o.uAudio, 0);
      gl.uniform2f(o.uResolution, w, h);
      gl.uniform1f(o.uTime, E.zeit);
      gl.uniform1f(o.uWeg, E.weg);
      gl.uniform4fv(o.uBands, E.baender);
      gl.uniform4fv(o.uOnset, E.anschlag);
      gl.uniform3fv(o.uC1, E.c1);
      gl.uniform3fv(o.uC2, E.c2);
      gl.uniform1f(o.uGain, E.gain);
      gl.uniform1f(o.uLeucht, E.leucht);
      gl.uniform1f(o.uPuls, E.puls);
      gl.uniform4fv(o.uBoltSeed, E.blitzSaat);
      gl.uniform4fv(o.uBoltLife, E.blitzLeben);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (gl.isContextLost()) { F.verloren = true; return null; }
      return c;
    }

    if (typeof document === 'undefined') { F.grund = 'Keine Zeichenfläche verfügbar.'; return F; }
    aufbau();
    return F;
  }

  return { TEX_B, TEX_H, BLITZE, BLITZ_LEBEN, baender4, anschlag, textur, blitze, eingaben, speicher, flaeche };
});
