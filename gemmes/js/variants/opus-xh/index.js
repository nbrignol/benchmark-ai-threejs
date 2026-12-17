// opus-5.5-extra-high : gemme taille « brillant » dessinée à la main (triangles, 8 facettes), shader ruby (lumière interne, bande qui monte,
// scintillement facette par facette), halo, étincelles GPU en étoiles, cercle runique + colonne de lumière + onde de choc.
// Collecte = montée + charge, puis aspirée en spirale vers le joueur, explosion (SparkPool GPU + anneau au sol).
// Bravo : 3 gemmes en rangée qui dansent en vague sur un fond de rayons (starburst), pluie d'étincelles ; titre lettre par lettre.
import * as THREE from 'three';
import { loadClassic } from '../../common.js';

let LC = null;

export default {
  id: 'opus-5.5-extra-high', label: 'opus-5.5-extra-high',
  async init() { LC = await loadClassic(import.meta.url, ['core.js', 'shaders.js', 'gems.js']); },
  bravo: {
    bg: 'radial-gradient(ellipse at 50% 45%, rgba(70,8,22,.55), rgba(4,2,8,.9) 75%)',
    html: `<div class="vs"><h1 class="bravo" aria-label="Bravo !"><span>B</span><span>r</span><span>a</span><span>v</span><span>o</span><span class="excl">&nbsp;!</span></h1>
      <p class="sub">Les trois gemmes du château perdu brillent à nouveau.</p></div>`,
    css: `
      & .vs { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:space-between; padding:9vh 4vw 12vh; }
      & .bravo { margin:0; font-weight:900; font-size:clamp(64px,13vw,150px); line-height:1; letter-spacing:.04em; display:flex;
        font-family:'Cinzel Decorative','Cinzel',Georgia,serif; filter:drop-shadow(0 0 22px rgba(255,60,90,.55)) drop-shadow(0 6px 10px rgba(0,0,0,.6)); }
      & .bravo span { display:inline-block; background:linear-gradient(180deg,#fff 0%,#ffe9c4 38%,#ffb36b 70%,#ff5a62 100%); -webkit-background-clip:text; background-clip:text; color:transparent;
        opacity:0; transform:translateY(40px) scale(.4) rotate(-12deg); }
      & .bravo .excl { white-space:pre; }
      &.show .bravo span { animation:xh-in 1s cubic-bezier(.2,1.5,.35,1) forwards, xh-float 3.2s ease-in-out 1.2s infinite; }
      &.show .bravo span:nth-child(1) { animation-delay:.15s,1.35s; } &.show .bravo span:nth-child(2) { animation-delay:.25s,1.55s; }
      &.show .bravo span:nth-child(3) { animation-delay:.35s,1.75s; } &.show .bravo span:nth-child(4) { animation-delay:.45s,1.95s; }
      &.show .bravo span:nth-child(5) { animation-delay:.55s,2.15s; } &.show .bravo span:nth-child(6) { animation-delay:.65s,2.35s; }
      @keyframes xh-in { 0% { opacity:0; transform:translateY(40px) scale(.4) rotate(-12deg); } 100% { opacity:1; transform:none; } }
      @keyframes xh-float { 0%,100% { transform:translateY(0); } 50% { transform:translateY(-7px); } }
      & .sub { margin:0; font-size:clamp(14px,2vw,20px); letter-spacing:.08em; color:#f7e7d0; text-align:center; text-shadow:0 2px 10px rgba(0,0,0,.9); opacity:0; transform:translateY(10px); }
      &.show .sub { animation:xh-rise 1s ease 1.3s forwards; }
      @keyframes xh-rise { to { opacity:1; transform:none; } }`,
  },
  victoryFov: 40,
  tilt: 0.5,
  createGem(ctx) {
    LC.pointScale.value = ctx.pointScale.value;
    const root = new THREE.Group();
    const sparks = new LC.SparkPool(root, 500);
    const gem = new LC.Gem({ scene: root, x: 0, z: 0, y: 0.75, radius: 1, seed: Math.random() * 20, sparks, floorY: -0.75 });
    gem.light.intensity = 0; gem.light.visible = false; gem.lightBase = 0;
    const cam = { position: new THREE.Vector3(0, 0.9, 3), quaternion: new THREE.Quaternion() };
    return {
      group: root,
      update(t, dt) { LC.pointScale.value = ctx.pointScale.value; sparks.update(t); gem.update(t, dt); gem.light.intensity = 0; },
      collect(cb) { gem.collect(cam, { onBurst: cb }); },
      reset() { gem.reset(); gem.light.intensity = 0; sparks.clear(); },
    };
  },
  createVictory(ctx) {
    LC.pointScale.value = ctx.pointScale.value;
    const v = new LC.Victory();
    v.resize(ctx.aspect);
    v.start(0);
    const group = new THREE.Group();
    // la scène de victoire d'origine a sa propre caméra à l'origine : on reprend simplement ses objets
    for (const c of [...v.scene.children]) group.add(c);
    return {
      group,
      update(t, dt) { LC.pointScale.value = ctx.pointScale.value; v.update(t, dt); },
    };
  },
};
