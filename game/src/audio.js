// Original synthesized sound: a filtered wind pad with sparse plucked notes, plus one voice per event.
// Nothing is loaded; everything is WebAudio oscillators and noise buffers, built on the first gesture.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.ambient = null;
    this.pluckTimer = 4;
    this.ready = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = new C();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.8;
    master.connect(ctx.destination);
    this.master = master;
    this.noise = this.makeNoise(2.5);
    this.startAmbient();
    this.ready = true;
  }

  makeNoise(seconds) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.94 + white * 0.06; // pinkish
      d[i] = last * 3.2;
    }
    return buf;
  }

  startAmbient() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 60;
    const g = ctx.createGain();
    g.gain.value = 0.09;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.045;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(hp).connect(lp).connect(g).connect(this.master);
    src.start();
    lfo.start();
    this.ambient = { src, g, lp };
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }

  tone(freq, dur, type = 'sine', gain = 0.18, when = 0, slide = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  burst(dur, freq, q, gain, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.02);
  }

  flip() {
    if (!this.ctx) return;
    // deep "thoom" ...
    this.tone(96, 1.0, 'sine', 0.34, 0, 38);
    this.tone(52, 1.3, 'triangle', 0.22, 0.03, 26);
    this.burst(0.7, 170, 0.8, 0.16, 0);
    // ... and a reversed shimmer falling into place
    for (let i = 0; i < 5; i++) this.tone(520 + i * 240, 0.55, 'sine', 0.03, 0.35 - i * 0.06, 900 + i * 300);
  }

  breakBlock() {
    this.burst(0.16, 620 + Math.random() * 500, 1.6, 0.24);
    this.tone(120 + Math.random() * 40, 0.12, 'triangle', 0.1, 0, 70);
  }

  place() {
    this.burst(0.09, 340, 1.2, 0.16);
    this.tone(210, 0.1, 'sine', 0.12, 0, 150);
  }

  shard() {
    [660, 880, 1320].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.12, i * 0.09));
  }

  beacon() {
    [261.6, 329.6, 392, 523.2, 659.2].forEach((f, i) => {
      this.tone(f, 1.4, 'triangle', 0.13, i * 0.13);
      this.tone(f * 2, 1.0, 'sine', 0.05, i * 0.13 + 0.02);
    });
    this.burst(1.6, 900, 0.6, 0.05, 0);
  }

  voidFall() {
    this.tone(180, 1.8, 'sawtooth', 0.16, 0, 32);
    this.tone(90, 2.0, 'sine', 0.14, 0.05, 20);
  }

  win() {
    [392, 493.9, 587.3, 784, 987.8].forEach((f, i) => this.tone(f, 1.6, 'triangle', 0.14, i * 0.16));
    this.burst(0.6, 2200, 0.7, 0.05, 0.2);
  }

  lose() {
    this.tone(146.8, 3.0, 'sawtooth', 0.1, 0, 73.4);
    this.tone(110, 3.4, 'sine', 0.12, 0.1, 55);
  }

  /** Sparse plucked notes over the wind. Called every frame with dt. */
  update(dt) {
    if (!this.ctx || this.muted) return;
    this.pluckTimer -= dt;
    if (this.pluckTimer <= 0) {
      this.pluckTimer = 6 + Math.random() * 12;
      const scale = [261.6, 293.7, 349.2, 392, 440, 523.2, 587.3];
      const f = scale[Math.floor(Math.random() * scale.length)];
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1800, this.ctx.currentTime);
      lp.frequency.exponentialRampToValueAtTime(400, this.ctx.currentTime + 1.6);
      o.type = 'triangle';
      o.frequency.value = f;
      const t = this.ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      o.connect(lp).connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 2);
    }
  }
}
