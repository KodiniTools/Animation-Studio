import React from 'react';
import {createRoot} from 'react-dom/client';
import {clock} from './vorschau';
import {KodiniIntro} from './Vorlagen/KodiniIntro';
import {KodiniGSAP} from './Vorlagen/KodiniGSAP';
import {Kodini3D} from './Vorlagen/Kodini3D';
const map={KodiniIntro,KodiniGSAP,Kodini3D};
const host=document.getElementById('live4');
const surface=document.createElement('div');
surface.style.cssText='position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;text-align:left;overflow:hidden';
const shadow=host.attachShadow({mode:'open'});
const css=document.createElement('style');css.textContent='canvas{width:100%!important;height:100%!important}';shadow.append(css);
shadow.append(surface);
new ResizeObserver(()=>surface.style.transform='scale('+host.clientWidth/1920+')').observe(host);
const root=createRoot(surface,{onUncaughtError:()=>window.liveFail()});
window.drawLive=(p)=>{
 if(!p){root.render(null);return}
 const Comp=map[p.id],n=p.seconds*30;
 root.render(<clock.Provider value={{frame:Math.round(p.pos*(n-1)),width:1920,height:1080,fps:30,durationInFrames:n}}><Comp {...p}/></clock.Provider>)
}
