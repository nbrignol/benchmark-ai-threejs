import * as THREE from 'three';

// Gemmes magiques : shader (facettes, tourbillon interne, éclats, fresnel), halo, étincelles orbitales,
// animation de collecte (envol + flash + explosion de particules + onde de choc).

export const GEM_VERT = /* glsl */`
  varying vec3 vWorld; varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

export const GEM_FRAG = /* glsl */`
  uniform float uTime; uniform float uFlash; uniform float uAlpha; uniform float uSeed;
  varying vec3 vWorld; varying vec3 vLocal;
  float hash(vec3 p) { p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main() {
    vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));          // normale à facettes
    vec3 V = normalize(cameraPosition - vWorld);
    if (dot(N, V) < 0.0) N = -N;
    float fres  = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
    float facet = dot(N, normalize(vec3(0.3, 0.9, 0.4))) * 0.5 + 0.5;
    vec3 p = vLocal * 3.2 + uSeed;
    float sw = noise(p + vec3(0.0, uTime * 0.6, 0.0)) * 0.6 + noise(p * 2.1 - uTime * 0.4) * 0.4;   // tourbillon magique
    vec3 deep = vec3(0.30, 0.00, 0.04), mid = vec3(0.75, 0.03, 0.09), hi = vec3(1.0, 0.45, 0.40);
    vec3 col = mix(deep, mid, smoothstep(0.15, 0.85, facet * 0.6 + sw * 0.6));
    col = mix(col, hi, pow(facet, 6.0) * 0.4);
    float spark = pow(max(0.0, sin(vLocal.y * 18.0 + vLocal.x * 9.0 + uTime * 2.5 + sw * 7.0)), 14.0);
    col += spark * vec3(1.0, 0.6, 0.5) * 0.7;
    col += fres * vec3(1.0, 0.25, 0.3) * 0.9;
    col *= 0.85 + 0.15 * sin(uTime * 2.0 + uSeed * 3.0);
    col += uFlash * vec3(1.0, 0.7, 0.6);
    gl_FragColor = vec4(col, uAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function makeGemGeometry() {
  const profile = [[0, -0.6], [0.36, -0.04], [0.36, 0.12], [0.2, 0.36], [0, 0.36]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(profile, 6).toNonIndexed();
}

export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createGems(scene, positions, { onCollect } = {}) {
  const geo = makeGemGeometry(), glow = glowTexture();
  const items = [];
  const bursts = [];          // explosions de particules
  const rings = [];           // ondes de choc
  let collected = 0;

  positions.forEach(([x, z], i) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: GEM_VERT, fragmentShader: GEM_FRAG, transparent: true,
      uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uAlpha: { value: 1 }, uSeed: { value: i * 7.3 } },
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.scale.setScalar(1.15);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff2a3a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
    halo.scale.setScalar(2.2);
    const light = new THREE.PointLight(0xff2a3a, 8, 8, 2);

    // étincelles en orbite
    const n = 16, sp = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + k, r = 0.55 + (k % 3) * 0.12;
      sp.set([Math.cos(a) * r, Math.sin(k * 1.7) * 0.5, Math.sin(a) * r], k * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: glow, color: 0xff6a70, size: 0.1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));

    const group = new THREE.Group();
    group.add(mesh, halo, sparks, light);
    group.position.set(x, 1.35, z);
    scene.add(group);
    items.push({ group, mesh, mat, halo, light, sparks, x, z, phase: i * 2.1, state: 'idle', p: 0 });
  });

  function burst(pos) {
    const n = 90, p = new Float32Array(n * 3), v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      p.set([pos.x, pos.y, pos.z], i * 3);
      const d = new THREE.Vector3(Math.random() - .5, Math.random() - .2, Math.random() - .5).normalize().multiplyScalar(1.5 + Math.random() * 3.2);
      v.set([d.x, d.y, d.z], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ map: glow, color: 0xff4455, size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m); scene.add(pts);
    bursts.push({ pts, v, age: 0 });
    // onde de choc au sol
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0xff3a4a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.05, pos.z); scene.add(ring);
    rings.push({ ring, age: 0 });
  }

  const fwd = new THREE.Vector3();

  function update(t, dt, camera) {
    // détection : le joueur arrive à proximité horizontale de la gemme
    for (const it of items) {
      if (it.state === 'idle') {
        const d = Math.hypot(camera.position.x - it.x, camera.position.z - it.z);
        if (d < 1.4) {
          it.state = 'collecting'; it.p = 0; it.from = it.group.position.clone();
          burst(it.group.position);
          collected++; onCollect?.(collected, items.length, it);
        }
      }
      it.mat.uniforms.uTime.value = t;

      if (it.state === 'idle') {
        it.group.position.y = 1.35 + Math.sin(t * 1.6 + it.phase) * 0.12;
        it.mesh.rotation.y = t * 0.9 + it.phase;
        it.sparks.rotation.y = -t * 1.2 + it.phase;
        it.halo.scale.setScalar(2.0 + Math.sin(t * 2.4 + it.phase) * 0.25);
        it.light.intensity = 8 * (0.85 + 0.15 * Math.sin(t * 3 + it.phase) + 0.05 * Math.sin(t * 17 + it.phase));
      } else if (it.state === 'collecting') {
        it.p = Math.min(1, it.p + dt / 1.0);
        const e = it.p * it.p * (3 - 2 * it.p);
        camera.getWorldDirection(fwd);
        const target = camera.position.clone().addScaledVector(fwd, 0.9); target.y -= 0.1;
        it.group.position.lerpVectors(it.from, target, e * 0.5);
        it.group.position.y += Math.sin(it.p * Math.PI) * 0.6;
        it.mesh.rotation.y += dt * (6 + it.p * 22);
        const s = it.p < 0.35 ? 1.15 + it.p * 0.9 : 1.5 * (1 - (it.p - 0.35) / 0.65);
        it.mesh.scale.setScalar(Math.max(0.001, s));
        it.mat.uniforms.uFlash.value = Math.sin(Math.min(1, it.p * 2.2) * Math.PI) * 0.45;
        it.mat.uniforms.uAlpha.value = 1 - Math.max(0, (it.p - 0.6) / 0.4);
        it.halo.material.opacity = 0.8 * (1 - it.p);
        it.halo.scale.setScalar(2.2 + it.p * 3);
        it.sparks.material.opacity = 1 - it.p;
        it.light.intensity = 8 + Math.sin(it.p * Math.PI) * 40;
        if (it.p >= 1) { it.state = 'done'; scene.remove(it.group); it.light.intensity = 0; }
      }
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.age += dt;
      const pos = b.pts.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        b.v[k * 3 + 1] -= 2.2 * dt;
        pos.array[k * 3] += b.v[k * 3] * dt; pos.array[k * 3 + 1] += b.v[k * 3 + 1] * dt; pos.array[k * 3 + 2] += b.v[k * 3 + 2] * dt;
        b.v[k * 3] *= 0.985; b.v[k * 3 + 2] *= 0.985;
      }
      pos.needsUpdate = true;
      b.pts.material.opacity = Math.max(0, 1 - b.age / 1.3);
      if (b.age > 1.3) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.age += dt;
      r.ring.scale.setScalar(1 + r.age * 5); r.ring.material.opacity = Math.max(0, 0.9 * (1 - r.age / 0.9));
      if (r.age > 0.9) { scene.remove(r.ring); r.ring.geometry.dispose(); r.ring.material.dispose(); rings.splice(i, 1); }
    }
  }

  return { update, count: () => collected, total: items.length, dispose() { geo.dispose(); glow.dispose(); } };
}
