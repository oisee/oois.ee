'use strict';
// facade.js - a panel block's face. Local frame: x along the wall, y up, z out of the wall; metres.
const PW = 3.2, FH = 2.8;                                         // panel width, storey height
const FRAMES = [[.80, .80, .77], [.72, .70, .64], [.62, .58, .50], [.34, .21, .12], [.42, .47, .45], [.85, .86, .86]];
const SHEETS = [[.30, .38, .36], [.46, .40, .27], [.36, .30, .26], [.24, .31, .40], [.52, .50, .46], [.40, .22, .17], [.33, .40, .28]];

// is there light behind this pane, and which: the same sums as room() in the shader. sx: the block's seed
function litState(seed, sx, kind) { const sd = fr(mod(fr(seed + fr(fr(sx) * 37)), 251) + 1); if (kind === 5) return [1, 0]; if (kind === 4) return [.3, 0]; const base = (s, k) => { const L = h11(fr(s * 1.37 + .7)); if (L < .34) return [0, 0]; if (h11(fr(s * 9.71 + .13)) < .27 && k < 1.5) return h11(fr(s * 2.91 + .2)) < .55 ? [.25, .65] : [.75, .1]; if (L < .74) return [1, 0]; if (L < .85) return [.45, 0]; if (L < .93) return [.35, .5]; return [0, .3]; };
  if (kind === 2 || kind === 3) { const b = base(fr(sd + 3), 1), l = h11(fr(sd * 7.3)) > .8 ? .8 : 0; return [Math.max(b[0] * .45, l), b[1] * .5]; } return base(sd, kind); }
// a seed whose flat is what the director wants: want(h) gets the shader's own dice
function findSeed(sx, want, from = 1) { for (let i = 0; i < 254; i++) { const s = 1 + (from + i) % 254, sd = fr(mod(fr(s + fr(fr(sx) * 37)), 251) + 1), d = k => h11(fr(sd * k[0] + k[1])); if (want({ L: d([1.37, .7]), L2: d([2.91, .2]), L3: d([4.3, .9]), L4: d([6.7, .4]), K: d([9.71, .13]), cu: d([12.3, .4]) * 8 })) return s; } return from; }
const snowGlow = (M, L, k = 1) => M.mat(MAT.SNOW, 5).col(.1, 1 - clamp(L[0] * .62 * k), 1 - clamp(L[1] * .62 * k));
function paneQuad(M, x0, y0, x1, y1, z, seed, kind, flags, W, H, ox = 0, oy = 0) {      // uv = metres from the opening's lower left corner; W x H = the whole opening
  M.mat(MAT.WINDOW, seed, kind, flags).col(W / 4, H / 4, 0, 1); M.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [x0 - ox, y0 - oy, x1 - ox, y1 - oy]); }

function windowUnit(M, r, x, y, w, h, z, seed, o) {               // frame, mullions, the little top pane, glass, sill and what lies on it
  const LS = litState(seed, o.sx || 0, o.kind || 0); if (o.lit) o.lit.push([x + w / 2, y + h / 2, z, w, h, LS[0], LS[1]]);
  const fc = r.pick(FRAMES), pvc = fc[0] > .82, t = pvc ? .07 : .055, d = .07; const F = () => M.mat(MAT.WOOD, seed, pvc ? 1 : 0, 0).col(...fc);
  if (o.lod > 1) { M.mat(MAT.WINDOW, seed, o.kind || 0, 1).col(w / 4, h / 4, 0, 1); M.quad([x, y, z + .018], [x + w, y, z + .018], [x + w, y + h, z + .018], [x, y + h, z + .018], [0, 0, w, h]); snowGlow(M, LS); M.box(x - .05, y - .03, z, x + w + .05, y + .06, .11, 'bdlr'); return; }
  F(); M.box(x, y, z, x + t, y + h, z + d, 'bl').box(x + w - t, y, z, x + w, y + h, z + d, 'br').box(x + t, y, z, x + w - t, y + t, z + d, 'blrd').box(x + t, y + h - t, z, x + w - t, y + h, z + d, 'blru');
  const n = w > 1.75 ? 3 : w > .95 ? 2 : 1, cuts = [x + t * .5]; if (n === 2) cuts.push(x + w * (r() < .5 ? .64 : .36)); if (n === 3) cuts.push(x + w * .33, x + w * .67); cuts.push(x + w - t * .5);
  const fort = pvc ? -1 : r.i(n), m = t * .9;
  for (let i = 1; i < n; i++) M.box(cuts[i] - m * .7, y + t, z, cuts[i] + m * .7, y + h - t, z + d * .9, 'b');
  for (let i = 0; i < n; i++) { const a = cuts[i] + m * .6, b = cuts[i + 1] - m * .6; F(); // sash rims
    if (o.lod < 1) M.box(a, y + t, z, a + .035, y + h - t, z + d * .6, 'b').box(b - .035, y + t, z, b, y + h - t, z + d * .6, 'b').box(a, y + t, z, b, y + t + .04, z + d * .6, 'b').box(a, y + h - t - .04, z, b, y + h - t, z + d * .6, 'b');
    if (i === fort) M.box(a, y + h * .70, z, b, y + h * .70 + .06, z + d * .8, 'b'); }
  paneQuad(M, x + t * .5, y + t * .5, x + w - t * .5, y + h - t * .5, z + .018, seed, o.kind || 0, o.folk ? 2 : 0, w, h, x, y);
  // sill
  const sx0 = x - .05, sx1 = x + w + .05; M.mat(MAT.METAL, seed, 1, 0).col(.36, .37, .37); M.box(sx0, y - .035, z, sx1, y, .11, 'b');
  if (r() < .93) { snowGlow(M, LS); M.snowBar(sx0 + r.r(0, .1) * w, sx1 - r.r(0, .1) * w, z + .06, .085, y, r.r(.05, .13), .035, seed + x * 3.7, o.lod ? .25 : .075, 3.2, o.lod ? 5 : 8); }
  if (o.lod < 1 && r() < .55) icicleRow(M, r, sx0, sx1, y - .03, .1, .03, .26, r.r(3, 9));
}

function icicle(M0, r, x, y, z, L, R) { const M = M0.ice || (M0.ice = new Mesh(4096)); M.xf = M0.xf; const b = r.r(-.03, .03) * L, ph = r() * 9; M.mat(MAT.ICE, r.i(256)).col(1, 1, 1); const pts = []; const n = L > .5 ? 9 : 5; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x + b * t * t, y - L * t, z + b * .6 * t * t]); }
  M.tube(pts, t => R * (Math.pow(1 - t, .8) * (1 + .13 * Math.sin(t * L * 34 + ph)) + .05), 6, false); }
function icicleRow(M, r, x0, x1, y, z, lo, hi, n) { let c = r.r(x0, x1); for (let i = 0; i < n; i++) { if (r() < .35) c = r.r(x0, x1); const x = clamp(c + r.r(-.25, .25), x0, x1), L = lo + (hi - lo) * Math.pow(r(), 2.4); icicle(M, r, x, y + .02, z + r.r(-.03, .03), L, .009 + L * .032 * r.r(.7, 1.25)); } }

function balcony(M, r, x, y, w, seed, o) {                        // y: floor level; x: left edge
  const d = .92, slab = .15, ph = 1.02, ty0 = o.glazed ?? r(), type = o.openHere ? .9 : ty0, con = [.5, .47, .42];
  M.mat(MAT.CONCRETE, seed, 1, 0).col(.95, .93, .9); M.box(x, y - slab, 0, x + w, y, d, 'b');
  const sh0 = r.pick(SHEETS), st0 = o.mixed ? r() : o.lod ? r.i(4) : r.i(3), sh = o.mixed ? V.mix(sh0, [.46, .45, .42], st0 < .38 ? 0 : .45) : sh0, st = o.mixed ? (st0 < .38 ? 3 : st0 < .72 ? 2 : st0 < .92 ? 0 : 1) : st0;                        // parapet: corrugated sheet, boards, or concrete
  M.mat(MAT.SHEET, seed, st, 0).col(...sh);
  if (st === 3) { M.mat(MAT.CONCRETE, seed, 1, 0).col(...(o.mixed ? V.mul([.98, .94, .86], .72 + .42 * st0 / .38) : [.9, .87, .82])); }
  M.box(x, y - .02, d - .05, x + w, y + ph, d, ''); M.box(x, y - .02, 0, x + .05, y + ph, d - .05, 'b'); M.box(x + w - .05, y - .02, 0, x + w, y + ph, d - .05, 'b');
  if (o.mixed && o.lod < 2) { M.mat(MAT.SNOW, seed).col(.1, 1, 1); M.snowBar(x - .02, x + w + .02, d - .02, d + .055, y - .05, .05 + .05 * st0, .03, seed + 2, .22, 2.4, 5); if (st0 < .38) { M.mat(MAT.CONCRETE, seed, 1, 0).col(.74, .71, .66); for (const a of [0, .5, 1]) M.box(x + a * (w - .09), y + .04, d, x + a * (w - .09) + .09, y + ph - .05, d + .025, 'b'); } }
  if (o.lod > 1) { M.box(x, y - .02, 0, x + w, y + ph, d, 'bd'); if (type < .68) { M.mat(MAT.WINDOW, seed, 2, 1).col(w / 4, (FH - slab - ph) / 4, 0, 1); const y1 = y + FH - slab; M.quad([x, y + ph, d - .03], [x + w, y + ph, d - .03], [x + w, y1, d - .03], [x, y1, d - .03], [0, 0, w, y1 - y - ph]); M.mat(MAT.CONCRETE, seed, 1, 0).col(.8, .77, .7); M.quad([x, y + ph, 0], [x, y + ph, d], [x, y1, d], [x, y1, 0]); M.quad([x + w, y + ph, d], [x + w, y + ph, 0], [x + w, y1, 0], [x + w, y1, d]); } else { M.mat(MAT.SNOW, seed).col(.1, 1, 1); M.box(x, y + ph, d - .1, x + w, y + ph + .12, d + .03, 'b'); } return; }
  const glazed = type < .68, top = y + FH - slab, LS = litState(seed, o.sx || 0, glazed ? 2 : 1); if (o.lit) o.lit.push([x + w / 2, y + (glazed ? 1.8 : 1.4), glazed ? d : .1, w * .8, 1.3, LS[0] * (glazed ? 1 : .8), LS[1]]);
  if (glazed) { const fc = r.pick(FRAMES), k = r.i(3) + 4, py = y + ph; const F = () => M.mat(MAT.WOOD, seed, 0, 0).col(...fc); const post = (a, z0, z1, wd) => M.box(a, py, z0, a + wd, top, z1);
    F(); M.box(x - .01, py, d - .06, x + w + .01, py + .06, d + .02); M.box(x - .01, top - .07, d - .06, x + w + .01, top, d + .01);
    for (let i = 0; i <= k; i++) { const a = x + (w - .055) * i / k; F(); post(a, d - .055, d + .005, .055); }
    const tr = r() < .6 ? py + (top - py) * .72 : 0; if (tr) M.box(x, tr, d - .05, x + w, tr + .045, d); 
    for (const s of [0, 1]) { const a = s ? x + w - .055 : x; F(); post(a, 0, .05, .055); post(a, d * .5 - .025, d * .5 + .025, .055); M.box(a, py, 0, a + .055, py + .06, d); M.box(a, top - .06, 0, a + .055, top, d); }
    paneQuad(M, x + .03, py + .03, x + w - .03, top - .03, d - .028, seed, 2, 0, w, top - py, x, py);
    // end panes, seen when passing by
    M.mat(MAT.WINDOW, seed, 3, 0).col(d / 4, (top - py) / 4, 0, 1); M.quad([x + .028, py, 0], [x + .028, py, d], [x + .028, top, d], [x + .028, top, 0], [0, 0, d, top - py]); M.quad([x + w - .028, py, d], [x + w - .028, py, 0], [x + w - .028, top, 0], [x + w - .028, top, d], [0, 0, d, top - py]);
    if (r() < .75) { snowGlow(M, LS, .8); M.snowBar(x + .02, x + w - .02, d - .03, d + .015, py + .05, r.r(.03, .07), .03, seed + 5, o.lod ? .3 : .09, 3, 5); }
  } else {                                                        // open: rail, door and window behind, snow on the rail
    M.mat(MAT.METAL, seed, 0, 0).col(.12, .12, .12); M.box(x, y + ph, d - .06, x + w, y + ph + .04, d + .01);
    snowGlow(M, LS, .55); M.snowBar(x, x + w, d - .07, d + .01, y + ph + .04, r.r(.09, .17), .045, seed + 8, o.lod ? .25 : .07, 2.4, o.lod ? 5 : 9); M.snowBar(x + .05, x + w - .05, .05, d - .1, y, .1, .0, seed + 9, .2, 2, 4);
    if (o.lod < 1) { for (const s of [0, 1]) { const a = s ? x + w - .045 : x; M.mat(MAT.SNOW, seed).col(.1, 1, 1); M.blob([a + .02, y + ph + .03, d * .45], [.05, .08, .42], seed + s, .2, 6, 10, 2); }
      if (r() < .5) { const sx = x + r.r(.4, w - .6); for (const k of [0, .09]) { M.mat(MAT.WOOD, seed, 1, 0).col(...(r() < .5 ? [.55, .1, .08] : [.75, .6, .3])); M.tube([[sx + k, y + .1, d * .5], [sx + k + .06, y + 1.2, d * .35], [sx + k + .1, y + 1.95, d * .22], [sx + k + .1, y + 2.08, d * .3]], .028, 6); } }   // a pair of skis
      else if (r() < .6) { M.mat(MAT.METAL, seed, 0, 0).col(.3, .3, .3); for (const k of [.3, .5, .7]) M.tube([[x, y + 2.1, d * k], [x + w, y + 2.08, d * k]], .006, 4, false); } } }
  if (o.lod < 1 && r() < .7) icicleRow(M, r, x, x + w, y - slab, d - .02, .05, .5, r.r(4, 16));
  const lucky = o.deco && r() < o.deco; if (o.decoAt && Math.abs(x - o.decoAt[0] * PW) < .5 && Math.abs(y - (o.y0 + o.decoAt[1] * FH)) < .1) o.garlands.push([[x - .02, y + ph - .06, d + .07], [x + w + .02, y + ph - .06, d + .07], .42, 3]); else if (lucky) o.garlands.push([[x + .05, y + ph + .1, d + .06], [x + w - .05, y + ph + .1, d + .06], r.r(.18, .4), seed]);
}

// cols: one letter per panel: w wide window, k kitchen window, b balcony, d two windows, s stairwell, x blind
function facade(o) {
  const M = o.mesh || new Mesh(1 << 17), r = rng(o.seed), st = o.replay || [], keep = !o.replay; o.states = st; const W = o.cols.length * PW, B = [], y0 = o.y0 || 0;
  o.garlands = o.garlands || [];
  const hole = (x0, y0, x1, y1, wx0, wy0, wx1, wy1, gl = [0, 0]) => {           // wall panel around an opening, with its reveals
    M.mat(MAT.CONCRETE, o.seed, 0, 0).col(1, 1, 1); const q = (a, b, c, d) => { if (c - a > .001 && d - b > .001) M.quad([a, b, 0], [c, b, 0], [c, d, 0], [a, d, 0], [a, b, c, d]); };
    q(x0, y0, wx0, y1); q(wx1, y0, x1, y1); q(wx0, y0, wx1, wy0); q(wx0, wy1, wx1, y1); const z = -.17;
    M.mat(MAT.CONCRETE, o.seed, 1, clamp(gl[0] + gl[1]) * 200).col(1.0, .97, .92); M.quad([wx0, wy0, z], [wx0, wy0, 0], [wx0, wy1, 0], [wx0, wy1, z]); M.quad([wx1, wy0, 0], [wx1, wy0, z], [wx1, wy1, z], [wx1, wy1, 0]); M.quad([wx0, wy1, 0], [wx1, wy1, 0], [wx1, wy1, z], [wx0, wy1, z]); M.quad([wx0, wy0, z], [wx1, wy0, z], [wx1, wy0, 0], [wx0, wy0, 0]); };
  for (let f = 0; f < o.floors; f++) for (let c = 0; c < o.cols.length; c++) {
    const x = c * PW, y = y0 + f * FH; let k = o.cols[c]; const ci = f * o.cols.length + c; if (keep) st[ci] = r.get(); else r.set(st[ci]); const sd0 = 1 + r.i(254), seed = (o.seeds && o.seeds[f + ',' + c]) || sd0; if (o.arch && f >= o.arch[0] && f <= o.arch[1] && c >= o.arch[2] && c <= o.arch[3]) continue; if (o.kinds && o.kinds[f + ',' + c]) k = o.kinds[f + ',' + c];
    const wall = () => { M.mat(MAT.CONCRETE, o.seed, 0, 0).col(1, 1, 1); M.quad([x, y, 0], [x + PW, y, 0], [x + PW, y + FH, 0], [x, y + FH, 0], [x, y, x + PW, y + FH]); };
    const win = (cx, w, h, sill, kind) => ({ x: x + cx - w / 2, y: y + sill, w, h, kind });
    if (k === 'x') { wall(); continue; }
    if (k === 'd') { // two openings: split the panel
      for (const [a, b, w] of [[0, PW * .52, 1.15], [PW * .52, PW, .85]]) { const g = win((a + b) / 2, w, 1.42, .86, 0); const s2 = 1 + r.i(254); hole(x + a, y, x + b, y + FH, g.x, g.y, g.x + g.w, g.y + g.h, litState(s2, o.sx || 0, 0)); windowUnit(M, r, g.x, g.y, g.w, g.h, -.15, s2, { lod: o.lod, sx: o.sx, lit: o.lit }); } }
    else if (k === 'b') { const w = 2.1, wx = x + (PW - w) / 2; hole(x, y, x + PW, y + FH, wx, y + .1, wx + w, y + 2.25);
      paneQuad(M, wx, y + .1, wx + w, y + 2.25, -.12, seed, 1, 0, w, 2.15, wx, y + .1); if (o.lod < 2) { M.mat(MAT.WOOD, seed, 0, 0).col(.7, .68, .62); for (const a of [0, .74, 1.4, 2.04]) M.box(wx + a, y + .1, -.14, wx + a + .06, y + 2.25, -.07, 'b'); M.box(wx + .74, y + .1, -.14, wx + w, y + .85, -.08, 'b'); M.box(wx, y + 2.19, -.14, wx + w, y + 2.25, -.07, 'b'); }
      o.openHere = o.open && o.open[f + ',' + c]; balcony(M, r, x + .12, y, PW - .24, seed, o); o.openHere = 0; }
    else { const g = k === 'w' ? win(PW / 2, 1.9, 1.45, .84, 0) : k === 's' ? win(PW / 2, 1.2, .75, 1.6, 4) : win(PW / 2, 1.28, 1.42, .86, 0); hole(x, y, x + PW, y + FH, g.x, g.y, g.x + g.w, g.y + g.h, litState(seed, o.sx || 0, g.kind)); windowUnit(M, r, g.x, g.y, g.w, g.h, -.15, seed, { lod: o.lod, sx: o.sx, lit: o.lit, folk: o.folk && o.folk[f + ',' + c], kind: o.story && o.story[0] === c && o.story[1] === f ? 5 : g.kind });
      if (o.lod < 1 && k !== 's' && r() < .13) { const ax = g.x + g.w + .12, ay = g.y + r.r(-.1, .3); M.mat(MAT.METAL, seed, 2, 0).col(.62, .62, .58); M.box(ax, ay, .12, ax + .42, ay + .5, .42); M.mat(MAT.METAL, seed, 0, 0).col(.1, .1, .1); M.lathe([ax + .21, ay + .25, .425], [[.17, -.005], [.17, .005]], 16); M.mat(MAT.SNOW, seed).col(.1, 1, 1); M.snowBar(ax, ax + .42, .12, .4, ay + .5, .11, .03, seed, .06, 3, 7); } } }
  const top = y0 + o.floors * FH;
  if (o.pipe !== undefined) for (const px of o.pipe) { M.mat(MAT.METAL, 3, 1, 0).col(.30, .31, .31); const pts = []; for (let y = y0; y <= top; y += .7) pts.push([px + .012 * noise(y, px), y, .11]); M.tube(pts, .055, 10, false); for (let y = y0 + 1; y < top; y += 1.4) { M.box(px - .075, y, 0, px + .075, y + .05, .18, 'b'); M.mat(MAT.SNOW, 2).col(.1, 1, 1); M.blob([px, y + .04, .13], [.075, .05, .07], y, .2, 5, 8); M.mat(MAT.METAL, 3, 1, 0).col(.30, .31, .31); } }
  if (o.lod < 1 && !o.arch) for (let i = 0; i < o.cols.length / 3; i++) { const x = r.r(1, W - 1), pts = []; for (let k = 0; k <= 30; k++) { const y = mix(top, y0, k / 30); pts.push([x + .06 * noise(y * .4, i * 9), y, .02 + .02 * noise(y, i)]); } M.mat(MAT.METAL, 1, 0, 0).col(.04, .04, .04); M.tube(pts, .009, 4, false); }     // loose cables
  return { mesh: M, W, top, garlands: o.garlands, lit: o.lit, states: st };
}

// flat roof: parapet, thick snow with a hanging lip over the front (and one end), icicles, vents, aerial
function roof(M, o) { const r = rng(o.seed + 5), { W, top, D } = o, h = o.h || .6;
  M.mat(MAT.CONCRETE, o.seed, 1, 0).col(.8, .78, .74); M.box(-.08, top, -.2, W + .08, top + .35, .1); M.box(-.08, top, -D, .12, top + .35, -.2); M.box(W - .12, top, -D, W + .08, top + .35, -.2);
  M.mat(MAT.METAL, 1, 1).col(.3, .3, .3); M.box(-.12, top + .33, -.25, W + .12, top + .37, .15);
  // one heightfield for the roof, rolled over all four edges
  const ov = o.ov || .3, X0 = -.15 - ov, X1 = W + .15 + ov, Z0 = -D - .1, Z1 = .15 + ov, base = top + .50, st = o.step || .11, nx = Math.ceil((X1 - X0) / st), nz = Math.ceil((Z1 - Z0) / st), R = h * .95;
  M.mat(MAT.SNOW, 7).col(.05, 1, 1);
  M.grid(nx, nz, (a, b) => { const z0 = mix(Z0, Z1, b), xa = X0 - .2 * noise(z0 * .9, 3, 3), xb = X1 + .2 * noise(z0 * .9, 9, 3), x = mix(xa, xb, a), wx = .28 * noise(x * .9, 1.3, 4) + .12 * noise(x * 2.6, 5, 8) + .05 * noise(x * 6, b * 9, 3), z = mix(Z0, Z1 + wx, b); const dz = Z1 + wx - z, dx = Math.min(x - xa, xb - x), k = Math.max(0, 1 - dz / R), q = Math.max(0, 1 - dx / R), e = Math.min(1, Math.hypot(k, q));
    const f = h * (1.0 + .26 * noise(x * .35, z * .35, o.seed) + .16 * noise(x * 1.3, z * 1.3, 2) + .10 * (billow(x * 1.7, z * 1.7, 5) - .3) + .06 * noise(x * 4, z * 4, 2)); const y = base - .34 * h + (f + .34 * h) * Math.sqrt(1 - e * e); return [x, y - (e > .97 ? .16 * h : 0), z]; }, true, (a, b, p) => [p[0], p[2]]);
  M.mat(MAT.SNOW, 7).col(.05, 1, 1); M.box(X0 + .1, base - .34 * h, Z0, X1 - .1, base - .2 * h, Z1 - .12, 'ub');
  if (o.ice) { const n = o.ice * W; let c = 0; for (let i = 0; i < n; i++) { if (r() < .22) c = r.r(X0 + .15, X1 - .15); const x = clamp(c + r.r(-.45, .45), X0 + .1, X1 - .1), L = (.08 + 1.5 * Math.pow(r(), 2.6)) * (o.iceL || 1); icicle(M, r, x, base - .26 * h, Z1 - .1 + .28 * noise(x * .9, 1.3, 4) - r() * .12, L, .014 + L * .034 * r.r(.7, 1.2)); }
    for (let i = 0; i < o.ice * D * .5; i++) { const z = r.r(Z0, Z1 - .2), L = (.08 + 1.2 * Math.pow(r(), 2.6)) * (o.iceL || 1); for (const s of [X0 + .16, X1 - .16]) if (r() < .5) icicle(M, r, s, base - .26 * h, z, L, .014 + L * .034); } }
  for (const [x, z] of o.aerials || []) aerial(M, r, x, base + h * .5, z);
  for (const [x, z, w] of o.vents || []) { M.mat(MAT.CONCRETE, 9, 1).col(.8, .74, .68); M.box(x, top, z, x + w, base + h + .55, z + .7); M.mat(MAT.SNOW, 3).col(.05, 1, 1); M.snowBar(x - .06, x + w + .06, z - .05, z + .72, base + h + .55, .26, .07, x * 3, .09, 2, 9); } }
// the roof of a block that hangs from the sky: thin crust, aerials, and ice that obeys our gravity, not its own
function hangingRoof(M, o) { const r = rng(o.seed + 9), { W, top, D } = o, xf = M.xf; M.mat(MAT.CONCRETE, o.seed, 1, 0).col(.8, .78, .74); M.box(-.1, top, -D, W + .1, top + .5, .15); M.mat(MAT.SNOW, 7).col(.05, 1, 1); M.box(.2, top + .5, -D + .3, W - .2, top + .56, -.15); M.mat(MAT.CONCRETE, 9, 1).col(.7, .66, .6); for (let i = 0; i < 3; i++) { const x = r.r(2, W - 4), z = -r.r(2, D - 2); M.box(x, top, z, x + r.r(1.4, 3), top + r.r(1.3, 2.4), z + 1.4); }
  for (let i = 0; i < 3; i++) aerial(M, r, r.r(1, W - 1), top + .5, -r.r(1, D - 1)); M.xf = M4.mul(xf, M4.basis([1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, 0])); for (let i = 0; i < W * 5; i++) { const L = .15 + 2.2 * Math.pow(r(), 2.5); icicle(M, r, r.r(0, W), -top - .46, r.r(-.05, .12), L, .02 + L * .035); } M.xf = xf; }
function aerial(M, r, x, y, z) { M.mat(MAT.METAL, 2, 0).col(.2, .2, .2); const H = r.r(2, 3), l = r.r(-.05, .05); M.tube([[x, y - .5, z], [x + l, y + H, z]], .018, 6); const yw = r() * 3, c = Math.cos(yw), s = Math.sin(yw);
  for (const [h, n, L] of [[.95, 7, .5], [.72, 4, .75]]) { const Y = y + H * h; M.tube([[x - c * .7, Y, z - s * .7], [x + c * .7, Y, z + s * .7]], .009, 5); for (let i = 0; i < n; i++) { const t = -.65 + 1.3 * i / (n - 1), q = L * (.6 + .4 * i / n); M.tube([[x + c * t - s * q * .5, Y, z + s * t + c * q * .5], [x + c * t + s * q * .5, Y, z + s * t - c * q * .5]], .006, 4); } }
  M.mat(MAT.SNOW, 2).col(.05, 1, 1); M.blob([x + l * .95, y + H * .95 + .015, z], [.035, .04, .035], x, .2, 5, 7); }
