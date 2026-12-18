import * as THREE from 'three';
import { createShape } from './shapes/index.js';
import { createShader } from './shaders/index.js';
import { createParticles } from './particles/index.js';
import { createHalo } from './halos/index.js';
import { createAccessory } from './accessories/index.js';
import { createCollect } from './collects/index.js';
import { measureShape } from './shapeMetrics.js';

/**
 * Assemble la gemme : une racine inclinée, contenant le pivot qui tourne (la forme)
 * et les effets (particules, halo) qui ne tournent pas avec la forme.
 * Toute la racine (forme et effets) flotte lentement et tourne autour d'un point voisin (« orbite »).
 * `config` est le JSON général ; `choices` les options sélectionnées par catégorie ;
 * `pointScale` ({ value }) est maintenu par la scène pour dimensionner les points des effets.
 */
export function createGem(config, choices, pointScale) {
  const { rotationSpeed, axisTilt, motion } = config.scene;
  const { float, orbit } = motion;

  // Le groupe externe incline l'axe (l'inclinaison oscille, voir `updateTilt`), le pivot interne tourne autour de cet axe.
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  // Mouvement d'ensemble : `orbitPivot` tourne autour de l'axe Y passant par l'origine ;
  // `carrier` est décalé de `orbit.radius` (la gemme tourne donc autour d'un point voisin)
  // et porte aussi le flottement vertical.
  const orbitPivot = new THREE.Group();
  const carrier = new THREE.Group();
  carrier.position.x = orbit.radius;
  orbitPivot.add(carrier);
  carrier.add(root);

  const mesh = new THREE.Mesh();
  pivot.add(mesh);

  let particles = null;
  let halo = null;
  let accessory = null;
  let shader = null;
  let collect = null;

  const colorOf = () => new THREE.Color(config.palette[choices.color]);
  const context = () => ({ color: colorOf(), shape: measureShape(mesh.geometry), pointScale, mesh });

  function rebuildMesh() {
    mesh.geometry?.dispose();
    mesh.material?.dispose();
    const color = colorOf();
    mesh.geometry = createShape(choices.shape, { color });
    // Le shader a besoin des dimensions de la forme : on le crée une fois la géométrie en place.
    shader = createShader(choices.shader, { color, shape: measureShape(mesh.geometry) });
    mesh.material = shader.material;
  }

  function rebuildEffect(current, create, id) {
    if (current) {
      root.remove(current.object);
      current.dispose?.();
    }
    const next = create(id, context());
    if (next) root.add(next.object);
    return next;
  }

  /** Reconstruit ce qui dépend de la catégorie modifiée. */
  function apply(category) {
    if (category === 'shape' || category === 'shader' || category === 'color') rebuildMesh();
    // Les effets dépendent de la couleur et des dimensions de la forme : on les reconstruit aussi à ce moment.
    const effectsDependOn = category === 'color' || category === 'shape';
    if (category === 'particles' || effectsDependOn) {
      particles = rebuildEffect(particles, createParticles, choices.particles);
    }
    if (category === 'halo' || effectsDependOn) {
      halo = rebuildEffect(halo, createHalo, choices.halo);
    }
    if (category === 'accessory' || effectsDependOn) {
      accessory = rebuildEffect(accessory, createAccessory, choices.accessory);
    }
    // La collecte agit sur tout le groupe `root` ; certaines (explosion) dépendent de la couleur et de la forme.
    if (category === 'collect' || effectsDependOn) {
      collect?.dispose?.();
      collect = createCollect(choices.collect, { target: root, ...context() });
    }
  }

  // L'inclinaison de l'axe oscille (sinus) entre `axisTilt.min` et `axisTilt.max`, en radians.
  function updateTilt(time) {
    const middle = (axisTilt.min + axisTilt.max) / 2;
    const amplitude = (axisTilt.max - axisTilt.min) / 2;
    root.rotation.z = middle + Math.sin(time * axisTilt.speed) * amplitude;
  }

  function update(time, delta) {
    updateTilt(time);
    pivot.rotation.y += rotationSpeed * delta;
    orbitPivot.rotation.y += orbit.speed * delta;
    carrier.position.y = Math.sin(time * float.speed) * float.amplitude;
    // Contre-rotation : la gemme glisse sur son cercle en gardant l'inclinaison d'origine face à la caméra.
    carrier.rotation.y = -orbitPivot.rotation.y;
    shader?.update?.(time, delta);
    particles?.update?.(time, delta);
    halo?.update?.(time, delta);
    accessory?.update?.(time, delta);
    collect?.update?.(time, delta);
  }

  ['shape', 'color', 'particles', 'halo', 'accessory', 'collect', 'shader'].forEach(apply);

  /** Lance la collecte choisie (animation de disparition puis de retour) ; sans effet si elle est déjà en cours. */
  const triggerCollect = () => collect?.start();

  return { object: orbitPivot, apply, update, triggerCollect };
}
