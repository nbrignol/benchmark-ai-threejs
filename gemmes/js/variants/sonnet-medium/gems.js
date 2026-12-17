import * as THREE from 'three';
// [gemmes] cellToWorld (niveau du donjon) n'est pas utilisé ici : GemManager n'est pas repris.
const cellToWorld = () => ({ x: 0, z: 0 });
export const fxScale = { value: 900 }; // taille des points réglable (galerie vs écran Bravo)

// ---------------------------------------------------------------------------
// Gemmes magiques : shader de cristal (facettes, fresnel, veines d'énergie animées),
// halo additif, anneau de runes, étincelles en orbite, explosion à la collecte.
// ---------------------------------------------------------------------------

const gemVert = /* glsl */`
  varying vec3 vWorld; varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const gemFrag = /* glsl */`
  uniform float uTime; uniform float uBoost; uniform float uSeed;
  varying vec3 vWorld; varying vec3 vLocal;
  float h31(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  void main() {
    vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));          // normale de facette (flat)
    vec3 V = normalize(cameraPosition - vWorld);
    if (dot(N, V) < 0.0) N = -N;
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 2.2);

    float facet = h31(floor(N * 5.0 + 0.5) + uSeed);
    // veines d'énergie qui remontent dans le cristal
    float v1 = sin(vLocal.y * 16.0 + vLocal.x * 7.0 - uTime * 2.6 + facet * 6.2831) * 0.5 + 0.5;
    float v2 = sin(vLocal.y * 9.0 - vLocal.z * 11.0 + uTime * 1.7 + uSeed * 5.0) * 0.5 + 0.5;
    float veins = smoothstep(0.78, 1.0, v1) * 0.9 + smoothstep(0.85, 1.0, v2) * 0.6;

    vec3 deep = vec3(0.34, 0.0, 0.05);
    vec3 mid  = vec3(0.95, 0.07, 0.16);
    vec3 hot  = vec3(1.0, 0.45, 0.42);
    vec3 col = mix(deep, mid, 0.35 + 0.55 * facet);
    col = mix(col, hot, ndv * 0.35);

    // reflet spéculaire par facette
    vec3 L = normalize(vec3(0.45, 0.85, 0.35));
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 28.0);
    vec3 L2 = normalize(vec3(-0.7, 0.2, -0.5));
    float spec2 = pow(max(dot(reflect(-L2, N), V), 0.0), 16.0) * 0.5;

    // scintillement
    float tw = h31(floor(vLocal * 40.0) + floor(uTime * 6.0));
    float sparkle = step(0.987, tw) * 1.2;

    float pulse = 0.85 + 0.15 * sin(uTime * 3.0 + uSeed * 6.0);
    col += fres * vec3(1.0, 0.35, 0.5) * 1.3;
    col += veins * vec3(1.0, 0.55, 0.45) * 0.8;
    col += (spec + spec2) * vec3(1.0, 0.9, 0.9) + sparkle;
    col *= pulse * (1.0 + uBoost * 1.6);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const ringFrag = /* glsl */`
  uniform float uTime; uniform float uBoost; varying vec2 vUv; varying vec3 vLocal;
  void main() {
    float a = atan(vLocal.y, vLocal.x);
    float runes = step(0.5, fract(a * 3.0 + sin(a * 12.0) * 0.1 + uTime * 0.0));
    float dash = smoothstep(0.35, 0.5, abs(fract(a * 5.0 / 3.14159) - 0.5));
    float chase = 0.5 + 0.5 * sin(a * 2.0 - uTime * 3.0);
    float band = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.8, vUv.y);
    float k = (0.25 + 0.75 * dash) * (0.4 + 0.6 * chase) * band;
    gl_FragColor = vec4(vec3(1.0, 0.22, 0.32) * k * (1.4 + uBoost * 2.0), k);
  }
`;
const ringVert = /* glsl */`
  varying vec2 vUv; varying vec3 vLocal;
  void main() { vUv = uv; vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const sparkVert = /* glsl */`
  uniform float uTime; uniform float uBoost; uniform float uPS; attribute vec4 aOrb; // x:rayon y:vitesse z:phase w:inclinaison
  varying float vA;
  void main() {
    float a = uTime * aOrb.y + aOrb.z;
    float r = aOrb.x * (1.0 + uBoost * 1.5);
    vec3 p = vec3(cos(a) * r, sin(a * 0.7 + aOrb.z) * 0.35 + aOrb.w, sin(a) * r);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.05 + 0.025 * sin(uTime * 4.0 + aOrb.z * 9.0)) * uPS / -mv.z;
    vA = 0.6 + 0.4 * sin(uTime * 5.0 + aOrb.z * 7.0);
  }
`;
const sparkFrag = /* glsl */`
  varying float vA;
  void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA; gl_FragColor = vec4(vec3(1.0, 0.45, 0.5) * a * 1.8, a); }
`;

let glowTexCache;
function glowTexture() {
  if (glowTexCache) return glowTexCache;
  const s = 128, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  glowTexCache = new THREE.CanvasTexture(cv); glowTexCache.colorSpace = THREE.SRGBColorSpace;
  return glowTexCache;
}

const gemGeo = (() => {
  const pts = [[0.0, -0.62], [0.2, -0.3], [0.36, 0.0], [0.36, 0.1], [0.22, 0.34], [0.0, 0.34]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 6);
  return g.toNonIndexed();
})();

/** Construit un objet « gemme magique » indépendant (utilisé en jeu et sur l'écran Bravo). */
export function createGemObject(timeUniform, seed = 0, { light = true } = {}) {
  const group = new THREE.Group();
  const uniforms = { uTime: timeUniform, uBoost: { value: 0 }, uSeed: { value: seed }, uPS: fxScale };

  const body = new THREE.Mesh(gemGeo, new THREE.ShaderMaterial({ vertexShader: gemVert, fragmentShader: gemFrag, uniforms }));
  body.scale.setScalar(1.15);
  body.castShadow = false;
  group.add(body);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff2040, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.85 }));
  halo.scale.setScalar(2.4);
  group.add(halo);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 64, 1), new THREE.ShaderMaterial({
    vertexShader: ringVert, fragmentShader: ringFrag, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  ring.rotation.x = Math.PI / 2 - 0.35;
  group.add(ring);

  const N = 22;
  const orb = new Float32Array(N * 4), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) orb.set([0.55 + Math.random() * 0.35, (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 1.2), Math.random() * 6.28, (Math.random() - 0.5) * 0.5], i * 4);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('aOrb', new THREE.BufferAttribute(orb, 4));
  const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({ vertexShader: sparkVert, fragmentShader: sparkFrag, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false;
  group.add(sparks);

  let pl = null;
  if (light) { pl = new THREE.PointLight(0xff2a40, 7, 9, 1.8); group.add(pl); }

  return {
    group, uniforms, light: pl, body, halo, ring, sparks,
    spin(dt, speed = 1) { body.rotation.y += dt * 0.9 * speed; ring.rotation.z += dt * 0.6 * speed; },
  };
}

// ---------------------------------------------------------------------------
// Effets de particules (explosion à la collecte)
// ---------------------------------------------------------------------------
export class Fx {
  constructor(scene, timeUniform) {
    this.scene = scene; this.t = timeUniform;
    this.bursts = []; this.rings = [];
  }
  burst(pos, count = 90) {
    const pos0 = new Float32Array(count * 3), vel = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos0.set([pos.x, pos.y, pos.z], i * 3);
      const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize().multiplyScalar(1.5 + Math.random() * 4.2);
      vel.set([d.x, d.y, d.z], i * 3);
      const c = new THREE.Color().setHSL(0.98 + Math.random() * 0.08, 1, 0.5 + Math.random() * 0.35);
      col.set([c.r, c.g, c.b], i * 3);
      size[i] = 0.5 + Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos0, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uLife: { value: 0 }, uPS: fxScale }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uLife; uniform float uPS; varying vec3 vC; varying float vA;
        void main(){ vC = aCol; vA = 1.0 - uLife; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = aSize * 0.09 * (1.0 - uLife*0.6) * uPS / -mv.z; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ float a = smoothstep(0.5,0.0,length(gl_PointCoord-0.5))*vA; gl_FragColor = vec4(vC*a*2.0, a); }`,
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false;
    this.scene.add(pts);
    this.bursts.push({ pts, vel, age: 0, dur: 1.6 });

    // onde de choc
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0xff3050, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.copy(pos);
    this.scene.add(ring);
    this.rings.push({ ring, age: 0 });
  }
  update(dt, camera) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]; b.age += dt;
      const p = b.pts.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) {
        b.vel[k * 3 + 1] -= 3.0 * dt;                 // gravité légère
        b.vel[k * 3] *= 0.985; b.vel[k * 3 + 2] *= 0.985;
        p.array[k * 3] += b.vel[k * 3] * dt; p.array[k * 3 + 1] += b.vel[k * 3 + 1] * dt; p.array[k * 3 + 2] += b.vel[k * 3 + 2] * dt;
      }
      p.needsUpdate = true;
      b.pts.material.uniforms.uLife.value = b.age / b.dur;
      if (b.age > b.dur) { this.scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); this.bursts.splice(i, 1); }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.age += dt;
      const k = r.age / 0.9;
      r.ring.scale.setScalar(0.3 + k * 4.5);
      r.ring.material.opacity = Math.max(0, 0.9 * (1 - k));
      if (camera) r.ring.lookAt(camera.position);
      if (k >= 1) { this.scene.remove(r.ring); r.ring.geometry.dispose(); r.ring.material.dispose(); this.rings.splice(i, 1); }
    }
  }
}

// ---------------------------------------------------------------------------
// Les 3 gemmes du niveau
// ---------------------------------------------------------------------------
export const GEM_DEFS = [
  { approach: [1, 6], pos: [1, 6], y: 1.55, radius: 1.6 },
  { approach: [9, 3], pos: [9, 3], y: 1.55, radius: 1.6 },
  { approach: [5, 2], pos: [5, 1], y: 2.75, radius: 2.4 },   // au-dessus de l'autel
];

export class GemManager {
  constructor(scene, timeUniform) {
    this.scene = scene;
    this.fx = new Fx(scene, timeUniform);
    this.gems = [];
    GEM_DEFS.forEach((d, i) => {
      const o = createGemObject(timeUniform, i * 3.7);
      const base = cellToWorld(d.pos[0], d.pos[1]);
      o.group.position.set(base.x, d.y, base.z);
      scene.add(o.group);
      // zone de clic invisible, plus généreuse que la gemme
      const pick = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
      o.group.add(pick);
      this.gems.push({ ...d, obj: o, pick, base: o.group.position.clone(), state: 'idle', t: 0, index: i });
      pick.userData.gem = this.gems[i];
    });
    this.collectedCount = 0;
    this.onCollect = null;
  }

  reset() {
    this.collectedCount = 0;
    this.gems.forEach((g) => {
      g.state = 'idle'; g.t = 0; g.obj.group.visible = true; g.obj.group.scale.setScalar(1);
      g.obj.group.position.copy(g.base); g.obj.uniforms.uBoost.value = 0;
      if (g.obj.light) g.obj.light.intensity = 7; g.obj.halo.material.opacity = 0.85;
    });
  }

  pickables() { return this.gems.filter((g) => g.state === 'idle').map((g) => g.pick); }

  /** Appelé chaque frame avec la position du joueur. */
  checkCollect(playerPos) {
    for (const g of this.gems) {
      if (g.state !== 'idle') continue;
      const dx = playerPos.x - g.base.x, dz = playerPos.z - g.base.z;
      if (Math.hypot(dx, dz) < g.radius) {
        g.state = 'collect'; g.t = 0;
        this.collectedCount++;
        this.fx.burst(g.obj.group.position.clone());
        if (this.onCollect) this.onCollect(g, this.collectedCount);
      }
    }
  }

  update(dt, time, camera) {
    this.fx.update(dt, camera);
    this.gems.forEach((g) => {
      const o = g.obj;
      if (g.state === 'done') return;
      o.spin(dt, g.state === 'collect' ? 5 : 1);
      // flottement
      const bob = Math.sin(time * 1.6 + g.index * 2) * 0.12;
      o.group.position.y = g.base.y + bob;
      o.body.rotation.z = Math.sin(time * 0.9 + g.index) * 0.12;
      if (o.light) o.light.intensity = 7 * (0.85 + 0.15 * Math.sin(time * 3 + g.index * 1.7));

      if (g.state === 'collect') {
        g.t += dt;
        const k = Math.min(1, g.t / 1.1);
        const e = 1 - Math.pow(1 - k, 3);
        o.uniforms.uBoost.value = Math.sin(k * Math.PI) * 2.2;
        const s = k < 0.45 ? 1 + e * 1.1 : Math.max(0, 1.5 * (1 - (k - 0.45) / 0.55));
        o.group.scale.setScalar(Math.max(0.0001, s));
        o.group.position.y += e * 0.8;
        if (o.light) o.light.intensity = 7 + Math.sin(k * Math.PI) * 40;
        o.halo.material.opacity = 0.85 * (1 - k * 0.4);
        if (k >= 1) { g.state = 'done'; o.group.visible = false; if (o.light) o.light.intensity = 0; }
      }
    });
  }
}
