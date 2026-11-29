/* The Crossing, written for dextroverse.io. The page scrolls natively; a fixed WebGL canvas follows with a short lag and
   shows the camera frames rendered from our Blender world. Between two frames it shows a real in-between picture (each frame
   slid along the motion measured between them, flow.png), so a small scroll step moves the picture by that small step.
   The cloud sea and the sky move by themselves: a slow flow rolls
   them and two layers of light and shade drift across at different speeds. Play runs the story without scrolling.
   Without WebGL, with reduced motion, or when the frames fail, the stacked still pictures in the HTML are the page. */
// Header and the "Get a price" button, with reduced motion too: one header (light over the film, dark from the seam on), and
// the button stays on screen (header on desktop, bottom of the screen on phone) from the moment the form has scrolled away. The film
// plays without it (story first: mbk), so nothing sits on the pictures; it comes in with the part of the page about ordering.
(() => {
  const root = document.documentElement, hd = document.querySelector('.top.hd'), seam = document.querySelector('.seam'); if (!hd || !seam) return;
  const pf = document.getElementById('pf');
  const prim = [...document.querySelectorAll('.cpart .btn:not(.ghost)')].filter(e => !pf || !pf.contains(e));
  const set = () => {
    const r = seam.getBoundingClientRect(), H = innerHeight;
    hd.classList.toggle('lt', r.top + r.height * .12 > hd.offsetHeight);
    root.classList.toggle('dusk', r.top + r.height * .25 < H - 60);   // the phone button sits over ink from here on
    const f = pf && pf.getBoundingClientRect(), gone = r.bottom < H - 60;
    root.classList.toggle('dock', gone);                 // page colour behind the phone button once the film has gone
    const formIn = !!f && f.top < H + 480 && f.bottom > 80;           // gone (fade included) before the form's first field reaches it
    root.classList.toggle('quiet', prim.some(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.bottom > 0 && q.top < H; }));   // another primary button is on screen
    root.classList.toggle('cta-on', gone && !formIn);                 // not over the film: first shown once the form has passed
  };
  addEventListener('scroll', set, { passive: true }); addEventListener('resize', set); set(); window.__bar = set;
  // Get a price lands on the form; with a keyboard and mouse the idea box is ready to type in
  document.querySelectorAll('a[data-price]').forEach(a => a.addEventListener('click', () => {
    const t = document.getElementById('pf-p'); if (t && matchMedia('(hover:hover) and (pointer:fine)').matches) setTimeout(() => t.focus({ preventScroll: true }), 0);
  }));
})();
(() => {
  const root = document.documentElement, trip = document.querySelector('.trip'), seam = document.querySelector('.seam'), cap = trip && trip.querySelector('.cap');
  if (!trip || matchMedia('(prefers-reduced-motion: reduce)').matches || !window.createImageBitmap) return;
  const cv = trip.querySelector('canvas.gl'), gl = cv.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) return;

  // ---- shader: an in-between picture from two neighbour frames; cloud and mist (bright, grey pixels) roll in a slow flow and carry drifting light and shade.
  // Rock, people and the line of light stay exactly where the camera frame has them.
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;varying vec2 v;uniform sampler2D A,B,F;uniform float w,T,veil;uniform vec2 sc,of,asp,fi;uniform vec4 ft;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float f3(vec2 p){return (.5*n(p)+.25*n(p*2.03+vec2(1.7,9.2))+.125*n(p*4.12+vec2(5.3,2.8)))/.875;}
  float soft(vec3 c){float l=dot(c,vec3(.299,.587,.114)),s=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));return smoothstep(.70,.86,l)*(1.-smoothstep(.035,.09,s));}
  const vec3 L=vec3(.299,.587,.114);
  // a moved sample counts only where it is cloud too and about as bright as the pixel it replaces: a rock edge never travels into the mist
  float keep(vec3 c,float l0){return smoothstep(.5,1.,soft(c))*(1.-smoothstep(.025,.07,abs(dot(c,L)-l0)));}
  // the picture at w between frames A and B: A slid forward and B slid back along the motion f between them, then mixed.
  // Where one of them would come from outside its frame (the camera pans), the other one alone is shown.
  float in01(vec2 p){vec2 d=min(p,1.-p);return smoothstep(0.,.02,min(d.x,d.y));}
  vec3 fr(vec2 x,vec2 f){vec2 xa=x-w*f,xb=x+(1.-w)*f;float ib=w*in01(xb),k=(ib+1e-4*w)/((1.-w)*in01(xa)+ib+1e-4);
    return mix(texture2D(A,xa).rgb,texture2D(B,xb).rgb,k);}
  // The motion tiles are coarse (one value per ~30 px), and a person or the thread moves differently from the rock behind it. So each
  // pixel tries its four neighbour tiles' motions one by one: a motion that fits brings the same thing from A and from B, and counts;
  // one that brings two different things hardly counts. Where A and B still differ, the nearer frame is shown instead of both.
  vec2 fl(vec2 t){vec3 m=texture2D(F,ft.xy+t*ft.zw).rgb;return (m.rg*255.-128.)/127.*m.b;}
  vec4 cand(vec2 x,vec2 f,float bw){vec2 xa=x-w*f,xb=x+(1.-w)*f;float ia=in01(xa),ib=in01(xb),k=(w*ib+1e-4*w)/((1.-w)*ia+w*ib+1e-4);
    vec3 a=texture2D(A,xa).rgb,b=texture2D(B,xb).rgb,e=abs(a-b);float d=max(e.r,max(e.g,e.b))*ia*ib*step(1e-6,fi.x);
    k=mix(k,smoothstep(.4,.6,w),smoothstep(.06,.2,d));float wt=(bw+.001)*exp(-100.*d*d)+1e-6;return vec4(mix(a,b,k)*wt,wt);}
  void main(){vec2 u=of+v*sc,q=vec2(u.x*asp.x,u.y);
    vec2 TS=fi.x>0.?.5/fi:vec2(1.),tp=clamp(u*TS-.5,vec2(0.),TS-1.),i0=floor(tp),gg=tp-i0,i1=min(i0+1.,TS-1.);
    vec2 f00=fl((i0+.5)/TS),f10=fl((vec2(i1.x,i0.y)+.5)/TS),f01=fl((vec2(i0.x,i1.y)+.5)/TS),f11=fl((i1+.5)/TS),f=mix(mix(f00,f10,gg.x),mix(f01,f11,gg.x),gg.y);
    vec4 s4=cand(u,f00,(1.-gg.x)*(1.-gg.y))+cand(u,f10,gg.x*(1.-gg.y))+cand(u,f01,(1.-gg.x)*gg.y)+cand(u,f11,gg.x*gg.y);
    vec3 c0=s4.rgb/s4.a;float m0=soft(c0),l0=dot(c0,L);
    // drift: the cloud itself travels sideways, the near sea (low in the frame) faster than the far sky, in bands of different speed.
    // Two copies half a cycle apart are cross-faded, so the travel never has to jump back.
    vec2 dr=vec2(-.11,.012)*(.45+.9*f3(q*vec2(.8,2.2)+3.))*mix(.55,1.5,u.y)*m0;
    float p1=fract(T/14.),p2=fract(T/14.+.5),w1=1.-abs(2.*p1-1.);
    vec2 ua=u+dr*(p1-.5),ub=u+dr*(p2-.5);
    vec3 a=fr(ua,f),b=fr(ub,f);
    float k1=w1*keep(a,l0),k2=(1.-w1)*keep(b,l0);
    vec3 c=c0*(1.-k1-k2)+a*k1+b*k2;float m=m0;
    float d=.62*f3(q*vec2(.9,2.4)+vec2(-T*.016,T*.002))+.38*f3(q*vec2(2.1,5.2)+vec2(-T*.034,7.+T*.004))-.5;
    d*=m;
    c+=d>0.?(vec3(.995)-c)*d*2.2:(c-vec3(.66,.70,.76))*d*1.5;
    c=mix(c,vec3(.93,.94,.95),veil);
    gl_FragColor=vec4(c,1.);}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS); if (!vs || !fs) return;
  const pg = gl.createProgram(); gl.attachShader(pg, vs); gl.attachShader(pg, fs); gl.linkProgram(pg); if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) return;
  gl.useProgram(pg); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const pa = gl.getAttribLocation(pg, 'p'); gl.enableVertexAttribArray(pa); gl.vertexAttribPointer(pa, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ['A', 'B', 'F', 'w', 'T', 'veil', 'sc', 'of', 'asp', 'fi', 'ft'].forEach(k => U[k] = gl.getUniformLocation(pg, k)); gl.uniform1i(U.A, 0); gl.uniform1i(U.B, 1); gl.uniform1i(U.F, 3);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const mk = () => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b)); return t; };
  // the motion between neighbour frames: one small tile per pair in one picture (flow.png). Until it has arrived, or if it
  // never does, the tile is "no motion": the two frames are simply mixed and the picture settles on whole frames, as before.
  const FT = { d: [16, 18], m: [24, 12] }, ftex = mk(); let flowOn = false;
  const noFlow = () => { flowOn = false; gl.uniform2f(U.fi, 0, 0); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, ftex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 0, 255])); };
  function flow() {
    if (flowOn || lite || dead) return; const g = gen, [c, r] = FT[view];
    // img.decode(): the picture is decoded off the page's own thread, so its arrival never holds up a frame
    const im = new Image(); im.src = `/media/journey/crossing/${view}/flow.png?v=2`; im.decode().then(() => {
      if (g !== gen || dead) return;
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, ftex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.uniform2f(U.fi, .5 * c / im.naturalWidth, .5 * r / im.naturalHeight); flowOn = true; kick();
    }).catch(() => {});
  }
  noFlow(); root.classList.add('film');

  const scr = [...trip.querySelectorAll('.scr')], REST = trip.dataset.rest.split(',').map(Number), CUT = +(trip.dataset.cut || -1);
  const VIN = 28, VOUT = 40;   // veil reach in source frames each side of the cut (rests at 216 and 288 stay clear)
  const CAP = 18;              // camera frames kept on the GPU, the ones nearest the camera
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = x => (x = clamp(x, 0, 1)) * x * (3 - 2 * x);
  // each frame goes to the GPU once, when it is decoded, at most one per tick; drawing only binds two of them
  let awake = false, started = 0, view, N, blobs = [], tx = new Map(), pool = [], pend = new Set(), ready = [], queue = [], busy = 0, gen = 0, fails = 0, dead = false, fw = 0, fh = 0, lite = false;
  const url = i => `/media/journey/crossing/${view}/${String(i).padStart(3, '0')}.webp`;
  function pick() {
    const v = innerWidth / innerHeight < .8 ? 'm' : 'd'; if (v === view) return; view = v; N = +trip.dataset['n' + v]; gen++;
    blobs = new Array(N); tx.forEach(t => pool.push(t)); tx.clear(); ready.forEach(r => r.b.close()); ready = []; pend.clear(); const seen = new Set(); queue = [];
    for (const st of [12, 6, 3, 1]) for (let i = 0; i < N; i += st) if (!seen.has(i)) { seen.add(i); queue.push(i); }   // coarse first: a frame every 12, then fill in
    lite = !!(navigator.connection && navigator.connection.saveData); if (lite) queue = queue.filter(i => i % 3 === 0);
    noFlow(); if (awake) flow();
  }
  function quit() {   // frames missing: back to the stacked pictures
    if (dead) return; dead = true; gen++; stop(); root.classList.remove('film', 'live'); if (cap) cap.removeAttribute('style'); boxes.forEach(b => b.removeAttribute('style')); if (window.__bar) window.__bar();
  }
  // Frames arrive for where the camera is: a coarse set for the whole trip (one in 12), and every frame from a little behind
  // the camera to one travel ahead. A visitor who stops at screen 2 never downloads screens 4 to 6.
  let pumpAt = -1e9;
  function pump() {
    pumpAt = cur;
    while (busy < 4 && queue.length && (awake || started < 4)) {   // first view: four frames until the visitor moves
      let j = -1, j0 = -1, best = 15;
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q]; if (i % 12 && (i < cur - 40 || i > cur + 90)) continue;
        if (j0 < 0) j0 = q; const d = Math.abs(i - cur); if (d < best) { best = d; j = q; }
      }
      if (j < 0) j = j0;   // nothing close waits: keep the coarse order
      if (j < 0) return;
      started++; const i = queue.splice(j, 1)[0], g = gen; busy++;
      fetch(url(i)).then(r => r.ok ? r.blob() : null).then(b => { if (g !== gen) return; if (b) blobs[i] = b; else throw 0; })
        .catch(() => { if (g === gen && ++fails >= 4) quit(); }).finally(() => { busy--; if (!dead) pump(); });
    }
  }
  function want(i) {
    if (i < 0 || i >= N || tx.has(i) || pend.has(i) || !blobs[i]) return; const g = gen; pend.add(i);
    createImageBitmap(blobs[i], { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(b => { if (g !== gen) return b.close(); ready.push({ i, b }); kick(); })
      .catch(() => pend.delete(i));
  }
  function upload() {   // the decoded frame nearest the camera goes to the GPU
    if (!ready.length) return false; let j = 0; for (let q = 1; q < ready.length; q++) if (Math.abs(ready[q].i - cur) < Math.abs(ready[j].i - cur)) j = q;
    const { i, b } = ready.splice(j, 1)[0]; pend.delete(i);
    if (tx.size >= CAP) { let far = -1, fd = -1; for (const k of tx.keys()) { const d = Math.abs(k - cur); if (d > fd) { fd = d; far = k; } }
      if (fd <= Math.abs(i - cur)) { b.close(); return true; } pool.push(tx.get(far)); tx.delete(far); }
    const t = pool.pop() || mk(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b);
    fw = b.width; fh = b.height; b.close(); tx.set(i, t); return true;
  }
  const near = i => { for (let d = 0; d < N; d++) { if (tx.has(i - d)) return i - d; if (tx.has(i + d)) return i + d; } return -1; };

  // ---- scroll -> camera: the camera eases out of each screen and into the next, a short lag takes the steps out of a mouse wheel
  let SH = 1, seamY = 0, target = 0, t = 0, cur = 0, pcur = 0, disp = 0, last = 0, raf = 0, frames = 0, fpsT = 0, fps = 0, clk = 0;
  function measure() { pick(); SH = scr[0].offsetHeight; seamY = seam ? seam.offsetTop : 1e9; size(); }
  function size() {   // never more pixels than the camera frames hold
    const r = Math.min(devicePixelRatio || 1, 1.5, (view === 'm' ? 640 : 2048) / innerWidth);
    cv.width = Math.round(innerWidth * r); cv.height = Math.round(cv.clientHeight * r); gl.viewport(0, 0, cv.width, cv.height);
  }
  const read = () => { target = clamp((scrollY - trip.offsetTop) / SH, 0, REST.length - 1); };
  const frameAt = x => { const k = Math.min(Math.floor(x), REST.length - 2), p = ease((x - k - .05) / .9); return REST[k] + p * (REST[k + 1] - REST[k]); };

  // ---- words: one screen's words are always up, in their zone at the top. They change halfway between two screens with a
  // short fade (CSS, about 0.3 s), so the next line is readable before the camera arrives. Nothing here follows touch or hover.
  const boxes = scr.map(s => s.querySelector('.t')); let on = -1, lsf = -1, lcf = -1;
  function text() {
    let k = on; if (on < 0 || Math.abs(target - on) > .53) k = clamp(Math.round(target), 0, boxes.length - 1);   // from the scroll itself, not the eased camera: the words lead the picture
    if (k !== on) {
      on = k; boxes.forEach((b, i) => b.classList.toggle('on', i === k));
      cv.setAttribute('aria-label', scr[k].dataset.alt);
    }
    // the last screen's words leave only when the seam's ink is about to reach them; the caption leaves as the seam rises under it
    const top = (seamY - scrollY) / innerHeight, sf = clamp((top - .38) / .27, 0, 1), cf = clamp((top - .82) / .16, 0, 1);
    if (sf !== lsf) { lsf = sf; boxes[boxes.length - 1].style.opacity = sf < 1 ? sf.toFixed(3) : ''; }
    if (cf !== lcf && cap) { lcf = cf; cap.style.opacity = cf < 1 ? cf.toFixed(3) : ''; }
  }

  // ---- Play: the story runs by itself. The page scrolls at a reading pace: it rests on each screen, travels to the next, and
  // ends on the form. Any wheel, touch, key, click or other scroll hands the page back to the visitor; Pause stops it.
  const DWELL = 3.4, TRAVEL = 4.2; let auto = null;
  const loaded = (a, b) => { for (let i = Math.ceil(a / 3) * 3; i <= b; i += 3) if (!blobs[i]) return false; return true; };
  function play() {
    if (auto || dead || root.classList.contains('alive-paused') || scrollY > trip.offsetTop + trip.offsetHeight - 4) return;
    wake(); auto = { y: scrollY, hold: .4, seg: null, wait: 0 }; root.classList.add('playing'); kick();
  }
  function stop() { if (!auto) return; auto = null; root.classList.remove('playing'); }
  function step(dt) {
    if (Math.abs(scrollY - auto.y) > 4) return stop();   // the page was moved by someone else
    if (!auto.seg) {
      if (auto.hold > 0) { auto.hold -= dt; return; }
      const k = Math.floor((scrollY - trip.offsetTop) / SH + .01), end = document.getElementById('casual');
      if (k >= REST.length - 1) {
        const y1 = end ? end.getBoundingClientRect().top + scrollY : scrollY; if (y1 - scrollY < 4) return stop();
        auto.seg = { y0: scrollY, y1, d: 3, p: 0, end: true };
      } else {
        if (!loaded(REST[k], REST[k + 1]) && (auto.wait += dt) < 8) return;   // frames still arriving: stay on this screen
        const y1 = trip.offsetTop + (k + 1) * SH; auto.wait = 0; auto.seg = { y0: scrollY, y1, d: Math.max(1.2, TRAVEL * (y1 - scrollY) / SH), p: 0 };
      }
    }
    const s = auto.seg; s.p = Math.min(1, s.p + dt / s.d);
    auto.y = s.y0 + (s.y1 - s.y0) * (s.end ? ease(s.p) : s.p); scrollTo({ top: auto.y, behavior: 'instant' });
    if (s.p >= 1) { auto.seg = null; auto.hold = DWELL; if (s.end) stop(); }
  }

  function tick(now) {
    raf = 0; if (dead) return; const dt = clamp((now - last) / 1000, .001, .1); last = now;   // never 0: the first frame's time can be earlier than the kick
    if (auto) step(dt); read();
    if (!root.classList.contains('alive-paused')) clk += dt * 1000;   // Pause motion stops the clouds; scroll still moves the camera
    const P = window.__tclock != null ? window.__tclock : clk;       // __tclock: recordings set the cloud clock by hand
    t += (target - t) * (1 - Math.exp(-dt / .24)); if (Math.abs(target - t) < .0005) t = target;
    cur = frameAt(t); if (Math.abs(cur - pumpAt) > 6) pump();
    // the picture follows the camera exactly: every position has its in-between picture. Without the motion tiles neighbour
    // frames can only be mixed, so there, slow or still, the picture settles on one whole frame and nothing shows double
    const sp = Math.abs(cur - pcur) / dt, s = flowOn ? 0 : clamp(1 - (sp - 2) / 6, 0, 1), goal = cur + (Math.round(cur) - cur) * s; pcur = cur;
    disp += (goal - disp) * (1 - Math.exp(-dt / .09)); if (Math.abs(goal - disp) < .002) disp = goal;
    let a = clamp(Math.floor(disp), 0, N - 1), w = disp - a;
    for (let k = -1; k < 7; k++) want(a + (target >= t ? k : -k)); want(a + 1);
    if (upload() && !tx.has(a)) upload();
    if (!tx.has(a)) { const n = near(a); if (n >= 0) { a = n; w = 0; } else a = -1; }
    if (a >= 0) {
      const b = w > .01 && tx.has(a + 1) ? a + 1 : a; if (b === a) w = 0;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.get(a)); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tx.get(b));
      const ca = cv.width / cv.height, fa = fw / fh, sx = ca > fa ? 1 : ca / fa, sy = ca > fa ? fa / ca : 1;   // cover fit
      gl.uniform2f(U.sc, sx, sy); gl.uniform2f(U.of, (1 - sx) / 2, (1 - sy) / 2); gl.uniform2f(U.asp, fa, 1);
      gl.uniform1f(U.w, w); gl.uniform1f(U.T, P / 1000); const [fc, fr] = FT[view]; gl.uniform4f(U.ft, (a % fc) / fc, Math.floor(a / fc) / fr, 1 / fc, 1 / fr);
      gl.uniform1f(U.veil, CUT < 0 ? 0 : .94 * (1 - ease(Math.abs(disp - CUT + .5) / (disp < CUT - .5 ? VIN : VOUT))));   // screen 6 is another place: the camera passes through mist there
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (!root.classList.contains('live')) root.classList.add('live');
    }
    text(); frames++; if (now - fpsT > 1000) { fps = frames * 1000 / (now - fpsT); frames = 0; fpsT = now; }
    // the loop runs only while the trip is on screen (or Play is running) and the tab is visible: the clouds move even when nobody scrolls
    if ((auto || scrollY < trip.offsetTop + trip.offsetHeight) && !document.hidden) raf = requestAnimationFrame(tick);
  }
  const kick = () => { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const wake = () => { if (!awake) { awake = true; pump(); flow(); } };
  addEventListener('scroll', () => { if (scrollY > 4) wake(); kick(); }, { passive: true });
  ['keydown', 'pointerdown', 'touchstart', 'wheel'].forEach(e => addEventListener(e, wake, { passive: true }));
  ['keydown', 'mousedown', 'touchstart', 'wheel'].forEach(e => addEventListener(e, ev => {
    if (auto && !(ev.target.closest && ev.target.closest('[data-alive-pause],[data-play],#dx-pause'))) stop();
  }, { passive: true }));
  addEventListener('visibilitychange', kick);
  addEventListener('resize', () => { if (dead) return; measure(); kick(); });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); quit(); });
  // Play motion (header or diagram button) and "Play the story" start the story; Pause motion stops it
  let wasPaused = root.classList.contains('alive-paused');
  new MutationObserver(() => { const p = root.classList.contains('alive-paused'); if (p === wasPaused) return; wasPaused = p; if (p) stop(); else play(); kick(); })
    .observe(root, { attributes: true, attributeFilter: ['class'] });
  const pb = trip.querySelector('[data-play]');
  if (pb) pb.addEventListener('click', () => { if (root.classList.contains('alive-paused') && window.Alive) window.Alive.pause(false); else play(); });

  measure(); read(); t = target; cur = pcur = disp = frameAt(t); text(); pump(); kick();
  window.__trip = { get t() { return t; }, get have() { return blobs.filter(Boolean).length; }, get N() { return N; }, get fps() { return fps; }, get frame() { return disp; }, get view() { return view; },
    get auto() { return !!auto; }, get gpu() { return tx.size; }, get flow() { return flowOn; }, play, stop };
})();
