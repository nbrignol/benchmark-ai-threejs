// opus-5.5-high : gemme lathe 8 facettes, shader fbm « réfraction » + veines + facettes qui scintillent,
// halo, étincelles GPU en orbite, cercle runique au sol. Collecte = la gemme vient vers le joueur, spirale,
// implosion puis explosion (ParticleSystem + onde de choc). Bravo : 3 gemmes trophée sur orbite + cercle runique.
import * as THREE from 'three';
import { Gem, createTrophyGem, createRuneCircle, pointScale } from './gems.js';
import { ParticleSystem, emitGemBurst, Shockwaves } from './fx.js';

const BG = 'radial-gradient(ellipse at 50% 52%, rgba(40,8,20,0.35) 20%, rgba(8,4,10,0.85) 75%)';
const SPARKS = Array.from({ length: 36 }, () => {
  const sz = 3 + Math.random() * 5;
  return `<i class="spark" style="left:${Math.random() * 100}%;animation-duration:${4 + Math.random() * 5}s;animation-delay:${-Math.random() * 8}s;--dx:${(Math.random() - 0.5) * 120}px;width:${sz}px;height:${sz}px${Math.random() < 0.4 ? ';box-shadow:0 0 8px 2px rgba(255,200,120,0.9)' : ''}"></i>`;
}).join('');

export default {
  id: 'opus-5.5-high', label: 'opus-5.5-high',
  bravo: {
    bg: BG,
    html: `<div class="sparkles">${SPARKS}</div><div class="vtop"><h1 class="bravo">Bravo&nbsp;!</h1><p class="sub">Les trois gemmes du château perdu brillent à nouveau.</p></div>`,
    css: `
      & { opacity:0; transition:opacity 1.2s ease; } &.show { opacity:1; }
      & .vtop { position:absolute; top:max(9vh,50px); left:0; right:0; text-align:center; }
      & .bravo { font-family:'Cinzel Decorative','Cinzel',Georgia,serif; font-weight:900; font-size:clamp(58px,13vw,150px); line-height:1.1; letter-spacing:.04em; padding:0 .2em;
        background:linear-gradient(180deg,#fffaf0 0%,#ffe3a8 45%,#e0a24e 70%,#fff0c8 100%); -webkit-background-clip:text; background-clip:text; color:transparent;
        filter:drop-shadow(0 0 18px rgba(255,160,80,.55)) drop-shadow(0 0 40px rgba(255,40,90,.45)); transform:scale(.6); opacity:0; }
      &.show .bravo { animation:oh-in 1.4s cubic-bezier(.2,1.4,.3,1) .3s forwards, oh-breathe 3.5s ease-in-out 1.8s infinite; }
      @keyframes oh-in { 0% { transform:scale(.6); opacity:0; letter-spacing:.5em; } 100% { transform:scale(1); opacity:1; letter-spacing:.04em; } }
      @keyframes oh-breathe { 0%,100% { transform:scale(1); } 50% { transform:scale(1.035); } }
      & .sub { margin-top:14px; font-size:clamp(13px,2vw,19px); letter-spacing:.1em; color:rgba(255,240,225,.85); opacity:0; transition:opacity 1.2s ease 1.2s; }
      &.show .sub { opacity:1; }
      & .sparkles { position:absolute; inset:0; overflow:hidden; }
      & .spark { position:absolute; top:-10px; width:6px; height:6px; background:#fff; transform:rotate(45deg); border-radius:1px;
        box-shadow:0 0 8px 2px rgba(255,120,150,.9); animation:oh-fall linear infinite; opacity:.9; }
      @keyframes oh-fall { 0% { transform:translate3d(0,-5vh,0) rotate(45deg) scale(1); opacity:0; } 10% { opacity:1; }
        100% { transform:translate3d(var(--dx,0px),105vh,0) rotate(405deg) scale(.4); opacity:0; } }`,
  },
  victoryFov: 70,
  tilt: 0.5,
  createGem(ctx) {
    pointScale.value = ctx.pointScale.value;
    const root = new THREE.Group();
    const gem = new Gem({ light: false, ring: true, sparkles: true, hover: 0.2 });
    root.add(gem.root);
    const ps = new ParticleSystem(500); root.add(ps.points);
    const shock = new Shockwaves(root);
    const anchor = new THREE.Vector3(0, 0.55, 2.4);
    const tmp = new THREE.Vector3();
    return {
      group: root,
      update(t, dt) { pointScale.value = ctx.pointScale.value; gem.update(t, dt); ps.update(dt); shock.update(dt); },
      collect(onDone) {
        gem.collect((p) => {
          tmp.copy(p); root.worldToLocal(tmp);
          emitGemBurst(ps, tmp); shock.spawn(tmp, 0xff3a6a, 4.5, 0.75);
          onDone && onDone();
        }, () => anchor);
      },
      reset() { gem.reset(); },
    };
  },
  createVictory(ctx) {
    const group = new THREE.Group();
    const stage = new THREE.Group(); stage.position.set(0, -0.05, -2.8); group.add(stage);
    const circle = createRuneCircle(); circle.rotation.set(0, 0, 0); circle.position.set(0, 0, -0.9); circle.scale.setScalar(1.25);
    circle.material.uniforms.uOpacity.value = 0; stage.add(circle);
    const gems = [0, 1, 2].map(() => { const g = createTrophyGem(); g.root.scale.setScalar(0.0001); stage.add(g.root); return g; });
    const ps = new ParticleSystem(300); stage.add(ps.points);
    let acc = 0;
    return {
      group,
      update(t, dt) {
        pointScale.value = ctx.pointScale.value;
        circle.material.uniforms.uOpacity.value = Math.min(0.55, Math.max(0, (t - 0.6) * 0.5));
        circle.material.uniforms.uTime.value = t; circle.rotation.z = t * 0.15;
        const asp = ctx.aspect;
        const R = Math.min(0.95, Math.tan(THREE.MathUtils.degToRad(35)) * 2.8 * asp * 0.62);
        const gemScale = Math.min(1.25, R * 1.4);
        gems.forEach((g, i) => {
          const appear = THREE.MathUtils.clamp((t - 0.5 - i * 0.3) / 0.9, 0, 1);
          const el = appear === 0 ? 0 : appear === 1 ? 1 : Math.pow(2, -10 * appear) * Math.sin((appear * 10 - 0.75) * (2 * Math.PI) / 3) + 1;
          const a = (i / 3) * Math.PI * 2 + t * 0.55 + Math.PI / 2;
          g.root.position.set(Math.cos(a) * R, Math.sin(t * 1.4 + i * 2) * 0.08 + Math.sin(a) * 0.12, Math.sin(a) * R * 0.45);
          g.root.scale.setScalar(Math.max(0.0001, el * gemScale));
          g.update(t, dt); g.spin.rotation.y += dt * 1.2;
          g.material.uniforms.uGlow.value = 1.15 + Math.sin(t * 3 + i) * 0.15;
          if (appear > 0 && !g._burst) {
            g._burst = true; const p = g.root.position.clone();
            for (let k = 0; k < 40; k++) {
              const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(0.8 + Math.random() * 1.6);
              ps.emit(p, dir, new THREE.Color(2.2, 0.5 + Math.random() * 0.6, 0.8), 0.03 + Math.random() * 0.04, 0.8 + Math.random() * 0.8, 2.2, 0.3);
            }
          }
        });
        acc += dt * 26;
        while (acc > 1) {
          acc -= 1; const g = gems[(Math.random() * 3) | 0];
          const p = g.root.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 0));
          ps.emit(p, new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.3 + Math.random() * 0.5, 0), new THREE.Color(2.0, 0.7, 0.9), 0.02 + Math.random() * 0.025, 1 + Math.random(), 0.8, 0.2);
        }
        ps.update(dt);
      },
    };
  },
};
