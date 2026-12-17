/* The Lost Castle — audio: every sound is synthesised with the Web Audio API (no files).
   The context is created on the first click on "Jouer", as browsers require. */
(function () {
  'use strict';
  const LC = window.LC;
  const A = (LC.audio = { ready: false, muted: false });

  let ctx = null, master = null, wet = null, noise = null;
  let torchGain = null, gemGain = null, stepSide = 1;
  let torchLevel = 0;

  try { A.muted = localStorage.getItem('lost-castle-muted') === '1'; } catch (e) { /* private mode */ }

  const now = () => ctx.currentTime;

  A.init = function () {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = A.muted ? 0 : 0.85;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);

    // a small stone-room echo: two delays feeding back through a low-pass
    wet = ctx.createGain();
    wet.gain.value = 0.34;
    const d1 = ctx.createDelay(1), d2 = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
    d1.delayTime.value = 0.19;
    d2.delayTime.value = 0.33;
    fb.gain.value = 0.4;
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    wet.connect(d1);
    wet.connect(d2);
    d1.connect(lp);
    d2.connect(lp);
    lp.connect(fb);
    fb.connect(d1);
    lp.connect(master);

    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    ambience();
    A.ready = true;
  };

  function noiseSource(loop) {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = !!loop;
    return s;
  }
  function filter(type, freq, q) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q) f.Q.value = q;
    return f;
  }
  /** One enveloped oscillator note. */
  function tone(o) {
    const t0 = now() + (o.delay || 0);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t0 + (o.slideTime || o.decay));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.gain, t0 + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.attack || 0.005) + o.decay);
    osc.connect(g);
    g.connect(master);
    if (o.echo) {
      const send = ctx.createGain();
      send.gain.value = o.echo;
      g.connect(send);
      send.connect(wet);
    }
    osc.start(t0);
    osc.stop(t0 + (o.attack || 0.005) + o.decay + 0.05);
  }
  /** One enveloped burst of filtered noise. */
  function hiss(o) {
    const t0 = now() + (o.delay || 0);
    const s = noiseSource(false), f = filter(o.type || 'bandpass', o.freq, o.q || 1), g = ctx.createGain();
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(o.sweep, t0 + o.decay);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.gain, t0 + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.attack || 0.004) + o.decay);
    s.connect(f);
    f.connect(g);
    if (o.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = o.pan;
      g.connect(p);
      p.connect(master);
    } else g.connect(master);
    if (o.echo) {
      const send = ctx.createGain();
      send.gain.value = o.echo;
      g.connect(send);
      send.connect(wet);
    }
    s.start(t0, Math.random() * 1.5);
    s.stop(t0 + (o.attack || 0.004) + o.decay + 0.05);
  }
  /** Bell-like note: a sine with two inharmonic partials. */
  function bell(freq, delay, gain, decay) {
    tone({ freq, delay, gain, decay, echo: 0.6 });
    tone({ freq: freq * 2.76, delay, gain: gain * 0.28, decay: decay * 0.45, echo: 0.4 });
    tone({ freq: freq * 5.4, delay, gain: gain * 0.1, decay: decay * 0.2 });
  }

  function ambience() {
    // deep rumble of the keep
    const rumble = noiseSource(true), lp = filter('lowpass', 150), rg = ctx.createGain();
    rg.gain.value = 0.42;
    rumble.connect(lp);
    lp.connect(rg);
    rg.connect(master);
    rumble.start();
    // a draught that comes and goes
    const wind = noiseSource(true), bp = filter('bandpass', 620, 0.7), wg = ctx.createGain();
    wg.gain.value = 0.03;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.07;
    lg.gain.value = 0.022;
    lfo.connect(lg);
    lg.connect(wg.gain);
    const lfo2 = ctx.createOscillator(), lg2 = ctx.createGain();
    lfo2.frequency.value = 0.045;
    lg2.gain.value = 240;
    lfo2.connect(lg2);
    lg2.connect(bp.frequency);
    wind.connect(bp);
    bp.connect(wg);
    wg.connect(master);
    wind.start(0, 0.7);
    lfo.start();
    lfo2.start();
    // steady breath of the nearest torch
    const fire = noiseSource(true), fb = filter('bandpass', 420, 0.5);
    torchGain = ctx.createGain();
    torchGain.gain.value = 0;
    fire.connect(fb);
    fb.connect(torchGain);
    torchGain.connect(master);
    fire.start(0, 1.1);
    // hum of the gems
    gemGain = ctx.createGain();
    gemGain.gain.value = 0;
    [523.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), trem = ctx.createOscillator(), tg = ctx.createGain();
      o.frequency.value = f;
      g.gain.value = [0.5, 0.3, 0.14][i];
      trem.frequency.value = 3.1 + i * 1.3;
      tg.gain.value = g.gain.value * 0.5;
      trem.connect(tg);
      tg.connect(g.gain);
      o.connect(g);
      g.connect(gemGain);
      o.start();
      trem.start();
    });
    gemGain.connect(master);
    const send = ctx.createGain();
    send.gain.value = 0.5;
    gemGain.connect(send);
    send.connect(wet);

    const drip = () => {
      if (ctx.state === 'running') tone({ freq: 1500 + Math.random() * 500, slide: 700, slideTime: 0.07, gain: 0.05, decay: 0.09, echo: 1.2 });
      setTimeout(drip, 3500 + Math.random() * 7000);
    };
    setTimeout(drip, 2500);
    const crackle = () => {
      if (ctx.state === 'running' && torchLevel > 0.02) {
        hiss({ type: 'bandpass', freq: 1800 + Math.random() * 3500, q: 1.5, gain: 0.07 * torchLevel * (0.3 + Math.random()), decay: 0.012 + Math.random() * 0.03 });
      }
      setTimeout(crackle, 35 + Math.random() * 150);
    };
    crackle();
  }

  /** Called every frame: how close is a torch / a gem (0..1). */
  A.setProximity = function (torch, gem) {
    if (!A.ready) return;
    torchLevel = torch;
    torchGain.gain.setTargetAtTime(0.085 * torch, now(), 0.15);
    gemGain.gain.setTargetAtTime(0.03 * gem, now(), 0.2);
  };

  A.setMuted = function (m) {
    A.muted = m;
    try { localStorage.setItem('lost-castle-muted', m ? '1' : '0'); } catch (e) { /* private mode */ }
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.85, now(), 0.05);
  };
  A.suspend = (s) => {
    if (!ctx) return;
    if (s) ctx.suspend();
    else ctx.resume();
  };

  const guard = (fn) => function () { if (A.ready) fn.apply(null, arguments); };

  A.click = guard(() => tone({ freq: 880, slide: 1320, gain: 0.08, decay: 0.09, type: 'triangle', echo: 0.4 }));
  A.step = guard(() => {
    stepSide = -stepSide;
    hiss({ type: 'lowpass', freq: 380 + Math.random() * 120, gain: 0.2, decay: 0.085, pan: stepSide * 0.22, echo: 0.35 });
    tone({ freq: 82, slide: 55, gain: 0.1, decay: 0.07 });
  });
  A.blocked = guard(() => tone({ freq: 130, slide: 72, gain: 0.14, decay: 0.14, type: 'triangle' }));
  /** The gem charges up… */
  A.charge = guard(() => {
    hiss({ type: 'bandpass', freq: 400, sweep: 4200, q: 2.5, gain: 0.12, attack: 0.3, decay: 0.34, echo: 0.5 });
    tone({ freq: 280, slide: 1250, slideTime: 0.6, gain: 0.07, attack: 0.25, decay: 0.38, echo: 0.5 });
  });
  /** …and bursts. */
  A.burst = guard(() => {
    [659.25, 830.61, 987.77, 1318.5, 1661.2].forEach((f, i) => bell(f, i * 0.06, 0.1, 1.6));
    hiss({ type: 'highpass', freq: 3500, gain: 0.1, decay: 0.5, echo: 0.6 });
    tone({ freq: 110, slide: 48, gain: 0.3, decay: 0.4 });
  });
  A.land = guard(() => {
    bell(1975.5, 0, 0.09, 0.9);
    tone({ freq: 196, slide: 130, gain: 0.12, decay: 0.16 });
  });
  A.victoryLand = guard((i) => bell([1318.5, 1760, 2217.5][i] || 1760, 0, 0.085, 1.4));
  A.victory = guard(() => {
    // harp run, then a held chord
    [440, 554.37, 659.25, 880, 1108.7, 1318.5, 1760].forEach((f, i) => tone({ freq: f, type: 'triangle', delay: 0.25 + i * 0.085, gain: 0.11, decay: 1.2, echo: 0.6 }));
    [220, 329.63, 440, 554.37, 659.25].forEach((f) => tone({ freq: f, delay: 0.95, gain: 0.055, attack: 0.5, decay: 4.2, echo: 0.5 }));
    [110].forEach((f) => tone({ freq: f, delay: 0.95, gain: 0.11, attack: 0.4, decay: 3.6 }));
    bell(2637, 1.5, 0.05, 2.2);
  });
})();
