// The ride of a score: where the seat is and how it is turned at a moment.  Everything comes from the engine's own functions (core.js); nothing here draws.
import * as C from './core.js';
import { changes, gearAt, PEDALS } from './bike.js';
const { T } = C, HZ = 120, wrap = d => d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
export class Ride {
  constructor(score, from, to) { const r = C.applyScore(score); if (!r.ok) throw new Error('партитура: ' + r.errors.slice(0, 3).map(e => e.path + ' ' + e.message).join('; ')); this.score = typeof score === 'string' ? score : JSON.stringify(score); this.a = C.tOf(from); this.b = C.tOf(to); this.flights = C.AIRTIME(); this.landings = T.LANDINGS.map(l => [...l]); this.changes = changes(T, this.flights); this.first = C.seasonState(0).from; this.table(); }
  bar(b) { return C.tOf(b); }
  use() { C.applyScore(this.score); }                        // the engine's tables hold one score at a time
  // the engine's camera without what is composition or shake: yaw, pitch along the slope and in the air, roll into the turn
  table() {
    const a = this.a - 3, n = this.n = Math.ceil((this.b - this.a + 6) * HZ); this.t0 = a; this.raw = { yaw: new Float64Array(n), pitch: new Float64Array(n), roll: new Float64Array(n) }; const K = T.K; let last = null;
    for (let i = 0; i < n; i++) { const t = a + i / HZ, F = C.frameParams(t), y = Math.atan2(F.fwd[0], F.fwd[2]); last = last === null ? y : last + wrap(y - last); const sh = m => Math.sin(t * 7.1 + m) * 0.6 + Math.sin(t * 11.3 + m * 3) * 0.4, A = (1 - K.shake.air_less * F.airK) * (K.shake.base_rad + K.shake.speed_rad * C.clamp(F.vs / 28, 0, 1)); this.raw.yaw[i] = last - K.sway.amount_rad * (1 - C.sstep(K.sway.a, K.sway.b, t)) * Math.sin(t * K.sway.speed + K.sway.phase); this.raw.pitch[i] = Math.asin(C.clamp(F.fwd[1], -1, 1)) - A * sh(1) - T.pitchBias(t); this.raw.roll[i] = F.roll - A * sh(2) * 0.7; }
  }
  feel(S) {                                                  // the seat's own angles under these settings
    const soft = (x, s) => { if (!s) return x; const r = Math.round(3 * s * HZ), w = []; let sum = 0; for (let k = -r; k <= r; k++) { const g = Math.exp(-0.5 * (k / HZ / s) ** 2); w.push(g); sum += g; } return x.map((_, i) => { let v = 0; for (let k = -r; k <= r; k++) v += w[k + r] * x[C.clamp(i + k, 0, this.n - 1)]; return v / sum; }); };
    const y0 = this.raw.yaw[Math.round(3 * HZ)], yaw = soft(this.raw.yaw, S.yawSmooth).map(v => y0 + (v - y0) * S.yaw), pitch = soft(this.raw.pitch, S.pitchSmooth).map(v => v * S.pitch), roll = this.raw.roll.map(v => v * S.bank); this.seat = { yaw, pitch, roll }; let top = 0; for (let i = 1; i < this.n; i++) top = Math.max(top, Math.abs(yaw[i] - yaw[i - 1]) * HZ); this.seat.fastest = top * 180 / Math.PI; return this.seat;
  }
  look(x, t) { const f = C.clamp((t - this.t0) * HZ, 0, this.n - 1.001), i = Math.floor(f); return x[i] + (x[i + 1] - x[i]) * (f - i); }
  // t: seconds of the track; lateral: metres to the rider's right of the engine's line
  at(t, lateral = 0) {
    const s = C.at(T.TZ, t), tx = C.at(T.TX, t), d = tx - lateral, F = C.frameParams(t), ground = C.floorH(d, s), y = C.at(T.TY, t) + (ground - C.floorH(tx, s)), [x, z] = C.chartToWorld(d, s), Q = this.seat, yaw = this.look(Q.yaw, t), pitch = this.look(Q.pitch, t), roll = this.look(Q.roll, t), SE = F.se;      // the engine counts d to the rider's left
    const k = gearAt(this.changes, t, this.first), lift = PEDALS * C.sstep(0.1, 1, k), way = this.look(this.raw.yaw, t), curve = C.clamp((C.routeTh(s + 4) - C.routeTh(s - 4)) / 8, -0.1, 0.1); let hit = 0; for (const [tl, q] of this.landings) if (t >= tl && t < tl + 1) { const x = (t - tl) / 0.11; hit = Math.max(hit, q * x * Math.exp(1 - x)); }
    const g = C.at(T.TY, t + 0.06) - C.at(T.TY, t - 0.06), ds = C.at(T.TZ, t + 0.06) - C.at(T.TZ, t - 0.06), slope = Math.atan2(C.floorH(d, s + 1) - C.floorH(d, s - 1), 2);
    const skiPitch = y - ground > 0.1 ? Math.atan2(g, ds) * 0.6 + 0.1 : slope;
    // the seat stands on the pedals in summer, a pedal's height over the ground
    return { t, s, d, p: [x, y + lift, z], lift, gear: k, way, steer: C.clamp(curve * 9, -0.32, 0.32), hit, skiPitch, ground, slope, slopeFar: Math.atan2(C.floorH(0, s + 60) - C.floorH(0, s), 60), up: y - ground, yaw, pitch, roll, seat: basis(yaw, pitch, roll), skis: basis(way, skiPitch, 0), turn: (this.look(Q.yaw, t + 0.05) - this.look(Q.yaw, t - 0.05)) * 10, v: F.v, shown: F.vs * 3.6, expo: F.expo, wind: F.wind, spray: F.spray, sprayRight: F.spraySide, air: this.hush(t), season: { from: SE.from, to: SE.to, w: SE.w, on: SE.kind > 0 ? 1 : 0, kind: SE.kind, wc: SE.wc, u: this.along(t), from0: this.began(t) }, bands: this.bands(t), fan: F.fan, side: C.routeTh(s), F };
  }
  along(t) { for (const e of T.SEASON_EV) if (t >= e.a && t <= e.b) return (t - e.a) / (e.b - e.a); return 0; }      // how far a season change is
  began(t) { for (const e of T.SEASON_EV) if (t >= e.a && t <= e.b) { const s = C.at(T.TZ, e.a); return C.chartToWorld(C.at(T.TX, e.a), s); } return null; }      // and where it began
  mist(t) { const I = T.ITEM['overlay.end-mist']; if (!I) return 0; const u = I.params.strength * C.sstep(C.tOf(I.at), C.tOf(I.until), t); return Math.max(0, 1.25 * u - 0.12 * (1 - u)); }      // the engine's light haze before the end, on the average of its noise
  black(t) { const I = T.ITEM['moose.black']; if (!I) return 0; const p = I.params, a = C.tOf(I.at) - p.closed_before_s; return Math.min(1, Math.max(0, (t - a + p.ramp_s) / p.ramp_s)); }      // the engine's ending: the moose licks, and it is dark
  bands(t) { for (const e of T.SEASON_EV) if (e.kind === 2 && t >= e.a && t <= e.b) { const s = C.at(T.TZ, e.slots[e.slots.length - 1]); return s < T.W.cz[3] ? s : 0; } return 0; }      // stripes in the couloir run along the way
  secondsTo(s, t) { let a = t, b = this.b; if (C.at(T.TZ, a) >= s) return 0; while (b - a > 0.05) { const m = (a + b) / 2; if (C.at(T.TZ, m) < s) a = m; else b = m; } return a - t; }
  hush(t) { let k = 0; for (const [a, b] of this.flights) if (b - a > 1) k = Math.max(k, C.sstep(a, a + 0.25, t) * (1 - C.sstep(b - 0.04, b, t))); return k; }
}
// columns: right, up, back (as WebXR has it)
export function basis(yaw, pitch, roll) { const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], r = [-Math.cos(yaw), 0, Math.sin(yaw)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], c = Math.cos(roll), s = Math.sin(roll); const R = r.map((x, i) => x * c - u[i] * s), U = u.map((x, i) => x * c + r[i] * s); return [...R, ...U, -f[0], -f[1], -f[2]]; }
export const turn = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
export const about = () => T;
