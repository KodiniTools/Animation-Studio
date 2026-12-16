'use strict';
/**
 * Kodini Animation Studio · Etappe 10.0 · Website abrufen, Logo und Medien übernehmen
 *
 * Der Studio-Server ruft die Startseite einer Domain selbst ab, ohne KI und ohne Kosten,
 * und legt das Ergebnis als Dateien ab: StudioDaten/Web/<domain>/marke.json, logo.*, bild-NN.*
 *
 *   POST   /web100/abruf                 Rumpf { domain, neu } → Markendatei (aus der Ablage, ausser neu = true)
 *   GET    /web100/liste                 → [{ domain, name, abruf, logo, bilder }]
 *   GET    /web100/marke/<domain>        → Markendatei
 *   DELETE /web100/marke/<domain>        löscht die Ablage dieser Domain
 *   GET    /web100/datei/<domain>/<name> Logo oder Bild aus der Ablage
 *
 * Schutzregeln (gelten auch nach jeder Weiterleitung):
 *  - nur http und https, nur die üblichen Anschlüsse, keine Zugangsdaten in der Adresse
 *  - nur öffentliche Adressen: der eigene Rechner und das Heimnetz werden nie abgerufen,
 *    geprüft wird die tatsächlich aufgelöste Adresse der Verbindung
 *  - Grenzen für Grösse, Anzahl und Zeit; es läuft immer nur ein Abruf
 *  - Inhalte der Website sind Daten: nichts davon wird ausgeführt, SVG wird bereinigt gespeichert
 */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const dns = require('node:dns');
const zlib = require('node:zlib');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { randomUUID, createHash } = require('node:crypto');
const M = require('./marke100.js');

const GRENZEN = Object.freeze({
  seite: 5 * 1024 * 1024, stil: 1024 * 1024, bild: 8 * 1024 * 1024,
  dateien: 40, zeit: 20000, gesamt: 90000, spruenge: 5, rumpf: 2048,
  // Etappe 10.1 · Bildschirmfoto: Browser ohne Fenster, alles über den Sperr-Proxy des Studios
  fotoZeit: 30000, fotoWarten: 6000, fotoBreite: 1280, fotoHoehe: 800, fotoBytes: 60 * 1024 * 1024, fotoVerbindungen: 300,
});
const KENNUNG = 'KodiniStudio/10 (lokaler Markenabruf)';

const fehler = (text, status = 502) => Object.assign(Error(text), { status });
const GESPERRT = 'Diese Adresse ist nicht öffentlich erreichbar und wird nicht abgerufen.';

const sperre = new net.BlockList();
for (const [netz, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) sperre.addSubnet(netz, bits, 'ipv4');
for (const [netz, bits] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['2001::', 32], ['2001:db8::', 32],
  ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) sperre.addSubnet(netz, bits, 'ipv6');

/** Wahr nur für Adressen im öffentlichen Internet. */
function oeffentlich(ip) {
  const art = net.isIP(String(ip));
  if (!art) return false;
  if (art === 4) return !sperre.check(String(ip), 'ipv4');
  // In IPv6 verpackte IPv4-Adressen (::ffff:…) gelten nie als öffentlich: so lässt sich die Sperre nicht umgehen.
  let kurz;
  try { kurz = new URL('http://[' + ip + ']/').hostname.slice(1, -1); } catch { return false; }
  if (/^::ffff:/i.test(kurz) || /^::[0-9a-f]{1,4}:[0-9a-f]{1,4}$/i.test(kurz)) return false;
  return !sperre.check(kurz, 'ipv6');
}

const ordner = () => path.join(process.env.KODINI_DATEN || path.join(__dirname, 'StudioDaten'), 'Web');
/** Ordnername einer Domain; unter Windows gesperrte Namen (con.com, nul.ch) bekommen einen Vorsatz. */
const verzeichnis = (host) => path.join(ordner(), (/^(con|prn|aux|nul|com\d|lpt\d)\./.test(host) ? '_' : '') + host);

/**
 * Sucht einen Browser für das Bildschirmfoto: KODINI_BROWSER, sonst der Browser von Remotion, sonst Edge oder Chrome.
 * Es wird nichts installiert. → Pfad oder ''
 */
function browser(umgebung = process.env) {
  const da = (p) => { try { return p && fs.statSync(p).isFile() ? p : ''; } catch { return ''; } };
  if (umgebung.KODINI_BROWSER) return da(umgebung.KODINI_BROWSER);
  const suche = (ordnerPfad, tiefe) => {
    let eintraege = [];
    try { eintraege = fs.readdirSync(ordnerPfad, { withFileTypes: true }); } catch { return ''; }
    for (const e of eintraege) if (e.isFile() && /^chrome-headless-shell(\.exe)?$/i.test(e.name)) return path.join(ordnerPfad, e.name);
    if (tiefe > 0) for (const e of eintraege) if (e.isDirectory()) { const f = suche(path.join(ordnerPfad, e.name), tiefe - 1); if (f) return f; }
    return '';
  };
  const remotion = suche(path.resolve(__dirname, '..', 'Remotion', 'node_modules', '.remotion'), 4);
  if (remotion) return remotion;
  const orte = [];
  if (process.platform === 'win32') {
    for (const wurzel of [umgebung['ProgramFiles(x86)'], umgebung.ProgramFiles, umgebung.LOCALAPPDATA]) if (wurzel) orte.push(path.join(wurzel, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(wurzel, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  } else if (process.platform === 'darwin') orte.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
  else orte.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge');
  return orte.map(da).find(Boolean) || '';
}

/** Schreibt das Markenprofil (Etappe 10.1) in die Ablage. Die übrige Markendatei bleibt, wie sie ist. */
function speichereProfil(host, profil) {
  const m = liesMarke(host);
  if (!m) throw fehler('Zu dieser Domain ist nichts abgelegt.', 404);
  const neu = M.pruefe({ ...m, profil }), ziel = path.join(verzeichnis(host), 'marke.json'), tmp = ziel + '.' + randomUUID() + '.part';
  try { fs.writeFileSync(tmp, JSON.stringify(neu, null, 1), { flag: 'wx' }); fs.renameSync(tmp, ziel); } finally { fs.rmSync(tmp, { force: true }); }
  return neu;
}

function liesMarke(host) {
  if (typeof host !== 'string' || !M.HOST.test(host)) return null;
  try { return M.pruefe(JSON.parse(fs.readFileSync(path.join(verzeichnis(host), 'marke.json'), 'utf8'))); } catch { return null; }
}

function liste() {
  let namen = [];
  try { namen = fs.readdirSync(ordner(), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name.replace(/^_/, '')); } catch { return []; }
  return namen.map(liesMarke).filter(Boolean).sort((a, b) => b.abruf - a.abruf)
    .map((m) => ({ domain: m.domain, name: m.name, abruf: m.abruf, logo: m.logo ? m.logo.datei : null, bilder: m.bilder.length, foto: !!m.foto, profil: !!m.profil }));
}

function text(puffer, typ) {
  let satz = (/charset\s*=\s*["']?([\w-]+)/i.exec(typ) || [])[1];
  if (!satz) satz = (/<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(puffer.subarray(0, 4096).toString('latin1')) || [])[1];
  try { return new TextDecoder(satz || 'utf-8').decode(puffer); } catch { return new TextDecoder('utf-8').decode(puffer); }
}

/**
 * Baut den Abruf. Ohne Angaben gelten die strengen Regeln des Studios.
 * Die Angaben dienen nur den Tests (eigene Namensauflösung, Prüfserver auf dem eigenen Rechner);
 * weder eine Anfrage noch eine Einstellung kann sie von aussen setzen.
 * @param {{istOeffentlich?:(ip:string)=>boolean, nachschlagen?:Function, anschluesse?:boolean, start?:(host:string)=>string, grenzen?:object}} [o]
 */
function erstelle(o = {}) {
  const frei = o.istOeffentlich || oeffentlich;
  const schlage = o.nachschlagen || dns.lookup;
  const G = Object.freeze({ ...GRENZEN, ...(o.grenzen || {}) });
  let lauf = null;

  /** Namensauflösung der Verbindung: jede gelieferte Adresse muss öffentlich sein. */
  const nachschlagen = (name, wahl, fertig) => {
    if (typeof wahl === 'function') { fertig = wahl; wahl = {}; }
    schlage(name, { all: true, family: 0 }, (e, adressen) => {
      if (e) return fertig(e);
      const alle = Array.isArray(adressen) ? adressen : [{ address: adressen, family: net.isIP(adressen) }];
      if (!alle.length || alle.some((a) => !frei(a.address))) return fertig(fehler(GESPERRT, 400));
      return wahl && wahl.all ? fertig(null, alle) : fertig(null, alle[0].address, alle[0].family);
    });
  };

  /** Prüft eine Adresse vor der Verbindung. */
  function ziel(adresse) {
    let u;
    try { u = new URL(adresse); } catch { throw fehler('Die Adresse ist ungültig.', 400); }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw fehler('Nur http und https werden abgerufen.', 400);
    if (u.username || u.password) throw fehler('Adressen mit Zugangsdaten werden nicht abgerufen.', 400);
    if (u.port && !o.anschluesse) throw fehler('Nur die üblichen Anschlüsse 80 und 443 werden abgerufen.', 400);
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host)) { if (!frei(host)) throw fehler(GESPERRT, 400); } else if (!M.HOST.test(host)) throw fehler(GESPERRT, 400);
    u.hash = '';
    return u;
  }

  function uebersetze(e) {
    if (e && e.status) return e;
    const c = e && e.code;
    if (e && e.name === 'AbortError') return fehler('Der Abruf wurde abgebrochen.', 499);
    if (c === 'ENOTFOUND' || c === 'EAI_AGAIN' || c === 'ENODATA') return fehler('Die Domain wurde nicht gefunden. Bitte Schreibweise und Internetverbindung prüfen.');
    if (c === 'ZEIT' || c === 'ETIMEDOUT' || c === 'ECONNREFUSED' || c === 'ECONNRESET' || c === 'EHOSTUNREACH' || c === 'ENETUNREACH') return fehler('Die Website antwortet nicht.');
    if (typeof c === 'string' && /CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY/.test(c)) return fehler('Das Zertifikat der Website ist ungültig.');
    return fehler('Die Website konnte nicht abgerufen werden.');
  }

  /** Eine einzelne Anfrage ohne Weiterleitung. → { weiter } oder { rumpf, typ } */
  function eine(u, max, signal) {
    return new Promise((ok, bad) => {
      const nein = (e) => bad(uebersetze(e));
      let req;
      try {
        req = (u.protocol === 'https:' ? https : http).request(u, {
          method: 'GET', agent: false, lookup: nachschlagen, signal, timeout: G.zeit,
          headers: { 'User-Agent': KENNUNG, Accept: '*/*', 'Accept-Encoding': 'gzip, br, deflate', 'Accept-Language': 'de,en;q=0.8' },
        }, (res) => {
          const s = res.statusCode;
          if (s >= 300 && s < 400 && res.headers.location) { res.resume(); return ok({ weiter: res.headers.location }); }
          if (s !== 200) { res.destroy(); return nein(fehler('Die Website antwortet mit dem Fehler ' + s + '.')); }
          const art = String(res.headers['content-encoding'] || '').trim().toLowerCase();
          let strom = res;
          if (art === 'gzip' || art === 'x-gzip') strom = res.pipe(zlib.createGunzip());
          else if (art === 'br') strom = res.pipe(zlib.createBrotliDecompress());
          else if (art === 'deflate') strom = res.pipe(zlib.createInflate());
          else if (art && art !== 'identity') { res.destroy(); return nein(fehler('Die Antwort der Website ist nicht lesbar.')); }
          const zuGross = () => { req.destroy(); nein(fehler('Die Datei ist grösser als erlaubt (' + Math.round(max / 1048576 * 10) / 10 + ' MB).', 413)); };
          const teile = [];
          let roh = 0, klar = 0;
          if (strom !== res) res.on('data', (b) => { roh += b.length; if (roh > max) zuGross(); });
          strom.on('data', (b) => { klar += b.length; if (klar > max) return zuGross(); teile.push(b); });
          strom.on('end', () => ok({ rumpf: Buffer.concat(teile), typ: String(res.headers['content-type'] || '') }));
          strom.on('error', () => nein(fehler('Die Antwort der Website ist nicht lesbar.')));
          if (strom !== res) res.on('error', nein);
        });
      } catch (e) { return nein(e); }
      // Zweite Sicherung: die tatsächlich verbundene Adresse muss öffentlich sein.
      req.on('socket', (sockel) => sockel.once('connect', () => { if (sockel.remoteAddress && !frei(sockel.remoteAddress.replace(/^::ffff:(?=\d+\.)/i, ''))) req.destroy(fehler(GESPERRT, 400)); }));
      req.on('timeout', () => req.destroy(Object.assign(Error('Zeit'), { code: 'ZEIT' })));
      req.on('error', nein);
      req.end();
    });
  }

  /** Abruf mit Weiterleitungen; jede Station wird neu geprüft. → { rumpf, typ, url } */
  async function hole(adresse, max, signal) {
    let u = ziel(adresse);
    for (let sprung = 0; ; sprung += 1) {
      const a = await eine(u, max, signal);
      if (!a.weiter) return { rumpf: a.rumpf, typ: a.typ, url: u.href };
      if (sprung >= G.spruenge) throw fehler('Die Website leitet zu oft weiter.');
      let naechste;
      try { naechste = new URL(a.weiter, u).href; } catch { throw fehler('Die Website leitet an eine ungültige Adresse weiter.'); }
      u = ziel(naechste);
    }
  }

  /**
   * Sperr-Proxy für den Browser des Bildschirmfotos: Jede Verbindung des Browsers läuft hier durch
   * und wird wie der Abruf geprüft (nur öffentliche Adressen, nur die üblichen Anschlüsse).
   * So erreicht auch ein Skript der Seite weder den eigenen Rechner noch das Heimnetz.
   */
  function sperrProxy() {
    let bytes = 0, verbindungen = 0;
    const offen = new Set();
    const zaehle = (strom) => strom.on('data', (b) => { bytes += b.length; if (bytes > G.fotoBytes) for (const x of offen) x.destroy(); });
    const erlaubt = (host, port) => {
      verbindungen += 1;
      if (verbindungen > G.fotoVerbindungen || bytes > G.fotoBytes) return false;
      if (!o.anschluesse && port !== 80 && port !== 443) return false;
      host = String(host).replace(/^\[|\]$/g, '').toLowerCase();
      return net.isIP(host) ? frei(host) : M.HOST.test(host);
    };
    const dienst = http.createServer((req, res) => {
      let u;
      try { u = new URL(req.url); } catch { res.writeHead(400); return res.end(); }
      if (u.protocol !== 'http:' || u.username || u.password || !erlaubt(u.hostname, Number(u.port) || 80)) { res.writeHead(403); return res.end(); }
      const kopf = { ...req.headers }; for (const k of ['proxy-connection', 'proxy-authorization', 'connection', 'keep-alive', 'te', 'trailer', 'upgrade']) delete kopf[k];
      const weiter = http.request(u, { method: req.method, headers: kopf, agent: false, lookup: nachschlagen, timeout: G.zeit }, (antwort) => { res.writeHead(antwort.statusCode, antwort.headers); zaehle(antwort); antwort.pipe(res); });
      offen.add(weiter); weiter.on('close', () => offen.delete(weiter));
      weiter.on('timeout', () => weiter.destroy());
      weiter.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
      req.pipe(weiter);
    });
    dienst.on('connect', (req, sockel, kopf) => {
      const m = /^(\[[0-9a-f:.]+\]|[^:]+):(\d{1,5})$/i.exec(req.url || '');
      sockel.on('error', () => {});
      if (!m || !erlaubt(m[1], Number(m[2]))) return sockel.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      const ziel = net.connect({ host: m[1].replace(/^\[|\]$/g, ''), port: Number(m[2]), lookup: nachschlagen, timeout: G.zeit });
      offen.add(ziel); offen.add(sockel);
      ziel.on('close', () => { offen.delete(ziel); sockel.destroy(); }); sockel.on('close', () => { offen.delete(sockel); ziel.destroy(); });
      ziel.on('timeout', () => ziel.destroy());
      ziel.on('error', () => { if (!ziel.connecting && sockel.writable && !ziel.bytesRead) sockel.end(); else sockel.destroy(); });
      ziel.once('connect', () => {
        if (!frei(String(ziel.remoteAddress).replace(/^::ffff:(?=\d+\.)/i, ''))) return ziel.destroy();
        sockel.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (kopf && kopf.length) ziel.write(kopf);
        zaehle(ziel); ziel.pipe(sockel); sockel.pipe(ziel);
      });
    });
    return new Promise((ok, bad) => {
      dienst.once('error', bad);
      dienst.listen(0, '127.0.0.1', () => ok({ port: dienst.address().port, zu: () => { for (const x of offen) x.destroy(); dienst.closeAllConnections(); dienst.close(); } }));
    });
  }

  /**
   * Bildschirmfoto der Seite als PNG (Etappe 10.1). Der Browser läuft ohne Fenster, mit leerem Profil,
   * und erreicht das Netz nur über den Sperr-Proxy. → { breite, hoehe }
   */
  async function foto(adresse, datei, signal) {
    const programm = o.browser === undefined ? browser() : o.browser;
    if (!programm) throw fehler('Kein Browser für das Bildschirmfoto gefunden (Remotion, Edge oder Chrome).', 501);
    const u = ziel(adresse);
    const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'kodini-foto-'));
    const proxy = await sperrProxy();
    try {
      await new Promise((ok, bad) => {
        const kind = spawn(programm, [
          '--headless', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check',
          '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps',
          '--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', '--deny-permission-prompts', '--disable-features=Translate,MediaRouter',
          ...(process.platform === 'linux' && process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []),
          '--user-data-dir=' + profil, '--proxy-server=http://127.0.0.1:' + proxy.port, '--proxy-bypass-list=<-loopback>',
          '--window-size=' + G.fotoBreite + ',' + G.fotoHoehe, '--virtual-time-budget=' + G.fotoWarten, '--screenshot=' + datei, u.href,
        ], { windowsHide: true, stdio: 'ignore' });
        const ende = (e) => { clearTimeout(uhr); if (signal) signal.removeEventListener('abort', stopp); e ? bad(e) : ok(); };
        const stopp = () => kind.kill('SIGKILL');
        const uhr = setTimeout(stopp, G.fotoZeit);
        if (signal) { if (signal.aborted) stopp(); else signal.addEventListener('abort', stopp, { once: true }); }
        kind.once('error', () => ende(fehler('Der Browser für das Bildschirmfoto liess sich nicht starten.', 501)));
        kind.once('close', () => ende());
      });
      if (signal && signal.aborted) throw fehler('Der Abruf wurde abgebrochen.', 499);
      let m = null;
      try { m = M.bildMass(fs.readFileSync(datei)); } catch { /* unten */ }
      if (!m || m.typ !== 'png') { fs.rmSync(datei, { force: true }); throw fehler('Das Bildschirmfoto ist nicht entstanden. Die Seite hat nicht rechtzeitig geantwortet.'); }
      return { breite: m.breite, hoehe: m.hoehe };
    } finally {
      proxy.zu();
      // Der Browser gibt sein Profil unter Windows manchmal erst kurz nach dem Ende frei.
      try { fs.rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* bleibt im Temp-Ordner */ }
    }
  }

  /**
   * Ruft die Startseite einer Domain ab und legt Marke, Logo und Bilder ab.
   * @param {string} eingabe Domain oder Satz mit Domain
   * @param {{start?:string, signal?:AbortSignal}} [wahl] start nur für Tests
   */
  async function abruf(eingabe, wahl = {}) {
    const d = M.domain(eingabe);
    if (!d) throw fehler('Bitte eine Domain angeben, zum Beispiel beispiel.ch.', 400);
    if (lauf) throw fehler('Es läuft bereits ein Abruf. Bitte kurz warten.', 409);
    const steuer = new AbortController();
    let zuLang = false;
    const uhr = setTimeout(() => { zuLang = true; steuer.abort(); }, G.gesamt);
    if (wahl.signal) { if (wahl.signal.aborted) steuer.abort(); else wahl.signal.addEventListener('abort', () => steuer.abort(), { once: true }); }
    const neu = path.join(ordner(), '.neu-' + randomUUID());
    lauf = { domain: d.host };
    try {
      let seite;
      const start = wahl.start || (o.start ? o.start(d.host) : '');
      if (start) seite = await hole(start, G.seite, steuer.signal);
      else {
        try { seite = await hole(d.url, G.seite, steuer.signal); } catch (e) {
          if (e.status === 400 || e.status === 499 || e.status === 413) throw e;
          try { seite = await hole('http://' + d.host + '/', G.seite, steuer.signal); } catch (zweiter) { throw zweiter.status === 400 ? zweiter : e; }
        }
      }
      const html = text(seite.rumpf, seite.typ);
      if (!/html/i.test(seite.typ) && !/<html[\s>]|<!doctype html/i.test(html.slice(0, 2000))) throw fehler('Unter dieser Adresse liegt keine Webseite.');
      const r = M.lese(html, seite.url);
      const hinweise = [];
      let rest = G.dateien;
      const datei = async (adresse, max) => {
        if (rest <= 0) throw fehler('Grenze der Dateien erreicht.');
        rest -= 1;
        return hole(adresse, max, steuer.signal);
      };
      const abbruch = (e) => { if (e.status === 499 || steuer.signal.aborted) throw fehler('Der Abruf wurde abgebrochen.', 499); };

      let css = r.css, stilFehler = 0;
      for (const s of r.stile.slice(0, M.GRENZEN.stile)) {
        if (/^https?:\/\/fonts\.googleapis\.com\//i.test(s)) continue; // Schriftnamen stehen schon in der Adresse
        try { css += '\n' + text((await datei(s, G.stil)).rumpf, 'charset=utf-8'); } catch (e) { abbruch(e); stilFehler += 1; }
      }
      if (stilFehler) hinweise.push(stilFehler === 1 ? 'Ein Stilblatt war nicht lesbar; Farben und Schriften können unvollständig sein.' : stilFehler + ' Stilblätter waren nicht lesbar; Farben und Schriften können unvollständig sein.');

      fs.mkdirSync(neu, { recursive: true });
      const gesehen = new Set();
      /** Lädt ein Bild, prüft Typ und Grösse und legt es ab. → Eintrag oder null */
      const bild = async (adresse, name, kleinste) => {
        const a = await datei(adresse, G.bild);
        let inhalt = a.rumpf;
        const m = M.bildMass(inhalt);
        if (!m) return null;
        if (m.typ === 'svg') {
          const sauber = M.svgSauber(text(inhalt, a.typ));
          if (!sauber) return null;
          inhalt = Buffer.from(sauber, 'utf8');
        } else if (m.breite < kleinste || m.hoehe < kleinste) return 'klein';
        const abdruck = createHash('sha256').update(inhalt).digest('hex');
        if (gesehen.has(abdruck)) return null;
        gesehen.add(abdruck);
        fs.writeFileSync(path.join(neu, name + '.' + m.typ), inhalt, { flag: 'wx' });
        return { datei: name + '.' + m.typ, url: a.url, breite: m.breite, hoehe: m.hoehe };
      };

      let logo = null;
      for (const k of r.logos) {
        if (rest <= 0) break;
        try { const b = await bild(k.url, 'logo', M.GRENZEN.logoMin); if (b && b !== 'klein') { logo = { ...b, quelle: k.quelle }; break; } } catch (e) { abbruch(e); }
      }
      if (!logo) hinweise.push('Kein Logo gefunden. Ein eigenes Logo lässt sich wie gewohnt als Bild laden.');

      const bilder = [];
      let klein = 0, defekt = 0;
      const logoUrls = new Set(logo ? [logo.url] : []);
      for (const k of r.bilder.slice(0, M.GRENZEN.kandidaten)) {
        if (bilder.length >= M.GRENZEN.bilder || rest <= 0) break;
        if (logoUrls.has(k.url)) continue;
        try {
          const b = await bild(k.url, 'bild-' + String(bilder.length + 1).padStart(2, '0'), M.GRENZEN.bildMin);
          if (b === 'klein') klein += 1; else if (b) bilder.push({ ...b, alt: k.alt || '' }); else defekt += 1;
        } catch (e) { abbruch(e); defekt += 1; }
      }
      if (klein) hinweise.push(klein + (klein === 1 ? ' Bild war' : ' Bilder waren') + ' kleiner als ' + M.GRENZEN.bildMin + ' Pixel und ' + (klein === 1 ? 'wurde' : 'wurden') + ' ausgelassen.');
      if (defekt) hinweise.push(defekt + (defekt === 1 ? ' Bild liess' : ' Bilder liessen') + ' sich nicht übernehmen (Format, Grösse oder doppelt).');
      if (!bilder.length && !r.bilder.length) hinweise.push('Die Startseite nennt keine Bilder im Quelltext. Seiten, die erst im Browser aufgebaut werden, liefern hier wenig.');
      const palette = M.farben(css, r.themenfarbe);
      if (!palette.length) hinweise.push('Keine Farben gefunden.');

      let bildschirm = null;
      if (o.foto !== false && wahl.foto !== false) {
        try { bildschirm = { datei: 'seite.png', ...(await foto(seite.url, path.join(neu, 'seite.png'), steuer.signal)) }; } catch (e) {
          abbruch(e);
          hinweise.push('Kein Bildschirmfoto: ' + (e.status ? e.message : 'Der Browser hat nicht geantwortet.'));
        }
      }
      const alt = liesMarke(d.host);
      const marke = M.pruefe({
        foto: bildschirm, profil: alt ? alt.profil : null,
        format: 1, domain: d.host, url: seite.url, abruf: Date.now(),
        name: r.name || d.host, beschreibung: r.beschreibung, sprache: r.sprache, ueberschriften: r.ueberschriften,
        farben: palette, schriften: M.schriften(css, r.stile), logo, bilder, hinweise,
      });
      fs.writeFileSync(path.join(neu, 'marke.json'), JSON.stringify(marke, null, 1));
      const fest = verzeichnis(d.host);
      fs.rmSync(fest, { recursive: true, force: true });
      fs.renameSync(neu, fest);
      return marke;
    } catch (e) {
      if (e instanceof M.MarkeFehler) throw fehler('Die Website liess sich nicht auswerten.');
      if (zuLang) throw fehler('Der Abruf hat zu lange gedauert (mehr als ' + Math.round(G.gesamt / 1000) + ' Sekunden).', 504);
      throw e.status ? e : uebersetze(e);
    } finally {
      clearTimeout(uhr);
      fs.rmSync(neu, { recursive: true, force: true });
      lauf = null;
    }
  }

  async function rumpf(req) {
    const teile = [];
    let n = 0;
    for await (const b of req) { n += b.length; if (n > G.rumpf) throw fehler('Die Anfrage ist zu gross.', 413); teile.push(b); }
    try { const j = JSON.parse(Buffer.concat(teile).toString('utf8')); if (j && typeof j === 'object' && !Array.isArray(j)) return j; } catch { /* unten */ }
    throw fehler('Die Anfrage ist ungültig.', 400);
  }

  async function route(req, res, url) {
    if (!req.url.startsWith('/web100/')) return false;
    const antwort = (daten, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(daten)); return true; };
    const [, , aktion, host, name, mehr] = req.url.split('?')[0].split('/');
    try {
      if (req.method !== 'GET' && req.headers.origin !== url) { req.resume(); return antwort({ error: 'Lokalen Studio-Server verwenden.' }, 403); }
      if (aktion === 'liste' && req.method === 'GET' && host === undefined) return antwort(liste());
      if (aktion === 'abruf' && req.method === 'POST' && host === undefined) {
        const j = await rumpf(req), d = M.domain(typeof j.domain === 'string' ? j.domain.slice(0, 400) : '');
        if (!d) return antwort({ error: 'Bitte eine Domain angeben, zum Beispiel beispiel.ch.' }, 400);
        const alt = j.neu === true ? null : liesMarke(d.host);
        if (alt) return antwort({ ...alt, ablage: true });
        const steuer = new AbortController();
        res.once('close', () => { if (!res.writableEnded) steuer.abort(); });
        return antwort({ ...(await abruf(d.host, { signal: steuer.signal })), ablage: false });
      }
      if (aktion === 'marke' && name === undefined && (req.method === 'GET' || req.method === 'DELETE')) {
        const m = liesMarke(host);
        if (req.method === 'GET') return m ? antwort(m) : antwort({ error: 'Zu dieser Domain ist nichts abgelegt.' }, 404);
        if (typeof host !== 'string' || !M.HOST.test(host)) return antwort({ error: 'Zu dieser Domain ist nichts abgelegt.' }, 404);
        if (lauf && lauf.domain === host) return antwort({ error: 'Diese Domain wird gerade abgerufen.' }, 409);
        fs.rmSync(verzeichnis(host), { recursive: true, force: true });
        return antwort({});
      }
      if (aktion === 'datei' && req.method === 'GET' && mehr === undefined) {
        const m = liesMarke(host);
        const bekannt = m && [m.logo && m.logo.datei, m.foto && m.foto.datei, ...m.bilder.map((b) => b.datei)].includes(name);
        const pfad = bekannt ? path.join(verzeichnis(host), name) : '';
        if (!bekannt || !fs.existsSync(pfad)) return antwort({ error: 'Diese Datei gibt es nicht.' }, 404);
        res.writeHead(200, {
          'Content-Type': M.BILDTYPEN[name.slice(name.lastIndexOf('.') + 1)], 'Content-Length': fs.statSync(pfad).size,
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'Content-Disposition': 'inline',
        });
        fs.createReadStream(pfad).pipe(res);
        return true;
      }
      return antwort({ error: 'Unbekannte Anfrage.' }, ['GET', 'POST', 'DELETE'].includes(req.method) ? 404 : 405);
    } catch (e) {
      if (res.headersSent) { res.destroy(); return true; }
      if (!e.status) console.error('Web', e);
      return antwort({ error: e.status ? e.message : 'Die Website konnte nicht verarbeitet werden.' }, e.status === 499 ? 408 : e.status || 500);
    }
  }

  return { abruf, hole, ziel, foto, sperrProxy, route, laeuft: () => !!lauf, grenzen: G };
}

const studio = erstelle();
module.exports = (req, res, url) => studio.route(req, res, url);
module.exports.erstelle = erstelle;
module.exports.oeffentlich = oeffentlich;
module.exports.ordner = ordner;
module.exports.verzeichnis = verzeichnis;
module.exports.liesMarke = liesMarke;
module.exports.liste = liste;
module.exports.browser = browser;
module.exports.speichereProfil = speichereProfil;
module.exports.GRENZEN = GRENZEN;
