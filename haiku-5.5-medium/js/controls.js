import * as THREE from 'three';
import { EYE, START_CELL, cellToWorld, worldToCell, isWalkable } from './level.js';

const SPEED = 3.2; // unités par seconde
const DRAG_THRESHOLD = 8; // px avant de considérer un geste comme un glissement
const TAP_MAX_MS = 500;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

export class FPSController {
  constructor({ camera, dom, onArrive }) {
    this.camera = camera;
    this.dom = dom;
    this.onArrive = onArrive;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); // sol, y = 0
    this.hit = new THREE.Vector3();

    this.elapsed = 0;
    this.pointer = null;
    this.bind();
    this.reset();
  }

  reset() {
    this.cell = { ...START_CELL };
    this.pos = cellToWorld(START_CELL.i, START_CELL.j);
    this.from = this.pos.clone();
    this.to = this.pos.clone();
    this.dest = null;
    this.moving = false;
    this.t = 0;
    this.duration = 0;
    this.yaw = Math.PI; // regarde vers +Z (le fond de la salle)
    this.targetYaw = Math.PI;
    this.pitch = 0;
    this.applyCamera();
  }

  bind() {
    const d = this.dom;
    d.addEventListener('pointerdown', (e) => {
      this.pointer = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        lx: e.clientX,
        ly: e.clientY,
        dragged: false,
        t0: performance.now(),
      };
    });
    d.addEventListener('pointermove', (e) => {
      const p = this.pointer;
      if (!p || p.id !== e.pointerId) return;
      const dx = e.clientX - p.lx;
      const dy = e.clientY - p.ly;
      p.lx = e.clientX;
      p.ly = e.clientY;
      if (!p.dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_THRESHOLD) p.dragged = true;
      if (p.dragged) {
        this.yaw -= dx * 0.005;
        this.targetYaw = this.yaw;
        this.pitch = clamp(this.pitch - dy * 0.004, -0.6, 0.6);
      }
    });
    d.addEventListener('pointerup', (e) => {
      const p = this.pointer;
      if (!p || p.id !== e.pointerId) return;
      this.pointer = null;
      if (!p.dragged && performance.now() - p.t0 < TAP_MAX_MS) this.handleTap(e.clientX, e.clientY);
    });
    d.addEventListener('pointercancel', () => {
      this.pointer = null;
    });
  }

  // Clic / tap : on projette le pointeur sur le sol et on vise la dalle touchée
  handleTap(x, y) {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.plane, this.hit)) return;

    const c = worldToCell(this.hit.x, this.hit.z);
    if (!isWalkable(c.i, c.j)) return;
    if (!this.moving && c.i === this.cell.i && c.j === this.cell.j) return;
    this.moveTo(c);
  }

  // Vérifie que la ligne droite ne traverse aucune case bloquée
  pathClear(a, b) {
    const dist = a.distanceTo(b);
    const steps = Math.max(2, Math.ceil(dist / 0.2));
    for (let s = 1; s < steps; s++) {
      const k = s / steps;
      const x = a.x + (b.x - a.x) * k;
      const z = a.z + (b.z - a.z) * k;
      const c = worldToCell(x, z);
      if (!isWalkable(c.i, c.j)) return false;
    }
    return true;
  }

  moveTo(c) {
    const target = cellToWorld(c.i, c.j);
    if (!this.pathClear(this.pos, target)) return;

    const dir = new THREE.Vector3().subVectors(target, this.pos);
    dir.y = 0;
    const dist = dir.length();
    if (dist < 0.01) return;

    // yaw : le regard suit la direction de marche
    this.targetYaw = Math.atan2(-dir.x, -dir.z);
    this.from.copy(this.pos);
    this.to.copy(target);
    this.dest = c;
    this.t = 0;
    this.duration = dist / SPEED;
    this.moving = true;
  }

  update(dt) {
    this.elapsed += dt;
    if (this.moving) {
      this.t += dt / Math.max(this.duration, 0.001);
      const k = Math.min(this.t, 1);
      this.pos.lerpVectors(this.from, this.to, easeInOut(k));
      if (k >= 1) {
        this.moving = false;
        this.pos.copy(this.to);
        this.cell = this.dest;
        if (this.onArrive) this.onArrive(this.cell.i, this.cell.j);
      }
    }
    this.yaw += angleDiff(this.targetYaw, this.yaw) * Math.min(1, dt * 8);
    this.applyCamera();
  }

  applyCamera() {
    const bob = this.moving ? Math.sin(this.elapsed * 12) * 0.035 : 0;
    this.camera.position.set(this.pos.x, EYE + bob, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
