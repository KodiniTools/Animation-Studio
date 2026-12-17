'use strict';
// Etappe 12.0 · Attrappe für die Tests: verhält sich an der Kommandozeile wie Blender mit dem
// Hilfsskript blender120.py, ohne zu rendern. So laufen die Tests ohne installiertes Blender.
// «Dateien» sind kleine Textdateien: KAPUTT = lässt sich nicht öffnen, LANGSAM = rendert lange,
// ABSTURZ = endet nach drei Bildern mit einem Fehler, HALB = bleibt mit einem halb geschriebenen Bild hängen,
// STUMM = der Ton lässt sich nicht mischen. Die Szene «Scene» hat Ton, «Hochformat» nicht.
const fs = require('node:fs');
const a = process.argv.slice(2);
const sag = (d) => process.stdout.write('KODINI120 ' + JSON.stringify(d) + '\n');
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
if (a.includes('--version')) { process.stdout.write((process.env.ATTRAPPE120_VERSION || 'Blender 4.5.0 LTS') + '\n\tbuild date: heute\n'); process.exit(0); }
(async () => {
  if (process.env.ATTRAPPE120_LOG) fs.appendFileSync(process.env.ATTRAPPE120_LOG, JSON.stringify(a) + '\n');
  const auftrag = JSON.parse(fs.readFileSync(a[a.indexOf('--') + 1], 'utf8'));
  if (auftrag.art === 'neu') {
    // Etappe 14.1 · neue Szene: Die Attrappe legt eine kleine Textdatei am Ziel ab und hält den Entwurf fest.
    if (a.some((x) => /\.blend$/i.test(x)) || !a.includes('--factory-startup')) { sag({ fehler: 'Für eine neue Szene darf keine Datei geöffnet sein.' }); process.exit(3); }
    if (process.env.KODINI_ATTRAPPE_PROTOKOLL) fs.appendFileSync(process.env.KODINI_ATTRAPPE_PROTOKOLL, JSON.stringify({ art: 'neu', plan: auftrag.plan, ...(auftrag.bilder && Object.keys(auftrag.bilder).length ? { bilder: auftrag.bilder } : {}) }) + '\n');
    if (auftrag.plan.name === 'KAPUTT') { sag({ fehler: 'Blender meldet: Speichern fehlgeschlagen.' }); process.exit(3); }
    fs.writeFileSync(auftrag.ziel, 'NEU ' + auftrag.plan.name);
    sag({ neu: auftrag.ziel, objekte: auftrag.plan.teile.length, hinweise: [] });
    return;
  }
  if (auftrag.art === 'skript') {
    // Etappe 14.3 · Skript für eine neue Szene: ohne Datei, ohne Benutzereinstellungen, im Offline-Modus. Die Attrappe führt
    // nichts aus; sie hält das Skript fest, prüft es mit der Vorprüfung und legt Vorschaubild oder Datei am Ziel ab.
    if (a.some((x) => /\.blend$/i.test(x)) || !a.includes('--factory-startup') || !a.includes('--offline-mode')) { sag({ fehler: 'Für eine neue Szene darf keine Datei geöffnet sein.' }); process.exit(3); }
    if (process.env.KODINI_ATTRAPPE_PROTOKOLL) fs.appendFileSync(process.env.KODINI_ATTRAPPE_PROTOKOLL, JSON.stringify({ art: 'skript', zweck: auftrag.zweck, skript: auftrag.skript, bild: auftrag.bild ?? null }) + '\n');
    const v = require('../blender143.js').vorpruefung(auftrag.skript);
    if (v.length) { sag({ verstoesse: v }); sag({ fehler: 'Das Skript verstösst gegen die Sicherheitsregeln und wurde nicht ausgeführt. ' + v[0] }); process.exit(3); }
    if (auftrag.skript.includes('ABSTURZ')) { sag({ ausgabe: [] }); sag({ fehler: 'Das Skript bricht ab in Zeile 2: ZeroDivisionError: division by zero' }); process.exit(3); }
    if (fs.existsSync(auftrag.ziel)) { sag({ fehler: 'Der Auftrag für das Skript ist nicht gültig.' }); process.exit(3); }
    const inhalt = { objekte: 4, start: 1, ende: 48, fps: 24, breite: 1920, hoehe: 1080, engine: 'cycles', samples: 48, kamera: 'Kamera' };
    if (auftrag.zweck === 'speichern') { fs.writeFileSync(auftrag.ziel, 'NEU skript'); sag({ neu: auftrag.ziel, inhalt, hinweise: [], ausgabe: ['Szene steht'] }); return; }
    sag({ rechnet: process.env.KODINI_ATTRAPPE_OHNE_GPU ? { geraet: 'cpu', ersatz: true } : { geraet: 'gpu', art: 'OPTIX' } });
    fs.writeFileSync(auftrag.ziel, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
    sag({ fertig: auftrag.ziel, bild: auftrag.bild ?? 1, breite: 960, hoehe: 540, inhalt, hinweise: [], ausgabe: ['Szene steht'] });
    return;
  }
  const datei = a.find((x) => /\.blend$/i.test(x));
  const inhalt = fs.readFileSync(datei, 'utf8');
  process.stdout.write('Read blend: "' + datei + '"\n');
  if (inhalt.startsWith('KAPUTT')) { sag({ fehler: 'Blender konnte die Datei nicht öffnen. Sie ist beschädigt oder mit einem neueren Blender gespeichert.' }); process.exit(3); }
  const szenen = [
    { name: 'Scene', start: 1, ende: 48, schritt: 1, fps: 24, breite: 1920, hoehe: 1080, prozent: 100, engine: 'BLENDER_EEVEE_NEXT', kamera: 'Camera', samples: 64, ton: true, geraet: 'CPU' },
    { name: 'Hochformat', start: 10, ende: 20, schritt: 1, fps: 30, breite: 1080, hoehe: 1920, prozent: 50, engine: 'CYCLES', kamera: null, samples: 128, ton: false },
  ];
  // Etappe 14.0 · Inhalt der ersten Szene für die Anweisungen von Claude
  szenen[0].objekte = [
    { name: 'Cube', art: 'MESH', ort: [0, 0, 0], drehung: [0, 0, 0], groesse: [1, 1, 1], sichtbar: true, material: [{ name: 'Rot', farbe: '#e73f3f', metall: 0, rauheit: 0.5 }] },
    { name: 'Light', art: 'LIGHT', ort: [4, 1, 6], drehung: [37, 3, 107], groesse: [1, 1, 1], sichtbar: true, licht: { art: 'POINT', staerke: 1000, farbe: '#ffffff' } },
    { name: 'Camera', art: 'CAMERA', ort: [7.36, -6.93, 4.96], drehung: [63.6, 0, 46.7], groesse: [1, 1, 1], sichtbar: true, brennweite: 50 },
    { name: 'Titel', art: 'FONT', ort: [0, -2, 1.2], drehung: [90, 0, 0], groesse: [1, 1, 1], sichtbar: true, material: [], text: 'Hallo' },
  ];
  szenen[0].welt = { farbe: '#404040', staerke: 1 };
  if (Array.isArray(auftrag.aenderungen) && auftrag.aenderungen.length) {
    // Die Attrappe führt nichts aus; sie hält fest, was ankam (KODINI_ATTRAPPE_PROTOKOLL), und meldet wie das echte Skript.
    if (process.env.KODINI_ATTRAPPE_PROTOKOLL) fs.appendFileSync(process.env.KODINI_ATTRAPPE_PROTOKOLL, JSON.stringify({ art: auftrag.art, bereich: auftrag.bereich || null, aenderungen: auftrag.aenderungen }) + '\n');
    sag({ angewendet: auftrag.aenderungen.length, hinweise: inhalt.startsWith('HINWEIS') ? ['«Cube» hat ein Material ohne Standard-Shader; dort wirkt nur ein Teil der Änderung.'] : [] });
  }
  if (auftrag.art === 'info') { sag({ info: { blender: '4.5.0 LTS', dateiVersion: '4.5', neuer: false, szene: 'Scene', szenen } }); return; }
  const s = szenen.find((x) => x.name === auftrag.szene);
  // 14.2.1 · wie das echte Skript: melden, womit Cycles rechnet (die Attrappe «hat» eine Grafikkarte, ausser KODINI_ATTRAPPE_OHNE_GPU)
  if (auftrag.engine === 'cycles') { const gpu = auftrag.geraet === 'gpu' || (auftrag.geraet !== 'cpu' && s.geraet === 'GPU'); sag({ rechnet: gpu && !process.env.KODINI_ATTRAPPE_OHNE_GPU ? { geraet: 'gpu', art: 'OPTIX' } : { geraet: 'cpu', ...(gpu ? { ersatz: true } : {}) } }); }
  if (!s.kamera) { sag({ fehler: 'Die Szene «' + s.name + '» hat keine Kamera. Bitte in Blender eine Kamera als aktive Kamera setzen.' }); process.exit(3); }
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  if (auftrag.art === 'folge') {
    // Bildbereich: vorhandene Bilder überspringen (wie Blender mit «Überschreiben aus»), sonst rendern.
    const path = require('node:path');
    let neu = 0;
    if (auftrag.tonDatei && !fs.existsSync(auftrag.tonDatei)) {
      if (inhalt.startsWith('STUMM')) sag({ tonFehler: 'Error: no audio device' });
      else {
        // Ton des Bereichs: echtes WAV (48 kHz, mono, 16 Bit) mit einem leisen 440-Hz-Ton
        const proben = Math.round((auftrag.ende - auftrag.start + 1) / s.fps * 48000), kopf = Buffer.alloc(44), d = Buffer.alloc(proben * 2);
        for (let i = 0; i < proben; i++) d.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * 440 / 48000) * 6000), i * 2);
        kopf.write('RIFF', 0); kopf.writeUInt32LE(36 + d.length, 4); kopf.write('WAVEfmt ', 8); kopf.writeUInt32LE(16, 16); kopf.writeUInt16LE(1, 20); kopf.writeUInt16LE(1, 22);
        kopf.writeUInt32LE(48000, 24); kopf.writeUInt32LE(96000, 28); kopf.writeUInt16LE(2, 32); kopf.writeUInt16LE(16, 34); kopf.write('data', 36); kopf.writeUInt32LE(d.length, 40);
        fs.mkdirSync(path.dirname(auftrag.tonDatei), { recursive: true });
        fs.writeFileSync(auftrag.tonDatei, Buffer.concat([kopf, d]));
        sag({ ton: true });
      }
    }
    for (let n = auftrag.start; n <= auftrag.ende; n += s.schritt) {
      const ziel = path.join(auftrag.ordner, 'b_' + String(n).padStart(4, '0') + '.png');
      if (fs.existsSync(ziel)) { process.stdout.write('skipping existing frame "' + ziel + '"\n'); continue; }
      if (inhalt.startsWith('ABSTURZ') && neu === 3) { process.stderr.write('Error: out of memory\n'); process.exit(1); }
      for (let i = 0; i <= 2; i++) process.stdout.write('Fra:' + n + ' Mem:8.31M (Peak 9.09M) | Time:00:00.10 | Remaining:00:00.50 | Mem:0.09M, Peak:0.09M | Scene, ViewLayer | Sample ' + i + '/2\n');
      await warte(inhalt.startsWith('LANGSAM') ? 120 : 12);
      if (inhalt.startsWith('HALB') && neu === 2) { fs.writeFileSync(ziel, PNG.subarray(0, 50)); await warte(60000); }
      fs.writeFileSync(ziel, PNG);
      process.stdout.write("Saved: '" + ziel + "'\n Time: 00:00.12 (Saving: 00:00.01)\n\n");
      neu++;
    }
    process.stdout.write('\nBlender quit\n');
    sag({ folge: true });
    return;
  }
  const von = inhalt.startsWith('LANGSAM') ? 400 : 4;
  for (let i = 0; i <= von; i++) {
    process.stdout.write('Fra:' + auftrag.bild + ' Mem:8.31M (Peak 9.09M) | Time:00:00.10 | Remaining:00:01.50 | Mem:0.09M, Peak:0.09M | Scene, ViewLayer | Sample ' + i + '/' + von + '\n');
    await warte(von > 4 ? 50 : 15);
  }
  fs.writeFileSync(auftrag.ziel, PNG); // kleinstes gültiges PNG (1 × 1)
  process.stdout.write("Saved: '" + auftrag.ziel + "'\n");
  let m = auftrag.mass || [s.breite * s.prozent / 100, s.hoehe * s.prozent / 100];
  if (auftrag.halb) m = [m[0] / 2, m[1] / 2];
  sag({ fertig: auftrag.ziel, breite: Math.round(m[0]), hoehe: Math.round(m[1]) });
})().catch((e) => { sag({ fehler: 'Blender meldet: ' + e.message }); process.exit(3); });
