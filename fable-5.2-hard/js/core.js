/* The Lost Castle — core: namespace, constants, small maths helpers.
   Every other script hangs its module on window.LC. THREE is put on window by the
   bootstrap module in index.html (classic scripts keep the game playable from file://). */
(function () {
  'use strict';

  const LC = (window.LC = window.LC || {});

  LC.CELL = 2;        // size of one floor slab, in metres
  LC.WALL_H = 4.4;    // ceiling height
  LC.EYE = 1.62;      // eye height

  /** Shared clock uniform: every animated shader points at this object. */
  LC.time = { value: 0 };
  /** World-size-to-pixels factor for point sprites (set on resize). */
  LC.pointScale = { value: 400 };

  LC.isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  LC.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Deterministic random generator (mulberry32). */
  LC.rng = function (seed) {
    let a = seed >>> 0;
    const next = function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.range = (lo, hi) => lo + (hi - lo) * next();
    next.pick = (arr) => arr[Math.floor(next() * arr.length)];
    next.sign = () => (next() < 0.5 ? -1 : 1);
    return next;
  };

  LC.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  LC.clamp01 = (v) => Math.min(1, Math.max(0, v));
  LC.lerp = (a, b, t) => a + (b - a) * t;
  LC.smooth = (e0, e1, x) => {
    const t = LC.clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  /** Frame-rate independent exponential approach. */
  LC.damp = (a, b, lambda, dt) => LC.lerp(a, b, 1 - Math.exp(-lambda * dt));
  /** Shortest signed difference between two angles. */
  LC.angleDelta = (from, to) => {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };

  LC.ease = {
    inCubic: (t) => t * t * t,
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outQuint: (t) => 1 - Math.pow(1 - t, 5),
    outBack: (t) => {
      const c1 = 1.70158, c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
    outElastic: (t) => {
      if (t === 0 || t === 1) return t;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    },
  };

  /** Cheap organic flicker in [0, 1] from a few detuned sines. */
  LC.flicker = (t, phase) =>
    0.5 +
    0.22 * Math.sin(t * 11.3 + phase) +
    0.16 * Math.sin(t * 17.7 + phase * 2.3) +
    0.12 * Math.sin(t * 5.1 + phase * 0.7);

  /** Minimal event bus. */
  const handlers = {};
  LC.on = (name, fn) => {
    (handlers[name] = handlers[name] || []).push(fn);
  };
  LC.emit = (name, payload) => {
    (handlers[name] || []).forEach((fn) => fn(payload));
  };
})();
