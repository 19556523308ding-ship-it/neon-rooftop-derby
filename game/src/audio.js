// Tiny synthesized sound: whistle, kick, post, crowd swell, UI blips.
// No audio files, no network — everything is WebAudio oscillators + noise.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() { this.muted = !this.muted; return this.muted; }

  tone(freq, dur, { type = 'sine', gain = 0.18, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { gain = 0.2, freq = 900, q = 0.7, delay = 0, swell = false } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const n = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q;
    const g = this.ctx.createGain();
    if (swell) {
      g.gain.setValueAtTime(0.0008, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    } else {
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    }
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  kick(power = 0.5) { this.tone(120 + power * 60, 0.12, { type: 'sine', gain: 0.25, slideTo: 48 }); this.noise(0.05, { gain: 0.08, freq: 500 }); }
  pass() { this.kick(0.25); }
  tackle() { this.noise(0.14, { gain: 0.16, freq: 380 }); this.tone(90, 0.14, { gain: 0.14, slideTo: 45 }); }
  post() { this.tone(1240, 0.5, { type: 'triangle', gain: 0.16 }); this.tone(1860, 0.34, { type: 'sine', gain: 0.07 }); }
  save() { this.noise(0.16, { gain: 0.2, freq: 700 }); this.tone(180, 0.16, { gain: 0.12, slideTo: 80 }); }
  whistle(times = 1) {
    for (let i = 0; i < times; i++) {
      this.tone(2350, times > 1 ? 0.16 : 0.34, { type: 'square', gain: 0.045, delay: i * 0.24 });
      this.noise(times > 1 ? 0.16 : 0.34, { gain: 0.05, freq: 2600, q: 2, delay: i * 0.24 });
    }
  }
  goal(forUs = true) {
    this.whistle(1);
    this.noise(2.4, { gain: forUs ? 0.34 : 0.2, freq: 1000, swell: true });
    const notes = forUs ? [523, 659, 784, 1046] : [392, 330, 262];
    notes.forEach((f, i) => this.tone(f, 0.42, { type: 'triangle', gain: 0.14, delay: 0.08 + i * 0.13 }));
  }
  ui() { this.tone(660, 0.07, { type: 'triangle', gain: 0.08 }); }
  fullTime() { this.whistle(3); this.noise(1.8, { gain: 0.22, freq: 950, swell: true, delay: 0.5 }); }
}
