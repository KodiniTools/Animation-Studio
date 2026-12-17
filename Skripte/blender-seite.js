'use strict';
// Kodini Animation Studio · Blender · gesamte Bedienoberfläche
// Seit Etappe 13.3 eigene Datei (vorher Teil von blender.html). Geladen von blender.html in fester Reihenfolge.
// Etappe 12.0 bis 12.3 · Arbeitsfläche Blender: Projekt öffnen, Einstellungen, Vorschaubild, Bereich rendern, Warteschlange, Ton, Speicherplatz.
// Die Seite startet nichts selbst. Sie fragt den Studio-Server (blender120.cjs), der Blender im Hintergrund ausführt.
const $=id=>document.getElementById(id),B=Blender120;
let P=null,E=null,beschaeftigt=false,uhr=null,gezeigt=null,blender=null,aktiv=false,A=null,V=null,vLief=false,aLiefId=null,folgeBild='',zuletztText='',Q=[],S={aktiv:false,offen:0,anzahl:0},wahl=null,qText='',qZeilen=new Map(),FREI=null,FFMPEG=true;
let aend140=[];// Etappe 14.0 · übernommene Anweisungen von Claude für die geöffnete Szene (Bedienfeld in blender-claude.js)
// Bis blender-claude.js geladen ist, gilt nur diese Liste; das Bedienfeld ersetzt beide Funktionen.
let gilt140=()=>aend140,nimm140=()=>0;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
/** Modellname der API als kurzer Zusatz für die Antwortzeile, z. B. « · Haiku 5.5». Unbekannte Namen bleiben unverändert. */
function modellKurz(m){if(typeof m!=='string'||!m)return '';const t=/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(m);return ' · '+(t?t[1][0].toUpperCase()+t[1].slice(1)+' '+t[2]+(t[3]?'.'+t[3]:''):m.slice(0,40))}
function sag(text,schlecht){$('status').textContent=text||'';$('status').classList.toggle('bad',!!schlecht)}
async function hole(route,body){
 let r;
 try{r=await fetch('/blender120/'+route,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}
 catch{throw Error('Studio-Server nicht erreichbar. Läuft Start.cmd noch?')}
 let j={};try{j=await r.json()}catch{}
 if(!r.ok)throw Error(j.error||'Der Studio-Server meldet einen Fehler ('+r.status+').');
 return j;
}
function sperre(an){beschaeftigt=an;knoepfe();zeigeSchlange()}
function knoepfe(){
 // Seit 12.2 bleiben Öffnen und Einstellungen während des Renderns frei: so entstehen weitere Aufträge.
 const laeuft=aktiv,vl=!!V&&V.zustand==='laeuft',ok=!!blender&&blender.genug;
 $('oeffnen').disabled=$('waehlen').disabled=beschaeftigt||vl;
 $('vStart').disabled=!P||beschaeftigt||laeuft||!ok;
 $('rStart').disabled=$('qNeu').disabled=!P||beschaeftigt||!ok;
 $('vStopp').disabled=!vl;
 $('vBild').disabled=$('vHalb').disabled=!P;
 for(const id of ['szene','aufl','start','ende','engine','geraet','skripte','behalten'])$(id).disabled=!P;
 $('ton').disabled=!P||!B.tonMoeglich(szene());
 $('qBilder').disabled=beschaeftigt;
 $('rWeiter').disabled=$('rWeg').disabled=$('qLeer').disabled=$('qHalt').disabled=beschaeftigt;
 $('qStart').disabled=beschaeftigt||!ok;
}
function buehne(was){$('bild').hidden=was!=='bild';$('film').hidden=was!=='film';$('leer').hidden=was!=='leer';if(was!=='film')$('film').pause()}
function zeigeBlender(b,mindest){
 blender=b;const i=$('blenderInfo');
 if(!b){i.textContent='Blender nicht gefunden';i.className='bad';if(!P)sag('Blender wurde auf diesem Rechner nicht gefunden.\nBitte Blender installieren und «Blender neu suchen» wählen. Liegt Blender an einem besonderen Ort, vor dem Start des Studios die Umgebungsvariable KODINI_BLENDER auf blender.exe setzen.',true)}
 else if(!b.genug){i.textContent=b.version+' · zu alt';i.className='bad';sag('Gefunden wurde '+b.version+'. Die Arbeitsfläche braucht Blender '+mindest+' oder neuer.',true)}
 else{i.textContent=b.version;i.className='';i.title=b.pfad}
 knoepfe();if(typeof zeige141==='function')zeige141();if(typeof zeige143==='function')zeige143();
}
function zeigeZuletzt(liste){
 const t=JSON.stringify(liste);if(t===zuletztText)return;zuletztText=t;
 const box=$('zuletzt');box.replaceChildren();$('zuletztBox').hidden=!liste.length;
 for(const z of liste){
  const zeile=el('div',null,'row'),auf=el('button'),weg=el('button','×');
  auf.append(el('span',z.datei));auf.title=z.datei;auf.onclick=()=>{$('pfad').value=z.datei;oeffne()};
  weg.title='Aus der Liste entfernen';weg.setAttribute('aria-label','Aus der Liste entfernen: '+z.datei);
  weg.onclick=async()=>{try{zeigeZuletzt((await hole('vergiss',{datei:z.datei})).zuletzt)}catch(e){sag(e.message,true)}};
  zeile.append(auf,weg);box.append(zeile);
 }
 if(!$('pfad').value&&liste[0])$('pfad').value=liste[0].datei;
}
const szene=()=>P.info.szenen.find(s=>s.name===E.szene);
function groesse(n){return n>=1048576?(n/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(n/1024))+' KB'}
function zeigeDatei(){
 const s=szene(),d=$('daten');d.replaceChildren();
 const zeile=(k,v)=>{d.append(el('dt',k),el('dd',v))};
 zeile('Datei',P.datei);zeile('Grösse',groesse(P.groesse));
 zeile('Gespeichert mit','Blender '+P.info.dateiVersion);
 zeile('Bildbereich',s.start+' bis '+s.ende+(s.schritt>1?' (Schritt '+s.schritt+')':''));
 zeile('Bildrate',String(s.fps).replace('.',',')+' Bilder/s');
 zeile('Auflösung',s.breite+' × '+s.hoehe+(s.prozent!==100?' bei '+s.prozent+' %':''));
 zeile('Engine',B.engineKurz(s.engine)?B.ENGINES[B.engineKurz(s.engine)]:s.engine);
 if(s.samples)zeile('Samples',String(s.samples));
 if(B.engineKurz(s.engine)==='cycles'&&s.geraet)zeile('Rechengerät',B.GERAETE[s.geraet]);
 zeile('Kamera',s.kamera||'keine');zeile('Ton',s.ton?'ja':'nein');
 const h=[];
 if(!s.kamera)h.push('Diese Szene hat keine aktive Kamera. Ohne Kamera kann Blender nicht rendern.');
 if(P.info.neuer)h.push('Die Datei wurde mit einem neueren Blender gespeichert als dem installierten ('+P.info.blender+'). Das Bild kann abweichen.');
 if(!B.engineKurz(s.engine))h.push('Die Datei verwendet die Engine '+s.engine+'. Im Studio stehen Eevee und Cycles zur Wahl.');
 $('dateiHinweis').textContent=h.join(' ');$('dateiHinweis').hidden=!h.length;
 $('dateiBox').hidden=false;$('szeneWeg').hidden=!eigeneOffen();
}
/** 14.2.1 · Rechengerät: Auswahl nur für Cycles; sagt deutlich, wenn die Datei mit dem Prozessor rechnet. */
function zeigeGeraet(){
 const s=szene(),g=$('geraet'),cycles=E.engine==='cycles',inDatei=s.geraet?B.GERAETE[s.geraet]:null;
 g.replaceChildren(...Object.entries(B.GERAETE).map(([k,n])=>{const o=el('option',k==='datei'&&inDatei?n+' · '+inDatei:n);o.value=k;return o}));g.value=E.geraet;g.disabled=!cycles;
 const h=$('geraetHinweis'),langsam=cycles&&(E.geraet==='cpu'||(E.geraet==='datei'&&s.geraet!=='gpu'));
 h.className=langsam?'warn':'';
 h.textContent=!cycles?'Eevee rechnet immer mit der Grafikkarte.':langsam?'Diese Einstellung rechnet mit dem Prozessor. Mit «Grafikkarte» ist Cycles meist um ein Vielfaches schneller.':'Findet Blender keine Grafikkarte für Cycles, rechnet der Prozessor; die Statuszeile sagt, was gilt.';
}
function zeigeEinst(){
 const s=szene();
 $('szene').replaceChildren(...P.info.szenen.map(x=>{const o=el('option',x.name);o.value=x.name;return o}));$('szene').value=E.szene;$('szeneZeile').hidden=P.info.szenen.length<2;
 $('aufl').replaceChildren(...Object.entries(B.AUFLOESUNGEN).map(([k,a])=>{const o=el('option',k==='datei'?a.label+' · '+B.masse('datei',s).join(' × '):a.label);o.value=k;return o}));$('aufl').value=E.aufloesung;
 $('engine').replaceChildren(...Object.entries(B.ENGINES).map(([k,n])=>{const o=el('option',n+(B.engineKurz(s.engine)===k?' (wie in der Datei)':''));o.value=k;return o}));$('engine').value=E.engine;
 zeigeGeraet();
 $('start').value=E.start;$('ende').value=E.ende;$('vBild').value=E.bild;$('vHalb').checked=E.halb;$('skripte').checked=E.skripte;$('ton').checked=E.ton;
 $('tonHinweis').textContent=B.tonMoeglich(s)?'Blender mischt den Ton des Bereichs, das Studio legt ihn ins MP4 (AAC).':s.ton?'Diese Szene rendert nur jedes '+s.schritt+'. Bild. Damit passt der Ton nicht zum Video, er bleibt weg.':'Diese Szene enthält keinen Ton (keine Tonspur im Video-Editor von Blender, kein Lautsprecher).';
 $('einstBox').hidden=false;zeigeUmfang();knoepfe();
}
function zeigeUmfang(){
 const s=szene(),m=B.masse(E.aufloesung,s);
 let text='';
 if(E.ende>=E.start){const u=B.umfang(E,s);text=(u.bilder===1?'1 Bild':u.bilder+' Bilder')+' · '+B.zeitText(u.sekunden)+' bei '+String(s.fps).replace('.',',')+' Bildern/s · '+m[0]+' × '+m[1]}
 $('umfang').textContent=text;zeigePlatz();
 const anders=B.andererAusschnitt(E.aufloesung,s);
 $('ausschnitt').hidden=!anders;
 if(anders)$('ausschnitt').textContent='Die Datei hat ein anderes Seitenverhältnis ('+s.breite+' × '+s.hoehe+'). Mit dieser Auflösung ändert sich der Bildausschnitt. «Wie in der Datei» lässt ihn unverändert.';
 $('buehne').style.aspectRatio=m[0]+'/'+m[1];$('buehne').style.setProperty('--ar',(m[0]/m[1]).toFixed(4));
 $('vInfo').textContent=E.halb?'Vorschau in '+Math.round(m[0]/2)+' × '+Math.round(m[1]/2):'Vorschau in '+m[0]+' × '+m[1];
}
/** Platzbedarf des eingestellten Bereichs neben dem freien Platz des Laufwerks. Liefert true, wenn der Platz nicht reicht. */
function zeigePlatz(){
 const p=$('platz');
 if(!P||!E||E.ende<E.start){p.textContent='';return false}
 const s=szene(),m=B.masse(E.aufloesung,s),b=B.platzBedarf(m[0],m[1],B.umfang(E,s).bilder),knapp=FREI!=null&&FREI<b.summe;
 p.textContent=knapp?'Der Platz reicht voraussichtlich nicht: Der Bereich braucht etwa '+B.groesseText(b.summe)+' für Einzelbilder und Video, frei sind '+B.groesseText(FREI)+'.':'Platzbedarf etwa '+B.groesseText(b.summe)+(FREI!=null?' · frei '+B.groesseText(FREI):'');
 p.className=knapp?'bad':'';
 return knapp;
}
/** Felder lesen und prüfen. Bei einem Fehler bleibt E unverändert und die Meldung steht im Status. */
function lies(){
 const zahl=id=>{const t=$(id).value.trim();return /^\d+$/.test(t)?Number(t):NaN};
 const neu={szene:$('szene').value,aufloesung:$('aufl').value,start:zahl('start'),ende:zahl('ende'),engine:$('engine').value,geraet:$('geraet').value,bild:zahl('vBild'),halb:$('vHalb').checked,skripte:$('skripte').checked,ton:$('ton').checked&&!$('ton').disabled};
 try{E=B.pruefe(neu,P.info);if($('status').classList.contains('bad'))sag('');zeigeUmfang();zeigeGeraet();return true}
 catch(e){sag(e.message,true);return false}
}
/** Ein gelesenes Projekt (Antwort von «oeffne» oder, seit 14.1, von «neu») auf der Seite übernehmen. */
function uebernimm(r,text){
  P=r;E=B.vorgabe(r.info.szenen.find(s=>s.name===r.info.szene));$('pfad').value=r.datei;ladeSzenen();
  // Einstellungen des letzten Auftrags dieser Datei übernehmen, soweit sie noch passen. Skripte bleiben nach dem Öffnen immer aus.
  let gemerkt=false;$('behalten').checked=false;
  if(r.einst){try{const m=r.einst,s=r.info.szenen.find(x=>x.name===m.szene);if(s){E=B.pruefe({...B.vorgabe(s),aufloesung:m.aufloesung,start:m.start,ende:m.ende,engine:m.engine,geraet:m.geraet,ton:m.ton===true&&B.tonMoeglich(s)},r.info);$('behalten').checked=m.behalten===true;gemerkt=true}}catch{}}
  $('leer').textContent='Projekt geöffnet. «Vorschau rendern» zeigt ein einzelnes Bild, «Bereich rendern» erstellt das Video.';buehne('leer');gezeigt=null;
  neu140();zeigeDatei();zeigeEinst();sag(text||('Projekt geöffnet: '+r.info.szenen.length+(r.info.szenen.length===1?' Szene':' Szenen')+', Bilder '+szene().start+' bis '+szene().ende+'.'+(gemerkt?'\nDie Einstellungen des letzten Auftrags dieser Datei sind übernommen.':'')));
}
async function oeffne(){
 const p=$('pfad').value.trim().replace(/^"(.*)"$/,'$1');
 if(!p){sag('Bitte den Pfad einer .blend-Datei eingeben oder «Durchsuchen …» wählen.',true);$('pfad').focus();return}
 if(!B.pfadGueltig(p)){sag('Das ist keine .blend-Datei: '+p,true);return}
 sperre(true);sag('Blender liest die Datei …');
 try{
  uebernimm(await hole('oeffne',{datei:p}));
  stand();
 }catch(e){sag(e.message,true)}
 sperre(false);
}
function zeigeVorschau(v){
 if(!v)return;
 if(v.zustand==='laeuft'){
  const teil=v.von?' · Sample '+v.sample+' von '+v.von:'';
  sag('Blender rendert Bild '+v.bild+' mit '+B.ENGINES[v.engine]+(v.rechnet?' · '+B.rechnetText(v.rechnet):'')+teil+' · '+B.zeitText(v.sekunden));
  $('balken').hidden=false;if(v.von){$('balken').value=v.sample/v.von}else $('balken').removeAttribute('value');
  return;
 }
 $('balken').hidden=true;
 if(v.zustand==='fertig'){
  if(gezeigt!==v.id&&P&&v.datei===P.datei){gezeigt=v.id;const b=$('bild');b.onload=()=>buehne('bild');b.src='/blender120/bild/'+v.id+'.png';
   sag('Vorschau von Bild '+v.bild+' fertig in '+B.zeitText(v.sekunden)+' · '+v.breite+' × '+v.hoehe+' · '+B.ENGINES[v.engine]+(v.rechnet?' · '+B.rechnetText(v.rechnet):'')+(v.aenderungen?' · mit '+(v.aenderungen===1?'1 Änderung':v.aenderungen+' Änderungen')+' von Claude':'')+(v.hinweise&&v.hinweise.length?'\n'+v.hinweise.join(' '):''))}
 }else if(v.zustand==='abgebrochen')sag('Vorschau abgebrochen.');
 else if(v.zustand==='fehler')sag(v.fehler||'Die Vorschau ist fehlgeschlagen.',true);
}
function zeigeAuftrag(a,erst){
 $('rBox').hidden=!a;document.body.classList.toggle('render',!!a);
 if(!a){aLiefId=null;return}
 const laeuft=a.zustand==='laeuft',st=$('rStatus'),bk=$('rBalken'),aLief=aLiefId===a.id;
 $('rDatei').textContent=a.datei.split(/[\\/]/).pop()+' · Bilder '+a.start+' bis '+a.ende+' · '+a.breite+' × '+a.hoehe+' · '+B.ENGINES[a.engine]+(a.rechnet?' · '+B.rechnetText(a.rechnet):'')+(a.aenderungen?' · '+(a.aenderungen===1?'1 Änderung':a.aenderungen+' Änderungen')+' von Claude':'');
 let t='',z='';
 if(laeuft&&a.phase==='video'){t='Alle '+a.bilder+' Bilder sind fertig. FFmpeg baut das Video …';bk.removeAttribute('value');z='Laufzeit '+B.zeitText(a.sekunden)}
 else if(laeuft){
  t='Bild '+Math.min(a.fertig+1,a.bilder)+' von '+a.bilder+' wird gerendert'+(a.von?' · Sample '+a.sample+' von '+a.von:'')+'\n'+a.fertig+' fertig ('+Math.floor(a.fertig/a.bilder*100)+' %)';
  bk.value=Math.min(1,(a.fertig+(a.von?a.sample/a.von:0))/a.bilder);
  z='Laufzeit '+B.zeitText(a.sekunden)+' · '+(a.rest!=null?B.zeitText(a.jeBild)+' je Bild'+(a.rechnen!=null?' (davon Rechnen '+B.zeitText(a.rechnen)+', Vorbereitung '+B.zeitText(Math.max(0,Math.round((a.jeBild-a.rechnen)*10)/10))+')':'')+' · Restzeit etwa '+B.zeitText(a.rest):'Restzeit wird geschätzt …');
 }else{
  bk.value=a.fertig/a.bilder;
  if(a.zustand==='wartet')t='Wartet in der Warteschlange auf Platz '+a.platz+'.'+(a.fertig?'\n'+a.fertig+' von '+a.bilder+' Bildern sind schon fertig.':'\n'+a.bilder+(a.bilder===1?' Bild':' Bilder')+' · «Warteschlange starten» rendert alle wartenden Aufträge nacheinander.');
  else if(a.zustand==='fertig'){t='Fertig: '+a.bilder+(a.bilder===1?' Bild':' Bilder')+' in '+B.zeitText(a.sekunden)+'.\nDas Video «'+a.video+'» liegt in der Videothek des Studios'+(a.ton&&!a.hinweis?', mit Ton.':'.')+(a.hinweis?'\n'+a.hinweis:'')}
  else if(a.zustand==='abgebrochen')t='Abgebrochen nach '+a.fertig+' von '+a.bilder+' Bildern.\n«Fortsetzen» rendert nur die fehlenden Bilder.';
  else if(a.zustand==='unterbrochen')t='Unterbrochen, weil das Studio beendet wurde: '+a.fertig+' von '+a.bilder+' Bildern sind fertig.\n«Fortsetzen» rendert nur die fehlenden Bilder. Der Auftrag wartet auf Platz '+a.platz+' der Warteschlange.';
  else t=(a.fehler||'Das Rendern ist fehlgeschlagen.')+'\n'+a.fertig+' von '+a.bilder+' Bildern sind fertig.';
 }
 if(laeuft&&a.phase!=='video'&&FREI!=null&&FREI<a.bedarf)z+=' · Achtung: nur '+B.groesseText(FREI)+' frei, der Rest braucht etwa '+B.groesseText(a.bedarf);
 st.textContent=t;st.classList.toggle('bad',a.zustand==='fehler');$('rZeit').textContent=z;$('rZeit').classList.toggle('warn',z.includes('Achtung'));
 $('rStopp').hidden=!laeuft;$('rWeiter').hidden=!a.fortsetzbar;$('rWeg').hidden=laeuft;$('rOeffnen').hidden=!(a.zustand==='fertig'&&a.video);
 if(laeuft&&$('status').textContent==='Blender startet …'&&(a.fertig||a.bild!=null))sag('');
 if(laeuft&&a.phase!=='video'&&a.letztes!=null&&folgeBild!==a.id+'/'+a.letztes){folgeBild=a.id+'/'+a.letztes;const b=$('bild'),nr=a.letztes;b.onload=()=>{if(A&&A.zustand==='laeuft'){buehne('bild');$('vInfo').textContent='Zuletzt fertig: Bild '+nr+' · '+a.breite+' × '+a.hoehe}};b.src='/blender120/folge/'+a.id+'/'+a.letztes+'.png';gezeigt=null}
 if(a.zustand==='fertig'&&a.video&&(aLief||(erst&&!P))){const f=$('film');f.src='/videos/'+encodeURIComponent(a.video);buehne('film');$('vInfo').textContent='Fertiges Video · '+a.breite+' × '+a.hoehe}
 if(aLief&&!laeuft)sag(a.zustand==='fertig'?'Rendern abgeschlossen.':a.zustand==='abgebrochen'?'Rendern abgebrochen.':'Rendern fehlgeschlagen.',a.zustand==='fehler');
 aLiefId=laeuft?a.id:null;
}
const kurzName=a=>a.datei.split(/[\\/]/).pop();
function kurzStand(a){
 const teil=a.fertig+' von '+a.bilder+(a.bilder===1?' Bild':' Bildern');
 if(a.zustand==='wartet')return 'Wartet · Platz '+a.platz+(a.fertig?' · '+teil+' fertig':'');
 if(a.zustand==='laeuft')return a.phase==='video'?'Video wird gebaut':'Läuft · '+teil+(a.rest!=null?' · noch etwa '+B.zeitText(a.rest):'');
 if(a.zustand==='fertig')return 'Fertig · Video in der Videothek';
 if(a.zustand==='abgebrochen')return 'Abgebrochen · '+teil;
 if(a.zustand==='unterbrochen')return 'Unterbrochen · '+teil+' · Platz '+a.platz;
 return 'Fehler · '+teil;
}
async function tu(route,body){try{await hole(route,body);await stand()}catch(e){sag(e.message,true)}}
async function verwirf(a){
 if(a.zustand!=='fertig'&&a.fertig>0&&!confirm(a.fertig+' fertige Bilder werden gelöscht.\n\nAuftrag verwerfen?'))return;
 if(a.zustand==='fertig'&&a.behalten&&!confirm('Die behaltenen Einzelbilder dieses Auftrags werden gelöscht. Das Video bleibt in der Videothek.\n\nAuftrag entfernen?'))return;
 if(wahl===a.id)wahl=null;
 if(A&&A.id===a.id&&!$('film').hidden)buehne('leer');
 await tu('verwerfen',{id:a.id});
}
/** Liste der Aufträge. Neu gebaut wird nur, wenn sich Reihenfolge, Zustand oder Auswahl ändern; sonst nur die Statuszeilen. */
function zeigeSchlange(){
 $('qBox').hidden=$('qZeile').hidden=!Q.length;document.body.classList.toggle('schlange',!!Q.length);
 if(!Q.length){qText='';qZeilen.clear();$('qListe').replaceChildren();return}
 $('qZahl').textContent=Q.length===1?'1 Auftrag':Q.length+' Aufträge';
 $('qInfo').textContent=S.aktiv?(S.offen?'läuft · '+S.offen+' wartend':'läuft · letzter Auftrag'):(S.offen?S.offen+' wartend · nicht gestartet':'kein Auftrag wartet');
 $('qStart').hidden=S.aktiv||!S.offen;$('qHalt').hidden=!S.aktiv;$('qLeer').hidden=!Q.some(a=>a.zustand==='fertig');
 const t=JSON.stringify(Q.map(a=>[a.id,a.zustand,a.platz]))+wahl+(A?A.id:'')+beschaeftigt;
 if(t!==qText){
  qText=t;qZeilen.clear();
  const fokus=document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.q:null;
  $('qListe').replaceChildren(...Q.map(a=>{
   const li=el('li',null,a.zustand),job=el('button',null,'job'),st=el('small',kurzStand(a));
   job.append(el('b',kurzName(a)+' · Bilder '+a.start+' bis '+a.ende),st);job.title=a.datei+'\n'+a.breite+' × '+a.hoehe+' · '+B.ENGINES[a.engine]+(a.szene?' · Szene '+a.szene:'')+(a.aenderungen?'\n'+(a.aenderungen===1?'1 Änderung':a.aenderungen+' Änderungen')+' von Claude':'');
   job.dataset.q='j'+a.id;job.setAttribute('aria-pressed',String(!!A&&A.id===a.id));
   job.onclick=()=>{wahl=wahl===a.id?null:a.id;stand().then(()=>{if(wahl===a.id&&A&&A.id===a.id&&A.zustand==='fertig'&&A.video){$('film').src='/videos/'+encodeURIComponent(A.video);buehne('film');$('vInfo').textContent='Fertiges Video · '+A.breite+' × '+A.hoehe}})};
   li.dataset.id=a.id;li.append(job);qZeilen.set(a.id,st);
   const kn=(text,name,k,tun,aus)=>{const b=el('button',text,'klein');b.title=name;b.setAttribute('aria-label',name+': '+kurzName(a));b.dataset.q=k+a.id;b.disabled=!!aus||beschaeftigt;b.onclick=tun;li.append(b)};
   if(a.platz){kn('↑','Früher rendern','h',()=>tu('verschieben',{id:a.id,um:-1}),a.platz===1);kn('↓','Später rendern','r',()=>tu('verschieben',{id:a.id,um:1}),a.platz===S.offen)}
   if(a.zustand!=='laeuft')kn('×','Auftrag entfernen','x',()=>verwirf(a));
   return li;
  }));
  if(fokus){const e=[...$('qListe').querySelectorAll('button')].find(b=>b.dataset.q===fokus&&!b.disabled);if(e)e.focus()}
 }else for(const a of Q){const st=qZeilen.get(a.id);if(st){const x=kurzStand(a);if(st.textContent!==x)st.textContent=x}}
}
async function stand(erst){
 try{
  const s=await hole('stand');
  if(erst||!blender)zeigeBlender(s.blender,s.mindest);
  zeigeZuletzt(s.zuletzt);
  FREI=s.frei??null;FFMPEG=s.ffmpeg!==false;$('ffmpegInfo').hidden=FFMPEG;zeigePlatz();
  $('qBilder').hidden=$('qPlatz').hidden=!s.belegt;if(s.belegt){$('qPlatz').textContent='Behaltene Einzelbilder belegen '+B.groesseText(s.belegt)+'.';$('qPlatz').title=s.ordner||''}
  V=s.vorschau;Q=s.auftraege||[];S=s.schlange||S;aktiv=s.beschaeftigt;
  {const t=Q.map(a=>a.id+a.zustand).join();if(t!==szStand){szStand=t;ladeSzenen()}}
  // Gezeigt wird der angeklickte Auftrag, sonst der laufende, sonst der zuletzt angefasste.
  if(wahl&&!Q.some(a=>a.id===wahl))wahl=null;
  A=(wahl&&Q.find(a=>a.id===wahl))||Q.find(a=>a.zustand==='laeuft')||s.auftrag;
  const vl=!!V&&V.zustand==='laeuft';
  if(vl||vLief)zeigeVorschau(V);
  vLief=vl;
  zeigeAuftrag(A,erst===true);zeigeSchlange();
  if(aktiv&&!uhr)uhr=setInterval(()=>stand(),600);
  if(!aktiv&&uhr){clearInterval(uhr);uhr=null}
 }catch(e){sag(e.message,true)}
 knoepfe();
}
/** Vorschaubild rendern. Ohne `liste` gilt, was auch das Rendern nähme: aktive Änderungen plus ein offener Vorschlag (gilt140). */
async function vorschau(liste){
 if(!P||!lies())return;
 sperre(true);
 try{await hole('vorschau',{datei:P.datei,einstellungen:E,aenderungen:Array.isArray(liste)?liste:gilt140()});sag('Blender startet …');$('balken').hidden=false;$('balken').removeAttribute('value');vLief=true;await stand()}
 catch(e){sag(e.message,true)}
 sperre(false);
}
async function render(warten){
 if(!P||!lies())return;
 if(zeigePlatz()&&!confirm($('platz').textContent+'\n\nWird der Platz knapp, hält das Studio den Auftrag an; fertige Bilder bleiben erhalten.\n\nTrotzdem '+(warten===true?'einreihen':'rendern')+'?'))return;
 if(!FFMPEG&&!confirm('FFmpeg wurde nicht gefunden. Blender rendert die Bilder, das Video entsteht aber erst, wenn FFmpeg installiert ist («Fortsetzen»).\n\nTrotzdem '+(warten===true?'einreihen':'rendern')+'?'))return;
 // Seit 14.1.1: Ein offener Vorschlag von Claude gilt beim Rendern als übernommen. Sonst entstünde ein Video ohne ihn, obwohl die Vorschau ihn zeigt.
 const dazu=nimm140();
 sperre(true);
 try{
  const r=await hole('render',{datei:P.datei,einstellungen:E,behalten:$('behalten').checked,warten:warten===true,aenderungen:aend140});
  wahl=null;const mit=aend140.length?(dazu?'\nDer Vorschlag von Claude ist übernommen. ':'\n')+'Der Auftrag rendert mit '+(aend140.length===1?'1 Änderung':aend140.length+' Änderungen')+' von Claude.':'';
  if(r.eingereiht)sag((warten===true?'In die Warteschlange gelegt. «Warteschlange starten» rendert alle wartenden Aufträge nacheinander.':'Blender arbeitet gerade. Der Auftrag wartet in der Warteschlange und startet danach von selbst.')+mit);
  else{sag('Blender startet …'+mit);folgeBild='';aLiefId=r.id}
  await stand();if(mit)sag($('status').textContent.split('\n')[0]+mit);
 }catch(e){sag(e.message,true)}
 sperre(false);
}
$('rStart').onclick=()=>render(false);$('qNeu').onclick=()=>render(true);
$('qStart').onclick=()=>{wahl=null;tu('schlange',{an:true})};$('qHalt').onclick=()=>tu('schlange',{an:false});
$('qBilder').onclick=()=>{if(!confirm($('qPlatz').textContent+'\nSie werden gelöscht. Aufträge und Videos bleiben.\n\nEinzelbilder löschen?'))return;tu('bilderweg',{})};
$('qLeer').onclick=()=>{if(Q.some(a=>a.zustand==='fertig'&&a.behalten)&&!confirm('Behaltene Einzelbilder der fertigen Aufträge werden gelöscht. Die Videos bleiben in der Videothek.\n\nErledigte entfernen?'))return;if(A&&A.zustand==='fertig'&&!$('film').hidden)buehne('leer');tu('aufraeumen',{})};
$('rStopp').onclick=async()=>{try{await hole('abbrechen',{})}catch(e){sag(e.message,true)}};
$('rWeiter').onclick=async()=>{if(!A)return;sperre(true);try{const r=await hole('fortsetzen',{id:A.id});if(r.eingereiht)sag('Blender arbeitet gerade. Der Auftrag wartet in der Warteschlange und wird danach fortgesetzt.');else{sag('Blender startet …');folgeBild='';aLiefId=r.id}await stand()}catch(e){sag(e.message,true)}sperre(false)};
$('rWeg').onclick=()=>{if(A)verwirf(A)};
$('rOeffnen').onclick=()=>{if(!A||!A.video)return;$('film').pause();if(parent!==window)parent.postMessage({blender120:A.video},location.origin);else location.href='/'};
$('oeffnen').onclick=oeffne;$('pfad').onkeydown=e=>{if(e.key==='Enter')oeffne()};
$('vStart').onclick=()=>vorschau();
$('vStopp').onclick=async()=>{try{await hole('abbrechen',{})}catch(e){sag(e.message,true)}};
for(const id of ['aufl','start','ende','engine','geraet','vBild','vHalb','skripte','ton'])$(id).onchange=()=>{if(P)lies()};
$('szene').onchange=()=>{const s=P.info.szenen.find(x=>x.name===$('szene').value);E={...B.vorgabe(s),halb:E.halb,skripte:E.skripte,aufloesung:E.aufloesung};neu140();zeigeDatei();zeigeEinst()};
$('suche').onclick=async()=>{$('blenderInfo').textContent='Blender wird gesucht …';$('blenderInfo').className='';try{const r=await hole('suche',{});sag('');zeigeBlender(r.blender,B.MINDEST.join('.'))}catch(e){sag(e.message,true)}};
// ───────── Endgültig löschen (nach Etappe 14.3) · Eigene Szenen: Liste und endgültiges Löschen ─────────
// Gelöscht wird auf dem Server (blender120.cjs, «szeneweg») und nur unter StudioDaten\Blender\Szenen.
let SZ=[],szStand=null;
/** Die geöffnete Datei, wenn sie eine vom Studio gebaute Szene ist; sonst null. */
function eigeneOffen(){return P?SZ.find(z=>z.datei===P.datei)||null:null}
function zeigeSzenen(liste){
 SZ=Array.isArray(liste)?liste:[];
 const box=$('szenenListe');box.replaceChildren();$('szenenBox').hidden=!SZ.length;
 $('szenenTitel').textContent='Eigene Szenen ('+SZ.length+')';
 for(const z of SZ){
  const zeile=el('div',null,'row'),auf=el('button'),weg=el('button','Löschen');
  const teile=[groesse(z.groesse),new Date(z.geaendert).toLocaleDateString('de-CH')];
  if(z.auftraege)teile.push(z.auftraege+(z.auftraege===1?' Auftrag':' Aufträge'));
  if(z.videos)teile.push(z.videos+(z.videos===1?' Video':' Videos'));
  if(z.laeuft)teile.push('rendert gerade');
  auf.append(el('span',z.name),el('small',teile.join(' · ')));auf.title=z.datei;auf.onclick=()=>{$('pfad').value=z.datei;oeffne()};
  weg.title=z.laeuft?'Blender rendert diese Szene gerade. Zuerst abbrechen.':'Szene endgültig vom Rechner löschen';weg.setAttribute('aria-label','Szene endgültig löschen: '+z.name);weg.disabled=z.laeuft;
  weg.onclick=()=>frageSzeneLoeschen(z);
  zeile.append(auf,weg);box.append(zeile);
 }
 $('szeneWeg').hidden=!eigeneOffen();
}
async function ladeSzenen(){try{zeigeSzenen((await hole('szenen')).szenen)}catch{/* die Liste ist eine Zugabe: ohne sie bleibt alles andere bedienbar */}}
/** Die Seite in den Zustand vor dem Öffnen bringen (das geöffnete Projekt gibt es nicht mehr). */
function schliesseProjekt(){
 P=null;E=null;gezeigt=null;$('pfad').value='';
 $('dateiBox').hidden=$('einstBox').hidden=true;$('szeneWeg').hidden=true;
 $('leer').textContent='Ein Blender-Projekt öffnen. «Vorschau rendern» zeigt ein einzelnes Bild, «Bereich rendern» erstellt das Video. Blender arbeitet dabei im Hintergrund.';buehne('leer');
 neu140();knoepfe();
}
async function frageSzeneLoeschen(z){
 const was=['die .blend-Datei und das Skript daneben'];
 if(z.auftraege)was.push(z.auftraege===1?'1 Auftrag mit seinen Einzelbildern':z.auftraege+' Aufträge mit ihren Einzelbildern');
 if(!confirm('Szene endgültig löschen?\n\n'+z.name+'\n\nGelöscht werden '+was.join(' sowie ')+' ('+groesse(z.groesse)+').\nDie Dateien gehen nicht in den Papierkorb. Das lässt sich nicht rückgängig machen.'))return;
 let videos=false;
 if(z.videos)videos=confirm((z.videos===1?'Zu dieser Szene liegt 1 fertiges Video in der Videothek.':'Zu dieser Szene liegen '+z.videos+' fertige Videos in der Videothek.')+'\n\nOK: auch endgültig löschen.\nAbbrechen: behalten und nur die Szene löschen.');
 sperre(true);
 try{
  const r=await hole('szeneweg',{datei:z.datei,videos});
  if(A&&A.datei===z.datei&&!$('film').hidden)buehne('leer');
  if(wahl&&Q.some(a=>a.id===wahl&&a.datei===z.datei))wahl=null;
  if(P&&P.datei===z.datei)schliesseProjekt();
  zeigeSzenen(r.szenen);
  await stand();
  const nicht=Array.isArray(r.hinweise)?r.hinweise:[];
  sag('Szene gelöscht: '+z.name+' · '+groesse(r.frei)+' frei geworden'+(r.videos?' · '+r.videos+(r.videos===1?' Video':' Videos')+' gelöscht':'')+'.'+(nicht.length?'\nNicht gelöscht: '+nicht.join(' · '):''),nicht.length>0);
 }catch(e){sag(e.message,true)}
 sperre(false);
}
$('szeneWeg').onclick=()=>{const z=eigeneOffen();if(z)frageSzeneLoeschen(z)};
// Feste Texte stehen hier statt in blender.html, damit die Seite schlank bleibt.
$('szenenInfo').textContent='Szenen, die das Studio unter StudioDaten\\Blender\\Szenen gebaut hat. «Löschen» entfernt eine Szene endgültig vom Rechner: die .blend-Datei, das Skript daneben, ihre Aufträge und Einzelbilder. Eigene .blend-Dateien an anderen Orten löscht das Studio nie.';
$('szeneWeg').title='Löscht diese vom Studio gebaute Szene endgültig vom Rechner: .blend-Datei, Skript, Aufträge und Einzelbilder. Vorher wird nachgefragt.';
// ───────── Ordnerdialog ─────────
async function ordner(pfad){
 $('dStatus').textContent='Ordner wird gelesen …';$('dStatus').className='';
 try{
  const o=await hole('ordner',{pfad});
  $('dPfad').textContent=o.pfad;$('dHoch').disabled=!o.eltern;$('dHoch').onclick=()=>ordner(o.eltern);
  $('dLaufZeile').hidden=!o.laufwerke.length;
  if(o.laufwerke.length){$('dLauf').replaceChildren(...o.laufwerke.map(l=>{const x=el('option',l);x.value=l;return x}));const akt=o.laufwerke.find(l=>o.pfad.toUpperCase().startsWith(l.toUpperCase()));if(akt)$('dLauf').value=akt;$('dLauf').onchange=()=>ordner($('dLauf').value)}
  const trenner=o.pfad.includes('\\')?'\\':'/',voll=n=>o.pfad.endsWith(trenner)?o.pfad+n:o.pfad+trenner+n;
  const li=(zeichen,name,cls,tun)=>{const l=el('li'),b=el('button',null,cls);b.append(el('i',zeichen),el('span',name));b.onclick=tun;l.append(b);return l};
  $('liste').replaceChildren(...o.ordner.map(n=>li('▸',n,'',()=>ordner(voll(n)))),...o.dateien.map(n=>li('◆',n,'blend',()=>{$('pfad').value=voll(n);$('dlg').close();oeffne()})));
  $('dStatus').textContent=o.dateien.length?(o.dateien.length===1?'1 Blender-Projekt':o.dateien.length+' Blender-Projekte')+' in diesem Ordner':'Keine .blend-Datei in diesem Ordner';
  const erster=$('liste').querySelector('.blend')||$('liste').querySelector('button');if(erster)erster.focus();
 }catch(e){$('dStatus').textContent=e.message;$('dStatus').className='bad'}
}
$('waehlen').onclick=()=>{$('dlg').showModal();const p=$('pfad').value.trim();const i=Math.max(p.lastIndexOf('\\'),p.lastIndexOf('/'));ordner(B.pfadGueltig(p)&&i>0?p.slice(0,i)||p.slice(0,i+1):'').then(()=>{if($('dStatus').className==='bad')ordner('')})};
$('dZu').onclick=()=>$('dlg').close();
// ───────── Rahmen ─────────
document.body.classList.toggle('light',localStorage.getItem('hell')==='1');
$('theme').onclick=()=>localStorage.setItem('hell',document.body.classList.toggle('light')?'1':'0');
$('return').hidden=parent===window;
$('return').onclick=()=>{$('film').pause();parent.postMessage('kodini-close',location.origin)};
knoepfe();stand(true);
