// opus-5.5-medium-bis : lathe 8 facettes, shader gemme (effects.js), halo + cœur sprites, étincelles en orbite GPU.
// Collecte = montée + rotation accélérée + flash, puis explosion (160 particules + anneau de choc horizontal).
// Bravo : trois gemmes qui tournent devant la caméra (depthTest off) + étincelles émises en continu.
import * as THREE from 'three';
import { Gem, createShowcase } from './gems.js';
import { Particles, POINT_SCALE } from './effects.js';

export default {
  id: 'opus-5.5-medium-bis', label: 'opus-5.5-medium-bis',
  bravo: {
    bg: 'radial-gradient(ellipse at 50% 42%, rgba(70,8,22,.75), rgba(3,2,6,.94) 72%)',
    html: `<div class="wt"><h1 class="bravo">Bravo&nbsp;!</h1><p class="ws">Les trois gemmes du château perdu brillent à nouveau.</p></div>`,
    css: `
      & .wt { position:absolute; top:9vh; left:0; right:0; text-align:center; padding:0 20px; }
      & .bravo { font-family:'Cinzel Decorative',Georgia,serif; font-weight:700; font-size:clamp(54px,11vw,120px); letter-spacing:.06em; color:#fff4ea; opacity:0;
        text-shadow:0 0 12px rgba(255,90,110,.9),0 0 40px rgba(255,30,60,.7),0 0 90px rgba(255,30,60,.45); }
      & .ws { margin-top:10px; opacity:0; font-size:clamp(15px,2vw,20px); letter-spacing:.06em; color:#f0dccf; text-shadow:0 2px 8px #000; }
      &.show .bravo { animation:ob-in 1.4s cubic-bezier(.2,1.3,.3,1) forwards; }
      &.show .ws { animation:ob-up 1.2s ease .6s forwards; }
      @keyframes ob-in { 0% { opacity:0; transform:scale(.4); letter-spacing:.5em; } 100% { opacity:1; transform:scale(1); letter-spacing:.06em; } }
      @keyframes ob-up { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:none; } }`,
  },
  victoryFov: 60,
  createGem(ctx) {
    POINT_SCALE.value = ctx.pointScale.value;
    const root = new THREE.Group();
    const particles = new Particles(600);
    ctx.scene.add(particles.points); // les particules sont émises en coordonnées monde
    const gem = new Gem(root, particles, { pos: new THREE.Vector3(0, 0, 0) }, Math.floor(Math.random() * 6));
    gem.light.intensity = 0; gem.light.visible = false;
    return {
      group: root,
      update(t, dt) { POINT_SCALE.value = ctx.pointScale.value; gem.update(dt, t, ctx.camera); particles.update(dt); gem.light.intensity = 0; },
      collect(onDone) { gem.collect(onDone); },
      reset() { gem.reset(); gem.light.intensity = 0; },
    };
  },
  createVictory(ctx) {
    const group = new THREE.Group();
    const showcase = createShowcase();
    const particles = new Particles(400);
    particles.points.material.depthTest = false;
    group.add(showcase.group, particles.points);
    showcase.start(0);
    return {
      group,
      update(t, dt) { POINT_SCALE.value = ctx.pointScale.value; showcase.update(t, dt, particles); particles.update(dt); },
    };
  },
};
