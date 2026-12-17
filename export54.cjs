const {spawn}=require('node:child_process'),{randomUUID}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const auftraege=require('./auftraege134.cjs'); // Etappe 13.4 · gemeinsames Register der Renderaufträge
let active;
function cancel(j){
 if(!j)return;
 clearTimeout(j.timer);j.cancelled=true;
 if(active===j)active=null;
 j.child.stdin.destroy();j.child.kill('SIGKILL');
 j.auftrag?.abgebrochen(); // ohne Wirkung, wenn vorher schon ein Fehler gemeldet wurde
}
// Etappe 7.0 · Audio-Visualizer: optionaler Ton. Die WAV-Datei stammt aus dem
// Tonimport (schnitt.cjs, 48 kHz Stereo) und liegt in StudioDaten/Schnitt.
// Ohne Tonangaben bleibt der Export stumm wie bisher (Szeneneditor).
const tonDir=()=>path.join(process.env.KODINI_DATEN||path.join(__dirname,'StudioDaten'),'Schnitt');
// Etappe 8.0 · Musik des Szeneneditors liegt unter StudioDaten/Ton (ton80.cjs). Die Szene schickt
// quelle:'szene' und optional lautstaerke (0 bis 1,5); FFmpeg rechnet erst die Blenden, dann die Lautstärke.
const szeneDir=()=>path.join(process.env.KODINI_DATEN||path.join(__dirname,'StudioDaten'),'Ton');
function audio(p,seconds){
 const num=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
 if(p===null||typeof p!=='object'||typeof p.ton!=='string'||!/^[a-f0-9-]{36}\.wav$/.test(p.ton)||!Number.isInteger(p.startSample)||!num(p.startSample,601*48000)||!num(p.ein,5)||!num(p.aus,5)||p.ein+p.aus>seconds+.011)throw Error('Tonangaben ungültig.');
 if((p.quelle!==undefined&&p.quelle!=='szene')||(p.lautstaerke!==undefined&&!num(p.lautstaerke,1.5)))throw Error('Tonangaben ungültig.');
 const file=path.join(p.quelle==='szene'?szeneDir():tonDir(),p.ton);
 if(!fs.existsSync(file))throw Error('Tondatei fehlt. Bitte das Stück neu importieren.');
 let f='[1:a:0]atrim=start_sample='+p.startSample+':end_sample='+(p.startSample+seconds*48000)+',asetpts=N/SR/TB';
 if(p.ein)f+=',afade=t=in:d='+p.ein;
 if(p.aus)f+=',afade=t=out:st='+Math.max(0,seconds-p.aus).toFixed(6)+':d='+p.aus;
 if(p.lautstaerke!==undefined&&p.lautstaerke!==1)f+=',volume='+p.lautstaerke.toFixed(2);
 return ['-protocol_whitelist','file','-format_whitelist','wav','-i',file,'-filter_complex',f+',apad[ton]','-map','0:v:0','-map','[ton]','-c:a','aac','-b:a','192k','-t',String(seconds),'-max_muxing_queue_size','4096'];
}
// Etappe 7.3 · Formate und 4K. Ohne Angabe bleibt es bei 1920 × 1080 (Szeneneditor, ältere Seiten).
const GROESSEN=[[1920,1080],[1080,1920],[1080,1080],[3840,2160],[2160,3840],[2160,2160]];
function groesse(p){
 if(p===null||typeof p!=='object'||(p.breite===undefined&&p.hoehe===undefined))return GROESSEN[0];
 const g=GROESSEN.find(g=>g[0]===p.breite&&g[1]===p.hoehe);
 if(!g)throw Error('Bildgrösse ungültig.');
 return g;
}
function timeout(j){clearTimeout(j.timer);j.timer=setTimeout(()=>{j.auftrag?.fehler('Seit zwei Minuten kam kein Bild mehr an. Der Export wurde beendet.');cancel(j)},120000)}
module.exports=async(req,res,folder,url)=>{
 const send=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
 if(req.method!=='POST'||req.headers.origin!==url)return send({error:'Lokalen Studio-Server verwenden.'},403);
 const [, ,action,id,index]=req.url.split('/');
 let j=active;
 try{
 if(action==='start'){
 if(j)return send({error:'Es läuft bereits ein Szenenexport.'},409);
 const fps=Number(id),seconds=Number(index);
 if(![24,25,30,60].includes(fps)||!Number.isInteger(seconds)||seconds<1||seconds>60)throw Error('Dauer oder Bildrate ungültig.');
 let ton=null,mass=GROESSEN[0],szene=false;
 if(Number(req.headers['content-length'])>0){
 let body='';req.setEncoding('utf8');
 for await(const chunk of req){body+=chunk;if(body.length>400)throw Error('Tonangaben ungültig.')}
 let p;try{p=JSON.parse(body)}catch{throw Error('Tonangaben ungültig.')}
 mass=groesse(p);
 ton=audio(p,seconds);szene=p.quelle==='szene';
 }
 const token=randomUUID(),tmp=path.join(folder,token+'.part');
 const child=spawn('ffmpeg',['-nostdin','-v','error','-n','-f','rawvideo','-pixel_format','rgba','-video_size',mass[0]+'x'+mass[1],'-framerate',String(fps),'-i','pipe:0',...(ton||['-an']),'-c:v','libx264','-threads','4','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart','-f','mp4',tmp],{windowsHide:true,stdio:['pipe','ignore','pipe']});
 active=j={token,tmp,child,n:0,total:seconds*fps,log:'',ton:!!ton,szene,size:mass[0]*mass[1]*4};
 j.auftrag=auftraege.beginne({art:ton&&!szene?'visualizer':'szene',titel:mass[0]+' × '+mass[1]+' · '+seconds+' s · '+fps+' Bilder/s',abbrechen:()=>cancel(j)});
 timeout(j);
 child.stderr.on('data',b=>j.log=(j.log+b).slice(-500));
 child.stdin.on('error',()=>{});
 child.on('error',()=>j.log='FFmpeg konnte nicht gestartet werden. Bitte Systemcheck öffnen.');
 j.closed=new Promise(resolve=>child.once('close',code=>{
 if(!j.cancelled&&(code!==0||!j.finishing))j.auftrag.fehler(j.log||'FFmpeg wurde unerwartet beendet.');
 if(j.cancelled||code!==0||!j.finishing){fs.rm(tmp,{force:true},()=>{});if(active===j)active=null;clearTimeout(j.timer)}
 resolve(code)
 }));
 await new Promise((ok,bad)=>{child.once('spawn',ok);child.once('error',()=>bad(Error(j.log)))});
 return send({token,breite:mass[0],hoehe:mass[1]})
 }
 if(!j||j.token!==id)return send({error:'Export beendet. FFmpeg und freien Speicher prüfen.'},404);
 if(action==='stop'){cancel(j);return send({})}
 if(j.busy)return send({error:'Bild wird verarbeitet.'},409);
 j.busy=true;timeout(j);
 if(action==='frame'){
 const size=j.size;
 if(+index!==j.n||j.n>=j.total||+req.headers['content-length']!==size)throw Error('Bildfolge unvollständig.');
 const buf=Buffer.allocUnsafe(size);let pos=0;
 for await(const chunk of req){chunk.copy(buf,pos);pos+=chunk.length}
 if(pos!==size||j.cancelled)throw Error('Übertragung abgebrochen.');
 await new Promise((ok,bad)=>j.child.stdin.write(buf,e=>e?bad(e):ok()));
 j.n++;j.busy=false;j.auftrag.fortschritt(j.n/j.total);return send({n:j.n})
 }
 if(action!=='finish'||j.n!==j.total)throw Error('Bildfolge unvollständig.');
 j.finishing=true;j.child.stdin.end();
 if(await j.closed!==0||j.cancelled)throw Error('Export fehlgeschlagen.');
 const file=(j.ton&&!j.szene?'Kodini-Visualizer-':'Kodini-Szene-')+Date.now()+'-'+id.slice(0,6)+'.mp4';
 fs.renameSync(j.tmp,path.join(folder,file));clearTimeout(j.timer);active=null;j.auftrag.fertig({datei:file});send({file})
 }catch(e){j?.auftrag?.fehler(j.log||e.message);cancel(j);if(j?.finishing)fs.rm(j.tmp,{force:true},()=>{});send({error:j?.log||e.message},500)}
};
module.exports.audio=audio;
module.exports.groesse=groesse;
module.exports.GROESSEN=GROESSEN;
