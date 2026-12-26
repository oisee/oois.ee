'use strict';
// core.js - maths, seeded randomness, noise, and the mesh builder every generator uses.
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
};
function rng(seed) { let a = (seed * 2654435761) >>> 0; const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.r = (a, b) => a + (b - a) * f(); f.i = n => Math.floor(f() * n); f.pick = a => a[Math.floor(f() * a.length)]; f.get = () => a; f.set = x => { a = x; }; return f; }
// the shader's h11, in the shader's precision: what the glass shows, the snow outside must know
const fr = Math.fround, h11 = p => { p = fr(fr(p) * fr(.1031)); p = fr(p - Math.floor(p)); p = fr(p * fr(p + fr(33.33))); p = fr(p * fr(p + p)); return fr(p - Math.floor(p)); };
const mod = (x, n) => ((x % n) + n) % n;

// gradient noise, about -1..1
const PERM = (() => { const r = rng(77), p = new Uint8Array(512), q = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = r.i(i + 1); [q[i], q[j]] = [q[j], q[i]]; } for (let i = 0; i < 512; i++) p[i] = q[i & 255]; return p; })();
const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
function noise(x, y = 0, z = 0) {
  let X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z; X &= 255; Y &= 255; Z &= 255;
  const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
  const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  return mix(mix(mix(grad(PERM[AA], x, y, z), grad(PERM[BA], x - 1, y, z), u), mix(grad(PERM[AB], x, y - 1, z), grad(PERM[BB], x - 1, y - 1, z), u), v),
    mix(mix(grad(PERM[AA + 1], x, y, z - 1), grad(PERM[BA + 1], x - 1, y, z - 1), u), mix(grad(PERM[AB + 1], x, y - 1, z - 1), grad(PERM[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
const fbm = (x, y, z, o = 4) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 11.3; y = y * 2.03 + 5.1; z = z * 2.03 + 3.7; a *= .5; } return s; };
// rounded, pillow-like heaps: high where |noise| is high, soft creases between
const billow = (x, y, z) => { const n = Math.abs(noise(x, y, z)); return Math.sqrt(n * n + .004) * 1.6; };

// matrices are 12 numbers: columns X, Y, Z axes and the origin
const M4 = {
  id: () => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  basis: (x, y, z, o) => [...x, ...y, ...z, ...o],
  trs: (o, yaw = 0, s = 1, pitch = 0, roll = 0) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const S = Array.isArray(s) ? s : [s, s, s];                                  // yaw * pitch(x) * roll(z)
    const rx = [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr], ry = [-cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr], rz = [sy * cp, -sp, cy * cp];
    return [...V.mul(rx, S[0]), ...V.mul(ry, S[1]), ...V.mul(rz, S[2]), ...o]; },
  pt: (m, p) => [m[0] * p[0] + m[3] * p[1] + m[6] * p[2] + m[9], m[1] * p[0] + m[4] * p[1] + m[7] * p[2] + m[10], m[2] * p[0] + m[5] * p[1] + m[8] * p[2] + m[11]],
  dir: (m, p) => [m[0] * p[0] + m[3] * p[1] + m[6] * p[2], m[1] * p[0] + m[4] * p[1] + m[7] * p[2], m[2] * p[0] + m[5] * p[1] + m[8] * p[2]],
  mul: (a, b) => { const c = i => M4.dir(a, [b[i], b[i + 1], b[i + 2]]); return [...c(0), ...c(3), ...c(6), ...M4.pt(a, [b[9], b[10], b[11]])]; },
};

// material numbers; the G-buffer shader switches on them
const MAT = { GEN: 0, SNOW: 1, CONCRETE: 2, WINDOW: 3, METAL: 4, MANDARIN: 5, NEEDLE: 6, BALL: 7, BULB: 8, LGLASS: 9, ICE: 10, PUFFER: 11, KNIT: 12, WOOL: 13, BOOT: 14, WOOD: 15, BARK: 16, SHEET: 17, LEAF: 18, CITY: 19, FACE: 20, FARRUN: 21 };

// one growing vertex buffer: position 3f, normal 3i8, uv 2f, colour 4u8, material 4u8  (32 bytes)
class Mesh {                                                   // .ice: icicles go to a mesh of their own (they are drawn see-through)
  constructor(cap = 1 << 14) { this.n = 0; this.ni = 0; this.ab = new ArrayBuffer(cap * 32); this.f = new Float32Array(this.ab); this.b = new Uint8Array(this.ab); this.s = new Int8Array(this.ab); this.ix = new Uint32Array(cap * 3);
    this.c = [255, 255, 255, 255]; this.m = [0, 0, 0, 0]; this.xf = null; }
  mat(id, seed = 0, a = 0, b = 0) { this.m = [id, seed & 255, a & 255, b & 255]; return this; }
  col(r, g, b, a = 1) { this.c = [r * 255, g * 255, b * 255, a * 255].map(x => clamp(Math.round(x), 0, 255)); return this; }
  v(p, n, u = 0, w = 0) {
    if ((this.n + 1) * 32 > this.ab.byteLength) { const ab = new ArrayBuffer(this.ab.byteLength * 2); new Uint8Array(ab).set(this.b); this.ab = ab; this.f = new Float32Array(ab); this.b = new Uint8Array(ab); this.s = new Int8Array(ab); }
    if (this.xf) { p = M4.pt(this.xf, p); n = V.norm(M4.dir(this.xf, n)); }
    const o = this.n * 8, k = this.n * 32, f = this.f, b = this.b, s = this.s;
    f[o] = p[0]; f[o + 1] = p[1]; f[o + 2] = p[2]; s[k + 12] = n[0] * 127; s[k + 13] = n[1] * 127; s[k + 14] = n[2] * 127; s[k + 15] = 0; f[o + 4] = u; f[o + 5] = w;
    b[k + 24] = this.c[0]; b[k + 25] = this.c[1]; b[k + 26] = this.c[2]; b[k + 27] = this.c[3]; b[k + 28] = this.m[0]; b[k + 29] = this.m[1]; b[k + 30] = this.m[2]; b[k + 31] = this.m[3];
    return this.n++;
  }
  t(a, b, c) { if (this.ni + 3 > this.ix.length) { const i = new Uint32Array(this.ix.length * 2); i.set(this.ix); this.ix = i; } this.ix[this.ni++] = a; this.ix[this.ni++] = b; this.ix[this.ni++] = c; }
  vq(p, n, u, w, c) { if (c) this.c = c; return this.v(p, n, u, w); }
  quad(a, b, c, d, uv) { const n = V.norm(V.cross(V.sub(b, a), V.sub(d, a))); uv = uv || [0, 0, V.len(V.sub(b, a)), V.len(V.sub(d, a))];
    const i = this.v(a, n, uv[0], uv[1]); this.v(b, n, uv[2], uv[1]); this.v(c, n, uv[2], uv[3]); this.v(d, n, uv[0], uv[3]); this.t(i, i + 1, i + 2); this.t(i, i + 2, i + 3); return this; }
  // axis-aligned box from corner to corner; skip: string of faces to leave out, of 'lrudbf'
  box(x0, y0, z0, x1, y1, z1, skip = '') { const S = c => !skip.includes(c);
    if (S('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, x1, y1]);
    if (S('b')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x0, y0, x1, y1]);
    if (S('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [z0, y0, z1, y1]);
    if (S('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [z0, y0, z1, y1]);
    if (S('u')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [x0, z0, x1, z1]);
    if (S('d')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, z0, x1, z1]); return this; }
  // smooth sheet from a position function; normals by differences; flip turns them over
  grid(nu, nv, f, flip = false, uvf = null, cf = null) {
    const P = new Float64Array((nu + 1) * (nv + 1) * 3), at = (i, j) => (i * (nv + 1) + j) * 3, base = this.n;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = f(i / nu, j / nv, i, j), k = at(i, j); P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2]; }
    const g = k => [P[k], P[k + 1], P[k + 2]], e = f.closedV;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const a = g(at(Math.min(i + 1, nu), j)), b = g(at(Math.max(i - 1, 0), j)), c = g(at(i, e ? (j + 1 > nv ? 1 : j + 1) : Math.min(j + 1, nv))), d = g(at(i, e ? (j - 1 < 0 ? nv - 1 : j - 1) : Math.max(j - 1, 0)));
      let n = V.cross(V.sub(a, b), V.sub(c, d)); const l = V.len(n); n = l > 1e-12 ? V.mul(n, (flip ? -1 : 1) / l) : [0, 1, 0];
      const p = g(at(i, j)), uv = uvf ? uvf(i / nu, j / nv, p) : [i / nu, j / nv]; if (cf) cf(i / nu, j / nv, p, n); this.v(p, n, uv[0], uv[1]); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + nv + 1; this.t(a, b, a + 1); this.t(b, b + 1, a + 1); }
    return this; }
  // round tube along points; rad is a number or r(t, angle); flat squashes the section vertically
  tube(pts, rad, seg = 8, caps = true, uvS = 1) {
    const n = pts.length, base = this.n; let T = V.norm(V.sub(pts[1], pts[0])), N = Math.abs(T[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; N = V.norm(V.sub(N, V.mul(T, V.dot(N, T)))); let L = 0;
    for (let i = 0; i < n; i++) { T = V.norm(V.sub(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)])); N = V.norm(V.sub(N, V.mul(T, V.dot(N, T)))); const B = V.cross(T, N); if (i) L += V.len(V.sub(pts[i], pts[i - 1]));
      for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, d = V.add(V.mul(N, Math.cos(a)), V.mul(B, Math.sin(a))), r = typeof rad === 'function' ? rad(i / (n - 1), a) : rad; this.v(V.mad(pts[i], d, r), d, j / seg * uvS, L); } }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + seg + 1; this.t(a, a + 1, b); this.t(b, a + 1, b + 1); }
    if (caps) for (const e of [0, n - 1]) { const d = V.norm(V.sub(pts[e], pts[e ? n - 2 : 1])), c = this.v(pts[e], d, 0, 0), o = base + e * (seg + 1), k0 = this.n; for (let j = 0; j <= seg; j++) { const q = this.f, h = (o + j) * 8; const P = [q[h], q[h + 1], q[h + 2]]; const sx = this.xf; this.xf = null; const dd = sx ? V.norm(M4.dir(sx, d)) : d; this.v(P, dd, 0, 0); this.xf = sx; } for (let j = 0; j < seg; j++) this.t(c, k0 + j, k0 + j + 1); }
    return this; }
  // surface of revolution about y; profile [[radius, y], ...] from bottom to top
  lathe(o, prof, seg = 16, wob = null) { const f = (u, v) => { const x = u * (prof.length - 1), i = Math.min(Math.floor(x), prof.length - 2), k = x - i, r = mix(prof[i][0], prof[i + 1][0], k), y = mix(prof[i][1], prof[i + 1][1], k), a = v * TAU, w = wob ? wob(a, y) : 1; return [o[0] + Math.cos(a) * r * w, o[1] + y, o[2] + Math.sin(a) * r * w]; }; f.closedV = true;
    return this.grid(prof.length - 1, seg, f, false); }
  // lump of snow: noisy ellipsoid with a flat underside
  blob(o, r, seed = 0, amp = .22, nu = 8, nv = 12, fr = 1.7, flat = .35) { const f = (u, v) => { const a = v * TAU, b = u * Math.PI, d = [Math.sin(b) * Math.cos(a), -Math.cos(b), Math.sin(b) * Math.sin(a)];
      const k = 1 + amp * noise(d[0] * fr + seed * 3.1, d[1] * fr + seed * 7.7, d[2] * fr) * 1.6; return [o[0] + d[0] * r[0] * k, o[1] + (d[1] < 0 ? d[1] * flat : d[1]) * r[1] * k, o[2] + d[2] * r[2] * k]; }; f.closedV = true;
    return this.grid(nu, nv, f, false); }
  // snow lying on a ledge: x0..x1 long, from zb (back) to zf (front edge), y the ledge, h thick, ov hangs over the front
  snowBar(x0, x1, zb, zf, y, h, ov, seed, step = .1, fr = 2.2, nv = 9) {
    const n = Math.max(4, Math.ceil((x1 - x0) / step)), rx = Math.min(h * 1.1, (x1 - x0) * .3);
    return this.grid(n, nv, (u, v) => { const x = mix(x0 - .3 * ov, x1 + .3 * ov, u), de = Math.min(x - x0 + .3 * ov, x1 + .3 * ov - x), e = Math.sqrt(1 - Math.pow(1 - clamp(de / rx), 2));
      const hh = h * (.35 + .65 * e) * (1 + .45 * noise(x * fr, seed * 3.3, 1) + .22 * noise(x * fr * 2.7, seed * 1.7, 4)), oo = ov * (.6 + .4 * e) * (1 + .9 * noise(x * fr * .9, seed * 5.1, 9) + .4 * noise(x * fr * 3.1, seed, 2));
      const zf2 = zf + oo, r = Math.min(hh, (zf2 - zb) * .7);
      if (v < .45) { const k = v / .45, z = mix(zb, zf2 - r, k); return [x, y + hh * (1 - .06 * k * k + .16 * noise(x * fr * 1.3, z * fr * 1.3, seed * 2.1)), z]; }
      if (v < .85) { const a = (v - .45) / .4 * Math.PI * .5; return [x, y + hh * .94 * Math.cos(a) - hh * .12 * (a / 1.57), zf2 - r + r * Math.sin(a)]; }
      const k = (v - .85) / .15; return [x, y - hh * mix(.12, .16, Math.sin(k * 3.14)) + k * .0 , mix(zf2, zf - .02, k)]; }, true, (u, v, p) => [p[0], p[2]]); }
}

// surface nets over a distance function; matf(p) sets colour and material of each vertex
function surfaceNets(mesh, sdf, lo, hi, h, matf, ne = .004) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, D = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  // coarse skip: a cell far from the surface cannot hold it (distances here are close to Lipschitz 1)
  for (let k = 0; k < nz; k += 4) for (let j = 0; j < ny; j += 4) for (let i = 0; i < nx; i += 4) { const c = sdf(lo[0] + (i + 1.5) * h, lo[1] + (j + 1.5) * h, lo[2] + (k + 1.5) * h), far = Math.abs(c) > 4.2 * h * 1.5;
    for (let c2 = k; c2 < Math.min(k + 4, nz); c2++) for (let b = j; b < Math.min(j + 4, ny); b++) for (let a = i; a < Math.min(i + 4, nx); a++) D[id(a, b, c2)] = far ? c : sdf(lo[0] + a * h, lo[1] + b * h, lo[2] + c2 * h); }
  const vi = new Int32Array(nx * ny * nz).fill(-1), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const d = [0, 1, 2, 3, 4, 5, 6, 7].map(c => D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]); let s = 0; for (const x of d) if (x < 0) s++; if (!s || s === 8) continue;
    let px = 0, py = 0, pz = 0, c = 0; for (const [a, b] of E) if ((d[a] < 0) !== (d[b] < 0)) { const t = d[a] / (d[a] - d[b]); px += mix(a & 1, b & 1, t); py += mix(a >> 1 & 1, b >> 1 & 1, t); pz += mix(a >> 2, b >> 2, t); c++; }
    const p = [lo[0] + (i + px / c) * h, lo[1] + (j + py / c) * h, lo[2] + (k + pz / c) * h];
    const n = V.norm([sdf(p[0] + ne, p[1], p[2]) - sdf(p[0] - ne, p[1], p[2]), sdf(p[0], p[1] + ne, p[2]) - sdf(p[0], p[1] - ne, p[2]), sdf(p[0], p[1], p[2] + ne) - sdf(p[0], p[1], p[2] - ne)]);
    matf(p, n); vi[id(i, j, k)] = mesh.v(p, n, p[0], p[1]); }
  const q = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) { mesh.t(a, b, c); mesh.t(a, c, d); } else { mesh.t(a, c, b); mesh.t(a, d, c); } };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = D[id(i, j, k)] < 0;
    if (s !== D[id(i + 1, j, k)] < 0) q(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], s);
    if (s !== D[id(i, j + 1, k)] < 0) q(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], s);
    if (s !== D[id(i, j, k + 1)] < 0) q(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], s); }
  return mesh;
}
// distance helpers
const sdCap = (x, y, z, a, b, r0, r1 = r0) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - mix(r0, r1, t); };
const sdEll = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.hypot(a, b, d); return (k - 1) * Math.min(r[0], r[1], r[2]); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
