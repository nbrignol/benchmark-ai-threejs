import * as THREE from 'three';
import { buildDungeon, GRID, HALF } from './dungeon.js';
import { createGems } from './gems.js';
import { LOW, MAX_DPR } from './quality.js';

// Moteur de jeu : vue FPS, sol en grille, déplacement par clic/toucher sur une dalle.
const EYE = 1.6, SPEED = 3.2;

// Centre de la dalle contenant le point (x, z), borné à la grille
export function snapToCell(x, z) {
  const f = (v) => {
    const i = THREE.MathUtils.clamp(Math.floor((v + HALF) / GRID.size), 0, GRID.cells - 1);
    return -HALF + (i + 0.5) * GRID.size;
  };
  return new THREE.Vector2(f(x), f(z));
}

export function startGame(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MAX_DPR));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = LOW ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 80);
  camera.rotation.order = 'YXZ';
  camera.position.set(0, EYE, 12);               // départ au sud, face à l'autel

  const start = location.hash.match(/@(-?[\d.]+),(-?[\d.]+)/);   // raccourci dev : /#game@x,z
  if (start) camera.position.set(+start[1], EYE, +start[2]);
  const dungeon = buildDungeon(scene);
  window.__lc = { camera, get dest() { return dest; } };          // aide au débogage / tests

  // gemmes magiques + HUD
  const hudCount = document.getElementById('gem-count');
  const hudIcons = document.querySelectorAll('#hud .gem-ico');
  hudCount.textContent = '0';
  hudIcons.forEach((i) => i.classList.remove('got', 'pop'));
  const gems = createGems(scene, [[0, -10], [-10, 6], [12, 6]], {
    onCollect(n, total) {
      hudCount.textContent = String(n);
      const ico = hudIcons[n - 1]; ico.classList.add('got', 'pop');
      setTimeout(() => ico.classList.remove('pop'), 700);
      if (n === total) dispatchEvent(new CustomEvent('lostcastle:win'));   // étape 5 : écran « Bravo »
    },
  });

  // petite lanterne du joueur pour garder la lisibilité
  const lantern = new THREE.PointLight(0xffc890, 20, 0, 2);
  scene.add(lantern);

  // surbrillance de la dalle visée + marqueur de destination
  const hl = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID.size * 0.94, GRID.size * 0.94),
    new THREE.MeshBasicMaterial({ color: 0xffd39a, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  hl.rotation.x = -Math.PI / 2; hl.position.y = 0.02; hl.visible = false; scene.add(hl);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 32), new THREE.MeshBasicMaterial({ color: 0xffd39a, transparent: true, opacity: .8, side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.03; marker.visible = false; scene.add(marker);

  // --- Entrées : glisser = regarder, clic/toucher bref = se déplacer ---
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let yaw = 0, pitch = 0, down = null, dest = null;

  const pick = (cx, cy) => {
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(dungeon.floor)[0]?.point ?? null;
  };

  // Destination effective : si le trajet droit traverse un obstacle, on s'arrête sur la dernière dalle libre avant lui
  function resolveDest(target) {
    if (dungeon.isBlocked(target.x, target.y)) return null;
    const a = new THREE.Vector2(camera.position.x, camera.position.z);
    const len = a.distanceTo(target), n = Math.ceil(len / 0.25);
    let last = null;
    for (let i = 1; i <= n; i++) {
      const p = a.clone().lerp(target, i / n);
      if (dungeon.isBlocked(p.x, p.y)) return last && last.distanceTo(a) > 0.3 ? last : null;
      last = snapToCell(p.x, p.y);
    }
    return target;
  }

  const onDown = (e) => { down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, drag: false }; canvas.setPointerCapture?.(e.pointerId); };
  const onMove = (e) => {
    if (down) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.drag = true;
      if (down.drag) {
        yaw -= (e.clientX - down.lx) * 0.005;
        pitch = THREE.MathUtils.clamp(pitch - (e.clientY - down.ly) * 0.005, -0.9, 0.7);
      }
      down.lx = e.clientX; down.ly = e.clientY;
    }
    if (e.pointerType === 'mouse') {
      const p = pick(e.clientX, e.clientY);
      if (p) { const c = snapToCell(p.x, p.z); hl.position.set(c.x, 0.02, c.y); hl.visible = !down?.drag && !dungeon.isBlocked(c.x, c.y); } else hl.visible = false;
    }
  };
  const onUp = (e) => {
    if (down && !down.drag) {
      const p = pick(e.clientX, e.clientY);
      if (p) { const c = snapToCell(p.x, p.z); dest = resolveDest(c); }
    }
    down = null;
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => { down = null; });

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // --- Boucle ---
  const clock = new THREE.Clock();
  let raf = 0, alive = true, bob = 0;
  const mv = new THREE.Vector2();

  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

    if (dest) {                                       // ligne droite vers le centre de la dalle
      mv.set(dest.x - camera.position.x, dest.y - camera.position.z);
      const d = mv.length(), step = SPEED * dt;
      if (d <= step) { camera.position.x = dest.x; camera.position.z = dest.y; dest = null; bob = 0; }
      else { mv.multiplyScalar(step / d); camera.position.x += mv.x; camera.position.z += mv.y; bob += dt * 9; }
    }
    const lim = HALF - 0.8;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -lim, lim);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -lim, lim);
    camera.position.y = EYE + (dest ? Math.sin(bob) * 0.04 : 0);
    camera.rotation.set(pitch, yaw, 0);

    lantern.position.set(camera.position.x, EYE + 0.5, camera.position.z);
    dungeon.update(t);
    gems.update(t, dt, camera);
    marker.visible = !!dest;
    if (dest) { marker.position.x = dest.x; marker.position.z = dest.y; marker.scale.setScalar(1 + 0.08 * Math.sin(t * 6)); }

    renderer.render(scene, camera);
  }
  frame();

  return function dispose() {
    alive = false; cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    dungeon.dispose(); gems.dispose();
    renderer.dispose();
  };
}
