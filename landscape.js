/* Energy landscape navigator: each site is a valley (a stored memory).
   Selecting one rolls the state (a ball) over the barriers into that valley. */
import { SITES, LABEL } from './sites.js';

export function createLandscape({ canvas, wells, detail, reduce = false }) {
  const css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim();
  const STATES = [{ id: 'home', name: 'Robin Seo', x: 0.08, depth: 1.0, accent: '--soft' },
    ...SITES.map((s, i) => ({ ...s, x: 0.27 + i * 0.165, depth: 0.62 + (i % 2) * 0.12 }))];
  const SIG = 0.045;
  const E = x => 0.95 - STATES.reduce((a, s) => a + s.depth * Math.exp(-((x - s.x) ** 2) / (2 * SIG * SIG)), 0)
                   + 0.018 * Math.sin(x * 40) + 0.08 * x;

  const ctx = canvas.getContext('2d');
  let W, H, pos = STATES[0].x, cur = 0, anim = null, trail = [];
  const X = x => 10 + x * (W - 20), Y = e => H - 20 - (e + 0.1) / 1.2 * (H - 40);

  /* Everything is drawn as a grid of spins, matching the hero.
     surface: bright spins tilted along the slope; ground: dim up-spins fading with depth;
     sky: faint down-spins; ball: a round domain of gold spins that rotates as it rolls.
     The static layer is drawn once per size/selection; each frame only redraws the ball. */
  const S = 9, BALL = 3;   // grid pitch (px), ball radius (cells)
  const layer = document.createElement('canvas'), lctx = layer.getContext('2d');
  let dpr = 1, C, Rr, ox, oy, layerFor = null;
  const surf = px => Y(E((px - 10) / (W - 20)));

  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = layer.width = W * dpr; canvas.height = layer.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    C = Math.floor(W / S); Rr = Math.floor(H / S); ox = (W - C * S) / 2; oy = (H - Rr * S) / 2;
    layerFor = null; draw();
  }
  function strokeSegs(c, col, w, segs) {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath();
    for (let k = 0; k < segs.length; k += 4) { c.moveTo(segs[k], segs[k + 1]); c.lineTo(segs[k + 2], segs[k + 3]); }
    c.stroke();
  }
  function buildLayer() {
    const L = S * 0.36, sel = STATES[cur], selCol = v(sel.accent), blue = v('--blue'), batches = new Map();
    const tick = (cx, cy, th, col, w) => {
      const key = col + '|' + w; let b = batches.get(key); if (!b) batches.set(key, b = []);
      const dx = Math.sin(th) * L, dy = -Math.cos(th) * L; b.push(cx - dx, cy - dy, cx + dx, cy + dy);
    };
    for (let i = 0; i < C; i++) {
      const cx = ox + (i + 0.5) * S, sy = surf(cx), slope = Math.atan2(surf(cx + 2) - surf(cx - 2), 4);
      const lit = cur !== 0 && Math.abs((cx - 10) / (W - 20) - sel.x) < 0.055;
      for (let j = 0; j < Rr; j++) {
        const cy = oy + (j + 0.5) * S, dy = cy - sy;
        if (Math.abs(dy) < S * 0.62) tick(cx, cy, Math.PI / 2 + slope, lit ? selCol : blue, lit ? 2.8 : 1.6);
        else if (lit && dy > 0 && dy < S * 2.6) tick(cx, cy, 0, selCol, 1.6);   // the chosen valley glows a little deeper
        else if (dy > 0) tick(cx, cy, 0, `rgba(127,168,230,${(0.08 + Math.round(16 * Math.exp(-dy / 70)) / 50).toFixed(2)})`, 1.1);
        else tick(cx, cy, Math.PI, 'rgba(127,168,230,0.07)', 1);
      }
    }
    lctx.clearRect(0, 0, W, H);
    for (const [key, b] of batches) { const [col, w] = key.split('|'); strokeSegs(lctx, col, +w, b); }
    layerFor = cur + ':' + W + 'x' + H;
  }
  function draw() {
    if (layerFor !== cur + ':' + W + 'x' + H) buildLayer();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(layer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const L = S * 0.36, rb = BALL * S, bx = X(pos), by = surf(bx) - rb - 1;
    const spin = (bx - X(STATES[0].x)) / rb;                 // rolling without slipping
    const tp = trail.map(p => { const x = X(p); return [x, surf(x) - rb - 1]; });
    const pts = [...tp, [bx, by]];
    const x0 = Math.min(...pts.map(p => p[0])) - rb, x1 = Math.max(...pts.map(p => p[0])) + rb;
    const y0 = Math.min(...pts.map(p => p[1])) - rb, y1 = Math.max(...pts.map(p => p[1])) + rb;
    const gold = [], faint = [[], [], [], []], dx = Math.sin(spin) * L, dyy = -Math.cos(spin) * L, panel = v('--panel');
    for (let i = Math.max(0, Math.floor((x0 - ox) / S)); i <= Math.min(C - 1, Math.ceil((x1 - ox) / S)); i++)
      for (let j = Math.max(0, Math.floor((y0 - oy) / S)); j <= Math.min(Rr - 1, Math.ceil((y1 - oy) / S)); j++) {
        const cx = ox + (i + 0.5) * S, cy = oy + (j + 0.5) * S;
        let bucket = null;
        if (Math.hypot(cx - bx, cy - by) < rb) bucket = gold;
        else { const tr = tp.findIndex(p => Math.hypot(cx - p[0], cy - p[1]) < rb * 0.7); if (tr >= 0) bucket = faint[Math.min(3, Math.floor(tr / tp.length * 4))]; }
        if (!bucket) continue;
        ctx.fillStyle = panel; ctx.fillRect(cx - S / 2, cy - S / 2, S, S);   // hide the static spin underneath
        bucket.push(cx - dx, cy - dyy, cx + dx, cy + dyy);
      }
    faint.forEach((b, k) => strokeSegs(ctx, `rgba(232,183,48,${0.1 + k * 0.08})`, 1.3, b));
    strokeSegs(ctx, v('--gold'), 1.9, gold);
  }
  function roll(to) {
    const from = pos, target = STATES[to].x, dur = 500 + Math.abs(target - from) * 2200, t0 = performance.now();
    cur = to; if (anim) cancelAnimationFrame(anim); trail = [];
    if (reduce) { pos = target; draw(); return; }
    const tick = now => {
      const t = (now - t0) / dur;
      if (t < 1) { const u = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; pos = from + (target - from) * u; }
      else {                                   // damped oscillation as it settles in the valley
        const k = (now - t0 - dur) / 1000;
        pos = target + Math.sign(target - from) * 0.012 * Math.exp(-k * 3.5) * Math.cos(k * 18);
        if (k > 1.6) { pos = target; draw(); return; }
      }
      trail.push(pos); if (trail.length > 18) trail.shift();
      draw(); anim = requestAnimationFrame(tick);
    };
    anim = requestAnimationFrame(tick);
  }

  STATES.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'well' + (i === 0 ? ' home' : '');
    b.style.left = `calc(10px + ${s.x} * (100% - 20px))`;
    b.style.setProperty('--acc', `var(${s.accent})`);
    b.innerHTML = i === 0 ? 'you are here' : `${s.name}<span class="tag ${s.status}">${LABEL[s.status]}</span>`;
    b.addEventListener('click', () => select(i));
    wells.appendChild(b);
  });
  function select(i) {
    roll(i);
    wells.querySelectorAll('.well').forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    const s = STATES[i];
    if (i === 0) { detail.innerHTML = `<h3>Robin Seo</h3><p>The ground state. Pick a valley to the right to visit one of my sites.</p>`; return; }
    const live = s.status === 'live';
    detail.innerHTML = `<h3>${s.name} <span class="host">${s.host}</span></h3><p>${s.text}</p>
      ${live ? `<a class="go" href="https://${s.host}">Open ${s.name.toLowerCase()}</a>` : `<span class="soon">${s.status === 'planned' ? 'Coming later' : 'In development'}</span>`}`;
  }
  addEventListener('resize', size); size(); select(0);
  return { select };
}
