// Partie : scène du donjon, joueur, gemmes, effets et écran de victoire.
import * as THREE from 'three';
import { Level } from './level.js';
import { Player } from './player.js';
import { Gem, createTrophyGem, createRuneCircle } from './gems.js';
import { ParticleSystem, emitGemBurst, Embers, createDust, Shockwaves, LightBeams } from './fx.js';
import { Hud } from './hud.js';

const PICK_RADIUS = 1.25;

export class Game {
  constructor(renderer, { mobile }) {
    this.renderer = renderer;
    this.mobile = mobile;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07060c);
    this.scene.fog = new THREE.FogExp2(0x0b0914, 0.038);
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 80);
    this.scene.add(this.camera);

    // Lumière d'ambiance froide (lisibilité) + petite lumière chaude portée par le joueur
    this.scene.add(new THREE.HemisphereLight(0x7084d8, 0x2a1a14, 0.85));
    const fill = new THREE.PointLight(0xffd6a8, 1.6, 7, 2);
    fill.position.set(0, 0.35, 0.2);
    this.camera.add(fill);

    this.level = new Level();
    this.level.build(this.scene, { maxShadows: mobile ? 3 : 6 });

    this.player = new Player(this.camera, this.level, renderer.domElement, this.scene);
    this.player.onMove = (p) => this.checkGems(p);

    this.gems = this.level.gemCells.map((c) => {
      const g = new Gem();
      g.root.position.copy(this.level.center(c.i, c.j));
      this.scene.add(g.root);
      return g;
    });

    this.ps = new ParticleSystem(900);
    this.scene.add(this.ps.points);
    this.embers = new Embers(this.ps, this.level.flameWorld);
    const b = this.level.bounds;
    this.dust = createDust(mobile ? 260 : 600, b.min, b.max);
    this.scene.add(this.dust);
    this.shock = new Shockwaves(this.scene);
    this.beams = new LightBeams(this.scene);

    this.hud = new Hud();
    this.collected = 0;
    this.state = 'idle';
    this.victory = null;
    this.tmp = new THREE.Vector3();
  }

  start() {
    this.gems.forEach((g) => g.reset());
    this.collected = 0;
    this.hud.reset();
    this.hud.hideVictory();
    this.hud.show();
    if (this.victory) this.victory.group.visible = false;
    this.player.reset(this.level.start, 0);
    this.player.enabled = true;
    this.player.onFirstMove = () => setTimeout(() => this.hud.fadeHint(), 2500);
    this.state = 'play';
  }

  checkGems(pos) {
    for (const g of this.gems) {
      if (g.state !== 'idle') continue;
      const d = Math.hypot(pos.x - g.root.position.x, pos.z - g.root.position.z);
      if (d < PICK_RADIUS) this.collect(g);
    }
  }

  collect(gem) {
    const index = this.collected++;
    const total = this.gems.length;
    const anchor = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    // la gemme vient se placer devant le regard du joueur
    const anchorFn = () => {
      this.camera.getWorldPosition(anchor);
      this.camera.getWorldDirection(fwd);
      fwd.y = Math.max(-0.3, Math.min(0.3, fwd.y));
      fwd.normalize();
      return anchor.addScaledVector(fwd, 1.45).add(new THREE.Vector3(0, -0.08, 0));
    };
    gem.collect((p) => {
      emitGemBurst(this.ps, p);
      this.shock.spawn(p, 0xff3a6a, 4.5, 0.75);
      this.shock.spawn(p, 0xffc890, 2.5, 0.5);
      this.beams.spawn(p);
      this.hud.flashScreen();
      const s = this.toScreen(p);
      this.hud.flyGem(s.x, s.y, index, () => {
        if (index === total - 1) setTimeout(() => this.startVictory(), 650);
      });
    }, anchorFn);
  }

  toScreen(p) {
    const v = this.tmp.copy(p).project(this.camera);
    // si la gemme est hors champ, on part du centre de l'écran
    if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) v.set(0, 0, 0);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }

  // ---------- Victoire : 3 gemmes animées devant la caméra ----------
  buildVictory() {
    const group = new THREE.Group();
    group.position.set(0, 0, 0);

    // voile sombre puis effacement du z-buffer : les gemmes sont dessinées par-dessus le décor
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshBasicMaterial({ color: 0x05030a, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }),
    );
    veil.position.z = -0.6;
    veil.renderOrder = 100;
    veil.onAfterRender = (r) => {
      // le masque de profondeur doit être actif pour que gl.clear(DEPTH) ait un effet
      r.state.buffers.depth.setMask(true);
      r.clearDepth();
    };
    group.add(veil);

    const stage = new THREE.Group();
    stage.position.set(0, -0.05, -2.8);
    group.add(stage);

    const circle = createRuneCircle();
    circle.rotation.set(0, 0, 0);
    circle.position.set(0, 0, -0.9);
    circle.scale.setScalar(1.25);
    circle.material.uniforms.uOpacity.value = 0;
    circle.material.fog = false;
    stage.add(circle);

    const gems = [0, 1, 2].map(() => {
      const g = createTrophyGem();
      stage.add(g.root);
      return g;
    });

    const ps = new ParticleSystem(300);
    ps.points.material.depthTest = false;
    stage.add(ps.points);

    group.traverse((o) => {
      if (o !== veil) o.renderOrder = 101;
    });
    ps.points.renderOrder = 102;
    circle.renderOrder = 101;

    this.camera.add(group);
    this.victory = { group, veil, stage, circle, gems, ps, t: 0, emitAcc: 0 };
  }

  startVictory() {
    if (this.state === 'victory') return;
    this.state = 'victory';
    this.player.enabled = false;
    this.player.hover.visible = false;
    this.hud.fadeHint();
    if (!this.victory) this.buildVictory();
    const v = this.victory;
    v.group.visible = true;
    v.t = 0;
    v.gems.forEach((g) => {
      g.reset();
      g.root.scale.setScalar(0.0001);
    });
    this.hud.showVictory();
  }

  updateVictory(dt, time) {
    const v = this.victory;
    v.t += dt;
    const t = v.t;
    v.veil.material.opacity = Math.min(0.6, t * 0.6);
    v.circle.material.uniforms.uOpacity.value = Math.min(0.55, Math.max(0, (t - 0.6) * 0.5));
    v.circle.material.uniforms.uTime.value = time;
    v.circle.rotation.z = time * 0.15;

    // rayon de l'orbite adapté à la largeur visible
    const halfW = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 2.8 * this.camera.aspect;
    const R = Math.min(0.95, halfW * 0.62);
    const gemScale = Math.min(1.25, R * 1.4); // écrans étroits : gemmes plus petites
    v.gems.forEach((g, i) => {
      const appear = THREE.MathUtils.clamp((t - 0.5 - i * 0.3) / 0.9, 0, 1);
      // ressort élastique à l'apparition
      const el = appear === 0 ? 0 : appear === 1 ? 1
        : Math.pow(2, -10 * appear) * Math.sin((appear * 10 - 0.75) * (2 * Math.PI) / 3) + 1;
      const a = (i / 3) * Math.PI * 2 + time * 0.55 + Math.PI / 2;
      g.root.position.set(Math.cos(a) * R, Math.sin(time * 1.4 + i * 2) * 0.08 + Math.sin(a) * 0.12, Math.sin(a) * R * 0.45);
      g.root.scale.setScalar(Math.max(0.0001, el * gemScale));
      g.update(time, dt);
      g.spin.rotation.y += dt * 1.2;
      g.material.uniforms.uGlow.value = 1.15 + Math.sin(time * 3 + i) * 0.15;
      // petite gerbe d'étincelles à l'apparition
      if (appear > 0 && !g._burst) {
        g._burst = true;
        const p = g.root.position.clone();
        for (let k = 0; k < 40; k++) {
          const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(0.8 + Math.random() * 1.6);
          v.ps.emit(p, dir, new THREE.Color(2.2, 0.5 + Math.random() * 0.6, 0.8), 0.03 + Math.random() * 0.04, 0.8 + Math.random() * 0.8, 2.2, 0.3);
        }
      }
    });
    // pluie d'étincelles continue autour des gemmes
    v.emitAcc += dt * 26;
    while (v.emitAcc > 1) {
      v.emitAcc -= 1;
      const g = v.gems[(Math.random() * 3) | 0];
      const p = g.root.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 0));
      v.ps.emit(p, new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.3 + Math.random() * 0.5, 0), new THREE.Color(2.0, 0.7, 0.9), 0.02 + Math.random() * 0.025, 1 + Math.random(), 0.8, 0.2);
    }
    v.ps.update(dt);
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 78 : 70;
    this.camera.updateProjectionMatrix();
  }

  update(dt, time) {
    this.level.update(time);
    for (const g of this.gems) g.update(time, dt);
    this.player.update(dt, time);
    this.embers.update(dt);
    this.ps.update(dt);
    this.dust.material.uniforms.uTime.value = time;
    this.shock.update(dt);
    this.beams.update(dt);
    if (this.state === 'victory' && this.victory) this.updateVictory(dt, time);
  }
}
