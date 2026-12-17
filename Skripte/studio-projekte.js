// Kodini Animation Studio · Studio · Übersicht aller Projekte
// Etappe 13.5 · Videoprojekte, Szenen und Filme in einer Liste. Grundlage ist die gemeinsame Datenstruktur aus
// projekt135.js: Der Server liefert Videoprojekte und Filme schon in dieser Form (/projekte135); die Szenen liegen
// im Browser (Speicher des Szeneneditors) und werden hier mit demselben Modul umgewandelt.
// Nach Etappe 14.3: Vorschaubilder und «Löschen …» je Projekt. Gelesen wird wie bisher, ohne etwas zu ändern;
// geschrieben wird nur beim bestätigten Löschen.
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
       try{aus.projekte.push({...P.uebersicht(P.ausSzene({id:e.id,name:e.name,scene:r.result.scene,seq:r.result.seq,geaendert:e.updated,bilder:[...MITGELIEFERT,...(r.result.images||[]).map(x=>x[1])]})),vorschau:typeof e.preview==='string'&&e.preview.startsWith('data:image/')?e.preview:''})}
       catch{aus.uebersprungen++}
      }
     }
    }
   }
  })
 }
 // ───────── Vorschaubilder und endgültiges Löschen (nach Etappe 14.3) ─────────
 // Vorschaubild: Videos zeigen das Standbild aus der Analyse, Szenen ihr gespeichertes Vorschaubild, Filme das
 // Standbild ihres fertigen Videos. Fehlt ein Bild, steht dort die Art des Projekts.
 function bild(p,x,videos){
  const leer=()=>el('span',P.ARTEN[p.art]||'','bild135');
  const mit=src=>{const i=el('img',null,'bild135');i.alt='';i.loading='lazy';i.onerror=()=>i.replaceWith(leer());i.src=src;return i};
  if(p.art==='szene')return p.vorschau?mit(p.vorschau):leer();
  const datei=p.art==='video'?x&&x.file:p.ausgabe&&videos.includes(p.ausgabe.datei)?p.ausgabe.datei:null;
  if(x&&x.poster)return mit(x.poster);
  if(!datei)return leer();
  const vor=catalog.find(c=>c.file===datei);
  if(vor&&vor.poster)return mit(vor.poster);
  const platz=leer();
  fetch('/analysis?name='+encodeURIComponent(datei)).then(r=>r.ok?r.json():null).then(j=>{if(j&&j.poster&&platz.isConnected)platz.replaceWith(mit(j.poster))}).catch(()=>{});
  return platz
 }
 // Eine Szene aus dem Speicher des Szeneneditors löschen: Eintrag im Katalog, die Szene selbst und ihre früheren
 // Stände. Alles in einem Schritt: Scheitert ein Teil, bleibt die Szene unverändert. Die Datenbank wird nie angelegt.
 function loescheSzene(id){
  return new Promise((fertig,fehler)=>{
   if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id))return fehler(Error('Diese Szene gibt es nicht.'));
   let req;try{req=indexedDB.open('KodiniSzene51')}catch{return fehler(Error('Der Speicher des Szeneneditors ist in diesem Browser nicht erreichbar.'))}
   req.onupgradeneeded=()=>req.transaction.abort();
   req.onerror=req.onblocked=()=>fehler(Error('Der Speicher des Szeneneditors liess sich nicht öffnen.'));
   req.onsuccess=()=>{
    const d=req.result,hat=n=>d.objectStoreNames.contains(n);
    if(!hat('editor')){d.close();return fehler(Error('Diese Szene gibt es nicht mehr.'))}
    const tx=d.transaction(['editor','versionen62'].filter(hat),'readwrite'),tab=tx.objectStore('editor'),aus={gefunden:false,versionen:0};
    tx.oncomplete=()=>{d.close();fertig(aus)};
    tx.onabort=tx.onerror=()=>{d.close();fehler(Error('Löschen fehlgeschlagen. Die Szene ist unverändert.'))};
    const kat=tab.get('catalog55');
    kat.onsuccess=()=>{
     const c=kat.result;
     if(c&&Array.isArray(c.items)){
      const n=c.items.length;c.items=c.items.filter(e=>e.id!==id);aus.gefunden=c.items.length<n;
      if(c.last===id)c.last=null;
      tab.put(c,'catalog55')
     }
     tab.delete(id);
     if(hat('versionen62')){
      const alt=tx.objectStore('versionen62').index('szene').getAllKeys(id);
      alt.onsuccess=()=>{aus.versionen=alt.result.length;for(const k of alt.result)tx.objectStore('versionen62').delete(k)}
     }
    }
   }
  })
 }
 // Danach nicht mehr verwendete Bilder und Schriften aus der Medienablage entfernen, nach derselben Regel wie der
 // Szeneneditor (gc62). Eine Zugabe: Gelingt sie nicht, räumt der Editor beim nächsten Sichern selbst auf.
 async function raeumeMedien(){
  try{
   if(!window.Versionen62)await new Promise((ok,no)=>{const t=document.createElement('script');t.src='/versionen62.js';t.onload=ok;t.onerror=no;document.head.append(t)});
   const V=window.Versionen62;if(!V||typeof V.referenzen!=='function')return;
   await new Promise(ok=>{
    const req=indexedDB.open('KodiniSzene51');
    req.onupgradeneeded=()=>req.transaction.abort();req.onerror=req.onblocked=()=>ok();
    req.onsuccess=()=>{
     const d=req.result,namen=['versionen62','rettung62','medien62'];
     if(!namen.every(n=>d.objectStoreNames.contains(n))){d.close();return ok()}
     const tx=d.transaction(namen,'readwrite');
     tx.oncomplete=tx.onabort=tx.onerror=()=>{d.close();ok()};
     const v=tx.objectStore('versionen62').getAll(),r=tx.objectStore('rettung62').getAll(),k=tx.objectStore('medien62').getAllKeys();
     k.onsuccess=()=>{const benutzt=V.referenzen([...v.result,...r.result].map(e=>e.data));for(const h of k.result)if(!benutzt.has(h))tx.objectStore('medien62').delete(h)}
    }
   })
  }catch{/* bleibt dem Szeneneditor überlassen */}
 }
 /** Der Szeneneditor dieses Tabs: null = nie geöffnet, sonst ob er ungesicherte Änderungen zeigt («Szene sichern •»). */
 function editorStand(){
  const f=document.getElementById('visual51');
  if(!f||!f.getAttribute('src'))return null;
  try{const k=f.contentDocument&&f.contentDocument.getElementById('store');return {frame:f,ungesichert:!!k&&k.textContent.includes('•')}}catch{return {frame:f,ungesichert:true}}
 }
 async function filmeMit(szene){
  try{
   const r=await fetch('/film94/liste');if(!r.ok)return [];
   const namen=[];
   for(const f of await r.json()){
    const e=await fetch('/film94/film/'+encodeURIComponent(f.id));if(!e.ok)continue;
    const film=await e.json();if(Array.isArray(film.teile)&&film.teile.some(t=>t&&t.szene===szene))namen.push(film.name)
   }
   return namen
  }catch{return []}
 }
 function frageSzeneLoeschen(p){
  const box=dialog('Szene endgültig löschen?'),ed=editorStand(),zurueck=action('Abbrechen',zeige);
  if(ed&&ed.ungesichert){
   box.append(el('p',p.name),el('p','Im Szeneneditor dieses Tabs gibt es ungesicherte Änderungen. Bitte dort zuerst «Szene sichern» wählen oder die Änderungen verwerfen, dann hier erneut löschen.','muted'),zurueck);
   return
  }
  const hinweis=el('p','','muted');
  filmeMit(p.id).then(n=>{if(n.length&&hinweis.isConnected)hinweis.textContent='Diese Szene kommt in '+(n.length===1?'dem Film «'+n[0]+'»':n.length+' Filmen ('+n.map(x=>'«'+x+'»').join(', ')+')')+' vor. Dort fehlt sie danach als Quelle; schon erstellte Videos bleiben.'});
  const ja=action('Endgültig löschen',async()=>{
   ja.disabled=true;
   try{
    const r=await loescheSzene(p.id);
    await raeumeMedien();
    if(ed)try{ed.frame.contentWindow.location.reload()}catch{/* der Editor lädt beim nächsten Öffnen neu */}
    await zeige('Szene «'+p.name+'» gelöscht'+(r.versionen?' ('+r.versionen+(r.versionen===1?' früherer Stand':' frühere Stände')+')':'')+'.')
   }catch(e){ja.disabled=false;box.append(el('p',e.message||'Löschen fehlgeschlagen.'))}
  },'primary');
  box.append(el('p',p.name+' · '+laenge(p.dauer)),
   el('p','Gelöscht werden die gespeicherte Szene, ihre früheren Stände («Versionen») und Bilder, die keine andere Szene mehr verwendet. Exportierte .kodini-Dateien und fertige Videos bleiben.','muted'),
   el('p','Die Szene liegt nur im Speicher dieses Browsers. Sie lässt sich danach nicht zurückholen.','muted'),hinweis,ja,zurueck)
 }
 function frageFilmLoeschen(p){
  const box=dialog('Film endgültig löschen?');
  const ja=action('Endgültig löschen',async()=>{
   ja.disabled=true;
   try{
    const r=await fetch('/film94/film/'+encodeURIComponent(p.id),{method:'DELETE'});
    let j={};try{j=await r.json()}catch{}
    if(!r.ok)throw Error(j.error||'Löschen fehlgeschlagen. Läuft der lokale Server?');
    await zeige('Film «'+p.name+'» gelöscht.')
   }catch(e){ja.disabled=false;box.append(el('p',e.message))}
  },'primary');
  box.append(el('p',p.name+' · '+laenge(p.dauer)),
   el('p','Gelöscht wird die Zusammenstellung des Films (StudioDaten\\Filme). Seine Szenen bleiben, und das fertige Video bleibt als eigenes Videoprojekt in der Videothek; es lässt sich dort getrennt löschen.','muted'),
   el('p','Das lässt sich nicht rückgängig machen.','muted'),ja,action('Abbrechen',zeige))
 }
 function zeile(p,videos){
  const k=el('div',null,'p135'),i=el('div',null,'inhalt135'),kopf=el('div'),knoepfe=el('div',null,'knoepfe134');
  kopf.append(el('b',p.name),el('span',' · '+laenge(p.dauer),'muted'));
  const teile=[P.spurenText(p.spuren),p.marken?(p.marken===1?'1 Marke':p.marken+' Marken'):'',p.geaendert?'geändert '+datum(p.geaendert):''].filter(Boolean);
  i.append(kopf,el('small',teile.join(' · '),'muted'));
  const zeigVideo=(file,text)=>action(text,()=>{const x=catalog.find(c=>c.file===file)||register({id:'file:'+file,marks:[],hidden:false});drawer.close();drawCards();show(x);loadMeta(x)});
  const loeschen=fn=>{const b=action('Löschen …',fn);b.title='Dieses Projekt endgültig vom Rechner löschen (mit Rückfrage)';return b};
  const x=p.art==='video'?catalog.find(c=>c.id===p.id):null;
  if(p.art==='video'){
   if(x&&x.hidden)i.append(el('small','Aus der Videothek entfernt. Wiederherstellen unter «Entfernte Projekte».','muted'));
   else if(x)knoepfe.append(action('Öffnen',()=>{drawer.close();show(x)}));
   // Importierte und gerenderte Videos lassen sich löschen; die beiden Beispielvideos gehören zum Studio.
   if(x&&x.file)knoepfe.append(loeschen(()=>frageVideoLoeschen(x)));
   else if(x)i.append(el('small','Beispielvideo des Studios: lässt sich nur aus der Liste entfernen.','muted'))
  }
  if(p.art==='szene')knoepfe.append(action('Szeneneditor öffnen',()=>{drawer.close();$('scene51').click()}),loeschen(()=>frageSzeneLoeschen(p)));
  if(p.art==='film'){
   if(p.ausgabe&&videos.includes(p.ausgabe.datei)){i.append(el('small','Fertiges Video: '+p.ausgabe.datei,'muted'));knoepfe.append(zeigVideo(p.ausgabe.datei,'Fertiges Video zeigen'))}
   else i.append(el('small',p.ausgabe?'Das fertige Video liegt nicht mehr im Ordner Videos.':'Noch nicht als Video erstellt.','muted'));
   knoepfe.append(action('Szeneneditor öffnen',()=>{drawer.close();$('scene51').click()}),loeschen(()=>frageFilmLoeschen(p)))
  }
  if(knoepfe.childElementCount)i.append(knoepfe);
  k.append(bild(p,x,videos),i);
  return k
 }
 /** @param {string} [meldung] Zeile über der Liste, zum Beispiel nach dem Löschen */
 async function zeige(meldung){
  const box=dialog('Alle Projekte'),info=el('p','Projekte werden gelesen …','muted'),inhalt=el('div');
  if(typeof meldung==='string'&&meldung)box.append(el('p',meldung));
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
   inhalt.append(el('p','Videoprojekte und Filme liegen in StudioDaten, Szenen im Speicher des Szeneneditors in diesem Browser. «Löschen …» entfernt ein Projekt endgültig vom Rechner und fragt vorher nach.','muted'))
  }catch{info.textContent='Die Projekte liessen sich nicht lesen. Läuft der lokale Server?'}
 }
 $('projekte135btn').onclick=()=>zeige()
}
