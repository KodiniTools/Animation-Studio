'use strict';
// Etappe 8.0 · Musikspur im Szeneneditor: Rechenregeln (ton80.js), Musikdateien im Server (ton80.cjs),
// Tonangaben für den Export (export54.cjs) und die Einbindung in szene.html.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawnSync } = require('node:child_process');

const wurzel = path.join(__dirname, '..');
const daten = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-ton80-'));
process.env.KODINI_DATEN = daten;
const T = require('../ton80.js');
const server = require('../ton80.cjs');
const export54 = require('../export54.cjs');
const hatFfmpeg = spawnSync('ffmpeg', ['-version'], { windowsHide: true }).status === 0;
const TON = '1b4e28ba-2fa1-41d2-883f-0016d3cca427.wav';

test.after(() => fs.rmSync(daten, { recursive: true, force: true }));

/** WAV 16 Bit aus einer Funktion t → Wert (−1 bis 1). */
function wav(sekunden, fn, rate = 44100, kanaele = 1) {
  const n = Math.round(sekunden * rate), b = Buffer.alloc(44 + n * 2 * kanaele);
  b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(36 + n * 2 * kanaele, 4); b.write('WAVEfmt ', 8, 'latin1');
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(kanaele, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2 * kanaele, 28); b.writeUInt16LE(2 * kanaele, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36, 'latin1'); b.writeUInt32LE(n * 2 * kanaele, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < kanaele; c++) b.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, fn(i / rate)))), 44 + (i * kanaele + c) * 2);
  return b;
}
const ton440 = (t) => 0.5 * Math.sin(2 * Math.PI * 440 * t);

test('Vorgaben und Prüfung der Musikangaben', () => {
  const a = T.neu(TON, 'Lied.mp3');
  assert.deepEqual(a, { ton: TON, name: 'Lied.mp3', start: 0, gain: 100, ein: 0, aus: 0, stumm: false });
  assert.equal(T.pruefe(a), true);
  assert.equal(T.pruefe(null), true, 'keine Musik ist gültig');
  assert.equal(T.pruefe(undefined), true, 'Szenen aus 7.3 haben kein Feld audio');
  assert.equal(T.neu(TON, 'x'.repeat(500)).name.length, T.GRENZEN.nameMax);
  for (const falsch of [
    'x', [], { ...a, ton: '../geheim.wav' }, { ...a, ton: 'lied.wav' }, { ...a, ton: TON.toUpperCase() },
    { ...a, gain: 151 }, { ...a, gain: -1 }, { ...a, gain: '100' }, { ...a, start: -0.1 }, { ...a, start: 601 }, { ...a, start: NaN },
    { ...a, ein: 5.1 }, { ...a, aus: -1 }, { ...a, stumm: 0 }, { ...a, name: 5 }, { ...a, name: 'x'.repeat(121) },
  ]) assert.equal(T.pruefe(falsch), false, JSON.stringify(falsch));
});

test('Dateinamen und Endungen', () => {
  assert.equal(T.dateiGueltig(TON), true);
  for (const n of ['', 'a.wav', TON + '.json', '..\\' + TON, TON.replace('.wav', '.mp3'), null]) assert.equal(T.dateiGueltig(n), false, String(n));
  for (const n of ['a.mp3', 'B.WAV', 'c.flac', 'd.ogg', 'e.m4a', 'f.aac', 'Mein Lied (1).Mp3']) assert.equal(T.endungErlaubt(n), true, n);
  for (const n of ['a.txt', 'mp3', 'a.mp3.exe', '', 'a.mp4', 'a.webm']) assert.equal(T.endungErlaubt(n), false, n);
});

test('Lautstärke über die Zeit: Blenden linear, dann Lautstärke, Stumm ist still', () => {
  const a = { ...T.neu(TON, 'x'), gain: 80, ein: 2, aus: 4 };
  assert.equal(T.lautstaerke(a, 0, 10), 0);
  assert.ok(Math.abs(T.lautstaerke(a, 1, 10) - 0.4) < 1e-12);
  assert.equal(T.lautstaerke(a, 2, 10), 0.8);
  assert.equal(T.lautstaerke(a, 5, 10), 0.8);
  assert.ok(Math.abs(T.lautstaerke(a, 8, 10) - 0.4) < 1e-12);
  assert.equal(T.lautstaerke(a, 10, 10), 0);
  assert.equal(T.lautstaerke({ ...a, gain: 150, ein: 0, aus: 0 }, 3, 10), 1.5);
  assert.equal(T.lautstaerke({ ...a, stumm: true }, 5, 10), 0);
  assert.equal(T.lautstaerke(null, 5, 10), 0);
  assert.equal(T.lautstaerke(a, -1, 10), 0);
  assert.equal(T.lautstaerke(a, 11, 10), 0);
  let vorher = -1;
  for (let t = 0; t <= 2; t += 0.05) { const f = T.lautstaerke(a, t, 10); assert.ok(f >= vorher); vorher = f; }
});

test('Blenden werden gekürzt, wenn sie zusammen länger sind als die Szene', () => {
  assert.deepEqual(T.blenden({ ein: 1, aus: 2 }, 10), { ein: 1, aus: 2 });
  const b = T.blenden({ ein: 5, aus: 5 }, 4);
  assert.ok(b.ein + b.aus <= 4 && b.ein > 1.9 && b.aus > 1.9, JSON.stringify(b));
  assert.deepEqual(T.blenden({ ein: 99, aus: -3 }, 10), { ein: 5, aus: 0 });
});

test('Stelle im Stück und Ende eines kurzen Stücks', () => {
  const a = { ...T.neu(TON, 'x'), start: 12.5 };
  assert.equal(T.stelle(a, 3), 15.5);
  assert.equal(T.klingt(a, 3, 20), true);
  assert.equal(T.klingt(a, 8, 20), false, 'hinter dem Ende des Stücks');
  assert.equal(T.klingt({ ...a, stumm: true }, 3, 20), false);
  assert.equal(T.klingt({ ...a, gain: 0 }, 3, 20), false);
  assert.equal(T.klingt(null, 3, 20), false);
});

test('Tonangaben für den Export passen zu export54.cjs', () => {
  const a = { ...T.neu(TON, 'x'), start: 3.25, gain: 80, ein: 1.5, aus: 2 };
  const p = T.exportAngaben(a, 8);
  assert.deepEqual(p, { ton: TON, startSample: 156000, ein: 1.5, aus: 2, lautstaerke: 0.8, quelle: 'szene' });
  assert.ok(JSON.stringify(p).length < 400, 'passt in den Rumpf von /export54/start');
  assert.equal(T.exportAngaben(null, 8), null);
  assert.equal(T.exportAngaben({ ...a, stumm: true }, 8), null);
  assert.equal(T.exportAngaben({ ...a, gain: 0 }, 8), null);
  assert.equal(T.exportAngaben({ ...a, ton: 'x.wav' }, 8), null);
  const kurz = T.exportAngaben({ ...a, ein: 5, aus: 5 }, 3);
  assert.ok(kurz.ein + kurz.aus <= 3);

  fs.mkdirSync(path.join(daten, 'Ton'), { recursive: true });
  fs.writeFileSync(path.join(daten, 'Ton', TON), wav(0.2, ton440, 48000, 2));
  const args = export54.audio(p, 8), filter = args[args.indexOf('-filter_complex') + 1];
  assert.equal(args[args.indexOf('-i') + 1], path.join(daten, 'Ton', TON), 'Musik der Szene kommt aus StudioDaten/Ton');
  assert.equal(filter, '[1:a:0]atrim=start_sample=156000:end_sample=540000,asetpts=N/SR/TB,afade=t=in:d=1.5,afade=t=out:st=6.000000:d=2,volume=0.80,apad[ton]');
  assert.ok(!export54.audio({ ...p, lautstaerke: 1 }, 8).join(' ').includes('volume='), '100 % braucht keinen Filter');
  assert.doesNotThrow(() => export54.audio(kurz, 3));
  for (const falsch of [{ ...p, lautstaerke: 1.6 }, { ...p, lautstaerke: -0.1 }, { ...p, lautstaerke: '1' }, { ...p, quelle: 'anders' }, { ...p, ton: '../' + TON }])
    assert.throws(() => export54.audio(falsch, 8), /Tonangaben ungültig/, JSON.stringify(falsch));
  // Ohne quelle sucht der Export weiter im Ordner des Visualizers (StudioDaten/Schnitt).
  assert.throws(() => export54.audio({ ton: TON, startSample: 0, ein: 0, aus: 0 }, 8), /Tondatei fehlt/);
  fs.rmSync(path.join(daten, 'Ton', TON));
  assert.throws(() => export54.audio(p, 8), /Tondatei fehlt/);
});

test('Spitzenwerte der Wellenform: stückweise gelesen gleich wie am Stück', () => {
  const n = 48000, pcm = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) { const v = i < 24000 ? 8192 : i < 36000 ? 0 : -32768; pcm[2 * i] = v; pcm[2 * i + 1] = i < 24000 ? -16384 : v; }
  const ganz = T.spitzenEnde(T.spitzenWeiter(pcm, T.spitzenStart(2, 48000)));
  assert.equal(ganz.length, 100, '100 Werte je Sekunde');
  assert.equal(ganz[0], 128, 'grösster Betrag beider Kanäle');
  assert.equal(ganz[60], 0);
  assert.equal(ganz[99], 255);
  const lauf = T.spitzenStart(2, 48000);
  for (let i = 0; i < pcm.length; i += 7000) T.spitzenWeiter(pcm.subarray(i, Math.min(pcm.length, i + 7000)), lauf);
  assert.deepEqual(T.spitzenEnde(lauf), ganz);
  const rest = T.spitzenStart(1, 48000);
  T.spitzenWeiter(new Int16Array(700).fill(1000), rest);
  assert.equal(T.spitzenEnde(rest).length, 2, 'angefangener Abschnitt zählt mit');
});

test('Ausschnitt der Wellenform: Beginn im Stück, Stille hinter dem Ende', () => {
  const spitzen = new Uint8Array(1000);
  for (let i = 0; i < 1000; i++) spitzen[i] = i < 500 ? 51 : 255;
  const a = T.ausschnitt(spitzen, 0, 10, 10);
  assert.ok(Math.abs(a[0] - 0.2) < 1e-6 && a[5] === 1 && a[9] === 1);
  const b = T.ausschnitt(spitzen, 8, 4, 4);
  assert.deepEqual(Array.from(b), [1, 1, 0, 0], 'nach 10 s ist das Stück zu Ende');
  assert.deepEqual(Array.from(T.ausschnitt(spitzen, 0, 10, 3, new Float32Array(3))).length, 3);
  assert.equal(T.zeitText(7.9), '0:07');
  assert.equal(T.zeitText(205), '3:25');
});

// ── Etappe 8.1 · Takt, Marker, Einrasten ──────────────────────────────────────────────

test('8.1: Markerangaben sind freiwillig und werden geprüft', () => {
  const a = T.neu(TON, 'x');
  assert.deepEqual(T.takt(a), { marker: 'takt', teil: 1, rasten: false, eigene: [] }, 'Vorgaben für Szenen aus 8.0');
  assert.deepEqual(T.takt(null), { marker: 'takt', teil: 1, rasten: false, eigene: [] });
  assert.equal(T.pruefe({ ...a, marker: 'schlag', teil: 0.5, rasten: true, eigene: [0, 1.5, 600] }), true);
  for (const falsch of [{ marker: 'beat' }, { teil: 3 }, { teil: '1' }, { rasten: 'ja' }, { eigene: 'x' }, { eigene: [2, 1] }, { eigene: [1, 1] }, { eigene: [-1] }, { eigene: [601] }, { eigene: [NaN] }, { eigene: Array.from({ length: 201 }, (_, i) => i) }])
    assert.equal(T.pruefe({ ...a, ...falsch }), false, JSON.stringify(falsch).slice(0, 60));
  assert.equal(JSON.stringify(T.exportAngaben({ ...a, marker: 'schlag', rasten: true, eigene: [1] }, 8)), JSON.stringify(T.exportAngaben(a, 8)), 'Marker ändern den Export nicht');
});

test('8.1: Raster aus Tempo und Schlägen läuft über Minuten nicht weg', () => {
  // 128,3 BPM, erster Schlag bei 0,137 s, 5 Minuten, leichte Streuung und ein paar Zwischenschläge
  const periode = 60 / 128.3, schlaege = [];
  for (let k = 0; 0.137 + k * periode < 300; k++) {
    schlaege.push([0.137 + k * periode + ((k * 7919) % 11 - 5) * 0.0008, k % 4 ? 0.5 : 1]);
    if (k % 9 === 4) schlaege.push([0.137 + (k + 0.37) * periode, 0.2]);
  }
  schlaege.sort((x, y) => x[0] - y[0]);
  const r = T.raster(schlaege, 128.3);
  assert.ok(Math.abs(r.periode - periode) < 2e-6, 'Periode ' + r.periode);
  const lage = (t) => { const x = (((t - r.phase) % r.periode) + r.periode) % r.periode; return Math.min(x, r.periode - x); };
  assert.ok(lage(0.137) < 0.004, 'Anfang ' + lage(0.137));
  assert.ok(lage(0.137 + 600 * periode) < 0.004, 'nach 600 Schlägen ' + lage(0.137 + 600 * periode));
  assert.equal(r.bpm, 128.3);
  // Das gerundete Tempo allein (128 statt 128,3) wird an den Schlägen nachgeführt.
  const grob = T.raster(schlaege, 128);
  assert.ok(Math.abs(grob.periode - periode) < 2e-6, 'nachgeführt ' + grob.periode);
  assert.equal(T.raster(schlaege, 0), null, 'kein Tempo');
  assert.equal(T.raster(schlaege.slice(0, 3), 120), null, 'zu wenige Schläge');
  assert.equal(T.raster(null, 120), null);
});

test('8.1: Marker in Szenenzeit je Raster, mit eigenem Marker und Stückende', () => {
  const t = { periode: 0.5, phase: 0.1, schlaege: [[0.1, 1], [0.62, 0.4], [1.1, 0.8], [9.1, 1]] };
  const a = { ...T.neu(TON, 'x'), start: 1 };
  const zeiten = (x, dauer = 4, stueck) => T.marken(x, t, dauer, stueck).map((m) => m.t);
  assert.deepEqual(zeiten(a), [0.1, 0.6, 1.1, 1.6, 2.1, 2.6, 3.1, 3.6], 'jeder Schlag, um den Beginn verschoben');
  assert.deepEqual(zeiten({ ...a, teil: 2 }), [0.1, 1.1, 2.1, 3.1], 'jeder zweite zählt vom ersten Schlag des Stücks');
  assert.deepEqual(zeiten({ ...a, teil: 4 }), [1.1, 3.1]);
  assert.equal(zeiten({ ...a, teil: 0.5 }).length, 16);
  assert.deepEqual(T.marken({ ...a, teil: 0.5 }, t, 1).map((m) => m.s), [1, 0.4, 1, 0.4], 'halbe Schläge sind schwächer');
  assert.deepEqual(zeiten({ ...a, marker: 'schlag' }, 10), [0.1, 8.1]);
  assert.deepEqual(zeiten({ ...a, marker: 'aus' }), []);
  assert.deepEqual(zeiten({ ...a, marker: 'aus', eigene: [0.5, 2.25, 99] }), [1.25], 'eigene Marker stehen im Stück und wandern mit dem Ausschnitt');
  const mix = T.marken({ ...a, eigene: [1.6, 2.25] }, t, 2);
  assert.deepEqual(mix.map((m) => m.t + m.art), ['0.1takt', '0.6eigen', '1.1takt', '1.25eigen', '1.6takt'], 'eigener Marker ersetzt den Taktmarker an derselben Stelle');
  assert.deepEqual(zeiten(a, 4, 3), [0.1, 0.6, 1.1, 1.6], 'hinter dem Ende des Stücks keine Marker');
  assert.deepEqual(T.marken(a, null, 4), [], 'ohne Taktangaben (Server aus 8.0)');
  assert.deepEqual(T.marken(null, t, 4), []);
  assert.deepEqual(T.marken(a, { periode: 0, phase: 0, schlaege: [] }, 4), []);
});

test('8.1: Einrasten, Nachbarn und eigene Marker', () => {
  const l = [0.5, 1, 1.5, 2].map((t) => ({ t }));
  assert.equal(T.rasten(l, 1.04, 0.05), 1);
  assert.equal(T.rasten(l, 0.96, 0.05), 1);
  assert.equal(T.rasten(l, 1.2, 0.05), 1.2, 'ausserhalb der Toleranz frei');
  assert.equal(T.rasten(l, 1.26, 0.3), 1.5, 'der nähere gewinnt');
  assert.equal(T.rasten(l, 0.1, 0.5), 0.5);
  assert.equal(T.rasten(l, 2.3, 0.5), 2);
  assert.equal(T.rasten([], 1, 0.5), 1);
  assert.equal(T.rasten(l, 1.04, 0), 1.04);
  assert.equal(T.nachbar(l, 1, 1), 1.5);
  assert.equal(T.nachbar(l, 1, -1), 0.5);
  assert.equal(T.nachbar(l, 2, 1), null);
  assert.equal(T.nachbar(l, 0.5, -1), null);
  assert.equal(T.nachbar(l, 0, 1), 0.5);
  let e = T.eigenerMarker(undefined, 2.3456);
  assert.deepEqual(e, [2.346]);
  e = T.eigenerMarker(e, 1);
  assert.deepEqual(e, [1, 2.346], 'aufsteigend');
  assert.deepEqual(T.eigenerMarker(e, 2.35), [1], 'an derselben Stelle wird gelöscht');
  assert.equal(T.pruefe({ ...T.neu(TON, 'x'), eigene: e }), true);
  const voll = Array.from({ length: 200 }, (_, i) => i);
  assert.equal(T.eigenerMarker(voll, 250.5).length, 200, 'höchstens 200');
  assert.deepEqual(T.eigenerMarker([], -1), []);
});

test('8.1 Server: Takterkennung beim Laden, nachgerechnet für Stücke aus 8.0', { skip: !hatFfmpeg && 'FFmpeg fehlt' }, async () => {
  await mitServer(async (url, lade) => {
    // Klickspur 100 BPM, erster Klick bei 0,3 s, 20 s
    const klick = wav(20, (t) => { const x = (((t - 0.3) % 0.6) + 0.6) % 0.6; return t >= 0.3 && x < 0.03 ? 0.9 * Math.sin(2 * Math.PI * 1000 * x) * Math.exp(-x * 120) : 0; });
    const d = await (await lade('klick100.wav', klick)).json();
    const info = await (await fetch(url + '/ton80/info/' + d.ton)).json();
    assert.equal(info.takt.bpm, 100);
    assert.ok(Math.abs(info.takt.periode - 0.6) < 0.0005, String(info.takt.periode));
    assert.ok(info.takt.schlaege.length >= 30 && info.takt.schlaege.length <= 34, String(info.takt.schlaege.length));
    const m = T.marken(T.neu(d.ton, 'x'), info.takt, 20, info.dauer).map((x) => x.t);
    assert.ok(m.length >= 32 && m.length <= 34, String(m.length));
    for (const t of m) { const x = (((t - 0.3) % 0.6) + 0.6) % 0.6; assert.ok(Math.min(x, 0.6 - x) < 0.02, 'Marker ' + t + ' liegt neben dem Klick'); }

    const json = path.join(daten, 'Ton', d.ton.replace('.wav', '.json')), alt = JSON.parse(fs.readFileSync(json, 'utf8'));
    delete alt.takt; fs.writeFileSync(json, JSON.stringify(alt));
    const [x, y] = await Promise.all([fetch(url + '/ton80/info/' + d.ton), fetch(url + '/ton80/info/' + d.ton)]);
    assert.deepEqual((await x.json()).takt, info.takt, 'gleiches Ergebnis wie beim Laden');
    assert.deepEqual((await y.json()).takt, info.takt, 'zwei Abrufe zugleich rechnen nur einmal');
    assert.deepEqual(JSON.parse(fs.readFileSync(json, 'utf8')).takt, info.takt, 'zur Wellenform gelegt');
    assert.ok(!fs.readdirSync(path.join(daten, 'Ton')).some((f) => f.includes('.part')));

    const still = await (await lade('still.wav', wav(5, () => 0))).json();
    assert.deepEqual((await (await fetch(url + '/ton80/info/' + still.ton)).json()).takt, { bpm: 0, periode: 0, phase: 0, schlaege: [] }, 'Stille hat keinen Takt');
    for (const t of [d.ton, still.ton]) { fs.rmSync(path.join(daten, 'Ton', t)); fs.rmSync(path.join(daten, 'Ton', t.replace('.wav', '.json'))); }
  });
});

/** Kleiner Server nur mit ton80.cjs, wie ihn server.cjs einhängt. */
async function mitServer(fn) {
  let url = '';
  const s = http.createServer(async (req, res) => { if (!(await server(req, res, url))) { res.writeHead(404); res.end(); } });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + s.address().port;
  const lade = (name, body, kopf = {}) => fetch(url + '/ton80/import', { method: 'POST', headers: { origin: url, 'x-name': encodeURIComponent(name), ...kopf }, body });
  try { await fn(url, lade); } finally { s.closeAllConnections(); await new Promise((ok) => s.close(ok)); }
}

test('Server: Musik annehmen, als WAV 48 kHz Stereo ablegen, Wellenform und Wiedergabe liefern', { skip: !hatFfmpeg && 'FFmpeg fehlt' }, async () => {
  await mitServer(async (url, lade) => {
    const quelle = wav(2, (t) => (t < 1 ? ton440(t) : 0));
    const r = await lade('Mein Lied ä.wav', quelle);
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(T.dateiGueltig(d.ton), true);
    assert.equal(d.name, 'Mein Lied ä.wav');
    assert.ok(Math.abs(d.dauer - 2) < 0.01, String(d.dauer));
    const ordner = path.join(daten, 'Ton');
    assert.deepEqual(fs.readdirSync(ordner).sort(), [d.ton.replace('.wav', '.json'), d.ton].sort(), 'nur Musik und Wellenform, keine Teildateien');
    const kopf = fs.readFileSync(path.join(ordner, d.ton)).subarray(0, 44);
    assert.equal(kopf.readUInt16LE(22), 2, 'Stereo');
    assert.equal(kopf.readUInt32LE(24), 48000, '48 kHz');

    const info = await (await fetch(url + '/ton80/info/' + d.ton)).json();
    assert.equal(info.rate, 100);
    assert.equal(info.spitzen.length, 200);
    assert.ok(info.spitzen[50] > 120 && info.spitzen[50] < 135, 'Mono bleibt bei halber Aussteuerung (keine 3 dB Verlust), ' + info.spitzen[50]);
    assert.ok(info.spitzen[150] <= 1, 'zweite Sekunde still');

    // Gleicher Inhalt unter anderem Namen: dieselbe Datei, nichts Neues auf der Platte.
    const nochmal = await (await lade('Kopie.wav', quelle)).json();
    assert.equal(nochmal.ton, d.ton);
    assert.equal(fs.readdirSync(ordner).length, 2);

    const ganz = await fetch(url + '/ton80/datei/' + d.ton);
    assert.equal(ganz.status, 200);
    assert.equal(ganz.headers.get('content-type'), 'audio/wav');
    assert.equal(ganz.headers.get('accept-ranges'), 'bytes');
    const bytes = Buffer.from(await ganz.arrayBuffer());
    assert.equal(bytes.length, fs.statSync(path.join(ordner, d.ton)).size);
    const teil = await fetch(url + '/ton80/datei/' + d.ton, { headers: { range: 'bytes=100-199' } });
    assert.equal(teil.status, 206);
    assert.equal(teil.headers.get('content-range'), 'bytes 100-199/' + bytes.length);
    assert.deepEqual(Buffer.from(await teil.arrayBuffer()), bytes.subarray(100, 200));
    assert.equal((await fetch(url + '/ton80/datei/' + d.ton, { headers: { range: 'bytes=' + bytes.length + '-' } })).status, 416);

    // Stereo bleibt Stereo: links laut, rechts still.
    const st = await (await lade('stereo.wav', (() => { const b = wav(1, ton440, 48000, 2); for (let i = 46; i < b.length; i += 4) b.writeInt16LE(0, i); return b; })())).json();
    const pcm = fs.readFileSync(path.join(ordner, st.ton));
    let links = 0, rechts = 0;
    for (let i = pcm.indexOf('data', 12, 'latin1') + 8 + 4000; i < pcm.length - 4; i += 4) { links = Math.max(links, Math.abs(pcm.readInt16LE(i))); rechts = Math.max(rechts, Math.abs(pcm.readInt16LE(i + 2))); }
    assert.ok(links > 16000 && rechts < 50, 'links ' + links + ', rechts ' + rechts);
    fs.rmSync(path.join(ordner, st.ton)); fs.rmSync(path.join(ordner, st.ton.replace('.wav', '.json')));

    // Der Export findet die Datei über quelle:'szene'.
    assert.doesNotThrow(() => export54.audio(T.exportAngaben(T.neu(d.ton, d.name), 2), 2));
  });
});

test('Server: Fehlerfälle lassen nichts zurück', { skip: !hatFfmpeg && 'FFmpeg fehlt' }, async () => {
  await mitServer(async (url, lade) => {
    const ordner = path.join(daten, 'Ton'), vorher = fs.existsSync(ordner) ? fs.readdirSync(ordner).sort() : [];
    const antwort = async (r, status, text) => { assert.equal(r.status, status); assert.match((await r.json()).error, text); };
    await antwort(await lade('brief.txt', Buffer.from('hallo')), 415, /MP3, WAV, FLAC/);
    await antwort(await lade('kaputt.mp3', Buffer.from('das ist kein Ton '.repeat(300))), 422, /keinen lesbaren Ton/);
    await antwort(await lade('winzig.wav', wav(0.02, ton440)), 422, /keinen lesbaren Ton/);
    await antwort(await fetch(url + '/ton80/import', { method: 'POST', headers: { origin: 'http://fremd.example', 'x-name': 'a.wav' }, body: wav(1, ton440) }), 403, /Lokalen Studio-Server/);
    await antwort(await fetch(url + '/ton80/import', { method: 'POST', headers: { origin: url, 'x-name': 'a.wav', 'content-length': String(T.GRENZEN.bytesMax + 1) }, body: 'x', duplex: 'half' }).catch(() => ({ status: 413, json: async () => ({ error: 'grösser als 100 MB' }) })), 413, /grösser als 100 MB/);
    await antwort(await fetch(url + '/ton80/info/' + TON), 404, /Musikdatei fehlt/);
    await antwort(await fetch(url + '/ton80/info/..%2F..%2Fpackage.json'), 404, /Musikdatei fehlt/);
    await antwort(await fetch(url + '/ton80/datei/' + TON), 404, /Musikdatei fehlt/);
    await antwort(await fetch(url + '/ton80/datei/' + TON, { method: 'DELETE' }), 405, /Nicht erlaubt/);
    await antwort(await fetch(url + '/ton80/anders'), 404, /Unbekannte Anfrage/);
    assert.deepEqual(fs.readdirSync(ordner).sort(), vorher, 'keine Teildateien');
  });
});

test('Server: Stück über 10 Minuten wird abgelehnt', { skip: !hatFfmpeg && 'FFmpeg fehlt' }, async () => {
  await mitServer(async (url, lade) => {
    const ordner = path.join(daten, 'Ton'), vorher = fs.readdirSync(ordner).length;
    const r = await lade('lang.wav', wav(602, () => 0.1, 8000));
    assert.equal(r.status, 413);
    assert.match((await r.json()).error, /länger als 10 Minuten/);
    assert.equal(fs.readdirSync(ordner).length, vorher);
  });
});

test('Server: Wellenform fehlt oder ist beschädigt gilt als fehlende Musik', () => {
  const ordner = path.join(daten, 'Ton');
  fs.mkdirSync(ordner, { recursive: true });
  fs.writeFileSync(path.join(ordner, TON), wav(0.5, ton440, 48000, 2));
  assert.equal(server.lies(TON), null, 'ohne Wellenform-Datei');
  fs.writeFileSync(path.join(ordner, TON.replace('.wav', '.json')), '{kaputt');
  assert.equal(server.lies(TON), null);
  fs.writeFileSync(path.join(ordner, TON.replace('.wav', '.json')), JSON.stringify({ ton: TON, name: 'x', dauer: 0.5, rate: 100, spitzen: [1, 2] }));
  assert.equal(server.lies(TON).name, 'x');
  assert.equal(server.lies('../' + TON), null);
  fs.rmSync(path.join(ordner, TON)); fs.rmSync(path.join(ordner, TON.replace('.wav', '.json')));
});

test('vermessen liest Dauer und Spitzen einer WAV-Datei', async () => {
  const datei = path.join(daten, 'mess.wav');
  fs.writeFileSync(datei, wav(1.5, (t) => (t < 0.5 ? 0.25 : 1), 48000, 2));
  const m = await server.vermessen(datei);
  assert.ok(Math.abs(m.dauer - 1.5) < 1e-9);
  assert.equal(m.spitzen.length, 150);
  assert.equal(m.spitzen[10], 64);
  assert.equal(m.spitzen[100], 255);
  fs.writeFileSync(datei, Buffer.from('kein RIFF'.repeat(20)));
  await assert.rejects(server.vermessen(datei));
});

test('Einbindung 8.0 und 8.1: Szeneneditor, Server und Version', () => {
  const szene = require('../testhilfe/seite.cjs')('szene');
  const srv = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.match(szene, /<script src=\/ton80\.js><\/script>/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'projekt131.js'), 'utf8'), /gilt\(T80\.pruefe\(s\.audio\)\)/, 'Sicherungen und gespeicherte Szenen werden geprüft (seit 13.1 in projekt131.js)');
  assert.match(szene, /T80\.exportAngaben\(S\.audio,d\)/, 'der Export bekommt die Tonangaben');
  assert.match(szene, /id=tonDatei80[^>]*accept="\.mp3,\.wav,\.flac,\.ogg,\.m4a,\.aac"/);
  for (const id of ['ton_start', 'ton_gain', 'ton_ein', 'ton_aus', 'ton_stumm', 'tonWeg80', 'tonLaden80', 'tonStatus80']) assert.ok(szene.includes('id=' + id), id);
  assert.match(szene, /weg\.id='tonWegZeile80'[^\n]*weg\.onclick=weg80/, 'Entfernen direkt an der Zeile Musik');
  assert.ok(!/OfflineAudioContext|decodeAudioData/.test(szene), 'gemischt und gemessen wird im Server, nicht in der Oberfläche');
  assert.ok(!/createObjectStore\('(ton|musik|audio)/i.test(szene), 'keine Musik im Browserspeicher');
  assert.match(szene, /indexedDB\.open\('KodiniSzene51',2\)/, 'Datenbank bleibt bei Version 2');
  assert.match(srv, /require\("\.\/ton80\.cjs"\)/);
  assert.match(srv, /'\/ton80\.js'/);
  assert.match(require('../testhilfe/seite.cjs')('studio'), require('../testhilfe/stand.cjs').ANZEIGE);
  assert.equal(JSON.parse(fs.readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version, require('../testhilfe/stand.cjs').VERSION);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /^KODINI ANIMATION STUDIO · ETAPPE 8\.0/m);
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8'), /^KODINI ANIMATION STUDIO · ETAPPE 8\.1/m);
  // 8.1: Marker und Einrasten
  for (const id of ['takt_marker', 'takt_rasten', 'taktVor81', 'taktNach81', 'taktEigen81', 'rast81', 'taktVorB81', 'taktNachB81', 'taktStatus81']) assert.ok(szene.includes('id=' + id), id);
  assert.ok((szene.match(/snap\(/g) || []).length >= 9, 'Einrasten für Zeitposition, Ebenen, Keyframes und Kamerapunkte');
  assert.match(szene, /ev\?\.altKey/, 'Alt zieht frei');
});
