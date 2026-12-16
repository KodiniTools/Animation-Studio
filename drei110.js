// Etappe 11.0 · 3D-Ebene: Regeln für die Daten einer 3D-Ebene (Objekte, Licht, Kamera).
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
    lage: 1000, groesse: [0.01, 1000], brennweite: [10, 200], staerke: [0, 20], umgebung: [0, 5],
  };
  const ARTEN = {
    wuerfel: { label: 'Würfel' }, kugel: { label: 'Kugel' }, zylinder: { label: 'Zylinder' },
    kegel: { label: 'Kegel' }, ring: { label: 'Ring' }, flaeche: { label: 'Fläche' },
  };
  const LICHTARTEN = { richtung: { label: 'Richtungslicht' } };

  const zahl = (n) => typeof n === 'number' && Number.isFinite(n);
  const zwischen = (n, a, b) => zahl(n) && n >= a && n <= b;
  const farbe = (c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c);
  const drei = (v, a, b) => Array.isArray(v) && v.length === 3 && v.every((n) => zwischen(n, a, b));
  const nurFelder = (o, erlaubt) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => erlaubt.includes(k));
  const kopie = (d) => JSON.parse(JSON.stringify(d));
  const rund = (n) => Math.round(n * 1000) / 1000;

  function objektGueltig(o) {
    return nurFelder(o, ['id', 'art', 'name', 'lage', 'drehung', 'groesse', 'material'])
      && Number.isSafeInteger(o.id) && o.id > 0
      && Object.prototype.hasOwnProperty.call(ARTEN, o.art)
      && typeof o.name === 'string' && o.name.length >= 1 && o.name.length <= GRENZEN.name
      && drei(o.lage, -GRENZEN.lage, GRENZEN.lage)
      && drei(o.drehung, -3600, 3600)
      && drei(o.groesse, GRENZEN.groesse[0], GRENZEN.groesse[1])
      && nurFelder(o.material, ['farbe']) && farbe(o.material.farbe);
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
    return nurFelder(d.umgebung, ['staerke']) && zwischen(d.umgebung.staerke, GRENZEN.umgebung[0], GRENZEN.umgebung[1]);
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
      kamera: { lage: [4, 3, 7], ziel: [0, 0, 0], brennweite: 35 }, umgebung: { staerke: 1 } };
    return hinzu(d, 'wuerfel').d;
  }
  /** Fügt einen Grundkörper hinzu. Liefert die neue Kopie und die Nummer des Objekts. */
  function hinzu(alt, art) {
    if (!Object.prototype.hasOwnProperty.call(ARTEN, art)) fehler('Diese Objektart gibt es nicht.');
    if (alt.objekte.length >= GRENZEN.objekte) fehler('Eine 3D-Ebene fasst höchstens ' + GRENZEN.objekte + ' Objekte.');
    const d = kopie(alt), id = ++d.seq;
    d.objekte.push({ id, art, name: name(d, art), lage: [0, 0, 0], drehung: art === 'flaeche' ? [-90, 0, 0] : [0, 0, 0],
      groesse: art === 'flaeche' ? [4, 4, 1] : [1, 1, 1], material: { farbe: art === 'flaeche' ? '#8a94a6' : '#e0b050' } });
    return { d: sicher(d), id };
  }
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
   * Ändert ein Feld eines Objekts: name, art, lage, drehung, groesse, farbe.
   * Bei einem ungültigen Wert wird ein DreiFehler geworfen und nichts verändert.
   */
  function setze(alt, id, feld, wert) {
    const d = kopie(alt), o = finde(d, id);
    if (feld === 'farbe') o.material.farbe = wert;
    else if (feld === 'name') o.name = typeof wert === 'string' ? wert.trim().slice(0, GRENZEN.name) : wert;
    else if (['art', 'lage', 'drehung', 'groesse'].includes(feld)) o[feld] = Array.isArray(wert) ? wert.map((n) => (zahl(n) ? rund(n) : n)) : wert;
    else fehler('Dieses Feld gibt es nicht.');
    if (!objektGueltig(o)) fehler(feld === 'name' ? 'Der Name darf nicht leer sein.' : 'Der Wert für «' + feld + '» ist ungültig.');
    return sicher(d);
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

  return { DreiFehler, MINDEST, GRENZEN, ARTEN, LICHTARTEN, pruefe, neu, hinzu, entfernen, doppeln, setze, setzeKamera, setzeLicht, setzeUmgebung, bildwinkel, versionGenug, zaehle, beschreibe };
});
