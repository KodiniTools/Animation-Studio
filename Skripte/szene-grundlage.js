// Kodini Animation Studio · Szeneneditor · Module, Zustand der Szene, Rückgängig, Ebenen anlegen, Zeichnen der Bühne
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
const E=window.Effekte6,V62=window.Versionen62;
if(!V62){document.body.prepend(Object.assign(document.createElement('p'),{textContent:'versionen62.js fehlt. Alle Dateien aus dem ZIP kopieren, Studio neu starten und Strg+F5 drücken.',style:'color:#ff897d;padding:12px'}));throw Error('versionen62.js fehlt')}
const T80=window.Ton80;
if(!T80){document.body.prepend(Object.assign(document.createElement('p'),{textContent:'ton80.js fehlt. Alle Dateien aus dem ZIP kopieren, Studio neu starten und Strg+F5 drücken.',style:'color:#ff897d;padding:12px'}));throw Error('ton80.js fehlt')}
const R90=window.Regie90;
if(!R90&&E){document.body.prepend(Object.assign(document.createElement('p'),{textContent:'regie90.js fehlt. Alle Dateien aus dem ZIP kopieren, Studio neu starten und Strg+F5 drücken.',style:'color:#ff897d;padding:12px'}));throw Error('regie90.js fehlt')}
const K82=window.KI82;
const P93=window.Pruef93;
const D110=window.Drei110;
const F94=window.Film94;
if(!F94&&E){document.body.prepend(Object.assign(document.createElement('p'),{textContent:'film94.js fehlt. Alle Dateien aus dem ZIP kopieren, Studio neu starten und Strg+F5 drücken.',style:'color:#ff897d;padding:12px'}));throw Error('film94.js fehlt')}
if(!P93&&E){document.body.prepend(Object.assign(document.createElement('p'),{textContent:'pruef93.js fehlt. Alle Dateien aus dem ZIP kopieren, Studio neu starten und Strg+F5 drücken.',style:'color:#ff897d;padding:12px'}));throw Error('pruef93.js fehlt')}
if(!K82&&E){document.body.prepend(Object.assign(document.createElement('p'),{textContent:'ki82.js fehlt. Alle Dateien aus dem ZIP kopieren, Studio neu starten und Strg+F5 drücken.',style:'color:#ff897d;padding:12px'}));throw Error('ki82.js fehlt')}
if(!E){document.body.prepend(Object.assign(document.createElement('p'),{textContent:'effekte6.js fehlt. Alle Dateien aus dem ZIP kopieren, Studio neu starten und Strg+F5 drücken.',style:'color:#ff897d;padding:12px'}));throw Error('effekte6.js fehlt')}
const $=id=>document.getElementById(id),logo='/ressourcen/kodini-logo.webp';
$('brand').src=logo;
const icons={cube:'M12 3L20 7.5V16.5L12 21L4 16.5V7.5Z M4 7.5L12 12L20 7.5 M12 12V21',image:'M3 4H21V20H3Z M3 16L9 10L15 16L18 13L21 16 M15 8h2',up:'M12 16V3M6 9L12 3L18 9M3 15V21H21V15',down:'M12 3V16M6 10L12 16L18 10M3 17V21H21V17',text:'M4 7V4H20V7M12 4V20M8 20H16',plus:'M5 12H19M12 5V19',undo:'M8 4L2 10L8 16M2 10H14Q22 10 21 20',redo:'M16 4L22 10L16 16M22 10H10Q2 10 3 20',grid:'M3 3H21V21H3ZM9 3V21M15 3V21M3 9H21M3 15H21',screen:'M2 4H22V17H2ZM12 17V21M8 21H16',layers:'M2 8L12 3L22 8L12 13ZM2 12L12 17L22 12M2 16L12 21L22 16',sliders:'M3 6H9M13 6H21M3 12H14M18 12H21M3 18H6M10 18H21M9 4V8H13V4ZM14 10V14H18V10ZM6 16V20H10V16Z',paint:'M2 12L12 2L22 12L12 22ZM2 12H22',sun:'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 1V4M12 20V23M1 12H4M20 12H23M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4',play:'M6 3L21 12L6 21Z',reset:'M3 10A9 9 0 1 1 4 17M3 3V10H10',eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',off:'M3 3L21 21M8 6Q16 3 22 12L19 16M5 8L2 12Q9 21 16 18',copy:'M8 8H21V21H8ZM4 15H3V3H15V4',trash:'M3 6H21M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17',spark:'M12 2V8M12 16V22M2 12H8M16 12H22M5 5L9 9M15 15L19 19M5 19L9 15M15 9L19 5',higher:'M5 15L12 8L19 15',lower:'M5 9L12 16L19 9'};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)));
const assets=[],fonts=['Supreme','Arial','Georgia','Verdana','Courier New'],cv=$('cv'),ctx=cv.getContext('2d'),box=$('outline'),past=[],future=[];
let S={items:[],id:0,bg:{mode:'grad',one:'#124766',two:'#020b1b',pic:0}},seq=0,grid=false,drag=null,raf=null,asBg=false;
const selected=()=>S.items.find(o=>o.id===S.id),clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),note=t=>$('status').textContent=t;
function historyButtons(){$('undo').disabled=!past.length;$('redo').disabled=!future.length}
function remember(){pendingScene();past.push(structuredClone(S));if(past.length>80)past.shift();future.length=0;historyButtons()}
function back(from,to){if(!from.length)return;pendingScene();const was=editing53,t=clock;to.push(S);S=from.pop();refresh();if(was&&selected())keyTab53(selected(),t)}
$('undo').onclick=()=>back(past,future);$('redo').onclick=()=>back(future,past);
function item(props){const o={id:++seq,x:960,y:540,r:0,opacity:100,hidden:false,...props};S.items.push(o);S.id=o.id;return o}
function textItem(text,y=540,size=100,color='#ffffff'){return item({text,y,size,color,font:0})}
function photo(i,x=960,y=540,w){let a=assets[i];return item({i,x,y,w:w||Math.min(860,680*a.ratio)})}
const name6=o=>o.d?D110.beschreibe(o.d):o.p?'Partikel · '+(E.PARTIKEL[o.p.preset]?.label||''):o.i==null?o.text:assets[o.i].name;
function dims(o){
 if(o.d)return [1920,1080];
 if(o.p)return [Math.max(40,o.p.w),Math.max(40,o.p.h)];
 if(o.i!=null)return [o.w,o.w/assets[o.i].ratio];
 ctx.font=o.size+'px "'+fonts[o.font]+'"';const lines=o.text.split('\n');
 return [Math.max(24,...lines.map(t=>ctx.measureText(t).width))+14,lines.length*o.size*1.2]
}
function draw(exporting=false,time=null){
 zeit110=time??0;ruhe110=time==null;ctx.clearRect(0,0,1920,1080);
 let b=S.bg;
 if(b.mode==='pic'){
 const a=assets[b.pic],w=Math.max(1920,1080*a.ratio),h=w/a.ratio;
 ctx.drawImage(a.img,(1920-w)/2,(1080-h)/2,w,h)
 }else if(b.mode!=='alpha'){
 let g=ctx.createRadialGradient(920,375,20,960,490,1080);g.addColorStop(0,b.one);g.addColorStop(1,b.two);
 ctx.fillStyle=b.mode==='grad'?g:b.one;ctx.fillRect(0,0,1920,1080)
 }
 const cam=time!=null&&E.kameraAktiv(S.camera)?E.kamera(S.camera,time):null;
 S.items.forEach(o=>{
 if(o.hidden)return;
 paintItem(o,time,cam)
 });
 if(grid&&!exporting&&time==null){
 ctx.strokeStyle='#94e9ed88';ctx.lineWidth=2;ctx.beginPath();
 for(let i=1;i<6;i++){ctx.moveTo(i*320,0);ctx.lineTo(i*320,1080);ctx.moveTo(0,i*180);ctx.lineTo(1920,i*180)}ctx.stroke()
 }
 const o=selected();box.hidden=!o||o.hidden||!!o.d||time!=null||exporting;
 if(!box.hidden){const [w,h]=dims(o);Object.assign(box.style,{left:o.x/19.2+'%',top:o.y/10.8+'%',width:w/19.2+'%',height:h/10.8+'%'});box.style.setProperty('--rot',o.r+'deg')}
}
const defaults52=Projekt131.FX_VORGABE;
const fx=o=>({...defaults52,...o.fx}),length52=()=>S.seconds||8;
const rad=Math.PI/180;
let clock=null,activeTab=false,pathMode=null,loop52=false,scene6=false;
// Etappe 9.0 · Drehbuch: offener Reiter, gewählter Abschnitt, Ende von „Abschnitt abspielen“
let regie90=false,regSel90=null,bis90=null;
let liste93=[],kenn93='',projekt94=null;let ki82=false,vor82=null,kiVor82=null,kiLauf82=null,kiMarke82=0,kiSid82=null,kiListe82=[],kiStand82=null,kiUhr82=0;const kiSumme82={n:0,ein:0,aus:0,usd:0,offen:false};
const fmt53=n=>+n.toFixed(3),start53=o=>Math.min(length52()-.01,Math.max(0,fx(o).delay)),end53=o=>Math.min(length52(),Math.max(start53(o)+.01,o.end53??length52()));
const keys53=o=>o.keys||[],position53=(o,k)=>start53(o)+(end53(o)-start53(o))*k.u;
const now53=()=>clock??0;
let editing53=false,trackDrag=null,canvasDrag=null;
document.getElementById('keyFields').addEventListener('focusin',()=>{if(raf)pause52()});
