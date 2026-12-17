// Kodini Animation Studio · Studio · Renderaufträge
// Etappe 13.4 · Alle Renderaufträge an einer Stelle: MP4-Export aus Szeneneditor und Visualizer, Schnitt, Film,
// Vorlagen-Animation und Blender. Die Liste kommt vom Server (auftraege134.cjs); die Bereiche rechnen wie bisher,
// hier wird nur angezeigt und auf Wunsch abgebrochen. Der Knopf «Aufträge» zeigt, wie viele laufen oder warten.
{
 const knopf=$('auftraege134btn');
 const ZUSTAND={wartet:'wartet',laeuft:'läuft',fertig:'fertig',fehler:'fehlgeschlagen',abgebrochen:'abgebrochen',unterbrochen:'unterbrochen'};
 const uhr=ms=>new Date(ms).toLocaleString('de-CH',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 const dauer=s=>s<60?Math.max(1,Math.round(s))+' s':Math.floor(s/60)+' min '+String(Math.round(s%60)).padStart(2,'0')+' s';
 const hole=async(pfad='',rumpf)=>{
  const r=await fetch('/auftraege134'+pfad,rumpf?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(rumpf)}:undefined);
  if(!r.ok)throw Error();return r.json()
 };
 function zeigeZahl(j){
  const n=j.laufend+j.wartend;
  knopf.textContent=n?'Aufträge ('+n+')':'Aufträge';knopf.classList.toggle('lauf134',j.laufend>0);
  knopf.title=n?(j.laufend===1?'1 Auftrag läuft':j.laufend+' Aufträge laufen')+(j.wartend?', '+j.wartend+(j.wartend===1?' wartet':' warten'):''):'Alle Renderaufträge des Studios anzeigen';
 }
 async function zahl(){if(document.hidden)return;try{zeigeZahl(await hole())}catch{}}
 // Die Zeilen bleiben beim Auffrischen bestehen (gleiche Knöpfe), damit ein Klick nicht ins Leere geht.
 let offen=null;// {inhalt,info,leiste,zeilen:Map,takt,folge}
 function zeile(a,arten){
  const k=el('div'),kopf=el('div',null,'kopf134'),art=el('b'),stand=el('span',null,'muted'),titel=el('div'),balken=el('div',null,'balken134'),was=el('small',null,'muted'),fehler=el('small'),meld=el('small',null,'muted'),knoepfe=el('div',null,'knoepfe134');
  balken.append(el('i'));kopf.append(art,stand);k.append(kopf,titel,balken,was,fehler,meld,knoepfe);
  const stop=action('Abbrechen',async()=>{
   if(!confirm('Diesen Auftrag abbrechen?'))return;
   stop.disabled=true;
   try{const j=await hole('/abbrechen',{id:k.dataset.id});meld.textContent=j.abgebrochen?'':'Der Auftrag liess sich nicht mehr abbrechen.';male(j)}catch{meld.textContent='Abbrechen nicht möglich. Läuft der lokale Server?'}
   stop.disabled=false
  });
  const zeig=action('Im Studio zeigen',async()=>{
   const file=k.dataset.datei;
   try{
    const r=await fetch('/videos');if(!r.ok||!(await r.json()).includes(file)){meld.textContent='Das Video liegt nicht mehr im Ordner Videos.';return}
    const p=catalog.find(x=>x.file===file)||register({id:'file:'+file,marks:[],hidden:false});
    drawer.close();drawCards();show(p);loadMeta(p)
   }catch{meld.textContent='Das Video liess sich nicht öffnen.'}
  });
  knoepfe.append(stop,zeig);
  return {k,art,stand,titel,balken,was,fehler,stop,zeig,knoepfe}
 }
 function fuelle(z,a,arten,jetzt){
  z.k.className='a134 '+a.zustand;z.k.dataset.id=a.id;z.k.dataset.datei=a.datei;
  z.art.textContent=arten[a.art]||a.art;
  const zeit=a.ende?uhr(a.ende)+' · Dauer '+dauer((a.ende-a.beginn)/1000):a.zustand==='laeuft'&&a.beginn?'seit '+dauer((jetzt-a.beginn)/1000):a.beginn?uhr(a.beginn):'';
  z.stand.textContent=' · '+ZUSTAND[a.zustand]+(a.zustand==='laeuft'&&a.anteil!=null?' · '+Math.floor(a.anteil*100)+' %':'')+(zeit?' · '+zeit:'');
  z.titel.textContent=a.titel;
  z.balken.hidden=a.zustand!=='laeuft';z.balken.classList.toggle('offen',a.anteil==null);z.balken.firstChild.style.width=a.anteil==null?'':Math.round(a.anteil*100)+'%';
  const ort=a.datei?(a.ordner==='Videos'?'Videothek: ':a.ordner+': ')+a.datei:'';
  z.was.textContent=[a.text,a.zustand==='fertig'?ort:''].filter(Boolean).join(' · ');
  z.was.hidden=!z.was.textContent;
  z.fehler.textContent=a.fehler;z.fehler.hidden=!a.fehler;z.fehler.style.color='#ff897d';
  z.stop.hidden=!a.abbrechbar;z.zeig.hidden=!(a.zustand==='fertig'&&a.datei&&a.ordner==='Videos');
  z.knoepfe.hidden=z.stop.hidden&&z.zeig.hidden
 }
 function male(j){
  zeigeZahl(j);
  if(!offen||!offen.inhalt.isConnected)return;
  const {inhalt,info,zeilen}=offen,l=j.auftraege;
  info.textContent=!l.length?'':(j.laufend?(j.laufend===1?'1 Auftrag läuft':j.laufend+' Aufträge laufen'):'Kein Auftrag läuft')+(j.wartend?', '+j.wartend+(j.wartend===1?' wartet':' warten'):'')+(j.laufend>1?'. Gleichzeitiges Rechnen verlangsamt jeden einzelnen.':'.');
  offen.leer.hidden=l.length>0;offen.raeum.hidden=!l.some(a=>!a.id.includes(':')&&a.zustand!=='laeuft'&&a.zustand!=='wartet');
  for(const [id,z] of zeilen)if(!l.some(a=>a.id===id)){z.k.remove();zeilen.delete(id)}
  for(const a of l){if(!zeilen.has(a.id))zeilen.set(a.id,zeile(a,j.arten));fuelle(zeilen.get(a.id),a,j.arten,j.jetzt)}
  const folge=l.map(a=>a.id).join('|');
  if(folge!==offen.folge){offen.folge=folge;for(const a of l)inhalt.append(zeilen.get(a.id).k)}
 }
 async function zeige(){
  if(offen)clearInterval(offen.takt);
  const box=dialog('Renderaufträge'),info=el('p','Aufträge werden geladen …','muted'),leiste=el('div',null,'row leiste130'),inhalt=el('div');
  const leer=el('p','Noch kein Renderauftrag seit dem Start des Servers. Hier erscheinen der MP4-Export aus Szeneneditor und Visualizer, der Schnitt, Filme, Animationen aus Vorlagen und Blender-Aufträge.','muted');
  const hinweis=el('p','Die Liste zeigt, was seit dem Start des Servers gerechnet wurde. Blender-Aufträge bleiben auch nach einem Neustart erhalten und werden auf der Blender-Seite verwaltet.','muted');
  info.style.margin='0 0 8px';leer.hidden=true;
  const raeum=action('Beendete ausblenden',async()=>{try{male(await hole('/aufraeumen',{}))}catch{info.textContent='Das liess sich nicht ausführen. Läuft der lokale Server?'}});
  raeum.hidden=true;leiste.append(raeum);
  box.append(info,leiste,leer,inhalt,hinweis);
  const mich=offen={inhalt,info,leer,raeum,zeilen:new Map(),folge:'',takt:0};
  const frisch=async()=>{
   if(offen!==mich)return;
   if(!drawer.open||!inhalt.isConnected){clearInterval(mich.takt);offen=null;return}
   try{male(await hole())}catch{info.textContent='Die Aufträge liessen sich nicht laden. Läuft der lokale Server?'}
  };
  mich.takt=setInterval(frisch,1500);await frisch()
 }
 knopf.onclick=zeige;zahl();setInterval(zahl,5000);addEventListener('focus',zahl);
}
