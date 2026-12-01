/* A small, honest Hopfield network: 20 × 20 spins, Hebbian couplings, Glauber dynamics.

   s_i ∈ {+1, −1}                       spin (neuron) i
   W_ij = (1/N) Σ_μ ξ_i^μ ξ_j^μ,  W_ii = 0   Hebb's rule over the stored patterns ξ^μ
   h_i  = Σ_j W_ij s_j                  the field spin i feels
   E    = −½ Σ_ij W_ij s_i s_j          energy; at T = 0 every update keeps it or lowers it
   P(s_i = +1) = 1 / (1 + e^(−2 h_i / T))   Glauber update at temperature T (T = 0 → sign of h_i)

   The field h is kept up to date incrementally, so a flip costs O(N). */

export const SIDE = 20, N = SIDE * SIDE;

/* Turn rows of '#' and '.' into a pattern, centered on the 20 × 20 grid.
   With `bg`, the background is split into two tones and the letter flips them. Plain letters are
   mostly blank background, so they look alike to the network (R and S agree on 87% of squares)
   and it can't tell them apart. Two-tone letters are about half lit and nearly unrelated. */
export function fromArt(rows, bg) {
  const p = new Int8Array(N).fill(-1);
  const top = Math.floor((SIDE - rows.length) / 2);
  rows.forEach((row, y) => {
    const left = Math.floor((SIDE - row.length) / 2);
    for (let x = 0; x < row.length; x++) if (row[x] === '#') p[(top + y) * SIDE + left + x] = 1;
  });
  if (bg) for (let i = 0; i < N; i++) { const b = bg(i % SIDE, (i / SIDE) | 0) ? 1 : -1; p[i] = p[i] > 0 ? -b : b; }
  return p;
}

export const SPLITS = {
  R: (x, y) => x < SIDE / 2,                               // left half lit
  S: (x, y) => y < SIDE / 2,                               // top half lit
  'ψ': (x, y) => (x - 9.5) ** 2 + (y - 9.5) ** 2 < 45,     // a lit disc
};
export const memoryOf = l => fromArt(l.art, SPLITS[l.name]);

export const LETTERS = [
  { name: 'R', art: [
    '###########.',
    '############',
    '###......###',
    '###......###',
    '###......###',
    '############',
    '###########.',
    '###....###..',
    '###.....###.',
    '###......###',
    '###......###',
    '###.......##',
  ] },
  { name: 'S', art: [
    '..##########',
    '.###########',
    '####........',
    '###.........',
    '####........',
    '.##########.',
    '..##########',
    '.........###',
    '..........##',
    '.........###',
    '############',
    '##########..',
  ] },
  { name: 'ψ', art: [
    '##....##....##',
    '##....##....##',
    '##....##....##',
    '##....##....##',
    '###...##...###',
    '.###..##..###.',
    '..##########..',
    '....######....',
    '......##......',
    '......##......',
    '......##......',
    '....######....',
  ] },
];

export function randomPattern(rand = Math.random) {
  const p = new Int8Array(N);
  for (let i = 0; i < N; i++) p[i] = rand() < 0.5 ? 1 : -1;
  return p;
}

export function createNet() {
  const W = new Float64Array(N * N), s = new Int8Array(N).fill(-1), h = new Float64Array(N);
  const TINY = 0.5 / N;                         // fields are whole multiples of 1/N; anything smaller is rounding
  const pats = [];

  function fields() {
    for (let i = 0; i < N; i++) { let a = 0; const r = i * N; for (let j = 0; j < N; j++) a += W[r + j] * s[j]; h[i] = a; }
  }
  function store(p) {
    pats.push(Int8Array.from(p));
    for (let i = 0; i < N; i++) {
      const r = i * N, pi = p[i] / N;
      for (let j = 0; j < N; j++) if (j !== i) W[r + j] += pi * p[j];
    }
    fields();
  }
  function forget(keep) {                       // keep the first `keep` patterns, rebuild W
    const kept = pats.splice(0, keep);
    pats.length = 0; W.fill(0);
    for (const p of kept) store(p);
    if (!kept.length) fields();
  }
  function set(state) { s.set(state); fields(); }
  function flip(j) {
    s[j] = -s[j];
    const d = 2 * s[j];
    for (let i = 0; i < N; i++) h[i] += W[i * N + j] * d;   // W is symmetric
  }
  /* One attempted update of a random spin. Returns true if it flipped. */
  function step(T, rand = Math.random) {
    const i = (rand() * N) | 0, hi = h[i];
    let up;
    if (T <= 1e-6) up = hi > TINY ? 1 : hi < -TINY ? -1 : s[i];   // a spin with zero field stays put
    else up = rand() < 1 / (1 + Math.exp(-2 * hi / T)) ? 1 : -1;
    if (up !== s[i]) { flip(i); return true; }
    return false;
  }
  function energy() { let e = 0; for (let i = 0; i < N; i++) e += s[i] * h[i]; return -e / 2; }
  function overlap(p) { let o = 0; for (let i = 0; i < N; i++) o += p[i] * s[i]; return o / N; }
  function stable() { for (let i = 0; i < N; i++) if (s[i] * h[i] < -TINY) return false; return true; }

  return { s, h, pats, store, forget, set, flip, step, energy, overlap, stable };
}

/* Start from pattern p with a fraction `noise` of its spins flipped. */
export function corrupt(p, noise, rand = Math.random) {
  const q = Int8Array.from(p);
  const idx = Array.from({ length: N }, (_, i) => i);
  for (let k = N - 1; k > 0; k--) { const j = (rand() * (k + 1)) | 0; [idx[k], idx[j]] = [idx[j], idx[k]]; }
  for (let k = 0; k < Math.round(noise * N); k++) q[idx[k]] = -q[idx[k]];
  return q;
}
