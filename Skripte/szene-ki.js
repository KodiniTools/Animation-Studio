// Kodini Animation Studio · Szeneneditor · KI-Assistent und Bedienfeld «KI-Regisseur» (Etappen 8.2, 9.1)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
/* ── Etappe 8.2 · KI-Assistent: Reiter, Vorschlag, Vorschau ───────────────────── */
const kiKopf82={'Content-Type':'application/json','X-Studio':'6'},kiUuid82=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/* Etappe 9.1 · Bedienfeld „KI-Regisseur“: einklappbar, drei Stufen, planende Aufgaben. ki82 = Bedienfeld offen. */
const merk91='kodini-regisseur91',STUFE91={assistent:['Assistent','Claude berät und beschreibt Vorschläge im Text. An der Szene ändert sich nichts.'],co:['Co-Regisseur','Claude erstellt konkrete Änderungen. Du prüfst sie und übernimmst oder verwirfst sie.'],regisseur:['Regisseur','Claude plant und baut die ganze Szene als Entwurf in einer eigenen Szene. „Regie übernehmen“ startet den Auftrag. Die einzelnen Knöpfe arbeiten wie beim Co-Regisseur.']};
let stufe91='co';
function merke91(){try{localStorage.setItem(merk91,JSON.stringify({offen:ki82,stufe:stufe91}))}catch{}}
function kopf91(){const z=kiLauf82?'Claude arbeitet …':vor82?'Vorschau läuft':kiVor82?'Vorschlag wartet':!kiStand82?(ki82?'Verbindung wird geprüft …':''):kiStand82.bereit?'bereit':'KI nicht verfügbar';$('regKurz91').textContent=STUFE91[stufe91][0]+(z?' · '+z:'')}
function auf91(an){
 if(vor82)return;
 ki82=an;$('ki82').hidden=!an;$('regisseur91').classList.toggle('zu91',!an);
 const b=$('regAuf91');b.setAttribute('aria-expanded',String(an));b.textContent=(an?'▾':'▸')+' KI-Regisseur';
 merke91();kopf91();if(an){control82();laden82()}
}
/** Abschnitt, den „Abschnitt umsetzen“ meint: der in der Auswahl daneben oder im Reiter „Drehbuch“ gewählte, sonst der erste. */
function ziel92(){return S.regie?S.regie.abschnitte.find(a=>a.id===regSel90)||S.regie.abschnitte[0]:null}
/** Ausdrücklich gewählter Abschnitt: nur bei offenem Reiter „Drehbuch“. */
function wahl92(){return S.regie&&regie90&&regSel90!=null?S.regie.abschnitte.find(a=>a.id===regSel90)||null:null}
let entwurf92=null;
function stufe91Setze(st){if(!K82.STUFEN_AKTIV.includes(st)||kiLauf82||vor82)return;stufe91=st;merke91();control82();kopf91()}
function control82(){
 kopf91();if(!ki82)return;
 const o=selected(),lauf=!!kiLauf82,zu=lauf||!kiStand82?.bereit||!!vor82,ohne=!S.regie;
 for(const id of ['kiSenden82','kiAnalyse82','kiAnim82','kiSzene83','regIdeen91','regStory91'])$(id).disabled=zu;
 for(const [id,text] of [['regTexte91','Claude formuliert Namen, Absicht und Text der Abschnitte'],['regKamera91','Claude wählt je Abschnitt eine Kameravorgabe. Die Kamerafahrt wird gesetzt'],['regUeb91','Claude wählt Übergang und Dauer zwischen den Abschnitten und merkt sie im Drehbuch vor']]){$(id).disabled=zu||ohne;$(id).title=ohne?'Zuerst ein Drehbuch anlegen oder ein Storyboard erstellen':text}
 for(const [id,st] of [['stufeA91','assistent'],['stufeC91','co'],['stufeR91','regisseur']]){$(id).setAttribute('aria-pressed',String(stufe91===st));$(id).disabled=lauf||!!vor82}
 $('stufeText91').textContent=STUFE91[stufe91][1];
 const ab=ziel92(),takt=!!S.audio&&marken81().length>0,wahl=wahl92();
 const w=$('regWahl92'),l=S.regie?.abschnitte||[];
 if(document.activeElement!==w||w.options.length!==l.length){w.replaceChildren(...l.map((a,i)=>Object.assign(document.createElement('option'),{value:a.id,textContent:(i+1)+' · '+a.name})));if(!l.length)w.append(Object.assign(document.createElement('option'),{textContent:'Kein Drehbuch'}))}
 if(ab)w.value=ab.id;w.disabled=zu||!ab;
 $('regAbschnitt92').disabled=zu||!ab;$('regAbschnitt92').title=ab?'Szene erstellen: Claude setzt den Abschnitt «'+ab.name+'» in Ebenen um. Nur Ebenen dieses Abschnitts ändern sich':'Zuerst ein Drehbuch anlegen oder ein Storyboard erstellen';
 $('regZeit92').disabled=zu||!S.items.length;
 $('regTakt92').disabled=zu||!takt||!S.items.length;$('regTakt92').title=takt?'Audioassistent: Abschnittsgrenzen, Einsätze und Keyframes auf die Marker der Musik legen':'Zuerst Musik laden und in der Zeile „Musik“ den Takt messen';
 $('regRegie92').disabled=zu||stufe91!=='regisseur';$('regRegie92').title=stufe91==='regisseur'?'Claude plant das Drehbuch (falls keines da ist), setzt jeden Abschnitt um und stimmt die Zeiten ab. Das Ergebnis entsteht als eigene Szene':'Dafür oben die Stufe „Regisseur“ wählen';
 $('pruefQ93').disabled=$('pruefL93').disabled=lauf||!!vor82;$('regBesser93').disabled=zu||!S.items.length;$('regBesser93').title=stufe91==='assistent'?'Claude beurteilt die Szene und nennt höchstens zehn Hinweise. An der Szene ändert sich nichts':'Claude beurteilt die Szene und macht höchstens zehn Vorschläge. Jeder lässt sich einzeln ansehen und übernehmen';zeig93();
 $('regEntwurf92').hidden=!entwurf92;$('regEntwurf92').disabled=lauf||!!vor82;
 $('regProjekt94').disabled=zu;$('regProjekt94').title=stufe91==='assistent'?'Claude beschreibt einen Film aus mehreren Szenen. Es wird nichts angelegt':stufe91==='co'?'Claude plant einen Film aus mehreren Szenen. Nach deiner Zustimmung legt das Studio Film und Szenen an':'Claude plant einen Film aus mehreren Szenen und arbeitet auf Wunsch jede Szene aus. Vorher siehst du Plan, Zahl der Anfragen und Kostenschätzung';$('regFilm94').hidden=!projekt94;$('regFilm94').disabled=lauf||!!vor82;
 $('kiAnim82').title=o?'Effekte, Keyframes oder eine Vorlage für die gewählte Ebene':wahl?'Effekte, Keyframes oder Vorlagen für die Ebenen des Abschnitts «'+wahl.name+'»':'Effekte, Keyframes oder eine Vorlage. Ohne Auswahl für die ganze Szene, mit gewählter Ebene oder gewähltem Abschnitt (Reiter „Drehbuch“) nur dafür';
 $('kiEbene82').disabled=zu||!o;$('kiEbene82').title=o?'Die Anweisung gilt nur für die gewählte Ebene':'Zuerst eine Ebene auswählen';
 $('kiTest82').disabled=lauf||!kiStand82?.bereit;$('kiLeeren82').disabled=lauf||!kiListe82.length;
 $('kiStopp82').hidden=!lauf;$('kiText82').disabled=!!vor82;$('kiBild82').disabled=lauf;
 {const n=S.items.length,d3=S.items.filter(x=>x.d).length,v=kiListe82.length; // Etappe 11.4.4 · sagt, welchen Stand Claude bekommt
  $('kiBlick1144').textContent='Claude betrachtet: «'+(current55?.name||'Neue Szene')+'» · '+(n?(n===1?'1 Ebene':n+' Ebenen')+(d3?' (davon '+d3+' in 3D)':''):'Bühne leer, bereit für eine eigene Idee')+(v?' · Gespräch dieser Szene: '+v+(v===1?' Eintrag':' Einträge')+', «Verlauf leeren» beginnt neu':'')}
 $('kiZiel82').textContent=o?'Nur „Ebene bearbeiten“ und „Animationsassistent“ beschränken sich auf die gewählte Ebene: '+name6(o).slice(0,50):'Keine Ebene gewählt · „Ebene bearbeiten“ braucht eine gewählte Ebene';
 $('kiVorschlag82').hidden=!kiVor82;$('kiSchau82').textContent=vor82?'Vorschau aus':'Vorschau';
 if(kiVor82)$('kiZeilen82').replaceChildren(...kiVor82.zeilen.map(z=>Object.assign(document.createElement('li'),{textContent:z})));
 const s=kiSumme82;
 $('kiTokens82').textContent=s.n?'Sitzung: '+s.n+(s.n===1?' Anfrage':' Anfragen')+' · '+s.ein.toLocaleString('de-CH')+' Tokens Eingabe · '+s.aus.toLocaleString('de-CH')+' Ausgabe'+(s.offen?'':' · etwa '+s.usd.toFixed(s.usd<.1?3:2)+' $ nach Listenpreis'):''
}
async function status82(){
 const zeig=(t,bad)=>{$('kiStatus82').textContent=t;$('kiStatus82').style.color=bad?'#ff897d':'';control82()};
 try{
  const r=await fetch('/ki/status');if(!r.ok)throw Error();
  const d=await r.json(),neu=await fetch('/ki/verlauf/00000000-0000-0000-0000-000000000000').then(x=>x.status!==404,()=>false);
  if(!neu){kiStand82={bereit:false};return zeig('Studio-Server neu starten (Etappe 8.2)',true)}
  kiStand82={bereit:!!d.bereit,modell:d.modell};
  zeig(d.bereit?'Bereit · '+d.modell:'Kein API-Schlüssel · '+(typeof d.grund==='string'&&d.grund?d.grund:'Datei .env neben server.cjs anlegen: ANTHROPIC_API_KEY=…')+(typeof d.ordner==='string'&&d.ordner?' · Dieses Studio läuft aus '+d.ordner:''),!d.bereit)
 }catch{kiStand82={bereit:false};zeig('Studio-Server nicht erreichbar · Start.cmd ausführen',true)}
}
function zeigVerlauf82(){
 const box=$('kiVerlauf82');
 box.replaceChildren(...kiListe82.map(e=>{
  const p=Object.assign(document.createElement('p'),{className:e.rolle+'82',textContent:(e.rolle==='du'?'Du: ':e.rolle==='ki'?'Claude: ':'')+e.text});
  if(e.ein!=null||e.aus!=null)p.append(Object.assign(document.createElement('small'),{textContent:(e.ein??0).toLocaleString('de-CH')+' Tokens Eingabe · '+(e.aus??0).toLocaleString('de-CH')+' Ausgabe'}));
  return p}));
 box.scrollTop=box.scrollHeight;control82()
}
function eintrag82(rolle,text,tokens){
 kiListe82.push({rolle,text:String(text).slice(0,10000),zeit:Date.now(),ein:tokens?.ein??null,aus:tokens?.aus??null});
 if(kiListe82.length>200)kiListe82.splice(0,kiListe82.length-200);
 zeigVerlauf82()
}
function zaehle82(modell,tokens){
 const ein=tokens?.ein??0,aus=tokens?.aus??0,usd=K82.kosten(modell,ein,aus),s=kiSumme82;
 s.n++;s.ein+=ein;s.aus+=aus;if(usd==null)s.offen=true;else s.usd+=usd;control82()
}
function speichern82(){
 const sid=kiSid82;if(!kiUuid82.test(sid||''))return;
 fetch('/ki/verlauf/'+sid,kiListe82.length?{method:'PUT',headers:kiKopf82,body:JSON.stringify({eintraege:kiListe82})}:{method:'DELETE',headers:kiKopf82}).then(r=>{if(!r.ok)throw Error()}).catch(()=>note('Gesprächsverlauf konnte nicht gesichert werden'))
}
/** Lädt den Verlauf der aktuellen Szene. Wird eine neue Szene zum ersten Mal gespeichert, zieht ihr Gespräch mit. */
async function laden82(){
 const sid=sid62();if(sid===kiSid82)return;
 if(kiSid82==='neu'&&sid!=='neu'){kiSid82=sid;speichern82();return}
 kiSid82=sid;kiListe82=[];zeigVerlauf82();
 if(!kiUuid82.test(sid))return;
 const d=await fetch('/ki/verlauf/'+sid).then(r=>r.ok?r.json():null,()=>null);
 if(kiSid82===sid&&!kiListe82.length&&Array.isArray(d?.eintraege)){kiListe82=d.eintraege;zeigVerlauf82()}
}
/** Szene gewechselt: laufende Anfrage, Vorschlag und Vorschau gehören zur alten Szene. */
function kiNeu82(){
 kiMarke82++;kiLauf82?.abort();kiVor82=null;kiSid82=null;kiListe82=[];liste93=[];kenn93='';
 if(vor82){vor82=null;sperre82(false)}
 if(ki82)zeigVerlauf82()
}
const info82=()=>{const a=S.audio,i=a&&info80?.ton===a.ton?info80:null;return {breite:cv.width,hoehe:cv.height,name:name6,schriften:fonts,bilder:assets.map(b=>({name:b.name,breite:b.img.naturalWidth||Math.round(1000*b.ratio),hoehe:b.img.naturalHeight||1000})),gewaehlt:selected()?S.id:0,musik:a?{name:a.name,bpm:i?.takt?.bpm??null,stumm:!!a.stumm}:null,marker:a?marken81().map(m=>m.t):[]}};
const opt82=ebene=>({vorlagen:all6(),name:name6,nurEbene:ebene,seq,bilder:assets.map(b=>({name:b.name,ratio:b.ratio})),schriften:fonts});
/** Prüft und rechnet den Vorschlag auf dem heutigen Stand der Szene. Bei „Szene ersetzen“ ist die Grundlage die geleerte Szene. */
function rechne82(v){
 if(v.aus93&&v.aus93.abdruck!==K82.abdruck(S,v.liste))throw new K82.KiRegelFehler('Die betroffenen Ebenen haben sich seit dem Vorschlag geändert.');
 let grund=v.ersetzen?K82.leere(S):S,vorab=[];
 if(v.takt&&S.regie){grund=structuredClone(S);vorab=R90.aufMarker(grund,marken81().map(m=>m.t)).map(g=>'Grenze nach «'+grund.regie.abschnitte.find(a=>a.id===g.id).name+'»: '+g.von.toFixed(2)+' → '+g.nach.toFixed(2)+' s (auf Marker)')}
 const r=v.regie?K82.wendeRegieAn(S,v.regie,v.liste,{seq}):v.takt&&!v.liste.length?{szene:grund,zeilen:[],seq}:K82.wendeAn(grund,v.liste,{...opt82(v.ebene),nurAbschnitt:v.abschnitt??null,nurAnimation:!!v.nurAnimation,nurZeit:!!v.zeit});
 r.zeilen.unshift(...vorab);if(!r.zeilen.length)throw new K82.KiRegelFehler('Der Vorschlag ändert nichts.');
 inspect56({scene:r.szene,seq:r.seq,fonts:customFonts,images:assets.slice(4)});if(v.ersetzen)r.zeilen.unshift('Die bisherigen Ebenen und die Kamerafahrt werden entfernt');return r}
function bild82(){
 const c=document.createElement('canvas');c.width=960;c.height=Math.round(960*cv.height/cv.width);
 try{draw(true,clock);c.getContext('2d').drawImage(cv,0,0,c.width,c.height)}finally{draw(false,clock)}
 return c.toDataURL('image/jpeg',.72).split(',')[1]
}
function warte82(an,text='Claude arbeitet …'){
 clearInterval(kiUhr82);$('kiWarte82').hidden=!an;if(!an)return;
 const t0=Date.now(),zeig=()=>$('kiWarte82').textContent=text+' '+Math.round((Date.now()-t0)/1000)+' s';
 zeig();kiUhr82=setInterval(zeig,1000)
}
/** Sendet eine Aufgabe an Claude. Planende Aufgaben (K82.REGIE_AUFGABEN) gehen an /ki/regie, alle anderen an /ki/szene. */
async function frage82(art,modus='ergaenzen'){
 if(kiLauf82||vor82||!kiStand82?.bereit)return;
 // In der Stufe Regisseur arbeiten die einzelnen Knöpfe wie beim Co-Regisseur.
 const regie=K82.REGIE_AUFGABEN.includes(art),stufe=stufe91==='regisseur'?'co':stufe91,o=selected(),text=$('kiText82').value.trim();
 const zeit=K82.AUFGABEN_ZEIT.includes(art),takt=art==='takt',abschnitt=art==='abschnitt'?ziel92()?.id??null:art==='animation'&&!o?wahl92()?.id??null:null;
 if(art==='abschnitt'&&abschnitt==null){note('Zuerst ein Drehbuch anlegen oder ein Storyboard erstellen');return}
 if(takt&&!marken81().length){note('Zuerst Musik laden und den Takt messen');return}
 if(regie&&K82.REGIE_BRAUCHT_DREHBUCH.includes(art)&&!S.regie){note('Zuerst ein Drehbuch anlegen oder ein Storyboard erstellen');return}
 if((art==='frei'||art==='ebene'||art==='erstellen')&&!text){note('Zuerst eine Anweisung schreiben');$('kiText82').focus();return}
 if(art==='ebene'&&!o){note('Zuerst eine Ebene auswählen');return}
 const ebene=o&&(art==='ebene'||art==='animation')?o.id:null,marke=kiMarke82,lauf=kiLauf82=new AbortController();
 const ersetzen=art==='erstellen'&&modus==='ersetzen';
 const verlauf=kiListe82.filter(e=>e.rolle!=='fehler').slice(-K82.GRENZEN.verlauf).map(e=>({rolle:e.rolle,text:e.text}));
 let grund=S;if(takt&&S.regie){grund=structuredClone(S);R90.aufMarker(grund,marken81().map(m=>m.t))}
 const besser=art==='verbessern',befunde=besser?P93.zeilen([...P93.qualitaet(S,pinfo93()),...P93.leistung(S,pinfo93()).befunde],K82.GRENZEN.befunde):undefined;
 const body=regie?{aufgabe:art,stufe,anweisung:text,szene:K82.beschreibe(S,info82()),verlauf}:{art,modus,stufe,anweisung:text,ebene,abschnitt,befunde,szene:ersetzen?K82.beschreibe(K82.leere(S),{...info82(),gewaehlt:0}):K82.beschreibe(grund,info82()),verlauf};
 const abName=abschnitt!=null?S.regie.abschnitte.find(a=>a.id===abschnitt).name.slice(0,40):'';
 const titel={frei:'',analyse:'Szene analysieren',ebene:'Ebene «'+(o?name6(o).slice(0,40):'')+'» bearbeiten',animation:'Animationsassistent'+(o?' für «'+name6(o).slice(0,40)+'»':abName?' für Abschnitt «'+abName+'»':''),abschnitt:'Abschnitt «'+abName+'» umsetzen',abstimmen:'Timeline optimieren',takt:'Audioassistent',verbessern:'Szene verbessern',erstellen:'Szene aus Text erstellen'+(ersetzen?' (ersetzen)':S.items.length?' (ergänzen)':''),ideen:'Ideen entwickeln',storyboard:'Storyboard erstellen',texte:'Textassistent',kamera:'Kameraassistent',uebergaenge:'Übergangsassistent'}[art];
 let fehler='',d=null;
 try{
  if(!regie&&$('kiBild82').checked)body.bild=bild82();
  if(kiVor82){kiVor82=null;eintrag82('notiz','Vorschlag verworfen')}
  eintrag82('du',[titel,text].filter(Boolean).join(' · ')+(stufe==='assistent'?' · nur beraten':''));$('kiText82').value='';warte82(true);control82();
  let r;
  try{r=await fetch(regie?'/ki/regie':'/ki/szene',{method:'POST',headers:kiKopf82,body:JSON.stringify(body),signal:lauf.signal})}
  catch(e){if(e.name==='AbortError')fehler='Anfrage abgebrochen.';else throw Error('Studio-Server nicht erreichbar. Läuft Start.cmd noch?')}
  if(r){
   const j=await r.json().catch(()=>null);
   if(r.status===404)throw Error('Studio-Server neu starten (Etappe '+(regie?'9.1':'8.2')+').');
   if(!r.ok)throw Error(j?.error||'KI-Anfrage fehlgeschlagen.');
   if(!j||typeof j.text!=='string'||!Array.isArray(regie?j.abschnitte:j.aenderungen)||(besser&&!Array.isArray(j.vorschlaege)))throw Error('Unerwartete Antwort des Studio-Servers.');
   d={...j,liste:regie?j.abschnitte:j.aenderungen}
  }
 }catch(e){fehler=e.message}
 finally{if(kiLauf82===lauf)kiLauf82=null;warte82(false)}
 if(marke!==kiMarke82){control82();return}
 if(d)zaehle82(d.modell,d.tokens);
 if(fehler)eintrag82(fehler==='Anfrage abgebrochen.'?'notiz':'fehler',fehler);
 else if(d.stopp==='max_tokens')eintrag82('fehler','Die Antwort wurde abgeschnitten und nicht verwendet. Bitte die Anweisung kürzen oder aufteilen.',d.tokens);
 else if(d.stopp==='refusal')eintrag82('fehler','Claude hat diese Anfrage abgelehnt. Bitte anders formulieren.',d.tokens);
 else{
  // Stufe Assistent und die Aufgabe „Ideen“ ändern nie etwas: Eine trotzdem gelieferte Liste wird verworfen.
  const nurText=stufe==='assistent'||art==='ideen',liste=nurText?[]:d.liste,auch=takt&&!nurText&&!!S.regie;
  eintrag82('ki',d.text||(liste.length?'Hier ist mein Vorschlag.':besser&&d.vorschlaege.length?'Hier sind meine Vorschläge.':'Keine Antwort.'),d.tokens);
  if(art==='ideen')eintrag82('notiz','Ein Konzept umsetzen: Konzept in das Auftragsfeld schreiben oder kopieren, Stufe „Regisseur“ wählen, „Regie übernehmen“ drücken und „Neu gestalten“ wählen. Der Entwurf entsteht als eigene Szene, die offene Szene bleibt.');
  if(besser)setze93(d.vorschlaege,stufe==='assistent',d.gekuerzt);
  if(nurText&&d.liste.length)eintrag82('notiz',stufe==='assistent'?'Stufe Assistent: Die mitgelieferte Liste wurde nicht verwendet, die Szene bleibt unverändert':'Die mitgelieferte Liste wurde nicht verwendet');
  if(liste.length||auch){
   try{
    const v=regie?{regie:art,liste}:{liste,ebene,ersetzen,abschnitt,zeit,takt,nurAnimation:art==='animation'&&abschnitt!=null},r=rechne82(v);
    kiVor82={...v,zeilen:r.zeilen}
   }catch(e){if(liste.length||e.message!=='Der Vorschlag ändert nichts.')eintrag82('fehler','Vorschlag abgelehnt, die Szene bleibt unverändert: '+e.message)}
  }
 }
 speichern82();control82()
}
/** Sperrt alles ausser Wiedergabe und KI-Reiter, solange der Vorschlag gezeigt wird. */
function sperre82(an){
 for(const n of [document.querySelector('header'),document.querySelector('main>section'),$('work'),$('trackTools').parentElement,$('objectTab').closest('section'),$('mode').closest('section'),$('undo'),$('redo'),$('grid')])n.inert=an;
 $('duration52').disabled=an;$('regAuf91').disabled=an;document.body.classList.toggle('vor82',an);$('kiBand82').hidden=!an
}
function schau82(an){
 if(an===!!vor82||(an&&!kiVor82))return;
 if(an){
  let r;
  try{r=rechne82(kiVor82)}
  catch(e){kiVor82=null;eintrag82('fehler','Der Vorschlag passt nicht mehr zur Szene: '+e.message);return}
  stop();vor82={alt:S};S=r.szene;sperre82(true);refresh();play52()
 }else{stop();S=vor82.alt;vor82=null;sperre82(false);refresh()}
}
function ok82(){
 if(!kiVor82)return;if(vor82)schau82(false);
 let r;
 try{r=rechne82(kiVor82)}
 catch(e){kiVor82=null;eintrag82('fehler','Der Vorschlag passt nicht mehr zur Szene: '+e.message);speichern82();return}
 const drehbuch=!!kiVor82.regie;
 const b93=kiVor82.aus93;if(b93)b93.zustand='uebernommen';
 remember();S=r.szene;seq=r.seq;kiVor82=null;eintrag82('notiz',(b93?'«'+b93.titel+'» übernommen: ':'Vorschlag übernommen: ')+r.zeilen.join(' · '));speichern82();refresh();if(drehbuch){regSel90=null;tabRegie90()}note((b93&&b93.quelle!=='ki'?'Abhilfe':'KI-Vorschlag')+' übernommen · Strg+Z macht das rückgängig')
}
function nein82(){if(!kiVor82)return;if(vor82)schau82(false);kiVor82=null;eintrag82('notiz','Vorschlag verworfen');speichern82();note('KI-Vorschlag verworfen')}
