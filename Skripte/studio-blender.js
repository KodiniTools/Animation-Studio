// Kodini Animation Studio · Studio · Arbeitsfläche Blender im Vollbild
// Seit Etappe 13.3 eigene Datei (vorher Teil von studio.html). Geladen von studio.html in fester Reihenfolge.
// Etappe 12.0 · Blender: eigene Arbeitsfläche im Vollbild, wie Szeneneditor und Visualizer.
const frame120=$('blender120');
$('blender120btn').onclick=()=>{v.pause();if(!frame120.src)frame120.src='/blender';frame120.hidden=false;document.body.style.overflow='hidden';document.querySelector('main').inert=document.querySelector('header').inert=true;frame120.focus()};
addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==frame120.contentWindow)return;
 const file=e.data?.blender120,fertig=typeof file==='string'&&/^Blender-[\p{L}\p{N} ._()-]{1,60}-[a-f0-9]{8}\.mp4$/u.test(file);
 if(e.data!=='kodini-close'&&!fertig)return;
 frame120.hidden=true;document.body.style.overflow='';document.querySelector('main').inert=document.querySelector('header').inert=false;$('blender120btn').focus();
 // Etappe 12.1 · «Im Studio öffnen»: das fertige Video aus Blender in der Videothek zeigen.
 if(fertig){const p=catalog.find(x=>x.file===file)||register({id:'file:'+file,marks:[],hidden:false});drawCards();show(p);loadMeta(p)}
});
