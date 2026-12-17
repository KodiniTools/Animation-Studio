const media=require("./medien.cjs");
const protokoll=require("./protokoll130.cjs");protokoll.haengeEin();
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto'),{pipeline}=require('node:stream/promises');
// Etappe 13.5 · gemeinsame Projektübersicht: liest Videoprojekte und Filme in einer Form (nur lesend)
const projekte135=require('./projekt135.cjs')({videos:()=>list(),eintrag:media.eintrag,bekannt:media.bekannt,schnitt:id=>require('./schnitt.cjs').gespeichert(id),filme:()=>{const f=require('./film94.cjs');return f.liste().map(x=>f.lies(x.id)).filter(Boolean)}});
const port=17480,host='127.0.0.1:'+port,url='http://'+host;
const folder=path.join(__dirname,'Videos');
fs.mkdirSync(folder,{recursive:true});
const formats={'.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime','.m4v':'video/mp4'};
function list(){
 return fs.readdirSync(folder,{withFileTypes:true}).filter(e=>e.isFile()&&Object.hasOwn(formats,path.extname(e.name).toLowerCase())).map(e=>e.name);
}
const server=http.createServer(async(req,res)=>{
 const fail=(code)=>{res.writeHead(code);res.end()};
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Cache-Control','no-store');
 if(req.headers.host!==host || (req.headers.origin&&req.headers.origin!==url))return fail(403);
 try{
 if(await protokoll(req,res,url))return;
 if(req.url.startsWith("/export54/"))return await require("./export54.cjs")(req,res,folder,url);
 if(await require("./ton80.cjs")(req,res,url))return;
 if(await require("./film94.cjs")(req,res,url,folder,list))return;
 if(await require("./web100.cjs")(req,res,url))return;
 if(await require("./blender120.cjs")(req,res,url,folder))return;
 if(await require("./auftraege134.cjs")(req,res,url))return; // nach Blender, damit dessen Auftragsliste schon angebunden ist
 if(await require("./drei110.cjs")(req,res,url))return;
 if(await require("./modell110.cjs")(req,res,url))return;
 if(await require("./sicherung62.cjs")(req,res,url))return;
 if(await require("./ki.cjs")(req,res,url))return;
 if(await require("./live.cjs")(req,res))return;
 if(await require("./animation.cjs")(req,res,list,url))return;
 if(await require("./schnitt.cjs")(req,res,list,url))return;
 if(await media(req,res,list,url))return;
 if(await projekte135(req,res))return;
 if(req.method==='POST'&&req.url==='/import'){
  if(req.headers.origin!==url||!req.headers['x-video'])return fail(403);
  const raw=decodeURIComponent(req.headers['x-video']);
  const ext=path.extname(raw).toLowerCase();
  if(!Object.hasOwn(formats,ext))return fail(415);
  if(!Number(req.headers['content-length'])||Number(req.headers['content-length'])>4294967296)return fail(413);
  const base=path.basename(raw,path.extname(raw)).replace(/[^\p{L}\p{N} ._()-]/gu,'_').slice(0,95);
  const tmp=path.join(folder,randomUUID()+'.part');
  const name='Clip-'+base+'-'+randomUUID().slice(0,8)+ext;
  try{await pipeline(req,fs.createWriteStream(tmp,{flags:'wx'}));fs.renameSync(tmp,path.join(folder,name))}
  finally{fs.rmSync(tmp,{force:true})}
  return res.end(JSON.stringify(name));
 }
 if(req.method!=='GET')return fail(405);
 if(await require("./ressourcen132.cjs")(req,res))return;
 if(await require("./skripte133.cjs")(req,res))return;
 if(req.url==='/szene'){res.setHeader('X-Frame-Options','SAMEORIGIN');res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fs.readFileSync(path.join(__dirname,'szene.html')))}
 if(req.url==='/visualizer'){res.setHeader('X-Frame-Options','SAMEORIGIN');res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fs.readFileSync(path.join(__dirname,'visualizer.html')))}
 if(req.url==='/projekt135.js'||req.url==='/projekt131.js'||req.url==='/drei110.js'||req.url==='/drei110-seite.js'||req.url==='/marke100.js'||req.url==='/film94.js'||req.url==='/pruef93.js'||req.url==='/regie90.js'||req.url==='/ki82.js'||req.url==='/ton80.js'||req.url==='/audio7.js'||req.url==='/reaktion71.js'||req.url==='/arten71.js'||req.url==='/gpu72.js'||req.url==='/shader72.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(fs.readFileSync(path.join(__dirname,req.url.slice(1))))}
 if(req.url==='/versionen62.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(fs.readFileSync(path.join(__dirname,'versionen62.js')))}
 if(req.url==='/effekte6.js'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(fs.readFileSync(path.join(__dirname,'effekte6.js')))}
 if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fs.readFileSync(path.join(__dirname,'studio.html')))}
 if(req.url==='/videos'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(list()))}
 const demo=/^\/beispiele\/(gold|orbit)\.mp4$/.exec(req.url);
 if(!demo&&!req.url.startsWith('/videos/'))return fail(404);
 const name=demo?demo[1]+'.mp4':decodeURIComponent(req.url.slice(8));
 if(!demo&&!list().includes(name))return fail(404);
 const file=path.join(demo?path.join(__dirname,'Beispiele'):folder,name);
 if(demo&&!fs.existsSync(file))return fail(404);
 const size=fs.statSync(file).size;
 let start=0,end=size-1;
 if(req.headers.range){
  const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
  if(!m||+m[1]>=size)return fail(416);
  start=+m[1];if(m[2])end=Math.min(end,+m[2]);if(end<start)return fail(416);
  res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size);
 }
 if(!size)return fail(422);
 res.setHeader('Accept-Ranges','bytes');res.setHeader('Content-Length',end-start+1);
 res.setHeader('Content-Type',formats[path.extname(name).toLowerCase()]);
 await pipeline(fs.createReadStream(file,{start,end}),res);
 }catch(e){
  // Etappe 13.0: unerwartete Fehler einer Anfrage stehen im Fehlerprotokoll statt spurlos zu verschwinden.
  // Abgebrochene Übertragungen (Seite geschlossen, Video gespult) sind kein Fehler.
  if(!['ERR_STREAM_PREMATURE_CLOSE','ECONNRESET','EPIPE','ERR_STREAM_DESTROYED'].includes(e&&e.code))protokoll.melde('server',(e&&e.stack)||String(e),{ort:req.method+' '+String(req.url).split('?')[0].slice(0,120)});
  if(!res.headersSent&&!res.destroyed)fail(500)}
});
server.on('error',e=>{console.error('Start fehlgeschlagen',e.message);process.exitCode=1});
server.listen(port,'127.0.0.1',()=>{
 console.log('Kodini Animation Studio  '+url+'   |   Zum Beenden Strg+C');
 if(process.platform==='win32')require('node:child_process').execFile('cmd.exe',['/c','start','',url]);
});
