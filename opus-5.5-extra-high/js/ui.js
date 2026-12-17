/* ==========================================================================
   The Lost Castle — DOM user interface (fades, home screen, HUD, victory)
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;
  const $ = (id) => document.getElementById(id);

  const ui = {
    init() {
      this.el = {
        canvas: $('scene'),
        menu: $('menu'),
        play: $('play-btn'),
        hud: $('hud'),
        count: $('gem-count'),
        slots: Array.from(document.querySelectorAll('.gem-slot')),
        sound: $('sound-btn'),
        hint: $('hint'),
        hintText: $('hint-text'),
        victory: $('victory'),
        replay: $('replay-btn'),
        loader: $('loader'),
        error: $('error'),
        fade: $('fade'),
      };
      this.el.hintText.textContent = LC.isTouch
        ? 'Touchez une dalle pour avancer · Glissez pour regarder'
        : 'Cliquez sur une dalle pour avancer · Glissez pour regarder autour';
    },

    /** Fade the black veil to `opacity` over `ms`; resolves when done. */
    fade(opacity, ms) {
      const f = this.el.fade;
      f.style.transitionDuration = ms + 'ms';
      f.classList.toggle('block', opacity > 0);
      // force style flush so the transition always runs
      void f.offsetWidth;
      f.style.opacity = String(opacity);
      return new Promise((res) => setTimeout(res, ms + 30));
    },

    ready() {
      this.el.loader.classList.add('hide');
      this.el.canvas.classList.add('ready');
    },

    showMenu() {
      this.el.menu.style.display = '';
      this.el.menu.classList.remove('leaving');
      requestAnimationFrame(() => requestAnimationFrame(() => this.el.menu.classList.add('show')));
    },
    hideMenu() {
      this.el.menu.classList.add('leaving');
      this.el.menu.classList.remove('show');
      this.el.menu.style.display = 'none';
    },

    showHUD(on) { this.el.hud.classList.toggle('show', on); },
    showHint(on) { this.el.hint.classList.toggle('show', on); },

    setGems(n, animate) {
      this.el.count.textContent = n + ' / 3';
      this.el.slots.forEach((s, i) => {
        const filled = i < n;
        s.classList.toggle('filled', filled);
        if (!filled) s.classList.remove('pop');
      });
      if (animate && n > 0) {
        const s = this.el.slots[n - 1];
        s.classList.remove('pop');
        void s.getBoundingClientRect();
        s.classList.add('pop');
        this.el.count.classList.remove('bump');
        void this.el.count.offsetWidth;
        this.el.count.classList.add('bump');
      }
    },

    setMuted(m) {
      this.el.sound.classList.toggle('muted', m);
      this.el.sound.setAttribute('aria-label', m ? 'Activer le son' : 'Couper le son');
    },

    showVictory(on) {
      const v = this.el.victory;
      if (on) {
        v.classList.remove('show');
        void v.offsetWidth;
        v.classList.add('show');
      } else v.classList.remove('show');
    },

    showError(msg) {
      this.el.loader.classList.add('hide');
      this.el.error.textContent = msg;
      this.el.error.classList.add('show');
    },
  };

  LC.ui = ui;
})();
