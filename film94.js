/**
 * Kodini Animation Studio · Etappe 9.4 · Film aus mehreren Szenen
 *
 * Gemeinsame Rechenregeln für Server (film94.cjs), Oberfläche (szene.html) und Tests.
 * Reine Funktionen ohne Browser, ohne Dateizugriff und ohne KI: Ein Film ist eine lokale
 * Funktion und arbeitet vollständig ohne Internet.
 *
 * Ein Film reiht fertige Videos aneinander. Meist sind es Szenen aus „Meine Szenen“, die
 * das Studio als MP4 exportiert hat. Jede Szene bleibt höchstens 60 s lang, der Film wird
 * länger, weil der Server die Teile mit FFmpeg zu einem MP4 verbindet.
 *
 * Film (Datei StudioDaten/Filme/<id>.json):
 *   { format: 1, id, name, erstellt, geaendert, teile: [Teil], ausgabe: null | { datei, zeit, dauer, abdruck } }
 * Teil:
 *   id         ganze Zahl ab 1, eindeutig im Film
 *   szene      Kennung der Szene in „Meine Szenen“ oder null für ein Video aus dem Ordner Videos
 *   name       Anzeigename, bis 80 Zeichen
 *   video      Dateiname des MP4 im Ordner Videos, leer solange die Szene nicht exportiert ist
 *   stand      Stand der Szene beim Export (rev aus „Meine Szenen“). Weicht er ab, ist das MP4 veraltet.
 *   dauer      Sekunden
 *   uebergang  Übergang zum nächsten Teil, eine der Arten aus UEBERGAENGE. Beim letzten Teil ohne Wirkung.
 *   blende     Dauer des Übergangs in Sekunden, 0.2 bis 2
 *
 * Alle ändernden Funktionen arbeiten auf dem übergebenen Film. Sie prüfen zuerst und
 * werfen FilmFehler, bevor sie etwas ändern.
 */
(function (wurzel, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik();
  else wurzel.Film94 = fabrik();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class FilmFehler extends Error {}
  const fehler = (text) => { throw new FilmFehler(text); };

  const GRENZEN = Object.freeze({
    teile: 24, // Teile je Film
    name: 80, // Zeichen für Namen von Film und Teil
    teilDauer: 600, // längstes einzelnes Video in Sekunden (Szenen haben höchstens 60)
    dauer: 1800, // längster Film in Sekunden
    blendeMin: 0.2,
    blendeMax: 2,
    blende: 0.6, // Vorgabe
    filme: 200, // Filme im Ordner
    bytes: 65536, // grösste Filmdatei
  });

  /** Übergänge zwischen zwei Teilen: Anzeigename. */
  const UEBERGAENGE = Object.freeze({ none: 'Harter Schnitt', fade: 'Überblenden', schwarz: 'Über Schwarz', wischen: 'Wischen', schieben: 'Schieben' });
  /** Name des Übergangs im FFmpeg-Filter xfade. */
  const XFADE = Object.freeze({ fade: 'fade', schwarz: 'fadeblack', wischen: 'wipeleft', schieben: 'slideleft' });
  const BILDRATEN = Object.freeze([24, 25, 30, 60]);

  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const VIDEO = /^[^\\/:*?"<>|\u0000-\u001f]{1,200}\.(mp4|m4v|mov|webm)$/i;
  const objekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const zahl = (x) => typeof x === 'number' && Number.isFinite(x);
  const rund = (x, n = 3) => Math.round(x * 10 ** n) / 10 ** n;
  const text = (x, max) => typeof x === 'string' && x.trim().length >= 1 && x.length <= max;

  function pruefeTeil(t) {
    if (!objekt(t) || !Number.isSafeInteger(t.id) || t.id < 1) fehler('Teil ungültig.');
    if (t.szene !== null && !(typeof t.szene === 'string' && UUID.test(t.szene))) fehler('Teil ungültig: Szene.');
    if (!text(t.name, GRENZEN.name)) fehler('Teil ungültig: Name.');
    if (typeof t.video !== 'string' || (t.video !== '' && !VIDEO.test(t.video))) fehler('Teil ungültig: Video.');
    if (t.szene === null && !t.video) fehler('Teil ungültig: Video fehlt.');
    if (typeof t.stand !== 'string' || t.stand.length > 64) fehler('Teil ungültig: Stand.');
    if (!zahl(t.dauer) || t.dauer <= 0 || t.dauer > GRENZEN.teilDauer) fehler('Teil ungültig: Dauer.');
    if (!Object.hasOwn(UEBERGAENGE, t.uebergang)) fehler('Diesen Übergang gibt es nicht.');
    if (!zahl(t.blende) || t.blende < GRENZEN.blendeMin || t.blende > GRENZEN.blendeMax) fehler('Die Dauer des Übergangs liegt zwischen ' + GRENZEN.blendeMin + ' und ' + GRENZEN.blendeMax + ' s.');
    return { id: t.id, szene: t.szene, name: t.name.trim(), video: t.video, stand: t.stand, dauer: rund(t.dauer), uebergang: t.uebergang, blende: rund(t.blende, 2) };
  }

  /**
   * Prüft einen Film und gibt eine bereinigte Kopie zurück. Unbekannte Felder fallen weg.
   * @throws {FilmFehler}
   */
  function pruefe(film) {
    if (!objekt(film) || film.format !== 1) fehler('Filmdatei ungültig.');
    if (typeof film.id !== 'string' || !UUID.test(film.id)) fehler('Filmdatei ungültig: Kennung.');
    if (!text(film.name, GRENZEN.name)) fehler('Bitte einen Namen mit 1 bis ' + GRENZEN.name + ' Zeichen eingeben.');
    if (!Array.isArray(film.teile) || film.teile.length > GRENZEN.teile) fehler('Ein Film hat höchstens ' + GRENZEN.teile + ' Teile.');
    const teile = film.teile.map(pruefeTeil);
    if (new Set(teile.map((t) => t.id)).size !== teile.length) fehler('Filmdatei ungültig: Teile doppelt.');
    let ausgabe = null;
    if (film.ausgabe != null) {
      const a = film.ausgabe;
      if (!objekt(a) || typeof a.datei !== 'string' || !VIDEO.test(a.datei) || !zahl(a.zeit) || !zahl(a.dauer) || typeof a.abdruck !== 'string' || a.abdruck.length > 4000) fehler('Filmdatei ungültig: Ausgabe.');
      ausgabe = { datei: a.datei, zeit: a.zeit, dauer: a.dauer, abdruck: a.abdruck };
    }
    const zeit = (x) => (zahl(x) && x >= 0 ? x : 0);
    const neu = { format: 1, id: film.id, name: film.name.trim(), erstellt: zeit(film.erstellt), geaendert: zeit(film.geaendert), teile, ausgabe };
    if (dauer(neu) > GRENZEN.dauer) fehler('Ein Film ist höchstens ' + GRENZEN.dauer / 60 + ' Minuten lang.');
    return neu;
  }

  /** Neuer leerer Film. */
  function neu(id, name, jetzt = 0) {
    return pruefe({ format: 1, id, name, erstellt: jetzt, geaendert: jetzt, teile: [], ausgabe: null });
  }

  const naechste = (film) => film.teile.reduce((m, t) => Math.max(m, t.id), 0) + 1;
  const finde = (film, id) => film.teile.find((t) => t.id === id) || fehler('Diesen Teil gibt es nicht mehr.');

  /**
   * Hängt einen Teil an. Angaben: { szene, name, dauer } für eine Szene oder { video, name, dauer } für ein Video.
   * @returns {object} der neue Teil
   */
  function hinzu(film, angaben, pos = film.teile.length) {
    if (film.teile.length >= GRENZEN.teile) fehler('Ein Film hat höchstens ' + GRENZEN.teile + ' Teile.');
    const t = pruefeTeil({ id: naechste(film), szene: angaben.szene ?? null, name: String(angaben.name ?? '').slice(0, GRENZEN.name), video: angaben.video ?? '', stand: angaben.stand ?? '', dauer: angaben.dauer, uebergang: angaben.uebergang ?? 'fade', blende: angaben.blende ?? GRENZEN.blende });
    const probe = { ...film, teile: [...film.teile, t] };
    if (dauer(probe) > GRENZEN.dauer) fehler('Ein Film ist höchstens ' + GRENZEN.dauer / 60 + ' Minuten lang.');
    film.teile.splice(Math.max(0, Math.min(film.teile.length, pos)), 0, t);
    return t;
  }

  function entfernen(film, id) {
    const t = finde(film, id);
    film.teile.splice(film.teile.indexOf(t), 1);
    return t;
  }

  /** Verschiebt einen Teil um schritt Plätze (−1 = früher, 1 = später). */
  function verschieben(film, id, schritt) {
    const t = finde(film, id), i = film.teile.indexOf(t), j = i + schritt;
    if (j < 0 || j >= film.teile.length) fehler(schritt < 0 ? 'Der Teil steht schon am Anfang.' : 'Der Teil steht schon am Ende.');
    film.teile.splice(i, 1);
    film.teile.splice(j, 0, t);
    return t;
  }

  /** Setzt name, uebergang oder blende eines Teils. */
  function setzen(film, id, feld, wert) {
    const t = finde(film, id);
    if (!['name', 'uebergang', 'blende'].includes(feld)) fehler('Dieses Feld lässt sich nicht setzen.');
    const neuT = pruefeTeil({ ...t, [feld]: feld === 'blende' ? Number(wert) : wert });
    Object.assign(t, neuT);
    return t;
  }

  /**
   * Wirksame Dauer des Übergangs nach jedem Teil. Der letzte Teil und harte Schnitte haben 0.
   * Eine Blende ist höchstens halb so lang wie der kürzere der beiden Teile, damit sich zwei Blenden nie treffen.
   */
  function blenden(film) {
    return film.teile.map((t, i) => {
      const n = film.teile[i + 1];
      if (!n || t.uebergang === 'none') return 0;
      return rund(Math.max(0, Math.min(t.blende, t.dauer / 2, n.dauer / 2)), 3);
    });
  }

  /** Länge des fertigen Films in Sekunden. Blenden überlappen zwei Teile und verkürzen den Film. */
  function dauer(film) {
    const b = blenden(film);
    return rund(film.teile.reduce((s, t, i) => s + t.dauer - b[i], 0));
  }

  /** Beginn jedes Teils im fertigen Film. */
  function zeiten(film) {
    const b = blenden(film);
    let t = 0;
    return film.teile.map((x, i) => { const start = t; t = rund(t + x.dauer - b[i]); return start; });
  }

  /**
   * Zustand eines Teils.
   * @param {object} teil
   * @param {Array<{id:string, rev:string}>} katalog Einträge aus „Meine Szenen“
   * @param {Array<string>} videos Dateinamen im Ordner Videos
   * @returns {'bereit'|'export'|'fehlt'} bereit = MP4 liegt vor und passt; export = Szene muss (neu) exportiert werden; fehlt = weder Szene noch Video vorhanden
   */
  function zustand(teil, katalog, videos) {
    const da = !!teil.video && videos.includes(teil.video);
    if (teil.szene === null) return da ? 'bereit' : 'fehlt';
    const eintrag = katalog.find((k) => k.id === teil.szene);
    if (!eintrag) return da ? 'bereit' : 'fehlt';
    return da && teil.stand === eintrag.rev ? 'bereit' : 'export';
  }

  /** Abdruck der Zusammenstellung. Weicht er vom Abdruck der Ausgabe ab, ist der fertige Film veraltet. */
  function abdruck(film, bildrate = 30) {
    return bildrate + '|' + film.teile.map((t) => [t.video, t.stand, t.uebergang, t.uebergang === 'none' ? 0 : t.blende].join(':')).join('|');
  }

  /** Dauer als Text: 8 s, 1:32 min. */
  function dauerText(s) {
    const r = Math.round(s);
    return r < 60 ? rund(s, 1) + ' s' : Math.floor(r / 60) + ':' + String(r % 60).padStart(2, '0') + ' min';
  }

  /**
   * Baut den FFmpeg-Aufruf, der die Teile zu einem MP4 verbindet.
   * Alle Teile werden auf Grösse und Bildrate des Films gebracht. Teile ohne Ton bekommen Stille.
   * @param {object} film geprüfter Film
   * @param {Array<{datei:string, dauer:number, ton:boolean}>} quellen je Teil: Pfad, gemessene Dauer, Tonspur vorhanden
   * @param {{breite:number, hoehe:number, bildrate:number, ziel:string}} o
   * @returns {{args:string[], dauer:number, ton:boolean}} Argumente für ffmpeg (ohne allgemeine Schalter) und Länge des Films
   * @throws {FilmFehler}
   */
  function ffmpeg(film, quellen, o) {
    const n = film.teile.length;
    if (!n) fehler('Der Film hat noch keine Teile.');
    if (!Array.isArray(quellen) || quellen.length !== n || quellen.some((q) => !objekt(q) || typeof q.datei !== 'string' || !zahl(q.dauer) || q.dauer <= 0)) fehler('Die Videos des Films sind nicht lesbar.');
    if (![o.breite, o.hoehe].every((x) => Number.isInteger(x) && x >= 16 && x <= 3840 && x % 2 === 0) || !BILDRATEN.includes(o.bildrate)) fehler('Bildgrösse oder Bildrate ungültig.');
    // Gerechnet wird mit den gemessenen Längen der Videos, nicht mit den Angaben im Film.
    const echt = { ...film, teile: film.teile.map((t, i) => ({ ...t, dauer: rund(quellen[i].dauer) })) };
    const b = blenden(echt), ton = quellen.some((q) => q.ton), W = o.breite, H = o.hoehe, F = o.bildrate;
    const args = [], f = [];
    quellen.forEach((q) => args.push('-i', q.datei));
    echt.teile.forEach((t, i) => {
      f.push('[' + i + ':v:0]scale=' + W + ':' + H + ':force_original_aspect_ratio=decrease,pad=' + W + ':' + H + ':(ow-iw)/2:(oh-ih)/2,setsar=1,fps=' + F + ',format=yuv420p,trim=duration=' + t.dauer + ',setpts=PTS-STARTPTS,settb=AVTB[v' + i + ']');
      if (!ton) return;
      f.push((quellen[i].ton ? '[' + i + ':a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad' : 'anullsrc=channel_layout=stereo:sample_rate=48000,aformat=sample_fmts=fltp') + ',atrim=duration=' + t.dauer + ',asetpts=N/SR/TB[a' + i + ']');
    });
    let v = 'v0', a = 'a0', zeit = echt.teile[0].dauer;
    for (let i = 1; i < n; i++) {
      const d = b[i - 1], art = echt.teile[i - 1].uebergang, vn = 'vv' + i, an = 'aa' + i;
      if (d > 0) {
        f.push('[' + v + '][v' + i + ']xfade=transition=' + XFADE[art] + ':duration=' + d + ':offset=' + rund(zeit - d) + '[' + vn + ']');
        if (ton) f.push('[' + a + '][a' + i + ']acrossfade=d=' + d + ':c1=tri:c2=tri[' + an + ']');
      } else {
        f.push('[' + v + '][v' + i + ']concat=n=2:v=1:a=0,fps=' + F + ',settb=AVTB[' + vn + ']');
        if (ton) f.push('[' + a + '][a' + i + ']concat=n=2:v=0:a=1[' + an + ']');
      }
      v = vn; a = an; zeit = rund(zeit + echt.teile[i].dauer - d);
    }
    args.push('-filter_complex', f.join(';'), '-map', '[' + v + ']');
    if (ton) args.push('-map', '[' + a + ']', '-c:a', 'aac', '-b:a', '192k'); else args.push('-an');
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', String(F), '-t', String(zeit), '-movflags', '+faststart', '-f', 'mp4', o.ziel);
    return { args, dauer: zeit, ton };
  }

  return { GRENZEN, UEBERGAENGE, XFADE, BILDRATEN, FilmFehler, pruefe, neu, hinzu, entfernen, verschieben, setzen, blenden, dauer, zeiten, zustand, abdruck, dauerText, ffmpeg };
});
