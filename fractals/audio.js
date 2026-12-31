// A low drone made here, nothing recorded: two detuned saws and a fifth through a slowly breathing low-pass.  Started by her click (Enter).
export class Drone {
  start() {
    if (this.c) { this.c.resume?.(); this.g.gain.setTargetAtTime(0.05, this.c.currentTime, 1.5); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(), g = this.g = c.createGain(), f = c.createBiquadFilter();
    g.gain.value = 0; g.connect(c.destination); f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 3; f.connect(g);
    for (const [hz, a] of [[55, .5], [55.35, .5], [82.5, .22], [110.2, .1]]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; o.frequency.value = hz; og.gain.value = a; o.connect(og).connect(f); o.start(); }
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.06; lg.gain.value = 170; lfo.connect(lg).connect(f.frequency); lfo.start();
    g.gain.setTargetAtTime(0.05, c.currentTime, 2);
  }
  click() { const c = this.c; if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = 1800; g.gain.setValueAtTime(0.12, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.05); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.06); }
  stop() { if (this.c) this.g.gain.setTargetAtTime(0, this.c.currentTime, 0.3); }
}
