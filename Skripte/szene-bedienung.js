// Kodini Animation Studio · Szeneneditor · Abspielen, Reiter, Ebenenliste, Eigenschaften, Zeiger auf der Bühne, Medien laden
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
function pause52(){
 bis90=null;ton80.pause();cancelAnimationFrame(raf);raf=null;$('play').innerHTML=icon('play')+(clock==null?' Vorschau':' Weiter')
}
function time52(t){
 clock=t;draw(false,t);$('scrub').max=length52();$('scrub').value=t||0;
 $('scrub').style.setProperty('--fill',100*(t||0)/length52()+'%');
 $('clock52').textContent=(t||0).toFixed(2)+' / '+length52()+' s';
 if(document.activeElement!==$('duration52'))$('duration52').value=length52();sync53()
}
function stop(){if(editing53)tab52(activeTab);pathMode=null;time52(null);pause52();$('pathHint').hidden=true}
function play52(){
 if(raf)return pause52();
 sicht110Aus();
 pathMode=null;$('pathHint').hidden=true;
 let begin=performance.now()-1000*(clock!=null&&clock<length52()?clock:0);
 $('play').textContent='Ⅱ Pause';note('Vorschau · Stopp zum Bearbeiten');
 function tick(now){
 let t=(now-begin)/1000;if(bis90!=null&&t>=bis90){const e=bis90;time52(e);pause52();note('Abschnitt abgespielt');return}
 if(t>=length52()){if(loop52){begin+=1000*length52()*Math.floor(t/length52());t=(now-begin)/1000;tonAn80(t)}else{time52(length52());pause52();$('play').textContent='↻ Abspielen';return}}
 // Etappe 8.0 · Das Bild folgt der Uhr des Tons: kleine Abweichungen werden weich ausgeglichen, grosse durch Springen im Stück.
 const diff=abstand80(t);
 if(diff!=null){if(Math.abs(diff)>.25)ton80.currentTime=T80.stelle(S.audio,t);else{begin+=100*diff;t-=.1*diff}laut80(t)}
 time52(Math.max(0,t));raf=requestAnimationFrame(tick)
 }
 raf=requestAnimationFrame(tick);tonAn80((performance.now()-begin)/1000)
}
$('play').onclick=play52;
$('stop52').onclick=()=>{stop();note('Bearbeitungsansicht')};
$('loop52').onclick=()=>$('loop52').classList.toggle('activeBtn',loop52=!loop52);
$('scrub').oninput=e=>{pathMode=null;$('pathHint').hidden=true;time52(+e.target.value);pause52();note('PNG exportiert das angezeigte Bild')};
$('duration52').onchange=e=>{remember();const old=length52();S.seconds=clamp(Math.round(+e.target.value),1,60);e.target.value=S.seconds;
 for(const o of S.items){if(fx(o).delay>=S.seconds)limits53(o,fx(o).delay*S.seconds/old,(o.end53??old)*S.seconds/old);else if(o.end53>=S.seconds)o.end53=null}
 R90.dauer(S,old,S.seconds);
 const ck=S.camera?.keys;if(ck?.length&&ck.at(-1).t>S.seconds){for(const k of ck)k.t=fmt53(k.t*S.seconds/old);S.camera.keys=ck.filter((k,i)=>!i||k.t>ck[i-1].t)}refresh()};
function tab52(flag){
 aus90();editing53=false;$('kfPanel').hidden=true;$('keyTab').classList.remove('activeBtn');
 scene6=false;$('scene6').hidden=true;$('sceneTab').classList.remove('activeBtn');
 activeTab=flag;$('props').hidden=flag;$('effects').hidden=!flag;
 $('objectTab').classList.toggle('activeBtn',!flag);$('fxTab').classList.toggle('activeBtn',flag);
 if(flag)controls52()
}
$('objectTab').onclick=()=>{stop();tab52(false)};
$('fxTab').onclick=()=>{stop();tab52(true)};
function controls52(){
 const o=selected(),panel=$('effects');panel.replaceChildren();
 if(!o){panel.textContent='Bitte eine Ebene auswählen.';return}
 const f=fx(o);
 function row(){const r=document.createElement('div');r.className='pair';panel.append(r);return r}
 function input(r,k,label,options,min,max,step){
 const l=document.createElement('label');l.textContent=label;
 const n=document.createElement(options&&options!=='color'?'select':'input');n.id='fx_'+k;
 if(options==='color')n.type='color';
 else if(options)for(const [key,v] of Object.entries(options))n.add(new Option(v,key));
 else{n.type='number';n.min=min;n.max=max;n.step=step}
 n.value=f[k];l.append(n);r.append(l);
 n.onchange=()=>{remember();const val=options?n.value:clamp(+n.value,min,max);n.value=val;o.fx={...fx(o),legacy:false,[k]:val};if(k==='delay'){o.fx.delay=Math.min(val,(o.end53??length52())-.01);n.value=o.fx.delay}layers();stop();note('Effekt gespeichert · Vorschau zum Abspielen');summary()}
 }
 const summary=()=>{
 const p=fx(o);
 $('fxInfo').textContent=o.hidden?'Ebene ausgeblendet':o.fx?.legacy?'Auftritt aus 5.1 · Eine Änderung aktiviert die neuen Effekte.':p.delay>=length52()?'Start liegt hinter dem Szenenende.':(p.entry!=='none'&&p.exit!=='none'&&p.tin+p.tout>length52()-p.delay)?'Ein- und Austritt überlappen sich.':'Drehung in Grad pro Sekunde · Glühen 0 und Reflex 0 schalten aus · Puls und Welle nutzen den Rhythmus'
 };
 const name=document.createElement('em');name.className='name';name.textContent=name6(o);panel.append(name);
 const modes={none:'Ohne',fade:'Blende',left:'Links',right:'Rechts',top:'Oben',bottom:'Unten',small:'Klein',large:'Groß',...E.MASKEN};
 let r=row();input(r,'delay','Start (s)',null,0,60,.1);input(r,'ease','Verlauf',{soft:'Sanft',linear:'Linear',out:'Abbremsen'});
 for(const [k,key,label] of [['entry','tin','Eintritt'],['exit','tout','Austritt']]){
 r=row();input(r,k,label,modes);input(r,key,'Dauer (s)',null,.05,60,.05)
 }
 r=row();input(r,'axis','Drehachse',{z:'Z · Fläche',x:'X · Kippen',y:'Y · Wenden'});input(r,'spin','Drehung (°/s)',null,-720,720,5);
 r=row();input(r,'zoom','Endgröße (%)',null,5,500,5);input(r,'float','Schweben (px)',null,0,500,5);
 r=row();input(r,'pulse','Pulsieren (%)',null,0,90,1);input(r,'hz','Rhythmus (Hz)',null,.1,5,.1);
 const head=t=>{const c=document.createElement('div');c.className='cat';c.textContent=t;panel.append(c)};
 head('Kamera');r=row();input(r,'depth','Tiefe (%)',null,0,300,5);
 if(!o.p){head('Licht');r=row();input(r,'glow','Glühen (px)',null,0,200,1);input(r,'glowColor','Glühfarbe','color');r=row();input(r,'glowPulse','Glühpuls (%)',null,0,100,5);input(r,'shine','Reflex alle (s)',null,0,30,.5);
 r=row();input(r,'shineWidth','Reflexbreite (%)',null,5,100,1);input(r,'shineAngle','Reflexwinkel (°)',null,-90,90,5);r=row();input(r,'shineColor','Reflexfarbe','color')}
 if(o.d){const w3=o.d.objekte.find(x=>x.id===wahl110.get(o.id)&&x.art==='text')||o.d.objekte.find(x=>x.art==='text'),k=document.createElement('div');k.id='fxBuch110';k.className='stack';
  if(w3){k.innerHTML=buchst110(w3,'Buchstaben · 3D-Text «'+w3.name.replace(/[&<>"]/g,'')+'»');panel.append(k);bindeBuchst110(k,o)}else{head('Buchstaben');const s=document.createElement('small');s.textContent='Diese 3D-Ebene hat noch keinen 3D-Text. Im Reiter «Eigenschaften» auf «3D-Text» klicken.';k.append(s);panel.append(k)}}
 else if(o.i==null&&!o.p){head('Buchstaben');r=row();input(r,'letters','Effekt',E.BUCHSTABEN);input(r,'lorder','Reihenfolge',E.REIHENFOLGE);r=row();input(r,'lstep','Versatz (s)',null,0,2,.01);input(r,'ldur','Dauer (s)',null,.05,5,.05);r=row();input(r,'lamp','Wellenhöhe (%)',null,0,100,5)}
 const info=document.createElement('small');info.id='fxInfo';panel.append(info);summary();
 r=row();const button=(parent,title,fn)=>{const b=document.createElement('button');b.textContent=title;b.onclick=fn;parent.append(b);return b};
 button(r,f.path?'Pfad ändern':'Pfad zeichnen',()=>{stop();pathMode=[];$('pathHint').hidden=false;$('pathHint').textContent='1 · Klicke auf den Steuerpunkt der Kurve. Esc bricht ab.'});
 button(r,'Pfad löschen',()=>{remember();o.fx={...fx(o),legacy:false,path:null};refresh()}).disabled=!f.path;
 button(panel,'Effekte zurücksetzen',()=>{remember();const delay=fx(o).delay;delete o.fx;if(delay)o.fx={delay};refresh()})
}
function pathClick(x,y){
 const o=selected();if(!o)return stop();
 pathMode.push(x-o.x,y-o.y);
 if(pathMode.length===2){
 $('pathHint').textContent='2 · Klicke auf das Ziel der Bewegung.';
 pathPreview(x,y)
 }else{remember();o.fx={...fx(o),legacy:false,path:pathMode};refresh();note('Pfad gesetzt · Vorschau zum Abspielen')}
}
function pathPreview(x,y){
 const o=selected();if(!o)return;
 draw();ctx.save();ctx.strokeStyle='#70eee6';ctx.lineWidth=5;ctx.setLineDash([12,8]);
 ctx.beginPath();ctx.moveTo(o.x,o.y);if(pathMode.length)ctx.quadraticCurveTo(o.x+pathMode[0],o.y+pathMode[1],x,y);else ctx.lineTo(x,y);ctx.stroke();ctx.restore()
}
$('grid').onclick=()=>{$('grid').classList.toggle('activeBtn',grid=!grid);time52(clock)};
document.body.classList.toggle('light',localStorage.getItem('hell')==='1');$('theme').onclick=()=>{localStorage.setItem('hell',document.body.classList.toggle('light')?'1':'0');zeile80()};
$('save').onclick=()=>{pause52();draw(true,clock);try{const a=document.createElement('a');a.href=cv.toDataURL('image/png');a.download='Kodini-Szene.png';document.body.append(a);a.click();a.remove();note('PNG · 1920 × 1080 px')}catch{note('PNG konnte nicht gespeichert werden.')}finally{draw(false,clock)}};
function btn(k,title,fn){const b=document.createElement('button');b.innerHTML=icon(k);b.title=title;b.setAttribute('aria-label',title);b.onclick=e=>{e.stopPropagation();fn()};return b}
function layers(){
 timeline53();const l=$('layers');l.replaceChildren();
 if(!S.items.length)l.innerHTML='<div class=pad>Füge ein Bild oder einen Text hinzu.</div>';
 S.items.slice().reverse().forEach(o=>{
 const j=S.items.indexOf(o),row=document.createElement('div');row.className='layer'+(S.id===o.id?' active':'');
 row.onclick=()=>{S.id=o.id;refresh()};
 const name=document.createElement('span');name.className='name';name.textContent=o.d||o.p||o.i!=null?name6(o):o.text||'Text';
 let thumb=document.createElement('span');thumb.style.width='34px';thumb.innerHTML=icon(o.d?'cube':o.p?'spark':'text');
 if(o.i!=null)thumb=assets[o.i].img.cloneNode();
 const type=document.createElement('small');type.textContent=(o.fx?'✧ ':'')+(o.d?'3D':o.p?'Partikel':o.i==null?'Text':'Bild');
 function move(n){remember();S.items.splice(j,1);S.items.splice(j+n,0,o);S.id=o.id;refresh()}
 const up=btn('higher','Nach vorne',()=>move(1)),down=btn('lower','Nach hinten',()=>move(-1));
 up.disabled=j===S.items.length-1;down.disabled=j===0;
 row.append(btn(o.hidden?'off':'eye',o.hidden?'Einblenden':'Ausblenden',()=>{remember();o.hidden=!o.hidden;refresh()}),thumb,name,type,up,down,btn('copy','Duplizieren',()=>{if(o.d&&!frei110())return;remember();item({...structuredClone(o),id:++seq,x:o.d?o.x:Math.min(o.x+36,1920),y:o.d?o.y:Math.min(o.y+36,1080)});refresh()}),btn('trash','Ebene löschen',()=>remove(o)));
 l.append(row)
 })
}
function remove(o){if(!o)return;remember();S.items.splice(S.items.indexOf(o),1);S.id=S.items.at(-1)?.id;refresh()}
function slider(el){el.style.setProperty('--fill',el.value+'%')}
function bind(input,fn){
 let changed=false;
 input.oninput=()=>{if(!changed)remember();changed=true;fn(input.value);stop();layers()};
 input.onchange=()=>{changed=false;if(input.type==='number')input.value=+selected()[input.id.slice(2)].toFixed(2)};
 input.onblur=()=>changed=false
}
function props(){
 const o=selected(),p=$('props');
 if(!o){p.innerHTML='<small>Wähle ein Objekt auf der Arbeitsfläche oder in der Ebenenliste aus.</small>';return}
 const num=(key,label,min,max)=>'<label>'+label+'<input id="p_'+key+'" type=number min="'+min+'" max="'+max+'" value="'+Math.round(o[key])+'"></label>';
 const pn=(k,label,min,max,step)=>'<label>'+label+'<input id="q_'+k+'" data-k='+k+' type=number min='+min+' max='+max+' step='+step+' value="'+o.p[k]+'"></label>';
 p.innerHTML=(o.p?'<label>Partikelvorlage<select id=q_preset></select></label><div class=pair>'+pn('count','Anzahl',0,E.MAX_PARTIKEL,1)+pn('size','Größe (px)',1,200,1)+'<label>Farbe 1<input type=color id=q_c1 data-k=c1></label><label>Farbe 2<input type=color id=q_c2 data-k=c2></label>'+pn('speed','Tempo (px/s)',0,3000,5)+pn('dir','Richtung (°)',-360,360,5)+pn('spread','Streuung (°)',0,180,1)+pn('seed','Variante',0,999999,1)+pn('w','Fläche Breite',10,4000,10)+pn('h','Fläche Höhe',10,4000,10)+'</div><hr>':o.d?panel110(o):o.i==null?'<label>Text<textarea id=txt rows=2 maxlength=500></textarea></label><label>Schriftart<select id=font></select></label><button id=ownFont>+ Eigene Schrift laden</button><div class=pair>'+num('size','Schriftgröße',8,900)+'<label>Textfarbe<input type=color id=ink></label></div><hr>':'<em class=name id=assetName></em>')+
 '<div class=cat>Position · Mittelpunkt</div><div class=pair>'+num('x','X (px)',0,1920)+num('y','Y (px)',0,1080)+'</div><div class=pair>'+(o.i!=null?num('w','Breite (px)',10,9600):'')+num('r','Drehung (°)',-360,360)+'</div><label><span>Deckkraft · <span id=percent></span></span><input id=opacity type=range min=0 max=100></label><button id=center>Mittig ausrichten</button>';
 if(o.d)binde110(o,p);
 else if(o.p)particleProps6(o,p);
 else if(o.i==null){
 $('txt').value=o.text;bind($('txt'),v=>o.text=v);$('ink').value=o.color;bind($('ink'),v=>o.color=v);
 fonts.forEach((f,i)=>$('font').add(new Option(f,i)));$('font').value=o.font;bind($('font'),v=>o.font=+v);
 $('ownFont').onclick=()=>$('fontFile').click()
 }else $('assetName').textContent=assets[o.i].name;
 p.querySelectorAll('input[type=number][id^=p_]').forEach(n=>bind(n,v=>o[n.id.slice(2)]=clamp(+v,+n.min,+n.max)));
 $('opacity').value=o.opacity;slider($('opacity'));$('percent').textContent=o.opacity+' %';bind($('opacity'),v=>{slider($('opacity'));$('percent').textContent=v+' %';o.opacity=+v});
 $('center').onclick=()=>{remember();o.x=960;o.y=540;refresh()}
}
function particleProps6(o,panel){
 const q=o.p,sel=$('q_preset');
 for(const [k,v] of Object.entries(E.PARTIKEL))sel.add(new Option(v.label,k));
 sel.value=q.preset;
 sel.onchange=()=>{remember();o.p=E.partikelStart(sel.value,q.seed);o.y=E.PARTIKEL[sel.value].start.y;refresh()};
 panel.querySelectorAll('[data-k]').forEach(n=>{
 const k=n.dataset.k;if(n.type==='color')n.value=q[k];let changed=false;
 n.oninput=()=>{
 const v=n.type==='color'?n.value:+n.value;if(n.type!=='color'&&(n.value===''||!Number.isFinite(v)))return;
 if(!changed)remember();changed=true;
 o.p[k]=n.type==='color'?v:clamp(['count','seed'].includes(k)?Math.round(v):v,+n.min,+n.max);stop()
 };
 n.onchange=()=>{changed=false;n.value=o.p[k]};n.onblur=()=>changed=false
 })
}
function bg(){
 const b=S.bg;for(let k of ['mode','one','two'])$(k).value=b[k];
 $('colors').hidden=['alpha','pic'].includes(b.mode);$('second').hidden=b.mode!=='grad';
 $('bgpic').hidden=b.mode!=='pic';$('bgpic').value=b.pic
}
for(const id of ['mode','one','two','bgpic'])bind($(id),v=>{if(id==='bgpic')S.bg.pic=+v;else S.bg[id]=v;bg()});
function refresh(){const t=clock,r90=regie90;stop();props();control80();if(scene6)tab6(t);else tab52(activeTab);if(ki82){control82();laden82()}else kopf91();if(r90)tabRegie90();layers();bg();historyButtons();pflege110();note(selected()?.d?fehler110?'Die 3D-Ebene wird nicht gezeichnet · '+fehler110:'3D-Ebene · Objekte und Kamera rechts · «Arbeitsansicht» zum Bauen mit Griffen':selected()?'Ecken ziehen zum Skalieren · Goldener Griff zum Drehen':'Bild oder Text auswählen')}
function demo(){
 remember();S.items=[];S.bg={mode:'grad',one:'#164d6a',two:'#020918',pic:0};
 item({i:1,x:960,y:540,w:1920,opacity:80});const o=photo(0,960,375,610);
 textItem('KodiniTools',735,136);textItem('K O D I N I T O O L S . C O M',884,37,'#ffda92');S.id=o.id;S.seconds=8;
 o.fx={entry:'small',tin:1.2,spin:0,float:10,hz:.4,exit:'fade',tout:.7};
 S.items[2].fx={entry:'bottom',delay:.55,tin:1,exit:'fade',tout:.5};
 S.items[3].fx={entry:'fade',delay:1.35,tin:1,exit:'fade',tout:.4};refresh()
}
$('demo').onclick=demo;
$('addText').onclick=()=>{remember();textItem('Dein Text');activeTab=false;refresh();$('txt').select()};
function point(e){const r=cv.getBoundingClientRect();return [(e.clientX-r.left)*1920/r.width,(e.clientY-r.top)*1080/r.height]}
function hit(x,y){
 return S.items.slice().reverse().find(o=>{
 if(o.hidden||o.d)return false;
 const [w,h]=dims(o),a=o.r*Math.PI/180,X=x-o.x,Y=y-o.y;
 const u=X*Math.cos(a)+Y*Math.sin(a),v=Y*Math.cos(a)-X*Math.sin(a);
 if(Math.abs(u)>w/2||Math.abs(v)>h/2)return false;
 if(o.i==null||o.id===S.id)return true;
 const sample=assets[o.i].sample;
 return sample.getImageData(clamp(Math.floor((u/w+.5)*128),0,127),clamp(Math.floor((v/h+.5)*128),0,127),1,1).data[3]>8
 })
}
const art=$('art');
art.onpointerdown=e=>{
 if(e.button!==0||drag||e.target.id==='sicht110')return;
 if(pathMode){pathClick(...point(e));return}
 if(editing53&&selected()&&clock!=null&&!$('make53').disabled){
 const o=selected();pause52();const [x,y]=point(e);canvasDrag={o,x,y,t:clock,k:point53(o,clock),id:e.pointerId,z:E.kameraAktiv(S.camera)?E.kameraFuerTiefe(E.kamera(S.camera,clock,true),fx(o).depth).z:1};art.setPointerCapture(e.pointerId);return
 }
 if(clock!=null){stop();note('Bearbeitungsansicht');return}
 const [x,y]=point(e),handle=e.target.tagName==='I',o=handle?selected():hit(x,y);S.id=o?.id;refresh();if(!o)return;
 art.setPointerCapture(e.pointerId);drag={o,x,y,initial:{...o},kind:handle?(e.target.className==='turn'?'rotate':'scale'):'move',id:e.pointerId}
};
art.onpointermove=e=>{
 if(e.target.id==='sicht110')return;
 const [x,y]=point(e);
 if(canvasDrag){
 const q=canvasDrag;if(q.id!==e.pointerId)return;
 if(!q.point){remember();q.point=put53(q.o,q.t)}
 q.point.x=Math.round(q.k.x+(x-q.x)/q.z);q.point.y=Math.round(q.k.y+(y-q.y)/q.z);timeline53();time52(q.t);return
 }
 if(pathMode){cv.style.cursor='crosshair';pathPreview(x,y);return}if(!drag){cv.style.cursor=hit(x,y)?'move':'default';return}
 const {o,initial:a,kind}=drag;if(e.pointerId!==drag.id)return;
 if(!drag.moved){remember();drag.moved=true}
 if(kind==='move'){o.x=clamp(Math.round(a.x+x-drag.x),0,1920);o.y=clamp(Math.round(a.y+y-drag.y),0,1080)}
 else if(kind==='scale'){if(o.d||o.p)return;const k=o.i==null?'size':'w';o[k]=clamp(Math.round(a[k]*Math.hypot(x-a.x,y-a.y)/Math.max(1,Math.hypot(drag.x-a.x,drag.y-a.y))),8,k==='size'?900:9600)}
 else{o.r=Math.round((Math.atan2(y-a.y,x-a.x)*180/Math.PI+90+540)%360-180);if(e.shiftKey)o.r=15*Math.round(o.r/15)}
 for(const k of ['x','y','size','w','r'])if($('p_'+k))$('p_'+k).value=o[k];draw()
};
art.onlostpointercapture=()=>{canvasDrag=null;drag=null};
document.onkeydown=e=>{if(modal54.open||manager55.open||show6.open||busy55||$('kiFrage83').open||$('regFrage92').open||$('marke100').open)return;
 if(e.target.matches('input,textarea,select')||drag)return;
 if(vor82){if(e.key==='Escape')schau82(false);else if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();play52()}return}
 const k=e.key.toLowerCase(),o=selected();
 if(e.ctrlKey||e.metaKey){if(['z','y'].includes(k)){e.preventDefault();$(k==='y'||e.shiftKey?'redo':'undo').click()}return}
 if(k==='escape'&&pathMode){stop();return}
 if(k===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();play52();return}
 if(k==='delete'&&sicht110){weg110();return}if(k==='escape'&&sicht110){sicht110Aus();return}if(k==='delete'&&editing53){$('del53').click();return}if(k==='delete'&&scene6){$('camDel6').click();return}if(k==='delete')remove(o);if(k==='escape'){S.id=0;refresh()}
 if((editing53||scene6)&&k.startsWith('arrow')){e.preventDefault();to53(now53()+(k==='arrowleft'||k==='arrowdown'?-1:1)*(e.shiftKey?.1:1/30));return}if(o&&k.startsWith('arrow')){e.preventDefault();remember();let n=e.shiftKey?10:1;o.x=clamp(o.x+n*((k==='arrowright')-(k==='arrowleft')),0,1920);o.y=clamp(o.y+n*((k==='arrowdown')-(k==='arrowup')),0,1080);refresh()}
};
async function asset(src,name){return attach55(await decode55(src,name))}
async function decode55(src,name){
 const img=new Image();img.src=src;await img.decode();
 const sample=document.createElement('canvas');sample.width=sample.height=128;
 const c=sample.getContext('2d',{willReadFrequently:true});c.drawImage(img,0,0,128,128);c.getImageData(0,0,1,1);
 return {img,name,sample:c,ratio:img.naturalWidth/img.naturalHeight}
}
function attach55(data){
 const {img,name}=data,i=assets.push(data)-1;
 const b=document.createElement('button'),n=document.createElement('span');n.textContent=name;b.className='thumb';b.title=name;b.append(img,n);b.draggable=true;img.draggable=false;
 b.ondragstart=e=>e.dataTransfer.setData('application/kodini',String(i));
 b.onclick=()=>{remember();photo(i);refresh()};$('library').append(b);$('bgpic').add(new Option(name,i));$('count').textContent='Bilder · '+assets.length;return i
}
const read=f=>new Promise((ok,no)=>{let r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});
// Bilddatei als Daten-Adresse; SVG nur ohne Skripte, mit festen Massen aus dem Bildausschnitt (seit 10.0 eigene Funktion, auch für «Marke aus Website»)
async function quelle100(f){
 const ext=f.name.split('.').pop().toLowerCase();if(!['png','jpg','jpeg','webp','svg'].includes(ext))throw Error();
 let src=await read(f);
 if(ext==='svg'){
 const xml=new DOMParser().parseFromString(await f.text(),'image/svg+xml'),svg=xml.documentElement;
 if(svg.localName!=='svg'||xml.querySelector('script,foreignObject,parsererror'))throw Error();
 const vb=svg.viewBox.baseVal;
 if(vb.width&&vb.height){svg.setAttribute('width',vb.width);svg.setAttribute('height',vb.height)}
 src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
 }
 return src
}
async function load(files,background,x=960,y=540){
 let added=0,failed=0;
 for(const f of files){
 try{
 const i=await asset(await quelle100(f),f.name);if(!added)remember();
 if(background){S.bg.mode='pic';S.bg.pic=i}else photo(i,clamp(x+added*32,0,1920),clamp(y+added*32,0,1080));added++
 }catch{failed++}
 }
 refresh();note(added+' geladen'+(failed?' · '+failed+' nicht lesbar':''))
}
$('upload').onclick=()=>{asBg=false;$('files').multiple=true;$('files').click()};
$('bgload').onclick=()=>{asBg=true;$('files').multiple=false;$('files').click()};
$('files').onchange=e=>{load(Array.from(e.target.files),asBg);e.target.value=''};
document.ondragover=e=>{e.preventDefault();$('work').classList.add('drag')};
document.ondragend=document.ondragleave=()=>$('work').classList.remove('drag');
document.ondrop=e=>{
 e.preventDefault();document.ondragend();if(busy55||manager55.open||modal54.open||show6.open||vor82)return;const [x,y]=art.contains(e.target)?point(e):[960,540];
 const i=e.dataTransfer.getData('application/kodini');
 if(i!==''&&assets[+i]){remember();photo(+i,x,y);refresh()}else{const alle=Array.from(e.dataTransfer.files),musik=alle.find(f=>T80.endungErlaubt(f.name)),rest=alle.filter(f=>!T80.endungErlaubt(f.name));if(musik)import80(musik);if(rest.length||!musik)load(rest,false,x,y)}
};
$('fontFile').onchange=async e=>{
 const f=e.target.files[0],o=selected();e.target.value='';if(!f||!o)return;
 try{const id='Eigene Schrift '+fonts.length,bytes=await f.arrayBuffer(),face=await new FontFace(id,bytes).load();customFonts.push([id,bytes]);faces55.push(face);document.fonts.add(face);fonts.push(id);remember();o.font=fonts.length-1;refresh();note(f.name+' geladen')}catch{note('Schrift konnte nicht geladen werden.')}
};
