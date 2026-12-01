/* "Right now": reads the status inbox (now-api) and recent GitHub commits, and draws them.
   The section stays hidden until the inbox answers, so the page is fine if it is ever down. */

export const ACTS = {
  reading:  { name: 'Reading', col: '--blue', T: 0.10 },
  studying: { name: 'Studying', col: '--blue', T: 0.14 },
  thinking: { name: 'Thinking', col: '--blue', T: 0.06, mode: 'swirl' },
  working:  { name: 'Working', col: '--gold', T: 0.22 },
  coding:   { name: 'Coding', col: '--gold', T: 0.18, mode: 'scan' },
  class:    { name: 'In class', col: '--violet', T: 0.16 },
  office:   { name: 'Office hours', col: '--violet', T: 0.30 },
  walking:  { name: 'Walking', col: '--green', T: 0.35, mode: 'wave' },
  gym:      { name: 'Working out', col: '--green', T: 0.30, mode: 'pump' },
  commute:  { name: 'Commuting', col: '--green', T: 0.25, mode: 'wave' },
  friends:  { name: 'With friends', col: '--pink', T: 0.55 },
  coffee:   { name: 'Coffee chat', col: '--pink', T: 0.40 },
  eating:   { name: 'Eating', col: '--pink', T: 0.30 },
  free:     { name: 'Free', col: '--soft', T: 0.45 },
  music:    { name: 'Just listening', col: '--soft', T: 0.20, mode: 'beat' },
  watching: { name: 'Watching something', col: '--soft', T: 0.25 },
  gaming:   { name: 'Gaming', col: '--soft', T: 0.70 },
  napping:  { name: 'Napping', col: '--dim', T: 0.02, mode: 'breathe' },
  sleeping: { name: 'Sleeping', col: '--dim', T: 0.01, mode: 'breathe' },
  doom:     { name: 'Doom scrolling', col: '--coral', T: 1.6, chaos: true },
  procrast: { name: 'Procrastinating', col: '--coral', T: 0.9, chaos: true },
  away:     { name: 'Away', col: '--dim', T: 0.05, mode: 'breathe' },
  offline:  { name: 'Offline', col: '--dim', T: 0.0 },
};
const SAYS = {   // what the note line says when there is no note
  sleeping: 'Back in the morning.', away: "Haven't checked in for a while.", offline: 'Off the grid for now.',
  doom: 'Send help.', free: 'Say hi.',
};
import * as sky from './sky.js';
const GITHUB_USER = 'roobinseo';
const STUDYWITH_FEED = 'https://studywith.roobinseo.com/rss.xml';

export function createNow({ section, api, reduce = false, onChange = () => {} }) {
  const css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim();
  const $ = id => section.querySelector('#' + id);
  const player = $('np'), cover = $('np-cover'), music = $('np-music'), day = $('np-day');
  let act = ACTS.away, tz = 'America/Los_Angeles';

  /* ---------- the cover: a small spin grid whose temperature follows the activity ---------- */
  const ctx = cover.getContext('2d'), N = 12, th = new Float32Array(N * N);
  let T = 0.1, t = 0, raf = 0, onScreen = true;
  function frame() {
    const d = Math.min(devicePixelRatio || 1, 2), W = cover.clientWidth;
    if (!W) return;
    if (cover.width !== Math.round(W * d)) cover.width = cover.height = Math.round(W * d);
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, W);
    const P = W / N, L = P * 0.36, m = act.mode; T += (act.T - T) * 0.05; t += 0.016;
    ctx.strokeStyle = v(act.col); ctx.lineWidth = Math.max(1.3, W / 90); ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const k = i * N + j, r = Math.hypot(i - N / 2 + .5, j - N / 2 + .5);
      const target = m === 'wave' ? 0.9 * Math.sin(i * 0.7 - t * 3)
        : m === 'pump' ? 1.2 * Math.sin(t * 6) * (j % 2 ? 1 : -1)
        : m === 'scan' ? (Math.abs(((t * 4) % (N + 4)) - 2 - j) < 1 ? Math.PI / 2 : 0)
        : m === 'beat' ? 0.8 * Math.sin(t * 7 - r) * Math.exp(-r / 4)
        : m === 'swirl' ? Math.atan2(j - N / 2 + .5, i - N / 2 + .5) + Math.PI / 2
        : m === 'breathe' ? 0.25 * Math.sin(t * 0.9) : 0;
      th[k] += (target - th[k]) * 0.08 + (reduce ? 0 : (Math.random() - 0.5) * T);
      const cx = (i + .5) * P, cy = (j + .5) * P, dx = Math.sin(th[k]) * L, dy = -Math.cos(th[k]) * L;
      ctx.moveTo(cx - dx, cy - dy); ctx.lineTo(cx + dx, cy + dy);
    }
    ctx.stroke();
    raf = !reduce && onScreen && !document.hidden ? requestAnimationFrame(frame) : 0;
  }
  const wake = () => { if (!raf && !reduce) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) wake(); }).observe(cover);
  document.addEventListener('visibilitychange', wake);

  /* ---------- formatting ---------- */
  const clock = ms => new Date(ms).toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).toLowerCase();
  const hour = ms => new Date(ms).toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric' }).toLowerCase();
  const dur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}`;
  const ago = ms => { const m = Math.round((Date.now() - ms) / 60e3);
    return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : m < 2880 ? 'yesterday' : `${Math.round(m / 1440)} days ago`; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /* ---------- render ---------- */
  /* ---------- today's playlist: one spin per few minutes, tilted by the activity's temperature ---------- */
  let lastStrip = null;
  const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  function drawStrip() {
    if (!lastStrip) return;
    const { segs, d0, now, stops } = lastStrip, strip = $('np-strip'), D = 86400e3;
    let cv = strip.querySelector('canvas');
    if (!cv) { cv = document.createElement('canvas'); strip.replaceChildren(cv); cv.addEventListener('pointermove', hover); cv.addEventListener('pointerleave', () => cv.title = ''); }
    const r = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * r; cv.height = h * r;
    const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0);
    const g = c.createLinearGradient(0, 0, w, 0);
    stops.forEach(([col, f]) => g.addColorStop(f, col));
    c.fillStyle = g; c.globalAlpha = 0.85; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
    // One continuous trace: its roughness is the activity's temperature (calm sleep, jagged doom scrolling).
    const mid = h / 2, nowX = Math.min(w, (now - d0) / D * w), at = x => d0 + D * x / w;
    const vn = u => { const i0 = Math.floor(u), f = u - i0, s2 = f * f * (3 - 2 * f); return hash(i0) + (hash(i0 + 1) - hash(i0)) * s2; };
    const segAt = t => { for (const s of segs) if (t >= s.from && t < s.to) return s; return null; };
    const yAt = (x, T) => {
      const amp = (mid - 5) * (0.06 + 0.94 * Math.min(1, T / 1.6) ** 0.75), fq = 0.035 + 0.22 * T;
      return mid - amp * (0.65 * vn(x * fq) + 0.35 * vn(x * fq * 2.7 + 50));
    };
    const runs = []; let run = null;
    for (let x = 0; x <= nowX; x += 1) {
      const sg = segAt(at(x)), a = sg && ACTS[sg.k], key = sg ? sg.k : '-';
      const y = !a ? mid : a.mode === 'breathe' ? mid - 3.5 * Math.sin(x * 0.11) : yAt(x, a.T);
      if (!run || run.key !== key) { run = { key, a, pts: run ? [run.pts[run.pts.length - 1]] : [] }; runs.push(run); }
      run.pts.push([x, y]);
    }
    for (const r of runs) {
      if (r.pts.length < 2) continue;
      const col = r.a ? v(r.a.col) : 'rgba(127,168,230,.3)';
      if (r.a) {                                     // soft fill between the trace and the midline
        c.beginPath(); c.moveTo(r.pts[0][0], mid); r.pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(r.pts[r.pts.length - 1][0], mid); c.closePath();
        c.fillStyle = col; c.globalAlpha = 0.18; c.fill(); c.globalAlpha = 1;
      }
      c.beginPath(); r.pts.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y));
      c.strokeStyle = col; c.lineWidth = r.a ? 1.8 : 1.2; c.lineJoin = 'round'; c.stroke();
    }
    c.setLineDash([2, 5]); c.strokeStyle = 'rgba(220,228,238,.16)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(nowX, mid); c.lineTo(w, mid); c.stroke(); c.setLineDash([]);
    c.lineCap = 'round';
    const nx = (now - d0) / D * w;
    c.strokeStyle = v('--ink'); c.globalAlpha = 0.7; c.lineWidth = 1; c.beginPath(); c.moveTo(nx, 2); c.lineTo(nx, h - 2); c.stroke(); c.globalAlpha = 1;
  }
  function hover(e) {
    const cv = e.currentTarget; if (!lastStrip) return;
    const t = lastStrip.d0 + 86400e3 * Math.max(0, Math.min(1, e.offsetX / cv.clientWidth));
    const sg = lastStrip.segs.find(x => t >= x.from && t < x.to);
    cv.title = t > lastStrip.now ? `${clock(t)}, later today` : sg ? `${ACTS[sg.k].name}, ${clock(t)}` : `${clock(t)}, no update`;
  }
  { let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawStrip, 150); }); }

  function render(d) {
    tz = d.tz || tz;
    const k = d.status === 'offline' ? 'offline' : d.status === 'away' || !d.activity ? 'away' : d.activity.k;
    act = ACTS[k] || ACTS.away;
    player.style.setProperty('--acc', v(act.col));
    player.classList.toggle('on', d.status === 'live');
    $('np-k').textContent = d.status === 'live' ? 'Now playing' : d.status === 'sleeping' ? 'Lights out' : 'Not playing';
    $('np-title').textContent = act.name;
    const note = (d.activity && d.status === 'live' && d.activity.note) || SAYS[k] || '';
    $('np-note').textContent = note; $('np-note').hidden = !note;

    const time = $('np-time');
    if (d.activity && d.status !== 'away') {
      const mins = Math.max(0, Math.round((d.now - d.activity.since) / 60e3));
      $('np-since').textContent = `since ${clock(d.activity.since)}`;
      $('np-dur').textContent = dur(mins);
      $('np-bar').style.width = Math.min(100, mins / 180 * 100) + '%';
      time.hidden = false;
    } else time.hidden = true;

    const m = d.music;
    if (m && m.title) {
      music.hidden = false; music.classList.toggle('playing', !!m.playing);
      $('np-song').replaceChildren(el('span', 't', m.title), document.createTextNode(' '), el('span', 'a', m.artist ? `by ${m.artist}` : ''));
      $('np-when').textContent = m.playing ? 'Listening now' : `Last played ${ago(m.at)}`;
    } else music.hidden = true;

    // today's playlist
    const segs = (d.today || []).filter(s => ACTS[s.k]);
    if (segs.length && d.status !== 'offline') {
      day.hidden = false;
      $('np-date').textContent = new Date(d.now).toLocaleDateString('en-US', { timeZone: tz, weekday: 'long', month: 'short', day: 'numeric' });
      // A real clock of the day, midnight to midnight, drawn over Berkeley's sky for each hour.
      const strip = $('np-strip'), totals = $('np-totals'), sum = {};
      const { start: d0 } = sky.localDay(new Date(d.now)), D = 86400e3, pct = t => ((t - d0) / D * 100).toFixed(3) + '%';
      const stops = [];
      for (let i = 0; i <= 72; i++) {
        const t = d0 + D * i / 72, a = sky.sun(new Date(t)).alt;
        const f = Math.max(0, Math.min(1, (a + 10) / 20)), dusk = Math.max(0, 1 - Math.abs(a + 2) / 9);
        const c = [11 + 30 * f + 70 * dusk, 22 + 50 * f + 25 * dusk, 38 + 82 * f + 10 * dusk].map(Math.round);
        stops.push([`rgb(${c})`, i / 72]);
      }
      lastStrip = { segs, d0, now: d.now, stops };
      drawStrip();
      strip.title = '';
      segs.forEach(s => { sum[s.k] = (sum[s.k] || 0) + Math.round((s.to - s.from) / 60e3); });
      Object.entries(sum).sort((a, b) => b[1] - a[1]).forEach(([k2, mins]) => {
        const a = ACTS[k2], li = el('li', a.chaos ? 'chaos' : '');
        li.style.setProperty('--c', v(a.col)); li.style.setProperty('--tilt', `${Math.min(55, a.T * 34).toFixed(0)}deg`); li.append(a.name + ' ', el('b', '', dur(mins))); totals.appendChild(li);
      });
      const ticks = $('np-hours'), suns = $('np-suns'), st = sky.sunTimes(new Date(d.now));
      ticks.replaceChildren(...[0, 6, 12, 18, 24].map(h => { const e = el('span', '', h % 24 === 0 ? '12 am' : h === 12 ? 'noon' : hour(d0 + h * 3600e3)); e.style.left = (h / 24 * 100) + '%'; return e; }));
      suns.replaceChildren(...[['sunrise', st.rise], ['sunset', st.set]].filter(x => x[1]).map(([n, t]) => {
        const e = el('span', '', `${n} ${clock(+t)}`); e.style.left = pct(+t); return e; }));
    } else day.hidden = true;

    const w = $('np-work');
    if (d.work && d.work.text) { w.hidden = false; $('np-work-text').textContent = d.work.text; $('np-work-at').textContent = ago(d.work.at); }
    else w.hidden = true;

    section.hidden = false;
    drawStrip();                                   // needs the section visible to know its width
    onChange({ key: k, act, status: d.status, color: v(act.col) });
    wake(); if (reduce) frame();
  }

  async function poll() {
    try {
      const r = await fetch(api, { cache: 'no-store' });
      if (r.ok) render(await r.json());
    } catch { /* keep whatever is showing */ }
  }

  /* ---------- recent work from public GitHub commits ---------- */
  async function github() {
    const box = $('np-gh'), list = $('np-gh-list'), KEY = 'roobinseo:gh';
    try {
      let items = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (!items || Date.now() - items.at > 10 * 60e3) {
        const res = await fetch(`https://api.github.com/users/${GITHUB_USER}/repos?sort=pushed&per_page=3`), repos = res.ok ? await res.json() : [];
        const lists = await Promise.all(repos.map(r => fetch(`https://api.github.com/repos/${r.full_name}/commits?per_page=4`).then(x => x.ok ? x.json() : []).then(cs =>
          (Array.isArray(cs) ? cs : []).map(c => ({ msg: c.commit.message.split('\n')[0], repo: r.name, at: Date.parse(c.commit.author.date), url: c.html_url })))));
        items = { at: Date.now(), list: lists.flat().filter(c => !/^(create|delete|update) cname$/i.test(c.msg)).sort((a, b) => b.at - a.at).slice(0, 3) };
        sessionStorage.setItem(KEY, JSON.stringify(items));
      }
      if (!items.list.length) return;
      list.replaceChildren(...items.list.map(c => {
        const li = el('li'), a = el('a', '', c.msg); a.href = c.url;
        li.append(a, el('small', '', `${c.repo}, ${ago(c.at)}`)); return li;
      }));
      box.hidden = false;
    } catch { /* rate-limited or offline: leave the panel hidden */ }
  }

  /* ---------- latest entries on studywith. (its RSS feed) ---------- */
  async function studywith() {
    try {
      const r = await fetch(STUDYWITH_FEED, { cache: 'no-store' });
      if (!r.ok) return;
      const doc = new DOMParser().parseFromString(await r.text(), 'application/xml');
      const items = [...doc.querySelectorAll('item')].slice(0, 3).map(it => ({
        title: it.querySelector('title')?.textContent || '', url: it.querySelector('link')?.textContent || '',
        kind: it.querySelector('category')?.textContent || '', at: Date.parse(it.querySelector('pubDate')?.textContent || ''),
      })).filter(x => x.title && /^https:\/\/studywith\.roobinseo\.com\//.test(x.url));
      if (!items.length) return;
      $('np-sw-list').replaceChildren(...items.map(x => {
        const li = el('li'), a = el('a', '', x.title); a.href = x.url;
        const day = isNaN(x.at) ? '' : new Date(x.at).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
        li.append(a, el('small', '', [x.kind.split('·')[0].trim(), day].filter(Boolean).join(', '))); return li;
      }));
      $('np-sw').hidden = false;
    } catch { /* feed unreachable: leave hidden */ }
  }

  poll(); github(); studywith();
  setInterval(() => { if (!document.hidden) poll(); }, 30e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
}
