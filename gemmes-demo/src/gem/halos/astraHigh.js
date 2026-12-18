import * as THREE from 'three';

// Vertex shader : plan toujours tourné vers la caméra (billboard). Le centre est projeté,
// puis les coins sont déplacés dans le plan de l'écran, ce qui garde le plan face à l'œil.
// Le plan est reculé de `uPushBack` derrière la gemme (le long du rayon de vue) pour ne jamais couper
// la gemme : sinon le halo recouvre ses faces arrière et scintille quand elle tourne.
const vertexShader = /* glsl */`
  uniform float uPushBack;
  varying vec2 vUv;

  void main() {
    vUv = uv * 2.0 - 1.0;
    vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float depthBefore = -center.z;
    center.xyz += normalize(center.xyz) * uPushBack;
    float perspectiveRatio = -center.z / depthBefore; // compense le rapetissement dû au recul
    center.xy += position.xy * length(modelMatrix[0].xyz) * perspectiveRatio;
    gl_Position = projectionMatrix * center;
  }
`;

// Fragment shader : disque dont l'opacité décroît du centre vers le bord (cubique), additif.
const fragmentShader = /* glsl */`
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec2 vUv;

  void main() {
    float falloff = max(0.0, 1.0 - length(vUv));
    gl_FragColor = vec4(uColor, falloff * falloff * falloff * uStrength);
    #include <colorspace_fragment>
  }
`;

/**
 * Halo « astra-high » : deux disques lumineux superposés (un grand, un plus petit et plus intense)
 * toujours face à la caméra, centrés sur la gemme. Source : astra-6.3-high (glow).
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { object, dispose() }.
 */
export function createAstraHighHalo({ color, shape }) {
  const params = {
    // Une entrée par disque, du plus grand au plus petit.
    layers: [
      { sizeFactor: 2.8, strength: 0.82, colorLightness: 0 },    // grand disque : taille = hauteur de la forme × facteur
      { sizeFactor: 1.5, strength: 0.64, colorLightness: 0.15 }, // petit disque, plus clair
    ],
    pushBackFactor: 1, // recul du halo derrière la gemme, en rayons de la sphère qui enveloppe la forme
  };
  const pushBack = params.pushBackFactor * Math.hypot(shape.radius, shape.height / 2);

  const halo = new THREE.Group();
  const layers = params.layers.map((layer) => createLayer(layer, color, shape, pushBack));
  halo.add(...layers.map((layer) => layer.mesh));

  const dispose = () => layers.forEach((layer) => {
    layer.mesh.geometry.dispose();
    layer.mesh.material.dispose();
  });

  return { object: halo, dispose };
}

/** Crée un disque lumineux : `sizeFactor` × hauteur de la forme, teinté de `color` éclairci de `colorLightness`. */
function createLayer({ sizeFactor, strength, colorLightness }, color, shape, pushBack) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color.clone().lerp(new THREE.Color(1, 1, 1), colorLightness) },
      uStrength: { value: strength },
      uPushBack: { value: pushBack },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const size = shape.height * sizeFactor;
  return { mesh: new THREE.Mesh(new THREE.PlaneGeometry(size, size), material) };
}
