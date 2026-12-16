/*
 * Kodini Animation Studio · Etappe 7.2 · Shader der GPU-Visualisierungen
 *
 * Sieben Fragment-Shader für WebGL2, jeder rechnet ein ganzes Bild. Sie hängen
 * nur von ihren Eingaben ab (siehe KOPF), nie von einer Uhr oder vom Bild davor.
 * gpu72.js bildet die Eingaben aus der Analysespur zur Zeit t.
 *
 * Herkunft: Tunnel, Galaxy, Liquid Motion, Audio Landscape, Electric Energy und
 * Neon Waves beruhen auf den GPU-Presets des Projekts KodiniTools/Visualizer
 * (src/lib/visualizers/gl, MIT-Lizenz, Copyright (c) 2025 Dinko Ramić). Für das
 * Studio umgebaut: Weg statt Zeit mal Tempo, zwei Farben statt eines Farbtons,
 * Blitze an Beats gebunden, Spektrumverlauf aus der Analysespur.
 * 3D Equalizer ist neu.
 */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === 'object' && module.exports) module.exports = modul;
  else wurzel.Shader72 = modul;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Namen aller Eingaben, die gpu72.js setzt. */
  const EINGABEN = Object.freeze([
    'uResolution', 'uTime', 'uWeg', 'uBands', 'uOnset', 'uC1', 'uC2', 'uGain', 'uLeucht', 'uPuls',
    'uAudio', 'uBoltSeed', 'uBoltLife',
  ]);

  const ECKEN = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  const KOPF = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 fragColor;

uniform vec2  uResolution; // Bildgrösse in Pixeln
uniform float uTime;       // Sekunden ab Beginn des Ausschnitts
uniform float uWeg;        // zurückgelegter Weg in Sekunden: läuft mit der Lautstärke, in Stille langsam
uniform vec4  uBands;      // Bass, Mitten, Höhen, Gesamtlautstärke (0–1)
uniform vec4  uOnset;      // Anschlag Bass, Mitten, Höhen, Beat (0–1)
uniform vec3  uC1;         // Farbe 1 (0–1)
uniform vec3  uC2;         // Farbe 2 (0–1)
uniform float uGain;       // Ausschlag: Regler „Reaktion“ mal Regel „Wellen und Formen“
uniform float uLeucht;     // Regel „Leuchtintensität“ (0–2)
uniform float uPuls;       // Lichtimpuls der Beats (0–1)
uniform sampler2D uAudio;  // Spektrum: x = Frequenz, y = Alter (unten jetzt, oben vor gut zwei Sekunden)
uniform vec4  uBoltSeed;   // Electric Energy: Kennzahl je Blitz (0 = keiner)
uniform vec4  uBoltLife;   // Electric Energy: Leben je Blitz, 1 → 0

#define PI  3.14159265359
#define TAU 6.28318530718
#define VERLAUF 128.0

// Spektrum 0–1, x = 0 tiefe … 1 hohe Frequenzen; alter 0 = jetzt … 1 = ältestes Bild.
float history(float x, float alter) {
  return texture(uAudio, vec2(clamp(x, 0.0, 1.0), (clamp(alter, 0.0, 1.0) * (VERLAUF - 1.0) + 0.5) / VERLAUF)).r;
}
float spectrum(float x) { return history(x, 0.0); }

// Farbe von dunklem Ton über Farbe 1 zu Farbe 2, k läuft weich und ohne Sprung um.
vec3 pal(float k) {
  float w = 0.5 - 0.5 * cos(TAU * k);
  vec3 tief = uC1 * (0.35 + 0.45 * uC1);               // satte, dunklere Stufe von Farbe 1
  return mix(mix(tief, uC1, smoothstep(0.0, 0.5, w)), uC2, smoothstep(0.5, 1.0, w));
}
// Aufgehellte Farbe für Kerne und Spitzen.
vec3 heiss(vec3 c, float w) { return mix(c, vec3(1.0), w); }

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}
// Mitte = 0, y von −0,5 (unten) bis 0,5 (oben), x nach Seitenverhältnis.
// Etappe 7.3 · Masse an der kurzen Bildseite, damit Hochformat und Quadrat nichts abschneiden.
float kurz() { return min(uResolution.x, uResolution.y); }
vec2 centered() { return (vUv - 0.5) * (uResolution / kurz()); }

// Ausgabe mit Transparenz (Farbe bereits mit Deckkraft multipliziert). Die Regel
// „Leuchtintensität“ hebt Helligkeit und Deckkraft aller Arten.
vec4 ausgabe(vec3 rgb, float a) {
  float l = 1.0 + 0.35 * min(uLeucht, 1.5);
  rgb = 1.0 - exp(-max(rgb, 0.0) * 1.25 * l);          // weiche Obergrenze statt hartem Weiss
  a = clamp(max(1.0 - exp(-max(a, 0.0) * 1.6 * l), max(rgb.r, max(rgb.g, rgb.b))), 0.0, 1.0);
  return vec4(rgb, a);
}
`;

  // ───────────────────────── Neon Tunnel ─────────────────────────
  const tunnel = `
void main() {
  vec2 p = centered();
  float bass = uBands.x, mid = uBands.y, treb = uBands.z;

  float r = length(p);
  float ang = atan(p.y, p.x);
  float depth = 0.3 / max(r, 0.01);
  float z = depth + uWeg * 2.4;                       // Flug: Weg statt Zeit mal Tempo
  float twist = ang + z * 0.12 + uWeg * 0.15 + uOnset.w * 0.18;

  vec2 cyl = vec2(cos(twist), sin(twist));
  float n = fbm(vec2(cyl.x * 1.6 + z * 0.25, cyl.y * 1.6 - z * 0.18));

  float segs = smoothstep(0.92, 1.0, abs(sin(twist * 4.0)));
  float ringIdx = floor(z * 1.4);
  float ringF = fract(z * 1.4);
  float spec = spectrum(fract(ringIdx / 12.0) * 0.9);
  float ring = smoothstep(0.14, 0.0, abs(ringF - 0.5)) * (0.2 + spec * 1.6 * uGain);

  float fog = smoothstep(0.02, 0.28, r) * smoothstep(1.2, 0.55, r);
  float wall = n * 1.1 * (0.5 + mid * 0.8) + segs * 0.45 * (0.3 + treb);
  float bright = (wall * (0.4 + bass * 0.45 + uPuls * 0.25) + ring * 0.8) * fog;

  vec3 col = pal(n * 0.5 + ringF * 0.1);
  vec3 rgb = mix(col, heiss(uC2, 0.5), clamp(ring * 0.6, 0.0, 1.0)) * bright;
  fragColor = ausgabe(rgb, clamp(bright * 1.1, 0.0, 1.0));
}`;

  // ───────────────────────── Galaxy ─────────────────────────
  const galaxy = `
void main() {
  vec2 p = centered();
  float bass = uBands.x, mid = uBands.y, treb = uBands.z;

  p.y *= 1.35;                                         // leicht gekippte Scheibe
  float r = length(p);
  float ang = atan(p.y, p.x) + uWeg * (0.2 + 0.4 / (r + 0.25)) + uOnset.w * 0.08;
  float lr = log(max(r, 0.01));

  float arms = cos(ang * 2.0 - lr * 4.5) * 0.5 + 0.5;
  arms = pow(arms, 3.2 - mid * 1.2);

  vec2 cyl = vec2(cos(ang), sin(ang));
  float dust = fbm(vec2(cyl.x * 2.2 + lr * 1.5, cyl.y * 2.2 - lr * 0.8) + vec2(uWeg * 0.05, 0.0));
  dust = smoothstep(0.3, 0.75, dust);

  float spec = spectrum(clamp(r * 1.4, 0.0, 1.0) * 0.9);
  float discFade = smoothstep(1.05, 0.15, r);
  float armLight = arms * (0.35 + dust * 1.2) * (0.5 + spec * 1.1 * uGain) * discFade * 1.4;

  vec2 q = centered();
  vec2 cell = floor(q * 90.0);
  vec2 cf = fract(q * 90.0) - 0.5;
  float h = hash12(cell);
  float star = smoothstep(0.955, 1.0, h) * (1.0 - smoothstep(0.0, 0.4, length(cf)));
  star *= (0.4 + 0.6 * sin(uTime * 5.0 + h * 50.0) * treb) * (0.5 + treb) * smoothstep(1.3, 0.2, length(q)) * 1.4;

  float core = exp(-r * r * (140.0 - bass * 50.0)) * (0.45 + bass * 0.6 + uOnset.x * 0.3 + uPuls * 0.3);
  float halo = exp(-r * 6.0) * 0.3 * (0.5 + bass);

  vec3 armCol = pal(lr * 0.12 + dust * 0.2);
  vec3 dustCol = pal(lr * 0.12 + 0.3) * 0.6;
  vec3 hot = heiss(uC2, 0.75);

  vec3 rgb = mix(dustCol, armCol, spec) * armLight + hot * max(star, 0.0) + hot * core + armCol * halo;
  fragColor = ausgabe(rgb, armLight + max(star, 0.0) + core + halo);
}`;

  // ───────────────────────── Liquid Motion ─────────────────────────
  const liquid = `
void main() {
  vec2 p = centered() * 1.2;
  float bass = uBands.x, mid = uBands.y, treb = uBands.z;
  float t = uWeg + uTime * 0.12;

  float warpAmt = 0.25 + bass * 0.35 * uGain;
  vec2 w = vec2(fbm(p * 1.3 + vec2(t * 0.12, 0.0)), fbm(p * 1.3 + vec2(0.0, -t * 0.1))) - 0.5;
  vec2 q = p + w * warpAmt;

  float v = sin(q.x * (9.0 + bass * 3.0) + t * 0.9)
          + sin(q.y * (11.0 + mid * 4.0) - t * 0.7)
          + sin((q.x + q.y) * (13.0 + treb * 5.0) * 0.5 + t * 1.1)
          + sin(length(q) * (18.0 + bass * 6.0) - t * 2.0);
  v *= 0.25;

  vec3 col = pal(v * 0.5 + t * 0.02) * (0.7 + 0.6 * v);
  vec3 hot = heiss(pal(v * 0.5 + 0.25), 0.7);

  float contour = abs(fract(v * 2.5 + t * 0.15) - 0.5) * 2.0;
  float lines = (1.0 - smoothstep(0.0, 0.12 - treb * 0.05, contour)) * smoothstep(-0.7, 0.4, v);
  float ridge = smoothstep(0.5 - treb * 0.15, 0.9, v);
  float glow = smoothstep(-0.5, 0.9, v) * 0.45;

  float r = length(p) / 1.2;
  float kraft = (0.45 + 0.55 * clamp(uBands.w * uGain, 0.0, 1.0)) * smoothstep(1.15, 0.45, r);

  vec3 rgb = (col * glow + hot * lines * 0.7 + hot * ridge * (0.5 + uOnset.w * 0.4)) * kraft;
  fragColor = ausgabe(rgb, (glow + lines * 0.7 + ridge) * kraft);
}`;

  // ───────────────────────── Audio Landscape ─────────────────────────
  const landscape = `
const float HORIZON = 0.66;

float hoehe(float x, float z, float alter) {
  float f = clamp(abs(x - 0.5) * z * 1.15, 0.0, 1.0) * 0.9;
  // Die Textur ist 64 Werte breit und wird weich abgetastet. Eine flache, langsame
  // Dünung hält das Gelände auch bei Stille in Bewegung.
  return history(f, alter) + 0.05 * vnoise(vec2((x - 0.5) * z * 5.0, alter * 7.0 + uTime * 0.14));
}

void main() {
  vec2 uv = vUv;
  float bass = uBands.x, treb = uBands.z;
  float amp = (0.2 + bass * 0.12 + uOnset.x * 0.08) * min(uGain, 2.5);

  vec3 rgb = vec3(0.0);
  float alpha = 0.0;

  // Von vorn nach hinten: ein näherer Grat verdeckt alles, was unter ihm liegt.
  // Über dem höchsten möglichen Grat gibt es nur Dunst.
  for (int i = 0; i < 36; i++) {
    if (uv.y > HORIZON + 0.06 + amp) break;
    float k = float(i) / 35.0;                         // 0 nah … 1 fern = jetzt … Vergangenheit
    float z = mix(1.0, 6.0, k * k * 0.6 + k * 0.4);
    float h = hoehe(uv.x, z, k);
    float y = HORIZON - 0.55 / z + h * amp / z;

    float dPx = (uv.y - y) * uResolution.y;
    float width = mix(2.2, 0.9, k) * kurz() / 1080.0;
    float line = 1.0 - smoothstep(width * 0.5, width * 0.5 + 1.2, abs(dPx));
    float glow = exp(-abs(dPx) / ((4.0 + treb * 6.0) * kurz() / 1080.0)) * 0.25;
    float depthFade = pow(1.0 - k, 1.6) * 0.9 + 0.05;

    vec3 col = pal(k * 0.45 + h * 0.2);
    rgb += (mix(col, heiss(col, 0.75), line * h) * line + col * glow) * depthFade;
    alpha += (line + glow) * depthFade;

    if (dPx < 0.0) {
      float fill = 0.10 * depthFade * smoothstep(-40.0, 0.0, dPx * 1080.0 / kurz());
      rgb += col * fill;
      alpha += fill;
      break;
    }
  }

  float haze = exp(-abs(uv.y - HORIZON + 0.02) * 25.0) * (0.2 + 0.03 * sin(uTime * 0.5) + 0.15 * uPuls);
  rgb += uC1 * haze;
  alpha += haze;
  fragColor = ausgabe(rgb, alpha);
}`;

  // ───────────────────────── Electric Energy ─────────────────────────
  const electric = `
// Abstand von p zur verrauschten Strecke a→b; liefert (Abstand, Lage 0–1).
vec2 boltDist(vec2 p, vec2 a, vec2 b, float seed, float wobble) {
  vec2 ab = b - a;
  float len = length(ab);
  vec2 dir = ab / max(len, 0.0001);
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 ap = p - a;
  float along = dot(ap, dir);
  float s = clamp(along / len, 0.0, 1.0);
  float side = dot(ap, nrm);
  float over = max(max(-along, along - len), 0.0);
  float disp = (vnoise(vec2(s * 9.0 + seed * 13.0, seed)) - 0.5) * 0.9
             + (vnoise(vec2(s * 27.0 + seed * 7.0, seed * 3.0)) - 0.5) * 0.4
             + (vnoise(vec2(s * 90.0 + seed * 5.0, seed * 5.0)) - 0.5) * 0.18;
  disp *= wobble * (0.2 + 0.8 * sin(s * PI));
  return vec2(length(vec2(side - disp, over)), s);
}

void main() {
  vec2 p = centered();
  float bass = uBands.x, treb = uBands.z;

  vec3 rgb = vec3(0.0);
  float alpha = 0.0;
  vec3 col = uC1;
  vec3 hot = heiss(uC2, 0.8);

  for (int i = 0; i < 4; i++) {
    float seed = uBoltSeed[i];
    float life = uBoltLife[i];
    if (seed <= 0.0 || life <= 0.0) continue;

    float ang = hash12(vec2(seed, 1.0)) * TAU;
    vec2 a = vec2(0.0);
    vec2 b = vec2(cos(ang), sin(ang)) * (0.55 + hash12(vec2(seed, 2.0)) * 0.4);

    vec2 d = boltDist(p, a, b, seed, 0.28);
    float flick = 0.75 + 0.25 * sin(life * 40.0 + seed * 10.0);
    float core = exp(-d.x * 1080.0 * 0.45) * flick;
    float glow = exp(-d.x * 9.0) * 0.8;

    for (int k = 0; k < 2; k++) {
      float bs = seed * 3.7 + float(k) * 11.0;
      float at = 0.3 + hash12(vec2(bs, 4.0)) * 0.45;
      vec2 start = mix(a, b, at);
      float bang = ang + (hash12(vec2(bs, 5.0)) - 0.5) * 1.6;
      vec2 end = start + vec2(cos(bang), sin(bang)) * (0.18 + hash12(vec2(bs, 6.0)) * 0.22);
      vec2 bd = boltDist(p, start, end, bs, 0.18);
      core += exp(-bd.x * 1080.0 * 0.6) * 0.7 * flick;
      glow += exp(-bd.x * 12.0) * 0.4;
    }

    float fade = sqrt(life);
    rgb += (hot * core + col * glow) * fade;
    alpha += (core + glow) * fade;
  }

  // Energiekern in der Mitte: Ring aus dem Spektrum, Knistern mit den Höhen.
  float r = length(p);
  float ang0 = atan(p.y, p.x);
  float spec = spectrum(abs(ang0) / PI * 0.85);
  float rr = 0.11 + 0.006 * sin(uTime * 0.8) + 0.03 * bass * uGain + spec * 0.07 * uGain;   // der Kern atmet auch bei Stille
  float ring = exp(-abs(r - rr) * (150.0 - 60.0 * clamp(spec * uGain, 0.0, 1.0))) * (0.35 + 0.9 * spec * uGain);
  float crackle = exp(-r * r * 25.0) * (0.12 + treb * 0.5 + uPuls * 0.3);
  float n = vnoise(vec2(ang0 * 6.0, r * 30.0 - uWeg * 6.0));
  rgb += mix(col, hot, spec) * ring + col * crackle * (0.35 + 0.65 * n);
  alpha += ring + crackle;

  fragColor = ausgabe(rgb, alpha);
}`;

  // ───────────────────────── Neon Waves ─────────────────────────
  const waves = `
void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / uResolution.y;
  float t = uWeg + uTime * 0.1;
  float bass = uBands.x, mid = uBands.y, treb = uBands.z;

  vec3 rgb = vec3(0.0);
  float alpha = 0.0;

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float k = fi / 4.0;

    float sx = clamp(mix(0.03, 0.9, uv.x) + fi * 0.012, 0.0, 1.0);
    float spec = (spectrum(sx - 0.02) + spectrum(sx + 0.02)) * 0.5;

    float base = 0.5 + (k - 0.5) * 0.55;
    float wave = fbm(vec2(uv.x * 2.2 * aspect + fi * 3.1, t * 0.22 + fi * 0.7)) * 2.0 - 1.0;
    float y = base
      + wave * 0.16
      + sin(uv.x * 5.0 * aspect + t * 1.1 + fi * 1.3) * 0.045 * (0.3 + mid)
      + spec * 0.12 * uGain * (0.6 + 0.4 * sin(fi * 1.7 + t * 0.8));

    float d = abs(uv.y - y);
    float width = 0.006 + 0.007 * bass + 0.006 * spec;
    float line = exp(-(d * d) / (width * width));
    float halo = exp(-d * 22.0) * 0.13 * (0.35 + spec);

    vec3 col = pal(k * 0.5 + t * 0.015);
    rgb += mix(col, heiss(col, 0.45), line * line) * (line * 0.8 + halo);
    alpha += line + halo * 0.8;
  }

  float hazeN = fbm(vec2(uv.x * 3.0 * aspect, t * 0.3));
  float haze = smoothstep(0.38, 0.0, uv.y) * (bass * 0.3 + uOnset.x * 0.15 + uPuls * 0.1) * (0.5 + 0.5 * hazeN);
  rgb += uC1 * haze;
  alpha += haze;

  vec2 cells = vec2(110.0 * aspect, 110.0);
  vec2 cell = floor(uv * cells);
  vec2 cf = fract(uv * cells) - 0.5;
  float h = hash12(cell);
  float twinkle = 0.5 + 0.5 * sin(uTime * 7.0 + h * 60.0);
  float star = smoothstep(0.975, 1.0, h) * (1.0 - smoothstep(0.0, 0.32, length(cf))) * twinkle * treb * 1.6;
  rgb += vec3(1.0) * star;
  alpha += star;

  fragColor = ausgabe(rgb, alpha);
}`;

  // ───────────────────────── 3D Equalizer ─────────────────────────
  const equalizer = `
const float HORIZON = 0.6;
const float SPALTEN = 28.0;
const int REIHEN = 16;

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / uResolution.y;
  float bass = uBands.x;
  float amp = (0.27 + 0.05 * bass + 0.05 * uOnset.x) * min(uGain, 2.5);

  vec3 rgb = vec3(0.0);
  float alpha = 0.0;

  // Boden: Linien je Reihe, zum Horizont hin dichter und dunkler.
  if (uv.y < HORIZON) {
    float zb = 0.5 / (HORIZON - uv.y);
    float wx = (uv.x - 0.5) * zb * 1.25;
    if (abs(wx) < 1.0 && zb < 4.6) {
      float gx = abs(fract(wx * SPALTEN * 0.5 + 0.5) - 0.5) / (SPALTEN * 0.5) / zb * uResolution.x / 1.25;
      float lauf = 0.5 + 0.5 * sin(zb * 2.4 - uTime * 0.7);   // ein Lichtband läuft langsam nach hinten, auch bei Stille
      float linie = (1.0 - smoothstep(0.6, 1.8, gx)) * (0.1 + 0.2 * lauf) / zb;
      rgb += uC1 * linie * (0.6 + 0.8 * uPuls);
      alpha += linie;
    }
  }

  // Balkenreihen von vorn nach hinten: vorn das Spektrum jetzt, hinten die Vergangenheit.
  for (int i = 0; i < REIHEN; i++) {
    float k = float(i) / float(REIHEN - 1);
    float z = mix(1.0, 4.4, k);
    float wx = (uv.x - 0.5) * z * 1.25;                 // Welt −1 … 1 über die Bodenbreite
    if (abs(wx) >= 1.0) continue;
    float cx = (wx * 0.5 + 0.5) * SPALTEN;
    float spalte = floor(cx);
    float fx = fract(cx);
    float h = history((spalte + 0.5) / SPALTEN * 0.92, k);
    float boden = HORIZON - 0.5 / z;
    float oben = min(boden + (0.012 + h * amp) / z, 0.97);
    float rand = 0.14;
    if (fx < rand || fx > 1.0 - rand || uv.y < boden || uv.y > oben) continue;

    float hy = (uv.y - boden) / max(oben - boden, 0.0001);   // 0 Fuss … 1 Spitze
    float tiefe = pow(1.0 - k, 1.3) * 0.9 + 0.1;
    vec3 col = mix(uC1 * 0.55, pal(0.5 * h + 0.1), hy);
    float kante = smoothstep(0.0, 0.1, fx - rand) * smoothstep(0.0, 0.1, 1.0 - rand - fx);
    float spitze = smoothstep(0.985 - 0.02 * z, 1.0, hy);
    rgb = (col * (0.55 + 0.45 * kante) + heiss(uC2, 0.6) * spitze * (0.5 + h)) * tiefe;
    alpha = 0.92;
    break;
  }

  float haze = exp(-abs(uv.y - HORIZON) * 22.0) * (0.14 + 0.03 * sin(uTime * 0.5) + 0.2 * uBands.w + 0.12 * uPuls);
  rgb += uC1 * haze;
  alpha += haze;
  fragColor = ausgabe(rgb, alpha);
}`;

  /** GPU-Arten in der Reihenfolge der Auswahl. */
  const ARTEN = Object.freeze([
    Object.freeze({ id: 'gpuTunnel', name: 'Neon Tunnel', frag: tunnel }),
    Object.freeze({ id: 'gpuGalaxy', name: 'Galaxy', frag: galaxy }),
    Object.freeze({ id: 'gpuLiquid', name: 'Liquid Motion', frag: liquid }),
    Object.freeze({ id: 'gpuLandscape', name: 'Audio Landscape', frag: landscape }),
    Object.freeze({ id: 'gpuElectric', name: 'Electric Energy', frag: electric }),
    Object.freeze({ id: 'gpuWaves', name: 'Neon Waves', frag: waves }),
    Object.freeze({ id: 'gpuEqualizer', name: '3D Equalizer', frag: equalizer }),
  ]);

  /** Vollständiger Quelltext eines Fragment-Shaders. */
  const quelle = (frag) => KOPF + '\n' + frag;

  return { EINGABEN, ECKEN, KOPF, ARTEN, quelle };
});
