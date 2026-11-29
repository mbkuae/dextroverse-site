/* The Crossing, written for dextroverse.io. The page scrolls natively; a fixed WebGL canvas follows with a soft lag and
   shows the camera frames rendered from our Blender world. Each frame carries depth in its alpha, so the mist and sky can
   drift by themselves (10 s seamless loop) in front of far things only. Without WebGL, with reduced motion, or when the
   frames fail, the stacked still pictures in the HTML are the page. */
// one header on /: light (.lt) over the film, C's dark style once the seam's darker part (from 30% down) reaches it. Runs with reduced motion too.
(() => {
  const hd = document.querySelector('.top.hd'), seam = document.querySelector('.seam'); if (!hd || !seam) return;
  const set = () => { const r = seam.getBoundingClientRect(); hd.classList.toggle('lt', r.top + r.height * .3 > hd.offsetHeight); };
  addEventListener('scroll', set, { passive: true }); addEventListener('resize', set); set();
})();
(() => {
  const root = document.documentElement, trip = document.querySelector('.trip'), seam = document.querySelector('.seam'), cap = trip && trip.querySelector('.cap');
  if (!trip || matchMedia('(prefers-reduced-motion: reduce)').matches || !window.createImageBitmap) return;
  const cv = trip.querySelector('canvas.gl'), gl = cv.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) return;

  // ---- shader: mix of two neighbour frames, then mist that moves by itself, weighted by depth (alpha = log metres, 1 = sky)
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;varying vec2 v;uniform sampler2D A,B;uniform float w,ph,amt,sky,veil;uniform vec2 sc,of,asp;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float s=0.,a=.5;for(int k=0;k<5;k++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s/.97;}
  // seamless loop: two copies of the field, half a loop apart, cross-faded with their spread kept constant (no pulse at the seam)
  float loopf(vec2 q,vec2 vel){float a=fb(q+vel*ph)-.5,b=fb(q+vel*(ph-1.)+vec2(31.,17.))-.5;float x=1.-ph,y=ph;return (a*x+b*y)/sqrt(x*x+y*y);}
  void main(){vec2 u=of+v*sc;vec4 a=texture2D(A,u),b=texture2D(B,u);vec3 c=mix(a.rgb,b.rgb,w);float d=mix(a.a,b.a,w);
    vec2 q=vec2(u.x*asp.x,u.y);
    float m=.65*loopf(q*vec2(1.6,4.2),vec2(.9,0.))+.35*loopf(q*vec2(3.4,7.),vec2(1.6,.05));
    float far=smoothstep(.38,.86,d)*(1.-step(.996,d));
    float s=step(.996,d)*smoothstep(.0,.55,1.-u.y);
    float cl=loopf(q*vec2(1.1,3.),vec2(.55,0.));
    vec3 mc=vec3(.918,.933,.945);
    c+=(mc-c)*clamp(amt*far*m*2.2,-.12,.3);
    c+=(vec3(.97,.975,.98)-c)*clamp(sky*s*cl*1.8,-.06,.16);
    c=mix(c,vec3(.93,.94,.95),veil);
    gl_FragColor=vec4(c,1.);}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS); if (!vs || !fs) return;
  const pg = gl.createProgram(); gl.attachShader(pg, vs); gl.attachShader(pg, fs); gl.linkProgram(pg); if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) return;
  gl.useProgram(pg); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const pa = gl.getAttribLocation(pg, 'p'); gl.enableVertexAttribArray(pa); gl.vertexAttribPointer(pa, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ['A', 'B', 'w', 'ph', 'amt', 'sky', 'veil', 'sc', 'of', 'asp'].forEach(k => U[k] = gl.getUniformLocation(pg, k)); gl.uniform1i(U.A, 0); gl.uniform1i(U.B, 1);
  const tex = [0, 1].map(k => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b)); return t; });
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  root.classList.add('film');

  const scr = [...trip.querySelectorAll('.scr')], REST = trip.dataset.rest.split(',').map(Number), CUT = +(trip.dataset.cut || -1), LOOP = 10;
  const VIN = 28, VOUT = 40;   // veil reach in source frames each side of the cut (rests at 216 and 288 stay clear)
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = x => (x = clamp(x, 0, 1)) * x * (3 - 2 * x);
  let awake = false, started = 0, view, N, blobs = [], bmp = new Map(), pend = new Set(), queue = [], busy = 0, gen = 0, fails = 0, dead = false, has = [-1, -1], fw = 0, fh = 0;
  const url = i => `/media/journey/crossing/${view}/${String(i).padStart(3, '0')}.webp`;
  function pick() {
    const v = innerWidth / innerHeight < .8 ? 'm' : 'd'; if (v === view) return; view = v; N = +trip.dataset['n' + v]; gen++;
    blobs = new Array(N); bmp.forEach(b => b.close()); bmp.clear(); pend.clear(); has = [-1, -1]; const seen = new Set(); queue = [];
    for (const st of [12, 6, 3, 1]) for (let i = 0; i < N; i += st) if (!seen.has(i)) { seen.add(i); queue.push(i); }   // coarse first: a frame every 12, then fill in
    if (navigator.connection && navigator.connection.saveData) queue = queue.filter(i => i % 3 === 0);
  }
  function quit() {   // frames missing: back to the stacked pictures
    if (dead) return; dead = true; gen++; root.classList.remove('film', 'live'); if (cap) cap.removeAttribute('style'); scr.forEach(s => s.querySelectorAll('[style]').forEach(e => e.removeAttribute('style')));
  }
  function pump() {
    while (busy < 4 && queue.length && (awake || started < 4)) {   // first view: four frames until the visitor moves
      started++;
      let j = 0, best = 1e9; for (let q = 0; q < Math.min(queue.length, 40); q++) { const d = Math.abs(queue[q] - cur); if (d < best) { best = d; j = q; } }
      if (best > 14) j = 0;   // nothing close waits: keep the coarse order
      const i = queue.splice(j, 1)[0], g = gen; busy++;
      fetch(url(i)).then(r => r.ok ? r.blob() : null).then(b => { if (g !== gen) return; if (b) blobs[i] = b; else throw 0; })
        .catch(() => { if (g === gen && ++fails >= 4) quit(); }).finally(() => { busy--; if (!dead) pump(); });
    }
  }
  function want(i) {
    if (i < 0 || i >= N || bmp.has(i) || pend.has(i) || !blobs[i]) return; const g = gen; pend.add(i);
    createImageBitmap(blobs[i], { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(b => { pend.delete(i); if (g !== gen) return b.close(); bmp.set(i, b);
      if (bmp.size > 14) { let far = -1, fd = -1; for (const k of bmp.keys()) { const d = Math.abs(k - cur); if (d > fd && k !== has[0] && k !== has[1]) { fd = d; far = k; } } bmp.get(far).close(); bmp.delete(far); } })
      .catch(() => pend.delete(i));
  }
  const near = i => { for (let d = 0; d < N; d++) { if (bmp.has(i - d)) return i - d; if (bmp.has(i + d)) return i + d; } return -1; };
  function up(k, i) { if (has[k] === i) return; const b = bmp.get(i); gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, tex[k]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); has[k] = i; fw = b.width; fh = b.height; }

  // ---- scroll -> camera: each screen rests a little, then the camera travels to the next
  let SH = 1, target = 0, t = 0, cur = 0, last = 0, raf = 0, frames = 0, fpsT = 0, fps = 0, clk = 0;
  function measure() { pick(); SH = scr[0].offsetHeight; size(); }
  function size() { const r = Math.min(devicePixelRatio || 1, 1.5); cv.width = Math.round(innerWidth * r); cv.height = Math.round(cv.clientHeight * r); gl.viewport(0, 0, cv.width, cv.height); }
  const read = () => { target = clamp((scrollY - trip.offsetTop) / SH, 0, REST.length - 1); };
  const frameAt = x => { const k = Math.min(Math.floor(x), REST.length - 2), p = ease((x - k - .12) / .76); return REST[k] + p * (REST[k + 1] - REST[k]); };

  // ---- headlines: one span per drawn line; lines fill from pale to ink one after another as they rise; the line under follows
  const heads = scr.map(s => s.querySelector('h1,h2'));
  const phone = matchMedia('(max-aspect-ratio: 4/5)');
  function lines() {
    heads.forEach(h => {
      const words = (h.dataset.t = h.dataset.t || h.textContent).split(' '); h.setAttribute('aria-label', h.dataset.t);
      const br = +h.dataset.br || 0, cut = br && phone.matches;   // data-br: phone break after word n, as on the approved still
      h.innerHTML = words.map((w, i) => `<span aria-hidden="true">${w}</span>` + (cut && i === br - 1 ? '<br>' : '')).join(' ');
      const rows = []; h.querySelectorAll('span').forEach(s => { const y = s.offsetTop; let r = rows.find(r => Math.abs(r.y - y) < 4); if (!r) rows.push(r = { y, w: [] }); r.w.push(s.textContent); });
      h.innerHTML = rows.map(r => `<span class="ln" aria-hidden="true">${r.w.join(' ')}</span>`).join(' ');
    });
  }
  // words stay in their zone (fixed, where every rest frame is clear) and show only while the camera rests on their screen:
  // they fade out before the camera moves and fill in line by line when it arrives (master flags 11-27: words over the scene mid-scroll)
  const arr = heads.map(() => 0);
  // screen 6 words and the caption fade out while the seam's clear top rises into the lower third, before any dark reaches them
  let sf = 1;
  function text(now) {
    sf = seam ? 1 - ease((innerHeight - seam.getBoundingClientRect().top) / (.3 * innerHeight)) : 1; if (cap) cap.style.opacity = sf.toFixed(3);
    heads.forEach((h, k) => {
      const box = h.parentElement, o = clamp(1 - (Math.abs(t - k) - .04) / .14, 0, 1) * (k === heads.length - 1 ? sf : 1);
      if (o > .5 && !arr[k]) arr[k] = now; if (o === 0) arr[k] = 0;
      box.style.opacity = o.toFixed(3); box.style.visibility = o ? 'visible' : 'hidden';
      const s = arr[k] ? (now - arr[k]) / 1000 : 0;
      h.querySelectorAll('.ln').forEach((l, i) => l.style.setProperty('--f', (.16 + .84 * ease((s - .15 - i * .28) / .7)).toFixed(3)));
      const p = h.nextElementSibling; if (p) p.style.setProperty('--pf', ease((s - .9) / .6).toFixed(3));
    });
  }

  function tick(now) {
    raf = 0; if (dead) return; const T = window.__tclock != null ? window.__tclock : now;   // __tclock: recordings set the loop clock by hand
    const dt = clamp((now - last) / 1000 || .016, 0, .1); last = now; read();
    if (!root.classList.contains('alive-paused')) clk += dt * 1000;   // Pause motion (header) stops the mist and sky; scroll still moves the camera
    const P = window.__tclock != null ? T : clk;
    t += (target - t) * (1 - Math.exp(-dt / .45)); if (Math.abs(target - t) < .0005) t = target;
    cur = frameAt(t); let a = Math.floor(cur), w = cur - a;
    for (let k = -1; k < 6; k++) want(a + (target >= t ? k : -k)); want(a + 1);
    if (!bmp.has(a)) { const n = near(a); if (n >= 0) { a = n; w = 0; } else a = -1; }
    if (a >= 0) {
      const b = w > .01 && bmp.has(a + 1) ? a + 1 : a; if (b === a) w = 0;
      up(0, a); up(1, b);
      const ca = cv.width / cv.height, fa = fw / fh, sx = ca > fa ? 1 : ca / fa, sy = ca > fa ? fa / ca : 1;   // cover fit
      gl.uniform2f(U.sc, sx, sy); gl.uniform2f(U.of, (1 - sx) / 2, (1 - sy) / 2); gl.uniform2f(U.asp, fa, 1);
      gl.uniform1f(U.w, w); gl.uniform1f(U.ph, ((P / 1000) % LOOP) / LOOP); gl.uniform1f(U.amt, view === 'm' ? .11 : .14); gl.uniform1f(U.sky, .1);
      gl.uniform1f(U.veil, CUT < 0 ? 0 : .94 * (1 - ease(Math.abs(cur - CUT + .5) / (cur < CUT - .5 ? VIN : VOUT))));   // screen 6 is another place: the camera passes through mist there
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (!root.classList.contains('live')) root.classList.add('live');
      const k = clamp(Math.round(t), 0, scr.length - 1); if (cv.getAttribute('aria-label') !== scr[k].dataset.alt) cv.setAttribute('aria-label', scr[k].dataset.alt);
    }
    text(T); frames++; if (now - fpsT > 1000) { fps = frames * 1000 / (now - fpsT); frames = 0; fpsT = now; }
    // the loop runs only while the trip is on screen and the tab is visible: the mist moves even when nobody scrolls
    if (scrollY < trip.offsetTop + trip.offsetHeight && !document.hidden) raf = requestAnimationFrame(tick);
  }
  const kick = () => { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const wake = () => { if (!awake) { awake = true; pump(); } };
  addEventListener('scroll', () => { if (scrollY > 4) wake(); kick(); }, { passive: true });
  ['keydown', 'pointerdown', 'touchstart', 'wheel'].forEach(e => addEventListener(e, wake, { passive: true }));
  addEventListener('visibilitychange', kick);
  let rw = innerWidth; addEventListener('resize', () => { if (dead) return; if (innerWidth !== rw) { rw = innerWidth; lines(); } measure(); has = [-1, -1]; kick(); });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); quit(); });
  measure(); read(); t = target; cur = frameAt(t); lines(); if (document.fonts) document.fonts.ready.then(() => { lines(); kick(); });
  pump(); kick();
  window.__trip = { get t() { return t; }, get have() { return blobs.filter(Boolean).length; }, get N() { return N; }, get fps() { return fps; }, get frame() { return cur; }, get view() { return view; }, replay() { arr.fill(0); } };
})();
