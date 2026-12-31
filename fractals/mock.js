// As much of a headset as the page asks for (?mock=1): two eyes side by side on the canvas, MOCK.e = half the eye distance (m),
// a head that can be moved (MOCK.p, MOCK.yaw, MOCK.pitch), two hands: MOCK.press(i, down[, 'left']) holds a button, MOCK.stick('left'|'right', x, y) sets a thumbstick.  Both eyes get the SAME symmetric projection, so any difference between
// the two pictures comes from the eyes' own positions: with MOCK.e = 0 they must be identical.
export function fakeXR(canvas) {
  const M = window.MOCK = { p: [0, 1.6, 0], yaw: 0, pitch: 0, e: 0.032 };
  const mat = (p, y, x) => { const c = Math.cos(y), s = Math.sin(y), d = Math.cos(x), e = Math.sin(x); return [c, 0, -s, 0, s * e, d, c * e, 0, s * d, -e, c * d, 0, ...p, 1]; };
  class Space extends EventTarget {}
  class Session extends EventTarget {
    constructor() { super(); this.renderState = {}; this.visibilityState = 'visible'; this.frameRate = 72; this.supportedFrameRates = new Float32Array([72, 90]); const pad = () => ({ buttons: Array.from({ length: 7 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] }), R = pad(), Lp = pad(); this.inputSources = [{ handedness: 'right', gamepad: R }, { handedness: 'left', gamepad: Lp }]; M.press = (i, down, hand) => { const g = hand === 'left' ? Lp : R; g.buttons[i].pressed = !!down; g.buttons[i].value = down ? 1 : 0; }; M.stick = (hand, x, y) => { const g = hand === 'left' ? Lp : R; g.axes[2] = x; g.axes[3] = y; }; M.session = this; }
    async updateTargetFrameRate(r) { this.frameRate = r; }
    updateRenderState(s) { Object.assign(this.renderState, s); }
    async requestReferenceSpace() { return new Space(); }
    requestAnimationFrame(f) { this.f = f; requestAnimationFrame(t => this.run(t)); }
    run(t) {
      const k = 1.0, a = k * canvas.height / (canvas.width / 2), proj = [1 / k, 0, 0, 0, 0, 1 / a, 0, 0, 0, 0, -1.0002, -1, 0, 0, -0.10001, 0];
      const view = i => { const m = mat(M.p, M.yaw, M.pitch), o = i ? M.e : -M.e; m[12] += m[0] * o; m[13] += m[1] * o; m[14] += m[2] * o; return { eye: i ? 'right' : 'left', transform: { matrix: m }, projectionMatrix: proj }; };
      const f = this.f; if (f) f(t, { session: this, getViewerPose: () => ({ transform: { matrix: mat(M.p, M.yaw, M.pitch) }, views: [view(0), view(1)] }) });
    }
    click() { for (const n of ['selectstart', 'selectend']) { const e = new Event(n); e.inputSource = {}; this.dispatchEvent(e); } }
    squeeze() { const e = new Event('squeeze'); e.inputSource = {}; this.dispatchEvent(e); }
    async end() { if (this.over) return; this.over = true; this.f = null; this.dispatchEvent(new Event('end')); }
  }
  class Layer { constructor() { this.framebuffer = null; this.fixedFoveation = 0; } getViewport(v) { const w = canvas.width / 2; return { x: v.eye === 'right' ? w : 0, y: 0, width: w, height: canvas.height }; } }
  return { isSessionSupported: async () => true, requestSession: async (mode, opts) => { M.asked = { mode, opts }; return new Session(); }, Layer };
}
