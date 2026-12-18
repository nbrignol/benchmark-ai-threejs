import * as THREE from 'three';

/**
 * Crée le renderer, la scène et la caméra, et gère le redimensionnement.
 * Rendu direct (aucun post-traitement à ce stade).
 */
export function createScene(canvas, sceneConfig) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(sceneConfig.background);

  const { fov, distance } = sceneConfig.camera;
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
  camera.position.set(0, 0, distance);
  camera.lookAt(0, 0, 0);

  addLights(scene, sceneConfig.light);

  // Pixels par unité monde à 1 de profondeur : sert aux effets en `gl_PointSize` pour avoir une taille cohérente avec la caméra.
  const pointScale = { value: 1 };

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    pointScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
  }
  window.addEventListener('resize', resize);
  resize();

  const render = () => renderer.render(scene, camera);

  return { scene, camera, renderer, render, pointScale };
}

/** Ajoute une lumière ambiante et une lumière directionnelle, fixes dans la scène (la gemme tourne devant). */
function addLights(scene, { ambient, directional }) {
  scene.add(new THREE.AmbientLight(0xffffff, ambient.intensity));

  const sun = new THREE.DirectionalLight(0xffffff, directional.intensity);
  sun.position.set(...directional.position);
  scene.add(sun);
}
