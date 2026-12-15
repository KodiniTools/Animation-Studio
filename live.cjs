const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'../Remotion');
const local=require('node:module').createRequire(path.join(root,'package.json'));
let js;
async function build(){
 let engine;
 try{engine=local('esbuild')}catch{engine=require('node:module').createRequire(local.resolve('@remotion/bundler'))('esbuild')}
 const result=await engine.build({
 absWorkingDir:root,entryPoints:[path.join(__dirname,'live.tsx')],bundle:true,write:false,format:'iife',jsx:'automatic',
 nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},minify:true,
 plugins:[{name:'studio',setup(b){
 b.onResolve({filter:/^(remotion|@remotion\/three)$/},args=>args.importer.includes('Vorlagen')?{path:path.join(__dirname,'vorschau.tsx')}:undefined)
 }}]});
 return result.outputFiles[0].contents
}
module.exports=async(req,res)=>{
 if(req.method!=='GET')return false;
 if(req.url==='/live-logo.png'){
 const f=path.join(root,'public','kodini-logo.png');
 if(!fs.existsSync(f)){res.writeHead(404);res.end();return true}
 res.setHeader('Content-Type','image/png');res.end(fs.readFileSync(f));return true
 }
 if(req.url!=='/live.js')return false;
 try{js??=build();const code=await js;res.setHeader('Content-Type','application/javascript');res.end(code)}
 catch(e){js=null;console.error(e);res.writeHead(500);res.end()}
 return true
}
