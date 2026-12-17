// Kodini Animation Studio · Szeneneditor · Neues Projekt, Szene aus Text, Start der Seite
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
/* ── Etappe 9.4 · Neues Projekt erstellen: Claude plant einen Film aus mehreren Szenen ── */
/** Zeigt den Plan von Claude. Ergebnis: 'aus' = anlegen und ausarbeiten, 'an' = nur anlegen, null = verwerfen. */
function frage94(plan,stufe){
 const d=$('filmFrage94'),usd=n=>n.toFixed(n<0.1?3:2),n=plan.szenen.length,probe=F94.neu('00000000-0000-4000-8000-000000000000','x');
 plan.szenen.forEach(s=>F94.hinzu(probe,{video:'x.mp4',name:s.name,dauer:s.dauer,uebergang:s.uebergang,blende:s.blende}));
 $('filmFrageTitel94').textContent='Neues Projekt · Film «'+plan.titel+'»';
 $('filmFrageInfo94').textContent=n+' Szenen · Film etwa '+F94.dauerText(F94.dauer(probe))+'. Jede Szene entsteht als eigene Szene in „Meine Szenen“, der Film steht danach unter „Film“.';
 $('filmFragePlan94').replaceChildren(...plan.szenen.map((s,i)=>{const li=document.createElement('li');li.append(Object.assign(document.createElement('b'),{textContent:s.name+' · '+s.dauer+' s'}),Object.assign(document.createElement('span'),{textContent:' · '+s.absicht+(s.text?' · Text: «'+s.text+'»':'')+(i<n-1?' · danach '+F94.UEBERGAENGE[s.uebergang]:'')}));return li}));
 const aus=stufe==='regisseur',p=K82.filmPlan(n,kiStand82.modell);
 $('filmFrageAus94').hidden=!aus;$('filmFrageAn94').className=aus?'':'primary';
 $('filmFrageKosten94').textContent=aus?'„Anlegen und ausarbeiten“: Claude gestaltet jede Szene. Dafür mindestens '+p.anfragen+', höchstens '+p.hoechstens+' weitere Anfragen'+(p.kosten?', geschätzt etwa '+usd(p.kosten.von)+' bis '+usd(p.kosten.bis)+' US-Dollar mit '+kiStand82.modell+' (Schätzung, nicht gemessen)':'')+'. „Nur anlegen“ kostet nichts mehr: Die Szenen entstehen leer mit Dauer und Drehbuch.':'„Film und Szenen anlegen“ kostet nichts mehr: Die Szenen entstehen leer mit Dauer und Drehbuch. Ausarbeiten lässt sie sich in der Stufe „Regisseur“ oder je Szene mit „Regie übernehmen“.';
 $('filmFrageAn94').textContent=aus?'Nur anlegen':'Film und Szenen anlegen';
 return new Promise(ok=>{
  const zu=w=>{d.onclose=null;if(d.open)d.close();ok(w)};
  $('filmFrageAus94').onclick=()=>zu('aus');$('filmFrageAn94').onclick=()=>zu('an');$('filmFrageLassen94').onclick=()=>zu(null);d.onclose=()=>ok(null);
  d.showModal()
 })
}
/** Speichert die Szenen eines geplanten Films in „Meine Szenen“ und legt die Filmdatei an. Die offene Szene bleibt unberührt. */
async function lege94(plan,szenen,zusatz=''){
 const teile=[];
 for(const [i,x] of szenen.entries()){
  inspect56({scene:x.szene,seq:x.wseq,fonts:customFonts,images:assets.slice(4)});
  teile.push(await sichere92(x.szene,x.wseq,(plan.titel+' · '+(i+1)+' '+plan.szenen[i].name).slice(0,80)))
 }
 const id=crypto.randomUUID(),f=F94.neu(id,(plan.titel+zusatz).slice(0,F94.GRENZEN.name));
 teile.forEach((t,i)=>F94.hinzu(f,{szene:t.id,name:t.name,dauer:t.duration,uebergang:plan.szenen[i].uebergang,blende:plan.szenen[i].blende}));
 return api94('film/'+id,'PUT',f)
}
async function neuesProjekt94(){
 if(kiLauf82||vor82||!kiStand82?.bereit)return;
 const auftrag=$('kiText82').value.trim(),stufe=stufe91;
 if(!auftrag){note('Zuerst beschreiben, was der Film zeigen soll');$('kiText82').focus();return}
 const marke=kiMarke82;let lauf=kiLauf82=new AbortController(),fehler='',d=null;
 if(kiVor82){kiVor82=null;eintrag82('notiz','Vorschlag verworfen')}
 eintrag82('du','Neues Projekt erstellen · '+auftrag+(stufe==='assistent'?' · nur beraten':''));$('kiText82').value='';warte82(true,'Claude plant den Film ·');control82();
 try{
  let r;
  try{r=await fetch('/ki/film',{method:'POST',headers:kiKopf82,body:JSON.stringify({stufe,anweisung:auftrag,bilder:assets.map(a=>a.name)}),signal:lauf.signal})}
  catch(e){if(e.name==='AbortError')fehler='Anfrage abgebrochen.';else throw Error('Studio-Server nicht erreichbar. Läuft Start.cmd noch?')}
  if(r){
   const j=await r.json().catch(()=>null);
   if(r.status===404)throw Error('Studio-Server neu starten (Etappe 9.4).');
   if(!r.ok)throw Error(j?.error||'KI-Anfrage fehlgeschlagen.');
   if(!j||typeof j.text!=='string'||typeof j.titel!=='string'||!Array.isArray(j.szenen))throw Error('Unerwartete Antwort des Studio-Servers.');
   d=j
  }
 }catch(e){fehler=e.message}
 finally{if(kiLauf82===lauf)kiLauf82=null;warte82(false)}
 if(marke!==kiMarke82){control82();return}
 if(d)zaehle82(d.modell,d.tokens);
 const ende=()=>{speichern82();control82()};
 if(fehler){eintrag82(fehler==='Anfrage abgebrochen.'?'notiz':'fehler',fehler);return ende()}
 if(d.stopp==='max_tokens'){eintrag82('fehler','Die Antwort wurde abgeschnitten und nicht verwendet. Bitte den Auftrag kürzen.',d.tokens);return ende()}
 if(d.stopp==='refusal'){eintrag82('fehler','Claude hat diese Anfrage abgelehnt. Bitte anders formulieren.',d.tokens);return ende()}
 // Auch die Oberfläche prüft den Plan mit denselben Regeln wie der Server, bevor etwas daraus entsteht.
 let plan;
 try{const p=K82.leseFilm(JSON.stringify({antwort:d.text,titel:d.titel,szenen:stufe==='assistent'?[]:d.szenen}));plan={titel:p.titel,szenen:p.szenen}}
 catch(e){eintrag82('fehler','Plan abgelehnt, es wurde nichts angelegt: '+e.message,d.tokens);return ende()}
 eintrag82('ki',d.text||(plan.szenen.length?'Hier ist mein Plan für den Film.':'Keine Antwort.'),d.tokens);
 if(stufe==='assistent'){if(d.szenen.length)eintrag82('notiz','Stufe Assistent: Der mitgelieferte Plan wurde nicht verwendet, es wurde nichts angelegt');return ende()}
 if(!plan.szenen.length)return ende();
 let geruest;
 try{geruest=plan.szenen.map(s=>({szene:K82.filmSzene(s),wseq:0}))}
 catch(e){eintrag82('fehler','Plan abgelehnt, es wurde nichts angelegt: '+e.message);return ende()}
 eintrag82('notiz','Plan «'+plan.titel+'»: '+plan.szenen.map((s,i)=>(i+1)+' «'+s.name+'» '+s.dauer+' s').join(', '));ende();
 const wahl=await frage94(plan,stufe);
 if(marke!==kiMarke82||kiLauf82||vor82){control82();return}
 if(!wahl){eintrag82('notiz','Plan verworfen, es wurde nichts angelegt');return ende()}
 let film=null,abbruch=false,anfragen=0;fehler='';
 const fertig=geruest.map(x=>({...x}));
 if(wahl==='aus'){
  const G=K82.FILM_GRENZEN,P=K82.filmPlan(plan.szenen.length,kiStand82.modell),z={anfragen:0,wieder:0},n=plan.szenen.length;
  lauf=kiLauf82=new AbortController();control82();
  let i=0,o=null;
  try{
   for(;i<n;i++){
    const W=K82.filmSzene(plan.szenen[i]);delete W.regie;
    const nr=i+1;
    o={W,wseq:0,auftrag:K82.filmAuftrag(auftrag,plan.titel,plan.szenen,i),lauf,hoechstens:P.hoechstens,gesamt:5,z,fertig:0,abschnitte:G.abschnitte,wiederholungen:G.wiederholungen,kopf:(s,g)=>'Film · Szene '+nr+' von '+n+' · Schritt '+s+' von '+g+' · ',vor:'Szene '+nr+' «'+plan.szenen[i].name+'» · ',schluss:'Szene prüfen'};
    await ablauf92(o);fertig[i]={szene:o.W,wseq:o.wseq};o=null
   }
  }catch(e){
   if(e.name==='AbortError')abbruch=true;else fehler=e.message||String(e);
   // Nach einem Halt bleibt das Erreichte: fertige Szenen ausgearbeitet, die angefangene mit ihrem Stand, die übrigen als Gerüst.
   if(!abbruch&&o&&o.fertig>0){try{inspect56({scene:o.W,seq:o.wseq,fonts:customFonts,images:assets.slice(4)});fertig[i]={szene:o.W,wseq:o.wseq}}catch(x){console.error('Film',x)}}
  }finally{if(kiLauf82===lauf)kiLauf82=null;warte82(false)}
  anfragen=z.anfragen;
  if(marke!==kiMarke82){control82();return}
 }
 if(abbruch){eintrag82('notiz','Auftrag abgebrochen nach '+anfragen+(anfragen===1?' Anfrage':' Anfragen')+'. Es wurde nichts angelegt, die offene Szene ist unverändert.');return ende()}
 try{film=await lege94(plan,fertig,fehler?' (unvollständig)':'')}
 catch(e){eintrag82('fehler','Film und Szenen konnten nicht angelegt werden: '+e.message);return ende()}
 projekt94=film.id;
 if(fehler)eintrag82('fehler','Auftrag angehalten: '+fehler+' Die offene Szene ist unverändert. Das bisher Erreichte liegt als Film «'+film.name+'» vor, nicht ausgearbeitete Szenen sind leer mit Dauer und Drehbuch.');
 else eintrag82('notiz','Film «'+film.name+'» angelegt: '+film.teile.length+' Szenen in „Meine Szenen“, zusammen '+F94.dauerText(F94.dauer(film))+(wahl==='aus'?' · '+anfragen+' Anfragen · von Claude ausgearbeitet':' · Szenen leer mit Dauer und Drehbuch')+'. Die offene Szene ist unverändert. Mit „Film öffnen“ prüfen, ordnen und erstellen.');
 note('Film «'+film.name+'» liegt unter „Film“');ende()
}
$('regProjekt94').onclick=()=>neuesProjekt94();$('regFilm94').onclick=()=>oeffne94(projekt94);
/** Fragt bei einer nicht leeren Szene, ob ergänzt oder ersetzt wird. Ergebnis: 'ergaenzen', 'ersetzen' oder null. */
function frage83(){
 const d=$('kiFrage83');
 return new Promise(ok=>{
  const zu=w=>{d.onclose=null;if(d.open)d.close();ok(w)};
  $('kiDazu83').onclick=()=>zu('ergaenzen');$('kiErsetzen83').onclick=()=>zu('ersetzen');$('kiLassen83').onclick=()=>zu(null);d.onclose=()=>ok(null);
  d.showModal()
 })
}
$('kiSzene83').onclick=async()=>{
 if(kiLauf82||vor82)return;
 if(!$('kiText82').value.trim()){note('Zuerst beschreiben, was die Szene zeigen soll');$('kiText82').focus();return}
 const modus=S.items.length&&stufe91!=='assistent'?await frage83():'ergaenzen'; // Stufe Assistent berät nur, die Frage nach Ergänzen oder Ersetzen entfällt
 if(modus)frage82('erstellen',modus)
};
$('kiText82').onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();frage82('frei')}};
$('kiStopp82').onclick=()=>kiLauf82?.abort();
$('kiSchau82').onclick=()=>schau82(!vor82);$('kiOk82').onclick=ok82;$('kiNein82').onclick=nein82;
$('kiLeeren82').onclick=()=>{if(!kiListe82.length||!confirm('Gesprächsverlauf dieser Szene löschen?'))return;kiListe82=[];zeigVerlauf82();speichern82()};
$('kiTest82').onclick=async()=>{
 if(kiLauf82)return;const lauf=kiLauf82=new AbortController(),s=$('kiStatus82');s.style.color='';s.textContent='Verbindung wird getestet …';control82();
 try{
  const r=await fetch('/ki/text',{method:'POST',headers:kiKopf82,body:JSON.stringify({prompt:'Antworte nur mit dem Wort: bereit',maxTokens:64}),signal:lauf.signal}),j=await r.json().catch(()=>null);
  if(!r.ok)throw Error(j?.error||'Test fehlgeschlagen.');
  zaehle82(j.modell,j.tokens);s.textContent='Verbindung steht · '+j.modell
 }catch(e){s.style.color='#ff897d';s.textContent=e.name==='TypeError'?'Studio-Server nicht erreichbar · Start.cmd ausführen':e.message}
 finally{if(kiLauf82===lauf)kiLauf82=null;control82()}
};

start().finally(()=>document.querySelector("header").inert=false).then(()=>$('mp54').disabled=false).finally(()=>document.querySelector("main").inert=false).catch(e=>note('Beispiel konnte nicht geladen werden. '+e.message));
