import * as THREE from 'three';
import { createShape } from './shapes/index.js';
import { createShader } from './shaders/index.js';
import { createParticles } from './particles/index.js';
import { createHalo } from './halos/index.js';
import { measureShape } from './shapeMetrics.js';

/**
 * Assemble la gemme : une racine inclinée, contenant le pivot qui tourne (la forme)
 * et les effets (particules, halo) qui ne tournent pas avec la forme.
 * `config` est le JSON général ; `choices` les options sélectionnées par catégorie ;
 * `pointScale` ({ value }) est maintenu par la scène pour dimensionner les points des effets.
 */
export function createGem(config, choices, pointScale) {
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
  let shader = null;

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
  }

  function update(time, delta) {
    pivot.rotation.y += rotationSpeed * delta;
    shader?.update?.(time, delta);
    particles?.update?.(time, delta);
    halo?.update?.(time, delta);
  }

  ['shape', 'color', 'particles', 'halo', 'shader'].forEach(apply);

  return { object: root, apply, update };
}
