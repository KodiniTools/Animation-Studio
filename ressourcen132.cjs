'use strict';
// Etappe 13.2 · Gemeinsame Ressourcen der Seiten: Gestaltung (CSS), Schrift, Logo, Vorschaubilder der Beispiele.
// Bis 13.1 steckten sie als Text in jeder Seite (das Logo dreimal, die Schrift viermal). Jetzt liegen sie
// einmal im Ordner Ressourcen und werden von hier ausgeliefert: GET /ressourcen/<datei>.
// Ausgeliefert wird nur, was direkt in diesem Ordner liegt und eine der erlaubten Endungen hat.
const fs = require('node:fs'), path = require('node:path');

const ORDNER = path.join(__dirname, 'Ressourcen');
const ARTEN = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const NAME = /^[a-z0-9][a-z0-9-]{0,60}\.(css|woff2|webp|jpg|png|svg)$/;

/**
 * Auslieferung eines Ordners unter einer festen Adresse (seit 13.3 auch für den Ordner Skripte, siehe skripte133.cjs).
 * @param {string} praefix Adresse mit Schrägstrich am Ende, z. B. '/ressourcen/'
 * @param {string} ordner Ordner, aus dem ausgeliefert wird (nur Dateien direkt darin)
 * @param {RegExp} muster erlaubte Dateinamen
 */
function dienst(praefix, ordner, muster) {
  /** Pfad einer Datei oder null, wenn der Name nicht erlaubt ist. */
  const pfad = (name) => (typeof name === 'string' && muster.test(name) ? path.join(ordner, name) : null);
  /** Namen aller vorhandenen Dateien (für Tests). */
  const liste = () => { try { return fs.readdirSync(ordner).filter((n) => muster.test(n)).sort(); } catch { return []; } };
  const bediene = async function (req, res) {
    const route = req.url.split('?')[0];
    if (!route.startsWith(praefix)) return false;
    const sende = (status, kopf = {}, rumpf = '') => { res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', ...kopf }); res.end(rumpf); return true; };
    if (req.method !== 'GET' && req.method !== 'HEAD') return sende(405);
    const datei = pfad(route.slice(praefix.length));
    let stat;
    try { stat = datei && fs.statSync(datei); } catch { /* fehlt */ }
    if (!stat || !stat.isFile()) return sende(404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Ressource fehlt.');
    // Der Browser fragt bei jedem Laden nach, bekommt aber nur dann neue Daten, wenn sich die Datei geändert hat.
    // So wirkt ein Update sofort und das Logo wird trotzdem nicht jedes Mal übertragen.
    const etag = '"' + stat.size.toString(16) + '-' + Math.round(stat.mtimeMs).toString(16) + '"';
    const kopf = { ETag: etag, 'Cache-Control': 'no-cache', 'Content-Type': ARTEN[path.extname(datei)] };
    if (req.headers['if-none-match'] === etag) return sende(304, kopf);
    return sende(200, { ...kopf, 'Content-Length': stat.size }, req.method === 'HEAD' ? '' : fs.readFileSync(datei));
  };
  return Object.assign(bediene, { ORDNER: ordner, pfad, liste });
}

module.exports = dienst('/ressourcen/', ORDNER, NAME);
module.exports.dienst = dienst;
