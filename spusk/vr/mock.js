// As much of a headset as the page asks for: two eyes side by side, a head that can be moved (MOCK.p, MOCK.yaw, MOCK.pitch), one pointer (MOCK.ray), time by hand (MOCK.step).
export function fakeXR(canvas) {
  const HANG = (new URLSearchParams(location.search).get('hang') || '').split(','), never = () => new Promise(() => {}); let thrown = 0;
  if (HANG.includes('audio')) AudioContext.prototype.decodeAudioData = never; if (HANG.includes('music')) { const f = window.fetch; window.fetch = (u, ...a) => /music/.test(u) ? never() : f(u, ...a); }
  const M = window.MOCK = { p: [0, 1.62, 0], yaw: 0, pitch: 0, ray: null, tools: true, auto: true, clock: performance.now() };
  const mat = (p, y, x) => { const c = Math.cos(y), s = Math.sin(y), d = Math.cos(x), e = Math.sin(x); return [c, 0, -s, 0, s * e, d, c * e, 0, s * d, -e, c * d, 0, ...p, 1]; };
  class Space { getOffsetReferenceSpace() { return this; } }
  class Session extends EventTarget {
    constructor() { super(); this.renderState = {}; this.visibilityState = 'visible'; this.frameRate = 72; this.supportedFrameRates = HANG.includes('rate') ? [72, 90] : undefined; if (HANG.includes('rate')) this.updateTargetFrameRate = never; this.left = { handedness: 'left', gripSpace: 'gripL', targetRaySpace: 'rayL', gamepad: { axes: [0, 0, 0, 0], buttons: [] } }; this.src = { handedness: 'right', gripSpace: 'grip', targetRaySpace: 'ray', gamepad: { axes: [0, 0, 0, 0], buttons: [] } }; M.session = this; }
    get inputSources() { return M.tools ? (M.left ? [this.src, this.left] : [this.src]) : []; }
    updateRenderState(s) { Object.assign(this.renderState, s); } async requestReferenceSpace(k) { return HANG.includes('space') && k === 'local-floor' ? never() : new Space(); }
    requestAnimationFrame(f) { this.f = f; if (M.auto) requestAnimationFrame(t => { M.clock = t; this.run(t); }); }
    run(t) { const S = this, f = this.f, e = 0.032, view = i => { const m = mat(M.p, M.yaw, M.pitch), o = i ? e : -e; m[12] += m[0] * o; m[13] += m[1] * o; m[14] += m[2] * o; const a = 1.05 * canvas.height / (canvas.width / 2) , k = 1.05; return { eye: i ? 'right' : 'left', transform: { matrix: m }, projectionMatrix: [1 / k, 0, 0, 0, 0, 1 / a, 0, 0, i ? -0.15 : 0.15, -0.08, -1.0000167, -1, 0, 0, -0.1, 0] }; }; f(t, { session: S, getViewerPose: () => ({ transform: { matrix: mat(M.p, M.yaw, M.pitch) }, views: [view(0), view(1)] }), getPose: w => ({ transform: { matrix: w === 'ray' ? M.ray || mat([0.25, 1.1, -0.35], 0, -0.6) : w === 'rayL' ? mat([-0.25, 1.1, -0.35], 0, -0.6) : w === 'gripL' ? mat(M.gripL || [-0.28, 1.02, -0.38], 0, -0.3) : mat(M.grip || [0.28, 1.02, -0.38], 0, -0.3) } }) }); }
    click() { for (const n of ['selectstart', 'selectend']) { const e = new Event(n); e.inputSource = this.src; this.dispatchEvent(e); } }
    async end() { if (this.over) return; this.over = true; this.f = () => {}; this.dispatchEvent(new Event('end')); }
  }
  class Layer { constructor() { if (HANG.includes('layer') && thrown++ < 1) throw new Error('no layer (made up)'); if (HANG.includes('layers')) throw new Error('never a layer (made up)'); this.framebuffer = null; } getViewport(v) { const w = canvas.width / 2; return { x: v.eye === 'right' ? w : 0, y: 0, width: w, height: canvas.height }; } }
  M.step = t => { M.auto = false; M.session.run(t); }; return { isSessionSupported: async () => true, requestSession: async () => new Session(), Layer };
}
