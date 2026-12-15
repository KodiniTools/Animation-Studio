# Kodini Animation Studio

Lokales Studio für Videoschnitt mit Ton, eigene Szenen mit Keyframes und Animationen aus Vorlagen. Läuft auf dem eigenen PC unter `http://127.0.0.1:17480` und ist von aussen nicht erreichbar.

Stand: **Etappe 6.2** (Sicherung, Versionen, Wiederherstellung: automatische Sicherung im Szeneneditor, Wiederherstellung nach Absturz, Szenen- und Schnittversionen, Sicherungsdateien in StudioDaten).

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
│  ├─ export54.cjs      MP4 aus dem Szeneneditor
│  ├─ ki.cjs            KI-Grundgerüst (Claude API)
│  ├─ studio.html       Oberfläche Videobearbeitung
│  ├─ szene.html        Oberfläche Szeneneditor
│  ├─ effekte6.js       Rechenmodul für Effekte und Vorlagen (6.1)
│  ├─ versionen62.js    Regeln für Versionen und Sicherungen (6.2)
│  ├─ sicherung62.cjs   Sicherungsdateien in StudioDaten (6.2)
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

Etappe 6.0 enthält nur das Grundgerüst. Die Oberfläche bietet noch keine KI-Schaltflächen.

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

Die Tests laufen ohne Internet und ohne API-Schlüssel. Sie prüfen `ki.cjs`, die ausgelagerten Beispielvideos und das Effektmodul `effekte6.js` (Kamera, Partikel, Licht, Buchstaben, Übergänge, Vorlagenprüfung). Seit 6.2 auch `versionen62.js` (Aufbewahrung, Zerlegen und Zusammensetzen), `sicherung62.cjs` und die Schnittversionen in `schnitt.cjs`. Diese Tests arbeiten über `KODINI_DATEN` in einem temporären Ordner und lassen `StudioDaten` unberührt.

## Arbeiten mit Git

- Nie einchecken: `.env`, `Videos\`, `StudioDaten\`. Dafür sorgt `.gitignore`.
- Vor jedem Commit `git status` prüfen.
- Eigene Szenen liegen im Browserprofil (IndexedDB) und nicht im Repo. Sicherung über „Aktuellen Stand exportieren“ als `.kodini`-Datei.
- `Videos\` und `StudioDaten\` weiterhin gemeinsam und getrennt vom Repo sichern.

Die Bedienung der einzelnen Etappen steht in `Anleitung.txt`.
