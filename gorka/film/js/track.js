'use strict';
// track.js - the slide: a centre line from heading and slope, the snow profile across it, and placing things on it.
class Track {
  // o.L: the ride repeats after L metres; everything at s + L is the same place moved by D
  constructor(o) { if (o.L) { const L = o.L, per = f => (s, x) => { s = mod(s, L); return s > L - 7 ? mix(f(s, x), f(s - L, x), sstep(L - 7, L, s)) : f(s, x); }; o = { ...o, width: per(o.width), line: per(o.line), bankH: per(o.bankH), s0: -8, s1: L + 8 }; } this.o = o; this.s0 = o.s0; this.ds = .1; const n = Math.ceil((o.s1 - o.s0) / this.ds) + 2; this.P = []; let p = [0, 0, 0];
    const F = [], z0 = Math.round(-o.s0 / this.ds);
    for (let i = 0; i < n; i++) { const s = o.s0 + i * this.ds, h = o.heading(s), g = o.slope(s); F.push(V.norm([Math.sin(h), g, -Math.cos(h)])); this.P.push(p); p = V.mad(p, F[i], this.ds); }
    const c = this.P[z0]; this.P = this.P.map(q => V.sub(q, c)); this.F = F; this.L = o.L; if (o.L) { this.D = [0, 0, 0]; this.D = this.raw(o.L).p; } }
  // position, forward, right, up at arc length s; up leans into the bend
  at(s) { if (!this.L) return this.raw(s); const k = Math.floor(s / this.L), f = this.raw(s - k * this.L); f.p = V.mad(f.p, this.D, k); return f; }
  raw(s) { const x = clamp((s - this.s0) / this.ds, 0, this.P.length - 1.001), i = Math.floor(x), k = x - i, p = V.mix(this.P[i], this.P[i + 1], k), f = V.norm(V.mix(this.F[i], this.F[i + 1], k)), b = this.o.bank(s);
    let r = V.norm(V.cross(f, [0, 1, 0])); r = V.norm([r[0], -Math.sin(b), r[2]]); return { p, f, r, u: V.cross(r, f) }; }
  hd(s) { return this.o.heading(this.L ? mod(s, this.L) : s); }
  sl(s) { return this.o.slope(this.L ? mod(s, this.L) : s); }
  ln(s) { return this.o.line(s); }
  air(s, e = 0) { const a = this.o.air; if (!a) return 0; s = mod(s, this.L); return s > a[0] && s < a[1] - .5 ? 1 : s >= a[1] - .5 && s < a[1] + 4 ? 2 : 0; }
  // height of the snow above the centre line, before the big frame (metres), plus how packed it is
  h(s, u) { if (!this.L) return this.h0(s, u); const L = this.L, A = this.o.air; s = mod(s, L); if (A && s > A[0] && s < A[1]) { const k = 1 - sstep(0, 1.5, s - A[0]) + sstep(-1.5, 0, s - A[1]); return k > 0 ? this.h0(s, u).map(x => x * k) : [0, 0]; } if (s < L - 7) return this.h0(s, u); const a = this.h0(s, u), b = this.h0(s - L, u), k = sstep(L - 7, L - .5, s); return [mix(a[0], b[0], k), mix(a[1], b[1], k)]; }
  h0(s, u) { const o = this.o, a = Math.abs(u), sd = u < 0 ? -1 : 1, w = o.width(s) + .22 * noise(s * .35, sd * 3, 5) + .1 * noise(s * 1.1, sd * 5, 2);
    const run = 1 - sstep(w * .72, w * 1.08, a), Hb = o.bankH(s, sd) * (1 + .42 * noise(s * .3, sd * 7, 1) + .2 * noise(s * .9, sd * 2, 8));
    const up = sstep(w * .8, w + 1.25, a), out = sstep(w + 1.5, w + 5, a);
    let y = .055 * (a / w) * (a / w) * run + up * Hb * (1 - .45 * out);
    // drifts: large soft forms, then pillows, then crumbs; the run itself is pressed flat and drawn along the ride
    const soft = up * (1 - .25 * out);
    y += soft * (.26 * noise(s * .55 + 3, u * .6, 2) + .2 * (billow(s * .85, u * .95, 6) - .4) + .1 * (billow(s * 2.1 + 4, u * 2.2, 3) - .35) + .035 * noise(s * 5, u * 5, 1));
    y += run * (.03 * noise(s * .5, u * 1.1, 4) + .018 * noise(s * 1.3, u * 3.2, 9) + .008 * noise(s * 4, u * 9, 9));
    { const q = noise(s * .42 + u * .75, u * .3 - s * .1, 11), rg = 1 - Math.abs(q) * 2.2; if (rg > 0) y += soft * .13 * rg * rg * (q > 0 ? 1 : .55); }      // wind drifts with a sharp side
    { const c = noise(s * .23, sd * 6, 21) + .25 * noise(s * .9, u, 4), band = sstep(w * .92, w * 1.1, a) * (1 - sstep(w * 1.7, w * 2.3, a)), m = band * sstep(.06, .24, c); if (m > .01) { const X = s * 2.1, Y = u * 2.1, i = Math.floor(X), j = Math.floor(Y); let d1 = 9, d2 = 9, id = 0, ox = 0, oy = 0; for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const q = PERM[(PERM[(i + e) & 255] + j + b) & 255], px = i + e + .15 + .7 * (q & 15) / 15, py = j + b + .15 + .7 * (q >> 4) / 15, d = Math.hypot(px - X, py - Y); if (d < d1) { d2 = d1; d1 = d; id = q; ox = X - px; oy = Y - py; } else if (d < d2) d2 = d; } const e = d2 - d1; y += m * ((id / 255 - .45) * .10 + ox * ((id * 7 & 255) / 255 - .5) * .16 + oy * ((id * 13 & 255) / 255 - .5) * .16 - .07 * (1 - sstep(.0, .13, e))); } }      // crust broken into plates where the run's edge was trodden
    if (o.steps) for (const f of o.steps) { const ds = s - f[0], du = u - f[1]; if (Math.abs(ds) < .4 && Math.abs(du) < .4) { const c = Math.cos(f[2]), n = Math.sin(f[2]), a1 = (ds * c + du * n) / .165, b1 = (-ds * n + du * c) / .075, r2 = Math.pow(a1 * a1 + b1 * b1, .5); y += -.085 * (1 - sstep(.72, 1.12, r2)) + .028 * Math.exp(-Math.pow((r2 - 1.35) / .28, 2)) * (1 + noise(s * 14, u * 14, 2)); } }      // felt boots went here
    const lip = Math.exp(-Math.pow((a - w * .93) / .22, 2)); y += lip * (.07 * billow(s * 2.6, sd * 9, u * 2.4) + .03 * noise(s * 6, u * 6, 3));
    // runner grooves: the fresh pair and older crossing pairs
    let pk = run * .5; const gr = (c, wd, dp) => { const d = (u - c) / wd, e = Math.exp(-d * d), l = Math.exp(-Math.pow((Math.abs(d) - 1.9) / .8, 2)); y += run * (-dp * e + dp * .4 * l * (1 + noise(s * 2.6, c * 5, 3))); pk = Math.max(pk, e * run); };
    const c0 = o.line(s); if (s < o.freshTo) for (const k of [-.19, .19]) gr(c0 + k, .021, .042);
    for (let j = 0; j < 4; j++) { const c = c0 + (j - 1.5) * .55 + .5 * noise(s * .09 + j * 9, j * 3.3, 1), f = .5 + .5 * noise(s * .3, j * 7, 5); for (const k of [-.19, .19]) gr(c + k, .026, .020 * f); }
    if (o.stamp) y = o.stamp(s, u, y);
    return [y, pk]; }
  pos(s, u, lift = 0) { const f = this.at(s); return V.mad(V.mad(f.p, f.r, u), [0, 1, 0], this.h(s, u)[0] + lift); }
  // the snow body from sA to sB: top surface, rounded shoulders, hanging skirts. q: 0 fine, 1, 2 coarse. lit(p, n) -> [warm, cool] light that falls from windows
  mesh(M, sA, sB, q, lit, capA = 0, capB = 0) { const o = this.o, st = [o.st || (sA < 11 || sA > 95 ? .042 : .055), .13, .34][q], ns = Math.ceil((sB - sA) / st), dS = (sB - sA) / ns, S = [sA - dS, sA]; for (let i = 1; i <= ns; i++) S.push(mix(sA, sB, i / ns)); S.push(sB + dS);
    const uL = o.uL, uR = o.uR, mL = Math.max(uL(sA), uL(sB)), mR = Math.max(uR(sA), uR(sB)), U = []; for (let u = -mL; u < mR;) { U.push(u); const a = Math.abs(u); u += q === 0 ? (a < 1.25 ? .0195 : a < 2.6 ? .038 : a < 4.6 ? .062 : .15) : q === 1 ? (a < 1.4 ? .045 : a < 4.6 ? .11 : .24) : (a < 4.6 ? .24 : .6); } U.push(mR);
    const SK = [10, 7, 5][q], nv = U.length - 1 + SK * 2, NJ = nv + 1; M.mat(MAT.SNOW, 0, o.glow || 0).col(1, 1, 1); const pack = new Float32Array(S.length * NJ);
    const f = (_, __, i, j) => { const s = S[i], fr = this.at(s), eL = uL(s) / mL, eR = uR(s) / mR; let u, k = 0, sd = 0; if (j < SK) { k = (SK - j) / SK; sd = -1; u = U[0]; } else if (j >= SK + U.length) { k = (j - SK - U.length + 1) / SK; sd = 1; u = U[U.length - 1]; } else u = U[j - SK];
      const e0 = u < 0 ? uL(s) : uR(s), sq = u < 0 ? eL : eR; u = Math.abs(u) > 2.4 ? Math.sign(u) * (2.4 + (Math.abs(u) - 2.4) * (e0 - 2.4) / ((u < 0 ? mL : mR) - 2.4)) : u;
      const ed = noise(mod(s, this.L || 1e9) * .45, sd * 4 + (u > 0 ? 7 : 0), 6) * .5 + noise(mod(s, this.L || 1e9) * 1.4, u > 0 ? 3 : 1, 2) * .22, hh = this.h(s, u); let uu = u * (1 + ed * .12 * sstep(2.5, e0, Math.abs(u))), y = hh[0]; pack[i * NJ + j] = hh[1];
      const rim = sstep(e0 - 1.1, e0, Math.abs(u)); y -= rim * rim * .28;
      if (k > 0) { const sm = mod(s, this.L || 1e9), a = Math.min(k * 2, 1) * Math.PI * .62, r = .5 + .22 * noise(sm * .8, sd * 5, 4); uu += sd * r * Math.sin(a) - (k > .5 ? sd * (k - .5) * 2.6 : 0); y -= r * (1 - Math.cos(a)) + (k > .5 ? (k - .5) * 2 * (1.1 + .9 * noise(sm * .7, sd * 8, 2)) : 0); }
      return V.mad(V.mad(fr.p, fr.r, uu), fr.g || [0, 1, 0], y); }, base = M.n;
    M.grid(S.length - 1, nv, f, true, (a, b, p) => [p[0], p[2]], (a, b, p, n) => { const i = Math.round(a * (S.length - 1)), j = Math.round(b * nv); M.c[0] = clamp(pack[i * NJ + j] || 0) * 255; if (lit) { const w = lit(p, n); M.c[1] = 255 - 255 * clamp(w[0]); M.c[2] = 255 - 255 * clamp(w[1]); } else M.c[1] = M.c[2] = 255; if (o.tint) M.c[3] = 255 * o.tint(S[i], j < SK || j >= SK + U.length ? 9 : U[j - SK]); }); M.c[3] = 255; const F = M.f, I8 = M.s; for (const [e, i, cp, dr] of [[0, 1, capA, -1], [S.length - 1, S.length - 2, capB, 1]]) for (let j = 0; j < NJ; j++) { const a = (base + e * NJ + j) * 8, b = (base + i * NJ + j) * 8; const G_ = this.at(S[i]).g || [0, 1, 0]; F[a] = F[b] - .15 * G_[0]; F[a + 1] = F[b + 1] - .15 * G_[1]; F[a + 2] = F[b + 2] - .15 * G_[2]; for (let k = 12; k < 15; k++) I8[a * 4 + k] = I8[b * 4 + k]; if (cp) { const f = this.at(S[i]).f; F[a] += f[0] * dr * .35 * cp; F[a + 2] += f[2] * dr * .35 * cp; F[a + 1] -= cp * (.8 + .35 * noise(j * .21, cp)); I8[a * 4 + 12] = f[0] * dr * 110; I8[a * 4 + 13] = 30; I8[a * 4 + 14] = f[2] * dr * 110; } } return M; }
  frame(s, u, lift = 0, yaw = 0, scale = 1) { const f = this.at(s), b = V.mul(f.f, -1), c = Math.cos(yaw), n = Math.sin(yaw); return M4.basis(V.mul(V.add(V.mul(f.r, c), V.mul(b, -n)), scale), V.mul(f.u, scale), V.mul(V.add(V.mul(f.r, n), V.mul(b, c)), scale), this.pos(s, u, lift)); }
}
