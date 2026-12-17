// Kodini Animation Studio · Szeneneditor · Film aus mehreren Szenen (Etappe 9.4)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
/* ── Etappe 9.4 · Film: mehrere Szenen zu einem MP4 verbinden. Lokale Funktion ohne Internet und ohne KI ──
   Der Film ist eine Datei im Studio-Server (StudioDaten/Filme). Das Verbinden rechnet der Server mit FFmpeg.
   Die Oberfläche stellt zusammen und exportiert Szenen, deren MP4 fehlt oder veraltet ist. */
const dlg94=$('film94');
let film94=null,filme94=[],katalog94=[],videos94=[],lauf94=null;
async function api94(pfad,method='GET',body){
 let r;
 try{r=await fetch('/film94/'+pfad,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined})}
 catch{throw Error('Studio-Server nicht erreichbar. Läuft Start.cmd noch?')}
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Studio-Server neu starten (Etappe 9.4).');
 const j=await r.json();if(!r.ok)throw Error(j.error||'Film: Anfrage fehlgeschlagen.');return j
}
const sag94=text=>{$('filmMsg94').textContent=text};
/** Lädt Filme, „Meine Szenen“ und die Liste der Videos neu und zeigt den Film mit der Kennung id (sonst den zuletzt geänderten). */
async function lade94(id=film94?.id){
 filme94=await api94('liste');
 katalog94=(await read55('catalog55').catch(()=>null))?.items||[];
 videos94=await fetch('/videos').then(r=>r.json()).catch(()=>[]);
 const ziel=filme94.find(f=>f.id===id)||filme94[0];
 film94=ziel?await api94('film/'+ziel.id):null;
 zeig94()
}
/** Führt eine Änderung am Film aus und speichert sie sofort als Datei. Geprüft wird vorher an einer Kopie. */
async function tu94(fn){
 if(lauf94||!film94)return;
 try{const k=structuredClone(film94);await fn(k);film94=await api94('film/'+k.id,'PUT',k);sag94('')}
 catch(e){sag94(e.message)}
 zeig94()
}
function zeig94(){
 const el=(tag,props,...kinder)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kinder);return n};
 const zu=!!lauf94,w=$('filmWahl94');
 w.replaceChildren(...filme94.map(f=>el('option',{value:f.id,textContent:f.name})));
 if(film94){if(!filme94.some(f=>f.id===film94.id))w.prepend(el('option',{value:film94.id,textContent:film94.name}));w.value=film94.id;w.selectedOptions[0].textContent=film94.name}
 else w.append(el('option',{textContent:'Noch kein Film'}));
 w.disabled=zu||!film94;$('filmNeu94').disabled=zu;
 for(const id of ['filmName94','filmWeg94','filmPlus94','filmVideoPlus94','filmSzene94','filmVideo94','filmFps94'])$(id).disabled=zu||!film94;
 $('filmDa94').hidden=!film94;$('filmLeer94').hidden=!!film94;
 $('filmStopp94').hidden=!zu;$('filmZu94').disabled=zu;$('filmBar94').hidden=!zu;
 if(!film94){$('filmBau94').disabled=true;$('filmFertig94').hidden=true;return}
 const fps=+$('filmFps94').value,l=film94.teile,stand=l.map(t=>F94.zustand(t,katalog94,videos94)),b=F94.blenden(film94),start=F94.zeiten(film94);
 $('filmTeile94').replaceChildren(...l.map((t,i)=>{
  const k=katalog94.find(x=>x.id===t.szene),letzter=i===l.length-1;
  const text={bereit:t.szene&&k?'MP4 bereit':t.szene?'MP4 bereit · Szene gelöscht':'Video',export:t.video?'Szene geändert · wird neu exportiert':'wird beim Erstellen exportiert',fehlt:t.szene?'Szene und MP4 fehlen':'Video fehlt'}[stand[i]];
  const bild=k?.preview?el('img',{src:k.preview,alt:'',width:96,height:54}):el('span',{className:'ohne94',textContent:t.szene?'Szene':'Video'});
  const kopf=el('div',{},el('b',{textContent:(i+1)+' · '+t.name}),el('small',{className:stand[i]==='fehlt'?'fehlt94':'',textContent:' '+F94.dauerText(t.dauer)+' · ab '+F94.dauerText(start[i])+' · '+text}));
  const knopf=(zeichen,titel,fn,aus)=>el('button',{textContent:zeichen,title:titel,ariaLabel:titel+': '+t.name,disabled:zu||aus,onclick:fn});
  const rechts=el('div',{className:'row'},knopf('↑','Früher',()=>tu94(f=>F94.verschieben(f,t.id,-1)),i===0),knopf('↓','Später',()=>tu94(f=>F94.verschieben(f,t.id,1)),letzter),knopf('✕','Aus dem Film nehmen',()=>tu94(f=>F94.entfernen(f,t.id))));
  const li=el('li',{},bild,kopf,rechts);
  if(!letzter){
   const art=el('select',{ariaLabel:'Übergang nach '+t.name,disabled:zu,onchange:e=>tu94(f=>F94.setzen(f,t.id,'uebergang',e.target.value))},...Object.entries(F94.UEBERGAENGE).map(([w,n])=>el('option',{value:w,textContent:n})));
   art.value=t.uebergang;
   const dauer=el('input',{type:'number',min:F94.GRENZEN.blendeMin,max:F94.GRENZEN.blendeMax,step:.1,value:t.blende,ariaLabel:'Dauer des Übergangs nach '+t.name+' in Sekunden',disabled:zu,hidden:t.uebergang==='none',onchange:e=>tu94(f=>F94.setzen(f,t.id,'blende',e.target.value))});
   li.append(el('div',{className:'ueber94'},el('small',{textContent:'Übergang zum nächsten Teil'}),art,dauer,el('small',{textContent:t.uebergang==='none'?'':'s'+(b[i]<t.blende?' · wirksam '+b[i]+' s (höchstens die halbe Länge des kürzeren Teils)':'')})))
  }
  return li}));
 $('filmKeine94').hidden=!!l.length;
 const drin=new Set(l.map(t=>t.szene)),sz=$('filmSzene94'),vi=$('filmVideo94'),gewaehlt=[sz.value,vi.value];
 sz.replaceChildren(...katalog94.map(k=>el('option',{value:k.id,textContent:k.name+' · '+k.duration+' s'+(drin.has(k.id)?' · schon im Film':'')})));
 if(!katalog94.length)sz.append(el('option',{value:'',textContent:'Noch keine Szene gesichert'}));else if(katalog94.some(k=>k.id===gewaehlt[0]))sz.value=gewaehlt[0];
 const frei=videos94.filter(v=>/\.mp4$/i.test(v));
 vi.replaceChildren(...frei.map(v=>el('option',{value:v,textContent:v})));
 if(!frei.length)vi.append(el('option',{value:'',textContent:'Kein MP4 im Ordner Videos'}));else if(frei.includes(gewaehlt[1]))vi.value=gewaehlt[1];
 $('filmPlus94').disabled=zu||!katalog94.length;$('filmVideoPlus94').disabled=zu||!frei.length;
 const offen=stand.filter(x=>x==='export').length,fehlt=stand.filter(x=>x==='fehlt').length,a=film94.ausgabe,aktuell=a&&videos94.includes(a.datei)&&a.abdruck===F94.abdruck(film94,fps)&&!offen;
 $('filmInfo94').textContent=l.length?l.length+(l.length===1?' Teil':' Teile')+' · Film '+F94.dauerText(F94.dauer(film94))+(offen?' · '+offen+(offen===1?' Szene wird':' Szenen werden')+' beim Erstellen exportiert':'')+(fehlt?' · '+fehlt+(fehlt===1?' Teil fehlt':' Teile fehlen'):''):'';
 $('filmBau94').disabled=zu||!l.length||fehlt>0;$('filmBau94').textContent=a&&videos94.includes(a.datei)?'Film neu erstellen':'Film erstellen';
 const da=a&&videos94.includes(a.datei);
 $('filmFertig94').hidden=!da;
 if(da){$('filmStand94').textContent='Fertiger Film: '+a.datei+' · '+F94.dauerText(a.dauer)+(aktuell?' · aktuell':' · die Zusammenstellung hat sich seither geändert');$('filmLink94').href='/videos/'+encodeURIComponent(a.datei);$('filmLink94').download=a.datei;$('filmOeffnen94').hidden=parent===window;$('filmOeffnen94').disabled=zu}
}
/** Länge eines Videos im Ordner Videos in Sekunden. */
function dauer94(datei){
 return new Promise((ok,no)=>{const v=document.createElement('video');v.preload='metadata';v.onloadedmetadata=()=>v.duration>0&&Number.isFinite(v.duration)?ok(Math.round(v.duration*1000)/1000):no(Error('Das Video ist nicht lesbar.'));v.onerror=()=>no(Error('Das Video ist nicht lesbar.'));v.src='/videos/'+encodeURIComponent(datei)})
}
/** Exportiert die offene Szene als MP4 in den Ordner Videos, wie „MP4 exportieren“. Ergebnis: Dateiname. */
async function rendere94(fps,fort){
 const d=length52(),count=d*fps;let token,i80=null;
 await document.fonts.ready;
 if(S.audio){
  for(let n=0;n<50&&!(i80=musik80());n++){if(lauf94.abbruch)throw Error('Abgebrochen.');await new Promise(r=>setTimeout(r,200))}
  if(!i80)throw Error('Die Musik der Szene wird noch geprüft. Bitte gleich noch einmal starten.')
 }
 const ton=i80?.spitzen?T80.exportAngaben(S.audio,d):null;
 try{
  await bereit110();
  token=(await api54('start/'+fps+'/'+d,ton?JSON.stringify(ton):undefined)).token;
  for(let i=0;i<count;i++){
   if(lauf94.abbruch)throw Error('Abgebrochen.');
   draw(true,i/fps);
   if(S.bg.mode==='alpha'){ctx.save();ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#000';ctx.fillRect(0,0,1920,1080);ctx.restore()}
   await api54('frame/'+token+'/'+i,ctx.getImageData(0,0,1920,1080).data);
   fort(i+1,count)
  }
  const file=(await api54('finish/'+token)).file;token=null;return file
 }catch(e){if(token)await api54('stop/'+token).catch(()=>{});throw e}
 finally{draw(false,clock)}
}
/** Erstellt den Film: exportiert zuerst Szenen ohne aktuelles MP4, dann verbindet der Server alle Teile. */
async function baue94(){
 if(lauf94||!film94)return;
 if(kiLauf82||vor82||running54){sag94('Bitte zuerst den laufenden Auftrag oder die Vorschau im Editor beenden.');return}
 const fps=+$('filmFps94').value,bar=$('filmBar94');
 try{await lade94()}catch(e){sag94(e.message);return}
 if(!film94)return;
 const stand=film94.teile.map(t=>F94.zustand(t,katalog94,videos94)),offen=film94.teile.filter((t,i)=>stand[i]==='export');
 if(!film94.teile.length){sag94('Zuerst Szenen oder Videos hinzufügen.');return}
 if(stand.includes('fehlt')){sag94('Mindestens ein Teil fehlt. Bitte entfernen oder die Szene neu hinzufügen.');return}
 if(offen.length&&dirty){sag94('Die offene Szene hat ungesicherte Änderungen. Bitte zuerst „Szene sichern“, dann den Film erstellen.');return}
 const zurueck=current55,id=film94.id;
 lauf94={abbruch:false};bar.max=1;bar.value=0;zeig94();
 try{
  for(const [n,t] of offen.entries()){
   const item=katalog94.find(x=>x.id===t.szene),kopf='Szene '+(n+1)+' von '+offen.length+' wird exportiert · «'+item.name+'»';
   sag94(kopf+' …');
   if(current55?.id!==item.id||current55.rev!==item.rev)await open55(item,await read55(item.id));
   const datei=await rendere94(fps,(i,count)=>{bar.value=(n+i/count)/(offen.length+1);sag94(kopf+' · Bild '+i+' von '+count)});
   const k=structuredClone(film94),x=k.teile.find(y=>y.id===t.id);
   x.video=datei;x.stand=item.rev;x.dauer=length52();film94=await api94('film/'+id,'PUT',k);videos94.push(datei)
  }
  if(zurueck&&current55?.id!==zurueck.id){
   const m=(await read55('catalog55'))?.items.find(x=>x.id===zurueck.id);
   if(m)await open55(m,await read55(m.id))
  }
  if(lauf94.abbruch)throw Error('Abgebrochen.');
  sag94('Der Server verbindet die Teile zu einem MP4 …');
  await api94('bauen/'+id+'/'+fps,'POST');
  for(let gestoppt=false;;){
   await new Promise(r=>setTimeout(r,400));
   if(lauf94.abbruch&&!gestoppt){gestoppt=true;await api94('stopp','POST')}
   const s=await api94('stand');
   bar.value=(offen.length+s.anteil)/(offen.length+1);
   if(s.laeuft){sag94('Der Server verbindet die Teile zu einem MP4 · '+Math.floor(100*s.anteil)+' %');continue}
   if(s.fehler)throw Error(s.fehler);
   sag94('Gespeichert in Videos · '+s.datei);break
  }
 }catch(e){sag94(e.message==='Abgebrochen.'?'Abgebrochen. Bereits exportierte Szenen bleiben erhalten.':e.message)}
 // Erst nach dem Nachladen freigeben, damit die Anzeige nie einen veralteten Stand als bedienbar zeigt.
 finally{const text=$('filmMsg94').textContent;await lade94(id).catch(()=>{});lauf94=null;zeig94();sag94(text)}
}
/** Öffnet den Dialog „Film“, wahlweise mit einem bestimmten Film. */
async function oeffne94(id){
 if(kiLauf82||vor82)return;
 pause52();sag94('');if(!dlg94.open)dlg94.showModal();
 try{await lade94(id)}catch(e){film94=null;filme94=[];zeig94();sag94(e.message)}
}
$('film94btn').onclick=()=>oeffne94();
