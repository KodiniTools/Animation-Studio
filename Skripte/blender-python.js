'use strict';
// Kodini Animation Studio · Blender · Bedienfeld «Python-Szene mit Claude»
// Etappe 14.3 · Claude (oder du selbst) schreibt ein Python-Skript für eine NEUE Szene. Sicherheitsregeln des Projekts:
// kein Internet, kein Netzwerk, keine Downloads, keine Installation, keine Registrierung, kein Autostart, keine
// Systembefehle, Dateien nur im Projektordner, nichts überschreiben. Die Seite zeigt eine Vorprüfung (blender143.js);
// massgeblich ist die Prüfung in Blender (blender143.py), bevor eine Zeile läuft.
// Ablauf wie in Blender: zuerst die Vorschau aus dem Arbeitsspeicher, erst danach «Szene speichern».
// Geladen nach blender-neu.js (nutzt kiBereit140, kiFern140 und aus blender-seite.js hole, sag, sperre, uebernimm, buehne, el).
const B143=Blender143;
let offen143=false,verlauf143=[],lauf143=null,bau143=null,gesehen143=null,meldung143=null;
const skript143=()=>$('pySkript143').value.replace(/\r\n?/g,'\n');
function zeige143(){
 const arbeit=!!lauf143||!!bau143;
 $('pyText143').disabled=!kiBereit140||!!bau143;$('pySenden143').disabled=!kiBereit140||arbeit;$('pyStopp143').hidden=!lauf143&&bau143!=='vorschau';$('pyEigen143').disabled=arbeit||offen143;
 $('pySenden143').textContent=offen143&&skript143().trim()?'Skript ändern lassen':'Skript von Claude';
 $('pyStatus143').textContent=lauf143?'Claude schreibt …':bau143==='vorschau'?'Blender rechnet die Vorschau …':bau143?'Blender speichert …':offen143?(gesehen143===skript143()?'Vorschau gelungen':'Skript wartet'):kiFern140?'Studio nicht erreichbar':!kiBereit140?'ohne API-Schlüssel':'bereit';
 $('pyInfo143').textContent=(kiBereit140?'Beschreibe eine Szene mit Bewegung. Claude schreibt dafür ein Python-Skript, wie du es aus Blender kennst. ':kiFern140?'Der Studio-Server antwortet gerade nicht. Start.cmd starten. ':'Ohne API-Schlüssel schreibt Claude kein Skript; «Eigenes Skript» geht trotzdem. ')+'Das Studio prüft jedes Skript gegen die Sicherheitsregeln und führt es nur in einer leeren, neuen Szene aus. Deine eigenen .blend-Dateien fasst ein Skript nie an.';
 $('pyEntwurf143').hidden=!offen143;
 if(offen143){
  const q=skript143(),v=q.trim()?B143.vorpruefung(q):['Das Skript ist leer.'],ok=!v.length;
  $('pyPruef143').className=ok?'':'bad';
  $('pyPruef143').textContent=ok?'Vorprüfung: kein Verstoss gegen die Sicherheitsregeln gefunden. Die genaue Prüfung macht Blender vor dem Start.':'Vorprüfung: '+(v.length===1?'1 Verstoss':v.length+' Verstösse')+'. Dieses Skript wird nicht ausgeführt. '+v.slice(0,6).join(' ');
  $('pyVor143').disabled=!ok||arbeit||!blender||!blender.genug||beschaeftigt;
  $('pyJa143').disabled=!ok||arbeit||gesehen143!==q||!blender||!blender.genug||beschaeftigt;
  $('pyJa143').title=gesehen143===q?'':'Zuerst die Vorschau ansehen. Nach jeder Änderung am Skript braucht es eine neue Vorschau.';
  $('pyWeg143').disabled=arbeit;$('pySkript143').readOnly=$('pyName143').readOnly=arbeit;
  if(gesehen143!==q)$('pyInhalt143').hidden=true;
 }
}
async function frage143(){
 const wunsch=$('pyText143').value.trim();
 if(!wunsch){sag('Bitte beschreiben, was die Szene zeigen soll.',true);$('pyText143').focus();return}
 const antwort=$('pyAntwort143'),bisher=offen143&&skript143().trim()?skript143():null;
 lauf143=new AbortController();zeige143();
 try{
  let r;
  try{r=await fetch('/ki/blenderpython',{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'6'},signal:lauf143.signal,body:JSON.stringify({anweisung:wunsch,verlauf:verlauf143,skript:bisher,meldung:bisher?meldung143:null})})}
  catch(e){throw Error(e.name==='AbortError'?'Anfrage an Claude abgebrochen.':'Studio-Server nicht erreichbar. Läuft Start.cmd noch?')}
  let j={};try{j=await r.json()}catch{}
  if(!r.ok)throw Error(j.error||'Die Anfrage an Claude ist fehlgeschlagen ('+r.status+').');
  if(j.stopp==='refusal')throw Error('Claude hat diese Anfrage abgelehnt.');
  if(j.stopp==='max_tokens')throw Error('Das Skript von Claude war zu lang und wurde abgeschnitten'+(j.tokens&&j.tokens.aus!=null?' (verbraucht: '+j.tokens.aus+' Tokens Ausgabe'+modellKurz(j.modell)+')':'')+'. Bitte eine einfachere Szene beschreiben oder weniger Einzelteile verlangen.');
  antwort.replaceChildren(el('b','Claude: '),el('span',j.text||'(keine Erklärung)'),el('small',(j.tokens&&j.tokens.ein!=null?' · '+j.tokens.ein+' Tokens Eingabe · '+(j.tokens.aus??'?')+' Ausgabe':'')+modellKurz(j.modell),'muted'));antwort.hidden=false;
  verlauf143=[...verlauf143,{rolle:'du',text:wunsch},{rolle:'claude',text:j.text||''}].slice(-B143.GRENZEN.verlauf);
  if(typeof j.skript==='string'&&j.skript.trim()){
   offen143=true;gesehen143=null;meldung143=null;$('pySkript143').value=j.skript;$('pyName143').value=j.name||'Szene';$('pyText143').value='';
   const v=B143.vorpruefung(j.skript);
   sag(v.length?'Claude hat ein Skript geliefert, das gegen die Sicherheitsregeln verstösst. Es wird nicht ausgeführt; mit einer weiteren Beschreibung lässt es sich berichtigen.':'Claude hat ein Skript geliefert. «Vorschau» führt es im Arbeitsspeicher aus und zeigt ein Bild.',!!v.length);
   if(v.length)meldung143='Verstösse gegen die Sicherheitsregeln: '+v.slice(0,6).join(' ');
  }else sag('Claude hat geantwortet, aber kein Skript geliefert.'+(offen143?' Das bisherige Skript bleibt.':''),true);
 }catch(e){sag(e.message,true)}
 lauf143=null;zeige143();
}
async function vorschau143(){
 if(bau143||!offen143)return;
 const q=skript143(),nr=parseInt($('pyBild143').value,10);
 bau143='vorschau';gesehen143=null;sperre(true);zeige143();sag('Blender prüft das Skript, führt es im Arbeitsspeicher aus und rechnet die Vorschau …');
 try{
  const r=await hole('skriptvorschau',{name:$('pyName143').value,skript:q,bild:Number.isFinite(nr)?nr:null});
  gesehen143=q;meldung143=null;
  const b=$('bild');b.onload=()=>buehne('bild');b.src='/blender120/bild/'+r.id+'.png';
  $('vInfo').textContent='Vorschau des Skripts · Bild '+r.bild+' · '+r.breite+' × '+r.hoehe;
  $('pyInhalt143').textContent='In der Szene: '+B143.inhaltSatz(r.inhalt)+(r.ausgabe&&r.ausgabe.length?'\nAusgabe des Skripts: '+r.ausgabe.join(' · '):'');$('pyInhalt143').hidden=false;
  const h=Array.isArray(r.hinweise)&&r.hinweise.length?'\n'+r.hinweise.join(' '):'';
  sag('Vorschau fertig in '+String(r.sekunden).replace('.',',')+' s'+(r.rechnet?' · '+B.rechnetText(r.rechnet):'')+'. Noch ist keine Datei gespeichert. «Szene speichern» legt die .blend-Datei an.'+h);
 }catch(e){meldung143=String(e.message).slice(0,800);sag(e.message,true)}
 bau143=null;sperre(false);zeige143();
}
async function speichere143(){
 if(bau143||!offen143||gesehen143!==skript143())return;
 if(P&&gilt140().length&&!confirm('Für das geöffnete Projekt sind Änderungen von Claude aktiv. Sie gehen beim Wechsel zur neuen Szene verloren.\n\nTrotzdem die neue Szene speichern und öffnen?'))return;
 const name=$('pyName143').value.trim()||'Szene';
 bau143='speichern';sperre(true);zeige143();sag('Blender führt das Skript noch einmal aus und speichert die neue Szene …');
 try{
  const r=await hole('skriptneu',{name,skript:skript143()});
  offen143=false;verlauf143=[];gesehen143=null;meldung143=null;$('pySkript143').value='';$('pyAntwort143').hidden=true;$('pyInhalt143').hidden=true;
  const h=Array.isArray(r.hinweise)&&r.hinweise.length?'\n'+r.hinweise.join(' '):'';
  uebernimm(r,'Neue Szene «'+name+'» gespeichert und geöffnet: '+r.datei+(r.skript?'\nDas Skript liegt daneben: '+r.skript:'')+h);
  bau143=null;sperre(false);zeige143();
  await stand();
  return;
 }catch(e){sag(e.message,true)}
 bau143=null;sperre(false);zeige143();
}
$('pySenden143').onclick=frage143;
$('pyText143').onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(!$('pySenden143').disabled)frage143()}};
$('pyStopp143').onclick=()=>{if(lauf143)lauf143.abort();else if(bau143==='vorschau')hole('abbrechen',{}).catch(()=>{})};
$('pyEigen143').onclick=()=>{offen143=true;gesehen143=null;if(!$('pyName143').value)$('pyName143').value='Szene';zeige143();$('pySkript143').focus()};
$('pySkript143').oninput=zeige143;
$('pyWeg143').onclick=()=>{offen143=false;verlauf143=[];gesehen143=null;meldung143=null;$('pySkript143').value='';$('pyAntwort143').hidden=true;$('pyInhalt143').hidden=true;zeige143();sag('Skript verworfen. Es wurde nichts gespeichert.')};
$('pyVor143').onclick=vorschau143;
$('pyJa143').onclick=speichere143;
$('pyRegeln143').textContent=['Ein Skript darf nur '+B143.MODULE.join(', ')+' laden.','Von bpy sind nur bpy.data, bpy.context und bpy.ops erreichbar; bei bpy.ops nur diese Gruppen: '+B143.OPS.join(', ')+'.','Gesperrt: Internet und Netzwerk, Downloads, Installation von Software oder Add-ons, Windows-Registrierung, Autostart, Systembefehle, jedes Lesen und Schreiben von Dateien, Benutzereinstellungen, eingebettete Skripte und Treiber.','Blender startet dafür ohne deine Einstellungen und im Offline-Modus. Gespeichert wird nur durch das Studio, nur unter StudioDaten\\Blender\\Szenen und nie über eine vorhandene Datei.','Die Prüfung ist streng, aber keine technische Garantie. Wer das Netz zusätzlich hart sperren will, blockiert blender.exe in der Windows-Firewall (Schritte in der Anleitung).'].join('\n');
zeige143();
