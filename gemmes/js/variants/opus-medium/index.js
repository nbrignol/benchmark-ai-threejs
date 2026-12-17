// opus-5.5-medium : gemme « brillant » en lathe 8 facettes, shader facetté (dérivées écran), halo sprite,
// 22 étincelles en orbite, collecte = montée + rotation accélérée + implosion + Burst de points.
import * as THREE from 'three';
import { Gem, Burst, burstScale } from './gems.js';
import { glowTexture } from './textures.js';

const BG = 'radial-gradient(ellipse at 50% 40%, rgba(60,10,20,.75), rgba(5,3,8,.92) 70%)';
const backOut = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

export default {
  id: 'opus-5.5-medium', label: 'opus-5.5-medium',
  bravo: {
    bg: BG,
    html: `<div class="vc"><h1 class="bravo">Bravo&nbsp;!</h1><p>Les trois gemmes du château perdu brillent à nouveau.</p></div>`,
    css: `
      & .vc { position:absolute; left:0; right:0; bottom:9vh; text-align:center; display:flex; flex-direction:column; align-items:center; gap:2.2vh; padding:0 5vw; }
      & .bravo { font-family:'Cinzel Decorative',Georgia,serif; font-weight:900; font-size:clamp(56px,11vw,128px); line-height:1; letter-spacing:.04em;
        background:linear-gradient(180deg,#fff6e0 10%,#ffc46b 55%,#d0632c 100%); -webkit-background-clip:text; background-clip:text; color:transparent;
        filter:drop-shadow(0 0 18px rgba(255,120,60,.55)) drop-shadow(0 4px 2px rgba(0,0,0,.7));
        transform:scale(.6); opacity:0; transition:transform 1.3s cubic-bezier(.2,1.6,.4,1) .5s, opacity 1s ease .5s; }
      & p { font-size:clamp(14px,2vw,20px); color:#ffe3cf; letter-spacing:.06em; opacity:0; transition:opacity 1.2s ease 1.3s; }
      &.show .bravo { transform:none; opacity:1; } &.show p { opacity:1; }`,
  },
  createGem(ctx) {
    burstScale.value = 300 * ctx.pr * 3.5;
    const root = new THREE.Group();
    const gem = new Gem({ withLight: false, pixelScale: 300 * ctx.pr * 3.5 });
    root.add(gem.group);
    return {
      group: root,
      update(t, dt) { gem.update(t, dt, root); },
      collect(onDone) { gem.collect(onDone); },
      reset() {
        gem.state = 'idle'; gem.ct = 0; gem.burst = null;
        gem.group.visible = true; gem.group.position.set(0, 0, 0);
        gem.spin.visible = true; gem.sparks.visible = true; gem.spin.scale.setScalar(1); gem.sparks.scale.setScalar(1);
        gem.uniforms.uGlow.value = 1.25; gem.halo.material.opacity = 0.8; gem.halo.scale.setScalar(1.5);
      },
    };
  },
  createVictory(ctx) {
    burstScale.value = 300 * ctx.pr;
    const group = new THREE.Group();
    group.position.set(0, -0.3, -6);
    const gems = [0, 1, 2].map(() => { const g = new Gem({ withLight: false, pixelScale: 300 * ctx.pr }); g.group.scale.setScalar(0); group.add(g.group); return g; });
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,90,90,0.9)', 'rgba(255,40,60,0.2)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    aura.scale.setScalar(6); aura.position.set(0, 0.9, -1); group.add(aura);
    const N = 160, pos = new Float32Array(N * 3), spd = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos.set([(Math.random() - 0.5) * 8, Math.random() * 6 - 3, (Math.random() - 0.5) * 3], i * 3); spd[i] = 0.3 + Math.random() * 0.7; }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const embers = new THREE.Points(eg, new THREE.PointsMaterial({ size: 0.06, color: '#ff8a6a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, map: glowTexture(), sizeAttenuation: true }));
    group.add(embers);
    let burstsDone = 0; const bursts = [];
    return {
      group,
      dispose() { burstScale.value = 300 * ctx.pr * 3.5; },
      update(t, dt) {
        aura.material.opacity = Math.min(1, t / 2) * (0.55 + Math.sin(t * 2) * 0.1);
        gems.forEach((g, i) => {
          const appear = THREE.MathUtils.clamp((t - 0.4 - i * 0.35) / 0.6, 0, 1);
          const s = appear < 1 ? backOut(appear) : 1;
          const a = t * 0.6 + (i * Math.PI * 2) / 3;
          g.update(t, dt, group);
          g.group.position.set(Math.sin(a) * 1.5, 1.25 + Math.sin(t * 1.7 + i * 2) * 0.18, Math.cos(a) * 0.7);
          g.group.scale.setScalar(s * 1.25);
          g.spin.rotation.y = t * 1.5 + i;
          if (appear > 0 && burstsDone <= i) { burstsDone++; bursts.push(new Burst(group, g.group.position.clone(), { count: 90, speed: 2.4 })); }
        });
        for (let i = bursts.length - 1; i >= 0; i--) if (!bursts[i].update(dt)) bursts.splice(i, 1);
        if (Math.floor(t / 2.5) > Math.floor((t - dt) / 2.5) && t > 2) {
          const g = gems[Math.floor(Math.random() * 3)];
          bursts.push(new Burst(group, g.group.position.clone(), { count: 50, speed: 1.6, color: new THREE.Color(1, 0.6, 0.3) }));
        }
        const p = eg.attributes.position;
        for (let i = 0; i < N; i++) { let y = p.getY(i) + spd[i] * dt; if (y > 3.5) y = -3; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * 0.002); }
        p.needsUpdate = true;
      },
    };
  },
};
