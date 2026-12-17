'use strict';
// Etappe 13.4 · Einheitliche Verwaltung aller Renderaufträge.
// Bis 13.3 führte jeder Bereich seine Aufträge für sich: der MP4-Export aus Szeneneditor und Visualizer
// (export54.cjs), der Schnitt (schnitt.cjs), der Film aus mehreren Szenen (film94.cjs), die Vorlagen-Animation
// (animation.cjs) und Blender (blender120.cjs). Was gerade rechnet, war nur auf der jeweiligen Seite zu sehen.
// Dieses Modul ist das gemeinsame Register: Jeder Bereich meldet Beginn, Fortschritt und Ende hier an, das
// Studio zeigt alles in einer Liste und kann von dort abbrechen. Die Bereiche rechnen weiter wie bisher;
// das Register startet selbst nichts und entscheidet nichts.
//
// Zwei Wege hinein:
//   beginne({art,titel,abbrechen}) für Bereiche mit einem Auftrag zur Zeit: liefert einen Griff mit
//     fortschritt(anteil,text), fertig({datei,ordner}), fehler(text), abgebrochen().
//   quelle(name,{liste,abbrechen}) für Bereiche mit eigener, gespeicherter Liste (Blender): das Register
//     fragt die Liste bei jeder Anzeige ab, statt sie doppelt zu führen.
// Der Verlauf beendeter Aufträge lebt im Arbeitsspeicher (bis zum Neustart des Servers, höchstens 40);
// die fertigen Videos selbst stehen wie bisher in der Videothek.
const { randomUUID } = require('node:crypto');

/** Arten von Aufträgen und ihr Name in der Anzeige. */
const ARTEN = Object.freeze({ szene: 'Szene als MP4', visualizer: 'Visualizer als MP4', schnitt: 'Schnitt als MP4', film: 'Film', animation: 'Animation', blender: 'Blender' });
const ZUSTAENDE = Object.freeze(['wartet', 'laeuft', 'fertig', 'fehler', 'abgebrochen', 'unterbrochen']);
const OFFEN = ['wartet', 'laeuft'];
const MAX_VERLAUF = 40;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let eigene = [];            // Aufträge, die über beginne() gemeldet wurden, in der Reihenfolge ihres Beginns
const quellen = new Map();  // name → { liste, abbrechen }
const text = (x, max) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, max);
const anteilGueltig = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : null);

/**
 * Einen Auftrag in die gemeinsame Form bringen. Unbekanntes wird nicht durchgereicht.
 * @returns {{id:string,art:string,titel:string,zustand:string,anteil:number|null,text:string,beginn:number,ende:number|null,datei:string,ordner:string,fehler:string,abbrechbar:boolean}}
 */
function form(a) {
  const zustand = ZUSTAENDE.includes(a.zustand) ? a.zustand : 'fehler';
  return {
    id: String(a.id), art: Object.hasOwn(ARTEN, a.art) ? a.art : 'szene', titel: text(a.titel, 120), zustand,
    anteil: zustand === 'fertig' ? 1 : anteilGueltig(a.anteil), text: text(a.text, 160),
    beginn: Number(a.beginn) || 0, ende: OFFEN.includes(zustand) ? null : Number(a.ende) || null,
    datei: text(a.datei, 200), ordner: text(a.ordner, 40) || 'Videos', fehler: text(a.fehler, 500), abbrechbar: zustand === 'laeuft' && a.abbrechbar === true,
  };
}

function kuerze() {
  const beendet = eigene.filter((a) => !OFFEN.includes(a.zustand));
  const zuviel = new Set(beendet.slice(0, Math.max(0, beendet.length - MAX_VERLAUF)));
  if (zuviel.size) eigene = eigene.filter((a) => !zuviel.has(a));
}

/**
 * Meldet den Beginn eines Auftrags.
 * @param {{art:string,titel?:string,abbrechen?:()=>void}} p abbrechen: Funktion des Bereichs, die den laufenden Auftrag beendet
 * @returns {{id:string,fortschritt:(anteil:number|null,text?:string)=>void,fertig:(e?:{datei?:string,ordner?:string})=>void,fehler:(text?:string)=>void,abgebrochen:()=>void}}
 *   Nach fertig, fehler oder abgebrochen bleiben weitere Meldungen ohne Wirkung (wer zuerst meldet, gilt).
 */
function beginne(p) {
  if (!p || !Object.hasOwn(ARTEN, p.art)) throw Error('Unbekannte Art von Auftrag.');
  const a = { id: randomUUID(), art: p.art, titel: text(p.titel, 120), zustand: 'laeuft', anteil: null, text: '', beginn: Date.now(), ende: null, datei: '', ordner: 'Videos', fehler: '', abbrechen: typeof p.abbrechen === 'function' ? p.abbrechen : null };
  eigene.push(a);
  kuerze();
  const ende = (zustand, mehr) => { if (a.zustand !== 'laeuft') return; Object.assign(a, mehr, { zustand, ende: Date.now(), abbrechen: null }); kuerze(); };
  return {
    id: a.id,
    fortschritt(anteil, was) { if (a.zustand !== 'laeuft') return; const x = anteilGueltig(anteil); if (x != null) a.anteil = x; if (was !== undefined) a.text = text(was, 160); },
    fertig(e) { ende('fertig', { anteil: 1, datei: text(e && e.datei, 200), ordner: text(e && e.ordner, 40) || 'Videos', text: '' }); },
    fehler(was) { ende('fehler', { fehler: text(was, 500) || 'Der Auftrag ist fehlgeschlagen.' }); },
    abgebrochen() { ende('abgebrochen', {}); },
  };
}

/**
 * Bindet einen Bereich mit eigener Auftragsliste an.
 * @param {string} name Kürzel des Bereichs (Kleinbuchstaben), steht vor der Kennung seiner Aufträge
 * @param {{liste:()=>object[],abbrechen?:(id:string)=>boolean}} q liste: Aufträge in gemeinsamer Form (id ohne Kürzel)
 */
function quelle(name, q) {
  if (!/^[a-z]{2,20}$/.test(name) || !q || typeof q.liste !== 'function') throw Error('Quelle ungültig.');
  quellen.set(name, q);
}

const RANG = { laeuft: 0, wartet: 1 };
/** Alle Aufträge: laufende zuerst, dann wartende in ihrer Reihenfolge, dann beendete (neueste zuerst). */
function liste() {
  const alle = eigene.map((a) => form({ ...a, abbrechbar: !!a.abbrechen }));
  for (const [name, q] of quellen) {
    let fremd = [];
    try { fremd = q.liste() || []; } catch (e) { console.error('Auftragsliste «' + name + '» nicht lesbar: ' + e.message); }
    for (const a of fremd) if (a && typeof a === 'object') alle.push(form({ ...a, id: name + ':' + a.id, abbrechbar: a.abbrechbar === true && typeof q.abbrechen === 'function' }));
  }
  return alle
    .map((a, i) => [a, i])
    .sort(([a, i], [b, j]) => (RANG[a.zustand] ?? 2) - (RANG[b.zustand] ?? 2) || (OFFEN.includes(a.zustand) ? i - j : (b.ende || b.beginn) - (a.ende || a.beginn) || j - i))
    .map(([a]) => a);
}

/** Bricht einen laufenden Auftrag ab. false, wenn es ihn nicht (mehr) gibt oder er sich nicht abbrechen lässt. */
function abbrechen(id) {
  if (typeof id !== 'string') return false;
  const a = eigene.find((x) => x.id === id);
  if (a) {
    if (a.zustand !== 'laeuft' || !a.abbrechen) return false;
    a.abbrechen();
    return true;
  }
  const i = id.indexOf(':'), q = i > 0 ? quellen.get(id.slice(0, i)) : null;
  if (!q || typeof q.abbrechen !== 'function' || !UUID.test(id.slice(i + 1))) return false;
  return q.abbrechen(id.slice(i + 1)) === true;
}

/** Beendete Aufträge aus dem Verlauf nehmen. Listen der Quellen (Blender) bleiben, sie werden dort aufgeräumt. */
function raeume() {
  const vorher = eigene.length;
  eigene = eigene.filter((a) => OFFEN.includes(a.zustand));
  return vorher - eigene.length;
}

function stand() {
  const auftraege = liste();
  return { jetzt: Date.now(), arten: ARTEN, auftraege, laufend: auftraege.filter((a) => a.zustand === 'laeuft').length, wartend: auftraege.filter((a) => a.zustand === 'wartet').length };
}

// ───────────── Routen ─────────────
// GET  /auftraege134             alle Aufträge
// POST /auftraege134/abbrechen   { id }
// POST /auftraege134/aufraeumen  beendete aus dem Verlauf nehmen
module.exports = async function auftraege134(req, res, url) {
  const [route] = req.url.split('?');
  if (route !== '/auftraege134' && !route.startsWith('/auftraege134/')) return false;
  const sende = (aus, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(aus)); return true; };
  if (req.method === 'GET') return route === '/auftraege134' ? sende(stand()) : sende({ error: 'Unbekannte Anfrage.' }, 404);
  if (req.method !== 'POST' || req.headers.origin !== url || !String(req.headers['content-type'] || '').startsWith('application/json')) return sende({ error: 'Lokalen Studio-Server verwenden.' }, 403);
  let roh = '';
  req.setEncoding('utf8');
  for await (const stueck of req) { roh += stueck; if (roh.length > 2000) return sende({ error: 'Anfrage zu gross.' }, 413); }
  let p;
  try { p = JSON.parse(roh || '{}'); } catch { return sende({ error: 'Anfrage ungültig.' }, 400); }
  if (route === '/auftraege134/abbrechen') {
    let ok = false;
    try { ok = abbrechen(p && p.id); } catch (e) { return sende({ error: text(e.message, 300) }, 400); }
    return sende({ abgebrochen: ok, ...stand() });
  }
  if (route === '/auftraege134/aufraeumen') return sende({ entfernt: raeume(), ...stand() });
  return sende({ error: 'Unbekannte Anfrage.' }, 404);
};
Object.assign(module.exports, { ARTEN, ZUSTAENDE, beginne, quelle, liste, abbrechen, raeume, stand, /** nur für Tests */ leere() { eigene = []; quellen.clear(); } });
