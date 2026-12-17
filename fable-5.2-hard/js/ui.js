/* The Lost Castle — ui: everything that is plain HTML on top of the canvas
   (home screen, gem counter, hint, "Bravo" screen, fades). No Three.js in here. */
(function () {
  'use strict';
  const LC = (window.LC = window.LC || {});
  const $ = (id) => document.getElementById(id);
  const ui = (LC.ui = {});

  const el = {
    home: $('home'), play: $('play'), hud: $('hud'), counter: $('counter'), count: $('count'),
    slots: Array.from(document.querySelectorAll('#counter .slot')),
    mute: $('mute'), hint: $('hint'), bravo: $('bravo'), replay: $('replay'),
    fader: $('fader'), loader: $('loader'), loaderText: $('loader-text'),
  };
  const TOTAL = el.slots.length;
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));

  /** Something went wrong before the game could start. */
  ui.fail = function (message) {
    el.loader.hidden = false;
    el.loader.classList.add('error');
    el.loaderText.textContent = message;
  };

  ui.ready = function () {
    el.loader.hidden = true;
  };

  /** Fade the whole screen to black (true) or back (false). */
  ui.fade = function (dark, ms) {
    el.fader.style.transitionDuration = ms + 'ms';
    // force a style flush so the new duration applies to this change
    void el.fader.offsetWidth;
    el.fader.classList.toggle('clear', !dark);
    return wait(ms);
  };

  ui.showHome = function () {
    el.home.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => el.home.classList.add('in')));
  };
  ui.hideHome = function () {
    el.home.hidden = true;
    el.home.classList.remove('in');
  };

  ui.showHud = function () {
    el.hud.hidden = false;
    el.hud.classList.remove('away');
    el.hint.textContent = LC.isTouch
      ? 'Touchez une dalle pour avancer · glissez pour regarder'
      : 'Cliquez sur une dalle pour avancer · glissez pour regarder';
    el.hint.classList.add('show');
  };
  /** The counter steps aside for the end screen (it keeps its place: gems fly out of it). */
  ui.dimHud = function () {
    el.hud.classList.add('away');
  };
  ui.hideHint = function () {
    el.hint.classList.remove('show');
  };

  ui.setCount = function (n) {
    el.count.textContent = n + ' / ' + TOTAL;
    el.counter.setAttribute('aria-label', n + ' gemme' + (n > 1 ? 's' : '') + ' sur ' + TOTAL);
  };
  ui.fillSlot = function (i) {
    const s = el.slots[i];
    if (!s) return;
    s.classList.add('on');
    s.classList.remove('pop');
    void s.offsetWidth;
    s.classList.add('pop');
  };
  /** Screen rectangle of a counter slot: the 3D gem flies to it. */
  ui.slotRect = function (i) {
    return el.slots[Math.min(i, TOTAL - 1)].getBoundingClientRect();
  };
  ui.resetHud = function () {
    el.slots.forEach((s) => s.classList.remove('on', 'pop'));
    ui.setCount(0);
  };

  ui.showBravo = function () {
    el.bravo.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => el.bravo.classList.add('in')));
    setTimeout(() => el.replay.focus({ preventScroll: true }), 2600);
  };
  ui.hideBravo = function () {
    el.bravo.hidden = true;
    el.bravo.classList.remove('in');
  };

  ui.setMuted = function (m) {
    el.mute.classList.toggle('off', m);
    el.mute.setAttribute('aria-pressed', m ? 'true' : 'false');
    el.mute.setAttribute('aria-label', m ? 'Activer le son' : 'Couper le son');
  };

  ui.onPlay = (fn) => el.play.addEventListener('click', fn);
  ui.onReplay = (fn) => el.replay.addEventListener('click', fn);
  ui.onMute = (fn) => el.mute.addEventListener('click', fn);
  ui.lockPlay = (lock) => { el.play.disabled = lock; };
})();
