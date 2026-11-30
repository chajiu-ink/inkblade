/* ==========================================================================
   INKBLADE · 断墨一闪 — Procedural Web Audio Synthesizer
   Guzheng Pentatonic Plucks, Katana Whoosh, Parry Clang, Taiko War Drum
   ========================================================================== */
(function (global) {
  const INK = (global.INK = global.INK || {});

  // D Major Pentatonic (宫商角徵羽) across 2+ octaves
  const PENTATONIC = [
    293.66, 329.63, 369.99, 440.00, 493.88,
    587.33, 659.25, 739.99, 880.00, 987.77,
    1174.66, 1318.51
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.btFilter = null;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.65;

      this.btFilter = this.ctx.createBiquadFilter();
      this.btFilter.type = "lowpass";
      this.btFilter.frequency.value = 18000;
      this.btFilter.Q.value = 0.7;

      this.btFilter.connect(this.master);
      this.master.connect(this.ctx.destination);

      // Pre-generate 1.2s white/pinkish noise buffer for sword whooshes & ink splashes
      const length = Math.floor(this.ctx.sampleRate * 1.2);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.35) * 0.65;
      }
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.65, this.ctx.currentTime, 0.03);
      }
    }

    setBulletTime(active) {
      if (!this.ctx || !this.btFilter || this.muted) return;
      const now = this.ctx.currentTime;
      this.btFilter.frequency.cancelScheduledValues(now);
      this.btFilter.frequency.setTargetAtTime(active ? 1150 : 18000, now, active ? 0.06 : 0.08);
    }

    // Crisp katana/brush dash whoosh
    playSlash(power = 1) {
      if (this.muted || !this.ctx || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(1600 + power * 700, now);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.19);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32 * Math.min(1.4, power), now + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.btFilter);
      src.start(now);
      src.stop(now + 0.24);

      // Subtle blade ring harmonic
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(980 + Math.random() * 180, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);
      oscGain.gain.setValueAtTime(0.08, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(oscGain);
      oscGain.connect(this.btFilter);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    // Ascending Guzheng pentatonic pluck on each enemy kill in a combo!
    playKillPluck(comboIndex = 0) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freq = PENTATONIC[Math.min(PENTATONIC.length - 1, Math.max(0, comboIndex % PENTATONIC.length))];

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc1.type = "triangle";
      osc2.type = "sawtooth";
      osc1.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 2.002, now); // gentle detuned octave shimmer

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(freq * 6, now);
      filter.frequency.exponentialRampToValueAtTime(freq * 1.4, now + 0.42);

      const mix2 = this.ctx.createGain();
      mix2.gain.value = 0.24;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

      osc1.connect(filter);
      osc2.connect(mix2);
      mix2.connect(filter);
      filter.connect(gain);
      gain.connect(this.master); // bypasses bullet-time filter so kills always sparkle!

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.55);
      osc2.stop(now + 0.55);
    }

    // Metallic katana parry clang
    playParry() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const ratios = [1, 1.41, 2.76, 3.89];
      const base = 740;
      ratios.forEach((r, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(base * r, now);
        osc.frequency.exponentialRampToValueAtTime(base * r * 0.96, now + 0.35);
        g.gain.setValueAtTime(0.14 / (idx + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.32 - idx * 0.04);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.36);
      });
    }

    // Explosive talisman or shield shatter
    playBoom(heavy = false) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(heavy ? 140 : 185, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + (heavy ? 0.42 : 0.26));
      g.gain.setValueAtTime(heavy ? 0.52 : 0.35, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.45 : 0.28));
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.48);

      if (this.noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.setValueAtTime(heavy ? 1200 : 1800, now);
        f.frequency.exponentialRampToValueAtTime(160, now + 0.28);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(heavy ? 0.3 : 0.2, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        n.connect(f);
        f.connect(ng);
        ng.connect(this.master);
        n.start(now);
        n.stop(now + 0.32);
      }
    }

    // Taiko War Drum for Wave Start / Boss / Ultimate
    playTaiko(doubleHit = false) {
      if (this.muted || !this.ctx) return;
      const trigger = (delay, pitch) => {
        const t = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(pitch, t);
        osc.frequency.exponentialRampToValueAtTime(48, t + 0.38);
        g.gain.setValueAtTime(0.45, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.45);
      };
      trigger(0, 128);
      if (doubleHit) trigger(0.14, 152);
    }

    // Ink Dragon Ultimate sweeping chord + roar
    playUltimate() {
      if (this.muted || !this.ctx) return;
      this.playTaiko(true);
      [0, 2, 4, 6, 9].forEach((noteIdx, i) => {
        setTimeout(() => this.playKillPluck(noteIdx), i * 55);
      });
    }

    // Player hit thud
    playHurt() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(44, now + 0.24);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    // Subtle ink-drop UI click
    playClick() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.045);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  }

  INK.sound = new SoundEngine();
})(window);
