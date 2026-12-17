/**
 * Kodini Animation Studio · Etappe 9.3 · Qualitätsprüfung und Leistungsprüfung
 *
 * Gemeinsame Rechenregeln für Oberfläche (szene.html) und Tests. Reine Funktionen ohne
 * Browser, ohne Dateizugriff und ohne KI: Beide Prüfungen arbeiten vollständig ohne
 * Internet und liefern mit und ohne Netz dieselben Befunde.
 *
 * Ein Befund:
 *   { regel, stufe, titel, text, ebene, abschnitt, zeit, abhilfe }
 *   regel      Kennung der Regel, zum Beispiel 'lesezeit'
 *   stufe      'warnung' oder 'hinweis'
 *   ebene      id der betroffenen Ebene oder null
 *   abschnitt  id des betroffenen Abschnitts im Drehbuch oder null
 *   zeit       Sekunde, zu der die Oberfläche springt
 *   abhilfe    null oder { titel, liste }. liste ist eine Änderungsliste in der Form von
 *              ki82.js (art, ebene, felder, schluessel, vorlage). Die Oberfläche wendet
 *              sie über KI82.wendeAn an, also mit derselben Prüfung wie einen Vorschlag der KI.
 *
 * Grenzen der Regeln: Die Lage wird ohne Drehung geprüft. Bei Ebenen mit Keyframes oder
 * Bewegungspfad entfällt die Prüfung auf den Bildrand, weil die Lage dann von der Zeit abhängt.
 */
(function (wurzel, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik(require('./effekte6.js'));
  else wurzel.Pruef93 = fabrik(wurzel.Effekte6);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  const GRENZEN = Object.freeze({
    schrift: 28, // kleinste gut lesbare Schrift in px bei 1080 px Bildhöhe
    leseSockel: 0.8, // Sekunden, die jeder Text mindestens ruhig stehen soll
    leseJeWort: 0.3, // Sekunden je Wort dazu
    rand: 40, // Abstand zum Bildrand in px, den die Abhilfe herstellt
    kurz: 0.1, // kürzere Ebenen gelten als wirkungslos
    partikelEbene: 300, // Teilchen je Ebene, ab hier ein Hinweis
    partikelGleich: 600, // Teilchen gleichzeitig, ab hier eine Warnung
    masken: 3, // gleichzeitige Maskenübergänge
    licht: 4, // gleichzeitige Ebenen mit Glühen oder Glanz
    bildPixel: 4e6, // Bilder mit mehr Bildpunkten gelten als gross
    bildFaktor: 2, // … wenn sie mindestens so viel breiter sind als gezeigt
    raster: 0.1, // Abtastung der Zeit in Sekunden
    exportFaktor: 1.5, // Zuschlag auf die gemessene Zeit je Bild für Übertragung und Kodierung (Annahme)
    befunde: 60,
  });
  const MASKEN = Object.freeze(['wipeL', 'wipeR', 'wipeD', 'wipeU', 'iris', 'clock', 'blinds']);
  const STUFEN = Object.freeze(['warnung', 'hinweis']);

  const rund = (n, stellen = 2) => +Number(n).toFixed(stellen);
  const kurz = (t, n = 40) => { const s = String(t).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const artVon = (o) => (o.d != null ? 'drei' : o.p != null ? 'partikel' : o.i == null ? 'text' : 'bild');
  const dauerVon = (s) => (typeof s.seconds === 'number' && s.seconds > 0 ? s.seconds : 8);
  const fxVon = (o) => ({ entry: 'none', exit: 'none', tin: 1, tout: 1, glow: 0, shine: 0, letters: 'none', zoom: 100, ...(o.fx || {}) });
  const bewegt = (o) => (Array.isArray(o.keys) && o.keys.length > 0) || Boolean(o.fx && o.fx.path);
  const sekunden = (s) => rund(s, 2).toFixed(2).replace(/\.?0+$/, '') + ' s';
  const eintrag = (art, ebene, felder) => ({ art, ebene, felder: felder.map(([name, wert]) => ({ name, wert: String(wert) })), schluessel: [], vorlage: '' });

  /** Zahl der Wörter. Gesperrt gesetzte Schrift («K O D I N I») zählt je Folge einzelner Zeichen als ein Wort. */
  function wortzahl(text) {
    let n = 0, einzeln = false;
    for (const w of String(text).trim().split(/\s+/).filter(Boolean)) {
      const kurzes = [...w].length === 1;
      if (!kurzes || !einzeln) n++;
      einzeln = kurzes;
    }
    return n;
  }

  /** Sichtbare Zeit der Ebene, wie in ki82.js. */
  function spanne(o, dauer) {
    const start = Math.min(dauer - 0.01, Math.max(0, (o.fx && o.fx.delay) || 0));
    return { start, ende: Math.min(dauer, Math.max(start + 0.01, o.end53 ?? dauer)) };
  }

  /**
   * Breite und Höhe der Ebene in px. Die Oberfläche liefert gemessene Werte in info.masse,
   * ohne sie wird die Textbreite aus der Zeichenzahl geschätzt.
   */
  function mass(o, info) {
    const m = info.masse && info.masse[o.id];
    if (Array.isArray(m) && m.length === 2 && m.every((n) => Number.isFinite(n) && n > 0)) return m;
    const art = artVon(o);
    if (art === 'partikel') return [Math.max(40, o.p.w), Math.max(40, o.p.h)];
    if (art === 'drei') return [1920, 1080];
    if (art === 'bild') {
      const b = info.bilder && info.bilder[o.i];
      return [o.w, b && b.breite > 0 && b.hoehe > 0 ? (o.w * b.hoehe) / b.breite : o.w];
    }
    const zeilen = String(o.text).split('\n');
    return [Math.round(Math.max(24, ...zeilen.map((z) => z.length * o.size * 0.55)) + 14), Math.round(zeilen.length * o.size * 1.2)];
  }

  const name = (o, info) => '«' + kurz(info.name ? info.name(o) : artVon(o) === 'text' ? o.text : artVon(o) === 'bild' ? 'Bild ' + o.i : artVon(o) === 'drei' ? '3D-Ebene' : 'Partikel', 40) + '»';
  const abschnitte = (szene) => (szene.regie && Array.isArray(szene.regie.abschnitte) ? szene.regie.abschnitte : []);
  /** Abschnitt der Ebene: der zugeordnete, sonst der, in dem sie beginnt. */
  function abschnittVon(szene, o, start) {
    const l = abschnitte(szene);
    if (o.abschnitt != null && l.some((a) => a.id === o.abschnitt)) return o.abschnitt;
    const a = l.find((x) => start >= x.start - 1e-6 && start < x.ende - 1e-6);
    return a ? a.id : null;
  }
  const ordne = (befunde) => befunde
    .map((b, i) => [b, i])
    .sort(([a, i], [b, j]) => STUFEN.indexOf(a.stufe) - STUFEN.indexOf(b.stufe) || a.zeit - b.zeit || i - j)
    .map(([b]) => b)
    .slice(0, GRENZEN.befunde);

  /**
   * Qualitätsprüfung nach festen Regeln: Text ausserhalb des Bildes, zu kleine Schrift, zu kurze
   * Lesezeit, Ebenen ohne Wirkung, leere Abschnitte, harte Sprünge.
   * @param {object} szene Szenendaten des Editors, bleibt unverändert
   * @param {{breite?:number,hoehe?:number,masse?:Object<number,number[]>,bilder?:Array<{breite:number,hoehe:number}>,name?:(o:object)=>string}} [info]
   * @returns {Array<object>} Befunde, Warnungen zuerst, dann nach Zeit
   */
  function qualitaet(szene, info = {}) {
    const B = info.breite || 1920, H = info.hoehe || 1080, dauer = dauerVon(szene), aus = [];
    const klein = GRENZEN.schrift * (H / 1080);
    const melde = (o, sp, regel, stufe, titel, text, abhilfe = null) => aus.push({ regel, stufe, titel, text, ebene: o.id, abschnitt: abschnittVon(szene, o, sp.start), zeit: rund(Math.min(sp.ende, sp.start + Math.min(0.5, (sp.ende - sp.start) / 2))), abhilfe });

    for (const o of szene.items || []) {
      const art = artVon(o), sp = spanne(o, dauer), f = fxVon(o), n = name(o, info), [w, h] = mass(o, info);
      const weg = { titel: 'Ebene entfernen', liste: [eintrag('entfernen', o.id, [])] };
      const links = o.x - w / 2, rechts = o.x + w / 2, oben = o.y - h / 2, unten = o.y + h / 2;
      const draussen = !bewegt(o) && (rechts <= 0 || links >= B || unten <= 0 || oben >= H);

      // Ebenen ohne Wirkung
      let grund = '';
      if (o.hidden) grund = 'ist ausgeblendet und erscheint weder in der Vorschau noch im Export';
      else if (art === 'text' && !String(o.text).trim()) grund = 'hat keinen Text';
      else if (art === 'partikel' && !(o.p.count > 0)) grund = 'hat keine Teilchen';
      else if (o.opacity <= 0 && !(o.keys || []).length) grund = 'hat die Deckkraft 0';
      else if (sp.ende - sp.start < GRENZEN.kurz) grund = 'ist nur ' + sekunden(sp.ende - sp.start) + ' lang sichtbar';
      else if (draussen) grund = 'liegt ganz ausserhalb des Bildes';
      if (grund) {
        melde(o, sp, 'ohne_wirkung', o.hidden ? 'hinweis' : 'warnung', 'Ebene ohne Wirkung', 'Ebene ' + n + ' ' + grund + '.', weg);
        continue;
      }

      if (art === 'text') {
        // Text ausserhalb des Bildes
        if (!bewegt(o) && (links < -2 || rechts > B + 2 || oben < -2 || unten > H + 2)) {
          const seiten = [[-links, 'links'], [rechts - B, 'rechts'], [-oben, 'oben'], [unten - H, 'unten']].filter(([px]) => px > 2).map(([px, wo]) => wo + ' um ' + Math.round(px) + ' px');
          const R = GRENZEN.rand, passt = w <= B - 2 * R && h <= H - 2 * R;
          let abhilfe;
          if (passt) {
            const x = Math.min(B - R - w / 2, Math.max(R + w / 2, o.x)), y = Math.min(H - R - h / 2, Math.max(R + h / 2, o.y));
            abhilfe = { titel: 'Ins Bild schieben', liste: [eintrag('aendern', o.id, [['x', rund(x, 1)], ['y', rund(y, 1)]])] };
          } else {
            const faktor = Math.min((B - 2 * R) / w, (H - 2 * R) / h), groesse = Math.max(4, Math.floor(o.size * faktor));
            abhilfe = { titel: 'Schrift auf ' + groesse + ' px verkleinern und mittig setzen', liste: [eintrag('aendern', o.id, [['groesse', groesse], ['x', B / 2], ['y', rund(Math.min(H - R - (h * faktor) / 2, Math.max(R + (h * faktor) / 2, o.y)), 1)]])] };
          }
          melde(o, sp, 'text_aussen', 'warnung', 'Text ragt aus dem Bild', 'Text ' + n + ' ragt ' + seiten.join(' und ') + ' über den Bildrand.', abhilfe);
        }
        // zu kleine Schrift
        if (o.size < klein - 1e-9) {
          const ziel = Math.ceil(klein);
          melde(o, sp, 'schrift_klein', 'hinweis', 'Schrift sehr klein', 'Text ' + n + ' hat ' + rund(o.size, 1) + ' px. Unter ' + ziel + ' px ist Schrift im Video schwer lesbar.', { titel: 'Schrift auf ' + ziel + ' px setzen', liste: [eintrag('aendern', o.id, [['groesse', ziel]])] });
        }
        // zu kurze Lesezeit
        const worte = wortzahl(o.text);
        const noetig = rund(Math.max(1, GRENZEN.leseSockel + GRENZEN.leseJeWort * worte));
        const rein = f.entry === 'none' ? 0 : f.tin, raus = f.exit === 'none' ? 0 : f.tout;
        const ruhig = sp.ende - sp.start - rein - raus;
        if (ruhig < noetig - 0.02) {
          const ende = rund(sp.start + rein + raus + noetig), geht = ende <= dauer + 1e-6;
          melde(o, sp, 'lesezeit', 'warnung', 'Text steht zu kurz', 'Text ' + n + ' (' + worte + (worte === 1 ? ' Wort' : ' Wörter') + ') steht nur ' + sekunden(Math.max(0, ruhig)) + ' ruhig. Zum Lesen braucht es etwa ' + sekunden(noetig) + '.' + (geht ? '' : ' Bis zum Szenenende reicht die Zeit nicht: früher beginnen lassen, den Text kürzen oder die Szene verlängern.'),
            geht ? { titel: 'Ende auf ' + sekunden(ende) + ' legen', liste: [eintrag('aendern', o.id, [['ende', ende]])] } : null);
        }
      }

      // harte Sprünge: Ebene erscheint oder verschwindet mitten in der Szene ohne Auftritt oder Abgang
      if (!bewegt(o) && f.letters === 'none' && !(o.fx && o.fx.legacy)) {
        const hart = (t) => abschnitte(szene).some((a) => a.uebergang === 'none' && Math.abs(a.ende - t) < 0.06);
        const rein = sp.start > 0.05 && f.entry === 'none' && !hart(sp.start), raus = sp.ende < dauer - 0.05 && f.exit === 'none' && !hart(sp.ende);
        if (rein || raus) {
          const felder = [...(rein ? [['entry', 'fade'], ['tin', 0.4]] : []), ...(raus ? [['exit', 'fade'], ['tout', 0.4]] : [])];
          const lang = sp.ende - sp.start >= (rein && raus ? 1 : 0.6);
          melde(o, sp, 'sprung', 'hinweis', 'Harter Sprung', 'Ebene ' + n + ' ' + [rein ? 'erscheint bei ' + sekunden(sp.start) + ' ohne Auftritt' : '', raus ? 'verschwindet bei ' + sekunden(sp.ende) + ' ohne Abgang' : ''].filter(Boolean).join(' und ') + '.',
            lang ? { titel: rein && raus ? 'Ein- und ausblenden' : rein ? 'Einblenden' : 'Ausblenden', liste: [eintrag('effekt', o.id, felder)] } : null);
        }
      }
    }

    // leere Abschnitte
    for (const a of abschnitte(szene)) {
      const belegt = (szene.items || []).some((o) => {
        if (o.hidden) return false;
        const sp = spanne(o, dauer);
        return Math.min(sp.ende, a.ende) - Math.max(sp.start, a.start) >= GRENZEN.kurz;
      });
      if (!belegt) aus.push({ regel: 'abschnitt_leer', stufe: 'warnung', titel: 'Abschnitt ohne Inhalt', text: 'Im Abschnitt «' + kurz(a.name, 40) + '» (' + sekunden(a.start) + ' bis ' + sekunden(a.ende) + ') ist keine Ebene sichtbar.', ebene: null, abschnitt: a.id, zeit: rund(a.start), abhilfe: null });
    }
    return ordne(aus);
  }

  /**
   * Leistungsprüfung: Partikelzahl, sehr grosse Bilder, gleichzeitige Masken und Lichteffekte, geschätzte Exportzeit.
   * @param {object} szene bleibt unverändert
   * @param {{bilder?:Array<{name?:string,breite:number,hoehe:number}>,name?:(o:object)=>string,bildMs?:number|null,fps?:number}} [info]
   *   bildMs ist die in der Oberfläche gemessene Zeit für ein Exportbild. Ohne sie gibt es keine Schätzung der Exportzeit.
   * @returns {{befunde:Array<object>, kennzahlen:{partikel:number, partikelZeit:number, masken:number, licht:number, bilderGross:number, bilder:number, bildMs:number|null, exportSekunden:number|null}}}
   */
  function leistung(szene, info = {}) {
    const dauer = dauerVon(szene), fps = info.fps || 30, aus = [];
    const sichtbar = (szene.items || []).filter((o) => !o.hidden).map((o) => ({ o, sp: spanne(o, dauer), f: fxVon(o), art: artVon(o) }));
    const melde = (regel, stufe, titel, text, zeit, o = null, abhilfe = null) => aus.push({ regel, stufe, titel, text, ebene: o ? o.id : null, abschnitt: o ? abschnittVon(szene, o, spanne(o, dauer).start) : (abschnitte(szene).find((a) => zeit >= a.start - 1e-6 && zeit < a.ende - 1e-6) || {}).id ?? null, zeit: rund(zeit), abhilfe });

    // Abtastung: was läuft gleichzeitig?
    const spitze = { partikel: { n: 0, t: 0, wer: [] }, masken: { n: 0, t: 0, wer: [] }, licht: { n: 0, t: 0, wer: [] } };
    for (let i = 0; i * GRENZEN.raster < dauer; i++) {
      const t = i * GRENZEN.raster, da = sichtbar.filter((e) => t >= e.sp.start - 1e-6 && t < e.sp.ende - 1e-6);
      const teil = da.filter((e) => e.art === 'partikel' && e.o.p.count > 0), summe = teil.reduce((s, e) => s + e.o.p.count, 0);
      const maske = da.filter((e) => (MASKEN.includes(e.f.entry) && t < e.sp.start + e.f.tin) || (MASKEN.includes(e.f.exit) && t >= e.sp.ende - e.f.tout));
      const licht = da.filter((e) => e.f.glow > 0 || e.f.shine > 0);
      if (summe > spitze.partikel.n) spitze.partikel = { n: summe, t, wer: teil };
      if (maske.length > spitze.masken.n) spitze.masken = { n: maske.length, t, wer: maske };
      if (licht.length > spitze.licht.n) spitze.licht = { n: licht.length, t, wer: licht };
    }

    // Partikel
    if (spitze.partikel.n > GRENZEN.partikelGleich) {
      const faktor = GRENZEN.partikelGleich / spitze.partikel.n;
      melde('partikel_gleich', 'warnung', 'Sehr viele Teilchen gleichzeitig', 'Bei ' + sekunden(spitze.partikel.t) + ' fliegen ' + spitze.partikel.n + ' Teilchen aus ' + spitze.partikel.wer.length + ' Ebenen gleichzeitig. Über ' + GRENZEN.partikelGleich + ' wird die Vorschau ruckelig und der Export langsam.', spitze.partikel.t, null,
        { titel: 'Alle beteiligten Ebenen auf zusammen ' + GRENZEN.partikelGleich + ' verringern', liste: spitze.partikel.wer.map((e) => eintrag('aendern', e.o.id, [['anzahl', Math.max(1, Math.floor(e.o.p.count * faktor))]])) });
    }
    for (const e of sichtbar) {
      if (e.art === 'partikel' && e.o.p.count > GRENZEN.partikelEbene) {
        melde('partikel', 'hinweis', 'Viele Teilchen in einer Ebene', 'Ebene ' + name(e.o, info) + ' hat ' + e.o.p.count + ' Teilchen. Meist genügen ' + GRENZEN.partikelEbene + ', der Unterschied ist kaum zu sehen.', e.sp.start, e.o, { titel: 'Auf ' + GRENZEN.partikelEbene + ' Teilchen verringern', liste: [eintrag('aendern', e.o.id, [['anzahl', GRENZEN.partikelEbene]])] });
      }
    }

    // sehr grosse Bilder: je Bild ein Befund, an der Ebene, die es am breitesten zeigt
    const gross = new Map();
    for (const e of sichtbar) {
      if (e.art !== 'bild') continue;
      const b = info.bilder && info.bilder[e.o.i];
      if (!b || !(b.breite > 0) || !(b.hoehe > 0)) continue;
      const gezeigt = e.o.w * Math.max(1, e.f.zoom / 100) * Math.max(1, ...(e.o.keys || []).map((k) => k.s / 100));
      if (b.breite * b.hoehe > GRENZEN.bildPixel && b.breite >= gezeigt * GRENZEN.bildFaktor && !(gross.get(e.o.i) && gross.get(e.o.i).gezeigt >= gezeigt)) gross.set(e.o.i, { e, b, gezeigt });
    }
    for (const { e, b, gezeigt } of gross.values()) {
      melde('bild_gross', 'hinweis', 'Bild grösser als nötig', 'Bild ' + name(e.o, info) + ' hat ' + b.breite + ' × ' + b.hoehe + ' px, gezeigt wird es höchstens ' + Math.round(gezeigt) + ' px breit. Eine Fassung mit etwa ' + Math.ceil((gezeigt * 1.5) / 100) * 100 + ' px Breite spart Arbeitsspeicher und macht Speichern und Sichern schneller.', e.sp.start, e.o);
    }

    // gleichzeitige Masken und Lichteffekte
    if (spitze.masken.n > GRENZEN.masken) {
      const zuviel = spitze.masken.wer.slice(GRENZEN.masken);
      melde('masken', 'warnung', 'Viele Masken gleichzeitig', 'Bei ' + sekunden(spitze.masken.t) + ' laufen ' + spitze.masken.n + ' Maskenübergänge gleichzeitig (Wischen, Iris, Uhr, Jalousie). Jede Maske zeichnet ihre Ebene auf eine eigene Fläche, mehr als ' + GRENZEN.masken + ' bremsen deutlich.', spitze.masken.t, null,
        { titel: 'Bei ' + zuviel.length + (zuviel.length === 1 ? ' Ebene' : ' Ebenen') + ' die Maske durch Überblenden ersetzen', liste: zuviel.map((e) => eintrag('effekt', e.o.id, [...(MASKEN.includes(e.f.entry) ? [['entry', 'fade']] : []), ...(MASKEN.includes(e.f.exit) ? [['exit', 'fade']] : [])])) });
    }
    if (spitze.licht.n > GRENZEN.licht) {
      melde('licht', 'hinweis', 'Viele Lichteffekte gleichzeitig', 'Bei ' + sekunden(spitze.licht.t) + ' haben ' + spitze.licht.n + ' Ebenen gleichzeitig Glühen oder Glanz: ' + spitze.licht.wer.slice(0, 6).map((e) => name(e.o, info)).join(', ') + (spitze.licht.n > 6 ? ' …' : '') + '. Glühen ist der teuerste Effekt. Weniger davon wirkt meist auch ruhiger.', spitze.licht.t);
    }

    // geschätzte Exportzeit
    const bilder = Math.round(dauer * fps);
    const bildMs = Number.isFinite(info.bildMs) && info.bildMs > 0 ? rund(info.bildMs, 1) : null;
    const exportSekunden = bildMs == null ? null : Math.max(1, Math.round((bilder * bildMs * GRENZEN.exportFaktor) / 1000));
    return { befunde: ordne(aus), kennzahlen: { partikel: spitze.partikel.n, partikelZeit: rund(spitze.partikel.t), masken: spitze.masken.n, licht: spitze.licht.n, bilderGross: gross.size, bilder, bildMs, exportSekunden } };
  }

  /** Dauer in Klartext: «45 s», «2 min 10 s». */
  function dauerText(s) {
    const n = Math.round(s);
    return n < 60 ? n + ' s' : Math.floor(n / 60) + ' min' + (n % 60 ? ' ' + (n % 60) + ' s' : '');
  }

  /** Eine Zeile mit den Kennzahlen der Leistungsprüfung. */
  function kennzeile(k) {
    return ['Teilchen gleichzeitig höchstens ' + k.partikel, 'Masken ' + k.masken, 'Lichteffekte ' + k.licht, 'grosse Bilder ' + k.bilderGross,
      k.exportSekunden == null ? 'Exportzeit nicht gemessen' : 'Export etwa ' + dauerText(k.exportSekunden) + ' für ' + k.bilder + ' Bilder (gemessen ' + Math.round(k.bildMs) + ' ms je Bild, mit Zuschlag)'].join(' · ');
  }

  /** Befunde als kurze Textzeilen, zum Beispiel als Beilage für eine Anfrage an die KI. */
  function zeilen(befunde, grenze = 30) {
    return befunde.slice(0, grenze).map((b) => (b.stufe === 'warnung' ? 'Warnung' : 'Hinweis') + ' · ' + b.titel + ': ' + b.text + (b.ebene != null ? ' (Ebene nr ' + b.ebene + ')' : '') + (b.abschnitt != null ? ' (Abschnitt nr ' + b.abschnitt + ')' : ''));
  }

  return { GRENZEN, MASKEN, STUFEN, spanne, mass, wortzahl, qualitaet, leistung, kennzeile, dauerText, zeilen };
});
