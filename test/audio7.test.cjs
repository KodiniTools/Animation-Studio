'use strict';
// Tests für audio7.js (Etappe 7.1). Start: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../audio7.js');

const wurzel = path.join(__dirname, '..');
const SR = A.SAMPLE_RATE;
const nah = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, a + ' ≠ ' + b);
const ton = (hz, sek, amp = 0.5) => {
  const s = new Float32Array(Math.round(SR * sek));
  for (let i = 0; i < s.length; i++) s[i] = amp * Math.sin((2 * Math.PI * hz * i) / SR);
  return s;
};
/** Klicktrack: kurzer 1-kHz-Impuls alle `abstand` Sekunden. */
const klicks = (sek, abstand) => {
  const s = new Float32Array(SR * sek);
  for (let k = 0; k * abstand < sek; k++) {
    const p = Math.round(k * abstand * SR);
    for (let i = 0; i < 240 && p + i < s.length; i++) s[p + i] = 0.8 * Math.sin((2 * Math.PI * 1000 * i) / SR) * Math.exp(-i / 40);
  }
  return s;
};
const index = (id) => A.BEREICHE.findIndex((b) => b.id === id);

test('fft: Einzelton landet im richtigen Bin, Rücktransformation stimmt', () => {
  const n = 64, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * 5 * i) / n);
  const original = Float64Array.from(re);
  A.fft(re, im);
  for (let k = 0; k < n; k++) nah(Math.hypot(re[k], im[k]), k === 5 || k === n - 5 ? n / 2 : 0, 1e-9);
  // Rücktransformation über konjugierte Eingabe
  for (let k = 0; k < n; k++) im[k] = -im[k];
  A.fft(re, im);
  for (let i = 0; i < n; i++) nah(re[i] / n, original[i], 1e-12);
  assert.throws(() => A.fft(new Float64Array(6), new Float64Array(6)), /Zweierpotenz/);
  assert.throws(() => A.fft(new Float64Array(8), new Float64Array(4)), /gleich lang/);
});

test('Bereiche: lückenlos von 20 Hz bis 16 kHz, Gesamtlautstärke zuletzt', () => {
  assert.equal(A.BEREICHE.length, 7);
  for (let i = 1; i < 6; i++) assert.equal(A.BEREICHE[i].von, A.BEREICHE[i - 1].bis);
  assert.deepEqual([A.BEREICHE[0].von, A.BEREICHE[5].bis], [20, 16000]);
  assert.equal(A.BEREICHE[6].id, 'gesamt');
});

test('Sinustöne schlagen nur in ihrem Bereich aus', () => {
  const faelle = [[40, 'subbass'], [120, 'bass'], [350, 'tiefmitten'], [1000, 'mitten'], [4000, 'hochmitten'], [10000, 'hoehen']];
  for (const [hz, id] of faelle) {
    const spur = A.analyse(ton(hz, 2), SR);
    const w = A.baender(spur, 1, true);
    for (let b = 0; b < 6; b++) {
      if (b === index(id)) assert.ok(w[b] > 0.95, hz + ' Hz: ' + id + ' = ' + w[b]);
      else assert.ok(w[b] < 0.02, hz + ' Hz streut in ' + A.BEREICHE[b].id + ': ' + w[b]);
    }
    assert.ok(w[index('gesamt')] > 0.95);
  }
});

test('Stille und leeres Signal: alles null, keine Beats, kein Tempo', () => {
  for (const s of [new Float32Array(SR * 2), new Float32Array(0)]) {
    const spur = A.analyse(s, SR);
    assert.equal(spur.stumm, true);
    assert.equal(spur.bpm, 0);
    assert.deepEqual(A.beats(spur), []);
    assert.ok(A.baender(spur, 1).every((v) => v === 0));
    assert.ok(A.spektrum(spur, 1).every((v) => v === 0));
  }
  assert.throws(() => A.analyseStart(null, SR), /Tonsignal/);
  assert.throws(() => A.analyseStart(new Float32Array(10), 0), /Abtastrate/);
});

test('Übersteuertes Signal bleibt im Wertebereich 0…1', () => {
  const s = ton(200, 2, 4).map((v) => Math.max(-1, Math.min(1, v)));
  const spur = A.analyse(s, SR);
  for (const feld of [spur.roh, spur.glatt]) for (const v of feld) assert.ok(v >= 0 && v <= 1);
  for (const v of spur.spektrum) assert.ok(v >= 0 && v <= 255);
});

test('Klicktrack 120 BPM: 60 Beats in 30 s, Tempo 120, Spitze im Bild des Klicks', () => {
  const spur = A.analyse(klicks(30, 0.5), SR);
  assert.equal(spur.n, 30 * A.RATE + 1);
  nah(spur.bpm, 120, 1);
  for (const e of [0, 0.5, 1]) assert.equal(A.beats(spur, e).length, 60, 'Empfindlichkeit ' + e);
  const liste = A.beats(spur);
  liste.forEach((b, k) => nah(b.t, k * 0.5, 0.034));
  // Bildgenau: Die Gesamtlautstärke hat ihr Maximum im Analysebild des Klicks.
  const g = index('gesamt');
  for (const k of [3, 10, 41]) {
    const mitte = Math.round(k * 0.5 * A.RATE);
    let best = mitte - 8;
    for (let i = mitte - 8; i <= mitte + 8; i++) if (spur.roh[i * 7 + g] > spur.roh[best * 7 + g]) best = i;
    assert.equal(best, mitte);
  }
});

test('Tempo: 100 BPM wird erkannt, gleichmässiger Ton ergibt kein Tempo', () => {
  nah(A.analyse(klicks(20, 0.6), SR).bpm, 100, 1);
  const gleich = A.analyse(ton(440, 6), SR);
  assert.equal(gleich.bpm, 0);
  // Nur der harte Einsatz und das harte Ende gelten als Anschlag.
  for (const x of A.beats(gleich)) assert.ok(x.t < 0.1 || x.t > 5.9, 'Beat mitten im Ton bei ' + x.t);
});

test('Analyse in Portionen liefert dasselbe wie in einem Stück und ist wiederholbar', () => {
  const s = klicks(4, 0.5);
  const ganz = A.analyse(s, SR);
  const z = A.analyseStart(s, SR);
  assert.throws(() => A.analyseEnde(z), /noch nicht fertig/);
  let runden = 0;
  while (!A.analyseSchritt(z, 37)) runden++;
  assert.ok(runden > 3);
  const teil = A.analyseEnde(z);
  assert.deepEqual(teil.glatt, ganz.glatt);
  assert.deepEqual(teil.spektrum, ganz.spektrum);
  assert.deepEqual(teil.anschlag, ganz.anschlag);
  assert.deepEqual(A.analyse(s, SR).roh, ganz.roh);
});

test('Werte zur Zeit t: Interpolation, Ränder, Glättung klingt ab', () => {
  const spur = A.analyse(klicks(4, 1), SR);
  const g = index('gesamt');
  const a = A.baender(spur, 2, true)[g], b = A.baender(spur, 2 + 1 / A.RATE, true)[g];
  nah(A.baender(spur, 2 + 0.5 / A.RATE, true)[g], (a + b) / 2, 1e-6);
  assert.deepEqual(A.baender(spur, -5), A.baender(spur, 0));
  assert.deepEqual(A.baender(spur, 99), A.baender(spur, spur.dauer));
  assert.deepEqual(A.baender(spur, NaN), A.baender(spur, 0));
  // Nach dem Klick ist der geglättete Wert noch da, der rohe schon weg.
  assert.ok(A.baender(spur, 2.1)[g] > A.baender(spur, 2.1, true)[g]);
  const sp = A.spektrum(spur, 2);
  assert.equal(sp.length, A.SPEKTRUM_N);
  assert.ok(Math.max(...sp) > 0.5);
  const ziel = new Float32Array(A.SPEKTRUM_N);
  assert.equal(A.spektrum(spur, 2, ziel), ziel);
});

test('Spektrum: tiefer Ton links, hoher Ton rechts', () => {
  const spitze = (hz) => {
    const sp = A.spektrum(A.analyse(ton(hz, 1.5), SR), 0.75);
    return sp.indexOf(Math.max(...sp));
  };
  const tief = spitze(60), mitte = spitze(1000), hoch = spitze(10000);
  assert.ok(tief < 12 && mitte > 28 && mitte < 42 && hoch > 54, [tief, mitte, hoch].join(' '));
});

test('beatPuls: null vor dem ersten Beat, voll am Beat, danach abklingend', () => {
  const liste = [{ t: 1, s: 1 }, { t: 2, s: 0.5 }];
  assert.equal(A.beatPuls(liste, 0.5), 0);
  assert.equal(A.beatPuls([], 3), 0);
  nah(A.beatPuls(liste, 1), 1);
  nah(A.beatPuls(liste, 1.22, 0.22), Math.exp(-1), 1e-9);
  nah(A.beatPuls(liste, 2), 0.5);
  assert.ok(A.beatPuls(liste, 2.5) < A.beatPuls(liste, 2.1));
});

test('blende: linear wie afade, begrenzt auf 0…1', () => {
  assert.equal(A.blende(0, 30, 2, 3), 0);
  nah(A.blende(1, 30, 2, 3), 0.5);
  assert.equal(A.blende(15, 30, 2, 3), 1);
  nah(A.blende(28.5, 30, 2, 3), 0.5);
  assert.equal(A.blende(30, 30, 2, 3), 0);
  assert.equal(A.blende(0, 30, 0, 0), 1);
  assert.equal(A.blende(31, 30, 0, 3), 0);
});

test('ausschnitt: Grenzen, Standardwerte, samplegenauer Start', () => {
  assert.deepEqual(A.ausschnitt({ start: 60, dauer: 30, ein: 1, aus: 2 }, 240), { start: 60, dauer: 30, ein: 1, aus: 2, startSample: 60 * SR });
  assert.equal(A.ausschnitt({ start: 230, dauer: 30 }, 240).start, 210, 'Start rückt vor das Ende');
  assert.equal(A.ausschnitt({ start: -4, dauer: 30 }, 240).start, 0);
  assert.equal(A.ausschnitt({ dauer: 60 }, 12.7).dauer, 12, 'Dauer höchstens die ganze Sekundenzahl des Stücks');
  assert.equal(A.ausschnitt({ dauer: 500 }, 900).dauer, A.DAUER_MAX);
  assert.equal(A.ausschnitt({ dauer: 0 }, 900).dauer, 1);
  assert.equal(A.ausschnitt(null, 900).dauer, 30);
  const eng = A.ausschnitt({ dauer: 4, ein: 5, aus: 5 }, 900);
  nah(eng.ein + eng.aus, 4, 0.011);
  assert.equal(A.ausschnitt({ ein: 99 }, 900).ein, A.BLENDE_MAX);
  const s = A.ausschnitt({ start: 1.23456789, dauer: 15 }, 100);
  assert.equal(s.startSample, Math.round(1.23456789 * SR));
  assert.equal(s.start, s.startSample / SR);
  assert.throws(() => A.ausschnitt({}, 0.5), /kürzer als 1 Sekunde/);
  assert.throws(() => A.ausschnitt({}, NaN), /kürzer/);
});

test('huellkurve und zeitText', () => {
  const h = A.huellkurve(Float32Array.from([0.5, -0.25, 0.1, -0.9]), 2);
  assert.deepEqual(Array.from(h).map((v) => Math.round(v * 100) / 100), [-0.25, 0.5, -0.9, 0.1]);
  assert.equal(A.huellkurve(new Float32Array(0), 3).length, 6);
  assert.equal(A.zeitText(0), '0:00,0');
  assert.equal(A.zeitText(75.26), '1:15,3');
  assert.equal(A.zeitText(59.96), '1:00,0');
  assert.equal(A.zeitText(-3), '0:00,0');
});

test('Einbindung: Server liefert Seite und Modul, Studio hat den Einstieg', () => {
  const server = fs.readFileSync(path.join(wurzel, 'server.cjs'), 'utf8');
  assert.match(server, /'\/visualizer'/);
  assert.match(server, /'\/audio7\.js'/);
  const seite = fs.readFileSync(path.join(wurzel, 'visualizer.html'), 'utf8');
  assert.match(seite, /src="?\/audio7\.js/);
  const studio = fs.readFileSync(path.join(wurzel, 'studio.html'), 'utf8');
  assert.match(studio, /id=visual70/);
  assert.match(studio, /Lokal · Etappe 9\.5/);
});

test('Export mit Ton: Tonangaben werden geprüft, FFmpeg-Filter ist samplegenau', () => {
  const os = require('node:os');
  const daten = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-audio7-'));
  const alt = process.env.KODINI_DATEN;
  process.env.KODINI_DATEN = daten;
  try {
    const { audio } = require('../export54.cjs');
    const name = '12345678-1234-1234-1234-123456789abc.wav';
    fs.mkdirSync(path.join(daten, 'Schnitt'), { recursive: true });
    assert.throws(() => audio({ ton: name, startSample: 0, ein: 0, aus: 0 }, 30), /Tondatei fehlt/);
    fs.writeFileSync(path.join(daten, 'Schnitt', name), 'RIFF');
    const args = audio({ ton: name, startSample: 2880000, ein: 1, aus: 2.5 }, 30);
    const filter = args[args.indexOf('-filter_complex') + 1];
    assert.equal(filter, '[1:a:0]atrim=start_sample=2880000:end_sample=4320000,asetpts=N/SR/TB,afade=t=in:d=1,afade=t=out:st=27.500000:d=2.5,apad[ton]');
    assert.equal(args[args.indexOf('-i') + 1], path.join(daten, 'Schnitt', name));
    assert.equal(args[args.indexOf('-t') + 1], '30');
    assert.ok(!args.includes('-an'));
    assert.ok(!audio({ ton: name, startSample: 0, ein: 0, aus: 0 }, 5).join(' ').includes('afade'), 'ohne Blenden kein afade');
    const falsch = [null, 'x', {}, { ton: '../' + name, startSample: 0, ein: 0, aus: 0 }, { ton: name, startSample: -1, ein: 0, aus: 0 },
      { ton: name, startSample: 1.5, ein: 0, aus: 0 }, { ton: name, startSample: 0, ein: 6, aus: 0 }, { ton: name, startSample: 0, ein: 3, aus: 3 },
      { ton: name, startSample: 0, ein: '1', aus: 0 }, { ton: name, startSample: 0, ein: NaN, aus: 0 }, { ton: name, startSample: 9e9, ein: 0, aus: 0 }];
    for (const p of falsch) assert.throws(() => audio(p, 5), /Tonangaben ungültig/, JSON.stringify(p));
  } finally {
    if (alt === undefined) delete process.env.KODINI_DATEN; else process.env.KODINI_DATEN = alt;
    fs.rmSync(daten, { recursive: true, force: true });
  }
});

test('Etappe 9.5: Player im Audio Visualizer hat alle Steuerungen, getrennt von den Einstellungen der Visualisierung', () => {
  const seite = fs.readFileSync(path.join(wurzel, 'visualizer.html'), 'utf8');
  for (const id of ['anfang95', 'rueck95', 'play', 'stopp95', 'vor95', 'clock', 'scrub', 'schleife95', 'stumm95', 'laut95', 'voll95']) assert.match(seite, new RegExp('id=' + id + '[ >]'), id);
  const leiste = seite.slice(seite.indexOf('id=transport'), seite.indexOf('id=status'));
  assert.equal((leiste.match(/<button /g) || []).length, 8);
  assert.equal((leiste.match(/<button [^>]*aria-label=/g) || []).length, 8, 'jeder Knopf hat einen Namen für Vorlesehilfen');
  assert.ok(seite.includes("source.connect(node).connect(ausgang95())"), 'die Wiedergabe läuft über den Ausgang mit der Lautstärke des Players');
  assert.ok(seite.includes("PKEY95='kodini-visualizer-player95'") && !/remember\(\)[^\n]*P95/.test(seite), 'Lautstärke, Stumm und Wiederholen stehen nicht in den Einstellungen der Visualisierung');
  assert.ok(seite.includes("if(P95.schleife)play()"));
  assert.ok(seite.includes("'anfang95','rueck95','stopp95','vor95','schleife95','voll95'])$(id).disabled=!ok"), 'ohne Musik und während der Arbeit gesperrt');
  assert.match(fs.readFileSync(path.join(wurzel, 'Anleitung.txt'), 'utf8').slice(0, 200), /ETAPPE 9\.5/);
  assert.match(fs.readFileSync(path.join(wurzel, 'README.md'), 'utf8'), /Player \(9\.5\)/);
});
