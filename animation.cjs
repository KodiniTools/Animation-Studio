'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'../Remotion'),base=path.join(__dirname,'StudioDaten');
const reqMod=require('node:module').createRequire(path.join(root,'package.json'));
const logo=path.join(root,'public','kodini-logo.png');
const deps=['remotion','@remotion/bundler','@remotion/renderer','@remotion/three','@react-three/fiber','gsap','three','react','react-dom'];
const templates=['KodiniIntro','KodiniGSAP','Kodini3D'];
function config(){
 const missing=deps.filter(x=>{try{reqMod.resolve(x);return false}catch{return true}});
 return {missing,logo:fs.existsSync(logo)};
}
function check(p){
 if(!templates.includes(p.id)||!['still','video'].includes(p.mode)||![p.title,p.accent,p.domain,p.subtitle].every((x,i)=>typeof x==='string'&&x.length<=[14,12,36,66][i])||!/^#[a-f0-9]{6}$/i.test(p.color)||!Number.isInteger(p.seconds)||p.seconds<2||p.seconds>30||![1,.5,2/3].includes(p.scale)||!Number.isFinite(p.speed)||Math.abs(p.speed)>4||!Number.isFinite(p.pos)||p.pos<0||p.pos>1)throw Error('Eingaben prüfen.');
 const {missing,logo}=config();if(missing.length)throw Error('Fehlende Module in Remotion: '+missing.join(', '));
 if(!logo&&p.id!=='Kodini3D')throw Error('Remotion/public/kodini-logo.png fehlt.');
}
let status={state:'idle'},worker;
const auftraege=require('./auftraege134.cjs'); // Etappe 13.4 · gemeinsames Register der Renderaufträge (nur MP4, nicht die Einzelbild-Vorschau)
function begin(p){
 check(p);
 const key=randomUUID(),name='Clip-'+p.id+'-'+key.slice(0,8)+'.mp4';
 const tmp=path.join(base,key+(p.mode==='still'?'.png':'.mp4'));
 const dir=path.join(root,'kodini-work-'+key);
 status={state:'busy',key,progress:0,message:'Vorbereitung',mode:p.mode};
 const child=worker=require('node:child_process').fork(__filename,[],{cwd:root,windowsHide:true});
 let success=false,reason='';
 const auftrag=p.mode==='video'?auftraege.beginne({art:'animation',titel:p.id+(p.title?' · '+p.title:'')+' · '+p.seconds+' s',abbrechen:()=>{if(worker===child){status.cancel=true;child.send({stop:true})}}}):null;
 child.on('message',msg=>{if(msg.done)success=true;else if(msg.error)reason=msg.error;else{Object.assign(status,msg);auftrag?.fortschritt(status.progress/100,status.message)}});
 child.on('error',e=>reason=e.message);
 child.on('close',()=>{
 try{
 if(success&&!status.cancel){
 const still=p.mode==='still';
 fs.renameSync(tmp,still?path.join(base,'Vorschau.png'):path.join(__dirname,'Videos',name));
 Object.assign(status,{state:'done',progress:100,message:still?'Vorschau bereit':'Video bereit',file:still?null:name});
 }else Object.assign(status,{state:'error',message:status.cancel?'Abgebrochen':reason||'Renderprozess beendet. Konsole prüfen.'})
 }catch(e){status.state='error';status.message=e.message}
 finally{
 if(status.state==='done')auftrag?.fertig({datei:name});else if(status.cancel)auftrag?.abgebrochen();else auftrag?.fehler(status.message);
 worker=null;for(const f of [tmp,dir])try{fs.rmSync(f,{recursive:true,force:true})}catch{}}
 });
 child.send({p,tmp,dir});
}
module.exports=async(req,res,list,url)=>{
 const route=req.url.split('?')[0];if(!route.startsWith('/animation/'))return false;
 const reply=(v,c=200)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(v));return true};
 if(req.method==='GET'&&route==='/animation/status')return reply({...status,...config()});
 if(req.method==='GET'&&route==='/animation/frame'){
 const f=path.join(base,'Vorschau.png');if(!fs.existsSync(f))return reply({},404);
 res.setHeader('Content-Type','image/png');res.end(fs.readFileSync(f));return true
 }
 if(req.method!=='POST'||req.headers.origin!==url||req.headers['x-studio']!=='4')return reply({},403);
 if(route==='/animation/stop'){if(worker){status.cancel=true;worker.send({stop:true})}return reply(status)}
 if(route!=='/animation/start'||worker)return reply({message:'Bereits ein Auftrag aktiv.'},409);
 try{let str='';req.setEncoding('utf8');for await(const chunk of req){str+=chunk;if(str.length>5000)return reply({},413)}
 begin(JSON.parse(str));return reply(status)}catch(e){return reply({message:e.message},400)}
};
if(require.main===module){
 let stop=false,cancel;
 process.on('disconnect',()=>process.exit());
 process.on('message',async({p,tmp,dir,stop:abort})=>{
 if(abort){stop=true;cancel?.();return}
 const send=(progress,message)=>process.send({progress,message});
 let bundleDir;
 try{
 const {bundle}=reqMod('@remotion/bundler'),{selectComposition,renderStill,renderMedia,makeCancelSignal}=reqMod('@remotion/renderer');
 const signal=makeCancelSignal();cancel=signal.cancel;
 fs.cpSync(path.join(__dirname,'Vorlagen'),dir,{recursive:true});
 fs.writeFileSync(path.join(dir,'index.tsx'),fs.readFileSync(path.join(dir,'index.tsx'),'utf8').replaceAll('TEMPLATE',p.id));
 fs.mkdirSync(path.join(dir,'public'));
 if(fs.existsSync(logo))fs.copyFileSync(logo,path.join(dir,'public','kodini-logo.png'));
 bundleDir=await bundle({entryPoint:path.join(dir,'index.tsx'),publicDir:path.join(dir,'public'),onProgress:n=>send(Math.floor(.25*n),'Vorlage laden')});
 if(stop)throw Error('Abgebrochen');
 const options={serveUrl:bundleDir,inputProps:p,timeoutInMilliseconds:90000,...(process.env.KODINI_BROWSER?{browserExecutable:process.env.KODINI_BROWSER}:{}),chromiumOptions:{gl:'swangle'}};
 send(27,'Szene vorbereiten');
 const composition=await selectComposition({...options,id:p.id});
 if(stop)throw Error('Abgebrochen');
 const settings={...options,composition,scale:p.scale,cancelSignal:signal.cancelSignal};
 if(p.mode==='still'){
 send(55,'Einzelbild rendern');
 await renderStill({...settings,output:tmp,frame:Math.round(p.pos*(composition.durationInFrames-1)),imageFormat:'png'});
 }else await renderMedia({...settings,outputLocation:tmp,codec:'h264',concurrency:p.id==='Kodini3D'?1:2,onProgress:({progress})=>send(30+Math.floor(69*progress),'MP4 rendern')});
 process.send({done:true});
 }catch(e){console.error(e);process.send({error:e.message.slice(0,450)})}
 finally{if(bundleDir)try{fs.rmSync(bundleDir,{recursive:true,force:true})}catch{};process.disconnect()}
 });
}
