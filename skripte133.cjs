'use strict';
// Etappe 13.3 · Skripte der Seiten. Bis 13.2 stand das JavaScript der Bedienoberflächen in den HTML-Dateien
// (im Szeneneditor ein einziger Block von 227 KB). Jetzt liegt es nach Funktionsbereichen getrennt im Ordner
// Skripte und wird von hier ausgeliefert: GET /skripte/<datei>.js. Die Seiten binden die Dateien in der
// bisherigen Reihenfolge ein; am Ablauf ändert sich nichts.
// Ausgeliefert wird nur, was direkt in diesem Ordner liegt und auf .js endet (gleiche Regeln wie /ressourcen/).
const path = require('node:path');

module.exports = require('./ressourcen132.cjs').dienst('/skripte/', path.join(__dirname, 'Skripte'), /^[a-z0-9][a-z0-9-]{0,60}\.js$/);
