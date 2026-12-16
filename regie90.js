/**
 * Kodini Animation Studio · Etappe 9.0 · Drehbuch im Szeneneditor
 *
 * Gemeinsame Rechenregeln für Oberfläche (szene.html) und Tests. Reine Funktionen ohne
 * Browser, ohne Dateizugriff und ohne KI: Das Drehbuch ist eine lokale Funktion und
 * arbeitet vollständig ohne Internet.
 *
 * Das Drehbuch teilt eine Szene in Abschnitte. Es beschreibt, was wann geschehen soll.
 * Gezeichnet wird weiterhin nur, was in den Ebenen steht.
 *
 * Drehbuch einer Szene (S.regie, wahlfrei):
 *   { abschnitte: [{ id, name, start, ende, absicht, text, kamera, uebergang, blende }] }
 *   id         ganze Zahl ab 1, eindeutig
 *   name       Anzeigename, bis 60 Zeichen
 *   start/ende Sekunden. Die Abschnitte liegen lückenlos hintereinander, der erste
 *              beginnt bei 0, der letzte endet mit der Szene.
 *   absicht    was der Abschnitt zeigen soll, bis 200 Zeichen
 *   text       Bildschirmtext des Abschnitts, bis 500 Zeichen
 *   kamera     eine der Vorgaben aus KAMERA
 *   uebergang  Übergang zum nächsten Abschnitt, eine der Arten aus UEBERGAENGE
 *   blende     Dauer des Übergangs in Sekunden, 0.1 bis 3
 * Ebenen können einem Abschnitt gehören: o.abschnitt = id (wahlfrei).
 *
 * Alle ändernden Funktionen arbeiten auf der übergebenen Szene. Sie prüfen zuerst und
 * werfen RegieFehler, bevor sie etwas ändern.
 */
(function (wurzel, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik(require('./effekte6.js'));
  else wurzel.Regie90 = fabrik(wurzel.Effekte6);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  const GRENZEN = Object.freeze({ abschnitte: 20, kurz: 0.05, name: 60, absicht: 200, text: 500, blendeMin: 0.1, blendeMax: 3 });
  const KAMERA = Object.freeze({ ruhig: 'Ruhig', heran: 'Heranfahren', weg: 'Wegfahren', links: 'Schwenk nach links', rechts: 'Schwenk nach rechts', hoch: 'Schwenk nach oben', runter: 'Schwenk nach unten' });
  const UEBERGAENGE = Object.freeze({ ...E.FOLGE_UEBERGAENGE });
  /** Zoom und Weg der Kameravorgaben. */
  const FAHRT = Object.freeze({ zoom: 112, schwenkZoom: 110, weg: 70 });

  class RegieFehler extends Error {
    constructor(text) { super(text); this.name = 'RegieFehler'; }
  }
  const fehler = (text) => { throw new RegieFehler(text); };
  const objekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const rund = (n) => Math.round(n * 1000) / 1000;
  const hundertstel = (n) => Math.round(n * 100) / 100;
  const gleich = (a, b) => Math.abs(a - b) < 0.0005;
  const zeichen = (x, max) => typeof x === 'string' && x.length <= max;

  /**
   * Prüft ein Drehbuch gegen die Szenendauer. null und undefined gelten als „kein Drehbuch“.
   * @param {unknown} regie
   * @param {number} dauer Szenendauer in Sekunden
   * @returns {boolean}
   */
  function pruefe(regie, dauer) {
    if (regie == null) return true;
    if (!objekt(regie) || !Array.isArray(regie.abschnitte)) return false;
    const l = regie.abschnitte;
    if (!l.length || l.length > GRENZEN.abschnitte || !(dauer > 0)) return false;
    const ids = new Set();
    let bisher = 0;
    for (const a of l) {
      if (!objekt(a) || !Number.isSafeInteger(a.id) || a.id < 1 || ids.has(a.id)) return false;
      ids.add(a.id);
      if (!Number.isFinite(a.start) || !Number.isFinite(a.ende) || !gleich(a.start, bisher) || a.ende - a.start < GRENZEN.kurz - 0.0005) return false;
      bisher = a.ende;
      if (!zeichen(a.name, GRENZEN.name) || !a.name.trim() || !zeichen(a.absicht, GRENZEN.absicht) || !zeichen(a.text, GRENZEN.text)) return false;
      if (!Object.hasOwn(KAMERA, a.kamera) || !Object.hasOwn(UEBERGAENGE, a.uebergang)) return false;
      if (!Number.isFinite(a.blende) || a.blende < GRENZEN.blendeMin || a.blende > GRENZEN.blendeMax) return false;
    }
    return gleich(bisher, dauer);
  }

  /**
   * Prüft die Zuordnung der Ebenen: o.abschnitt fehlt oder nennt einen vorhandenen Abschnitt.
   * @param {{items:object[],regie?:object|null}} szene
   */
  function pruefeZuordnung(szene) {
    const ids = new Set(szene.regie ? szene.regie.abschnitte.map((a) => a.id) : []);
    return szene.items.every((o) => o.abschnitt == null || (Number.isSafeInteger(o.abschnitt) && ids.has(o.abschnitt)));
  }

  /**
   * Macht eine geladene Szene gültig: Ein beschädigtes Drehbuch wird entfernt, die Szene bleibt.
   * @returns {boolean} true, wenn etwas entfernt wurde
   */
  function bereinige(szene) {
    if (!objekt(szene) || !Array.isArray(szene.items)) return false;
    const hat = szene.regie != null || szene.items.some((o) => objekt(o) && o.abschnitt != null);
    if (!hat) { if ('regie' in szene && szene.regie == null) delete szene.regie; return false; }
    if (szene.regie != null && pruefe(szene.regie, szene.seconds) && szene.items.every(objekt) && pruefeZuordnung(szene)) return false;
    delete szene.regie;
    for (const o of szene.items) if (objekt(o)) delete o.abschnitt;
    return true;
  }

  const abschnitt = (id, name, start, ende) => ({ id, name, start: rund(start), ende: rund(ende), absicht: '', text: '', kamera: 'ruhig', uebergang: 'fade', blende: 0.6 });
  const liste = (szene) => (szene.regie ? szene.regie.abschnitte : fehler('Die Szene hat noch kein Drehbuch.'));
  const stelle = (szene, id) => {
    const i = liste(szene).findIndex((a) => a.id === id);
    return i < 0 ? fehler('Abschnitt ' + id + ' gibt es nicht.') : i;
  };
  const naechsteId = (l) => l.reduce((m, a) => Math.max(m, a.id), 0) + 1;
  const freierName = (l) => { let n = l.length + 1; while (l.some((a) => a.name === 'Abschnitt ' + n)) n++; return 'Abschnitt ' + n; };

  /** Legt ein Drehbuch mit einem Abschnitt über die ganze Szene an. */
  function anlegen(szene) {
    if (szene.regie) fehler('Die Szene hat schon ein Drehbuch.');
    szene.regie = { abschnitte: [abschnitt(1, 'Abschnitt 1', 0, szene.seconds)] };
    return szene.regie.abschnitte[0];
  }

  /** Entfernt das Drehbuch und alle Zuordnungen. Ebenen bleiben unverändert. */
  function entfernen(szene) {
    delete szene.regie;
    for (const o of szene.items) delete o.abschnitt;
  }

  /** Abschnitt, in dem die Zeit t liegt. Die Grenze gehört zum folgenden Abschnitt. */
  function bei(regie, t) {
    if (!regie) return null;
    const l = regie.abschnitte;
    return l.find((a) => t < a.ende - 0.0005) || l[l.length - 1];
  }

  /**
   * Teilt den Abschnitt an der Stelle t. Der hintere Teil wird ein neuer Abschnitt.
   * Zugeordnete Ebenen, die erst im hinteren Teil beginnen, wechseln mit.
   * @returns {object} der neue Abschnitt
   */
  function teilen(szene, t) {
    const l = liste(szene);
    if (l.length >= GRENZEN.abschnitte) fehler('Mehr als ' + GRENZEN.abschnitte + ' Abschnitte sind nicht möglich.');
    if (!Number.isFinite(t)) fehler('Zeitpunkt fehlt.');
    t = hundertstel(t);
    const a = bei(szene.regie, t), i = l.indexOf(a);
    if (t - a.start < GRENZEN.kurz - 0.0005 || a.ende - t < GRENZEN.kurz - 0.0005) fehler('Hier lässt sich nicht teilen: Die Stelle liegt am Rand des Abschnitts. Zeitmarke zuerst in den Abschnitt setzen.');
    const neu = { ...abschnitt(naechsteId(l), freierName(l), t, a.ende), kamera: a.kamera, uebergang: a.uebergang, blende: a.blende };
    a.ende = rund(t);
    l.splice(i + 1, 0, neu);
    for (const o of szene.items) if (o.abschnitt === a.id && beginn(o, szene) >= t - 0.0005) o.abschnitt = neu.id;
    return neu;
  }

  /** Verbindet den Abschnitt mit dem folgenden. Dessen Ebenen gehören danach zum ersten. */
  function verbinden(szene, id) {
    const l = liste(szene), i = stelle(szene, id);
    if (i === l.length - 1) fehler('Der letzte Abschnitt hat keinen Nachfolger.');
    const a = l[i], b = l[i + 1];
    a.ende = b.ende; a.uebergang = b.uebergang; a.blende = b.blende;
    if (!a.text) a.text = b.text; else if (b.text) a.text = (a.text + '\n' + b.text).slice(0, GRENZEN.text);
    l.splice(i + 1, 1);
    for (const o of szene.items) if (o.abschnitt === b.id) o.abschnitt = a.id;
    return a;
  }

  /**
   * Löscht einen Abschnitt. Seine Zeit geht an den Vorgänger, beim ersten an den Nachfolger.
   * Die Ebenen bleiben und verlieren nur die Zuordnung. Der letzte Abschnitt entfernt das Drehbuch.
   */
  function loeschen(szene, id) {
    const l = liste(szene), i = stelle(szene, id), a = l[i];
    if (l.length === 1) { entfernen(szene); return null; }
    if (i > 0) l[i - 1].ende = a.ende; else l[1].start = 0;
    l.splice(i, 1);
    for (const o of szene.items) if (o.abschnitt === id) delete o.abschnitt;
    return l[Math.max(0, i - 1)];
  }

  /**
   * Verschiebt die Grenze hinter dem Abschnitt auf die Zeit t. Ebenen bleiben, wo sie sind.
   * @returns {number} die gesetzte Zeit
   */
  function grenze(szene, id, t) {
    const l = liste(szene), i = stelle(szene, id);
    if (i === l.length - 1) fehler('Das Ende des letzten Abschnitts ist das Szenenende.');
    const a = l[i], b = l[i + 1];
    const min = a.start + GRENZEN.kurz, max = b.ende - GRENZEN.kurz;
    if (!Number.isFinite(t) || min > max) fehler('Die Grenze lässt sich nicht verschieben.');
    t = rund(Math.min(max, Math.max(min, t)));
    a.ende = t; b.start = t;
    return t;
  }

  const beginn = (o, szene) => Math.min(szene.seconds - 0.01, Math.max(0, (o.fx && o.fx.delay) || 0));
  const schluss = (o, szene) => Math.min(szene.seconds, Math.max(beginn(o, szene) + 0.01, o.end53 == null ? szene.seconds : o.end53));
  /** Setzt Beginn und Ende einer Ebene wie der Editor (limits53). */
  function spanne(o, szene, a, b) {
    const D = szene.seconds;
    a = rund(Math.min(D - 0.01, Math.max(0, a)));
    b = rund(Math.min(D, Math.max(a + 0.01, b)));
    o.fx = { ...(o.fx || {}), delay: a, legacy: false };
    o.end53 = gleich(b, D) ? null : b;
  }

  /**
   * Tauscht den Abschnitt mit seinem Nachbarn (richtung -1 = nach vorn, 1 = nach hinten).
   * Zugeordnete Ebenen beider Abschnitte wandern zeitlich mit.
   */
  function tauschen(szene, id, richtung) {
    const l = liste(szene), i = stelle(szene, id), j = i + (richtung < 0 ? -1 : 1);
    if (j < 0 || j >= l.length) fehler(richtung < 0 ? 'Der Abschnitt ist schon der erste.' : 'Der Abschnitt ist schon der letzte.');
    const v = Math.min(i, j), a = l[v], b = l[v + 1];
    const la = a.ende - a.start, lb = b.ende - b.start, t0 = a.start;
    const zeiten = szene.items.filter((o) => o.abschnitt === a.id || o.abschnitt === b.id).map((o) => [o, beginn(o, szene), schluss(o, szene)]);
    // Der Übergang gehört zur Stelle, nicht zum Abschnitt: Er bleibt an seiner Grenze.
    const ue = [a.uebergang, a.blende, b.uebergang, b.blende];
    b.start = rund(t0); b.ende = rund(t0 + lb); a.start = b.ende; a.ende = rund(t0 + lb + la);
    [b.uebergang, b.blende, a.uebergang, a.blende] = ue;
    l[v] = b; l[v + 1] = a;
    for (const [o, s, e] of zeiten) { const d = o.abschnitt === a.id ? lb : -la; spanne(o, szene, s + d, e + d); }
    return l[j];
  }

  /**
   * Passt das Drehbuch an eine neue Szenendauer an: Die Abschnitte behalten ihren Anteil.
   * Wird ein Abschnitt dabei zu kurz, werden alle gleich lang.
   */
  function dauer(szene, alt, neu) {
    if (!szene.regie) return;
    const l = szene.regie.abschnitte;
    if (!(alt > 0) || !(neu > 0)) fehler('Dauer fehlt.');
    let grenzen = l.map((a) => hundertstel(a.ende * neu / alt));
    grenzen[grenzen.length - 1] = neu;
    const zuKurz = grenzen.some((g, i) => g - (i ? grenzen[i - 1] : 0) < GRENZEN.kurz - 0.0005);
    if (zuKurz) grenzen = l.map((a, i) => (i === l.length - 1 ? neu : rund(neu * (i + 1) / l.length)));
    l.forEach((a, i) => { a.start = i ? grenzen[i - 1] : 0; a.ende = grenzen[i]; });
  }

  /** Ordnet eine Ebene einem Abschnitt zu (id) oder löst die Zuordnung (null). */
  function zuordnen(szene, ebene, id) {
    const o = szene.items.find((x) => x.id === ebene) || fehler('Ebene ' + ebene + ' gibt es nicht.');
    if (id == null) { delete o.abschnitt; return o; }
    stelle(szene, id);
    o.abschnitt = id;
    return o;
  }

  /**
   * Ordnet alle noch freien Ebenen zu, die ganz in einem Abschnitt liegen.
   * Ebenen über mehrere Abschnitte (Hintergrund, Logo) bleiben frei.
   * @returns {number} Anzahl neu zugeordneter Ebenen
   */
  function zuordnenNachZeit(szene) {
    const l = liste(szene);
    let n = 0;
    for (const o of szene.items) {
      if (o.abschnitt != null) continue;
      const s = beginn(o, szene), e = schluss(o, szene);
      const a = l.find((x) => s >= x.start - 0.0005 && e <= x.ende + 0.0005);
      if (a) { o.abschnitt = a.id; n++; }
    }
    return n;
  }

  /** Ebenen eines Abschnitts in der Reihenfolge der Szene. */
  /**
   * Etappe 9.2: Legt die Grenzen zwischen Abschnitten auf den nächsten Marker der Musik, wenn einer nahe genug liegt.
   * Jeder Abschnitt bleibt mindestens `mindest` Sekunden lang. Ebenen werden nicht verändert.
   * @param {object} szene
   * @param {number[]} marker Zeiten in Sekunden
   * @param {{weite?:number, mindest?:number}} [opt] grösster Abstand zum Marker und kleinste Länge eines Abschnitts
   * @returns {Array<{id:number, von:number, nach:number}>} die verschobenen Grenzen
   */
  function aufMarker(szene, marker, { weite = 0.5, mindest = 0.5 } = {}) {
    const l = liste(szene), zeiten = (Array.isArray(marker) ? marker : []).filter((t) => Number.isFinite(t) && t > 0 && t < szene.seconds), bewegt = [];
    for (let i = 0; i < l.length - 1; i++) {
      const a = l[i], b = l[i + 1], von = a.ende;
      const ziel = zeiten.filter((t) => Math.abs(t - von) <= weite && t - a.start >= mindest && b.ende - t >= mindest).sort((p, q) => Math.abs(p - von) - Math.abs(q - von))[0];
      if (ziel == null || gleich(ziel, von)) continue;
      bewegt.push({ id: a.id, von, nach: grenze(szene, a.id, ziel) });
    }
    return bewegt;
  }
  const ebenen = (szene, id) => szene.items.filter((o) => o.abschnitt === id);

  /**
   * Wendet den Übergang zwischen dem Abschnitt und seinem Nachfolger auf die zugeordneten Ebenen an.
   * Gehende Ebenen bekommen den Austritt, kommende den Eintritt. Beim Überblenden, Schieben und bei
   * den Masken überlappen beide Seiten um die Dauer der Blende, beim harten Schnitt nicht.
   * @returns {{geht:number,kommt:number,zeit:number,art:string}}
   */
  function uebergangAnwenden(szene, id) {
    const l = liste(szene), i = stelle(szene, id);
    if (i === l.length - 1) fehler('Der letzte Abschnitt hat keinen Übergang. Sein Ende ist das Szenenende.');
    const a = l[i], b = l[i + 1], geht = ebenen(szene, a.id), kommt = ebenen(szene, b.id);
    if (!geht.length && !kommt.length) fehler('Den beiden Abschnitten sind keine Ebenen zugeordnet. Zuerst Ebenen zuordnen.');
    const art = a.uebergang, hart = art === 'none';
    const T = hart ? 0 : Math.min(a.blende, a.ende - a.start, b.ende - b.start);
    const von = rund(a.ende - T / 2), bis = rund(a.ende + T / 2);
    for (const o of geht) {
      spanne(o, szene, Math.min(beginn(o, szene), von - 0.01), bis);
      o.fx.exit = hart || Object.hasOwn(E.MASKEN, art) ? 'none' : art === 'push' ? 'left' : 'fade';
      if (!hart) o.fx.tout = rund(T);
    }
    for (const o of kommt) {
      spanne(o, szene, von, Math.max(schluss(o, szene), bis + 0.01));
      o.fx.entry = hart ? 'none' : art === 'push' ? 'right' : art;
      if (!hart) o.fx.tin = rund(T);
    }
    return { geht: geht.length, kommt: kommt.length, zeit: a.ende, art };
  }

  /** Kamerastellung am Anfang und Ende eines Abschnitts für eine Vorgabe. */
  function fahrt(vorgabe) {
    const ruhe = { x: 0, y: 0, z: 100, r: 0 }, z = FAHRT.schwenkZoom, w = FAHRT.weg;
    switch (vorgabe) {
      case 'heran': return [ruhe, { ...ruhe, z: FAHRT.zoom }];
      case 'weg': return [{ ...ruhe, z: FAHRT.zoom }, ruhe];
      case 'links': return [{ ...ruhe, z, x: w }, { ...ruhe, z, x: -w }];
      case 'rechts': return [{ ...ruhe, z, x: -w }, { ...ruhe, z, x: w }];
      case 'hoch': return [{ ...ruhe, z, y: w }, { ...ruhe, z, y: -w }];
      case 'runter': return [{ ...ruhe, z, y: -w }, { ...ruhe, z, y: w }];
      default: return [ruhe, ruhe];
    }
  }

  /**
   * Setzt die Kameravorgabe des Abschnitts als zwei Kamerapunkte (Anfang und Ende).
   * Vorhandene Punkte innerhalb des Abschnitts werden ersetzt, Punkte ausserhalb bleiben.
   * @returns {number} Anzahl der Kamerapunkte der Szene danach
   */
  function kameraAnwenden(szene, id) {
    const a = liste(szene)[stelle(szene, id)];
    const [p, q] = fahrt(a.kamera);
    // Der Endpunkt liegt knapp vor der Grenze, damit der nächste Abschnitt dort seinen eigenen Punkt setzen kann.
    const t0 = rund(a.start), t1 = rund(Math.max(a.start + 0.02, a.ende - (gleich(a.ende, szene.seconds) ? 0 : 0.02)));
    const cam = szene.camera && Array.isArray(szene.camera.keys) ? szene.camera : { keys: [] };
    const rest = cam.keys.filter((k) => k.t < t0 - 0.0005 || k.t > t1 + 0.0005);
    const neu = { ...cam, keys: [...rest, { t: t0, ...p, e: 'soft' }, { t: t1, ...q, e: 'soft' }].sort((x, y) => x.t - y.t) };
    if (!E.pruefeKamera(neu, szene.seconds)) fehler('Die Kamerafahrt lässt sich hier nicht setzen.');
    szene.camera = neu;
    return neu.keys.length;
  }

  /** Setzt Felder eines Abschnitts nach Prüfung. Erlaubt: name, absicht, text, kamera, uebergang, blende. */
  function setzen(szene, id, feld, wert) {
    const a = liste(szene)[stelle(szene, id)];
    switch (feld) {
      case 'name': if (!zeichen(wert, GRENZEN.name) || !wert.trim()) fehler('Der Name braucht 1 bis ' + GRENZEN.name + ' Zeichen.'); a.name = wert.trim(); break;
      case 'absicht': if (!zeichen(wert, GRENZEN.absicht)) fehler('Die Absicht hat höchstens ' + GRENZEN.absicht + ' Zeichen.'); a.absicht = wert; break;
      case 'text': if (!zeichen(wert, GRENZEN.text)) fehler('Der Text hat höchstens ' + GRENZEN.text + ' Zeichen.'); a.text = wert; break;
      case 'kamera': if (!Object.hasOwn(KAMERA, wert)) fehler('Diese Kameravorgabe gibt es nicht.'); a.kamera = wert; break;
      case 'uebergang': if (!Object.hasOwn(UEBERGAENGE, wert)) fehler('Diesen Übergang gibt es nicht.'); a.uebergang = wert; break;
      case 'blende': {
        const n = Number(wert);
        if (!Number.isFinite(n)) fehler('Die Dauer des Übergangs fehlt.');
        a.blende = hundertstel(Math.min(GRENZEN.blendeMax, Math.max(GRENZEN.blendeMin, n)));
        break;
      }
      default: fehler('Feld „' + String(feld).slice(0, 24) + '“ ist unbekannt.');
    }
    return a;
  }

  return { GRENZEN, KAMERA, UEBERGAENGE, FAHRT, RegieFehler, pruefe, pruefeZuordnung, bereinige, anlegen, entfernen, bei, teilen, verbinden, loeschen, grenze, aufMarker, tauschen, dauer, zuordnen, zuordnenNachZeit, ebenen, uebergangAnwenden, fahrt, kameraAnwenden, setzen };
});
