// Kodini Animation Studio · Szeneneditor · Lage der Ebenen, Perspektive, Masken, Licht, Buchstaben, Partikel
// Seit Etappe 13.3 eigene Datei (vorher Teil von szene.html). Geladen von szene.html in fester Reihenfolge.
function pose(o,t,w,h){
 if(o.fx?.legacy){
 const p=1-(1-clamp((t-o.fx.delay)/1.15,0,1))**3;
 return {x:o.x,y:o.y+75*(1-p),scale:.9+.1*p,alpha:p,axis:'z',angle:0}
 }
 const f=fx(o),D=end53(o),start=start53(o),dt=t-start,L=Math.max(.001,D-start);
 const ease=x=>{x=clamp(x,0,1);return f.ease==='linear'?x:f.ease==='out'?1-(1-x)**3:x*x*(3-2*x)};
 const a=f.entry==='none'?0:1-ease(dt/Math.max(.001,Math.min(f.tin,L)));
 const b=f.exit==='none'?0:1-ease((D-t)/Math.max(.001,Math.min(f.tout,L)));
 const p=ease(dt/L),wave=Math.sin(2*Math.PI*f.hz*dt);
 let x=o.x,y=o.y,scale=(1+(f.zoom/100-1)*p)*(1+wave*f.pulse/100);
 if(f.path){
 const [cx,cy,ex,ey]=f.path;
 x+=2*p*(1-p)*cx+p*p*ex;y+=2*p*(1-p)*cy+p*p*ey
 }
 y+=wave*f.float;
 const masks=[];
 for(const [mode,k] of [[f.entry,a],[f.exit,b]]){
 if(E.ist_maske(mode)){if(k>0)masks.push([mode,1-k]);continue}
 const edge=Math.hypot(w,h)*scale*.5;
 if(mode==='left')x+=(-edge-x)*k;
 if(mode==='right')x+=(1920+edge-x)*k;
 if(mode==='top')y+=(-edge-y)*k;
 if(mode==='bottom')y+=(1080+edge-y)*k;
 if(mode==='small')scale*=1-.94*k;
 if(mode==='large')scale*=1+1.5*k
 }
 return {x,y,scale,alpha:dt<0?0:(E.ist_maske(f.entry)?1:1-a)*(E.ist_maske(f.exit)?1:1-b),axis:f.axis,angle:f.spin*dt*rad,masks}
}
// Render a textured plane with perspective for X/Y flips. Static art is cached per layer.
let gpu;
const surfaces=new WeakMap();
function initGL(){
 const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
 if(!gl)return null;
 const program=gl.createProgram();
 function shader(kind,s){
 const sh=gl.createShader(kind);gl.shaderSource(sh,s);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(program,sh)
 }
 shader(gl.VERTEX_SHADER,'attribute vec2 pos; varying vec2 uv; uniform vec2 size,center; uniform vec3 angles; void main(){uv=pos*.5+.5; vec2 p=pos*size*.5; float z=p.y*sin(angles.x)-p.x*sin(angles.y); p*=cos(angles.yx); float c=cos(angles.z),s=sin(angles.z); p=mat2(c,s,-s,c)*p;float w=1.-z/max(1800.,length(size));gl_Position=vec4((center*w+p)/vec2(960.,-540.),0.,w);}');
 shader(gl.FRAGMENT_SHADER,'precision mediump float; varying vec2 uv;uniform sampler2D tex;void main(){gl_FragColor=texture2D(tex,uv);}');
 gl.linkProgram(program);gl.useProgram(program);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const loc=gl.getAttribLocation(program,'pos');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
 return {gl,canvas,u:n=>gl.getUniformLocation(program,n)}
}
function plane(o,z,w,h,base,dyn,paint){
 if(gpu===undefined)gpu=initGL();
 if(!gpu){note('Für X- und Y-Drehungen wird WebGL benötigt.');return false}
 const {gl,canvas,u}=gpu;
 let data=surfaces.get(base),key=JSON.stringify([w,h,o.text,o.font,o.color,o.size,o.i,o.p,o.d,dyn]);
 if(!data||data.key!==key){
 if(data)gl.deleteTexture(data.tex);
 const tex=gl.createTexture();data={key,tex};surfaces.set(base,data);gl.bindTexture(gl.TEXTURE_2D,tex);
 const src=document.createElement('canvas'),ratio=Math.min(1,2048/Math.max(w,h));src.width=Math.max(1,Math.round(w*ratio));src.height=Math.max(1,Math.round(h*ratio));
 const c=src.getContext('2d');c.translate(src.width/2,src.height/2);c.scale(src.width/w,src.height/h);paint(c);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 }
 gl.bindTexture(gl.TEXTURE_2D,data.tex);gl.clear(gl.COLOR_BUFFER_BIT);
 gl.uniform2f(u('size'),w*z.scale,h*z.scale);gl.uniform2f(u('center'),z.x-960,z.y-540);
 gl.uniform3f(u('angles'),z.axis==='x'?z.angle:0,z.axis==='y'?z.angle:0,o.r*rad);
 gl.drawArrays(gl.TRIANGLE_STRIP,0,4);ctx.drawImage(canvas,0,0);return true
}
function content(c,o,w,h,lt=null){
 if(o.d)return male110(c,o,w,h);
 if(o.p)return particles6(c,o,lt??2);
 if(o.i!=null)c.drawImage(assets[o.i].img,-w/2,-h/2,w,h);
 else{c.font=o.size+'px "'+fonts[o.font]+'"';c.textAlign='center';c.textBaseline='middle';c.fillStyle=o.color;if(lt!=null&&fx(o).letters!=='none')return letters6(c,o,fx(o),h,lt);o.text.split('\n').forEach((t,i)=>c.fillText(t,0,-h/2+o.size*1.2*(i+.5)))}
}
function paintItem(base,time,cam){
 if(time!=null&&(time<start53(base)-.000001||time>end53(base)+.000001))return;
 const key=time!=null&&keys53(base).length?point53(base,time):null;
 const o=key?{...base,x:base.x+key.x,y:base.y+key.y,r:base.r+key.r,opacity:key.a}:base;
 const [w,h]=dims(o);
 const z=time==null?{x:o.x,y:o.y,scale:1,angle:0,alpha:1,axis:'z'}:pose(o,time,w,h);
 if(key)z.scale*=key.s/100;if(!z.alpha)return;
 const f=fx(o),lt=time==null?null:Math.max(0,time-start53(base)),masks=z.masks||[];
 const glow=o.p||o.d?0:E.gluehen(f,lt),shine=o.p||o.d?null:E.glanz(f,lt);
 ctx.save();ctx.globalAlpha=o.opacity*.01*z.alpha;
 let zoom=1;
 if(cam&&f.depth){const k=E.kameraFuerTiefe(cam,f.depth);ctx.translate(960,540);ctx.rotate(-k.r*rad);ctx.scale(k.z,k.z);ctx.translate(-960-k.x,-540-k.y);zoom=k.z}
 const animated=!!o.p||(!o.d&&o.i==null&&f.letters!=='none'),dyn=animated||masks.length||shine!=null?JSON.stringify([animated?lt:0,masks,shine]):'';
 if(z.axis==='z'||!z.angle||!plane(o,z,w,h,base,dyn,c=>{clip6(c,masks,w,h);layer6(c,o,f,w,h,lt,0,shine,1)})){
 ctx.translate(z.x,z.y);ctx.rotate(o.r*rad+(z.axis==='z'?z.angle:0));ctx.scale(z.scale,z.scale);
 clip6(ctx,masks,w,h);layer6(ctx,o,f,w,h,lt,glow,shine,Math.abs(z.scale*zoom))
 }
 ctx.restore()
}
// Etappe 6.1 · Masken, Licht, Buchstaben und Partikel
function clip6(c,masks,w,h){
 for(const [mode,k] of masks){
 c.beginPath();
 for(const m of E.maske(mode,k,w,h)){
 if(m.rect)c.rect(...m.rect);
 else if(m.circle!=null)c.arc(0,0,Math.max(0,m.circle),0,2*Math.PI);
 else{const [R,q]=m.wedge;c.moveTo(0,0);c.arc(0,0,R,-Math.PI/2,-Math.PI/2+2*Math.PI*q);c.closePath()}
 }
 c.clip()
 }
}
const buf6=document.createElement('canvas'),tint6=document.createElement('canvas');
function layer6(c,o,f,w,h,lt,glow,shine,scale){
 if(!(glow>0)&&shine==null)return content(c,o,w,h,lt);
 const r=Math.min(2048/Math.max(w,h),Math.max(.25,scale)),W=Math.max(1,Math.ceil(w*r)),H=Math.max(1,Math.ceil(h*r));
 buf6.width=W;buf6.height=H;const b=buf6.getContext('2d');b.setTransform(W/w,0,0,H/h,W/2,H/2);content(b,o,w,h,lt);
 if(shine!=null){
 const g=E.glanzStreifen(f,shine,w,h),grad=b.createLinearGradient(g.x0,g.y0,g.x1,g.y1);
 grad.addColorStop(0,f.shineColor+'00');grad.addColorStop(.5,f.shineColor+'e6');grad.addColorStop(1,f.shineColor+'00');
 b.globalCompositeOperation='source-atop';b.fillStyle=grad;b.fillRect(-w/2,-h/2,w,h);b.globalCompositeOperation='source-over'
 }
 if(glow>0){
 tint6.width=W;tint6.height=H;const t=tint6.getContext('2d');t.drawImage(buf6,0,0);t.globalCompositeOperation='source-in';t.fillStyle=f.glowColor;t.fillRect(0,0,W,H);
 c.save();c.filter='blur('+(glow*scale).toFixed(2)+'px)';c.drawImage(tint6,-w/2,-h/2,w,h);c.drawImage(tint6,-w/2,-h/2,w,h);c.restore()
 }
 c.drawImage(buf6,-w/2,-h/2,w,h)
}
function letters6(c,o,f,h,lt){
 const lines=o.text.split('\n'),chars=lines.map(t=>Array.from(t)),n=chars.reduce((s,a)=>s+a.length,0);
 const st=E.buchstaben(f,n,lt,o.size),A=c.globalAlpha;let i=0;c.textAlign='left';
 lines.forEach((t,li)=>{
 const y=-h/2+o.size*1.2*(li+.5),x0=-c.measureText(t).width/2;let pre='';
 for(const ch of chars[li]){
 const s=st[i++],x=x0+c.measureText(pre).width,cw=c.measureText(ch).width;pre+=ch;
 if(s.a<=0||!ch.trim())continue;
 c.save();c.globalAlpha=A*s.a;c.translate(x+cw/2+s.dx,y+s.dy);if(s.r)c.rotate(s.r);if(s.s!==1)c.scale(s.s,s.s);c.fillText(ch,-cw/2,0);c.restore()
 }
 });
 c.textAlign='center'
}
function particles6(c,o,lt){
 const d=E.PARTIKEL[o.p.preset],A=c.globalAlpha;c.save();if(d.hell)c.globalCompositeOperation='lighter';
 for(const q of E.partikel(o.p,lt)){
 if(q.a<=.003)continue;c.globalAlpha=A*q.a;c.fillStyle=c.strokeStyle=q.c;
 if(d.form==='spark'){const v=Math.hypot(q.vx,q.vy)||1,l=q.s*3;c.lineWidth=q.s*.55;c.lineCap='round';c.beginPath();c.moveTo(q.x,q.y);c.lineTo(q.x-q.vx/v*l,q.y-q.vy/v*l);c.stroke()}
 else if(d.form==='rect'){c.save();c.translate(q.x,q.y);c.rotate(q.rot);c.scale(1,Math.cos(q.rot*1.7)||.01);c.fillRect(-q.s/2,-q.s*.3,q.s,q.s*.6);c.restore()}
 else if(d.form==='star'){const s=q.s/2;c.beginPath();c.moveTo(q.x,q.y-s);c.quadraticCurveTo(q.x,q.y,q.x+s,q.y);c.quadraticCurveTo(q.x,q.y,q.x,q.y+s);c.quadraticCurveTo(q.x,q.y,q.x-s,q.y);c.quadraticCurveTo(q.x,q.y,q.x,q.y-s);c.fill()}
 else if(d.form==='ring'){c.lineWidth=Math.max(1,q.s*.12);c.beginPath();c.arc(q.x,q.y,q.s/2,0,2*Math.PI);c.stroke();c.globalAlpha=A*q.a*.6;c.beginPath();c.arc(q.x-q.s*.18,q.y-q.s*.18,q.s*.09,0,2*Math.PI);c.fill()}
 else{c.beginPath();c.arc(q.x,q.y,q.s/2,0,2*Math.PI);c.fill();if(d.hell){c.globalAlpha=A*q.a*.25;c.beginPath();c.arc(q.x,q.y,q.s*1.6,0,2*Math.PI);c.fill()}}
 }
 c.restore()
}
