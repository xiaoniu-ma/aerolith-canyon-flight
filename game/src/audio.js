// Synthesised sound: engine hum, wind, ring chimes, impacts. No audio
// files — everything is WebAudio oscillators and filtered noise, created
// on the first user gesture so browsers allow it.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
  }

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);

    // Engine: two detuned saws through a low-pass, pitch follows speed.
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    const oscA = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 58;
    const oscB = this.ctx.createOscillator();
    oscB.type = 'square';
    oscB.frequency.value = 116;
    oscA.connect(filter); oscB.connect(filter);
    filter.connect(gain); gain.connect(this.master);
    oscA.start(); oscB.start();

    // Wind: looping noise, brighter and louder as speed builds.
    const noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.02;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(this.master);
    noise.start();

    this.engine = { oscA, oscB, filter, gain, windFilter, windGain };
  }

  setSpeed(speed, boosting) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const base = 44 + speed * 0.55;
    this.engine.oscA.frequency.setTargetAtTime(base, t, 0.12);
    this.engine.oscB.frequency.setTargetAtTime(base * 2.01, t, 0.12);
    this.engine.filter.frequency.setTargetAtTime(320 + speed * 7, t, 0.12);
    this.engine.windFilter.frequency.setTargetAtTime(520 + speed * 9, t, 0.15);
    this.engine.windGain.gain.setTargetAtTime(boosting ? 0.075 : 0.028, t, 0.15);
  }

  tone(freq, dur, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  ring(combo) {
    const base = 660 * Math.pow(1.059, Math.min(combo, 12));
    this.tone(base, 0.34, 'sine', 0.18);
    this.tone(base * 1.5, 0.42, 'sine', 0.12, null, 0.05);
  }

  perfect(combo) {
    const base = 784 * Math.pow(1.059, Math.min(combo, 12));
    [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(base * m, 0.4, 'triangle', 0.15, null, i * 0.055));
  }

  star() {
    this.tone(1320, 0.22, 'triangle', 0.13, 1980);
  }

  nearMiss() {
    this.tone(320, 0.28, 'sine', 0.10, 940);
  }

  hit() {
    this.tone(140, 0.4, 'sawtooth', 0.22, 46);
    this.tone(72, 0.5, 'square', 0.16, 34);
  }

  roll() {
    this.tone(420, 0.55, 'sine', 0.10, 1180);
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.16, null, i * 0.21));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
