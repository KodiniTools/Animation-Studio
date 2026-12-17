'use strict';
// Kodini Animation Studio · Blender · Bedienfeld «Neue Szene mit Claude»
// Etappe 14.1 · Aus einer Beschreibung in Worten entsteht ein Entwurf aus festen Bausteinen (Regeln in
// blender141.js). Claude schreibt kein Python: Der Server prüft den Entwurf, und nur das feste Skript
// blender120.py baut ihn in einer leeren Szene auf. Die neue Datei liegt unter StudioDaten\Blender\Szenen
// und öffnet sich hier als gewöhnliches Projekt; bestehende .blend-Dateien bleiben unberührt.
// Geladen nach blender-claude.js (nutzt dessen kiBereit140 und aus blender-seite.js hole, sag, uebernimm, vorschau).
const B141=Blender141;
let plan141=null,verlauf141=[],lauf141=null,bau141=false;
function zeige141(){
 const frei=kiBereit140&&!lauf141&&!bau141;
 $('neuText141').disabled=!kiBereit140||bau141;$('neuSenden141').disabled=!frei;$('neuStopp141').hidden=!lauf141;
 $('neuSenden141').textContent=plan141?'Entwurf ändern':'Entwurf von Claude';
 $('neuStatus141').textContent=kiFern140?'Studio nicht erreichbar':!kiBereit140?'ohne API-Schlüssel':lauf141?'Claude entwirft …':bau141?'Blender baut …':plan141?'Entwurf wartet':'bereit';
 $('neuInfo141').textContent=kiBereit140?'Beschreibe eine Szene. Claude entwirft sie aus Körpern, Text, eigenen Bildern, Lichtern und einer Kamera, auf Wunsch mit Bewegung. Du siehst den Entwurf zuerst als Liste; erst «Szene erstellen» lässt Blender sie bauen.':kiFern140?'Der Studio-Server antwortet gerade nicht. Start.cmd starten.':'Braucht einen API-Schlüssel für Claude (siehe Feld «Claude» weiter unten).';
 $('neuEntwurf141').hidden=!plan141;
 if(plan141){
  $('neuName141').textContent='Entwurf «'+plan141.name+'» · '+(plan141.teile.length===1?'1 Baustein':plan141.teile.length+' Bausteine')+(plan141.bewegungen.length?' · '+(plan141.bewegungen.length===1?'1 Bewegung':plan141.bewegungen.length+' Bewegungen'):'');
  $('neuSzene141').textContent=B141.szeneSatz(plan141);
  $('neuTeile141').replaceChildren(...plan141.teile.map(t=>el('li',B141.satz(t))),...plan141.bewegungen.map(b=>el('li',B141.bewegungSatz(b))));
 }
 $('neuJa141').disabled=$('neuWeg141').disabled=!!lauf141||bau141||!blender||!blender.genug;
}
async function frage141(){
 const wunsch=$('neuText141').value.trim();
 if(!wunsch){sag('Bitte beschreiben, was die Szene zeigen soll.',true);$('neuText141').focus();return}
 const antwort=$('neuAntwort141');
 lauf141=new AbortController();$('neuAbgelehnt141').hidden=true;zeige141();
 try{
  let r;
  try{r=await fetch('/ki/blenderneu',{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'6'},signal:lauf141.signal,body:JSON.stringify({anweisung:wunsch,verlauf:verlauf141,plan:plan141})})}
  catch(e){throw Error(e.name==='AbortError'?'Anfrage an Claude abgebrochen.':'Studio-Server nicht erreichbar. Läuft Start.cmd noch?')}
  let j={};try{j=await r.json()}catch{}
  if(!r.ok)throw Error(j.error||'Die Anfrage an Claude ist fehlgeschlagen ('+r.status+').');
  if(j.stopp==='refusal')throw Error('Claude hat diese Anfrage abgelehnt.');
  if(j.stopp==='max_tokens')throw Error('Die Antwort von Claude war zu lang und wurde abgeschnitten. Bitte eine einfachere Szene beschreiben.');
  antwort.replaceChildren(el('b','Claude: '),el('span',j.text||'(keine Erklärung)'),el('small',(j.tokens&&j.tokens.ein!=null?' · '+j.tokens.ein+' Tokens Eingabe · '+(j.tokens.aus??'?')+' Ausgabe':'')+modellKurz(j.modell),'muted'));antwort.hidden=false;
  verlauf141=[...verlauf141,{rolle:'du',text:wunsch},{rolle:'claude',text:j.text||''}].slice(-B141.GRENZEN.verlauf);
  const hinweise=[...(Array.isArray(j.abgelehnt)&&j.abgelehnt.length?['Vom Studio abgelehnt ('+j.abgelehnt.length+'): '+j.abgelehnt.join(' ')]:[]),...(Array.isArray(j.hinweise)?j.hinweise:[])];
  $('neuAbgelehnt141').hidden=!hinweise.length;$('neuAbgelehnt141').textContent=hinweise.join(' ');
  if(j.plan){
   // Der Server hat den Entwurf geprüft; die Seite prüft ihn noch einmal, bevor sie ihn zeigt.
   plan141=B141.pruefe(j.plan);$('neuText141').value='';
   sag('Claude hat einen Entwurf mit '+(plan141.teile.length===1?'einem Baustein':plan141.teile.length+' Bausteinen')+' geliefert. «Szene erstellen» lässt Blender ihn bauen.');
  }else sag('Claude hat geantwortet, aber daraus entsteht keine gültige Szene.'+(plan141?' Der bisherige Entwurf bleibt.':''),true);
 }catch(e){sag(e.message,true)}
 lauf141=null;zeige141();
}
async function baue141(){
 if(!plan141||bau141)return;
 if(P&&gilt140().length&&!confirm('Für das geöffnete Projekt sind Änderungen von Claude aktiv. Sie gehen beim Wechsel zur neuen Szene verloren.\n\nTrotzdem die neue Szene erstellen?'))return;
 bau141=true;zeige141();sperre(true);sag('Blender baut die neue Szene …');
 try{
  const r=await hole('neu',{plan:plan141}),name=plan141.name;
  plan141=null;verlauf141=[];$('neuAntwort141').hidden=true;$('neuAbgelehnt141').hidden=true;
  const h=Array.isArray(r.hinweise)&&r.hinweise.length?'\n'+r.hinweise.join(' '):'';
  uebernimm(r,'Neue Szene «'+name+'» erstellt und geöffnet: '+r.datei+h+'\nIm Feld «Claude» lässt sie sich jetzt in Worten weiter anpassen.');
  bau141=false;sperre(false);zeige141();
  await stand();
  if(!aktiv)await vorschau();
  return;
 }catch(e){sag(e.message,true)}
 bau141=false;sperre(false);zeige141();
}
// ───────── Eigene Bilder (nach Etappe 14.3) · PNG hochladen, Liste, entfernen ─────────
// Die Bilder liegen auf dem Server (blender120.cjs, StudioDaten\Blender\Bilder). Im Entwurf steht nur der Name.
let bilder141=[];
function zeigeBilder(liste){
 bilder141=Array.isArray(liste)?liste:[];
 $('bildTitel').textContent='Eigene Bilder ('+bilder141.length+')';
 $('bildListe').replaceChildren(...bilder141.map(b=>{
  const zeile=el('div',null,'row'),bild=el('img'),name=el('button'),weg=el('button','×');
  bild.alt='';bild.loading='lazy';bild.src='/blender120/bilddatei/'+encodeURIComponent(b.name)+'.png?t='+b.geaendert;
  name.append(el('span',b.name),el('small',b.breite+' × '+b.hoehe+' · '+groesse(b.groesse)+(b.transparent?'':' · ohne durchsichtige Stellen'),b.transparent?'':'warn'));
  name.title='«'+b.name+'» in die Beschreibung einfügen';
  name.onclick=()=>{const t=$('neuText141');if(t.disabled)return;const a=t.selectionStart??t.value.length,e=t.selectionEnd??a,wort='«'+b.name+'»';t.setRangeText(wort,a,e,'end');t.focus()};
  weg.title='Bild entfernen';weg.setAttribute('aria-label','Bild entfernen: '+b.name);
  weg.onclick=async()=>{
   if(!confirm('Bild «'+b.name+'» entfernen?\n\nDie Datei wird vom Rechner gelöscht. Schon gebaute Szenen behalten ihre eigene Kopie.'))return;
   try{zeigeBilder((await hole('bildweg',{name:b.name})).bilder);sag('Bild «'+b.name+'» entfernt.')}catch(e){sag(e.message,true)}
  };
  zeile.append(bild,name,weg);return zeile;
 }));
}
async function ladeBilder(){try{zeigeBilder((await hole('bilder')).bilder)}catch{/* die Liste ist eine Zugabe: ohne sie bleibt alles andere bedienbar */}}
async function ladeHoch(dateien){
 const gut=[],schlecht=[];
 $('bildWahl').disabled=true;
 for(const f of dateien){
  if(!/\.png$/i.test(f.name)){schlecht.push(f.name+': nur PNG-Dateien');continue}
  sag('«'+f.name+'» wird gespeichert …');
  try{
   let r;
   try{r=await fetch('/blender120/bild?name='+encodeURIComponent(f.name),{method:'POST',headers:{'Content-Type':'image/png'},body:f})}
   catch{throw Error('Studio-Server nicht erreichbar. Läuft Start.cmd noch?')}
   let j={};try{j=await r.json()}catch{}
   if(!r.ok)throw Error(j.error||'Der Studio-Server meldet einen Fehler ('+r.status+').');
   zeigeBilder(j.bilder);gut.push(j.bild);
  }catch(e){schlecht.push(f.name+': '+e.message)}
 }
 $('bildWahl').disabled=false;
 const ohne=gut.filter(b=>!b.transparent).map(b=>'«'+b.name+'»');
 sag((gut.length?(gut.length===1?'Bild «'+gut[0].name+'» gespeichert.':gut.length+' Bilder gespeichert: '+gut.map(b=>'«'+b.name+'»').join(', ')+'.')+' Nenne es in der Beschreibung beim Namen.':'')
  +(ohne.length?'\n'+ohne.join(', ')+(ohne.length===1?' hat':' haben')+' keine durchsichtigen Stellen und erscheint als volles Rechteck.':'')
  +(schlecht.length?'\nNicht gespeichert: '+schlecht.join(' · '):''),schlecht.length>0);
}
$('bildInfo').textContent='PNG-Bilder, am besten mit durchsichtigem Hintergrund. Claude stellt sie als flache Fläche in die Szene; durchsichtige Stellen bleiben durchsichtig. Nenne das Bild in der Beschreibung beim Namen (ein Klick auf den Namen fügt ihn ein). Die Bilder bleiben auf diesem Rechner; Claude erfährt nur Namen und Pixelmasse. Beispiel: Das Bild «Logo» steht auf einem dunklen Boden und dreht sich einmal um sich selbst.';
$('bildWahl').onclick=()=>$('bildDatei').click();
$('bildDatei').onchange=e=>{const dateien=[...e.target.files];e.target.value='';if(dateien.length)ladeHoch(dateien)};
ladeBilder();
$('neuSenden141').onclick=frage141;
$('neuText141').onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(!$('neuSenden141').disabled)frage141()}};
$('neuStopp141').onclick=()=>{if(lauf141)lauf141.abort()};
$('neuWeg141').onclick=()=>{plan141=null;verlauf141=[];$('neuAntwort141').hidden=true;$('neuAbgelehnt141').hidden=true;zeige141();sag('Entwurf verworfen.')};
$('neuJa141').onclick=baue141;
zeige141();
