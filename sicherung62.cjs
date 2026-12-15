'use strict';
/*
 * Kodini Animation Studio · Etappe 6.2 · Sicherungsdateien ausserhalb des Browsers
 *
 * Der Szeneneditor legt gespeicherte Szenen zusätzlich als .kodini-Datei im
 * Ordner StudioDaten/Sicherungen/Szenen/<Szenen-ID>/ ab. Das Format ist
 * dasselbe wie beim Export (KODINI-1, SHA-256, JSON). Jede Datei lässt sich
 * daher über „Projekt importieren“ wieder öffnen, auch in Etappe 6.1.
 *
 * Ordner: SICHERUNG_ORDNER in .env oder als Umgebungsvariable, sonst
 * StudioDaten/Sicherungen. Wird bei jedem Aufruf neu gelesen.
 *
 * Routen
 *   POST /sicherung62/schreiben/<id>   Body: .kodini, Kopf X-Studio: 62, X-Name
 *   GET  /sicherung62/liste            Ordner und alle Sicherungen
 *   GET  /sicherung62/datei/<id>/<datei>
 */
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const V = require('./versionen62.js');
const { leseEnv } = require('./ki.cjs');

const ENV_DATEI = path.join(__dirname, '.env');
const GRENZE = 200 * 1024 * 1024 + 75;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Sicherungsordner ermitteln. Umgebungsvariable vor .env vor Standard. */
function ordner(umgebung = process.env, datei = ENV_DATEI, wurzel = __dirname) {
  let wert = String(umgebung.SICHERUNG_ORDNER || '').trim();
  if (!wert) {
    try { wert = String(leseEnv(fs.readFileSync(datei, 'utf8')).SICHERUNG_ORDNER || '').trim(); }
    catch (e) { if (e.code !== 'ENOENT') console.error('Sicherung: .env nicht lesbar:', e.message); }
  }
  const daten = String(umgebung.KODINI_DATEN || '').trim() || path.join(wurzel, 'StudioDaten');
  return wert ? path.resolve(wurzel, wert) : path.join(daten, 'Sicherungen');
}

/** Dateien eines Szenenordners, neueste zuerst. */
function dateienIn(dir) {
  let namen = [];
  try { namen = fs.readdirSync(dir); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return namen
    .map(name => ({ name, zeit: V.zeitAusName(name) }))
    .filter(d => d.zeit != null && d.name.endsWith('.kodini'))
    .sort((a, b) => b.zeit - a.zeit);
}

/** Hash aus dem Kopf einer vorhandenen Sicherung, sonst ''. */
function kopfHash(datei) {
  let fd;
  try {
    fd = fs.openSync(datei, 'r');
    const kopf = Buffer.alloc(74);
    fs.readSync(fd, kopf, 0, 74, 0);
    return kopf.toString('latin1', 9, 73);
  } catch { return ''; } finally { if (fd != null) fs.closeSync(fd); }
}

/**
 * Schreibt eine Sicherung. Identischer Inhalt wie die neueste Datei wird
 * übersprungen. Danach Aufbewahrungsregel anwenden.
 * @returns {{datei:string|null, uebersprungen:boolean, geloescht:number}}
 */
function schreibe(basis, id, name, bytes, jetzt = Date.now()) {
  const teile = V.kodiniTeile(bytes);
  if (!teile) throw new SicherungFehler(400, 'Keine Kodini-Projektdatei.');
  if (createHash('sha256').update(teile.body).digest('hex') !== teile.hash) throw new SicherungFehler(400, 'Datei beschädigt.');
  const dir = path.join(basis, 'Szenen', id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'szene.json.tmp'), JSON.stringify({ id, name }));
  fs.renameSync(path.join(dir, 'szene.json.tmp'), path.join(dir, 'szene.json'));
  const vorhanden = dateienIn(dir);
  if (vorhanden.length && kopfHash(path.join(dir, vorhanden[0].name)) === teile.hash) return { datei: vorhanden[0].name, uebersprungen: true, geloescht: 0 };
  let zeit = jetzt;
  while (vorhanden.some(d => d.zeit === zeit)) zeit++;
  const datei = V.zeitName(zeit, '.kodini'), ziel = path.join(dir, datei), tmp = ziel + '.part';
  try { fs.writeFileSync(tmp, bytes, { flag: 'wx' }); fs.renameSync(tmp, ziel); }
  finally { fs.rmSync(tmp, { force: true }); }
  const { loeschen } = V.sicherungenBehalten(dateienIn(dir), jetzt);
  for (const n of loeschen) fs.rmSync(path.join(dir, n), { force: true });
  return { datei, uebersprungen: false, geloescht: loeschen.length };
}

/** Alle Sicherungen, je Szene mit Name und Dateien. */
function liste(basis) {
  const wurzel = path.join(basis, 'Szenen');
  let ids = [];
  try { ids = fs.readdirSync(wurzel).filter(n => ID.test(n)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const szenen = [];
  for (const id of ids) {
    const dir = path.join(wurzel, id);
    let name = id;
    try { const m = JSON.parse(fs.readFileSync(path.join(dir, 'szene.json'), 'utf8')); if (typeof m.name === 'string') name = m.name.slice(0, 80); } catch {}
    const dateien = dateienIn(dir).map(d => ({ datei: d.name, zeit: d.zeit, groesse: fs.statSync(path.join(dir, d.name)).size }));
    if (dateien.length) szenen.push({ id, name, dateien });
  }
  return szenen.sort((a, b) => b.dateien[0].zeit - a.dateien[0].zeit);
}

class SicherungFehler extends Error {
  constructor(status, meldung) { super(meldung); this.status = status; }
}

/**
 * Routen-Handler wie die übrigen Module: liefert false, wenn die Route nicht passt.
 * @param {{ordner?:()=>string}} [optionen]
 */
function erstelle(optionen = {}) {
  const basis = optionen.ordner || (() => ordner());
  return async function sicherung62(req, res, url) {
    if (!req.url.startsWith('/sicherung62/')) return false;
    const antwort = (code, daten) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(daten));
      return true;
    };
    try {
      const teile = req.url.split('?')[0].split('/').slice(2);
      if (req.method === 'GET' && teile.length === 1 && teile[0] === 'liste') {
        const b = basis();
        return antwort(200, { ordner: b, szenen: liste(b) });
      }
      if (req.method === 'GET' && teile.length === 3 && teile[0] === 'datei') {
        const [, id, datei] = teile;
        if (!ID.test(id) || V.zeitAusName(datei) == null || !datei.endsWith('.kodini')) return antwort(400, { error: 'Ungültige Datei.' });
        const f = path.join(basis(), 'Szenen', id, datei);
        if (!fs.existsSync(f)) return antwort(404, { error: 'Sicherung nicht gefunden.' });
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(f).size });
        fs.createReadStream(f).pipe(res);
        return true;
      }
      if (req.method === 'POST' && teile.length === 2 && teile[0] === 'schreiben') {
        if (req.headers.origin !== url || req.headers['x-studio'] !== '62') return antwort(403, { error: 'Nicht erlaubt.' });
        const id = teile[1];
        if (!ID.test(id)) return antwort(400, { error: 'Ungültige Szenen-ID.' });
        let name;
        try { name = decodeURIComponent(String(req.headers['x-name'] || '')).trim(); } catch { name = ''; }
        if (!name || name.length > 80) return antwort(400, { error: 'Ungültiger Name.' });
        const laenge = Number(req.headers['content-length']);
        if (!(laenge > 0 && laenge <= GRENZE)) return antwort(413, { error: 'Datei zu gross.' });
        const stuecke = [];
        let summe = 0;
        for await (const s of req) {
          summe += s.length;
          if (summe > GRENZE) return antwort(413, { error: 'Datei zu gross.' });
          stuecke.push(s);
        }
        const bytes = new Uint8Array(Buffer.concat(stuecke));
        return antwort(200, schreibe(basis(), id, name, bytes));
      }
      return antwort(404, { error: 'Unbekannte Route.' });
    } catch (e) {
      if (!(e instanceof SicherungFehler)) console.error('Sicherung:', e.message);
      if (res.headersSent) { res.destroy(); return true; }
      return antwort(e.status || 500, { error: e instanceof SicherungFehler ? e.message : 'Sicherung fehlgeschlagen. Schreibrechte und freien Platz prüfen.' });
    }
  };
}

module.exports = erstelle();
Object.assign(module.exports, { erstelle, ordner, schreibe, liste, dateienIn, SicherungFehler });
