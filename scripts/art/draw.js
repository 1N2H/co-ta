// The woodcut drawings of the app (src/art/*.svg). Runs in a browser page: `node scripts/art/make.cjs`.
// Every line is cut into short steps and pushed a little off its course, like a knife in wood. That is
// done here, once: the app shows plain paths and needs no (slow) SVG filters.
const INK = '#1b1512', PAPER = '#f6ecd4', GREEN = '#2c6e4c', LEAF = '#7fae7c', RED = '#c23b27', CLAY = '#e08a5c', GOLD = '#f0b52e', BLUE = '#1d4f91', WOOD = '#cc9a65', FOAM = '#8fc0dc';
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Smooth noise that repeats every `period` in x, so that tiles join up. */
function noise(period, cell) {
  const nx = Math.round(period / cell), ny = 64;
  const g = Array.from({ length: nx * ny }, () => rnd() * 2 - 1);
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const u = ((x / cell) % nx + nx) % nx, v = ((y / cell) % ny + ny) % ny;
    const i = Math.floor(u), k = Math.floor(v), a = s(u - i), b = s(v - k);
    const at = (p, q) => g[((q % ny) * nx) + (p % nx)];
    return (at(i, k) * (1 - a) + at(i + 1, k) * a) * (1 - b) + (at(i, k + 1) * (1 - a) + at(i + 1, k + 1) * a) * b;
  };
}

function sheet(w, h, amp = 1.3, cell = 12) {
  const nx = noise(w, cell), ny = noise(w, cell), out = [];
  const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const f = (n) => String(Math.round(n * 10) / 10);
  const cut = (d, m, step = 4) =>
    // Each stroke of a path on its own; the shape is placed (matrix m) before it is cut.
    d.split(/(?=M)/).filter((x) => x.trim()).map((part) => {
      probe.setAttribute('d', part);
      const L = probe.getTotalLength(), n = Math.max(2, Math.ceil((L * Math.abs(m.s)) / step)), pts = [];
      for (let i = 0; i <= n; i++) {
        const p = probe.getPointAtLength((L * i) / n), x = m.x + p.x * m.s * (m.flip ? -1 : 1), y = m.y + p.y * m.s;
        pts.push(f(x + nx(x, y) * amp) + ' ' + f(y + ny(x, y + 300) * amp));
      }
      return 'M' + pts.join('L') + (/z\s*$/i.test(part) ? 'Z' : '');
    }).join('');
  const api = {
    m: { x: 0, y: 0, s: 1, flip: false },
    at(x, y, s, draw, flip = false) { const old = api.m; api.m = { x, y, s, flip }; draw(api); api.m = old; return api; },
    p(d, fill = 'none', stroke = INK, width = 2.6, extra = '') {
      out.push(`<path d="${cut(d, api.m)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${f(width)}" stroke-linejoin="round" stroke-linecap="round"` : ''}${extra}/>`);
      return api;
    },
    raw(x) { out.push(x); return api; },
    done: (attrs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${attrs}>${out.join('')}</svg>`,
  };
  return api;
}

// ---- things on the land ---------------------------------------------------------------
const peak = (c, k) => (a) => {
  if (k === 0) a.p('M-46 0C-44 -30 -36 -46 -27 -47C-17 -45 -12 -24 -8 0Z', c).p('M6 0C12 -28 20 -42 29 -43C39 -40 45 -20 50 0Z', c).p('M-26 0C-20 -46 -10 -78 1 -80C13 -76 22 -40 27 0Z', c)
    .p('M1 -70C-4 -48 -9 -28 -14 -10M7 -54C7 -38 5 -22 4 -10M15 -32L18 -10M-29 -36L-36 -10M33 -32L39 -10', 'none', INK, 2);
  if (k === 1) a.p('M-34 0C-38 -34 -30 -60 -16 -66C-2 -68 4 -44 8 -30C12 -40 18 -46 25 -44C35 -40 38 -20 40 0Z', c)
    .p('M-17 -56C-24 -40 -26 -24 -26 -8M-9 -50C-10 -34 -13 -20 -14 -8M1 -28C0 -20 -1 -14 -2 -8M24 -34C20 -24 18 -16 17 -8M30 -24L31 -8', 'none', INK, 2);
  if (k === 2) a.p('M-20 0C-24 -40 -18 -92 -4 -98C10 -94 20 -44 22 0Z', c).p('M14 0C18 -20 26 -30 34 -30C42 -26 46 -12 48 0Z', c)
    .p('M-5 -86C-10 -60 -12 -36 -13 -12M2 -72C2 -50 1 -30 0 -12M9 -46L12 -12M34 -20L36 -8', 'none', INK, 2);
};
/** Low rice-field hill with terraces. */
const hill = (c) => (a) => a.p('M-80 0C-66 -26 -40 -38 -14 -36C20 -34 52 -20 80 0Z', c).p('M-58 -8C-36 -22 6 -24 44 -10M-38 -20C-22 -28 0 -28 20 -22', 'none', INK, 2);
/** Areca palm: thin ringed trunk and a tuft of feathered leaves. */
const palm = (leaf) => (a) => {
  a.p('M-3 0C-2 -30 0 -60 3 -84L8 -84C6 -60 4 -30 4 0Z', PAPER).p('M-2 -18L4 -18M-1 -36L4 -36M1 -54L6 -54M2 -70L7 -70', 'none', INK, 1.8);
  for (const [x, y, k] of [[-34, -78, 14], [-26, -104, 10], [8, -114, 15], [36, -104, 10], [44, -78, 14]])
    a.p(`M5 -84C${(5 + x) / 2 - k * 0.3} ${(-84 + y) / 2 - k} ${x} ${y - 6} ${x} ${y}C${(5 + x) / 2 + k * 0.4} ${(-84 + y) / 2 + k * 0.4} 7 -80 5 -84Z`, leaf);
};
/** Village hall with the upturned roof corners. */
const hall = (roof, trim) => (a) =>
  a.p('M-40 0L-40 -24L40 -24L40 0Z', PAPER).p('M-22 0L-22 -24M22 0L22 -24M-8 0L-8 -18L8 -18L8 0', 'none', INK, 2.4)
    .p('M-62 -26C-50 -28 -40 -36 -32 -52L32 -52C40 -36 50 -28 62 -26C64 -32 66 -34 68 -36C66 -22 60 -18 52 -18L-52 -18C-60 -18 -66 -22 -68 -36C-66 -34 -64 -32 -62 -26Z', roof)
    .p('M-26 -46L-34 -24M-13 -48L-17 -23M0 -48L0 -23M13 -48L17 -23M26 -46L34 -24', 'none', INK, 1.8).p('M-34 -54C-20 -50 20 -50 34 -54L36 -60C20 -56 -20 -56 -36 -60Z', trim);
/** Flag tower. */
const tower = (body, flag) => (a) =>
  a.p('M-34 0L-28 -26L28 -26L34 0Z', body).p('M-20 -26L-15 -52L15 -52L20 -26Z', body).p('M-7 0L-7 -12C-5 -18 5 -18 7 -12L7 0M-30 -13L-14 -13M14 -13L30 -13M-17 -39L17 -39', 'none', INK, 2)
    .p('M0 -52L0 -104', 'none', INK, 3).p('M0 -103C14 -110 24 -96 42 -102C38 -94 38 -86 42 -78C24 -72 14 -86 0 -79Z', flag);
const boat = (flag) => (a) =>
  a.p('M4 -14L4 -76', 'none', INK, 3).p('M2 -74C-22 -66 -38 -44 -40 -18L2 -18Z', PAPER).p('M8 -66C24 -56 32 -38 32 -18L8 -18Z', PAPER)
    .p('M2 -60C-12 -52 -24 -40 -34 -34M2 -44C-14 -36 -28 -28 -39 -24M8 -50L26 -36M8 -36L31 -26', 'none', INK, 1.8)
    .p('M4 -76C14 -82 18 -72 28 -76L26 -64C18 -62 12 -70 4 -66Z', flag)
    .p('M-58 -14C-40 -4 36 -4 62 -20C58 -2 48 10 38 12C16 18 -22 18 -40 10C-50 6 -56 -4 -58 -14Z', GOLD).p('M-48 -3C-20 5 26 5 54 -7', 'none', INK, 2).p('M44 -8L46 -8', 'none', INK, 5);

const files = {};

/** Trịnh, the North: steep limestone peaks and the flag tower. Nguyễn, the South: hills, palms, a village hall. */
files['land-red'] = sheet(460, 150).at(66, 142, 1.12, peak(CLAY, 1)).at(150, 146, 1.2, peak(CLAY, 2)).at(395, 144, 1.05, peak(CLAY, 0)).at(270, 146, 1.05, tower(PAPER, GOLD)).done();
files['land-green'] = sheet(460, 150).at(350, 146, 1.15, hill(LEAF)).at(110, 146, 1.1, peak(LEAF, 0)).at(240, 146, 0.98, hall(GOLD, RED)).at(385, 132, 1.0, palm(LEAF)).at(426, 146, 0.86, palm(LEAF), true).at(40, 146, 0.8, palm(LEAF)).done();
// A second stretch of each bank, so that the two sides of a wide screen are not the same.
files['bank-green'] = sheet(330, 150).at(236, 146, 1.1, hill(LEAF)).at(64, 146, 1.0, peak(LEAF, 1)).at(140, 146, 1.2, peak(LEAF, 2)).at(210, 138, 0.92, palm(LEAF), true).at(300, 146, 0.8, palm(LEAF)).done();
files['bank-red'] = sheet(330, 150).at(84, 146, 1.25, peak(CLAY, 0)).at(200, 146, 0.9, hill(CLAY)).at(270, 146, 1.15, peak(CLAY, 1), true).done();
files['boat-red'] = sheet(130, 104).at(64, 84, 1, boat(RED)).done();
files['boat-green'] = sheet(130, 104).at(64, 84, 1, boat(LEAF), true).done();

// ---- the river: long carved swells that roll up into curls ------------------------------
{
  const W = 480, H = 100, a = sheet(W, H, 1.5, 15);
  const swell = (y, A, ph) => { let d = ''; for (let x = -12; x <= W + 12; x += 6) d += `${d ? 'L' : 'M'}${x} ${y + A * Math.sin((2 * Math.PI * x) / 160 + ph)}`; return d; };
  a.p(`M-20 3L${W + 20} 3L${W + 20} 97L-20 97Z`, BLUE, INK, 5);
  a.p(swell(24, 5, 0), 'none', FOAM, 3).p(swell(37, 5, 0.5), 'none', PAPER, 2.6).p(swell(50, 5, 1), 'none', FOAM, 3).p(swell(63, 5, 1.5), 'none', PAPER, 2.6).p(swell(76, 5, 2), 'none', FOAM, 3);
  const curl = (x, y, s, flip) => a.at(x, y, s, () => {
    a.p('M-40 16C-26 14 -20 -2 -8 -14C4 -26 26 -24 30 -6C32 8 16 16 8 6C10 14 24 18 44 16Z', BLUE, null)
      .p('M-40 16C-26 14 -20 -2 -8 -14C4 -26 26 -24 30 -6C32 8 14 14 8 2C5 -7 17 -12 19 -3', 'none', PAPER, 3.4).p('M-24 17C-14 8 -10 -2 -2 -8M-8 17C-4 10 -3 6 0 1', 'none', FOAM, 2.8);
  }, flip);
  curl(86, 40, 1.05, false); curl(246, 66, 1.1, false); curl(330, 34, 0.9, true); curl(420, 64, 0.98, false); curl(160, 72, 0.8, true);
  files.river = a.done();
}

// ---- frames -----------------------------------------------------------------------------
// Cut into nine by border-image (slice 20): the outer edge wobbles, the inner one lies under the fill.
files.frame = sheet(120, 120, 2.6, 11).p('M9 9L111 9L111 111L9 111Z', 'none', INK, 13).done();
/** War drum: a charge that is left, and one that is used up. */
const drum = (on) => sheet(44, 44, 1, 9).at(22, 24, 1.12, (a) =>
  a.p('M-15 -10C-19 0 -19 6 -14 14L14 14C19 6 19 0 15 -10Z', on ? GOLD : 'none', INK, 2.8).p('M-15 -10C-12 -17 12 -17 15 -10C12 -4 -12 -4 -15 -10Z', on ? PAPER : 'none', INK, 2.6)
    .p('M-15 -3L-7 13L0 -3L7 13L15 -3', 'none', INK, 2)).done(on ? '' : ' opacity="0.42"');
files['drum'] = drum(true);
files['drum-used'] = drum(false);
const burst = (fill) => {
  const a = sheet(320, 150, 1.6, 10), n = 28;
  let d = ''; seed = 77;
  for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2 - Math.PI / 2 + 0.06, k = i % 2 ? 0.8 : 0.94 + rnd() * 0.08; d += `${i ? 'L' : 'M'}${156 + Math.cos(t) * 154 * k} ${71 + Math.sin(t) * 70 * k}`; }
  return a.at(5, 7, 1, () => a.p(d + 'Z', INK, INK, 3)).p(d + 'Z', fill, INK, 4).done(' preserveAspectRatio="none"');
};
files.burst = burst(GOLD);
files['burst-rest'] = burst('#cdbb92'); // no Troop can charge now

// ---- one half of the board, castle at the top; the app turns it for the side at the bottom -----
// 60 units to a tile, 9 units (BLEED in Board.tsx) around for the walls that stick out. The land is brown
// on both sides, as on the author's board, and ends just past the last row (LAND in Board.tsx).
for (const [side, wall] of [['red', RED], ['green', GREEN]]) {
  const U = 60, B = 9, LAND = 4.72, a = sheet(9 * U + 2 * B, Math.ceil(LAND * U) + 2 * B, 1.1, 14), x = (n) => B + n * U;
  a.p(`M${x(0) - 3} ${x(0) - 3}L${x(9) + 3} ${x(0) - 3}L${x(9) + 3} ${x(LAND)}L${x(0) - 3} ${x(LAND)}Z`, WOOD, INK, 4.5);
  for (let i = 0; i < 9; i++) a.p(`M${x(i + 0.5)} ${x(0.5)}L${x(i + 0.5)} ${x(4.5)}`, 'none', INK, 1.7, ' opacity="0.6"');
  for (let i = 0; i < 5; i++) a.p(`M${x(0.5)} ${x(i + 0.5)}L${x(8.5)} ${x(i + 0.5)}`, 'none', INK, 1.7, ' opacity="0.6"');
  // Citadel wall with a bastion on each side, as on old maps.
  const cx = x(4.5), cy = x(1.5), r = 1.5 * U - 4, g = 21, k = 7;
  const w = `M${cx - r} ${cy - r}L${cx - g} ${cy - r}l0 ${-k}l${2 * g} 0l0 ${k}L${cx + r} ${cy - r}L${cx + r} ${cy - g}l${k} 0l0 ${2 * g}l${-k} 0L${cx + r} ${cy + r}L${cx + g} ${cy + r}l0 ${k}l${-2 * g} 0l0 ${-k}L${cx - r} ${cy + r}L${cx - r} ${cy + g}l${-k} 0l0 ${-2 * g}l${k} 0Z`;
  a.p(w, 'none', INK, 10.5).p(w, 'none', wall, 5.5);
  files['half-' + side] = a.done();
}

window.files = files;

// ---- wood grain: long dark streaks and a few bare specks, one tile ------------------------
window.grain = () => {
  const N = 384, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), im = g.createImageData(N, N), n1 = noise(N, 96), g2 = Array.from({ length: N }, () => rnd());
  seed = 5; const rows = Array.from({ length: N }, () => rnd());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const wob = Math.round(n1(x, y % 64) * 5), r = rows[(y + wob + N) % N], long = n1(x + r * 900, 200 + ((y * 7) % 40));
    const i = 4 * (y * N + x), dark = r > 0.62 && long > -0.05 ? Math.min(1, (r - 0.62) * 3 * (long + 0.3)) : 0, speck = rnd() > 0.996;
    im.data.set(speck ? [246, 236, 212, 70] : [20, 12, 6, Math.round((dark * 70) / 12) * 12], i);
  }
  g.putImageData(im, 0, 0);
  return c.toDataURL('image/png');
};
