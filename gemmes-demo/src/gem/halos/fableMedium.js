import * as THREE from 'three';

// Vertex shader : plan toujours tourné vers la caméra (billboard), reculé de `uPushBack` derrière la gemme
// (le long du rayon de vue) pour ne jamais couper la gemme : sinon le halo scintille quand elle tourne.
const vertexShader = /* glsl */`
  uniform float uPushBack;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float depthBefore = -center.z;
    center.xyz += normalize(center.xyz) * uPushBack;
    float perspectiveRatio = -center.z / depthBefore; // compense le rapetissement dû au recul
    center.xy += position.xy * length(modelMatrix[0].xyz) * perspectiveRatio;
    gl_Position = projectionMatrix * center;
  }
`;

// Fragment shader : lueur douce + deux séries de rayons (3 et 5 branches) qui tournent en sens inverse,
// fondus vers le bord du quad.
const fragmentShader = /* glsl */`
  uniform float uTime, uBrightness;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float angle = atan(p.y, p.x);

    // Lueur : un cœur gaussien serré + une longue traîne.
    float glow = exp(-r * r * 8.0) * 0.3 + exp(-r * 3.0) * 0.07;

    // Rayons : sin^n sur l'angle donne des branches fines ; chaque série s'éteint avec la distance.
    float rays3 = pow(abs(sin(angle * 3.0 + uTime * 0.5)), 14.0) * exp(-r * 3.2);
    float rays5 = pow(abs(sin(angle * 5.0 - uTime * 0.35 + 1.0)), 24.0) * exp(-r * 4.5) * 0.7;

    float edgeFade = smoothstep(1.0, 0.55, r);
    gl_FragColor = vec4(uColor * (glow + (rays3 + rays5) * 0.7) * edgeFade * uBrightness, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Halo « fable-medium » : lueur et rayons qui tournent lentement, toujours face à la caméra, derrière la gemme.
 * Source : fable-5.2-medium (haloMat).
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { object, update(time), dispose() }.
 */
export function createFableMediumHalo({ color, shape }) {
  const params = {
    sizeFactor: 3.3,      // côté du quad = hauteur de la forme × ce facteur
    brightness: 1.5,      // intensité de la lueur et des rayons (additive : > 1 = plus éclatant)
    speed: 1,             // multiplicateur de vitesse de rotation des rayons
    pushBackFactor: 1,    // recul du halo derrière la gemme, en rayons de la sphère qui enveloppe la forme
  };

  const size = shape.height * params.sizeFactor;
  const geometry = new THREE.PlaneGeometry(size, size);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBrightness: { value: params.brightness },
      uColor: { value: color.clone() },
      uPushBack: { value: params.pushBackFactor * Math.hypot(shape.radius, shape.height / 2) },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const halo = new THREE.Mesh(geometry, material);
  const update = (time) => { material.uniforms.uTime.value = time * params.speed; };
  const dispose = () => { geometry.dispose(); material.dispose(); };

  return { object: halo, update, dispose };
}
