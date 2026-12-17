// Interface HTML : compteur de gemmes, gemme qui vole vers le HUD, écran de victoire.
const $ = (sel) => document.querySelector(sel);

export class Hud {
  constructor() {
    this.root = $('#hud');
    this.slots = [...document.querySelectorAll('.gem-counter .slot')];
    this.countEl = $('#gem-count');
    this.hint = $('#hint');
    this.flash = $('#flash');
    this.victory = $('#victory');
    this.sparkles = $('#sparkles');
    this.count = 0;
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }

  reset() {
    this.count = 0;
    this.countEl.textContent = '0';
    this.slots.forEach((s) => s.classList.remove('filled'));
    this.hint.classList.remove('fade');
    document.querySelectorAll('.flying-gem').forEach((n) => n.remove());
  }

  fadeHint() { this.hint.classList.add('fade'); }

  flashScreen() {
    this.flash.classList.add('on');
    setTimeout(() => this.flash.classList.remove('on'), 90);
  }

  // Une icône part de la position écran de la gemme et rejoint son emplacement du HUD.
  flyGem(screenX, screenY, index, onDone) {
    const slot = this.slots[index];
    const el = document.createElement('div');
    el.className = 'flying-gem';
    el.innerHTML = '<svg viewBox="0 0 40 40"><use href="#gem-icon"/></svg>';
    el.style.left = `${screenX}px`;
    el.style.top = `${screenY}px`;
    el.style.transform = 'translate(0,0) scale(0.3)';
    document.body.appendChild(el);
    const r = slot.getBoundingClientRect();
    const tx = r.left + r.width / 2 - screenX;
    const ty = r.top + r.height / 2 - screenY;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.style.transform = `translate(${tx}px, ${ty}px) scale(0.75) rotate(360deg)`;
        el.style.opacity = '0';
      });
    });
    const finish = () => {
      if (!el.isConnected) return;
      el.remove();
      slot.classList.add('filled');
      this.count = Math.max(this.count, index + 1);
      this.countEl.textContent = String(this.count);
      if (onDone) onDone();
    };
    el.addEventListener('transitionend', (e) => { if (e.propertyName === 'transform') finish(); });
    setTimeout(finish, 1200); // sécurité
  }

  showVictory() {
    this.victory.classList.remove('hidden');
    this.sparkles.innerHTML = '';
    const n = window.innerWidth < 600 ? 26 : 46;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      s.className = 'spark';
      s.style.left = `${Math.random() * 100}%`;
      s.style.animationDuration = `${4 + Math.random() * 5}s`;
      s.style.animationDelay = `${-Math.random() * 8}s`;
      s.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`);
      const sz = 3 + Math.random() * 5;
      s.style.width = s.style.height = `${sz}px`;
      if (Math.random() < 0.4) s.style.boxShadow = '0 0 8px 2px rgba(255,200,120,0.9)';
      this.sparkles.appendChild(s);
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.victory.classList.add('show');
      $('#replay-btn').classList.add('show');
    }));
  }

  hideVictory() {
    this.victory.classList.remove('show');
    $('#replay-btn').classList.remove('show');
    this.victory.classList.add('hidden');
    this.sparkles.innerHTML = '';
  }
}
