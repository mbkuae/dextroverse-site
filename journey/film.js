/* Scroll film, written for dextroverse.io: the page scrolls natively, a canvas follows with a soft lag.
   Runs only when motion is allowed; otherwise the stacked stills in the HTML are the page. */
(() => {
  const root = document.documentElement, stage = document.querySelector('.stage');
  document.querySelectorAll('.chips button').forEach(b => b.addEventListener('click', () => { const x = document.getElementById('pf'); x.value = b.textContent; scrollTo({ top: 0, behavior: 'smooth' }); x.focus({ preventScroll: true }); }));
  if (!stage || matchMedia('(prefers-reduced-motion: reduce)').matches || !window.createImageBitmap) return;
  root.classList.add('film');
  const pin = stage.querySelector('.pin'), cv = pin.querySelector('canvas'), cx = cv.getContext('2d', { alpha: false });
  const bg = pin.querySelector('.bg'), head = document.querySelector('.jh'), scr = [...pin.querySelectorAll('.scr')];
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
    for (const st of [8, 4, 2, 1]) for (let i = 0; i < N; i += st) if (!seen.has(i)) { seen.add(i); queue.push(i); }
    if (navigator.connection && navigator.connection.saveData) queue = queue.filter(i => i % 4 === 0);
    coarse = Math.ceil(N / 8); started = 0;
  }
  let coarse = 0, started = 0, awake = false;
  const url = i => `/media/journey/${stage.dataset.v}/${set}/${String(i).padStart(3, '0')}.webp`;
  function pump() {
    while (busy < 5 && queue.length && (awake || started < coarse)) {
      let j = 0; if (awake && started >= coarse) { let best = 1e9; const n = Math.min(queue.length, 60); for (let q = 0; q < n; q++) { const d = Math.abs(queue[q] - cur); if (d < best) { best = d; j = q; } } }
      const i = queue.splice(j, 1)[0], g = gen; busy++; started++;
      fetch(url(i)).then(r => r.ok ? r.blob() : null).then(b => { if (g === gen && b) blobs[i] = b; }).catch(() => {}).finally(() => { busy--; kick(); pump(); });
    }
  }
  function want(i) {
    if (i < 0 || i >= N || bmp.has(i) || pend.has(i) || !blobs[i]) return; const g = gen; pend.add(i);
    createImageBitmap(blobs[i]).then(b => { pend.delete(i); if (g !== gen) return b.close(); bmp.set(i, b); kick();
      if (bmp.size > 26) { let far = -1, fd = -1; for (const k of bmp.keys()) { const d = Math.abs(k - cur); if (d > fd) { fd = d; far = k; } } bmp.get(far).close(); bmp.delete(far); } }).catch(() => pend.delete(i));
  }
  const near = i => { for (let d = 0; d < N; d++) { if (bmp.has(i - d)) return i - d; if (bmp.has(i + d)) return i + d; } return -1; };
  let drawn = '';
  function draw(f, still) {
    let a = Math.floor(f), w = f - a; if (still) { a = Math.round(f); w = 0; }
    const dir = target >= cur ? 1 : -1; for (let k = 0; k < 9; k++) want(a + k * dir); want(a - dir); want(a + 1);
    if (!bmp.has(a)) { const n = near(a); if (n < 0) return; a = n; w = 0; for (const s of [2, 4, 8]) { const x = Math.round(f / s) * s; want(x); } }
    const b2 = w > .04 ? bmp.get(a + 1) : null, key = a + (b2 ? '|' + w.toFixed(2) : ''); if (key === drawn) return; drawn = key;
    const b = bmp.get(a); if (cv.width !== b.width) { cv.width = b.width; cv.height = b.height; }
    cx.globalAlpha = 1; cx.drawImage(b, 0, 0); if (b2) { cx.globalAlpha = w; cx.drawImage(b2, 0, 0); cx.globalAlpha = 1; }
    cv.style.opacity = 1;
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
      const inA = k - (sm ? .25 : .31), d = t - k, last = k === 4; // k = resting point
      const out = last ? 1 : 1 - ease((d - (k === 1 ? .38 : sm && k === 3 ? .24 : .50)) / .12), on = k === 0 ? out > .01 : (t > inA && out > .01);
      s.classList.toggle('on', on); if (!on) return;
      const box = s.querySelector('.txt'), boot = k === 0 ? clamp((performance.now() - t0 - 150) / 1300, 0, 1) : 1;
      const p = k === 0 ? boot : clamp((t - inA) / (sm ? .20 : .27), 0, 1.0001);
      const y = k === 0 ? -Math.max(0, d) * (sm ? 60 : 120) : (1 - ease(p)) * (sm ? 36 : 130) - Math.max(0, d) * (sm ? 30 : 90);
      box.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`; box.style.opacity = out.toFixed(3);
      const ls = s.querySelectorAll('.l'); ls.forEach((l, i) => { const q = ease((p - i * .16) / .5); l.style.opacity = (k === 0 ? .3 + .7 * q : .14 + .86 * q).toFixed(3); });
      const rest = [...box.children].filter(e => !/^H/.test(e.tagName)); rest.forEach((e, i) => { const first = e.classList.contains('stp'); const q = k === 0 ? 1 : ease((p - (first ? 0 : .45 + i * .06)) / .4); e.style.opacity = q.toFixed(3); });
      const c = s.querySelector('.cap'); if (c) c.style.opacity = (k === 0 ? out : Math.min(out, ease(p))).toFixed(3);
    });
  }

  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  // ---- loop
  let cur = 0, target = 0, t = 0, last = 0, raf = 0, px = 0, py = 0, mx = 0, my = 0, qx = 0, qy = 0, idle = 0;
  const TAU = .55;
  function measure() { pick(); H = (stage.offsetHeight - innerHeight) / 4; stage.querySelectorAll('.anchor').forEach(a => a.style.top = a.dataset.k * H + 'px'); }
  function read() { const y = clamp(scrollY - stage.offsetTop, 0, 4 * H); target = y / H; }
  function tick(now) {
    raf = 0; const dt = Math.min(.1, (now - last) / 1000 || .016); last = now; read();
    const v = target - t; t += v * (1 - Math.exp(-dt / TAU)); if (Math.abs(target - t) < .0006) t = target;
    cur = t / 4 * (N - 1); draw(cur, Math.abs(v) < .004); text(t);
    root.classList.toggle('dkn', t > 1.55 && scrollY < stage.offsetHeight);
    rail.forEach((a, i) => { const on = Math.round(t) === i; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'); });
    up.classList.toggle('on', t > .3); down.style.opacity = t < .12 ? 1 : 0;
    mx += (px - mx) * .06; my += (py - my) * .06; idle += dt;
    const sx = mx * 9 + Math.sin(idle * .42) * 3, sy = my * 6 + Math.cos(idle * .33) * 3; cv.style.transform = bg.style.transform = `translate3d(${sx.toFixed(2)}px,${sy.toFixed(2)}px,0)`;
    qx += (hx - qx) * .16; qy += (hy - qy) * .16; ptr.style.transform = `translate3d(${qx.toFixed(1)}px,${qy.toFixed(1)}px,0)`;
    if (scrollY < stage.offsetTop + stage.offsetHeight && !document.hidden) raf = requestAnimationFrame(tick);
  }
  let hx = 0, hy = 0; const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  let ly = scrollY; const wake = () => { if (!awake) { awake = true; pump(); } };
  addEventListener('scroll', () => { const y = scrollY; if (y > 120 && y > ly + 2) head.classList.add('off'); else if (y < ly - 2 || y < 120) head.classList.remove('off'); ly = y; if (y > 4) wake(); kick(); }, { passive: true });
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !fine || !(e.clientX + e.clientY)) return; wake(); hx = e.clientX; hy = e.clientY; if (!ptr.classList.contains('on')) { qx = hx; qy = hy; ptr.classList.add('on'); } px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; ptr.classList.toggle('big', !!(e.target.closest && e.target.closest('a,button,textarea,summary'))); kick(); }, { passive: true });
  addEventListener('keydown', wake); addEventListener('touchstart', wake, { passive: true }); addEventListener('visibilitychange', kick);
  rail.forEach(a => a.addEventListener('click', e => { e.preventDefault(); scrollTo({ top: stage.offsetTop + a.dataset.go * H, behavior: 'smooth' }); }));
  let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; lines(); } measure(); drawn = ''; kick(); });
  measure(); read(); t = target; lines(); if (document.fonts) document.fonts.ready.then(() => { lines(); kick(); });
  cv.style.opacity = 0; kick();
  const go = () => setTimeout(pump, 200); document.readyState === 'complete' ? go() : addEventListener('load', go);
  window.__film = { get t() { return t; }, get target() { return target; }, get have() { return blobs.filter(Boolean).length; }, get N() { return N; } };
})();
