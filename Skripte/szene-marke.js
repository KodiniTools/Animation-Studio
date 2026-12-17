// Kodini Animation Studio · Szeneneditor · Marke aus Website und Markenprofil (Etappen 10.0, 10.1)
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
// ───── Etappe 10.0 · Marke aus Website: der Server ruft ab und legt ab (web100.cjs), Regeln in marke100.js ─────
const M100=self.Marke100,dlg100=$('marke100');let marke100=null,lauf100=null,ablage100=[],ki100=null;
const sag100=(t,schlecht)=>{const m=$('markeMeld100');m.textContent=t||'';m.classList.toggle('bad100',!!schlecht)};
async function ruf100(pfad,method='GET',body,signal){
 let r;try{r=await fetch('/web100/'+pfad,{method,signal,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined})}
 catch(e){throw Error(e.name==='AbortError'?'Abgebrochen.':'Der Studio-Server antwortet nicht. Bitte das Studio über Start.cmd neu starten.')}
 let d=null;try{d=await r.json()}catch{}
 if(!r.ok)throw Error(d?.error||'Der Abruf ist fehlgeschlagen ('+r.status+').');return d
}
const datei100=(m,name)=>'/web100/datei/'+m.domain+'/'+name+'?t='+m.abruf;
function zeig100(){
 const m=marke100,zu=!!lauf100;
 for(const id of ['markeHolen100','markeNeu100','markeWeg100','markeNehmen100','markeDomain100','markeAblage100'])$(id).disabled=zu;
 $('markeStopp100').hidden=!zu;$('markeNeu100').hidden=!m||zu;$('markeZu100').disabled=false;
 $('markeAblageZeile100').hidden=!ablage100.length;
 const wahl=$('markeAblage100');wahl.replaceChildren(new Option('Bereits abgerufen … ('+ablage100.length+')',''),...ablage100.map(a=>new Option(a.name+' · '+a.domain+' · '+new Date(a.abruf).toLocaleDateString('de-CH'),a.domain)));
 wahl.value=m&&ablage100.some(a=>a.domain===m.domain)?m.domain:'';$('markeWeg100').hidden=!wahl.value;
 $('markeDa100').hidden=!m;if(!m)return;
 $('markeName100').textContent=m.name;$('markeText100').textContent=[m.domain,m.beschreibung].filter(Boolean).join(' · ');
 const logo=$('markeLogo100');logo.hidden=!m.logo;if(m.logo)logo.src=datei100(m,m.logo.datei);
 $('markeQuelle100').textContent=m.logo?'Logo: '+m.logo.quelle+(m.logo.breite?' · '+m.logo.breite+' × '+m.logo.hoehe:''):'Kein Logo gefunden';
 $('markeFarben100').replaceChildren(...m.farben.map(f=>{const b=document.createElement('button'),i=document.createElement('i');i.style.background=f.hex;b.append(i,f.hex);b.title=(f.rolle==='akzent'?'Markenfarbe':'Neutrale Farbe')+' · anklicken kopiert '+f.hex;b.onclick=()=>{navigator.clipboard?.writeText(f.hex).catch(()=>{});sag100(f.hex+' kopiert.')};return b}));
 if(!m.farben.length)$('markeFarben100').textContent='Keine Farben gefunden.';
 $('markeSchriften100').textContent=m.schriften.length?m.schriften.join(', '):'Keine eigenen Schriften gefunden';
 const dateien=[...(m.logo?[{...m.logo,alt:'Logo',logo:true}]:[]),...m.bilder];
 $('markeBildTitel100').textContent='Logo und Bilder · '+dateien.length+' gefunden, angekreuzte werden übernommen';
 $('markeBilder100').replaceChildren(...dateien.map(d=>{
  const l=document.createElement('label'),img=new Image(),z=document.createElement('span'),c=document.createElement('input'),t=document.createElement('b');
  img.src=datei100(m,d.datei);img.alt=d.alt||d.datei;img.loading='lazy';c.type='checkbox';c.checked=true;c.value=d.datei;
  t.textContent=(d.logo?'Logo':d.alt||d.datei)+(d.breite?' · '+d.breite+' × '+d.hoehe:' · SVG');t.title=t.textContent;z.append(c,t);l.append(img,z);return l}));
 $('markeHinweise100').replaceChildren(...m.hinweise.map(h=>Object.assign(document.createElement('li'),{textContent:h})));
 const fl=$('markeFotoLink100');fl.hidden=!m.foto;$('markeOhneFoto100').hidden=!!m.foto;if(m.foto){fl.href=datei100(m,m.foto.datei);$('markeFoto100').src=fl.href}
 const p=m.profil,bereit=!!ki100?.bereit;
 $('markeProfil100').disabled=zu||!bereit;$('markeProfil100').textContent=p?'Markenprofil neu erstellen':'Markenprofil erstellen';
 $('markeMitFoto100').disabled=zu||!m.foto;if(!m.foto)$('markeMitFoto100').checked=false;
 if(!zu)$('markeKi100').style.color=bereit||ki100==null?'':'#ff897d';
 if(!zu)$('markeKi100').textContent=ki100==null?'':bereit?'Eine Anfrage an Claude ('+ki100.modell+'). Gesendet werden Name, Texte, Farben und Schriften der Website'+($('markeMitFoto100').checked&&m.foto?' und das Bildschirmfoto.':'.'):ki100.text;
 $('markeProfilBox100').hidden=!p;
 if(p){
  $('markeProfilText100').textContent=p.kernaussage;
  $('markeProfilFarben100').replaceChildren(...[['Hintergrund',p.farben.hintergrund],['Hauptfarbe',p.farben.haupt],['Akzent',p.farben.akzent],['Text',p.farben.text]].map(([n,h])=>{const e=document.createElement('span'),i=document.createElement('i');i.style.background=h;e.append(i,n+' '+h);return e}));
  const zeilen=[['Stil',p.stil],['Stimmung',p.stimmung.join(', ')],['Zielgruppe',p.zielgruppe],['Tonfall',p.tonfall],['Schrift',p.schrift],['Bildsprache',p.bildsprache],['Textvorschläge',p.slogans.map(x=>'„'+x+'“').join(' · ')],['Intro',({ruhig:'ruhiges',mittel:'mittleres',schnell:'schnelles'})[p.intro.tempo]+' Tempo, etwa '+p.intro.dauer+' s'+(p.intro.bewegung?' · '+p.intro.bewegung:'')],['Bildideen',p.intro.motive.join(' · ')],['Unsicher',p.vorsicht.join(' · ')]].filter(z=>z[1]);
  $('markeProfilListe100').replaceChildren(...zeilen.flatMap(([n,t])=>[Object.assign(document.createElement('dt'),{textContent:n}),Object.assign(document.createElement('dd'),{textContent:t})]));
  $('markeProfilFuss100').textContent='Erstellt'+(p.zeit?' am '+new Date(p.zeit).toLocaleString('de-CH'):'')+(p.modell?' mit '+p.modell:'')+(p.mitFoto?' · mit Bildschirmfoto':' · ohne Bildschirmfoto')+(p.tokens?.ein!=null?' · '+p.tokens.ein.toLocaleString('de-CH')+' Tokens Eingabe, '+(p.tokens.aus??0).toLocaleString('de-CH')+' Ausgabe':'')+(p.zeit&&p.zeit<m.abruf?' · stammt vom früheren Abruf der Website':'')+'. Gespeichert in der Ablage; der Auftrag „Intro für Domain“ (10.2) baut darauf auf.'
 }
 $('markeBg100').disabled=zu||!M100.hintergrund(m.farben);if($('markeBg100').disabled&&!zu)$('markeBg100').checked=false;
 $('markeSetz100').disabled=zu||!m.logo;$('markeNehmen100').disabled=zu||!dateien.length&&!M100.hintergrund(m.farben);
}
async function liste100(){try{const l=await ruf100('liste');ablage100=Array.isArray(l)?l.filter(a=>a&&typeof a.domain==='string'&&M100.HOST.test(a.domain)).slice(0,200):[]}catch{ablage100=[]}zeig100()}
async function hole100(neu,domain=$('markeDomain100').value){
 if(lauf100)return;
 const d=M100.domain(domain);
 if(!d){sag100('Bitte eine Domain angeben, zum Beispiel kodinitools.com.',true);$('markeDomain100').focus();return}
 const steuer=lauf100=new AbortController();sag100('Website '+d.host+' wird abgerufen … das dauert meist wenige Sekunden.');zeig100();
 try{
  const a=await ruf100('abruf','POST',{domain:d.host,neu:!!neu},steuer.signal),m=M100.pruefe(a);
  marke100=m;$('markeDomain100').value=m.domain;
  sag100(a.ablage?'Aus der Ablage vom '+new Date(m.abruf).toLocaleString('de-CH')+'. Mit „Neu abrufen“ wird die Website noch einmal gelesen.':'Abgerufen: '+(m.logo?'Logo, ':'kein Logo, ')+m.bilder.length+(m.bilder.length===1?' Bild, ':' Bilder, ')+m.farben.length+' Farben'+(m.foto?', Bildschirmfoto':', kein Bildschirmfoto')+'. Abgelegt in StudioDaten/Web/'+m.domain+'.')
 }catch(e){sag100(e instanceof M100.MarkeFehler?'Die Antwort des Servers ist ungültig. Es wurde nichts übernommen.':e.message,true)}
 finally{lauf100=null;zeig100();await liste100()}
}
// Etappe 10.1 · Markenprofil: eine Anfrage an Claude über den Studio-Server; ohne Schlüssel bleibt alles andere benutzbar.
async function status100(){
 try{const r=await fetch('/ki/status');if(!r.ok)throw Error();const d=await r.json();ki100=d.bereit?{bereit:true,modell:d.modell}:{bereit:false,text:'Kein API-Schlüssel eingerichtet. Das Markenprofil ist freiwillig; Logo, Bilder, Farben und Schriften gehen ohne.'}}
 catch{ki100={bereit:false,text:'Studio-Server nicht erreichbar.'}}
 zeig100()
}
async function profil100(){
 const m=marke100;if(!m||lauf100||!ki100?.bereit)return;
 const steuer=lauf100=new AbortController(),mit=$('markeMitFoto100').checked&&!!m.foto;zeig100();$('markeKi100').textContent='Claude erstellt das Markenprofil … meist 10 bis 30 Sekunden.';
 let text='',schlecht=false;
 try{
  let r;try{r=await fetch('/ki/marke',{method:'POST',signal:steuer.signal,headers:{'Content-Type':'application/json','X-Studio':'6'},body:JSON.stringify({domain:m.domain,foto:mit})})}
  catch(e){throw Error(e.name==='AbortError'?'Abgebrochen. Es wurde nichts gespeichert.':'Der Studio-Server antwortet nicht.')}
  let d=null;try{d=await r.json()}catch{}
  if(!r.ok)throw Error(d?.error||'Die Anfrage ist fehlgeschlagen ('+r.status+').');
  if(d.tokens)zaehle82(d.modell,d.tokens);
  if(!d.profil)throw Error(d.stopp==='refusal'?'Claude hat die Anfrage abgelehnt. Es wurde nichts gespeichert.':d.stopp==='max_tokens'?'Die Antwort war zu lang und wurde abgeschnitten. Bitte noch einmal versuchen.':'Claude hat kein Profil geliefert.');
  const p=M100.profilPruefe(d.profil);if(marke100===m)marke100={...m,profil:p};
  text=typeof d.text==='string'?d.text.slice(0,600):'Markenprofil erstellt.'
 }catch(e){schlecht=true;text=e instanceof M100.MarkeFehler?'Die Antwort ist ungültig. Es wurde nichts übernommen.':e.message}
 finally{lauf100=null;zeig100();$('markeKi100').textContent=text;$('markeKi100').style.color=schlecht?'#ff897d':''}
}
async function nimm100(){
 const m=marke100;if(!m||lauf100)return;
 const namen=[...$('markeBilder100').querySelectorAll('input:checked')].map(c=>c.value),farben=$('markeBg100').checked?M100.hintergrund(m.farben):null;
 if(!namen.length&&!farben){sag100('Nichts angekreuzt.',true);return}
 lauf100={abort(){}};zeig100();sag100('Wird übernommen …');
 let neu=0,da=0,fehl=0,logoIndex=-1,gemerkt=false;const merke=()=>{if(!gemerkt){remember();gemerkt=true}};
 try{
  for(const name of namen){
   const titel=m.domain+'-'+name;let i=assets.findIndex(a=>a.name===titel);
   if(i<0){
    try{const r=await fetch(datei100(m,name));if(!r.ok)throw Error();i=await asset(await quelle100(new File([await r.blob()],titel)),titel);neu++}catch{fehl++;continue}
   }else da++;
   if(m.logo&&name===m.logo.datei)logoIndex=i
  }
  if(logoIndex>=0&&$('markeSetz100').checked){merke();photo(logoIndex,960,540,Math.min(520,520*assets[logoIndex].ratio))}
  if(farben){merke();S.bg.mode='grad';S.bg.one=farben.one;S.bg.two=farben.two;bg()}
  refresh();
  const text=[neu?neu+(neu===1?' Bild':' Bilder')+' in der Medienbibliothek':'',da?da+' schon vorhanden':'',fehl?fehl+' nicht lesbar':'',logoIndex>=0&&$('markeSetz100').checked?'Logo als Ebene gesetzt':'',farben?'Hintergrund in Markenfarben':''].filter(Boolean).join(' · ');
  lauf100=null;
  if(fehl&&!neu&&!da&&!farben){zeig100();sag100('Die Bilder liessen sich nicht laden.',true);return}
  dlg100.close();note('Marke '+m.name+': '+text+'. Rückgängig mit Strg+Z.')
 }finally{lauf100=null;zeig100()}
}
$('marke100btn').onclick=()=>{if(kiLauf82||vor82)return;pause52();sag100('');if(!dlg100.open)dlg100.showModal();liste100();status100();$('markeDomain100').focus()};
$('markeZu100').onclick=()=>dlg100.close();
dlg100.onclose=()=>{if(lauf100)lauf100.abort()};
$('markeHolen100').onclick=()=>hole100(false);$('markeNeu100').onclick=()=>hole100(true);
$('markeNehmen100').onclick=()=>nimm100().catch(e=>sag100('Übernehmen fehlgeschlagen: '+e.message,true));
$('markeProfil100').onclick=()=>profil100();$('markeMitFoto100').onchange=()=>zeig100();
$('markeStopp100').onclick=()=>{if(lauf100)lauf100.abort()};
$('markeDomain100').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();hole100(false)}e.stopPropagation()};
$('markeAblage100').onchange=async e=>{const d=e.target.value;if(!d||lauf100)return;try{marke100=M100.pruefe(await ruf100('marke/'+d));$('markeDomain100').value=d;sag100('Aus der Ablage vom '+new Date(marke100.abruf).toLocaleString('de-CH')+'.')}catch(f){sag100(f.message,true)}zeig100()};
$('markeWeg100').onclick=async()=>{const d=$('markeAblage100').value;if(!d||lauf100||!confirm('Ablage von '+d+' löschen? Logo und Bilder dieser Website werden aus StudioDaten/Web entfernt. Bereits übernommene Bilder bleiben in der Szene.'))return;
 try{await ruf100('marke/'+d,'DELETE');if(marke100?.domain===d)marke100=null;sag100('Ablage von '+d+' gelöscht.')}catch(e){sag100(e.message,true)}await liste100()};

$('filmZu94').onclick=()=>{if(!lauf94)dlg94.close()};
dlg94.oncancel=e=>{if(lauf94)e.preventDefault()};
$('filmStopp94').onclick=()=>{if(lauf94){lauf94.abbruch=true;sag94('Wird abgebrochen …')}};
$('filmWahl94').onchange=async e=>{if(lauf94)return;try{await lade94(e.target.value);sag94('')}catch(x){sag94(x.message)}};
$('filmNeu94').onclick=async()=>{
 if(lauf94)return;
 try{const name=name55('Name des Films','Mein Film');if(!name)return;const id=crypto.randomUUID();await api94('film/'+id,'PUT',F94.neu(id,name));await lade94(id);sag94('Film angelegt. Jetzt Szenen hinzufügen.')}
 catch(e){sag94(e.message)}
};
$('filmName94').onclick=()=>{let name;try{name=name55('Name des Films',film94.name)}catch(e){sag94(e.message);return}if(name)tu94(f=>{f.name=name}).then(()=>lade94()).catch(e=>sag94(e.message))};
$('filmWeg94').onclick=async()=>{
 if(lauf94||!film94||!confirm('Film «'+film94.name+'» löschen? Szenen und Videos bleiben erhalten.'))return;
 try{await api94('film/'+film94.id,'DELETE');film94=null;await lade94();sag94('Film gelöscht. Szenen und Videos sind noch da.')}catch(e){sag94(e.message)}
};
$('filmPlus94').onclick=()=>{const k=katalog94.find(x=>x.id===$('filmSzene94').value);if(k)tu94(f=>{F94.hinzu(f,{szene:k.id,name:k.name.slice(0,F94.GRENZEN.name),dauer:k.duration})})};
$('filmVideoPlus94').onclick=()=>{const v=$('filmVideo94').value;if(v)tu94(async f=>{F94.hinzu(f,{video:v,name:v.replace(/\.mp4$/i,'').slice(0,F94.GRENZEN.name),dauer:await dauer94(v)})})};
$('filmFps94').onchange=()=>zeig94();
$('filmBau94').onclick=()=>baue94();
$('filmOeffnen94').onclick=()=>{const a=film94?.ausgabe;if(!a||lauf94||parent===window)return;parent.postMessage({scene54:a.datei},location.origin);dlg94.close();$('return').click()};
