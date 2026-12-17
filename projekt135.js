/*
 * Kodini Animation Studio · Etappe 13.5 · Gemeinsame Datenstruktur für Szenen, Videoprojekte und Filme
 *
 * Bis 13.4 kannte jeder Bereich nur sein eigenes Format:
 *   Szene        im Browser (IndexedDB) und als .kodini: { name, scene: { items, seconds, bg, audio, regie, … }, seq, … }
 *   Videoprojekt in StudioDaten: Titel und Marken (projekte.json), Schnitt { a, b, vi, vo, ai, ao, g, tracks } (Schnitt/<hash>.json)
 *   Film         in StudioDaten/Filme: { id, name, teile: [{ szene|video, name, dauer, uebergang, blende }], ausgabe }
 * Dieses Modul beschreibt alle drei in EINER Form, dem Projekt:
 *
 *   { format: 'kodini-projekt', version: 1, art: 'szene'|'video'|'film', id, name, dauer, geaendert,
 *     spuren: [{ art, name, von, bis, quelle }],   // was wann zu sehen oder zu hören ist, in Sekunden
 *     marken: [{ zeit, name }],                    // Marken, Drehbuch-Abschnitte
 *     ausgabe: { datei, zeit } | null,             // zuletzt gerendertes Video
 *     inhalt: { … } }                              // die Daten des Bereichs, unverändert
 *
 * Wichtig: «inhalt» trägt die ursprünglichen Daten vollständig und unverändert. Die gemeinsamen Felder davor
 * sind daraus abgeleitet. Damit geht beim Umwandeln nichts verloren, und jeder Bereich arbeitet weiter mit
 * seinen eigenen Daten (inhalt(p) gibt sie zurück). Gespeicherte Dateien werden von diesem Modul nicht verändert.
 *
 * Reine Regeln ohne Browser und ohne Dateizugriff (UMD: Seite und Node-Tests).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Projekt135 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FORMAT = 'kodini-projekt';
  const VERSION = 1;
  const ARTEN = Object.freeze({ szene: 'Szene', video: 'Videoprojekt', film: 'Film' });
  /** Arten von Spuren und ihr Name in der Anzeige. */
  const SPUREN = Object.freeze({ video: 'Video', bild: 'Bild', text: 'Text', partikel: 'Partikel', drei: '3D', ton: 'Ton', szene: 'Szene' });
  const GRENZEN = Object.freeze({ name: 120, spuren: 400, marken: 400, dauer: 36000, id: 300 });

  class ProjektFehler extends Error {}
  const fehler = (text) => { throw new ProjektFehler(text); };
  const objekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const zahl = (x) => typeof x === 'number' && Number.isFinite(x);
  const rund = (x) => Math.round(x * 1000) / 1000;
  const kurz = (x, max) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, max);
  const zeit = (x, max) => rund(Math.max(0, Math.min(max, zahl(x) ? x : 0)));
  const kopie = (x) => JSON.parse(JSON.stringify(x));

  function baue(art, id, name, dauer, geaendert, spuren, marken, ausgabe, inhalt) {
    const d = zeit(dauer, GRENZEN.dauer);
    return pruefe({
      format: FORMAT, version: VERSION, art, id: String(id), name: kurz(name, GRENZEN.name) || 'Ohne Namen', dauer: d, geaendert: zahl(geaendert) && geaendert > 0 ? Math.round(geaendert) : 0,
      spuren: spuren.slice(0, GRENZEN.spuren).map((s) => { const von = zeit(s.von, d); return { art: s.art, name: kurz(s.name, GRENZEN.name), von, bis: Math.max(von, zeit(s.bis, d)), quelle: kurz(s.quelle, 200) }; }),
      marken: marken.slice(0, GRENZEN.marken).map((m) => ({ zeit: zeit(m.zeit, d), name: kurz(m.name, GRENZEN.name) })).sort((a, b) => a.zeit - b.zeit),
      ausgabe: ausgabe && typeof ausgabe.datei === 'string' && ausgabe.datei ? { datei: kurz(ausgabe.datei, 200), zeit: zahl(ausgabe.zeit) ? Math.round(ausgabe.zeit) : 0 } : null,
      inhalt: kopie(inhalt),
    });
  }

  /**
   * Szene des Szeneneditors → Projekt.
   * @param {{id?:string|number,name?:string,scene:object,seq?:number,geaendert?:number,bilder?:string[]}} s
   *   scene: die Szene wie gespeichert (items, seconds, bg, audio, regie …); bilder: Namen der Bilder nach Nummer
   */
  function ausSzene(s) {
    if (!objekt(s) || !objekt(s.scene) || !Array.isArray(s.scene.items)) fehler('Das ist keine Szene.');
    const sz = s.scene, dauer = zahl(sz.seconds) && sz.seconds > 0 ? sz.seconds : 8, bilder = Array.isArray(s.bilder) ? s.bilder : [];
    const spuren = sz.items.filter(objekt).map((o) => {
      const art = objekt(o.d) ? 'drei' : objekt(o.p) ? 'partikel' : o.i == null ? 'text' : 'bild';
      const von = objekt(o.fx) && zahl(o.fx.delay) ? o.fx.delay : 0;
      const name = art === 'text' ? o.text : art === 'bild' ? bilder[o.i] || 'Bild ' + (o.i + 1) : art === 'partikel' ? 'Partikel' : '3D-Ebene';
      return { art, name, von, bis: zahl(o.end53) ? o.end53 : dauer, quelle: art === 'bild' ? bilder[o.i] || '' : '' };
    });
    if (objekt(sz.audio) && typeof sz.audio.ton === 'string') spuren.push({ art: 'ton', name: kurz(sz.audio.name, GRENZEN.name) || 'Musik', von: 0, bis: dauer, quelle: sz.audio.ton });
    const marken = objekt(sz.regie) && Array.isArray(sz.regie.abschnitte) ? sz.regie.abschnitte.filter(objekt).map((a) => ({ zeit: a.start, name: a.name })) : [];
    return baue('szene', s.id == null ? '' : s.id, s.name, dauer, s.geaendert, spuren, marken, null, { scene: sz, seq: zahl(s.seq) ? s.seq : 0 });
  }

  /**
   * Videoprojekt des Studios → Projekt.
   * @param {{id:string,eintrag?:{title?:string,marks?:object[],hidden?:boolean},schnitt?:object|null,dauer?:number,name?:string,geaendert?:number}} v
   *   id: 'gold', 'orbit' oder 'file:<Datei>'; eintrag: Zeile aus projekte.json; schnitt: gespeicherter Schnitt oder null; dauer: Länge des Videos
   */
  function ausVideo(v) {
    if (!objekt(v) || typeof v.id !== 'string' || !v.id) fehler('Das ist kein Videoprojekt.');
    const e = objekt(v.eintrag) ? v.eintrag : {}, m = objekt(v.schnitt) ? v.schnitt : null;
    const datei = v.id.startsWith('file:') ? v.id.slice(5) : v.id + '.mp4';
    const laenge = zahl(v.dauer) && v.dauer > 0 ? v.dauer : m && zahl(m.b) ? m.b : 0;
    const a = m && zahl(m.a) ? m.a : 0, b = m && zahl(m.b) ? m.b : laenge;
    const spuren = [{ art: 'video', name: datei, von: a, bis: b, quelle: datei }];
    if (m && Array.isArray(m.tracks)) for (const t of m.tracks.filter(objekt)) spuren.push({ art: 'ton', name: t.name || 'Ton', von: t.start, bis: t.end, quelle: t.file });
    const marken = Array.isArray(e.marks) ? e.marks.filter(objekt).map((x) => ({ zeit: x.time, name: x.label })) : [];
    const name = kurz(e.title, GRENZEN.name) || kurz(v.name, GRENZEN.name) || datei.replace(/\.[a-z0-9]+$/i, '');
    return baue('video', v.id, name, Math.max(laenge, b), v.geaendert, spuren, marken, null, { eintrag: { title: typeof e.title === 'string' ? e.title : '', marks: Array.isArray(e.marks) ? e.marks : [], hidden: e.hidden === true }, schnitt: m });
  }

  /**
   * Film aus mehreren Szenen → Projekt.
   * @param {object} film wie in StudioDaten/Filme gespeichert (film94.js)
   */
  function ausFilm(film) {
    if (!objekt(film) || !Array.isArray(film.teile) || typeof film.id !== 'string') fehler('Das ist kein Film.');
    const teile = film.teile.filter(objekt);
    // Beginn jedes Teils: Eine Blende überlappt den Teil mit dem nächsten (gleiche Rechnung wie film94.js).
    const spuren = []; let t = 0;
    teile.forEach((x, i) => {
      const d = zahl(x.dauer) ? x.dauer : 0, letzter = i === teile.length - 1;
      const blende = !letzter && x.uebergang !== 'none' && zahl(x.blende) ? Math.max(0, Math.min(x.blende, d / 2, (zahl(teile[i + 1].dauer) ? teile[i + 1].dauer : 0) / 2)) : 0;
      spuren.push({ art: x.video && !x.szene ? 'video' : 'szene', name: x.name, von: t, bis: t + d, quelle: x.video || '' });
      t += d - blende;
    });
    const dauer = spuren.length ? spuren[spuren.length - 1].bis : 0;
    return baue('film', film.id, film.name, dauer, film.geaendert, spuren.map((s) => ({ ...s, bis: Math.min(s.bis, dauer) })), spuren.map((s) => ({ zeit: s.von, name: s.name })), film.ausgabe, film);
  }

  /** Prüft ein Projekt in gemeinsamer Form und gibt es zurück. Wirft ProjektFehler mit einer Meldung für den Nutzer. */
  function pruefe(p) {
    if (!objekt(p) || p.format !== FORMAT) fehler('Das ist kein Kodini-Projekt.');
    if (!Number.isInteger(p.version) || p.version < 1) fehler('Die Projektversion ist ungültig.');
    if (p.version > VERSION) fehler('Dieses Projekt stammt aus einer neueren Version des Studios (Format ' + p.version + '). Bitte das Studio aktualisieren.');
    if (!Object.prototype.hasOwnProperty.call(ARTEN, p.art)) fehler('Unbekannte Art von Projekt.');
    if (typeof p.id !== 'string' || p.id.length > GRENZEN.id) fehler('Die Kennung des Projekts ist ungültig.');
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > GRENZEN.name) fehler('Der Name des Projekts ist ungültig.');
    if (!zahl(p.dauer) || p.dauer < 0 || p.dauer > GRENZEN.dauer) fehler('Die Dauer des Projekts ist ungültig.');
    if (!zahl(p.geaendert) || p.geaendert < 0) fehler('Das Änderungsdatum ist ungültig.');
    if (!Array.isArray(p.spuren) || p.spuren.length > GRENZEN.spuren) fehler('Die Spuren des Projekts sind ungültig.');
    for (const s of p.spuren) {
      if (!objekt(s) || !Object.prototype.hasOwnProperty.call(SPUREN, s.art) || typeof s.name !== 'string' || typeof s.quelle !== 'string') fehler('Eine Spur des Projekts ist ungültig.');
      if (!zahl(s.von) || !zahl(s.bis) || s.von < 0 || s.bis < s.von || s.bis > p.dauer + 0.0011) fehler('Eine Spur liegt ausserhalb der Dauer des Projekts.');
    }
    if (!Array.isArray(p.marken) || p.marken.length > GRENZEN.marken) fehler('Die Marken des Projekts sind ungültig.');
    for (const m of p.marken) if (!objekt(m) || !zahl(m.zeit) || m.zeit < 0 || m.zeit > p.dauer + 0.0011 || typeof m.name !== 'string') fehler('Eine Marke des Projekts ist ungültig.');
    if (p.ausgabe !== null && (!objekt(p.ausgabe) || typeof p.ausgabe.datei !== 'string' || !p.ausgabe.datei || !zahl(p.ausgabe.zeit))) fehler('Die Angabe zum fertigen Video ist ungültig.');
    if (!objekt(p.inhalt)) fehler('Dem Projekt fehlt der Inhalt.');
    if (p.art === 'szene' && (!objekt(p.inhalt.scene) || !Array.isArray(p.inhalt.scene.items))) fehler('Der Inhalt passt nicht zu einer Szene.');
    if (p.art === 'video' && !objekt(p.inhalt.eintrag)) fehler('Der Inhalt passt nicht zu einem Videoprojekt.');
    if (p.art === 'film' && !Array.isArray(p.inhalt.teile)) fehler('Der Inhalt passt nicht zu einem Film.');
    return p;
  }

  /**
   * Schritte von einer Formatversion zur nächsten: MIGRATIONEN[n] macht aus Version n die Version n + 1.
   * Heute gibt es nur Version 1. Kommt später ein Feld dazu, steht der Schritt hier, und ältere Projekte bleiben lesbar.
   */
  const MIGRATIONEN = Object.freeze({});

  /**
   * Liest ein Projekt (Objekt oder JSON-Text) jeder bisherigen Formatversion und liefert es in der aktuellen.
   * Das übergebene Objekt bleibt unverändert.
   */
  function lies(x) {
    let p = x;
    if (typeof x === 'string') { try { p = JSON.parse(x); } catch { fehler('Die Projektdatei ist beschädigt.'); } }
    if (!objekt(p) || p.format !== FORMAT) fehler('Das ist kein Kodini-Projekt.');
    if (!Number.isInteger(p.version) || p.version < 1) fehler('Die Projektversion ist ungültig.');
    if (p.version > VERSION) fehler('Dieses Projekt stammt aus einer neueren Version des Studios (Format ' + p.version + '). Bitte das Studio aktualisieren.');
    p = kopie(p);
    while (p.version < VERSION) {
      const schritt = MIGRATIONEN[p.version];
      if (typeof schritt !== 'function') fehler('Für Format ' + p.version + ' fehlt der Umwandlungsschritt.');
      p = schritt(p);
    }
    return pruefe(p);
  }

  /** Die Daten des Bereichs, unverändert wie vor dem Umwandeln (Szene: { scene, seq }, Video: { eintrag, schnitt }, Film: der Film). */
  const inhalt = (p) => kopie(pruefe(p).inhalt);

  /** Kurzfassung für Listen: ohne den Inhalt, mit Zählung der Spuren je Art. */
  function uebersicht(p) {
    pruefe(p);
    const zahlJe = {};
    for (const s of p.spuren) zahlJe[s.art] = (zahlJe[s.art] || 0) + 1;
    return { art: p.art, id: p.id, name: p.name, dauer: p.dauer, geaendert: p.geaendert, spuren: zahlJe, marken: p.marken.length, ausgabe: p.ausgabe };
  }

  /** «3 Texte, 2 Bilder, Ton» für die Anzeige. */
  function spurenText(zahlJe) {
    const MEHR = { video: 'Videos', bild: 'Bilder', text: 'Texte', partikel: 'Partikel', drei: '3D-Ebenen', ton: 'Tonspuren', szene: 'Szenen' };
    const EINS = { video: 'Video', bild: 'Bild', text: 'Text', partikel: 'Partikel', drei: '3D-Ebene', ton: 'Tonspur', szene: 'Szene' };
    return Object.keys(SPUREN).filter((k) => zahlJe && zahlJe[k] > 0).map((k) => zahlJe[k] + ' ' + (zahlJe[k] === 1 ? EINS[k] : MEHR[k])).join(', ');
  }

  return { FORMAT, VERSION, ARTEN, SPUREN, GRENZEN, MIGRATIONEN, ProjektFehler, ausSzene, ausVideo, ausFilm, pruefe, lies, inhalt, uebersicht, spurenText };
});
