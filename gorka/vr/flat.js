// The ride without a headset: one eye in the window.  The head is turned by dragging (mouse or finger: the world is taken by the hand, as in
// a picture of a whole round), by the arrow keys, or by the phone itself when its gyroscope is allowed.  It answers main.js as a headset
// session does: one view, one pointer through the cursor (for the panel), a tap is a click; so the panel, the pause and the records are
// those of the headset.  It is not the test mock (mock.js): this is what a visitor without a headset gets.
//   flatXR(canvas, { riding: () => bool, rate: () => Hz }) -> { isSessionSupported, requestSession, Layer, st }
const D = Math.PI / 180, H = 1.25;                       // the head 1.25 m above the boards, as a seated rider's
const mat = (y, x) => { const c = Math.cos(y), s = Math.sin(y), d = Math.cos(x), e = Math.sin(x); return [c, 0, -s, 0, s * e, d, c * e, 0, s * d, -e, c * d, 0, 0, H, 0, 1]; };
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
// the phone's turn (alpha, beta, gamma, the screen's own turn) as the eye's turn, Y up, looking along -Z
function phone(a, b, g, o) {
  const x = b * D / 2, y = a * D / 2, z = -g * D / 2, c1 = Math.cos(x), c2 = Math.cos(y), c3 = Math.cos(z), s1 = Math.sin(x), s2 = Math.sin(y), s3 = Math.sin(z);
  let q = [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3];
  q = qmul(q, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]); q = qmul(q, [0, 0, Math.sin(-o * D / 2), Math.cos(-o * D / 2)]);
  const [X, Y, Z, W] = q; return [1 - 2 * (Y * Y + Z * Z), 2 * (X * Y + W * Z), 2 * (X * Z - W * Y), 0, 2 * (X * Y - W * Z), 1 - 2 * (X * X + Z * Z), 2 * (Y * Z + W * X), 0, 2 * (X * Z + W * Y), 2 * (Y * Z - W * X), 1 - 2 * (X * X + Y * Y), 0, 0, H, 0, 1];
}
const turnY = (m, a) => { const c = Math.cos(a), s = Math.sin(a), o = m.slice(); for (const k of [0, 4, 8]) { o[k] = c * m[k] + s * m[k + 2]; o[k + 2] = -s * m[k] + c * m[k + 2]; } return o; };

export function flatXR(canvas, opt = {}) {
  const st = { yaw: 0, pitch: 0, keys: {}, down: null, free: 0, mx: 0.5, my: 0.5, gyro: null, g0: null, scale: Math.min(2, devicePixelRatio || 1), dts: [], drops: 0 };
  let S = null;
  const src = { handedness: 'none', targetRaySpace: 'ray', gamepad: { axes: [0, 0, 0, 0], buttons: [] }, profiles: [] };
  const fov = () => { const a = canvas.width / canvas.height, ty = Math.max(Math.tan(37.5 * D), Math.tan(31 * D) / a); return [ty * a, ty]; };      // 75 degrees up and down; a tall window keeps 62 across
  const head = () => { if (st.gyro) { const m = phone(...st.gyro); if (st.g0 === null) st.g0 = Math.atan2(m[8], m[10]); return turnY(m, st.yaw - st.g0); } return mat(st.yaw, st.pitch); };
  const ray = m => { const [tx, ty] = fov(), d = [(2 * st.mx - 1) * tx, (1 - 2 * st.my) * ty, -1], w = [0, 1, 2].map(i => m[i] * d[0] + m[4 + i] * d[1] + m[8 + i] * d[2]), l = Math.hypot(...w), z = w.map(v => -v / l), xl = Math.hypot(z[2], z[0]) || 1, x = [z[2] / xl, 0, -z[0] / xl], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]; return [...x, 0, ...y, 0, ...z, 0, m[12], m[13], m[14], 1]; };
  const select = () => { if (!S) return; for (const n of ['selectstart', 'selectend']) { const e = new Event(n); e.inputSource = src; S.dispatchEvent(e); } };
  const at = e => { const r = canvas.getBoundingClientRect(); st.mx = (e.clientX - r.left) / r.width; st.my = (e.clientY - r.top) / r.height; };
  const on = [];
  const listen = (t, n, f, o) => { t.addEventListener(n, f, o); on.push([t, n, f, o]); };
  listen(canvas, 'pointerdown', e => { at(e); st.down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, id: e.pointerId }; try { canvas.setPointerCapture(e.pointerId); } catch { /* a made-up pointer */ } });
  listen(canvas, 'pointermove', e => { at(e); const d = st.down; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.moved += Math.abs(dx) + Math.abs(dy); d.x = e.clientX; d.y = e.clientY; const k = 2 * fov()[1] / canvas.getBoundingClientRect().height; st.yaw += dx * k; st.pitch = Math.max(-80 * D, Math.min(80 * D, st.pitch + dy * k)); });
  const up = e => { const d = st.down; if (!d || d.id !== e.pointerId) return; st.down = null; st.free = performance.now(); if (e.type === 'pointerup' && d.moved < 8 && performance.now() - d.t < 600) setTimeout(select, 40); };      // a tap: the pointer has been seen by a frame first
  listen(canvas, 'pointerup', up); listen(canvas, 'pointercancel', up);
  const KEYS = { ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1 };
  listen(window, 'keydown', e => { if (KEYS[e.key]) { st.keys[e.key] = 1; e.preventDefault(); } });
  listen(window, 'keyup', e => { if (KEYS[e.key]) { delete st.keys[e.key]; st.free = performance.now(); } });
  listen(document, 'visibilitychange', () => { if (!S) return; S.visibilityState = document.hidden ? 'hidden' : 'visible'; S.dispatchEvent(new Event('visibilitychange')); });
  const orient = e => { if (e.alpha === null) return; st.gyro = [e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0]; };
  // asked on a tap (iOS wants a gesture); where nothing comes, the finger stays the way
  st.motion = async () => { try { if (window.DeviceOrientationEvent?.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return false; } catch { return false; } listen(window, 'deviceorientation', orient); st.yaw = 0; st.g0 = null; return true; };
  st.still = () => { window.removeEventListener('deviceorientation', orient); st.gyro = null; st.pitch = 0; };
  // the head between frames: the keys turn it 90 degrees a second; let go, and after three seconds it eases back to forward (not under a held finger or key)
  const move = dt => { const k = st.keys, v = 90 * D * dt; if (k.ArrowLeft) st.yaw += v; if (k.ArrowRight) st.yaw -= v; if (k.ArrowUp) st.pitch = Math.min(80 * D, st.pitch + v); if (k.ArrowDown) st.pitch = Math.max(-80 * D, st.pitch - v);
    if (!st.down && !Object.keys(k).length && !st.gyro && performance.now() - st.free > 3000) { const f = 1 - Math.exp(-dt / 0.6); st.yaw = Math.atan2(Math.sin(st.yaw), Math.cos(st.yaw)) * (1 - f); st.pitch *= 1 - f; } };
  // the picture as large as the window holds at the screen's rate: up to two pixels a point; late frames in a ride bring it to one
  const size = dt => { if (opt.riding?.() && st.scale > 1) { st.dts.push(dt); if (st.dts.length >= 120) { const r = opt.rate?.() || 60, late = st.dts.filter(x => x > 1.5 / r).length; st.dts = []; if (late > 6) { st.scale = 1; st.drops++; } } }
    const w = Math.max(1, Math.round(canvas.clientWidth * st.scale)), h = Math.max(1, Math.round(canvas.clientHeight * st.scale)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } };
  class Space { getOffsetReferenceSpace() { return this; } }
  class Session extends EventTarget {
    constructor() { super(); this.renderState = {}; this.visibilityState = 'visible'; this.last = 0; S = this; }
    get inputSources() { return [src]; }
    updateRenderState(s) { Object.assign(this.renderState, s); }
    async requestReferenceSpace() { return new Space(); }
    requestAnimationFrame(f) { this.f = f; if (!this.asked) { this.asked = 1; requestAnimationFrame(t => { this.asked = 0; this.run(t); }); } }
    run(t) { if (this.over) return; const dt = this.last ? Math.min(0.1, (t - this.last) / 1000) : 0; this.last = t; move(dt); size(dt); const m = head(), [tx, ty] = fov(), n = 0.05, f = 6000;
      const view = { eye: 'none', transform: { matrix: m }, projectionMatrix: [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0] };
      const fn = this.f; this.f = null; fn?.(t, { session: this, getViewerPose: () => ({ transform: { matrix: m }, views: [view] }), getPose: w => w === 'ray' ? { transform: { matrix: ray(m) } } : null }); }
    async end() { if (this.over) return; this.over = true; for (const [t, n, f, o] of on.splice(0)) t.removeEventListener(n, f, o); window.removeEventListener('deviceorientation', orient); this.dispatchEvent(new Event('end')); S = null; }
  }
  class Layer { constructor() { this.framebuffer = null; } getViewport() { return { x: 0, y: 0, width: canvas.width, height: canvas.height }; } }
  return { isSessionSupported: async k => k === 'immersive-vr', requestSession: async () => new Session(), Layer, st, select };
}
