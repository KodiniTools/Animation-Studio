/**
 * Kodini Animation Studio · Etappe 8.0 · Musikspur im Szeneneditor
 *
 * Gemeinsame Rechenregeln für Server (ton80.cjs, export54.cjs) und Oberfläche (szene.html).
 * Reine Funktionen ohne Browser und ohne Dateizugriff: Die Szene beschreibt den Ton nur
 * (welche Datei, ab wo, wie laut), gerechnet wird der Ton für das MP4 im Studio-Server.
 *
 * Musikangaben einer Szene (S.audio):
 *   { ton, name, start, gain, ein, aus, stumm }
 *   ton    Dateiname unter StudioDaten/Ton, z. B. 1b4e28ba-2fa1-41d2-883f-0016d3cca427.wav
 *   name   Anzeigename (ursprünglicher Dateiname)
 *   start  Beginn im Stück in Sekunden: Szenenzeit 0 spielt das Stück ab dieser Stelle
 *   gain   Lautstärke in Prozent, 0 bis 150
 *   ein    Einblenden in Sekunden ab Szenenbeginn
 *   aus    Ausblenden in Sekunden bis Szenenende
 *   stumm  true schaltet die Musik in Vorschau und MP4 ab
 * Seit Etappe 8.1 optional (fehlen sie, gelten die Vorgaben aus takt()):
 *   marker 'aus' | 'schlag' (erkannte Schläge) | 'takt' (gleichmässiges Raster aus dem Tempo)
 *   teil   Raster: 0.5 = halbe Schläge, 1 = jeder Schlag, 2 = jeder zweite, 4 = jeder vierte
 *   rasten true: Ziehen in der Zeitleiste rastet an den Markern ein
 *   eigene eigene Marker, Stellen im Stück in Sekunden, aufsteigend
 */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === 'object' && module.exports) module.exports = modul;
  else wurzel.Ton80 = modul;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SAMPLE_RATE = 48000;
  /** Spitzenwerte der Wellenform je Sekunde. */
  const SPITZEN_RATE = 100;
  const GRENZEN = Object.freeze({ dauerMax: 600, bytesMax: 100 * 1024 * 1024, gainMax: 150, blendeMax: 5, nameMax: 120, eigeneMax: 200 });
  const MARKER = Object.freeze(['aus', 'schlag', 'takt']);
  const TEILE = Object.freeze([0.5, 1, 2, 4]);
  const ENDUNGEN = Object.freeze(['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac']);
  const DATEI = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.wav$/;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const zahl = (x) => typeof x === 'number' && Number.isFinite(x);

  /** true, wenn der Name eine Musikdatei unter StudioDaten/Ton bezeichnen kann. */
  const dateiGueltig = (name) => typeof name === 'string' && DATEI.test(name);

  /** true, wenn der Dateiname eine erlaubte Endung hat. */
  function endungErlaubt(name) {
    const m = /\.[a-z0-9]+$/i.exec(String(name || ''));
    return !!m && ENDUNGEN.includes(m[0].toLowerCase());
  }

  /** Vorgaben für ein frisch geladenes Stück. */
  function neu(ton, name) {
    return { ton, name: String(name || 'Musik').slice(0, GRENZEN.nameMax), start: 0, gain: 100, ein: 0, aus: 0, stumm: false };
  }

  /**
   * Prüft gespeicherte Musikangaben. Liefert true für „keine Musik“ (null oder undefined)
   * und für vollständige, gültige Angaben.
   */
  function pruefe(a) {
    if (a == null) return true;
    if (typeof a !== 'object' || Array.isArray(a)) return false;
    return dateiGueltig(a.ton) && typeof a.name === 'string' && a.name.length <= GRENZEN.nameMax
      && zahl(a.start) && a.start >= 0 && a.start <= GRENZEN.dauerMax
      && zahl(a.gain) && a.gain >= 0 && a.gain <= GRENZEN.gainMax
      && zahl(a.ein) && a.ein >= 0 && a.ein <= GRENZEN.blendeMax
      && zahl(a.aus) && a.aus >= 0 && a.aus <= GRENZEN.blendeMax
      && typeof a.stumm === 'boolean'
      && (a.marker === undefined || MARKER.includes(a.marker))
      && (a.teil === undefined || TEILE.includes(a.teil))
      && (a.rasten === undefined || typeof a.rasten === 'boolean')
      && (a.eigene === undefined || (Array.isArray(a.eigene) && a.eigene.length <= GRENZEN.eigeneMax
        && a.eigene.every((t, i) => zahl(t) && t >= 0 && t <= GRENZEN.dauerMax && (!i || t > a.eigene[i - 1]))));
  }

  /**
   * Blenden so kürzen, dass sie in die Szene passen (zusammen höchstens die Szenendauer).
   * @returns {{ein:number, aus:number}}
   */
  function blenden(a, dauer) {
    let ein = clamp(a.ein || 0, 0, GRENZEN.blendeMax), aus = clamp(a.aus || 0, 0, GRENZEN.blendeMax);
    if (ein + aus > dauer) { const f = dauer / (ein + aus); ein = Math.floor(ein * f * 1000) / 1000; aus = Math.floor(aus * f * 1000) / 1000; }
    return { ein, aus };
  }

  /**
   * Lautstärkefaktor zur Szenenzeit t (0 = still, 1 = unverändert, bis 1,5).
   * Dieselbe Regel rechnet FFmpeg im Export: lineare Blenden, danach die Lautstärke.
   */
  function lautstaerke(a, t, dauer) {
    if (!a || a.stumm || !(t >= 0) || t > dauer) return 0;
    const b = blenden(a, dauer);
    let f = clamp(a.gain, 0, GRENZEN.gainMax) / 100;
    if (b.ein > 0 && t < b.ein) f *= t / b.ein;
    if (b.aus > 0 && t > dauer - b.aus) f *= Math.max(0, (dauer - t) / b.aus);
    return f;
  }

  /** Stelle im Stück (Sekunden) zur Szenenzeit t. */
  const stelle = (a, t) => a.start + t;

  /** true, wenn zur Szenenzeit t noch Musik vorhanden ist (das Stück kann kürzer sein als die Szene). */
  const klingt = (a, t, stueckDauer) => !!a && !a.stumm && a.gain > 0 && stelle(a, t) < stueckDauer;

  /**
   * Tonangaben für POST /export54/start. null, wenn die Szene stumm exportiert wird.
   * @param {object|null} a Musikangaben der Szene
   * @param {number} dauer Szenendauer in ganzen Sekunden
   */
  function exportAngaben(a, dauer) {
    if (!a || a.stumm || !(a.gain > 0) || !pruefe(a)) return null;
    const b = blenden(a, dauer);
    return { ton: a.ton, startSample: Math.round(a.start * SAMPLE_RATE), ein: b.ein, aus: b.aus, lautstaerke: Math.round(a.gain) / 100, quelle: 'szene' };
  }

  /**
   * Spitzenwerte für die Wellenform aus PCM 16 Bit: je Abschnitt der grösste Betrag aller Kanäle, 0 bis 255.
   * Zustand über mehrere Aufrufe (Datei wird in Stücken gelesen) trägt `lauf`.
   * @param {Int16Array} pcm verschachtelte Samples
   * @param {{kanaele:number, proWert:number, im:number, max:number, aus:number[]}} lauf
   */
  function spitzenWeiter(pcm, lauf) {
    const k = lauf.kanaele;
    for (let i = 0; i + k <= pcm.length; i += k) {
      for (let c = 0; c < k; c++) { const v = Math.abs(pcm[i + c]); if (v > lauf.max) lauf.max = v; }
      if (++lauf.im >= lauf.proWert) { lauf.aus.push(Math.min(255, Math.round((lauf.max / 32768) * 255))); lauf.im = 0; lauf.max = 0; }
    }
    return lauf;
  }
  const spitzenStart = (kanaele = 2, rate = SAMPLE_RATE) => ({ kanaele, proWert: Math.round(rate / SPITZEN_RATE), im: 0, max: 0, aus: [] });
  /** Schliesst einen angefangenen Abschnitt ab und liefert die Werte. */
  function spitzenEnde(lauf) {
    if (lauf.im > 0) { lauf.aus.push(Math.min(255, Math.round((lauf.max / 32768) * 255))); lauf.im = 0; lauf.max = 0; }
    return lauf.aus;
  }

  /**
   * Wellenform eines Ausschnitts auf n Spalten verdichten (je Spalte der grösste Wert, 0 bis 1).
   * Hinter dem Ende des Stücks stehen Nullen.
   */
  function ausschnitt(spitzen, von, dauer, n, aus = new Float32Array(n)) {
    for (let x = 0; x < n; x++) {
      const a = Math.floor((von + (dauer * x) / n) * SPITZEN_RATE), b = Math.max(a + 1, Math.floor((von + (dauer * (x + 1)) / n) * SPITZEN_RATE));
      let m = 0;
      for (let i = Math.max(0, a); i < b && i < spitzen.length; i++) if (spitzen[i] > m) m = spitzen[i];
      aus[x] = m / 255;
    }
    return aus;
  }

  // ── Etappe 8.1 · Takt, Marker, Einrasten ─────────────────────────────────────────────

  /** Markereinstellungen einer Szene mit Vorgaben: Takt-Raster, jeder Schlag, Einrasten aus. */
  function takt(a) {
    return {
      marker: a && MARKER.includes(a.marker) ? a.marker : 'takt',
      teil: a && TEILE.includes(a.teil) ? a.teil : 1,
      rasten: !!(a && a.rasten),
      eigene: a && Array.isArray(a.eigene) ? a.eigene : [],
    };
  }

  /**
   * Gleichmässiges Raster aus Tempo und erkannten Schlägen: Periode und Lage so, dass die Schläge
   * möglichst genau auf dem Raster liegen. Das gerundete Tempo allein würde über Minuten weglaufen,
   * deshalb wird die Periode an den Schlägen nachgeführt (Ausgleichsgerade über die Schlagnummern).
   * @param {Array<[number,number]>} schlaege [Zeit in s, Stärke 0…1], aufsteigend
   * @param {number} bpm Tempo aus der Analyse, 0 wenn unklar
   * @returns {{periode:number, phase:number, bpm:number}|null}
   */
  function raster(schlaege, bpm) {
    if (!(bpm >= 30 && bpm <= 300) || !Array.isArray(schlaege) || schlaege.length < 4) return null;
    let periode = 60 / bpm, phase = 0;
    const anfang = schlaege[0][0], schluss = schlaege[schlaege.length - 1][0];
    // Lage aus den Schlägen der ersten Sekunden (gewichtetes Kreismittel).
    {
      let x = 0, y = 0;
      for (const [t, s] of schlaege) { if (t > anfang + 20) break; const w = (2 * Math.PI * t) / periode; x += s * Math.cos(w); y += s * Math.sin(w); }
      phase = ((Math.atan2(y, x) / (2 * Math.PI)) * periode + periode) % periode;
    }
    // Das Fenster wächst von 20 s an: so bleibt die Zuordnung Schlag → Schlagnummer auch dann richtig,
    // wenn das Starttempo leicht daneben liegt.
    for (let fenster = 20; ; fenster *= 2) {
      for (let runde = 0; runde < 2; runde++) {
        let n = 0, sk = 0, st = 0, skk = 0, skt = 0;
        for (const [t, s] of schlaege) {
          if (t > anfang + fenster) break;
          const k = Math.round((t - phase) / periode), rest = t - phase - k * periode;
          if (Math.abs(rest) > 0.2 * periode) continue;
          n += s; sk += s * k; st += s * t; skk += s * k * k; skt += s * k * t;
        }
        const nenner = n * skk - sk * sk;
        if (!(n > 0) || Math.abs(nenner) < 1e-9) break;
        const steigung = (n * skt - sk * st) / nenner, a0 = (st - steigung * sk) / n;
        if (!(steigung > 0.2 && steigung < 2) || Math.abs(steigung - periode) > 0.03 * periode) break;
        periode = steigung; phase = ((a0 % periode) + periode) % periode;
      }
      if (anfang + fenster >= schluss) break;
    }
    return { periode, phase, bpm: Math.round(600 / periode) / 10 };
  }

  /**
   * Marker der Szene in Szenenzeit, aufsteigend, ohne Doppelte.
   * @param {object|null} a Musikangaben der Szene
   * @param {{schlaege?:Array<[number,number]>, periode?:number, phase?:number}|null} t Taktangaben des Stücks (vom Server)
   * @param {number} dauer Szenendauer in Sekunden
   * @param {number} [stueck] Dauer des Stücks; dahinter gibt es keine Marker
   * @returns {Array<{t:number, art:'takt'|'schlag'|'eigen', s:number}>}
   */
  function marken(a, t, dauer, stueck = Infinity) {
    if (!a) return [];
    const e = takt(a), aus = [], ende = Math.min(dauer, stueck - a.start);
    const dazu = (zeit, art, s) => { const x = Math.round((zeit - a.start) * 1000) / 1000; if (x >= 0 && x <= ende + 1e-9) aus.push({ t: Math.min(dauer, x), art, s }); };
    if (t && e.marker === 'schlag' && Array.isArray(t.schlaege)) for (const [zeit, s] of t.schlaege) dazu(zeit, 'schlag', s);
    if (t && e.marker === 'takt' && t.periode > 0) {
      const schritt = t.periode * e.teil;
      // Halbe Schläge liegen zwischen den Schlägen, grössere Schritte zählen vom ersten Schlag des Stücks.
      for (let k = Math.ceil((a.start - t.phase) / schritt - 1e-9); ; k++) {
        const zeit = t.phase + k * schritt;
        if (zeit - a.start > ende + 1e-9 || aus.length > 4000) break;
        dazu(zeit, 'takt', e.teil === 0.5 && Math.abs(k % 2) === 1 ? 0.4 : 1);
      }
    }
    for (const zeit of e.eigene) dazu(zeit, 'eigen', 1);
    aus.sort((x, y) => x.t - y.t || (x.art === 'eigen' ? -1 : 1));
    return aus.filter((m, i) => !i || m.t - aus[i - 1].t > 0.0005);
  }

  /** Nächstgelegener Marker zu t innerhalb der Toleranz (Sekunden), sonst t unverändert. */
  function rasten(liste, t, toleranz) {
    let a = 0, b = liste.length - 1;
    if (b < 0 || !(toleranz > 0)) return t;
    while (a < b) { const m = (a + b) >> 1; if (liste[m].t < t) a = m + 1; else b = m; }
    let best = t, weit = toleranz;
    for (const i of [a - 1, a]) if (i >= 0 && i < liste.length && Math.abs(liste[i].t - t) <= weit) { weit = Math.abs(liste[i].t - t); best = liste[i].t; }
    return best;
  }

  /** Nächster (richtung 1) oder voriger (−1) Marker ab t, oder null. */
  function nachbar(liste, t, richtung) {
    if (richtung > 0) { for (const m of liste) if (m.t > t + 0.00051) return m.t; return null; }
    for (let i = liste.length - 1; i >= 0; i--) if (liste[i].t < t - 0.00051) return liste[i].t;
    return null;
  }

  /** Eigenen Marker an der Stelle im Stück setzen oder, wenn dort schon einer liegt, entfernen. Liefert die neue Liste. */
  function eigenerMarker(eigene, stelleImStueck) {
    const x = Math.round(stelleImStueck * 1000) / 1000, liste = (eigene || []).slice();
    const i = liste.findIndex((t) => Math.abs(t - x) < 0.0105);
    if (i >= 0) { liste.splice(i, 1); return liste; }
    if (liste.length >= GRENZEN.eigeneMax || !(x >= 0 && x <= GRENZEN.dauerMax)) return liste;
    liste.push(x); liste.sort((p, q) => p - q);
    return liste;
  }

  /** 0:07 oder 3:25 */
  const zeitText = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  return { SAMPLE_RATE, SPITZEN_RATE, GRENZEN, ENDUNGEN, dateiGueltig, endungErlaubt, neu, pruefe, blenden, lautstaerke, stelle, klingt, exportAngaben, spitzenStart, spitzenWeiter, spitzenEnde, ausschnitt, zeitText, MARKER, TEILE, takt, raster, marken, rasten, nachbar, eigenerMarker };
});
