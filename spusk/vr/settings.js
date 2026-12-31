// The one place for how the ride feels.  A preset is a full set of these numbers; what she changes in the headset is kept on the device.
// the start interface speaks English unless ?lang=ru was given once on this device; the pieces themselves keep their own words
export const LANG = (() => { let q = null; try { q = new URLSearchParams(location.search).get('lang'); if (q) localStorage.setItem('xr/lang', q); q = q || localStorage.getItem('xr/lang'); } catch { /* a private window */ } return q === 'ru' ? 'ru' : 'en'; })();
export const L = (en, ru) => LANG === 'ru' ? ru : en;
// near: our own marker poles, tufts and young firs 1.5 to 2.6 m beside her line (near.js); not the engine's.
// Never here, in any preset: shake, blur, a changing field of view, or anything that turns the view against her own head (the head is always tracked 1:1).
export const PRESETS = {
  full: { title: L('Full', 'Полный'), about: L('as in the original', 'как в движке'), world: 'real', near: true,
    yaw: 1,          // share of the route's turn that turns the seat; 0: the seat keeps its direction and only the skis turn
    yawSmooth: 0,    // s, softens and spreads a turn
    pitch: 1,        // share of the slope that tips the seat: 1 lies along the slope as the engine's camera does; 0 stays level, so the ground falls away under the skis
    pitchSmooth: 0,  // s
    bank: 1,         // banking into turns, in the engine's own amount (it reaches about 10 degrees here); one number to find the taste
    vignette: 0,     // 0..1, dark edge while the seat turns quickly
    hush: 0.7,       // how far the music steps back in a long flight
    wind: 0.7, thump: 0.6 },
  extreme: { title: L('Extreme', 'Экстрим'), about: L('higher, longer jumps, a steeper slope', 'прыжок выше и дольше, склон круче'), world: 'extreme', near: true, yaw: 1, yawSmooth: 0, pitch: 0.4, pitchSmooth: 0, bank: 2.2, vignette: 0, hush: 1, wind: 1, thump: 1 },
  calm: { title: L('Calm', 'Спокойный'), about: L('for guests', 'для гостей'), world: 'real', near: false, yaw: 1, yawSmooth: 2, pitch: 0, pitchSmooth: 0, bank: 0, vignette: 0.8, hush: 0.4, wind: 0.5, thump: 0.3 },
};
export const RIDE = { from: { s: -4 }, to: '85.1', starts: [{ s: -4 }, '8.1', '18.1', '28.1', '34.1', '44.1', '54.1', '62.1', '72.1'], lateral: 0, lateralMax: 3.5, steer: false };      // lateral: metres to the right of the engine's line; steer: let the thumbstick change it (a trial, off)
export const LIMITS = { bank: [0, 4, 0.2], pitch: [0, 1.5, 0.1], vignette: [0, 1, 0.4] };       // least, most, step of the buttons
const KEY = 'spusk-xr/1'; export function load() { let o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* a fresh device */ } const preset = PRESETS[o.preset] ? o.preset : 'full', S = { preset, own: {}, ...PRESETS[preset] }; for (const k in LIMITS) if (Number.isFinite(o.own?.[preset]?.[k])) S[k] = o.own[preset][k]; S.all = o.own || {}; S.meter = o.meter !== false; S.scale = [1, 1.2, 1.4].includes(o.scale) ? o.scale : 1; return S; }
export function choose(S, preset) { const all = S.all, meter = S.meter, scale = S.scale; Object.assign(S, PRESETS[preset], { preset }); S.all = all; S.meter = meter; S.scale = scale; for (const k in LIMITS) if (Number.isFinite(all[preset]?.[k])) S[k] = all[preset][k]; save(S); }
export function change(S, k, dir) { const [a, b, d] = LIMITS[k]; S[k] = +Math.max(a, Math.min(b, S[k] + d * dir)).toFixed(2); (S.all[S.preset] ||= {})[k] = S[k]; save(S); }
export function save(S) { try { localStorage.setItem(KEY, JSON.stringify({ preset: S.preset, own: S.all, meter: S.meter, scale: S.scale })); } catch { /* private window */ } }
