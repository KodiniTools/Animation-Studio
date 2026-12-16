// Etappe 11.0 bis 11.2 · 3D-Ebene: Regeln für die Daten einer 3D-Ebene (Objekte, Materialien, Licht, Kamera,
// seit 11.2 auch Modelle, 3D-Text und extrudierte SVG-Logos).
// Die Datei läuft in Node und in der Seite und kennt Three.js nicht. Sie prüft die Daten, setzt die
// Grenzen durch und liefert bei jeder Änderung eine neue, geprüfte Kopie. Gezeichnet wird in
// drei110-seite.js; ausgeliefert wird Three.js von drei110.cjs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Drei110 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class DreiFehler extends Error {}
  const fehler = (text) => { throw new DreiFehler(text); };

  /** Älteste Version von Three.js, mit der das 3D-Studio arbeitet. */
  const MINDEST = '0.160.0';
  const GRENZEN = {
    ebenen: 2, objekte: 60, lichter: 8, name: 60,
    lage: 1000, groesse: [0.01, 1000], brennweite: [10, 200], staerke: [0, 20], umgebung: [0, 5], spiegelung: [0, 5],
    tiefe: [0, 5], fase: [0, 0.2], quelle: 120, zeichen: 200, zeilen: 4,
  };
  // Etappe 11.1 · Materialien. Jeder Wert ist freiwillig; fehlt er, gilt die Vorgabe aus MATERIAL
  // (so sehen Szenen aus 11.0 unverändert aus). Bereiche als [von, bis].
  const MATERIAL = { metall: 0.1, rauheit: 0.45, durchlass: 0, brechung: 1.5, leuchten: 0, deckkraft: 1 };
  const MATERIAL_BEREICH = { metall: [0, 1], rauheit: [0, 1], durchlass: [0, 1], brechung: [1, 2.33], leuchten: [0, 10], deckkraft: [0, 1] };
  /** Fertige Materialien. Mit `farbe` setzt die Vorgabe auch die Farbe, sonst bleibt die Farbe des Objekts. */
  const VORGABEN = {
    gold: { label: 'Gold', farbe: '#ffc94d', metall: 1, rauheit: 0.22 },
    chrom: { label: 'Chrom', farbe: '#ffffff', metall: 1, rauheit: 0.05 },
    metall: { label: 'Metall gebürstet', farbe: '#b8bcc4', metall: 1, rauheit: 0.45 },
    glas: { label: 'Glas', farbe: '#ffffff', metall: 0, rauheit: 0.05, durchlass: 1, brechung: 1.5 },
    matt: { label: 'Kunststoff matt', metall: 0, rauheit: 0.9 },
    glanz: { label: 'Kunststoff glänzend', metall: 0, rauheit: 0.15 },
    leuchtend: { label: 'Leuchtend', metall: 0, rauheit: 0.5, leuchten: 2 },
  };
  const ARTEN = {
    wuerfel: { label: 'Würfel' }, kugel: { label: 'Kugel' }, zylinder: { label: 'Zylinder' },
    kegel: { label: 'Kegel' }, ring: { label: 'Ring' }, flaeche: { label: 'Fläche' },
    // Etappe 11.2 · Objekte aus Dateien. `felder` nennt, was sie zusätzlich tragen.
    modell: { label: 'Modell', felder: ['datei', 'quelle'], endung: /\.(glb|gltf)$/ },
    text: { label: 'Text', felder: ['text', 'schrift', 'quelle', 'tiefe', 'fase'], endung: /\.ttf$/ },
    svg: { label: 'Logo', felder: ['datei', 'quelle', 'tiefe', 'fase'], endung: /\.svg$/ },
  };
  /** Grundkörper: Objektarten ohne Datei, zwischen denen die Form gewechselt werden kann. */
  const GRUNDFORMEN = Object.keys(ARTEN).filter((a) => !ARTEN[a].felder);
  const DATEI = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(glb|gltf|svg|ttf)$/;
  const textGueltig = (t) => typeof t === 'string' && t.trim().length > 0 && [...t].length <= GRENZEN.zeichen && t.split('\n').length <= GRENZEN.zeilen && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(t);
  const LICHTARTEN = { richtung: { label: 'Richtungslicht' } };

  const zahl = (n) => typeof n === 'number' && Number.isFinite(n);
  const zwischen = (n, a, b) => zahl(n) && n >= a && n <= b;
  const farbe = (c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c);
  const drei = (v, a, b) => Array.isArray(v) && v.length === 3 && v.every((n) => zwischen(n, a, b));
  const nurFelder = (o, erlaubt) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => erlaubt.includes(k));
  const kopie = (d) => JSON.parse(JSON.stringify(d));
  const rund = (n) => Math.round(n * 1000) / 1000;

  function objektGueltig(o) {
    if (o === null || typeof o !== 'object' || !Object.prototype.hasOwnProperty.call(ARTEN, o.art)) return false;
    const mehr = ARTEN[o.art].felder || [];
    if (!nurFelder(o, ['id', 'art', 'name', 'lage', 'drehung', 'groesse', 'material', ...mehr]) || mehr.some((f) => o[f] === undefined)) return false;
    const ablage = mehr.includes('schrift') ? o.schrift : o.datei;
    if (mehr.length && !(typeof ablage === 'string' && DATEI.test(ablage) && ARTEN[o.art].endung.test(ablage)
      && typeof o.quelle === 'string' && o.quelle.length >= 1 && o.quelle.length <= GRENZEN.quelle && !/[\u0000-\u001f]/.test(o.quelle))) return false;
    if (mehr.includes('tiefe') && !(zwischen(o.tiefe, GRENZEN.tiefe[0], GRENZEN.tiefe[1]) && zwischen(o.fase, GRENZEN.fase[0], GRENZEN.fase[1]))) return false;
    if (mehr.includes('text') && !textGueltig(o.text)) return false;
    if (o.material && o.material.aus !== undefined && o.art !== 'modell' && o.art !== 'svg') return false;
    return Number.isSafeInteger(o.id) && o.id > 0
      && typeof o.name === 'string' && o.name.length >= 1 && o.name.length <= GRENZEN.name
      && drei(o.lage, -GRENZEN.lage, GRENZEN.lage)
      && drei(o.drehung, -3600, 3600)
      && drei(o.groesse, GRENZEN.groesse[0], GRENZEN.groesse[1])
      && materialGueltig(o.material);
  }
  function materialGueltig(m) {
    return nurFelder(m, ['farbe', 'vorgabe', 'leuchtfarbe', 'aus', ...Object.keys(MATERIAL)]) && farbe(m.farbe)
      && (m.aus === undefined || (m.aus === 'datei' && m.vorgabe === undefined))
      && (m.vorgabe === undefined || Object.prototype.hasOwnProperty.call(VORGABEN, m.vorgabe))
      && (m.leuchtfarbe === undefined || farbe(m.leuchtfarbe))
      && Object.keys(MATERIAL).every((k) => m[k] === undefined || zwischen(m[k], MATERIAL_BEREICH[k][0], MATERIAL_BEREICH[k][1]));
  }
  /** Vollständige Materialwerte eines Objekts: gespeicherte Werte, ergänzt um die Vorgaben. */
  function material(o) {
    const m = o.material;
    return { ...MATERIAL, ...m, leuchtfarbe: m.leuchtfarbe || m.farbe, vorgabe: m.vorgabe || '', aus: m.aus || '' };
  }
  function lichtGueltig(l) {
    return nurFelder(l, ['art', 'farbe', 'staerke', 'lage'])
      && Object.prototype.hasOwnProperty.call(LICHTARTEN, l.art) && farbe(l.farbe)
      && zwischen(l.staerke, GRENZEN.staerke[0], GRENZEN.staerke[1])
      && drei(l.lage, -GRENZEN.lage, GRENZEN.lage);
  }
  function kameraGueltig(k) {
    return nurFelder(k, ['lage', 'ziel', 'brennweite'])
      && drei(k.lage, -GRENZEN.lage, GRENZEN.lage) && drei(k.ziel, -GRENZEN.lage, GRENZEN.lage)
      && zwischen(k.brennweite, GRENZEN.brennweite[0], GRENZEN.brennweite[1])
      && k.lage.some((n, i) => Math.abs(n - k.ziel[i]) > 1e-6);
  }
  /** Prüft die Daten einer 3D-Ebene vollständig. Unbekannte Felder gelten als ungültig. */
  function pruefe(d) {
    if (!nurFelder(d, ['seq', 'objekte', 'lichter', 'kamera', 'umgebung'])) return false;
    if (!Number.isSafeInteger(d.seq) || d.seq < 0) return false;
    if (!Array.isArray(d.objekte) || d.objekte.length > GRENZEN.objekte || !d.objekte.every(objektGueltig)) return false;
    const ids = new Set(d.objekte.map((o) => o.id));
    if (ids.size !== d.objekte.length || d.objekte.some((o) => o.id > d.seq)) return false;
    if (!Array.isArray(d.lichter) || d.lichter.length > GRENZEN.lichter || !d.lichter.every(lichtGueltig)) return false;
    if (!kameraGueltig(d.kamera)) return false;
    return nurFelder(d.umgebung, ['staerke', 'spiegelung']) && zwischen(d.umgebung.staerke, GRENZEN.umgebung[0], GRENZEN.umgebung[1])
      && (d.umgebung.spiegelung === undefined || zwischen(d.umgebung.spiegelung, GRENZEN.spiegelung[0], GRENZEN.spiegelung[1]));
  }
  const sicher = (d) => { if (!pruefe(d)) fehler('Die 3D-Ebene ist ungültig.'); return d; };

  function name(d, art) {
    const label = ARTEN[art].label, vergeben = new Set(d.objekte.map((o) => o.name));
    if (!vergeben.has(label)) return label;
    for (let n = 2; ; n++) if (!vergeben.has(label + ' ' + n)) return label + ' ' + n;
  }
  /** Neue 3D-Ebene: ein Würfel, ein Richtungslicht, Kamera schräg von vorn. */
  function neu() {
    const d = { seq: 0, objekte: [], lichter: [{ art: 'richtung', farbe: '#ffffff', staerke: 3, lage: [3, 5, 4] }],
      kamera: { lage: [4, 3, 7], ziel: [0, 0, 0], brennweite: 35 }, umgebung: { staerke: 1, spiegelung: 1 } };
    return hinzu(d, 'wuerfel').d;
  }
  /** Fügt einen Grundkörper hinzu. Liefert die neue Kopie und die Nummer des Objekts. */
  function hinzu(alt, art) {
    if (!GRUNDFORMEN.includes(art)) fehler('Diese Objektart gibt es nicht.');
    if (alt.objekte.length >= GRENZEN.objekte) fehler('Eine 3D-Ebene fasst höchstens ' + GRENZEN.objekte + ' Objekte.');
    const d = kopie(alt), id = ++d.seq;
    d.objekte.push({ id, art, name: name(d, art), lage: [0, 0, 0], drehung: art === 'flaeche' ? [-90, 0, 0] : [0, 0, 0],
      groesse: art === 'flaeche' ? [4, 4, 1] : [1, 1, 1], material: { farbe: art === 'flaeche' ? '#8a94a6' : '#e0b050' } });
    return { d: sicher(d), id };
  }
  /**
   * Etappe 11.2 · Fügt ein Objekt aus einer Datei hinzu: ein Modell, einen 3D-Text oder ein extrudiertes SVG-Logo.
   * @param {'modell'|'text'|'svg'} art
   * @param {{datei:string, quelle:string, text?:string}} werte datei = abgelegte Datei (bei Text die Schrift), quelle = Name zur Anzeige
   */
  function hinzuDatei(alt, art, werte) {
    if (!ARTEN[art] || !ARTEN[art].felder) fehler('Diese Objektart gibt es nicht.');
    if (alt.objekte.length >= GRENZEN.objekte) fehler('Eine 3D-Ebene fasst höchstens ' + GRENZEN.objekte + ' Objekte.');
    const d = kopie(alt), id = ++d.seq, w = werte || {};
    const quelle = typeof w.quelle === 'string' ? w.quelle.replace(/[\u0000-\u001f]/g, '').trim().slice(0, GRENZEN.quelle) : w.quelle;
    const o = { id, art, name: name(d, art), lage: [0, 0, 0], drehung: [0, 0, 0], groesse: art === 'modell' ? [2, 2, 2] : [1, 1, 1], material: { farbe: '#e0b050' }, quelle };
    if (art === 'text') Object.assign(o, { text: w.text === undefined ? 'KODINI' : w.text, schrift: w.datei, tiefe: 0.2, fase: 0.01 });
    else { o.datei = w.datei; o.material.aus = 'datei'; if (art === 'svg') Object.assign(o, { tiefe: 0.15, fase: 0 }); }
    if (!objektGueltig(o)) fehler(art === 'text' ? 'Text oder Schrift sind ungültig.' : 'Die Datei passt nicht zu dieser Objektart.');
    d.objekte.push(o);
    return { d: sicher(d), id };
  }
  /** Alle Dateien, die eine 3D-Ebene braucht (Modelle, SVG, Schriften), jede einmal. */
  const dateien = (d) => [...new Set(d.objekte.map((o) => o.datei || o.schrift).filter(Boolean))];
  const finde = (d, id) => d.objekte.find((o) => o.id === id) || fehler('Dieses Objekt gibt es nicht mehr.');
  function entfernen(alt, id) {
    const d = kopie(alt); finde(d, id);
    d.objekte = d.objekte.filter((o) => o.id !== id);
    return sicher(d);
  }
  function doppeln(alt, id) {
    if (alt.objekte.length >= GRENZEN.objekte) fehler('Eine 3D-Ebene fasst höchstens ' + GRENZEN.objekte + ' Objekte.');
    const d = kopie(alt), o = kopie(finde(d, id));
    o.id = ++d.seq; o.name = name(d, o.art); o.lage[0] = Math.min(GRENZEN.lage, rund(o.lage[0] + 0.5));
    d.objekte.push(o);
    return { d: sicher(d), id: o.id };
  }
  /**
   * Ändert ein Feld eines Objekts: name, art, lage, drehung, groesse, farbe, seit 11.2 auch text, tiefe, fase
   * und schrift (als { datei, quelle }). Die Form lässt sich nur zwischen Grundkörpern wechseln.
   * Bei einem ungültigen Wert wird ein DreiFehler geworfen und nichts verändert.
   */
  function setze(alt, id, feld, wert) {
    const d = kopie(alt), o = finde(d, id);
    const eigen = ARTEN[o.art].felder || [];
    if (feld === 'farbe') { o.material.farbe = wert; delete o.material.aus; }
    else if (feld === 'art' && (eigen.length || (Object.prototype.hasOwnProperty.call(ARTEN, wert) && ARTEN[wert].felder))) fehler('Die Form lässt sich nur zwischen Grundkörpern wechseln.');
    else if (feld === 'text' && eigen.includes('text')) o.text = typeof wert === 'string' ? wert.replace(/\r\n?/g, '\n') : wert;
    else if ((feld === 'tiefe' || feld === 'fase') && eigen.includes(feld)) o[feld] = zahl(wert) ? rund(wert) : wert;
    else if (feld === 'schrift' && eigen.includes('schrift')) { o.schrift = wert && wert.datei; o.quelle = wert && wert.quelle; }
    else if (feld === 'name') o.name = typeof wert === 'string' ? wert.trim().slice(0, GRENZEN.name) : wert;
    else if (['art', 'lage', 'drehung', 'groesse'].includes(feld)) o[feld] = Array.isArray(wert) ? wert.map((n) => (zahl(n) ? rund(n) : n)) : wert;
    else fehler('Dieses Feld gibt es nicht.');
    if (!objektGueltig(o)) fehler(feld === 'name' ? 'Der Name darf nicht leer sein.' : feld === 'text' ? 'Der Text darf nicht leer sein und höchstens ' + GRENZEN.zeichen + ' Zeichen in ' + GRENZEN.zeilen + ' Zeilen haben.' : 'Der Wert für «' + feld + '» ist ungültig.');
    return sicher(d);
  }
  /**
   * Ändert einen Materialwert: farbe, leuchtfarbe, metall, rauheit, durchlass, brechung, leuchten, deckkraft.
   * Eine von Hand geänderte Zahl löst das Material von seiner Vorgabe.
   */
  function setzeMaterial(alt, id, feld, wert) {
    const d = kopie(alt), o = finde(d, id);
    if (feld !== 'farbe' && feld !== 'leuchtfarbe' && !Object.prototype.hasOwnProperty.call(MATERIAL, feld)) fehler('Diesen Materialwert gibt es nicht.');
    o.material[feld] = zahl(wert) ? rund(wert) : wert;
    if (feld === 'farbe') delete o.material.aus;
    if (feld !== 'farbe' && feld !== 'leuchtfarbe') delete o.material.vorgabe;
    if (!materialGueltig(o.material)) fehler('Der Wert für «' + feld + '» ist ungültig.');
    return sicher(d);
  }
  /** Weist dem Objekt ein fertiges Material zu. Ohne eigene Farbe der Vorgabe bleibt die Farbe des Objekts. */
  function vorgabe(alt, id, name) {
    if (!Object.prototype.hasOwnProperty.call(VORGABEN, name)) fehler('Diese Materialvorgabe gibt es nicht.');
    const d = kopie(alt), o = finde(d, id), v = VORGABEN[name], m = { farbe: v.farbe || o.material.farbe, vorgabe: name };
    for (const k of Object.keys(MATERIAL)) if (v[k] !== undefined) m[k] = v[k];
    o.material = m;
    return sicher(d);
  }
  /**
   * Etappe 11.2 · «Wie in der Datei»: Ein Modell behält seine eigenen Materialien, ein SVG-Logo seine Farben.
   * Eine Vorgabe oder eine eigene Farbe hebt das wieder auf.
   */
  function wieDatei(alt, id) {
    const d = kopie(alt), o = finde(d, id);
    if (o.art !== 'modell' && o.art !== 'svg') fehler('Nur Modelle und Logos bringen eigene Farben mit.');
    o.material = { farbe: o.material.farbe, aus: 'datei' };
    return sicher(d);
  }
  /** Stärke der Spiegelungen aus der Umgebung, 0 = keine. Szenen aus 11.0 haben keine. */
  const spiegelung = (d) => (d.umgebung.spiegelung === undefined ? 0 : d.umgebung.spiegelung);
  function setzeSpiegelung(alt, wert) {
    const d = kopie(alt); d.umgebung.spiegelung = wert;
    if (!pruefe(d)) fehler('Der Wert für die Spiegelung ist ungültig.');
    return d;
  }
  /** Ändert die Filmkamera: lage, ziel oder brennweite. */
  function setzeKamera(alt, feld, wert) {
    const d = kopie(alt);
    if (!['lage', 'ziel', 'brennweite'].includes(feld)) fehler('Dieses Feld gibt es nicht.');
    d.kamera[feld] = Array.isArray(wert) ? wert.map((n) => (zahl(n) ? rund(n) : n)) : wert;
    if (!kameraGueltig(d.kamera)) fehler('Der Wert für die Kamera ist ungültig. Standort und Blickziel dürfen nicht zusammenfallen.');
    return sicher(d);
  }
  /** Ändert ein Licht: farbe, staerke oder lage. */
  function setzeLicht(alt, nr, feld, wert) {
    const d = kopie(alt), l = d.lichter[nr];
    if (!l || !['farbe', 'staerke', 'lage'].includes(feld)) fehler('Dieses Licht gibt es nicht.');
    l[feld] = wert;
    if (!lichtGueltig(l)) fehler('Der Wert für das Licht ist ungültig.');
    return sicher(d);
  }
  function setzeUmgebung(alt, staerke) {
    const d = kopie(alt); d.umgebung.staerke = staerke;
    if (!pruefe(d)) fehler('Der Wert für die Grundhelligkeit ist ungültig.');
    return d;
  }
  /** Senkrechter Bildwinkel in Grad für eine Brennweite in mm (Kleinbild, 24 mm Bildhöhe). */
  const bildwinkel = (brennweite) => 2 * Math.atan(12 / brennweite) * 180 / Math.PI;

  /** Vergleicht Versionsnummern wie 0.187.0 mit der Mindestversion. */
  function versionGenug(version, mindest = MINDEST) {
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+/.test(version)) return false;
    const a = version.split('.').map((n) => parseInt(n, 10)), b = mindest.split('.').map((n) => parseInt(n, 10));
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
    return true;
  }
  /** Anzahl der 3D-Ebenen einer Szene. */
  const zaehle = (szene) => (szene && Array.isArray(szene.items) ? szene.items.filter((o) => o && o.d != null).length : 0);
  /** Kurzer Text für Listen und für die Beschreibung der Szene. */
  function beschreibe(d) {
    const n = d.objekte.length;
    return '3D-Ebene · ' + (n === 1 ? '1 Objekt' : n + ' Objekte');
  }

  return { DreiFehler, MINDEST, GRENZEN, ARTEN, GRUNDFORMEN, DATEI, hinzuDatei, dateien, wieDatei, LICHTARTEN, MATERIAL, MATERIAL_BEREICH, VORGABEN, material, setzeMaterial, vorgabe, spiegelung, setzeSpiegelung, pruefe, neu, hinzu, entfernen, doppeln, setze, setzeKamera, setzeLicht, setzeUmgebung, bildwinkel, versionGenug, zaehle, beschreibe };
});
