// fable-5.2-medium : lathe 6 facettes, shader « réfraction » par facette (sinus sur le vecteur réfléchi + cœur pulsé),
// halo en quad GLSL à rayons, 26 étincelles et burst de 70 points entièrement calculés dans le vertex shader, cercle runique au sol.
// Collecte = la gemme file vers les yeux en tournant de plus en plus vite et rétrécit ; burst GPU ; flash de gain.
// Bravo : 3 gemmes en arc avec rebond (outBack) + fontaine d'étincelles ; titre lettre par lettre.
// (code extrait de fable-5.2-medium/game.js l.11-125 et 330-440, rendu en module autonome)
import * as THREE from 'three';

const V3 = THREE.Vector3;
let _s = 20261217;
const rand = () => { _s |= 0; _s = _s + 0x6D2B79F5 | 0; let t = Math.imul(_s ^ _s >>> 15, 1 | _s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rr = (a, b) => a + rand() * (b - a);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => t * t * (3 - 2 * t);
const outBack = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const TIME = { value: 0 };
const PSCALE = { value: 600 };

function ptsMat(body, rgb) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uScale: PSCALE, uT: { value: 0 }, uA: { value: 1 }, uColor: { value: new THREE.Color(...rgb) } },
    vertexShader: `attribute float aSeed; uniform float uTime, uScale, uT, uA; varying float vAlpha;
      void main(){ vec3 p = position; float size = 0.05; vAlpha = 1.0; float s = aSeed;
        ${body}
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uScale / max(0.1, -mv.z); }`,
    fragmentShader: `uniform vec3 uColor; varying float vAlpha;
      void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(uColor * a * a * vAlpha, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
}
function points(n, mat, posFn) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = posFn ? posFn(i) : [0, 0, 0]; pos.set(p, i * 3); seed[i] = rand(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const o = new THREE.Points(g, mat); o.frustumCulled = false; return o;
}
const sparkBody = `
  float a = s * 44.0 + uTime * (0.5 + s);
  float r = 0.32 + 0.3 * fract(s * 13.0);
  p = vec3(cos(a) * r, sin(uTime * (0.8 + s * 1.6) + s * 30.0) * 0.38, sin(a) * r) * uA;
  float tw = pow(0.5 + 0.5 * sin(uTime * (3.0 + 5.0 * fract(s * 5.0)) + s * 90.0), 3.0);
  size = (0.03 + 0.07 * tw) * uA; vAlpha = 0.25 + tw;`;
const burstBody = `
  float e = 1.0 - pow(1.0 - uT, 3.0);
  p = position * e * (0.9 + s * 1.6); p.y += 0.5 * e - 1.4 * uT * uT * s;
  size = (0.05 + 0.1 * s) * (1.0 - uT); vAlpha = 1.0 - uT * uT;`;

const gemGeo = new THREE.LatheGeometry([[.001, -.42], [.27, .06], [.17, .24], [.001, .24]].map((p) => new THREE.Vector2(...p)), 6);
gemGeo.translate(0, .06, 0);
function gemMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uGain: { value: 1 } },
    vertexShader: `varying vec3 vView, vObj;
      void main(){ vObj = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vView = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uGain; varying vec3 vView, vObj;
      void main(){
        vec3 N = normalize(cross(dFdx(vView), dFdy(vView)));
        vec3 V = normalize(-vView);
        float ndv = abs(dot(N, V));
        float fres = pow(1.0 - ndv, 3.0);
        vec3 R = reflect(-V, N);
        float facet = 0.5 + 0.5 * sin(dot(R, vec3(3.1, 4.7, 5.3)) * 3.0 + uTime * 2.2);
        float glint = pow(max(dot(R, normalize(vec3(0.3, 0.9, 0.4))), 0.0), 14.0);
        float core = smoothstep(0.34, 0.0, length(vObj * vec3(1.0, 0.7, 1.0)));
        float pulse = 0.5 + 0.5 * sin(uTime * 3.0 - vObj.y * 14.0);
        vec3 deep = vec3(0.22, 0.0, 0.03), mid = vec3(0.95, 0.03, 0.1), hot = vec3(1.0, 0.4, 0.38);
        vec3 col = mix(deep, mid, facet * 0.75 + core * 0.25);
        col += mid * core * (0.4 + pulse) * 0.5;
        col += hot * (fres * 0.6 + glint * 0.9 + pow(facet, 8.0) * 0.3);
        gl_FragColor = vec4(col * 1.1 * uGain, 1.0); }`,
  });
}
const quadVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
function haloMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uGain: { value: 1 } }, vertexShader: quadVS,
    fragmentShader: `uniform float uTime, uGain; varying vec2 vUv;
      void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
        float glow = exp(-r * r * 8.0) * 0.3 + exp(-r * 3.0) * 0.07;
        float rays = pow(abs(sin(a * 3.0 + uTime * 0.5)), 14.0) * exp(-r * 3.2) + pow(abs(sin(a * 5.0 - uTime * 0.35 + 1.0)), 24.0) * exp(-r * 4.5) * 0.7;
        gl_FragColor = vec4(vec3(1.0, 0.07, 0.16) * (glow + rays * 0.7) * smoothstep(1.0, 0.55, r) * uGain, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
}
function ringMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uGain: { value: 1 } }, vertexShader: quadVS,
    fragmentShader: `uniform float uTime, uGain; varying vec2 vUv;
      void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
        float rings = smoothstep(0.03, 0.0, abs(r - 0.86)) + smoothstep(0.02, 0.0, abs(r - 0.5));
        float dash = step(0.45, fract(a / 6.2832 * 14.0 + uTime * 0.08)) * smoothstep(0.07, 0.04, abs(r - 0.68));
        float tri = smoothstep(0.02, 0.0, abs(cos(floor(0.5 + (a - uTime * 0.2) / 2.0944) * 2.0944 - (a - uTime * 0.2)) * r - 0.25));
        float glow = exp(-r * r * 4.0) * 0.25;
        float pulse = 0.7 + 0.3 * sin(uTime * 2.0);
        gl_FragColor = vec4(vec3(1.0, 0.1, 0.18) * (rings + dash * 0.7 + tri * 0.6 * step(r, 0.5) + glow) * pulse * uGain * step(r, 1.0), 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
}
const haloGeo = new THREE.PlaneGeometry(2.2, 2.2);
function gemVisual(parent) {
  const group = new THREE.Group(); parent.add(group);
  const mat = gemMat(), hmat = haloMat();
  const mesh = new THREE.Mesh(gemGeo, mat); group.add(mesh);
  const halo = new THREE.Mesh(haloGeo, hmat); group.add(halo);
  group.add(points(26, ptsMat(sparkBody, [2.6, 0.5, 0.6])));
  return { group, mesh, halo, mat, hmat };
}

export default {
  id: 'fable-5.2-medium', label: 'fable-5.2-medium',
  bravo: {
    bg: 'radial-gradient(ellipse at 50% 38%, rgba(60,6,14,.6), rgba(6,4,10,.9) 75%)',
    html: `<div class="b"><h1 aria-label="Bravo !"><span style="--i:0">B</span><span style="--i:1">r</span><span style="--i:2">a</span><span style="--i:3">v</span><span style="--i:4">o</span><span style="--i:5">&nbsp;!</span></h1>
      <p>Les trois gemmes du château perdu sont à vous.</p></div>`,
    css: `
      & .b { position:absolute; inset:0; padding-top:50vh; text-align:center; }
      & h1 { margin:0; font:700 clamp(52px,13vw,132px)/1 'Cinzel Decorative','Cinzel',Georgia,serif; letter-spacing:.04em; color:#fff4e4;
        text-shadow:0 0 18px rgba(255,90,90,.75),0 0 52px rgba(255,30,60,.6),0 5px 0 rgba(60,6,18,.9); }
      & h1 span { display:inline-block; opacity:0; transform:translateY(.45em) scale(.6) rotate(-8deg); }
      &.show h1 span { animation:fm-letter .8s cubic-bezier(.2,1.5,.4,1) forwards; animation-delay:calc(1.5s + var(--i) * .09s); }
      @keyframes fm-letter { to { opacity:1; transform:none; } }
      & p { margin:1.1em 1em 1.7em; font-size:clamp(13px,2.2vh,18px); letter-spacing:.16em; color:rgba(255,236,224,.9); text-shadow:0 2px 8px #000; opacity:0; }
      &.show p { animation:fm-rise 1.2s ease 2.4s forwards; }
      @keyframes fm-rise { to { opacity:1; } }`,
  },
  victoryFov: 35,
  tilt: 0.5,
  createGem(ctx) {
    PSCALE.value = ctx.pointScale.value * 0.9;
    const root = new THREE.Group();
    const g = gemVisual(root);
    g.group.scale.setScalar(1.6);
    const light = null;
    g.ring = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), ringMat());
    g.ring.rotation.x = -Math.PI / 2; g.ring.position.set(0, -0.8, 0); root.add(g.ring);
    g.burst = points(70, ptsMat(burstBody, [3.0, 0.5, 0.6]), () => new V3().randomDirection().toArray());
    g.burst.visible = false; root.add(g.burst);
    g.burst.scale.setScalar(1.6);
    const target = new V3(0, 0.3, 2.4);
    let state = 'idle', t = 0, from = new V3(), onDone = null, fired = false;
    const phase = Math.random() * 6;
    return {
      group: root,
      update(tt, dt) {
        TIME.value = tt; PSCALE.value = ctx.pointScale.value * 0.9;
        g.halo.quaternion.copy(ctx.camera.quaternion);
        if (state === 'idle') {
          g.group.position.set(0, Math.sin(tt * 1.6 + phase) * 0.12, 0);
          g.mesh.rotation.y = tt * 0.9 + phase; g.mesh.rotation.z = Math.sin(tt * 0.7 + phase) * 0.12;
        } else if (state === 'collecting') {
          t = Math.min(1, t + dt / 1.25); const k = t;
          const kk = clamp(k / 0.8, 0, 1);
          g.group.position.lerpVectors(from, target, smooth(kk)); g.group.position.y += Math.sin(kk * Math.PI) * 0.25;
          g.group.scale.setScalar(1.6 * (1 - 0.35 * smooth(kk)) * (1 - smooth(clamp((k - 0.78) / 0.22, 0, 1))));
          g.mesh.rotation.y += dt * (2 + k * 26);
          const flash = Math.sin(k * Math.PI);
          g.mat.uniforms.uGain.value = 1 + flash * 0.35; g.hmat.uniforms.uGain.value = 1 + flash * 0.5;
          g.ring.material.uniforms.uGain.value = 1 - k; g.burst.material.uniforms.uT.value = k;
          if (k > 0.78 && !fired) { fired = true; onDone && onDone(); }
          if (k >= 1) { state = 'gone'; g.group.visible = g.ring.visible = g.burst.visible = false; }
        }
      },
      collect(cb) {
        if (state !== 'idle') return;
        state = 'collecting'; t = 0; fired = false; onDone = cb; from.copy(g.group.position);
        g.burst.position.copy(g.group.position); g.burst.visible = true;
      },
      reset() {
        state = 'idle'; g.group.visible = g.ring.visible = true; g.burst.visible = false; g.group.scale.setScalar(1.6);
        g.mat.uniforms.uGain.value = 1; g.hmat.uniforms.uGain.value = 1; g.ring.material.uniforms.uGain.value = 1; g.burst.material.uniforms.uT.value = 0;
      },
    };
  },
  createVictory(ctx) {
    PSCALE.value = ctx.pointScale.value;
    const group = new THREE.Group();
    const stage = new THREE.Group(); stage.position.z = -6; group.add(stage);
    const gems = [0, 1, 2].map(() => { const g = gemVisual(stage); g.group.scale.setScalar(0); return g; });
    const fountain = points(150, ptsMat(`
      float t = fract(uTime * (0.08 + 0.12 * s) + s * 11.0);
      p.x = position.x * uA + sin(uTime * 0.7 + s * 40.0) * 0.15; p.y = -2.2 + t * 4.6; p.z = position.z;
      float tw = pow(0.5 + 0.5 * sin(uTime * (2.0 + 6.0 * fract(s * 7.0)) + s * 70.0), 2.0);
      size = 0.03 + 0.07 * tw; vAlpha = sin(t * 3.1416) * (0.3 + tw) * uT;`, [2.4, 0.6, 0.5]), () => [rr(-1, 1), 0, rr(-2, 1)]);
    stage.add(fountain);
    const a = ctx.aspect, fh = Math.tan(17.5 * Math.PI / 180) * 6, fw = fh * a;
    const L = { sp: Math.min(1.45, fw * 0.6), y: fh * 0.34, s: clamp(fw * 0.9, 0.8, 1.35) };
    fountain.material.uniforms.uA.value = fw;
    const camQ = new THREE.Quaternion();
    return {
      group,
      update(t) {
        TIME.value = t + 100; PSCALE.value = ctx.pointScale.value;
        fountain.material.uniforms.uT.value = clamp(t - 1, 0, 1);
        gems.forEach((g, i) => {
          const k = clamp((t - 0.2 - i * 0.4) / 0.8, 0, 1);
          const x = (i - 1) * L.sp, arc = i === 1 ? 0.22 : 0;
          g.group.position.set(x, L.y + arc * L.s + Math.sin(t * 1.5 + i * 1.3) * 0.07 + (1 - smooth(k)) * -1.2, 0);
          g.group.scale.setScalar(k > 0 ? outBack(k) * L.s * (i === 1 ? 1.15 : 1) : 0);
          g.mesh.rotation.y = t * 1.3 + i * 2; g.mesh.rotation.z = Math.sin(t + i) * 0.15;
          g.hmat.uniforms.uGain.value = 1 + 0.3 * Math.sin(t * 2.5 + i);
          g.halo.quaternion.copy(camQ);
        });
      },
    };
  },
};
