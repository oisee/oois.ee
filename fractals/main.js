// Kali's Shadertoy fractals, ray-marched for two eyes in a headset (credits in scenes.js and on the page).  Plain WebGL 2 + WebXR.
// The cost is the whole problem: the fractal is marched into a small target (a self-adjusting share of each eye's size), plus a
// sharper small target for the middle of each eye, and both are drawn up to the eyes.  ?mock=1: a made-up headset on the canvas.
// ?fixed=0.5 pins the scale (tests); ?mute: no drone; ?t=seconds: where the shader's clock starts.
import { SCENES, QUALITIES, VERT, BLIT, fragment, clash, ROT } from './scenes.js';
import { WORLDS, MODES, CHOICES, load, save, L } from './settings.js';
import { Drone } from './audio.js';
import { fakeXR } from './mock.js';
import { takeShot, shotPressed, shotBusy } from './shot.js';

const Q = new URLSearchParams(location.search), $ = i => document.getElementById(i), MOCK = Q.has('mock'), canvas = $('c');
const gl = canvas.getContext('webgl2', { xrCompatible: !MOCK, antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: MOCK, powerPreference: 'high-performance' });
const say = t => { $('say').textContent = t; };
const post = o => fetch('runs', { method: 'POST', body: JSON.stringify(o), keepalive: true }).catch(() => {});
if (!gl) { say('This browser has no WebGL 2, so nothing can be drawn.'); post({ note: 'no webgl2', agent: navigator.userAgent }); throw new Error('no WebGL 2'); }

const S = load(Q), drone = new Drone();
const G = { clock: +(Q.get('t') || 0), paused: false, frames: 0, times: [], scales: [], late: 0, rate: 72, logs: [], clashes: [], errs: [], fails: [], records: [], flat: false, flash: 0, shots: [], shotIgnored: 0, shotPending: null };
const A = { s: 0.3, start: 0.3, fixed: Q.has('fixed') ? +Q.get('fixed') : 0, win: [], skip: 30, ceil: 1, min: 0.12, max: 1, lates: [] };
window.APP = { S, G, A, gl };

// what the page did, told to the Mac: a headset has no console to look at
const told = {}; function note(what, more) { if ((told[what] = (told[what] || 0) + 1) > 3) return; $('log').textContent += what + (more ? ' ' + JSON.stringify(more) : '') + '\n'; post({ note: what, at: new Date().toISOString(), ...more, mock: MOCK }); }
addEventListener('error', e => note('error', { message: String(e.message), where: `${e.filename}:${e.lineno}` })); addEventListener('unhandledrejection', e => note('rejection', { message: String(e.reason?.message || e.reason) })); canvas.addEventListener('webglcontextlost', () => note('context lost'));

// ================================================================= programs: compiled in the background, used only when they are ready
const PAR = gl.getExtension('KHR_parallel_shader_compile'), progs = {};
function build(vs, fs, name) {
  G.clashes.push(...clash(vs, fs).map(x => name + ' ' + x)); const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([k, s]) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; });
  gl.linkProgram(p); return { p, sh, name, ready: false, bad: null, u: {}, t0: performance.now() };
}
function ready(P) {
  if (!P || P.bad) return false; if (P.ready) return true; if (PAR && !gl.getProgramParameter(P.p, PAR.COMPLETION_STATUS_KHR)) return false;
  const logs = [...P.sh.map(s => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(P.p)].filter(x => x && x.trim());
  if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) { P.bad = logs.join('\n').slice(0, 1500) || 'link failed'; G.fails.push({ name: P.name, log: P.bad }); note('program failed ' + P.name, { log: P.bad }); return false; }
  if (logs.length) { G.logs.push({ name: P.name, log: logs.join('\n').slice(0, 1500) }); note('shader log ' + P.name, { log: logs.join('\n').slice(0, 1500) }); }
  for (let i = 0, n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const u = gl.getActiveUniform(P.p, i); P.u[u.name] = gl.getUniformLocation(P.p, u.name); }
  P.ms = Math.round(performance.now() - P.t0); P.ready = true; return true;
}
const want = (scene, q) => progs[scene + '/' + q] ||= build(VERT, fragment(scene, q), scene + '/' + q);
const blit = build(VERT, BLIT, 'blit'), vao = gl.createVertexArray();
window.APP.compileAll = () => { for (const s of CHOICES.scene) for (const q of CHOICES.quality) want(s, q); };
window.APP.compiled = () => Object.values(progs).concat(blit).map(P => (ready(P), { name: P.name, ready: P.ready, bad: P.bad, ms: P.ms }));

// ================================================================= the off-screen targets: each eye has its half; the scale only changes the part used
const T = { w: 0, h: 0 }, INSET = 0.4, GAIN = 2;   // the sharp centre: ±0.4 of each eye's NDC around its forward axis, at twice the density
function target(k, w, h) {
  if (T[k]) { gl.deleteTexture(T[k].tex); gl.deleteFramebuffer(T[k].fb); } const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
  for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); T[k] = { tex, fb, w, h };
}
function targets(w, h) { if (T.w === w && T.h === h) return; target('base', 2 * w, h); target('inset', 2 * Math.ceil(INSET * w), Math.ceil(INSET * h)); T.w = w; T.h = h; }

// ================================================================= GPU time of the march, where the browser gives it (not in every browser)
const TQ = { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), pend: [], ms: [] };
function tqPoll() { while (TQ.pend.length) { const q = TQ.pend[0]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break; TQ.pend.shift(); const bad = gl.getParameter(TQ.ext.GPU_DISJOINT_EXT), ns = gl.getQueryParameter(q, gl.QUERY_RESULT); gl.deleteQuery(q); if (!bad) { TQ.ms.push(ns / 1e6); if (TQ.ms.length > 400) TQ.ms.splice(0, 200); } } }

// ================================================================= one frame for the eyes given: march each eye, then draw it up
// views: [{ rot (3x3 column-major, eye → shader world), from, invProj, port [x,y,w,h] in fb, c [ndc x,y of the eye's forward axis] }]
const clampN = (a, b, x) => Math.max(a, Math.min(b, x));
function render(views, fb) {
  const P = progs[S.scene + '/' + S.quality], go = ready(P) ? P : G.lastP && ready(G.lastP) && G.lastP.name.startsWith(S.scene + '/') ? G.lastP : null;
  if (!go || !ready(blit)) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.clearColor(0.06, 0.05, 0.1, 1); gl.clear(gl.COLOR_BUFFER_BIT); return false; }
  G.lastP = go; const w = views[0].port[2], h = views[0].port[3]; targets(w, h); G.eye = [w, h];
  const s = A.fixed || A.s, bw = Math.max(8, Math.round(w * s)), bh = Math.max(8, Math.round(h * s)), useI = S.inset === 'on', si = Math.min(1, s * GAIN), iw = Math.max(8, Math.round(INSET * w * si)), ih = Math.max(8, Math.round(INSET * h * si));
  G.march = [bw, bh]; G.marchI = useI ? [iw, ih] : null; gl.bindVertexArray(vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  const q = TQ.ext && TQ.pend.length < 6 ? gl.createQuery() : null; if (q) gl.beginQuery(TQ.ext.TIME_ELAPSED_EXT, q);
  gl.useProgram(go.p); const u = go.u; gl.uniform1f(u.iTime, G.clock);
  views.forEach((v, i) => {
    const R = [v.c[0] - INSET, v.c[1] - INSET, v.c[0] + INSET, v.c[1] + INSET], m = 0.14 * 2 * INSET; v.rectI = R;
    gl.uniformMatrix4fv(u.uInvProj, false, v.invProj); gl.uniformMatrix3fv(u.uRot, false, v.rot); gl.uniform3fv(u.uFrom, v.from);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.base.fb); gl.viewport(i * w, 0, bw, bh); gl.uniform4f(u.uPort, i * w, 0, bw, bh); gl.uniform4f(u.uRect, -1, -1, 1, 1);
    if (useI) gl.uniform4f(u.uHole, R[0] + m, R[1] + m, R[2] - m, R[3] - m); else gl.uniform4f(u.uHole, 2, 2, -2, -2); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (useI) { const x0 = i * T.inset.w / 2; gl.bindFramebuffer(gl.FRAMEBUFFER, T.inset.fb); gl.viewport(x0, 0, iw, ih); gl.uniform4f(u.uPort, x0, 0, iw, ih); gl.uniform4f(u.uRect, ...R); gl.uniform4f(u.uHole, 2, 2, -2, -2); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  });
  if (q) { gl.endQuery(TQ.ext.TIME_ELAPSED_EXT); TQ.pend.push(q); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.useProgram(blit.p); const b = blit.u; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.base.tex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.inset.tex); gl.uniform1i(b.uBaseTex, 0); gl.uniform1i(b.uInsetTex, 1); gl.uniform1f(b.uUse, useI ? 1 : 0); gl.uniform1f(b.uFlash, Math.max(0, G.flash));
  views.forEach((v, i) => {
    const [x, y, pw, ph] = v.port, BW = T.base.w, BH = T.base.h, IW = T.inset.w, IH = T.inset.h, x0 = i * w, xi = i * IW / 2;
    gl.viewport(x, y, pw, ph); gl.uniform4f(b.uPort, x, y, pw, ph);
    gl.uniform4f(b.uBase, x0 / BW, 0, (x0 + bw) / BW, bh / BH); gl.uniform4f(b.uClampB, (x0 + .5) / BW, .5 / BH, (x0 + bw - .5) / BW, (bh - .5) / BH);
    gl.uniform4f(b.uInset, xi / IW, 0, (xi + iw) / IW, ih / IH); gl.uniform4f(b.uClampI, (xi + .5) / IW, .5 / IH, (xi + iw - .5) / IW, (ih - .5) / IH); gl.uniform4f(b.uRectI, ...v.rectI);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  });
  gl.bindVertexArray(null); return true;
}

// ================================================================= eyes: the shader's camera, her head added to it
const inv4 = m => { const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m, b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32, d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  return new Float32Array([(a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d, (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d, (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d, (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d, (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d, (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d, (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d, (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d]); };
const mv3 = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), mm3 = (a, b) => a.map(r => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
const ry = a => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
// the recentre point: her head when the ride began (or she continued, or the headset was recentred); its height and heading become the camera's
function setRef(m) { G.ref = { R: ry(-Math.atan2(m[8], m[10])), p: [m[12], m[13], m[14]] }; }
function eyeView(m, proj, port, cam, k) {
  const ref = G.ref || { R: ry(0), p: [0, 0, 0] }, E = mm3(ref.R, [0, 1, 2].map(r => [m[r], m[4 + r], m[8 + r]])), e = mv3(ref.R, [m[12] - ref.p[0], m[13] - ref.p[1], m[14] - ref.p[2]]);
  const CF = cam.C.map(r => [r[0], r[1], -r[2]]), M = mm3(CF, E), o = mv3(CF, e);      // F = diag(1,1,-1): WebXR looks down -z, the shaders down +z
  return { rot: new Float32Array([0, 1, 2].flatMap(c => [M[0][c], M[1][c], M[2][c]])), from: cam.from.map((x, i) => x + o[i] * k), invProj: inv4(proj), port, c: [-proj[8], -proj[9]] };
}
const unitsPerM = () => SCENES[S.scene].human * WORLDS[S.world].k;

// ================================================================= a screenshot: the moment and the view she pressed at, once more at the full eye size with the Sharp settings
function wantShot(view) { if (shotBusy() || G.shotPending) { G.shotIgnored++; return; } G.shotPending = { view, clock: G.clock, scene: S.scene, world: S.world, mode: G.fly ? 'free' : 'rails' }; want(S.scene, 'sharp'); }
function shootIfReady() {
  const J = G.shotPending; if (!J) return; const P = progs[J.scene + '/sharp'], use = ready(P) ? P : P?.bad ? progs[J.scene + '/' + S.quality] : null; if (!use || !ready(use)) return;
  G.shotPending = null; const [, , w, h] = J.view.port; if (!T.still || T.still.w !== w || T.still.h !== h) target('still', w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.still.fb); gl.viewport(0, 0, w, h); gl.bindVertexArray(vao); gl.useProgram(use.p); const u = use.u;
  gl.uniform1f(u.iTime, J.clock); gl.uniformMatrix4fv(u.uInvProj, false, J.view.invProj); gl.uniformMatrix3fv(u.uRot, false, J.view.rot); gl.uniform3fv(u.uFrom, J.view.from);
  gl.uniform4f(u.uPort, 0, 0, w, h); gl.uniform4f(u.uRect, -1, -1, 1, 1); gl.uniform4f(u.uHole, 2, 2, -2, -2); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  const sent = takeShot(gl, { x: 0, y: 0, w, h }, `${J.scene}_${J.mode}_t${J.clock.toFixed(1)}_${J.world}`); if (!sent) { G.shotIgnored++; return; }
  G.flash = 1; drone.click(); sent.then(o => { G.shots.push(o); note(o.ok ? 'shot' : 'shot failed', o); });
}

// ================================================================= free flight on the thumbsticks
// Right stick: X banks (right = right wing down), Y pitches (forward = nose down, as in a plane).  Left stick: Y is the throttle (forward
// faster, back slower and then backwards; it stays when let go, with a little drag), X yaws.  (Swapped at the owner's word, 25.12.2026.)  Rates are per second at full stick.
// Speed is throttle × the distance to the nearest surface (the scene's own de in JS): fast in the open, slow near detail; the size
// (only Tiny now) scales it by the square root of its factor.  Under a margin the move loses its part into the surface and she is pushed gently back out.
// A stick or a stick click takes over from the rails (from the rail camera's place, direction and speed); B or Y goes back to the rails.
// Calm keeps the horizon level in flight too (no bank, the yaw turns round the world's up).
const ROLL = 1.8, PITCH = 1.3, YAW = 1.1, DEAD = 0.15;
const dz = v => Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD);
function sticks(s) { const o = { L: [0, 0], R: [0, 0], click: false, back: false }; for (const src of s.inputSources || []) { const g = src.gamepad; if (!g) continue; const ax = [dz(g.axes?.[2] || 0), dz(g.axes?.[3] || 0)]; if (src.handedness === 'left') o.L = ax; else o.R = ax; if (g.buttons?.[3]?.pressed) o.click = true; if (g.buttons?.[5]?.pressed) o.back = true; } return o; }
const col = (R, j) => [R[0][j], R[1][j], R[2][j]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const fromCols = (a, b, c) => [0, 1, 2].map(i => [a[i], b[i], c[i]]);
function tidy(R, level) {                     // keep the orientation a rotation (and level in Calm)
  const f = nrm(col(R, 2)); let u = level ? [0, 1, 0] : col(R, 1); u = nrm(u.map((x, i) => x - f[i] * dot(u, f))); let r = col(R, 0); r = nrm(r.map((x, i) => x - f[i] * dot(r, f) - u[i] * dot(r, u)));
  if (level && dot(r, [f[2], 0, -f[0]]) < 0) r = r.map(x => -x); return fromCols(r, u, f);
}
const speedOf = d => clampN(0.002, 2, d) * 1.5 * Math.sqrt(WORLDS[S.world].k);
const marginOf = () => { const [a, b] = SCENES[S.scene].margin; return clampN(a, b, 0.2 * unitsPerM()); };
function normalAt(p, e) { const de = q => SCENES[S.scene].de(q, G.clock), k = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], n = [0, 0, 0]; for (const v of k) { const d = de(p.map((x, i) => x + v[i] * e)); for (let i = 0; i < 3; i++) n[i] += v[i] * d; } return nrm(n); }
function startFly(rail) {
  const de = SCENES[S.scene].de, d = de(rail.from, G.clock), next = SCENES[S.scene].camera(G.clock + 0.1, S.mode === 'calm').from, v = Math.hypot(...next.map((x, i) => x - rail.from[i])) / 0.1;
  G.fly = { pos: rail.from.slice(), R: rail.C.map(r => r.slice()), u: G.paused ? 0 : v / speedOf(d), minDe: d, d }; note('flight', { scene: S.scene });
}
window.APP.flyFrom = (pos, R, u = 0) => { G.fly = { pos, R, u, minDe: SCENES[S.scene].de(pos, G.clock), d: 0 }; };
function fly(s, rail, dt) {
  const st = sticks(s), Bk = st.R, Th = st.L, touched = st.L.some(Boolean) || st.R.some(Boolean) || st.click, back = st.back && !G.backWas; G.backWas = st.back;
  if (back && G.fly) { G.fly = null; note('rails'); }
  if (!G.fly && (touched && !st.back || S.flight === 'free' && !G.autoFly)) startFly(rail); G.autoFly = true;
  const F = G.fly; if (!F || G.paused || !dt) return; const calm = S.mode === 'calm', de = q => SCENES[S.scene].de(q, G.clock);
  F.R = tidy(ROT.mul3(F.R, ROT.mul3(ROT.rotXZ(Th[0] * YAW * dt), ROT.mul3(ROT.rotYZ(Bk[1] * PITCH * dt), ROT.rotXY(calm ? 0 : Bk[0] * ROLL * dt)))), calm);
  F.u = clampN(-1, 5, F.u - Th[1] * 1.2 * dt); if (!Th[1]) F.u -= F.u * 0.06 * dt;
  const d0 = de(F.pos), f = col(F.R, 2), m = marginOf(); let step = f.map(x => x * F.u * speedOf(d0) * dt), p = F.pos.map((x, i) => x + step[i]), d = de(p);
  if (d < m) { const n = normalAt(p, Math.max(1e-5, m * 0.1)), into = dot(step, n); if (into < 0) step = step.map((x, i) => x - n[i] * into); p = F.pos.map((x, i) => x + step[i]); d = de(p); if (d < m) p = p.map((x, i) => x + n[i] * (m - d) * (d < 0 ? 1 : 0.5)); d = de(p); }
  G.flownU += Math.hypot(...p.map((x, i) => x - F.pos[i])); F.pos = p; F.d = d; F.minDe = Math.min(F.minDe, d);
}

// ================================================================= the clock, the frame times and the self-adjusting scale
const pct = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(p * b.length))] : 0; };
function tick(time) {
  const dt = G.last ? (time - G.last) / 1000 : 1 / G.rate; G.last = time; G.dt = dt; G.frames++; if (TQ.ext) tqPoll();
  if (!G.paused) G.clock += Math.min(dt, 0.1); G.flash -= dt * 4;
  if (G.frames > 10 && G.drawn) { G.times.push(dt * 1000); G.scales.push(A.fixed || A.s); if (dt > 1.5 / G.rate) G.late++; adapt(dt * 1000, time); }
  if (G.session && G.frames > 10 && !G.paused) { if (G.fly) G.freeS += dt; else G.railsS += dt; }
  if (G.session && time - (G.lastRecord || time) > 60000) report('every 60 s'); G.lastRecord ||= time;
}
// The scale.  With a GPU timer: aim the march at 75 % of the frame.  Without one (Quest Browser gives none) only missed frames tell, and the
// aim is p99 under the frame time, not the highest scale: two misses within 3 s drop the scale by 15 % and make 92 % of the failed level a
// ceiling; it climbs back 2 % a second only after 5 clean seconds and never above 97 % of the ceiling; the ceiling itself rises 4 % only after
// 30 clean seconds (the scenes change along the path, so it must be able to move, slowly).  Before the first miss it climbs faster.
function adapt(ms, now) {
  if (A.fixed) return; if (A.skip > 0) { A.skip--; return; } const period = 1000 / G.rate;
  A.clean ??= now; A.up ??= now; A.ceilAt ??= now;
  if (TQ.ms.length >= 8) {
    A.win.push(ms); if (A.win.length < 24) return; const late = A.win.filter(x => x > 1.4 * period).length; A.win = [];
    let k = clampN(0.85, 1.06, Math.sqrt(0.75 * period / Math.max(0.5, pct(TQ.ms.slice(-24), 0.75)))); if (late >= 2) k = Math.min(k, 0.9);
    const s = clampN(A.min, A.max, A.s * k); if (Math.abs(s - A.s) > 0.003) { A.s = s; A.skip = 4; } return;
  }
  if (ms > 1.4 * period) A.lates.push(now); while (A.lates.length && now - A.lates[0] > 3000) A.lates.shift();
  if (A.lates.length >= 2) { A.ceil = Math.max(A.min, A.s * 0.92); A.s = Math.max(A.min, A.s * 0.85); A.lates = []; A.clean = A.up = A.ceilAt = now; A.missed = true; A.skip = 6; return; }
  const top = Math.min(A.max, A.ceil * 0.97);
  if (!A.missed) { if (now - A.up > 500 && A.s < top) { A.s = Math.min(top, A.s * 1.04); A.up = now; } return; }
  if (now - A.clean > 5000 && now - A.up > 1000 && A.s < top) { A.s = Math.min(top, A.s * 1.02); A.up = now; }
  if (now - A.clean > 30000 && now - A.ceilAt > 30000) { A.ceil = Math.min(A.max, A.ceil * 1.04); A.ceilAt = now; }
}
function resetStats() { Object.assign(G, { times: [], scales: [], late: 0, frames: 0, last: 0, drawn: false, lastRecord: 0 }); TQ.ms = []; A.s = A.start; A.win = []; A.skip = 30; A.ceil = A.max; A.lates = []; A.clean = A.up = A.ceilAt = null; A.missed = false; Object.assign(G, { fly: null, freeS: 0, railsS: 0, flownU: 0, autoFly: false }); }
function report(why) {
  const a = G.times; if (a.length < 30) return null; G.lastRecord = performance.now(); const sc = G.scales.slice(-Math.min(G.scales.length, 5 * G.rate)), mean = a.reduce((x, y) => x + y, 0) / a.length;
  const o = { kind: 'ride', why, scene: S.scene, title: SCENES[S.scene].title, quality: S.quality, mode: S.mode, world: S.world, units_per_m: +unitsPerM().toFixed(4), inset: S.inset, flat: G.flat, rate: G.rate, frames: a.length, fps: +(1000 / mean).toFixed(1), mean_ms: +mean.toFixed(2), p95_ms: +pct(a, 0.95).toFixed(2), p99_ms: +pct(a, 0.99).toFixed(2), worst_ms: +Math.max(...a).toFixed(1), missed: G.late, missed_pct: +(100 * G.late / a.length).toFixed(1),
    scale_settled: +pct(sc, 0.5).toFixed(3), scale_min: +Math.min(...G.scales).toFixed(3), scale_max: +Math.max(...G.scales).toFixed(3), scale_start: A.start, fixed: A.fixed || null, gpu_march_ms: TQ.ms.length ? +pct(TQ.ms.slice(-200), 0.5).toFixed(2) : null, gpu_march_p95_ms: TQ.ms.length ? +pct(TQ.ms.slice(-200), 0.95).toFixed(2) : null,
    eye: G.eye, march_px: G.march, inset_px: G.marchI, layer_scale: G.layerScale ?? null, foveation: G.fov ?? null, clock_s: +G.clock.toFixed(1), flight_now: G.fly ? 'free' : 'rails', flight_start: S.flight, free_s: +(G.freeS || 0).toFixed(1), rails_s: +(G.railsS || 0).toFixed(1), flown_units: +(G.flownU || 0).toFixed(3), flown_m: +((G.flownU || 0) / unitsPerM()).toFixed(1), scale_ceiling: A.missed ? +A.ceil.toFixed(3) : null, date: new Date().toISOString(), device: navigator.userAgent, mock: MOCK };
  G.records.push(o); $('log').textContent = JSON.stringify(o, null, 1) + '\n'; post(o); return o;
}

// ================================================================= the headset
const LAYER_SCALE = 0.75;   // the layer only receives the upscaled picture: a smaller one costs less bandwidth and shows nothing less
async function enter() {
  if (G.session || G.entering) return; G.entering = true; stopFlat(); say('Entering…'); if (S.drone === 'on' && !Q.has('mute')) try { drone.start(); } catch (e) { note('drone', { message: e.message }); }
  try {
    const XR = MOCK ? G.fake : navigator.xr, s = G.session = await XR.requestSession('immersive-vr', { requiredFeatures: [], optionalFeatures: ['local-floor'] });
    note('session', { blend: s.environmentBlendMode, rate: s.frameRate || null, rates: [...(s.supportedFrameRates || [])], scene: S.scene, quality: S.quality });
    const Layer = MOCK ? G.fake.Layer : XRWebGLLayer, make = () => { const ly = new Layer(s, gl, { antialias: false, depth: false, alpha: false, framebufferScaleFactor: LAYER_SCALE }); if ('fixedFoveation' in ly) try { ly.fixedFoveation = 1; G.fov = ly.fixedFoveation; } catch { /* a wish */ } s.updateRenderState({ baseLayer: ly, depthNear: 0.05, depthFar: 100 }); G.layerScale = LAYER_SCALE; };
    try { make(); } catch (e) { note('layer', { message: e.message }); await Promise.race([gl.makeXRCompatible(), new Promise(r => setTimeout(r, 2000))]).catch(() => {}); make(); }
    G.rate = s.frameRate || 72; if (s.updateTargetFrameRate && s.supportedFrameRates) { const r = [...s.supportedFrameRates]; if (r.includes(72)) s.updateTargetFrameRate(72).then(() => { G.rate = s.frameRate || 72; }).catch(e => note('rate', { message: e.message })); }
    resetStats(); G.space = null; G.ref = null; G.paused = false; G.flat = false; want(S.scene, S.quality); want(S.scene, 'sharp');
    s.addEventListener('selectstart', () => { G.down = performance.now(); });
    s.addEventListener('selectend', () => { const long = G.down && performance.now() - G.down > 1000; G.down = 0; if (long) { leave(); return; } G.paused = !G.paused; if (!G.paused) G.recentre = true; if (G.paused) report('pause'); });
    // the grips are free: the owner will say what they get
    s.addEventListener('visibilitychange', () => { note('visibility ' + s.visibilityState); });
    s.addEventListener('end', () => { drone.stop(); report('end'); G.session = null; note('end', { frames: G.frames }); say('Session ended.'); });
    s.requestAnimationFrame(xrFrame);   // the first frame waits for nothing: until the space comes it is a plain dark field
    s.requestReferenceSpace('local').catch(() => s.requestReferenceSpace('viewer')).then(sp => { G.space = sp; sp.addEventListener?.('reset', () => { G.recentre = true; }); }).catch(e => note('space', { message: e.message }));
    say('Session running.');
  } catch (e) { note('enter', { message: e.message }); say('Did not work: ' + e.message); if (G.session) { const s = G.session; G.session = null; s.end().catch(() => {}); } } finally { G.entering = false; }
}
function leave() { drone.stop(); if (G.session) G.session.end(); }
function xrFrame(time, frame) {
  const s = frame.session; s.requestAnimationFrame(xrFrame);
  try { drawXR(time, frame); } catch (e) { note('draw', { message: e.message, where: String(e.stack).split('\n').slice(0, 3).join(' | ') }); const ly = s.renderState.baseLayer; if (ly) { gl.bindFramebuffer(gl.FRAMEBUFFER, ly.framebuffer); gl.clearColor(0.5, 0.2, 0.15, 1); gl.clear(gl.COLOR_BUFFER_BIT); } }   // brown-red: the page lives, the drawing failed
}
function drawXR(time, frame) {
  const s = frame.session, ly = s.renderState.baseLayer; tick(time);
  const vp = G.space && frame.getViewerPose(G.space);
  if (!vp) { gl.bindFramebuffer(gl.FRAMEBUFFER, ly.framebuffer); gl.clearColor(0.06, 0.05, 0.1, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
  if (!G.ref || G.recentre) { setRef(vp.transform.matrix); G.recentre = false; }
  const rail = SCENES[S.scene].camera(G.clock, S.mode === 'calm'), k = unitsPerM(); fly(s, rail, Math.min(0.1, G.dt || 0)); const cam = G.fly ? { from: G.fly.pos, C: G.fly.R } : rail;
  const views = vp.views.map(v => { const p = ly.getViewport(v); return eyeView(v.transform.matrix, v.projectionMatrix, [p.x, p.y, p.width, p.height], cam, k); });
  if (shotPressed(s)) wantShot(views[0]); G.drawn = render(views, ly.framebuffer) || G.drawn; shootIfReady(); checkErrors();
}
function checkErrors() { if (G.frames < 6 || G.frames % 300 === 0) { const e = gl.getError(); if (e) { G.errs.push({ frame: G.frames, e }); note('gl error', { e, frame: G.frames }); } } }

// ================================================================= the flat view: the same picture in the page, mouse to look
const F = { yaw: 0, pitch: 0, on: false };
function startFlat() {
  if (G.session || F.on) return; F.on = true; G.flat = true; resetStats(); G.rate = 60; G.ref = null; G.paused = false; want(S.scene, S.quality); want(S.scene, 'sharp');
  if (!MOCK) { const w = Math.min(1280, Math.round(canvas.clientWidth * (devicePixelRatio || 1))); canvas.width = w; canvas.height = Math.round(w * 9 / 16); }
  const loop = time => { if (!F.on) return; requestAnimationFrame(loop); tick(time); if (G.frames === 90) G.rate = Math.max(30, Math.min(120, Math.round(1000 / pct(G.times.slice(-60), 0.5) || 60)));
    const fy = Math.tan(35 * Math.PI / 180), a = canvas.width / canvas.height, proj = [1 / (fy * a), 0, 0, 0, 0, 1 / fy, 0, 0, 0, 0, -1.001, -1, 0, 0, -0.1, 0];
    const c = Math.cos(F.yaw), s = Math.sin(F.yaw), d = Math.cos(F.pitch), e = Math.sin(F.pitch), m = [c, 0, -s, 0, s * e, d, c * e, 0, s * d, -e, c * d, 0, 0, 0, 0, 1];
    F.view = eyeView(m, proj, [0, 0, canvas.width, canvas.height], SCENES[S.scene].camera(G.clock, S.mode === 'calm'), unitsPerM()); G.drawn = render([F.view], null) || G.drawn; shootIfReady(); checkErrors(); };
  requestAnimationFrame(loop); say('Flat view: drag to look, click to pause, S for a screenshot, Esc to stop.');
}
function stopFlat() { if (!F.on) return; F.on = false; report('flat end'); }
canvas.addEventListener('pointerdown', e => { F.drag = [e.clientX, e.clientY, F.yaw, F.pitch, false]; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!F.drag) return; const dx = e.clientX - F.drag[0], dy = e.clientY - F.drag[1]; if (Math.abs(dx) + Math.abs(dy) > 3) F.drag[4] = true; F.yaw = F.drag[2] + dx * 0.005; F.pitch = clampN(-1.5, 1.5, F.drag[3] + dy * 0.005); });
canvas.addEventListener('pointerup', () => { if (F.drag && !F.drag[4] && F.on) G.paused = !G.paused; F.drag = null; });
addEventListener('keydown', e => { if (e.key === 'Escape') stopFlat(); if ((e.key === 's' || e.key === 'S') && F.on && F.view) wantShot(F.view); });
$('shot').onclick = () => { if (F.on && F.view) wantShot(F.view); };

// ================================================================= the start page
function paintChoices() { document.querySelectorAll('#choices button').forEach(b => b.classList.toggle('on', S[b.dataset.k] === b.dataset.v)); }
const LABEL = { flight: k => k === 'rails' ? ['Rails', 'the shader\'s own path; a stick takes over'] : ['Free', 'fly on the sticks from the start'], scene: k => [SCENES[k].title, ''], mode: k => [MODES[k].title, MODES[k].about], quality: k => [QUALITIES[k].title, { fast: 'fewest steps', balanced: 'between', sharp: 'the original\'s steps' }[k]], world: k => [WORLDS[k].title, WORLDS[k].about], inset: k => [k === 'on' ? 'Sharp centre' : 'Even', k === 'on' ? 'finer in the middle, coarser at the edge' : 'one resolution everywhere'], drone: k => [k === 'on' ? 'Drone' : 'Silence', k === 'on' ? 'a quiet generated hum' : ''] };
const HEAD = { flight: 'Flight', scene: 'Scene', mode: 'Ride', quality: 'Quality', inset: 'Resolution', drone: 'Sound' };
for (const k in CHOICES) { const row = document.createElement('div'); row.className = 'row'; row.innerHTML = `<span>${HEAD[k]}</span>`; for (const v of CHOICES[k]) { const b = document.createElement('button'), [t, a] = LABEL[k](v); b.dataset.k = k; b.dataset.v = v; b.innerHTML = `<b>${t}</b>${a ? `<small>${a}</small>` : ''}`; b.onclick = () => { S[k] = v; save(S); paintChoices(); want(S.scene, S.quality); G.lastP = null; }; row.append(b); } $('choices').append(row); }
paintChoices(); $('vr').onclick = () => enter(); $('flat').onclick = () => (F.on ? stopFlat() : startFlat());
window.APP.enter = enter; window.APP.leave = leave; window.APP.flat = startFlat; window.APP.stopFlat = stopFlat; window.APP.report = report; window.APP.shotBusy = shotBusy; window.APP.rail = () => SCENES[S.scene].camera(G.clock, S.mode === 'calm');
// the two halves of the canvas (mock only): how much they differ, and how bright they are
window.APP.halves = () => { const w = canvas.width / 2, h = canvas.height, px = new Uint8Array(w * 2 * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w * 2, h, gl.RGBA, gl.UNSIGNED_BYTE, px); let d = 0, l = 0, r = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { const a = px[(y * 2 * w + x) * 4 + c], b = px[(y * 2 * w + x + w) * 4 + c]; d += Math.abs(a - b); l += a; r += b; } const n = w * h * 3; return { diff: d / n, left: l / n, right: r / n }; };

(async () => {
  want(S.scene, S.quality); if (MOCK) { const [w, h] = (Q.get('eye') || '240x240').split('x').map(Number); canvas.width = w * 2; canvas.height = h; G.fake = fakeXR(canvas); }
  const XR = MOCK ? G.fake : navigator.xr, vr = !!XR && await XR.isSessionSupported('immersive-vr').catch(() => false); $('vr').disabled = !vr; if (!vr) note('no vr', { secure: isSecureContext, xr: !!XR });
  say(vr ? 'Ready when you are.' : !isSecureContext ? 'No headset here (VR needs https or localhost). The flat view works.' : !XR ? 'This browser has no WebXR. The flat view works.' : 'No headset found. The flat view works.');
  window.READY = true;
})();
