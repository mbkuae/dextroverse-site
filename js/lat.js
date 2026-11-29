/* Lattice backgrounds: one video plays at a time, lazy, paused offscreen, 3 loops then stop, shared pause control. */
(function(){
var rm=matchMedia('(prefers-reduced-motion:reduce)'),els=[].slice.call(document.querySelectorAll('.lat[data-lat]')),
 still=/[?&]still/.test(location.search),sd=!!(navigator.connection&&navigator.connection.saveData),paused=document.documentElement.classList.contains('alive-paused');
var ratios=new Map(),pb=document.querySelector('[data-alive-pause]');
if(pb){var pl=pb.querySelector('.pl');var lab=function(){var w=pb.getAttribute('aria-pressed')==='true'?'Play':'Pause';if(pl)pl.innerHTML=w+'<span class="pm"> motion</span>';pb.setAttribute('aria-label',w+' motion')};lab();new MutationObserver(lab).observe(pb,{attributes:true,attributeFilter:['aria-pressed']})}
if(sd||still)document.documentElement.classList.add('lat-off');
if(!els.length||still||sd)return;
function prep(el){var v=el.querySelector('video');if(v.dataset.ready)return v;v.dataset.ready='1';var b='/media/lat/'+el.dataset.lat+'-';
 if(innerWidth<700){v.src=b+'360.mp4'}else{[['720.webm','video/webm'],['720.mp4','video/mp4']].forEach(function(s){var e=document.createElement('source');e.src=b+s[0];e.type=s[1];v.appendChild(e)})}
 v.loop=true;v.dataset.n='0';var last=0;
 v.addEventListener('playing',function(){el.classList.add('on')});
 v.addEventListener('timeupdate',function(){if(v.currentTime+.5<last){var n=+v.dataset.n+1;v.dataset.n=n;if(n>=3)v.loop=false}last=v.currentTime});
 v.load();return v}
function best(){var b=null,r=0;els.forEach(function(e){var x=ratios.get(e)||0;if(x>r){r=x;b=e}});return b}
function sync(){var b=document.hidden?null:best();els.forEach(function(e){var v=e.querySelector('video');if(e!==b||paused||rm.matches){if(v.dataset.ready&&!v.paused)v.pause()}});
 if(b&&!paused&&!rm.matches){var v=prep(b);if(v.ended||(!v.loop&&+v.dataset.n>=3))return;var p=v.play();if(p)p.catch(function(){})}}
var io=new IntersectionObserver(function(es){es.forEach(function(e){ratios.set(e.target,e.isIntersecting?e.intersectionRatio+.001:0)});sync()},{threshold:[0,.1,.25,.5,.75,1],rootMargin:'200px 0px'});
els.forEach(function(e){io.observe(e)});
new MutationObserver(function(){var p=document.documentElement.classList.contains('alive-paused');if(p===paused)return;paused=p;if(!p)els.forEach(function(e){var v=e.querySelector('video');if(v.dataset.ready){v.dataset.n='0';v.loop=true}});sync()}).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
document.addEventListener('visibilitychange',sync);
(rm.addEventListener?rm.addEventListener('change',sync):rm.addListener(sync));
})();
