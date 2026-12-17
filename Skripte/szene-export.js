// Kodini Animation Studio · Szeneneditor · MP4-Export der Szene
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
const modal54=$('movie54'),msg54=$('msg54'),go54=$('go54'),exit54=$('exit54'),fps54=$('fps54'),bar54=$('bar54'),link54=$('link54');
let running54=false,cancel54=false,file54='';
async function api54(action,body){
 const r=await fetch('/export54/'+action,{method:'POST',body});
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Studio-Server 5.4 neu starten.');
 const data=await r.json();if(!r.ok)throw Error(data.error);return data
}
function summary54(){
 const a=S.audio,i=a&&musik80();
 const ton=!a?'Ton kannst du danach im Studio hinzufügen.':a.stumm||!a.gain?'Die Musik ist stumm geschaltet, das MP4 bleibt ohne Ton.':i?.fehlt?'Die Musikdatei fehlt, das MP4 bleibt ohne Ton. Im Reiter Szene neu zuweisen.':i?.offline?'Die Musik ist nicht erreichbar, das MP4 bleibt ohne Ton.':!i?'Die Musik wird geprüft …':'Mit Musik · '+a.name+'.';
 msg54.textContent=length52()+' s · '+length52()*fps54.value+' Bilder · Gesamte Szene. '+ton+(S.bg.mode==='alpha'?' Transparente Flächen werden schwarz.':'')
}
fps54.onchange=summary54;
$('mp54').onclick=()=>{
 pause52();file54='';link54.hidden=true;go54.textContent='Export starten';bar54.value=0;summary54();modal54.showModal()
};
exit54.onclick=()=>{
 if(!running54)return modal54.close();
 cancel54=true;msg54.textContent='Export wird abgebrochen …'
};
modal54.oncancel=e=>{e.preventDefault();exit54.click()};
go54.onclick=async()=>{
 if(file54){modal54.close();if(parent!==window)$('return').click();else link54.click();return}
 let token;
 const fps=+fps54.value,d=length52(),count=d*fps;
 running54=true;cancel54=false;fps54.disabled=go54.disabled=true;exit54.textContent='Abbrechen';
 bar54.max=count;bar54.value=0;msg54.textContent='Export wird vorbereitet …';
 try{
 await document.fonts.ready;
 await bereit110();
 const i80=S.audio&&musik80(),ton=i80?.spitzen?T80.exportAngaben(S.audio,d):null;
 if(S.audio&&!i80)throw Error('Die Musik wird noch geprüft. Bitte gleich noch einmal starten.');
 token=(await api54('start/'+fps+'/'+d,ton?JSON.stringify(ton):undefined)).token;
 for(let i=0;i<count;i++){
 if(cancel54)throw Error('Export abgebrochen.');
 draw(true,i/fps);
 if(S.bg.mode==='alpha'){ctx.save();ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#000';ctx.fillRect(0,0,1920,1080);ctx.restore()}
 await api54('frame/'+token+'/'+i,ctx.getImageData(0,0,1920,1080).data);
 bar54.value=i+1;msg54.textContent='Bild '+(i+1)+' von '+count+' · '+Math.floor(100*(i+1)/count)+' %'
 }
 if(cancel54)throw Error('Export abgebrochen.');
 exit54.disabled=true;msg54.textContent='MP4 wird gespeichert …';
 file54=(await api54('finish/'+token)).file;token=null;
 link54.href='/videos/'+encodeURIComponent(file54);link54.download=file54;link54.hidden=false;
 msg54.textContent='Gespeichert in Videos · '+file54;
 go54.textContent=parent!==window?'Im Studio öffnen':'Herunterladen';
 if(parent!==window)parent.postMessage({scene54:file54},location.origin)
 }catch(e){
 if(token)await api54('stop/'+token).catch(()=>{});
 msg54.textContent=e.message
 }finally{
 running54=false;exit54.disabled=fps54.disabled=go54.disabled=false;exit54.textContent='Schliessen';time52(clock)
 }
};
