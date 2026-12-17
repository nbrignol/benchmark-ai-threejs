// sonnet-5.5-medium : cristal 6 facettes (normale plate par dérivées), veines d'énergie, halo additif,
// anneau de runes, 22 étincelles en orbite. Collecte = gonflement + flash (uBoost) + explosion de points HSL + onde de choc.
// Bravo : trois gemmes en orbite (écran 2D séparé dans l'original) + pluie d'étincelles.
import * as THREE from 'three';
import { createGemObject, Fx, fxScale } from './gems.js';

const BG = 'radial-gradient(ellipse at 50% 45%, rgba(70,10,24,.78), rgba(4,3,8,.95) 72%)';

export default {
  id: 'sonnet-5.5-medium', label: 'sonnet-5.5-medium',
  bravo: {
    bg: BG,
    html: `<div class="inner"><div class="gap"></div><h1 class="bravo">Bravo&nbsp;!</h1><p class="sub">Les trois gemmes ont retrouvé leur éclat.<br>Le château perdu s'illumine à nouveau.</p></div>`,
    css: `
      & .inner { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:0 5vw; }
      & .gap { height:min(30vh,240px); }
      & .bravo { margin:4px 0 6px; font-weight:900; font-size:clamp(54px,12vw,108px); letter-spacing:.1em; text-indent:.1em;
        background:linear-gradient(180deg,#fff6e0 10%,#ffcf86 50%,#c98a3e 100%); -webkit-background-clip:text; background-clip:text; color:transparent;
        filter:drop-shadow(0 0 22px rgba(255,60,80,.55)) drop-shadow(0 4px 6px rgba(0,0,0,.7)); opacity:0; transform:scale(.7); }
      &.show .bravo { animation:sm-in 1.2s cubic-bezier(.2,1.4,.4,1) .3s forwards; }
      @keyframes sm-in { to { opacity:1; transform:none; } }
      & .sub { margin:0 0 26px; font-size:clamp(14px,2.4vw,19px); line-height:1.7; letter-spacing:.1em; color:#ffe6c4; opacity:0; }
      &.show .sub { animation:sm-fade 1.4s ease 1.1s forwards; }
      @keyframes sm-fade { to { opacity:1; } }`,
  },
  victoryFov: 38,
  createGem(ctx) {
    fxScale.value = 900 * 3.5;
    const time = { value: 0 };
    const o = createGemObject(time, Math.random() * 10, { light: false });
    const root = new THREE.Group(); root.add(o.group);
    const fx = new Fx(ctx.scene, time);
    const wp = new THREE.Vector3();
    let state = 'idle', ct = 0;
    return {
      group: root,
      update(t, dt) {
        time.value = t; fx.update(dt, ctx.camera);
        if (state === 'done') return;
        o.spin(dt, state === 'collect' ? 5 : 1);
        o.group.position.y = Math.sin(t * 1.6) * 0.12;
        o.body.rotation.z = Math.sin(t * 0.9) * 0.12;
        if (state === 'collect') {
          ct += dt;
          const k = Math.min(1, ct / 1.1), e = 1 - Math.pow(1 - k, 3);
          o.uniforms.uBoost.value = Math.sin(k * Math.PI) * 2.2;
          const s = k < 0.45 ? 1 + e * 1.1 : Math.max(0, 1.5 * (1 - (k - 0.45) / 0.55));
          o.group.scale.setScalar(Math.max(0.0001, s));
          o.group.position.y += e * 0.8;
          o.halo.material.opacity = 0.85 * (1 - k * 0.4);
          if (k >= 1) { state = 'done'; o.group.visible = false; }
        }
      },
      collect(onDone) {
        if (state !== 'idle') return;
        state = 'collect'; ct = 0;
        o.group.getWorldPosition(wp); fx.burst(wp.clone());
        setTimeout(() => onDone && onDone(), 700);
      },
      reset() { state = 'idle'; ct = 0; o.group.visible = true; o.group.scale.setScalar(1); o.uniforms.uBoost.value = 0; o.halo.material.opacity = 0.85; },
    };
  },
  createVictory() {
    fxScale.value = 900;
    const group = new THREE.Group();
    const stage = new THREE.Group(); stage.position.set(0, 0.1, -6.2); group.add(stage);
    const time = { value: 0 };
    const gems = [0, 1, 2].map((i) => {
      const o = createGemObject(time, i * 3.7, { light: false });
      o.body.scale.setScalar(1.9); o.halo.scale.setScalar(4.2); o.ring.scale.setScalar(1.9); o.sparks.scale.setScalar(1.9);
      stage.add(o.group); return o;
    });
    const N = 140, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos.set([(Math.random() - 0.5) * 9, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3], i * 3); seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; attribute float aSeed; varying float vA;
        void main(){
          vec3 p = position; p.y = mod(p.y + uTime*(0.2 + aSeed*0.5) + 2.5, 5.0) - 2.5; p.x += sin(uTime + aSeed*30.0)*0.2;
          vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
          gl_PointSize = (0.03 + aSeed*0.05) * 900.0 / -mv.z;
          vA = 0.4 + 0.6*sin(uTime*3.0 + aSeed*40.0)*0.5 + 0.3;
        }`,
      fragmentShader: `varying float vA; void main(){ float a = smoothstep(0.5,0.0,length(gl_PointCoord-0.5))*vA; gl_FragColor = vec4(vec3(1.0,0.6,0.55)*a*1.8, a); }`,
    });
    const sparks = new THREE.Points(g, m); sparks.frustumCulled = false; stage.add(sparks);
    return {
      group,
      dispose() { fxScale.value = 900 * 3.5; },
      update(t, dt) {
        time.value = t;
        const appear = Math.min(1, t * 0.8), ease = 1 - Math.pow(1 - appear, 3);
        gems.forEach((o, i) => {
          const a = t * 0.9 + (i * Math.PI * 2) / 3, r = 1.9 * ease;
          o.group.position.set(Math.sin(a) * r, Math.sin(t * 1.5 + i * 2) * 0.18 + (i === 1 ? 0.15 : 0), Math.cos(a) * r * 0.6 - 0.3);
          o.uniforms.uBoost.value = 0.35 + 0.35 * Math.sin(t * 2.2 + i * 2.1);
          o.group.scale.setScalar(Math.max(0.0001, ease)); o.spin(dt, 1.4);
        });
      },
    };
  },
};
