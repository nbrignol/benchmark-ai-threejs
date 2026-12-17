// astra-6.3-high : rubis taillé à la main (3 anneaux de facettes, arêtes lumineuses via coordonnées barycentriques + fwidth, bande de lumière qui balaie),
// 2 halos billboard, 39 étincelles montantes, sceau runique au sol. Collecte = la gemme monte en tournant à 13 rad/s en rétrécissant,
// éclat + 46 éclats octaédriques projetés. Bravo : 3 rubis agrandis sur fond nocturne, poussière d'or montante, 2 grands halos.
import * as THREE from 'three';
import { ruby, seal, burst } from './magic.js';
import { sparks, glow } from './fire.js';
import { time, V } from './stone.js';

export default {
  id: 'astra-6.3-high', label: 'astra-6.3-high',
  bravo: {
    bg: 'radial-gradient(ellipse at 50% 45%, rgba(40,20,70,.55), rgba(11,11,33,.93) 75%)',
    html: `<div class="w"><h2>Bravo</h2><p>Les trois gemmes sont réunies</p></div>`,
    css: `
      & .w { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; animation:ah-appear .65s ease-out; font-family:Georgia,serif; }
      & h2 { position:absolute; bottom:62%; font-size:min(16vw,14vh); margin:0; text-transform:uppercase; letter-spacing:.05em; text-shadow:0 3px 0 #a96a41,0 5px 30px #f4874255; color:#fff4d7; }
      & p { position:absolute; top:62%; margin:1vh 0; font-size:clamp(17px,3vh,28px); color:#ffdf9a; }
      @keyframes ah-appear { from { opacity:0; } to { opacity:1; } }`,
  },
  victoryFov: 60,
  tilt: 0.45,
  createGem() {
    const root = new THREE.Group();
    const jewel = ruby(); root.add(jewel);
    const circle = seal(); circle.position.y = -0.95; root.add(circle);
    const home = 0;
    let taken = 0, now = 0, explode = null, cb = null, fired = false;
    const ph = Math.random() * 5;
    return {
      group: root,
      update(t, dt) {
        time.value = t; now = t;
        if (taken) {
          const u = Math.min((t - taken) / 0.8, 1);
          if (explode) explode(u);
          if (!jewel.visible) return;
          jewel.scale.setScalar((1 - u) ** 3); jewel.position.y = home + u * 1.3; jewel.rotation.y += dt * 13;
          if (u > 0.2 && !fired) { fired = true; cb && cb(); }
          jewel.visible = u < 1;
          return;
        }
        const a = t * 1.44 + ph;
        jewel.rotation.set(0.09 * Math.sin(a), a, 0.09 * Math.cos(a));
        jewel.position.y = home + 0.115 * Math.sin(t * 2.6 + ph);
        circle.rotation.y = -a * 0.46;
      },
      collect(c) { if (taken) return; taken = now || 0.001; cb = c; fired = false; circle.visible = false; explode = burst(root, V(0, 0, 0)); },
      reset() { taken = 0; jewel.visible = true; jewel.scale.setScalar(1); jewel.position.y = home; circle.visible = true; if (explode) explode(1); explode = null; },
    };
  },
  createVictory() {
    const group = new THREE.Group();
    const stage = new THREE.Group(); stage.position.z = -10; group.add(stage);
    const gems = [0, 1, 2].map(() => { const j = ruby(); stage.add(j); return j; });
    const dust = sparks(412, 9, 13, [1, 0.67, 0.29], 36, 0.51); dust.position.set(0, -6, 0); stage.add(dust);
    const g1 = glow(V(0, 0, -1), 17, [0.31, 0.21, 0.56], 0.86), g2 = glow(V(0, 0, -2), 9, [0.48, 0.045, 0.075], 0.62);
    stage.add(g1, g2);
    return {
      group,
      update(t) {
        time.value = t;
        const k = Math.min(1, (innerWidth / innerHeight) * 1.1);
        gems.forEach((g, i) => {
          const f = Math.min(1, Math.max(0, (t - 0.11 * i) * 1.46)), pop = 1 - (1 - f) ** 3;
          g.position.set((i - 1) * 1.77 * k * pop, 0.08 + Math.sin(2 * t + i) * 0.086 + (1 - (i % 2)) * 0.15 - (1 - pop) * 2, 0);
          g.scale.setScalar(Math.max(0.0001, k * pop * (i === 1 ? 1.52 : 1.13)));
          g.rotation.set(0.06 * Math.sin(t + i), t * 1.42 + i, (1 - i) * 0.18);
        });
      },
    };
  },
};
