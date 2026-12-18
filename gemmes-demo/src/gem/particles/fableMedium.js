import * as THREE from 'three';

// Vertex shader : la position, la taille et la transparence de chaque étincelle sont calculées
// ici à partir de sa graine `aSeed` (0..1) et du temps — aucun calcul côté CPU.
const vertexShader = /* glsl */`
  attribute float aSeed;
  uniform float uTime, uPointScale, uRadiusMin, uRadiusSpread, uHalfHeight, uMinSize, uTwinkleSize;
  varying float vAlpha;

  void main() {
    float s = aSeed;

    // Orbite autour de l'axe Y, vitesse et rayon propres à chaque étincelle ; oscillation verticale.
    float angle = s * 44.0 + uTime * (0.5 + s);
    float radius = uRadiusMin + uRadiusSpread * fract(s * 13.0);
    float height = sin(uTime * (0.8 + s * 1.6) + s * 30.0) * uHalfHeight;
    vec3 p = vec3(cos(angle) * radius, height, sin(angle) * radius);

    // Scintillement : l'étincelle grossit et s'allume par à-coups.
    float twinkle = pow(0.5 + 0.5 * sin(uTime * (3.0 + 5.0 * fract(s * 5.0)) + s * 90.0), 3.0);
    float size = uMinSize + uTwinkleSize * twinkle;
    vAlpha = 0.25 + twinkle;

    vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = size * uPointScale / max(0.1, -viewPosition.z);
  }
`;

// Fragment shader : disque flou (plus lumineux au centre), additif.
const fragmentShader = /* glsl */`
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float disc = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(uColor * disc * disc * vAlpha, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Particules « fable-medium » : étincelles scintillantes qui flottent autour de la gemme.
 * Source : fable-5.2-medium (sparkBody).
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante ;
 * `pointScale` : { value } = pixels par unité monde à 1 de profondeur (maintenu par la scène).
 * Renvoie { object, update(time), dispose() }.
 */
export function createFableMediumParticles({ color, shape, pointScale }) {
  const params = {
    particleCount: 26,        // nombre d'étincelles
    orbitRadiusMin: 1.2,      // rayon d'orbite minimal = rayon de la forme × ce facteur
    orbitRadiusSpread: 1.1,   // écart de rayon entre étincelles (× rayon de la forme)
    verticalAmplitude: 0.58,  // demi-hauteur de l'oscillation = hauteur de la forme × ce facteur
    minSize: 0.03,            // taille d'une étincelle éteinte (unités monde)
    twinkleSize: 0.07,        // taille ajoutée au maximum du scintillement
    speed: 1,                 // multiplicateur de vitesse de toute l'animation
    brightness: 1.5,          // intensité de la couleur (additive : > 1 = plus éclatant)
    colorLightness: 0.35,     // 0 = couleur de la gemme, 1 = blanc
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
      uMinSize: { value: params.minSize },
      uTwinkleSize: { value: params.twinkleSize },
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

/** Géométrie de points : une graine aléatoire par point (les positions réelles sont calculées par le shader). */
function createSeededPoints(count) {
  const seeds = Float32Array.from({ length: count }, Math.random);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  return geometry;
}
