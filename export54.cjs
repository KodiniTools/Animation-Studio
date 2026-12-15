const {spawn}=require('node:child_process'),{randomUUID}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
let active;
function cancel(j){
 if(!j)return;
 clearTimeout(j.timer);j.cancelled=true;
 if(active===j)active=null;
 j.child.stdin.destroy();j.child.kill('SIGKILL');
}
function timeout(j){clearTimeout(j.timer);j.timer=setTimeout(()=>cancel(j),120000)}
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
 const token=randomUUID(),tmp=path.join(folder,token+'.part');
 const child=spawn('ffmpeg',['-nostdin','-v','error','-n','-f','rawvideo','-pixel_format','rgba','-video_size','1920x1080','-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart','-f','mp4',tmp],{windowsHide:true,stdio:['pipe','ignore','pipe']});
 active=j={token,tmp,child,n:0,total:seconds*fps,log:''};
 timeout(j);
 child.stderr.on('data',b=>j.log=(j.log+b).slice(-500));
 child.stdin.on('error',()=>{});
 child.on('error',()=>j.log='FFmpeg konnte nicht gestartet werden. Bitte Systemcheck öffnen.');
 j.closed=new Promise(resolve=>child.once('close',code=>{
 if(j.cancelled||code!==0||!j.finishing){fs.rm(tmp,{force:true},()=>{});if(active===j)active=null;clearTimeout(j.timer)}
 resolve(code)
 }));
 await new Promise((ok,bad)=>{child.once('spawn',ok);child.once('error',()=>bad(Error(j.log)))});
 return send({token})
 }
 if(!j||j.token!==id)return send({error:'Export beendet. FFmpeg und freien Speicher prüfen.'},404);
 if(action==='stop'){cancel(j);return send({})}
 if(j.busy)return send({error:'Bild wird verarbeitet.'},409);
 j.busy=true;timeout(j);
 if(action==='frame'){
 const size=1920*1080*4;
 if(+index!==j.n||j.n>=j.total||+req.headers['content-length']!==size)throw Error('Bildfolge unvollständig.');
 const buf=Buffer.allocUnsafe(size);let pos=0;
 for await(const chunk of req){chunk.copy(buf,pos);pos+=chunk.length}
 if(pos!==size||j.cancelled)throw Error('Übertragung abgebrochen.');
 await new Promise((ok,bad)=>j.child.stdin.write(buf,e=>e?bad(e):ok()));
 j.n++;j.busy=false;return send({n:j.n})
 }
 if(action!=='finish'||j.n!==j.total)throw Error('Bildfolge unvollständig.');
 j.finishing=true;j.child.stdin.end();
 if(await j.closed!==0||j.cancelled)throw Error('Export fehlgeschlagen.');
 const file='Kodini-Szene-'+Date.now()+'-'+id.slice(0,6)+'.mp4';
 fs.renameSync(j.tmp,path.join(folder,file));clearTimeout(j.timer);active=null;send({file})
 }catch(e){cancel(j);if(j?.finishing)fs.rm(j.tmp,{force:true},()=>{});send({error:j?.log||e.message},500)}
};
