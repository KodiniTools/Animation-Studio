// Kodini Animation Studio · Studio · Videothek, Player, Marken, Standbild, Hochladen
// Seit Etappe 13.3 eigene Datei (vorher Teil von studio.html). Geladen von studio.html in fester Reihenfolge.
const $=id=>document.getElementById(id),v=$('v'),projects=[
{name:'Gold Edition',src:'/beispiele/gold.mp4',bytes:4023502,poster:'/ressourcen/poster-gold.jpg',len:8,labels:['Freiflug','Einrasten','Schriftzug'],starts:[0,104,158],marks:[[0,'Start'],[104,'Zahnkranz'],[157,'Klick'],[192,'Schlussbild']]},
{name:'Kodini Orbit',src:'/beispiele/orbit.mp4',bytes:5104196,poster:'/ressourcen/poster-orbit.jpg',len:10,labels:['Orbit'],starts:[0],marks:[[0,'Start'],[72,'Bild 73'],[150,'Halbzeit'],[299,'Ende']]}];
let fresh=false,current,d=8;
const catalog=[], drawer=$('drawer');
function el(tag,text,cls){
 const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a
}
function action(text,fn,cls){
 const b=el('button',text,cls);b.onclick=fn;return b
}
function dialog(title){
 v.pause();$('heading').textContent=title;$('body').replaceChildren();
 if(!drawer.open)drawer.showModal();
 return $('body')
}
$('closeBox').onclick=()=>drawer.close();
function form(title,start,hint,limit,submit){
 const box=dialog(title),f=el('form'),i=el('input'),ok=el('button','Speichern','primary');
 i.value=start;i.maxLength=limit;i.required=true;i.placeholder=hint;i.setAttribute('aria-label',hint);
 f.append(el('p',hint,'muted'),i,ok);box.append(f);i.select();i.focus();
 f.onsubmit=async e=>{e.preventDefault();if(!i.value.trim())return;ok.disabled=true;
 try{await submit(i.value.trim());drawer.close()}catch(err){console.log(err.stack);ok.disabled=false;box.append(el('p','Speichern fehlgeschlagen. Schreibrechte prüfen.'))}}
}
function stateOf(p){return structuredClone({hidden:!!p.hidden,title:p.title||'',marks:p.marks})}
async function edit(p,op,value){
 const old=stateOf(p);
 const r=await fetch('/project',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:p.id,op,value})});
 if(!r.ok)throw Error();
 Object.assign(p,await r.json());if(op!=='state')changes.project(p,old,stateOf(p),p.name+' · '+({mark:'Marke',unmark:'Marke entfernen',title:'Umbenennen',hide:'Entfernen',restore:'Zurückholen'})[op]);p.name=p.title||p.original;drawCards();
 if(current===p){$('title').textContent=p.name;rail()}
}
$('rename').onclick=()=>{const p=current;form('Projekt umbenennen',p.name,'Anzeigename im Studio',90,x=>edit(p,'title',x))};
$('hideProject').onclick=()=>{
 const p=current,box=dialog('Projekt entfernen?');
 box.append(el('p',p.name),el('p','Das Video bleibt gespeichert. Über „Entfernte Projekte“ kannst du es zurückholen.','muted'),
 action('Aus der Liste entfernen',async()=>{
 try{await edit(p,'hide');drawer.close();show(catalog.find(x=>!x.hidden))}catch{box.append(el('p','Änderung fehlgeschlagen.'))}
 },'primary'));
 // Endgültig löschen (nach Etappe 14.3) · importierte und gerenderte Videos lassen sich auch endgültig löschen (Beispielvideos nicht)
 if(p.file)box.append(el('hr'),el('p','Oder das Video endgültig vom Rechner löschen. Das geht nicht rückgängig.','muted'),action('Endgültig löschen …',()=>frageVideoLoeschen(p)))
};
// Endgültig löschen (nach Etappe 14.3) · Ein Video endgültig löschen: Datei im Ordner Videos, Analyse, Marken, Schnitt mit Versionen und Tonspuren.
// Der Server löscht (medien.cjs, op «delete»). Danach lädt die Seite neu: so bleibt kein Schritt im Verlauf, der das Video noch kennt.
function frageVideoLoeschen(p){
 const box=dialog('Video endgültig löschen?'),mib=p.meta?.bytes?' · '+(p.meta.bytes/1048576).toFixed(2)+' MiB':'';
 const ja=action('Endgültig löschen',async()=>{
 ja.disabled=true;
 // Das laufende Video loslassen, sonst hält der Browser die Datei noch offen.
 const offen=current===p;if(offen){editor.reset();v.removeAttribute('src');v.load()}
 try{
 const r=await fetch('/project',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:p.id,op:'delete'})});
 let j={};try{j=await r.json()}catch{}
 if(!r.ok)throw Error(j.error||'Löschen fehlgeschlagen. Läuft der lokale Server?');
 if(localStorage.getItem('projekt')===p.id)localStorage.removeItem('projekt');
 location.reload()
 }catch(e){ja.disabled=false;box.append(el('p',e.message));if(offen)show(p)}
 },'primary');
 box.append(el('p',p.name+mib),
 el('p','Gelöscht werden die Videodatei im Ordner Videos, ihre Marken und der Schnitt mit seinen Versionen und Tonspuren. Fertige Exporte im Ordner Exports bleiben.','muted'),
 el('p','Die Datei geht nicht in den Papierkorb. Das lässt sich nicht rückgängig machen.','muted'),
 ja,action('Abbrechen',()=>drawer.close()))
}
$('restore').onclick=()=>{
 const box=dialog('Entfernte Projekte');
 for(const p of catalog.filter(x=>x.hidden)){
 const row=el('div',null,'row item');row.append(el('span',p.name),action('Zurückholen',async()=>{
 try{await edit(p,'restore');drawer.close();show(p)}catch{box.append(el('p','Wiederherstellung fehlgeschlagen.'))}
 }));if(p.file)row.append(action('Endgültig löschen …',()=>frageVideoLoeschen(p)));box.append(row)}
};
$('diagnose').onclick=async()=>{
 const box=dialog('Programme prüfen'),result=el('div','Versionen werden lokal geprüft …');box.append(result);
 try{
 const r=await fetch('/tools');if(!r.ok)throw Error();const tools=await r.json();result.replaceChildren();
 for(const [name,ver] of Object.entries(tools)){
 const row=el('div',null,'row item');row.append(el('span',name),el('span',ver||'Nicht gefunden',ver?'found':'muted'));result.append(row)}
 result.append(el('p','Prüft die Versionsausgaben und die Pakete unter Remotion. Es wird nichts installiert.','muted'))
 }catch{result.textContent='Prüfung fehlgeschlagen. Läuft der lokale Server?'}
};
function drawCards(){
 const cards=$('cards'),top=cards.scrollTop;
 cards.replaceChildren();
 const hidden=catalog.filter(p=>p.hidden).length;
 $('restore').hidden=!hidden;$('restore').textContent='Entfernte Projekte ('+hidden+')';
 $('hideProject').disabled=catalog.length-hidden<=1;
 for(const p of catalog.filter(p=>!p.hidden)){
 const b=action('',()=>show(p),'card'+(p===current?' selected':''));
 if(p.poster){const img=el('img');img.alt='';img.src=p.poster;img.loading='lazy';b.append(img)}
 const row=el('div',null,'row'),label=el('span',p.name,'grow');
 label.style.overflowWrap='anywhere';row.append(label,el('small',p.len?p.len+' s':p.meta?.duration?p.meta.duration.toFixed(1)+' s':p.meta?'Lokal':'…'));b.append(row);cards.append(b)
 }
 cards.scrollTop=top;
}
function show(p){
 if(!p)return;v.pause();editor.reset();fresh=false;current=p;localStorage.setItem('projekt',p.id);d=p.len||1;
 $('title').textContent=p.name;$('res').textContent='';$('note').textContent='Video wird geladen …';
 $('save').disabled=$('mark').disabled=true;drawCards();
 v.poster=p.poster||'';v.src=p.src;v.load();rail();details();update();
 const selected=$('cards').querySelector('.selected');
 if(selected)$('cards').scrollTop=Math.max(0,selected.offsetTop-$('cards').offsetTop-6);
}
function details(){
 const m=current.meta||{},fps=m.fps,count=m.count,info=$('info');info.replaceChildren();
 for(const [key,value] of [['Dauer',v.readyState?d.toFixed(2)+' s':'…'],['Bildrate',fps?Number(fps.toFixed(3))+' fps'+(m.variable?' Ø':''):'–'],['Codec',m.codec?m.codec.toUpperCase().replace('H264','H.264'):'–'],['Bilder',count?(m.estimate?'≈ ':'')+count:'–'],['Dateigröße',m.bytes?(m.bytes/1048576).toFixed(2)+' MiB':'–'],['Quelle',current.len?'Blender':'Import']]){
 const row=el('div',null,'row item');row.append(el('span',key),el('span',value));info.append(row)}
 $('status').textContent=!current.meta?'Analyse läuft …':m.warning||(!current.len&&!m.times?'Bildschritte nach mittlerer Bildrate.':'');
}
function frame(t){
 const m=current.meta||{};
 if(!m.times)return Math.max(0,Math.min((m.count||Infinity)-1,Math.floor(t*(m.fps||0)+.0001)));
 let lo=0,hi=m.times.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(m.times[mid]<=t+.000001)lo=mid+1;else hi=mid}
 return Math.max(0,lo-1)
}
function step(by){
 const m=current.meta;if(!m||!m.count||!m.fps||!v.readyState)return;
 const j=Math.max(0,Math.min(m.count-1,frame(v.currentTime)+by));
 const a=m.times?.[j]??j/m.fps,b=m.times?.[j+1]??Math.min(d,(j+1)/m.fps);
 jump(a+Math.min(.001,Math.max(0,(b-a)/4)));
}
$('mark').onclick=()=>{
 const p=current,time=v.currentTime;
 form('Markierung bei '+time.toFixed(3)+' s','','Name der Markierung',60,label=>edit(p,'mark',{time,label}))
};
function extraMarks(){
 for(const m of current.marks){
 const row=el('span',null,'row custom');
 const del=action('×',async()=>{try{await edit(current,'unmark',m.key)}catch{$('note').textContent='Markierung konnte nicht entfernt werden.'}});
 del.title='Markierung entfernen';row.append(action('◆ '+m.label+' · '+m.time.toFixed(2)+' s',()=>jump(m.time)),del);$('markers').append(row)
 }
}
let pending=Promise.resolve();
function loadMeta(p){
 pending=pending.then(async()=>{
 try{
 const r=await fetch('/analysis?name='+encodeURIComponent(p.file));if(!r.ok)throw Error();
 p.meta=await r.json();p.poster=p.meta.poster;
 }catch{p.meta={warning:'Metadaten nicht verfügbar.'}}
 drawCards();if(current===p){details();rail();update()}
 })
}
function register(entry){
 let p;
 if(entry.id.startsWith('file:')){
 const file=entry.id.slice(5);p=clip(file);p.file=file;
 }else{
 p=projects[entry.id==='gold'?0:1];
 p.meta={fps:30,count:p.len*30,bytes:p.bytes,codec:'h264'};
 }
 p.fixedMarks=p.marks;p.original=p.name;Object.assign(p,entry);p.name=p.title||p.original;
 catalog.push(p);return p
}
async function start(){
 const r=await fetch('/catalog');if(!r.ok)throw Error();
 const rows=await r.json();rows.forEach(register);
 const key=localStorage.getItem('projekt');
 const active=catalog.find(p=>!p.hidden&&(p.id===key||p.name===key))||catalog.find(p=>!p.hidden);
 show(active);
 for(const p of new Set([active,...catalog]))if(p?.file)loadMeta(p)
}

function jump(t){fresh=false;v.pause();v.currentTime=Math.max(0,Math.min(d,t));update()}
function rail(){$("prev").disabled=$("next").disabled=!current.meta?.fps||!current.meta?.count||!v.readyState;
 $('seek').max=d;$('ruler').innerHTML=Array.from({length:9},(_,i)=>'<span>'+Number((d*i/8).toFixed(1))+'s</span>').join('');
 $('clips').replaceChildren();current.labels.forEach((l,i)=>{let a=document.createElement('span');a.textContent=l;a.style.flex=((current.starts[i+1]??d*30)-current.starts[i])+' 1 0';$('clips').append(a)});
 $('markers').replaceChildren();current.fixedMarks.forEach(([f,l])=>{let b=document.createElement('button');b.innerHTML='<em>◆</em>'+l+' · '+(f/30).toFixed(2)+' s';b.onclick=()=>jump(f/30);$('markers').append(b)});extraMarks()
}
function update(){editor.paint();let t=v.currentTime||0;$('clock').textContent=t.toFixed(2)+' / '+d.toFixed(2)+' s';$('seek').value=t;$('cursor').style.left=100*t/d+'%';$('frames').textContent=current.meta?.count?'Bild '+(frame(t)+1)+' / '+(current.meta.estimate?'≈ ':'')+current.meta.count:'Lokales Video'}
v.onloadedmetadata=()=>{d=v.duration;editor.load();v.playbackRate=parseFloat($('speed').value);$('res').textContent=v.videoWidth+' × '+v.videoHeight;details();rail();update()};
v.onloadeddata=()=>{$('mark').disabled=$('save').disabled=false;$('note').textContent='Importe werden als lokale Kopien im Ordner Videos gespeichert.';if(current.len){jump(7);fresh=true}};
v.onerror=()=>{$('note').textContent='Dieses Video kann der Browser nicht abspielen. Bitte eine MP4 mit H.264 öffnen.'};
function tick(){update();if(!v.paused)requestAnimationFrame(tick)}
v.onplay=()=>{$('play').innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/></svg>';tick()};v.onpause=()=>{$('play').innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/></svg>';update()};
$('play').onclick=v.onclick=()=>{if(v.controls)return;if(v.paused){if(v.ended||fresh)v.currentTime=0;fresh=false;v.play().catch(()=>{})}else v.pause()};
$('seek').oninput=e=>jump(+e.target.value);
$('rail').onpointerdown=e=>{const r=$('rail').getBoundingClientRect();jump(d*(e.clientX-r.left)/r.width)};
for(let i of [-1,1])$(i<0?'prev':'next').onclick=()=>step(i);
$('speed').onchange=e=>v.playbackRate=parseFloat(e.target.value);
$('loop').onclick=()=>{$('loop').classList.toggle('on',v.loop=!v.loop)};
v.volume=.75;$('volume').oninput=e=>{v.volume=e.target.value/100;v.muted=false};$('mute').onclick=()=>v.muted=!v.muted;
v.onvolumechange=()=>{$('mute').innerHTML=v.muted||!v.volume?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z"/><path d="m16.5 14.5 5-5"/><path d="m16.5 9.5 5 5"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>';$('level').textContent=(v.muted?0:Math.round(v.volume*100))+' %'};
$('full').onclick=()=>{v.controls=true;v.requestFullscreen()};document.onfullscreenchange=()=>v.controls=!!document.fullscreenElement;
$('theme').onclick=()=>$('theme').innerHTML=document.body.classList.toggle('light')?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
$('open').onclick=$('add').onclick=()=>$('file').click();
function clip(name){
 return {name:name.replace(/^Clip-(.*)-[0-9a-f]{8}(?=\.)/,'$1'),src:'/videos/'+encodeURIComponent(name),labels:['Video'],starts:[0],marks:[]}
}
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;e.target.value='';
 $('add').disabled=$('open').disabled=true;
 $('note').textContent='Lokale Kopie wird gespeichert …';
 try{
 const r=await fetch('/import',{method:'POST',headers:{'X-Video':encodeURIComponent(f.name)},body:f});
 if(!r.ok)throw Error();
 const p=register({id:'file:'+await r.json(),marks:[],hidden:false});changes.project(p,{...stateOf(p),hidden:true},stateOf(p),'Video importieren');show(p);loadMeta(p)
 }catch{$('note').textContent='Import fehlgeschlagen. Bitte Format, Größe (max. 4 GB) und Speicherplatz prüfen.'}
 finally{$('add').disabled=$('open').disabled=false}
};
$('save').onclick=()=>{v.pause();let c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);let a=document.createElement('a');a.download=current.name.replace(/[\\/:*?"<>|]/g,'_')+'-'+v.currentTime.toFixed(3)+'.png';a.href=c.toDataURL();a.click()};
document.onkeydown=e=>{if($('animBox').open||drawer.open||e.target.matches('input,select,button')||document.fullscreenElement)return;let id={' ':'play',ArrowLeft:'prev',ArrowRight:'next'}[e.key];if(id){e.preventDefault();$(id).click()}};
