/* ==========================================================================
   The Lost Castle — tiny WebAudio synth (no audio files)
   Ambient drone + distant drips, footsteps, magic chime, victory fanfare.
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;

  const audio = {
    ctx: null,
    master: null,
    sfx: null,
    muted: false,
    _noise: null,

    /** Must be called from a user gesture (autoplay policies). */
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        const ctx = (this.ctx = new AC());
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(ctx.destination);
        // simple reverb: convolver fed with decaying noise
        const rev = ctx.createConvolver();
        rev.buffer = this.impulse(2.8, 2.6);
        const wet = ctx.createGain();
        wet.gain.value = 0.32;
        rev.connect(wet).connect(this.master);
        this.reverb = rev;
        this.sfx = ctx.createGain();
        this.sfx.gain.value = 1;
        this.sfx.connect(this.master);
        this.sfx.connect(rev);
        this.startAmbient();
      } catch (e) {
        console.warn('Audio unavailable', e);
        this.ctx = null;
      }
    },

    setMuted(m) {
      this.muted = m;
      if (!this.ctx) return;
      const g = this.master.gain;
      g.cancelScheduledValues(this.ctx.currentTime);
      g.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.08);
    },

    impulse(seconds, decay) {
      const ctx = this.ctx, rate = ctx.sampleRate, len = Math.floor(rate * seconds);
      const buf = ctx.createBuffer(2, len, rate);
      for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
      return buf;
    },

    noise() {
      if (this._noise) return this._noise;
      const ctx = this.ctx, len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return (this._noise = buf);
    },

    startAmbient() {
      const ctx = this.ctx;
      const amb = ctx.createGain();
      amb.gain.value = 0;
      amb.gain.setTargetAtTime(1, ctx.currentTime, 2);
      amb.connect(this.master);
      // low airy wind
      const n = ctx.createBufferSource();
      n.buffer = this.noise();
      n.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;
      const ng = ctx.createGain();
      ng.gain.value = 0.045;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoG = ctx.createGain();
      lfoG.gain.value = 160;
      lfo.connect(lfoG).connect(lp.frequency);
      n.connect(lp).connect(ng).connect(amb);
      n.start();
      lfo.start();
      // warm drone (A1 + E2), softly beating
      for (const [f, g] of [[55, 0.05], [82.6, 0.03], [110.3, 0.012]]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        const og = ctx.createGain();
        og.gain.value = g;
        const f2 = ctx.createBiquadFilter();
        f2.type = 'lowpass';
        f2.frequency.value = 300;
        o.connect(f2).connect(og).connect(amb);
        o.start();
      }
      // occasional water drips echoing in the dungeon
      const drip = () => {
        if (!this.ctx) return;
        if (!this.muted) this.drip();
        setTimeout(drip, 2500 + Math.random() * 5000);
      };
      setTimeout(drip, 3000);
    },

    drip() {
      const ctx = this.ctx, t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      const f = 900 + Math.random() * 900;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.04, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; o.connect(g).connect(pan).connect(this.reverb); }
      else o.connect(g).connect(this.reverb);
      o.start(t);
      o.stop(t + 0.25);
    },

    step() {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const s = ctx.createBufferSource();
      s.buffer = this.noise();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 260 + Math.random() * 140;
      bp.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.32, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      s.connect(bp).connect(g).connect(this.sfx);
      s.start(t, Math.random() * 1.5, 0.15);
      // low thud
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(95, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.1);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.12, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(og).connect(this.sfx);
      o.start(t);
      o.stop(t + 0.14);
    },

    tone(freq, start, dur, vol, type = 'sine') {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      o.connect(g).connect(this.sfx);
      o.start(start);
      o.stop(start + dur + 0.05);
    },

    whoosh(start, dur, from, to, vol) {
      const ctx = this.ctx;
      const s = ctx.createBufferSource();
      s.buffer = this.noise();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3;
      bp.frequency.setValueAtTime(from, start);
      bp.frequency.exponentialRampToValueAtTime(to, start + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(vol, start + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      s.connect(bp).connect(g).connect(this.sfx);
      s.start(start, Math.random());
      s.stop(start + dur + 0.05);
    },

    /** Gem pickup: rising shimmer, then a bright arpeggio. `n` = gems collected. */
    chime(n) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      this.whoosh(t, 0.55, 500, 4200, 0.12);
      const base = [659.3, 830.6, 987.8, 1318.5]; // E5 G#5 B5 E6
      const shift = Math.pow(2, ((n || 1) - 1) * 2 / 12);
      base.forEach((f, i) => {
        this.tone(f * shift, t + 0.5 + i * 0.075, 1.4, 0.11, 'sine');
        this.tone(f * shift * 2, t + 0.5 + i * 0.075, 0.6, 0.035, 'triangle');
      });
    },

    /** Victory fanfare: three rising chords and a sparkling finish. */
    victory() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime + 0.1;
      const chords = [[440, 554.4, 659.3], [587.3, 740, 880], [659.3, 830.6, 987.8], [880, 1108.7, 1318.5]];
      chords.forEach((c, i) => {
        const at = t + i * 0.32;
        const len = i === chords.length - 1 ? 2.6 : 0.5;
        c.forEach((f, k) => {
          this.tone(f, at + k * 0.04, len, 0.07, 'triangle');
          this.tone(f / 2, at, len, 0.04, 'sine');
        });
      });
      for (let i = 0; i < 14; i++) this.tone(1760 * Math.pow(2, (i % 7) / 12 * 2), t + 1.1 + i * 0.06, 0.5, 0.03, 'sine');
      this.whoosh(t + 0.9, 1.2, 300, 6000, 0.08);
    },

    click() {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      this.tone(520, t, 0.25, 0.06, 'triangle');
      this.tone(780, t + 0.05, 0.35, 0.05, 'sine');
    },
  };

  LC.audio = audio;
})();
