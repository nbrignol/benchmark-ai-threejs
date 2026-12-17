// Joueur : vue FPS, regard au glisser (souris / doigt), déplacement en ligne droite
// vers le centre de la case cliquée.
import * as THREE from 'three';
import { CELL } from './level.js';

const EYE = 1.62;
const SPEED = 3.4; // m/s

function makeTileMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(1.0, 0.82, 0.55) },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = abs(vUv * 2.0 - 1.0);
        float edge = max(p.x, p.y);
        float border = smoothstep(0.78, 0.9, edge) * (1.0 - smoothstep(0.95, 1.0, edge));
        float corner = step(0.55, min(p.x, p.y)) * border;
        float fill = (1.0 - edge) * 0.18;
        float v = border * 0.55 + corner * 0.9 + fill;
        float pulse = 0.8 + 0.2 * sin(uTime * 4.0);
        gl_FragColor = vec4(uColor * v * uOpacity * pulse, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

function makePingMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(1.0, 0.78, 0.45) },
      uProgress: { value: 1 },
      uTime: { value: 0 },
      uHold: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uProgress; uniform float uTime; uniform float uHold;
      varying vec2 vUv;
      void main() {
        vec2 q = vUv * 2.0 - 1.0;
        float r = length(q);
        float ringR = mix(0.95, 0.38, uProgress);
        float ring = smoothstep(0.07, 0.0, abs(r - ringR)) * (1.0 - uProgress);
        // losange central qui reste affiché pendant le trajet
        float dia = abs(q.x) + abs(q.y);
        float diamond = smoothstep(0.3, 0.24, dia) * (0.6 + 0.4 * sin(uTime * 6.0));
        float halo = smoothstep(0.6, 0.0, r) * 0.25;
        float v = ring * 1.3 + (diamond + halo) * uHold;
        gl_FragColor = vec4(uColor * v * 1.4, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * t;
};

export class Player {
  constructor(camera, level, dom, scene) {
    this.camera = camera;
    this.camera.rotation.order = 'YXZ';
    this.level = level;
    this.dom = dom;
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.12;
    this.enabled = false;
    this.moving = false;
    this.from = new THREE.Vector3();
    this.to = new THREE.Vector3();
    this.t = 0;
    this.dur = 1;
    this.bob = 0;
    this.bobAmp = 0;
    this.targetCell = null;
    this.autoTurn = false;
    this.targetYaw = 0;
    this.onMove = null;
    this.onFirstMove = null;
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.hoverXY = null;
    this.pointer = null;
    this.invalidTimer = 0;

    // Marqueurs au sol
    const plane = new THREE.PlaneGeometry(CELL * 0.96, CELL * 0.96);
    plane.rotateX(-Math.PI / 2);
    this.hoverMat = makeTileMaterial();
    this.hover = new THREE.Mesh(plane, this.hoverMat);
    this.hover.position.y = 0.035;
    this.hover.renderOrder = 3;
    this.hover.visible = false;
    scene.add(this.hover);
    this.pingMat = makePingMaterial();
    this.ping = new THREE.Mesh(plane, this.pingMat);
    this.ping.position.y = 0.04;
    this.ping.renderOrder = 3;
    this.ping.visible = false;
    scene.add(this.ping);

    this.bindInput();
  }

  reset(cell, yaw = 0) {
    const c = this.level.center(cell.i, cell.j);
    this.pos.copy(c);
    this.yaw = yaw;
    this.pitch = -0.12;
    this.moving = false;
    this.targetCell = null;
    this.ping.visible = false;
    this.hover.visible = false;
    this.applyCamera(0);
  }

  get cell() { return this.level.cellOf(this.pos.x, this.pos.z); }

  bindInput() {
    const el = this.dom;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.pointer) return;
      this.pointer = {
        id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY,
        dist: 0, dragging: false, type: e.pointerType,
      };
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') this.hoverXY = { x: e.clientX, y: e.clientY };
      const p = this.pointer;
      if (!p || p.id !== e.pointerId || !this.enabled) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      p.dist += Math.abs(dx) + Math.abs(dy);
      const threshold = p.type === 'mouse' ? 6 : 12;
      if (!p.dragging && p.dist > threshold) {
        p.dragging = true;
        this.autoTurn = false;
        el.style.cursor = 'grabbing';
      }
      if (p.dragging) {
        const sens = p.type === 'mouse' ? 0.0034 : 0.0052;
        this.yaw += dx * sens;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * sens, -1.15, 0.65);
      }
    });
    const end = (e, cancelled) => {
      const p = this.pointer;
      if (!p || p.id !== e.pointerId) return;
      this.pointer = null;
      el.style.cursor = '';
      if (!cancelled && !p.dragging && this.enabled) this.tap(e.clientX, e.clientY);
    };
    el.addEventListener('pointerup', (e) => end(e, false));
    el.addEventListener('pointercancel', (e) => end(e, true));
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') this.hoverXY = null;
    });
  }

  pick(x, y) {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.level.pickCell(this.raycaster.ray);
  }

  tap(x, y) {
    const hit = this.pick(x, y);
    if (!hit) return;
    const center = this.level.center(hit.i, hit.j);
    if (!hit.walkable) {
      this.flashInvalid(center);
      return;
    }
    const cur = this.cell;
    if (!this.moving && cur.i === hit.i && cur.j === hit.j) return;
    if (this.moving && this.targetCell && this.targetCell.i === hit.i && this.targetCell.j === hit.j) return;
    if (!this.level.lineClear(this.pos.x, this.pos.z, center.x, center.z)) {
      this.flashInvalid(center);
      return;
    }
    this.moveTo(hit, center);
  }

  moveTo(cell, center) {
    this.from.copy(this.pos);
    this.to.copy(center);
    const dist = this.from.distanceTo(this.to);
    this.dur = Math.max(0.45, dist / SPEED + 0.25);
    this.t = 0;
    this.moving = true;
    this.targetCell = cell;
    this.targetYaw = Math.atan2(-(this.to.x - this.from.x), -(this.to.z - this.from.z));
    this.autoTurn = !(this.pointer && this.pointer.dragging);
    this.ping.position.set(center.x, 0.04, center.z);
    this.ping.visible = true;
    this.pingMat.uniforms.uColor.value.setRGB(1.0, 0.78, 0.45);
    this.pingMat.uniforms.uProgress.value = 0;
    this.pingMat.uniforms.uHold.value = 1;
    if (this.onFirstMove) { this.onFirstMove(); this.onFirstMove = null; }
  }

  flashInvalid(center) {
    this.ping.position.set(center.x, 0.04, center.z);
    this.ping.visible = true;
    this.pingMat.uniforms.uColor.value.setRGB(1.0, 0.18, 0.15);
    this.pingMat.uniforms.uProgress.value = 0;
    this.pingMat.uniforms.uHold.value = 0;
    this.invalidTimer = 0.5;
  }

  applyCamera(time) {
    const bobY = Math.sin(this.bob * 2) * 0.035 * this.bobAmp;
    const bobX = Math.cos(this.bob) * 0.02 * this.bobAmp;
    const breathe = Math.sin(time * 0.9) * 0.006;
    this.camera.position.set(this.pos.x, EYE + bobY + breathe, this.pos.z);
    this.camera.rotation.set(this.pitch + breathe * 0.3, this.yaw, bobX * 0.3);
    // petit décalage latéral du balancement
    this.camera.position.x += Math.cos(this.yaw) * bobX;
    this.camera.position.z -= Math.sin(this.yaw) * bobX;
  }

  update(dt, time) {
    this.hoverMat.uniforms.uTime.value = time;
    this.pingMat.uniforms.uTime.value = time;

    if (this.moving) {
      this.t += dt;
      const k = Math.min(1, this.t / this.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // easeInOutQuad
      this.pos.lerpVectors(this.from, this.to, e);
      const speedFactor = Math.sin(Math.PI * k);
      this.bob += dt * 7.5;
      this.bobAmp = THREE.MathUtils.lerp(this.bobAmp, speedFactor, 1 - Math.exp(-dt * 8));
      if (this.autoTurn) this.yaw = lerpAngle(this.yaw, this.targetYaw, 1 - Math.exp(-dt * 3.2));
      if (this.onMove) this.onMove(this.pos);
      if (k >= 1) {
        this.moving = false;
        this.autoTurn = false;
        this.targetCell = null;
      }
    } else {
      this.bobAmp = THREE.MathUtils.lerp(this.bobAmp, 0, 1 - Math.exp(-dt * 6));
    }

    // animation du repère de destination
    const pu = this.pingMat.uniforms;
    if (this.ping.visible) {
      pu.uProgress.value = Math.min(1, pu.uProgress.value + dt * 2.2);
      if (!this.moving && pu.uHold.value > 0) pu.uHold.value = Math.max(0, pu.uHold.value - dt * 4);
      if (this.invalidTimer > 0) this.invalidTimer -= dt;
      if (pu.uProgress.value >= 1 && pu.uHold.value <= 0 && this.invalidTimer <= 0) this.ping.visible = false;
    }

    this.applyCamera(time);

    // survol (souris) : met en évidence la dalle visée
    if (this.enabled && this.hoverXY && !(this.pointer && this.pointer.dragging)) {
      const hit = this.pick(this.hoverXY.x, this.hoverXY.y);
      if (hit) {
        const c = this.level.center(hit.i, hit.j);
        const ok = hit.walkable && this.level.lineClear(this.pos.x, this.pos.z, c.x, c.z);
        const cur = this.cell;
        const self = cur.i === hit.i && cur.j === hit.j && !this.moving;
        this.hover.position.set(c.x, 0.035, c.z);
        this.hover.visible = !self;
        this.hoverMat.uniforms.uColor.value.setRGB(ok ? 1.0 : 1.0, ok ? 0.82 : 0.2, ok ? 0.55 : 0.18);
        const target = ok ? 0.42 : 0.35;
        this.hoverMat.uniforms.uOpacity.value += (target - this.hoverMat.uniforms.uOpacity.value) * Math.min(1, dt * 12);
        this.dom.style.cursor = ok ? 'pointer' : 'not-allowed';
      } else {
        this.hover.visible = false;
        this.dom.style.cursor = '';
      }
    } else if (!(this.pointer && this.pointer.dragging)) {
      this.hover.visible = false;
    }
  }
}
