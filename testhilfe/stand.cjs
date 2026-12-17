'use strict';
// Etappe 13.1 · Der aktuelle Stand des Studios für die Tests, an einer Stelle.
// Bei jeder Etappe hier anpassen (und package.json, studio.html, Anleitung.txt); die Tests lesen von hier.
const VERSION = '14.3.0';
const ETAPPE = '14.3';
const muster = ETAPPE.replace('.', '\\.');
module.exports = {
  VERSION, ETAPPE,
  /** Versionsanzeige oben rechts in studio.html */
  ANZEIGE: new RegExp('Lokal · Etappe ' + muster + '(?!\\d)'),
  /** erste Zeile der Anleitung.txt */
  ANLEITUNG: new RegExp('^KODINI ANIMATION STUDIO · ETAPPE ' + muster + '(?!\\d)'),
};
