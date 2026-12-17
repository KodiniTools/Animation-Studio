// Kodini Animation Studio · Szeneneditor · Stufe Regisseur: «Regie übernehmen» (Etappe 9.2)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
/* ── Etappe 9.2 · Stufe Regisseur: „Regie übernehmen“ baut aus mehreren Anfragen einen Entwurf als eigene Szene ── */
/** Zeigt vor dem Start Schritte, Zahl der Anfragen und Kostenschätzung. Ergebnis: true = starten. */
// Arbeitskopie für „Regie übernehmen“. neu: ohne die jetzigen Ebenen und ohne Kamerafahrt, damit Claude frei nach dem Auftrag gestaltet.
// Ein vorhandenes Drehbuch bleibt (es ist der Plan des Nutzers). Die offene Szene S bleibt in jedem Fall unberührt.
function basis92(neu){return neu?K82.leere(S):structuredClone(S)}
/** Fragt vor dem Start: Ausgangslage, Schritte, Anfragen, Kosten. → {W, plan, neu} oder false */
function frage92(name,auftrag,vorgabeNeu){
 const d=$('regFrage92'),usd=n=>n.toFixed(n<0.1?3:2),waehlbar=S.items.length>0;
 let stand=null;
 const zeig=()=>{
  const neu=waehlbar&&$('regNeu92').checked,W=basis92(neu);let plan=null,grund='';
  try{plan=K82.regiePlan(W,kiStand82.modell)}catch(e){grund=e.message}
  stand=plan?{W,plan,neu}:null;$('regStart92').disabled=!plan;
  $('regPlan92').replaceChildren(...(plan?plan.schritte:[{text:grund}]).map(x=>Object.assign(document.createElement('li'),{textContent:x.text})));
  $('regAnfragen92').textContent=plan?'Anfragen an Claude: '+(plan.offen?'mindestens '+plan.anfragen+', höchstens '+plan.anfragenMax+' (je Abschnitt eine)':plan.anfragen)+'. Lehnt das Studio einen Schritt ab, wird er einmal wiederholt: insgesamt höchstens '+plan.hoechstens+' Anfragen.':'';
  $('regKosten92').textContent=!plan?'':plan.kosten?'Geschätzte Kosten mit '+kiStand82.modell+': etwa '+usd(plan.kosten.von)+' bis '+usd(plan.kosten.bis)+' US-Dollar. Das ist eine Schätzung, nicht gemessen.':'Kosten: für das Modell '+kiStand82.modell+' ist kein Preis hinterlegt.'
 };
 $('regZiel92').textContent='Ergebnis: eigene Szene «'+name+'» in „Meine Szenen“.';
 $('regArt92').hidden=!waehlbar;$('regNeu92').checked=!!vorgabeNeu;$('regWeiter92').checked=!vorgabeNeu;
 $('regNeu92').onchange=$('regWeiter92').onchange=zeig;zeig();
 return new Promise(ok=>{
  const zu=w=>{d.onclose=null;if(d.open)d.close();ok(w)};
  $('regStart92').onclick=()=>zu(stand||false);$('regLassen92').onclick=()=>zu(false);d.onclose=()=>ok(false);
  d.showModal()
 })
}
/** Speichert eine fertige Szene als neuen Eintrag in „Meine Szenen“, ohne die offene Szene zu wechseln oder zu ändern. */
async function sichere92(szene,wseq,name){
 const bild=document.createElement('canvas'),alt=S,t=Math.min(szene.seconds-.01,szene.seconds*.6);bild.width=384;bild.height=216;
 try{S=szene;draw(true,t);bild.getContext('2d').drawImage(cv,0,0,384,216)}finally{S=alt;draw(false,clock)}
 const item={id:crypto.randomUUID(),name,rev:crypto.randomUUID(),updated:Date.now(),preview:bild.toDataURL('image/webp',.85),duration:szene.seconds,layers:szene.items.length};
 const data={scene:szene,seq:wseq,fonts:customFonts.slice(),images:assets.slice(4).map(a=>[a.img.src,a.name])};
 const {zerlegt,medien}=await V62.zerlegen(data,sha62);
 await saving62;
 await transact55((c,table,tx)=>{c.items=c.items.filter(x=>x.id!==item.id);c.items.unshift(item);table.put(data,item.id);saved62(tx,item,zerlegt,medien);return true});
 return item
}
/**
 * Kern von „Regie übernehmen“: arbeitet einen Entwurf auf der Arbeitskopie o.W aus. Die offene Szene S wird nie geschrieben.
 * o: { W, wseq, auftrag, lauf, hoechstens, gesamt, z:{anfragen,wieder}, fertig, kopf(nr,gesamt), vor, schluss, abschnitte?, wiederholungen? }
 * o.W, o.wseq, o.fertig und o.z tragen jederzeit den erreichten Stand, auch wenn der Ablauf mit einem Fehler endet.
 * Seit 9.4 auch für die Szenen eines geplanten Films.
 */
async function ablauf92(o){
 const G=K82.REGIE_GRENZEN,auftrag=o.auftrag,lauf=o.lauf,z=o.z,max=o.abschnitte??G.abschnitte,wiederMax=o.wiederholungen??G.wiederholungen;
 let nr=0,gesamt=o.gesamt;
 const halt=text=>Object.assign(Error(text),{halt:true});
 const info=()=>({...info82(),gewaehlt:0}),opt=()=>({...opt82(null),seq:o.wseq});
 const gueltig=(sz,q)=>{try{inspect56({scene:sz,seq:q,fonts:customFonts,images:assets.slice(4)})}catch(e){throw new K82.KiRegelFehler(e.message)}};
 const schritt=titel=>{nr++;warte82(true,o.kopf(nr,gesamt)+titel+' ·');control82()};
 const notiz=text=>eintrag82('notiz',o.vor+'Schritt '+nr+': '+text);
 async function sende(url,body,feld){
  if(z.anfragen>=o.hoechstens)throw halt('Die Obergrenze von '+o.hoechstens+' Anfragen ist erreicht.');
  z.anfragen++;
  let r;
  try{r=await fetch(url,{method:'POST',headers:kiKopf82,body:JSON.stringify(body),signal:lauf.signal})}
  catch(e){if(e.name==='AbortError')throw e;throw halt('Studio-Server nicht erreichbar. Läuft Start.cmd noch?')}
  const j=await r.json().catch(()=>null);
  if(r.status===404)throw halt('Studio-Server neu starten (Etappe 9.2).');
  if(r.status===502)throw new K82.KiRegelFehler(j?.error||'Die Antwort der KI ist nicht lesbar.');
  if(!r.ok)throw halt(j?.error||'KI-Anfrage fehlgeschlagen.');
  if(!j||typeof j.text!=='string'||!Array.isArray(j[feld]))throw halt('Unerwartete Antwort des Studio-Servers.');
  zaehle82(j.modell,j.tokens);
  if(j.stopp==='refusal')throw halt('Claude hat diesen Schritt abgelehnt.');
  if(j.stopp==='max_tokens')throw new K82.KiRegelFehler('Die Antwort wurde abgeschnitten. Fasse dich kürzer und liefere weniger Einträge.');
  return j
 }
 /** Führt einen Schritt aus. Lehnt das Studio ihn ab, wird er einmal mit der Meldung an Claude wiederholt. */
 async function mit(titel,frag,wende){
  for(let versuch=0,anweisung=auftrag;;versuch++){
   let grund;
   try{return wende(await frag(anweisung))}
   catch(e){if(!(e instanceof K82.KiRegelFehler))throw e;grund=e.message}
   if(versuch||z.wieder>=wiederMax)throw halt(titel+' ist '+(versuch?'auch im zweiten Versuch ':'')+'gescheitert: '+grund);
   z.wieder++;eintrag82('notiz',o.vor+titel+': vom Studio abgelehnt ('+grund+'). Der Schritt wird einmal wiederholt.');
   anweisung=K82.regieNochmal(auftrag,grund)
  }
 }
 if(!o.W.regie){
  schritt('Drehbuch planen');
  const r=await mit('Drehbuch planen',a=>sende('/ki/regie',{aufgabe:'storyboard',stufe:'regisseur',anweisung:(a+'\n\nPlane höchstens '+max+' Abschnitte.').trim().slice(0,K82.GRENZEN.anweisung),szene:K82.beschreibe(o.W,info()),verlauf:[]},'abschnitte'),d=>{
   if(d.abschnitte.length>max)throw new K82.KiRegelFehler('Das Drehbuch hat '+d.abschnitte.length+' Abschnitte, erlaubt sind höchstens '+max+'.');
   const x=K82.wendeRegieAn(o.W,'storyboard',d.abschnitte,{seq:o.wseq});gueltig(x.szene,o.wseq);return x
  });
  o.W=r.szene;notiz(r.zeilen[0]+' · '+o.W.regie.abschnitte.map(a=>'«'+a.name+'»').join(', '));
  gesamt=o.W.regie.abschnitte.length+4
 }
 for(const a of o.W.regie.abschnitte.map(x=>x.id)){
  const ab=o.W.regie.abschnitte.find(x=>x.id===a),titel='Abschnitt «'+ab.name+'» umsetzen';
  schritt(titel);
  const r=await mit(titel,anw=>sende('/ki/szene',{art:'abschnitt',stufe:'regisseur',abschnitt:a,anweisung:anw,szene:K82.beschreibe(o.W,info()),verlauf:[]},'aenderungen'),d=>{
   if(!d.aenderungen.length)return null;
   const x=K82.wendeAn(o.W,d.aenderungen,{...opt(),nurAbschnitt:a});gueltig(x.szene,x.seq);return x
  });
  if(r){o.W=r.szene;o.wseq=r.seq}
  o.fertig++;notiz(titel+' · '+(r?r.zeilen.length+(r.zeilen.length===1?' Änderung':' Änderungen'):'keine Ebenen nötig'))
 }
 schritt('Kamera und Übergänge setzen');
 try{const r=K82.regieLokal(o.W);gueltig(r.szene,o.wseq);o.W=r.szene;notiz(r.zeilen.join(' · ')+' (ohne KI)')}
 catch(e){if(!(e instanceof K82.KiRegelFehler))throw e;notiz('Kamera und Übergänge nicht gesetzt ('+e.message+'). Im Reiter „Drehbuch“ von Hand anwenden.')}
 if(o.W.items.length){
  schritt('Zeiten abstimmen');
  const r=await mit('Zeiten abstimmen',anw=>sende('/ki/szene',{art:'abstimmen',stufe:'regisseur',anweisung:anw,szene:K82.beschreibe(o.W,info()),verlauf:[]},'aenderungen'),d=>{
   if(!d.aenderungen.length)return null;
   const x=K82.wendeAn(o.W,d.aenderungen,{...opt(),nurZeit:true});gueltig(x.szene,x.seq);return x
  });
  if(r){o.W=r.szene;o.wseq=r.seq}
  notiz('Zeiten abstimmen · '+(r?r.zeilen.length+(r.zeilen.length===1?' Änderung':' Änderungen'):'nichts zu ändern'))
 }else nr++;
 schritt(o.schluss);
 gueltig(o.W,o.wseq)
}
async function regie92(){
 if(kiLauf82||vor82||!kiStand82?.bereit||stufe91!=='regisseur')return;
 const auftrag=$('kiText82').value.trim(),name=('Entwurf · '+(current55?.name||'Neue Szene')).slice(0,80);
 if(!S.regie&&!auftrag){note('Zuerst beschreiben, was der Entwurf zeigen soll');$('kiText82').focus();return}
 // Mit Auftrag und ohne Drehbuch ist „Neu gestalten“ vorgewählt: Sonst blieben alle jetzigen Ebenen im Entwurf und das Ergebnis sähe aus wie vorher.
 const wahl=await frage92(name,auftrag,!!auftrag&&!S.regie);
 if(!wahl||kiLauf82||vor82)return;
 const plan=wahl.plan;
 const marke=kiMarke82,lauf=kiLauf82=new AbortController();
 // o.W ist die Arbeitskopie. Die offene Szene S wird in diesem Ablauf nie geschrieben.
 const o={W:wahl.W,wseq:seq,auftrag,lauf,hoechstens:plan.hoechstens,gesamt:plan.schritte.length,z:{anfragen:0,wieder:0},fertig:0,kopf:(nr,gesamt)=>'Regie · Schritt '+nr+' von '+gesamt+' · ',vor:'',schluss:'Entwurf prüfen und speichern'};
 o.W.id=0;
 let fehler='',abbruch=false,gespeichert=null;
 try{
  eintrag82('du','Regie übernehmen'+(wahl.neu?' · neu gestalten':S.items.length?' · vorhandene Szene weiterentwickeln':'')+(auftrag?' · '+auftrag:''));$('kiText82').value='';
  if(kiVor82){kiVor82=null;eintrag82('notiz','Vorschlag verworfen')}
  await ablauf92(o);gespeichert=await sichere92(o.W,o.wseq,name)
 }catch(e){
  if(e.name==='AbortError')abbruch=true;else fehler=e.message||String(e);
  // Nach einem Fehler bleibt das Erreichte als unvollständiger Entwurf erhalten. Ein Abbruch speichert nichts.
  if(!abbruch&&o.fertig>0&&marke===kiMarke82){try{inspect56({scene:o.W,seq:o.wseq,fonts:customFonts,images:assets.slice(4)});gespeichert=await sichere92(o.W,o.wseq,(name+' (unvollständig)').slice(0,80))}catch(x){console.error('Entwurf',x)}}
 }finally{if(kiLauf82===lauf)kiLauf82=null;warte82(false)}
 if(marke!==kiMarke82){control82();return}
 const W=o.W,anfragen=o.z.anfragen,zahl=anfragen+(anfragen===1?' Anfrage':' Anfragen');
 if(abbruch)eintrag82('notiz','Auftrag abgebrochen nach '+zahl+'. Die offene Szene ist unverändert, es wurde kein Entwurf gespeichert.');
 else if(fehler)eintrag82('fehler','Auftrag angehalten: '+fehler+' Die offene Szene ist unverändert.'+(gespeichert?' Das bisher Erreichte liegt als «'+gespeichert.name+'» in „Meine Szenen“.':''));
 if(gespeichert){
  entwurf92=gespeichert;
  if(!fehler){eintrag82('notiz','Entwurf gespeichert: «'+gespeichert.name+'» · '+W.regie.abschnitte.length+' Abschnitte, '+W.items.length+' Ebenen · '+zahl+'. Die offene Szene ist unverändert. Mit „Entwurf öffnen“ oder über „Meine Szenen“ prüfen, behalten oder löschen.');note('Entwurf «'+gespeichert.name+'» liegt in „Meine Szenen“')}
 }
 speichern82();control82()
}
$('regAuf91').onclick=()=>{auf91(!ki82);if(ki82)status82()};$('stufeA91').onclick=()=>stufe91Setze('assistent');$('stufeC91').onclick=()=>stufe91Setze('co');
$('regWahl92').onchange=e=>{regSel90=+e.target.value;if(regie90)zeig90();control82()};$('stufeR91').onclick=()=>stufe91Setze('regisseur');$('regAbschnitt92').onclick=()=>frage82('abschnitt');$('regZeit92').onclick=()=>frage82('abstimmen');$('regTakt92').onclick=()=>frage82('takt');$('regRegie92').onclick=()=>regie92();
$('regEntwurf92').onclick=run55(async()=>{const e=entwurf92;if(e&&leave55())await open55(e,await read55(e.id))});
$('regIdeen91').onclick=()=>frage82('ideen');$('regStory91').onclick=()=>frage82('storyboard');$('regTexte91').onclick=()=>frage82('texte');$('regKamera91').onclick=()=>frage82('kamera');$('regUeb91').onclick=()=>frage82('uebergaenge');
try{const m=JSON.parse(localStorage.getItem(merk91)||'null');if(m&&K82.STUFEN_AKTIV.includes(m.stufe))stufe91=m.stufe;auf91(!!m?.offen)}catch{auf91(false)}
if(ki82)status82(); // Der Zustand der KI wird erst abgefragt, wenn das Bedienfeld offen ist.
$('kiSenden82').onclick=()=>frage82('frei');$('kiAnalyse82').onclick=()=>frage82('analyse');$('kiEbene82').onclick=()=>frage82('ebene');$('kiAnim82').onclick=()=>frage82('animation');
