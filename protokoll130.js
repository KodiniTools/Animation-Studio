'use strict';
// Etappe 13.0 · Fehlerprotokoll, Seitenteil. Eingebunden in Studio, Szeneneditor, Visualizer und Blender-Seite.
// Meldet unerwartete Fehler der Seite an den lokalen Studio-Server (protokoll130.cjs), der sie sammelt.
// Die Seite selbst verhält sich unverändert; scheitert das Melden, passiert nichts.
(function () {
  var seite = ({ '/': 'studio', '/szene': 'szene', '/visualizer': 'visualizer', '/blender': 'blender' })[location.pathname] || 'studio';
  var gesendet = 0, zuletzt = '', zuletztZeit = 0, MAX = 25;
  /** Einen Fehler melden. Gleiche Meldungen innerhalb von fünf Sekunden und mehr als 25 je Seitenaufruf werden verworfen. */
  function melde(text, ort, stufe) {
    try {
      text = String(text || '').slice(0, 2000);
      if (!text) return;
      var jetzt = Date.now(), schluessel = text + '|' + ort;
      if (schluessel === zuletzt && jetzt - zuletztZeit < 5000) return;
      if (gesendet >= MAX) return;
      zuletzt = schluessel; zuletztZeit = jetzt; gesendet++;
      fetch('/protokoll130/melden', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seite: seite, text: text, ort: String(ort || '').slice(0, 400), stufe: stufe || 'fehler' }), keepalive: true }).catch(function () {});
    } catch (e) { /* das Melden darf die Seite nie stören */ }
  }
  var kurz = function (u) { try { var x = new URL(u, location.href); return x.origin === location.origin ? x.pathname : x.origin + x.pathname; } catch (e) { return String(u || '').slice(0, 120); } };
  addEventListener('error', function (ev) {
    var z = ev.target;
    if (z && z !== window && z.tagName) {
      // Eine Datei der Seite liess sich nicht laden (Skript, Bild, Video, Schrift). Eingebettete data:-Adressen und blob: werden nicht gemeldet.
      var adr = z.src || z.href || '';
      if (adr && !/^(data|blob):/.test(adr)) melde('Datei nicht geladen: ' + kurz(adr), '<' + z.tagName.toLowerCase() + '>', 'warnung');
      return;
    }
    var f = ev.error, text = f && f.stack ? String(f.stack) : ev.message;
    melde(text, ev.filename ? kurz(ev.filename) + ':' + ev.lineno + ':' + ev.colno : '');
  }, true);
  addEventListener('unhandledrejection', function (ev) {
    var g = ev.reason, text = g && g.stack ? String(g.stack) : g && g.message ? g.message : String(g);
    melde('Unbehandelter Fehler in einem Hintergrundvorgang: ' + text, '');
  });
  window.Protokoll130 = { melde: melde, seite: seite };
})();
