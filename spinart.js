/* Small illustrations drawn in the same spin-grid style as the hero. */

function setup(canvas) {
  // Ticks are batched by style and stroked once per style; the static background is cached.
  const ctx = canvas.getContext('2d'), g = { ctx, batches: new Map() };
  const bgLayer = document.createElement('canvas');
  g.size = () => {
    const d = Math.min(devicePixelRatio || 1, 2);
    g.W = canvas.clientWidth; g.H = canvas.clientHeight;
    canvas.width = bgLayer.width = g.W * d; canvas.height = bgLayer.height = g.H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    g.S = 9; g.C = Math.floor(g.W / g.S); g.R = Math.floor(g.H / g.S);
    g.ox = (g.W - g.C * g.S) / 2; g.oy = (g.H - g.R * g.S) / 2;
    const b = bgLayer.getContext('2d'), L = g.S * 0.36;
    b.setTransform(d, 0, 0, d, 0, 0); b.strokeStyle = 'rgba(127,168,230,0.12)'; b.lineWidth = 1; b.beginPath();
    for (let y = 0; y < g.R; y++) for (let x = 0; x < g.C; x++) { const X = g.cx(x), Y = g.cy(y); b.moveTo(X, Y - L); b.lineTo(X, Y + L); }
    b.stroke();
  };
  g.cx = x => g.ox + (x + 0.5) * g.S;
  g.cy = y => g.oy + (y + 0.5) * g.S;
  g.tick = (x, y, th, color, w = 1.2) => {            // th: 0 = up, PI = down
    const L = g.S * 0.36, dx = Math.sin(th) * L, dy = -Math.cos(th) * L, X = g.cx(x), Y = g.cy(y), key = color + '|' + w;
    let arr = g.batches.get(key); if (!arr) g.batches.set(key, arr = []);
    arr.push(X - dx, Y - dy, X + dx, Y + dy);
  };
  g.bg = () => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgLayer, 0, 0); ctx.restore(); };
  g.flush = () => {
    for (const [key, arr] of g.batches) {
      const [col, w] = key.split('|'); ctx.strokeStyle = col; ctx.lineWidth = +w; ctx.beginPath();
      for (let k = 0; k < arr.length; k += 4) { ctx.moveTo(arr[k], arr[k + 1]); ctx.lineTo(arr[k + 2], arr[k + 3]); }
      ctx.stroke();
    }
    g.batches.clear();
  };
  return g;
}
function whenVisible(el, cb) { new IntersectionObserver(([e]) => cb(e.isIntersecting)).observe(el); }

/* Collaboration as coupling: two spin domains. The right one starts disordered
   and aligns with the left, propagating across a bridge (H = -J Σ s_i·s_j). */
export function coupling(canvas, { gold, reduce, trigger }) {
  const g = setup(canvas);
  let cells = [], t0 = null, mode = 'idle', running = false, raf;
  function build() {
    g.size(); cells = [];
    const L = [g.C * 0.27, g.R * 0.5], Rt = [g.C * 0.73, g.R * 0.5], rad = Math.min(g.R * 0.36, g.C * 0.17);
    for (let y = 0; y < g.R; y++) for (let x = 0; x < g.C; x++) {
      const inL = Math.hypot(x - L[0], y - L[1]) < rad, inR = Math.hypot(x - Rt[0], y - Rt[1]) < rad;
      const bridge = !inL && !inR && x > L[0] && x < Rt[0] && Math.abs(y - g.R * 0.5) < 1;
      if (!inL && !inR && !bridge) continue;
      const rand = (Math.random() * 2 - 1) * Math.PI;
      cells.push({ x, y, fixed: inL, th: inL ? 0 : rand, rand, delay: inL ? 0 : (x - (L[0] + rad)) / g.C * 1800 });
    }
  }
  function draw() {
    const ctx = g.ctx; ctx.clearRect(0, 0, g.W, g.H); g.bg();
    for (const c of cells) {
      const a = Math.max(0, Math.cos(c.th));
      g.tick(c.x, c.y, c.th, c.fixed ? gold : `rgba(232,183,48,${(0.25 + Math.round(15 * a * a) / 20).toFixed(2)})`, a > 0.95 ? 1.8 : 1.3);
    }
    g.flush();
  }
  function frame(now) {
    if (t0 == null) t0 = now;
    const t = now - t0; let moving = false;
    for (const c of cells) {
      if (c.fixed) continue;
      const target = mode === 'align' ? 0 : c.rand;
      if (mode === 'align' && t < c.delay) { moving = true; continue; }
      const dth = target - c.th;
      if (Math.abs(dth) > 0.01) { c.th += dth * 0.07; moving = true; } else c.th = target;
    }
    draw();
    if (moving && running) raf = requestAnimationFrame(frame); else raf = null;
  }
  const go = m => { mode = m; t0 = null; if (reduce) { cells.forEach(c => { if (!c.fixed) c.th = m === 'align' ? 0 : c.rand; }); draw(); return; } if (!raf && running) raf = requestAnimationFrame(frame); };
  build(); draw();
  addEventListener('resize', () => { build(); draw(); });
  whenVisible(canvas, v => { running = v; if (v && matchMedia('(hover: none)').matches) go('align'); });
  trigger.addEventListener('pointerenter', () => go('align'));
  trigger.addEventListener('focusin', () => go('align'));
  trigger.addEventListener('pointerleave', () => go('free'));
  trigger.addEventListener('focusout', () => go('free'));
}

/* A coffee cup drawn in spins, with steam as heated, flickering spins. */
export function coffee(canvas, { ink, steam, reduce }) {
  const g = setup(canvas);
  let mask = [], running = false;
  function build() {
    g.size(); mask = [];
    const { C, R } = g, mid = C * 0.47;
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
      const v = y / R, half = (C * 0.13) * (1 - (v - 0.5) * 0.7);
      const cup = v > 0.5 && v < 0.86 && Math.abs(x - mid) < half;
      const hx = x - (mid + C * 0.12), hy = y - R * 0.64, hr = Math.hypot(hx, hy);
      const handle = hx > 0 && hr < R * 0.13 && hr > R * 0.07;
      const saucer = Math.abs(y - R * 0.9) < 1 && Math.abs(x - mid) < C * 0.2;
      if (cup || handle || saucer) mask.push([x, y]);
    }
  }
  function draw(t) {
    g.ctx.clearRect(0, 0, g.W, g.H); g.bg();
    for (const [x, y] of mask) g.tick(x, y, 0, ink, 1.6);
    const { C, R } = g, mid = C * 0.47;
    for (let k = 0; k < 3; k++) {
      const base = mid + (k - 1) * C * 0.055;
      for (let y = Math.floor(R * 0.1); y < R * 0.46; y++) {
        const v = (R * 0.46 - y) / (R * 0.36);                  // 0 at cup, 1 at top
        const x = Math.round(base + Math.sin(y * 0.45 - t * 0.0019 + k * 0.7) * (0.6 + v * 1.3));
        const th = Math.sin(t * 0.004 + x * 1.7 + y * 2.3 + k) * Math.PI * (0.3 + v);   // more disorder as it rises
        g.tick(x, y, th, steam.replace('A', (Math.round(18 * (1 - v * 0.85)) / 20).toFixed(2)), 1.4);
      }
    }
    g.flush();
  }
  let last = 0;
  function loop(now) { if (running && now - last > 30) { last = now; draw(now); } requestAnimationFrame(loop); }
  build(); draw(0);
  addEventListener('resize', () => { build(); draw(performance.now()); });
  if (!reduce) { whenVisible(canvas, v => running = v); requestAnimationFrame(loop); }
}
