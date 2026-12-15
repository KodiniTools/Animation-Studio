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
  const GRENZEN = Object.freeze({ dauerMax: 600, bytesMax: 100 * 1024 * 1024, gainMax: 150, blendeMax: 5, nameMax: 120 });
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
      && typeof a.stumm === 'boolean';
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

  /** 0:07 oder 3:25 */
  const zeitText = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  return { SAMPLE_RATE, SPITZEN_RATE, GRENZEN, ENDUNGEN, dateiGueltig, endungErlaubt, neu, pruefe, blenden, lautstaerke, stelle, klingt, exportAngaben, spitzenStart, spitzenWeiter, spitzenEnde, ausschnitt, zeitText };
});
