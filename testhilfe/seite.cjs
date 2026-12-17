'use strict';
// Etappe 13.2/13.3 · Eine Seite samt Gestaltung und Skripten lesen. Seit 13.2 liegt das CSS der Seiten im
// Ordner Ressourcen, seit 13.3 ihr JavaScript im Ordner Skripte. Tests, die den Quelltext einer Seite
// prüfen, lesen deshalb alles zusammen: HTML, dahinter das CSS, dahinter die Skripte in Ladereihenfolge.
const fs = require('node:fs'), path = require('node:path');
const wurzel = path.join(__dirname, '..');
const lies = (...teile) => fs.readFileSync(path.join(wurzel, ...teile), 'utf8');

/** Namen der Skripte einer Seite aus dem Ordner Skripte, in Ladereihenfolge (z. B. skripte('szene')). */
function skripte(name) {
  return [...lies(name + '.html').matchAll(/<script src=\/skripte\/([a-z0-9-]+\.js)><\/script>/g)].map((m) => m[1]);
}

/** HTML der Seite, dahinter ihr CSS, dahinter ihre Skripte (z. B. seite('szene')). */
module.exports = (name) => [lies(name + '.html'), lies('Ressourcen', name + '.css'), ...skripte(name).map((s) => lies('Skripte', s))].join('\n');
module.exports.skripte = skripte;
