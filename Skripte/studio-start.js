// Kodini Animation Studio · Studio · Start der Seite und Wechsel hell/dunkel
// Seit Etappe 13.3 eigene Datei (vorher Teil von studio.html). Geladen von studio.html in fester Reihenfolge.
start().catch(()=>{$('note').textContent='Bitte das Studio über Start.cmd starten.'});
const changeTheme=$('theme').onclick;
if(localStorage.getItem('hell')==='1')changeTheme();
$('theme').onclick=()=>{changeTheme();editor.refreshWaves();localStorage.setItem('hell',document.body.classList.contains('light')?'1':'0')};
