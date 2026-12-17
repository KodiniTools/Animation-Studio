'use strict';
// Etappe 13.0 · Fehlerprotokoll des Studios, Serverteil.
// Sammelt Fehler des Servers (unerwartete Ausnahmen, console.error, console.warn) und der Seiten
// (Meldungen von protokoll130.js) an einer Stelle: im Arbeitsspeicher für die Anzeige im Studio und
// als Textdatei StudioDaten/protokoll.log für später. Das Protokoll bleibt auf diesem Rechner.
const fs = require('node:fs'), path = require('node:path');

const daten = () => process.env.KODINI_DATEN || path.join(__dirname, 'StudioDaten');
const datei = () => path.join(daten(), 'protokoll.log');
const MAX = 300, MAX_DATEI = 1048576, STUFEN = ['fehler', 'warnung', 'hinweis'];
const QUELLEN = ['server', 'studio', 'szene', 'visualizer', 'blender'];
let liste = [], nummer = 0, geladen = false;

/** Geheimnisse und Steuerzeichen aus einem Text nehmen, Länge begrenzen. */
function sauber(x, max) {
  return String(x ?? '')
    .replace(/sk-ant-[A-Za-z0-9_-]{8,}/g, 'sk-ant-…')
    .replace(/(Bearer|x-api-key:?)\s+[A-Za-z0-9._-]{12,}/gi, '$1 …')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .slice(0, max);
}
function lade() {
  if (geladen) return;
  geladen = true; liste = []; nummer = 0;
  try {
    for (const z of fs.readFileSync(datei(), 'utf8').split('\n').filter((x) => x.trim()).slice(-MAX)) {
      try {
        const e = JSON.parse(z);
        if (e && typeof e.text === 'string' && STUFEN.includes(e.stufe) && Number.isFinite(e.zeit)) liste.push({ nr: ++nummer, zeit: e.zeit, stufe: e.stufe, quelle: sauber(e.quelle, 20), text: sauber(e.text, 2000), ort: sauber(e.ort, 400), zahl: Number.isInteger(e.zahl) && e.zahl > 0 ? e.zahl : 1 });
      } catch { /* beschädigte Zeile überspringen */ }
    }
  } catch { /* noch kein Protokoll */ }
}
function schreibe(e) {
  try {
    fs.mkdirSync(daten(), { recursive: true });
    try { if (fs.statSync(datei()).size > MAX_DATEI) fs.renameSync(datei(), path.join(daten(), 'protokoll.alt.log')); } catch { /* Datei fehlt noch */ }
    fs.appendFileSync(datei(), JSON.stringify({ zeit: e.zeit, stufe: e.stufe, quelle: e.quelle, text: e.text, ort: e.ort }) + '\n');
  } catch { /* Protokollieren darf das Studio nie stören */ }
}
/**
 * Einen Eintrag aufnehmen. Wiederholt sich derselbe Eintrag innerhalb einer Minute, zählt er nur hoch,
 * damit ein Fehler in einer Schleife das Protokoll nicht flutet.
 */
function melde(quelle, text, { stufe = 'fehler', ort = '' } = {}) {
  lade();
  const e = { zeit: Date.now(), stufe: STUFEN.includes(stufe) ? stufe : 'fehler', quelle: QUELLEN.includes(quelle) ? quelle : 'server', text: sauber(text, 2000).trim() || 'Unbekannter Fehler', ort: sauber(ort, 400) };
  const letzter = liste[liste.length - 1];
  if (letzter && letzter.text === e.text && letzter.quelle === e.quelle && letzter.ort === e.ort && e.zeit - letzter.zeit < 60000) { letzter.zahl++; letzter.zeit = e.zeit; return letzter; }
  const neu = { nr: ++nummer, ...e, zahl: 1 };
  liste.push(neu);
  if (liste.length > MAX) liste = liste.slice(-MAX);
  schreibe(neu);
  return neu;
}
function leere() {
  lade();
  liste = [];
  for (const f of [datei(), path.join(daten(), 'protokoll.alt.log')]) fs.rmSync(f, { force: true });
}
const eintraege = () => { lade(); return liste.slice().reverse(); };
const zeitText = (ms) => { const d = new Date(ms), z = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds()); };
/** Protokoll als lesbarer Text, neuester Eintrag zuerst. */
function alsText() {
  return eintraege().map((e) => zeitText(e.zeit) + '  ' + e.stufe.toUpperCase() + '  ' + e.quelle + (e.zahl > 1 ? '  (' + e.zahl + '×)' : '') + '\n  ' + e.text.replace(/\n/g, '\n  ') + (e.ort ? '\n  Ort: ' + e.ort : '')).join('\n\n');
}

let eingehaengt = false;
/** Fehler des Servers mitschreiben: console.error, console.warn und unerwartete Ausnahmen. Das Verhalten des Servers ändert sich nicht. */
function haengeEin() {
  if (eingehaengt) return;
  eingehaengt = true;
  const text = (teile) => teile.map((t) => (t instanceof Error ? t.stack || t.message : typeof t === 'string' ? t : (() => { try { return JSON.stringify(t); } catch { return String(t); } })())).join(' ');
  for (const [name, stufe] of [['error', 'fehler'], ['warn', 'warnung']]) {
    const alt = console[name].bind(console);
    console[name] = (...teile) => { try { melde('server', text(teile), { stufe }); } catch { /* nie stören */ } alt(...teile); };
  }
  // Eine unbehandelte Ablehnung beendet Node ebenfalls über diesen Weg; ein eigener Lauscher dafür würde das Verhalten ändern.
  process.on('uncaughtExceptionMonitor', (err) => { try { melde('server', 'Der Server wurde durch einen unerwarteten Fehler beendet: ' + (err && err.stack || err), { ort: 'uncaughtException' }); } catch { /* nie stören */ } });
}

// Meldungen der Seiten: höchstens 60 je Minute, damit eine defekte Seite den Server nicht beschäftigt.
let fenster = 0, imFenster = 0;
function erlaubt() {
  const jetzt = Date.now();
  if (jetzt - fenster > 60000) { fenster = jetzt; imFenster = 0; }
  return ++imFenster <= 60;
}
async function rumpf(req) {
  let t = '';
  req.setEncoding('utf8');
  for await (const teil of req) { t += teil; if (t.length > 8000) throw Error('Anfrage zu gross.'); }
  try { const j = JSON.parse(t || '{}'); if (j === null || typeof j !== 'object') throw 0; return j; } catch { throw Error('Anfrage unlesbar.'); }
}
module.exports = async function protokoll130(req, res, url) {
  const [route, frage] = req.url.split('?');
  if (route === '/protokoll130.js') {
    if (req.method !== 'GET') return false;
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); res.end(fs.readFileSync(path.join(__dirname, 'protokoll130.js'))); return true;
  }
  if (route !== '/protokoll130' && !route.startsWith('/protokoll130/')) return false;
  const sende = (aus, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(aus)); return true; };
  try {
    if (req.method === 'GET' && route === '/protokoll130') {
      const seit = Number(new URLSearchParams(frage || '').get('seit')) || 0, alle = eintraege();
      // `neu` zählt Fehler und Warnungen nach dem Zeitpunkt `seit` (Millisekunden; für die Zahl am Knopf im Studio)
      return sende({ eintraege: alle, jetzt: Date.now(), neu: alle.filter((e) => e.zeit > seit && e.stufe !== 'hinweis').length, datei: datei() });
    }
    if (req.method === 'GET' && route === '/protokoll130/text') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'attachment; filename="Kodini-Protokoll.txt"' });
      res.end(alsText() || 'Das Protokoll ist leer.'); return true;
    }
    if (req.method !== 'POST' || req.headers.origin !== url || !String(req.headers['content-type'] || '').startsWith('application/json')) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
    const p = await rumpf(req);
    if (route === '/protokoll130/melden') {
      if (!erlaubt()) return sende({ error: 'Zu viele Meldungen.' }, 429);
      if (typeof p.text !== 'string' || !p.text.trim()) return sende({ error: 'Meldung leer.' }, 400);
      const e = melde(QUELLEN.includes(p.seite) && p.seite !== 'server' ? p.seite : 'studio', p.text, { stufe: p.stufe === 'warnung' ? 'warnung' : 'fehler', ort: typeof p.ort === 'string' ? p.ort : '' });
      return sende({ nr: e.nr });
    }
    if (route === '/protokoll130/leeren') { leere(); return sende({ leer: true }); }
    return sende({ error: 'Unbekannte Anfrage.' }, 404);
  } catch (e) {
    return sende({ error: e.message }, 400);
  }
};
Object.assign(module.exports, { melde, eintraege, leere, alsText, haengeEin, sauber, datei, neuLaden: () => { geladen = false; liste = []; nummer = 0; fenster = 0; } });
