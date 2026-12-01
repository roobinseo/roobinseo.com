/* Berkeley's real sky behind the hero, plus a small popover with the numbers.
   Across the hero, left to right is midnight to midnight; height is altitude above the horizon. */
import * as sky from './sky.js';

const TZ = 'America/Los_Angeles';
const time = d => d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).toLowerCase();
const dayName = d => d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long' });
const dateShort = d => d.toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
const hm = ms => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)} h ${m % 60} min`; };
const minsec = s => `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;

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
  if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
  return { c, w, h };
}

/* A Moon disc with the right part lit (as seen from the northern hemisphere). */
function moonShape(c, x, y, r, m, lit = '#E9E4D4', dark = 'rgba(42,59,87,.9)') {
  c.fillStyle = dark; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  const side = m.waxing ? 1 : -1, k = m.lit;
  c.fillStyle = lit; c.beginPath();
  c.arc(x, y, r, -Math.PI / 2, Math.PI / 2, side < 0);
  c.ellipse(x, y, Math.abs(1 - 2 * k) * r, r, 0, Math.PI / 2, -Math.PI / 2, (k > 0.5) !== (side > 0));
  c.fill();
}
export function drawMoon(cv, m) { if (!cv.clientWidth) return; const { c, w, h } = canvasFor(cv); moonShape(c, w / 2, h / 2, Math.min(w, h) / 2 - 1, m); }

const mix = (a, b, f) => a.map((x, i) => Math.round(x + (b[i] - x) * f));
const NIGHT = [11, 22, 38], DAY = [27, 50, 86], DUSK = '238,143,107';

export function createSky({ canvas, els, reduce }) {
  let orbitAt = null, nextPasses = [];

  /* ---------- the background ---------- */
  function drawSky(now) {
    const { c, w, h } = canvasFor(canvas);
    const { start } = sky.localDay(now), span = 86400e3;
    const horizon = h * 0.84, top = h * 0.1;
    const sx = t => w * 0.04 + (t - start) / span * w * 0.92, sy = a => horizon - a / 90 * (horizon - top);
    const S = sky.sun(now), M = sky.moon(now);
    const f = Math.max(0, Math.min(1, (S.alt + 10) / 20));                 // 0 night … 1 day
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `rgb(${mix(NIGHT, DAY, f * 0.8)})`); g.addColorStop(1, `rgb(${mix(NIGHT, DAY, f)})`);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    document.documentElement.style.setProperty('--sky-low', mix(NIGHT, DAY, f).join(' '));   // carries on behind "Right now"

    const X = sx(+now);
    // Warm band low in the sky around sunrise and sunset.
    const dusk = Math.max(0, 1 - Math.abs(S.alt + 2) / 10);
    if (dusk > 0) {
      const rg = c.createRadialGradient(X, horizon, 0, X, horizon, w * 0.45);
      rg.addColorStop(0, `rgba(${DUSK},${(0.32 * dusk).toFixed(3)})`); rg.addColorStop(1, `rgba(${DUSK},0)`);
      c.fillStyle = rg; c.fillRect(0, 0, w, h);
    }
    // Today's paths, very faint.
    const path = (fn, col) => {
      c.strokeStyle = col; c.lineWidth = 1.2; c.setLineDash([2, 6]); c.beginPath(); let pen = false;
      for (let i = 0; i <= 144; i++) { const t = start + span * i / 144, a = fn(new Date(t)).alt;
        if (a < 0) { pen = false; continue; } pen ? c.lineTo(sx(t), sy(a)) : c.moveTo(sx(t), sy(a)); pen = true; }
      c.stroke(); c.setLineDash([]);
    };
    path(sky.sun, 'rgba(232,183,48,.28)'); path(sky.moon, 'rgba(233,228,212,.2)');
    // The Sun.
    if (S.alt > -1) {
      const y = sy(Math.max(S.alt, 0)), rg = c.createRadialGradient(X, y, 0, X, y, 130);
      rg.addColorStop(0, 'rgba(251,231,166,.75)'); rg.addColorStop(0.12, 'rgba(232,183,48,.45)'); rg.addColorStop(1, 'rgba(232,183,48,0)');
      c.fillStyle = rg; c.beginPath(); c.arc(X, y, 130, 0, 7); c.fill();
    }
    // The Moon.
    if (M.alt > 0) {
      const y = sy(M.alt), rg = c.createRadialGradient(X, y, 0, X, y, 50);
      rg.addColorStop(0, `rgba(233,228,212,${(0.25 * M.lit).toFixed(3)})`); rg.addColorStop(1, 'rgba(233,228,212,0)');
      c.fillStyle = rg; c.beginPath(); c.arc(X, y, 50, 0, 7); c.fill();
      moonShape(c, X, y, 11, M, 'rgba(233,228,212,.9)', 'rgba(14,26,44,.8)');
    }
    // The ISS, only while it is above Berkeley: a dot at its real altitude, with the pass drawn behind it.
    if (orbitAt) {
      const lk = sky.look(orbitAt(now));
      if (lk.alt > 0) {
        const pass = nextPasses.find(p => p.start <= now && p.end >= now);
        const ax = (az, alt) => w * 0.5 + Math.cos(alt * Math.PI / 180) * Math.sin(az * Math.PI / 180) * w * 0.42;   // looking south: east right, west left
        if (pass) { c.strokeStyle = 'rgba(127,168,230,.35)'; c.lineWidth = 1; c.beginPath();
          pass.track.forEach((p, i) => i ? c.lineTo(ax(p.az, p.alt), sy(p.alt)) : c.moveTo(ax(p.az, p.alt), sy(p.alt))); c.stroke(); }
        c.fillStyle = '#DCE9FF'; c.beginPath(); c.arc(ax(lk.az, lk.alt), sy(lk.alt), 3.5, 0, 7); c.fill();
        c.font = '12px "Schibsted Grotesk", sans-serif'; c.fillText('ISS', ax(lk.az, lk.alt) + 8, sy(lk.alt) + 4);
      }
    }
  }

  /* ---------- the numbers ---------- */
  function updateText(now) {
    const t = sky.sunTimes(now), y = sky.sunTimes(new Date(+now - 86400e3)), diff = Math.round((t.length - y.length) / 1000);
    els.sun.textContent = `Rises ${time(t.rise)}, sets ${time(t.set)}`;
    els.day.textContent = `${hm(t.length)} of daylight, ${Math.abs(diff) < 60 ? Math.abs(diff) + ' s' : minsec(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than yesterday`;
    els.light.textContent = `This sunlight left the Sun ${minsec(sky.sun(now).au * 499.005)} ago.`;
    const m = sky.moon(now), full = sky.nextPhase(now, 180), nw = sky.nextPhase(now, 0);
    const next = full && (!nw || full < nw) ? ['Full moon', full] : ['New moon', nw];
    els.moon.textContent = `${sky.phaseName(m)}, ${Math.round(m.lit * 100)}% lit`;
    els.moonNext.textContent = `${next[0]} on ${dateShort(next[1])}. ${m.alt > 0 ? `Up now in the ${sky.compass(m.az)}.` : 'Below the horizon now.'}`;
    drawMoon(els.moonIcon, m);
    updateISS(now);
  }
  function updateISS(now) {
    if (!orbitAt) return;
    const p = orbitAt(now), lk = sky.look(p);
    const ll = `${Math.abs(p.lat).toFixed(1)}°${p.lat >= 0 ? 'N' : 'S'}, ${Math.abs(p.lon).toFixed(1)}°${p.lon >= 0 ? 'E' : 'W'}`;
    els.iss.textContent = lk.alt > 0 ? `Above Berkeley now, ${Math.round(lk.alt)}° up in the ${sky.compass(lk.az)}`
      : `Over ${ll}, ${Math.round(p.height)} km up, ${Math.round(lk.range).toLocaleString('en-US')} km away`;
    const v1 = nextPasses.find(q => q.visible && q.end > now);
    if (v1) {
      const today = sky.localDay(now), when = v1.start < today.end ? 'tonight' : v1.start < today.end + 86400e3 ? 'tomorrow' : dayName(v1.start);
      els.pass.textContent = v1.start <= now ? `Visible right now, ${sky.compass(v1.startAz)} to ${sky.compass(v1.endAz)}.`
        : `Next visible pass ${when} at ${time(v1.start)}, ${sky.compass(v1.startAz)} to ${sky.compass(v1.endAz)}, up to ${Math.round(v1.max.alt)}°.`;
    } else els.pass.textContent = 'No visible passes in the next three days.';
  }

  async function loadISS() {
    try {
      const el = await cached('sky-iss', 6, async () => {
        // wheretheiss.at first: CelesTrak refuses repeat downloads from one address within a couple of hours.
        try { const t = await getJSON('https://api.wheretheiss.at/v1/satellites/25544/tles'); return sky.fromTLE(t.line1, t.line2); }
        catch { return (await getJSON('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=json'))[0]; }
      });
      orbitAt = sky.orbit(el);
      nextPasses = sky.passes(orbitAt, new Date(), 96);
      els.issBox.hidden = false; const now = new Date(); updateISS(now); drawSky(now);
    } catch { els.issBox.hidden = true; }
  }
  async function loadWeather() {
    try {
      const w = await cached('sky-wx', 0.25, () => getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${sky.HOME.lat}&longitude=${sky.HOME.lon}&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m&timezone=${encodeURIComponent(TZ)}`));
      const cur = w.current, C = Math.round(cur.temperature_2m), F = Math.round(cur.temperature_2m * 9 / 5 + 32);
      els.wxShort.textContent = `${F}°F ${WX[cur.weather_code] ?? ''}`.trim();
      els.wx.textContent = `${C} °C (${F} °F), ${WX[cur.weather_code] ?? 'weather unknown'}`;
      els.wxMore.textContent = `Wind ${Math.round(cur.wind_speed_10m)} km/h, humidity ${Math.round(cur.relative_humidity_2m)}%`;
      els.wxBox.hidden = false;
    } catch { els.wxBox.hidden = true; }
  }

  /* ---------- the popover ---------- */
  const open = on => { els.button.setAttribute('aria-expanded', on); els.panel.hidden = !on; if (on) updateText(new Date()); };
  els.button.addEventListener('click', e => { e.stopPropagation(); open(els.panel.hidden); });
  document.addEventListener('click', e => { if (!els.panel.hidden && !els.panel.contains(e.target)) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !els.panel.hidden) { open(false); els.button.focus(); } });

  const tick = () => { els.clock.textContent = time(new Date()); };
  tick(); drawSky(new Date()); updateText(new Date()); loadISS(); loadWeather();
  setInterval(tick, 10e3);
  setInterval(() => { const now = new Date();
    if (orbitAt && sky.look(orbitAt(now)).alt > 0) drawSky(now);           // the station moves fast; the rest doesn't
    if (!els.panel.hidden) updateISS(now); }, reduce ? 10e3 : 2e3);
  setInterval(() => { const now = new Date(); drawSky(now); if (!els.panel.hidden) updateText(now); }, 60e3);
  setInterval(loadWeather, 15 * 60e3);
  setInterval(loadISS, 6 * 3600e3);
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => drawSky(new Date()), 150); });
}
