/* The Lost Castle — player: first-person camera driven by the pointer.
   Click / tap a slab  -> glide in a straight line to the centre of that slab.
   Drag                -> look around (the world follows the finger).
   Arrow keys / ZQSD   -> optional: turn, step forward or back. */
(function () {
  'use strict';
  const LC = window.LC;
  const THREE = window.THREE;
  if (!THREE) return;

  const CELL = LC.CELL;
  const RADIUS = 0.28;       // body radius used for the straight-line test
  const V_MAX = 3.7;         // walking speed, m/s
  const STRIDE = 0.82;       // metres per footstep
  const REACH = 26;          // farthest slab that can be picked
  const PITCH_REST = -0.09;

  class Player {
    constructor(level, dom) {
      this.level = level;
      this.dom = dom;
      this.camera = new THREE.PerspectiveCamera(68, 1, 0.05, 80);
      this.camera.rotation.order = 'YXZ';
      level.scene.add(this.camera);        // the victory gems are children of the camera

      this.pos = new THREE.Vector2();
      this.enabled = false;
      this.keys = {};
      this._ray = new THREE.Vector3();
      this._flash = 0;

      const quad = new THREE.PlaneGeometry(CELL, CELL);
      const mk = () => {
        const m = new THREE.Mesh(quad, LC.shaders.marker());
        m.rotation.x = -Math.PI / 2;
        m.position.y = 0.03;
        m.renderOrder = 3;
        m.visible = false;
        level.scene.add(m);
        return m;
      };
      this.hover = mk();      // the slab under the pointer
      this.goal = mk();       // the slab being walked to
      this.goal.material.uniforms.uPulse.value = 1;

      this.reset();
      this._bind();
    }

    reset() {
      const s = this.level.start;
      this.pos.set(s.x, s.z);
      this.yaw = this.yawT = s.yaw;
      this.pitch = this.pitchT = PITCH_REST;
      this.target = null;
      this.speed = 0;
      this.walked = 0;
      this.bob = 0;
      this.autoTurn = false;
      this.moveYaw = 0;
      this.pointerId = null;
      this.dragging = false;
      this.hasMouse = false;
      this.hover.visible = this.goal.visible = false;
      this.hover.material.uniforms.uAlpha.value = 0;
      this.goal.material.uniforms.uAlpha.value = 0;
      this._apply(0);
    }

    setAspect(aspect) {
      // a taller field of view on portrait screens keeps the dungeon readable on phones
      this.camera.fov = aspect < 1 ? LC.lerp(68, 88, LC.clamp01((1 - aspect) / 0.55)) : 68;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }

    get moving() {
      return !!this.target;
    }
    get cell() {
      return this.level.cellAt(this.pos.x, this.pos.y);
    }

    /* ---------------------------------------------------------- input */
    _bind() {
      const el = this.dom;
      const dragPx = LC.isTouch ? 11 : 6;

      el.addEventListener('pointerdown', (e) => {
        if (!this.enabled || this.pointerId !== null) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        this.pointerId = e.pointerId;
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
        this.downX = this.lastX = e.clientX;
        this.downY = this.lastY = e.clientY;
        this.downAt = performance.now();
        this.dragging = false;
      });

      el.addEventListener('pointermove', (e) => {
        this.hasMouse = e.pointerType === 'mouse';
        this.mouseX = e.clientX;
        this.mouseY = e.clientY;
        if (e.pointerId !== this.pointerId) return;
        if (!this.dragging && Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > dragPx) {
          this.dragging = true;
          this.autoTurn = false;
          this.lastX = e.clientX;
          this.lastY = e.clientY;
        }
        if (this.dragging) {
          // "grab the world": the view follows the pointer, a bit faster than 1:1 so a short drag is enough
          const sens = (2.3 * this.camera.fov * Math.PI) / 180 / window.innerHeight;
          this.yawT += (e.clientX - this.lastX) * sens;
          this.pitchT = LC.clamp(this.pitchT + (e.clientY - this.lastY) * sens, -1.15, 1.0);
          this.lastX = e.clientX;
          this.lastY = e.clientY;
        }
      });

      const release = (e, cancelled) => {
        if (e.pointerId !== this.pointerId) return;
        this.pointerId = null;
        const wasDrag = this.dragging;
        this.dragging = false;
        if (cancelled || wasDrag || !this.enabled) return;
        if (performance.now() - this.downAt < 800) this._click(e.clientX, e.clientY);
      };
      el.addEventListener('pointerup', (e) => release(e, false));
      el.addEventListener('pointercancel', (e) => release(e, true));
      el.addEventListener('pointerleave', () => { this.hasMouse = false; });
      el.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('keydown', (e) => {
        if (!this.enabled) return;
        const k = e.key.toLowerCase();
        this.keys[k] = true;
        if (e.repeat) return;
        if (k === 'arrowup' || k === 'z' || k === 'w') this._step(1);
        if (k === 'arrowdown' || k === 's') this._step(-1);
      });
      window.addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });
      window.addEventListener('blur', () => { this.keys = {}; });
    }

    /**
     * Which slab is under a screen point?
     * Returns null when the pointer is not on a visible slab, else {c, r, x, z, ok}
     * where ok means "reachable in a straight line".
     */
    pick(clientX, clientY) {
      const cam = this.camera, lv = this.level;
      const rect = this.dom.getBoundingClientRect();
      const v = this._ray.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1, 0.5).unproject(cam);
      v.sub(cam.position).normalize();
      if (v.y > -0.03) return null;
      const t = -cam.position.y / v.y;
      if (t > REACH) return null;
      const hx = cam.position.x + v.x * t, hz = cam.position.z + v.z * t;
      const c = Math.floor(hx / CELL), r = Math.floor(hz / CELL);
      if (lv.isWall(c, r)) return null;
      if (lv.viewBlocked(cam.position.x, cam.position.z, hx, hz)) return null;
      const here = this.cell;
      if (!this.target && here.c === c && here.r === r) return null;
      const p = lv.center(c, r);
      const ok = lv.isWalkable(c, r) && !lv.segmentBlocked(this.pos.x, this.pos.y, p.x, p.z, RADIUS);
      return { c, r, x: p.x, z: p.z, ok };
    }

    _click(x, y) {
      const hit = this.pick(x, y);
      if (!hit) return;
      if (hit.ok) {
        this.moveTo(hit, true);
      } else {
        // show why nothing happens: this slab cannot be reached in a straight line
        this._flash = 0.7;
        this._flashCell = hit;
        LC.emit('player:blocked');
      }
    }

    /** Walk in a straight line to the centre of a slab. */
    moveTo(cell, turn) {
      this.target = { x: cell.x, z: cell.z, c: cell.c, r: cell.r };
      this.moveYaw = Math.atan2(-(cell.x - this.pos.x), -(cell.z - this.pos.y));
      this.autoTurn = !!turn;
      this.goal.position.set(cell.x, 0.035, cell.z);
      this.goal.visible = true;
      LC.emit('player:move');
    }

    /** Keyboard: one slab forward (dir = 1) or backward (-1) along the nearest of 8 directions. */
    _step(dir) {
      if (this.target) return;
      const dc = Math.round(-Math.sin(this.yaw)) * dir, dr = Math.round(-Math.cos(this.yaw)) * dir;
      if (!dc && !dr) return;
      const here = this.cell;
      const c = here.c + dc, r = here.r + dr;
      const p = this.level.center(c, r);
      if (this.level.isWalkable(c, r) && !this.level.segmentBlocked(this.pos.x, this.pos.y, p.x, p.z, RADIUS)) {
        this.moveTo({ c, r, x: p.x, z: p.z }, false);
      } else {
        LC.emit('player:blocked');
      }
    }

    /* --------------------------------------------------------- update */
    update(dt, t) {
      const k = this.keys;
      if (this.enabled) {
        const turn = (k.arrowleft || k.q || k.a ? 1 : 0) - (k.arrowright || k.d ? 1 : 0);
        if (turn) {
          this.yawT += turn * 2.1 * dt;
          this.autoTurn = false;
        }
      }

      // glide towards the centre of the target slab: accelerate, cruise, brake
      let stepped = false;
      if (this.target) {
        const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.y;
        const dist = Math.hypot(dx, dz);
        const want = Math.min(V_MAX, Math.sqrt(2 * 5.5 * dist) + 0.3);
        this.speed += LC.clamp(want - this.speed, -16 * dt, 7.5 * dt);
        const step = Math.min(dist, this.speed * dt);
        if (dist - step < 0.004) {
          this.pos.set(this.target.x, this.target.z);
          this.target = null;
          this.speed = 0;
          LC.emit('player:arrive', this.cell);
        } else {
          this.pos.x += (dx / dist) * step;
          this.pos.y += (dz / dist) * step;
        }
        const before = Math.floor(this.walked / STRIDE + 0.25);
        this.walked += step;
        stepped = Math.floor(this.walked / STRIDE + 0.25) !== before;
        if (this.autoTurn) {
          // turn to face the way we are going, and level the gaze
          this.yawT += LC.angleDelta(this.yawT, this.moveYaw) * (1 - Math.exp(-3.4 * dt));
          this.pitchT = LC.damp(this.pitchT, PITCH_REST, 2.2, dt);
        }
      }
      if (stepped) LC.emit('player:step');

      this.yaw += (this.yawT - this.yaw) * (1 - Math.exp(-22 * dt));
      this.pitch += (this.pitchT - this.pitch) * (1 - Math.exp(-22 * dt));
      this.bob = LC.damp(this.bob, this.target ? Math.min(1, this.speed / V_MAX) : 0, 8, dt);
      this._apply(t);
      this._markers(dt);
    }

    _apply(t) {
      const cam = this.camera;
      const ph = (this.walked / STRIDE) * Math.PI * 2;
      const m = LC.reducedMotion ? 0.3 : 1;
      cam.position.set(this.pos.x, LC.EYE + Math.sin(ph) * 0.034 * this.bob * m + Math.sin(t * 1.3) * 0.006, this.pos.y);
      cam.rotation.set(this.pitch + Math.cos(ph) * 0.004 * this.bob * m, this.yaw, Math.sin(ph / 2) * 0.009 * this.bob * m);
      cam.updateMatrixWorld();
    }

    _markers(dt) {
      const hu = this.hover.material.uniforms, gu = this.goal.material.uniforms;
      let show = 0, blocked = 0;
      if (this._flash > 0) {
        // feedback after a click on a slab that cannot be reached
        this._flash -= dt;
        const f = this._flashCell;
        this.hover.position.set(f.x, 0.03, f.z);
        show = Math.min(1, this._flash * 3);
        blocked = 1;
      } else if (this.enabled && this.hasMouse && !this.dragging) {
        const hit = this.pick(this.mouseX, this.mouseY);
        if (hit && !(this.target && hit.c === this.target.c && hit.r === this.target.r)) {
          this.hover.position.set(hit.x, 0.03, hit.z);
          show = hit.ok ? 0.85 : 0.6;
          blocked = hit.ok ? 0 : 1;
        }
        this.dom.style.cursor = hit && hit.ok ? 'pointer' : 'grab';
      } else if (this.dragging) {
        this.dom.style.cursor = 'grabbing';
      }
      hu.uBlocked.value = blocked;
      hu.uAlpha.value = show ? LC.damp(hu.uAlpha.value, show, 18, dt) : LC.damp(hu.uAlpha.value, 0, 12, dt);
      this.hover.visible = hu.uAlpha.value > 0.01;

      gu.uAlpha.value = LC.damp(gu.uAlpha.value, this.target ? 1 : 0, this.target ? 14 : 5, dt);
      this.goal.visible = gu.uAlpha.value > 0.01;
    }
  }

  LC.Player = Player;
})();
