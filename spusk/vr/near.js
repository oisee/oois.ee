// Near things, 1.5 to 2.6 m beside her line.  THESE ARE OURS, NOT THE ENGINE'S: its nearest branch is 4 m away, and in a headset speed is felt from what passes close by.
// Marker poles that pass her on the beat of the music, left and right in turn, and between them tufts, low bushes and young firs.  None in the couloir, on ramps, in the air, at landings and in quick turns.
// Nothing is baked: the ground is the engine's own floorH.  near.on = false switches them off; the preset decides too (settings.js, near).
import * as C from './core.js';
const { T } = C, CHUNK = 256, AHEAD = 150, BEHIND = 8, HEX = h => [h >> 16 & 255, h >> 8 & 255, h & 255], SNOW = [0xf6f5fa, 0xc1cce0, 0x8392a9].map(HEX), TEAL = [0x5fb4b8, 0x4a9296, 0x2f6066].map(HEX), GOLD = [0xf5ce78, 0xd9a83f, 0x8e7a3a].map(HEX), CANE = [0xb59c66, 0x8e7a5f, 0x514636].map(HEX), FIR = [0x4c6e64, 0x3e5852, 0x2d4247].map(HEX), FIRW = [0x777969, 0x4c4e44, 0x30352a].map(HEX), GRASS = [0xc3bd84, 0x9aa070, 0x625f46].map(HEX), DRY = [0xa99679, 0x8e7a5f, 0x514636].map(HEX);
export default {
  name: 'near', free: true, airy: true, on: true,
  make(world) { this.world = world; this.sets = new Map(); this.eye = { draws: 0, triangles: 0 }; },
  prepare(world) { const D = world.D; if (!D || this.sets.get(D)?.score === T.SCORE) return; for (const [k, S] of this.sets) if (k === D) { for (const c of S.chunks) { world.gl.deleteVertexArray(c.m.a); } } this.sets.set(D, { score: T.SCORE, chunks: this.build(world, D) }); },
  // where: every beat a pole; three times a beat perhaps something green
  places(D) {
    const L = [], a = C.tOf('40.3'), b = C.tOf('81.1'), s0 = D.info.places.gate + 90; let seed = 4711; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, X = t => C.at(T.TX, t), Z = t => C.at(T.TZ, t), jumps = C.AIRTIME(), way = t => { const F = 0.05, p = C.chartToWorld(X(t - F), Z(t - F)), q = C.chartToWorld(X(t + F), Z(t + F)); return Math.atan2(q[0] - p[0], q[1] - p[1]); };
    const calm = t => { if (Z(t) < s0 || jumps.some(j => t > j[0] - 0.9 && t < j[1] + 0.45)) return false; let d = way(t + 0.15) - way(t - 0.15); d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); return Math.abs(d) / 0.3 < 0.21; };      // 12 degrees a second
    const put = (kind, t, side, off, h) => { const s = Z(t), d = X(t) + side * off, [x, z] = C.chartToWorld(d, s); L.push({ kind, x, z, y: C.floorH(d, s), s, h, r: R(), q: R(), w: R(), side }); };
    for (let n = Math.ceil(C.beatPos(a)); n < C.beatPos(b); n++) { const t = C.tOf(`${Math.floor(n / 4)}.${n % 4 + 1}`), side = n & 1 ? 1 : -1; if (calm(t)) put('pole', t, side, 1.75 + 0.35 * R(), 1.35 + 0.25 * R());
      for (let k = 0; k < 3; k++) { const u = t + (0.12 + 0.16 * k + 0.05 * R()) , sd = R() < 0.5 ? 1 : -1, r = R(), off = 1.7 + 0.9 * R(); if (!calm(u) || r > 0.72) continue; const wood = Z(u) > this.wood; if (wood && r > 0.46) put('fir', u, sd, Math.max(off, 2.05), 0.55 + 0.7 * R()); else if (r > 0.24) put('tuft', u, sd, off, 0.22 + 0.22 * R()); else put('bush', u, sd, off, 0.28 + 0.3 * R()); } }
    return L;
  },
  build(world, D) {
    this.wood = C.at(T.TZ, C.tOf('61.1')); const L = this.places(D), sunA = D.info.sun.later, sunB = D.info.sun.after, G = new Map(); let seed = 99; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const p of L) { const k = Math.floor(p.s / CHUNK); (G.get(k) || G.set(k, []).get(k)).push(p); }
    return [...G].sort((a, b) => a[0] - b[0]).map(([k, P]) => {
      const O = [P[0].x, P[0].y, P[0].z], V = [], at = []; const face = (p, tri, W, S, cap) => {      // W, S: three tones for winter and summer; cap: how flat a face has to lie to carry snow
        const [a, b, c] = tri, u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, N = n.map(q => q / l), tone = (T3, sun) => { const d = Math.max(0, N[0] * sun[0] + N[1] * sun[1] + N[2] * sun[2]); return d > 0.5 ? T3[0] : d > 0.16 ? T3[1] : T3[2]; }, A = tone(N[1] > cap ? SNOW : W, sunA), B = tone(S, sunB);
        for (const q of tri) V.push([q[0] + p.x - O[0], q[1] + p.y - O[1], q[2] + p.z - O[2], p.s, A, B]); };
      const ring = (n, r, y, a0, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(a0 + i * 2 * Math.PI / n), y, cz + r * Math.sin(a0 + i * 2 * Math.PI / n)]);
      const cone = (p, n, r, y0, y1, a0, W, S, cap, cx = 0, cz = 0, tx = cx, tz = cz) => { const lo = ring(n, r, y0, a0, cx, cz); for (let i = 0; i < n; i++) face(p, [lo[i], [tx, y1, tz], lo[(i + 1) % n]], W, S, cap); };
      for (const p of P) { const i0 = V.length, a0 = p.q * 6.28;
        if (p.kind === 'pole') { const lx = (p.q - 0.5) * 0.16, lz = (p.w - 0.5) * 0.16, tube = (y0, y1, r, M) => { const m = y => [lx * y, lz * y], a = ring(4, r, y0, a0, ...m(y0)), b = ring(4, r, y1, a0, ...m(y1)); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(p, [a[i], b[i], b[j]], M, M, 2); face(p, [a[i], b[j], a[j]], M, M, 2); } }, C3 = p.side > 0 ? TEAL : GOLD; tube(-0.3, p.h - 0.32, 0.017, CANE); tube(p.h - 0.32, p.h, 0.03, C3); tube(p.h - 0.62, p.h - 0.52, 0.026, C3); cone(p, 4, 0.034, p.h, p.h + 0.05, a0, SNOW, C3, 0.2, lx * p.h, lz * p.h); }
        else if (p.kind === 'fir') { const n = 6; for (let k = 0; k < 3; k++) { const y0 = p.h * (0.06 + 0.27 * k), r = p.h * (0.30 - 0.075 * k); cone(p, n, r, y0, Math.min(p.h, y0 + p.h * 0.44), a0 + k * 0.5, FIRW, FIR, 0.62, 0, 0, (p.w - 0.5) * 0.06, 0); const lo = ring(n, r, y0, a0 + k * 0.5); for (let i = 1; i + 1 < n; i++) face(p, [lo[0], lo[i], lo[i + 1]], FIRW, FIR, 2); } }
        else if (p.kind === 'bush') for (let k = 0; k < 3; k++) { const a = a0 + k * 2.1, m = 0.55 + 0.45 * R(), d = p.h * 0.45; cone(p, 5, p.h * 0.62 * m, -0.05, p.h * m, a, FIRW, k ? FIR : GRASS, 0.45, Math.cos(a) * d, Math.sin(a) * d); }
        else for (let k = 0; k < 7; k++) { const a = a0 + k * 0.9, h = p.h * (0.6 + 0.5 * R()), o = 0.16 + 0.12 * R(), w = 0.022, cx = Math.cos(a), cz = Math.sin(a), b0 = [cx * 0.04 - cz * w, -0.03, cz * 0.04 + cx * w], b1 = [cx * 0.04 + cz * w, -0.03, cz * 0.04 - cx * w], t = [cx * o, h, cz * o]; face(p, [b0, t, b1], DRY, GRASS, 2); face(p, [b1, t, b0], DRY, GRASS, 2); }
        at.push({ s: p.s, from: i0, to: V.length }); }
      const buf = new ArrayBuffer(V.length * 24), f = new Float32Array(buf), b = new Uint8Array(buf); V.forEach((v, i) => { f.set(v.slice(0, 4), i * 6); b.set([...v[4], 255], i * 24 + 16); b.set([...v[5], 255], i * 24 + 20); }); const gl = world.gl, m = world.mesh(f, null, 24, [[0, 3, gl.FLOAT, 0], [1, 1, gl.FLOAT, 12], [2, 4, gl.UNSIGNED_BYTE, 16], [3, 4, gl.UNSIGNED_BYTE, 20]]);
      return { O, m, at, s: [P[0].s, P[P.length - 1].s] }; });
  },
  draw(world, piece, x) {
    if (window.GAPS || !this.on || x.L.near === false) return; const S = this.sets.get(world.D); if (!S) return; const gl = world.gl, P = world.facet, s = x.L.s; this.eye = { draws: 0, triangles: 0 }; let set = false;
    for (const c of S.chunks) { if (c.s[0] > s + AHEAD || c.s[1] < s - BEHIND) continue; const A = c.at.filter(q => q.s > s - BEHIND && q.s < s + AHEAD); if (!A.length) continue; if (!set) { set = true; world.light(P, x.vp, x.eye, x.L); } gl.uniform3f(P.u.uO, ...c.O.map((v, k) => v - x.base[k])); gl.bindVertexArray(c.m.a); const n = A[A.length - 1].to - A[0].from; gl.drawArrays(gl.TRIANGLES, A[0].from, n); x.count.draws++; x.count.triangles += n / 3; this.eye.draws++; this.eye.triangles += n / 3; }
  }
};
