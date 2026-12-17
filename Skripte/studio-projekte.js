// Kodini Animation Studio · Studio · Übersicht aller Projekte
// Etappe 13.5 · Videoprojekte, Szenen und Filme in einer Liste. Grundlage ist die gemeinsame Datenstruktur aus
// projekt135.js: Der Server liefert Videoprojekte und Filme schon in dieser Form (/projekte135); die Szenen liegen
// im Browser (Speicher des Szeneneditors) und werden hier mit demselben Modul umgewandelt. Es wird nur gelesen.
{
 const P=window.Projekt135;
 const datum=ms=>ms?new Date(ms).toLocaleString('de-CH',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';
 const laenge=s=>s<60?(Math.round(s*10)/10).toString().replace('.',',')+' s':Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0')+' min';
 const MITGELIEFERT=['Kodini Logo','Lichtwellen','Sternenstaub','Orbit'];// die vier Bilder, die jede Szene mitbringt (Nummern 0 bis 3)
 // Szenen aus dem Speicher des Szeneneditors lesen. Die Datenbank wird nie angelegt oder verändert:
 // Gibt es sie noch nicht, bricht der Versuch ab, bevor etwas entsteht.
 function szenen(){
  return new Promise(fertig=>{
   let req;try{req=indexedDB.open('KodiniSzene51')}catch{return fertig({projekte:[],uebersprungen:0,gesperrt:true})}
   req.onupgradeneeded=()=>req.transaction.abort();// es gab noch keine Szenen: nichts anlegen
   req.onerror=req.onblocked=()=>fertig({projekte:[],uebersprungen:0});
   req.onsuccess=()=>{
    const d=req.result,aus={projekte:[],uebersprungen:0};
    if(!d.objectStoreNames.contains('editor')){d.close();return fertig(aus)}
    const tx=d.transaction('editor','readonly'),tab=tx.objectStore('editor');
    tx.oncomplete=tx.onabort=tx.onerror=()=>{d.close();fertig(aus)};
    const kat=tab.get('catalog55');
    kat.onsuccess=()=>{
     for(const e of kat.result?.items||[]){
      const r=tab.get(e.id);
      r.onsuccess=()=>{
       try{aus.projekte.push(P.uebersicht(P.ausSzene({id:e.id,name:e.name,scene:r.result.scene,seq:r.result.seq,geaendert:e.updated,bilder:[...MITGELIEFERT,...(r.result.images||[]).map(x=>x[1])]})))}
       catch{aus.uebersprungen++}
      }
     }
    }
   }
  })
 }
 function zeile(p,videos){
  const k=el('div',null,'p135'),kopf=el('div'),knoepfe=el('div',null,'knoepfe134');
  kopf.append(el('b',p.name),el('span',' · '+laenge(p.dauer),'muted'));
  const teile=[P.spurenText(p.spuren),p.marken?(p.marken===1?'1 Marke':p.marken+' Marken'):'',p.geaendert?'geändert '+datum(p.geaendert):''].filter(Boolean);
  k.append(kopf,el('small',teile.join(' · '),'muted'));
  const zeigVideo=(file,text)=>action(text,()=>{const x=catalog.find(c=>c.file===file)||register({id:'file:'+file,marks:[],hidden:false});drawer.close();drawCards();show(x);loadMeta(x)});
  if(p.art==='video'){
   const x=catalog.find(c=>c.id===p.id);
   if(x&&x.hidden)k.append(el('small','Aus der Videothek entfernt. Wiederherstellen unter «Entfernte Projekte».','muted'));
   else if(x)knoepfe.append(action('Öffnen',()=>{drawer.close();show(x)}))
  }
  if(p.art==='szene')knoepfe.append(action('Szeneneditor öffnen',()=>{drawer.close();$('scene51').click()}));
  if(p.art==='film'){
   if(p.ausgabe&&videos.includes(p.ausgabe.datei)){k.append(el('small','Fertiges Video: '+p.ausgabe.datei,'muted'));knoepfe.append(zeigVideo(p.ausgabe.datei,'Fertiges Video zeigen'))}
   else k.append(el('small',p.ausgabe?'Das fertige Video liegt nicht mehr im Ordner Videos.':'Noch nicht als Video erstellt.','muted'));
   knoepfe.append(action('Szeneneditor öffnen',()=>{drawer.close();$('scene51').click()}))
  }
  if(knoepfe.childElementCount)k.append(knoepfe);
  return k
 }
 async function zeige(){
  const box=dialog('Alle Projekte'),info=el('p','Projekte werden gelesen …','muted'),inhalt=el('div');
  info.style.margin='0 0 8px';box.append(info,inhalt);
  try{
   const [r,v,s]=await Promise.all([fetch('/projekte135'),fetch('/videos'),szenen()]);
   if(!r.ok||!v.ok)throw Error();
   const j=await r.json(),videos=await v.json(),alle=[...j.projekte,...s.projekte];
   if(!inhalt.isConnected)return;
   for(const [art,titel,leer] of [['video','Videoprojekte','Noch kein Video in der Videothek.'],['szene','Szenen','Noch keine gespeicherte Szene. Szenen entstehen im Szeneneditor mit «Szene sichern».'],['film','Filme','Noch kein Film. Filme entstehen im Szeneneditor unter «Film».']]){
    const l=alle.filter(p=>p.art===art).sort((a,b)=>b.geaendert-a.geaendert||a.name.localeCompare(b.name,'de'));
    inhalt.append(el('div',titel+' ('+l.length+')','g135'));
    if(!l.length)inhalt.append(el('p',leer,'muted'));
    for(const p of l)inhalt.append(zeile(p,videos))
   }
   const fehlt=j.uebersprungen+s.uebersprungen;
   info.textContent=alle.length+(alle.length===1?' Projekt':' Projekte')+' in einer gemeinsamen Form (Format '+j.version+').'+(fehlt?' '+fehlt+(fehlt===1?' Projekt liess':' Projekte liessen')+' sich nicht lesen.':'')+(s.gesperrt?' Die Szenen sind in diesem Browser nicht lesbar.':'');
   inhalt.append(el('p','Die Übersicht liest nur. Videoprojekte und Filme liegen in StudioDaten, Szenen im Speicher des Szeneneditors in diesem Browser.','muted'))
  }catch{info.textContent='Die Projekte liessen sich nicht lesen. Läuft der lokale Server?'}
 }
 $('projekte135btn').onclick=zeige
}
