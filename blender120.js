// Etappe 12.0 und 12.1 · Blender-Integration: Regeln ohne Blender (in Node testbar, im Browser als Blender120).
// Hier steht, was ein Auftrag enthalten darf, wie Blenders Ausgabe gelesen wird und welche
// Auflösungen es gibt. Gestartet wird Blender ausschliesslich vom Server (blender120.cjs).
(function (wurzel, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik();
  else wurzel.Blender120 = fabrik();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Auflösungen der Arbeitsfläche. «datei» lässt Breite und Höhe der .blend-Datei unverändert. */
  const AUFLOESUNGEN = {
    datei: { label: 'Wie in der Datei', mass: null },
    hd: { label: 'HD · 1280 × 720', mass: [1280, 720] },
    fullhd: { label: 'Full HD · 1920 × 1080', mass: [1920, 1080] },
    uhd: { label: '4K · 3840 × 2160', mass: [3840, 2160] },
  };
  const ENGINES = { eevee: 'Eevee', cycles: 'Cycles' };
  // Etappe 14.2.1 · Rechengerät für Cycles. «datei» lässt die Angabe der Datei gelten.
  const GERAETE = { datei: 'Wie in der Datei', gpu: 'Grafikkarte', cpu: 'Prozessor' };
  const MINDEST = [4, 2];
  const GRENZEN = { pfad: 1000, bild: 1048574, name: 63, auftraege: 40 };
  const MARKE = 'KODINI120 ';

  const fehler = (text) => { throw new Error(text); };
  const ganz = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;

  /** «Blender 4.5.18 LTS» → [4, 5, 18]; null, wenn keine Version erkennbar ist. */
  function version(text) {
    const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(text || ''));
    return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0)] : null;
  }
  function versionGenug(text) {
    const v = version(text);
    return !!v && (v[0] > MINDEST[0] || (v[0] === MINDEST[0] && v[1] >= MINDEST[1]));
  }

  /** Pfad einer .blend-Datei, wie ihn eine Anfrage nennen darf (Form, nicht Vorhandensein). */
  function pfadGueltig(p) {
    return typeof p === 'string' && p.length > 6 && p.length <= GRENZEN.pfad && !/[\0\r\n]/.test(p) && /\.blend$/i.test(p);
  }

  /** Engine der Datei (BLENDER_EEVEE, BLENDER_EEVEE_NEXT, CYCLES, …) als Kurzname der Arbeitsfläche. */
  function engineKurz(name) {
    if (name === 'CYCLES') return 'cycles';
    return /^BLENDER_EEVEE/.test(String(name)) ? 'eevee' : null;
  }

  /**
   * Szenendaten aus dem Hilfsskript prüfen. Was Blender meldet, ist fremde Eingabe: nur bekannte
   * Felder mit plausiblen Werten gehen an die Seite weiter.
   */
  function pruefeInfo(roh) {
    if (roh === null || typeof roh !== 'object' || !Array.isArray(roh.szenen) || !roh.szenen.length) fehler('Blender hat keine Szenendaten geliefert.');
    const text = (x, max) => typeof x === 'string' ? x.slice(0, max) : '';
    const szenen = roh.szenen.slice(0, 50).map((s) => {
      if (s === null || typeof s !== 'object' || typeof s.name !== 'string' || !s.name || s.name.length > GRENZEN.name) fehler('Szenendaten unvollständig.');
      if (!ganz(s.start, 0, GRENZEN.bild) || !ganz(s.ende, 0, GRENZEN.bild) || s.ende < s.start) fehler('Bildbereich der Szene «' + s.name + '» ist ungültig.');
      if (!ganz(s.breite, 4, 65536) || !ganz(s.hoehe, 4, 65536)) fehler('Auflösung der Szene «' + s.name + '» ist ungültig.');
      const fps = Number(s.fps);
      if (!Number.isFinite(fps) || fps <= 0 || fps > 1000) fehler('Bildrate der Szene «' + s.name + '» ist ungültig.');
      return {
        name: s.name, start: s.start, ende: s.ende, schritt: ganz(s.schritt, 1, 100) ? s.schritt : 1,
        fps: Math.round(fps * 1000) / 1000, breite: s.breite, hoehe: s.hoehe,
        prozent: ganz(s.prozent, 1, 10000) ? s.prozent : 100,
        engine: text(s.engine, 40), kamera: s.kamera ? text(s.kamera, GRENZEN.name) : null,
        samples: ganz(s.samples, 1, 1000000) ? s.samples : null, ton: s.ton === true,
        geraet: s.geraet === 'GPU' ? 'gpu' : s.geraet === 'CPU' ? 'cpu' : null,
      };
    });
    const aktiv = szenen.some((s) => s.name === roh.szene) ? roh.szene : szenen[0].name;
    return {
      blender: text(roh.blender, 40), dateiVersion: text(roh.dateiVersion, 20), szene: aktiv, szenen,
      neuer: roh.neuer === true,
    };
  }

  /** Breite und Höhe, die ein Auftrag für eine Szene ergibt. */
  function masse(aufloesung, szene) {
    const a = AUFLOESUNGEN[aufloesung];
    if (!a) fehler('Auflösung unbekannt.');
    if (a.mass) return a.mass.slice();
    return [Math.round(szene.breite * szene.prozent / 100), Math.round(szene.hoehe * szene.prozent / 100)];
  }

  /** true, wenn die gewählte Auflösung ein anderes Seitenverhältnis hat als die Szene (Bildausschnitt ändert sich). */
  function andererAusschnitt(aufloesung, szene) {
    const m = AUFLOESUNGEN[aufloesung] && AUFLOESUNGEN[aufloesung].mass;
    return !!m && Math.abs(m[0] / m[1] - szene.breite / szene.hoehe) > 0.005;
  }

  /** Ton lässt sich übernehmen, wenn die Szene Ton enthält und jedes Bild gerendert wird (Schritt 1). */
  const tonMoeglich = (szene) => szene.ton === true && szene.schritt === 1;

  /** Vorgabe für die Einstellungen einer frisch geöffneten Szene: alles wie in der Datei. */
  function vorgabe(szene) {
    return {
      szene: szene.name, aufloesung: 'datei', start: szene.start, ende: szene.ende,
      engine: engineKurz(szene.engine) || 'eevee', bild: szene.start, halb: true, skripte: false, ton: tonMoeglich(szene), geraet: 'datei',
    };
  }

  /**
   * Einstellungen prüfen. `info` sind die geprüften Szenendaten der Datei. Liefert eine bereinigte
   * Kopie; fehlerhafte Angaben werden nie stillschweigend geändert, sondern abgewiesen.
   */
  function pruefe(e, info) {
    if (e === null || typeof e !== 'object') fehler('Einstellungen fehlen.');
    const szene = info.szenen.find((s) => s.name === e.szene);
    if (!szene) fehler('Die Szene «' + String(e.szene).slice(0, GRENZEN.name) + '» gibt es in dieser Datei nicht.');
    if (!Object.hasOwn(AUFLOESUNGEN, e.aufloesung)) fehler('Auflösung unbekannt.');
    if (!Object.hasOwn(ENGINES, e.engine)) fehler('Renderengine unbekannt. Möglich sind Eevee und Cycles.');
    // Aufträge und gemerkte Einstellungen aus der Zeit vor 14.2.1 nennen kein Rechengerät: dann gilt die Datei.
    const geraet = e.geraet === undefined ? 'datei' : e.geraet;
    if (!Object.hasOwn(GERAETE, geraet)) fehler('Rechengerät unbekannt. Möglich sind Grafikkarte und Prozessor.');
    if (!ganz(e.start, 0, GRENZEN.bild) || !ganz(e.ende, 0, GRENZEN.bild)) fehler('Start- und Endbild müssen ganze Zahlen ab 0 sein.');
    if (e.ende < e.start) fehler('Das Endbild liegt vor dem Startbild.');
    const bild = e.bild === undefined ? e.start : e.bild;
    if (!ganz(bild, 0, GRENZEN.bild)) fehler('Das Vorschaubild muss eine ganze Zahl ab 0 sein.');
    if (e.ton === true && !szene.ton) fehler('Die Szene «' + szene.name + '» enthält keinen Ton.');
    if (e.ton === true && szene.schritt !== 1) fehler('Ton lässt sich nur übernehmen, wenn jedes Bild gerendert wird (Bildschritt 1).');
    return {
      szene: szene.name, aufloesung: e.aufloesung, start: e.start, ende: e.ende, engine: e.engine,
      bild, halb: e.halb === true, skripte: e.skripte === true, ton: e.ton === true, geraet,
    };
  }

  /** Bildzahl und Dauer eines Bereichs. */
  function umfang(e, szene) {
    const bilder = Math.floor((e.ende - e.start) / szene.schritt) + 1;
    return { bilder, sekunden: Math.round(bilder / szene.fps * 100) / 100 };
  }

  /** Unter diesem freien Platz (Bytes) startet das Studio keinen Auftrag; bei der Hälfte hält es einen laufenden an. */
  const MINDEST_FREI = 500 * 1048576;
  /**
   * Grobe Schätzung des Platzbedarfs in Bytes: PNG-Einzelbilder (8 Bit RGB, etwa halb so gross wie
   * unkomprimiert) und das MP4. `jeBild` ersetzt die Schätzung durch die gemessene Grösse fertiger Bilder.
   */
  function platzBedarf(breite, hoehe, bilder, jeBild) {
    const px = breite * hoehe;
    const b = Math.round(bilder * (jeBild > 0 ? jeBild : px * 1.5)), v = Math.round(bilder * px * 0.15);
    return { bilder: b, video: v, summe: b + v };
  }
  /** Bytes als «850 MB» oder «1,2 GB». */
  function groesseText(n) {
    if (!Number.isFinite(n) || n < 0) return '–';
    if (n >= 1073741824) return (n / 1073741824).toFixed(n >= 10737418240 ? 0 : 1).replace('.', ',') + ' GB';
    return Math.max(1, Math.round(n / 1048576)) + ' MB';
  }

  const dauer = (text) => {
    const t = String(text).split(':').map(Number);
    return t.some((x) => !Number.isFinite(x)) ? null : t.reduce((a, x) => a * 60 + x, 0);
  };

  /**
   * Eine Zeile aus Blenders Ausgabe lesen.
   *   «KODINI120 {…}»                  → { art: 'meldung', daten }
   *   «Fra:3 … | Sample 4/16»          → { art: 'bild', bild: 3, sample: 4, von: 16, rest }
   *   «Saved: '…/b_0003.png'»          → { art: 'gespeichert', pfad }
   *   «Time: 00:06.12 (Saving: …)»     → { art: 'zeit', sekunden: 6.12 }
   * Alles andere ergibt null und gehört nur ins Protokoll.
   */
  function liesZeile(zeile) {
    const z = String(zeile).replace(/\r$/, '');
    if (z.startsWith(MARKE)) {
      try { const daten = JSON.parse(z.slice(MARKE.length)); return daten && typeof daten === 'object' ? { art: 'meldung', daten } : null; } catch { return null; }
    }
    let m = /^Fra:(\d+) /.exec(z);
    if (m) {
      const aus = { art: 'bild', bild: Number(m[1]), sample: null, von: null, rest: null };
      const s = /\bSample (\d+)\/(\d+)/.exec(z);
      if (s) { aus.sample = Number(s[1]); aus.von = Number(s[2]); }
      const r = /\bRemaining:([\d:.]+)/.exec(z);
      if (r) aus.rest = dauer(r[1]);
      return aus;
    }
    m = /^Saved: '(.+)'\s*$/.exec(z);
    if (m) return { art: 'gespeichert', pfad: m[1] };
    m = /^\s*Time: ([\d:.]+) \(Saving/.exec(z);
    if (m) return { art: 'zeit', sekunden: dauer(m[1]) };
    return null;
  }

  /** Bildnummern eines Bereichs in Renderreihenfolge. */
  function bildnummern(start, ende, schritt) {
    const aus = [];
    for (let n = start; n <= ende; n += schritt) aus.push(n);
    return aus;
  }
  /** Dateiname eines Bildes der Folge, so wie Blender ihn aus «b_####» bildet. */
  const bildname = (n) => 'b_' + String(n).padStart(4, '0') + '.png';
  /** Bildnummer aus einem Pfad, den Blender mit «Saved:» meldet; null, wenn es kein Bild der Folge ist. */
  function bildAusPfad(pfad) {
    const m = /(?:^|[\\/])b_(\d{4,7})\.png$/i.exec(String(pfad));
    return m ? Number(m[1]) : null;
  }
  /**
   * Restzeit aus gemessenen Bildzeiten (Sekunden je Bild, neueste zuletzt) und der Zahl offener Bilder.
   * Gemittelt werden die letzten zehn Bilder. Ohne Messwert gibt es keine Schätzung (null).
   */
  function restzeit(zeiten, offen) {
    const z = zeiten.filter((x) => Number.isFinite(x) && x > 0).slice(-10);
    if (!z.length) return null;
    const mittel = z.reduce((a, x) => a + x, 0) / z.length;
    return { jeBild: Math.round(mittel * 100) / 100, rest: Math.round(mittel * Math.max(0, offen)) };
  }
  /** Name der fertigen Videodatei: «Blender-<Projektname>-<8 Zeichen>.mp4». */
  function videoname(datei, id) {
    const basis = String(datei).split(/[\\/]/).pop().replace(/\.blend$/i, '').replace(/[^\p{L}\p{N} ._()-]/gu, '_').trim().slice(0, 60) || 'Projekt';
    return 'Blender-' + basis + '-' + String(id).replace(/[^a-f0-9]/g, '').slice(0, 8) + '.mp4';
  }
  const VIDEONAME = /^Blender-[\p{L}\p{N} ._()-]{1,60}-[a-f0-9]{8}\.mp4$/u;

  /** Sekunden als «1 min 05 s» oder «7,4 s». */
  function zeitText(s) {
    if (!Number.isFinite(s) || s < 0) return '–';
    if (s < 60) return (Math.round(s * 10) / 10).toString().replace('.', ',') + ' s';
    const m = Math.floor(s / 60), r = Math.round(s - m * 60);
    return m < 60 ? m + ' min ' + String(r).padStart(2, '0') + ' s' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
  }

  const GPU_ARTEN = { OPTIX: 'OptiX', CUDA: 'CUDA', HIP: 'HIP', ONEAPI: 'oneAPI', METAL: 'Metal' };
  /**
   * Meldung des Hilfsskripts, womit Cycles wirklich rechnet, bereinigt: {geraet: 'gpu'|'cpu', art, ersatz}.
   * `ersatz`: gewünscht war die Grafikkarte, Blender fand aber keine.
   */
  function rechnet(roh) {
    if (roh === null || typeof roh !== 'object' || (roh.geraet !== 'gpu' && roh.geraet !== 'cpu')) return null;
    return { geraet: roh.geraet, art: roh.geraet === 'gpu' && Object.hasOwn(GPU_ARTEN, roh.art) ? roh.art : null, ersatz: roh.geraet === 'cpu' && roh.ersatz === true };
  }
  /** «Grafikkarte (OptiX)», «Prozessor» oder «Prozessor, weil Blender keine Grafikkarte für Cycles fand». */
  function rechnetText(r) {
    if (!r) return '';
    return r.geraet === 'gpu' ? 'Grafikkarte' + (r.art ? ' (' + GPU_ARTEN[r.art] + ')' : '') : r.ersatz ? 'Prozessor, weil Blender keine Grafikkarte für Cycles fand' : 'Prozessor';
  }

  return {
    GERAETE, rechnet, rechnetText,
    AUFLOESUNGEN, ENGINES, MINDEST, GRENZEN, MARKE,
    version, versionGenug, pfadGueltig, engineKurz, pruefeInfo, masse, andererAusschnitt, vorgabe, pruefe, umfang, liesZeile, zeitText, bildnummern, bildname, bildAusPfad, restzeit, videoname, VIDEONAME,
    tonMoeglich, platzBedarf, groesseText, MINDEST_FREI,
  };
});
