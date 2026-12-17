// Kodini Animation Studio · Studio · Fehlerprotokoll
// Seit Etappe 13.3 eigene Datei (vorher Teil von studio.html). Geladen von studio.html in fester Reihenfolge.
// Etappe 13.0 · Fehlerprotokoll: Fehler des Servers und aller Seiten (Studio, Szeneneditor, Visualizer, Blender)
// stehen an einer Stelle. Der Knopf «Protokoll» zeigt, wie viele seit dem letzten Ansehen dazugekommen sind.
{
 const knopf=$('protokoll130btn');
 const gesehen=()=>Number(localStorage.getItem('protokoll130'))||0;
 const zeit=ms=>new Date(ms).toLocaleString('de-CH',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
 const NAMEN={server:'Server',studio:'Studio',szene:'Szeneneditor',visualizer:'Visualizer',blender:'Blender'},STUFEN={fehler:'Fehler',warnung:'Warnung',hinweis:'Hinweis'};
 const alsText=l=>l.map(e=>zeit(e.zeit)+'  '+STUFEN[e.stufe]+'  '+(NAMEN[e.quelle]||e.quelle)+(e.zahl>1?'  ('+e.zahl+'×)':'')+'\n'+e.text+(e.ort?'\nOrt: '+e.ort:'')).join('\n\n');
 async function zahl(){
  try{
   const r=await fetch('/protokoll130?seit='+gesehen());if(!r.ok)return;const j=await r.json();
   knopf.textContent=j.neu?'Protokoll ('+j.neu+')':'Protokoll';knopf.classList.toggle('neu130',!!j.neu);
   knopf.title=j.neu?(j.neu===1?'1 neuer Eintrag':j.neu+' neue Einträge')+' im Fehlerprotokoll':'Fehlerprotokoll des Studios anzeigen';
  }catch{}
 }
 async function zeige(){
  const box=dialog('Fehlerprotokoll'),info=el('p','','muted'),leiste=el('div',null,'row leiste130'),inhalt=el('div','Protokoll wird geladen …');
  info.style.margin='0 0 8px';box.append(info,leiste,inhalt);
  try{
   const r=await fetch('/protokoll130');if(!r.ok)throw Error();const j=await r.json(),neuAb=gesehen();
   localStorage.setItem('protokoll130',String(j.jetzt));zahl();
   info.textContent=j.eintraege.length?(j.eintraege.length===1?'1 Eintrag':j.eintraege.length+' Einträge')+', neueste zuerst':'';
   leiste.append(action('Aktualisieren',zeige));
   if(j.eintraege.length){
    const kopie=action('Kopieren',async()=>{try{await navigator.clipboard.writeText(alsText(j.eintraege));kopie.textContent='Kopiert'}catch{kopie.textContent='Kopieren nicht möglich'}});
    const laden=el('a','Als Textdatei');laden.href='/protokoll130/text';laden.download='Kodini-Protokoll.txt';laden.style.color='var(--cyan)';
    leiste.append(kopie,laden,action('Leeren',async()=>{if(!confirm('Alle Einträge des Fehlerprotokolls löschen?'))return;try{const x=await fetch('/protokoll130/leeren',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!x.ok)throw Error();zeige()}catch{info.textContent='Leeren fehlgeschlagen.'}}));
   }
   inhalt.replaceChildren();
   if(!j.eintraege.length)inhalt.append(el('p','Keine Fehler aufgezeichnet. Hier erscheinen unerwartete Fehler des Servers, des Studios, des Szeneneditors, des Visualizers und der Blender-Seite.','muted'));
   for(const e of j.eintraege){
    const k=el('div',null,'p130 '+e.stufe),kopf=el('div');
    kopf.append(el('b',STUFEN[e.stufe]+' · '+(NAMEN[e.quelle]||e.quelle)),el('span',' · '+zeit(e.zeit)+(e.zahl>1?' · '+e.zahl+'-mal':'')+(e.zeit>neuAb?' · neu':''),'muted'));
    k.append(kopf,el('pre',e.text));if(e.ort)k.append(el('small','Ort: '+e.ort));
    inhalt.append(k);
   }
   inhalt.append(el('p','Das Protokoll bleibt auf diesem Rechner: '+j.datei,'muted'));
  }catch{inhalt.textContent='Das Protokoll liess sich nicht laden. Läuft der lokale Server?'}
 }
 knopf.onclick=zeige;zahl();setInterval(zahl,20000);addEventListener('focus',zahl);
}
