// W384, the two ends of the piece (bars 0-15 and 72-84): what the headset adds to the original there.  Called by one line from main.js.
// In the yard the child turns round to look at her (13.85-15.75 s in the original).  The original turns him to where its camera was; here he looks at her real head, wherever it is.
const ss = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export const US = [13.85, 14.45, 15.25, 15.75];      // the original's own window of that look (gorka/js/yard.js, YardRide: `us`)
const HEAD = [.006, .83, -.045];                     // the point his head turns about, in his own measure (BODY's pose() in world.js)
// P: the moment from Ride.at; head: her head, from the seat (as in scene()).  Returns the pose to draw him with.
export function look(P, head, base) {
  const t = P.t, w = ss(US[0], US[1], t) * (1 - ss(US[2], US[3], t)); if (w <= 0) return P.pose;
  const m = P.child, s = Math.hypot(m[0], m[1], m[2]) || 1, c = [0, 1, 2].map(k => m[9 + k] + (m[k] * HEAD[0] + m[3 + k] * HEAD[1] + m[6 + k] * HEAD[2])), d = [0, 1, 2].map(k => head[k] + base[k] - c[k]), l = [0, 1, 2].map(j => (m[j * 3] * d[0] + m[j * 3 + 1] * d[1] + m[j * 3 + 2] * d[2]) / (s * s));
  // the whole turn he needs, taken on the shoulder the original turns over (near its own turn q1 + q2); the head takes what a neck can, the torso the rest
  const q = P.pose.slice(), yaw = Math.atan2(-l[0], -l[2]), pitch = Math.atan2(l[1], Math.hypot(l[0], l[2])), wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), cl = (x, a) => Math.max(-a, Math.min(a, x));
  const T = q[1] + q[2] + wrap(yaw - q[1] - q[2]), nk = cl(T - q[1], 2.3), body = q[1] + cl(T - q[1] - nk, 1.0);
  q[1] += (body - q[1]) * w; q[2] += (nk - q[2]) * w; q[3] = q[3] + (Math.max(-.5, Math.min(.6, pitch)) - q[3]) * w; return q;
}
// The child is not there before he comes (4.45 s) and after he has gone in (177.15 s): the original hides him and his sled (`gone`, gorka/js/show.js).  Here both are put far under the snow.
export const GONE = [4.45, 177.15];
export function away(P) { if (P.t >= GONE[0] && P.t <= GONE[1]) return P; const down = m => { const q = m.slice(); q[10] -= 1000; return q; }; P.child = down(P.child); P.childSled = down(P.childSled); return P; }
