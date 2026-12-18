import * as THREE from 'three';

// Vertex shader : chaque étincelle orbite autour de l'axe Y (dans un sens ou l'autre selon sa graine),
// oscille verticalement et scintille. `aSeed` (vec4, valeurs 0..1) varie d'une étincelle à l'autre.
const vertexShader = /* glsl */`
  attribute vec4 aSeed;
  uniform float uTime, uPointScale, uRadiusMin, uRadiusSpread, uHalfHeight, uSize;
  varying float vAlpha;

  void main() {
    float direction = aSeed.z > 0.5 ? 1.0 : -1.0;
    float angle = aSeed.x * 6.2832 + uTime * (0.5 + aSeed.y * 0.9) * direction;
    float radius = uRadiusMin + uRadiusSpread * aSeed.z;
    float height = sin(uTime * (0.7 + aSeed.w) + aSeed.x * 12.0) * uHalfHeight;
    vec3 p = vec3(cos(angle) * radius, height, sin(angle) * radius);

    vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
    float twinkle = 0.5 + 0.5 * sin(uTime * (3.0 + aSeed.y * 4.0) + aSeed.w * 30.0);
    vAlpha = 0.25 + 0.75 * twinkle;

    gl_PointSize = uSize * (0.5 + 0.8 * twinkle) * uPointScale / -viewPosition.z;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

// Fragment shader : étoile à 4 branches (cœur doux + 2 traits en croix), additive.
const fragmentShader = /* glsl */`
  uniform vec3 uColor;
  varying float vAlpha;

  float starShape(vec2 pointCoord) {
    vec2 p = pointCoord * 2.0 - 1.0;
    float d = length(p);
    float core = exp(-d * d * 9.0);
    float rays = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 2.6)
               + exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 2.6);
    return (core + rays * 0.7) * smoothstep(1.0, 0.55, d);
  }

  void main() {
    gl_FragColor = vec4(uColor * starShape(gl_PointCoord) * vAlpha, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Particules « opus-extra-high » : étincelles en étoile qui orbitent dans les deux sens autour de la gemme.
 * Source : opus-5.5-extra-high (sparkleMaterial).
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante ;
 * `pointScale` : { value } = pixels par unité monde à 1 de profondeur (maintenu par la scène).
 * Renvoie { object, update(time), dispose() }.
 */
export function createOpusExtraHighParticles({ color, shape, pointScale }) {
  const params = {
    particleCount: 26,        // nombre d'étincelles
    orbitRadiusMin: 1.1,      // rayon d'orbite minimal = rayon de la forme × ce facteur
    orbitRadiusSpread: 1.0,   // écart de rayon entre étincelles (× rayon de la forme)
    verticalAmplitude: 0.6,   // demi-hauteur de l'oscillation = hauteur de la forme × ce facteur
    size: 0.1,                // taille d'une étincelle (unités monde, la forme fait 1 de haut)
    speed: 1,                 // multiplicateur de vitesse de toute l'animation
    brightness: 1.5,          // intensité de la couleur (additive : > 1 = plus éclatant)
    colorLightness: 0.4,      // 0 = couleur de la gemme, 1 = blanc
  };

  const geometry = createSeededPoints(params.particleCount);
  const lightColor = color.clone().lerp(new THREE.Color(1, 1, 1), params.colorLightness);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointScale: pointScale,
      uRadiusMin: { value: shape.radius * params.orbitRadiusMin },
      uRadiusSpread: { value: shape.radius * params.orbitRadiusSpread },
      uHalfHeight: { value: shape.height * params.verticalAmplitude },
      uSize: { value: params.size },
      uColor: { value: lightColor.multiplyScalar(params.brightness) },
    },
    vertexShader,
    fragmentShader,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });

  const sparks = new THREE.Points(geometry, material);
  sparks.frustumCulled = false; // les positions sont calculées sur GPU : la boîte englobante ne vaut rien

  const update = (time) => { material.uniforms.uTime.value = time * params.speed; };
  const dispose = () => { geometry.dispose(); material.dispose(); };

  return { object: sparks, update, dispose };
}

/** Géométrie de points : 4 graines aléatoires par point (les positions réelles sont calculées par le shader). */
function createSeededPoints(count) {
  const seeds = Float32Array.from({ length: count * 4 }, Math.random);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  return geometry;
}
