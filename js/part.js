/* Concept part page: the choices and the visitor's own words become the sentence sent to the app. */
(function(){
var f=document.getElementById('part'),more=document.getElementById('more'),sum=document.getElementById('sum'),p=document.getElementById('prompt'),cap=document.getElementById('cap');
if(!f)return;
function val(n){var e=f.querySelector('input[name='+n+']:checked');return e?e.value:''}
function upd(){var t=val('thickness'),c=val('colour'),m=more.value.trim().replace(/\s+/g,' '),s=f.dataset.words+(t?', '+t+' mm thick':'')+', in '+c.toLowerCase()+'.'+(m?' '+m:'');
 sum.textContent=s;p.value=s;if(cap&&t)cap.textContent=', '+t+' mm thick'}
f.addEventListener('input',upd);f.addEventListener('change',upd);
addEventListener('pageshow',upd);upd();
})();
