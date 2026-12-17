# Kodini Animation Studio

Lokales Studio für Videoschnitt mit Ton, eigene Szenen mit Keyframes und Animationen aus Vorlagen. Läuft auf dem eigenen PC unter `http://127.0.0.1:17480` und ist von aussen nicht erreichbar.

Stand: **Etappe 9.1** (KI-Regisseur im Szeneneditor: einklappbares Bedienfeld mit den Stufen Assistent und Co-Regisseur, Ideen, Storyboard, Text-, Kamera- und Übergangsassistent für das Drehbuch. Drehbuch im Szeneneditor: Abschnitte mit Zeit, Text, Kamera und Übergang als lokale Funktion ohne Internet. KI-Assistent im Szeneneditor, seit 9.1 im Bedienfeld „KI-Regisseur“: Gespräch, Vorschlag, Vorschau, Übernehmen und Verwerfen, seit 8.3 auch ganze Szenen aus einer Beschreibung. Musikspur im Szeneneditor: Musik laden, Wellenform in der Zeitleiste, Vorschau mit Ton, MP4 mit Musik, Takterkennung, Marker und Einrasten am Rhythmus. Dazu der Audio Visualizer aus 7.0 bis 7.3 mit 14 Arten, Formaten und 4K).

## Voraussetzungen

| Was | Wofür |
| --- | --- |
| Node.js ab Version 20 | Studio-Server, KI-Funktionen, Tests |
| FFmpeg und FFprobe im PATH (mit libx264) | Vorschaubilder, Analyse, Tonimport, MP4-Export |
| Nachbarordner `..\Remotion` mit `node_modules` | „Animation erstellen“ und Live-Vorschau |
| Chrome oder Edge | Oberfläche |

Das Studio selbst braucht keine npm-Pakete. `npm install` ist nicht nötig.

## Ordner

```
C:\AnimationStudio\
├─ KodiniStudio\        ← dieses Repo
│  ├─ server.cjs        Einstieg, Routen, Videoauslieferung
│  ├─ medien.cjs        Projektliste, Analyse, Systemcheck
│  ├─ schnitt.cjs       Schnitt, Tonspuren, MP4-Export
│  ├─ animation.cjs     Rendern der Vorlagen mit Remotion
│  ├─ live.cjs          Live-Vorschau der Vorlagen
│  ├─ export54.cjs      MP4 aus Szeneneditor und Audio Visualizer
│  ├─ ki.cjs            KI-Grundgerüst (Claude API)
│  ├─ studio.html       Oberfläche Videobearbeitung
│  ├─ szene.html        Oberfläche Szeneneditor
│  ├─ effekte6.js       Rechenmodul für Effekte und Vorlagen (6.1)
│  ├─ versionen62.js    Regeln für Versionen und Sicherungen (6.2)
│  ├─ sicherung62.cjs   Sicherungsdateien in StudioDaten (6.2)
│  ├─ visualizer.html   Oberfläche Audio Visualizer (7.0)
│  ├─ audio7.js         Rechenmodul für die Musikanalyse (7.0)
│  ├─ reaktion71.js     Regeln Frequenzbereich → Eigenschaft (7.1)
│  ├─ arten71.js        Zeichenfunktionen der Visualisierungen (7.1)
│  ├─ gpu72.js          WebGL2-Fläche und Eingaben je Bild (7.2)
│  ├─ shader72.js       Shader der sieben GPU-Arten (7.2)
│  ├─ film94.js         Regeln für Filme aus mehreren Szenen (9.4)
│  ├─ film94.cjs        Filmdateien und Verbinden mit FFmpeg (9.4)
│  ├─ marke100.js       Regeln: Website auslesen, Farben, Schriften (10.0)
│  ├─ web100.cjs        Website abrufen, Ablage in StudioDaten/Web (10.0)
│  ├─ drei110.js        Regeln der 3D-Ebene (11.0 bis 11.2)
│  ├─ drei110-seite.js  Zeichner der 3D-Ebene mit Three.js (11.0)
│  ├─ schrift110.js     TrueType-Leser für 3D-Text (11.2)
│  ├─ modell110.cjs     Ablage für Modelle, SVG-Logos und Schriften (11.2)
│  ├─ drei110.cjs       Three.js aus der Remotion-Installation ausliefern (11.0)
│  ├─ projekt131.js     Projektdatei .kodini: prüfen, schreiben, lesen (13.1)
│  ├─ protokoll130.cjs  Fehlerprotokoll: sammeln, Datei, Routen (13.0)
│  ├─ protokoll130.js   Fehler der Seiten an den Server melden (13.0)
│  ├─ ressourcen132.cjs Ordner Ressourcen ausliefern (13.2)
│  ├─ Ressourcen\       Gestaltung (CSS), Schrift, Logo, Vorschaubilder (13.2)
│  ├─ skripte133.cjs    Ordner Skripte ausliefern (13.3)
│  ├─ auftraege134.cjs  Register aller Renderaufträge (13.4)
│  ├─ blender140.js     Regeln: Anweisungen von Claude für Blender (14.0)
│  ├─ projekt135.js     Gemeinsame Datenstruktur für Szene, Videoprojekt, Film (13.5)
│  ├─ projekt135.cjs    Projektübersicht für das Studio, nur lesend (13.5)
│  ├─ Skripte\          Code der Bedienoberflächen nach Funktionsbereichen (13.3)
│  ├─ Beispiele\        gold.mp4, orbit.mp4 (im Repo)
│  ├─ Vorlagen\         Remotion-Vorlagen
│  ├─ test\             Tests
│  ├─ Videos\           eigene Clips        (nicht im Repo)
│  ├─ StudioDaten\      Projekte, Tonspuren, Sicherungen (nicht im Repo)
│  └─ .env              API-Schlüssel       (nicht im Repo)
├─ Remotion\            eigenes Projekt, nicht Teil dieses Repos
└─ Exports\             fertige MP4 aus dem Schnitt
```

## Starten

`Start.cmd` doppelklicken, oder in PowerShell:

```powershell
cd C:\AnimationStudio\KodiniStudio
npm start
```

## KI-Funktionen einrichten

1. `.env.beispiel` kopieren und die Kopie `.env` nennen.
2. Den API-Schlüssel hinter `ANTHROPIC_API_KEY=` eintragen und speichern.
3. `http://127.0.0.1:17480/ki/status` öffnen. Erwartet: `"bereit":true`.

Der Schlüssel bleibt auf dem PC und wird nie an den Browser gesendet. Ein Neustart ist nach dem Eintragen nicht nötig.

Test einer Textanfrage in der Browser-Konsole (F12) auf der Studio-Seite:

```js
fetch('/ki/text', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Studio': '6' },
  body: JSON.stringify({ prompt: 'Schlage drei kurze Titel für ein Zahnrad-Intro vor.' }),
}).then((r) => r.json()).then(console.log);
```

| Route | Inhalt | Antwort |
| --- | --- | --- |
| `GET /ki/status` | – | `{ bereit, modell, apiVersion }` |
| `POST /ki/text` | `{ prompt, system?, maxTokens? }` | `{ text, modell, stopp, tokens: { ein, aus } }` oder `{ error }` |

Grenzen: Text bis 20 000 Zeichen, Vorgabe (`system`) bis 8 000 Zeichen, Antwort bis 4 096 Tokens, eine Anfrage gleichzeitig, Wartezeit 60 Sekunden. Jede Anfrage verbraucht Guthaben im Claude-Konto.

`/ki/text` wird seit 8.2 vom Knopf „Verbindung testen“ benutzt und bleibt unverändert.

## KI-Assistent im Szeneneditor (8.2 und 8.3)

Claude schreibt nie direkt in die Szene. Es bekommt eine knappe Beschreibung der Szene und liefert über die strukturierte Ausgabe der API eine Änderungsliste. Das Studio prüft jeden Eintrag mit den vorhandenen Regeln, wendet die Liste auf eine Kopie an, zeigt sie als Vorschau und übernimmt sie erst auf „Übernehmen“ als einen Rückgängig-Schritt.

| Datei | Aufgabe |
| --- | --- |
| `ki82.js` | Gemeinsame Regeln ohne Browser: Szene beschreiben (`beschreibe`), Vorgabetext und Schema (`systemText`, `SCHEMA`), Anfrage prüfen, Antwort lesen (`leseAntwort`), Änderungsliste prüfen und auf eine Kopie anwenden (`wendeAn`), Kostenschätzung. Läuft in Node und in der Seite (`window.KI82`). |
| `ki.cjs` | Neue Routen `POST /ki/szene` und `/ki/verlauf/<Szenen-ID>`. Die Anmeldung an der API ist unverändert. |
| `szene.html` | Reiter „KI-Assistent“, Vorschlag, Vorschau mit Bearbeitungssperre, Übernehmen und Verwerfen. |
| `effekte6.js` | Gibt zusätzlich `feldGueltig` und `FX_FELDER` heraus, damit der Assistent dieselben Grenzen verwendet wie der Editor. |

| Route | Inhalt | Antwort |
| --- | --- | --- |
| `POST /ki/szene` | `{ art, anweisung, szene, verlauf, ebene, bild?, modus? }` mit `art` = `frei`, `analyse`, `ebene`, `animation` oder `erstellen` (8.3, `modus` = `ergaenzen` oder `ersetzen`) | `{ text, aenderungen, modell, stopp, tokens: { ein, aus } }` oder `{ error }` |
| `GET /ki/verlauf/<ID>` | – | `{ eintraege }` |
| `PUT /ki/verlauf/<ID>` | `{ eintraege }` | `{ gespeichert }` |
| `DELETE /ki/verlauf/<ID>` | – | `{ eintraege: [] }` |

Eine Änderung hat die Form `{ art, ebene, felder: [{ name, wert }], schluessel: [{ t, x, y, s, r, a, e }], vorlage }`. `art` ist `aendern` (Lage, Drehung, Deckkraft, Beginn, Ende, Text, Grösse, Farbe, Breite), `effekt` (Felder aus `effekte6.js`), `schluessel` (ersetzt die Keyframes, Zeiten in Sekunden) oder `vorlage`. Schlägt ein Eintrag fehl, gilt der ganze Vorschlag als abgelehnt.

Grenzen für `/ki/szene`: Anweisung bis 4 000 Zeichen, die letzten 12 Einträge des Verlaufs, Antwort bis 8 000 Tokens, Wartezeit 2 Minuten, Anfrage bis 1 MB (mit Vorschaubild). Bei `stopp` = `max_tokens` oder `refusal` bleibt die Änderungsliste leer. Bricht die Oberfläche ab, endet auch die Anfrage an die API. Der Gesprächsverlauf liegt als `StudioDaten/KI/<Szenen-ID>.json`.

Seit 8.3 kommen sieben Arten dazu: `text_neu`, `bild_neu`, `partikel_neu` (legen eine Ebene an, `ebene` ist eine neue freie Nummer, auf die sich spätere Einträge derselben Liste beziehen), `entfernen`, `reihenfolge`, `szene` (Dauer und Hintergrund, `ebene` = 0) und `kamera` (Kamerapunkte in `schluessel`, `s` = Zoom, `ebene` = 0). Bilder werden über ihren Dateinamen gewählt und müssen im Editor geladen sein. Claude erzeugt keine Bilder. Die Aufgabe `erstellen` bekommt eine Antwort bis 16 000 Tokens und 3 Minuten Wartezeit. Bei `modus` = `ersetzen` rechnet das Studio auf einer geleerten Kopie (`KI82.leere`: keine Ebenen, keine Kamerafahrt, Format und Musik bleiben). Höchstens 80 Änderungen je Vorschlag und 200 Ebenen je Szene.

## 3D-Ebene im Szeneneditor (11.0)

Der Szeneneditor kennt die Ebenenart «3D-Ebene»: Grundkörper (Würfel, Kugel, Zylinder, Kegel, Ring, Fläche), ein Richtungslicht und eine Filmkamera, gezeichnet mit Three.js und wie jede Ebene mit 2D-Ebenen gemischt. Die Funktion ist lokal und braucht weder Internet noch KI.

- `drei110.js`: Regeln für Node und Seite (prüfen, Grenzen, Änderungen als geprüfte Kopien). Kennt Three.js nicht und wird mit `npm test` geprüft.
- `drei110-seite.js`: Zeichner (ES-Modul). Baut aus den Daten die Three.js-Szene, zeichnet das Filmbild und die Arbeitsansicht mit Griffen. Wird erst geladen, wenn eine 3D-Ebene vorhanden ist.
- `drei110.cjs`: liefert Three.js aus `../Remotion/node_modules/three` aus, nur eine feste Liste von Dateien. `GET /drei110/stand` meldet Version und Verfügbarkeit, `GET /drei110/three/<Datei>` die Dateien. Mindestversion 0.160.0. Der Ordner lässt sich über die Umgebungsvariable `KODINI_THREE` wählen.
- Die Daten liegen in der Ebene unter `d` (Objekte, Lichter, Kamera, Umgebung). `szene.html` bindet Three.js über eine Import Map ein.
- Grenzen: 2 3D-Ebenen je Szene, 60 Objekte je Ebene.

### Materialien (11.1)

Jedes Objekt trägt unter `material` neben `farbe` wahlweise `metall`, `rauheit`, `durchlass`, `brechung`, `leuchten`, `leuchtfarbe`, `deckkraft` und `vorgabe`. Fehlende Felder gelten als Vorgabewert (`Drei110.MATERIAL`), Szenen aus 11.0 bleiben gültig und sehen gleich aus.

- `Drei110.VORGABEN`: Gold, Chrom, Metall gebürstet, Glas, Kunststoff matt und glänzend, Leuchtend. `vorgabe(d, id, name)` setzt die Werte, `setzeMaterial(d, id, feld, wert)` einen einzelnen Wert (löst die Vorgabe), `material(objekt)` liefert alle Werte ausgefüllt.
- `umgebung.spiegelung` (0–5) schaltet die Umgebung für Spiegelungen zu (`RoomEnvironment` aus Three.js, als weitere freigegebene Datei). Fehlt das Feld, gilt 0.
- Der Zeichner verwendet `MeshPhysicalMaterial`. Glas bricht nur Objekte derselben 3D-Ebene.

### Modelle, 3D-Text und SVG-Logos (11.2)

Drei weitere Objektarten tragen eine Datei: `modell` (`datei`, `quelle`), `text` (`text`, `schrift`, `quelle`, `tiefe`, `fase`) und `svg` (`datei`, `quelle`, `tiefe`, `fase`). `Drei110.hinzuDatei(d, art, {datei, quelle, text})` legt sie an, `dateien(d)` nennt alle gebrauchten Dateien, `wieDatei(d, id)` setzt `material.aus = 'datei'` (Modell behält sein Material, Logo seine Farben).

- `modell110.cjs`: Ablage nach Inhalt in `StudioDaten/Modelle` (`.glb`, `.gltf`, `.svg`) und `StudioDaten/Schriften` (`.ttf`). `POST /modell110/import` (Kopf `x-name`, nur vom Studio selbst), `GET /modell110/datei/<datei>`, `GET /modell110/schriften`, `POST /modell110/schrift` (`{id}`, übernimmt eine Schrift des Rechners), `GET /modell110/umriss/<schrift>?text=…`. Grenzen: Modell 100 MB, SVG 2 MB, Schrift 30 MB.
- Ein Modell darf nur eingebettete Daten enthalten. `pruefeGltf` weist Verweise auf Dateien und Adressen ab, ebenso unbekannte `extensionsRequired` und KTX2. Im Zeichner lässt ein `LoadingManager` nur `data:` und `blob:` zu. SVG läuft durch `Marke100.svgSauber`.
- `schrift110.js`: eigener TrueType-Leser (head, hhea, maxp, hmtx, cmap 4 und 12, loca, glyf mit zusammengesetzten Glyphen, name). `umriss(schrift, text)` liefert Konturen als `M`/`L`/`Q` mit Schrifthöhe 1. Er läuft im Server, die Seite lädt ihn nicht. Die Schriftordner des Rechners lassen sich mit `KODINI_SCHRIFTEN` ersetzen.
- `drei110-seite.js` lädt `GLTFLoader`, `DRACOLoader`, `SVGLoader`, `SkeletonUtils` und den Meshopt-Dekoder erst bei Bedarf. Formen liegen einmal im Vorrat, Objekte teilen sie. `zustand(d)` meldet, was lädt oder fehlt, `bereit(id, d)` wartet vor dem Export.

### Licht und Schatten (11.3)

`lichter[]` trägt vier Arten (`Drei110.LICHTARTEN`): `richtung` (`lage`, `ziel`, `schatten`), `punkt` (`lage`, `reichweite`, `schatten`), `spot` (`lage`, `ziel`, `winkel`, `rand`, `reichweite`, `schatten`) und `grund` (nur `farbe`, `staerke`). Alle Felder ausser `art`, `farbe`, `staerke` und `lage` sind optional; `Drei110.licht(l)` ergänzt die Vorgaben, deshalb bleiben Lichter aus 11.0 gültig und sehen gleich aus. `hinzuLicht(d, art)` → `{d, nr}`, `entferneLicht(d, nr)`, `setzeLicht(d, nr, feld, wert)`. Lage und Ziel dürfen nicht zusammenfallen. Höchstens `GRENZEN.schattenlichter` (2) Lichter tragen `schatten: true`; `pruefe` weist mehr ab.

- Ebene: optionales `schatten: {weich 0–10, staerke 0–1}` (`Drei110.schatten(d)`, `setzeSchatten`). Objekt: optionales `schatten` (`wirft`, `faengt`, `aus`; fehlt = beides, `Drei110.SCHATTEN`).
- Objektart `faenger` (Schattenfänger, `ARTEN.faenger.fest`): nicht in `GRUNDFORMEN`, Material nur `farbe` und `deckkraft`, kein Formwechsel, kein Feld `schatten`.
- `drei110-seite.js`: `renderer.shadowMap.enabled`, `beleuchte(w, d, werfer)` baut `DirectionalLight`, `PointLight`, `SpotLight` (Stärke × `NAH`, Abnahme 2) und `AmbientLight`. Das Schattenbild eines Richtungslichts wird auf die Kugel um alle werfenden Objekte eingestellt (`huelle`). Der Fänger ist eine Fläche mit `ShadowMaterial`; sein Rand (`w.nurSicht`) ist nur in der Arbeitsansicht sichtbar. `sichtNeu(d, wahl, modus, licht)` hängt den Griff an eine Lichtmarke (`{nr, teil: 'lage'|'ziel'}`), `sichtAn` nimmt dazu `waehleLicht` und `aendereLicht`.
- `szene.html`: `wahlLicht110`, `griffLicht110`, `sichtNeu110`, `waehleLicht110`, `aendereLicht110`; Felder `#dLichtNeu110`, `#dLichter110`, `#dLicht110`, `#dLichtFarbe110`, `input[data-d=l_lage|l_ziel]`, `#dWinkel110`, `#dRand110`, `#dReich110`, `#dLichtSchatten110`, `#dLichtWeg110`, `#dWeich110`, `#dSchStaerke110`, `#dSchatten110`.

### Was der KI-Regisseur sieht (11.4.4)

`Ki82.beschreibe` gibt je 3D-Ebene `inhalt` mit (bis 30 Objekte: Art, Name, Text, Farbe, Material, bewegt, Buchstaben), je Bild `aufBuehne` (Bildebene oder Hintergrundbild) und bei einer Szene ohne Ebenen `leer: true`. `bestand` nimmt 3D-Texte in `texte` auf. `systemText` und `systemRegie` nennen die Szene der Nachricht als massgeblich vor dem Gespräch. Anzeige im Bedienfeld: `#kiBlick1144`.

### Buchstaben-Animation für 3D-Text (11.4.2)

Optionales Feld `buchstaben` am 3D-Text: `{ effekt, folge, beginn, versatz, dauer, hoehe, tempo }`, dünn besetzt (Vorgaben in `Drei110.BUCHSTABEN_VORGABE`). `buchstabenBei(o, t, anzahl)` liefert je Zeichen `{a, dx, dy, dz, s, rx, ry, rz}` in Schrifthöhen und Bogenmass, `buchstabenDauer(o)`, `setzeBuchstaben(d, id, feld, wert)`. `Schrift110.umriss` meldet zusätzlich `zeichen` (`[Nummer, erster Pfad, Zahl der Pfade]`) und `anzahl`. Der Zeichner baut bei aktivem Effekt ein Netz je Buchstabe (Vorrat-Schlüssel `b|…`), sonst wie bisher eines. `zeichne(id, d, zeit, ruhe)`: `ruhe` zeigt den fertigen Text, solange der Editor still steht. Seit 11.4.3 auch das Verschwinden: Felder `ab` (`Drei110.ABGAENGE`), `abFolge`, `abVersatz`, `abDauer`; `buchstabenBei(o, t, anzahl, laenge)` braucht dafür die Dauer der Ebene, das Verschwinden endet mit ihr (`abgangDauer(o)`). Bedienfelder: `buchst110(w, titel)` und `bindeBuchst110(wurzel, o)` in `szene.html`, in den Eigenschaften des Textes und im Reiter Animation (`#fxBuch110`).

### Lichtstimmung (11.4.1)

Die Umgebung (`umgebung.staerke`, `umgebung.spiegelung`) beleuchtet auch matte Flächen. Bei Spiegelung 1 fallen Lichter kaum auf, reines Metall zeigt sie nur als Glanzpunkt. `Drei110.STIMMUNGEN` (hell, licht, dunkel), `stimmung(d)` und `setzeStimmung(d, name)` stellen beide Werte zusammen ein. Im Bedienfeld: `#dStimmung110`, Hinweise `#dZuHell110` und `#dMetallLicht110`. Das Datenformat ist unverändert.

### Keyframes und Kamerafahrten (11.4)

Objekte, Lichter und `kamera` tragen optional `keys: [{u, e, w}]`: `u` = Stelle zwischen Beginn (0) und Ende (1) der Ebene (wie `o.keys` der 2D-Ebenen), `e` = Kurve bis zum nächsten Keyframe (`Drei110.KURVEN`: `soft`, `linear`, `ein`, `aus`, `hold`), `w` = Werte (`Drei110.KEYFELDER`; je Feld zählen nur Keyframes, die es tragen). Ein Ziel heisst `{typ:'objekt', id}`, `{typ:'licht', nr}` oder `{typ:'kamera'}`.

- `stand(d, u)` liefert die Ebene für einen Augenblick als Daten ohne Keyframes (ohne Keyframes dasselbe Objekt). Zeichner, Bedienfeld und Arbeitsansicht arbeiten nur mit diesem Stand.
- `keySetzen`, `keyEntfernen` (der letzte hinterlässt seine Werte als Grundwerte), `keysLoeschen(d, z, u)`, `keyKurve`, `keyZeit`, `setzeBei(d, z, u, feld, wert)` (schreibt in den Keyframe an der Stelle, legt ihn bei Bedarf an; ohne Keyframes oder bei festen Feldern wie bisher `setze`/`setzeMaterial`/`setzeLicht`/`setzeKamera`), `keys`, `keyBei`, `zeiten(d)`, `animiert(d)`, `pfad(d, z, n)`. Grenze `GRENZEN.keys` (40).
- Kamera: `bahn` (`'gerade'`, fehlt = Bogen, Catmull-Rom durch die Punkte), `setzeBahn`, `bahn(d)`.
- Modell: optionale Felder `clip` (Nummer der Animation), `tempo` (0,1–5, fehlt = 1), `schleife` (`false`, fehlt = wiederholen) über `setze`.
- `drei110-seite.js`: `zeichne(id, stand, zeit)` und `sichtNeu(stand, wahl, modus, licht, zeit, wege)`; `zeit` = Sekunden seit Beginn der Ebene. `bewege` stellt einen `AnimationMixer` mit `setTime` auf den Augenblick, es läuft keine Uhr. `clips(o)` nennt Name und Dauer. Lichter werden nur neu gebaut, wenn sich Zahl, Art oder `schatten` ändern (`w.lichtSig`).
- `szene.html`: `zeit110` (Zeit des Bildes in `draw`), `u110`, `sek110`, `zeitVon110`, `auge110(o)` (Stand an der Zeitmarke), `refresh110()` (behält die Zeitmarke), `kf110(o)` füllt `.kf110[data-z=objekt|kamera|licht]`, `clip110(o)` füllt `#dClipBox110` (`#dClip110`, `#dTempo110`, `#dSchleife110`), `sync110()` aus `sync53()`, Marken `.dia.drei` in `timeline53()`.

## Blender-Arbeitsfläche (12.0 bis 12.3)

Der Knopf „Blender“ im Studio öffnet `/blender`, eine eigene Seite für vorhandene `.blend`-Dateien. Stand 12.0: Projekt öffnen (Ordnerdialog des Studios oder Pfad), Angaben der Datei lesen, Auflösung (Wie in der Datei, HD, Full HD, 4K), Start- und Endbild und Engine (Eevee, Cycles) einstellen, ein Einzelbild als Vorschau rendern und abbrechen. Seit 12.1 rendert sie den Bereich mit Fortschritt, Abbrechen, Fortsetzen und Import (siehe unten). Seit 12.2 gibt es die Warteschlange, seit 12.3 Ton, Speicherplatzprüfung und Aufräumen.

- `blender120.js`: Regeln ohne Blender (Einstellungen prüfen, Auflösungen, Blenders Ausgabe lesen), in Node getestet.
- `blender120.cjs`: sucht Blender (`KODINI_BLENDER`, `Program Files\Blender Foundation\Blender <Version>`, PATH, mindestens 4.2), startet es ohne Shell als `blender --background --disable-autoexec <Datei> --python blender120.py -- <Auftrag.json>`, immer nur ein Renderprozess (das Lesen einer Datei darf daneben laufen). Routen unter `/blender120/`, schreibende nur mit passender `Origin`.
- `blender120.py`: läuft in Blender, liefert Szenendaten und rendert das Vorschaubild. Die `.blend`-Datei wird nie gespeichert.
- Daten: `StudioDaten/Blender` (letztes Vorschaubild, zuletzt geöffnete Projekte).
- Tests ohne Blender: `testhilfe/attrappe-blender120.cjs` bildet Blenders Kommandozeile nach.

### Bereich rendern (12.1)

„Bereich rendern“ lässt Blender die Bilder von Start- bis Endbild als PNG-Folge nach `StudioDaten/Blender/Folgen/<Auftrag>` schreiben (vorhandene Bilder werden übersprungen, deshalb ist ein Auftrag nach Abbruch, Absturz oder Neustart fortsetzbar). Der Server liest Blenders Ausgabe mit (Bildzähler, Zeit je Bild, Restzeit aus den letzten zehn Bildern), reicht die fertige Folge über die Standardeingabe an FFmpeg und legt `Blender-<Projekt>-<Kennung>.mp4` in `Videos`. Routen: `render`, `fortsetzen`, `verwerfen`, `abbrechen`, `folge/<id>/<Bild>.png`; die Aufträge stehen in `StudioDaten/Blender/auftraege.json`. „Im Studio öffnen“ meldet den Dateinamen an `studio.html`, das den Clip in der Videothek zeigt.

### Warteschlange (12.2)

`blender120.cjs` führt eine Liste von Aufträgen (höchstens 40) mit den Zuständen `wartet`, `laeuft`, `fertig`, `abgebrochen`, `unterbrochen`, `fehler`. „In die Warteschlange“ legt einen Auftrag nur an (`render` mit `warten: true`), „Bereich rendern“ startet ihn sofort oder reiht ihn ein, wenn Blender arbeitet. „Warteschlange starten“ (`schlange` mit `an: true`) nimmt wartende und unterbrochene Aufträge in Listenreihenfolge, immer einen gleichzeitig. Ein Fehler lässt den nächsten starten, ein Abbruch von Hand hält die Schlange an. Weitere Routen: `verschieben` (`um` -1 oder 1), `aufraeumen` (fertige entfernen). `stand` liefert `auftraege`, `schlange` und für die grosse Anzeige `auftrag`. Nach einem Neustart wird ein laufender Auftrag `unterbrochen`, die Schlange steht still. Vor jedem Start prüft der Server, ob die `.blend`-Datei noch dieselbe ist. Je Datei merkt `zuletzt.json` die Einstellungen des letzten Auftrags.

### Ton, Speicherplatz, Aufräumen (12.3)

- Ton: `blender120.py` meldet je Szene `ton` (nicht stumme Tonspuren im Sequencer oder Lautsprecher mit Klang) und mischt im Lauf `folge` vor dem Rendern den Bereich mit `bpy.ops.sound.mixdown` als `ton.wav` in den Ordner der Einzelbilder. FFmpeg bekommt das WAV als zweite Eingabe (AAC 192 kbit/s, auf `Bilder / Bildrate` begrenzt). Scheitert das Mischen, entsteht das Video ohne Ton und der Auftrag trägt einen `hinweis`. Ton gibt es nur bei Bildschritt 1.
- Speicherplatz: `freierPlatz()` fragt die Laufwerke von `StudioDaten` und `Videos` ab (`fs.statfsSync`). Unter 500 MB (`MINDEST_FREI`) startet kein Auftrag, unter 250 MB hält der Server den laufenden Auftrag an (geprüft nach jedem fünften Bild); beides stoppt auch die Warteschlange. `platzBedarf()` schätzt Einzelbilder und Video, ab dem ersten fertigen Bild mit der gemessenen Grösse. `stand` liefert `frei`, `ffmpeg`, `belegt`, `ordner`; je Auftrag `bedarf`, `belegt`, `ton`, `hinweis`. Die Umgebungsvariable `KODINI_BLENDER_FREI` (Bytes) ersetzt den gemessenen Wert in Tests.
- Aufräumen: Route `bilderweg` löscht behaltene Einzelbilder fertiger Aufträge. Beim Laden der Aufträge entfernt `raeumeReste()` Bildordner ohne Auftrag (nur bei lesbarer Auftragsliste), `auftrag-<uuid>.json` und `<uuid>.part`, die älter als eine Stunde sind.

## Python-Szene mit Claude, geprüft (14.3)

Sicherheitsregeln des Projekts (17.12.2026): kein Internet, kein Netzwerk, keine Übertragung persönlicher Daten, keine Installation, keine Downloads, keine Änderung der Registrierung, kein Autostart, keine Systembefehle, Dateioperationen nur im Projektordner, kein Überschreiben bestehender Stände.

- `blender143.py` (reines Python, ohne bpy): `pruefe(quelle)` liest das Skript als Syntaxbaum und lässt nur durch, was auf der Erlaubnisliste steht (Module, `bpy.data`/`bpy.context`/`bpy.ops.<gruppe>.<name>(…)`, Knotenarten, keine Unterstrich-Attribute, gesperrte Attribute und Schlüsselwörter). `fuehre_aus(quelle, ausgabe)` führt mit eingeschränkten eingebauten Funktionen aus; `print` wird gesammelt.
- `blender143.js` (UMD): dieselben Listen für die Vorprüfung als Text (`vorpruefung`), `pruefe`, `leseAntwort`, `systemText`, `nachricht`, `pruefeAnfrage`, `inhalt`, `inhaltSatz`. Der Test «14.3 Listen» hält beide Dateien gleich.
- `blender120.py`: Art `skript` mit Zweck `vorschau` (Bild in halber Grösse, keine .blend-Datei) oder `speichern` (neue Datei am Ziel des Servers). Reihenfolge: prüfen, leere Szene, ausführen, nachprüfen (keine Datei geöffnet, keine Textblöcke, Kamera, Grenzen), dann rendern oder speichern.
- `blender120.cjs`: `skriptVorschau`, `skriptSpeichern` (nur für das Skript mit der letzten gelungenen Vorschau, Fingerabdruck SHA-256), Routen `POST /blender120/skriptvorschau` und `/skriptneu`, `/blender143.js`. Jeder Start von Blender trägt `--offline-mode`.
- `ki.cjs`: `POST /ki/blenderpython` → `{ text, name, skript, verstoesse, … }`; ausgeführt wird dort nichts.
- Seite: `#pyBox143`, `Skripte/blender-python.js`. Tests: `test/blender143.test.cjs`.

## Blick auf den Ort statt auf das bewegte Ziel (14.2.4)

`blick_fest(s)` in `blender120.py` ersetzt bei Kamera und Licht das Ziel des Blicks (Track-To «Kodini Ziel») durch ein nicht gerendertes Hilfsobjekt «Kodini Blick …» am Ort des Ziels in Bild 1, wenn der Ort des Ziels animiert ist. Aufruf in `baue` nach den Bewegungen und, für Dateien unter `StudioDaten/Blender/Szenen`, vor jeder Vorschau und jedem Bildbereich.

## Render-Einstellungen gebauter Szenen (14.2.3)

- `schnell(s)` in `blender120.py` trägt die Werte aus Kodinis Datei KodiniDock-1A-Gold: Rauschgrenze 0,018, `max_bounces` 3, `sample_clamp_indirect` 3, OpenImageDenoise auf der Grafikkarte mit Vorfilter `FAST`. Ab Werk entrauscht Blender auf dem Prozessor mit Vorfilter `ACCURATE`; das war der grösste einzelne Zeitanteil.
- `blender120.cjs`: `eigeneSzene(datei)` erkennt Dateien unter `StudioDaten/Blender/Szenen`; für sie geht `schnell: true` in den Auftrag, und das Skript ruft `schnell(s)` vor Vorschau und Bildbereich. Fremde Dateien behalten ihre Einstellungen.
- `SZENE_VORGABE.samples` ist 48; der Text für Claude rät von mehr als 64 ab.

## Renderzeit (14.2.2)

- `blender120.py`: `schnell(s)` setzt in neu gebauten Szenen Einstellungen für Animationen (Rauschgrenze 0,05, höchstens 4 Lichtsprünge, keine Kaustik, Entrauschen auf der Grafikkarte, `use_persistent_data`). `folge` setzt `use_persistent_data` für jeden Lauf.
- `blender120.cjs`: misst je Bild die Zeit ab dem ersten Sample (`rechnen`); `stand` liefert das Mittel der letzten zehn Bilder. Die Seite zeigt daneben die Vorbereitung als Rest von `jeBild`.

## Rechengerät für Cycles (14.2.1)

- `blender120.js`: `GERAETE` (`datei`, `gpu`, `cpu`), Einstellung `geraet` (fehlt sie, gilt `datei`), Szenenangabe `geraet` (`gpu`, `cpu` oder `null`), `rechnet(roh)` und `rechnetText(r)` für die Meldung des Skripts.
- `blender120.py`: `szene_info` liefert `geraet` (`scene.cycles.device`). `rechengeraet(s, wahl)` läuft vor Vorschau und Bildbereich, setzt das Gerät, aktiviert bei Bedarf über `aktiviere_gpu()` eine Grafikkarte in den Einstellungen von Cycles (nur für diesen Lauf, nie gespeichert) und meldet `{"rechnet": {geraet, art, ersatz}}`. `baue` setzt in neuen Szenen `cycles.device = "GPU"`.
- `blender120.cjs`: `geraet` geht in den Auftrag an Blender, in `auftraege.json` und in die gemerkten Einstellungen; `stand` liefert je Vorschau und Auftrag `rechnet`.

## Animation mit Claude in Blender (14.2)

Vier weitere Anweisungen setzen Keyframes: `bewegung` (Ort, auch für Licht und Kamera), `drehen` (Runden um eine Achse), `skalieren` und `zoom` (Brennweite, nur Kamera). Sie gelten für eine geöffnete Szene (Feld «Claude») und als `bewegungen` im Entwurf einer neuen Szene.

- `blender140.js`: Feldart `w` (Auswahl), gemeinsame Zeitfelder `von`, `bis` (Sekunden ab dem Startbild des Bereichs, ohne Angabe der ganze Bereich) und `verlauf` (`weich`, `linear`). `BEWEGT` nennt die vier Arten. `pruefe` verlangt `bis` nach `von`, bei `bewegung` mindestens einen Ort, bei `drehen` Runden ungleich 0, bei `skalieren` und `zoom` verschiedene Werte.
- `blender120.py`: `zeitraum(s, w, nahtlos)` rechnet Sekunden in Bilder um (bei `drehen` ohne `bis` endet die Runde ein Bild nach dem Bereich, damit eine Schleife nahtlos ist), `bewege(o, pfad, index, von, nach, a, b, verlauf)` setzt zwei Stützen und ihren Verlauf, `a_bewegung`, `a_drehen`, `a_skalieren`, `a_zoom` stehen in `AUSFUEHRER`. `kurvenlisten(o)` liest die Kurven je Slot (`channelbag`), weil sich ab Blender 4.4 ein Objekt und seine Daten eine Aktion teilen können und `action.fcurves` dann nur einen Slot zeigt. `wende_an(s, liste, nur)` lässt mit `nur` ausschliesslich die genannten Arten zu.
- `blender141.js` hängt jetzt von `blender140.js` ab (Reihenfolge der Skripte in `blender.html`). Geprüfte Form eines Entwurfs: `{name, szene, teile, bewegungen: [{art, objekt, werte}]}`; `objekt` ist der Name eines Bausteins. Entwürfe ohne `bewegungen` gelten weiter. `baue` ruft `wende_an(s, plan.get("bewegungen"), BEWEGT)` vor dem Speichern.
- Eine neue Bewegungsart braucht vier Stellen: `ANWEISUNGEN`, `BEWEGT` (in beiden Dateien), `satz`, `AUSFUEHRER`. Tests halten die Listen gleich.

## Neue Blender-Szene mit Claude (14.1)

Das Bedienfeld «Neue Szene mit Claude» macht aus einer Beschreibung einen Entwurf aus festen Bausteinen. Erst «Szene erstellen» lässt Blender ihn bauen; die neue Datei liegt unter `StudioDaten/Blender/Szenen` und öffnet sich als gewöhnliches Projekt. Claude schreibt nie Python, vorhandene `.blend`-Dateien bleiben unberührt.

- `blender141.js` (UMD `Blender141`): `BAUSTEINE` (`szene`, `wuerfel, kugel, zylinder, kegel, ring, ebene, affe, text`, `licht`, `kamera` mit Feldern und Wertebereichen), `FORMATE`, `SZENE_VORGABE`, `pruefe(plan)` (streng), `leseAntwort(text)` (nachsichtig: ungültige Bausteine in `abgelehnt`, fehlende Kamera oder Sonne ergänzt und in `hinweise` gemeldet), `satz`, `szeneSatz`, `dateiname`, `SCHEMA`, `systemText()`, `nachricht()`, `pruefeAnfrage()`.
- Geprüfte Form eines Entwurfs: `{name, szene: {…}, teile: [{art, name, werte: {…}}]}`. Nur diese Form erreicht Blender.
- `blender120.py`: Art `neu` (`baue`): Blender läuft ohne Datei, das Skript leert die Startszene, baut die Bausteine (Netze über `bmesh`, Ring aus eigenen Punkten), nutzt für Material, Licht, Hintergrund und Kamerafahrt die Funktionen aus 14.0 und speichert einmal an das Ziel aus dem Auftrag. Ein vorhandenes Ziel wird abgelehnt.
- `blender120.cjs`: `erstelleSzene(plan)` prüft mit `B141.pruefe`, bildet den Dateinamen selbst, startet Blender mit `--factory-startup` ohne Datei und öffnet das Ergebnis über `oeffne`. Route `POST /blender120/neu {plan}`, Auslieferung `/blender141.js`.
- `ki.cjs`: `POST /ki/blenderneu {anweisung, verlauf, plan}` → `{text, plan, abgelehnt, hinweise, …}`. Ein mitgesandter Entwurf wird streng geprüft und geht als «Bisheriger Entwurf» an Claude. `GET /ki/status` nennt zusätzlich `ordner` (dort wird die `.env` erwartet).
- `Skripte/blender-neu.js`: Bedienfeld (Entwurf, Ändern, Verwerfen, Szene erstellen); `uebernimm(r, text)` in `blender-seite.js` übernimmt ein gelesenes Projekt.
- Ein neuer Baustein braucht drei Stellen: Eintrag in `BAUSTEINE`, Aufbau in `baue`/`netz` und, falls nötig, ein Satzteil in `satz`. Ein Test hält die Listen gleich.

## Blender mit Claude (14.0)

Auf der Blender-Seite nimmt das Bedienfeld «Claude» einen Wunsch in Worten an. Claude schreibt nie Python, sondern liefert Anweisungen aus einer festen Auswahl; das Studio prüft sie lokal und führt sie im Arbeitsspeicher von Blender aus. Die `.blend`-Datei wird nie gespeichert.

- `blender140.js` (UMD `Blender140`): `ANWEISUNGEN` (`material, objekt, licht, kamera, kamerakreis, welt, text, samples` mit Feldern und Wertebereichen), `inhalt(roh)` (Objekte, Materialien, Lichter, Kameras, Hintergrund einer Szene, bereinigt), `pruefe(liste, szene)` (streng), `leseAntwort(text, szene)` (nachsichtig, ungültige Anweisungen in `abgelehnt`), `satz(a)`, `SCHEMA`, `systemText()`, `nachricht()`, `pruefeAnfrage()`.
- Geprüfte Form einer Anweisung: `{art, objekt, werte: {…}}`. Nur diese Form erreicht Blender.
- `blender120.py`: liest je Szene `objekte` und `welt`; `wende_an(s, liste)` führt die Anweisungen über die Tabelle `AUSFUEHRER` aus (vor dem Vorschaubild und vor dem Bildbereich), prüft Art, Objekt und Objektart selbst noch einmal und meldet `angewendet` und `hinweise`.
- `blender120.cjs`: `oeffne` ergänzt die Szenen um ihren Inhalt; `starteVorschau(p, e, aenderungen)` und `starteRender(p, e, behalten, warten, aenderungen)` prüfen mit `B140.pruefe`; Aufträge speichern `aenderungen` in `auftraege.json`; `szeneBekannt(datei, szene)` liefert die gelesene Szene für die KI-Route.
- `ki.cjs`: `POST /ki/blender {datei, szene, anweisung, verlauf, aktiv}` → `{text, aenderungen, abgelehnt, …}`. Die Szene nimmt der Server aus `szeneBekannt`, nie aus der Anfrage.
- `Skripte/blender-claude.js`: Bedienfeld (Vorschlag, Vorschau mit Vorschlag, Übernehmen, Verwerfen, aktive Änderungen). Ohne API-Schlüssel bleibt es aus, die Seite arbeitet unverändert.
- Eine neue Anweisung braucht drei Stellen: Eintrag in `ANWEISUNGEN`, Satz in `satz`, Funktion in `AUSFUEHRER`. Ein Test hält die Listen gleich.

## Gemeinsame Datenstruktur (13.5)

`projekt135.js` (UMD `Projekt135`) beschreibt Szenen, Videoprojekte und Filme in einer gemeinsamen Form. Sie ist eine Schicht über den vorhandenen Daten: gespeichert wird weiter in den bisherigen Formaten (IndexedDB und `.kodini` für Szenen, `StudioDaten` für Schnitt, Marker und Filme).

- Form: `{format: 'kodini-projekt', version: 1, art: szene|video|film, id, name, dauer, geaendert, spuren: [{art, name, von, bis, quelle}], marken: [{zeit, name}], ausgabe: {datei, zeit}|null, inhalt}`. Spurarten: `video, bild, text, partikel, drei, ton, szene`.
- `inhalt` trägt die ursprünglichen Daten unverändert (`{scene, seq}`, `{eintrag, schnitt}` oder die Filmdatei). `inhalt(p)` gibt sie zurück; Umwandeln und Zurückholen ist verlustfrei.
- Umwandler: `ausSzene({id, name, scene, seq, geaendert, bilder})`, `ausVideo({id, eintrag, schnitt, dauer, name, geaendert})`, `ausFilm(film)`. Dazu `pruefe(p)`, `lies(text|objekt)` (lehnt neuere Versionen ab, wendet `MIGRATIONEN` auf ältere an), `uebersicht(p)` (Kurzfassung ohne `inhalt`), `spurenText`.
- `projekt135.cjs` liefert `GET /projekte135` (Kurzfassungen aller Videoprojekte und Filme) und `GET /projekte135/projekt?art=video|film&id=` (ein ganzes Projekt). Das Modul liest nur; seine Quellen bekommt es von `server.cjs` gereicht (`medien.cjs`: `eintrag`, `bekannt`; `schnitt.cjs`: `gespeichert`; Filmdateien).
- `Skripte/studio-projekte.js` (Knopf «Alle Projekte») zeigt Videoprojekte, Szenen und Filme in einer Liste. Die Szenen liest es nur lesend aus dem Speicher des Szeneneditors und legt ihn nie an.
- Ändert sich die Form, steigt `VERSION` und `MIGRATIONEN` bekommt den Schritt von der alten Version.

## Renderaufträge (13.4)

`auftraege134.cjs` ist das gemeinsame Register aller Renderaufträge. Es startet selbst nichts; die Bereiche melden sich an:

- `beginne({art, titel, abbrechen})` liefert einen Griff mit `fortschritt(anteil, text)`, `fertig({datei, ordner})`, `fehler(text)`, `abgebrochen()`. So melden `export54.cjs` (Art `szene` oder `visualizer`), `schnitt.cjs` (`schnitt`), `film94.cjs` (`film`) und `animation.cjs` (`animation`, nur MP4).
- `quelle(name, {liste, abbrechen})` bindet einen Bereich mit eigener, gespeicherter Liste an. So liest das Register die Warteschlange von `blender120.cjs` mit (Kennungen `blender:<uuid>`).
- Gemeinsame Form eines Auftrags: `id, art, titel, zustand (wartet|laeuft|fertig|fehler|abgebrochen|unterbrochen), anteil (0 bis 1 oder null), text, beginn, ende, datei, ordner, fehler, abbrechbar`.
- Routen: `GET /auftraege134`, `POST /auftraege134/abbrechen {id}`, `POST /auftraege134/aufraeumen` (POST nur mit `Origin` des Studios und JSON).
- Der Verlauf lebt im Arbeitsspeicher (höchstens 40 beendete). Ein neuer Renderweg meldet sich mit `beginne` an und erscheint ohne weitere Änderung im Studio (`Skripte/studio-auftraege.js`, Knopf «Aufträge»).

## Skripte der Seiten (13.3)

Der Code der Bedienoberflächen liegt im Ordner `Skripte`, nach Funktionsbereichen getrennt (`studio-*.js`, `szene-*.js`, `visualizer-seite.js`, `blender-seite.js`). Die HTML-Dateien enthalten nur noch den Aufbau und binden die Dateien in fester Reihenfolge ein. `skripte133.cjs` liefert den Ordner unter `/skripte/<datei>.js` aus (nur Dateien direkt im Ordner, nur `.js`, gleiche Regeln wie `/ressourcen/`).

- Es sind klassische Skripte ohne Build: alle Dateien einer Seite teilen sich die obersten Namen (`const`, `let`, `function`), wie vorher im einen Block.
- Regel für Änderungen: Code, der beim Laden läuft, darf nur Funktionen aus derselben oder einer früheren Datei verwenden. Was erst bei einem Klick läuft, darf alles verwenden.
- Regeln, die auch ohne Browser getestet werden, bleiben als UMD-Module im Hauptordner (`effekte6.js`, `ton80.js`, `drei110.js`, `projekt131.js` und weitere).
- Tests lesen eine Seite mit `testhilfe/seite.cjs` (HTML, CSS und Skripte zusammen).

## Ressourcen und Gestaltung (13.2)

Gestaltung, Schrift und Bilder der vier Seiten liegen im Ordner `Ressourcen` statt als Text in den HTML-Dateien: `basis.css` (Schrift Supreme, von allen Seiten geladen), je Seite `studio.css`, `szene.css`, `visualizer.css`, `blender.css`, dazu `supreme.woff2`, `kodini-logo.webp`, `poster-gold.jpg`, `poster-orbit.jpg`. Jede Seite bindet `basis.css` und ihre eigene Datei vor den Skripten ein. Die Regeln stehen in der früheren Reihenfolge der Seite, spätere Abschnitte sind mit einem Kommentar markiert.

`ressourcen132.cjs` liefert `GET /ressourcen/<datei>` aus: nur Dateien direkt im Ordner mit Kleinbuchstaben, Ziffern, Bindestrich und einer der Endungen `css`, `woff2`, `webp`, `jpg`, `png`, `svg`. Antwort mit `ETag` und `Cache-Control: no-cache`, bei unveränderter Datei `304`. Neue gemeinsame Dateien (weitere Bilder, Symbole) gehören in diesen Ordner. Projektdateien und Sicherungen enthalten weiterhin nur eigene Bilder (`assets.slice(4)`).

Tests, die Bedienfeld und Gestaltung gemeinsam prüfen, lesen eine Seite samt CSS über `testhilfe/seite.cjs`.

## Projektdatei und Tests für Import, Export, Schnitt und Ton (13.1)

`projekt131.js` (Node und Oberfläche) enthält die Regeln der Projektdatei `.kodini`, die bis 12.3 in `szene.html` standen: `pruefe(d)` (Szene, Ebenen, Kamera, Drehbuch, Musik, 3D), `baue(name, preview, d, schriften)` (Bytes mit Kopf `KODINI-1` und SHA-256), `lies(bytes)` (Kopf, Prüfsumme, JSON ohne gefährliche Schlüssel, Version, Name, Form von Vorschau, Bildern und Schriften; ein beschädigtes Drehbuch wird entfernt), `hash`, `FX_VORGABE`, `GRENZE` (200 MiB). `szene.html` ruft sie über `inspect56`, `build56` und `unpack56` auf; im Szeneneditor bleibt nur, was den Browser braucht (Bilder dekodieren, SVG auf Skripte prüfen, Schriften laden). Das Dateiformat ist unverändert.

Alte Projektversionen: `test/daten131/` enthält echte Projektdateien aus den Szeneneditoren der Etappen 6.2, 8.1, 9.5 und 12.3. `test/projekt131.test.cjs` liest jede, prüft den Inhalt und exportiert sie erneut ohne Verlust. Wer das Format erweitert, legt eine Datei der letzten Etappe dazu und ergänzt die Erwartung im Test. Neue Felder müssen wahlfrei bleiben.

`schnitt.cjs` trennt seit 13.1 den Plan vom Lauf: `plan(m, streams)` liefert Filtergraph, Bildrate, Länge und Tonspuren als reine Funktion, `render` startet FFmpeg damit. `validate` und `plan` sind exportiert. Der Ausgabeordner lässt sich für Tests mit `KODINI_EXPORTS` umlenken (ohne Angabe wie bisher `..\Exports`).

## Fehlerprotokoll (13.0)

Erster Schritt der Etappe 13 (schrittweise Modularisierung). `protokoll130.cjs` sammelt Fehler an einer Stelle: im Arbeitsspeicher (höchstens 300 Einträge) und als Zeilen-JSON in `StudioDaten/protokoll.log` (ab 1 MB Wechsel nach `protokoll.alt.log`). Quellen:

- Server: `server.cjs` hält im äussersten `catch` jede fehlgeschlagene Anfrage mit Methode und Adresse fest (bisher nur Status 500 ohne Spur). `haengeEin()` schreibt `console.error`, `console.warn` und `uncaughtExceptionMonitor` mit, ohne das Verhalten zu ändern (kein eigener Lauscher für `unhandledRejection`).
- Seiten: `protokoll130.js` steht in `studio.html`, `szene.html`, `visualizer.html` und `blender.html` vor dem übrigen Code, lauscht auf `error` und `unhandledrejection` und meldet an `POST /protokoll130/melden` (`{seite, text, ort, stufe}`). Höchstens 25 Meldungen je Seitenaufruf, gleiche Meldung frühestens nach 5 Sekunden erneut; der Server nimmt höchstens 60 je Minute an.

Routen: `GET /protokoll130?seit=<ms>` (`eintraege` neueste zuerst, `neu` = Fehler und Warnungen seit `seit`, `jetzt`, `datei`), `GET /protokoll130/text` (Download), `POST /protokoll130/melden`, `POST /protokoll130/leeren`. POST nur mit eigener `Origin` und JSON. Eine Seite kann keine Einträge mit Quelle `server` erzeugen. `sauber()` ersetzt API-Schlüssel und Bearer-Angaben, entfernt Steuerzeichen und begrenzt Längen (Text 2 000, Ort 400 Zeichen). Gleiche Einträge innerhalb einer Minute zählen nur hoch (`zahl`). Das Protokoll verlässt den Rechner nicht.

Anzeige: Knopf `#protokoll130btn` in `studio.html` mit Zähler (Abfrage alle 20 Sekunden und bei Fokus, Stand in `localStorage` unter `protokoll130`), Dialog mit Aktualisieren, Kopieren, Textdatei, Leeren. Eigene Module melden mit `require('./protokoll130.cjs').melde(quelle, text, {stufe, ort})`.

## Marke aus Website (10.0 und 10.1)

Erster Teil des autonomen Regisseurs, ohne KI. `web100.cjs` ruft die Startseite einer Domain ab, `marke100.js` (Node und Oberfläche) liest daraus Name, Beschreibung, Überschriften, Logo-Kandidaten, Bilder, Farben und Schriften. Ergebnis als Dateien: `StudioDaten/Web/<domain>/marke.json`, `logo.<ext>`, `bild-NN.<ext>`.

| Route | Zweck |
|---|---|
| `POST /web100/abruf` `{domain, neu}` | Markendatei, aus der Ablage ausser bei `neu: true` |
| `GET /web100/liste` | abgelegte Websites |
| `GET /web100/marke/<domain>`, `DELETE …` | Markendatei lesen, Ablage löschen |
| `GET /web100/datei/<domain>/<name>` | Logo oder Bild, nur in `marke.json` genannte Dateien |

Schutzregeln, auch nach jeder Weiterleitung (höchstens 5): nur `http`/`https`, nur Anschlüsse 80 und 443, keine Zugangsdaten in der Adresse, nur öffentliche Adressen. Geprüft wird in der Namensauflösung der Verbindung selbst (`lookup`) und noch einmal an der verbundenen Adresse; damit greift die Sperre auch, wenn ein Name auf den eigenen Rechner oder ins Heimnetz zeigt. Grenzen: Seite 5 MB, Stilblatt 1 MB, Bild 8 MB, 40 Dateien, 20 s je Datei, 90 s insgesamt, ein Abruf zur selben Zeit. Inhalte der Website sind Daten: nichts wird ausgeführt, SVG wird bereinigt gespeichert (`svgSauber`), ausgeliefert mit `Content-Security-Policy: default-src 'none'; sandbox`. Die Ablage wird erst nach gelungenem Abruf ersetzt. Die Angaben von `web100.erstelle({...})` dienen nur den Tests; keine Anfrage und keine Umgebungsvariable lockert die Regeln.

**Bildschirmfoto (10.1).** Beim Abruf startet `web100.cjs` einen Browser ohne Fenster (`KODINI_BROWSER`, sonst `chrome-headless-shell` aus `../Remotion/node_modules/.remotion`, sonst Edge oder Chrome) mit leerem Profil und `--screenshot`, Ergebnis `seite.png` (1280 × 800). Der Browser bekommt `--proxy-server` auf einen Sperr-Proxy im Studio (`sperrProxy`, `--proxy-bypass-list=<-loopback>`), der jede Verbindung wie der Abruf prüft. Damit erreichen auch Skripte der Seite weder den eigenen Rechner noch das Heimnetz. Grenzen: 30 s, 60 MB, 300 Verbindungen. Ohne Browser bleibt der Abruf gültig, `foto` ist dann `null`.

**Markenprofil (10.1).** `POST /ki/marke` `{domain, foto?}` sendet die Angaben der Markendatei als JSON unter `daten` und, wenn vorhanden, das Bildschirmfoto an die Claude API (`output_config.format` = `Marke100.SCHEMA_PROFIL`). `Marke100.leseProfil` prüft die Antwort (vier Hex-Farben, Tempo, Dauer 3 bis 60 s, Listen gekürzt), `web100.speichereProfil` schreibt sie nach `marke.json`. Antwort: `{text, profil, mitFoto, modell, stopp, tokens}`. Bei `refusal`, `max_tokens` oder ungültiger Antwort wird nichts gespeichert.

Im Szeneneditor: Knopf „Marke aus Website …“ in der Medienbibliothek (`#marke100`). Übernommene Bilder laufen durch denselben Weg wie selbst geladene (`quelle100` → `asset`). Folgeetappen: 10.2 Auftrag „Intro für Domain“, 10.3 visuelle Kontrolle und Selbstkorrektur.

## KI-Regisseur: Filme aus mehreren Szenen (9.4)

Etappe 9.4 reiht Szenen und Videos zu einem Film und ergänzt „Neues Projekt erstellen“. Das Zusammenstellen und Erstellen braucht weder Netz noch Schlüssel. Eine einzelne Szene bleibt bei höchstens 60 Sekunden.

| Datei | Aufgabe |
| --- | --- |
| `film94.js` | Reine Rechenregeln, läuft in Node und in der Seite (`Film94`). `pruefe`, `neu`, `hinzu`, `entfernen`, `verschieben`, `setzen`, `blenden`, `dauer`, `zeiten`, `zustand`, `abdruck`, `dauerText`, `ffmpeg`. Dazu `GRENZEN`, `UEBERGAENGE`, `XFADE`, `BILDRATEN`. Kein Netz, keine Dateien, kein Zugriff auf die Seite. |
| `film94.cjs` | Servermodul: hält jeden Film als Datei unter `StudioDaten/Filme/<id>.json` und verbindet die Videos der Teile mit FFmpeg zu `Videos/Kodini-Film-<zeit>-<id6>.mp4`. |
| `ki82.js` | `FILM_GRENZEN`, `SCHEMA_FILM`, `systemFilm`, `nachrichtFilm`, `pruefeFilmAnfrage`, `leseFilm`, `filmSzene`, `filmAuftrag`, `filmPlan`. |
| `ki.cjs` | `POST /ki/film` mit eigener Vorgabe und eigenem Schema. In der Stufe `assistent` leert der Server den Plan. |
| `server.cjs` | Bindet `film94.cjs` ein und liefert `/film94.js` aus. |
| `szene.html` | Knopf „Film“ (`#film94btn`), Dialog `#film94`, Dialog `#filmFrage94`, Gruppe „Film · mehrere Szenen“ im Bedienfeld (`#regProjekt94`, `#regFilm94`). Funktionen `lade94`, `tu94`, `zeig94`, `baue94`, `rendere94`, `lege94`, `neuesProjekt94`. Der Ablauf von „Regie übernehmen“ steht seit 9.4 in `ablauf92(o)` und wird von `regie92` und `neuesProjekt94` verwendet. |
| `studio.html` | Der Videoschnitt nimmt neben `Kodini-Szene-….mp4` auch `Kodini-Film-….mp4` aus dem Szeneneditor entgegen. |

Ein Film hat die Form `{ format: 1, id, name, erstellt, geaendert, teile, ausgabe }`. Ein Teil ist `{ id, szene, name, video, stand, dauer, uebergang, blende }`. `szene` ist die Kennung einer Szene aus „Meine Szenen“ oder `null` für ein reines Video. `video` ist ein Dateiname im Ordner `Videos` ohne Pfad, `stand` die Revision der Szene beim Export. `ausgabe` ist `null` oder `{ datei, zeit, dauer, abdruck }` und wird nur vom Server gesetzt. Die Filmdatei enthält keine Medien.

| Route | Zweck |
| --- | --- |
| `GET /film94/liste` | Alle Filme, neuester zuerst |
| `GET`, `PUT`, `DELETE /film94/film/<id>` | Lesen, speichern, löschen. Löschen entfernt nur die Filmdatei. |
| `POST /film94/bauen/<id>/<fps>` | Startet das Verbinden. Es läuft immer nur ein Auftrag (sonst 409). |
| `GET /film94/stand` | `{ laeuft, film, anteil, datei, dauer, fehler }` |
| `POST /film94/stopp` | Bricht das Verbinden ab |

Schreibende Anfragen nimmt der Server nur mit dem eigenen `Origin` an. Grenzen (`Film94.GRENZEN`): 24 Teile, 30 Minuten je Film, 10 Minuten je Teil, Blende 0,2 bis 2 s, 200 Filme.

Zustand eines Teils (`Film94.zustand`): `bereit`, wenn das Video vorliegt und `stand` der Revision der Szene entspricht. `export`, wenn die Szene (neu) exportiert werden muss. `fehlt`, wenn weder Szene noch Video vorhanden sind. Ob der fertige Film noch aktuell ist, entscheidet `Film94.abdruck`: Bildrate, Videos, Stände und Übergänge in ihrer Reihenfolge.

Erstellen: Die Seite exportiert jede Szene im Zustand `export` über `export54` (wie „MP4 exportieren“) und trägt `video`, `stand` und `dauer` in den Film ein. Danach baut `Film94.ffmpeg` den Aufruf. Alle Teile werden auf Grösse des ersten Teils und die gewählte Bildrate gebracht, Teile ohne Ton bekommen Stille. Übergänge sind `xfade` und `acrossfade`, harte Schnitte `concat`. Gerechnet wird mit den gemessenen Längen der Videos. FFmpeg schreibt in eine `.part`-Datei, die erst nach Erfolg umbenannt wird. Für `xfade` ist FFmpeg ab 4.3 nötig.

Neues Projekt erstellen: Eine Anfrage an `/ki/film` mit `{ stufe, anweisung, bilder }`. Die Antwort trägt `{ text, titel, szenen }` mit höchstens sechs Szenen `{ name, dauer, absicht, text, uebergang, blende }`, Dauer in ganzen Sekunden von 3 bis 60. Server und Seite prüfen den Plan mit `leseFilm`. Die Stufe `co` legt je Szene ein Gerüst an (`filmSzene`: leere Szene mit Dauer und einem Abschnitt im Drehbuch). Die Stufe `regisseur` kann zusätzlich jede Szene mit `ablauf92` ausarbeiten (höchstens vier Abschnitte je Szene, höchstens sechs Wiederholungen insgesamt). Nach einem Halt wird das Erreichte als „Titel (unvollständig)“ angelegt, nach einem Abbruch nichts.

Tests: `test/film94.test.cjs`.

## KI-Regisseur: Prüfen und Verbessern (9.3)

Etappe 9.3 ergänzt zwei lokale Prüfungen und die Aufgabe „Szene verbessern“. Die Prüfungen brauchen weder Netz noch Schlüssel und liefern mit und ohne Netz dieselben Befunde.

| Datei | Aufgabe |
| --- | --- |
| `pruef93.js` | Reine Rechenregeln, läuft in Node und in der Seite (`Pruef93`). `qualitaet(szene, info)` liefert Befunde, `leistung(szene, info)` liefert `{ befunde, kennzahlen }`. Dazu `GRENZEN`, `mass`, `wortzahl`, `kennzeile`, `dauerText`, `zeilen`. Kein Netz, keine Dateien, kein Zugriff auf die Seite. |
| `ki82.js` | Aufgabe `verbessern`, `SCHEMA_BESSER`, `DRINGLICH`, `leseBesser`, `leseListe`, `abdruck`. `pruefeAnfrage` nimmt `befunde` an. |
| `ki.cjs` | `POST /ki/szene` mit `art: 'verbessern'` verwendet `SCHEMA_BESSER` und den grossen Rahmen (16000 Tokens, 3 min). |
| `server.cjs` | Liefert `/pruef93.js` aus. |
| `szene.html` | Gruppe „Prüfen · Verbessern“ im Bedienfeld (`#pruefQ93`, `#pruefL93`, `#regBesser93`, `#kenn93`, `#befunde93`), Zustand `liste93`, Funktionen `pruefe93`, `setze93`, `veraltet93`, `geh93`, `nimm93`, `zeig93`. |

Ein Befund hat die Form `{ regel, stufe, titel, text, ebene, abschnitt, zeit, abhilfe }`. `stufe` ist `warnung` oder `hinweis`. `ebene` und `abschnitt` sind Nummern oder `null`. `abhilfe` ist `null` oder `{ titel, liste }` mit einer Änderungsliste in der Form aus 8.2. Eine Abhilfe läuft deshalb durch denselben Weg wie jeder Vorschlag: `KI82.wendeAn` auf eine Kopie, Vorschau, Übernehmen als ein Schritt.

| Regel | Prüfung | Schwelle (`GRENZEN`) |
| --- | --- | --- |
| `ohne_wirkung` | Ebene ausgeblendet, leer, Deckkraft 0, zu kurz oder ganz ausserhalb | `kurz` 0,1 s |
| `text_aussen` | Text ragt über den Bildrand (nicht bei Keyframes oder Pfad) | `rand` 40 px für die Abhilfe |
| `schrift_klein` | Schriftgrösse | `schrift` 28 px bei 1080 px Höhe |
| `lesezeit` | Ruhige Standzeit eines Texts | `leseSockel` 0,8 s, `leseJeWort` 0,3 s, mindestens 1 s |
| `sprung` | Erscheinen oder Verschwinden ohne Auftritt oder Abgang | Abhilfe blendet über 0,4 s |
| `abschnitt_leer` | Abschnitt des Drehbuchs ohne sichtbare Ebene | |
| `partikel_gleich`, `partikel` | Teilchen gleichzeitig und je Ebene | `partikelGleich` 600, `partikelEbene` 300 |
| `bild_gross` | Bild viel grösser als gezeigt | `bildPixel` 4 Megapixel, `bildFaktor` 2 |
| `masken`, `licht` | Gleichzeitige Masken und Lichteffekte | `masken` 3, `licht` 4 |

`info` ist freiwillig. Die Seite gibt gemessene Masse der Ebenen (`masse`), die Bildgrössen (`bilder`) und für die Exportzeit die gemessene Zeit je Bild (`bildMs`) mit. Ohne `masse` schätzt `mass` die Textbreite, ohne `bildMs` gibt es keine Exportzeit.

Szene verbessern: Die Seite sendet die Befunde beider Prüfungen als Textzeilen (`Pruef93.zeilen`, höchstens 40) im Feld `befunde` mit. Die Antwort trägt statt `aenderungen` das Feld `vorschlaege` mit höchstens zehn Einträgen `{ titel, grund, abschnitt, dringlichkeit, aenderungen }`. In der Stufe `assistent` leert der Server alle Listen. Die Seite prüft jede Liste sofort mit `wendeAn`. Abgelehnte Vorschläge bleiben als Hinweis mit Grund stehen.

Veraltete Einträge: Beim Anlegen merkt sich die Seite `KI82.abdruck(szene, liste)`. Der Abdruck umfasst die Szenendauer, die Ebenen, auf die sich die Liste stützt, und je nach Art Hintergrund, Kamera oder Reihenfolge. Weicht er später ab, zeigt die Liste „veraltet“, und `rechne82` lehnt das Anwenden ab. Der Vergleich geschieht bei jeder Anzeige neu, deshalb gilt ein Eintrag nach Strg+Z wieder.

Tests: `test/pruef93.test.cjs`.

## KI-Regisseur: Regie übernehmen (9.2)

Etappe 9.2 schaltet die Stufe `regisseur` frei und ergänzt Aufgaben, die Ebenen ändern. Alle laufen über `POST /ki/szene` und dieselbe Änderungsliste wie in 8.2 und 8.3. Neu sind Einschränkungen, die `KI82.wendeAn` lokal durchsetzt.

| Aufgabe (`art`) | Knopf | Einschränkung in `wendeAn` |
| --- | --- | --- |
| `abschnitt` | Abschnitt umsetzen | `nurAbschnitt: id`. Nur Ebenen mit `abschnitt === id` und neue Ebenen, die zugeordnet werden. Keine Änderung an Szene oder Kamera. Ebenen liegen höchstens 1,5 s ausserhalb des Abschnitts. |
| `animation` mit `abschnitt` | Animationsassistent | `nurAbschnitt` und `nurAnimation`: nur `effekt`, `schluessel`, `vorlage`. |
| `abstimmen` | Timeline optimieren | `nurZeit`: nur `aendern` mit `start`/`ende`, `effekt` mit `tin`/`tout`, `schluessel`. |
| `takt` | Audioassistent | Zuerst lokal `Regie90.aufMarker` (Grenzen auf Marker, höchstens 0,5 s), dann `nurZeit`. Verlangt `szene.marker`. |

`/ki/szene` nimmt dafür `abschnitt` (Nummer aus `szene.drehbuch`) an. `abschnitt` bekommt denselben Rahmen wie `erstellen` (16000 Tokens, 3 min).

Regie übernehmen (`regie92` in `szene.html`) reiht diese Aufgaben zu einem Entwurf:

1. `KI82.regiePlan(szene, modell)` liefert Schritte, Zahl der Anfragen, Obergrenze (`hoechstens`) und Kostenschätzung. Die Oberfläche zeigt sie vor dem Start (`#regFrage92`).
2. Ohne Drehbuch: `POST /ki/regie` mit `storyboard`, höchstens 12 Abschnitte (`REGIE_GRENZEN`).
3. Je Abschnitt `art: 'abschnitt'`, angewendet mit `nurAbschnitt` auf eine Arbeitskopie.
4. `KI82.regieLokal`: Kamerafahrt und Übergänge aus dem Drehbuch, ohne KI.
5. `art: 'abstimmen'` mit `nurZeit`.
6. Prüfen (`inspect56`) und Speichern als neue Szene «Entwurf · Name» in „Meine Szenen“ (`sichere92`). Die offene Szene `S` wird nie beschrieben.

Lehnt das Studio einen Teilschritt ab (`KiRegelFehler`, Antwort ohne gültiges JSON, Abbruch bei `max_tokens`), wird er einmal mit `KI82.regieNochmal(anweisung, grund)` wiederholt, höchstens dreimal je Auftrag. Scheitert er erneut, hält der Auftrag an. Fehler der API und Ablehnungen halten sofort an. Abbruch speichert nichts. Ein Halt nach mindestens einem fertigen Abschnitt speichert «… (unvollständig)».

Tests: `test/regie92.test.cjs`.

## KI-Regisseur im Szeneneditor (9.1)

Der KI-Regisseur ist ein einklappbares Bedienfeld (`#regisseur91`) oben in der rechten Spalte von `szene.html`. Der Reiter „KI-Assistent“ aus 8.2 ist darin aufgegangen, seine Abläufe sind unverändert. Die KI bleibt wahlfrei: Ohne Schlüssel, Netz oder Guthaben sind nur die Knöpfe des Bedienfelds gesperrt, das Drehbuch (9.0) und der Editor arbeiten vollständig lokal. Solange das Bedienfeld eingeklappt ist, ruft die Seite keine Route unter `/ki/` auf.

| Datei | Aufgabe |
| --- | --- |
| `ki82.js` | `STUFEN`, `REGIE_AUFGABEN`, `SCHEMA_REGIE`, `systemRegie`, `nachrichtRegie`, `pruefeRegieAnfrage`, `leseRegie`, `wendeRegieAn`. `beschreibe` gibt das Drehbuch (`drehbuch`) und die Zuordnung der Ebenen (`abschnitt`) mit. |
| `ki.cjs` | Neue Route `POST /ki/regie`. `/ki/szene` nimmt zusätzlich `stufe` an. Anmeldung an der API unverändert. |
| `szene.html` | Bedienfeld, Stufenwahl, fünf Knöpfe „Planen · Drehbuch“. Vorschlag, Vorschau, Übernehmen und Verwerfen sind dieselben wie in 8.2. |

| Route | Anfrage | Antwort |
| --- | --- | --- |
| `POST /ki/regie` | `{ aufgabe, stufe?, anweisung?, szene, verlauf? }` mit `aufgabe` = `ideen`, `storyboard`, `texte`, `kamera` oder `uebergaenge` und `stufe` = `assistent` oder `co` (Vorgabe). `texte`, `kamera` und `uebergaenge` verlangen `szene.drehbuch`. | `{ text, abschnitte, modell, stopp, tokens }` |

Ein Abschnitt hat die Form `{ nr, name, start, ende, absicht, text, kamera, uebergang, blende }`. `wendeRegieAn(szene, aufgabe, abschnitte)` prüft und rechnet auf einer Kopie:

- `storyboard` ersetzt das Drehbuch. Die Zeiten müssen bis auf 0,25 s lückenlos von 0 bis zur Szenendauer reichen und werden dann eingepasst. Ebenen, die ganz in einem Abschnitt liegen, werden zugeordnet.
- `texte` setzt nur Name, Absicht und Text vorhandener Abschnitte (`nr` = `id`). Ein leeres Feld lässt den Inhalt stehen.
- `kamera` setzt die Vorgabe und über `Regie90.kameraAnwenden` die Kamerafahrt der genannten Abschnitte.
- `uebergaenge` merkt Übergang und Dauer vor. Die Ebenen ändert erst „Übergang anwenden“ im Reiter „Drehbuch“.
- `ideen` liefert nur Text.

Keine dieser Aufgaben ändert eine Ebene. Unbekannte Abschnitte, Kamera- oder Übergangsarten und Vorschläge ohne Wirkung werden mit `KiRegelFehler` abgelehnt, zu lange Texte gekürzt und im Vorschlag genannt.

Stufen: In der Stufe `assistent` bittet die Nachricht um reine Beratung. Server und Oberfläche verwerfen beide eine trotzdem gelieferte Liste, für `/ki/regie` wie für `/ki/szene`. Die Stufe `regisseur` ist seit Etappe 9.2 aktiv (siehe oben), in Etappe 9.1 wurde sie mit Status 400 abgelehnt. Offen und Stufe merkt sich die Oberfläche unter `kodini-regisseur91` (Einstellung der Oberfläche, keine Szenendaten).

## Drehbuch im Szeneneditor (9.0)

Das Drehbuch teilt eine Szene in Abschnitte und ist die Grundlage des KI-Regisseurs (9.1 bis 9.3). Es ist eine lokale Funktion: `regie90.js` enthält nur reine Rechenregeln, läuft in Node und in der Seite und ruft weder den Server noch die KI.

| Datei | Aufgabe |
| --- | --- |
| `regie90.js` | Regeln: prüfen (`pruefe`, `pruefeZuordnung`, `bereinige`), anlegen, teilen, verbinden, löschen, Grenze verschieben, tauschen, an die Szenendauer anpassen, Ebenen zuordnen, Übergang und Kameravorgabe in Ebenen- und Kamerawerte umrechnen. |
| `szene.html` | Zeile „Drehbuch“ in der Zeitleiste, Reiter „Drehbuch“, Wiedergabe eines Abschnitts. |
| `ki82.js` | Ändert eine Änderungsliste die Szenendauer, wird das Drehbuch mitgeführt. |

Datenformat, beides wahlfrei: `S.regie = { abschnitte: [{ id, name, start, ende, absicht, text, kamera, uebergang, blende }] }` und `o.abschnitt` je Ebene. Die Abschnitte liegen lückenlos von 0 bis zur Szenendauer, höchstens 20. Szenen ohne diese Felder sind Szenen ohne Drehbuch. `inspect56` lehnt ein ungültiges Drehbuch beim Speichern und Exportieren ab. Beim Öffnen und beim Import entfernt `bereinige` ein beschädigtes Drehbuch und behält die Szene.

## Musik im Szeneneditor (8.0 und 8.1)

Grundsatz ab Etappe 8: Das Studio soll am Ende eine reine PC-Anwendung sein. Daten liegen deshalb als Dateien unter `StudioDaten`, gerechnet wird im Node-Teil. Die Oberfläche zeigt an, nimmt Eingaben entgegen und spielt zur Vorschau ab.

| Datei | Aufgabe |
| --- | --- |
| `ton80.js` | Gemeinsame Rechenregeln ohne Browser und ohne Dateizugriff: Prüfung der Musikangaben, Lautstärke über die Zeit, Tonangaben für den Export, Spitzenwerte und Ausschnitt der Wellenform. Läuft in Node und in der Seite (`window.Ton80`). |
| `ton80.cjs` | Servermodul: nimmt die Musikdatei an, wandelt sie mit FFmpeg in WAV 48 kHz Stereo, legt sie mit einer Wellenform-Datei unter `StudioDaten/Ton` ab und liefert sie zur Wiedergabe aus. |
| `export54.cjs` | Mischt die Musik der Szene ins MP4: Ausschnitt, Blenden, danach Lautstärke (`quelle: 'szene'`, `lautstaerke` 0 bis 1,5). |
| `szene.html` | Zeile „Musik“ in der Zeitleiste, Felder im Reiter „Szene“, Vorschau über ein Audio-Element. |

Die Szene speichert nur `S.audio = { ton, name, start, gain, ein, aus, stumm }`. `ton` ist der Dateiname unter `StudioDaten/Ton`, gebildet aus dem SHA-256 des hochgeladenen Inhalts: gleicher Inhalt ergibt dieselbe Datei. Szenen ohne Musik haben das Feld nicht und verhalten sich wie in 7.3. Die IndexedDB bleibt bei Version 2.

| Route | Antwort |
| --- | --- |
| `POST /ton80/import` (Rumpf = Datei, Kopf `x-name` URI-kodiert) | `{ ton, name, dauer }`; 415 falscher Typ, 413 über 100 MB oder über 10 Minuten, 422 kein lesbarer Ton |
| `GET /ton80/info/<ton>` | `{ ton, name, dauer, rate: 100, spitzen: [0…255] }` oder 404 `{ error: 'Musikdatei fehlt.' }` |
| `GET /ton80/datei/<ton>` | WAV, unterstützt `Range` |
| `POST /export54/start/<fps>/<sekunden>` mit `{ ton, startSample, ein, aus, lautstaerke, quelle: 'szene' }` | Export mit Musik; ohne Rumpf stumm wie bisher |

Vorschau: Das Bild folgt der Uhr des Tons. Abweichungen bis 0,25 s werden je Bild zu einem Zehntel ausgeglichen, grössere durch Springen im Stück. Über 100 % Lautstärke verstärkt ein GainNode die Wiedergabe; die Mischung für das MP4 rechnet immer FFmpeg.

**Takt und Marker (8.1):** Beim Import liest `ton80.cjs` die WAV-Datei als Mono, lässt `audio7.js` Anschläge und Tempo rechnen (in Portionen, der Server antwortet währenddessen) und legt mit `Ton80.raster()` ein gleichmässiges Raster dazu. Das Ergebnis steht als `takt = { bpm, periode, phase, schlaege: [[t, stärke], …] }` in der Wellenform-Datei und in `GET /ton80/info/<ton>`. Für Stücke aus 8.0 wird es beim ersten Abruf nachgerechnet. `Ton80.raster()` führt die Periode an den Schlägen nach (Ausgleichsgerade über die Schlagnummern, Fenster wächst von 20 s an), damit das Raster über Minuten nicht wegläuft. Die Szene speichert freiwillige Felder in `S.audio`: `marker` (`aus`, `schlag`, `takt`), `teil` (0.5, 1, 2, 4), `rasten`, `eigene` (Stellen im Stück). `Ton80.marken()` liefert die Marker in Szenenzeit, `Ton80.rasten()` das Einrasten; `szene.html` ruft es beim Ziehen von Zeitposition, Ebenen, Keyframes und Kamerapunkten auf (Toleranz 10 Bildpunkte, Alt zieht frei).

Grenzen in 8.0: ein Stück je Szene, Dateien bis 10 Minuten und 100 MB, kein Aufräumen des Ordners `StudioDaten/Ton` (Entfernen löscht die Datei nicht), `.kodini`-Sicherungen enthalten den Verweis, nicht die Musikdatei.

## Audio Visualizer (7.0 bis 7.3)

Eigene Seite unter `/visualizer`, im Studio über „Audio Visualizer“ geöffnet. Sie nutzt den Tonimport des Schnitts (`POST /ton`, WAV 48 kHz Stereo in `StudioDaten/Schnitt`).

- **Analysespur:** `audio7.js` rechnet das Stück einmal durch, ein Datensatz je 1/60 s: sieben Bereichswerte (Subbass 20–60 Hz, Bass 60–250 Hz, Tiefmitten 250–500 Hz, Mitten 500–2000 Hz, Hochmitten 2–6 kHz, Höhen 6–16 kHz, Gesamtlautstärke), 64 Spektrumwerte und eine Anschlagskurve für Beats und Tempo. Die Werte sind auf das Stück normiert, die Glättung ist vorberechnet.
- **Zeichnen:** `zeichne(c, t)` in `visualizer.html` ruft `Arten71.bild(c, t, K)` aus `arten71.js`. Das Bild hängt nur von Zeit und Einstellungen ab. Vorschau, Scrubben und Export liefern deshalb pixelgleiche Bilder. Funken und Partikel haben keinen Zustand: Anzahl und Bahn folgen aus der Bildnummer und einem festen Zufall.
- **Reaktionen (7.1):** `reaktion71.js` rechnet für acht Regeln (Kameravibration, Pulsieren, Hintergrundbewegung, Wellen und Formen, Lichtreflexe, Funken, Leuchten, Farbwechsel) je eine Hüllkurve über das ganze Stück, mit Quelle, Stärke, Schwelle und Abklingen. `visualizer.html` rechnet sie nach jeder Änderung neu (`huellenNeu`).
- **Arten (7.1):** Spectrum Bars, Circular Spectrum, Audio Waveform, Vinyl Record, Particle Explosion, Fire & Sparks, Geometric Motion, alle in Canvas 2D. Mit allen Regeln aus und ohne Bilder, Text und Ebenen ist Spectrum Bars pixelgleich zu 7.0.
- **Bilder (7.1):** Hintergrund, Logo und Cover liegen als Blob in der Browser-Datenbank `kodini-visualizer` (Speicher `bilder`), getrennt von den Szenen. Die übrigen Einstellungen stehen weiter unter `kodini-visualizer70` im localStorage, Felder aus 7.1 kommen hinzu.
- **Export mit Ton:** `POST /export54/start/<fps>/<sekunden>` nimmt optional einen JSON-Rumpf `{ ton, startSample, ein, aus }`. Dann fügt FFmpeg den Ausschnitt samplegenau als AAC 192k hinzu, die Datei heisst `Kodini-Visualizer-….mp4`. Ohne Rumpf bleibt der Export stumm wie bisher (`Kodini-Szene-….mp4`).

- **Grafikkarte (7.2):** Sieben weitere Arten (Neon Tunnel, Galaxy, Liquid Motion, Audio Landscape, Electric Energy, Neon Waves, 3D Equalizer) laufen als Fragment-Shader in WebGL2. `gpu72.js` hält eine unsichtbare Fläche 1920 × 1080, `arten71.js` kopiert sie zwischen Hintergrund und Text ins Bild. Alle Eingaben eines Bildes (`Gpu72.eingaben`) folgen aus der Zeit und der Analysespur: vier Bandwerte, Anschläge, der zurückgelegte Weg aus `Reaktion71.weg` statt einer aufsummierten Zeit, eine Textur 64 × 128 mit dem Spektrum der letzten gut zwei Sekunden und bis zu vier Blitze aus den erkannten Beats. Die Shader halten keinen Zustand, Vorschau und Export bleiben pixelgleich. Die Regel „Wellen und Formen“ kommt als `uGain` an, „Leuchtintensität“ als `uLeucht`.
- **Fehlerfälle (7.2):** Ohne WebGL2 ist die Gruppe gesperrt, ein Shader mit Übersetzungsfehler sperrt nur seine Art. Nach `webglcontextlost` baut `Gpu72.flaeche` die Fläche beim nächsten Zeichnen neu auf, höchstens einmal je Sekunde und nie während eines Exports. Der Export bricht dann mit Meldung ab. Eine nicht rechenbare GPU-Art zeigt in der Vorschau Spectrum Bars.
- **Herkunft der Shader:** `shader72.js` portiert Vorlagen aus `KodiniTools/Visualizer` (`src/lib/visualizers/gl/presets`, MIT). Der Lizenzhinweis steht im Kopf der Datei.

- **Formate und 4K (7.3):** `Arten71.FORMATE` kennt Querformat 1920 × 1080, Hochformat 1080 × 1920 und Quadrat 1080 × 1080. Die kurze Seite misst immer 1080, deshalb gelten die festen Masse der Arten in jedem Format. `bild()` liest das Format aus `K.S.format` und den Massstab aus `K.q` (2 = 4K) und zeichnet dann mit `setTransform(2, …)`; Schatten werden mitskaliert, weil der Browser sie in Pixeln der Fläche rechnet. Die Vorschau läuft immer mit `K.q = 1`, nur der Export stellt die Zeichenfläche auf die doppelte Grösse und danach zurück. Die Shader messen an der kurzen Bildseite (`kurz()`). `POST /export54/start` nimmt im JSON-Rumpf zusätzlich `breite` und `hoehe` (sechs erlaubte Grössen, `export54.GROESSEN`) und meldet die Grösse zurück. Ohne Angabe bleibt es bei 1920 × 1080.

Grenzen in 7.3: Dauer in ganzen Sekunden von 1 bis 60, kein eigener Projektspeicher, 4K nur im Export. Die GPU-Arten brauchen WebGL2 (aktuelles Chrome oder Edge mit Hardwarebeschleunigung).

### Player (9.5)

Die Leiste `#transport` in `visualizer.html` trägt neben Abspielen, Zeit und Positionsregler die Knöpfe `#anfang95`, `#rueck95`, `#stopp95`, `#vor95`, `#schleife95`, `#stumm95`, den Regler `#laut95` und `#voll95`. `springe95(t)` setzt die Position im Ausschnitt und setzt eine laufende Wiedergabe dort fort. Lautstärke, Stumm und Wiederholen stehen in `P95` und in `localStorage` unter `kodini-visualizer-player95`, getrennt von den Einstellungen der Visualisierung (`kodini-visualizer70`). Sie wirken über einen eigenen GainNode (`ausgang95`) nur auf die Vorschau, der Export ist davon unabhängig. Tasten: Leertaste, Pfeile (5 s, mit Umschalt 1 s), Pos1, L, M, F.

## Sicherung und Versionen (6.2)

| Was | Wo | Regel |
| --- | --- | --- |
| Automatische Sicherung Szene | Browser (IndexedDB `KodiniSzene51`, Store `rettung62`) | 30 s nach letzter Änderung, spätestens 2 min, je Tab |
| Szenenversionen | Browser (`versionen62`, Medien nach SHA-256 in `medien62`) | jedes Sichern + alle 10 min; 30 gesicherte, Auto 24 h voll, dann 1/Tag für 14 Tage |
| Sicherungsdateien | `StudioDaten/Sicherungen/Szenen/<id>/` oder `SICHERUNG_ORDNER` | .kodini, höchstens alle 15 min je Szene; 10 + 1/Woche für 8 Wochen |
| Schnittversionen | `StudioDaten/Schnitt/Versionen/<hash>/` | höchstens alle 5 min, 30 je Video |

Die IndexedDB steigt von Version 1 auf 2. Etappe 6.1 kann sie danach nicht mehr öffnen; der Rückweg geht über .kodini-Dateien, deren Format unverändert ist.

| Route | Inhalt |
| --- | --- |
| `POST /sicherung62/schreiben/<id>` | .kodini-Datei, Köpfe `X-Studio: 62`, `X-Name` |
| `GET /sicherung62/liste` | `{ ordner, szenen: [{ id, name, dateien }] }` |
| `GET /sicherung62/datei/<id>/<datei>` | Sicherungsdatei |
| `POST /versionen`, `POST /version` | Schnittversionen auflisten bzw. laden (`X-Studio: 3`) |

## Tests

```powershell
npm test
```

Die Tests laufen ohne Internet und ohne API-Schlüssel. Sie prüfen `ki.cjs`, die ausgelagerten Beispielvideos und das Effektmodul `effekte6.js` (Kamera, Partikel, Licht, Buchstaben, Übergänge, Vorlagenprüfung). Seit 6.2 auch `versionen62.js` (Aufbewahrung, Zerlegen und Zusammensetzen), `sicherung62.cjs` und die Schnittversionen in `schnitt.cjs`. Diese Tests arbeiten über `KODINI_DATEN` in einem temporären Ordner und lassen `StudioDaten` unberührt. Seit 7.0 prüft `test/audio7.test.cjs` das Analysemodul mit künstlichen Signalen (Sinustöne je Bereich, Klicktrack für Beats und Tempo, Stille, Übersteuerung). Seit 7.1 prüft `test/reaktion71.test.cjs` die Regeln (Voreinstellung, Prüfung gespeicherter Regeln, Stärke, Schwelle, Abklingen, Farbwechsel im Bild des Beats) und zeichnet alle sieben Arten auf eine nachgebaute Zeichenfläche: gleiche Zeit ergibt dieselben Zeichenbefehle, Bilder bleiben unverzerrt, Stärke 0 wirkt wie ausgeschaltet. Seit 7.2 prüft `test/gpu72.test.cjs` die Eingaben der GPU-Arten ohne Browser (Bandwerte, Spektrum-Textur mit Vergangenheit, Blitze je Beat, Ruhe bei Stille, Schrittweite des Wegs) und die Shader-Texte (nur bekannte Eingaben, keine eigene Zeitrechnung). Seit 7.3 prüft `test/format73.test.cjs` die Formate und 4K: jede Art füllt jedes Format, Einstellungen ohne Format zeichnen wie Querformat, 4K ergibt dieselben Zeichenbefehle im doppelten Massstab, der Export nimmt nur die sechs erlaubten Grössen an. Seit 8.0 prüft `test/ton80.test.cjs` die Rechenregeln der Musikspur, die Tonangaben für den Export und das Servermodul `ton80.cjs` (Import mit FFmpeg, gleiche Datei bei gleichem Inhalt, Fehlerfälle ohne Teildateien, Auslieferung mit `Range`). Seit 8.2 `test/ki82.test.cjs`: Regeln des KI-Assistenten (Szenenbeschreibung, Schema, Lesen und Anwenden der Änderungsliste mit allen Ablehnungsgründen), die Route `/ki/szene` mit nachgestellter API (Schema, Verlauf, Stoppgründe, Fehler, Abbruch) und der Verlauf als Datei. Seit 8.3 prüft dieselbe Datei die neuen Änderungsarten am Logo-Beispiel (Ebenen anlegen, entfernen, ordnen, Hintergrund, Dauer, Kamera, Partikel, fehlendes Bild) und die höheren Grenzen der Aufgabe `erstellen`. Seit 9.0 prüft `test/regie90.test.cjs` die Regeln des Drehbuchs (Teilen, Verbinden, Löschen, Tauschen mit Ebenen, Dauer, Zuordnung, Übergänge, Kamera, beschädigte Daten) und dass das Modul ohne Netz und ohne KI auskommt. Seit 9.1 prüft `test/regisseur91.test.cjs` die Stufen, das Schema und die fünf planenden Aufgaben des KI-Regisseurs (Storyboard einpassen und ablehnen, Texte, Kamera, Übergänge, keine Ebene ändert sich), die Route `/ki/regie` mit nachgestellter API und dass die Stufe Assistent nie eine Liste weitergibt. Seit 9.2 prüft `test/regie92.test.cjs` die Einschränkungen je Aufgabe und den Ablauf von „Regie übernehmen“. Seit 9.3 prüft `test/pruef93.test.cjs` jede Regel der Qualitäts- und Leistungsprüfung samt Abhilfe, die Aufgabe `verbessern` mit nachgestellter API und den Abdruck für veraltete Vorschläge. Seit 9.4 prüft `test/film94.test.cjs` die Regeln für Filme (Blenden, Dauer, Zustand, Abdruck, Prüfung der Filmdatei, FFmpeg-Aufruf), das Servermodul `film94.cjs` in einem temporären Ordner samt Verbinden mit echtem FFmpeg (wird ohne FFmpeg übersprungen), den Filmplan (`leseFilm`, Gerüstszene, Auftrag je Szene) und die Route `/ki/film` mit nachgestellter API. Seit 9.5 prüft `test/audio7.test.cjs` die Einbindung der Player-Steuerung im Audio Visualizer. Seit 10.0 prüft `test/web100.test.cjs` das Auslesen einer Website, die Schutzregeln des Abrufs (gesperrte Adressbereiche, Weiterleitungen, Grenzen), die Ablage und die Routen gegen einen Prüfserver auf dem eigenen Rechner. Seit 13.0 prüft `test/protokoll130.test.cjs` das Fehlerprotokoll (Reihenfolge, Zähler, Bereinigung von Schlüsseln, Grenzen, Neustart, Routen, Drosselung, Einbindung in alle vier Seiten). Seit 13.1 prüft `test/projekt131.test.cjs` Export und Import der Projektdatei, die Ablehnung beschädigter Dateien und die Lesbarkeit alter Projektversionen; `test/schnitt131.test.cjs` den Videoschnitt und die Tonmischung (Prüfung, Filtergraph, Routen und mit echtem FFmpeg Länge, Bildblende, Lautstärken und Lage der Tonspuren); `test/export131.test.cjs` den MP4-Export mit Musik samt Abbruch und Fehlerfällen. Die Messungen mit FFmpeg werden ohne FFmpeg übersprungen. Die Version, die alle Tests erwarten, steht in `testhilfe/stand.cjs`. Seit 13.2 prüft `test/ressourcen132.test.cjs` die Auslieferung des Ordners `Ressourcen` (Arten, `304`, Schutz vor fremden Pfaden) und dass keine Seite mehr CSS, Schrift oder Bilder einbettet. Seit 13.3 prüft `test/skripte133.test.cjs` die Auslieferung des Ordners `Skripte`, die feste Reihenfolge der Dateien je Seite, dass keine Seite mehr eigenen Code enthält, dass jede Datei für sich gültig ist und dass kein oberster Name doppelt vergeben ist. Seit 13.4 prüft `test/auftraege134.test.cjs` das Register der Renderaufträge (Regeln, Routen) und mit echtem FFmpeg, dass Export, Schnitt und Film ihre Aufträge melden; Blender mit der Attrappe. Seit 13.5 prüft `test/projekt135.test.cjs` die gemeinsame Datenstruktur: alle alten Projektdateien werden verlustfrei umgewandelt, Videoprojekt und Film stimmen mit Schnitt und `film94.js` überein, beschädigte und neuere Projekte werden abgelehnt, die Übersicht des Servers liest nur. Seit 14.0 prüft `test/blender140.test.cjs` die Anweisungen von Claude für Blender: jede Art mit ihren Grenzen, die Ablehnungsgründe, den Weg bis zum Blender-Lauf mit der Attrappe, die Route `/ki/blender` mit nachgestellter API und dass das Hilfsskript keinen freien Code ausführt.

## Arbeiten mit Git

- Nie einchecken: `.env`, `Videos\`, `StudioDaten\`. Dafür sorgt `.gitignore`.
- Vor jedem Commit `git status` prüfen.
- Eigene Szenen liegen im Browserprofil (IndexedDB) und nicht im Repo. Sicherung über „Aktuellen Stand exportieren“ als `.kodini`-Datei.
- `Videos\` und `StudioDaten\` weiterhin gemeinsam und getrennt vom Repo sichern.

Die Bedienung der einzelnen Etappen steht in `Anleitung.txt`.
