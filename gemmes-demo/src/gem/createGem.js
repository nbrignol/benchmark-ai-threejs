import * as THREE from 'three';
import { createShape } from './shapes/index.js';
import { createMaterial } from './shaders/index.js';
import { createParticles } from './particles/index.js';
import { createHalo } from './halos/index.js';

/**
 * Assemble la gemme : un pivot incliné qui tourne, contenant la forme,
 * plus les particules et le halo éventuels.
 * `config` est le JSON général ; `choices` les options sélectionnées par catégorie.
 */
export function createGem(config, choices) {
  const { rotationSpeed, axisTilt } = config.scene;

  // Le groupe externe incline l'axe, le pivot interne tourne autour de cet axe.
  const root = new THREE.Group();
  root.rotation.z = axisTilt;
  const pivot = new THREE.Group();
  root.add(pivot);

  const mesh = new THREE.Mesh();
  pivot.add(mesh);

  let particles = null;
  let halo = null;

  const colorOf = () => new THREE.Color(config.palette[choices.color]);
  const context = () => ({ color: colorOf(), mesh });

  function rebuildMesh() {
    mesh.geometry?.dispose();
    mesh.material?.dispose();
    mesh.geometry = createShape(choices.shape, context());
    mesh.material = createMaterial(choices.shader, context());
  }

  function rebuildEffect(current, create, id) {
    if (current) {
      pivot.remove(current.object);
      current.dispose?.();
    }
    const next = create(id, context());
    if (next) pivot.add(next.object);
    return next;
  }

  /** Reconstruit ce qui dépend de la catégorie modifiée. */
  function apply(category) {
    if (category === 'shape' || category === 'shader' || category === 'color') rebuildMesh();
    if (category === 'particles' || category === 'color') {
      particles = rebuildEffect(particles, createParticles, choices.particles);
    }
    if (category === 'halo' || category === 'color') {
      halo = rebuildEffect(halo, createHalo, choices.halo);
    }
  }

  function update(time, delta) {
    pivot.rotation.y += rotationSpeed * delta;
    particles?.update?.(time, delta);
    halo?.update?.(time, delta);
  }

  ['shape', 'color', 'particles', 'halo', 'shader'].forEach(apply);

  return { object: root, apply, update };
}
