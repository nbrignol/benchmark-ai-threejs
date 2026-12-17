// fable-5.2-hard : gemme à deux passes de shader (dos + face) + aura + 38 étincelles orbitales (tout en GLSL), cercle runique,
// colonne de lumière. Collecte = la gemme vient devant les yeux, tourne de plus en plus vite, gonfle, explose
// (170 particules GPU + onde de choc + cercle qui brûle), puis file vers son emplacement dans le HUD.
// Bravo : les 3 gemmes quittent le HUD, tournoient jusqu'à leur place, éclatent à l'atterrissage ; rayons + confettis ; titre SVG lettre par lettre.
import * as THREE from 'three';
import { loadClassic } from '../../common.js';
import bravoSvg from './bravo-svg.js';

let LC = null;

export default {
  id: 'fable-5.2-hard', label: 'fable-5.2-hard',
  async init() {
    LC = await loadClassic(import.meta.url, ['core.js', 'shaders.js', 'geometry.js', 'gems.js']);
  },
  bravo: {
    bg: 'radial-gradient(ellipse at 50% 38%, rgba(60,6,14,.7), rgba(3,3,8,.94) 72%)',
    html: `<div class="bi">${bravoSvg}<p class="bt">Les trois gemmes du château perdu sont à vous.</p></div>`,
    css: `
      & { --ivory:#f4ecda; }
      & .bi { margin-top:45vh; display:flex; flex-direction:column; align-items:center; gap:clamp(12px,2.6vh,26px); padding:0 18px; text-align:center; }
      & .bravo-title { width:min(74vw,54vh,560px); height:auto; overflow:visible; fill:var(--ivory);
        filter:drop-shadow(0 0 14px rgba(255,60,70,.75)) drop-shadow(0 0 42px rgba(255,40,60,.45)) drop-shadow(0 4px 10px rgba(0,0,0,.8)); }
      & .bravo-title path { opacity:0; transform-box:fill-box; transform-origin:50% 100%; }
      &.show .bravo-title path { animation:fh-letter .9s cubic-bezier(.2,.9,.25,1.15) forwards; animation-delay:calc(var(--i) * .11s + .15s); }
      @keyframes fh-letter { 0% { opacity:0; translate:0 34px; scale:.7; } 60% { opacity:1; } 100% { opacity:1; translate:0 0; scale:1; } }
      & .bt { margin:0; font-size:clamp(.82rem,.7rem + .6vw,1.15rem); font-weight:500; letter-spacing:.14em; color:var(--ivory); text-shadow:0 2px 8px rgba(0,0,0,.9);
        opacity:0; transform:translateY(10px); transition:opacity 1.2s ease 1s, transform 1.2s ease 1s; }
      &.show .bt { opacity:1; transform:none; }`,
  },
  victoryFov: 55,
  tilt: 0.5,
  createGem(ctx) {
    const root = new THREE.Group();
    LC.pointScale.value = ctx.pointScale.value;
    const level = { scene: root, segmentBlocked: () => false };
    const spot = { x: 0, y: 0.15, z: 0, radius: 1 };
    const out = new THREE.Vector3(-1.2, 1.4, 1.2);
    const hudTarget = (i, o) => { o.copy(out); return LC.GEM_UNIT * 0.35; };
    const gem = new LC.Gem(level, spot, Math.floor(Math.random() * 3), hudTarget);
    gem.visual.root.scale.setScalar(2.4); // le modèle original mesure ~0,43 m : agrandi pour la galerie
    gem.rune.visible = true;
    // caméra « factice » : le gem se place devant les yeux = vers le spectateur
    const cam = { position: new THREE.Vector3(0, 0.2, 2.6), quaternion: new THREE.Quaternion(), getWorldDirection(v) { return v.set(0, 0, -1); } };
    let onDone = null;
    LC.on('gem:burst', () => {}); // (bus d'événements propre à cette variante)
    return {
      group: root,
      update(t, dt) {
        LC.time.value = t; LC.pointScale.value = ctx.pointScale.value;
        const wasState = gem.state;
        gem.update(dt, t, cam, 99, 99);
        if (wasState === 'charge' && gem.state === 'fly' && onDone) { const f = onDone; onDone = null; f(); }
      },
      collect(cb) { onDone = cb; gem.collect(); },
      reset() { gem.reset(); gem.visual.root.scale.setScalar(2.4); },
    };
  },
  createVictory(ctx) {
    LC.pointScale.value = ctx.pointScale.value;
    const hudTarget = (i, o) => { o.set((i - 1) * 0.7, -0.9, -2.2); return LC.GEM_UNIT * 0.35; };
    const cam = ctx.vCam;
    cam.updateMatrixWorld(true);
    const v = new LC.Victory(cam, hudTarget);
    v.dim.visible = false;
    v.start();
    return {
      group: new THREE.Group(),
      update(t, dt) { LC.time.value = t; LC.pointScale.value = ctx.pointScale.value; v.update(dt, t); },
      dispose() { cam.remove(v.group); v.stop(); },
    };
  },
};
