// Etappe 11.2 · 3D-Text: eigener Leser für TrueType-Schriften (.ttf). Er liefert die Umrisse eines Textes
// als Linien und Bögen, aus denen der Zeichner (drei110-seite.js) den 3D-Text formt.
// Die Datei läuft in Node und in der Seite, braucht kein Paket und lädt nichts nach.
// Gelesen werden die Tabellen head, hhea, maxp, hmtx, cmap (Format 4 und 12), loca, glyf und name.
// Nicht unterstützt: OpenType mit CFF-Umrissen (.otf), Sammlungen (.ttc), Unterschneidung und Ligaturen.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Schrift110 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class SchriftFehler extends Error {}
  const fehler = (text) => { throw new SchriftFehler(text); };
  const GRENZEN = { zeichen: 200, zeilen: 4, bytes: 30 * 1024 * 1024, punkte: 60000, tiefe: 6, teile: 256 };
  const KAPUTT = 'Die Schriftdatei ist beschädigt oder unvollständig.';

  /** Macht aus Buffer, Uint8Array oder ArrayBuffer eine DataView. */
  function sicht(daten) {
    if (daten instanceof ArrayBuffer) return new DataView(daten);
    if (ArrayBuffer.isView(daten)) return new DataView(daten.buffer, daten.byteOffset, daten.byteLength);
    return fehler('Keine Schriftdaten.');
  }
  const marke = (v, o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));

  /** Liest das Verzeichnis der Tabellen. Wirft bei allem, was keine TrueType-Schrift mit Umrissen ist. */
  function tabellen(v) {
    if (v.byteLength < 12) fehler(KAPUTT);
    const art = v.getUint32(0);
    if (marke(v, 0) === 'OTTO') fehler('Diese Schrift ist eine OpenType-Schrift mit CFF-Umrissen (.otf). Bitte eine TrueType-Schrift (.ttf) wählen.');
    if (marke(v, 0) === 'ttcf') fehler('Schriftsammlungen (.ttc) werden nicht unterstützt. Bitte eine einzelne TrueType-Schrift (.ttf) wählen.');
    if (art !== 0x00010000 && marke(v, 0) !== 'true') fehler('Das ist keine TrueType-Schrift (.ttf).');
    const n = v.getUint16(4), t = {};
    if (12 + n * 16 > v.byteLength) fehler(KAPUTT);
    for (let i = 0; i < n; i++) {
      const o = 12 + i * 16, ab = v.getUint32(o + 8), lang = v.getUint32(o + 12);
      if (ab + lang > v.byteLength) fehler(KAPUTT);
      t[marke(v, o)] = { ab, lang };
    }
    return t;
  }

  /** Name der Schrift aus der Tabelle name (voller Name, sonst Familie). */
  function nameAus(v, t) {
    if (!t) return '';
    let bester = '', rang = -1;
    const zahl = v.getUint16(t.ab + 2), texte = t.ab + v.getUint16(t.ab + 4);
    for (let i = 0; i < zahl; i++) {
      const o = t.ab + 6 + i * 12;
      if (o + 12 > t.ab + t.lang) break;
      const plattform = v.getUint16(o), sprache = v.getUint16(o + 4), id = v.getUint16(o + 6), lang = v.getUint16(o + 8), ab = texte + v.getUint16(o + 10);
      if ((id !== 4 && id !== 1) || ab + lang > t.ab + t.lang) continue;
      let s = '';
      if (plattform === 3 || plattform === 0) for (let k = 0; k + 1 < lang; k += 2) s += String.fromCharCode(v.getUint16(ab + k));
      else if (plattform === 1) for (let k = 0; k < lang; k++) s += String.fromCharCode(v.getUint8(ab + k));
      else continue;
      const r = (id === 4 ? 4 : 0) + (plattform === 3 ? 2 : 0) + (plattform === 3 && sprache === 0x409 ? 1 : 0);
      if (s && r > rang) { rang = r; bester = s; }
    }
    return bester.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80);
  }

  /** Baut die Zuordnung Zeichen → Glyphe aus der Tabelle cmap. */
  function zuordnung(v, t) {
    const zahl = v.getUint16(t.ab + 2);
    let wahl = null, rang = -1;
    for (let i = 0; i < zahl; i++) {
      const o = t.ab + 4 + i * 8, plattform = v.getUint16(o), kodierung = v.getUint16(o + 2), ab = t.ab + v.getUint32(o + 4);
      if (ab + 4 > t.ab + t.lang) continue;
      const format = v.getUint16(ab);
      let r = -1;
      if (format === 12 && ((plattform === 3 && kodierung === 10) || plattform === 0)) r = 4;
      else if (format === 4 && plattform === 3 && kodierung === 1) r = 3;
      else if (format === 4 && plattform === 0) r = 2;
      else if (format === 4 && plattform === 3 && kodierung === 0) r = 1; // Symbolschriften
      if (r > rang) { rang = r; wahl = { ab, format }; }
    }
    if (!wahl) fehler('Die Schrift enthält keine lesbare Zeichentabelle.');
    const a = wahl.ab;
    if (wahl.format === 12) {
      const gruppen = v.getUint32(a + 12);
      if (a + 16 + gruppen * 12 > t.ab + t.lang) fehler(KAPUTT);
      return (c) => {
        let lo = 0, hi = gruppen - 1;
        while (lo <= hi) {
          const m = (lo + hi) >> 1, o = a + 16 + m * 12, von = v.getUint32(o), bis = v.getUint32(o + 4);
          if (c < von) hi = m - 1; else if (c > bis) lo = m + 1; else return v.getUint32(o + 8) + (c - von);
        }
        return 0;
      };
    }
    const seg = v.getUint16(a + 6) / 2, enden = a + 14, starts = enden + seg * 2 + 2, deltas = starts + seg * 2, versatz = deltas + seg * 2;
    if (versatz + seg * 2 > t.ab + t.lang) fehler(KAPUTT);
    return (c) => {
      if (c > 0xffff) return 0;
      for (let i = 0; i < seg; i++) {
        if (v.getUint16(enden + i * 2) < c) continue;
        const start = v.getUint16(starts + i * 2);
        if (start > c) return 0;
        const delta = v.getUint16(deltas + i * 2), ro = v.getUint16(versatz + i * 2);
        if (!ro) return (c + delta) & 0xffff;
        const ort = versatz + i * 2 + ro + (c - start) * 2;
        if (ort + 2 > t.ab + t.lang) return 0;
        const g = v.getUint16(ort);
        return g ? (g + delta) & 0xffff : 0;
      }
      return 0;
    };
  }

  /**
   * Liest eine TrueType-Schrift.
   * @param {ArrayBuffer|Uint8Array|Buffer} daten Inhalt der .ttf-Datei
   * @returns {{name:string, einheiten:number, auf:number, ab:number, luft:number, glyphen:number, glyphe:(code:number)=>number, vorschub:(g:number)=>number, konturen:(g:number)=>Array}}
   */
  function lese(daten) {
    const v = sicht(daten);
    if (v.byteLength > GRENZEN.bytes) fehler('Die Schriftdatei ist grösser als 30 MB.');
    try {
      const t = tabellen(v);
      for (const n of ['head', 'hhea', 'maxp', 'hmtx', 'cmap']) if (!t[n]) fehler(KAPUTT);
      if (!t.glyf || !t.loca) fehler('Die Schrift enthält keine TrueType-Umrisse. Bitte eine TrueType-Schrift (.ttf) wählen.');
      const einheiten = v.getUint16(t.head.ab + 18), lang = v.getInt16(t.head.ab + 50) === 1;
      if (!(einheiten >= 16 && einheiten <= 16384)) fehler(KAPUTT);
      const glyphen = v.getUint16(t.maxp.ab + 4);
      const auf = v.getInt16(t.hhea.ab + 4), ab = v.getInt16(t.hhea.ab + 6), luft = v.getInt16(t.hhea.ab + 8), masse = v.getUint16(t.hhea.ab + 34);
      if (!glyphen || !masse || t.hmtx.lang < masse * 4 || t.loca.lang < (glyphen + 1) * (lang ? 4 : 2)) fehler(KAPUTT);
      const glyphe = zuordnung(v, t.cmap);
      const vorschub = (g) => v.getUint16(t.hmtx.ab + Math.min(g, masse - 1) * 4);
      const ort = (g) => (lang ? v.getUint32(t.loca.ab + g * 4) : v.getUint16(t.loca.ab + g * 2) * 2);

      /** Umrisse einer Glyphe als Liste von Konturen; jede Kontur ist eine Liste von Punkten [x, y, aufDerKurve]. */
      function konturen(g, tiefe = 0, zaehler = { teile: 0 }) {
        if (!(g >= 0 && g < glyphen) || tiefe > GRENZEN.tiefe) return [];
        if (++zaehler.teile > GRENZEN.teile) fehler(KAPUTT); // schützt vor Schriften, die sich endlos selbst einsetzen
        const von = ort(g), bis = ort(g + 1);
        if (bis <= von) return []; // leere Glyphe, zum Beispiel das Leerzeichen
        if (bis > t.glyf.lang) fehler(KAPUTT);
        let p = t.glyf.ab + von;
        const zahl = v.getInt16(p); p += 10;
        const aus = [];
        if (zahl >= 0) {
          const enden = [];
          for (let i = 0; i < zahl; i++) { enden.push(v.getUint16(p)); p += 2; }
          const punkte = zahl ? enden[zahl - 1] + 1 : 0;
          if (punkte > GRENZEN.punkte) fehler(KAPUTT);
          p += 2 + v.getUint16(p);
          const merker = [];
          while (merker.length < punkte) {
            const f = v.getUint8(p++); merker.push(f);
            if (f & 8) { let w = v.getUint8(p++); while (w-- > 0 && merker.length < punkte) merker.push(f); }
          }
          const xs = [], ys = [];
          let x = 0, y = 0;
          for (const f of merker) { if (f & 2) { const d = v.getUint8(p++); x += f & 16 ? d : -d; } else if (!(f & 16)) { x += v.getInt16(p); p += 2; } xs.push(x); }
          for (const f of merker) { if (f & 4) { const d = v.getUint8(p++); y += f & 32 ? d : -d; } else if (!(f & 32)) { y += v.getInt16(p); p += 2; } ys.push(y); }
          let start = 0;
          for (const ende of enden) {
            const k = [];
            for (let i = start; i <= ende; i++) k.push([xs[i], ys[i], merker[i] & 1]);
            if (k.length >= 2) aus.push(k);
            start = ende + 1;
          }
          return aus;
        }
        // Zusammengesetzte Glyphe (zum Beispiel Umlaute): Teile mit Verschiebung und Massstab.
        for (let mehr = true, runde = 0; mehr && runde < 64; runde++) {
          const f = v.getUint16(p), teil = v.getUint16(p + 2); p += 4;
          let dx = 0, dy = 0, a = 1, b = 0, c = 0, d = 1;
          if (f & 1) { if (f & 2) { dx = v.getInt16(p); dy = v.getInt16(p + 2); } p += 4; } else { if (f & 2) { dx = v.getInt8(p); dy = v.getInt8(p + 1); } p += 2; }
          const fest = () => { const w = v.getInt16(p) / 16384; p += 2; return w; };
          if (f & 8) a = d = fest(); else if (f & 0x40) { a = fest(); d = fest(); } else if (f & 0x80) { a = fest(); b = fest(); c = fest(); d = fest(); }
          for (const k of konturen(teil, tiefe + 1, zaehler)) aus.push(k.map(([x, y, an]) => [a * x + c * y + dx, b * x + d * y + dy, an]));
          mehr = !!(f & 0x20);
        }
        return aus;
      }
      // Auch später darf ein Zugriff ausserhalb der Datei nur als SchriftFehler nach aussen gelangen.
      const sicher = (fn) => (...a) => { try { return fn(...a); } catch (e) { if (e instanceof SchriftFehler) throw e; return fehler(KAPUTT); } };
      return { name: nameAus(v, t.name), einheiten, auf, ab, luft, glyphen, glyphe: sicher(glyphe), vorschub: sicher(vorschub), konturen: sicher((g) => konturen(g)) };
    } catch (e) {
      if (e instanceof SchriftFehler) throw e;
      return fehler(KAPUTT); // Zugriff ausserhalb der Datei
    }
  }

  /** Nur der Name einer Schrift, ohne die Umrisse zu lesen. */
  function name(daten) {
    const v = sicht(daten);
    try { const t = tabellen(v); return t.glyf ? nameAus(v, t.name) : ''; } catch { return ''; }
  }

  const rund = (n) => Math.round(n * 10000) / 10000;
  /** Wandelt eine Kontur aus TrueType-Punkten in Befehle M, L, Q um (fehlende Punkte auf der Kurve werden ergänzt). */
  function befehle(k, mass, dx, dy) {
    const n = k.length, P = (i) => k[((i % n) + n) % n];
    const X = (x) => rund(x * mass + dx), Y = (y) => rund(y * mass + dy);
    let erster = k.findIndex((p) => p[2]);
    const aus = [];
    let start;
    if (erster < 0) { erster = 0; start = [(P(0)[0] + P(n - 1)[0]) / 2, (P(0)[1] + P(n - 1)[1]) / 2]; aus.push(['M', X(start[0]), Y(start[1])]); erster = -1; }
    else aus.push(['M', X(P(erster)[0]), Y(P(erster)[1])]);
    for (let i = 1; i <= n; i++) {
      const p = P(erster + i);
      if (p[2]) { aus.push(['L', X(p[0]), Y(p[1])]); continue; }
      const q = P(erster + i + 1);
      if (q[2]) { aus.push(['Q', X(p[0]), Y(p[1]), X(q[0]), Y(q[1])]); i++; } else aus.push(['Q', X(p[0]), Y(p[1]), X((p[0] + q[0]) / 2), Y((p[1] + q[1]) / 2)]);
    }
    if (erster === -1) { const l = aus[aus.length - 1]; l[l.length - 2] = X(start[0]); l[l.length - 1] = Y(start[1]); }
    return aus;
  }

  /** Prüft und ordnet einen Text: Zeilenenden vereinheitlicht, Steuerzeichen entfernt. Wirft bei leerem oder zu langem Text. */
  function ordne(text) {
    if (typeof text !== 'string') fehler('Bitte einen Text eingeben.');
    const s = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '');
    if (!s.trim()) fehler('Bitte einen Text eingeben.');
    if ([...s].length > GRENZEN.zeichen) fehler('Der Text ist länger als ' + GRENZEN.zeichen + ' Zeichen.');
    if (s.split('\n').length > GRENZEN.zeilen) fehler('Der Text hat mehr als ' + GRENZEN.zeilen + ' Zeilen.');
    return s;
  }

  /**
   * Umrisse eines Textes. Die Schrifthöhe (das Geviert) ist 1, die Zeilen sind mittig gesetzt,
   * der ganze Block liegt mittig um den Nullpunkt, y zeigt nach oben.
   * @param {ReturnType<typeof lese>} schrift
   * @param {string} text bis 200 Zeichen, bis 4 Zeilen
   * @returns {{pfade:Array<Array>, breite:number, hoehe:number, fehlend:string[], zeichen:Array<number[]>, anzahl:number}} zeichen = [Nummer, erster Pfad, Zahl der Pfade] je sichtbarem Zeichen, anzahl = alle Zeichen ohne Zeilenwechsel; pfade = Konturen als Befehle ['M',x,y], ['L',x,y], ['Q',cx,cy,x,y]
   */
  function umriss(schrift, text) {
    const s = ordne(text), mass = 1 / schrift.einheiten;
    const zeile = Math.max(0.5, Math.min(3, (schrift.auf - schrift.ab + schrift.luft) * mass)) || 1.2;
    const roh = [], fehlend = new Set(), zeichenListe = [];
    let punkte = 0, anzahl = 0;
    s.split('\n').forEach((z, nr) => {
      let x = 0;
      const teile = [];
      for (const zeichen of z) {
        const g = schrift.glyphe(zeichen.codePointAt(0));
        if (!g && zeichen.trim()) fehlend.add(zeichen);
        const vorher = teile.length;
        for (const k of schrift.konturen(g)) { punkte += k.length; teile.push([k, x]); }
        // Etappe 11.4.2: welche Pfade zu welchem Zeichen gehören, [Nummer des Zeichens, erster Pfad, Zahl der Pfade]
        if (teile.length > vorher) zeichenListe.push([anzahl, roh.length + vorher, teile.length - vorher]);
        anzahl++;
        if (punkte > GRENZEN.punkte) fehler('Der Text hat zu viele Punkte für diese Schrift. Bitte kürzen.');
        x += schrift.vorschub(g);
      }
      for (const [k, ab] of teile) roh.push(befehle(k, mass, (ab - x / 2) * mass, -nr * zeile));
    });
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of roh) for (const b of p) for (let i = 1; i < b.length; i += 2) { x0 = Math.min(x0, b[i]); x1 = Math.max(x1, b[i]); y0 = Math.min(y0, b[i + 1]); y1 = Math.max(y1, b[i + 1]); }
    if (!roh.length) fehler('Die Schrift enthält keines dieser Zeichen.');
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    for (const p of roh) for (const b of p) for (let i = 1; i < b.length; i += 2) { b[i] = rund(b[i] - mx); b[i + 1] = rund(b[i + 1] - my); }
    return { pfade: roh, breite: rund(x1 - x0), hoehe: rund(y1 - y0), fehlend: [...fehlend], zeichen: zeichenListe, anzahl };
  }

  return { SchriftFehler, GRENZEN, lese, name, ordne, umriss };
});
