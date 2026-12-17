// Kodini Animation Studio · Szeneneditor · Reiter Szene: Kamera, Bilderfolge, Animationsvorlagen (Etappe 6.1)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
// Etappe 6.1 · Reiter Szene: Kamera, Bilderfolge, Animationsvorlagen
const camKeys6=()=>S.camera?.keys||[];
const camExact6=(t=now53())=>camKeys6().find(k=>Math.abs(k.t-t)<.00051);
function camPut6(t){
 const prev=camExact6(t);if(prev)return prev;
 S.camera??={keys:[],shake:0,shakeHz:8};
 const v=E.kamera(S.camera,t,true),k={t:fmt53(t),x:v.x,y:v.y,z:v.z,r:v.r,e:v.e};
 S.camera.keys.push(k);S.camera.keys.sort((a,b)=>a.t-b.t);return k
}
function tab6(t){
 aus90();editing53=false;scene6=true;pathMode=null;$('pathHint').hidden=true;
 for(const id of ['props','effects','kfPanel'])$(id).hidden=true;$('scene6').hidden=false;
 for(const id of ['objectTab','fxTab','keyTab'])$(id).classList.remove('activeBtn');$('sceneTab').classList.add('activeBtn');
 templates6();control80();layers();to53(t??clock??0)
}
function control6(){
 if(!scene6)return;
 const t=now53(),k=camExact6(t),v=k||E.kamera(S.camera,t,true);
 const set=(id,val)=>{if(document.activeElement!==$(id))$(id).value=val};
 for(const p of ['x','y','z','r'])set('cam_'+p,fmt53(v[p]));set('cam_e',v.e);
 set('cam_shake',S.camera?.shake||0);set('cam_hz',S.camera?.shakeHz||8);
 $('camStatus6').textContent=(k?'◆ Kamerapunkt':'◇ Kamera')+' · '+t.toFixed(3)+' s';
 $('camDel6').disabled=!k;
 $('camPrev6').disabled=!camKeys6().some(q=>q.t<t-.00051);$('camNext6').disabled=!camKeys6().some(q=>q.t>t+.00051);
 $('tplApply6').disabled=$('tplSave6').disabled=!selected()
}
function camDrag6(e,lane){
 if(e.button!==0||trackDrag)return;
 e.preventDefault();document.activeElement?.blur();
 const rect=lane.getBoundingClientRect(),D=length52(),key=e.target.cam6;
 const sec=x=>clamp(Math.round(100*D*(x-rect.left)/rect.width)/100,0,D);
 const snap=(t,ev)=>rast81(t,rect.width,ev);
 const t0=key?key.t:snap(sec(e.clientX),e);
 if(!scene6)tab6(t0);else to53(t0);
 let moved=false;trackDrag=e.pointerId;
 const move=ev=>{
 if(ev.pointerId!==trackDrag)return;
 if(!key){to53(snap(sec(ev.clientX),ev));return}
 if(!moved&&Math.abs(ev.clientX-e.clientX)<3)return;
 if(!moved){remember();moved=true}
 const keys=S.camera.keys,i=keys.indexOf(key),min=i?keys[i-1].t+.001:0,max=i<keys.length-1?keys[i+1].t-.001:D;
 key.t=fmt53(clamp(snap(sec(ev.clientX),ev),min,max));timeline53();to53(key.t)
 };
 const up=ev=>{if(ev.pointerId!==trackDrag)return;trackDrag=null;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up)};
 window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up)
}
$('sceneTab').onclick=()=>{view53(true);tab6()};
$('camSet6').onclick=()=>{const t=now53();if(!camExact6(t)){remember();camPut6(t)}timeline53();to53(t)};
$('camDel6').onclick=()=>{const k=camExact6();if(!k)return;remember();S.camera.keys.splice(S.camera.keys.indexOf(k),1);timeline53();to53(now53())};
for(const dir of [-1,1])$(dir===1?'camNext6':'camPrev6').onclick=()=>{
 const a=camKeys6().map(k=>k.t).filter(t=>dir*(t-now53())>.00051);
 if(a.length)to53(dir===1?a[0]:a.at(-1))
};
for(const p of ['x','y','z','r','e'])$('cam_'+p).onchange=e=>{
 const t=now53(),raw=+e.target.value;
 if(p!=='e'&&(e.target.value===''||!Number.isFinite(raw)))return control6();
 remember();const k=camPut6(t);
 if(p==='e')k.e=e.target.value;
 else{const [lo,hi]=p==='z'?[5,1000]:p==='r'?[-36000,36000]:[-20000,20000];k[p]=clamp(raw,lo,hi)}
 timeline53();to53(t);note('Kamerapunkt gesetzt · Vorschau zum Abspielen')
};
for(const [id,key,lo,hi] of [['cam_shake','shake',0,200],['cam_hz','shakeHz',.1,20]])$(id).onchange=e=>{
 const v=+e.target.value;if(e.target.value===''||!Number.isFinite(v))return control6();
 remember();S.camera??={keys:[],shake:0,shakeHz:8};S.camera[key]=clamp(v,lo,hi);to53(now53())
};
$('addPart6').onclick=()=>{
 remember();item({p:E.partikelStart('funken',Math.floor(Math.random()*999999)),y:E.PARTIKEL.funken.start.y});
 activeTab=false;scene6=false;refresh();note('Partikel · Vorlage und Werte rechts anpassen · Vorschau zum Abspielen')
};

// Bilderfolge
const show6=$('show6');let pick6=[];
for(const [k,v] of Object.entries(E.FOLGE_UEBERGAENGE))$('showMode6').add(new Option(v,k));
function cfg6(){
 const n=(id,lo,hi,def)=>{const v=+$(id).value;return $(id).value===''||!Number.isFinite(v)?def:clamp(v,lo,hi)};
 return {hold:n('showHold6',.5,30,2.5),trans:n('showTrans6',.1,5,.8),mode:$('showMode6').value,start:n('showStart6',0,59,0)}
}
function sum6(){
 const plan=E.bilderfolge(pick6.length,cfg6()),too=plan.ende>60;
 $('showInfo6').textContent=!pick6.length?'Mindestens ein Bild wählen.':pick6.length+' Bilder · Ende bei '+plan.ende.toFixed(2)+' s'+(too?' · Länger als 60 s. Standzeit oder Anzahl verringern.':plan.ende>length52()?' · Szene wird auf '+Math.ceil(plan.ende-1e-9)+' s verlängert':'');
 $('showGo6').disabled=!pick6.length||too
}
function pics6(){
 const box=$('showPics6');box.replaceChildren();
 assets.forEach((a,i)=>{
 const b=document.createElement('button'),n=pick6.indexOf(i);b.title=a.name;b.append(a.img.cloneNode());
 if(n>=0){b.className='on';const m=document.createElement('b');m.textContent=n+1;b.append(m)}
 b.onclick=()=>{const j=pick6.indexOf(i);if(j>=0)pick6.splice(j,1);else pick6.push(i);pics6()};box.append(b)
 });
 sum6()
}
for(const id of ['showHold6','showTrans6','showStart6','showMode6'])$(id).oninput=sum6;
$('show6btn').onclick=()=>{pause52();pick6=[];pics6();show6.showModal()};
$('showClose6').onclick=()=>show6.close();
$('showGo6').onclick=()=>{
 const cfg=cfg6(),plan=E.bilderfolge(pick6.length,cfg);if(!pick6.length||plan.ende>60)return;
 remember();const need=Math.ceil(plan.ende-1e-9);if(need>length52())S.seconds=clamp(need,1,60);
 const ken=$('showKen6').checked,cover=$('showFit6').value==='cover';
 pick6.forEach((i,j)=>{
 const a=assets[i],p=plan.liste[j],w=cover?Math.max(1920,1080*a.ratio):Math.min(1920,1080*a.ratio);
 const o=photo(i,960,540,Math.round(w));
 o.fx={entry:p.entry,exit:p.exit,tin:p.tin,tout:p.tout,ease:ken?'linear':'soft',zoom:ken?112:100};limits53(o,p.start,p.end)
 });
 const n=pick6.length;show6.close();refresh();note(n+' Bilder als Folge angelegt · Vorschau zum Abspielen')
};

// Animationsvorlagen
const store6='kodini-vorlagen-61';
function own6(){
 try{
 const a=JSON.parse(localStorage.getItem(store6)||'[]');
 return Array.isArray(a)?a.flatMap(v=>{try{return [{...E.pruefeVorlage(v),id:typeof v.id==='string'&&v.id.startsWith('u:')?v.id:'u:'+crypto.randomUUID()}]}catch{return []}}):[]
 }catch{return []}
}
function saveOwn6(list){localStorage.setItem(store6,JSON.stringify(list.map(({id,name,fx,keys,span})=>({id,name,fx,keys,span}))))}
const all6=()=>[...E.VORLAGEN,...own6()];
function describe6(v){
 const f=v.fx,parts=[];
 if(f.entry&&f.entry!=='none')parts.push('Eintritt');if(f.exit&&f.exit!=='none')parts.push('Austritt');
 if(f.zoom&&f.zoom!==100)parts.push('Zoom');if(f.spin)parts.push('Drehung');if(f.float||f.pulse)parts.push('Bewegung');
 if(f.glow)parts.push('Glühen');if(f.shine)parts.push('Lichtreflex');if(f.letters&&f.letters!=='none')parts.push('Buchstaben');
 if(v.keys.length)parts.push(v.keys.length+' Keyframes');
 return (parts.join(' · ')||'Ohne Effekte')+(v.span?' · Spur '+v.span+' s':'')+(v.nurText?' · für Text':'')
}
function info6(){
 const v=all6().find(v=>v.id===$('tpl6').value);
 $('tplDel6').disabled=!v||!v.id.startsWith('u:');$('tplInfo6').textContent=v?describe6(v):''
}
function templates6(pick){
 const s=$('tpl6'),prev=pick??s.value,own=own6();s.replaceChildren();
 const g1=document.createElement('optgroup');g1.label='Mitgeliefert';E.VORLAGEN.forEach(v=>g1.append(new Option(v.name,v.id)));s.append(g1);
 if(own.length){const g2=document.createElement('optgroup');g2.label='Eigene';own.forEach(v=>g2.append(new Option(v.name,v.id)));s.append(g2)}
 if([...E.VORLAGEN,...own].some(v=>v.id===prev))s.value=prev;info6()
}
$('tpl6').onchange=info6;
$('tplApply6').onclick=()=>{
 const o=selected(),v=all6().find(v=>v.id===$('tpl6').value);if(!o||!v)return;
 remember();const d=fx(o).delay;
 o.fx={...structuredClone(v.fx),delay:d,legacy:false};o.keys=structuredClone(v.keys);
 if(v.span!=null)limits53(o,d,d+v.span);
 refresh();note('Vorlage „'+v.name+'“ auf '+name6(o).slice(0,40)+' angewendet'+(v.nurText&&(o.i!=null||o.p)?' · Buchstabeneffekte wirken nur bei Text':''))
};
$('tplSave6').onclick=()=>{
 const o=selected();if(!o)return;
 try{
 const own=own6();if(own.length>=100)throw Error('Maximal 100 eigene Vorlagen. Bitte zuerst eine löschen.');
 const name=name55('Name der Animationsvorlage',(name6(o)||'Ebene').slice(0,40)+' · Animation');if(!name)return;
 const f=fx(o),out={};
 for(const [k,v] of Object.entries(f))if(!['delay','legacy'].includes(k)&&JSON.stringify(v)!==JSON.stringify(defaults52[k]))out[k]=structuredClone(v);
 const v=E.pruefeVorlage({name:name.slice(0,60),fx:out,keys:keys53(o),span:o.end53==null?null:fmt53(end53(o)-start53(o))});
 v.id='u:'+crypto.randomUUID();own.push(v);saveOwn6(own);templates6(v.id);note('Vorlage „'+v.name+'“ gesichert')
 }catch(e){note(e.message)}
};
$('tplDel6').onclick=()=>{
 const id=$('tpl6').value,own=own6(),v=own.find(v=>v.id===id);
 if(!v||!confirm('Eigene Vorlage „'+v.name+'“ löschen?'))return;
 saveOwn6(own.filter(x=>x.id!==id));templates6();note('Vorlage gelöscht')
};
$('tplOut6').onclick=()=>{
 const own=own6();if(!own.length){note('Noch keine eigenen Vorlagen. Zuerst „Ebene als Vorlage“ wählen.');return}
 const blob=new Blob([JSON.stringify(E.vorlagenDatei(own),null,1)],{type:'application/json'}),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download='Kodini-Animationsvorlagen.json';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),60000);note(own.length+' eigene Vorlagen exportiert')
};
$('tplIn6').onclick=()=>$('tplFile6').click();
$('tplFile6').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
 if(file.size>1048576)throw Error('Vorlagendatei grösser als 1 MiB.');
 let d;try{d=JSON.parse(await file.text(),(k,v)=>{if(['__proto__','constructor','prototype'].includes(k))throw Error();return v})}catch{throw Error('Vorlagendatei nicht lesbar.')}
 const {gut,schlecht}=E.pruefeVorlagenDatei(d),own=own6();
 if(own.length+gut.length>100)throw Error('Maximal 100 eigene Vorlagen. Import abgebrochen.');
 for(const v of gut){let name=v.name,n=1;while(own.some(x=>x.name===name)){const s=' ('+(++n)+')';name=v.name.slice(0,60-s.length)+s}own.push({...v,name,id:'u:'+crypto.randomUUID()})}
 saveOwn6(own);templates6();note(gut.length+' Vorlagen importiert'+(schlecht?' · '+schlecht+' ungültig übersprungen':''))
 }catch(err){note(err.message)}
};
templates6();
