// haiku-5.5-medium : octaèdre étiré (0.85×1.35), shader simple (facettes + bande + fresnel + étincelles de grain),
// halo sprite, sillage d'étincelles. Collecte = gonflement + rotation + flash, burst (rubis + or), puis la gemme file
// vers le HUD en rétrécissant. Bravo : 3 gemmes alignées + bursts aléatoires, texte or avec shimmer.
import * as THREE from 'three';
import { Particles, burst, createGem, animateGem } from './gems.js';

const RUBY_SOFT = new THREE.Color(1.0, 0.35, 0.4);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);

export default {
  id: 'haiku-5.5-medium', label: 'haiku-5.5-medium',
  bravo: {
    bg: 'radial-gradient(ellipse at center, rgba(40,10,15,.8), rgba(0,0,0,.94))',
    html: `<div class="c"><div class="gap"></div><div class="bravo-text">Bravo</div><p class="bravo-sub">Les trois gemmes sont à vous. Le château retrouve un peu de sa lumière.</p></div>`,
    css: `
      & .c { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:20px; text-align:center; }
      & .gap { height:min(34vh,280px); }
      & .bravo-text { font-size:clamp(64px,14vw,160px); font-weight:900; letter-spacing:.08em; line-height:1.1;
        background:linear-gradient(90deg,#8a5a1c,#ffe08a,#fff3c4,#ffe08a,#8a5a1c); background-size:250% 100%; -webkit-background-clip:text; background-clip:text; color:transparent;
        filter:drop-shadow(0 4px 20px rgba(255,160,80,.35)); opacity:0; }
      &.show .bravo-text { opacity:1; animation:hk-shimmer 3s linear infinite, hk-in 1.2s cubic-bezier(.2,1.4,.4,1) both; }
      @keyframes hk-shimmer { from { background-position:0% 0; } to { background-position:250% 0; } }
      @keyframes hk-in { from { transform:scale(.4); opacity:0; } to { transform:scale(1); opacity:1; } }
      & .bravo-sub { margin-top:8px; max-width:560px; font-size:clamp(14px,2vw,20px); opacity:0; transition:opacity 1.2s ease 1s; }
      &.show .bravo-sub { opacity:.85; }`,
  },
  victoryFov: 38,
  createGem(ctx) {
    const root = new THREE.Group();
    const particles = new Particles(root, 700);
    particles.points.material.size = 0.18 * 3.8;
    const g = createGem(new THREE.Vector3(0, 0, 0));
    g.light.intensity = 0; g.light.visible = false;
    root.add(g.group);
    const target = new THREE.Vector3(-0.2, 0.2, 2.6);
    let onDone = null, spark = 0;
    return {
      group: root,
      update(t, dt) {
        particles.update(dt);
        g.light.intensity = 0;
        if (g.state === 'idle') {
          animateGem(g, t, dt); g.light.intensity = 0;
          spark += dt;
          while (spark > 0.06) {
            spark -= 0.06;
            const p = g.group.position.clone().add(new THREE.Vector3((Math.random() - .5) * .7, (Math.random() - .5) * .7, (Math.random() - .5) * .7));
            particles.emit(p, new THREE.Vector3((Math.random() - .5) * .3, .1 + Math.random() * .25, (Math.random() - .5) * .3), 0.8, RUBY_SOFT);
          }
        } else if (g.state === 'collect') {
          g.ct += dt; g.mat.uniforms.uTime.value = t;
          const T1 = 0.35, T2 = 1.5;
          if (g.ct < T1) {
            const k = easeOut(g.ct / T1);
            g.group.scale.setScalar(1 + 0.4 * k); g.group.position.y = g.base.y + 0.5 * k;
            g.mat.uniforms.uCollect.value = k; g.mesh.rotation.y += dt * 12;
            return;
          }
          if (!g.burst) { g.burst = true; g.p0.copy(g.group.position); burst(particles, g.group.position, 60); onDone && onDone(); }
          const k = Math.min((g.ct - T1) / (T2 - T1), 1), e = k * k * k;
          g.group.position.lerpVectors(g.p0, target, e);
          g.group.scale.setScalar(1.4 * (1 - e) + 0.02);
          g.mesh.rotation.y += dt * 14; g.mat.uniforms.uCollect.value = 1 - e; g.halo.material.opacity = 0.6 * (1 - e);
          if (k >= 1) { g.state = 'done'; g.group.visible = false; }
        }
      },
      collect(cb) { if (g.state !== 'idle') return; g.state = 'collect'; g.ct = 0; g.burst = false; g.p0 = g.group.position.clone(); onDone = cb; },
      reset() { g.state = 'idle'; g.group.visible = true; g.group.scale.setScalar(1); g.group.position.copy(g.home); g.mat.uniforms.uCollect.value = 0; g.ct = 0; g.burst = false; },
    };
  },
  createVictory() {
    const group = new THREE.Group();
    const stage = new THREE.Group(); stage.position.set(0, 0.55, -7.5); group.add(stage);
    const particles = new Particles(stage, 500);
    particles.points.material.size = 0.18 * 1.3;
    const gems = [-2.3, 0, 2.3].map((x) => { const g = createGem(new THREE.Vector3(x, 0, 0)); g.light.visible = false; g.group.scale.setScalar(1.25); stage.add(g.group); return g; });
    let bt = 0;
    return {
      group,
      update(t, dt) {
        for (const g of gems) animateGem(g, t, dt);
        bt -= dt;
        if (bt <= 0) { bt = 0.5; burst(particles, gems[Math.floor(Math.random() * 3)].group.position, 20); }
        particles.update(dt);
      },
    };
  },
};
