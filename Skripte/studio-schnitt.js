// Kodini Animation Studio · Studio · Verlauf (Rückgängig) und Schnitt-Editor mit Versionen
// Seit Etappe 13.3 eigene Datei (vorher Teil von studio.html). Geladen von studio.html in fester Reihenfolge.
const changes=(()=>{
 const past=[],future=[];
 let busy=false;
 function buttons(){
 for(const [id,list] of [['undo',past],['redo',future]]){
 const b=$(id);b.disabled=busy||!list.length;b.title=list.at(-1)?.label||'Kein weiterer Schritt';
 }
 }
 function add(label,apply){
 past.push({label,apply});if(past.length>100)past.shift();future.length=0;buttons()
 }
 async function run(reverse){
 const a=reverse?past:future,b=reverse?future:past,cmd=a.at(-1);
 if(!cmd||busy||drawer.open)return;
 busy=true;buttons();v.pause();document.querySelector('main').inert=true;
 try{await cmd.apply(reverse);a.pop();b.push(cmd);$('lastEdit').textContent=(reverse?'Rückgängig · ':'Wiederholt · ')+cmd.label}
 catch{$('lastEdit').textContent='Änderung fehlgeschlagen. Bitte Konsole prüfen.'}
 finally{busy=false;document.querySelector('main').inert=false;buttons()}
 }
 $('undo').onclick=()=>run(true);$('redo').onclick=()=>run(false);
 document.addEventListener('keydown',e=>{
 if($('animBox').open||drawer.open||!(e.ctrlKey||e.metaKey)||e.altKey||!['z','y'].includes(e.key.toLowerCase()))return;
 if(e.target.matches('input,textarea'))e.target.blur();
 e.preventDefault();run(e.key.toLowerCase()==='z'&&!e.shiftKey)
 });
 function project(p,before,after,label){
 add(label,async back=>{
 const value=back?before:after;
 await edit(p,'state',value);
 if(p.hidden&&current===p)show(catalog.find(x=>!x.hidden));
 else if(!p.hidden&&current!==p)show(p)
 })
 }
 buttons();return {add,project}
})();
const editor=(()=>{
 let previous,m,token=0,playing=false,ctx,original,sources=[],ready=false,saving=Promise.resolve();
 const buffers=new Map(),keys=['a','b','vi','vo','ai','ao'];
 const report=x=>$('report').textContent=x;
 const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
 const round=x=>+x.toFixed(3);
 async function post(path,data){
 const res=await fetch('/'+path,{method:'POST',headers:{'X-Studio':'3'},body:data instanceof File?data:JSON.stringify(data)});
 if(!res.ok)throw Error(path==='ton'?'Audio prüfen · maximal 10 Minuten und 100 MB. FFmpeg erforderlich.':path==='ausgabe'?'Export fehlgeschlagen. FFmpeg, FFprobe, Tondateien und Konsole prüfen.':'Projektdaten konnten nicht verarbeitet werden.');
 return res.json()
 }
 function persist(manual=false){
 if(!ready)return;
 const payload=structuredClone({id:current.id,m}),n=token;
 const before=previous,after=payload.m,p=current;
 if(JSON.stringify(before)!==JSON.stringify(after)){
 previous=after;
 changes.add(p.name+' · Schnitt & Ton',async back=>{
 await saving;
 const val=back?before:after;
 await post('sichern',{id:p.id,m:val});
 if(current!==p||!ready){show(p);return}
 const old=token;stop();
 m=structuredClone(val);previous=val;
 for(const key of buffers.keys())if(!m.tracks.some(t=>t.file===key))buffers.delete(key);
 for(const t of m.tracks)if(!buffers.has(t.file))await decode(t,old);
 rows();report('Bearbeitungsstand gespeichert.')
 })
 }
 saving=saving.then(()=>post('sichern',payload)).then(()=>{if(n===token&&manual)report('Projekt lokal gespeichert.')}).catch(()=>{if(n===token)report('Speichern fehlgeschlagen. Schreibrechte prüfen.')});
 }
 function stop(){for(const s of sources)s.stop();sources=[]}
 function audioContext(){
 if(!ctx){ctx=new AudioContext({sampleRate:48000});original=ctx.createGain();ctx.createMediaElementSource(v).connect(original).connect(ctx.destination)}
 return ctx
 }
 function schedule(){
 if(ctx)ctx.resume();
 stop();if(!ready||v.paused||v.seeking||v.readyState<3)return;
 audioContext().resume();
 for(const t of m.tracks){
 const buffer=buffers.get(t.file),delta=t.start-v.currentTime;
 if(!buffer||v.currentTime>=t.end)continue;
 const s=ctx.createBufferSource(),gain=ctx.createGain();s.buffer=buffer;s.playbackRate.value=v.playbackRate;
 s.connect(gain).connect(ctx.destination);s.mix=gain;s.track=t;
 s.start(ctx.currentTime+Math.max(0,delta)/v.playbackRate,t.offset+Math.max(0,-delta),t.end-Math.max(v.currentTime,t.start));sources.push(s)
 }
 paint()
 }
 function fade(x,y,t=v.currentTime){
 const len=m.b-m.a;
 return clamp(x?(t-m.a)/Math.min(x,len):1,0,1)*clamp(y?(m.b-t)/Math.min(y,len):1,0,1)
 }
 function rangeFor(t){
 const a=Math.max(t.start,m.a),b=Math.min(t.end,m.b),len=Math.max(0,b-a);
 return {a,b,len,i:Math.min(len,t.fi??m.ai),o:Math.min(len,t.fo??m.ao)}
 }
 function curve(r,time){
 if(!r.len||time<r.a||time>r.b)return 0;
 return (r.i?Math.min(1,(time-r.a)/r.i):1)*(r.o?Math.min(1,(r.b-time)/r.o):1)
 }
 function paint(){
 if(!ready)return;
 const t=v.currentTime;
 if(playing&&t>=m.b){if(v.loop){v.currentTime=m.a;return}playing=false;v.pause()}
 const inside=t>=m.a&&t<=m.b;
 v.style.filter='brightness('+(inside?fade(m.vi,m.vo):1)+')';
 const f=inside?fade(m.ai,m.ao):1;
 if(original)original.gain.value=m.g*f;
 for(const s of sources)s.mix.gain.value=s.track.g*(inside?curve(rangeFor(s.track),t):1)*(v.muted?0:v.volume);
 for(const c of $('tracks').querySelectorAll('canvas'))c.style.backgroundImage='linear-gradient(90deg,transparent calc('+100*t/d+'% - 1px),var(--gold) '+100*t/d+'%,transparent calc('+100*t/d+'% + 1px))'
 }
 function wave(c,t){
 const p=c.getContext('2d'),w=c.width,h=c.height;
 p.clearRect(0,0,w,h);p.fillStyle='#369e962a';p.fillRect(w*m.a/d,0,w*(m.b-m.a)/d,h);
 const buf=buffers.get(t.file);if(!buf)return;
 const x=w*t.start/d,L=w*(t.end-t.start)/d;
 p.fillStyle='#35b9ac55';p.fillRect(x,0,L,h);p.fillStyle='#40bbb4';
 const r=rangeFor(t),peaks=buf.peaks;
 const box=c.parentElement;
 for(const k of ['fi','fo']){
 const input=box.querySelector('.'+k);
 if(input!==document.activeElement)input.value=t[k]??'';
 input.placeholder=String(round(k==='fi'?r.i:r.o))
 }
 box.querySelector('.effective').textContent=r.len?'Aktiv · Ein '+round(r.i)+' s · Aus '+round(r.o)+' s'+(r.i+r.o>r.len?' · Blenden überlappen':''):'Keine Überlappung mit dem Video';
 for(let i=0;i<L;i++){
 const from=Math.floor((t.offset+i*d/w)*buf.sampleRate/128),to=Math.ceil((t.offset+(i+1)*d/w)*buf.sampleRate/128);
 let high=0;for(let j=from;j<to&&j<peaks.length;j++)high=Math.max(high,peaks[j]);
 const time=(x+i)*d/w;
 const gain=time>=m.a&&time<=m.b?curve(r,time):.22;
 const height=Math.max(1.5,high*(h-6))*gain;p.fillRect(x+i,(h-height)/2,1,height)
 }
 const {a:lo,b:hi,len:duration,i:fi,o:fo}=r;
 const gold=getComputedStyle(document.body).getPropertyValue('--gold').trim();
 function envelope(begin,end){
 const l=Math.max(begin,t.start)*w/d,r=Math.min(end,t.end)*w/d;
 if(r<=l)return;
 p.save();p.fillStyle=gold;p.globalAlpha=.09;p.fillRect(l,0,r-l,h);p.globalAlpha=1;
 p.strokeStyle=gold;p.lineWidth=2.4;
 for(const side of [-1,1]){
 p.beginPath();
 const steps=Math.ceil(r-l);
 for(let k=0;k<=steps;k++){
 const px=l+(r-l)*k/steps;
 p.lineTo(px,h/2+side*(h/2-3)*curve(rangeFor(t),clamp(px*d/w,lo,hi)))
 }
 p.stroke()
 }
 p.setLineDash([4,4]);p.lineWidth=1.5;p.globalAlpha=.8;
 for(const at of [l,r]){p.beginPath();p.moveTo(at,0);p.lineTo(at,h);p.stroke()}
 p.restore()
 }
 if(duration&&fi+fo>=duration)envelope(lo,hi);
 else{if(fi)envelope(lo,lo+fi);if(fo)envelope(hi-fo,hi)}
 p.fillStyle='#efbc65';for(const xx of [x,x+L])p.fillRect(clamp(xx-4,0,w-8),0,8,h);
 const left=Math.max(m.a,t.start),right=Math.min(m.b,t.end);
 c.parentElement.querySelector('.summary').textContent=right>left?'Im Export '+(left-m.a).toFixed(3)+' – '+(right-m.a).toFixed(3)+' s · Dauer '+(right-left).toFixed(3)+' s':'Außerhalb der Auswahl · stumm im Export';
 }
 async function decode(t,n){
 const r=await fetch('/ton/'+t.file);if(!r.ok)throw Error('Tondatei fehlt');
 const buf=await audioContext().decodeAudioData(await r.arrayBuffer());
 if(n!==token)return;
 const a=buf.getChannelData(0),b=buf.getChannelData(buf.numberOfChannels-1);
 const peaks=buf.peaks=new Float32Array(Math.ceil(a.length/128));
 for(let i=0;i<a.length;i++){let j=Math.floor(i/128);peaks[j]=Math.max(peaks[j],Math.abs(a[i]),Math.abs(b[i]))}
 t.offset??=0;t.end??=Math.min(d,t.start+buf.duration-t.offset);
 buffers.set(t.file,buf)
 }
 function refreshWaves(){
 const len=m.b-m.a;
 const label=[m.ai?'↗ Einblenden '+round(Math.min(m.ai,len))+' s':'',m.ao?'↘ Ausblenden '+round(Math.min(m.ao,len))+' s':''].filter(Boolean).join('   ·   ');
 $('fadeInfo').textContent=label;
 $('tracks').querySelectorAll('canvas').forEach((c,i)=>wave(c,m.tracks[i]))
 }
 for(const k of ['ai','ao'])$(k).oninput=()=>{
 if(!ready)return;
 m[k]=clamp(+$(k).value,0,d);refreshWaves();paint()
 };
 function sync(){
 for(const k of keys){$(k).value=round(m[k]);$(k).min=0;$(k).max=d}
 $('g').value=m.g*100;$('og').textContent=Math.round(m.g*100)+' %';
 $('length3').textContent=(m.b-m.a).toFixed(3)+' s';
 $('left3').style.left=$('region').style.left=m.a/d*100+'%';$('right3').style.left=m.b/d*100+'%';$('region').style.width=(m.b-m.a)/d*100+'%';
 refreshWaves();paint()
 }
 function drag(e,fn){
 e.preventDefault();e.stopPropagation();v.pause();playing=false;
 const target=e.currentTarget;target.setPointerCapture(e.pointerId);
 target.onpointermove=ev=>fn(ev.clientX);target.onlostpointercapture=()=>{target.onpointermove=null;persist()}
 }
 function rows(){
 $('tracks').replaceChildren();$('add3').disabled=m.tracks.length>=8;
 for(const t of m.tracks){
 const box=el('div',null,'track');
 box.innerHTML='<div class=row><em></em><small class=summary></small><div class=grow></div><label>Pegel <input type=range min=0 max=100><span></span></label><button>Entfernen</button></div><canvas width=1800 height=80 title="Mitte ziehen zum Verschieben · Goldene Ränder ziehen zum Kürzen"></canvas><div class=row><label>Audio von (s) <input type=number step=.001 min=0></label><button>Start am Abspielkopf</button><label>bis (s) <input type=number step=.001 min=0></label><button>Ende am Abspielkopf</button><label>Datei ab (s) <input type=number step=.001 min=0></label><button>In Auswahl legen</button><button>Zurücksetzen</button></div><div class=row><em>Spurblenden</em><label>Einblenden (s) <input class=fi type=number min=0 step=.1></label><label>Ausblenden (s) <input class=fo type=number min=0 step=.1></label><button class=defaults>Standard übernehmen</button><small class=effective></small></div>';
 const [g,start,end,offset]=box.querySelectorAll('input'),[del,here,there,fit,reset]=box.querySelectorAll('button'),c=box.querySelector('canvas');
 const buf=buffers.get(t.file),duration=buf?.duration||d;
 box.querySelector('em').textContent=t.name+(buf?'':' · Datei fehlt');
 function draw(){
 start.value=round(t.start);end.value=round(t.end);offset.value=round(t.offset);
 wave(c,t);
 }
 for(const k of ['fi','fo']){
 const input=box.querySelector('.'+k);
 input.oninput=()=>{if(input.value==='')delete t[k];else t[k]=clamp(+input.value,0,d);draw();paint()};
 input.onchange=()=>{input.value=t[k]??'';persist()}
 }
 box.querySelector('.defaults').onclick=()=>{delete t.fi;delete t.fo;draw();paint();persist()};
 function adjust(kind,x,commit=true){
 const gap=Math.min(.001,d,duration);
 if(kind==='offset')t.offset=clamp(x,0,duration-gap);
 if(kind==='start')t.start=clamp(x,0,d-gap);
 if(kind==='end')t.end=x;
 if(kind==='fit'||kind==='reset'){t.start=kind==='fit'?m.a:0;t.end=kind==='fit'?m.b:d;t.offset=0}
 t.end=clamp(t.end,t.start+gap,Math.min(d,t.start+duration-t.offset));
 draw();schedule();if(commit)persist()
 }
 for(const [node,key] of [[start,'start'],[end,'end'],[offset,'offset']])node.onchange=()=>adjust(key,+node.value);
 here.onclick=()=>adjust('start',v.currentTime);there.onclick=()=>adjust('end',v.currentTime);
 fit.onclick=()=>adjust('fit');reset.onclick=()=>adjust('reset');
 g.value=t.g*100;g.oninput=()=>{t.g=g.value/100;box.querySelector('span').textContent=g.value+' %';paint()};g.oninput();g.onchange=()=>persist();
 del.onclick=()=>{m.tracks=m.tracks.filter(x=>x!==t);buffers.delete(t.file);rows();schedule();persist()};
 c.onpointerdown=e=>{
 const begin=t.start,last=t.end,width=c.clientWidth,len=last-begin,pos=e.offsetX;
 const side=Math.abs(pos-last/d*width)<10?'end':Math.abs(pos-begin/d*width)<10?'start':'move';
 drag(e,x=>{const dx=(x-e.clientX)/width*d;
 if(side==='move'){t.start=clamp(round(begin+dx),0,d-len);t.end=t.start+len;draw()}
 else adjust(side,side==='end'?round(last+dx):Math.min(last-.001,round(begin+dx)),false)
 })};
 $('tracks').append(box);draw()
 }
 sync()
 }
 function change(k,x){
 const gap=Math.min(.01,d/2);
 m[k]=k==='a'?clamp(x,0,m.b-gap):k==='b'?clamp(x,m.a+gap,d):clamp(x,0,d);
 sync()
 }
 for(const k of keys)$(k).onchange=()=>{change(k,+$(k).value);persist()};
 for(const [id,k] of [['left3','a'],['right3','b']])$(id).onpointerdown=e=>{
 const r=$('strip').getBoundingClientRect();drag(e,x=>{change(k,round((x-r.left)/r.width*d));jump(m[k])})};
 $('strip').onpointerdown=e=>jump((e.clientX-$('strip').getBoundingClientRect().left)/$('strip').clientWidth*d);
 $('in3').onclick=()=>{change('a',v.currentTime);persist()};
 $('out3').onclick=()=>{change('b',v.currentTime);persist()};
 $('all3').onclick=()=>{m.a=0;m.b=d;sync();persist()};
 $('g').oninput=e=>{m.g=e.target.value/100;sync()};$('g').onchange=()=>persist();
 $('preview').onclick=()=>{audioContext().resume();fresh=false;v.currentTime=m.a;playing=true;v.play().catch(()=>report('Wiedergabe bitte erneut starten.'))};
 $('store3').onclick=()=>persist(true);
 $('add3').onclick=()=>$('audio3').click();
 $('audio3').onchange=async e=>{
 const f=e.target.files[0],n=token;e.target.value='';if(!f||!ready)return;
 v.pause();$('add3').disabled=true;report('Tonspur wird vorbereitet …');
 try{
 const t={...await post('ton',f),name:f.name,g:.7,start:m.a};
 if(n!==token)return;await decode(t,n);if(n!==token)return;
 t.end=Math.min(t.end,m.b);m.tracks.push(t);rows();persist();report('Spur hinzugefügt. Wellenform ziehen oder Startzeit eingeben.')
 }catch(err){if(n===token)report(err.message)}finally{if(n===token)$('add3').disabled=m.tracks.length>=8}
 };
 $('render3').onclick=async()=>{
 if(!ready)return;
 v.pause();persist();$('render3').disabled=true;report('MP4 wird erstellt …');
 try{const file=await post('ausgabe',{id:current.id,m});report('Gespeichert unter '+file)}
 catch(err){report(err.message)}finally{$('render3').disabled=false}
 };
 for(const ev of ['playing','seeked','ratechange'])v.addEventListener(ev,schedule);
 for(const ev of ['waiting','seeking','pause'])v.addEventListener(ev,stop);
 document.addEventListener('click',()=>{if(ctx?.state==='suspended')ctx.resume()},true);
 v.addEventListener('play',()=>{audioContext().resume();paint()});
 v.addEventListener('pause',()=>playing=false);
 v.addEventListener('volumechange',paint);
 function reset(){token++;ready=playing=false;stop();buffers.clear();v.style.filter='';if(original)original.gain.value=1;$('cut').inert=true;$('cut').ariaBusy='true';$('tracks').replaceChildren();report('')}
 async function load(){
 const n=token,id=current.id;
 try{
 await saving;const data=await post('laden',{id});if(n!==token)return;
 m=data||{a:0,b:d,vi:0,vo:0,ai:0,ao:0,g:1,tracks:[]};
 for(const t of m.tracks){try{await decode(t,n)}catch{report('Tondatei fehlt. Betroffene Spur vor Export entfernen.')}if(n!==token)return}
 previous=structuredClone(m);ready=true;$('cut').inert=false;$('cut').ariaBusy='false';rows();schedule()
 }catch(err){if(n===token)report(err.message)}
 }
 // Etappe 6.2 · Schnittversionen: der Server bewahrt frühere Stände auf.
 // Wiederherstellen läuft über persist() und damit über Strg+Z umkehrbar.
 async function history(){
 if(!ready)throw Error('Projekt wird noch geladen.');
 await saving;return post('versionen',{id:current.id})
 }
 async function restoreVersion(t){
 if(!ready)throw Error('Projekt wird noch geladen.');
 await saving;const n=token,val=await post('version',{id:current.id,t});
 if(n!==token)return false;
 stop();m=structuredClone(val);
 for(const key of buffers.keys())if(!m.tracks.some(x=>x.file===key))buffers.delete(key);
 for(const x of m.tracks)if(!buffers.has(x.file)){try{await decode(x,n)}catch{report('Tondatei fehlt. Betroffene Spur vor Export entfernen.')}if(n!==token)return false}
 rows();persist();report('Version wiederhergestellt · Strg+Z nimmt es zurück.');return true
 }
 return {load,reset,paint,refreshWaves,history,restoreVersion}
})();
$('versions3').onclick=async()=>{
 const box=dialog('Versionen · '+current.name);
 box.append(el('p','Frühere Stände dieses Schnitts. Das Studio legt höchstens alle 5 Minuten einen Stand ab und behält die letzten 30.','muted'));
 let list;
 try{list=await editor.history()}catch(e){box.append(el('p',e.message||'Versionen nicht verfügbar. Studio neu starten.'));return}
 if(!list.length){box.append(el('p','Noch keine früheren Stände. Sie entstehen beim Bearbeiten automatisch.'));return}
 for(const x of list){
 const row=el('div','','row'),info=el('span',new Date(x.t).toLocaleString('de-CH',{dateStyle:'medium',timeStyle:'short'})+' · '+(x.b-x.a).toFixed(2)+' s · '+x.spuren+' Tonspur'+(x.spuren===1?'':'en'),'grow');
 row.append(info,action('Wiederherstellen',async e=>{e.target.disabled=true;try{if(await editor.restoreVersion(x.t))drawer.close()}catch(err){e.target.disabled=false;box.append(el('p',err.message))}}));
 box.append(row)
 }
};
