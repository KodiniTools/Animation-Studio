// Kodini Animation Studio · Studio · Dialog «Animation erstellen» (Vorlagen)
// Seit Etappe 13.3 eigene Datei (vorher Teil von studio.html). Geladen von studio.html in fester Reihenfolge.
(()=>{
 const ids=['title','accent','domain','subtitle','speed','color','seconds','scale','pos'];
 const defaults=Object.fromEntries(ids.map(k=>[k,$(k+'4').value]));
 const dlg=$('animBox'),tpl=$('tpl4'),msg=$('msg4'),frame=$('frame4');
 let timer,busy=false,job='',file='',revision=0;
 const key=()=>'kodini4-'+tpl.value;
 const values=()=>Object.fromEntries(ids.map(k=>[k,$(k+'4').value]));
 let liveLoaded=false,playing4=false,raf=0;
 const live=$('live4'),result=$('result4'),hint=$('hint4'),play=$('animate4');
 const pause4=()=>{playing4=false;cancelAnimationFrame(raf);play.textContent='▶ Vorschau'};
 window.liveFail=()=>{pause4();hint.textContent='Live-Vorschau nicht verfügbar. Bitte Einzelbild prüfen oder die Studio-Konsole öffnen.'};
 function params(){
 const p=values();for(const k of ['seconds','speed','scale','pos'])p[k]=Number(p[k]);
 p.pos/=1000;p.id=tpl.value;p.seconds=Math.min(30,Math.max(2,Math.round(p.seconds)||15));return p
 }
 function redraw(){
 if(!dlg.open)return;
 result.querySelector('video')?.pause();result.replaceChildren();result.hidden=true;live.hidden=false;
 if(!liveLoaded){
 liveLoaded=true;hint.textContent='Vorschau wird geladen …';
 const tag=document.createElement('script');tag.src='/live.js';tag.onload=redraw;tag.onerror=()=>{liveLoaded=false;window.liveFail()};document.head.append(tag)
 }
 if(window.drawLive){
 const p=params();
 hint.textContent=p.pos===0||p.pos===1?'Blende · Für ein sichtbares Bild den Zeitregler verschieben':'Live-Vorschau';
 window.drawLive(p)
 }
 }
 function showOutput(node,text){
 pause4();live.hidden=true;result.hidden=false;result.replaceChildren(node);hint.textContent=text;
 node.onerror=()=>{hint.textContent='Datei konnte nicht angezeigt werden. Bitte erneut prüfen.';msg.textContent=hint.textContent}
 }
 play.onclick=()=>{
 if(playing4){pause4();return}
 const pos=$('pos4');if(+pos.value>=800)pos.value=0;
 const start=performance.now()-Number(pos.value)*params().seconds;
 playing4=true;play.textContent='Ⅱ Pause';
 function next(now){
 if(!playing4)return;
 const portion=Math.min(1000,Math.max(0,(now-start)/params().seconds));
 pos.value=portion;update4();if(portion<1000)raf=requestAnimationFrame(next);else {pause4();pos.value=780;update4()}
 }
 raf=requestAnimationFrame(next)
 };
 dlg.addEventListener('close',()=>{pause4();result.querySelector('video')?.pause();window.drawLive?.(null)});
 live.addEventListener('error',()=>{hint.textContent='Logo fehlt · Remotion/public/kodini-logo.png prüfen'},true);
 function update4(){
 const f=Math.round(($('seconds4').value*30-1)*$('pos4').value/1000);
 $('time4').textContent=(f/30).toFixed(2)+' s · Bild '+(f+1);
 localStorage.setItem(key(),JSON.stringify(values()));localStorage.setItem('last4',tpl.value);
 redraw();
 }
 function init(reset=false){
 const gear=tpl.value==='Kodini3D';
 $('gear4').hidden=!gear;$('words4').hidden=gear;$('url4').hidden=tpl.value!=='KodiniGSAP';
 const data={...defaults,color:gear?'#edb454':tpl.value==='KodiniGSAP'?'#ffda8c':'#f6d492',...(reset?{}:JSON.parse(localStorage.getItem(key())||'{}'))};
 for(const k of ids)$(k+'4').value=data[k];update4()
 }
 for(const k of ids)$(k+'4').oninput=update4;
 tpl.onchange=()=>init();$('reset4').onclick=()=>init(true);
 function lock(value){
 if(value)pause4();play.disabled=value;busy=value;$('fields4').disabled=$('pos4').disabled=$('still4').disabled=$('movie4').disabled=value;
 $('bar4').hidden=$('stop4').hidden=!value;
 $('new4').textContent=value?'Animation läuft …':'＋ Animation erstellen'
 }
 async function api(method,p){
 const r=await fetch('/animation/'+method,p?{method:'POST',headers:{'X-Studio':'4'},body:JSON.stringify(p)}:{});
 const s=await r.json();if(!r.ok)throw Error(s.message||'Serverfehler');return s
 }
 function poll(){clearTimeout(timer);timer=setTimeout(check,800)}
 async function check(){
 const rev=revision;
 try{
 const s=await api('status');if(rev!==revision)return;if(s.state==='busy'&&s.key)job=s.key;
 lock(s.state==='busy');
 if(busy){job=s.key;msg.textContent=s.message+' · '+s.progress+' %';$('bar4').value=s.progress;poll();return}
 if(s.missing.length){msg.textContent='Fehlende Module im Remotion-Ordner: '+s.missing.join(', ');return}
 if(!s.logo&&!job)msg.textContent='Für die Logo-Vorlagen fehlt Remotion/public/kodini-logo.png.';
 if(!job||s.key!==job)return;
 job='';msg.textContent=s.message;
 if(s.state!=='done')return;
 if(s.file){
 file=s.file;let p=catalog.find(x=>x.file===file);
 if(!p){p=register({id:'file:'+file,marks:[],hidden:false});drawCards();loadMeta(p)}
 const video=document.createElement('video');video.controls=true;video.playsInline=true;video.muted=true;showOutput(video,'Fertige MP4 · Wiedergabe unten im Bild');video.src=p.src;if(dlg.open)video.play().catch(()=>{});
 $('use4').hidden=false;$('new4').textContent='MP4 bereit · Öffnen';
 }else{
 const img=new Image();img.alt='Gerendertes Einzelbild';showOutput(img,'Gerendertes Einzelbild');img.src='/animation/frame?'+s.key
 }
 }catch(e){msg.textContent='Studio-Verbindung prüfen. '+e.message;if(busy)poll()}
 }
 async function run(mode){
 if(busy)return;pause4();
 for(const el of $('fields4').querySelectorAll('input'))if(!el.reportValidity())return;
 const p=values();for(const k of ['seconds','speed','scale','pos'])p[k]=Number(p[k]);p.pos/=1000;
 revision++;lock(true);$('bar4').value=0;$('use4').hidden=true;msg.textContent='Auftrag startet …';
 try{const s=await api('start',{...p,id:tpl.value,mode});job=s.key;poll()}
 catch(e){lock(false);msg.textContent=e.message}
 }
 $('use4').onclick=()=>{const p=catalog.find(p=>p.file===file);if(p&&!p.hidden){dlg.close();show(p);$('use4').hidden=true;$('new4').textContent='＋ Animation erstellen'}else msg.textContent='Projekt bitte über Entfernte Projekte zurückholen.'};
 $('new4').onclick=()=>{v.pause();dlg.showModal();if(!result.firstChild)redraw();check()};
 $('x4').onclick=()=>dlg.close();
 $('still4').onclick=()=>run('still');$('movie4').onclick=()=>run('video');
 $('stop4').onclick=()=>api('stop',{}).then(()=>msg.textContent='Abbruch angefordert …').catch(e=>msg.textContent=e.message);
 tpl.value=localStorage.getItem('last4')||'KodiniIntro';init()
})();
