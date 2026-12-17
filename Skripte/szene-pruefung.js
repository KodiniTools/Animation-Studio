// Kodini Animation Studio · Szeneneditor · Qualitätsprüfung und «Szene verbessern» (Etappe 9.3)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
/* ── Etappe 9.3 · Qualitätsprüfung und Leistungsoptimierung (lokal, ohne KI) und „Szene verbessern“ (Claude) ── */
/* liste93 (oben bei den Zuständen angelegt): Befunde der lokalen Prüfungen (quelle q und l) und Vorschläge von Claude (quelle ki). Keine Szenendaten. */
const pinfo93=()=>({breite:cv.width,hoehe:cv.height,masse:Object.fromEntries(S.items.map(o=>[o.id,dims(o)])),bilder:assets.map(b=>({name:b.name,breite:b.img.naturalWidth||Math.round(1000*b.ratio),hoehe:b.img.naturalHeight||1000})),name:name6});
/** Mittlere Zeit für ein Exportbild in ms: zeichnen und auslesen wie beim MP4-Export, an sechs Stellen der Szene. */
function messe93(){
 const n=6,d=length52();let summe=0;
 try{for(let i=0;i<n;i++){const t0=performance.now();draw(true,d*(i+.5)/n);ctx.getImageData(0,0,cv.width,cv.height);summe+=performance.now()-t0}}
 finally{draw(false,clock)}
 return summe/n
}
/** Lokale Prüfung starten. art q = Qualität, l = Leistung. Braucht weder Netz noch KI. */
function pruefe93(art){
 if(kiLauf82||vor82)return;
 let neu;
 if(art==='q')neu=P93.qualitaet(S,pinfo93());
 else{const r=P93.leistung(S,{...pinfo93(),bildMs:messe93(),fps:+fps54.value});neu=r.befunde;kenn93=P93.kennzeile(r.kennzahlen)}
 liste93=liste93.filter(b=>b.quelle!==art).concat(neu.map(b=>({quelle:art,stufe:b.stufe,titel:b.titel,text:b.text,ebene:b.ebene,abschnitt:b.abschnitt,zeit:b.zeit,liste:b.abhilfe?.liste||null,knopf:b.abhilfe?.titel||'',abdruck:b.abhilfe?K82.abdruck(S,b.abhilfe.liste):null,zustand:'offen',fehler:''})));
 control82();
 note((art==='q'?'Qualitätsprüfung':'Leistungsprüfung')+': '+(neu.length?neu.length+(neu.length===1?' Befund':' Befunde'):'keine Befunde')+' · ohne KI geprüft')
}
/** Vorschläge von Claude in die Liste legen. Jeder wird sofort auf dem heutigen Stand geprüft; ungültige bleiben reine Hinweise. */
function setze93(vorschlaege,nurHinweis,gekuerzt){
 const neu=vorschlaege.slice(0,K82.GRENZEN.vorschlaege).map(v=>{
  const ab=S.regie?.abschnitte.find(a=>a.id===v.abschnitt)||null,o=v.aenderungen.map(a=>S.items.find(x=>x.id===a.ebene)).find(Boolean)||null;
  const b={quelle:'ki',stufe:v.dringlichkeit,titel:v.titel,text:v.grund,ebene:o?o.id:null,abschnitt:ab?ab.id:null,zeit:o?K82.spanne(o,length52()).start:ab?ab.start:0,liste:!nurHinweis&&v.aenderungen.length?v.aenderungen:null,knopf:'Ansehen',abdruck:null,zustand:'offen',fehler:''};
  if(b.liste){b.abdruck=K82.abdruck(S,b.liste);try{rechne82({liste:b.liste})}catch(e){b.liste=null;b.fehler=e.message}}
  return b});
 liste93=liste93.filter(b=>b.quelle!=='ki').concat(neu);
 const mit=neu.filter(b=>b.liste).length,ab=neu.filter(b=>b.fehler).length;
 eintrag82('notiz',(neu.length?neu.length+(neu.length===1?' Vorschlag':' Vorschläge')+' in der Liste „Prüfen · Verbessern“, '+mit+' zum Übernehmen':'Keine Vorschläge')+(ab?', '+ab+' vom Studio abgelehnt und nur als Hinweis gezeigt':'')+(gekuerzt?', '+gekuerzt+' überzählige weggelassen':'')+(nurHinweis&&vorschlaege.some(v=>v.aenderungen.length)?'. Stufe Assistent: Mitgelieferte Listen wurden nicht verwendet':''))
}
const veraltet93=b=>!!b.liste&&b.zustand==='offen'&&b.abdruck!==K82.abdruck(S,b.liste);
/** Springt zu Ebene, Abschnitt und Zeit eines Eintrags. */
function geh93(b){
 if(vor82)return;
 const o=b.ebene!=null?S.items.find(x=>x.id===b.ebene):null,ab=b.abschnitt!=null?S.regie?.abschnitte.find(a=>a.id===b.abschnitt):null;
 if(b.ebene!=null&&!o&&!ab){note('Die Ebene dieses Eintrags gibt es nicht mehr');return}
 if(o)S.id=o.id;if(ab)regSel90=ab.id;
 refresh();to53(Math.min(b.zeit,length52()));if(ab&&regie90)zeig90();
 note([ab?'Abschnitt «'+ab.name.slice(0,40)+'»':'',o?'Ebene «'+name6(o).slice(0,40)+'»':''].filter(Boolean).join(' · ')||'Zeit '+b.zeit+' s')
}
/** Legt die Änderung eines Eintrags als Vorschlag vor: Vorschau, Übernehmen, Verwerfen wie bei jedem Vorschlag. */
function nimm93(b){
 if(kiLauf82||vor82||!b.liste||b.zustand!=='offen')return;
 if(veraltet93(b)){control82();note('Veraltet: Die Szene hat sich seither geändert');return}
 try{const v={liste:b.liste,aus93:b},r=rechne82(v);kiVor82={...v,zeilen:[b.titel+(b.quelle==='ki'?'':' · '+b.knopf),...r.zeilen]}}
 catch(e){b.liste=null;b.fehler=e.message;control82();note('Nicht anwendbar: '+e.message);return}
 control82();$('kiVorschlag82').scrollIntoView({block:'nearest'});note('Vorschlag liegt oben im Bedienfeld: Vorschau, Übernehmen oder Verwerfen')
}
function zeig93(){
 const el=(tag,props,...kinder)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kinder);return n};
 $('kenn93').hidden=!kenn93;$('kenn93').textContent=kenn93;$('befunde93').hidden=!liste93.length;
 if(!liste93.length){$('befListe93').replaceChildren();return}
 const zu=!!kiLauf82||!!vor82,offen=liste93.filter(b=>b.liste&&b.zustand==='offen'&&!veraltet93(b)).length;
 $('befKopf93').textContent=liste93.length+(liste93.length===1?' Eintrag':' Einträge')+' · '+offen+' zum Übernehmen';$('befLeer93').disabled=zu;
 const marke={warnung:['Warnung','warn93'],hinweis:['Hinweis','hin93'],hoch:['Claude · dringend','warn93'],mittel:['Claude · mittel','hin93'],niedrig:['Claude · gering','hin93']};
 $('befListe93').replaceChildren(...liste93.map(b=>{
  const alt=veraltet93(b),ab=b.abschnitt!=null?S.regie?.abschnitte.find(a=>a.id===b.abschnitt):null,o=b.ebene!=null?S.items.find(x=>x.id===b.ebene):null;
  const ort=[ab?'Abschnitt «'+ab.name.slice(0,40)+'»':'',o?'Ebene «'+name6(o).slice(0,40)+'»':b.ebene!=null?'Ebene entfernt':'',!ab&&!o&&b.ebene==null?'ganze Szene':''].filter(Boolean).join(' · ');
  const zeile=el('div',{className:'row'},el('button',{textContent:'Zeigen',title:'Springt zu '+ort+' bei '+b.zeit+' s',disabled:zu,onclick:()=>geh93(b)}));
  if(b.zustand==='uebernommen')zeile.append(el('small',{className:'grow',textContent:'übernommen'}));
  else if(alt)zeile.append(el('small',{className:'grow',textContent:'veraltet · die Szene hat sich seither geändert, wird nicht angewendet'}));
  else if(b.liste)zeile.append(el('button',{className:'grow',textContent:b.knopf,title:'Legt die Änderung als Vorschlag vor. Wirksam wird sie erst mit „Übernehmen“',disabled:zu,onclick:()=>nimm93(b)}));
  else zeile.append(el('small',{className:'grow',textContent:b.fehler?'nur Hinweis · vom Studio abgelehnt: '+b.fehler:'nur Hinweis'}));
  return el('li',{className:b.zustand==='uebernommen'||alt?'weg93':''},el('div',{},el('b',{className:marke[b.stufe][1],textContent:marke[b.stufe][0]+' · '}),el('b',{textContent:b.titel})),el('span',{textContent:b.text}),el('small',{textContent:ort}),zeile)}))
}
$('pruefQ93').onclick=()=>pruefe93('q');$('pruefL93').onclick=()=>pruefe93('l');$('regBesser93').onclick=()=>frage82('verbessern');
$('befLeer93').onclick=()=>{if(kiLauf82||vor82)return;if(kiVor82?.aus93)kiVor82=null;liste93=[];kenn93='';control82()};
