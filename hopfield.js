/* Hopfield network hero.
   A grid of Ising spins storing several memories (text patterns).
   - recall(id): cue the network toward a stored memory; it melts and re-condenses.
   - rest(): return to the default memory.
   - The cursor heats spins locally; Glauber dynamics relaxes them back.
   - setMood(t): raises the base temperature, so the whole field jitters more (used by the live status). */
export function createHopfield(canvas, { memories, home = memories[0].id, reduce = false, anchor }) {
  const ctx = canvas.getContext('2d');
  const A = 2.4, J = 0.55, T0 = 0.32;
  let Tb = T0, Tgoal = T0;                 // base temperature, eased toward the mood's target
  let W, H, S, C, R, N, s, d, heat, pats = {}, cur = home, m = 0, running = true, ready = false;

  function pattern(text) {
    const off = document.createElement('canvas'); off.width = C; off.height = R;
    const o = off.getContext('2d');
    let fs = R * 0.36; o.font = `600 ${fs}px "STIX Two Text", serif`;
    const tw = o.measureText(text).width;
    if (tw > C * 0.88) { fs *= C * 0.88 / tw; o.font = `600 ${fs}px "STIX Two Text", serif`; }
    const left = Math.max(1, Math.round(((anchor ? anchor.getBoundingClientRect().left : 0) + 24) / S));
    o.fillStyle = '#fff'; o.textBaseline = 'middle';
    o.fillText(text, Math.min(left, C - o.measureText(text).width - 1), R * 0.42);
    const px = o.getImageData(0, 0, C, R).data, xi = new Int8Array(N);
    for (let i = 0; i < N; i++) xi[i] = px[i * 4 + 3] > 110 ? 1 : -1;
    return xi;
  }
  function overlap() { const xi = pats[cur]; let o = 0; for (let i = 0; i < N; i++) o += xi[i] * s[i]; m = o / N; }

  function build() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = Math.max(8, Math.round(W / 150)); C = Math.floor(W / S); R = Math.floor(H / S); N = C * R;
    pats = {}; for (const mem of memories) pats[mem.id] = pattern(mem.text);
    const xi = pats[cur];
    s = new Int8Array(N); d = new Float32Array(N); heat = new Float32Array(N);
    for (let i = 0; i < N; i++) { s[i] = Math.random() < 0.62 ? xi[i] : -xi[i]; d[i] = s[i]; }
    overlap(); ready = true; full = true;
  }
  function sweep(frac) {
    const xi = pats[cur], n = Math.floor(N * frac);
    for (let k = 0; k < n; k++) {
      const i = (Math.random() * N) | 0, x = i % C, y = (i / C) | 0;
      const nb = (x > 0 ? s[i - 1] : 0) + (x < C - 1 ? s[i + 1] : 0) + (y > 0 ? s[i - C] : 0) + (y < R - 1 ? s[i + C] : 0);
      const h = A * xi[i] * Math.max(m, 0.12) + J * nb;   // memory term (cued pattern) + local Ising coupling
      const up = Math.random() < 1 / (1 + Math.exp(-2 * h / (Tb + heat[i]))) ? 1 : -1;
      if (up !== s[i]) { m += (xi[i] * up - xi[i] * s[i]) / N; s[i] = up; }
    }
    for (let i = 0; i < N; i++) heat[i] = heat[i] > 0.001 ? heat[i] * 0.975 : 0;
  }
  const UP = ['rgba(232,183,48,0.4)', 'rgba(232,183,48,0.7)', 'rgba(244,206,96,0.92)', '#FBE7A6'];
  /* Only spins that are still turning get redrawn: clear their own cell, draw the new stroke.
     A full redraw happens after build (and on resize). */
  let full = true;
  function draw() {
    const L = S * 0.36, buckets = [[], [], [], [], []];
    if (full) ctx.clearRect(0, 0, W, H);             // transparent: the real sky (skyview.js) shows through
    for (let i = 0; i < N; i++) {
      const diff = s[i] - d[i];
      if (!full && diff === 0) continue;
      d[i] = Math.abs(diff) < 0.004 ? s[i] : d[i] + diff * 0.22;
      if (!full) ctx.clearRect((i % C) * S, ((i / C) | 0) * S, S, S);
      buckets[d[i] < 0 ? 0 : Math.min(4, 1 + Math.floor(d[i] * 4))].push(i);
    }
    full = false;
    buckets.forEach((list, b) => {
      if (!list.length) return;
      ctx.strokeStyle = b === 0 ? 'rgba(127,168,230,0.28)' : UP[b - 1];
      ctx.lineWidth = b >= 3 ? 2 : 1.2;
      ctx.beginPath();
      for (const i of list) {
        const cx = (i % C + 0.5) * S, cy = (((i / C) | 0) + 0.5) * S;
        const th = (1 - d[i]) * Math.PI / 2, dx = Math.sin(th) * L, dy = -Math.cos(th) * L;
        ctx.moveTo(cx - dx, cy - dy); ctx.lineTo(cx + dx, cy + dy);
      }
      ctx.stroke();
    });
  }
  function settle() { for (let i = 0; i < 40; i++) sweep(1); d.set(s); full = true; draw(); }
  let last = 0;                                       // 30 frames a second is plenty for spins
  function loop(now) { if (running && ready && now - last > 30) { last = now; Tb += (Tgoal - Tb) * 0.02; sweep(0.5); draw(); } requestAnimationFrame(loop); }

  const warm = e => {
    if (!ready) return;
    const r = canvas.getBoundingClientRect(), gx = (e.clientX - r.left) / S, gy = (e.clientY - r.top) / S, rad = 7;
    if (gy < -rad || gy > R + rad) return;
    for (let y = Math.max(0, gy - rad | 0); y <= Math.min(R - 1, gy + rad); y++)
      for (let x = Math.max(0, gx - rad | 0); x <= Math.min(C - 1, gx + rad); x++) {
        const dist = Math.hypot(x - gx, y - gy);
        if (dist < rad) heat[y * C + x] = Math.min(30, heat[y * C + x] + 14 * (1 - dist / rad));
      }
  };
  canvas.parentElement.addEventListener('pointermove', warm);
  canvas.parentElement.addEventListener('pointerdown', warm);
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { build(); if (reduce) settle(); }, 150); });
  new IntersectionObserver(([en]) => running = en.isIntersecting && !reduce).observe(canvas);
  document.addEventListener('visibilitychange', () => running = !document.hidden && !reduce);
  (document.fonts ? document.fonts.load('600 100px "STIX Two Text"') : Promise.resolve()).then(() => { build(); reduce ? settle() : loop(); });

  function recall(id) {
    if (!pats[id] || id === cur) return;
    cur = id;
    if (!ready) return;
    for (let i = 0; i < N; i++) heat[i] = Math.max(heat[i], 0.9);   // a brief melt, then re-condense
    overlap();
    if (reduce) settle();
  }
  function setMood(t) { Tgoal = Math.max(0.2, Math.min(3, t)); if (reduce) Tb = Tgoal; }
  return { recall, setMood, rest: () => recall(home), get current() { return cur; } };
}
