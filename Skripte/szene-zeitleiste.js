// Kodini Animation Studio · Szeneneditor · Keyframes und Zeitleiste
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
function point53(o,t){
 const list=keys53(o),def={x:0,y:0,s:100,r:0,a:o.opacity,e:'linear'};
 if(!list.length)return def;
 const b=list.findIndex(k=>position53(o,k)>=t);
 if(b<0)return {...list.at(-1)};
 if(b===0)return {...list[0]};
 const first=list[b-1],last=list[b],v=(t-position53(o,first))/(position53(o,last)-position53(o,first));
 if(v>=.999999)return {...last};
 const p=first.e==='hold'?0:first.e==='soft'?v*v*(3-2*v):v;
 for(const k of ['x','y','s','r','a'])def[k]=first[k]+p*(last[k]-first[k]);
 def.e=first.e;return def
}
function exact53(o,t=now53()){return keys53(o).find(k=>Math.abs(position53(o,k)-t)<.00051)}
function put53(o,t){
 const prev=exact53(o,t);if(prev)return prev;
 const key={...point53(o,t),u:clamp((t-start53(o))/(end53(o)-start53(o)),0,1)};
 (o.keys??=[]).push(key);o.keys.sort((a,b)=>a.u-b.u);return key
}
function limits53(o,a,b){
 a=fmt53(clamp(a,0,length52()-.01));b=fmt53(clamp(b,a+.01,length52()));
 o.fx={...fx(o),delay:a,legacy:false};o.end53=b===length52()?null:b
}
function control53(){
 const o=selected(),t=now53();
 for(const b of ['add53','make53'])$(b).disabled=!o||t<start53(o)-.00001||t>end53(o)+.00001;
 if(!editing53)return;
 $('keyName').textContent=!o?'Eine Spur auswählen':name6(o);
 $('keyFields').hidden=!o;if(!o)return;
 const set=(id,val)=>{if(document.activeElement!==$(id))$(id).value=val};
 set('begin53',fmt53(start53(o)));set('end53',fmt53(end53(o)));
 const k=exact53(o),values=k||point53(o,t),disabled=$('make53').disabled;
 $('keyStatus').textContent=disabled?'Zeitpunkt außerhalb der Spur':(k?'◆ Keyframe':'◇ Position')+' · '+t.toFixed(3)+' s';
 $('del53').disabled=!k;$('prev53').disabled=!keys53(o).some(q=>position53(o,q)<t-.00051);$('next53').disabled=!keys53(o).some(q=>position53(o,q)>t+.00051);
 for(const p of ['x','y','s','r','a','e']){
 const n=$('k'+p);n.disabled=disabled;
 set(n.id,p==='e'?values.e:fmt53(values[p]+(p==='x'?o.x:p==='y'?o.y:0)))
 }
}
function sync53(){
 const t=now53();
 $('timeline').style.setProperty('--pos',100*t/length52()+'%');
 $('timeline').querySelectorAll('.dia').forEach(el=>el.classList.toggle('here',Math.abs(+el.dataset.time-t)<.00051));
 control53();control6();if(regie90&&!raf)zeig90();sync110()
}
function to53(t){
 pathMode=null;$('pathHint').hidden=true;pause52();time52(clamp(t,0,length52()));pause52();
 note('Zeitansicht · ■ für Grundpositionen')
}
function keyTab53(o,t){
 editing53=true;pathMode=null;$('pathHint').hidden=true;aus90();
 if(o)S.id=o.id;
 $('props').hidden=$('effects').hidden=true;$('kfPanel').hidden=false;
 scene6=false;$('scene6').hidden=true;$('sceneTab').classList.remove('activeBtn');
 $('objectTab').classList.remove('activeBtn');$('fxTab').classList.remove('activeBtn');$('keyTab').classList.add('activeBtn');
 layers();to53(t??(o?clamp(now53(),start53(o),end53(o)):0))
}
function view53(timeline){
 $('timeline').hidden=!timeline;$('layers').hidden=timeline;
 $('timelineTab').classList.toggle('activeBtn',timeline);$('layersTab').classList.toggle('activeBtn',!timeline);
 $('add53').hidden=!timeline;if(timeline)zeile80()
}
$('layersTab').onclick=()=>view53(false);
$('timelineTab').onclick=()=>view53(true);
$('keyTab').onclick=()=>{view53(true);keyTab53(selected())};
$('make53').onclick=$('add53').onclick=()=>{
 const o=selected();if(!o)return;
 const t=clamp(now53(),start53(o),end53(o));if(!exact53(o,t)){remember();put53(o,t)}
 keyTab53(o,t)
};
$('del53').onclick=()=>{
 const o=selected(),k=o&&exact53(o);if(!k)return;
 remember();o.keys.splice(o.keys.indexOf(k),1);keyTab53(o,now53())
};
for(const dir of [-1,1])$(dir===1?'next53':'prev53').onclick=()=>{
 const o=selected(),a=keys53(o).map(k=>position53(o,k)).filter(t=>dir*(t-now53())>.00051);
 if(a.length)to53(dir===1?a[0]:a.at(-1))
};
for(const name of ['begin53','end53'])$(name).onchange=e=>{
 const o=selected(),v=+e.target.value;remember();
 if(name==='begin53')limits53(o,Math.min(v,end53(o)-.01),end53(o));
 else limits53(o,start53(o),v);
 e.target.value=fmt53(name==='begin53'?start53(o):end53(o));keyTab53(o)
};
for(const p of ['x','y','s','r','a','e'])$('k'+p).onchange=e=>{
 const o=selected();if(!o||e.target.disabled)return;
 const t=clamp(now53(),start53(o),end53(o));remember();const k=put53(o,t);
 const [lo,hi]=({a:[0,100],s:[1,1000],r:[-36000,36000]})[p]||[-8000,8000];
 if(p==='e')k.e=e.target.value;
 else{const val=clamp(+e.target.value,lo,hi);e.target.value=val;k[p]=val-(p==='x'?o.x:p==='y'?o.y:0)}
 timeline53();to53(t)
};
function element53(tag,cls,text){
 const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n
}
function timeline53(){
 const root=$('timeline'),scroll=root.scrollTop;root.replaceChildren();
 const head=element53('div','track53'),ruler=element53('div','lane');ruler.id='ruler53';
 for(let j=0;j<=8;j++)ruler.append(element53('span','',+((length52()*j/8).toFixed(2))+'s'));
 head.append(element53('small','','Zeit (s)'),ruler);root.append(head);
 ruler.onpointerdown=e=>begin53(e,null,ruler);
 root.append(zeileBau90());
 const camRow=element53('div','track53'+(scene6?' active':'')),camLabel=element53('button','trackLabel','◎  Kamera'),camLane=element53('div','lane');
 camLabel.onclick=()=>tab6();camLabel.title='Kamera · Reiter Szene';
 for(const k of camKeys6()){const dot=element53('i','dia cam');dot.dataset.part='cam';dot.dataset.time=k.t;dot.cam6=k;dot.title='Kamerapunkt · '+fmt53(k.t)+' s';dot.style.left=100*k.t/length52()+'%';camLane.append(dot)}
 camLane.onpointerdown=e=>camDrag6(e,camLane);camRow.append(camLabel,camLane);root.append(camRow,zeileBau80());
 for(const o of S.items.slice().reverse()){
 const row=element53('div','track53'+(S.id===o.id?' active':''));
 const label=element53('button','trackLabel',(o.hidden?'○ ':o.d?'◆  ':o.p?'✦  ':o.i==null?'T  ':'▧  ')+name6(o));
 label.onclick=()=>keyTab53(o);label.title=label.textContent;
 const lane=element53('div','lane'),block=element53('div','block53'+(o.d?' drei':o.p?' part':o.i==null?' text':''));
 if(o.hidden)block.style.opacity=.35;
 const a=start53(o),b=end53(o),D=length52();
 block.style.left=a/D*100+'%';block.style.width=(b-a)/D*100+'%';block.title='Verschieben · '+fmt53(a)+' – '+fmt53(b)+' s';
 const left=element53('i','edge53'),right=element53('i','edge53 end');
 left.dataset.part='left';right.dataset.part='right';block.dataset.part='body';
 block.append(left,right);lane.append(block);
 for(const k of keys53(o)){
 const dot=element53('i','dia'),t=position53(o,k);dot.dataset.part='key';dot.dataset.time=t;dot.key53=k;
 dot.title='Keyframe · '+fmt53(t)+' s';dot.style.left=100*t/D+'%';lane.append(dot)
 }
 if(o.d&&dreiGut110(o.d))for(const u of D110.zeiten(o.d)){const dot=element53('i','dia drei'),t=zeitVon110(o,u);dot.dataset.time=t;dot.style.left=100*t/D+'%';lane.append(dot)}
 lane.onpointerdown=e=>begin53(e,o,lane);
 row.append(label,lane);root.append(row)
 }
 root.scrollTop=scroll;zeile80();sync53()
}
function begin53(e,o,lane){
 if(e.button!==0||trackDrag)return;
 e.preventDefault();document.activeElement?.blur();
 const rect=lane.getBoundingClientRect(),D=length52(),part=e.target.dataset.part,key=e.target.key53;
 const sec=x=>clamp(Math.round(100*D*(x-rect.left)/rect.width)/100,0,D);
 const snap=(t,ev)=>rast81(t,rect.width,ev);
 const a=o?start53(o):0,b=o?end53(o):D,t0=key?position53(o,key):snap(sec(e.clientX),e);
 if(o)keyTab53(o,t0);else to53(t0);
 let moved=false;
 trackDrag=e.pointerId;
 const move=ev=>{
 if(ev.pointerId!==trackDrag)return;
 if(!part){to53(snap(sec(ev.clientX),ev));return}
 if(!moved&&Math.abs(ev.clientX-e.clientX)<3)return;
 if(!moved){remember();moved=true}
 const diff=(ev.clientX-e.clientX)/rect.width*D;
 let t=t0;
 if(part==='key'){
 const keys=keys53(o),i=keys.indexOf(key);
 const min=i?position53(o,keys[i-1])+.001:a,max=i<keys.length-1?position53(o,keys[i+1])-.001:b;
 t=clamp(snap(sec(ev.clientX),ev),min,max);key.u=(t-a)/(b-a)
 }else if(part==='left'){limits53(o,Math.min(b-.01,snap(a+diff,ev)),b);t=start53(o)}
 else if(part==='right'){limits53(o,a,snap(b+diff,ev));t=end53(o)}
 else{const delta=clamp(snap(a+diff,ev)-a,-a,D-b);limits53(o,a+delta,b+delta);t=t0+delta}
 timeline53();to53(t)
 };
 const up=ev=>{if(ev.pointerId!==trackDrag)return;trackDrag=null;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up)};
 window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up)
}
