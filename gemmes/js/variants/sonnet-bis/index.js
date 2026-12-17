// sonnet-5.5-medium-bis : lathe 6 facettes aplati, shader à tourbillon 3D (bruit) + spéculaire + étincelles de grain, halo, 14 points en orbite (CPU).
// Collecte = flash plein écran + 90 étincelles + la gemme file en arc vers le compteur du HUD en rétrécissant.
// Bravo : 3 gemmes devant la caméra qui apparaissent en rebond et tournent, pluie d'étincelles ; titre or.
import * as THREE from 'three';
import { makeGem, updateGem, Sparks } from './gems.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

export default {
  id: 'sonnet-5.5-medium-bis', label: 'sonnet-5.5-medium-bis',
  bravo: {
    bg: 'radial-gradient(ellipse at 50% 40%, rgba(60,10,25,.6), rgba(5,3,10,.92) 85%)',
    html: `<div class="w"><h2>Bravo !</h2><p>Les trois gemmes de la cité perdue brillent à nouveau</p></div>`,
    css: `
      & .w { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; padding-bottom:20vh; }
      & h2 { margin:0; font-size:clamp(56px,13vw,128px); font-weight:900; letter-spacing:.08em;
        background:linear-gradient(180deg,#fff6d0 0%,#ffcf6a 50%,#b87420 100%); -webkit-background-clip:text; background-clip:text; color:transparent;
        filter:drop-shadow(0 4px 0 rgba(60,25,0,.8)) drop-shadow(0 0 24px rgba(255,170,60,.55));
        transform:scale(.6); opacity:0; transition:transform 1.1s cubic-bezier(.2,1.5,.4,1) .5s, opacity .8s ease .5s; }
      &.show h2 { transform:none; opacity:1; }
      & p { margin:6px 16px 24px; font-size:clamp(14px,3vw,20px); letter-spacing:.14em; color:#f2e6cb; text-align:center; text-shadow:0 2px 8px #000; }`,
  },
  victoryFov: 60,
  createGem(ctx) {
    const root = new THREE.Group();
    const g = makeGem({ light: false });
    root.add(g);
    g.userData.orbit.material.size = 0.35; // points plus gros : la caméra de galerie est plus loin que celle du jeu
    const sparks = new Sparks(400, 0.12 * 3.5);
    ctx.scene.add(sparks.points); // étincelles émises en coordonnées monde
    const wp = new THREE.Vector3();
    let state = 'idle', t0 = 0, T = 0, from = new THREE.Vector3(), onDone = null;
    const target = new THREE.Vector3(-1.5, 1.8, 0.5);
    return {
      group: root,
      update(t, dt) {
        T = t; sparks.update(dt);
        if (state === 'idle') { g.position.y = Math.sin(t * 1.6 + g.userData.phase) * 0.14; updateGem(g, t); }
        else if (state === 'flying') {
          const k = clamp((t - t0) / 0.95, 0, 1), e = k * k * k;
          g.position.lerpVectors(from, target, e); g.position.y += Math.sin(k * Math.PI) * 0.9;
          g.scale.setScalar(1 - 0.85 * e);
          g.userData.mat.uniforms.uBoost.value = 0.6 * (1 - k) + 0.4;
          updateGem(g, t * 3); g.userData.mesh.rotation.y += 0.3;
          if (Math.random() < 0.8) { g.getWorldPosition(wp); sparks.emit(wp, 2, 0xff5068, 0.8, 0, 0.3); }
          if (k >= 1) { state = 'done'; g.visible = false; g.getWorldPosition(wp); }
        }
      },
      collect(cb) {
        if (state !== 'idle') return;
        state = 'flying'; t0 = T; from.copy(g.position); onDone = cb;
        g.getWorldPosition(wp); sparks.emit(wp, 90, 0xff3a55, 3.2, 1.2); sparks.emit(wp, 30, 0xffd0d8, 5, 0.5);
        setTimeout(() => cb && cb(), 900);
      },
      reset() { state = 'idle'; g.visible = true; g.scale.setScalar(1); g.position.set(0, 0, 0); g.userData.mat.uniforms.uBoost.value = 0; },
    };
  },
  createVictory(ctx) {
    const group = new THREE.Group();
    const sparks = new Sparks(300, 0.12);
    group.add(sparks.points);
    const d = 2.6;
    const gems = [0, 1, 2].map(() => { const g = makeGem({ light: false }); group.add(g); return g; });
    return {
      group,
      update(t, dt) {
        const k = clamp(t / 1.4, 0, 1);
        const visH = 2 * Math.tan(THREE.MathUtils.degToRad(ctx.vCam.fov / 2)) * d, visW = visH * ctx.aspect;
        const spacing = Math.min(1.25, visW * 0.3), sc = Math.min(1.5, visW * 0.3);
        gems.forEach((g, i) => {
          const e = easeOutBack(clamp(k * 1.3 - i * 0.12, 0, 1));
          g.position.set((i - 1) * spacing, visH * 0.15 + (i === 1 ? 0.25 : 0) + Math.sin(t * 1.8 + i * 1.7) * 0.1, -d);
          g.scale.setScalar(Math.max(0.0001, sc * e));
          updateGem(g, t + i * 0.7);
          g.userData.mesh.rotation.y = t * 1.1 + i * 2;
          g.userData.halo.scale.setScalar(1.7 + 0.3 * Math.sin(t * 3 + i));
        });
        if (Math.random() < 0.55) sparks.emit(new THREE.Vector3((Math.random() - 0.5) * visW * 0.9, visH * (0.15 + (Math.random() - 0.3) * 0.5), -d), 3, Math.random() < 0.5 ? 0xff4a60 : 0xffd27a, 0.9, 0.4, 0.5);
        sparks.update(dt);
      },
    };
  },
};
