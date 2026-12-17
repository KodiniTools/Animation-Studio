'use strict';
/**
 * Kodini Animation Studio · Etappe 6.0 · KI-Grundgerüst
 *
 * Leitet Textanfragen des Studios an die Claude API weiter. Der API-Schlüssel
 * bleibt auf diesem Rechner: Er steht in der Datei .env neben server.cjs und
 * wird nie an den Browser gesendet.
 *
 * Routen
 *   GET  /ki/status  → { bereit, modell, apiVersion, ordner }  (ordner: wo die .env erwartet wird)
 *   POST /ki/marke   Etappe 10.1 · Inhalt { domain, foto? } → { text, profil, mitFoto, modell, stopp, tokens }
 *   POST /ki/text    → { text, modell, stopp, tokens: { ein, aus } }
 *        Kopfzeilen: Content-Type: application/json, X-Studio: 6
 *        Inhalt:     { prompt, system?, maxTokens? }
 *
 * Etappe 8.2 und 8.3 · KI-Assistent im Szeneneditor (Regeln in ki82.js)
 *   POST /ki/szene   → { text, aenderungen, modell, stopp, tokens: { ein, aus } }
 *        Inhalt:     { art, anweisung, szene, verlauf, ebene, bild?, modus? }
 *        art „erstellen“ (8.3) baut eine ganze Szene, modus = ergaenzen | ersetzen
 *        Die Antwort der KI ist eine geprüfte Änderungsliste, nie fertige Szenendaten.
 *   GET | PUT | DELETE /ki/verlauf/<Szenen-ID>   Gesprächsverlauf als Datei unter StudioDaten/KI
 *
 * Etappe 14.0 · Claude verändert eine geöffnete Blender-Szene (Regeln in blender140.js)
 *   POST /ki/blender → { text, aenderungen, abgelehnt, modell, stopp, tokens }
 *   POST /ki/blenderneu → { text, plan, abgelehnt, hinweise, modell, stopp, tokens }  (Etappe 14.1)
 *   POST /ki/blenderpython → { text, name, skript, verstoesse, modell, stopp, tokens }  (Etappe 14.3)
 *        Inhalt:     { datei, szene, anweisung, verlauf, aktiv }
 *        Die Szene liest der Server selbst (blender120.cjs), sie kommt nie von der Seite.
 *        Die Antwort ist eine geprüfte Liste fester Anweisungen, nie Python.
 *
 * Keine npm-Pakete. Benötigt Node.js ab Version 20 (eingebautes fetch).
 */
const fs = require('node:fs');
const path = require('node:path');

const K82 = require('./ki82.js');
const M100 = require('./marke100.js');
const B140 = require('./blender140.js');
const B141 = require('./blender141.js');
const B143 = require('./blender143.js');
const web100 = require('./web100.cjs');
const fsMarke = require('node:fs');

const ENV_DATEI = path.join(__dirname, '.env');
const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2026-10-21';
const STANDARD_MODELL = 'claude-sonnet-5-5';
// Modell je Aufgabe: Kleine, eng umrissene Aufgaben (bisher: Änderungen an einer Blender-Szene, /ki/blender) gehen an ein
// günstigeres Modell. Skripte, Entwürfe und der Szeneneditor bleiben beim Hauptmodell. KODINI_KI_MODELL_KLEIN in .env stellt
// es um; derselbe Name wie das Hauptmodell schaltet die Aufteilung ab.
const STANDARD_MODELL_KLEIN = 'claude-haiku-5-5';
const GRENZEN = Object.freeze({
  prompt: 20000, // Zeichen
  system: 8000, // Zeichen
  inhalt: 200000, // Bytes der Anfrage an das Studio
  maxTokens: 4096,
  standardTokens: 1024,
  wartezeitMs: 60000,
  // Etappe 8.2, nur für /ki/szene und /ki/verlauf
  szeneInhalt: 1000000, // Bytes, mit Vorschaubild
  szeneTokens: 8000,
  szeneWartezeitMs: 120000,
  // Skript-Länge: 16000 reichten nicht. Die Grenze gilt für Nachdenken und Skript zusammen; ein Skript von 40000 Zeichen
  // braucht allein rund 13000 Tokens. Abgerechnet wird der tatsächliche Verbrauch, nicht die Grenze.
  skriptTokens: 32000,
  skriptWartezeitMs: 600000,
  // Etappe 8.3, nur für die Aufgabe „erstellen“ (ganze Szene aus Text)
  erstellenTokens: 16000,
  erstellenWartezeitMs: 180000,
  verlaufEintraege: 200,
});
const verlaufOrdner = () => path.join(process.env.KODINI_DATEN || path.join(__dirname, 'StudioDaten'), 'KI');
const SZENEN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Liest KEY=WERT-Zeilen. Kommentare (#), Leerzeilen, „export “ und einfache
 * oder doppelte Anführungszeichen um den Wert werden verstanden.
 * @param {string} text Inhalt einer .env-Datei
 * @returns {Record<string,string>}
 */
function leseEnv(text) {
  const werte = {};
  for (const roh of String(text).replace(/^﻿/, '').split(/\r?\n/)) {
    const zeile = roh.trim();
    if (!zeile || zeile.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(zeile);
    if (!m) continue;
    let wert = m[2].trim();
    const q = wert[0];
    if ((q === '"' || q === "'") && wert.length >= 2 && wert.endsWith(q)) wert = wert.slice(1, -1);
    werte[m[1]] = wert;
  }
  return werte;
}

/**
 * Text einer .env-Datei. Windows-Werkzeuge speichern sie gelegentlich als UTF-16 (zum Beispiel PowerShell mit «>»);
 * als UTF-8 gelesen wäre dann keine Zeile erkennbar.
 */
function liesText(datei) {
  const b = fs.readFileSync(datei);
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return b.subarray(2).toString('utf16le');
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return Buffer.from(b.subarray(2)).swap16().toString('utf16le');
  return b.toString('utf8');
}

/**
 * Etappe 14.1.3 · Warum kein Schlüssel da ist, in Worten und ohne den Schlüssel: Datei fehlt (mit ähnlich
 * benannten Dateien im Ordner, etwa «.env.txt»), Zeile fehlt oder Zeile leer. Leer, wenn ein Schlüssel da ist.
 * @returns {{zustand:'ok'|'fehlt'|'ohne'|'leer'|'unlesbar', text:string}}
 */
function envStand(umgebung = process.env, datei = ENV_DATEI) {
  if (String(umgebung.ANTHROPIC_API_KEY || '').trim()) return { zustand: 'ok', text: '' };
  const ordner = path.dirname(datei), name = path.basename(datei);
  let text;
  try { text = liesText(datei); } catch (e) {
    if (e.code !== 'ENOENT') return { zustand: 'unlesbar', text: 'Die Datei ' + datei + ' lässt sich nicht lesen (' + String(e.code || 'Fehler') + ').' };
    let aehnlich = [];
    try { aehnlich = fs.readdirSync(ordner).filter((n) => /^\.?env([. _-]|$)/i.test(n) && n !== name && n !== '.env.beispiel').slice(0, 4); } catch { /* Ordner nicht lesbar */ }
    return { zustand: 'fehlt', text: 'Im Ordner ' + ordner + ' gibt es keine Datei mit dem Namen ' + name + '.' + (aehnlich.length ? ' Dort liegt aber «' + aehnlich.join('», «') + '». Die Datei muss genau ' + name + ' heissen, ohne weitere Endung wie .txt (im Explorer «Ansicht, Dateinamenerweiterungen» einschalten).' : ' Sie ist in keinem ZIP enthalten und wird bei einem Update weder angelegt noch ersetzt.') };
  }
  const werte = leseEnv(text);
  if (!Object.hasOwn(werte, 'ANTHROPIC_API_KEY')) return { zustand: 'ohne', text: 'Die Datei ' + datei + ' ist vorhanden, enthält aber keine Zeile, die mit ANTHROPIC_API_KEY= beginnt (steht ein # davor, ist die Zeile nur ein Kommentar).' };
  if (!werte.ANTHROPIC_API_KEY.trim()) return { zustand: 'leer', text: 'Die Datei ' + datei + ' ist vorhanden, aber hinter ANTHROPIC_API_KEY= steht kein Schlüssel.' };
  return { zustand: 'ok', text: '' };
}

/**
 * Ermittelt Schlüssel und Modell. Umgebungsvariablen haben Vorrang vor .env.
 * Die Datei wird bei jedem Aufruf gelesen. Ein neuer Schlüssel gilt daher
 * ohne Neustart des Studios.
 * @param {NodeJS.ProcessEnv} [umgebung]
 * @param {string} [datei]
 * @returns {{key:string, modell:string, modellKlein:string}}
 */
function einstellungen(umgebung = process.env, datei = ENV_DATEI) {
  let ausDatei = {};
  try {
    ausDatei = leseEnv(liesText(datei));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('KI: .env nicht lesbar:', e.message);
  }
  const wert = (name) => String(umgebung[name] || ausDatei[name] || '').trim();
  const modell = wert('KODINI_KI_MODELL'), klein = wert('KODINI_KI_MODELL_KLEIN');
  const gueltig = (m) => /^[a-z0-9][a-z0-9.-]{2,79}$/.test(m);
  return {
    key: wert('ANTHROPIC_API_KEY'),
    modell: gueltig(modell) ? modell : STANDARD_MODELL,
    modellKlein: gueltig(klein) ? klein : STANDARD_MODELL_KLEIN,
  };
}

/** Fehler mit HTTP-Status und einer Meldung, die der Nutzer sehen darf. */
class KiFehler extends Error {
  constructor(status, meldung) {
    super(meldung);
    this.status = status;
  }
}

/**
 * Prüft den Inhalt von POST /ki/text.
 * @param {unknown} daten
 * @returns {{prompt:string, system:string, maxTokens:number}}
 */
function pruefe(daten) {
  if (!daten || typeof daten !== 'object' || Array.isArray(daten)) throw new KiFehler(400, 'Anfrage ungültig.');
  const { prompt, system = '', maxTokens = GRENZEN.standardTokens } = daten;
  if (typeof prompt !== 'string' || !prompt.trim()) throw new KiFehler(400, 'Text fehlt.');
  if (prompt.length > GRENZEN.prompt) throw new KiFehler(400, 'Text zu lang (maximal ' + GRENZEN.prompt + ' Zeichen).');
  if (typeof system !== 'string' || system.length > GRENZEN.system) throw new KiFehler(400, 'Vorgabe zu lang.');
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > GRENZEN.maxTokens) throw new KiFehler(400, 'Antwortlänge ungültig.');
  return { prompt, system: system.trim(), maxTokens };
}

/** Übersetzt einen Fehlerstatus der Claude API in eine verständliche Meldung. */
function meldungZu(status) {
  if (status === 401 || status === 403) return 'API-Schlüssel abgelehnt. Datei .env prüfen.';
  if (status === 402) return 'Kein Guthaben im Claude-Konto.';
  if (status === 404) return 'Modell unbekannt. KODINI_KI_MODELL in .env prüfen.';
  if (status === 413) return 'Anfrage zu gross für die Claude API.';
  if (status === 429) return 'Limit der Claude API erreicht. Später erneut versuchen.';
  if (status >= 500) return 'Claude API vorübergehend nicht verfügbar.';
  return 'Claude API hat die Anfrage abgelehnt.';
}

/**
 * Erzeugt den Routen-Handler. Die Parameter dienen den Tests.
 * @param {object} [o]
 * @param {typeof fetch} [o.fetch]
 * @param {() => {key:string, modell:string}} [o.konfig]
 * @param {number} [o.wartezeitMs]
 */
function erstelle({ fetch: hole = globalThis.fetch, konfig = einstellungen, wartezeitMs = GRENZEN.wartezeitMs, blenderSzene = (datei, szene) => require('./blender120.cjs').szeneBekannt(datei, szene), blenderBilder = () => require('./blender120.cjs').bilder() } = {}) {
  let aktiv = false;

  /**
   * Sendet eine Anfrage an die Claude API. Es läuft immer nur eine.
   * @param {(modell:string)=>object} rumpf Baut den Rumpf der Anfrage
   * @param {{wartezeit?:number, abbruch?:AbortSignal, genau?:boolean, klein?:boolean}} [o] genau: Ablehnungsgrund der API in der
   *   Meldung nennen. klein: zuerst das kleine Modell fragen; lehnt die API die Anfrage mit diesem Modell ab (Modell unbekannt,
   *   kein Zugriff, Anfrageform nicht unterstützt), geht dieselbe Anfrage einmal an das Hauptmodell.
   */
  async function sendeAnApi(rumpf, { wartezeit = wartezeitMs, abbruch = null, genau = false, klein = false } = {}) {
    const k = konfig(), key = k.key, haupt = k.modell;
    const modelle = klein && k.modellKlein && k.modellKlein !== haupt ? [k.modellKlein, haupt] : [haupt];
    if (!key) throw new KiFehler(503, 'Kein API-Schlüssel hinterlegt. Datei .env anlegen.');
    if (aktiv) throw new KiFehler(409, 'Es läuft bereits eine KI-Anfrage.');
    aktiv = true;
    try {
     for (const modell of modelle) {
      let antwort;
      try {
        antwort = await hole(API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'anthropic-version': API_VERSION,
            Authorization: 'Bearer ' + key,
          },
          body: JSON.stringify(rumpf(modell)),
          signal: abbruch ? AbortSignal.any([AbortSignal.timeout(wartezeit), abbruch]) : AbortSignal.timeout(wartezeit),
        });
      } catch (e) {
        if (abbruch?.aborted) throw new KiFehler(499, 'KI-Anfrage abgebrochen.');
        if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw new KiFehler(504, 'Claude API antwortet nicht rechtzeitig.');
        console.error('KI: Verbindung fehlgeschlagen:', e?.cause?.code || e?.message);
        throw new KiFehler(502, 'Keine Verbindung zur Claude API. Internet prüfen.');
      }
      let daten = null;
      try {
        daten = await antwort.json();
      } catch {
        /* kein JSON: wird unten als Fehler behandelt */
      }
      if (!antwort.ok) {
        console.error('KI: Claude API', antwort.status, modell, daten?.error?.type || '', daten?.error?.message || '');
        if (modell !== haupt && [400, 403, 404].includes(antwort.status)) continue; // kleines Modell abgelehnt: weiter mit dem Hauptmodell
        const grund = genau && antwort.status === 400 && typeof daten?.error?.message === 'string' ? ' Grund: ' + daten.error.message.slice(0, 200) : '';
        throw new KiFehler(502, meldungZu(antwort.status) + grund);
      }
      if (!daten || !Array.isArray(daten.content)) throw new KiFehler(502, 'Unerwartete Antwort der Claude API.');
      return { daten, modell };
     }
     throw new KiFehler(502, 'Unerwartete Antwort der Claude API.'); // nie erreicht: das Hauptmodell wirft oder liefert
    } finally {
      aktiv = false;
    }
  }

  const textAus = (daten) => daten.content.filter((b) => b?.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('');

  async function frage({ prompt, system, maxTokens }) {
    const { daten, modell } = await sendeAnApi((m) => ({
      model: m,
      max_tokens: maxTokens,
      ...(system ? { system } : {}),
      messages: [{ role: 'user', content: prompt }],
    }));
    return {
      text: textAus(daten),
      modell: typeof daten.model === 'string' ? daten.model : modell,
      stopp: daten.stop_reason ?? null,
      tokens: { ein: daten.usage?.input_tokens ?? null, aus: daten.usage?.output_tokens ?? null },
    };
  }

  /**
   * Etappe 8.2: Anweisung zur Szene. Die Antwort ist eine Änderungsliste in fester Form.
   * Bei abgeschnittener oder abgelehnter Antwort bleibt die Liste leer, `stopp` nennt den Grund.
   */
  async function frageSzene(a, abbruch) {
    const inhalt = [], besser = a.art === 'verbessern', gross = a.art === 'erstellen' || a.art === 'abschnitt' || besser;
    if (a.bild) inhalt.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: a.bild } });
    inhalt.push({ type: 'text', text: K82.nachricht({ ...a, bild: Boolean(a.bild) }) });
    const { daten, modell } = await sendeAnApi((m) => ({
      model: m,
      max_tokens: gross ? GRENZEN.erstellenTokens : GRENZEN.szeneTokens,
      system: [{ type: 'text', text: K82.systemText(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: inhalt }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: besser ? K82.SCHEMA_BESSER : K82.SCHEMA } },
    }), { wartezeit: wartezeitMs * ((gross ? GRENZEN.erstellenWartezeitMs : GRENZEN.szeneWartezeitMs) / GRENZEN.wartezeitMs), abbruch, genau: true });
    const u = daten.usage || {};
    const ein = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
    const aus = { text: '', aenderungen: [], modell: typeof daten.model === 'string' ? daten.model : modell, stopp: daten.stop_reason ?? null, tokens: { ein, aus: u.output_tokens ?? null } };
    if (aus.stopp === 'refusal' || aus.stopp === 'max_tokens') return aus;
    try {
      if (besser) {
        // Etappe 9.3: Vorschläge mit je eigener Liste. In der Stufe Assistent bleiben es reine Hinweise.
        const b = K82.leseBesser(textAus(daten));
        aus.text = b.antwort;
        aus.vorschlaege = b.vorschlaege.map((v) => (a.stufe === 'assistent' ? { ...v, aenderungen: [] } : v));
        aus.gekuerzt = b.gekuerzt;
        return aus;
      }
      const gelesen = K82.leseAntwort(textAus(daten));
      aus.text = gelesen.antwort;
      // Stufe Assistent berät nur: Eine trotzdem gelieferte Liste wird nicht weitergegeben.
      aus.aenderungen = a.stufe === 'assistent' ? [] : gelesen.aenderungen;
    } catch (e) {
      console.error('KI: Antwort nicht lesbar:', e.message);
      throw new KiFehler(502, e instanceof K82.KiRegelFehler ? e.message : 'Die Antwort der KI ist nicht lesbar.');
    }
    return aus;
  }

  /**
   * Etappe 9.1: Planende Aufgabe des KI-Regisseurs. Die Antwort ist eine Liste von Abschnitten für das Drehbuch.
   * Bei der Aufgabe ideen und in der Stufe Assistent bleibt die Liste leer, auch wenn die KI eine liefert.
   */
  async function frageRegie(a, abbruch) {
    const { daten, modell } = await sendeAnApi((m) => ({
      model: m,
      max_tokens: GRENZEN.szeneTokens,
      system: [{ type: 'text', text: K82.systemRegie(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: [{ type: 'text', text: K82.nachrichtRegie(a) }] }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: K82.SCHEMA_REGIE } },
    }), { wartezeit: wartezeitMs * (GRENZEN.szeneWartezeitMs / GRENZEN.wartezeitMs), abbruch, genau: true });
    const u = daten.usage || {};
    const ein = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
    const aus = { text: '', abschnitte: [], modell: typeof daten.model === 'string' ? daten.model : modell, stopp: daten.stop_reason ?? null, tokens: { ein, aus: u.output_tokens ?? null } };
    if (aus.stopp === 'refusal' || aus.stopp === 'max_tokens') return aus;
    try {
      const gelesen = K82.leseRegie(textAus(daten));
      aus.text = gelesen.antwort;
      aus.abschnitte = a.stufe === 'assistent' || a.aufgabe === 'ideen' ? [] : gelesen.abschnitte;
    } catch (e) {
      console.error('KI: Antwort nicht lesbar:', e.message);
      throw new KiFehler(502, e instanceof K82.KiRegelFehler ? e.message : 'Die Antwort der KI ist nicht lesbar.');
    }
    return aus;
  }

  /**
   * Etappe 14.0: Wunsch zu einer geöffneten Blender-Szene. Die Antwort ist eine Liste fester Anweisungen,
   * geprüft gegen die Szene, wie sie der Server gelesen hat. Ungültige Anweisungen stehen mit Grund in `abgelehnt`.
   */
  /** Etappe 14.1 · Entwurf einer neuen Blender-Szene aus festen Bausteinen (Regeln in blender141.js). */
  async function frageBlenderNeu(a, abbruch) {
    // Eigene Bilder: Welche es gibt, sagt der Server (nie die Seite). Claude erfährt Namen und Masse, keine Pfade.
    const bilder = blenderBilder().map((b) => ({ name: b.name, breite: b.breite, hoehe: b.hoehe, transparent: b.transparent }));
    if (a.plan) { try { a = { ...a, plan: B141.pruefe(a.plan, bilder) }; } catch (e) { throw new KiFehler(400, e instanceof B141.BlenderRegelFehler ? e.message : 'Der Entwurf ist nicht lesbar.'); } }
    const { daten, modell } = await sendeAnApi((m) => ({
      model: m,
      max_tokens: GRENZEN.szeneTokens,
      system: [{ type: 'text', text: B141.systemText(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: [{ type: 'text', text: B141.nachricht({ ...a, bilder }) }] }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: B141.SCHEMA } },
    }), { wartezeit: wartezeitMs * (GRENZEN.szeneWartezeitMs / GRENZEN.wartezeitMs), abbruch, genau: true });
    const u = daten.usage || {};
    const ein = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
    const aus = { text: '', plan: null, abgelehnt: [], hinweise: [], modell: typeof daten.model === 'string' ? daten.model : modell, stopp: daten.stop_reason ?? null, tokens: { ein, aus: u.output_tokens ?? null } };
    if (aus.stopp === 'refusal' || aus.stopp === 'max_tokens') return aus;
    try {
      const g = B141.leseAntwort(textAus(daten), bilder);
      aus.text = g.antwort; aus.plan = g.plan; aus.abgelehnt = g.abgelehnt; aus.hinweise = g.hinweise;
    } catch (e) {
      console.error('KI: Antwort nicht lesbar:', e.message);
      throw new KiFehler(502, e instanceof B141.BlenderRegelFehler ? e.message : 'Die Antwort der KI ist nicht lesbar.');
    }
    return aus;
  }

  /**
   * Etappe 14.3 · Claude schreibt ein Python-Skript für eine neue Blender-Szene (Regeln in blender143.js).
   * Der Server führt hier nichts aus: Die Antwort ist Text, vorgeprüft; Verstösse stehen in `verstoesse`.
   */
  async function frageBlenderPython(a, abbruch) {
    const { daten, modell } = await sendeAnApi((m) => ({
      model: m,
      max_tokens: GRENZEN.skriptTokens,
      system: [{ type: 'text', text: B143.systemText(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: [{ type: 'text', text: B143.nachricht(a) }] }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: B143.SCHEMA } },
    }), { wartezeit: wartezeitMs * (GRENZEN.skriptWartezeitMs / GRENZEN.wartezeitMs), abbruch, genau: true });
    const u = daten.usage || {};
    const ein = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
    const aus = { text: '', name: '', skript: null, verstoesse: [], modell: typeof daten.model === 'string' ? daten.model : modell, stopp: daten.stop_reason ?? null, tokens: { ein, aus: u.output_tokens ?? null } };
    if (aus.stopp === 'refusal' || aus.stopp === 'max_tokens') return aus;
    try {
      const g = B143.leseAntwort(textAus(daten));
      aus.text = g.antwort; aus.name = g.name; aus.skript = g.skript; aus.verstoesse = g.verstoesse;
    } catch (e) {
      console.error('KI: Antwort nicht lesbar:', e.message);
      throw new KiFehler(502, e instanceof B143.SkriptRegelFehler ? e.message : 'Die Antwort der KI ist nicht lesbar.');
    }
    return aus;
  }

  async function frageBlender(a, abbruch) {
    const szene = blenderSzene(a.datei, a.szene);
    if (!szene) throw new KiFehler(400, 'Die Datei wurde geändert oder noch nicht geöffnet. Bitte das Projekt neu öffnen.');
    let aktiv;
    try { aktiv = B140.pruefe(a.aktiv, szene); } catch (e) { throw new KiFehler(400, e instanceof B140.BlenderRegelFehler ? e.message : 'Die aktiven Anweisungen sind nicht lesbar.'); }
    const { daten, modell } = await sendeAnApi((m) => ({
      model: m,
      max_tokens: GRENZEN.szeneTokens,
      system: [{ type: 'text', text: B140.systemText(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: [{ type: 'text', text: B140.nachricht({ szene, anweisung: a.anweisung, verlauf: a.verlauf, aktiv }) }] }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: B140.SCHEMA } },
    }), { wartezeit: wartezeitMs * (GRENZEN.szeneWartezeitMs / GRENZEN.wartezeitMs), abbruch, genau: true, klein: true });
    const u = daten.usage || {};
    const ein = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
    const aus = { text: '', aenderungen: [], abgelehnt: [], modell: typeof daten.model === 'string' ? daten.model : modell, stopp: daten.stop_reason ?? null, tokens: { ein, aus: u.output_tokens ?? null } };
    if (aus.stopp === 'refusal' || aus.stopp === 'max_tokens') return aus;
    try {
      const g = B140.leseAntwort(textAus(daten), szene);
      aus.text = g.antwort; aus.aenderungen = g.aenderungen; aus.abgelehnt = g.abgelehnt;
    } catch (e) {
      console.error('KI: Antwort nicht lesbar:', e.message);
      throw new KiFehler(502, e instanceof B140.BlenderRegelFehler ? e.message : 'Die Antwort der KI ist nicht lesbar.');
    }
    return aus;
  }

  /** Etappe 9.4 · „Neues Projekt erstellen“: Claude plant einen Film aus mehreren Szenen. Angelegt wird erst in der Oberfläche. */
  async function frageFilm(a, abbruch) {
    const { daten, modell } = await sendeAnApi((m) => ({
      model: m,
      max_tokens: GRENZEN.szeneTokens,
      system: [{ type: 'text', text: K82.systemFilm(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: [{ type: 'text', text: K82.nachrichtFilm(a) }] }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: K82.SCHEMA_FILM } },
    }), { wartezeit: wartezeitMs * (GRENZEN.szeneWartezeitMs / GRENZEN.wartezeitMs), abbruch, genau: true });
    const u = daten.usage || {};
    const ein = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
    const aus = { text: '', titel: '', szenen: [], modell: typeof daten.model === 'string' ? daten.model : modell, stopp: daten.stop_reason ?? null, tokens: { ein, aus: u.output_tokens ?? null } };
    if (aus.stopp === 'refusal' || aus.stopp === 'max_tokens') return aus;
    try {
      const gelesen = K82.leseFilm(textAus(daten));
      aus.text = gelesen.antwort;
      if (a.stufe !== 'assistent') { aus.titel = gelesen.titel; aus.szenen = gelesen.szenen; }
    } catch (e) {
      console.error('KI: Antwort nicht lesbar:', e.message);
      throw new KiFehler(502, e instanceof K82.KiRegelFehler ? e.message : 'Die Antwort der KI ist nicht lesbar.');
    }
    return aus;
  }

  /**
   * Etappe 10.1 · Markenprofil: Claude beschreibt die Marke aus der Markendatei und, wenn vorhanden, dem Bildschirmfoto.
   * Texte und Foto der Website gehen als Daten mit; das geprüfte Profil wird in der Ablage gespeichert.
   */
  async function frageMarke(a, abbruch) {
    const marke = web100.liesMarke(a.domain);
    if (!marke) throw new KiFehler(404, 'Zu dieser Domain ist nichts abgelegt. Bitte zuerst die Website abrufen.');
    const inhalt = [];
    let mitFoto = false;
    if (a.foto && marke.foto) {
      try {
        const bild = fsMarke.readFileSync(require('node:path').join(web100.verzeichnis(marke.domain), marke.foto.datei));
        const mass = M100.bildMass(bild);
        if (mass && mass.typ === 'png' && bild.length <= M100.PROFIL.fotoBytes) { inhalt.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: bild.toString('base64') } }); mitFoto = true; }
      } catch { /* ohne Foto weiter */ }
    }
    inhalt.push({ type: 'text', text: M100.nachrichtProfil(marke, mitFoto) });
    const { daten, modell } = await sendeAnApi((m) => ({
      model: m,
      max_tokens: M100.PROFIL.tokens,
      system: [{ type: 'text', text: M100.systemProfil(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: inhalt }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: M100.SCHEMA_PROFIL } },
    }), { wartezeit: wartezeitMs * (GRENZEN.szeneWartezeitMs / GRENZEN.wartezeitMs), abbruch, genau: true });
    const u = daten.usage || {};
    const ein = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0);
    const aus = { text: '', profil: null, mitFoto, modell: typeof daten.model === 'string' ? daten.model : modell, stopp: daten.stop_reason ?? null, tokens: { ein, aus: u.output_tokens ?? null } };
    if (aus.stopp === 'refusal' || aus.stopp === 'max_tokens') return aus;
    try {
      const gelesen = M100.leseProfil(textAus(daten));
      aus.text = gelesen.antwort;
      aus.profil = web100.speichereProfil(marke.domain, { ...gelesen.profil, modell: aus.modell, zeit: Date.now(), mitFoto, tokens: aus.tokens }).profil;
    } catch (e) {
      console.error('KI: Markenprofil nicht lesbar:', e.message);
      throw new KiFehler(e.status === 404 ? 404 : 502, e instanceof M100.MarkeFehler || e.status === 404 ? e.message : 'Die Antwort der KI ist nicht lesbar.');
    }
    return aus;
  }

  /** Liest den Rumpf einer Anfrage als JSON, mit Grössengrenze. */
  async function leseJson(req, grenze) {
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) throw new KiFehler(415, 'JSON erwartet.');
    if (Number(req.headers['content-length']) > grenze) throw new KiFehler(413, 'Anfrage zu gross.');
    const teile = [];
    let bytes = 0;
    for await (const teil of req) {
      bytes += teil.length;
      if (bytes <= grenze) teile.push(teil);
      else teile.length = 0;
    }
    if (bytes > grenze) throw new KiFehler(413, 'Anfrage zu gross.');
    try {
      return JSON.parse(Buffer.concat(teile).toString('utf8'));
    } catch {
      throw new KiFehler(400, 'Anfrage ist kein gültiges JSON.');
    }
  }

  /** Prüft die Einträge eines Gesprächsverlaufs und gibt eine bereinigte Kopie zurück. */
  function pruefeVerlauf(d) {
    if (!d || !Array.isArray(d.eintraege) || d.eintraege.length > GRENZEN.verlaufEintraege) throw new KiFehler(400, 'Verlauf ungültig.');
    const zahl = (n) => (Number.isFinite(n) && n >= 0 ? n : null);
    return d.eintraege.map((e) => {
      if (!e || typeof e !== 'object' || !['du', 'ki', 'notiz', 'fehler'].includes(e.rolle) || typeof e.text !== 'string' || e.text.length > 10000) throw new KiFehler(400, 'Verlauf ungültig.');
      return { rolle: e.rolle, text: e.text, zeit: zahl(e.zeit), ein: zahl(e.ein), aus: zahl(e.aus) };
    });
  }

  async function verlauf(req, id) {
    const datei = path.join(verlaufOrdner(), id + '.json');
    if (req.method === 'GET') {
      try {
        return { eintraege: pruefeVerlauf(JSON.parse(fs.readFileSync(datei, 'utf8'))) };
      } catch (e) {
        if (e.code !== 'ENOENT') console.error('KI: Verlauf nicht lesbar:', e.message);
        return { eintraege: [] };
      }
    }
    if (req.method === 'DELETE') {
      fs.rmSync(datei, { force: true });
      return { eintraege: [] };
    }
    const eintraege = pruefeVerlauf(await leseJson(req, GRENZEN.szeneInhalt));
    fs.mkdirSync(verlaufOrdner(), { recursive: true });
    const tmp = datei + '.' + process.pid + '.part';
    try {
      fs.writeFileSync(tmp, JSON.stringify({ version: 1, eintraege }));
      fs.renameSync(tmp, datei);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    return { gespeichert: eintraege.length };
  }

  /**
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   * @param {string} url Eigene Adresse des Studios, z. B. http://127.0.0.1:17480
   * @returns {Promise<boolean>} true, wenn die Anfrage hier beantwortet wurde
   */
  return async function ki(req, res, url) {
    const route = req.url.split('?')[0];
    if (!route.startsWith('/ki/')) return false;
    const sende = (daten, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(daten));
      return true;
    };
    try {
      if (route === '/ki/status') {
        if (req.method !== 'GET') return sende({ error: 'Methode nicht erlaubt.' }, 405);
        const { key, modell, modellKlein } = konfig();
        // ordner: Hier sucht dieser Server die .env. Hilft, wenn das Studio aus einem anderen Ordner läuft als gedacht.
        // grund: nur ohne Schlüssel, sagt in Worten, was an der .env nicht stimmt (nie den Schlüssel selbst).
        return sende({ bereit: Boolean(key), modell, ...(modellKlein ? { modellKlein } : {}), apiVersion: API_VERSION, ordner: path.dirname(ENV_DATEI), ...(key ? {} : { grund: envStand().text }) });
      }
      const lokal = req.headers.origin === url && req.headers['x-studio'] === '6';
      if (route.startsWith('/ki/verlauf/')) {
        const id = route.slice(12);
        if (!SZENEN_ID.test(id)) return sende({ error: 'Szene unbekannt.' }, 400);
        if (!['GET', 'PUT', 'DELETE'].includes(req.method)) return sende({ error: 'Methode nicht erlaubt.' }, 405);
        if (req.method !== 'GET' && !lokal) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
        return sende(await verlauf(req, id));
      }
      if (route === '/ki/marke') {
        if (req.method !== 'POST') return sende({ error: 'Methode nicht erlaubt.' }, 405);
        if (!lokal) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
        const rumpf = await leseJson(req, 2000);
        const d = rumpf && typeof rumpf === 'object' && typeof rumpf.domain === 'string' && M100.HOST.test(rumpf.domain) ? rumpf.domain : '';
        if (!d) return sende({ error: 'Bitte eine abgerufene Domain angeben.' }, 400);
        const abbruch = new AbortController();
        res.on('close', () => { if (!res.writableEnded) abbruch.abort(); });
        return sende(await frageMarke({ domain: d, foto: rumpf.foto !== false }, abbruch.signal));
      }
      if (route === '/ki/blenderpython') {
        if (req.method !== 'POST') return sende({ error: 'Methode nicht erlaubt.' }, 405);
        if (!lokal) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
        let anfrage;
        try { anfrage = B143.pruefeAnfrage(await leseJson(req, 150000)); } catch (e) {
          if (e instanceof B143.SkriptRegelFehler) throw new KiFehler(400, e.message);
          throw e;
        }
        const abbruch = new AbortController();
        res.on('close', () => { if (!res.writableEnded) abbruch.abort(); });
        return sende(await frageBlenderPython(anfrage, abbruch.signal));
      }
      if (route === '/ki/blenderneu') {
        if (req.method !== 'POST') return sende({ error: 'Methode nicht erlaubt.' }, 405);
        if (!lokal) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
        let anfrage;
        try { anfrage = B141.pruefeAnfrage(await leseJson(req, 100000)); } catch (e) {
          if (e instanceof B141.BlenderRegelFehler) throw new KiFehler(400, e.message);
          throw e;
        }
        const abbruch = new AbortController();
        res.on('close', () => { if (!res.writableEnded) abbruch.abort(); });
        return sende(await frageBlenderNeu(anfrage, abbruch.signal));
      }
      if (route === '/ki/blender') {
        if (req.method !== 'POST') return sende({ error: 'Methode nicht erlaubt.' }, 405);
        if (!lokal) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
        let anfrage;
        try { anfrage = B140.pruefeAnfrage(await leseJson(req, 100000)); } catch (e) {
          if (e instanceof B140.BlenderRegelFehler) throw new KiFehler(400, e.message);
          throw e;
        }
        const abbruch = new AbortController();
        res.on('close', () => { if (!res.writableEnded) abbruch.abort(); });
        return sende(await frageBlender(anfrage, abbruch.signal));
      }
      if (route === '/ki/szene' || route === '/ki/regie' || route === '/ki/film') {
        const regie = route === '/ki/regie', film = route === '/ki/film';
        if (req.method !== 'POST') return sende({ error: 'Methode nicht erlaubt.' }, 405);
        if (!lokal) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
        let anfrage;
        try {
          const rumpf = await leseJson(req, GRENZEN.szeneInhalt);
          anfrage = film ? K82.pruefeFilmAnfrage(rumpf) : regie ? K82.pruefeRegieAnfrage(rumpf) : K82.pruefeAnfrage(rumpf);
        } catch (e) {
          if (e instanceof K82.KiRegelFehler) throw new KiFehler(400, e.message);
          throw e;
        }
        // Bricht der Browser ab, endet auch die Anfrage an die Claude API.
        const abbruch = new AbortController();
        res.on('close', () => { if (!res.writableEnded) abbruch.abort(); });
        return sende(await (film ? frageFilm(anfrage, abbruch.signal) : regie ? frageRegie(anfrage, abbruch.signal) : frageSzene(anfrage, abbruch.signal)));
      }
      if (route !== '/ki/text') return sende({ error: 'Unbekannte KI-Funktion.' }, 404);
      if (req.method !== 'POST') return sende({ error: 'Methode nicht erlaubt.' }, 405);
      if (req.headers.origin !== url || req.headers['x-studio'] !== '6') return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
      if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) return sende({ error: 'JSON erwartet.' }, 415);
      if (Number(req.headers['content-length']) > GRENZEN.inhalt) return sende({ error: 'Anfrage zu gross.' }, 413);
      const teile = [];
      let bytes = 0;
      // Zu grosse Anfragen ohne Längenangabe werden zu Ende gelesen, aber nicht
      // gespeichert. So erhält der Browser eine saubere Antwort statt eines Abbruchs.
      for await (const teil of req) {
        bytes += teil.length;
        if (bytes <= GRENZEN.inhalt) teile.push(teil);
        else teile.length = 0;
      }
      if (bytes > GRENZEN.inhalt) return sende({ error: 'Anfrage zu gross.' }, 413);
      let daten;
      try {
        daten = JSON.parse(Buffer.concat(teile).toString('utf8'));
      } catch {
        return sende({ error: 'Anfrage ist kein gültiges JSON.' }, 400);
      }
      return sende(await frage(pruefe(daten)));
    } catch (e) {
      if (!(e instanceof KiFehler)) console.error('KI: unerwarteter Fehler:', e);
      if (res.headersSent) return true;
      return sende({ error: e instanceof KiFehler ? e.message : 'KI-Anfrage fehlgeschlagen.' }, e instanceof KiFehler ? e.status : 500);
    }
  };
}

module.exports = erstelle();
Object.assign(module.exports, { erstelle, leseEnv, einstellungen, envStand, pruefe, meldungZu, GRENZEN, API_URL, API_VERSION, STANDARD_MODELL, STANDARD_MODELL_KLEIN });
