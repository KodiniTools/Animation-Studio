// Kodini Animation Studio · Szeneneditor · Drehbuch: Abschnitte der Szene (Etappe 9.0)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
/* ── Etappe 9.0 · Drehbuch: Abschnitte der Szene. Lokale Funktion ohne Internet und ohne KI ───── */
function aus90(){regie90=false;$('regie90').hidden=true;$('regieTab').classList.remove('activeBtn')}
function tabRegie90(){
 tab52(false);$('props').hidden=true;$('objectTab').classList.remove('activeBtn');
 regie90=true;$('regie90').hidden=false;$('regieTab').classList.add('activeBtn');zeig90()
}
/** Gewählter Abschnitt. Ohne gültige Wahl der Abschnitt an der Zeitmarke. */
function wahl90(){
 const l=S.regie?.abschnitte;if(!l)return null;
 return l.find(a=>a.id===regSel90)||R90.bei(S.regie,now53())
}
/** Führt eine Änderung am Drehbuch als einen Rückgängig-Schritt aus. Geprüft wird vorher an einer Kopie. */
function tu90(fn,text){
 if(vor82)return false;
 try{fn(structuredClone(S))}catch(e){note(e.message);return false}
 remember();const r=fn(S);refresh();note(typeof text==='function'?text(r):text);return true
}
function zeit90(a){return fmt53(a.start).toFixed(2)+' – '+fmt53(a.ende).toFixed(2)+' s'}
function zeig90(){
 if(!regie90)return;
 const l=S.regie?.abschnitte;$('regLeer90').hidden=!!l;$('regDa90').hidden=!l;if(!l)return;
 const a=wahl90(),i=l.indexOf(a),letzter=i===l.length-1;regSel90=a.id;
 const liste=$('regListe90');liste.replaceChildren();
 l.forEach((x,j)=>{
  const b=element53('button',x===a?'activeBtn':'');b.setAttribute('role','option');b.setAttribute('aria-selected',x===a);
  b.append(element53('span','',(j+1)+' · '+x.name),element53('small','',zeit90(x)));
  b.onclick=()=>{regSel90=x.id;to53(x.start);timeline53();zeig90()};liste.append(b)
 });
 const set=(id,v)=>{if(document.activeElement!==$(id))$(id).value=v};
 set('regName90',a.name);set('regAbsicht90',a.absicht);set('regText90',a.text);set('regKamera90',a.kamera);set('regUe90',a.uebergang);set('regBlende90',a.blende);
 const t=now53(),drin=t-a.start>=R90.GRENZEN.kurz-.0005&&a.ende-t>=R90.GRENZEN.kurz-.0005;
 $('regTeilen90').disabled=!drin||l.length>=R90.GRENZEN.abschnitte;$('regTeilen90').textContent=drin?'Teilen · '+fmt53(t).toFixed(2)+' s':'Teilen';
 $('regVerbinden90').disabled=letzter;$('regVor90').disabled=i===0;$('regNach90').disabled=letzter;
 for(const id of ['regUe90','regBlende90','regUeTun90'])$(id).disabled=letzter;
 $('regBlende90').disabled=letzter||a.uebergang==='none';
 $('regUeTun90').textContent=letzter?'Letzter Abschnitt: kein Übergang':'Übergang anwenden';
 const box=$('regEbenen90');box.replaceChildren();
 $('regEbenenTitel90').textContent=S.items.length?'Ebenen dieses Abschnitts ('+R90.ebenen(S,a.id).length+' von '+S.items.length+')':'Die Szene hat noch keine Ebenen';
 for(const o of S.items.slice().reverse()){
  const zeile=document.createElement('label'),haken=document.createElement('input'),anderer=o.abschnitt!=null&&o.abschnitt!==a.id?l.find(x=>x.id===o.abschnitt):null;
  haken.type='checkbox';haken.checked=o.abschnitt===a.id;
  haken.onchange=()=>tu90(s=>R90.zuordnen(s,o.id,haken.checked?a.id:null),haken.checked?'Ebene dem Abschnitt zugeordnet':'Zuordnung gelöst');
  zeile.append(haken,element53('span','',name6(o)));
  if(anderer)zeile.append(element53('small','',anderer.name));
  box.append(zeile)
 }
}
/** Zeile „Drehbuch“ der Zeitleiste: Abschnitte als Blöcke, Grenzen zum Ziehen. */
function zeileBau90(){
 const l=S.regie?.abschnitte,row=element53('div','track53'+(regie90?' active':'')),label=element53('button','trackLabel','▤  Drehbuch'),lane=element53('div','lane regie90'+(l?'':' leer'));
 label.onclick=()=>{stop();tabRegie90()};label.title='Drehbuch · Abschnitte der Szene';row.id='zeile90';
 if(!l){lane.textContent='Kein Drehbuch · Klicken zum Anlegen';lane.onclick=()=>{stop();tabRegie90()};row.append(label,lane);return row}
 const D=length52(),a0=regie90?wahl90():null;
 l.forEach((a,j)=>{
  const b=element53('div','teil90'+(a===a0?' gewaehlt':''),a.name);b.dataset.id=a.id;
  b.style.left=100*a.start/D+'%';b.style.width=100*(a.ende-a.start)/D+'%';b.title=a.name+' · '+zeit90(a)+(a.absicht?' · '+a.absicht:'');
  b.onclick=()=>{regSel90=a.id;stop();tabRegie90();to53(a.start);timeline53()};lane.append(b)
 });
 l.slice(0,-1).forEach(a=>{
  const n=element53('i','naht90');n.style.left=100*a.ende/D+'%';n.title='Grenze verschieben · '+fmt53(a.ende)+' s';n.dataset.id=a.id;
  n.onpointerdown=e=>naht90(e,a.id,lane);lane.append(n)
 });
 row.append(label,lane);return row
}
/** Zieht die Grenze hinter einem Abschnitt. Rastet wie die übrige Zeitleiste an den Markern ein. */
function naht90(e,id,lane){
 if(e.button!==0||trackDrag||vor82)return;
 e.preventDefault();e.stopPropagation();document.activeElement?.blur();
 const rect=lane.getBoundingClientRect(),D=length52();let moved=false;trackDrag=e.pointerId;
 const sec=x=>clamp(Math.round(100*D*(x-rect.left)/rect.width)/100,0,D);
 const move=ev=>{
  if(ev.pointerId!==trackDrag)return;
  if(!moved&&Math.abs(ev.clientX-e.clientX)<3)return;
  if(!moved){remember();moved=true}
  const t=R90.grenze(S,id,rast81(sec(ev.clientX),rect.width,ev));
  // Die Zeile wird beim Ziehen neu aufgebaut: mit der neuen Zeile weiterrechnen.
  timeline53();zeig90();note('Grenze bei '+fmt53(t).toFixed(2)+' s')
 };
 const up=ev=>{if(ev.pointerId!==trackDrag)return;trackDrag=null;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);if(moved)refresh()};
 window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up)
}
for(const [k,v] of Object.entries(R90.KAMERA))$('regKamera90').append(new Option(v,k));
for(const [k,v] of Object.entries(R90.UEBERGAENGE))$('regUe90').append(new Option(v,k));
$('regieTab').onclick=()=>{stop();tabRegie90()};
$('regNeu90').onclick=()=>tu90(s=>R90.anlegen(s),'Drehbuch angelegt · Zeitmarke setzen und „teilen“ wählen');
$('regTeilen90').onclick=()=>{const t=now53();tu90(s=>R90.teilen(s,t),a=>{regSel90=a.id;zeig90();timeline53();return 'Abschnitt geteilt bei '+fmt53(a.start).toFixed(2)+' s'})};
$('regVerbinden90').onclick=()=>{const a=wahl90();if(a)tu90(s=>R90.verbinden(s,a.id),'Abschnitte verbunden')};
$('regVor90').onclick=()=>{const a=wahl90();if(a)tu90(s=>R90.tauschen(s,a.id,-1),'Abschnitt nach vorn geschoben · seine Ebenen sind mitgewandert')};
$('regNach90').onclick=()=>{const a=wahl90();if(a)tu90(s=>R90.tauschen(s,a.id,1),'Abschnitt nach hinten geschoben · seine Ebenen sind mitgewandert')};
$('regWeg90').onclick=()=>{const a=wahl90();if(a)tu90(s=>R90.loeschen(s,a.id),r=>{regSel90=r?.id??null;zeig90();timeline53();return r?'Abschnitt gelöscht · seine Ebenen sind geblieben':'Drehbuch entfernt · alle Ebenen sind geblieben'})};
$('regSpielen90').onclick=()=>{const a=wahl90();if(!a)return;pause52();time52(a.start);const e=a.ende;play52();bis90=e;note('Abschnitt „'+a.name+'“ wird abgespielt')};
for(const [id,feld] of [['regName90','name'],['regAbsicht90','absicht'],['regText90','text'],['regKamera90','kamera'],['regUe90','uebergang'],['regBlende90','blende']])
 $(id).onchange=e=>{const a=wahl90();if(!a)return;const w=e.target.value;if(!tu90(s=>R90.setzen(s,a.id,feld,w),'Abschnitt geändert'))zeig90()};
$('regKameraTun90').onclick=()=>{const a=wahl90();if(a)tu90(s=>R90.kameraAnwenden(s,a.id),'Kamera „'+R90.KAMERA[a.kamera]+'“ für den Abschnitt gesetzt')};
$('regUeTun90').onclick=()=>{const a=wahl90();if(a)tu90(s=>R90.uebergangAnwenden(s,a.id),r=>'Übergang „'+R90.UEBERGAENGE[r.art]+'“ gesetzt · '+r.geht+' gehende, '+r.kommt+' kommende Ebenen')};
$('regAuto90').onclick=()=>{let n=0;try{n=R90.zuordnenNachZeit(structuredClone(S))}catch(e){return note(e.message)}if(!n)return note('Keine freie Ebene liegt ganz in einem Abschnitt');tu90(s=>R90.zuordnenNachZeit(s),n+(n===1?' Ebene':' Ebenen')+' zugeordnet')};
$('regAus90').onclick=()=>{if(!confirm('Drehbuch entfernen? Alle Ebenen bleiben erhalten.'))return;regSel90=null;tu90(s=>R90.entfernen(s),'Drehbuch entfernt · alle Ebenen sind geblieben')};
