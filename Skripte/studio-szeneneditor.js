// Kodini Animation Studio · Studio · Szeneneditor im Vollbild
// Seit Etappe 13.3 eigene Datei (vorher Teil von studio.html). Geladen von studio.html in fester Reihenfolge.
const frame51=$('visual51');
addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==frame51.contentWindow||!/^Kodini-(Szene|Film)-\d+-[a-f0-9]{6}\.mp4$/.test(e.data?.scene54))return;
 const file=e.data.scene54;
 const p=catalog.find(x=>x.file===file)||register({id:'file:'+file,marks:[],hidden:false});
 drawCards();show(p);loadMeta(p)
});
$('scene51').onclick=()=>{v.pause();if(!frame51.src)frame51.src='/szene';frame51.hidden=false;document.body.style.overflow='hidden';document.querySelector('main').inert=document.querySelector('header').inert=true;frame51.focus()};
addEventListener('message',e=>{if(e.origin===location.origin&&e.source===frame51.contentWindow&&e.data==='kodini-close'){
frame51.hidden=true;document.body.style.overflow='';document.querySelector('main').inert=document.querySelector('header').inert=false;$('scene51').focus()
}});
