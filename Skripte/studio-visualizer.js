// Kodini Animation Studio · Studio · Audio Visualizer im Vollbild
// Seit Etappe 13.3 eigene Datei (vorher Teil von studio.html). Geladen von studio.html in fester Reihenfolge.
// Etappe 7.2 · Audio Visualizer: eigene Seite im Vollbild, wie der Szeneneditor.
const frame70=$('visual70');
$('visual70btn').onclick=()=>{v.pause();if(!frame70.src)frame70.src='/visualizer';frame70.hidden=false;document.body.style.overflow='hidden';document.querySelector('main').inert=document.querySelector('header').inert=true;frame70.focus()};
addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==frame70.contentWindow)return;
 if(e.data==='kodini-close'){frame70.hidden=true;document.body.style.overflow='';document.querySelector('main').inert=document.querySelector('header').inert=false;$('visual70btn').focus();return}
 if(!/^Kodini-Visualizer-\d+-[a-f0-9]{6}\.mp4$/.test(e.data?.visualizer70))return;
 const file=e.data.visualizer70;
 const p=catalog.find(x=>x.file===file)||register({id:'file:'+file,marks:[],hidden:false});
 drawCards();show(p);loadMeta(p)
});
