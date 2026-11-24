/* Scroll film, written for dextroverse.io: the page scrolls natively, a canvas follows with a soft lag.
   Runs only when motion is allowed; otherwise the stacked stills in the HTML are the page. */
(() => {
  const root = document.documentElement, stage = document.querySelector('.stage');
  document.querySelectorAll('.chips button').forEach(b => b.addEventListener('click', () => { const x = document.getElementById('pf'); x.value = b.textContent; scrollTo({ top: 0, behavior: 'smooth' }); x.focus({ preventScroll: true }); }));
  if (!stage || matchMedia('(prefers-reduced-motion: reduce)').matches || !window.createImageBitmap || innerHeight < 480) return;
  root.classList.add('film');
  const pin = stage.querySelector('.pin'), cv = pin.querySelector('canvas.obj'), cx = cv.getContext('2d'), fr = pin.querySelector('canvas.fr'), fx = fr.getContext('2d');
  const bg = pin.querySelector('.bg'), head = document.querySelector('.jh'), scr = [...pin.querySelectorAll('.scr')];
  const lps = [...pin.querySelectorAll('.lp')], scm = [...pin.querySelectorAll('.scm')];
  const rail = [...pin.querySelectorAll('.rail a')], up = pin.querySelector('.up'), down = pin.querySelector('.more-down'), ptr = document.querySelector('.ptr');
  const tall = () => innerWidth / innerHeight < 0.8;
  let set, N, frames, H;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  // ---- frames: compressed blobs kept, a small window decoded
  let blobs = [], bmp = new Map(), pend = new Set(), busy = 0, queue = [], gen = 0;
  function pick() {
    const m = tall(); if (set === (m ? 'm' : 'd')) return; set = m ? 'm' : 'd'; N = +(m ? stage.dataset.nm : stage.dataset.nd);
    gen++; blobs = new Array(N); bmp.forEach(b => b.close()); bmp.clear(); pend.clear();
    const seen = new Set(); queue = [];
    for (const st of [16, 8, 4, 2, 1]) for (let i = 0; i < N; i += st) if (!seen.has(i)) { seen.add(i); queue.push(i); }
    if (navigator.connection && navigator.connection.saveData) queue = queue.filter(i => i % 4 === 0);
    coarse = Math.ceil(N / 16); started = 0;
  }
  let coarse = 0, started = 0, awake = false, fails = 0, dead = false;
  // frames missing: the words must not stand on an empty film, so the page goes back to the stacked pictures
  function quit() {
    if (dead) return; dead = true; root.classList.remove('film', 'dkn', 'past'); gen++; queue = []; lps.forEach(l => l.querySelector('video') && l.querySelector('video').pause());
    scr.forEach(s => { s.classList.remove('on'); s.querySelectorAll('[style]').forEach(e => e.removeAttribute('style')); s.querySelectorAll('h1,h2').forEach(h => { h.textContent = h.dataset.t; ['aria-label', 'role', 'aria-level'].forEach(a => h.removeAttribute(a)); }); });
    stage.querySelectorAll('.anchor').forEach(a => a.style.top = scr[a.dataset.k].offsetTop + 'px');
  }
  const url = i => `/media/journey/${stage.dataset.v}/${set}/${String(i).padStart(3, '0')}.webp`;
  function pump() {
    while (busy < 5 && queue.length && (awake || started < coarse)) {
      let j = 0; if (awake && started >= coarse) { let best = 1e9; const n = Math.min(queue.length, 60); for (let q = 0; q < n; q++) { const d = Math.abs(queue[q] - cur); if (d < best) { best = d; j = q; } } }
      const i = queue.splice(j, 1)[0], g = gen; busy++; started++;
      fetch(url(i)).then(r => r.ok ? r.blob() : null).then(b => { if (g !== gen) return; if (b) blobs[i] = b; else throw 0; }).catch(() => { if (g === gen && ++fails >= 4) quit(); }).finally(() => { busy--; if (!dead) { kick(); pump(); } });
    }
  }
  function want(i) {
    if (i < 0 || i >= N || bmp.has(i) || pend.has(i) || !blobs[i]) return; const g = gen; pend.add(i);
    createImageBitmap(blobs[i]).then(b => { pend.delete(i); if (g !== gen) return b.close(); bmp.set(i, b); kick();
      if (bmp.size > 16) { let far = -1, fd = -1; for (const k of bmp.keys()) { const d = Math.abs(k - cur); if (d > fd) { fd = d; far = k; } } bmp.get(far).close(); bmp.delete(far); } }).catch(() => pend.delete(i));
  }
  const near = i => { for (let d = 0; d < N; d++) { if (bmp.has(i - d)) return i - d; if (bmp.has(i + d)) return i + d; } return -1; };
  let drawn = '';
  function draw(f, still) {
    let a = Math.floor(f), w = f - a; if (still) { a = Math.round(f); w = 0; }
    const dir = target >= cur ? 1 : -1; for (let k = 0; k < 7; k++) want(a + k * dir); want(a - dir); want(a + 1);
    if (!bmp.has(a)) { const n = near(a); if (n < 0) return; a = n; w = 0; for (const s of [2, 4, 8, 16]) { const x = Math.round(f / s) * s; want(x); } }
    const b2 = w > .04 ? bmp.get(a + 1) : null, key = a + (b2 ? '|' + w.toFixed(2) : ''); if (key === drawn) return; drawn = key;
    const b = bmp.get(a); if (cv.width !== b.width) { cv.width = b.width; cv.height = b.height; }
    // alpha frames: an exact mix of the two, so edges neither thicken nor leave a ghost
    cx.clearRect(0, 0, cv.width, cv.height); cx.globalAlpha = b2 ? 1 - w : 1; cx.drawImage(b, 0, 0); if (b2) { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = w; cx.drawImage(b2, 0, 0); cx.globalCompositeOperation = 'source-over'; } cx.globalAlpha = 1;
    if (bg.style.visibility !== 'hidden') { cv.style.opacity = 1; bg.style.visibility = 'hidden'; }
  }

  // ---- headlines: one span per drawn line, filled one after another
  function lines() {
    for (const h of pin.querySelectorAll('h1,h2')) {
      const t = h.dataset.t || (h.dataset.t = h.textContent); h.textContent = '';
      const ws = t.split(' ').map(w => { const s = document.createElement('span'); s.textContent = w + ' '; h.append(s); return s; });
      const ls = []; let y = null; for (const s of ws) { const o = s.getBoundingClientRect().top; if (y === null || Math.abs(o - y) > 8) { ls.push(''); y = o; } ls[ls.length - 1] += s.textContent; }
      h.textContent = ''; h.setAttribute('aria-label', t); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', h.tagName[1]);
      for (const l of ls) { const s = document.createElement('span'); s.className = 'l'; s.textContent = l.trim(); s.setAttribute('aria-hidden', 'true'); h.append(s); }
    }
  }
  const t0 = performance.now();
  function text(t) {
    const sm = innerWidth < 900;
    scr.forEach((s, k) => {
      // the object changes sides between d .47 and .78; words are gone by .58 and the next ones start at .65 (phone: the object stays below)
      const inA = k - (sm ? .41 : .35), d = t - k, last = k === 4;
      const out = last ? 1 : 1 - ease((d - .46) / .13), on = k === 0 ? out > .01 : (t > inA && out > .01);
      s.classList.toggle('on', on); scm[k].style.opacity = on ? (k === 0 ? out : out * ease((t - inA) / .16)).toFixed(3) : 0; if (!on) { s.querySelector('.txt').style.opacity = 0; return; }
      const box = s.querySelector('.txt'), boot = k === 0 ? clamp((performance.now() - t0 - 150) / 1300, 0, 1) : 1;
      const p = k === 0 ? boot : clamp((t - inA) / (sm ? .22 : .16), 0, 1.0001);
      const y = k === 0 ? -Math.max(0, d) * (sm ? 40 : 70) : (1 - ease(p)) * (sm ? 20 : 60) - Math.max(0, d) * (sm ? 30 : 60);
      box.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`; box.style.opacity = out.toFixed(3);
      const ls = s.querySelectorAll('.l'); ls.forEach((l, i) => { const q = ease((p - i * .16) / .5); l.style.opacity = (k === 0 ? .3 + .7 * q : .14 + .86 * q).toFixed(3); });
      const rest = [...box.children].filter(e => !/^H/.test(e.tagName)); rest.forEach((e, i) => { const first = e.classList.contains('stp'); const q = k === 0 ? 1 : ease((p - (first ? 0 : .45 + i * .06)) / .4); e.style.opacity = q.toFixed(3); });
    });
  }

  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  // ---- loop
  let cur = 0, target = 0, t = 0, last = 0, raf = 0, px = 0, py = 0, mx = 0, my = 0, qx = 0, qy = 0, idle = 0;
  const TAU = .55;
  // ---- background loops: five layers, each a poster with its own video on top; only the screen in view plays
  const save = navigator.connection && navigator.connection.saveData, AT = .37;
  let playing = -1, blocked = false;
  function video(i) {
    const l = lps[i]; let v = l.querySelector('video'); if (v || save) return v;
    v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.poster = l.querySelector('img').currentSrc || ''; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.tabIndex = -1; v.disableRemotePlayback = true;
    const b = `/media/journey/a/bg/${tall() ? 'm' : 'd'}${i}`;
    for (const [e, ty] of [['webm', 'video/webm; codecs="vp9"'], ['mp4', 'video/mp4']]) { const s = document.createElement('source'); s.src = `${b}.${e}`; s.type = ty; v.append(s); }
    v.addEventListener('playing', () => { v.style.opacity = 1; }); l.append(v); return v;
  }
  function poster(i) { const m = lps[i] && lps[i].querySelector('img[loading]'); if (m) m.loading = 'eager'; }
  function play(i) {
    if (i === playing) return; lps.forEach((l, k) => { const v = l.querySelector('video'); if (v && k !== i && !v.paused) v.pause(); }); playing = i; if (i < 0) return;
    const v = video(i); if (v) { const p = v.play(); if (p) p.catch(() => { if (playing === i) blocked = true; }); }
  }
  const retry = () => { if (blocked && playing >= 0) { blocked = false; const i = playing; playing = -1; play(i); } };
  let ready = false;
  function loops(t, sx, sy) {
    const on = document.hidden || scrollY > stage.offsetTop + stage.offsetHeight - 40 ? -1 : clamp(Math.floor(t + AT), 0, 4);
    const o = lps.map((l, i) => i === 0 ? 1 : ease((t - (i - .52)) / .30));
    lps.forEach((l, i) => { const vis = o[i] > .002 && !(i < 4 && o[i + 1] > .998); l.style.visibility = vis ? 'visible' : 'hidden'; if (!vis) return; l.style.opacity = o[i].toFixed(3); l.style.transform = `translate3d(${(-sx * .6).toFixed(2)}px,${(-sy * .6).toFixed(2)}px,0) scale(${(1.04 + .07 * clamp(t - i + .5, 0, 1.4)).toFixed(4)})`; });
    if (!ready) return; play(on); if (awake && on >= 0) { poster(on + 1); poster(on - 1); if (t > on + .05 && on < 4) video(on + 1); }
  }
  // ---- mist that passes in front of the object: the same loop, cut out by soft noise; thick in the close passes, thin at the foot
  const MW = 320, MH = 180, noise = document.createElement('canvas'), TINT = [[255, 255, 255, .55], [246, 246, 255, .5], [122, 116, 200, .4], [92, 86, 190, .38], [92, 86, 190, .38]];
  (() => { // tileable soft noise, alpha only
    const n = 256; noise.width = noise.height = n; const x = noise.getContext('2d'), im = x.createImageData(n, n), a = new Float32Array(n * n); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (const [c, w] of [[4, .5], [8, .27], [16, .14], [32, .06]]) { const g = Array.from({ length: c * c }, rnd); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i * c / n, v = j * c / n, i0 = u | 0, j0 = v | 0, fu = ease(u - i0), fv = ease(v - j0), q = (p, r) => g[(r % c) * c + p % c]; a[j * n + i] += w * ((q(i0, j0) * (1 - fu) + q(i0 + 1, j0) * fu) * (1 - fv) + (q(i0, j0 + 1) * (1 - fu) + q(i0 + 1, j0 + 1) * fu) * fv); } }
    for (let k = 0; k < n * n; k++) { im.data[k * 4] = im.data[k * 4 + 1] = im.data[k * 4 + 2] = 255; im.data[k * 4 + 3] = 255 * ease((a[k] - .36) / .34); } x.putImageData(im, 0, 0);
  })();
  fr.width = MW; fr.height = MH; let odd = 0;
  function mist(t, time) {
    if ((odd ^= 1) && Math.abs(target - t) < .004) return;
    const hm = Math.max(...[[.63, .10], [1.64, .10], [2.64, .08], [3.68, .09]].map(([c, w]) => Math.exp(-(((t - c) / w) ** 2)))), k = clamp(Math.floor(t + AT), 0, 4);
    fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, MW, MH);
    const tile = (al, sp, sc, off) => { fx.globalAlpha = al; const s = 256 * sc, ox = ((time * sp + off + t * 160) % s + s) % s; for (let x = -ox; x < MW; x += s) for (let y = -off % s; y < MH; y += s) fx.drawImage(noise, x, y, s, s); };
    if (hm > .01) { tile(.62 * hm, 16, 1.5, 30); tile(.5 * hm, 26, .9, 90); }
    const foot = fx.createLinearGradient(0, MH * .80, 0, MH); foot.addColorStop(0, 'rgba(255,255,255,0)'); foot.addColorStop(1, 'rgba(255,255,255,.42)'); fx.globalAlpha = 1; fx.fillStyle = foot; fx.fillRect(0, MH * .8, MW, MH * .2);
    fx.globalCompositeOperation = 'source-in';
    const v = lps[k].querySelector('video'), src = v && v.readyState >= 2 ? v : lps[k].querySelector('img'), sw = src.videoWidth || src.naturalWidth, sh = src.videoHeight || src.naturalHeight;
    if (sw) fx.drawImage(src, 0, sh * .1, sw, sh * .9, 0, 0, MW, MH);
    fx.globalCompositeOperation = 'source-atop'; const c = TINT[k]; fx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${c[3] * (.25 + .75 * hm)})`; fx.fillRect(0, 0, MW, MH);
  }
  const hp = document.createElement('i'); hp.style.cssText = 'position:absolute;visibility:hidden;width:1px;height:var(--hold)'; pin.append(hp);
  function measure() { pick(); H = (stage.offsetHeight - pin.offsetHeight - hp.offsetHeight) / 4; stage.querySelectorAll('.anchor').forEach(a => a.style.top = a.dataset.k * H + 'px'); }
  function read() { const y = clamp(scrollY - stage.offsetTop, 0, 4 * H); target = y / H; }
  function tick(now) {
    raf = 0; if (dead) return; const dt = Math.min(.1, (now - last) / 1000 || .016); last = now; read();
    const v = target - t; t += v * (1 - Math.exp(-dt / TAU)); if (Math.abs(target - t) < .0006) t = target;
    cur = t / 4 * (N - 1); draw(cur, Math.abs(v) < .004); text(t);
    const past = scrollY > stage.offsetTop + stage.offsetHeight - 60; root.classList.toggle('past', past); root.classList.toggle('dkn', t > 1.66 || past);
    rail.forEach((a, i) => { const on = Math.round(t) === i; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'); });
    up.classList.toggle('on', t > .3); down.style.opacity = t < .12 ? 1 : 0;
    mx += (px - mx) * .06; my += (py - my) * .06; idle += dt;
    const sx = mx * 9 + Math.sin(idle * .42) * 3, sy = my * 6 + Math.cos(idle * .33) * 3; cv.style.transform = bg.style.transform = `translate3d(${sx.toFixed(2)}px,${sy.toFixed(2)}px,0)`; loops(t, sx, sy); mist(t, idle);
    qx += (hx - qx) * .16; qy += (hy - qy) * .16; ptr.style.transform = `translate3d(${qx.toFixed(1)}px,${qy.toFixed(1)}px,0)`;
    if (scrollY < stage.offsetTop + stage.offsetHeight && !document.hidden) raf = requestAnimationFrame(tick);
  }
  let hx = 0, hy = 0; const kick = () => { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  let ly = scrollY; const wake = () => { retry(); if (!awake) { awake = true; pump(); } };
  addEventListener('scroll', () => { const y = scrollY; if (y > 120 && y > ly + 2) head.classList.add('off'); else if (y < ly - 2 || y < 120) head.classList.remove('off'); ly = y; head.classList.toggle('bar', y > 200); if (y > 4) wake(); kick(); }, { passive: true });
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !fine || !(e.clientX + e.clientY)) return; wake(); hx = e.clientX; hy = e.clientY; if (!ptr.classList.contains('on')) { qx = hx; qy = hy; ptr.classList.add('on'); } px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; ptr.classList.toggle('big', !!(e.target.closest && e.target.closest('a,button,textarea,summary'))); kick(); }, { passive: true });
  addEventListener('keydown', wake); addEventListener('touchstart', wake, { passive: true }); addEventListener('visibilitychange', () => { if (document.hidden) play(-1); kick(); }); addEventListener('pointerdown', wake, { passive: true });
  // keyboard: every link stays in the tab order; focus brings its screen
  let key = false; addEventListener('keydown', () => { key = true; }, true); addEventListener('pointerdown', () => { key = false; }, true);
  pin.addEventListener('focusin', e => { const s = e.target.closest('.scr'); if (!s || !key || dead) return; const k = scr.indexOf(s); if (Math.abs(target - k) > .25) scrollTo({ top: stage.offsetTop + k * H, behavior: 'auto' }); });
  rail.forEach(a => a.addEventListener('click', e => { e.preventDefault(); scrollTo({ top: stage.offsetTop + a.dataset.go * H, behavior: 'smooth' }); }));
  let rw = innerWidth; addEventListener('resize', () => { if (dead) return; if (innerHeight < 480 && innerWidth > innerHeight) return quit(); if (innerWidth !== rw) { rw = innerWidth; lines(); } measure(); drawn = ''; kick(); });
  measure(); read(); t = target; lines(); if (document.fonts) document.fonts.ready.then(() => { lines(); kick(); });
  cv.style.opacity = 0; kick();
  const go = () => setTimeout(() => { ready = true; pump(); kick(); }, 200); document.readyState === 'complete' ? go() : addEventListener('load', go);
  window.__film = { get t() { return t; }, get target() { return target; }, get have() { return blobs.filter(Boolean).length; }, get N() { return N; }, get H() { return H; }, get playing() { return playing; } };
})();
