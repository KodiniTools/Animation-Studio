// Kodini Animation Studio · Szeneneditor · Szenen speichern und öffnen, Projektdatei (.kodini)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
const customFonts=[];
let dirty=false;
function pendingScene(){dirty=true;$('store').textContent='Szene sichern •';schedule62()}
const db=new Promise((resolve,reject)=>{
 // Version 2 (Etappe 6.2): Versionen, Medien nach Hash, Rettungsstände je Tab
 const req=indexedDB.open('KodiniSzene51',2);
 req.onupgradeneeded=e=>{
 const d=req.result;
 if(e.oldVersion<1)d.createObjectStore('editor');
 if(e.oldVersion<2){d.createObjectStore('medien62');d.createObjectStore('versionen62',{keyPath:'vid'}).createIndex('szene','szene');d.createObjectStore('rettung62',{keyPath:'tab'})}
 };
 req.onblocked=()=>note('Bitte andere Tabs mit dem Szeneneditor schliessen und diese Seite neu laden.');
 req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)};
 req.onerror=()=>reject(req.error)
});
db.catch(()=>{});
const manager55=$('projects55'),faces55=[];
let current55=null,busy55=false;
function title55(){
 const name=current55?.name||'Ungespeichert';
 $('project55').textContent=name;$('project55').title=name;
 $('store').textContent='Szene sichern'+(dirty?' •':'')
}
async function transact55(fn){
 const database=await db;
 return new Promise((resolve,reject)=>{
 const tx=database.transaction(stores62,'readwrite'),table=tx.objectStore('editor');
 let result,reason;
 tx.oncomplete=()=>resolve(result);
 tx.onabort=()=>reject(reason||tx.error||Error('Speichern fehlgeschlagen'));
 const req=table.get('catalog55');
 req.onsuccess=()=>{
 try{const catalog=req.result||{last:null,items:[]};result=fn(catalog,table,tx);if(result!==undefined)table.put(catalog,'catalog55')}
 catch(e){reason=e;tx.abort()}
 }
 })
}
async function read55(key){
 const table=(await db).transaction('editor').objectStore('editor');
 return new Promise((ok,no)=>{const r=table.get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
}
function run55(fn){
 return async()=>{
 if(busy55)return;
 busy55=true;pause52();$('notice55').textContent='';
 const targets=[document.querySelector('main'),document.querySelector('header'),manager55];
 targets.forEach(n=>n.inert=true);
 try{await fn()}
 catch(e){const msg=e.name==='QuotaExceededError'?'Browserspeicher voll. Szene wurde nicht gesichert.':e.message;note(msg);$('notice55').textContent=msg}
 finally{targets.forEach(n=>n.inert=false);busy55=false}
 }
}
function name55(label,value){
 const name=prompt(label,value);
 if(name===null)return null;
 if(!name.trim()||name.trim().length>80)throw Error('Bitte einen Namen mit 1 bis 80 Zeichen eingeben.');
 return name.trim()
}
function check55(c,item){
 const m=c.items.find(x=>x.id===item.id);
 if(!m||m.rev!==item.rev)throw Error('Szene zwischenzeitlich geändert. Bitte als Kopie sichern oder neu öffnen.');
 return m
}
async function save55(copy=false,legacy=false){
 const prev=copy?null:current55;
 const name=legacy?'Szene aus 5.4':prev?.name||name55('Szenenname',current55?current55.name+' – Kopie':'Meine Szene');
 if(!name)return;
 const thumb=document.createElement('canvas');thumb.width=384;thumb.height=216;
 try{draw(true,clock);thumb.getContext('2d').drawImage(cv,0,0,384,216)}finally{draw(false,clock)}
 const item={id:prev?.id||crypto.randomUUID(),name,rev:crypto.randomUUID(),updated:Date.now(),preview:thumb.toDataURL('image/webp',.85),duration:length52(),layers:S.items.length};
 const data={scene:structuredClone(vor82?vor82.alt:S),seq,fonts:customFonts.slice(),images:assets.slice(4).map(a=>[a.img.src,a.name])};
 const {zerlegt,medien}=await V62.zerlegen(data,sha62);
 await saving62;
 await transact55((c,table,tx)=>{
 if(legacy&&c.items.length)throw Error('Bitte die Szene neu laden.');
 if(prev)check55(c,prev);
 c.items=c.items.filter(x=>x.id!==item.id);c.items.unshift(item);c.last=item.id;
 table.put(data,item.id);saved62(tx,item,zerlegt,medien);return true
 });
 current55=item;dirty=false;title55();note(name+' gespeichert');if(manager55.open)manager55.close();after62(item,data);if(kiSid82)laden82();if(ki82)control82()
}
function leave55(){return !dirty||confirm('Ungesicherte Änderungen verwerfen? Mit Abbrechen kannst du zuerst speichern.')}
function reset55(){
 kiNeu82();regSel90=null;stop();activeTab=false;editing53=false;past.length=future.length=0;
 faces55.forEach(f=>document.fonts.delete(f));faces55.length=customFonts.length=0;fonts.length=5;
 hash62.clear();assets.length=4;while($('library').children.length>4)$('library').lastElementChild.remove();
 $('bgpic').length=4;$('count').textContent='Bilder · 4';
}
async function open55(item,data,boot=false){
 if(!data?.scene)throw Error('Szene konnte nicht geladen werden.');
 const pics=[],faces=[];
 for(const [src,name] of data.images)pics.push(await decode55(src,name));
 for(const [id,bytes] of data.fonts)faces.push(await new FontFace(id,bytes).load());
 if(item&&!boot)await transact55(c=>{check55(c,item);c.last=item.id;return true});
 reset55();pics.forEach(attach55);
 faces.forEach((face,i)=>{document.fonts.add(face);faces55.push(face);fonts.push(data.fonts[i][0]);customFonts.push(data.fonts[i])});
 S=data.scene;seq=data.seq;const ohne90=R90.bereinige(S);regSel90=null;
 if(!S.seconds){S.seconds=3.5;S.items.forEach((o,i)=>o.fx={legacy:true,entry:'fade',delay:Math.min(i,8)*.17,tin:1.15})}
 current55=item;dirty=false;title55();refresh();note(ohne90?'Szene geladen · Das Drehbuch war beschädigt und wurde nicht übernommen':'Szene geladen');if(manager55.open)manager55.close();
 await opened62(item,data).catch(e=>console.error('Versionen',e))
}
async function restore(){
 const c=await read55('catalog55');
 if(c){const m=c.items.find(x=>x.id===c.last);if(m)await open55(m,await read55(m.id),true);return}
 const old=await read55('current');
 if(old){await open55(null,old,true);pendingScene();await save55(false,true)}
}
async function cards55(){
 const list=(await read55('catalog55'))?.items||[],el=$('cards55');
 el.replaceChildren();
 for(const item of list){
 const card=document.createElement('article'),row=document.createElement('div'),info=document.createElement('small');
 const active=current55?.id===item.id;
 if(active)card.className='current';
 row.className='row';card.dataset.name=item.name.toLowerCase();
 const button=(parent,label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=run55(fn);parent.append(b);return b};
 const cover=button(card,'',async()=>{if(leave55())await open55(item,await read55(item.id))});
 cover.className='cover55';cover.title='Szene öffnen';
 const img=new Image(),title=document.createElement('span');img.src=item.preview;img.alt='';title.textContent=item.name;cover.append(img,title);
 info.textContent=(active?'Aktiv · ':'')+item.duration+' s · '+item.layers+' Ebenen · '+new Date(item.updated).toLocaleDateString('de-CH');
 card.append(info,row);
 button(row,'Öffnen',()=>{if(leave55())return read55(item.id).then(data=>open55(item,data))});
 button(row,'Duplizieren',async()=>{
 const name=name55('Name der gespeicherten Kopie',item.name+' – Kopie');if(!name)return;
 const data=await read55(item.id);if(!data)throw Error('Szene fehlt');
 await transact55((c,t)=>{check55(c,item);const id=crypto.randomUUID();t.put(data,id);c.items.unshift({...item,id,name,updated:Date.now(),rev:crypto.randomUUID()});return true});
 $('find55').value='';await cards55();$('notice55').textContent='Gespeicherte Fassung dupliziert. Zum Bearbeiten die Kopie öffnen.'
 });
 button(row,'Umbenennen',async()=>{
 const name=name55('Neuer Name',item.name);if(!name)return;
 const m=await transact55(c=>{const m=check55(c,item);Object.assign(m,{name,rev:crypto.randomUUID()});return m});
 if(active&&current55.rev===item.rev){current55=m;title55()}
 $('find55').value='';await cards55()
 });
 const fileButton=button(row,'.kodini',async()=>{const d=await read55(item.id);if(!d)throw Error('Szene fehlt');await pack56(item.name,item.preview,d)});
 fileButton.title='Gespeicherte Fassung exportieren';
 button(row,'Versionen',async()=>{dlg62.showModal();await versions62(item.id)}).title='Frühere Stände und Sicherungsdateien';
 el.append(card)
 }
 filter55()
}
function filter55(){
 const query=$('find55').value.trim().toLowerCase();let count=0;
 for(const card of $('cards55').children){card.hidden=!card.dataset.name.includes(query);if(!card.hidden)count++}
 $('notice55').textContent=count?'':query?'Keine Treffer':'Noch keine Szene gespeichert.'
}
$('find55').oninput=filter55;
$('manage55').onclick=run55(async()=>{$('find55').value='';manager55.showModal();await cards55()});
$('close55').onclick=()=>manager55.close();
manager55.oncancel=e=>{if(busy55)e.preventDefault()};
$('copy55').onclick=run55(()=>save55(true));
$('store').onclick=run55(()=>save55());
$('clear').onclick=run55(async()=>{
 if(!leave55())return;
 reset55();current55=null;seq=0;S={items:[],seconds:8,id:0,bg:{mode:'flat',one:'#09192a',two:'#164d6a',pic:0}};
 dirty=false;title55();refresh();note('Neue Szene · Beim ersten Speichern einen Namen wählen');lock62(null);status62('');await drop62()
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
$('return').onclick=()=>{stop();parent.postMessage('kodini-close',location.origin)};
$('return').hidden=parent===window;
// Etappe 13.1: Die Regeln der Projektdatei stehen in projekt131.js (auch für die Tests). Hier bleibt, was den Browser braucht.
const P131=window.Projekt131,limit56=P131.GRENZE;
function valid56(ok,msg='Projekt enthält ungültige oder fehlende Daten.'){if(!ok)throw Error(msg)}
const inspect56=P131.pruefe,digest56=P131.hash;
async function build56(name,preview,d){
 const fonts=[];
 for(const [id,bytes] of d.fonts)fonts.push((await read(new Blob([bytes]))).split(',')[1]);
 return new Blob([await P131.baue(name,preview,d,fonts)],{type:'application/octet-stream'})
}
async function pack56(name,preview,d){
 const blob=await build56(name,preview,d);
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download='Kodini-'+name.replace(/[^\p{L}\p{N} _.-]/gu,'_')+'.kodini';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 $('notice55').textContent='Download gestartet · '+a.download+' · '+(blob.size/1048576).toFixed(2)+' MiB'
}
$('out56').onclick=run55(async()=>{
 const name=current55?.name||name55('Name für die Projektdatei','Meine Szene');if(!name)return;
 const thumb=document.createElement('canvas');thumb.width=384;thumb.height=216;
 try{draw(true,clock);thumb.getContext('2d').drawImage(cv,0,0,384,216)}finally{draw(false,clock)}
 await pack56(name,thumb.toDataURL('image/webp',.85),{scene:structuredClone(vor82?vor82.alt:S),seq,fonts:customFonts.slice(),images:assets.slice(4).map(a=>[a.img.src,a.name])})
});
async function unpack56(file){
 valid56(file.size<=limit56,'Maximale Dateigrösse 200 MiB.');
 const {d,ohneDrehbuch:ohne90}=await P131.lies(new Uint8Array(await file.arrayBuffer()));
 await decode55(d.preview,'Vorschau');
 for(const pair of d.images){
 const src=pair[0];
 if(P131.istSvg(src)){
 const xml=new DOMParser().parseFromString(decodeURIComponent(src.slice(src.indexOf(',')+1)),'image/svg+xml');
 valid56(xml.documentElement.localName==='svg'&&!xml.querySelector('script,foreignObject,parsererror'))
 }
 await decode55(src,pair[1])
 }
 const fonts=[];
 for(const encoded of d.fonts){
 const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer;
 const id='Eigene Schrift '+(5+fonts.length);
 await new FontFace(id,bytes).load();fonts.push([id,bytes])
 }
 const name=await transact55((c,t)=>{
 const base=d.name.trim();let name=base,n=1;
 while(c.items.some(m=>m.name===name)){const suffix=' ('+(++n)+')';name=base.slice(0,80-suffix.length)+suffix}
 const id=crypto.randomUUID();
 t.put({scene:d.scene,seq:d.seq,images:d.images,fonts},id);
 c.items.unshift({name,id,rev:crypto.randomUUID(),updated:Date.now(),preview:d.preview,duration:d.scene.seconds,layers:d.scene.items.length});
 return name
 });
 $('find55').value='';await cards55();$('notice55').textContent='Importiert · '+name+(ohne90?' · Das Drehbuch war beschädigt und wurde nicht übernommen':'')+' · Zum Bearbeiten die erste Karte öffnen.'
}
$('in56').onclick=()=>$('file56').click();
$('file56').onchange=run55(async()=>{
 const file=$('file56').files[0];$('file56').value='';if(!file)return;
 $('notice55').textContent='Projektdatei wird geprüft …';await unpack56(file)
});
