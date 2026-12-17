// Kodini Animation Studio · Szeneneditor · Musikspur, Takt, Marker und Einrasten (Etappen 8.0, 8.1)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
// Etappe 8.0 · Musikspur. Die Szene hält nur den Verweis und die Einstellungen (S.audio).
// Datei, Wellenform und die Mischung für das MP4 liegen im Studio-Server (ton80.cjs, export54.cjs);
// hier wird nur angezeigt, eingestellt und zur Vorschau abgespielt.
const ton80=new Audio();ton80.preload='auto';
let info80=null,laden80=null,busy80=false,kette80,gain80=null;
/** Angaben zum Stück der Szene: {ton,dauer,spitzen}, {ton,fehlt} oder {ton,offline}; null solange geladen wird. */
function musik80(){
 const a=S.audio;
 if(!a){info80=null;return null}
 if(info80?.ton===a.ton)return info80;
 if(laden80!==a.ton){
 const ton=laden80=a.ton;
 fetch('/ton80/info/'+ton).then(async r=>{
 if(!r.headers.get('content-type')?.includes('application/json'))return {ton,offline:true,alt:true};
 if(r.status===404)return {ton,fehlt:true};
 if(!r.ok)return {ton,offline:true};
 const d=await r.json();return {ton,dauer:d.dauer,spitzen:Uint8Array.from(d.spitzen),takt:d.takt||null}
 }).catch(()=>({ton,offline:true})).then(d=>{
 if(laden80===ton)laden80=null;
 if(S.audio?.ton!==ton)return;
 info80=d;zeile80();control80();if(modal54.open&&!running54&&!file54)summary54()
 })
 }
 return null
}
function zeileBau80(){
 const a=S.audio,row=element53('div','track53'),label=element53('button','trackLabel','♪  '+(a?a.name:'Musik laden …')),lane=element53('div','lane musik80'+(a?'':' leer'));
 row.id='zeile80';label.title=a?a.name+' · Reiter Szene':'Musik laden';
 label.onclick=()=>a?tab6():$('tonDatei80').click();
 const cvs=document.createElement('canvas');cvs.id='welle80';
 lane.append(cvs,element53('span','hinweis80'));lane.onpointerdown=e=>zieh80(e,lane);
 if(a){const weg=element53('button','weg80','✕');weg.id='tonWegZeile80';weg.title='Musik aus der Szene entfernen';weg.setAttribute('aria-label','Musik aus der Szene entfernen');weg.onpointerdown=e=>e.stopPropagation();weg.onclick=weg80;lane.append(weg)}
 row.append(label,lane);return row
}
/** Zeichnet Wellenform und Hinweis der Zeile „Musik“ neu. */
function zeile80(){
 const cvs=$('welle80');if(!cvs)return;
 const lane=cvs.parentNode,a=S.audio,i=musik80(),D=length52();
 lane.querySelector('.hinweis80').textContent=!a?'Klicken oder Musikdatei hierher ziehen':!i?'Wellenform wird geladen …':i.fehlt?'Musikdatei fehlt · Klicken zum neu Zuweisen':i.alt?'Studio-Server neu starten (Etappe 8.0)':i.offline?'Studio-Server nicht erreichbar · Klicken zum Wiederholen':'';
 lane.title=a&&i?.spitzen?'Ziehen verschiebt den Ausschnitt · Stück '+T80.zeitText(i.dauer)+' · ab '+a.start.toFixed(2)+' s':'';
 const breit=lane.clientWidth,q=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(breit*q)),h=Math.round(25*q);
 cvs.width=w;cvs.height=h;lineal81();
 if(!a||!i?.spitzen||breit<4)return;
 const c=cvs.getContext('2d'),n=Math.max(1,Math.floor(breit/2)),v=T80.ausschnitt(i.spitzen,a.start,D,n),css=getComputedStyle(document.body);
 const ende=(i.dauer-a.start)/D;
 if(ende<1){c.fillStyle=css.getPropertyValue('--line');c.globalAlpha=.55;c.fillRect(w*Math.max(0,ende),0,w,h);c.globalAlpha=1}
 c.fillStyle=css.getPropertyValue(a.stumm||!a.gain?'--muted':'--gold');
 for(let x=0;x<n;x++){
 const f=a.stumm||!a.gain?1:Math.min(1,T80.lautstaerke(a,(x+.5)/n*D,D)),bh=Math.max(v[x]?1:0,v[x]*f*(h-2));
 if(bh)c.fillRect(x*w/n,(h-bh)/2,Math.max(1,w/n-q*.5),bh)
 }
 for(const m of marken81()){
 c.fillStyle=css.getPropertyValue(m.art==='eigen'?'--gold':'--a');c.globalAlpha=m.art==='eigen'?1:m.s<.5?.3:.6;
 c.fillRect(Math.min(w-q,Math.round(m.t/D*w)),0,m.art==='eigen'?2*q:q,h)
 }
 c.globalAlpha=1
}
// Etappe 8.1 · Takt, Marker und Einrasten. Tempo und Schläge rechnet der Server (ton80.cjs mit audio7.js),
// das Raster und das Einrasten sind reine Regeln in ton80.js.
let merk81=null;
/** Marker der Szene in Szenenzeit (zwischengespeichert, solange sich nichts ändert). */
function marken81(){
 const a=S.audio,i=a&&info80?.ton===a.ton?info80:null;
 if(!a)return [];
 const k=[a.ton,a.start,a.marker,a.teil,(a.eigene||[]).join(','),length52(),!!i?.takt].join('|');
 if(merk81?.k!==k)merk81={k,l:T80.marken(a,i?.takt,length52(),i?.dauer)};
 return merk81.l
}
/** Rastet t am nächsten Marker ein, wenn Einrasten an ist. Alt zieht frei. Toleranz 10 Bildpunkte. */
function rast81(t,breite,ev){
 const a=S.audio;
 if(!a||!T80.takt(a).rasten||ev?.altKey||!(breite>0))return t;
 return T80.rasten(marken81(),t,10/breite*length52())
}
/** Striche im Zeitlineal neu setzen. */
function lineal81(){
 const r=$('ruler53');if(!r)return;
 r.querySelectorAll('.takt81').forEach(n=>n.remove());
 const D=length52(),l=marken81();if(l.length>600)return;
 for(const m of l){const n=element53('i','takt81'+(m.art==='eigen'?' eigen':m.s<.5?' schwach':''));n.style.left=100*m.t/D+'%';r.append(n)}
}
function control81(){
 const a=S.audio,i=a&&info80?.ton===a.ton?info80:null,e=T80.takt(a),l=marken81();
 let text='';
 if(a&&i?.spitzen){
 if(!i.takt)text='Für Takt und Marker den Studio-Server neu starten (Etappe 8.1).';
 else{
 text=(i.takt.bpm?String(i.takt.bpm).replace('.',',')+' BPM':'Kein gleichmässiges Tempo erkannt')+' · '+l.length+' Marker in der Szene';
 if(e.marker==='takt'&&!i.takt.periode)text+=' · Für dieses Stück „Erkannte Schläge“ oder eigene Marker verwenden.'
 }
 }else if(a&&i?.fehlt)text='Ohne Musikdatei gibt es nur die eigenen Marker.';
 $('taktStatus81').textContent=text;
 for(const id of ['takt_marker','takt_rasten','taktVor81','taktNach81','taktEigen81','taktVorB81','taktNachB81','rast81'])$(id).disabled=!a;
 $('takt_marker').value=e.marker==='takt'?'takt'+e.teil:e.marker;$('takt_rasten').checked=e.rasten;
 $('rast81').classList.toggle('activeBtn',!!a&&e.rasten);$('rast81').setAttribute('aria-pressed',String(!!a&&e.rasten))
}
$('takt_marker').onchange=e=>{
 if(!S.audio)return;const v=e.target.value;remember();
 if(v.startsWith('takt')){S.audio.marker='takt';S.audio.teil=+v.slice(4)}else S.audio.marker=v;
 zeile80();control80()
};
$('takt_rasten').onchange=$('rast81').onclick=()=>{
 if(!S.audio)return;remember();S.audio.rasten=!T80.takt(S.audio).rasten;control80();
 note(S.audio.rasten?'Einrasten an · Alt gedrückt halten zieht frei':'Einrasten aus')
};
for(const [id,dir] of [['taktVor81',-1],['taktNach81',1],['taktVorB81',-1],['taktNachB81',1]])$(id).onclick=()=>{
 const t=T80.nachbar(marken81(),now53(),dir);
 if(t==null)return note(marken81().length?(dir>0?'Kein Marker mehr bis zum Szenenende':'Kein Marker davor'):'Keine Marker in der Szene');
 to53(t)
};
$('taktEigen81').onclick=()=>{
 const a=S.audio;if(!a)return;
 const alt=T80.takt(a).eigene,neu=T80.eigenerMarker(alt,a.start+now53());
 if(neu.length===alt.length)return note('Mehr als 200 eigene Marker sind nicht möglich.');
 remember();S.audio.eigene=neu;zeile80();control80();
 note(neu.length>alt.length?'Eigener Marker gesetzt bei '+now53().toFixed(2)+' s':'Eigener Marker gelöscht')
};
function zieh80(e,lane){
 if(e.button!==0||trackDrag)return;
 e.preventDefault();document.activeElement?.blur();
 const a=S.audio,i=a&&musik80();
 if(!a||i?.fehlt){$('tonDatei80').click();return}
 if(i?.offline){info80=null;zeile80();return}
 const rect=lane.getBoundingClientRect(),D=length52(),s0=a.start,max=i?.dauer?Math.max(0,i.dauer-.1):T80.GRENZEN.dauerMax;
 let moved=false;trackDrag=e.pointerId;
 const move=ev=>{
 if(ev.pointerId!==trackDrag)return;
 if(!moved&&Math.abs(ev.clientX-e.clientX)<3)return;
 if(!moved){remember();pause52();moved=true}
 S.audio.start=clamp(Math.round(100*(s0-(ev.clientX-e.clientX)/rect.width*D))/100,0,max);
 zeile80();control80();note('Musik beginnt bei '+S.audio.start.toFixed(2)+' s im Stück')
 };
 const up=ev=>{
 if(ev.pointerId!==trackDrag)return;trackDrag=null;
 window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);
 if(!moved)to53(rast81(clamp(Math.round(100*D*(e.clientX-rect.left)/rect.width)/100,0,D),rect.width,e))
 };
 window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up)
}
/** Felder „Musik“ im Reiter Szene an S.audio angleichen. */
function control80(){
 const a=S.audio,i=a&&musik80(),D=length52();
 let text='Keine Musik in dieser Szene.';
 if(a){
 text='♪ '+a.name+(i?.dauer?' · '+T80.zeitText(i.dauer):'');
 if(i?.fehlt)text+=' · Die Musikdatei fehlt im Ordner StudioDaten/Ton. Bitte neu zuweisen; die Einstellungen bleiben erhalten.';
 else if(i?.alt)text+=' · Studio-Server neu starten (Etappe 8.0).';
 else if(i?.offline)text+=' · Studio-Server nicht erreichbar.';
 else if(i?.dauer&&a.start+D>i.dauer+.005)text+=' · Das Stück endet bei '+Math.max(0,i.dauer-a.start).toFixed(1)+' s der Szene, danach ist es still.'
 }
 $('tonStatus80').textContent=text;
 $('tonLaden80').textContent=!a?'Musik laden …':i?.fehlt?'Musik neu zuweisen …':'Anderes Stück laden …';
 for(const id of ['ton_start','ton_gain','ton_ein','ton_aus','ton_stumm','tonWeg80'])$(id).disabled=!a;
 const set=(id,val)=>{if(document.activeElement!==$(id))$(id).value=val};
 set('ton_start',a?a.start:'');set('ton_gain',a?a.gain:'');set('ton_ein',a?a.ein:'');set('ton_aus',a?a.aus:'');$('ton_stumm').checked=!!a?.stumm;
 control81()
}
for(const [id,p,hi] of [['ton_start','start',600],['ton_gain','gain',150],['ton_ein','ein',5],['ton_aus','aus',5]])$(id).onchange=e=>{
 const a=S.audio;if(!a)return;
 let v=e.target.value===''?NaN:+e.target.value;if(!Number.isFinite(v))v=a[p];
 v=clamp(Math.round(v*100)/100,0,p==='start'&&info80?.dauer?Math.max(0,info80.dauer-.1):hi);if(p==='gain')v=Math.round(v);
 if(v!==a[p]){remember();pause52();S.audio[p]=v}
 e.target.value=v;zeile80();control80()
};
$('ton_stumm').onchange=e=>{if(!S.audio)return;remember();pause52();S.audio.stumm=e.target.checked;zeile80();control80()};
/** Nimmt die Musik aus der Szene (ein Rückgängig-Schritt). Die Datei unter StudioDaten/Ton bleibt liegen. */
function weg80(){if(!S.audio)return;remember();pause52();delete S.audio;info80=null;ton80.removeAttribute('src');ton80.load();timeline53();control80();note('Musik entfernt · Rückgängig holt sie zurück')}
$('tonWeg80').onclick=weg80;
$('tonLaden80').onclick=()=>$('tonDatei80').click();
$('tonDatei80').onchange=e=>{const f=e.target.files[0];e.target.value='';import80(f)};
/** Schickt eine Musikdatei an den Studio-Server und trägt sie in die Szene ein. */
async function import80(f){
 if(!f||busy80)return;
 if(!T80.endungErlaubt(f.name))return note('Bitte MP3, WAV, FLAC, AAC, M4A oder OGG wählen.');
 if(f.size>T80.GRENZEN.bytesMax)return note('Die Datei ist grösser als 100 MB.');
 busy80=true;note('Musik wird eingelesen …');
 try{
 let r;
 try{r=await fetch('/ton80/import',{method:'POST',headers:{'x-name':encodeURIComponent(f.name)},body:f})}
 catch{throw Error('Studio-Server nicht erreichbar. Studio starten und die Musik noch einmal laden.')}
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Studio-Server neu starten (Etappe 8.0).');
 const d=await r.json();if(!r.ok)throw Error(d.error);
 const alt=S.audio,fehlte=!!alt&&info80?.ton===alt.ton&&!!info80.fehlt,frisch=T80.neu(d.ton,f.name.replace(/[\u0000-\u001f]/g,''));
 remember();pause52();
 S.audio=fehlte?{...alt,ton:d.ton,name:frisch.name,start:Math.min(alt.start,Math.max(0,d.dauer-.1))}:frisch;
 info80=null;timeline53();control80();
 note('Musik geladen · '+frisch.name+' · '+T80.zeitText(d.dauer)+(d.dauer<length52()?' · kürzer als die Szene, der Rest bleibt still':''))
 }catch(e){note(e.message||'Die Musik konnte nicht geladen werden.')}finally{busy80=false}
}
/** Lautstärke der Vorschau zur Szenenzeit t. Über 100 % braucht einen Verstärker, sonst bleibt es bei 100 %. */
function laut80(t){
 const f=T80.lautstaerke(S.audio,t,length52());
 if(gain80){gain80.gain.value=f;ton80.volume=1}else ton80.volume=Math.min(1,f)
}
/** Startet die Musik passend zur Szenenzeit t (Vorschau). */
function tonAn80(t){
 const a=S.audio,i=a&&musik80();
 if(!a||!i?.spitzen||!T80.klingt(a,t,i.dauer)){ton80.pause();if(a&&!i)note('Vorschau · Die Musik wird noch geladen');return}
 const src='/ton80/datei/'+a.ton;
 if(!ton80.src.endsWith(src))ton80.src=src;
 if(a.gain>100&&kette80===undefined){
 try{const AC=window.AudioContext||window.webkitAudioContext;kette80=new AC();gain80=kette80.createGain();kette80.createMediaElementSource(ton80).connect(gain80);gain80.connect(kette80.destination)}
 catch{kette80=null;gain80=null}
 }
 if(kette80?.state==='suspended')kette80.resume().catch(()=>{});
 try{ton80.currentTime=T80.stelle(a,t)}catch{}
 laut80(t);
 ton80.play().catch(()=>{if(raf)note('Der Ton lässt sich hier nicht abspielen. Das Bild läuft ohne Ton weiter.')})
}
/** Abweichung Bild minus Ton in Sekunden; null, wenn gerade kein Ton läuft. */
function abstand80(t){
 const a=S.audio;
 if(!a||ton80.paused||ton80.ended||ton80.seeking||ton80.readyState<3)return null;
 return t-(ton80.currentTime-a.start)
}
ton80.onerror=()=>{if(raf&&S.audio)note('Die Musikdatei lässt sich nicht abspielen. Das Bild läuft ohne Ton weiter.')};
window.addEventListener('resize',()=>zeile80());
