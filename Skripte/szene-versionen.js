// Kodini Animation Studio · Szeneneditor · Automatische Sicherung, Versionen, Wiederherstellung (Etappe 6.2)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
// Etappe 6.2 · Automatische Sicherung, Versionen, Wiederherstellung
// Regeln und Zerlegen/Zusammensetzen stehen in versionen62.js (Node-testbar).
const tab62=crypto.randomUUID(),hash62=new Map(),fontHash62=new WeakMap(),stores62=['editor','versionen62','medien62','rettung62'];
let restoring62=false,lockId62=null,timer62=0,first62=0,last62=0,saving62=null,ready62=false,checkpoint62=Date.now(),releaseScene62=null;
const time62=t=>new Date(t).toLocaleString('de-CH',{dateStyle:'medium',timeStyle:'short'});
const clock62=t=>new Date(t).toLocaleTimeString('de-CH',{hour:'2-digit',minute:'2-digit'});
const sid62=()=>current55?.id||'neu';
const quota62=e=>e?.name==='QuotaExceededError'||e?.inner?.name==='QuotaExceededError';
function state62(){return {scene:structuredClone(vor82?vor82.alt:S),seq,fonts:customFonts.slice(),images:assets.slice(4).map(a=>[a.img.src,a.name])}}
function thumb62(){
 const thumb=document.createElement('canvas');thumb.width=384;thumb.height=216;
 try{draw(true,clock);thumb.getContext('2d').drawImage(cv,0,0,384,216)}finally{draw(false,clock)}
 return thumb.toDataURL('image/webp',.85)
}
async function sha62(v){
 if(typeof v==='string'){if(!hash62.has(v))hash62.set(v,await digest56(new TextEncoder().encode(v)));return hash62.get(v)}
 if(!fontHash62.has(v))fontHash62.set(v,await digest56(v));return fontHash62.get(v)
}
async function tx62(fn,mode='readwrite'){
 const database=await db;
 return new Promise((ok,no)=>{
 const tx=database.transaction(stores62.slice(1),mode);let result,reason;
 tx.oncomplete=()=>ok(result);tx.onabort=()=>no(reason||tx.error||Error('Speichern fehlgeschlagen'));
 try{result=fn(tx)}catch(e){reason=e;tx.abort()}
 })
}
const req62=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
function media62(tx,medien){
 const store=tx.objectStore('medien62');
 for(const [h,m] of medien){const r=store.count(h);r.onsuccess=()=>{if(!r.result)store.put(m,h)}}
}
function version62(szene,kind,data,extra={}){
 return {vid:crypto.randomUUID(),szene,time:Date.now(),kind,label:'',pinned:false,preview:'',duration:data.scene.seconds||8,layers:data.scene.items.length,data,...extra}
}
async function assemble62(z){
 if(!V62.pruefeZerlegt(z))throw Error('Version ist beschädigt.');
 const store=(await db).transaction('medien62').objectStore('medien62'),found=new Map();
 for(const h of V62.referenzen([z]))found.set(h,await req62(store.get(h)));
 return V62.zusammensetzen(z,h=>found.get(h))
}
async function list62(szene){
 const store=(await db).transaction('versionen62').objectStore('versionen62');
 return (await req62(store.index('szene').getAll(szene))).sort((a,b)=>b.time-a.time)
}
// Räumt nach der Aufbewahrungsregel auf und entfernt danach nicht mehr verwendete Medien.
async function cleanup62(szene){
 const list=await list62(szene);
 const {loeschen}=V62.aufbewahren(list,Date.now(),new Date().getTimezoneOffset());
 if(loeschen.length)await tx62(tx=>{for(const vid of loeschen)tx.objectStore('versionen62').delete(vid)});
 await gc62()
}
async function gc62(){
 await tx62(tx=>{
 const v=tx.objectStore('versionen62').getAll(),r=tx.objectStore('rettung62').getAll(),k=tx.objectStore('medien62').getAllKeys();
 k.onsuccess=()=>{
 const used=V62.referenzen([...v.result,...r.result].map(x=>x.data));
 for(const h of k.result)if(!used.has(h))tx.objectStore('medien62').delete(h)
 }
 })
}
// Automatische Sicherung: 30 s nach der letzten Änderung, spätestens nach 2 min.
function schedule62(){
 if(!ready62)return;
 const now=Date.now();if(!first62)first62=now;last62=now;
 clearTimeout(timer62);timer62=setTimeout(auto62,V62.autoWarten(last62,first62,now))
}
function status62(text,bad=false){$('auto62').textContent=text;$('auto62').classList.toggle('bad62',bad)}
async function auto62(){
 clearTimeout(timer62);timer62=0;
 if(!dirty||!ready62)return;
 if(saving62)return saving62.then(()=>{if(dirty&&!timer62)schedule62()});
 if(raf||running54||busy55){timer62=setTimeout(auto62,5000);return}
 const changed=last62,run=(async()=>{
 const now=Date.now(),data=state62(),preview=thumb62(),{zerlegt,medien}=await V62.zerlegen(data,sha62);
 const point=now-checkpoint62>=V62.REGELN.zwischenstand,szene=sid62();
 await tx62(tx=>{
 media62(tx,medien);
 tx.objectStore('rettung62').put({tab:tab62,szene,name:current55?.name||'Ungespeichert',time:now,preview,duration:length52(),layers:S.items.length,data:zerlegt});
 if(point)tx.objectStore('versionen62').put(version62(szene,'auto',zerlegt,{preview}))
 });
 if(last62===changed)first62=0;
 status62('Automatisch gesichert '+clock62(now));
 if(point){checkpoint62=now;await cleanup62(szene)}
 })();
 saving62=run;
 try{await run}
 catch(e){status62(quota62(e)?'Browserspeicher voll · Automatische Sicherung fehlgeschlagen':'Automatische Sicherung fehlgeschlagen',true);note(quota62(e)?'Browserspeicher voll. Bitte alte Versionen löschen oder Szenen exportieren.':'Automatische Sicherung fehlgeschlagen: '+e.message)}
 finally{saving62=null;if(dirty&&last62!==changed&&!timer62)schedule62()}
}
async function drop62(){await saving62;clearTimeout(timer62);timer62=0;first62=0;await tx62(tx=>tx.objectStore('rettung62').delete(tab62)).catch(()=>{})}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&dirty)auto62()});
window.addEventListener('pagehide',()=>{if(dirty)auto62()});
// Hinweis, wenn dieselbe Szene in einem zweiten Tab offen ist (Web Locks).
function lock62(id){
 if(id&&id===lockId62)return;
 releaseScene62?.();releaseScene62=null;lockId62=id||null;
 if(!id||!navigator.locks)return;
 navigator.locks.request('kodini62-szene-'+id,{ifAvailable:true},lock=>{
 if(!lock){note('Diese Szene ist in einem anderen Tab geöffnet. Automatische Sicherung läuft getrennt. Wer zuerst speichert, gewinnt, der andere Tab sichert dann als Kopie.');return}
 return new Promise(done=>releaseScene62=done)
 })
}
// Wird nach jedem erfolgreichen Öffnen aufgerufen.
async function opened62(item,data){
 checkpoint62=Date.now();lock62(item?.id);
 await drop62();
 if(!item||restoring62)return;
 if((await list62(item.id)).length)return;
 // Erste Version aus dem Stand vor 6.2 übernehmen.
 const {zerlegt,medien}=await V62.zerlegen(data,sha62);
 await tx62(tx=>{media62(tx,medien);tx.objectStore('versionen62').put(version62(item.id,'gesichert',zerlegt,{time:item.updated,preview:item.preview}))})
}
// Bei „Szene sichern“: Version anlegen und Rettungsstand dieses Tabs löschen (gleiche Transaktion wie das Speichern).
function saved62(tx,item,zerlegt,medien){
 media62(tx,medien);
 tx.objectStore('versionen62').put(version62(item.id,'gesichert',zerlegt,{time:item.updated,preview:item.preview}));
 tx.objectStore('rettung62').delete(tab62)
}
function after62(item,data){
 clearTimeout(timer62);timer62=0;first62=0;checkpoint62=Date.now();lock62(item.id);
 status62('Gesichert '+clock62(item.updated));
 cleanup62(item.id).catch(e=>console.error('Aufräumen',e));
 backup62(item,data).catch(e=>status62('Sicherungsdatei fehlgeschlagen · '+e.message,true))
}
// Sicherungsdatei in StudioDaten (Server), höchstens alle 15 min je Szene.
async function backup62(item,data,force=false){
 const key='kodini62-sicherung-'+item.id;
 if(!force&&Date.now()-(+localStorage.getItem(key)||0)<V62.REGELN.sicherungAbstand)return null;
 const blob=await build56(item.name,item.preview,data);
 const r=await fetch('/sicherung62/schreiben/'+item.id,{method:'POST',headers:{'X-Studio':'62','X-Name':encodeURIComponent(item.name)},body:blob});
 const answer=await r.json().catch(()=>({error:'Studio-Server neu starten (Etappe 6.2).'}));
 if(!r.ok)throw Error(answer.error||'Sicherungsdatei nicht geschrieben.');
 localStorage.setItem(key,String(Date.now()));return answer
}
$('backupAll62').onclick=run55(async()=>{
 const items=(await read55('catalog55'))?.items||[];let neu=0,gleich=0;const fehler=[];
 for(const item of items){
 $('notice55').textContent='Sicherung '+(neu+gleich+fehler.length+1)+' von '+items.length+' · '+item.name;
 try{const d=await read55(item.id);if(!d)throw Error('Szene fehlt');const a=await backup62(item,d,true);a.uebersprungen?gleich++:neu++}
 catch(e){fehler.push(item.name+': '+e.message)}
 }
 const where=await fetch('/sicherung62/liste').then(r=>r.json()).then(j=>j.ordner).catch(()=>'');
 $('notice55').textContent=neu+' neu gesichert · '+gleich+' unverändert'+(fehler.length?' · Fehler: '+fehler.join(' · '):'')+(where?' · Ordner: '+where:'')
});
// Dialog „Versionen“
const dlg62=$('versions62');let view62=null;
function row62(parent,img,title,info,buttons){
 const row=document.createElement('article'),pic=new Image(),text=document.createElement('div'),h=document.createElement('strong'),s=document.createElement('small'),acts=document.createElement('div');
 pic.src=img||logo;pic.alt='';h.textContent=title;s.textContent=info;text.append(h,s);acts.className='row';
 for(const [label,fn,cls] of buttons){const b=document.createElement('button');b.textContent=label;if(cls)b.className=cls;b.onclick=run62(fn);acts.append(b)}
 row.append(pic,text,acts);parent.append(row);return row
}
function run62(fn){return run55(async()=>{$('vmsg62').textContent=$('rmsg62').textContent='';try{await fn()}catch(e){$('vmsg62').textContent=$('rmsg62').textContent=quota62(e)?'Browserspeicher voll.':e.message;throw e}})}
async function storage62(){
 if(!navigator.storage?.estimate)return '';
 const {usage=0,quota=0}=await navigator.storage.estimate(),fest=await navigator.storage.persisted?.();
 return 'Browserspeicher: '+(usage/1048576).toFixed(1)+' MiB belegt von '+(quota/1073741824).toFixed(1)+' GiB'+(fest?' · dauerhaft geschützt':' · nicht dauerhaft geschützt')
}
async function versions62(szene){
 view62=szene;const item=(await read55('catalog55'))?.items.find(x=>x.id===szene);
 $('vtitle62').textContent=szene==='alle'?'Sicherungsdateien':'Versionen · '+(item?.name||'Ungespeicherte Szene');
 const list=$('vlist62'),files=$('vfiles62');list.replaceChildren();files.replaceChildren();
 $('vinfo62').textContent=await storage62();
 if(szene!=='alle'){
 const versions=await list62(szene);
 if(!versions.length)list.append(Object.assign(document.createElement('p'),{textContent:'Noch keine Versionen. Sie entstehen bei „Szene sichern“ und alle 10 Minuten automatisch.'}));
 for(const v of versions){
 const title=(v.pinned?'📌 ':'')+(v.label||V62.ARTEN[v.kind]||v.kind);
 const info=time62(v.time)+' · '+(v.label?V62.ARTEN[v.kind]+' · ':'')+v.duration+' s · '+v.layers+' Ebenen';
 row62(list,v.preview,title,info,[
 ['Wiederherstellen',()=>restore62(v)],
 ['Als neue Szene',()=>branch62(v,item)],
 [v.pinned?'Lösen':'Anheften',()=>pin62(v)],
 ['.kodini',async()=>pack56((item?.name||'Szene')+' '+time62(v.time).replace(/[^\p{L}\p{N} ]/gu,'-'),v.preview||thumb62(),await assemble62(v.data))],
 ['Löschen',async()=>{if(!confirm('Diese Version endgültig löschen?'))return;await tx62(tx=>tx.objectStore('versionen62').delete(v.vid));await gc62();await versions62(szene)},'warn']
 ])
 }
 }
 let server;
 try{const r=await fetch('/sicherung62/liste');if(!r.ok)throw Error();server=await r.json()}
 catch{files.append(Object.assign(document.createElement('p'),{textContent:'Sicherungsdateien nicht erreichbar. Studio-Server neu starten.'}));return}
 const groups=server.szenen.filter(g=>szene==='alle'||g.id===szene);
 $('vfolder62').textContent='Sicherungsdateien · '+server.ordner;
 if(!groups.length)files.append(Object.assign(document.createElement('p'),{textContent:szene==='alle'?'Noch keine Sicherungsdateien.':'Für diese Szene gibt es noch keine Sicherungsdatei.'}));
 for(const g of groups)for(const f of g.dateien){
 row62(files,null,g.name,time62(f.zeit)+' · '+(f.groesse/1048576).toFixed(2)+' MiB',[
 ['Als neue Szene importieren',async()=>{
 const r=await fetch('/sicherung62/datei/'+g.id+'/'+f.datei);if(!r.ok)throw Error('Sicherungsdatei nicht lesbar.');
 await unpack56(new File([await r.blob()],f.datei));$('vmsg62').textContent=$('notice55').textContent
 }]
 ])
 }
}
async function restore62(v){
 if(v.szene!=='neu'&&v.szene!==sid62()){
 if(!leave55())return;
 const item=(await read55('catalog55'))?.items.find(x=>x.id===v.szene);
 if(!item)throw Error('Szene nicht mehr vorhanden. Bitte „Als neue Szene“ verwenden.');
 await open55(item,await read55(item.id))
 }
 const full=await assemble62(v.data);
 // Aktuellen Stand vorher als Version ablegen: Wiederherstellen ist damit umkehrbar.
 const {zerlegt,medien}=await V62.zerlegen(state62(),sha62),preview=thumb62(),szene=sid62();
 await tx62(tx=>{media62(tx,medien);tx.objectStore('versionen62').put(version62(szene,'vor',zerlegt,{preview}))});
 const item=current55;
 restoring62=true;try{await open55(item,full,true)}finally{restoring62=false}
 pendingScene();
 note('Version vom '+time62(v.time)+' wiederhergestellt · Mit „Szene sichern“ übernehmen');
 if(dlg62.open)dlg62.close();
 cleanup62(szene).catch(()=>{})
}
async function branch62(v,from){
 const name=name55('Name der neuen Szene',(from?.name||'Szene')+' – '+time62(v.time));if(!name)return;
 const full=await assemble62(v.data),id=crypto.randomUUID();
 await transact55((c,t,tx)=>{
 t.put(full,id);
 c.items.unshift({id,name,rev:crypto.randomUUID(),updated:Date.now(),preview:v.preview,duration:v.duration,layers:v.layers});
 tx.objectStore('versionen62').put(version62(id,'gesichert',v.data,{preview:v.preview}));return true
 });
 $('vmsg62').textContent='Neue Szene „'+name+'“ angelegt · in „Meine Szenen“ öffnen.';
 if(manager55.open)await cards55()
}
async function pin62(v){
 let label=v.label;
 if(!v.pinned){label=prompt('Name für diese Version (optional)',v.label||'');if(label===null)return;label=label.trim().slice(0,80)}
 await tx62(tx=>{const s=tx.objectStore('versionen62'),r=s.get(v.vid);r.onsuccess=()=>{if(r.result)s.put({...r.result,pinned:!v.pinned,label})}});
 await versions62(view62)
}
function open62(szene){return run55(async()=>{dlg62.showModal();await versions62(szene)})}
$('versions62btn').onclick=()=>open62(sid62())();
$('files62').onclick=()=>open62('alle')();
$('vclose62').onclick=()=>dlg62.close();
dlg62.oncancel=e=>{if(busy55)e.preventDefault()};
// Wiederherstellung nach Absturz: Rettungsstände anderer, nicht mehr laufender Tabs.
async function orphans62(){
 const all=await req62((await db).transaction('rettung62').objectStore('rettung62').getAll());
 let held=null;
 if(navigator.locks?.query){try{held=new Set((await navigator.locks.query()).held.map(l=>l.name))}catch{}}
 const catalog=(await read55('catalog55'))?.items||[],stale=[],list=[];
 for(const r of all){
 if(r.tab===tab62||held?.has('kodini62-tab-'+r.tab))continue;
 const item=catalog.find(x=>x.id===r.szene);
 if(item&&item.updated>=r.time)stale.push(r.tab);else list.push(r)
 }
 if(stale.length)await tx62(tx=>{for(const t of stale)tx.objectStore('rettung62').delete(t)});
 return list.sort((a,b)=>b.time-a.time)
}
async function rescue62(){
 const list=await orphans62(),dlg=$('rescue62'),box=$('rlist62');
 if(!list.length)return;
 box.replaceChildren();
 const keep=async rs=>{
 // „Gespeicherte Fassung öffnen“: Rettungsstände bleiben 7 Tage als Version erhalten.
 await tx62(tx=>{for(const r of rs){tx.objectStore('versionen62').put(version62(r.szene,'absturz',r.data,{time:r.time,preview:r.preview}));tx.objectStore('rettung62').delete(r.tab)}})
 };
 for(const r of list){
 row62(box,r.preview,r.name,'Ungesicherte Änderungen vom '+time62(r.time)+' · '+r.duration+' s · '+r.layers+' Ebenen',[
 ['Wiederherstellen',async()=>{
 const full=await assemble62(r.data),item=(await read55('catalog55'))?.items.find(x=>x.id===r.szene)||null;
 restoring62=true;try{await open55(item,full,true)}finally{restoring62=false}
 // Rettungsstand übernimmt dieser Tab, andere bleiben 7 Tage als Version.
 await keep(list.filter(x=>x!==r));
 await tx62(tx=>{const s=tx.objectStore('rettung62');s.delete(r.tab);s.put({...r,tab:tab62,szene:item?.id||'neu'})});
 pendingScene();dlg.close();note('Ungesicherte Änderungen wiederhergestellt · Mit „Szene sichern“ übernehmen')
 },'primary'],
 ['Verwerfen',async()=>{
 if(!confirm('Diese ungesicherten Änderungen endgültig verwerfen?'))return;
 await tx62(tx=>tx.objectStore('rettung62').delete(r.tab));await gc62();
 list.splice(list.indexOf(r),1);box.querySelector('[data-tab="'+r.tab+'"]')?.remove();if(!list.length)dlg.close()
 },'warn']
 ]).dataset.tab=r.tab
 }
 $('rkeep62').onclick=run55(async()=>{await keep(list);dlg.close();note('Gespeicherte Fassung geöffnet · Gerettete Stände findest du 7 Tage unter „Versionen“')});
 dlg.oncancel=e=>e.preventDefault();
 dlg.showModal()
}
async function start62(){
 if(navigator.locks)navigator.locks.request('kodini62-tab-'+tab62,()=>new Promise(()=>{}));
 if(navigator.storage?.persist&&!(await navigator.storage.persisted()))navigator.storage.persist().catch(()=>{});
 ready62=true;if(dirty)schedule62();
 try{await rescue62()}catch(e){note('Wiederherstellung nicht verfügbar: '+e.message)}
}

async function start(){document.querySelector("header").inert=true;document.querySelector("main").inert=true;
 await document.fonts.load('16px Supreme');
 await asset(logo,'Kodini Logo');
 let wave='',stars='';
 for(let i=0;i<38;i++)wave+='<path fill="none" stroke="'+(i%6?'#55dbec':'#ffda91')+'" stroke-opacity="'+(i%6?.29:.62)+'" stroke-width="1.4" d="M-80 '+(430+i*9)+' C480 '+(250+i*21)+' 1030 '+(1560-i*11)+' 2080 '+(350+i*8)+'"/>';
 for(let i=1;i<270;i++)stars+='<circle cx="'+(i*i*31%1920)+'" cy="'+(i*157%1080)+'" r="'+(i%3+.6)+'" opacity="'+(.14+i%7/12)+'" fill="'+(i%2?'#ffe4a5':'#65efeb')+'"/>';
 const svg=body=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">'+body+'</svg>');
 await asset(svg(stars+wave),'Lichtwellen');
 await asset(svg(stars),'Sternenstaub');
 await asset(svg([0,45,90,135].map((n,i)=>'<ellipse cx="960" cy="540" rx="495" ry="266" fill="none" stroke="'+(i%2?'#6bdcd9':'#ffda90')+'" stroke-width="9" transform="rotate('+n+' 960 540)"/>').join('')),'Orbit');
 demo();past.length=0;historyButtons();dirty=false;$('store').textContent='Szene sichern';
 try{await restore()}catch{note('Gespeicherte Szene nicht verfügbar. Browserspeicher prüfen.')}finally{document.querySelector("main").inert=false}
 await start62()
}
