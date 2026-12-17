'use strict';
// Etappe 13.1 · MP4-Export der Szene und des Visualizers (export54.cjs) mit echtem FFmpeg:
// Bildfolge, Tonmischung (Startstelle, Einblende, Lautstärke), Abbruch und Fehlerfälle ohne Reste.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-export131-'));
process.env.KODINI_DATEN = path.join(TMP, 'daten');
const VIDEOS = path.join(TMP, 'Videos');
fs.mkdirSync(VIDEOS);
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const export54 = require('../export54.cjs');
const hatFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
const ohne = !hatFfmpeg && 'FFmpeg ist auf diesem Rechner nicht installiert';
const URL0 = 'http://test.lokal', B = 1920, H = 1080, WAV = '0a1b2c3d-1111-4222-8333-444455556666.wav';

async function mitServer(fn) {
  const server = http.createServer((req, res) => export54(req, res, VIDEOS, URL0));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + server.address().port;
  const post = async (route, body, kopf = { Origin: URL0 }) => { const r = await fetch(basis + route, { method: 'POST', headers: kopf, body }); return [r.status, await r.json()]; };
  try { return await fn(post); } finally { server.close(); }
}
/** Einfarbiges Bild als RGBA-Bytes, wie die Zeichenfläche sie liefert. */
const bild = (r, g, b) => { const x = Buffer.alloc(B * H * 4); for (let i = 0; i < x.length; i += 4) { x[i] = r; x[i + 1] = g; x[i + 2] = b; x[i + 3] = 255; } return x; };
const ROT = bild(220, 30, 30), BLAU = bild(30, 30, 220);
const probe = (datei) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,pix_fmt:format=duration', '-of', 'json', datei]).toString());
const farbe = (datei, t) => [...execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', datei, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'])];
const pcm = (datei) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', datei, '-vn', '-f', 's16le', '-ac', '1', '-ar', '48000', 'pipe:1'], { maxBuffer: 64 * 1024 * 1024 }); return new Int16Array(b.buffer, b.byteOffset, b.length >> 1); };
const rms = (s, von, bis) => { let q = 0, a = Math.round(von * 48000), e = Math.min(s.length, Math.round(bis * 48000)); for (let i = a; i < e; i++) q += s[i] * s[i]; return Math.sqrt(q / Math.max(1, e - a)) / 32768; };
/** Tondatei: 1 s Stille, dann 2 s Sinus 440 Hz mit Spitze 0,125, 48 kHz Stereo (wie der Tonimport sie ablegt). */
function tondatei(ordner) {
  fs.mkdirSync(path.join(process.env.KODINI_DATEN, ordner), { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000,adelay=1000:all=1,pan=stereo|c0=c0|c1=c0', '-c:a', 'pcm_s16le', path.join(process.env.KODINI_DATEN, ordner, WAV)]);
}
const reste = () => fs.readdirSync(VIDEOS).filter((n) => !n.endsWith('.mp4'));

test('13.1 Szenenexport mit Musik: Bilder in der richtigen Reihenfolge, Ton ab der Startstelle, eingeblendet, halbe Lautstärke', { skip: ohne }, async () => {
  tondatei('Ton');
  await mitServer(async (post) => {
    // Musik ab Sekunde 1 der Datei (dort beginnt der Sinus), 0,4 s Einblende, 50 % Lautstärke
    const [s, start] = await post('/export54/start/24/1', JSON.stringify({ ton: WAV, startSample: 48000, ein: 0.4, aus: 0, quelle: 'szene', lautstaerke: 0.5 }));
    assert.equal(s, 200, JSON.stringify(start));
    assert.deepEqual([start.breite, start.hoehe], [B, H]);
    assert.deepEqual((await post('/export54/start/24/1'))[0], 409, 'ein zweiter Export zur selben Zeit wird abgelehnt');
    for (let i = 0; i < 24; i++) assert.deepEqual(await post('/export54/frame/' + start.token + '/' + i, i < 12 ? ROT : BLAU), [200, { n: i + 1 }]);
    const [s2, ende] = await post('/export54/finish/' + start.token);
    assert.equal(s2, 200, JSON.stringify(ende));
    assert.match(ende.file, /^Kodini-Szene-\d+-[a-f0-9]{6}\.mp4$/);
    const datei = path.join(VIDEOS, ende.file), p = probe(datei), v = p.streams.find((x) => x.codec_type === 'video'), a = p.streams.find((x) => x.codec_type === 'audio');
    assert.deepEqual([v.codec_name, v.width, v.height, v.r_frame_rate, v.nb_frames, v.pix_fmt], ['h264', B, H, '24/1', '24', 'yuv420p']);
    assert.equal(a.codec_name, 'aac');
    assert.ok(Math.abs(Number(p.format.duration) - 1) < 0.06, 'Länge ' + p.format.duration);
    const [r1, , b1] = farbe(datei, 0.1), [r2, , b2] = farbe(datei, 0.9);
    assert.ok(r1 > 150 && b1 < 90 && b2 > 150 && r2 < 90, 'erst rot, dann blau: ' + [r1, b1, r2, b2]);
    const t = pcm(datei), voll = 0.125 * 0.5 / Math.SQRT2;
    assert.ok(Math.abs(rms(t, 0.5, 0.95) - voll) < voll * 0.12, 'halbe Lautstärke nach der Einblende: ' + rms(t, 0.5, 0.95).toFixed(4) + ' statt ' + voll.toFixed(4));
    assert.ok(rms(t, 0.02, 0.1) < voll * 0.3, 'am Anfang eingeblendet: ' + rms(t, 0.02, 0.1).toFixed(4));
    assert.ok(rms(t, 0.15, 0.25) > voll * 0.25, 'der Ton beginnt an der Startstelle, nicht in der Stille davor: ' + rms(t, 0.15, 0.25).toFixed(4));
    assert.deepEqual(reste(), [], 'keine Teildatei');
  });
});

test('13.1 Export ohne Ton, Visualizer-Export, Abbruch und Fehler räumen auf', { skip: ohne }, async () => {
  tondatei('Schnitt');
  await mitServer(async (post) => {
    assert.deepEqual(await post('/export54/start/24/1', undefined, {}), [403, { error: 'Lokalen Studio-Server verwenden.' }]);
    assert.equal((await post('/export54/start/23/1'))[0], 500, 'Bildrate');
    assert.equal((await post('/export54/start/24/61'))[0], 500, 'Dauer');
    assert.equal((await post('/export54/start/24/1', JSON.stringify({ breite: 1000, hoehe: 1000 })))[0], 500, 'Bildgrösse');
    assert.equal((await post('/export54/start/24/1', JSON.stringify({ ton: '../x.wav', startSample: 0, ein: 0, aus: 0 })))[0], 500, 'fremde Tondatei');
    assert.equal((await post('/export54/frame/unbekannt/0', ROT))[0], 404, 'ohne laufenden Export');
    // stumm: ohne Tonangaben entsteht ein Video ohne Tonspur
    let [, start] = await post('/export54/start/24/1');
    for (let i = 0; i < 24; i++) await post('/export54/frame/' + start.token + '/' + i, ROT);
    let [, ende] = await post('/export54/finish/' + start.token);
    assert.match(ende.file, /^Kodini-Szene-/);
    assert.deepEqual(probe(path.join(VIDEOS, ende.file)).streams.map((x) => x.codec_type), ['video']);
    // Visualizer: Ton aus dem Schnittordner, eigener Dateiname
    [, start] = await post('/export54/start/24/1', JSON.stringify({ ton: WAV, startSample: 48000, ein: 0, aus: 0 }));
    for (let i = 0; i < 24; i++) await post('/export54/frame/' + start.token + '/' + i, BLAU);
    [, ende] = await post('/export54/finish/' + start.token);
    assert.match(ende.file, /^Kodini-Visualizer-\d+-[a-f0-9]{6}\.mp4$/);
    const voll = 0.125 / Math.SQRT2, laut = rms(pcm(path.join(VIDEOS, ende.file)), 0.1, 0.9);
    assert.ok(Math.abs(laut - voll) < voll * 0.12, 'volle Lautstärke ohne Angabe: ' + laut.toFixed(4));
    const fertig = fs.readdirSync(VIDEOS).length;
    // Abbruch von Hand
    [, start] = await post('/export54/start/24/1');
    await post('/export54/frame/' + start.token + '/0', ROT);
    assert.deepEqual(await post('/export54/stop/' + start.token), [200, {}]);
    // Fehler: Bild in falscher Reihenfolge, zu kleines Bild, zu frühes Fertig
    [, start] = await post('/export54/start/24/1');
    assert.equal((await post('/export54/frame/' + start.token + '/3', ROT))[0], 500, 'Bild 3 vor Bild 0');
    assert.equal((await post('/export54/frame/' + start.token + '/0', ROT))[0], 404, 'der Export ist danach beendet');
    [, start] = await post('/export54/start/24/1');
    assert.equal((await post('/export54/frame/' + start.token + '/0', ROT.subarray(0, 1000)))[0], 500, 'Bild mit falscher Grösse');
    [, start] = await post('/export54/start/24/1');
    await post('/export54/frame/' + start.token + '/0', ROT);
    assert.equal((await post('/export54/finish/' + start.token))[0], 500, 'Fertig nach einem von 24 Bildern');
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(fs.readdirSync(VIDEOS).length, fertig, 'kein zusätzliches Video');
    assert.deepEqual(reste(), [], 'keine Teildateien nach Abbruch und Fehlern');
    // danach ist ein neuer Export möglich
    [, start] = await post('/export54/start/24/1');
    assert.match(start.token, /^[a-f0-9-]{36}$/);
    await post('/export54/stop/' + start.token);
    await new Promise((r) => setTimeout(r, 300));
    assert.deepEqual(reste(), []);
  });
});
