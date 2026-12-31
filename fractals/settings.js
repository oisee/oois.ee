// What she chooses on the start page, kept on the device.  ?scene= ?quality= ?mode= in the address win over what is kept.
export const LANG = (() => { let q = null; try { q = new URLSearchParams(location.search).get('lang'); if (q) localStorage.setItem('xr/lang', q); q = q || localStorage.getItem('xr/lang'); } catch { /* a private window */ } return q === 'ru' ? 'ru' : 'en'; })();
export const L = (en, ru) => LANG === 'ru' ? ru : en;
// world size: multiplies the scene's own "human" units per metre (scenes.js).  The owner's choice after flying (25.12.2026): only Tiny
// (she is small, the fractal is huge), no choice on the page; an old saved size is ignored.  The others stay here, unused.
export const WORLDS = { giant: { title: 'Giant', about: 'the fractal is a model on your table', k: 10 }, human: { title: 'Human', about: 'your own size', k: 1 }, tiny: { title: 'Tiny', about: 'the fractal is a cathedral', k: 0.1 } };
// Extreme (the owner's default): the horizon banks and pitches with the shader's own camera.  Calm: level horizon, the path only turns you.
export const MODES = { extreme: { title: 'Extreme', about: 'the horizon banks and pitches with the ride' }, calm: { title: 'Calm', about: 'level horizon; the path only turns you' } };
export const CHOICES = {
  flight: ['rails', 'free'], scene: ['cartoon', 'generators', 'temple'], mode: ['extreme', 'calm'], quality: ['fast', 'balanced', 'sharp'], inset: ['on', 'off'], drone: ['on', 'off'],
};
const DEFAULTS = { flight: 'rails', scene: 'cartoon', mode: 'extreme', quality: 'balanced', inset: 'on', drone: 'on' }, KEY = 'shader-xr/1';
export function load(Q) {
  let o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* a fresh device */ }
  const S = {}; for (const k in CHOICES) { const q = Q?.get(k); S[k] = CHOICES[k].includes(q) ? q : CHOICES[k].includes(o[k]) ? o[k] : DEFAULTS[k]; } S.world = 'tiny'; return S;
}
export function save(S) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* a private window */ } }
