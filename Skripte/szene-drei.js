// Kodini Animation Studio · Szeneneditor · 3D-Ebene (Etappen 11.0 bis 11.4)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
/* ── 11.0.1 · Bühne bleibt im Blick: Höhe der rechten Spalte = Fensterhöhe unter der Kopfzeile ───── */
function oben111(){document.documentElement.style.setProperty('--oben111',Math.round(document.querySelector('main').getBoundingClientRect().top+scrollY)+'px')}
addEventListener('resize',oben111);if(window.ResizeObserver)new ResizeObserver(oben111).observe(document.querySelector('header'));oben111();

/* ── Etappe 11.0 bis 11.4 · 3D-Ebene: Grundkörper, Materialien, Modelle, 3D-Text, SVG-Logos, Licht, Schatten, Keyframes und Kamerafahrten mit Three.js. Lokale Funktion ohne Internet und ohne KI ─────
   Die Daten liegen in o.d (Regeln: drei110.js). Three.js und der Zeichner drei110-seite.js werden erst
   geladen, wenn eine 3D-Ebene gezeichnet werden muss. Fehlt Three.js, bleibt alles andere unverändert. */
let mod110=null,laden110=null,stand110=null,fehler110='',sicht110=false,modus110='verschieben';
const wahl110=new Map(),gut110=new WeakSet(),licht110=new Map(),lichtGriff110=new Map();
/* Etappe 11.4 · Zeit in der 3D-Ebene: u = Stelle zwischen Beginn (0) und Ende (1) der Ebene, wie bei den 2D-Keyframes.
   zeit110 ist die Zeit des Bildes, das draw() gerade zeichnet. */
var zeit110=0,panelU110='',ruhe110=true;
const u110=(o,t=now53())=>clamp((t-start53(o))/(end53(o)-start53(o)),0,1),sek110=(o,t=now53())=>Math.max(0,t-start53(o)),zeitVon110=(o,u)=>start53(o)+(end53(o)-start53(o))*u;
/** Die 3D-Ebene, wie sie an der Zeitmarke aussieht (ohne Keyframes dieselben Daten). */
const auge110=o=>D110.stand(o.d,u110(o));
/** Baut die Oberfläche neu auf und behält die Zeitmarke. refresh110() allein springt zur Grundansicht zurück. */
function refresh110(){const t=clock;refresh();if(t!=null)time52(clamp(t,0,length52()))}
/** Fragt den Studio-Server, ob Three.js vorhanden und neu genug ist. */
async function stand110Holen(){
 try{const r=await fetch('/drei110/stand');stand110=r.ok&&r.headers.get('content-type')?.includes('json')?await r.json():{genug:false,grund:'Studio-Server neu starten (Etappe 11.0).'}}
 catch{stand110={genug:false,grund:'Der Studio-Server ist nicht erreichbar.'}}
 const b=$('addDrei110');b.title=stand110.genug?'3D-Ebene mit Three.js '+stand110.version+' · Würfel, Kugel und weitere Grundkörper':'Nicht verfügbar · '+stand110.grund;
 b.setAttribute('aria-disabled',String(!stand110.genug));return stand110
}
/** Lädt Three.js und den Zeichner einmal. Ein Fehlschlag wird gemerkt und erst auf ausdrücklichen Wunsch wiederholt. */
function lade110(neu=false){
 if(neu&&fehler110){laden110=null;fehler110='';stand110=null}
 return laden110??=(async()=>{
  const s=stand110||await stand110Holen();if(!s.genug)throw Error(s.grund);
  let m;try{m=await import('/drei110-seite.js')}catch(e){throw Error('Three.js konnte nicht geladen werden ('+e.message+').')}
  try{mod110=m.erstelle(D110);mod110.beiNeu(()=>{draw(false,clock);status110();const o=selected();if(o?.d)clip110(o)})}catch(e){throw Error('Die Grafikfläche für 3D ist nicht verfügbar ('+e.message+').')}
  return mod110
 })().catch(e=>{fehler110=e.message;throw e})
}
const dreiGut110=d=>{if(gut110.has(d))return true;if(!D110.pruefe(d))return false;gut110.add(d);return true};
/** Zeichnet das Filmbild einer 3D-Ebene in die Zeichenfläche c (Mitte im Ursprung). */
function male110(c,o,w,h){
 if(!dreiGut110(o.d))return;
 if(!mod110){if(!laden110)lade110().then(()=>draw(false,clock),e=>note('Die 3D-Ebene wird nicht gezeichnet · '+e.message));return}
 const b=mod110.zeichne(o.id,D110.stand(o.d,u110(o,zeit110)),sek110(o,zeit110),ruhe110,end53(o)-start53(o));if(b)c.drawImage(b,-w/2,-h/2,w,h)
}
/** Vor einem Export: Three.js muss geladen sein, sonst fehlte die 3D-Ebene im Video. */
async function bereit110(){
 if(!S.items.some(o=>o.d&&!o.hidden))return;
 try{await lade110(true)}catch(e){throw Error('Die 3D-Ebene kann nicht gezeichnet werden. '+e.message+' Blende die 3D-Ebene aus oder stelle Three.js bereit.')}
 if(mod110.verloren())throw Error('Die Grafikfläche für 3D ist verloren gegangen. Bitte die Seite neu laden.');
 // 11.2 · Modelle, Schriften und Logos müssen geladen sein, sonst stünde ein Platzhalter im Video.
 for(const o of S.items)if(o.d&&!o.hidden&&dreiGut110(o.d)){try{await mod110.bereit(o.id,o.d)}catch(e){throw Error('Die 3D-Ebene kann nicht vollständig gezeichnet werden. '+e.message)}}
}
const frei110=()=>{if(D110.zaehle(S)<D110.GRENZEN.ebenen)return true;note('Eine Szene fasst höchstens '+D110.GRENZEN.ebenen+' 3D-Ebenen.');return false};
$('addDrei110').onclick=async()=>{
 if(!frei110())return;
 try{note('Three.js wird geladen …');await lade110(true)}catch(e){await stand110Holen();note('3D-Ebene nicht verfügbar · '+e.message);return}
 remember();const o=item({d:D110.neu()});wahl110.set(o.id,o.d.objekte[0].id);activeTab=false;scene6=false;refresh();
 note('3D-Ebene · Rechts Objekte hinzufügen · «Arbeitsansicht» zum Bauen mit Griffen')
};
/** Gewähltes Objekt der 3D-Ebene. 11.2.1: Gibt es Objekte, ist immer eines gewählt (sonst das zuletzt angelegte),
    damit Form, Lage und Material nach Löschen, Rückgängig, Neuladen oder einem Klick ins Leere sichtbar bleiben. */
const wahlObj110=o=>{let w=o.d.objekte.find(x=>x.id===wahl110.get(o.id));if(!w&&o.d.objekte.length){w=o.d.objekte[o.d.objekte.length-1];wahl110.set(o.id,w.id)}return w||null};
/** Etappe 11.3 · Nummer des gewählten Lichts (−1 = kein Licht). Gibt es Lichter, ist immer eines gewählt. */
const wahlLicht110=o=>Math.min(Math.max(licht110.get(o.id)??0,0),o.d.lichter.length-1);
/** Hält der Griff der Arbeitsansicht ein Licht? Dann {nr, teil}. Wird ein anderes Objekt gewählt, gehört der Griff wieder dem Objekt. */
const griffLicht110=o=>{const g=lichtGriff110.get(o.id),nr=wahlLicht110(o);if(!g||nr<0||g.wahl!==(wahlObj110(o)?.id??null)||!D110.licht(o.d.lichter[nr])[g.teil])return null;return{nr,teil:g.teil}};
/** Etappe 11.4 · Bahnen für die Arbeitsansicht: die Kamerafahrt und der Weg des gewählten Objekts oder Lichts. */
const wege110=o=>{const g=griffLicht110(o),w=wahlObj110(o);return [{punkte:D110.pfad(o.d,{typ:'kamera'}),farbe:'#ffd98a'},g?{punkte:D110.pfad(o.d,{typ:'licht',nr:g.nr}),farbe:'#ffffff'}:w?{punkte:D110.pfad(o.d,{typ:'objekt',id:w.id}),farbe:'#94e9ed'}:{punkte:[]}]};
const sichtNeu110=o=>mod110?.sichtNeu(auge110(o),wahlObj110(o)?.id??null,modus110,griffLicht110(o),sek110(o),wege110(o),clock==null,end53(o)-start53(o));
/** Eine Änderung an den Daten: prüfen, ein Schritt für Strg+Z, neu zeichnen. fn liefert die neue Kopie. */
function tu110(o,fn,ganz=true){
 let neu;try{neu=fn(o.d)}catch(e){if(!(e instanceof D110.DreiFehler))throw e;note(e.message);return false}
 if(JSON.stringify(neu)===JSON.stringify(o.d))return true;
 remember();o.d=neu;
 if(ganz)refresh110();else{draw(false,clock);layers();sichtNeu110(o);kf110(o)}
 return true
}
function panel110(o){
 panelU110=o.id+'|'+u110(o);
 const roh=wahlObj110(o),sd=auge110(o),w=roh&&sd.objekte.find(x=>x.id===roh.id),k=sd.kamera,ln=wahlLicht110(o),l=ln<0?null:D110.licht(sd.lichter[ln]),LF=l?D110.LICHTARTEN[l.art].felder:[],G=D110.GRENZEN,sch=D110.schatten(o.d),esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const drei=(id,titel,v,min,max,step)=>'<small>'+titel+'</small><div class=drei3>'+['X','Y','Z'].map((a,i)=>'<label>'+a+'<input type=number data-d="'+id+'" data-n='+i+' min='+min+' max='+max+' step='+step+' value="'+v[i]+'" aria-label="'+titel+' '+a+'"></label>').join('')+'</div>';
 return '<div class=cat>3D-Ebene'+(stand110?.version?' · Three.js '+esc(stand110.version):'')+'</div>'+
 (fehler110?'<small id=dFehler110 role=status>Nicht gezeichnet · '+esc(fehler110)+'</small>':'')+
 '<button id=dSicht110 title="Frei drehbare Arbeitskamera mit Griffen · ändert das Video nicht">Arbeitsansicht</button><div id=dModus110 class=drei3 role=group aria-label="Griff in der Arbeitsansicht">'+[['verschieben','Verschieben'],['drehen','Drehen'],['skalieren','Skalieren']].map(([m,t])=>'<button class=tiny data-m='+m+'>'+t+'</button>').join('')+'</div>'+
 '<label>Objekt hinzufügen<select id=dNeu110><option value="">Grundkörper wählen …</option>'+D110.GRUNDFORMEN.map(a=>'<option value='+a+'>'+D110.ARTEN[a].label+'</option>').join('')+'<option value=faenger title="Unsichtbare Fläche, die nur den Schatten zeigt">Schattenfänger</option></select></label>'+
 '<div id=dDazu110 class=drei3 role=group aria-label="Objekt aus Datei oder Text hinzufügen"><button class=tiny data-a=text title="Schriftzug mit Tiefe aus einer TrueType-Schrift">3D-Text</button><button class=tiny data-a=modell title="GLB oder GLTF, alles in einer Datei, bis 100 MB">Modell …</button><button class=tiny data-a=svg title="SVG mit gefüllten Flächen wird zu einem Körper mit Tiefe">SVG-Logo …</button></div><input type=file id=dDatei110 hidden><small id=dStatus110 role=status></small>'+
 '<div id=dListe110>'+o.d.objekte.map(x=>'<button data-o='+x.id+(w&&w.id===x.id?' class=activeBtn':'')+'>'+esc(x.name)+' · '+D110.ARTEN[x.art].label+'</button>').join('')+'</div>'+
 (w?'<div class=pair><label>Name<input id=dName110 maxlength='+D110.GRENZEN.name+' value="'+esc(w.name)+'"></label>'+(D110.ARTEN[w.art].felder?'<label>'+(w.art==='text'?'Art':'Datei')+'<input id=dQuelle110 readonly value="'+esc(w.art==='text'?'3D-Text':w.quelle)+'" title="'+esc(w.quelle)+'"></label>':D110.ARTEN[w.art].fest?'<label>Art<input id=dFest110 readonly value="'+D110.ARTEN[w.art].label+'"></label>':'<label>Form<select id=dArt110>'+D110.GRUNDFORMEN.map(a=>'<option value='+a+(a===w.art?' selected':'')+'>'+D110.ARTEN[a].label+'</option>').join('')+'</select></label>')+'</div>'+datei110(w)+(w.art==='modell'?'<div id=dClipBox110></div>':'')+
 drei('lage','Lage',w.lage,-1000,1000,.1)+drei('drehung','Drehung (°)',w.drehung,-3600,3600,1)+drei('groesse','Grösse',w.groesse,.01,1000,.1)+
 '<div class=pair><label>'+(w.art==='faenger'?'Farbe des Schattens':'Farbe')+'<input type=color id=dFarbe110 value="'+w.material.farbe+'"></label>'+(w.art==='faenger'?'':'<label title="Ob das Objekt Schatten wirft und ob Schatten auf ihm zu sehen sind">Schatten<select id=dSchatten110>'+Object.entries(D110.SCHATTEN).map(([a,t])=>'<option value='+a+((w.schatten||'beide')===a?' selected':'')+'>'+t+'</option>').join('')+'</select></label>')+'</div><div class=pair><button id=dDoppel110>Verdoppeln</button><button id=dWeg110>Löschen</button></div>'+material110(w)+'<div class=kf110 data-z=objekt></div>':'<small>Noch kein Objekt. Oben einen Grundkörper, 3D-Text, ein Modell oder ein Logo hinzufügen.</small>')+
 '<div class=cat>Filmkamera</div>'+drei('k_lage','Standort',k.lage,-1000,1000,.1)+drei('k_ziel','Blickziel',k.ziel,-1000,1000,.1)+
 '<div class=pair><label>Brennweite (mm)<input type=number id=dBrenn110 min=10 max=200 step=1 value="'+k.brennweite+'"></label></div><button id=dKamSicht110 title="Setzt die Filmkamera auf den Blick der Arbeitsansicht · mit Keyframes entsteht an der Zeitmarke ein Kamerapunkt">Blick der Arbeitsansicht übernehmen</button><div class=kf110 data-z=kamera></div>'+
 '<div class=cat>Licht</div><label>Licht hinzufügen ('+o.d.lichter.length+' von '+G.lichter+')<select id=dLichtNeu110><option value="">Lichtart wählen …</option>'+Object.entries(D110.LICHTARTEN).map(([a,v])=>'<option value='+a+'>'+v.label+'</option>').join('')+'</select></label>'+
 '<div id=dLichter110>'+o.d.lichter.map((x,i)=>'<button data-l='+i+(i===ln?' class=activeBtn':'')+'>'+(i+1)+' · '+D110.LICHTARTEN[x.art].label+(x.schatten?' · Schatten':'')+'</button>').join('')+'</div>'+
 (l?'<div class=pair><label>Stärke<input type=number id=dLicht110 min=0 max=20 step=.1 value="'+l.staerke+'"></label><label>Lichtfarbe<input type=color id=dLichtFarbe110 value="'+l.farbe+'"></label></div>'+
  (l.lage?drei('l_lage','Lage des Lichts',l.lage,-1000,1000,.1):'<small id=dGrundlicht110>Das Grundlicht hellt alles gleichmässig auf. Es hat keinen Ort und wirft keinen Schatten.</small>')+
  (LF.includes('ziel')?drei('l_ziel','Ziel des Lichts',l.ziel,-1000,1000,.1):'')+
  (l.art==='spot'?'<div class=pair><label title="Halber Öffnungswinkel des Lichtkegels">Kegel (°)<input type=number id=dWinkel110 min='+G.winkel[0]+' max='+G.winkel[1]+' step=1 value="'+l.winkel+'"></label><label title="0 = harte Kante, 1 = ganz weich auslaufend">Weicher Rand (0–1)<input type=number id=dRand110 min=0 max=1 step=.05 value="'+l.rand+'"></label></div>':'')+
  '<div class=pair>'+(LF.includes('reichweite')?'<label title="Ab diesem Abstand kommt kein Licht mehr an · 0 = unbegrenzt">Reichweite<input type=number id=dReich110 min=0 max='+G.reichweite[1]+' step=.5 value="'+l.reichweite+'"></label>':'')+
  (LF.includes('schatten')?'<label class=row style="align-self:end" title="Höchstens '+G.schattenlichter+' Lichter werfen Schatten"><input type=checkbox id=dLichtSchatten110'+(l.schatten?' checked':'')+' style="width:auto">Wirft Schatten</label>':'')+'</div>'+
  '<div class=pair><button id=dLichtWeg110>Licht löschen</button></div><div class=kf110 data-z=licht></div>':'<small id=dKeinLicht110>Kein Licht. Die Objekte zeigen nur die Grundhelligkeit und die Spiegelung.</small>')+
 '<div class=pair><label title="0 = harte Kante">Schatten weich (0–'+G.weich[1]+')<input type=number id=dWeich110 min=0 max='+G.weich[1]+' step=.5 value="'+sch.weich+'"></label><label title="1 = voller Schatten">Schatten Stärke (0–1)<input type=number id=dSchStaerke110 min=0 max=1 step=.05 value="'+sch.staerke+'"></label></div>'+
 (o.d.lichter.some(x=>x.schatten)?'':'<small id=dOhneSchatten110>Noch wirft kein Licht Schatten. Ein Licht wählen und «Wirft Schatten» ankreuzen.</small>')+
 '<label title="Stellt Grundhelligkeit und Spiegelung zusammen ein · je dunkler die Umgebung, desto stärker wirken die Lichter">Lichtstimmung<select id=dStimmung110><option value=""'+(D110.stimmung(o.d)?'':' selected')+'>Eigene Werte</option>'+Object.entries(D110.STIMMUNGEN).map(([a,v])=>'<option value='+a+(D110.stimmung(o.d)===a?' selected':'')+'>'+v.label+'</option>').join('')+'</select></label>'+
 (o.d.lichter.length&&D110.spiegelung(o.d)>=.8?'<small id=dZuHell110>Die Umgebung beleuchtet die Objekte hier schon fast voll, Lichter ändern das Bild deshalb kaum. Für sichtbares Licht die Stimmung «Lichter bestimmen das Bild» wählen.</small>':'')+
 (o.d.lichter.length&&w&&w.art!=='faenger'&&!D110.material(w).aus&&D110.material(w).metall>=.8?'<small id=dMetallLicht110>Reines Metall zeigt Licht nur als Glanzpunkt und spiegelt sonst die Umgebung. Damit «'+esc(w.name)+'» die Lichtfarbe annimmt, Metall auf etwa 0,6 und Rauheit auf etwa 0,4 stellen.</small>':'')+
 '<div class=pair><label>Grundhelligkeit<input type=number id=dGrund110 min=0 max=5 step=.1 value="'+o.d.umgebung.staerke+'"></label><label title="Stärke der Umgebung: Spiegelungen auf Metall, Glas und Glanz, dazu ein gleichmässiges Licht auf allen Objekten · 0 = keine">Spiegelung<input type=number id=dSpiegel110 min=0 max=5 step=.1 value="'+D110.spiegelung(o.d)+'"></label></div><hr>'
}
/** Etappe 11.2 · Felder für 3D-Text und SVG-Logo: Text, Schrift, Tiefe, Fase. */
let schriften110=null;
function schriften110Holen(neu=false){
 if(neu)schriften110=null;
 return schriften110??=fetch('/modell110/schriften').then(r=>r.ok?r.json():{schriften:[],vorgabe:null}).then(l=>{schriften110.liste=l;return l}).catch(()=>{schriften110=null;return {schriften:[],vorgabe:null}})
}
/** Etappe 11.4.2 · Felder der Buchstaben-Animation eines 3D-Textes. Stehen bei den Eigenschaften des Textes und im Reiter Animation. */
function buchst110(w,titel){
 const b=D110.buchstaben(w),B=D110.BUCHSTABEN_BEREICH,an=b.effekt!=='ohne',welle=b.effekt==='welle',ende=D110.buchstabenDauer(w),geht=b.ab!=='ohne',weg=D110.abgangDauer(w),komma=n=>String(n).replace('.',',');
 const wahl=(k,liste,name)=>'<label>'+name+'<select data-b='+k+'>'+Object.entries(liste).map(([a,t])=>'<option value='+a+(b[k]===a?' selected':'')+'>'+(t.label||t)+'</option>').join('')+'</select></label>';
 const z=(k,name,schritt,tipp)=>'<label title="'+tipp+'">'+name+'<input type=number data-b='+k+' min='+B[k][0]+' max='+B[k][1]+' step='+schritt+' value="'+b[k]+'"></label>';
 return '<div class="buch110 stack" data-o='+w.id+'><div class=cat>'+titel+'</div><div class=pair>'+wahl('effekt',D110.BUCHSTABEN,'Erscheinen')+(an&&!welle?wahl('folge',D110.FOLGEN,'Reihenfolge'):'<span></span>')+'</div>'+
  (welle?'<div class=pair>'+z('hoehe','Wellenhöhe (%)',5,'Ausschlag in Prozent der Schrifthöhe')+z('tempo','Tempo (Hz)',.1,'Wellen pro Sekunde')+'</div>':
   an?'<div class=pair>'+z('beginn','Beginn (s)',.1,'Sekunden nach dem Beginn der 3D-Ebene')+z('versatz','Versatz (s)',.01,'Abstand von Buchstabe zu Buchstabe')+'</div>'+(b.effekt==='schreib'?'':'<div class=pair>'+z('dauer','Dauer (s)',.05,'So lange braucht ein einzelner Buchstabe')+'<span></span></div>'):'')+
  '<div class=pair>'+wahl('ab',D110.ABGAENGE,'Verschwinden')+(geht?wahl('abFolge',D110.FOLGEN,'Reihenfolge'):'<span></span>')+'</div>'+
  (geht?'<div class=pair>'+z('abVersatz','Versatz (s)',.01,'Abstand von Buchstabe zu Buchstabe beim Verschwinden')+(b.ab==='schreib'?'<span></span>':z('abDauer','Dauer (s)',.05,'So lange braucht ein einzelner Buchstabe beim Verschwinden'))+'</div>':'')+
  (an||geht?'<small>'+[welle?'Die Welle läuft über die ganze Dauer der Ebene.':an?'Erscheinen fertig nach '+komma(ende)+' s ab Beginn der Ebene.':'',geht?'Verschwinden beginnt '+komma(weg)+' s vor dem Ende der Ebene und endet mit ihr.':'','«Vorschau» spielt die Bewegung. An der Zeitmarke zeigt die Bühne den Stand zu dieser Zeit, ■ zeigt den ganzen Text.'].filter(Boolean).join(' ')+'</small>':'')+'</div>'
}
/** Verbindet die Felder aus buchst110 innerhalb von wurzel mit der 3D-Ebene o. */
function bindeBuchst110(wurzel,o){
 wurzel.querySelectorAll('.buch110 [data-b]').forEach(n=>n.onchange=()=>{
  const id=+n.closest('.buch110').dataset.o,k=n.dataset.b,v=n.type==='number'?(n.value.trim()===''||!Number.isFinite(+n.value)?null:+n.value):n.value;
  if(v==null||!tu110(o,d=>D110.setzeBuchstaben(d,id,k,v),false)){if(v==null)note('Bitte eine Zahl eingeben.');const w=o.d.objekte.find(x=>x.id===id);if(w)n.value=D110.buchstaben(w)[k];return}
  if(k==='effekt')note(v==='ohne'?'Buchstaben erscheinen ohne Effekt':'Buchstaben · '+D110.BUCHSTABEN[v]+' · «Vorschau» spielt die Bewegung');
  if(k==='ab')note(v==='ohne'?'Buchstaben verschwinden ohne Effekt':'Buchstaben · '+D110.ABGAENGE[v].label+' am Ende der Ebene · «Vorschau» spielt die Bewegung');
  props();if(!$('effects').hidden)controls52()
 })
}
function datei110(w){
 const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])),G=D110.GRENZEN;
 if(w.art!=='text'&&w.art!=='svg')return '';
 const liste=schriften110?.liste?.schriften||[],eigen='datei:'+w.schrift;
 return (w.art==='text'?'<label>Text<textarea id=dText110 rows=2 maxlength='+G.zeichen+' title="Bis '+G.zeichen+' Zeichen in '+G.zeilen+' Zeilen">'+esc(w.text)+'</textarea></label>'+
  '<label>Schrift<select id=dSchrift110>'+(liste.some(x=>x.id===eigen)?'':'<option value="'+eigen+'" selected>'+esc(w.quelle)+'</option>')+liste.map(x=>'<option value="'+esc(x.id)+'"'+(x.id===eigen?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'<option value="laden">Schrift laden (.ttf) …</option></select></label>':'')+
 '<div class=pair><label title="Dicke des Körpers · 0 = flach">Tiefe (0–'+G.tiefe[1]+')<input type=number id=dTiefe110 min=0 max='+G.tiefe[1]+' step=.05 value="'+w.tiefe+'"></label><label title="Abgeschrägte Kante, fängt das Licht">Fase (0–0,2)<input type=number id=dFase110 min=0 max='+G.fase[1]+' step=.005 value="'+w.fase+'"></label></div>'+(w.art==='text'?buchst110(w,'Buchstaben-Animation'):'')
}
/** Zeigt unter «Objekt hinzufügen», was an der gewählten 3D-Ebene noch lädt, fehlt oder auffällt. */
function status110(){
 const n=$('dStatus110'),o=selected();if(!n)return;
 const z=o?.d&&mod110&&dreiGut110(o.d)?mod110.zustand(o.d):null;
 n.textContent=!z?'':[z.laedt?(z.laedt===1?'1 Datei wird geladen …':z.laedt+' Dateien werden geladen …'):'',...z.fehler,...z.hinweise].filter(Boolean).join(' · ');
 n.hidden=!n.textContent
}
/** Schickt eine Datei an den Studio-Server (StudioDaten/Modelle oder Schriften). */
async function sende110(file){
 const r=await fetch('/modell110/import',{method:'POST',headers:{'x-name':encodeURIComponent(file.name)},body:file});
 let j=null;try{j=await r.json()}catch{}
 if(!r.ok||!j?.datei)throw Error(j?.error||'Die Datei konnte nicht übernommen werden. Studio-Server neu starten (Etappe 11.2).');
 return j
}
/** Öffnet die Dateiwahl und liefert die übernommene Datei oder null. */
function waehle110Datei(endungen){
 return new Promise(ok=>{const f=$('dDatei110');if(!f)return ok(null);f.accept=endungen;f.value='';
  f.onchange=async()=>{const file=f.files[0];if(!file)return ok(null);try{note('«'+file.name+'» wird übernommen …');ok(await sende110(file))}catch(e){note(e.message);ok(null)}};
  f.oncancel=()=>ok(null);f.click()})
}
/** Fügt der 3D-Ebene ein Objekt aus Datei oder Text hinzu. */
async function dazu110(o,art){
 let werte;
 try{
  if(art==='text'){
   const l=await schriften110Holen();let s=null;
   if(l.vorgabe){const r=await fetch('/modell110/schrift',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:l.vorgabe})});s=r.ok?await r.json():null}
   if(!s){note('Keine TrueType-Schrift gefunden. Bitte eine .ttf-Datei wählen.');s=await waehle110Datei('.ttf');if(!s)return;if(s.art!=='schrift'){note('Bitte eine TrueType-Schrift (.ttf) wählen.');return}schriften110Holen(true)}
   werte={datei:s.datei,quelle:s.quelle}
  }else{
   const r=await waehle110Datei(art==='modell'?'.glb,.gltf':'.svg');if(!r)return;
   if(r.art!==art){note(art==='modell'?'Bitte eine GLB- oder GLTF-Datei wählen.':'Bitte eine SVG-Datei wählen.');return}
   werte={datei:r.datei,quelle:r.quelle}
  }
 }catch{note('Der Studio-Server ist nicht erreichbar.');return}
 if(!S.items.includes(o)||!o.d)return;
 let id;if(tu110(o,d=>{const r=D110.hinzuDatei(d,art,werte);id=r.id;return r.d},false)){wahl110.set(o.id,id);refresh110();note(art==='text'?'3D-Text · Text, Schrift, Tiefe und Fase rechts':art==='modell'?'Modell «'+werte.quelle+'» hinzugefügt':'Logo «'+werte.quelle+'» hinzugefügt')}
}
/** Etappe 11.1 · Material des gewählten Objekts: Vorgabe und Regler. */
function material110(w){
 const m=D110.material(w),B=D110.MATERIAL_BEREICH,z=(k,titel,schritt,tipp)=>'<label title="'+tipp+'">'+titel+'<input type=number data-m='+k+' min='+B[k][0]+' max='+B[k][1]+' step='+schritt+' value="'+m[k]+'"></label>';
 if(w.art==='faenger')return '<div class=cat>Schattenfänger</div><div class=pair>'+z('deckkraft','Deckkraft des Schattens (0–1)',.05,'Wie dunkel der Schatten auf dem Fänger ist')+'</div><small id=dFaenger110>Der Schattenfänger ist selbst unsichtbar und zeigt nur den Schatten, auch über 2D-Ebenen hinter der 3D-Ebene. In der Arbeitsansicht ist sein Rand zu sehen.</small>';
 return '<div class=cat>Material</div><label>Vorgabe<select id=dVorgabe110>'+(w.art==='modell'||w.art==='svg'?'<option value=datei'+(m.aus?' selected':'')+'>Wie in der Datei</option>':'')+'<option value=""'+(m.aus||m.vorgabe?'':' selected')+'>Eigene Werte</option>'+Object.entries(D110.VORGABEN).map(([k,v])=>'<option value='+k+(m.vorgabe===k?' selected':'')+'>'+v.label+'</option>').join('')+'</select></label>'+
 (w.art==='modell'&&m.aus?'<small id=dEigen110>Das Modell zeigt sein eigenes Material. Eine Vorgabe oder eine Farbe ersetzt es für das ganze Modell.</small>':w.art==='svg'&&m.aus?'<small id=dEigen110>Das Logo behält seine Farben. Die Werte unten wirken auf alle Flächen.</small>':'')+
 (w.art==='modell'&&m.aus?'':'<div class=pair>'+z('metall','Metall (0–1)',.05,'0 = Kunststoff, 1 = Metall')+z('rauheit','Rauheit (0–1)',.05,'0 = spiegelglatt, 1 = matt')+'</div>'+
 '<div class=pair>'+z('durchlass','Durchlässigkeit (0–1)',.05,'1 = klares Glas')+z('brechung','Brechung',.01,'Glas 1,5 · Wasser 1,33 · Diamant 2,4')+'</div>'+
 '<div class=pair>'+z('leuchten','Leuchten (0–10)',.1,'Eigenes Leuchten, unabhängig vom Licht')+'<label>Leuchtfarbe<input type=color data-m=leuchtfarbe value="'+m.leuchtfarbe+'"></label></div>'+
 '<div class=pair>'+z('deckkraft','Deckkraft (0–1)',.05,'Unter 1 scheint alles dahinter durch, auch 2D-Ebenen')+'</div>')+
 (m.durchlass>0?'<small id=dGlas110>Glas bricht, was in der 3D-Ebene dahinter liegt. 2D-Ebenen hinter der 3D-Ebene zeigt es nicht. Dafür die Deckkraft senken.</small>':'')+
 (m.metall>.5&&!D110.spiegelung(selected().d)?'<small id=dOhneSpiegel110>Metall wirkt erst mit Spiegelung. Unten bei «Licht» die Spiegelung auf 1 stellen.</small>':'')
}
function binde110(o,p){
 const u=()=>u110(o),auge=()=>auge110(o),jetzt=()=>{const r=wahlObj110(o);return r&&auge().objekte.find(x=>x.id===r.id)},w=jetzt(),ln=wahlLicht110(o),zO=w&&{typ:'objekt',id:w.id},zL={typ:'licht',nr:ln},zK={typ:'kamera'},zahl=n=>n.value!==''&&Number.isFinite(+n.value)?+n.value:null;
 const sichtKnopf=$('dSicht110');sichtKnopf.classList.toggle('activeBtn',sicht110);sichtKnopf.textContent=sicht110?'Arbeitsansicht schliessen':'Arbeitsansicht';
 sichtKnopf.onclick=()=>sicht110?sicht110Aus():sicht110An();
 $('dModus110').querySelectorAll('button').forEach(b=>{b.classList.toggle('activeBtn',b.dataset.m===modus110);b.onclick=()=>{modus110=b.dataset.m;refresh110()}});
 $('dNeu110').onchange=e=>{const art=e.target.value;if(!art)return;let id,an=false;
  // Ein Schattenfänger zeigt ohne Schatten nichts: Wirft noch kein Licht Schatten, schaltet das erste geeignete Licht ihn im selben Schritt ein.
  if(tu110(o,d=>{const r=D110.hinzu(d,art);id=r.id;const nr=art==='faenger'&&!r.d.lichter.some(x=>x.schatten)?r.d.lichter.findIndex(x=>D110.LICHTARTEN[x.art].felder.includes('schatten')):-1;if(nr<0)return r.d;an=true;return D110.setzeLicht(r.d,nr,'schatten',true)},false)){wahl110.set(o.id,id);refresh110();if(art==='faenger')note(an?'Schattenfänger · Ein Licht wirft jetzt Schatten. Der Fänger liegt unter den Objekten und zeigt nur den Schatten':o.d.lichter.some(x=>x.schatten)?'Schattenfänger · Er liegt unter den Objekten und zeigt nur den Schatten':'Schattenfänger · Es fehlt ein Licht, das Schatten wirft. Unten bei «Licht» ein Licht hinzufügen')}else e.target.value=''};
 $('dListe110').querySelectorAll('button').forEach(b=>b.onclick=()=>{wahl110.set(o.id,+b.dataset.o);lichtGriff110.delete(o.id);refresh110()});
 $('dDazu110').querySelectorAll('button').forEach(b=>b.onclick=()=>dazu110(o,b.dataset.a));status110();
 // Zahlenfelder mit drei Werten: jede bestätigte Eingabe ist ein Schritt
 p.querySelectorAll('input[data-d]').forEach(n=>n.onchange=()=>{
  const feld=n.dataset.d,i=+n.dataset.n,v=zahl(n),lf=feld.startsWith('l_')?feld.slice(2):'',alt=feld==='k_lage'?auge().kamera.lage:feld==='k_ziel'?auge().kamera.ziel:lf?D110.licht(auge().lichter[ln])[lf]:jetzt()[feld];
  const neu=alt.slice();neu[i]=v;
  const ok=v!=null&&tu110(o,d=>feld==='k_lage'?D110.setzeBei(d,zK,u(),'lage',neu):feld==='k_ziel'?D110.setzeBei(d,zK,u(),'ziel',neu):lf?D110.setzeBei(d,zL,u(),lf,neu):D110.setzeBei(d,zO,u(),feld,neu),false);
  if(!ok){if(v==null)note('Bitte eine Zahl eingeben.');n.value=alt[i]}
 });
 const eins=(id,fn,alt,danach)=>{const n=$(id);if(n)n.onchange=()=>{const haken=n.type==='checkbox',v=n.type==='number'?zahl(n):haken?n.checked:n.value;if(v==null||!tu110(o,d=>fn(d,v),false)){if(v==null)note('Bitte eine Zahl eingeben.');if(haken)n.checked=alt();else n.value=alt();return}danach?.()}};
 if(w){
  eins('dName110',(d,v)=>D110.setze(d,w.id,'name',v),()=>jetzt().name);$('dName110').addEventListener('change',()=>props());
  eins('dArt110',(d,v)=>D110.setze(d,w.id,'art',v),()=>jetzt().art);$('dArt110')?.addEventListener('change',()=>props());
  eins('dTiefe110',(d,v)=>D110.setze(d,w.id,'tiefe',v),()=>jetzt().tiefe);eins('dFase110',(d,v)=>D110.setze(d,w.id,'fase',v),()=>jetzt().fase);
  bindeBuchst110(p,o);
  const tx=$('dText110');
  if(tx){let offenT=false;
   // Beim Tippen zeichnet die Bühne mit; ein Schritt für Strg+Z je Bearbeitung. Leerer Text gilt erst beim Verlassen als Fehler.
   tx.oninput=()=>{let neu;try{neu=D110.setze(o.d,w.id,'text',tx.value)}catch{return}if(JSON.stringify(neu)===JSON.stringify(o.d))return;if(!offenT)remember();offenT=true;o.d=neu;draw(false,clock);sichtNeu110(o)};
   tx.onchange=()=>{offenT=false;try{D110.setze(o.d,w.id,'text',tx.value)}catch(e){note(e.message);tx.value=jetzt().text}status110()};
   const sw=$('dSchrift110');
   if(!schriften110?.liste)schriften110Holen().then(()=>{if(selected()===o&&wahlObj110(o)?.id===w.id&&!$('props').contains(document.activeElement))props()});
   sw.onchange=async()=>{let s=null;
    try{if(sw.value==='laden'){s=await waehle110Datei('.ttf');if(s&&s.art!=='schrift'){note('Bitte eine TrueType-Schrift (.ttf) wählen.');s=null}if(s)await schriften110Holen(true)}
     else{const r=await fetch('/modell110/schrift',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:sw.value})});const j=await r.json().catch(()=>null);if(r.ok&&j?.datei)s=j;else note(j?.error||'Die Schrift konnte nicht übernommen werden.')}
    }catch{note('Der Studio-Server ist nicht erreichbar.')}
    if(s&&S.items.includes(o))tu110(o,d=>D110.setze(d,w.id,'schrift',{datei:s.datei,quelle:s.quelle}),false);
    if(selected()===o)props()}
  }
  let offen=false;const f=$('dFarbe110');
  f.oninput=()=>{try{const neu=D110.setzeBei(o.d,zO,u(),'farbe',f.value);if(!offen)remember();offen=true;o.d=neu;draw(false,clock);sichtNeu110(o)}catch(e){note(e.message)}};
  f.onchange=()=>{offen=false;props()};
  eins('dSchatten110',(d,v)=>D110.setze(d,w.id,'schatten',v),()=>jetzt().schatten||'beide');
  if($('dVorgabe110'))$('dVorgabe110').onchange=e=>{const v=e.target.value;if(v)tu110(o,d=>v==='datei'?D110.wieDatei(d,w.id):D110.vorgabe(d,w.id,v),false);props()};
  p.querySelectorAll('input[data-m]').forEach(n=>{
   const k=n.dataset.m;
   if(n.type==='color'){let offen=false;
    n.oninput=()=>{try{const neu=D110.setzeBei(o.d,zO,u(),k,n.value);if(!offen)remember();offen=true;o.d=neu;draw(false,clock);sichtNeu110(o)}catch(e){note(e.message)}};
    n.onchange=()=>{offen=false;layers();kf110(o)};return}
   n.onchange=()=>{const v=zahl(n);if(v==null||!tu110(o,d=>D110.setzeBei(d,zO,u(),k,v),false)){if(v==null)note('Bitte eine Zahl eingeben.');n.value=D110.material(jetzt())[k];return}
    const mj=D110.material(jetzt());if($('dVorgabe110'))$('dVorgabe110').value=mj.aus?'datei':mj.vorgabe;if(k==='durchlass'||k==='metall')props()}
  });
  $('dDoppel110').onclick=()=>{let id;if(tu110(o,d=>{const r=D110.doppeln(d,w.id);id=r.id;return r.d},false)){wahl110.set(o.id,id);refresh110()}};
  $('dWeg110').onclick=weg110
 }
 eins('dBrenn110',(d,v)=>D110.setzeBei(d,zK,u(),'brennweite',v),()=>auge().kamera.brennweite);
 const lj=()=>D110.licht(auge().lichter[ln]);
 eins('dLicht110',(d,v)=>D110.setzeBei(d,zL,u(),'staerke',v),()=>lj().staerke);
 eins('dLichtFarbe110',(d,v)=>D110.setzeBei(d,zL,u(),'farbe',v),()=>lj().farbe,props);
 eins('dWinkel110',(d,v)=>D110.setzeBei(d,zL,u(),'winkel',v),()=>lj().winkel);eins('dRand110',(d,v)=>D110.setzeBei(d,zL,u(),'rand',v),()=>lj().rand);
 eins('dReich110',(d,v)=>D110.setzeBei(d,zL,u(),'reichweite',v),()=>lj().reichweite);
 eins('dLichtSchatten110',(d,v)=>D110.setzeLicht(d,ln,'schatten',v),()=>lj().schatten,props);
 eins('dWeich110',(d,v)=>D110.setzeSchatten(d,'weich',v),()=>D110.schatten(o.d).weich);eins('dSchStaerke110',(d,v)=>D110.setzeSchatten(d,'staerke',v),()=>D110.schatten(o.d).staerke);
 $('dLichtNeu110').onchange=e=>{const art=e.target.value;if(!art)return;let nr;if(tu110(o,d=>{const r=D110.hinzuLicht(d,art);nr=r.nr;return r.d},false)){licht110.set(o.id,nr);if(art!=='grund')lichtGriff110.set(o.id,{teil:'lage',wahl:wahlObj110(o)?.id??null});refresh110();note(D110.LICHTARTEN[art].label+' hinzugefügt'+(art==='grund'?'':' · In der Arbeitsansicht an seiner Marke verschieben'))}else e.target.value=''};
 $('dLichter110').querySelectorAll('button').forEach(b=>b.onclick=()=>{const nr=+b.dataset.l;licht110.set(o.id,nr);if(o.d.lichter[nr].lage)lichtGriff110.set(o.id,{teil:'lage',wahl:wahlObj110(o)?.id??null});else lichtGriff110.delete(o.id);refresh110()});
 if($('dLichtWeg110'))$('dLichtWeg110').onclick=()=>{if(tu110(o,d=>D110.entferneLicht(d,ln),false)){lichtGriff110.delete(o.id);refresh110()}};
 eins('dGrund110',(d,v)=>D110.setzeUmgebung(d,v),()=>o.d.umgebung.staerke,props);
 $('dStimmung110').onchange=e=>{if(e.target.value)tu110(o,d=>D110.setzeStimmung(d,e.target.value),false);props()};
 eins('dSpiegel110',(d,v)=>D110.setzeSpiegelung(d,v),()=>D110.spiegelung(o.d),props);
 kf110(o);clip110(o);
 $('dKamSicht110').disabled=!sicht110;
 $('dKamSicht110').onclick=()=>{const k=mod110?.kameraAusSicht();if(k&&tu110(o,d=>D110.setzeBei(D110.setzeBei(d,zK,u(),'lage',k.lage),zK,u(),'ziel',k.ziel)))note('Filmkamera auf den Blick der Arbeitsansicht gesetzt')}
}
/** Etappe 11.4 · Füllt die Keyframe-Blöcke des Bedienfelds (Objekt, Kamera, Licht) und bindet ihre Knöpfe. */
function kf110(o){
 if(selected()!==o||!o?.d)return;
 const u=u110(o),D=end53(o)-start53(o),sek=n=>zeitVon110(o,n).toFixed(2).replace('.',',')+' s';
 document.querySelectorAll('#props .kf110').forEach(box=>{
  const typ=box.dataset.z,w=wahlObj110(o),z=typ==='kamera'?{typ}:typ==='licht'?{typ,nr:wahlLicht110(o)}:{typ,id:w?.id};
  if((typ==='objekt'&&!w)||(typ==='licht'&&z.nr<0)){box.innerHTML='';return}
  if(box.contains(document.activeElement))return;
  const K=D110.keys(o.d,z),hier=D110.keyBei(o.d,z,u);
  box.innerHTML='<div class=cat>'+(typ==='kamera'?'Kamerafahrt':typ==='licht'?'Animation des Lichts':'Animation des Objekts')+(K.length?' · '+K.length+(K.length===1?' Keyframe':' Keyframes'):'')+'</div>'+
   '<div class=pair><button data-k=setz'+(hier?' disabled':'')+' title="Hält alle Werte an der Zeitmarke fest">◆ Keyframe setzen</button><button data-k=weg'+(hier?'':' disabled')+'>Keyframe löschen</button></div>'+
   (K.length?'<div class=kfListe110 role=group aria-label="Keyframes">'+K.map(k=>'<button class="tiny'+(k===hier?' activeBtn':'')+'" data-u='+k.u+' title="Zur Zeitmarke springen">'+sek(k.u)+'</button>').join('')+'</div>'+
    (hier?'<div class=pair><label title="Wie sich die Werte bis zum nächsten Keyframe ändern">Kurve bis zum nächsten<select data-k=kurve>'+Object.entries(D110.KURVEN).map(([a,t])=>'<option value='+a+(hier.e===a?' selected':'')+'>'+t+'</option>').join('')+'</select></label><label title="Verschiebt diesen Keyframe">Zeit (s)<input type=number data-k=zeit min='+fmt53(start53(o))+' max='+fmt53(end53(o))+' step=.05 value="'+fmt53(zeitVon110(o,hier.u))+'"></label></div>':'')+
    (typ==='kamera'?'<label title="Bogen: Die Kamera fährt ohne Knick durch die Punkte">Bahn der Kamera<select data-k=bahn><option value=bogen'+(D110.bahn(o.d)==='bogen'?' selected':'')+'>Bogen</option><option value=gerade'+(D110.bahn(o.d)==='gerade'?' selected':'')+'>Gerade</option></select></label>':'')+
    '<div class=pair><button data-k=alle title="Bleibt stehen, wie es an der Zeitmarke aussieht">Alle Keyframes löschen</button></div><small>Mit Keyframes wird jede Änderung an der Zeitmarke zu einem Keyframe.</small>'
   :'<small>'+(typ==='kamera'?'Für eine Kamerafahrt: Zeitmarke setzen, «Keyframe setzen», Zeitmarke verschieben, Standort oder Blickziel ändern.':'Zeitmarke setzen, «Keyframe setzen», Zeitmarke verschieben, Werte ändern.')+'</small>');
  const q=k=>box.querySelector('[data-k='+k+']');
  q('setz').onclick=()=>{if(tu110(o,d=>D110.keySetzen(d,z,u)))note('Keyframe bei '+sek(u)+' · Zeitmarke verschieben und Werte ändern')};
  q('weg').onclick=()=>tu110(o,d=>D110.keyEntfernen(d,z,u));
  box.querySelectorAll('[data-u]').forEach(b=>b.onclick=()=>to53(zeitVon110(o,+b.dataset.u)));
  if(q('kurve'))q('kurve').onchange=e=>tu110(o,d=>D110.keyKurve(d,z,u,e.target.value));
  if(q('zeit'))q('zeit').onchange=e=>{const t=+e.target.value;if(e.target.value===''||!Number.isFinite(t)||D<=0||!tu110(o,d=>D110.keyZeit(d,z,u,clamp((t-start53(o))/D,0,1)),false)){e.target.value=fmt53(zeitVon110(o,u));return}to53(clamp(t,start53(o),end53(o)))};
  if(q('bahn'))q('bahn').onchange=e=>tu110(o,d=>D110.setzeBahn(d,e.target.value));
  if(q('alle'))q('alle').onclick=()=>tu110(o,d=>D110.keysLoeschen(d,z,u))
 })
}
/** Etappe 11.4 · Animation eines Modells: Auswahl, Tempo, Wiederholen. Erscheint, sobald das Modell geladen ist. */
function clip110(o){
 const box=$('dClipBox110'),w=wahlObj110(o);if(!box||selected()!==o||!w||w.art!=='modell'||!mod110||box.contains(document.activeElement))return;
 const C=mod110.clips(w),esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 if(!C.length){box.innerHTML=mod110.zustand(o.d).laedt?'':'<small id=dOhneClip110>Dieses Modell enthält keine Animation.</small>';return}
 box.innerHTML='<div class=cat>Animation des Modells</div><label>Animation<select id=dClip110><option value="">Keine</option>'+C.map((c,i)=>'<option value='+i+(w.clip===i?' selected':'')+'>'+esc(c.name)+' · '+String(c.dauer).replace('.',',')+' s</option>').join('')+'</select></label>'+
  '<div class=pair><label title="1 = wie im Modell gespeichert">Tempo (0,1–5)<input type=number id=dTempo110 min=.1 max=5 step=.1 value="'+(w.tempo??1)+'"></label><label class=row style="align-self:end"><input type=checkbox id=dSchleife110'+(w.schleife===false?'':' checked')+' style="width:auto">Wiederholen</label></div><small>Die Animation beginnt mit der Ebene. Mit «Vorschau» oder der Zeitmarke ansehen.</small>';
 $('dClip110').onchange=e=>{const v=e.target.value;if(!tu110(o,d=>D110.setze(d,w.id,'clip',v===''?null:+v),false))e.target.value=w.clip??''};
 $('dTempo110').onchange=e=>{const v=+e.target.value;if(e.target.value===''||!tu110(o,d=>D110.setze(d,w.id,'tempo',v),false))e.target.value=wahlObj110(o).tempo??1};
 $('dSchleife110').onchange=e=>{tu110(o,d=>D110.setze(d,w.id,'schleife',e.target.checked),false)}
}
/** Etappe 11.4 · Die Zeitmarke hat sich bewegt: Felder der 3D-Ebene zeigen die Werte dieses Augenblicks. */
function sync110(){
 const o=selected();if(!o?.d||raf||$('props').hidden||!dreiGut110(o.d))return;
 // Hat sich die Zeitmarke bewegt, gelten andere Werte: Die Felder werden neu aufgebaut, auch wenn eines den Fokus hat.
 const fokus=$('props').contains(document.activeElement)?document.activeElement:null;
 if(D110.animiert(o.d)&&(panelU110!==o.id+'|'+u110(o)||!fokus)){
  // Eine noch nicht bestätigte Eingabe gehört zur alten Zeitmarke. Sie darf beim Neuaufbau nicht an der neuen landen.
  if(fokus)fokus.onchange=fokus.oninput=null;
  props()
 }else kf110(o);
 if(sicht110)sichtNeu110(o)
}
/** Löscht das gewählte Objekt der gewählten 3D-Ebene. */
function weg110(){
 const o=selected(),w=o?.d&&wahlObj110(o);if(!w)return;
 if(tu110(o,d=>D110.entfernen(d,w.id),false)){wahl110.delete(o.id);refresh110()}
}
function waehle110(nr){const e=selected();if(!e?.d||nr==null)return;wahl110.set(e.id,nr);lichtGriff110.delete(e.id);props();sichtNeu110(e)}
/** Etappe 11.3 · Eine Lichtmarke wurde in der Arbeitsansicht angeklickt oder gezogen. */
function waehleLicht110(nr,teil){const e=selected();if(!e?.d)return;licht110.set(e.id,nr);lichtGriff110.set(e.id,{teil,wahl:wahlObj110(e)?.id??null});props();sichtNeu110(e)}
function aendereLicht110(nr,teil,ort){
 const e=selected();if(!e?.d)return;
 if(!tu110(e,d=>D110.setzeBei(d,{typ:'licht',nr},u110(e),teil,ort),false))sichtNeu110(e);
 props()
}
function aendere110(nr,werte){
 const e=selected();if(!e?.d)return;
 const z={typ:'objekt',id:nr},u=u110(e);
 if(!tu110(e,d=>D110.setzeBei(D110.setzeBei(D110.setzeBei(d,z,u,'lage',werte.lage),z,u,'drehung',werte.drehung),z,u,'groesse',werte.groesse),false))sichtNeu110(e);
 props()
}
const sichtOpt110=o=>({wahl:wahlObj110(o)?.id??null,modus:modus110,waehle:waehle110,aendere:aendere110,licht:griffLicht110(o),waehleLicht:waehleLicht110,aendereLicht:aendereLicht110,zeit:sek110(o),wege:wege110(o),ruhe:clock==null,laenge:end53(o)-start53(o)});
/** Arbeitsansicht über der Bühne: frei drehbare Arbeitskamera, Griffe am gewählten Objekt. */
async function sicht110An(){
 const o=selected();if(!o?.d)return;
 try{await lade110(true)}catch(e){note('Arbeitsansicht nicht verfügbar · '+e.message);return}
 if(selected()!==o||!dreiGut110(o.d))return;
 pause52();sicht110=true;$('sicht110').hidden=false;
 mod110.sichtAn($('sicht110'),o.id,auge110(o),sichtOpt110(o));
 props();note('Arbeitsansicht · Ziehen dreht, Rad zoomt, rechte Maustaste verschiebt · Objekt oder Lichtmarke anklicken und am Griff ziehen · Esc schliesst')
}
function sicht110Aus(){
 if(!sicht110)return;sicht110=false;$('sicht110').hidden=true;mod110?.sichtAus();
 if(selected()?.d&&!$('props').hidden)props()
}
/** Nach jedem Neuaufbau der Oberfläche: Arbeitsansicht an die Auswahl anpassen, alte Welten freigeben. */
function pflege110(){
 const o=selected();
 if(sicht110&&(!o?.d||o.hidden||!dreiGut110(o.d)||mod110?.aktiv()!==o.id)){
  if(o?.d&&!o.hidden&&dreiGut110(o.d)&&mod110){mod110.sichtAn($('sicht110'),o.id,auge110(o),sichtOpt110(o))}
  else sicht110Aus()
 }else if(sicht110)sichtNeu110(o);
 mod110?.behalte(S.items.filter(x=>x.d).map(x=>x.id))
}
stand110Holen();
