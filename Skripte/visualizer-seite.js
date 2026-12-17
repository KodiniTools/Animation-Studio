'use strict';
// Kodini Animation Studio · Audio Visualizer · gesamte Bedienoberfläche
// Seit Etappe 13.3 eigene Datei (vorher Teil von visualizer.html). Geladen von visualizer.html in fester Reihenfolge.
/*
 * Kodini Animation Studio · Etappe 7.3 · Audio Visualizer
 * Rechnen: audio7.js (Analysespur), reaktion71.js (Regeln). Zeichnen: arten71.js,
 * für die Arten der Grafikkarte gpu72.js mit den Shadern aus shader72.js.
 * Diese Datei: Oberfläche, Bildspeicher, Wiedergabe, Export.
 * zeichne(c, t) hängt nur von Zeit und Einstellungen ab. Vorschau, Scrubben und
 * MP4-Export liefern deshalb dasselbe Bild.
 */
const $=id=>document.getElementById(id);
if(!self.Audio7||!self.Reaktion71||!self.Arten71||!self.Gpu72||!self.Shader72){$('status').textContent='audio7.js, reaktion71.js, arten71.js, gpu72.js oder shader72.js fehlt. Alle Dateien aus dem ZIP kopieren, Studio neu starten und Strg+F5 drücken.';$('status').className='bad';throw Error('Modul fehlt')}
const A=Audio7,R=Reaktion71,V=Arten71,G=Gpu72,SH=Shader72,KEY='kodini-visualizer70';
$('brand').src='/ressourcen/kodini-logo.webp';
const cv=$('cv'),ctx=cv.getContext('2d',{willReadFrequently:true});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const komma=(x,n=1)=>x.toFixed(n).replace('.',',');

// ───────── Zustand ─────────
const start0={ton:null,name:'',a:{start:0,dauer:30,ein:0,aus:0},snap:true,fadeImg:true,beat:50,beatFx:true,c1:'#ffb347',c2:'#ffe9b8',bg1:'#0b0a10',bg2:'#231405',count:48,gain:100,mirror:true,
 art:'balken',vorlage:'gold',bgDim:40,logoPos:'unten-rechts',logoSize:18,coverPos:'mitte',coverSize:38,titel:'',interpret:'',textPos:'unten-links',textSize:100,textFarbe:'#ffffff',textAb:0,funken:false,reflexe:false,kamera:'aus',regeln:R.standard(),halb:false,format:'quer',aufl:1};
let S=structuredClone(start0);
let buf=null,mono=null,spur=null,beatList=[],total=0,huellen=null,spitze=1;
const bilder={bg:null,logo:null,cover:null},bildNamen={bg:'',logo:'',cover:''};
let pos=0,playing=false,audio=null,source=null,t0=0,raf=0,busy=false,running=false;

function note(text,bad=false){$('status').textContent=text;$('status').className=bad?'bad':''}
function remember(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}}
function recall(){
 try{
  const p=JSON.parse(localStorage.getItem(KEY)||'null');
  if(!p||typeof p!=='object')return;
  const farbe=c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c);
  for(const k of ['c1','c2','bg1','bg2'])if(farbe(p[k]))S[k]=p[k];
  for(const k of ['snap','fadeImg','beatFx','mirror'])if(typeof p[k]==='boolean')S[k]=p[k];
  if([24,32,48,64].includes(p.count))S.count=p.count;
  if(Number.isFinite(p.gain))S.gain=clamp(Math.round(p.gain/5)*5,40,200);
  if(Number.isFinite(p.beat))S.beat=clamp(Math.round(p.beat),0,100);
  if(p.a&&typeof p.a==='object')for(const k of ['start','dauer','ein','aus'])if(Number.isFinite(p.a[k]))S.a[k]=p.a[k];
  // Etappe 7.1 · Einstellungen aus 7.0 kennen diese Felder noch nicht und behalten die Vorgaben.
  const eins=(k,liste)=>{if(liste.some(x=>x.id===p[k]))S[k]=p[k]};
  const zahl=(k,min,max)=>{if(Number.isFinite(p[k]))S[k]=clamp(p[k],min,max)};
  eins('art',V.ARTEN);eins('logoPos',V.BILD_POSITIONEN);eins('coverPos',V.BILD_POSITIONEN);eins('textPos',V.TEXT_POSITIONEN);eins('kamera',V.KAMERAS);
  zahl('bgDim',0,90);zahl('logoSize',5,60);zahl('coverSize',10,70);zahl('textSize',60,160);zahl('textAb',0,60);
  for(const k of ['funken','reflexe','halb'])if(typeof p[k]==='boolean')S[k]=p[k];
  // Etappe 7.3 · Format und Auflösung
  eins('format',V.FORMATE);if(p.aufl===2)S.aufl=2;
  for(const k of ['titel','interpret'])if(typeof p[k]==='string')S[k]=p[k].slice(0,120);
  if(farbe(p.textFarbe))S.textFarbe=p.textFarbe;
  const gold=V.VORLAGEN.gold;
  S.vorlage=Object.hasOwn(V.VORLAGEN,p.vorlage)||p.vorlage==='eigene'?p.vorlage:(S.c1===gold.farben[0][0]&&S.c2===gold.farben[0][1]?'gold':'eigene');
  S.regeln=R.pruefen(p.regeln);
  if(typeof p.ton==='string'&&/^[a-f0-9-]{36}\.wav$/.test(p.ton)){S.ton=p.ton;S.name=typeof p.name==='string'?p.name.slice(0,120):''}
 }catch{}
}

// ───────── Zeichnen ─────────
const K={A,R,S,spur:null,beats:[],mono:null,rate:A.SAMPLE_RATE,spitze:1,huellen:null,bilder,gpu:null,G,gpuSpeicher:G.speicher(),halb:false,gpuFehlt:false,q:1};
// Etappe 7.3 · Masse des gewählten Formats; exportQ ist der Massstab des laufenden Exports (2 = 4K).
const masse=()=>V.format(S.format);let exportQ=1;
const pixelText=q=>{const f=masse();return f.w*q+' × '+f.h*q};
// Etappe 7.2 · unsichtbare WebGL2-Fläche für die Arten der Gruppe „Grafikkarte“
const gpu=G.flaeche(SH,{melde:ereignis=>{
 if(ereignis==='verloren')note('Der Browser hat die Grafikkarte abgeschaltet. Die Vorschau baut sich beim nächsten Klick neu auf.',true);
 else note('Die Grafikkarte ist wieder verfügbar.');
 gpuStand();
}});
K.gpu=gpu;
const istGpu=id=>V.ARTEN.some(x=>x.gpu&&x.id===id);
/** Sperrt Arten, die diese Grafikkarte nicht rechnen kann, und sagt warum. */
function gpuStand(){
 for(const o of $('art').options)if(istGpu(o.value))o.disabled=!gpu.kann(o.value);
 const n=$('gpuNote'),fehler=[...gpu.gesperrt.keys()].map(id=>V.ARTEN.find(x=>x.id===id).name);
 let text='';
 if(!gpu.ok)text=(gpu.grund||'WebGL2 ist nicht verfügbar.')+' Die Arten der Gruppe „Grafikkarte“ sind deshalb gesperrt.';
 else if(fehler.length)text='Gesperrt, weil der Shader auf dieser Grafikkarte nicht läuft: '+fehler.join(', ')+'.';
 if(istGpu(S.art)&&!gpu.kann(S.art)&&!gpu.verloren)text+=(text?' ':'')+'Die gewählte Art zeigt so lange Spectrum Bars.';
 n.textContent=text;n.hidden=!text;
}
/**
 * Zeichnet das Bild zur Zeit t (Sekunden ab Beginn des Ausschnitts).
 * Ohne Zustand zwischen den Bildern: gleiche Zeit, gleiches Bild (arten71.js).
 */
function zeichne(c,t){
 K.halb=S.halb&&playing&&!running;K.gpuFehlt=false;gpu.erholen=!running;K.q=running?exportQ:1;
 K.S=S;K.spur=spur;K.beats=beatList;K.mono=mono;K.rate=buf?buf.sampleRate:A.SAMPLE_RATE;K.spitze=spitze;K.huellen=huellen;
 V.bild(c,t,K);
}

// ───────── Anzeige ─────────
const meter=$('meter');
A.BEREICHE.forEach(b=>{const l=document.createElement('div');l.textContent=b.name;const s=document.createElement('span'),i=document.createElement('i');s.append(i);meter.append(l,s)});
const meterBars=[...meter.querySelectorAll('i')];
function show(){
 zeichne(ctx,pos);
 const d=S.a.dauer;
 $('clock').textContent=A.zeitText(pos)+' / '+A.zeitText(d);
 if(document.activeElement!==$('scrub')||playing)$('scrub').value=pos;
 const b=spur?A.baender(spur,S.a.start+pos):null;
 meterBars.forEach((el,i)=>el.style.width=(b?b[i]*100:0).toFixed(1)+'%');
 const rv=huellen?R.werte(huellen,S.a.start+pos):null;
 ruleBars.forEach((el,i)=>el.style.width=(rv?clamp(rv[i],0,1)*100:0).toFixed(1)+'%');
 if(total)$('head').style.left=((S.a.start+pos)/total*100)+'%';
}
function layout(){
 const a=S.a,ok=!!spur&&!busy,fm=masse();
 // Etappe 7.3 · Vorschau im gewählten Format (immer Full HD, 4K rechnet nur der Export)
 if(!running&&(cv.width!==fm.w||cv.height!==fm.h)){cv.width=fm.w;cv.height=fm.h}
 const st=$('stage').style;st.aspectRatio=fm.w+' / '+fm.h;st.width='min(100%,calc((100vh - 400px)*'+fm.w+'/'+fm.h+'))';st.minWidth='min(100%,'+Math.round(420*Math.min(1,fm.w/fm.h))+'px)';
 $('format').value=S.format;$('aufl').value=S.aufl;
 $('formatInfo').textContent='MP4 mit '+pixelText(S.aufl)+' Pixeln.'+(S.aufl===2?' Die Vorschau zeigt Full HD, der Export rechnet in 4K und braucht etwa viermal so lange.':'');
 for(const id of ['play','scrub','len','begin','fin','fout','beatSens','anfang95','rueck95','stopp95','vor95','schleife95','voll95'])$(id).disabled=!ok;
 $('mp4').disabled=!ok;
 $('scrub').max=a.dauer;$('len').value=a.dauer;$('len').max=total?Math.min(A.DAUER_MAX,Math.floor(total)):A.DAUER_MAX;
 if(document.activeElement!==$('begin'))$('begin').value=a.start.toFixed(2);
 $('begin').max=total?Math.max(0,total-a.dauer).toFixed(2):0;
 $('fin').value=a.ein;$('fout').value=a.aus;$('inText').textContent=komma(a.ein)+' s';$('outText').textContent=komma(a.aus)+' s';
 $('snap').checked=S.snap;$('fadeImg').checked=S.fadeImg;$('beatFx').checked=S.beatFx;$('mirror').checked=S.mirror;
 $('beatSens').value=S.beat;$('beatText').textContent=S.beat+' %';
 for(const k of ['c1','c2','bg1','bg2','textFarbe','art','vorlage','logoPos','coverPos','textPos','kamera','bgDim','logoSize','coverSize','textSize','textAb'])$(k).value=S[k];
 for(const k of ['titel','interpret'])if(document.activeElement!==$(k))$(k).value=S[k];
 $('funken').checked=S.funken;$('reflexe').checked=S.reflexe;
 $('halb').checked=S.halb;$('halbRow').hidden=!istGpu(S.art)||!gpu.kann(S.art);gpuStand();
 $('dimText').textContent=S.bgDim+' %';$('logoText').textContent=S.logoSize+' %';$('coverText').textContent=S.coverSize+' %';$('textText').textContent=S.textSize+' %';
 $('mirrorRow').hidden=S.art!=='balken';$('countRow').hidden=S.art!=='balken'&&S.art!=='kreis';
 for(const [k,name] of [['bg','Hintergrund'],['logo','Logo'],['cover','Cover']]){$(k+'Name').textContent=name+': '+(bilder[k]?bildNamen[k]:'keines');$(k+'Drop').hidden=!bilder[k]}
 rulesShow();
 $('count').value=S.count;$('gain').value=S.gain;$('gainText').textContent=S.gain+' %';
 for(const bt of $('lengths').children){const v=+bt.dataset.s;bt.classList.toggle('on',v===a.dauer);bt.setAttribute('aria-pressed',v===a.dauer);bt.disabled=!ok||(total>0&&v>Math.floor(total))}
 $('waveBox').hidden=$('waveHint').hidden=!spur;$('drop').hidden=!!spur||busy;
 $('track').textContent=spur?S.name+' · '+A.zeitText(total):'';
 $('bpm').textContent=spur&&spur.bpm?komma(spur.bpm)+' BPM':'';
 $('pick').textContent=spur?'Andere Musik':'Musik importieren';
 if(total){
  const sel=$('sel');sel.style.left=(a.start/total*100)+'%';sel.style.width=(a.dauer/total*100)+'%';
  $('fadeIn').style.width=(a.ein/a.dauer*100)+'%';$('fadeOut').style.width=(a.aus/a.dauer*100)+'%';
  const w=$('wave');w.setAttribute('aria-valuemax',Math.max(0,total-a.dauer).toFixed(1));w.setAttribute('aria-valuenow',a.start.toFixed(1));w.setAttribute('aria-valuetext','Beginn '+A.zeitText(a.start)+', Dauer '+a.dauer+' Sekunden');
 }
 if(spur){
  const inside=beatList.filter(x=>x.t>=a.start&&x.t<a.start+a.dauer).length;
  $('beatInfo').textContent=inside+' Beats im Ausschnitt · '+beatList.length+' im ganzen Stück'+(spur.bpm?' · '+komma(spur.bpm)+' BPM':' · Tempo nicht eindeutig');
 }else $('beatInfo').textContent='Noch keine Analyse.';
 $('info').textContent=(V.ARTEN.find(x=>x.id===S.art)||V.ARTEN[0]).name+(spur?' · '+pixelText(S.aufl)+' · '+a.dauer+' s':'');
 show();
}
let hull=null;
function wave(){
 const c=$('wave'),box=$('waveBox');if(!mono||box.hidden)return;
 const dpr=Math.min(2,devicePixelRatio||1),w=Math.max(50,Math.round(box.clientWidth*dpr)),h=Math.round(96*dpr);
 if(c.width!==w||c.height!==h||!hull){c.width=w;c.height=h;hull=A.huellkurve(mono,w)}
 const g=c.getContext('2d'),css=getComputedStyle(document.body),strip=16*dpr,mid=(h-strip)/2;
 g.clearRect(0,0,w,h);g.fillStyle=css.getPropertyValue('--wave');
 for(let x=0;x<w;x++){const lo=hull[x*2],hi=hull[x*2+1];g.fillRect(x,mid-hi*mid*.94,1,Math.max(1,(hi-lo)*mid*.94))}
 g.fillStyle=css.getPropertyValue('--line');g.fillRect(0,h-strip,w,1);
 g.fillStyle=css.getPropertyValue('--gold');
 for(const b of beatList)g.fillRect(Math.round(b.t/total*w),h-strip+3*dpr,Math.max(1,dpr),(4+8*b.s)*dpr);
}
function huellenNeu(){huellen=spur?R.huellen(spur,beatList,S.regeln):null}
function beatsNeu(){beatList=spur?A.beats(spur,S.beat/100):[];huellenNeu();wave()}

// ───────── Ausschnitt ─────────
function setCut(change,snap=false){
 if(!total)return;
 const wasPlaying=playing;pause();
 const w={...S.a,...change};
 if(snap&&S.snap&&beatList.length&&change.start!=null){
  let best=null;for(const b of beatList)if(best===null||Math.abs(b.t-w.start)<Math.abs(best-w.start))best=b.t;
  if(best!==null&&Math.abs(best-w.start)<.25)w.start=best;
 }
 const n=A.ausschnitt(w,total);
 S.a={start:n.start,dauer:n.dauer,ein:n.ein,aus:n.aus};
 pos=clamp(pos,0,S.a.dauer);if(change.start!=null||change.dauer!=null)pos=0;
 remember();layout();if(wasPlaying)play();
}
A.DAUERN.forEach(s=>{const b=document.createElement('button');b.textContent=s+' s';b.dataset.s=s;b.className='grow';b.disabled=true;b.onclick=()=>setCut({dauer:s});$('lengths').append(b)});
$('len').onchange=()=>setCut({dauer:+$('len').value||S.a.dauer});
$('begin').onchange=()=>setCut({start:+$('begin').value||0});
$('fin').oninput=()=>setCut({ein:+$('fin').value});
$('fout').oninput=()=>setCut({aus:+$('fout').value});
{
 const box=$('waveBox');let grab=null;
 const at=e=>{const r=box.getBoundingClientRect();return clamp((e.clientX-r.left)/r.width,0,1)*total};
 box.onpointerdown=e=>{
  if(!spur||busy||e.button)return;
  const t=at(e),inside=t>=S.a.start&&t<=S.a.start+S.a.dauer;
  grab=inside?t-S.a.start:S.a.dauer/2;box.setPointerCapture(e.pointerId);
  if(!inside)setCut({start:t-grab});
 };
 box.onpointermove=e=>{if(grab!==null)setCut({start:at(e)-grab})};
 box.onpointerup=box.onpointercancel=e=>{if(grab===null)return;grab=null;setCut({start:S.a.start},true)};
 $('wave').onkeydown=e=>{
  if(!spur||busy)return;
  const step=e.shiftKey?1:.1;
  if(e.key==='ArrowLeft')setCut({start:S.a.start-step});
  else if(e.key==='ArrowRight')setCut({start:S.a.start+step});
  else if(e.key==='Home')setCut({start:0});
  else if(e.key==='End')setCut({start:total});
  else return;
  e.preventDefault();
 };
}

// ───────── Wiedergabe ─────────
function context(){return audio||(audio=new AudioContext({sampleRate:A.SAMPLE_RATE}))}
function tick(){
 if(!playing)return;
 pos=clamp(audio.currentTime-t0,0,S.a.dauer);
 if(pos>=S.a.dauer){pause();pos=0;show();if(P95.schleife)play();return}
 show();raf=requestAnimationFrame(tick);
}
function play(){
 if(!buf||busy||playing)return;
 const a=S.a,ac=context();ac.resume();
 if(pos>=a.dauer-.02)pos=0;
 const now=ac.currentTime+.03;t0=now-pos;
 const node=ac.createGain(),g=node.gain,out=a.dauer-a.aus;
 g.setValueAtTime(A.blende(pos,a.dauer,a.ein,a.aus),now);
 if(a.ein>0&&pos<a.ein)g.linearRampToValueAtTime(1,t0+a.ein);
 if(a.aus>0){if(pos<out)g.setValueAtTime(1,t0+out);g.linearRampToValueAtTime(0,t0+a.dauer)}
 source=ac.createBufferSource();source.buffer=buf;source.connect(node).connect(ausgang95());
 source.start(now,a.start+pos,a.dauer-pos);
 playing=true;$('play').textContent='❚❚';$('play').setAttribute('aria-label','Anhalten');
 raf=requestAnimationFrame(tick);
}
function pause(){
 if(!playing)return;
 playing=false;cancelAnimationFrame(raf);
 try{source.stop()}catch{}source.disconnect();source=null;
 $('play').textContent='▶';$('play').setAttribute('aria-label','Abspielen');
}
$('play').onclick=()=>playing?pause():play();
$('scrub').oninput=()=>{const was=playing;pause();pos=clamp(+$('scrub').value,0,S.a.dauer);show();if(was)play()};
// Etappe 9.5 · Steuerung des Players. Lautstärke, Stumm und Wiederholen gelten nur für die Vorschau, nie für das MP4.
const PKEY95='kodini-visualizer-player95',P95={laut:1,stumm:false,schleife:false};
try{const p=JSON.parse(localStorage.getItem(PKEY95)||'null');if(p&&typeof p==='object'){if(Number.isFinite(p.laut))P95.laut=clamp(p.laut,0,1);P95.stumm=p.stumm===true;P95.schleife=p.schleife===true}}catch{}
let aus95=null;
/** Gemeinsamer Ausgang der Vorschau mit der Lautstärke des Players. */
function ausgang95(){const ac=context();if(!aus95){aus95=ac.createGain();aus95.connect(ac.destination)}aus95.gain.value=P95.stumm?0:P95.laut;return aus95}
function player95(sichern){
 const still=P95.stumm||P95.laut===0;
 $('laut95').value=Math.round(P95.laut*100);
 $('stumm95').setAttribute('aria-pressed',P95.stumm);$('stumm95').setAttribute('aria-label',P95.stumm?'Ton an':'Ton aus');
 $('welle95').toggleAttribute('hidden',still);$('kreuz95').toggleAttribute('hidden',!still);
 $('schleife95').setAttribute('aria-pressed',P95.schleife);
 if(aus95)aus95.gain.value=P95.stumm?0:P95.laut;
 if(sichern)try{localStorage.setItem(PKEY95,JSON.stringify(P95))}catch{}
}
/** Springt im Ausschnitt an die Stelle t (Sekunden). Läuft die Wiedergabe, läuft sie dort weiter. */
function springe95(t){
 if(!spur||busy)return;
 const was=playing;pause();pos=clamp(t,0,S.a.dauer);show();
 if(was&&pos<S.a.dauer-.02)play();
}
function stopp95(){if(!spur||busy)return;pause();pos=0;show()}
function voll95(){if(document.fullscreenElement)document.exitFullscreen();else $('stage').requestFullscreen?.().catch(()=>note('Vollbild ist hier nicht verfügbar.',true))}
$('anfang95').onclick=()=>springe95(0);$('rueck95').onclick=()=>springe95(pos-5);$('vor95').onclick=()=>springe95(pos+5);$('stopp95').onclick=stopp95;
$('schleife95').onclick=()=>{P95.schleife=!P95.schleife;player95(true)};
$('stumm95').onclick=()=>{P95.stumm=!P95.stumm;if(!P95.stumm&&P95.laut===0)P95.laut=.5;player95(true)};
$('laut95').oninput=()=>{P95.laut=clamp(+$('laut95').value/100,0,1);P95.stumm=false;player95(true)};
$('voll95').onclick=voll95;$('stage').ondblclick=()=>{if(spur&&!busy)voll95()};
player95(false);
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,select,button,dialog,a,textarea')||!spur||busy)return;
 // In der Wellenform verschieben die Pfeiltasten den Ausschnitt (siehe oben), dort gilt nur die Leertaste.
 if(e.target.closest('#wave')&&e.code!=='Space')return;
 const schritt=e.shiftKey?1:5;
 if(e.code==='Space')$('play').click();
 else if(e.key==='ArrowLeft')springe95(pos-schritt);
 else if(e.key==='ArrowRight')springe95(pos+schritt);
 else if(e.key==='Home')springe95(0);
 else if(e.code==='KeyL')$('schleife95').click();
 else if(e.code==='KeyM')$('stumm95').click();
 else if(e.code==='KeyF')voll95();
 else return;
 e.preventDefault();
});

// ───────── Import und Analyse ─────────
const pause0=()=>new Promise(r=>setTimeout(r));
async function analyse(file,name){
 const r=await fetch('/ton/'+file);
 if(!r.ok)throw Error('Tondatei fehlt. Bitte das Stück neu importieren.');
 note('Ton wird gelesen …');
 const data=await context().decodeAudioData(await r.arrayBuffer());
 if(data.duration<1)throw Error('Das Stück ist kürzer als 1 Sekunde.');
 const m=new Float32Array(data.length),ch=data.numberOfChannels;
 for(let c=0;c<ch;c++){const d=data.getChannelData(c);for(let i=0;i<m.length;i++)m[i]+=d[i]/ch}
 note('Musik wird analysiert …');$('work').hidden=false;$('work').value=0;
 const z=A.analyseStart(m,data.sampleRate);
 while(!A.analyseSchritt(z,300)){$('work').value=z.i/z.n;await pause0()}
 const neu=A.analyseEnde(z);
 let gross=0;for(let i=0;i<m.length;i++){const v=m[i]<0?-m[i]:m[i];if(v>gross)gross=v}
 buf=data;mono=m;spur=neu;total=data.duration;hull=null;spitze=gross||1;
 S.ton=file;S.name=name;
}
async function load(file,name,fresh){
 if(busy)return;
 pause();busy=true;layout();
 try{
  await analyse(file,name);
  if(fresh)S.a={start:0,dauer:30,ein:S.a.ein,aus:S.a.aus};
  const n=A.ausschnitt(S.a,total);S.a={start:n.start,dauer:n.dauer,ein:n.ein,aus:n.aus};
  pos=0;busy=false;
  $('waveBox').hidden=false;beatsNeu();
  if(fresh&&beatList.length){
   // Vorschlag: lauteste 30 Sekunden, Beginn auf einem Beat
   setCut({start:loudest(S.a.dauer)},true);
  }
  remember();
  note(spur.stumm?'Die Datei enthält nur Stille. Die Balken bleiben unten.':'Bereit. Leertaste spielt den Ausschnitt ab.',spur.stumm);
 }catch(e){
  busy=false;
  if(!spur){S.ton=null;S.name='';remember()}
  note(e.name==='EncodingError'?'Die Tondatei konnte nicht gelesen werden.':e.message,true);
 }finally{busy=false;$('work').hidden=true;layout();wave()}
}
/** Beginn des lautesten Abschnitts der Länge d (gleitende Summe der Gesamtlautstärke). */
function loudest(d){
 const n=spur.n,len=Math.round(d*spur.rate),g=A.BEREICHE.length-1;
 if(n<=len)return 0;
 let sum=0;for(let i=0;i<len;i++)sum+=spur.roh[i*7+g];
 let best=sum,at=0;
 for(let i=len;i<n;i++){sum+=spur.roh[i*7+g]-spur.roh[(i-len)*7+g];if(sum>best+1e-6){best=sum;at=i-len+1}}
 return at/spur.rate;
}
async function bring(f){
 if(!f||busy)return;
 if(f.size>100*1024*1024)return note('Die Datei ist grösser als 100 MB.',true);
 pause();busy=true;layout();note('Musik wird importiert …');
 let file;
 try{
  const r=await fetch('/ton',{method:'POST',headers:{'X-Studio':'3'},body:f});
  if(!r.ok)throw Error(r.status===413?'Die Datei ist grösser als 100 MB.':'Import fehlgeschlagen. Die Datei braucht eine Tonspur und darf höchstens 10 Minuten lang sein. FFmpeg muss installiert sein.');
  file=(await r.json()).file;
 }catch(e){busy=false;layout();return note(e instanceof TypeError?'Studio-Server nicht erreichbar. Bitte über Start.cmd starten.':e.message,true)}
 busy=false;
 await load(file,f.name.replace(/\.[^.]+$/,'').slice(0,120),true);
}
$('pick').onclick=$('drop').onclick=()=>$('file').click();
$('file').onchange=()=>{const f=$('file').files[0];$('file').value='';bring(f)};
for(const ev of ['dragenter','dragover'])addEventListener(ev,e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();document.body.classList.add('drag')}});
addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drag')});
addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drag');bring(e.dataTransfer?.files[0])});

// ───────── Einstellungen ─────────
const set=(id,ev,fn)=>$(id)[ev]=()=>{fn($(id));remember();layout()};
set('snap','onchange',el=>S.snap=el.checked);
set('fadeImg','onchange',el=>S.fadeImg=el.checked);
set('beatFx','onchange',el=>S.beatFx=el.checked);
set('mirror','onchange',el=>S.mirror=el.checked);
set('beatSens','oninput',el=>{S.beat=+el.value;beatsNeu()});
for(const k of ['c1','c2'])set(k,'oninput',el=>{S[k]=el.value;S.vorlage='eigene'});
for(const k of ['bg1','bg2','textFarbe'])set(k,'oninput',el=>S[k]=el.value);
set('count','onchange',el=>S.count=+el.value);
set('gain','oninput',el=>S.gain=+el.value);
// Etappe 7.1 · Art, Farbvorlage, Bilder, Text, Ebenen
const fill=(id,liste)=>{for(const x of liste){const o=document.createElement('option');o.value=x.id;o.textContent=x.name;$(id).append(o)}};
for(const [titel,liste] of [['Klassisch',V.ARTEN.filter(x=>!x.gpu)],['Grafikkarte',V.ARTEN.filter(x=>x.gpu)]]){const g=document.createElement('optgroup');g.label=titel;for(const x of liste){const o=document.createElement('option');o.value=x.id;o.textContent=x.name;g.append(o)}$('art').append(g)}
fill('format',V.FORMATE);set('format','onchange',el=>S.format=el.value);set('aufl','onchange',el=>S.aufl=+el.value===2?2:1);
fill('logoPos',V.BILD_POSITIONEN);fill('coverPos',V.BILD_POSITIONEN);fill('textPos',V.TEXT_POSITIONEN);fill('kamera',V.KAMERAS);
fill('vorlage',[...Object.entries(V.VORLAGEN).map(([id,v])=>({id,name:v.name})),{id:'eigene',name:'Eigene Farben'}]);
for(const k of ['art','logoPos','coverPos','textPos','kamera'])set(k,'onchange',el=>S[k]=el.value);
set('vorlage','onchange',el=>{S.vorlage=el.value;const v=V.VORLAGEN[el.value];if(v){[S.c1,S.c2]=v.farben[0];[S.bg1,S.bg2]=v.bg}});
for(const k of ['bgDim','logoSize','coverSize','textSize'])set(k,'oninput',el=>S[k]=+el.value);
set('textAb','onchange',el=>S.textAb=clamp(+el.value||0,0,60));
for(const k of ['titel','interpret'])set(k,'oninput',el=>S[k]=el.value.slice(0,120));
set('funken','onchange',el=>S.funken=el.checked);
set('halb','onchange',el=>S.halb=el.checked);
set('reflexe','onchange',el=>S.reflexe=el.checked);

// ───────── Reaktionen ─────────
const ruleBars=[];
R.WIRKUNGEN.forEach((w,k)=>{
 const d=document.createElement('details');d.className='rule';
 const sum=document.createElement('summary'),an=document.createElement('input'),name=document.createElement('span'),lvl=document.createElement('i'),bar=document.createElement('i');
 an.type='checkbox';an.setAttribute('aria-label',w.name+' ein oder aus');name.textContent=w.name;lvl.append(bar);ruleBars.push(bar);sum.append(an,name,lvl);
 const body=document.createElement('div');body.className='stack';
 const feld=(text,el)=>{const l=document.createElement('label'),s=document.createElement('span');s.textContent=text;l.append(s,el);body.append(l);return s};
 const quelle=document.createElement('select');for(const q of R.QUELLEN){const o=document.createElement('option');o.value=q.id;o.textContent=q.name;quelle.append(o)}
 const regler=(max)=>{const e=document.createElement('input');e.type='range';e.min=0;e.max=max;e.step=5;return e};
 const staerke=regler(R.STAERKE_MAX),schwelle=regler(R.SCHWELLE_MAX),abkl=document.createElement('select');
 for(const id of Object.keys(R.ABKLINGEN)){const o=document.createElement('option');o.value=id;o.textContent=id[0].toUpperCase()+id.slice(1);abkl.append(o)}
 feld('Quelle',quelle);const ts=feld('',staerke),tw=feld('',schwelle);feld('Abklingen',abkl);
 d.append(sum,body);$('rules').append(d);
 const change=fn=>()=>{fn(S.regeln[k]);S.regeln=R.pruefen(S.regeln);huellenNeu();remember();layout()};
 an.onchange=change(r=>r.an=an.checked);quelle.onchange=change(r=>r.quelle=quelle.value);abkl.onchange=change(r=>r.abklingen=abkl.value);
 staerke.oninput=change(r=>r.staerke=+staerke.value);schwelle.oninput=change(r=>r.schwelle=+schwelle.value);
 d.zeige=()=>{const r=S.regeln[k];an.checked=r.an;quelle.value=r.quelle;staerke.value=r.staerke;schwelle.value=r.schwelle;abkl.value=r.abklingen;ts.textContent='Stärke · '+r.staerke+' %';tw.textContent='Schwelle · '+r.schwelle+' %';d.style.opacity=r.an?'':'.6'};
});
function rulesShow(){for(const d of $('rules').children)d.zeige()}
$('rulesDefault').onclick=()=>{S.regeln=R.standard();huellenNeu();remember();layout()};
$('rulesOff').onclick=()=>{S.regeln=R.pruefen(S.regeln).map(r=>({...r,an:false}));huellenNeu();remember();layout()};

// ───────── Bilder (eigene Browser-Datenbank, getrennt von den Szenen) ─────────
const BILD_MAX=20*1024*1024,BILD_NAMEN={bg:'Hintergrund',logo:'Logo',cover:'Cover'};
function dbOpen(){return new Promise((ok,bad)=>{const r=indexedDB.open('kodini-visualizer',1);r.onupgradeneeded=()=>r.result.createObjectStore('bilder');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)})}
async function dbDo(mode,fn){const d=await dbOpen();try{return await new Promise((ok,bad)=>{const tx=d.transaction('bilder',mode),rq=fn(tx.objectStore('bilder'));tx.oncomplete=()=>ok(rq.result);tx.onerror=tx.onabort=()=>bad(tx.error)})}finally{d.close()}}
async function bitmap(blob){
 let b=await createImageBitmap(blob);const m=Math.max(b.width,b.height);
 if(m>4096){const f=4096/m,k=await createImageBitmap(b,{resizeWidth:Math.round(b.width*f),resizeHeight:Math.round(b.height*f),resizeQuality:'high'});b.close();b=k}
 return b;
}
async function setImage(key,file){
 if(!file)return;
 if(!/^image\/(png|jpeg|webp)$/.test(file.type))return note('Bitte ein Bild als PNG, JPG oder WebP wählen.',true);
 if(file.size>BILD_MAX)return note('Das Bild ist grösser als 20 MB.',true);
 let b;try{b=await bitmap(file)}catch{return note('Die Bilddatei konnte nicht gelesen werden.',true)}
 const name=file.name.slice(0,80);
 try{await dbDo('readwrite',s=>s.put({blob:file,name},key))}catch{note('Das Bild ist geladen, konnte aber nicht im Browser gespeichert werden.',true)}
 bilder[key]?.close();bilder[key]=b;bildNamen[key]=name;
 note(BILD_NAMEN[key]+' geladen: '+name);layout();
}
async function dropImage(key){
 try{await dbDo('readwrite',s=>s.delete(key))}catch{}
 bilder[key]?.close();bilder[key]=null;bildNamen[key]='';note(BILD_NAMEN[key]+' entfernt.');layout();
}
async function imagesLoad(){
 for(const key of Object.keys(bilder)){
  try{const e=await dbDo('readonly',s=>s.get(key));if(e&&e.blob){bilder[key]=await bitmap(e.blob);bildNamen[key]=String(e.name||'Bild')}}catch{}
 }
 layout();
}
let imgKey='bg';
for(const key of Object.keys(bilder)){$(key+'Pick').onclick=()=>{imgKey=key;$('imgFile').click()};$(key+'Drop').onclick=()=>dropImage(key)}
$('imgFile').onchange=()=>{const f=$('imgFile').files[0];$('imgFile').value='';setImage(imgKey,f)};
document.body.classList.toggle('light',localStorage.getItem('hell')==='1');
$('theme').onclick=()=>{localStorage.setItem('hell',document.body.classList.toggle('light')?'1':'0');wave()};
$('return').hidden=parent===window;
$('return').onclick=()=>{pause();parent.postMessage('kodini-close',location.origin)};
new ResizeObserver(()=>wave()).observe($('waveBox'));

// ───────── MP4-Export ─────────
const modal=$('movie'),msg=$('msg'),go=$('go'),exit=$('exit'),fps=$('fps'),bar=$('bar'),link=$('link');
let cancel=false,made='';
async function api(action,body){
 const r=await fetch('/export54/'+action,{method:'POST',body});
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Studio-Server neu starten (Etappe 7.3).');
 const data=await r.json();if(!r.ok)throw Error(data.error||'Export fehlgeschlagen.');return data;
}
function summary(){msg.textContent=S.a.dauer+' s · '+S.a.dauer*fps.value+' Bilder · '+pixelText(S.aufl)+' · mit Ton'}
fps.onchange=summary;
$('mp4').onclick=()=>{pause();made='';link.hidden=true;go.textContent='Export starten';bar.value=0;bar.max=1;summary();modal.showModal()};
exit.onclick=()=>{if(!running)return modal.close();cancel=true;msg.textContent='Export wird abgebrochen …'};
modal.oncancel=e=>{e.preventDefault();exit.click()};
go.onclick=async()=>{
 if(made){modal.close();if(parent!==window)$('return').click();else link.click();return}
 let token;
 const rate=+fps.value,a={...S.a},count=a.dauer*rate,keep=pos,fm=masse(),q=S.aufl===2?2:1,EW=fm.w*q,EH=fm.h*q;
 running=true;exportQ=q;cancel=false;fps.disabled=go.disabled=true;exit.textContent='Abbrechen';
 bar.max=count;bar.value=0;msg.textContent='Export wird vorbereitet …';
 try{
  const st=await api('start/'+rate+'/'+a.dauer,JSON.stringify({ton:S.ton,startSample:Math.round(a.start*A.SAMPLE_RATE),ein:a.ein,aus:a.aus,breite:EW,hoehe:EH}));
  token=st.token;
  // Ein Server vor 7.3 kennt nur 1920 × 1080 und meldet keine Grösse zurück.
  if((st.breite||1920)!==EW||(st.hoehe||1080)!==EH)throw Error('Studio-Server neu starten (Etappe 7.3).');
  if(cv.width!==EW||cv.height!==EH){cv.width=EW;cv.height=EH}
  for(let i=0;i<count;i++){
   if(cancel)throw Error('Export abgebrochen.');
   zeichne(ctx,i/rate);
   if(K.gpuFehlt&&gpu.verloren)throw Error('Die Grafikkarte ist nicht mehr verfügbar. Der Export wurde abgebrochen, bitte erneut starten.');
   await api('frame/'+token+'/'+i,ctx.getImageData(0,0,EW,EH).data);
   bar.value=i+1;msg.textContent='Bild '+(i+1)+' von '+count+' · '+Math.floor(100*(i+1)/count)+' %';
  }
  if(cancel)throw Error('Export abgebrochen.');
  exit.disabled=true;msg.textContent='MP4 wird gespeichert …';
  made=(await api('finish/'+token)).file;token=null;
  link.href='/videos/'+encodeURIComponent(made);link.download=made;link.hidden=false;
  msg.textContent='Gespeichert in Videos · '+made;
  go.textContent=parent!==window?'Im Studio öffnen':'Herunterladen';
  if(parent!==window)parent.postMessage({visualizer70:made},location.origin);
 }catch(e){
  if(token)await api('stop/'+token).catch(()=>{});
  msg.textContent=e instanceof TypeError?'Studio-Server nicht erreichbar.':e.message;
 }finally{
  running=false;exportQ=1;if(cv.width!==fm.w||cv.height!==fm.h){cv.width=fm.w;cv.height=fm.h}exit.disabled=fps.disabled=go.disabled=false;exit.textContent='Schliessen';pos=keep;show();
 }
};

// ───────── Start ─────────
recall();layout();imagesLoad();
document.fonts.load('16px Supreme').catch(()=>{});
if(S.ton)load(S.ton,S.name,false).then(()=>{if(!spur)note('Musik importieren, um zu beginnen.')});
