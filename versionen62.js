/*
 * Kodini Animation Studio · Etappe 6.2 · Rechenmodul für Sicherung und Versionen
 *
 * Reine Funktionen ohne DOM und ohne Speicherzugriff. Der Szeneneditor
 * (szene.html), der Server (sicherung62.cjs, schnitt.cjs) und die Tests
 * (test/versionen62.test.cjs) verwenden dieselben Regeln.
 *
 * Begriffe
 *   Stand     Szene mit allem, was zum Öffnen nötig ist:
 *             { scene, seq, images: [[src, name]], fonts: [[id, bytes]] }
 *   Zerlegt   Derselbe Stand, Bilder und Schriften nur als SHA-256-Verweis:
 *             { scene, seq, images: [[hash, name]], fonts: [[id, hash]] }
 *   Medium    Ein Bild { src } oder eine Schrift { bytes }, abgelegt unter
 *             seinem Hash. Gleiche Bilder in vielen Versionen liegen nur
 *             einmal im Speicher.
 */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === 'object' && module.exports) module.exports = modul;
  else wurzel.Versionen62 = modul;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MINUTE = 60 * 1000;
  const STUNDE = 60 * MINUTE;
  const TAG = 24 * STUNDE;
  const WOCHE = 7 * TAG;

  /** Arten von Versionen mit Anzeigetext. */
  const ARTEN = {
    gesichert: 'Gesichert',
    auto: 'Automatisch',
    vor: 'Vor Wiederherstellung',
    absturz: 'Nach Absturz gerettet',
  };

  /** Zeiten und Grenzen. Eine Stelle für Editor, Server, Anleitung und Tests. */
  const REGELN = {
    autoNachRuhe: 30 * 1000, // automatische Sicherung 30 s nach der letzten Änderung
    autoSpaetestens: 2 * MINUTE, // spätestens alle 2 min bei Dauerarbeit
    zwischenstand: 10 * MINUTE, // automatische Version alle 10 min aktiver Arbeit
    gesichertBehalten: 30, // die letzten 30 gesicherten Versionen
    autoVoll: TAG, // automatische Versionen der letzten 24 h vollständig
    autoTage: 14, // danach eine je Tag für 14 Tage
    vorTage: 14, // „Vor Wiederherstellung“ 14 Tage, höchstens 20
    vorMax: 20,
    absturzTage: 7, // Gerettete Stände 7 Tage
    hoechstens: 200, // harte Obergrenze je Szene (angeheftete zählen nicht)
    sicherungAbstand: 15 * MINUTE, // Sicherungsdatei je Szene höchstens alle 15 min
    sicherungLetzte: 10, // die letzten 10 Sicherungsdateien je Szene
    sicherungWochen: 8, // danach eine je Woche für 8 Wochen
    schnittAbstand: 5 * MINUTE, // Schnittversion höchstens alle 5 min
    schnittBehalten: 30, // die letzten 30 Schnittversionen je Projekt
  };

  /** Tagesnummer in Ortszeit. offsetMin wie Date#getTimezoneOffset (MEZ = -60). */
  function tagNummer(zeit, offsetMin = 0) {
    return Math.floor((zeit - offsetMin * MINUTE) / TAG);
  }

  /**
   * Aufbewahrungsregel für die Versionen einer Szene.
   * @param {Array<{vid:string,time:number,kind:string,pinned?:boolean}>} liste
   * @param {number} jetzt Zeitpunkt in ms
   * @param {number} [offsetMin] Zeitzonenversatz für die Tagesgrenze
   * @returns {{behalten:Set<string>, loeschen:string[]}}
   */
  function aufbewahren(liste, jetzt, offsetMin = 0) {
    const R = REGELN;
    const neu = liste.slice().sort((a, b) => b.time - a.time);
    const behalten = new Set();
    let gesichert = 0, vor = 0;
    const autoTage = new Set();
    for (const v of neu) {
      const alter = jetzt - v.time;
      if (v.pinned) { behalten.add(v.vid); continue; }
      if (v.kind === 'gesichert') {
        if (gesichert < R.gesichertBehalten) { behalten.add(v.vid); gesichert++; }
      } else if (v.kind === 'auto') {
        if (alter <= R.autoVoll) behalten.add(v.vid);
        else if (alter <= R.autoTage * TAG) {
          const tag = tagNummer(v.time, offsetMin);
          if (!autoTage.has(tag)) { autoTage.add(tag); behalten.add(v.vid); }
        }
      } else if (v.kind === 'vor') {
        if (alter <= R.vorTage * TAG && vor < R.vorMax) { behalten.add(v.vid); vor++; }
      } else if (v.kind === 'absturz') {
        if (alter <= R.absturzTage * TAG) behalten.add(v.vid);
      }
    }
    // Harte Obergrenze: älteste nicht angeheftete zuerst entfernen.
    const frei = neu.filter(v => behalten.has(v.vid) && !v.pinned);
    for (const v of frei.slice(R.hoechstens)) behalten.delete(v.vid);
    return { behalten, loeschen: neu.filter(v => !behalten.has(v.vid)).map(v => v.vid) };
  }

  /** ISO-Woche (Jahr*100+Woche) eines Zeitpunkts in UTC. */
  function isoWoche(zeit) {
    const d = new Date(zeit);
    const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    const tagImJahr = (new Date(t).getUTCDay() + 6) % 7; // Montag = 0
    const donnerstag = t - tagImJahr * TAG + 3 * TAG;
    const jahr = new Date(donnerstag).getUTCFullYear();
    const erster = Date.UTC(jahr, 0, 4);
    const ersterMontag = erster - ((new Date(erster).getUTCDay() + 6) % 7) * TAG;
    return jahr * 100 + 1 + Math.floor((donnerstag - ersterMontag) / WOCHE);
  }

  /**
   * Aufbewahrung der Sicherungsdateien einer Szene: die letzten 10 und
   * je ISO-Woche die neueste, für 8 Wochen.
   * @param {Array<{name:string,zeit:number}>} dateien
   */
  function sicherungenBehalten(dateien, jetzt) {
    const R = REGELN;
    const neu = dateien.slice().sort((a, b) => b.zeit - a.zeit);
    const behalten = new Set(neu.slice(0, R.sicherungLetzte).map(d => d.name));
    const wochen = new Set();
    for (const d of neu) {
      if (jetzt - d.zeit > R.sicherungWochen * WOCHE) continue;
      const w = isoWoche(d.zeit);
      if (!wochen.has(w)) { wochen.add(w); behalten.add(d.name); }
    }
    return { behalten, loeschen: neu.filter(d => !behalten.has(d.name)).map(d => d.name) };
  }

  /** Dateiname für eine Sicherung oder Schnittversion. Nur [0-9TZ-]. */
  function zeitName(zeit, endung) {
    return new Date(zeit).toISOString().replace(/[:.]/g, '-') + endung;
  }
  const ZEIT_NAME = /^(\d{4})-(\d\d)-(\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z\.(kodini|json)$/;
  /** Zeitpunkt aus einem Dateinamen von zeitName, sonst null. */
  function zeitAusName(name) {
    const m = ZEIT_NAME.exec(name);
    if (!m) return null;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]);
    return Number.isFinite(t) && zeitName(t, '.' + m[8]) === name ? t : null;
  }

  const HASH = /^[a-f0-9]{64}$/;
  const istHash = h => typeof h === 'string' && HASH.test(h);

  /**
   * Zerlegt einen Stand in Szene plus Verweise.
   * @param {object} stand { scene, seq, images:[[src,name]], fonts:[[id,bytes]] }
   * @param {(wert:string|ArrayBuffer)=>Promise<string>} hash SHA-256 als Hex
   * @returns {Promise<{zerlegt:object, medien:Map<string,object>}>}
   */
  async function zerlegen(stand, hash) {
    const medien = new Map();
    const images = [];
    for (const [src, name] of stand.images) {
      const h = await hash(src);
      medien.set(h, { src });
      images.push([h, name]);
    }
    const fonts = [];
    for (const [id, bytes] of stand.fonts) {
      const h = await hash(bytes);
      medien.set(h, { bytes });
      fonts.push([id, h]);
    }
    return { zerlegt: { scene: stand.scene, seq: stand.seq, images, fonts }, medien };
  }

  /**
   * Setzt einen zerlegten Stand wieder zusammen.
   * @param {object} zerlegt
   * @param {(hash:string)=>object|undefined} medium liefert { src } oder { bytes }
   */
  function zusammensetzen(zerlegt, medium) {
    const fehlt = h => { throw Error('Version unvollständig: Bild oder Schrift fehlt im Speicher (' + String(h).slice(0, 8) + ').'); };
    const images = zerlegt.images.map(([h, name]) => {
      const m = medium(h);
      if (!m || typeof m.src !== 'string') fehlt(h);
      return [m.src, name];
    });
    const fonts = zerlegt.fonts.map(([id, h]) => {
      const m = medium(h);
      if (!m || !m.bytes) fehlt(h);
      return [id, m.bytes];
    });
    return { scene: zerlegt.scene, seq: zerlegt.seq, images, fonts };
  }

  /** Grobe Formprüfung eines zerlegten Stands (Inhalt prüft inspect56). */
  function pruefeZerlegt(z) {
    return !!z && typeof z === 'object' && !!z.scene && Array.isArray(z.scene.items) &&
      Number.isSafeInteger(z.seq) && z.seq >= 0 &&
      Array.isArray(z.images) && z.images.every(p => Array.isArray(p) && istHash(p[0]) && typeof p[1] === 'string') &&
      Array.isArray(z.fonts) && z.fonts.every(p => Array.isArray(p) && typeof p[0] === 'string' && istHash(p[1]));
  }

  /** Alle Medien-Hashes, auf die die übergebenen zerlegten Stände verweisen. */
  function referenzen(zerlegte) {
    const r = new Set();
    for (const z of zerlegte) {
      if (!z) continue;
      for (const [h] of z.images || []) r.add(h);
      for (const [, h] of z.fonts || []) r.add(h);
    }
    return r;
  }

  /**
   * Prüft Kopf und Länge einer .kodini-Datei (KODINI-1, 64 Hex-Zeichen, Body).
   * Den Hash selbst vergleicht der Aufrufer.
   * @returns {{hash:string, body:Uint8Array}|null}
   */
  function kodiniTeile(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 76) return null;
    const kopf = String.fromCharCode(...bytes.subarray(0, 74));
    if (!kopf.startsWith('KODINI-1\n') || kopf[73] !== '\n') return null;
    const hash = kopf.slice(9, 73);
    if (!HASH.test(hash)) return null;
    return { hash, body: bytes.subarray(74) };
  }

  /** Wann der Editor automatisch sichern soll. Rückgabe: Wartezeit in ms. */
  function autoWarten(letzteAenderung, ersteUngesichert, jetzt) {
    const R = REGELN;
    const ruhe = letzteAenderung + R.autoNachRuhe - jetzt;
    const spaet = ersteUngesichert + R.autoSpaetestens - jetzt;
    return Math.max(0, Math.min(ruhe, spaet));
  }

  return {
    ARTEN, REGELN, MINUTE, STUNDE, TAG, WOCHE,
    tagNummer, aufbewahren, isoWoche, sicherungenBehalten,
    zeitName, zeitAusName, istHash,
    zerlegen, zusammensetzen, pruefeZerlegt, referenzen,
    kodiniTeile, autoWarten,
  };
});
