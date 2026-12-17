'use strict';
const fs=require('node:fs'), path=require('node:path');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {createHash,randomUUID}=require('node:crypto');
const run=promisify(execFile);
const opts={windowsHide:true,timeout:20000,maxBuffer:1024*1024};
const data=process.env.KODINI_DATEN||path.join(__dirname,'StudioDaten'); // Löschen: wie alle anderen Module (für die Tests)
const folder=process.env.KODINI_VIDEOS||path.join(__dirname,'Videos'); // Löschen: KODINI_VIDEOS nur für die Tests
fs.mkdirSync(data,{recursive:true});
const hash=id=>createHash('sha256').update(id).digest('hex');
const dbFile=path.join(data,'projekte.json');
const db=new Map(fs.existsSync(dbFile)?JSON.parse(fs.readFileSync(dbFile,'utf8')):[]);
const examples=['gold','orbit'];
function get(id){return db.get(id)||{title:'',marks:[],hidden:false}}
function edit(id,op,value){
 const item=structuredClone(get(id));
 if(op==='state'&&typeof value.title==='string'&&value.title.length<=90&&typeof value.hidden==='boolean'&&Array.isArray(value.marks)&&value.marks.every(m=>typeof m.label==='string'&&m.label.length<=60&&typeof m.key==='string'&&Number.isFinite(m.time))){
 item.title=value.title;item.hidden=value.hidden;item.marks=value.marks
 }
 else if(op==='title' && typeof value==='string' && value.trim().length<=90)item.title=value.trim();
 else if(op==='hide'||op==='restore')item.hidden=op==='hide';
 else if(op==='mark' && typeof value?.label==='string' && value.label.trim() && value.label.length<=60 && Number.isFinite(value.time)&&value.time>=0){
  item.marks.push({label:value.label.trim(),time:value.time,key:randomUUID()});
  item.marks.sort((a,b)=>a.time-b.time);
 }else if(op==='unmark')item.marks=item.marks.filter(m=>m.key!==value);
 else throw Error('Aktion ungültig');
 const next=new Map(db);next.set(id,item);
 fs.writeFileSync(dbFile+'.tmp',JSON.stringify([...next],null,2));
 fs.renameSync(dbFile+'.tmp',dbFile);db.set(id,item);
 return item;
}
/**
 * Endgültig löschen (nach Etappe 14.3) · Ein Video endgültig löschen: die Datei im Ordner Videos, ihre Analyse (Vorschaubild, Bildzeiten),
 * Titel und Marken sowie Schnitt, Schnittversionen und Tonspuren. Fertige Exporte im Ordner Exports bleiben.
 * Die Dateien gehen nicht in den Papierkorb.
 * @param {string} name Dateiname im Ordner Videos (ohne Pfad)
 * @param {string} [ordner] Ordner der Videos
 * @returns {{name:string,frei:number,schnitt:{schnitt:boolean,versionen:number,ton:number,frei:number}}}
 */
function loesche(name,ordner=folder){
 if(typeof name!=='string'||!name||name==='.'||name==='..'||/[\\/\0]/.test(name)||name!==path.basename(name))throw Error('Video unbekannt.');
 const file=path.join(ordner,name);
 let stat;try{stat=fs.lstatSync(file)}catch{throw Error('Das Video ist nicht mehr vorhanden.')}
 if(!stat.isFile())throw Error('Das ist keine Videodatei.');
 if(jobs.has(name))throw Error('Das Video wird gerade analysiert. Bitte in ein paar Sekunden erneut versuchen.');
 const schnitt=require('./schnitt.cjs');
 if(schnitt.beschaeftigt())throw Error('Es läuft gerade ein Export. Bitte danach erneut versuchen.');
 try{fs.rmSync(file)}
 catch(e){throw Error(['EBUSY','EPERM','EACCES'].includes(e.code)?'Die Datei wird gerade verwendet. Bitte Wiedergabe beenden und erneut versuchen.':'Die Datei liess sich nicht löschen: '+e.message)}
 let frei=stat.size;
 const cache=path.join(data,hash(name+'|'+stat.size+'|'+stat.mtimeMs))+'.json';
 try{frei+=fs.statSync(cache).size}catch{/* nie analysiert */}
 fs.rmSync(cache,{force:true});
 const id='file:'+name;
 if(db.has(id)){
  const next=new Map(db);next.delete(id);
  fs.writeFileSync(dbFile+'.tmp',JSON.stringify([...next],null,2));
  fs.renameSync(dbFile+'.tmp',dbFile);db.delete(id);
 }
 const s=schnitt.vergiss(id);
 return {name,frei:frei+s.frei,schnitt:s};
}
const allowed=['-v','error','-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm'];
async function probe(file,args,extra={}){
 return (await run('ffprobe',[...allowed,'-select_streams','v:0',...args,file],{...opts,...extra})).stdout;
}
function rate(v){
 const [n,d]=String(v).split('/').map(Number);return d&&n/d>0?n/d:0;
}
async function analyze(name){
 const file=path.join(folder,name),stat=fs.statSync(file);
 const base=path.join(data,hash(name+'|'+stat.size+'|'+stat.mtimeMs));
 if(fs.existsSync(base+'.json'))return JSON.parse(fs.readFileSync(base+'.json','utf8'));
 const info={bytes:stat.size};
 try{
  const meta=JSON.parse(await probe(file,['-show_entries','stream=codec_name,avg_frame_rate,r_frame_rate,nb_frames,start_time,duration:format=duration','-of','json']));
  const s=meta.streams[0];
  info.codec=s.codec_name;info.fps=rate(s.avg_frame_rate)||rate(s.r_frame_rate);
  info.duration=Number(s.duration)||Number(meta.format.duration)||0;
  info.count=Number(s.nb_frames)||0;
  if(info.duration>0 && info.duration<=600 && info.duration*info.fps<50000){
   try{
    const lines=await probe(file,['-show_entries','frame=best_effort_timestamp_time','-of','csv=p=0'],{timeout:45000,maxBuffer:5000000});
    const pts=lines.split(/\r?\n/).map(parseFloat).filter(Number.isFinite);
    if(pts.length && pts.every((v,i)=>!i||v>pts[i-1])){
      info.count=pts.length;
      info.times=pts.map(x=>Math.round((x-pts[0])*1e6)/1e6);
      if(!info.fps)info.fps=pts.length/info.duration;
      info.variable=pts.some((x,i)=>i&&Math.abs((x-pts[i-1])*info.fps-1)>.1);
    }
   }catch{}
  }
  if(!info.count&&info.duration&&info.fps){info.count=Math.round(info.duration*info.fps);info.estimate=true}
 }catch{info.warning='FFprobe konnte das Video nicht auslesen.'}
 try{
  const jpg=await run('ffmpeg',[...allowed,'-nostdin','-ss',String(Math.min(7,(info.duration||0)*.62)),'-i',file,'-map','0:v:0','-frames:v','1','-vf','scale=400:226:force_original_aspect_ratio=decrease','-q:v','3','-f','image2pipe','-c:v','mjpeg','pipe:1'],{...opts,encoding:'buffer'});
  if(jpg.stdout.length)info.poster='data:image/jpeg;base64,'+jpg.stdout.toString('base64');
 }catch{}
 if(info.poster&&info.codec)fs.writeFileSync(base+'.json',JSON.stringify(info));
 return info;
}
const jobs=new Map();let tail=Promise.resolve();
function queued(name){
 if(!jobs.has(name)){
  const task=tail.then(()=>analyze(name));tail=task.catch(()=>{});
  jobs.set(name,task);tail.then(()=>jobs.delete(name));
 }
 return jobs.get(name);
}
async function version(cmd,args=['-version']){
 try{return (await run(cmd,args,{...opts,timeout:10000})).stdout.split(/\r?\n/)[0].slice(0,70)||null}catch{return null}
}
async function tools(){
 const res={'Node.js':process.version};
 [res.FFmpeg,res.FFprobe,res.Python,res.Blender]=await Promise.all([
  version('ffmpeg'),version('ffprobe'),version('python',['--version']),require('./blender120.cjs').finde().then(b=>b?b.version+(b.genug?'':' · zu alt, die Blender-Arbeitsfläche braucht 4.2 oder neuer'):null,()=>null)]);
 for(const [label,id] of Object.entries({'Remotion':'remotion','Three.js':'three','GSAP':'gsap','React Three Fiber':'@react-three/fiber','Remotion Three':'@remotion/three'})){
  try{res[label]=JSON.parse(fs.readFileSync(path.join(__dirname,'..','Remotion','node_modules',id,'package.json'),'utf8')).version}catch{res[label]=null}
 }
 return res;
}
module.exports=async function(req,res,list,url){
 const [route,arg]=req.url.split('?');
 if(!['/catalog','/analysis','/project','/tools'].includes(route))return false;
 const json=(out,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(out));return true};
 if(req.method==='GET'&&route==='/tools')return json(await tools());
 if(req.method==='GET'&&route==='/catalog')return json([...examples,...list().map(n=>'file:'+n)].map(id=>({id,...get(id)})));
 if(req.method==='GET'&&route==='/analysis'){
  const name=new URLSearchParams(arg).get('name');
  if(!list().includes(name))return json({},404);
  return json(await queued(name));
 }
 if(req.method==='POST'&&route==='/project'&&req.headers.origin===url&&req.headers['content-type']==='application/json'){
  let text='';req.setEncoding('utf8');for await(const chunk of req){text+=chunk;if(text.length>1000000)return json({},413)}
  const {id,op,value}=JSON.parse(text);
  if(!examples.includes(id)&&!list().some(n=>id==='file:'+n))return json({},404);
  if(op==='delete'){ // Endgültig löschen (nach Etappe 14.3) · endgültig löschen (nicht nur ausblenden)
   if(examples.includes(id))return json({error:'Die Beispielvideos gehören zum Studio. Sie lassen sich nur aus der Liste entfernen.'},400);
   try{return json({deleted:true,...loesche(id.slice(5))})}catch(e){return json({error:e.message},409)}
  }
  return json(edit(id,op,value));
 }
 return json({},403)
}
// Etappe 13.5 · Lesezugriffe für die gemeinsame Projektübersicht (projekt135.cjs)
module.exports.eintrag=get;
module.exports.loesche=loesche; // Löschen
/** Länge und Änderungszeit eines Videos, wenn es schon analysiert wurde (startet selbst keine Analyse). */
module.exports.bekannt=name=>{
 try{
  const stat=fs.statSync(path.join(folder,name)),f=path.join(data,hash(name+'|'+stat.size+'|'+stat.mtimeMs))+'.json';
  return {dauer:fs.existsSync(f)?Number(JSON.parse(fs.readFileSync(f,'utf8')).duration)||0:0,zeit:Math.round(stat.mtimeMs)};
 }catch{return null}
};
