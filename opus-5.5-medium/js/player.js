// First-person player: click/tap a floor tile to walk in a straight line to its centre, drag to look around.
import * as THREE from 'three';
import { CELL } from './level.js';

const EYE = 1.6;
const SPEED = 3.6; // units / second
const DRAG_THRESHOLD = 8; // px

export class Player {
  constructor(camera, canvas, level, scene) {
    this.camera = camera;
    this.canvas = canvas;
    this.level = level;
    this.enabled = true;
    this.pos = level.center(level.start.x, level.start.y);
    this.yaw = 0; // facing -Z
    this.pitch = -0.05;
    this.targetYaw = null;
    this.move = null;
    this.bob = 0;
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.onFirstMove = null;

    // lantern-like soft light around the player, keeps the scene readable
    this.lantern = new THREE.PointLight('#dfe4ff', 3.4, 8, 1.4);
    scene.add(this.lantern);

    // hover tile marker (square ring) + destination pulse
    const ringGeo = new THREE.RingGeometry(0.62, 0.78, 4, 1);
    ringGeo.rotateZ(Math.PI / 4);
    ringGeo.rotateX(-Math.PI / 2);
    this.hover = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffd59a', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.hover.scale.setScalar(CELL / 1.6);
    this.hover.visible = false;
    scene.add(this.hover);
    this.pulse = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffb060', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.pulse.visible = false;
    scene.add(this.pulse);
    this.pulseT = 0;

    this.bindInput();
    this.applyCamera();
  }

  bindInput() {
    const c = this.canvas;
    let down = null;
    c.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      c.setPointerCapture(e.pointerId);
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, drag: false, id: e.pointerId };
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.enabled) return;
      if (down && down.id === e.pointerId) {
        if (!down.drag && Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_THRESHOLD) down.drag = true;
        if (down.drag) {
          const k = e.pointerType === 'touch' ? 0.006 : 0.004;
          this.yaw += (e.clientX - down.lx) * k;
          this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - down.ly) * k * 0.8, -0.7, 0.5);
          this.targetYaw = null; // the user takes control of the view
          this.hover.visible = false;
        }
        down.lx = e.clientX; down.ly = e.clientY;
      } else if (e.pointerType === 'mouse') {
        this.updateHover(e.clientX, e.clientY);
      }
    });
    const up = (e) => {
      if (!down || down.id !== e.pointerId) return;
      const wasDrag = down.drag;
      down = null;
      if (!wasDrag && this.enabled) this.clickAt(e.clientX, e.clientY);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', () => { down = null; });
    c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.hover.visible = false; });
  }

  pickCell(px, py) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hits = this.ray.intersectObjects([this.level.walls, ...this.level.floorMeshes], false);
    if (!hits.length || hits[0].object.name !== 'floor') return null;
    const [x, z] = this.level.toCell(hits[0].point);
    return { x, z };
  }

  updateHover(px, py) {
    const cell = this.pickCell(px, py);
    if (!cell) { this.hover.visible = false; return; }
    const dest = this.resolve(cell.x, cell.z);
    if (!dest) { this.hover.visible = false; return; }
    const c = this.level.center(dest.x, dest.z);
    this.hover.position.set(c.x, 0.02, c.z);
    this.hover.visible = true;
  }

  clickAt(px, py) {
    const cell = this.pickCell(px, py);
    if (!cell) return;
    const dest = this.resolve(cell.x, cell.z);
    if (!dest) return;
    const to = this.level.center(dest.x, dest.z);
    const from = this.pos.clone();
    const dist = from.distanceTo(to);
    if (dist < 0.05) return;
    this.move = { from, to, t: 0, dur: Math.max(0.35, dist / SPEED) };
    const dir = to.clone().sub(from);
    this.targetYaw = Math.atan2(-dir.x, -dir.z);
    this.pulse.position.set(to.x, 0.025, to.z);
    this.pulse.visible = true;
    this.pulseT = 0;
    if (this.onFirstMove) { this.onFirstMove(); this.onFirstMove = null; }
  }

  // Walk the straight line toward the clicked cell; stop at the furthest free cell reachable in a straight line.
  resolve(tx, tz) {
    const lv = this.level;
    const from = this.pos;
    const goal = lv.center(tx, tz);
    const [sx, sz] = lv.toCell(from);
    if (sx === tx && sz === tz) return null;
    const cells = [];
    const steps = Math.ceil(from.distanceTo(goal) / (CELL * 0.05));
    const p = new THREE.Vector3();
    for (let i = 1; i <= steps; i++) {
      p.lerpVectors(from, goal, i / steps);
      const [cx, cz] = lv.toCell(p);
      const last = cells[cells.length - 1];
      if (!last || last.x !== cx || last.z !== cz) cells.push({ x: cx, z: cz });
      if (lv.isWall(cx, cz)) break; // nothing beyond a wall
    }
    for (let i = cells.length - 1; i >= 0; i--) {
      const c = cells[i];
      if (c.x === sx && c.z === sz) continue;
      if (lv.isBlocked(c.x, c.z)) continue;
      if (this.lineClear(from, lv.center(c.x, c.z))) return c;
    }
    return null;
  }

  lineClear(a, b) {
    const lv = this.level;
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.28);
    const steps = Math.ceil(len / 0.1);
    const p = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      p.copy(a).addScaledVector(dir, (len * i) / steps);
      for (const o of [0, 1, -1]) {
        const q = p.clone().addScaledVector(side, o);
        const [cx, cz] = lv.toCell(q);
        if (lv.isBlocked(cx, cz)) return false;
      }
    }
    return true;
  }

  update(dt) {
    if (this.move) {
      const m = this.move;
      m.t += dt / m.dur;
      const k = Math.min(m.t, 1);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.pos.lerpVectors(m.from, m.to, e);
      this.bob += dt * 9;
      if (k >= 1) { this.move = null; this.pos.copy(m.to); }
    }
    if (this.targetYaw !== null) {
      let d = this.targetYaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 6);
      this.pitch += (-0.05 - this.pitch) * Math.min(1, dt * 3);
      if (Math.abs(d) < 0.002) this.targetYaw = null;
    }
    if (this.pulse.visible) {
      this.pulseT += dt;
      const s = 1 + this.pulseT * 0.6;
      this.pulse.scale.setScalar((CELL / 1.6) * s);
      this.pulse.material.opacity = Math.max(0, 0.9 - this.pulseT * 0.9);
      if (this.pulseT > 1) this.pulse.visible = false;
    }
    this.applyCamera();
  }

  applyCamera() {
    const bobY = this.move ? Math.sin(this.bob) * 0.04 : 0;
    this.camera.position.set(this.pos.x, EYE + bobY, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.lantern.position.set(this.pos.x, EYE + 0.3, this.pos.z);
  }
}
