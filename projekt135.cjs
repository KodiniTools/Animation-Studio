'use strict';
// Etappe 13.5 · Gemeinsame Projektübersicht für den Server: Videoprojekte und Filme in der gemeinsamen Form
// aus projekt135.js. (Szenen liegen im Browser; das Studio wandelt sie dort mit demselben Modul um.)
// Dieses Modul liest nur. Es ändert keine gespeicherte Datei; die Bereiche behalten ihre Formate.
//
//   GET /projekte135                     → { format, version, arten, projekte: [Kurzfassung …], uebersprungen }
//   GET /projekte135/projekt?art=&id=    → das ganze Projekt in gemeinsamer Form (mit unverändertem Inhalt)
const P = require('./projekt135.js');

const BEISPIELE = { gold: ['Gold Edition', 8], orbit: ['Kodini Orbit', 10] };

/**
 * @param {{videos:()=>string[], eintrag:(id:string)=>object, schnitt:(id:string)=>{m:object|null,zeit:number}, bekannt:(name:string)=>{dauer:number,zeit:number}|null, filme:()=>object[]}} q
 *   Zugriffe auf die Daten der Bereiche (server.cjs reicht sie herein; Tests reichen eigene herein)
 */
module.exports = function projekt135(q) {
  /** Ein Videoprojekt aus Katalogeintrag, gespeichertem Schnitt und bekannter Länge. */
  function video(id) {
    const datei = id.startsWith('file:') ? id.slice(5) : null, bsp = BEISPIELE[id];
    if (!bsp && (!datei || !q.videos().includes(datei))) return null;
    const s = q.schnitt(id), info = datei ? q.bekannt(datei) : null;
    return P.ausVideo({ id, eintrag: q.eintrag(id), schnitt: s.m, dauer: bsp ? bsp[1] : info ? info.dauer : 0, name: bsp ? bsp[0] : '', geaendert: Math.max(s.zeit || 0, info ? info.zeit : 0) });
  }
  function alle() {
    const projekte = []; let uebersprungen = 0;
    const nimm = (fn) => { try { const p = fn(); if (p) projekte.push(p); } catch (e) { uebersprungen++; console.error('Projektübersicht: ' + e.message); } };
    for (const id of [...Object.keys(BEISPIELE), ...q.videos().map((n) => 'file:' + n)]) nimm(() => video(id));
    for (const f of q.filme()) nimm(() => P.ausFilm(f));
    return { projekte, uebersprungen };
  }
  const bediene = async function (req, res) {
    const [route, frage = ''] = req.url.split('?');
    if (route !== '/projekte135' && route !== '/projekte135/projekt') return false;
    const sende = (aus, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(aus)); return true; };
    if (req.method !== 'GET') return sende({ error: 'Nur Lesen.' }, 405);
    if (route === '/projekte135') {
      const { projekte, uebersprungen } = alle();
      return sende({ format: P.FORMAT, version: P.VERSION, arten: P.ARTEN, projekte: projekte.map(P.uebersicht), uebersprungen });
    }
    const p = new URLSearchParams(frage), art = p.get('art'), id = p.get('id') || '';
    try {
      const gefunden = art === 'video' ? video(id) : art === 'film' ? (() => { const f = q.filme().find((x) => x.id === id); return f ? P.ausFilm(f) : null; })() : null;
      return gefunden ? sende(gefunden) : sende({ error: 'Dieses Projekt gibt es nicht.' }, 404);
    } catch (e) { return sende({ error: e instanceof P.ProjektFehler ? e.message : 'Das Projekt ist nicht lesbar.' }, 422); }
  };
  return Object.assign(bediene, { alle, video });
};
