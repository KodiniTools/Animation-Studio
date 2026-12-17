'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID,createHash}=require('node:crypto');
const run=require('node:util').promisify(require('node:child_process').execFile);
const {pipeline}=require('node:stream/promises');
const V=require('./versionen62.js');
const dir=path.join(process.env.KODINI_DATEN||path.join(__dirname,'StudioDaten'),'Schnitt'),out=path.resolve(process.env.KODINI_EXPORTS||path.join(__dirname,'../Exports'));
fs.mkdirSync(dir,{recursive:true});
const local=f=>path.join(dir,f);
const valid=f=>typeof f==='string'&&/^[a-f0-9-]{36}\.wav$/.test(f);
const ff=args=>run('ffmpeg',['-nostdin','-v','error','-n',...args],{windowsHide:true});
const safe=['-protocol_whitelist','file','-format_whitelist','mov,matroska,webm'];
let busy=false;
const auftraege=require('./auftraege134.cjs'); // Etappe 13.4 · gemeinsames Register der Renderaufträge
// Etappe 6.2 · Schnittversionen: vor dem Überschreiben wandert der alte Stand
// nach StudioDaten/Schnitt/Versionen/<Projekt-Hash>/<Zeit>.json.
const versionDir=key=>path.join(dir,'Versionen',key);
function versions(key){
 let names=[];try{names=fs.readdirSync(versionDir(key))}catch(e){if(e.code!=='ENOENT')throw e}
 return names.map(name=>({name,t:V.zeitAusName(name)})).filter(x=>x.t!=null&&x.name.endsWith('.json')).sort((a,b)=>b.t-a.t);
}
function keepVersion(save,key,now=Date.now()){
 if(!fs.existsSync(save))return false;
 const old=versions(key),body=fs.readFileSync(save,'utf8');
 if(old.length&&now-old[0].t<V.REGELN.schnittAbstand)return false;
 if(old.length&&fs.readFileSync(path.join(versionDir(key),old[0].name),'utf8')===body)return false;
 let t=now;while(old.some(x=>x.t===t))t++;
 fs.mkdirSync(versionDir(key),{recursive:true});
 const file=path.join(versionDir(key),V.zeitName(t,'.json'));
 fs.writeFileSync(file+'.tmp',body);fs.renameSync(file+'.tmp',file);
 for(const x of old.slice(V.REGELN.schnittBehalten-1))fs.rmSync(path.join(versionDir(key),x.name),{force:true});
 return true;
}
function source(id,list){
 if(id==='gold'||id==='orbit'){
 const file=path.join(__dirname,'Beispiele',id+'.mp4');
 if(!fs.existsSync(file))throw Error('Beispielvideo fehlt: Beispiele/'+id+'.mp4');
 return file;
 }
 if(id.startsWith('file:')&&list().includes(id.slice(5)))return path.join(__dirname,'Videos',id.slice(5));
 throw Error('Video fehlt');
}
function validate(m){
 const num=x=>Number.isFinite(x)&&x>=0&&x<=86400;
 if(![m.a,m.b,m.vi,m.vo,m.ai,m.ao,m.g].every(num)||m.g>1||m.b<=m.a||!Array.isArray(m.tracks)||m.tracks.length>8)throw Error('Schnitt prüfen');
 for(const t of m.tracks)if(!valid(t.file)||(t.fi!=null&&!num(t.fi))||(t.fo!=null&&!num(t.fo))||!num(t.start)||!num(t.offset)||!num(t.end)||t.end<t.start||!num(t.g)||t.g>1||typeof t.name!=='string')throw Error('Spur prüfen');
}
/**
 * Etappe 13.1 · Plan eines Schnitts als reine Funktion (ohne FFmpeg, für die Tests): Filtergraph für
 * Bild und Ton aus dem Schnitt `m` und den Spuren der Quelle (Ausgabe von ffprobe).
 * @returns {{rate:string,len:number,eingaben:string[],filter:string,ton:boolean}} eingaben = WAV-Dateien der Tonspuren in Eingabereihenfolge
 */
function plan(m,streams){
 const video=streams.find(s=>s.codec_type==='video');
 const rate=video.avg_frame_rate==='0/0'?video.r_frame_rate:video.avg_frame_rate;
 const len=+(m.b-m.a).toFixed(6);
 const filters=[],mix=[],eingaben=[];
 const fades=(audio,len0=len,t=null)=>{
 const len=len0;
 let s='',f=audio?'afade':'fade',i=audio?(t?.fi??m.ai):m.vi,o=audio?(t?.fo??m.ao):m.vo;
 if(i)s+=','+f+'=t=in:d='+Math.min(i,len);
 if(o)s+=','+f+'=t=out:st='+Math.max(0,len-o).toFixed(6)+':d='+Math.min(o,len);
 return s;
 };
 filters.push('[0:v:0]trim=start='+m.a+':end='+m.b+',setpts=PTS-STARTPTS,pad=ceil(iw/2)*2:ceil(ih/2)*2'+fades(false)+'[vid]');
 function sound(index,g,start,t){
 const left=t?Math.max(t.start,m.a):m.a,right=t?Math.min(t.end,m.b):m.b;
 if(right<=left)return;
 if(t){
 const label='[s'+index+']',span=right-left;
 const pos=t.offset+left-t.start;
 filters.push('['+index+':a:0]atrim=start_sample='+Math.round(pos*48000)+':end_sample='+Math.round((pos+span)*48000)+',asetpts=N/SR/TB,volume='+g+fades(true,span,t)+',adelay='+Math.round((left-m.a)*48000)+'S:all=1,asetpts=N/SR/TB'+label);
 mix.push(label);return
 }
 const label='[s'+index+']';
 filters.push('['+index+':a:0]aresample=48000:async=1:first_pts=0,aformat=channel_layouts=stereo,volume='+g+',adelay='+Math.round(start*48000)+'S:all=1,asetpts=N/SR/TB,atrim=start='+m.a+':end='+m.b+',asetpts=PTS-STARTPTS'+fades(true)+label);
 mix.push(label);
 }
 if(streams.some(s=>s.codec_type==="audio"))sound(0,m.g,0);
 m.tracks.forEach((t,i)=>{eingaben.push(t.file);sound(i+1,t.g,t.start,t)});
 if(mix.length)filters.push('anullsrc=r=48000:cl=stereo:d='+len+'[sil];[sil]'+mix.join('')+'amix=inputs='+(mix.length+1)+':duration=first:normalize=0,alimiter=limit=0.97:level=0:latency=1[aud]');
 return {rate,len,eingaben,filter:filters.join(';'),ton:mix.length>0};
}
async function render(src,m){
 const probe=await run('ffprobe',['-v','error',...safe,'-show_entries','stream=codec_type,avg_frame_rate,r_frame_rate','-of','json',src],{windowsHide:true});
 const {rate,len,eingaben,filter,ton}=plan(m,JSON.parse(probe.stdout).streams);
 const args=[...safe,'-i',src];
 for(const f of eingaben)args.push('-i',local(f));
 args.push('-filter_complex',filter,'-map','[vid]');
 if(ton)args.push('-map','[aud]','-c:a','aac','-b:a','192k');
 fs.mkdirSync(out,{recursive:true});
 const name='Kodini-'+new Date().toISOString().replace(/[:.]/g,'-')+'.mp4';
 const dest=path.join(out,name),tmp=dest+'.part.mp4';
 try{await ff([...args,'-r',rate,'-fps_mode','cfr','-t',String(len),'-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',tmp]);fs.renameSync(tmp,dest)}
 finally{fs.rmSync(tmp,{force:true})}
 return dest;
}
module.exports=async(req,res,list,url)=>{
 const route=req.url;
 if(!['/ton','/laden','/sichern','/ausgabe','/versionen','/version'].includes(route)&&!route.startsWith('/ton/'))return false;
 const reply=(data,code=200)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data));return true};
 try{
 if(req.method==='GET'&&valid(route.slice(5))&&route.startsWith('/ton/')){
 const f=local(route.slice(5));if(!fs.existsSync(f))return reply({},404);
 res.setHeader('Content-Type','audio/wav');await pipeline(fs.createReadStream(f),res);return true;
 }
 if(req.method!=='POST'||req.headers.origin!==url||req.headers['x-studio']!=='3')return reply({},403);
 if(route==='/ton'){
 if(!(Number(req.headers['content-length'])<=100*1024*1024))return reply({},413);
 const tmp=local(randomUUID()+'.part'),file=randomUUID()+'.wav';
 try{await pipeline(req,fs.createWriteStream(tmp));await ff(['-protocol_whitelist','file','-format_whitelist','wav,mp3,flac,ogg,mov,aac,matroska,webm','-i',tmp,'-map','0:a:0','-t','601','-ar','48000','-ac','2',local(file)]);
 if(fs.statSync(local(file)).size>600*192000+512)throw Error('Zu lang');
 return reply({file})}catch(e){fs.rmSync(local(file),{force:true});throw e}finally{fs.rmSync(tmp,{force:true})}
 }
 let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;if(body.length>32000)return reply({},413)}
 const {id,m,t}=JSON.parse(body),key=createHash('sha256').update(id).digest('hex'),save=local(key+'.json');
 if(route==='/laden')return reply(fs.existsSync(save)?JSON.parse(fs.readFileSync(save)):null);
 if(route==='/versionen')return reply(versions(key).map(x=>{const v=JSON.parse(fs.readFileSync(path.join(versionDir(key),x.name),'utf8'));return {t:x.t,a:v.a,b:v.b,spuren:Array.isArray(v.tracks)?v.tracks.length:0}}));
 if(route==='/version'){const x=versions(key).find(x=>x.t===t);if(!x)return reply({},404);const v=JSON.parse(fs.readFileSync(path.join(versionDir(key),x.name),'utf8'));validate(v);return reply(v)}
 validate(m);
 if(route==='/sichern'){keepVersion(save,key);fs.writeFileSync(save+'.tmp',JSON.stringify(m));fs.renameSync(save+'.tmp',save);return reply(true)}
 if(route!=='/ausgabe')return reply({},404);
 if(busy)return reply({},409);
 const quelle=source(id,list); // wirft, wenn das Video fehlt: dann gibt es keinen Auftrag
 busy=true;
 const auftrag=auftraege.beginne({art:'schnitt',titel:String(id).replace(/^file:/,'')+' · '+(m.b-m.a).toFixed(1)+' s'});
 try{const ziel=await render(quelle,m);auftrag.fertig({datei:path.basename(ziel),ordner:'Exports'});return reply(ziel)}
 catch(e){auftrag.fehler(/No space left/i.test(e.message)?'Kein Speicherplatz mehr.':'FFmpeg konnte den Schnitt nicht ausgeben. Details stehen im Fehlerprotokoll.');throw e}
 finally{busy=false}
 }catch(e){console.error(e.message);if(!res.headersSent)return reply({},400);return true}
};
Object.assign(module.exports,{keepVersion,versions,validate,plan});
// Endgültig löschen (nach Etappe 14.3) · Endgültig löschen: Schnitt, Schnittversionen und Tonspuren eines Videos entfernen.
// Eine Tonspur (WAV) wird nur gelöscht, wenn kein anderer Schnitt und keine andere Version sie verwendet.
module.exports.beschaeftigt=()=>busy;
module.exports.vergiss=id=>{
 const key=createHash('sha256').update(String(id)).digest('hex'),save=local(key+'.json');
 const namen=o=>{try{return fs.readdirSync(o)}catch{return []}};
 const spuren=f=>{try{const m=JSON.parse(fs.readFileSync(f,'utf8'));return (Array.isArray(m.tracks)?m.tracks:[]).map(t=>t&&t.file).filter(valid)}catch{return []}};
 const eigene=new Set(spuren(save));
 const alt=namen(versionDir(key)).filter(n=>n.endsWith('.json'));
 for(const n of alt)for(const f of spuren(path.join(versionDir(key),n)))eigene.add(f);
 const schnitt=fs.existsSync(save);
 fs.rmSync(save,{force:true});fs.rmSync(versionDir(key),{recursive:true,force:true});
 const andere=new Set();
 for(const n of namen(dir))if(/^[a-f0-9]{64}\.json$/.test(n))for(const f of spuren(local(n)))andere.add(f);
 for(const k of namen(path.join(dir,'Versionen')))for(const n of namen(versionDir(k)))if(n.endsWith('.json'))for(const f of spuren(path.join(versionDir(k),n)))andere.add(f);
 let ton=0,frei=0;
 for(const f of eigene){
  if(andere.has(f))continue;
  try{frei+=fs.statSync(local(f)).size;fs.rmSync(local(f));ton++}catch{/* schon weg oder gesperrt: bleibt liegen */}
 }
 return {schnitt,versionen:alt.length,ton,frei};
};
// Etappe 13.5 · Lesezugriff für die gemeinsame Projektübersicht: gespeicherter Schnitt eines Videos, sonst null.
module.exports.gespeichert=id=>{
 const f=local(createHash('sha256').update(String(id)).digest('hex')+'.json');
 try{const m=JSON.parse(fs.readFileSync(f,'utf8'));validate(m);return {m,zeit:Math.round(fs.statSync(f).mtimeMs)}}catch{return {m:null,zeit:0}}
};
