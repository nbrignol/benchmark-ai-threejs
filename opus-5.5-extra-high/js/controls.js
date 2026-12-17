/* ==========================================================================
   The Lost Castle — first-person controls (mouse + touch)
   - short tap / click on a floor slab: walk there in a straight line and stop
     exactly at the centre of the slab (A* fallback around corners, every leg
     still a straight segment)
   - drag: look around (yaw free, pitch clamped)
   ========================================================================== */
(function () {
  'use strict';
  const LC = window.LC;

  const MAX_SPEED = 3.4;   // m/s
  const ACCEL = 7.5;       // m/s²
  const DECEL = 6.0;       // m/s²
  const STEP_LEN = 0.78;   // metres per footstep

  class Controls {
    constructor(canvas, camera, world, hooks) {
      const THREE = window.THREE;
      this.canvas = canvas;
      this.camera = camera;
      this.world = world;
      this.level = world.level;
      this.hooks = hooks || {};
      this.raycaster = new THREE.Raycaster();
      this.ndc = new THREE.Vector2();
      this.sphere = new THREE.Sphere();
      this.pos = new THREE.Vector3();
      this.enabled = false;
      this.pointer = null;
      this.mouse = null;
      this.yawVel = 0;
      camera.rotation.order = 'YXZ';
      this.reset();

      canvas.addEventListener('pointerdown', (e) => this.onDown(e));
      window.addEventListener('pointermove', (e) => this.onMove(e));
      window.addEventListener('pointerup', (e) => this.onUp(e));
      window.addEventListener('pointercancel', (e) => this.onUp(e, true));
      canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.mouse = null; });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    reset() {
      const s = this.level.toWorld(this.level.start.x, this.level.start.z);
      this.pos.set(s.x, LC.EYE, s.z);
      this.yaw = 0;               // looking north (-Z)
      this.pitch = -0.1;
      this.path = [];
      this.moving = false;
      this.speed = 0;
      this.amp = 0;
      this.phase = 0;
      this.lastStep = 0;
      this.goal = null;
      this.autoYaw = true;
      this.yawVel = 0;
      if (this.world.dest) this.world.dest.visible = false;
      if (this.world.hover) this.world.hover.visible = false;
      this.apply(0);
    }

    setEnabled(on) {
      this.enabled = on;
      if (!on) {
        this.pointer = null;
        this.world.hover.visible = false;
        this.canvas.classList.remove('dragging', 'can-move');
      }
    }

    get cell() { return this.level.toCell(this.pos.x, this.pos.z); }

    // ---- picking -----------------------------------------------------------
    rayAt(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      this.raycaster.setFromCamera(this.ndc, this.camera);
      return this.raycaster.ray;
    }

    /** What would a click at (x, y) do? → { cell, gem } or null */
    targetAt(clientX, clientY) {
      const ray = this.rayAt(clientX, clientY);
      // gems are generous targets
      for (const g of this.world.gems) {
        if (g.state !== 'idle') continue;
        this.sphere.set(g.root.position, 0.7);
        // (ignore gems hidden behind a wall)
        if (ray.intersectsSphere(this.sphere) && !this.level.rayBlocked(ray.origin, ray.direction, ray.origin.distanceTo(g.root.position) - 0.5)) {
          return { cell: g.approach, gem: g };
        }
      }
      const hit = this.level.pick(ray.origin, ray.direction);
      if (!hit) return null;
      const cur = this.cell;
      const cell = this.level.nearestWalkable(hit.x, hit.z, cur.x, cur.z);
      return cell ? { cell, wall: hit.wall } : null;
    }

    // ---- pointer events --------------------------------------------------------
    onDown(e) {
      if (!this.enabled || this.pointer) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.pointer = { id: e.pointerId, type: e.pointerType, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), drag: false };
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      this.yawVel = 0;
      if (this.hooks.onInteract) this.hooks.onInteract();
    }

    onMove(e) {
      const p = this.pointer;
      if (p && e.pointerId === p.id) {
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (!p.drag && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > (p.type === 'touch' ? 12 : 6)) {
          p.drag = true;
          this.canvas.classList.add('dragging');
          this.autoYaw = false; // the player takes over the view
        }
        if (p.drag) {
          // "grab the world" style: the view follows the finger / cursor
          const k = (p.type === 'touch' ? 0.0048 : 0.0036) * (this.camera.fov / 70);
          this.yaw += dx * k;
          this.pitch = LC.clamp(this.pitch + dy * k, -0.75, 0.6);
          this.yawVel = LC.lerp(this.yawVel, dx * k * 60, 0.5);
        }
      }
      if (e.pointerType === 'mouse') this.mouse = { x: e.clientX, y: e.clientY };
    }

    onUp(e, cancelled) {
      const p = this.pointer;
      if (!p || e.pointerId !== p.id) return;
      this.pointer = null;
      this.canvas.classList.remove('dragging');
      try { this.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (!p.drag) this.yawVel = 0;
      if (cancelled || p.drag || !this.enabled) return;
      if (performance.now() - p.t0 > 650) return;
      const target = this.targetAt(e.clientX, e.clientY);
      if (target) this.go(target.cell);
    }

    // ---- movement --------------------------------------------------------------
    go(cell) {
      if (!cell) return false;
      const end = this.level.toWorld(cell.x, cell.z);
      if (Math.hypot(end.x - this.pos.x, end.z - this.pos.z) < 0.05) return false;
      const route = this.level.route(this.pos.x, this.pos.z, cell);
      if (!route || !route.length) return false;
      this.path = route;
      this.goal = cell;
      this.moving = true;
      this.autoYaw = true;
      this.yawVel = 0;
      const d = this.world.dest;
      d.position.set(end.x, d.position.y, end.z);
      d.visible = true;
      if (this.hooks.onMoveStart) this.hooks.onMoveStart(cell);
      return true;
    }

    remaining() {
      let d = 0, px = this.pos.x, pz = this.pos.z;
      for (const p of this.path) { d += Math.hypot(p.x - px, p.z - pz); px = p.x; pz = p.z; }
      return d;
    }

    update(dt) {
      // inertia after a quick drag
      if (!this.pointer && Math.abs(this.yawVel) > 0.001) {
        this.yaw += this.yawVel * dt;
        this.yawVel *= Math.exp(-6 * dt);
      }

      let moved = 0;
      if (this.moving) {
        const rem = this.remaining();
        const cap = Math.min(MAX_SPEED, Math.sqrt(2 * DECEL * rem) + 0.3);
        this.speed = Math.min(this.speed + ACCEL * dt, cap);
        let step = this.speed * dt;
        let dirX = 0, dirZ = 0;
        while (step > 0 && this.path.length) {
          const p = this.path[0];
          const dx = p.x - this.pos.x, dz = p.z - this.pos.z;
          const d = Math.hypot(dx, dz);
          if (d > 1e-6) { dirX = dx / d; dirZ = dz / d; }
          if (step >= d) {
            this.pos.x = p.x;
            this.pos.z = p.z;
            this.path.shift();
            step -= d;
            moved += d;
          } else {
            this.pos.x += (dx / d) * step;
            this.pos.z += (dz / d) * step;
            moved += step;
            step = 0;
          }
        }
        // turn gently towards where we are walking (unless the player is looking around)
        if (this.autoYaw && (dirX || dirZ) && !(this.pointer && this.pointer.drag)) {
          const want = Math.atan2(-dirX, -dirZ);
          this.yaw += LC.angleDiff(this.yaw, want) * (1 - Math.exp(-3.4 * dt));
          this.pitch = LC.damp(this.pitch, -0.1, 1.5, dt);
        }
        if (!this.path.length) {
          // arrived: exactly on the slab centre
          const c = this.level.toWorld(this.goal.x, this.goal.z);
          this.pos.x = c.x;
          this.pos.z = c.z;
          this.moving = false;
          this.speed = 0;
          this.world.dest.visible = false;
          if (this.hooks.onArrive) this.hooks.onArrive(this.goal);
        }
      }

      // head bob + footsteps
      this.amp = LC.damp(this.amp, this.moving ? this.speed / MAX_SPEED : 0, 6, dt);
      this.phase += (moved / STEP_LEN) * Math.PI;
      const stepIdx = Math.floor(this.phase / Math.PI);
      if (stepIdx !== this.lastStep) {
        this.lastStep = stepIdx;
        if (this.moving && this.hooks.onStep) this.hooks.onStep();
      }
      this.apply(dt);
      this.updateHover();
    }

    apply() {
      const a = this.amp;
      const bobY = Math.abs(Math.sin(this.phase)) * 0.055 * a - 0.02 * a;
      const side = Math.sin(this.phase) * 0.025 * a;
      const cosY = Math.cos(this.yaw), sinY = Math.sin(this.yaw);
      this.camera.position.set(this.pos.x + cosY * side, LC.EYE + bobY, this.pos.z - sinY * side);
      this.camera.rotation.set(this.pitch + bobY * 0.15, this.yaw, Math.sin(this.phase) * 0.006 * a);
      this.camera.updateMatrixWorld();
    }

    updateHover() {
      const hover = this.world.hover;
      if (!this.enabled || !this.mouse || (this.pointer && this.pointer.drag)) {
        hover.visible = false;
        this.canvas.classList.remove('can-move');
        return;
      }
      const t = this.targetAt(this.mouse.x, this.mouse.y);
      const cur = this.cell;
      const show = !!t && !(t.cell.x === cur.x && t.cell.z === cur.z && !this.moving);
      hover.visible = show;
      this.canvas.classList.toggle('can-move', show);
      if (show) {
        const w = this.level.toWorld(t.cell.x, t.cell.z);
        hover.position.set(w.x, hover.position.y, w.z);
      }
    }
  }

  LC.Controls = Controls;
})();
