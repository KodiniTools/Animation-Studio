'use strict';
/**
 * Kodini Animation Studio · Etappe 6.0 · KI-Grundgerüst
 *
 * Leitet Textanfragen des Studios an die Claude API weiter. Der API-Schlüssel
 * bleibt auf diesem Rechner: Er steht in der Datei .env neben server.cjs und
 * wird nie an den Browser gesendet.
 *
 * Routen
 *   GET  /ki/status  → { bereit, modell, apiVersion }
 *   POST /ki/text    → { text, modell, stopp, tokens: { ein, aus } }
 *        Kopfzeilen: Content-Type: application/json, X-Studio: 6
 *        Inhalt:     { prompt, system?, maxTokens? }
 *
 * Keine npm-Pakete. Benötigt Node.js ab Version 20 (eingebautes fetch).
 */
const fs = require('node:fs');
const path = require('node:path');

const ENV_DATEI = path.join(__dirname, '.env');
const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2026-10-21';
const STANDARD_MODELL = 'claude-sonnet-5-5';
const GRENZEN = Object.freeze({
  prompt: 20000, // Zeichen
  system: 8000, // Zeichen
  inhalt: 200000, // Bytes der Anfrage an das Studio
  maxTokens: 4096,
  standardTokens: 1024,
  wartezeitMs: 60000,
});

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
 * Ermittelt Schlüssel und Modell. Umgebungsvariablen haben Vorrang vor .env.
 * Die Datei wird bei jedem Aufruf gelesen. Ein neuer Schlüssel gilt daher
 * ohne Neustart des Studios.
 * @param {NodeJS.ProcessEnv} [umgebung]
 * @param {string} [datei]
 * @returns {{key:string, modell:string}}
 */
function einstellungen(umgebung = process.env, datei = ENV_DATEI) {
  let ausDatei = {};
  try {
    ausDatei = leseEnv(fs.readFileSync(datei, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('KI: .env nicht lesbar:', e.message);
  }
  const wert = (name) => String(umgebung[name] || ausDatei[name] || '').trim();
  const modell = wert('KODINI_KI_MODELL');
  return {
    key: wert('ANTHROPIC_API_KEY'),
    modell: /^[a-z0-9][a-z0-9.-]{2,79}$/.test(modell) ? modell : STANDARD_MODELL,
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
function erstelle({ fetch: hole = globalThis.fetch, konfig = einstellungen, wartezeitMs = GRENZEN.wartezeitMs } = {}) {
  let aktiv = false;

  async function frage({ prompt, system, maxTokens }) {
    const { key, modell } = konfig();
    if (!key) throw new KiFehler(503, 'Kein API-Schlüssel hinterlegt. Datei .env anlegen.');
    if (aktiv) throw new KiFehler(409, 'Es läuft bereits eine KI-Anfrage.');
    aktiv = true;
    try {
      let antwort;
      try {
        antwort = await hole(API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'anthropic-version': API_VERSION,
            Authorization: 'Bearer ' + key,
          },
          body: JSON.stringify({
            model: modell,
            max_tokens: maxTokens,
            ...(system ? { system } : {}),
            messages: [{ role: 'user', content: prompt }],
          }),
          signal: AbortSignal.timeout(wartezeitMs),
        });
      } catch (e) {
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
        console.error('KI: Claude API', antwort.status, daten?.error?.type || '', daten?.error?.message || '');
        throw new KiFehler(502, meldungZu(antwort.status));
      }
      if (!daten || !Array.isArray(daten.content)) throw new KiFehler(502, 'Unerwartete Antwort der Claude API.');
      return {
        text: daten.content.filter((b) => b?.type === 'text' && typeof b.text === 'string').map((b) => b.text).join(''),
        modell: typeof daten.model === 'string' ? daten.model : modell,
        stopp: daten.stop_reason ?? null,
        tokens: { ein: daten.usage?.input_tokens ?? null, aus: daten.usage?.output_tokens ?? null },
      };
    } finally {
      aktiv = false;
    }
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
        const { key, modell } = konfig();
        return sende({ bereit: Boolean(key), modell, apiVersion: API_VERSION });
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
Object.assign(module.exports, { erstelle, leseEnv, einstellungen, pruefe, meldungZu, GRENZEN, API_URL, API_VERSION, STANDARD_MODELL });
