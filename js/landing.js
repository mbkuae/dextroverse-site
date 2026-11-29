/* Landing: example tiles fill the idea box in the hero and mark the chosen tile. */
(function(){
var p=document.getElementById('pf-p'),tiles=[].slice.call(document.querySelectorAll('button.tile[data-t]'));
tiles.forEach(function(c){c.addEventListener('click',function(){if(!p)return;p.value=c.dataset.t;p.dispatchEvent(new Event('input'));p.focus();tiles.forEach(function(x){x.setAttribute('aria-pressed',x===c)})})});
})();
