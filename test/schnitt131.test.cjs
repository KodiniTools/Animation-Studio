'use strict';
// Etappe 13.1 · Videoschnitt und Tonmischung (schnitt.cjs): Prüfung des Schnitts, Filtergraph, Routen
// und das Ergebnis mit echtem FFmpeg (Länge, Bildrate, Bildblende, Lautstärke und Lage der Tonspuren).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-schnitt131-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
process.env.KODINI_EXPORTS = path.join(TMP, 'exports');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const schnitt = require('../schnitt.cjs');
const hatFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
const ohne = !hatFfmpeg && 'FFmpeg ist auf diesem Rechner nicht installiert';

const WAV = '0a1b2c3d-1111-4222-8333-444455556666.wav';
const BILD_TON = [{ codec_type: 'video', avg_frame_rate: '30/1', r_frame_rate: '30/1' }, { codec_type: 'audio' }];
const gut = (mehr = {}) => ({ a: 1, b: 3, vi: 0, vo: 0, ai: 0, ao: 0, g: 1, tracks: [], ...mehr });
const spur = (mehr = {}) => ({ file: WAV, name: 'Musik', start: 0, offset: 0, end: 10, g: 1, ...mehr });

test('13.1 Schnitt prüfen: gültige Schnitte, ältere gespeicherte Schnitte und alle Ablehnungen', () => {
  assert.doesNotThrow(() => schnitt.validate(gut()));
  assert.doesNotThrow(() => schnitt.validate(gut({ tracks: [spur({ fi: 0.5, fo: 1 })] })));
  assert.doesNotThrow(() => schnitt.validate(gut({ tracks: [spur()] })), 'Spuren aus älteren Ständen ohne eigene Blenden bleiben gültig');
  assert.doesNotThrow(() => schnitt.validate(gut({ tracks: [spur({ fi: null, fo: null })] })));
  assert.doesNotThrow(() => schnitt.validate(gut({ tracks: Array.from({ length: 8 }, () => spur()) })));
  for (const [was, m, meldung = /Schnitt prüfen/] of [
    ['Ende vor Anfang', gut({ a: 3, b: 1 })], ['Länge 0', gut({ a: 2, b: 2 })], ['Lautstärke über 1', gut({ g: 1.01 })], ['negative Blende', gut({ vi: -1 })],
    ['Zeit als Text', gut({ a: '1' })], ['NaN', gut({ ao: NaN })], ['über 24 Stunden', gut({ b: 86401 })], ['Spuren fehlen', gut({ tracks: undefined })],
    ['neun Spuren', gut({ tracks: Array.from({ length: 9 }, () => spur()) })],
    ['fremder Dateiname', gut({ tracks: [spur({ file: '../../geheim.wav' })] }), /Spur prüfen/], ['Datei ohne Endung', gut({ tracks: [spur({ file: WAV.slice(0, 36) })] }), /Spur prüfen/],
    ['Spurende vor Start', gut({ tracks: [spur({ start: 5, end: 4 })] }), /Spur prüfen/], ['Spur zu laut', gut({ tracks: [spur({ g: 2 })] }), /Spur prüfen/],
    ['Name fehlt', gut({ tracks: [spur({ name: undefined })] }), /Spur prüfen/], ['Blende als Text', gut({ tracks: [spur({ fi: 'x' })] }), /Spur prüfen/],
  ]) assert.throws(() => schnitt.validate(m), meldung, was);
});

test('13.1 Filtergraph: Bildschnitt, Blenden, Originalton und Tonspuren an der richtigen Stelle', () => {
  // nur Bild und Originalton
  let p = schnitt.plan(gut({ vi: 0.5, vo: 0.25, ai: 0.2, ao: 0.4, g: 0.8 }), BILD_TON);
  assert.deepEqual([p.rate, p.len, p.eingaben, p.ton], ['30/1', 2, [], true]);
  assert.equal(p.filter, '[0:v:0]trim=start=1:end=3,setpts=PTS-STARTPTS,pad=ceil(iw/2)*2:ceil(ih/2)*2,fade=t=in:d=0.5,fade=t=out:st=1.750000:d=0.25[vid];'
    + '[0:a:0]aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,volume=0.8,adelay=0S:all=1,asetpts=N/SR/TB,atrim=start=1:end=3,asetpts=PTS-STARTPTS,afade=t=in:d=0.2,afade=t=out:st=1.600000:d=0.4[s0];'
    + 'anullsrc=r=48000:cl=stereo:d=2[sil];[sil][s0]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.97:level=0:latency=1[aud]');
  // stumme Quelle ohne Spuren: kein Ton im Ergebnis
  p = schnitt.plan(gut(), [BILD_TON[0]]);
  assert.equal(p.ton, false);
  assert.equal(p.filter, '[0:v:0]trim=start=1:end=3,setpts=PTS-STARTPTS,pad=ceil(iw/2)*2:ceil(ih/2)*2[vid]');
  // Bildrate 0/0 (manche Aufnahmen): die Grundrate gilt
  assert.equal(schnitt.plan(gut(), [{ codec_type: 'video', avg_frame_rate: '0/0', r_frame_rate: '25/1' }]).rate, '25/1');
  // Tonspur beginnt bei 2 s auf der Zeitleiste, ist ab 0,5 s ihres Materials zu hören und läuft über den Schnitt hinaus
  p = schnitt.plan(gut({ ao: 0.25, tracks: [spur({ start: 2, offset: 0.5, end: 5, g: 0.5, fi: 0.1 })] }), BILD_TON);
  assert.deepEqual(p.eingaben, [WAV]);
  const s1 = p.filter.split(';').find((f) => f.endsWith('[s1]'));
  assert.equal(s1, '[1:a:0]atrim=start_sample=24000:end_sample=72000,asetpts=N/SR/TB,volume=0.5,afade=t=in:d=0.1,afade=t=out:st=0.750000:d=0.25,adelay=48000S:all=1,asetpts=N/SR/TB[s1]',
    'eine Sekunde Material ab 0,5 s, eigene Einblende, Ausblende des Schnitts, eine Sekunde nach Schnittbeginn');
  assert.match(p.filter, /\[sil\]\[s0\]\[s1\]amix=inputs=3:/);
  // Spur beginnt vor dem Schnitt: ihr Material wird um die übersprungene Zeit vorgerückt, kein Versatz
  p = schnitt.plan(gut({ tracks: [spur({ start: 0, offset: 0, end: 2, fo: 0 })] }), BILD_TON);
  assert.match(p.filter, /\[1:a:0\]atrim=start_sample=48000:end_sample=96000,asetpts=N\/SR\/TB,volume=1,adelay=0S:all=1/);
  // Spur ganz ausserhalb des Schnitts: wird geladen, aber nicht gemischt; zweite Spur behält ihre Eingangsnummer
  p = schnitt.plan(gut({ g: 0, tracks: [spur({ start: 4, end: 6 }), spur({ file: WAV.replace('0a', '0b'), start: 1, end: 2 })] }), [BILD_TON[0]]);
  assert.deepEqual(p.eingaben, [WAV, WAV.replace('0a', '0b')]);
  assert.doesNotMatch(p.filter, /\[s1\]/);
  assert.match(p.filter, /\[2:a:0\]atrim=start_sample=0:end_sample=48000.*\[s2\];anullsrc=r=48000:cl=stereo:d=2\[sil\];\[sil\]\[s2\]amix=inputs=2:/);
  // Blenden sind nie länger als das Stück
  assert.match(schnitt.plan(gut({ a: 0, b: 0.5, vi: 2, vo: 2 }), BILD_TON).filter, /fade=t=in:d=0\.5,fade=t=out:st=0\.000000:d=0\.5\[vid\]/);
});

/** Kleiner Server um das Modul, wie server.cjs es einbindet. */
async function mitServer(fn) {
  const url = 'http://test.lokal';
  const server = http.createServer(async (req, res) => { try { if (!(await schnitt(req, res, () => [], url))) { res.writeHead(404); res.end(); } } catch { res.writeHead(500); res.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const post = async (route, body, kopf = {}) => {
    const r = await fetch(basis + route, { method: 'POST', headers: { Origin: url, 'X-Studio': '3', ...kopf }, body: body instanceof Uint8Array ? body : JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch { /* kein JSON */ }
    return [r.status, j];
  };
  try { return await fn(post, basis); } finally { server.close(); }
}
const still = (fn) => async (...a) => { const alt = console.error; console.error = () => {}; try { return await fn(...a); } finally { console.error = alt; } };

test('13.1 Routen: Schnitt sichern und laden, Versionen, Zugriff nur vom Studio', still(async () => {
  await mitServer(async (post, basis) => {
    const id = 'file:Mein Clip.mp4', m = gut({ vi: 0.5, tracks: [spur({ fi: 0.2 })] });
    assert.deepEqual(await post('/laden', { id }), [200, null], 'noch nichts gespeichert');
    assert.deepEqual(await post('/sichern', { id, m }), [200, true]);
    assert.deepEqual(await post('/laden', { id }), [200, m]);
    assert.deepEqual(await post('/laden', { id: 'file:Anderer.mp4' }), [200, null], 'jedes Video hat seinen eigenen Schnitt');
    assert.deepEqual(await post('/versionen', { id }), [200, []], 'der erste Stand braucht keine Vorversion');
    assert.equal((await post('/sichern', { id, m: gut({ b: 0 }) }))[0], 400, 'ungültiger Schnitt wird nicht gespeichert');
    assert.deepEqual(await post('/laden', { id }), [200, m], 'der gespeicherte Stand bleibt');
    assert.equal((await post('/version', { id, t: 12345 }))[0], 404);
    // ein Stand aus einer älteren Etappe (Spur ohne eigene Blenden) wird unverändert geladen
    const alt = gut({ tracks: [{ file: WAV, name: 'Alt', start: 0, offset: 0, end: 4, g: 0.7 }] });
    assert.deepEqual(await post('/sichern', { id: 'gold', m: alt }), [200, true]);
    assert.deepEqual(await post('/laden', { id: 'gold' }), [200, alt]);
    // Zugriffsschutz
    assert.equal((await post('/laden', { id }, { Origin: 'http://fremd.example' }))[0], 403);
    assert.equal((await post('/laden', { id }, { 'X-Studio': '2' }))[0], 403);
    assert.equal((await fetch(basis + '/laden')).status, 403, 'nur POST');
    assert.equal((await post('/sichern', { id, m: gut({ tracks: [spur({ name: 'x'.repeat(33000) })] }) }))[0], 413, 'zu grosse Anfrage');
    assert.equal((await post('/ausgabe', { id: 'file:gibtsnicht.mp4', m }))[0], 400, 'unbekanntes Video');
    assert.equal((await post('/ausgabe', { id: 'gold', m: gut({ g: 2 }) }))[0], 400);
    assert.equal((await fetch(basis + '/ton/' + WAV)).status, 404, 'Tonspur fehlt');
    assert.equal((await fetch(basis + '/anderes')).status, 404, 'fremde Adressen übernimmt das Modul nicht');
    assert.equal(fs.existsSync(process.env.KODINI_EXPORTS), false, 'abgelehnte Aufträge legen nichts an, auch keinen Ordner');
  });
}));

// Messhilfen: Ton als Mono-Samples, Bildhelligkeit eines Einzelbilds
const pcm = (datei, von, dauer) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(von), '-t', String(dauer), '-i', datei, '-vn', '-f', 's16le', '-ac', '1', '-ar', '48000', 'pipe:1'], { maxBuffer: 64 * 1024 * 1024 }); return new Int16Array(b.buffer, b.byteOffset, b.length >> 1); };
const rms = (s, von, bis) => { let q = 0, a = Math.round(von * 48000), e = Math.min(s.length, Math.round(bis * 48000)); for (let i = a; i < e; i++) q += s[i] * s[i]; return Math.sqrt(q / Math.max(1, e - a)) / 32768; };
const hell = (datei, t) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', datei, '-frames:v', '1', '-vf', 'scale=32:18,format=gray', '-f', 'rawvideo', 'pipe:1']); return b.reduce((x, y) => x + y, 0) / b.length; };
const probe = (datei) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels:format=duration', '-of', 'json', datei]).toString());

test('13.1 Echtes FFmpeg: Schnitt mit Bildblende, stummem Originalton und Tonspur ab der Mitte', { skip: ohne }, still(async () => {
  await mitServer(async (post) => {
    // Sinuston 440 Hz, 3 s, Spitze 0,125 (Vorgabe von FFmpeg), Stereo, als Tonimport.
    // (Eine Mono-Datei legt FFmpeg beim Import mit −3 dB auf beide Kanäle; das ist hier nicht Gegenstand.)
    const ton = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3:sample_rate=44100,pan=stereo|c0=c0|c1=c0', '-f', 'wav', 'pipe:1']);
    const [status, antwort] = await post('/ton', new Uint8Array(ton));
    assert.equal(status, 200);
    assert.match(antwort.file, /^[a-f0-9-]{36}\.wav$/);
    const wav = path.join(process.env.KODINI_DATEN, 'Schnitt', antwort.file), w = probe(wav).streams[0];
    assert.deepEqual([w.sample_rate, w.channels], ['48000', 2], 'der Import vereinheitlicht auf 48 kHz Stereo');
    assert.deepEqual(fs.readdirSync(path.dirname(wav)).filter((n) => n.endsWith('.part')), [], 'keine Reste vom Import');
    // Schnitt 1 s bis 3 s des Beispielvideos, Bild blendet 0,6 s ein, Originalton aus, Musik ab Schnittmitte mit halber Lautstärke
    const m = gut({ a: 1, b: 3, vi: 0.6, g: 0, tracks: [spur({ file: antwort.file, start: 2, offset: 0, end: 5, g: 0.5 })] });
    const [s2, ziel] = await post('/ausgabe', { id: 'gold', m });
    assert.equal(s2, 200);
    assert.equal(path.dirname(ziel), path.resolve(process.env.KODINI_EXPORTS));
    assert.match(path.basename(ziel), /^Kodini-\d{4}-\d\d-\d\dT[\d-]+Z\.mp4$/);
    const p = probe(ziel), bild = p.streams.find((s) => s.codec_type === 'video'), klang = p.streams.find((s) => s.codec_type === 'audio');
    assert.deepEqual([bild.codec_name, bild.width, bild.height, bild.r_frame_rate], ['h264', 1920, 1080, '30/1']);
    assert.deepEqual([klang.codec_name, klang.sample_rate, klang.channels], ['aac', '48000', 2]);
    assert.ok(Math.abs(Number(p.format.duration) - 2) < 0.06, 'Länge ' + p.format.duration);
    // Bild: am Anfang dunkel, nach der Blende so hell wie die Quelle an derselben Stelle
    const dunkel = hell(ziel, 0), halb = hell(ziel, 0.3), spaeter = hell(ziel, 1.5), quelle = hell(path.join(__dirname, '..', 'Beispiele', 'gold.mp4'), 2.5);
    // Schwarz liegt bei Video auf dem Wert 16, deshalb zählt der Verlauf: schwarz, halb eingeblendet, voll
    assert.ok(dunkel < 17 && halb > dunkel + 1 && spaeter > halb + 3, 'Einblende: ' + [dunkel, halb, spaeter].map((x) => x.toFixed(1)).join(' / '));
    assert.ok(Math.abs(spaeter - quelle) < 3, 'Bild stammt von der richtigen Stelle der Quelle: ' + spaeter.toFixed(1) + ' / ' + quelle.toFixed(1));
    // Ton: erste Sekunde still (Original aus, Musik noch nicht da), zweite Sekunde Sinus mit halber Lautstärke
    const s = pcm(ziel, 0, 2), erwartet = 0.125 * 0.5 / Math.SQRT2;
    assert.ok(rms(s, 0.05, 0.9) < 0.002, 'Stille vor der Musik: ' + rms(s, 0.05, 0.9));
    assert.ok(Math.abs(rms(s, 1.15, 1.9) - erwartet) < erwartet * 0.12, 'Musik mit halber Lautstärke: ' + rms(s, 1.15, 1.9).toFixed(4) + ' statt ' + erwartet.toFixed(4));
    assert.deepEqual(fs.readdirSync(process.env.KODINI_EXPORTS), [path.basename(ziel)], 'nur das fertige Video, keine Teildatei');
  });
}));

test('13.1 Echtes FFmpeg: Originalton mit halber Lautstärke und Ausblende', { skip: ohne }, still(async () => {
  await mitServer(async (post) => {
    const gold = path.join(__dirname, '..', 'Beispiele', 'gold.mp4');
    const [status, ziel] = await post('/ausgabe', { id: 'gold', m: gut({ a: 2, b: 3.5, g: 0.5, ao: 0.5 }) });
    assert.equal(status, 200);
    assert.ok(Math.abs(Number(probe(ziel).format.duration) - 1.5) < 0.06);
    const aus = pcm(ziel, 0, 1.5), ein = pcm(gold, 2, 1.5);
    const v = rms(aus, 0.1, 0.9) / rms(ein, 0.1, 0.9);
    assert.ok(rms(ein, 0.1, 0.9) > 0.01, 'das Beispielvideo hat an dieser Stelle Ton');
    assert.ok(Math.abs(v - 0.5) < 0.06, 'halbe Lautstärke des Originaltons: Verhältnis ' + v.toFixed(3));
    assert.ok(rms(aus, 1.4, 1.5) < rms(aus, 0.1, 0.9) * 0.25, 'am Ende ausgeblendet');
  });
}));
