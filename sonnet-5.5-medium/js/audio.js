// Sons procéduraux (WebAudio) : aucune ressource externe.
let ctx = null;
let master = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.destination);
  startAmbient();
}

function startAmbient() {
  // nappe grave + souffle filtré = ambiance de donjon
  const g = ctx.createGain(); g.gain.value = 0.0; g.connect(master);
  g.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 4);
  [55, 82.4, 110.3].forEach((f, i) => {
    const o = ctx.createOscillator(); o.type = i === 0 ? 'sine' : 'triangle'; o.frequency.value = f;
    const og = ctx.createGain(); og.gain.value = 0.035 / (i + 1);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + i * 0.05;
    const lg = ctx.createGain(); lg.gain.value = 0.02;
    lfo.connect(lg); lg.connect(og.gain);
    o.connect(og); og.connect(g); o.start(); lfo.start();
  });
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
  const ng = ctx.createGain(); ng.gain.value = 0.22;
  src.connect(lp); lp.connect(ng); ng.connect(g); src.start();
}

function tone(freq, t0, dur, type = 'sine', vol = 0.2, detune = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

export function chime(index = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const base = [523.25, 659.25, 783.99][index % 3];
  [1, 1.5, 2, 3].forEach((m, i) => {
    tone(base * m, t + i * 0.07, 1.6, 'sine', 0.16 / (i + 1));
    tone(base * m, t + i * 0.07, 1.2, 'triangle', 0.05 / (i + 1), 7);
  });
}

export function fanfare() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
  notes.forEach((f, i) => {
    tone(f, t + i * 0.12, 2.4, 'sine', 0.18);
    tone(f / 2, t + i * 0.12, 2.0, 'triangle', 0.09);
  });
}

let stepToggle = 0;
export function step() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * 0.12);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520 + (stepToggle ^= 1) * 120;
  const g = ctx.createGain(); g.gain.value = 0.35;
  src.connect(f); f.connect(g); g.connect(master); src.start(t);
}

export function whoosh() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.5);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 1.5;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + 0.7);
}
