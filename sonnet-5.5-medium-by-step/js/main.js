import { startHome } from './home.js';
import { startGame } from './game.js';
import { startVictory } from './victory.js';

const home = document.getElementById('home');
const game = document.getElementById('game');
const fade = document.getElementById('fade');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let disposeHome = null, disposeGame = null, disposeWin = null, winTimer = 0;
const win = document.getElementById('win');

function enterGame() {
  disposeHome?.(); disposeHome = null;
  home.classList.add('hidden');
  game.classList.remove('hidden');
  disposeGame = startGame(document.getElementById('game-canvas'));
}

if (location.hash.startsWith('#game') || location.hash === '#win') {          // raccourci de développement : saute l'accueil
  enterGame();
} else {
  disposeHome = startHome(document.getElementById('home-canvas'));
  let busy = false;
  document.getElementById('play').addEventListener('click', async () => {
    if (busy) return; busy = true;
    fade.classList.add('on');             // fondu vers le noir
    await wait(950);
    enterGame();
    await wait(100);
    fade.classList.remove('on');          // fondu depuis le noir
  });
}

// Fin de partie : écran « Bravo » après la fin de l'animation de la 3e gemme
addEventListener('lostcastle:win', () => {
  clearTimeout(winTimer);
  winTimer = setTimeout(() => {
    win.classList.add('show'); win.setAttribute('aria-hidden', 'false');
    disposeWin = startVictory(document.getElementById('win-canvas'));
  }, 1600);
});

document.getElementById('replay').addEventListener('click', async () => {
  fade.classList.add('on');
  await wait(950);
  disposeWin?.(); disposeWin = null;
  win.classList.remove('show'); win.setAttribute('aria-hidden', 'true');
  disposeGame?.();
  disposeGame = startGame(document.getElementById('game-canvas'));
  await wait(100);
  fade.classList.remove('on');
});

if (location.hash === '#win') dispatchEvent(new CustomEvent('lostcastle:win'));   // raccourci dev : affiche « Bravo »
