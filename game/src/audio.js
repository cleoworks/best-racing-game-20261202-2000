// Sunset GP — synthesised sound. One job: WebAudio, no audio files.
// Engine hum (pitch follows speed), a skid hiss while drifting, beeps for the
// countdown and a short fanfare at the finish. Everything starts on the first
// user gesture, so browsers never block it; mute with M.

export function createAudio() {
  return {
    ctx: null,
    master: null,
    engine: null,
    engineGain: null,
    skid: null,
    muted: false,
    ensure() {
      if (this.ctx) return;
      try {
        const Ctx = window.AudioContext ?? window.webkitAudioContext;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.35;
        this.master.connect(this.ctx.destination);
        this.engine = this.ctx.createOscillator();
        this.engine.type = 'sawtooth';
        this.engine.frequency.value = 55;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 620;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engine.connect(filter);
        filter.connect(this.engineGain);
        this.engineGain.connect(this.master);
        this.engine.start();
        const noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
        this.skid = this.ctx.createBufferSource();
        this.skid.buffer = noise;
        this.skid.loop = true;
        const skidFilter = this.ctx.createBiquadFilter();
        skidFilter.type = 'bandpass';
        skidFilter.frequency.value = 900;
        const skidGain = this.ctx.createGain();
        skidGain.gain.value = 0;
        this.skid.connect(skidFilter);
        skidFilter.connect(skidGain);
        skidGain.connect(this.master);
        this.skidGain = skidGain;
        this.skid.start();
      } catch {
        this.ctx = null;
      }
    },
    resume() {
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    },
    setMuted(muted) {
      this.muted = muted;
      if (this.master) this.master.gain.value = muted ? 0 : 0.35;
    },
    engineSound(speedRatio, drifting) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      this.engine.frequency.setTargetAtTime(55 + speedRatio * 165, now, 0.05);
      this.engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.06, now, 0.1);
      this.skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, now, 0.08);
    },
    beep(freq, seconds = 0.12) {
      if (!this.ctx || this.muted) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + seconds);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start();
      osc.stop(this.ctx.currentTime + seconds);
    },
    fanfare() {
      if (!this.ctx || this.muted) return;
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => {
        window.setTimeout(() => this.beep(freq, 0.22), i * 130);
      });
    },
    stopEngine() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      this.skidGain.gain.setTargetAtTime(0, now, 0.05);
    },
  };
}
