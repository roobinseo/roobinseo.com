/* Berkeley's sky, computed in the browser.
   Sun: NOAA / Astronomical Almanac low-precision formulas (about 0.01°).
   Moon: Astronomical Almanac low-precision series (about 0.3°).
   ISS: the secular part of SGP4 (J2 drift of node, perigee and mean anomaly, plus drag from n-dot),
   started from CelesTrak's latest orbital elements. Good to a few tens of km over a couple of days. */

export const HOME = { lat: 37.8716, lon: -122.2727, name: 'Berkeley' };
const R = Math.PI / 180, wrap = d => ((d % 360) + 360) % 360;

export const jd = date => date.getTime() / 86400000 + 2440587.5;
const gmst = J => wrap(280.46061837 + 360.98564736629 * (J - 2451545));       // degrees

/* Right ascension / declination (deg) -> altitude / azimuth (deg) at the observer. */
function altaz(ra, dec, J, at = HOME) {
  const H = (gmst(J) + at.lon - ra) * R, d = dec * R, p = at.lat * R;
  const alt = Math.asin(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(H));
  return { alt: alt / R, az: wrap(az / R) };
}
function eclToEq(lam, bet, eps) {
  const l = lam * R, b = bet * R, e = eps * R;
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  return { ra: wrap(ra / R), dec: dec / R };
}

export function sun(date) {
  const J = jd(date), n = J - 2451545;
  const L = wrap(280.460 + 0.9856474 * n), g = wrap(357.528 + 0.9856003 * n) * R;
  const lam = L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g), eps = 23.439 - 4e-7 * n;
  const au = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  const { ra, dec } = eclToEq(lam, 0, eps);
  return { lam, ra, dec, au, ...altaz(ra, dec, J) };
}

export function moon(date) {
  const J = jd(date), T = (J - 2451545) / 36525, s = x => Math.sin(x * R), c = x => Math.cos(x * R);
  const lam = wrap(218.32 + 481267.881 * T + 6.29 * s(135.0 + 477198.87 * T) - 1.27 * s(259.3 - 413335.36 * T)
    + 0.66 * s(235.7 + 890534.22 * T) + 0.21 * s(269.9 + 954397.74 * T) - 0.19 * s(357.5 + 35999.05 * T) - 0.11 * s(186.5 + 966404.03 * T));
  const bet = 5.13 * s(93.3 + 483202.02 * T) + 0.28 * s(228.2 + 960400.89 * T) - 0.28 * s(318.3 + 6003.15 * T) - 0.17 * s(217.6 - 407332.21 * T);
  const par = 0.9508 + 0.0518 * c(134.9 + 477198.85 * T) + 0.0095 * c(259.2 - 413335.38 * T) + 0.0078 * c(235.7 + 890534.23 * T) + 0.0028 * c(269.9 + 954397.70 * T);
  const { ra, dec } = eclToEq(lam, bet, 23.439 - 0.013 * T);
  const h = altaz(ra, dec, J);
  h.alt -= par * Math.cos(h.alt * R);                                     // seen from Berkeley, not Earth's centre
  const S = sun(date), elong = wrap(lam - S.lam);
  const psi = Math.acos(Math.cos(bet * R) * Math.cos(elong * R));          // angle Sun–Earth–Moon
  return { ...h, ra, dec, elong, lit: (1 - Math.cos(psi)) / 2, waxing: elong < 180, km: 6378.14 / Math.sin(par * R) };
}

export function phaseName(m) {
  const e = m.elong;
  if (e < 6 || e > 354) return 'New moon';                                // within about half a day
  if (Math.abs(e - 180) < 6) return 'Full moon';
  if (Math.abs(e - 90) < 4) return 'First quarter';
  if (Math.abs(e - 270) < 4) return 'Last quarter';
  return (e < 180 ? 'Waxing ' : 'Waning ') + (e < 90 || e > 270 ? 'crescent' : 'gibbous');
}

/* Next time the Moon's elongation reaches `target` degrees (180 full, 0 new). */
export function nextPhase(date, target) {
  const f = t => wrap(moon(new Date(t)).elong - target + 180) - 180;    // signed, -180..180
  let t = date.getTime(), prev = f(t);
  for (let i = 0; i < 31 * 4; i++) {
    const t2 = t + 6 * 3600e3, cur = f(t2);
    if (prev < 0 && cur >= 0) {                                            // crossed; refine by bisection
      let a = t, b = t2; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; f(m) < 0 ? a = m : b = m; }
      return new Date((a + b) / 2);
    }
    t = t2; prev = cur;
  }
  return null;
}

/* Times in a given UTC window when altitude(fn) crosses h0, by minute scan plus bisection. */
export function crossings(fn, t0, t1, h0, step = 60e3) {
  const out = []; let a = t0, fa = fn(new Date(a)).alt - h0;
  for (let t = t0 + step; t <= t1; t += step) {
    const fb = fn(new Date(t)).alt - h0;
    if ((fa < 0) !== (fb < 0)) {
      let lo = t - step, hi = t, flo = fa;
      for (let k = 0; k < 25; k++) { const m = (lo + hi) / 2, fm = fn(new Date(m)).alt - h0; (fm < 0) === (flo < 0) ? (lo = m, flo = fm) : hi = m; }
      out.push({ t: new Date((lo + hi) / 2), rising: fa < 0 });
    }
    a = t; fa = fb;
  }
  return out;
}

/* Midnight-to-midnight bounds of the Berkeley calendar day containing `date`. */
export function localDay(date, tz = 'America/Los_Angeles') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
    .formatToParts(date).map(p => [p.type, +p.value]));
  const asUTC = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  const off = asUTC - Math.floor(date.getTime() / 1000) * 1000;            // local minus UTC
  const start = Date.UTC(parts.year, parts.month - 1, parts.day) - off;
  return { start, end: start + 86400e3 };
}

export function sunTimes(date) {
  const { start, end } = localDay(date);
  const x = crossings(sun, start, end, -0.833);
  const rise = x.find(c => c.rising)?.t, set = x.find(c => !c.rising)?.t;
  return { rise, set, length: rise && set ? set - rise : null };
}

/* ---------- ISS ---------- */
const MU = 398600.4418, RE = 6378.137, J2 = 1.08262998905e-3, F = 1 / 298.257223563;

/* el: CelesTrak OMM JSON (EPOCH, MEAN_MOTION, ECCENTRICITY, INCLINATION, RA_OF_ASC_NODE, ARG_OF_PERICENTER, MEAN_ANOMALY, MEAN_MOTION_DOT). */
export function orbit(el) {
  const epoch = Date.parse(el.EPOCH + (/[zZ]|[+-]\d\d:\d\d$/.test(el.EPOCH) ? '' : 'Z'));
  const e = el.ECCENTRICITY, i = el.INCLINATION * R, ci = Math.cos(i), b2 = 1 - e * e;
  const n0 = el.MEAN_MOTION * 2 * Math.PI / 86400;                         // rad/s (Kozai)
  // Recover the Brouwer mean motion and semi-major axis, as SGP4 does.
  const a1 = Math.cbrt(MU / (n0 * n0)), d1 = 0.75 * J2 * (3 * ci * ci - 1) / (Math.sqrt(b2) * b2) * RE * RE;
  let del = d1 / (a1 * a1);
  const a0 = a1 * (1 - del * del - del * (1 / 3 + 134 * del * del / 81));
  del = d1 / (a0 * a0);
  const n = n0 / (1 + del), a = Math.cbrt(MU / (n * n));
  const k = 1.5 * J2 * (RE / (a * b2)) ** 2 * n;                          // J2 secular rates (rad/s)
  const Mdot = n + 0.5 * k * Math.sqrt(b2) * (3 * ci * ci - 1), wdot = -0.5 * k * (1 - 5 * ci * ci), Odot = -k * ci;
  const ndd = (el.MEAN_MOTION_DOT || 0) * 2 * Math.PI / 86400 / 86400;     // TLE field is n-dot / 2, rev/day²

  return function at(date) {
    const dt = (date.getTime() - epoch) / 1000;
    const M = el.MEAN_ANOMALY * R + Mdot * dt + ndd * dt * dt;
    const w = el.ARG_OF_PERICENTER * R + wdot * dt, O = el.RA_OF_ASC_NODE * R + Odot * dt;
    let E = M; for (let k2 = 0; k2 < 8; k2++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
    const r = a * (1 - e * Math.cos(E)), u = w + nu;
    const x = r * (Math.cos(O) * Math.cos(u) - Math.sin(O) * Math.sin(u) * ci);
    const y = r * (Math.sin(O) * Math.cos(u) + Math.cos(O) * Math.sin(u) * ci);
    const z = r * Math.sin(u) * Math.sin(i);
    const th = gmst(jd(date)) * R;                                          // rotate into Earth-fixed axes
    const X = x * Math.cos(th) + y * Math.sin(th), Y = -x * Math.sin(th) + y * Math.cos(th);
    const lon = Math.atan2(Y, X), p = Math.hypot(X, Y);
    let lat = Math.atan2(z, p * (1 - F * (2 - F)));                         // geodetic latitude (WGS84)
    for (let k2 = 0; k2 < 3; k2++) { const s = Math.sin(lat), N = RE / Math.sqrt(1 - F * (2 - F) * s * s); lat = Math.atan2(z + N * F * (2 - F) * s, p); }
    const sl = Math.sin(lat), Nh = RE / Math.sqrt(1 - F * (2 - F) * sl * sl), height = p / Math.cos(lat) - Nh;
    return { eci: [x, y, z], ecef: [X, Y, z], lat: lat / R, lon: lon / R, height, speed: Math.sqrt(MU * (2 / r - 1 / a)) };
  };
}

function observerECEF(at = HOME) {
  const p = at.lat * R, l = at.lon * R, s = Math.sin(p), N = RE / Math.sqrt(1 - F * (2 - F) * s * s);
  return [N * Math.cos(p) * Math.cos(l), N * Math.cos(p) * Math.sin(l), N * (1 - F * (2 - F)) * s];
}
const OBS = observerECEF();

/* The station seen from Berkeley: altitude, azimuth, range (km). */
export function look(pos, at = HOME) {
  const [X, Y, Z] = pos.ecef, d = [X - OBS[0], Y - OBS[1], Z - OBS[2]];
  const p = at.lat * R, l = at.lon * R;
  const east = -Math.sin(l) * d[0] + Math.cos(l) * d[1];
  const north = -Math.sin(p) * Math.cos(l) * d[0] - Math.sin(p) * Math.sin(l) * d[1] + Math.cos(p) * d[2];
  const up = Math.cos(p) * Math.cos(l) * d[0] + Math.cos(p) * Math.sin(l) * d[1] + Math.sin(p) * d[2];
  const rng = Math.hypot(east, north, up);
  return { alt: Math.asin(up / rng) / R, az: wrap(Math.atan2(east, north) / R), range: rng };
}

/* Is the station in sunlight? Cylindrical Earth-shadow test. */
export function sunlit(pos, date) {
  const S = sun(date), l = S.lam * R, eps = 23.439 * R;
  const u = [Math.cos(l), Math.sin(l) * Math.cos(eps), Math.sin(l) * Math.sin(eps)];
  const [x, y, z] = pos.eci, along = x * u[0] + y * u[1] + z * u[2];
  if (along > 0) return true;
  return Math.hypot(x - along * u[0], y - along * u[1], z - along * u[2]) > RE;
}

/* Passes over Berkeley above 10°, scanning `hours` ahead. A pass is visible when the sky is dark
   (Sun below −6°) and the station is still sunlit at its highest point. */
export function passes(at, from, hours = 72) {
  const out = []; let cur = null;
  for (let t = from.getTime(); t < from.getTime() + hours * 3600e3; t += 20e3) {
    const d = new Date(t), pos = at(d), lk = look(pos);
    if (lk.alt > 0) {
      if (!cur) cur = { start: d, startAz: lk.az, max: lk, maxT: d, track: [] };
      if (lk.alt > cur.max.alt) { cur.max = lk; cur.maxT = d; }
      cur.track.push(lk); cur.end = d; cur.endAz = lk.az;
    } else if (cur) {
      if (cur.max.alt >= 10) {
        cur.visible = sun(cur.maxT).alt < -6 && sunlit(at(cur.maxT), cur.maxT);
        out.push(cur);
      }
      cur = null;
    }
  }
  return out;
}

/* Parse a two-line element set into the same fields CelesTrak's JSON uses (fallback source). */
export function fromTLE(l1, l2) {
  const yy = +l1.slice(18, 20), day = +l1.slice(20, 32);
  const epoch = new Date(Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) + (day - 1) * 86400e3);
  return { EPOCH: epoch.toISOString(), INCLINATION: +l2.slice(8, 16), RA_OF_ASC_NODE: +l2.slice(17, 25),
    ECCENTRICITY: +('0.' + l2.slice(26, 33).trim()), ARG_OF_PERICENTER: +l2.slice(34, 42), MEAN_ANOMALY: +l2.slice(43, 51),
    MEAN_MOTION: +l2.slice(52, 63), MEAN_MOTION_DOT: +l1.slice(33, 43) };
}

export const compass = az => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8];

/* Great-circle distance in km. */
export function kmBetween(la1, lo1, la2, lo2) {
  const a = Math.sin((la2 - la1) * R / 2) ** 2 + Math.cos(la1 * R) * Math.cos(la2 * R) * Math.sin((lo2 - lo1) * R / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}
