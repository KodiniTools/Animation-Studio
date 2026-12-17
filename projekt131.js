/**
 * Kodini Animation Studio · Etappe 13.1 · Projektdatei (.kodini) lesen, prüfen, schreiben
 *
 * Gemeinsame Regeln für Oberfläche (szene.html) und Tests. Reine Funktionen ohne Browser und
 * ohne Dateizugriff. Der Code stand bis 12.3 in szene.html (inspect56, build56, unpack56) und
 * ist hier unverändert zusammengefasst, damit Import und Export automatisch prüfbar sind.
 *
 * Aufbau einer Projektdatei (unverändert seit 5.6):
 *   "KODINI-1\n" + SHA-256 des Rumpfs als 64 Hex-Zeichen + "\n" + Rumpf
 *   Rumpf = JSON { version: 1, name, preview, scene, seq, images, fonts }
 *     preview  Vorschaubild als data:-Adresse (webp, png oder jpeg)
 *     scene    die Szene (Ebenen, Hintergrund, Dauer; wahlfrei Kamera, Drehbuch, Musik, 3D)
 *     seq      höchste vergebene Ebenen-Nummer
 *     images   eigene Bilder als [data:-Adresse, Name]
 *     fonts    eigene Schriften als Base64
 * Neuere Etappen haben nur wahlfreie Felder ergänzt. Eine Datei aus einer älteren Etappe
 * bleibt deshalb lesbar; test/projekt131.test.cjs prüft das mit echten Dateien aus 6.2 bis 12.3.
 *
 * Was den Browser braucht (Bilder dekodieren, SVG untersuchen, Schriften laden), bleibt in szene.html.
 */
(function (wurzel, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik(require('./effekte6.js'), require('./regie90.js'), require('./ton80.js'), require('./drei110.js'));
  else wurzel.Projekt131 = fabrik(wurzel.Effekte6, wurzel.Regie90, wurzel.Ton80, wurzel.Drei110);
})(typeof self !== 'undefined' ? self : this, function (E, R90, T80, D110) {
  'use strict';

  /** Höchstgrösse einer Projektdatei in Bytes (200 MiB). */
  const GRENZE = 200 * 1024 * 1024;
  const KOPF = 'KODINI-1\n';
  /** Vorgabewerte der Ebenen-Effekte. Fehlende Felder einer Ebene gelten mit diesen Werten. */
  const FX_VORGABE = Object.freeze({ delay: 0, entry: 'none', exit: 'none', tin: 1, tout: 1, ease: 'soft', axis: 'z', spin: 0, zoom: 100, pulse: 0, float: 0, hz: .6, path: null, ...E.FX6_STANDARD });
  const UNGUELTIG = 'Projekt enthält ungültige oder fehlende Daten.';

  class ProjektFehler extends Error {
    constructor(text) { super(text); this.name = 'ProjektFehler'; }
  }
  function gilt(ok, text = UNGUELTIG) { if (!ok) throw new ProjektFehler(text); }

  /**
   * Prüft Szene und Zubehör eines Projekts. Wirft ProjektFehler mit einer Meldung für die Oberfläche.
   * @param {{scene:object, seq:number, images:Array, fonts:Array}} d von images und fonts zählt nur die Anzahl
   */
  function pruefe(d) {
    const s = d.scene, num = (n) => Number.isFinite(n) && Math.abs(n) < 1e9, idx = (i, n) => Number.isInteger(i) && i >= 0 && i < n;
    gilt(Array.isArray(d.images) && Array.isArray(d.fonts) && Array.isArray(s?.items) && Number.isSafeInteger(d.seq) && d.seq >= 0);
    gilt(s.seconds >= 1 && s.seconds <= 60 && num(s.seconds) && num(s.id));
    gilt(s.camera == null || E.pruefeKamera(s.camera, s.seconds));
    gilt(R90.pruefe(s.regie, s.seconds) && s.items.every((o) => o && typeof o === 'object') && R90.pruefeZuordnung(s), 'Das Drehbuch der Szene ist ungültig.');
    gilt(T80.pruefe(s.audio));
    gilt(D110.zaehle(s) <= D110.GRENZEN.ebenen, 'Die Szene enthält zu viele 3D-Ebenen.');
    const b = s.bg, colour = (c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c);
    gilt(['alpha', 'grad', 'flat', 'pic'].includes(b?.mode) && colour(b.one) && colour(b.two) && idx(b.pic, d.images.length + 4));
    const ids = new Set();
    for (const o of s.items) {
      gilt(Number.isSafeInteger(o?.id) && o.id > 0 && o.id <= d.seq && !ids.has(o.id)); ids.add(o.id);
      gilt([o.x, o.y, o.r, o.opacity].every(num) && o.opacity >= 0 && o.opacity <= 100 && (o.end53 == null || num(o.end53)));
      if (o.d != null) gilt(o.i == null && o.p == null && D110.pruefe(o.d), 'Die 3D-Ebene der Szene ist ungültig.');
      else if (o.p != null) gilt(o.i == null && E.pruefePartikel(o.p));
      else if (o.i == null) gilt(typeof o.text === 'string' && num(o.size) && o.size > 0 && colour(o.color) && idx(o.font, d.fonts.length + 5));
      else gilt(idx(o.i, d.images.length + 4) && num(o.w) && o.w > 0);
      gilt(o.keys == null || Array.isArray(o.keys));
      let last = -1;
      for (const k of o.keys || []) {
        gilt([k.u, k.x, k.y, k.r, k.s, k.a].every(num) && k.u >= 0 && k.u <= 1 && k.u > last && ['linear', 'soft', 'hold'].includes(k.e)); last = k.u;
      }
      if (o.fx != null) {
        gilt(typeof o.fx === 'object' && !Array.isArray(o.fx));
        const f = { ...FX_VORGABE, ...o.fx };
        gilt([f.delay, f.tin, f.tout, f.spin, f.float, f.pulse, f.hz, f.zoom].every(num));
        gilt([f.axis, f.entry, f.exit, f.ease].every((v) => typeof v === 'string'));
        gilt(f.path == null || (Array.isArray(f.path) && f.path.length === 4 && f.path.every(num)));
        gilt(E.pruefeFx6(o.fx));
      }
    }
  }

  /** SHA-256 als 64 Hex-Zeichen. */
  async function hash(bytes) {
    const krypto = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto.subtle : require('node:crypto').webcrypto.subtle;
    const roh = await krypto.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(roh), (n) => n.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Baut die Bytes einer Projektdatei. Prüft das Projekt zuerst.
   * @param {string} name Anzeigename
   * @param {string} preview Vorschaubild als data:-Adresse
   * @param {{scene:object, seq:number, images:Array}} d
   * @param {string[]} schriften eigene Schriften als Base64, in der Reihenfolge der Szene
   * @returns {Promise<Uint8Array>}
   */
  async function baue(name, preview, d, schriften) {
    pruefe({ ...d, fonts: schriften });
    const rumpf = new TextEncoder().encode(JSON.stringify({ version: 1, name, preview, ...d, fonts: schriften }));
    gilt(rumpf.length + 75 <= GRENZE, 'Die Projektdatei ist grösser als 200 MiB.');
    const kopf = new TextEncoder().encode(KOPF + await hash(rumpf) + '\n');
    const aus = new Uint8Array(kopf.length + rumpf.length);
    aus.set(kopf); aus.set(rumpf, kopf.length);
    return aus;
  }

  const BILD = /^data:(?:image\/(?:png|x-png|jpeg|jpg|webp)|application\/octet-stream)?;base64,/i;
  const SVG = 'data:image/svg+xml;charset=utf-8,';

  /**
   * Liest die Bytes einer Projektdatei: Kopf, Prüfsumme, JSON, Version, Name, Szene, Form der Bilder
   * und Schriften. Ein beschädigtes Drehbuch wird entfernt statt die Datei abzulehnen.
   * @param {Uint8Array} bytes
   * @returns {Promise<{d:object, ohneDrehbuch:boolean}>} d = {version, name, preview, scene, seq, images, fonts}
   */
  async function lies(bytes) {
    gilt(bytes instanceof Uint8Array && bytes.length <= GRENZE, 'Maximale Dateigrösse 200 MiB.');
    const text = new TextDecoder();
    gilt(text.decode(bytes.subarray(0, 9)) === KOPF, 'Keine unterstützte Kodini-Projektdatei.');
    const rumpf = bytes.subarray(74);
    gilt(await hash(rumpf) === text.decode(bytes.subarray(9, 73)), 'Datei beschädigt oder unvollständig. Import abgebrochen.');
    let d;
    try { d = JSON.parse(text.decode(rumpf), (k, v) => { gilt(!['__proto__', 'constructor', 'prototype'].includes(k)); return v; }); }
    catch { throw new ProjektFehler('Projektdatei nicht lesbar.'); }
    gilt(d?.version === 1 && typeof d.name === 'string' && d.name.trim() && d.name.length <= 80);
    const ohneDrehbuch = R90.bereinige(d.scene);
    pruefe(d);
    gilt(typeof d.preview === 'string' && /^data:image\/(webp|png|jpeg);base64,/.test(d.preview));
    for (const paar of d.images) {
      gilt(Array.isArray(paar) && typeof paar[0] === 'string' && typeof paar[1] === 'string');
      gilt(paar[0].startsWith(SVG) || BILD.test(paar[0]));
    }
    for (const schrift of d.fonts) gilt(typeof schrift === 'string');
    return { d, ohneDrehbuch };
  }

  /** true, wenn ein Bild der Projektdatei ein SVG ist (die Oberfläche untersucht es dann auf Skripte). */
  const istSvg = (adresse) => typeof adresse === 'string' && adresse.startsWith(SVG);

  return { GRENZE, FX_VORGABE, ProjektFehler, pruefe, hash, baue, lies, istSvg };
});
