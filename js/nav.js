/* Menu button, Escape to close, current page mark. */
(function(){
var b=document.querySelector('.menu-btn'),n=document.getElementById('nav');
if(b&&n){b.addEventListener('click',function(){var o=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',o);n.dataset.open=o});
n.addEventListener('click',function(e){if(e.target.closest('a')&&b.getAttribute('aria-expanded')==='true')b.click()});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&b.getAttribute('aria-expanded')==='true'){b.click();b.focus()}})}
var k=/^\/(clickers|shop)\//.test(location.pathname)?'shop':null; /* clickers and the part pages sit under Shop (mbk 11-14) */
if(k){var a=document.querySelector('[data-nav='+k+']');if(a)a.setAttribute('aria-current','page')}
})();
