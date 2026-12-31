// What carries her: skis in winter, a bicycle in summer (the engine's own measures: wheels 0.33 + 0.035 m, bar 1.12 m high and 0.76 m wide, bottom bracket at 0.33 m).
// A ski is 1.9 m long, a wheel is 2.07 m round: so each ski rolls up into a wheel, and the frame grows between them.  One mesh, one draw; every part has its own place.
import { turn, basis } from './ride.js';
const R = 0.33, TYRE = 0.035, WHEEL = R + TYRE, BAR = [0.42, 1.12], LIFT = 0.3, PARTS = 10, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k), sub = (a, b) => a.map((x, i) => x - b[i]), norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (A, B) => [0, 1, 2].flatMap(k => turn(A, [B[k * 3], B[k * 3 + 1], B[k * 3 + 2]])), wrap = d => d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
const about = (axis, a) => { const [x, y, z] = axis, c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c]; };
export const PEDALS = LIFT;

// ================================================================= when she changes: {k: 0 skis .. 1 bicycle, q: how far the change itself is}
// The change belongs to the moment the season passes HER.  In a flight it fills the flight and is whole on the landing; on the ground it takes 0.9 s round that moment.
const placeOf = (T, t) => T.TZ[Math.round(t * 240)];
export function changes(T, flights, clampT = x => x) {
  const L = []; let s = null; for (const e of T.SEASON_EV) {
    const len = e.b - e.a, at = e.kind === 8 ? e.at : e.kind === 2 ? (T.TZ && e.slots && placeOf(T, e.slots[e.slots.length - 1]) < T.W.cz[3] ? e.slots[e.slots.length - 1] - 0.45 : e.a + 0.05) : e.kind === 3 ? e.b : e.kind === 5 ? e.a + len / 2 : e.kind === 7 ? e.a + len * 0.25 : e.a + 0.12, f = flights.find(([a, b]) => b - a > 1 && at > a && at < b + 0.12);
    L.push(f ? { to: e.to, a: f[0] + 0.22 * (f[1] - f[0]), b: f[1], air: true } : { to: e.to, a: at - 0.45, b: at + 0.45, air: false });
  } return L;
}
export function gearAt(L, t, first) { let k = first, q = 1; for (const c of L) { if (t < c.a) break; q = clamp((t - c.a) / (c.b - c.a), 0, 1); k = c.to ? q : 1 - q; } return k; }

// ================================================================= the mesh
const TINT = [1, 0, 1], DARK = [0.13, 0.14, 0.18], METAL = [0.62, 0.65, 0.7], RUBBER = [0.09, 0.09, 0.1], GLOVE = [0.2, 0.22, 0.28];
export function gearMesh() {
  const V = [], put = (p, n, c, k) => V.push(...p, ...n, ...c, k), tube = (a, b, r0, r1, c, k, N = 8) => { const y = norm(sub(b, a)), x = norm(cross(Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], y)), z = cross(x, y), at = (p, i, r) => { const w = i / N * 2 * Math.PI, n = add(x.map(v => v * Math.cos(w)), z, Math.sin(w)); return [add(p, n, r), n]; }; for (let i = 0; i < N; i++) { const q = [at(a, i, r0), at(a, i + 1, r0), at(b, i + 1, r1), at(b, i, r1)]; for (const j of [0, 1, 2, 0, 2, 3]) put(q[j][0], q[j][1], c, k); for (const [p, r, s] of [[a, r0, -1], [b, r1, 1]]) { put(p, y.map(v => v * s), c, k); put(at(p, i, r)[0], y.map(v => v * s), c, k); put(at(p, i + 1, r)[0], y.map(v => v * s), c, k); } } },
    box = (c, h, col, k) => { for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const n = [0, 0, 0]; n[a] = s; const u = (a + 1) % 3, v = (a + 2) % 3, q = (i, j) => { const p = [...c]; p[a] += s * h[a]; p[u] += i * h[u]; p[v] += j * h[v]; return p; }; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) put(q(i, j), n, col, k); } };
  const E = (f, y, x = 0) => [x, y - BAR[1], -(f - BAR[0])], head = E(0.44, 0.97), headLow = E(0.485, 0.85), bb = E(0, 0.33), seatT = E(-0.17, 0.72), seat = E(-0.22, 0.83);     // the engine's side view: forward, up; the origin is the clamp of the handlebar
  // 0 frame
  tube(headLow, head, 0.03, 0.028, TINT, 0); tube(headLow, bb, 0.032, 0.036, TINT, 0, 10); tube(head, seatT, 0.026, 0.02, TINT, 0); tube(bb, seatT, 0.026, 0.022, TINT, 0); tube(seatT, seat, 0.015, 0.015, METAL, 0, 6); box(add(seat, [0, 0.025, 0.03]), [0.06, 0.018, 0.12], DARK, 0); box(add(seat, [0, 0.022, -0.1]), [0.025, 0.014, 0.06], DARK, 0); tube(add(bb, [-0.05, 0, 0]), add(bb, [0.05, 0, 0]), 0.032, 0.032, METAL, 0);
  // 1 the handlebar: rises a little to the grips; levers, stem, cables
  for (const s of [-1, 1]) { tube([0, 0, 0], [s * 0.11, 0.004, 0], 0.0159, 0.0159, DARK, 1); tube([s * 0.11, 0.004, 0], [s * 0.2, 0.024, 0.008], 0.0159, 0.012, DARK, 1); tube([s * 0.2, 0.024, 0.008], [s * 0.38, 0.03, 0.045], 0.0115, 0.0115, DARK, 1); tube([s * 0.25, 0.0262, 0.0185], [s * 0.38, 0.03, 0.045], 0.017, 0.017, RUBBER, 1, 10); tube([s * 0.245, 0.026, 0.017], [s * 0.251, 0.0262, 0.0185], 0.022, 0.022, TINT, 1); box([s * 0.215, 0.012, -0.012], [0.014, 0.012, 0.02], METAL, 1); tube([s * 0.215, 0.006, -0.03], [s * 0.3, 0.0, -0.03], 0.005, 0.005, METAL, 1, 5); tube([s * 0.21, 0.01, -0.02], [s * 0.05, -0.07, -0.07], 0.0035, 0.0035, RUBBER, 1, 5); tube([s * 0.05, -0.07, -0.07], [s * 0.02, -0.2, -0.05], 0.0035, 0.0035, RUBBER, 1, 5); }
  tube([0, -0.012, 0.0], [0, -0.03, 0.035], 0.022, 0.024, METAL, 1); tube([0, -0.09, -0.01], [0, 0.0, 0.03], 0.024, 0.024, METAL, 1);
  // 2 the fork's upper legs and crown (turn with the wheel), 3 the lower legs (go with the wheel; origin: its hub)
  { const ax = norm(sub(E(0.62, 0.5), headLow)), crown = add(headLow, ax, 0.04); box(crown, [0.085, 0.018, 0.028], DARK, 2); for (const s of [-1, 1]) { tube(add(crown, [s * 0.068, 0, 0]), add(add(crown, [s * 0.068, 0, 0]), ax, 0.36), 0.0175, 0.0175, METAL, 2); tube([s * 0.068, 0, 0.012], add([s * 0.068, 0, 0.012], ax, -0.3), 0.024, 0.026, TINT, 3); } tube([-0.068, 0.27, 0.13], [0.068, 0.27, 0.13], 0.014, 0.014, TINT, 3); tube([-0.075, 0, 0], [0.075, 0, 0], 0.012, 0.012, METAL, 3); }
  // 4 the swing arm: from the hub (origin) to the bottom bracket, 1 m long, stretched to fit
  for (const s of [-1, 1]) { tube([s * 0.06, 0, 0], [s * 0.05, 0, -0.93], 0.012, 0.014, TINT, 4, 6); tube([s * 0.06, 0, 0], [s * 0.05, 0.3, -0.72], 0.009, 0.009, TINT, 4, 6); }
  // 5, 6 spokes and hubs, turning
  for (const w of [5, 6]) { tube([-0.045, 0, 0], [0.045, 0, 0], 0.022, 0.022, METAL, w, 8); for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * Math.PI, s = i % 2 ? 1 : -1; tube([s * 0.035, 0.02 * Math.cos(a + 0.4), 0.02 * Math.sin(a + 0.4)], [0, R * 0.95 * Math.cos(a), R * 0.95 * Math.sin(a)], 0.0022, 0.0022, METAL, w, 3); } tube([0.036, 0, 0], [0.04, 0, 0], 0.09, 0.09, METAL, w, 16); { const N = 32; for (let i = 0; i < N; i++) { const p = (j, r, x) => { const a = j / N * 2 * Math.PI; return [x, r * Math.cos(a), r * Math.sin(a)]; }; const n = p(i + 0.5, -1, 0), q = [p(i, R - 0.03, -0.014), p(i + 1, R - 0.03, -0.014), p(i + 1, R - 0.03, 0.014), p(i, R - 0.03, 0.014)]; for (const j of [0, 1, 2, 0, 2, 3]) put(q[j], n, i % 8 ? DARK : TINT, w); } } }
  // 7 cranks, level: she coasts; the feet are on the pedals
  tube([0.07, 0, 0], [0.08, 0, -0.17], 0.012, 0.01, METAL, 7, 6); tube([-0.07, 0, 0], [-0.08, 0, 0.17], 0.012, 0.01, METAL, 7, 6); box([0.14, 0, -0.17], [0.05, 0.01, 0.045], DARK, 7); box([-0.14, 0, 0.17], [0.05, 0.01, 0.045], DARK, 7); tube([0.055, 0, 0], [0.06, 0, 0], 0.075, 0.075, METAL, 7, 20);
  // 8, 9 gloves round a bar that lies along z, as WebXR holds a rod: the thumb at -z, the back of the right hand at +x (of the left at -x), the forearm at +y
  for (const [k, s] of [[8, -1], [9, 1]]) { box([s * 0.031, 0.006, 0], [0.013, 0.034, 0.043], GLOVE, k); for (let i = 0; i < 4; i++) { const z = -0.033 + i * 0.022; box([s * 0.01, -0.034, z], [0.025, 0.011, 0.0095], GLOVE, k); box([-s * 0.025, -0.016, z], [0.0105, 0.02, 0.0095], i === 1 ? TINT : GLOVE, k); } tube([s * 0.02, 0.014, -0.04], [-s * 0.014, -0.006, -0.064], 0.012, 0.01, GLOVE, k, 6); tube([s * 0.03, 0.038, 0], [s * 0.034, 0.125, 0.012], 0.034, 0.042, TINT, k, 10); }
  // 10, 11 the two long strips: a ski that is a wheel that is a ski (u along, w round the edge; the shader bends them)
  const U = 60, N = 8; for (const k of [10, 11]) for (let i = 0; i < U; i++) for (let j = 0; j < N; j++) { const p = (a, b) => [[a / U, b / N * 2 * Math.PI, i], [0, 0, 0]]; const q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]; for (const x of [0, 1, 2, 0, 2, 3]) put(q[x][0], q[x][1], [0, 0, 0], k); }
  return new Float32Array(V);
}
export const GEAR = [`#version 300 es
precision highp float; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in float aK;
uniform mat4 uVP; uniform mat4 uM[12]; uniform vec4 uL; uniform vec3 uTint; uniform vec4 uRoll; flat out vec3 vC;
void main(){ int k = int(aK + 0.5); mat4 M = uM[k]; vec3 p = aP, n = aN, c = aC;
  if(k >= 10){ float q = uRoll.x, L = mix(1.9, ${(2 * Math.PI * R).toFixed(4)}, q), cv = max(q*q*(3. - 2.*q)/${R}, 1e-3), th = (aP.x - 0.5)*L*cv, w = aP.y, tip = smoothstep(0.84, 1., aP.x)*(1. - smoothstep(0., 0.5, q)); vec3 up = vec3(0., cos(th), sin(th)); float wx = mix(0.046*(1. - 0.75*tip), ${TYRE}, q), wy = mix(0.011, ${TYRE}, q);
    float tread = step(0.5, fract((aP.z + 0.5)*0.5)); p = vec3(0., (1. - cos(th))/cv + 0.17*tip*tip, -sin(th)/cv) + vec3(1., 0., 0.)*cos(w)*wx + up*sin(w)*wy*(1. + 0.16*q*tread*step(sin(w), -0.2)); n = normalize(vec3(cos(w)*wy, 0., 0.) + up*sin(w)*wx);
    c = mix(sin(w) > -0.1 ? uTint : vec3(0.12, 0.13, 0.16), (sin(w) < -0.2 && tread > 0.5) ? vec3(0.17, 0.165, 0.16) : vec3(0.07, 0.07, 0.08), smoothstep(0.35, 0.8, q)); }
  if(c.r > 0.99 && c.g < 0.01 && c.b > 0.99) c = uTint; n = normalize(mat3(M)*n); vC = c*(uL.w + (1. - uL.w)*max(dot(n, uL.xyz), 0.)); gl_Position = uVP*(M*vec4(p, 1.)); }`, `#version 300 es
precision mediump float; flat in vec3 vC; out vec4 o; void main(){ o = vec4(vC, 1.); }`];

// ================================================================= where the parts are, in metres from the seat's base, on the world's axes
const M4 = (B, p, s = 1) => [B[0] * s, B[1] * s, B[2] * s, 0, B[3] * s, B[4] * s, B[5] * s, 0, B[6] * s, B[7] * s, B[8] * s, 0, ...p, 1], blend = (A, B, k) => { const m = A.map((x, i) => x + (B[i] - x) * k), z = norm(m.slice(6)), x = norm(cross(m.slice(3, 6), z)); return [...x, ...cross(z, x), ...z]; };
// P: ride.at(); hands: [{side, p, B}] on the world's axes; level: the bar does not lean or steer with the bicycle (the calm preset)
export function gear(P, hands, level) {
  const k = P.gear, lift = P.lift, foot = [0, -lift, 0], seat = P.seat, K = P.skis, out = { m: new Float32Array(16 * 12), on: k, grips: [], held: [] }, put = (i, B, p, s) => out.m.set(M4(B, p, s), 16 * i), S = v => turn(seat, v), grow = ss(0.42, 0.95, k), pop = grow * (1 + 0.12 * Math.sin(Math.PI * clamp((k - 0.6) / 0.4, 0, 1)) * (k < 1 ? 1 : 0)), dip = 0.075 * P.hit * (k >= 1 ? 1 : 0);
  // the bar stays before her: it belongs to the seat; the frame hangs from it and follows the way, as far as its springs allow
  const wayYaw = P.way, dy = clamp(wrap(wayYaw - P.yaw), -0.3, 0.3), fp = P.pitch + clamp(P.skiPitch - P.pitch, -0.21, 0.21), F = basis(P.yaw + dy, fp, P.roll), clampP = add(S([0, BAR[1] - LIFT, -BAR[0]]), [0, -dip, 0]), steer = level ? 0.3 * P.steer : P.steer, up = F.slice(3, 6), axis = norm(add(up, F.slice(6, 9), 0.42)), G = mul(about(axis, steer), F), H = mul(about(seat.slice(3, 6), steer), seat);
  const at = (B, f, y) => add(clampP, turn(B, [0, y - BAR[1], -(f - BAR[0])])), groundAt = p => foot[1] - P.up + (p[0] * Math.sin(wayYaw) + p[2] * Math.cos(wayYaw)) * Math.tan(P.slope), hub = (B, f) => { const c = at(B, f, 0.36), want = groundAt(c) + WHEEL / Math.max(0.7, Math.cos(P.slope)) - c[1], z = P.up > 0.05 ? -0.07 : clamp(want, -0.07, 0.17); out.miss = Math.max(out.miss || 0, P.up > 0.05 ? 0 : Math.abs(want - z)); return add(c, up, z); };
  const front = hub(G, 0.66), rear = hub(F, -0.56), bb = at(F, 0, 0.33), spin = -P.s / WHEEL, tiny = Math.max(pop, 1e-3), from = clampP;
  put(0, F, from, tiny); put(1, H, clampP, tiny); put(2, G, from, tiny); put(3, G, add(from, sub(front, from), grow), tiny); { const d = sub(rear, bb), l = Math.hypot(...d), z = norm(d), x = F.slice(0, 3), y = norm(cross(z, x)); put(4, [...x, ...y, ...z.map(v => v * l / 0.93)], add(from, sub(rear, from), grow), tiny); }
  const rolled = ss(0.55, 0.9, k); put(5, mul(G, about([1, 0, 0], spin)), front, Math.max(rolled, 1e-3)); put(6, mul(F, about([1, 0, 0], spin)), rear, Math.max(rolled, 1e-3)); put(7, F, add(from, sub(bb, from), grow), tiny);
  // the strips: the right ski becomes the front wheel, the left one the rear wheel
  const go = ss(0.05, 0.8, k), sk = x => add(foot, turn(K, [x, 0.035, -0.12])), rim = (B, c) => add(c, B.slice(3, 6), -R); put(10, blend(K, mul(G, about([1, 0, 0], k >= 1 ? spin : 0)), go), k >= 1 ? add(front, mul(G, about([1, 0, 0], spin)).slice(3, 6), -R) : add(sk(0.17), sub(rim(G, front), sk(0.17)), go)); put(11, blend(K, mul(F, about([1, 0, 0], k >= 1 ? spin : 0)), go), k >= 1 ? add(rear, mul(F, about([1, 0, 0], spin)).slice(3, 6), -R) : add(sk(-0.17), sub(rim(F, rear), sk(-0.17)), go)); out.roll = ss(0, 0.75, k);
  // gloves: on the grips when the hands are near them, else where the hands are
  for (const s of [-1, 1]) { const g = add(clampP, turn(H, [s * 0.315, 0.028, 0.032])), h = hands.find(h => h.side === s), i = s < 0 ? 8 : 9, near = h && k > 0.9 && Math.hypot(...sub(h.p, g)) < 0.17, x = norm(turn(H, [s * 0.99, 0.02, 0.18])); out.grips.push(g); if (near) { const z = x, y0 = turn(H, [0, 0.3, 0.95]), X = norm(cross(y0, z)); put(i, [...X, ...cross(z, X), ...z], g); } else if (h) put(i, h.B, h.p); else put(i, H, [0, -50, 0], 1e-3); out.held.push(!!near); }
  out.front = front; out.rear = rear; return out;
}
