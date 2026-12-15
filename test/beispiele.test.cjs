'use strict';
// Schützt die Auslagerung der Beispielvideos aus Etappe 6.0.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const wurzel = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(wurzel, 'studio.html'), 'utf8');
const erwartet = {
  gold: '2d6625d16d14a50aa618dbc9ea2eef945a1f84a38a01b9a7730c9a26dbfe3bdc',
  orbit: '076d4b281c87cc267c5d33820cff4ef24a5366c50826aa1dfa274fabbff0048d',
};

test('studio.html enthält keine eingebetteten Videos mehr', () => {
  assert.ok(!html.includes('data:video/mp4;base64'));
});

for (const [name, sha] of Object.entries(erwartet)) {
  test('Beispiele/' + name + '.mp4 ist unverändert und passt zu studio.html', () => {
    const datei = fs.readFileSync(path.join(wurzel, 'Beispiele', name + '.mp4'));
    assert.equal(createHash('sha256').update(datei).digest('hex'), sha);
    const m = new RegExp("src:'/beispiele/" + name + "\\.mp4',bytes:(\\d+)").exec(html);
    assert.ok(m, 'Eintrag in der Projektliste fehlt');
    assert.equal(Number(m[1]), datei.length);
  });
}

test('server.cjs und schnitt.cjs verwenden den Ordner Beispiele', () => {
  assert.match(fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8'), /\/beispiele\\\/\(gold\|orbit\)/);
  const schnitt = fs.readFileSync(path.join(wurzel, 'schnitt.cjs'), 'utf8');
  assert.ok(schnitt.includes("path.join(__dirname,'Beispiele',id+'.mp4')"));
  assert.ok(!schnitt.includes('data:video/mp4;base64'));
});
