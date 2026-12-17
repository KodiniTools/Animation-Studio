'use strict';
// Kodini Animation Studio · Blender · Bedienfeld «Claude»
// Etappe 14.0 · Ein Wunsch in Worten wird zu einer Liste fester Anweisungen (Regeln in blender140.js).
// Claude schreibt kein Python: Der Server prüft jede Anweisung gegen die gelesene Szene, und nur das feste
// Skript blender120.py führt sie aus, im Arbeitsspeicher von Blender. Die .blend-Datei bleibt unverändert.
// Ohne API-Schlüssel bleibt das Bedienfeld aus; alles andere auf der Seite arbeitet wie bisher.
// Geladen nach blender-seite.js (nutzt dessen P, E, hole, sag, vorschau, aend140).
const B140=Blender140;
let vorschlag140=null,verlauf140=[],kiBereit140=false,kiLauf140=null,kiOrdner140='',kiGrund140='',kiFern140=false;
const zahl140=n=>n===1?'1 Änderung':n+' Änderungen';
// Seit 14.1.1: Ein offener Vorschlag gilt für Vorschau und Rendern, bis er verworfen wird. So zeigt das Video, was die Vorschau zeigt.
/** Was jetzt gilt: aktive Änderungen plus ein offener Vorschlag. */
gilt140=()=>vorschlag140?[...aend140,...vorschlag140].slice(-B140.GRENZEN.aktiv):aend140;
/** Einen offenen Vorschlag zu den aktiven Änderungen nehmen. Liefert, wie viele dazukamen. */
nimm140=()=>{if(!vorschlag140)return 0;const n=vorschlag140.length;aend140=gilt140();vorschlag140=null;zeige140();return n};
function zeige140(){
 // Seit 14.0.1 ist das Feld immer sichtbar: ohne Projekt oder ohne Schlüssel sagt es, was fehlt.
 const frei=!!P&&kiBereit140&&!kiLauf140;
 $('kiText140').disabled=!P||!kiBereit140;$('kiSenden140').disabled=!frei;$('kiStopp140').hidden=!kiLauf140;
 $('kiStatus140').textContent=kiFern140?'Studio nicht erreichbar':!kiBereit140?'ohne API-Schlüssel':!P?'wartet auf ein Projekt':kiLauf140?'Claude denkt nach …':vorschlag140?'Vorschlag wartet':aend140.length?zahl140(aend140.length)+' aktiv':'bereit';
 $('kiInfo140').textContent=kiFern140?'Der Studio-Server antwortet gerade nicht (beendet oder beim Neustart). Start.cmd starten; das Feld meldet sich dann von selbst wieder. Mit dem API-Schlüssel hat das nichts zu tun.':kiBereit140&&!P?'Zuerst oben ein Blender-Projekt öffnen («Durchsuchen …» oder Pfad eingeben, dann «Öffnen»). Danach kannst du hier in Worten beschreiben, was sich an der Szene ändern soll.':kiBereit140?'Beschreibe, was sich an dieser Szene ändern soll. Claude sieht Objekte, Materialien, Lichter, Kameras und den Hintergrund und schlägt Änderungen vor. Du entscheidest, was gilt.':'Für Claude ist kein API-Schlüssel hinterlegt. Dieses Studio läuft aus dem Ordner '+(kiOrdner140||'KodiniStudio')+'. '+(kiGrund140||'Dort fehlt die Datei .env mit der Zeile ANTHROPIC_API_KEY=…')+' Die Blender-Seite arbeitet ohne Claude vollständig weiter.';
 const liste=(ol,l,weg)=>ol.replaceChildren(...l.map((a,i)=>{const li=el('li'),t=el('span',B140.satz(a));li.append(t);if(weg){const x=el('button','×','klein');x.title='Diese Änderung entfernen';x.setAttribute('aria-label','Änderung entfernen: '+t.textContent);x.onclick=()=>{aend140.splice(i,1);zeige140();sag('Änderung entfernt. «Vorschau rendern» zeigt den neuen Stand.')};li.append(x)}return li}));
 $('kiVorschlag140').hidden=!vorschlag140;
 if(vorschlag140)liste($('kiNeu140'),vorschlag140);
 $('kiAktivBox140').hidden=!aend140.length;
 liste($('kiAktiv140'),aend140,true);
 $('kiZeig140').disabled=$('kiJa140').disabled=!!kiLauf140;
}
/** Nach dem Öffnen eines Projekts oder dem Wechsel der Szene: Vorschlag, aktive Änderungen und Gespräch gehören zur alten Szene. */
function neu140(){
 aend140=[];vorschlag140=null;verlauf140=[];
 $('kiAntwort140').hidden=true;$('kiAbgelehnt140').hidden=true;
 zeige140();
}
async function status140(){
 // 14.1.4 · Ein nicht erreichbarer Server ist kein fehlender Schlüssel: eigener Zustand, und die Abfrage wiederholt sich.
 try{const r=await fetch('/ki/status');if(!r.ok)throw 0;const j=await r.json();kiFern140=false;kiBereit140=j.bereit===true;kiOrdner140=typeof j.ordner==='string'?j.ordner:'';kiGrund140=typeof j.grund==='string'?j.grund:''}
 catch{kiFern140=true;kiBereit140=false;clearTimeout(status140.uhr);status140.uhr=setTimeout(status140,4000)}
 zeige140();if(typeof zeige141==='function')zeige141();if(typeof zeige143==='function')zeige143();
}
async function frage140(){
 if(!P||!lies())return;
 const wunsch=$('kiText140').value.trim();
 if(!wunsch){sag('Bitte einen Wunsch an Claude eingeben.',true);$('kiText140').focus();return}
 const antwort=$('kiAntwort140');
 // Ein noch offener Vorschlag bleibt gültig: Der neue Wunsch baut auf ihm auf.
 nimm140();kiLauf140=new AbortController();$('kiAbgelehnt140').hidden=true;zeige140();
 try{
  let r;
  try{r=await fetch('/ki/blender',{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'6'},signal:kiLauf140.signal,body:JSON.stringify({datei:P.datei,szene:E.szene,anweisung:wunsch,verlauf:verlauf140,aktiv:aend140})})}
  catch(e){throw Error(e.name==='AbortError'?'Anfrage an Claude abgebrochen.':'Studio-Server nicht erreichbar. Läuft Start.cmd noch?')}
  let j={};try{j=await r.json()}catch{}
  if(!r.ok)throw Error(j.error||'Die Anfrage an Claude ist fehlgeschlagen ('+r.status+').');
  if(j.stopp==='refusal')throw Error('Claude hat diese Anfrage abgelehnt.');
  if(j.stopp==='max_tokens')throw Error('Die Antwort von Claude war zu lang und wurde abgeschnitten. Bitte den Wunsch in kleinere Schritte teilen.');
  const liste=Array.isArray(j.aenderungen)?j.aenderungen:[];
  antwort.replaceChildren(el('b','Claude: '),el('span',j.text||'(keine Erklärung)'),el('small',(j.tokens&&j.tokens.ein!=null?' · '+j.tokens.ein+' Tokens Eingabe · '+(j.tokens.aus??'?')+' Ausgabe':'')+modellKurz(j.modell),'muted'));antwort.hidden=false;
  verlauf140=[...verlauf140,{rolle:'du',text:wunsch},{rolle:'claude',text:j.text||''}].slice(-B140.GRENZEN.verlauf);
  const ab=Array.isArray(j.abgelehnt)?j.abgelehnt:[];
  $('kiAbgelehnt140').hidden=!ab.length;
  if(ab.length)$('kiAbgelehnt140').textContent='Vom Studio abgelehnt ('+ab.length+'): '+ab.join(' ');
  if(liste.length){
   vorschlag140=liste;$('kiText140').value='';
   // Vorschau gleich mit dem Vorschlag, wenn Blender frei ist. Gültig wird er erst mit «Übernehmen».
   if(!aktiv&&blender&&blender.genug){zeige140();await vorschau();sag('Blender rendert die Vorschau mit dem Vorschlag von Claude …')}
   else sag('Claude schlägt '+zahl140(liste.length)+' vor. «Vorschau mit Vorschlag» zeigt das Bild, sobald Blender frei ist. «Bereich rendern» rendert mit dem Vorschlag.');
  }else sag(ab.length?'Claude hat geantwortet, aber keine der Anweisungen war gültig.':'Claude hat geantwortet und schlägt keine Änderung vor.');
 }catch(e){sag(e.message,true)}
 kiLauf140=null;zeige140();
}
$('kiSenden140').onclick=frage140;
$('kiText140').onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(!$('kiSenden140').disabled)frage140()}};
$('kiStopp140').onclick=()=>{if(kiLauf140)kiLauf140.abort()};
$('kiZeig140').onclick=()=>{if(vorschlag140)vorschau()};
$('kiJa140').onclick=()=>{
 const n=nimm140();if(!n)return;
 sag(zahl140(n)+' übernommen. Sie '+(n===1?'gilt':'gelten')+' jetzt für Vorschau, «Bereich rendern» und «In die Warteschlange».');
};
$('kiWeg140').onclick=()=>{vorschlag140=null;zeige140();sag('Vorschlag verworfen. Vorschau und Rendern arbeiten wieder ohne ihn.')};
$('kiLeer140').onclick=()=>{aend140=[];zeige140();sag('Alle Änderungen von Claude sind zurückgesetzt. Es gilt wieder die Datei.')};
status140();addEventListener('focus',status140);
