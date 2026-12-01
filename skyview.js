/* "The sky over Berkeley": today's Sun and Moon altitude, weather, moon phase and the ISS. */
import * as sky from './sky.js';

const TZ = 'America/Los_Angeles';
const css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim();
const time = d => d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).toLowerCase();
const dayName = d => d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long' });
const dateShort = d => d.toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
const hm = ms => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)} h ${m % 60} min`; };
const ms = s => `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;

/* WMO weather codes, as Open-Meteo reports them. */
const WX = { 0: 'clear', 1: 'mostly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'freezing fog',
  51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle',
  61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow',
  77: 'snow grains', 80: 'rain showers', 81: 'rain showers', 82: 'heavy showers', 85: 'snow showers', 86: 'snow showers',
  95: 'thunderstorms', 96: 'thunderstorms with hail', 99: 'thunderstorms with hail' };

async function cached(key, hours, load) {
  try { const c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.t < hours * 3600e3) return c.v; } catch {}
  const val = await load();
  try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v: val })); } catch {}
  return val;
}
const getJSON = async url => { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); };

function canvasFor(cv) {
  const r = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
  cv.width = w * r; cv.height = h * r;
  const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
  return { c, w, h };
}

/* A small Moon with the right part lit (as seen from the northern hemisphere). */
export function drawMoon(cv, m) {
  const { c, w, h } = canvasFor(cv), r = Math.min(w, h) / 2 - 1, x = w / 2, y = h / 2;
  c.fillStyle = '#2A3B57'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  const side = m.waxing ? 1 : -1, k = m.lit;
  c.fillStyle = '#E9E4D4'; c.beginPath();
  c.arc(x, y, r, -Math.PI / 2, Math.PI / 2, side < 0);                       // the lit half-disc
  c.ellipse(x, y, Math.abs(1 - 2 * k) * r, r, 0, Math.PI / 2, -Math.PI / 2, (k > 0.5) === (side > 0) ? false : true);
  c.fill();
}

export function createSky({ canvas, moonCanvas, els, reduce }) {
  let orbitAt = null, nextPasses = [];

  function drawChart(now) {
    const { c, w, h } = canvasFor(canvas), P = { l: 34, r: 10, t: 12, b: 26 };
    const { start, end } = sky.localDay(now), span = end - start;
    const LO = -30, HI = 80;
    const sx = t => P.l + (t - start) / span * (w - P.l - P.r), sy = a => h - P.b - (Math.max(LO, Math.min(HI, a)) - LO) / (HI - LO) * (h - P.t - P.b);
    const N = 288, S = [], M = [];
    for (let i = 0; i <= N; i++) { const t = start + span * i / N, d = new Date(t); S.push([t, sky.sun(d).alt]); M.push([t, sky.moon(d).alt]); }
    // Sky colour: lighter while the Sun is up, shading through twilight.
    const g = c.createLinearGradient(P.l, 0, w - P.r, 0);
    S.forEach(([t, a], i) => { if (i % 4) return; const f = Math.max(0, Math.min(1, (a + 12) / 18));
      g.addColorStop((t - start) / span, `rgba(127,168,230,${(0.03 + 0.13 * f).toFixed(3)})`); });
    c.fillStyle = g; c.fillRect(P.l, P.t, w - P.l - P.r, h - P.t - P.b);
    c.strokeStyle = v('--line'); c.lineWidth = 1; c.fillStyle = v('--soft'); c.font = `12px ${v('--sans')}`; c.textAlign = 'center';
    for (let hr = 0; hr <= 24; hr += 6) {
      const X = sx(start + hr * 3600e3);
      c.beginPath(); c.moveTo(X, P.t); c.lineTo(X, h - P.b); c.stroke();
      if ((hr === 0 || hr === 24) && w < 560) continue;
      c.fillText(hr === 0 || hr === 24 ? 'midnight' : hr === 12 ? 'noon' : hr < 12 ? `${hr} am` : `${hr - 12} pm`, Math.min(Math.max(X, P.l + 24), w - P.r - 26), h - P.b + 17);
    }
    c.textAlign = 'right'; [0, 30, 60].forEach(a => c.fillText(a + '°', P.l - 6, sy(a) + 4));
    c.strokeStyle = v('--soft'); c.beginPath(); c.moveTo(P.l, sy(0)); c.lineTo(w - P.r, sy(0)); c.stroke();
    c.textAlign = 'left'; c.font = `italic 13px ${v('--serif')}`; c.fillText('horizon', P.l + 4, sy(0) + 15);
    const curve = (pts, col, lw, dash) => { c.strokeStyle = col; c.lineWidth = lw; c.setLineDash(dash); c.beginPath();
      let pen = false; pts.forEach(([t, a]) => { if (a < LO) { pen = false; return; } pen ? c.lineTo(sx(t), sy(a)) : c.moveTo(sx(t), sy(a)); pen = true; });
      c.stroke(); c.setLineDash([]); };
    c.save(); c.beginPath(); c.rect(P.l, P.t, w - P.l - P.r, h - P.t - P.b); c.clip();
    curve(M, '#E9E4D4', 1.4, [4, 4]);
    curve(S, v('--gold'), 2.2, []);
    // ISS passes above 10° today, as ticks on the horizon.
    nextPasses.forEach(p => {
      if (p.maxT < start || p.maxT > end) return;
      c.fillStyle = p.visible ? v('--blue') : 'rgba(127,168,230,.35)'; c.fillRect(sx(+p.start), sy(0) - 4, Math.max(3, sx(+p.end) - sx(+p.start)), 8);
    });
    c.restore();
    // Now.
    const X = sx(+now), s = sky.sun(now), m = sky.moon(now);
    c.strokeStyle = v('--ink'); c.globalAlpha = 0.5; c.beginPath(); c.moveTo(X, P.t); c.lineTo(X, h - P.b); c.stroke(); c.globalAlpha = 1;
    if (m.alt >= LO) { c.fillStyle = '#E9E4D4'; c.beginPath(); c.arc(X, sy(m.alt), 4.5, 0, 7); c.fill(); }
    if (s.alt >= LO) { c.fillStyle = v('--gold'); c.beginPath(); c.arc(X, sy(s.alt), 6.5, 0, 7); c.fill(); }
    c.font = `12px ${v('--sans')}`; c.fillStyle = v('--ink'); c.textAlign = X > w - 90 ? 'right' : 'left';
    c.fillText('now', X + (X > w - 90 ? -6 : 6), P.t + 12);
  }

  function updateSunMoon(now) {
    const t = sky.sunTimes(now), y = sky.sunTimes(new Date(+now - 86400e3));
    const diff = Math.round((t.length - y.length) / 1000);
    els.sun.textContent = `Rises ${time(t.rise)}, sets ${time(t.set)}`;
    els.day.textContent = `${hm(t.length)} of daylight, ${Math.abs(diff) < 60 ? Math.abs(diff) + ' s' : ms(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than yesterday`;
    const s = sky.sun(now);
    els.light.textContent = `The sunlight reaching Berkeley now left the Sun ${ms(s.au * 499.005)} ago.`;
    const m = sky.moon(now), full = sky.nextPhase(now, 180), nw = sky.nextPhase(now, 0);
    const next = full && (!nw || full < nw) ? ['Full moon', full] : ['New moon', nw];
    els.moon.textContent = `${sky.phaseName(m)}, ${Math.round(m.lit * 100)}% lit`;
    els.moonNext.textContent = `${next[0]} on ${dateShort(next[1])}. ${m.alt > 0 ? `Up now, ${Math.round(m.alt)}° high in the ${sky.compass(m.az)}.` : 'Below the horizon now.'}`;
    drawMoon(moonCanvas, m);
  }

  function updateISS(now) {
    if (!orbitAt) return;
    const p = orbitAt(now), lk = sky.look(p);
    const ll = `${Math.abs(p.lat).toFixed(1)}°${p.lat >= 0 ? 'N' : 'S'}, ${Math.abs(p.lon).toFixed(1)}°${p.lon >= 0 ? 'E' : 'W'}`;
    els.iss.textContent = lk.alt > 0 ? `Above Berkeley right now, ${Math.round(lk.alt)}° high in the ${sky.compass(lk.az)}`
      : `Over ${ll}, ${Math.round(p.height)} km up at ${p.speed.toFixed(2)} km/s`;
    els.issFar.textContent = `${Math.round(lk.range).toLocaleString('en-US')} km from Berkeley`;
    const v1 = nextPasses.find(q => q.visible && q.end > now);
    if (v1) {
      const today = sky.localDay(now), when = v1.start < today.end ? 'Tonight' : v1.start < today.end + 86400e3 ? 'Tomorrow' : dayName(v1.start);
      const live = v1.start <= now;
      els.pass.textContent = `${live ? 'Visible now' : `Next visible pass: ${when} at ${time(v1.start)}`}, ${Math.max(1, Math.round((v1.end - v1.start) / 60000))} min, ${sky.compass(v1.startAz)} to ${sky.compass(v1.endAz)}, up to ${Math.round(v1.max.alt)}°.`;
    } else els.pass.textContent = 'No visible passes in the next three days.';
  }

  function updateAll() {
    const now = new Date();
    drawChart(now); updateSunMoon(now); updateISS(now);
  }

  async function loadISS() {
    try {
      const el = await cached('sky-iss', 6, async () => {
        try { return (await getJSON('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=json'))[0]; }
        catch { const t = await getJSON('https://api.wheretheiss.at/v1/satellites/25544/tles'); return sky.fromTLE(t.line1, t.line2); }
      });
      orbitAt = sky.orbit(el);
      const now = new Date();
      nextPasses = sky.passes(orbitAt, new Date(sky.localDay(now).start), 96);
      els.issBox.hidden = false; updateAll();
    } catch { els.issBox.hidden = true; }
  }

  async function loadWeather() {
    try {
      const w = await cached('sky-wx', 0.25, () => getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${sky.HOME.lat}&longitude=${sky.HOME.lon}&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m&timezone=${encodeURIComponent(TZ)}`));
      const cur = w.current, C = Math.round(cur.temperature_2m), F = Math.round(cur.temperature_2m * 9 / 5 + 32);
      els.wx.textContent = `${C} °C (${F} °F), ${WX[cur.weather_code] ?? 'weather unknown'}`;
      els.wxMore.textContent = `Wind ${Math.round(cur.wind_speed_10m)} km/h, humidity ${Math.round(cur.relative_humidity_2m)}%`;
      els.wxBox.hidden = false;
    } catch { els.wxBox.hidden = true; }
  }

  const tick = () => { els.clock.textContent = time(new Date()); };
  tick(); updateAll(); loadISS(); loadWeather();
  setInterval(tick, 10e3);
  setInterval(() => updateISS(new Date()), reduce ? 30e3 : 5e3);
  setInterval(updateAll, 5 * 60e3);
  setInterval(loadWeather, 15 * 60e3);
  setInterval(loadISS, 6 * 3600e3);
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => drawChart(new Date()), 150); });
}
