'use strict';
// Etappe 12.0 · Attrappe für die Tests: verhält sich an der Kommandozeile wie Blender mit dem
// Hilfsskript blender120.py, ohne zu rendern. So laufen die Tests ohne installiertes Blender.
// «Dateien» sind kleine Textdateien: KAPUTT = lässt sich nicht öffnen, LANGSAM = rendert lange.
const fs = require('node:fs');
const a = process.argv.slice(2);
const sag = (d) => process.stdout.write('KODINI120 ' + JSON.stringify(d) + '\n');
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
if (a.includes('--version')) { process.stdout.write((process.env.ATTRAPPE120_VERSION || 'Blender 4.5.0 LTS') + '\n\tbuild date: heute\n'); process.exit(0); }
(async () => {
  if (process.env.ATTRAPPE120_LOG) fs.appendFileSync(process.env.ATTRAPPE120_LOG, JSON.stringify(a) + '\n');
  const auftrag = JSON.parse(fs.readFileSync(a[a.indexOf('--') + 1], 'utf8'));
  const datei = a.find((x) => /\.blend$/i.test(x));
  const inhalt = fs.readFileSync(datei, 'utf8');
  process.stdout.write('Read blend: "' + datei + '"\n');
  if (inhalt.startsWith('KAPUTT')) { sag({ fehler: 'Blender konnte die Datei nicht öffnen. Sie ist beschädigt oder mit einem neueren Blender gespeichert.' }); process.exit(3); }
  const szenen = [
    { name: 'Scene', start: 1, ende: 48, schritt: 1, fps: 24, breite: 1920, hoehe: 1080, prozent: 100, engine: 'BLENDER_EEVEE_NEXT', kamera: 'Camera', samples: 64 },
    { name: 'Hochformat', start: 10, ende: 20, schritt: 1, fps: 30, breite: 1080, hoehe: 1920, prozent: 50, engine: 'CYCLES', kamera: null, samples: 128 },
  ];
  if (auftrag.art === 'info') { sag({ info: { blender: '4.5.0 LTS', dateiVersion: '4.5', neuer: false, szene: 'Scene', szenen } }); return; }
  const s = szenen.find((x) => x.name === auftrag.szene);
  if (!s.kamera) { sag({ fehler: 'Die Szene «' + s.name + '» hat keine Kamera. Bitte in Blender eine Kamera als aktive Kamera setzen.' }); process.exit(3); }
  const von = inhalt.startsWith('LANGSAM') ? 400 : 4;
  for (let i = 0; i <= von; i++) {
    process.stdout.write('Fra:' + auftrag.bild + ' Mem:8.31M (Peak 9.09M) | Time:00:00.10 | Remaining:00:01.50 | Mem:0.09M, Peak:0.09M | Scene, ViewLayer | Sample ' + i + '/' + von + '\n');
    await warte(von > 4 ? 50 : 15);
  }
  // kleinstes gültiges PNG (1 × 1)
  fs.writeFileSync(auftrag.ziel, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  process.stdout.write("Saved: '" + auftrag.ziel + "'\n");
  let m = auftrag.mass || [s.breite * s.prozent / 100, s.hoehe * s.prozent / 100];
  if (auftrag.halb) m = [m[0] / 2, m[1] / 2];
  sag({ fertig: auftrag.ziel, breite: Math.round(m[0]), hoehe: Math.round(m[1]) });
})().catch((e) => { sag({ fehler: 'Blender meldet: ' + e.message }); process.exit(3); });
