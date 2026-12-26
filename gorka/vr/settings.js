// The one place for how the ride feels.  A preset is a full set of these numbers; what she changes in the headset is kept on the device.
// the start interface speaks English unless ?lang=ru was given once on this device; the pieces themselves keep their own words
export const LANG = (() => { let q = null; try { q = new URLSearchParams(location.search).get('lang'); if (q) localStorage.setItem('xr/lang', q); q = q || localStorage.getItem('xr/lang'); } catch { /* a private window */ } return q === 'ru' ? 'ru' : 'en'; })();
export const L = (en, ru) => LANG === 'ru' ? ru : en;
// Never here, in any preset: shake, blur, a changing field of view, or anything that turns the view against her own head (the head is always tracked 1:1).
export const PRESETS = {
  extreme: { title: L('Extreme', 'Экстрим'), about: L('fall with the sled', 'падать вместе с санками'), yawSmooth: 0.05, pitch: 1, pitchSmooth: 0.12, bank: 1.5, rollSmooth: 0.12, vignette: 0, deck: 0.24, ownSled: true, hush: 1, wind: 1, thump: 1 },
  full: { title: L('Full', 'Полный'), about: L('the sled leads, the floor tilts halfway', 'санки ведут, пол наклоняется вполовину'),
    yawSmooth: 0.12,   // s, softens the turns of the seat; the sled itself keeps its own way
    pitch: 0.55,       // share of the sled's tilt that tips the floor: 1 lies along the fall (40 degrees and more), 0 stays level and the slope falls away under it
    pitchSmooth: 0.3,  // s
    bank: 0.6, rollSmooth: 0.25,      // leaning into the turns
    vignette: 0,       // 0..1, dark edge while the seat turns quickly
    deck: 0.24,        // m: her floor above the snow, the boards of the sled
    ownSled: true,     // the sled under her.  Legs are not drawn: hers are somewhere else
    hush: 0.7,         // how far the music steps back in the flight
    wind: 0.8, thump: 0.7 },
  calm: { title: L('Calm', 'Спокойный'), about: L('for guests', 'для гостей'), yawSmooth: 1.1, pitch: 0, pitchSmooth: 0.5, bank: 0, rollSmooth: 0.5, vignette: 0.8, deck: 0.24, ownSled: true, hush: 0.4, wind: 0.5, thump: 0.3 },
};
export const RIDE = { from: 0.16, to: 186.0, legs: [[0.16, 186.0]], starts: [[L('The yard: bar 0', 'Двор: такт 0'), 0.16], [L('Out of the yard: bar 8', 'Со двора: такт 8'), 17.4], [L('From bar 15', 'С такта 15'), 33.1], [L('The edge: bar 22', 'С края: такт 22'), 46.6], [L('The wood: bar 24', 'Лес: такт 24'), 53.3], [L('The tunnel: bar 31', 'Туннель: такт 31'), 69.2], [L('The hush: bar 38', 'Тишина: такт 38'), 82.4], [L('Stay in the hush', 'Остаться в тишине'), 82.45, 1], [L('Upside down: bar 40', 'Переворот: такт 40'), 87.6], [L('Midnight: bar 57', 'Полночь: такт 57'), 124.6], [L('Fireworks: bar 64', 'Салют: такт 64'), 139.6], [L('The brink: bar 72', 'Край: такт 72'), 157.3], [L('The flight: bar 76', 'Полёт: такт 76'), 165.4], [L('Home: bar 78', 'Домой: такт 78'), 169.9]],
  linger: [84.7, 2.4] };      // staying in the hush: from this second on the ride runs out within so many seconds more, and she stands under the houses until she pinches
export const LIMITS = { bank: [0, 3, 0.2], pitch: [0, 1.2, 0.1], vignette: [0, 1, 0.4] };       // least, most, step of the buttons
const KEY = 'gorka-xr/1'; export function load() { let o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* a fresh device */ } const preset = PRESETS[o.preset] ? o.preset : 'extreme',      /* the owner's word, 25.12.2026: Extreme is what a fresh device gets */ S = { preset, own: {}, ...PRESETS[preset] }; for (const k in LIMITS) if (Number.isFinite(o.own?.[preset]?.[k])) S[k] = o.own[preset][k]; S.all = o.own || {}; S.meter = o.meter !== false; S.scale = [1, 1.2, 1.4].includes(o.scale) ? o.scale : 1; S.picsBy = o.picsBy; S.pics = o.picsBy === 'her2' && (o.pics === 'sharp' || o.pics === 'plain') ? o.pics : 'sharp';      /* 25.12.2026 night: the Quest takes the whole-level way (stable10), so Sharp is the default again; her own choice by the button stays; no way at all falls to plain by itself */ try { const q = new URLSearchParams(location.search).get('pics'); if (q === 'sharp' || q === 'plain') S.pics = q; } catch { /* no address */ } return S; }      // ?pics=sharp|plain: for this visit only (tests)
export function choose(S, preset) { const all = S.all, meter = S.meter, scale = S.scale, pics = S.pics; Object.assign(S, PRESETS[preset], { preset }); S.all = all; S.meter = meter; S.scale = scale; S.pics = pics; for (const k in LIMITS) if (Number.isFinite(all[preset]?.[k])) S[k] = all[preset][k]; save(S); }
export function change(S, k, dir) { const [a, b, d] = LIMITS[k]; S[k] = +Math.max(a, Math.min(b, S[k] + d * dir)).toFixed(2); (S.all[S.preset] ||= {})[k] = S[k]; save(S); }
export function save(S) { try { localStorage.setItem(KEY, JSON.stringify({ preset: S.preset, own: S.all, meter: S.meter, scale: S.scale, pics: S.pics, picsBy: S.picsBy })); } catch { /* private window */ } }
