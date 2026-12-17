import * as THREE from 'three';
import { createGemObject } from './gems.js';

// Mini-scène de l'écran « Bravo » : trois gemmes magiques qui tournent en orbite avec des étincelles.
export class WinScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 2, 0.1, 50);
    this.camera.position.set(0, 0.3, 6.2);
    this.time = { value: 0 };
    this.gems = [0, 1, 2].map((i) => {
      const o = createGemObject(this.time, i * 3.7, { light: false });
      o.body.scale.setScalar(1.9); o.halo.scale.setScalar(4.2); o.ring.scale.setScalar(1.9);
      o.sparks.scale.setScalar(1.9);
      this.scene.add(o.group);
      return o;
    });
    // pluie d'étincelles
    const N = 140, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos.set([(Math.random() - 0.5) * 9, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3], i * 3); seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: this.time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; attribute float aSeed; varying float vA;
        void main(){
          vec3 p = position; p.y = mod(p.y + uTime*(0.2 + aSeed*0.5) + 2.5, 5.0) - 2.5; p.x += sin(uTime + aSeed*30.0)*0.2;
          vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
          gl_PointSize = (0.03 + aSeed*0.05) * 900.0 / -mv.z;
          vA = 0.4 + 0.6*sin(uTime*3.0 + aSeed*40.0)*0.5 + 0.3;
        }`,
      fragmentShader: `varying float vA; void main(){ float a = smoothstep(0.5,0.0,length(gl_PointCoord-0.5))*vA; gl_FragColor = vec4(vec3(1.0,0.6,0.55)*a*1.8, a); }`,
    });
    this.sparks = new THREE.Points(g, m); this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);
    this.running = false;
    this.clock = new THREE.Clock();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.canvas.clientWidth || 560, h = this.canvas.clientHeight || 240;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  start() { this.running = true; this.clock.start(); this.resize(); this.loop(); this.appear = 0; }
  stop() { this.running = false; }

  loop() {
    if (!this.running) return;
    requestAnimationFrame(() => this.loop());
    const dt = Math.min(0.05, this.clock.getDelta()); this.time.value += dt;
    const t = this.time.value;
    this.appear = Math.min(1, (this.appear || 0) + dt * 0.8);
    const ease = 1 - Math.pow(1 - this.appear, 3);
    this.gems.forEach((o, i) => {
      const a = t * 0.9 + (i * Math.PI * 2) / 3;
      const r = 1.9 * ease;
      o.group.position.set(Math.sin(a) * r, Math.sin(t * 1.5 + i * 2) * 0.18 + (i === 1 ? 0.15 : 0), Math.cos(a) * r * 0.6 - 0.3);
      // chacune brille tour à tour
      o.uniforms.uBoost.value = 0.35 + 0.35 * Math.sin(t * 2.2 + i * 2.1);
      o.group.scale.setScalar(ease);
      o.spin(dt, 1.4);
    });
    this.renderer.render(this.scene, this.camera);
  }
}
