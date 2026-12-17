import * as THREE from 'three';
import { CELL, GRID, HALF, cellToWorld, worldToCell, isBlocked } from './level.js';
import { step as stepSound } from './audio.js';

// Vue FPS + déplacement « point & click » sur la grille.
// Un clic/tap sur une dalle : on avance en ligne droite jusqu'au CENTRE de la dalle (ou de la dernière dalle libre
// avant un obstacle). Glisser = regarder autour.

const EYE = 1.7;
const SPEED = 4.4;

export class Player {
  constructor(camera, dom, gemManager) {
    this.camera = camera; this.dom = dom; this.gems = gemManager;
    this.pos = cellToWorld(5, 9);
    this.yaw = 0; this.pitch = -0.12;
    this.targetYaw = 0;
    this.target = null; this.speed = 0; this.phase = 0; this.lastStepPhase = 0;
    this.enabled = false;
    this.moved = false;
    this.onFirstMove = null;
    this.hoverCell = null;

    camera.rotation.order = 'YXZ';
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.tmp = new THREE.Vector3();

    // marqueurs de dalle
    const tileMat = (c) => new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(c) }, uOpacity: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; uniform float uTime; varying vec2 vUv;
        void main(){
          vec2 d = min(vUv, 1.0 - vUv);
          float e = min(d.x, d.y);
          float border = smoothstep(0.09, 0.0, e);
          float inner = smoothstep(0.5, 0.0, length(vUv - 0.5)) * 0.35;
          float pulse = 0.8 + 0.2 * sin(uTime * 6.0);
          float a = (border * 0.9 + inner) * uOpacity * pulse;
          gl_FragColor = vec4(uColor * a * 1.6, a);
        }`,
    });
    const quad = () => { const g = new THREE.PlaneGeometry(CELL - 0.12, CELL - 0.12); g.rotateX(-Math.PI / 2); return g; };
    this.hoverTile = new THREE.Mesh(quad(), tileMat(0xffd9a0)); this.hoverTile.position.y = 0.06;
    this.targetTile = new THREE.Mesh(quad(), tileMat(0xff5a6e)); this.targetTile.position.y = 0.07;
    this.hoverTile.renderOrder = this.targetTile.renderOrder = 5;

    this.bind();
    this.applyCamera(0);
  }

  addToScene(scene) { scene.add(this.hoverTile, this.targetTile); }

  reset() {
    this.pos = cellToWorld(5, 9);
    this.yaw = this.targetYaw = 0; this.pitch = -0.12;
    this.target = null; this.speed = 0;
    this.targetTile.material.uniforms.uOpacity.value = 0;
    this.moved = false;
  }

  // ---------------- entrées -------------------------------------------------------
  bind() {
    const d = this.dom;
    let down = null;
    d.addEventListener('pointerdown', (e) => {
      if (!this.enabled || down) return;
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, drag: false };
      d.setPointerCapture(e.pointerId);
    });
    d.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (down && e.pointerId === down.id) {
        const dx = e.clientX - down.lx, dy = e.clientY - down.ly;
        if (!down.drag && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.drag = true;
        if (down.drag) {
          this.yaw -= dx * 0.0045; this.targetYaw = this.yaw;
          this.pitch = Math.max(-0.7, Math.min(0.55, this.pitch - dy * 0.0035));
        }
        down.lx = e.clientX; down.ly = e.clientY;
      } else if (e.pointerType === 'mouse') {
        this.updateHover(e.clientX, e.clientY);
      }
    });
    const end = (e) => {
      if (!down || e.pointerId !== down.id) return;
      const wasDrag = down.drag; down = null;
      if (!this.enabled || wasDrag || e.type === 'pointercancel') return;
      this.click(e.clientX, e.clientY);
    };
    d.addEventListener('pointerup', end);
    d.addEventListener('pointercancel', end);
    d.addEventListener('pointerleave', () => { this.hoverCell = null; this.hoverTile.material.uniforms.uOpacity.value = 0; });
  }

  setRay(x, y) {
    this.ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
  }

  floorHit(x, y) {
    this.setRay(x, y);
    const hit = this.ray.ray.intersectPlane(this.floor, this.tmp);
    if (!hit) return null;
    if (Math.abs(hit.x) > HALF || Math.abs(hit.z) > HALF) return null;
    return worldToCell(hit.x, hit.z);
  }

  updateHover(x, y) {
    const c = this.floorHit(x, y);
    const u = this.hoverTile.material.uniforms;
    if (c && !isBlocked(c[0], c[1])) {
      const w = cellToWorld(c[0], c[1]); this.hoverTile.position.x = w.x; this.hoverTile.position.z = w.z; u.uOpacity.value = 1;
    } else u.uOpacity.value = 0;
  }

  click(x, y) {
    // 1) clic sur une gemme -> on va vers sa case d'approche
    this.setRay(x, y);
    const hits = this.ray.intersectObjects(this.gems.pickables(), false);
    if (hits.length) {
      const g = hits[0].object.userData.gem;
      this.goToCell(g.approach[0], g.approach[1]);
      return;
    }
    // 2) clic sur une dalle
    const c = this.floorHit(x, y);
    if (!c) return;
    this.goToCell(c[0], c[1]);
  }

  /** Calcule la destination : centre de la dalle visée, ou de la dernière dalle libre avant un obstacle. */
  goToCell(ci, cj) {
    if (isBlocked(ci, cj)) { this.flashTarget(ci, cj, 0xff2020); return; }
    const [si, sj] = worldToCell(this.pos.x, this.pos.z);
    const dest = cellToWorld(ci, cj);
    // marche le long du segment pour détecter un obstacle
    let last = [si, sj];
    const dist = Math.hypot(dest.x - this.pos.x, dest.z - this.pos.z);
    const n = Math.max(1, Math.ceil(dist / 0.25));
    let blockedAt = false;
    for (let k = 1; k <= n; k++) {
      const px = this.pos.x + ((dest.x - this.pos.x) * k) / n;
      const pz = this.pos.z + ((dest.z - this.pos.z) * k) / n;
      const c = worldToCell(px, pz);
      if (isBlocked(c[0], c[1])) { blockedAt = true; break; }
      last = c;
    }
    const final = cellToWorld(last[0], last[1]);
    if (Math.hypot(final.x - this.pos.x, final.z - this.pos.z) < 0.05) { this.flashTarget(ci, cj, 0xff2020); return; }
    this.target = final;
    const t = this.targetTile.material.uniforms;
    t.uColor.value.set(blockedAt ? 0xffa040 : 0xff5a6e);
    this.targetTile.position.set(final.x, 0.07, final.z); t.uOpacity.value = 1;
    this.targetYaw = Math.atan2(-(final.x - this.pos.x), -(final.z - this.pos.z));
    if (!this.moved) { this.moved = true; if (this.onFirstMove) this.onFirstMove(); }
  }

  flashTarget(i, j, color) {
    const w = cellToWorld(i, j); const t = this.targetTile.material.uniforms;
    this.targetTile.position.set(w.x, 0.07, w.z); t.uColor.value.set(color); t.uOpacity.value = 1;
    this.flash = 0.45;
  }

  // ---------------- boucle ----------------------------------------------------------------
  update(dt, time) {
    this.hoverTile.material.uniforms.uTime.value = time;
    this.targetTile.material.uniforms.uTime.value = time;
    if (this.flash > 0) { this.flash -= dt; if (this.flash <= 0 && !this.target) this.targetTile.material.uniforms.uOpacity.value = 0; }

    let moving = false;
    if (this.target && this.enabled) {
      const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      // vitesse : accélération douce, ralentissement à l'approche
      const want = Math.min(SPEED, 0.9 + dist * 3.0);
      this.speed += (want - this.speed) * Math.min(1, dt * 7);
      const stepLen = Math.min(dist, this.speed * dt);
      if (dist < 0.02 || stepLen >= dist) {
        this.pos.x = this.target.x; this.pos.z = this.target.z; this.target = null; this.speed = 0;
        this.targetTile.material.uniforms.uOpacity.value = 0;
      } else {
        this.pos.x += (dx / dist) * stepLen; this.pos.z += (dz / dist) * stepLen;
        this.phase += stepLen * 2.4; moving = true;
      }
      // tourne vers la direction de marche
    }
    // lissage du cap
    let diff = this.targetYaw - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.yaw += diff * Math.min(1, dt * 5);

    // pas
    if (moving && Math.floor(this.phase / Math.PI) !== Math.floor(this.lastStepPhase / Math.PI)) stepSound();
    this.lastStepPhase = this.phase;

    this.applyCamera(moving ? 1 : 0, dt);
    this.gems.checkCollect(this.pos);
  }

  applyCamera(walk, dt = 0.016) {
    this.bob = (this.bob || 0) + ((walk ? 1 : 0) - (this.bob || 0)) * Math.min(1, dt * 8);
    const y = EYE + Math.sin(this.phase * 2) * 0.05 * this.bob;
    const roll = Math.sin(this.phase) * 0.008 * this.bob;
    this.camera.position.set(this.pos.x, y, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, roll);
  }
}
