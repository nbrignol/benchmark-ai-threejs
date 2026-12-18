import * as THREE from 'three';

// Vertex shader : transmet la position dans le repère de la caméra (normale, direction de l'œil)
// et dans le repère de la forme (bandes, qui voyagent avec la gemme).
const vertexShader = /* glsl */`
  varying vec3 vView;
  varying vec3 vObject;

  void main() {
    vObject = position;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vView = viewPosition.xyz;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

// Fragment shader : facettes qui miroitent chacune à leur tour, bandes magiques qui traversent la pierre,
// bord clair, étincelles sur les facettes et lumière du dessus.
const fragmentShader = /* glsl */`
  uniform float uTime, uSeed, uPatternScale, uBrightness;
  uniform float uBandStrength, uBandFrequency, uBandWobble, uFresnelStrength, uSparkStrength, uTopLightStrength;
  uniform vec3 uDeepColor, uBaseColor, uHotColor, uSparkColor;
  varying vec3 vView;
  varying vec3 vObject;

  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

  void main() {
    // Normale de la facette, recalculée à partir de la géométrie visible : facettes nettes quelle que soit la forme.
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    vec3 toEye = normalize(-vView);
    float facing = abs(dot(normal, toEye));
    float fresnel = pow(1.0 - facing, 2.5);
    vec3 p = vObject * uPatternScale;

    // Chaque facette a son propre miroitement.
    float facetRandom = hash(floor(normal * 5.0 + uSeed));
    float shimmer = 0.5 + 0.5 * sin(uTime * 2.3 + facetRandom * 30.0);

    // Bandes magiques qui montent dans la pierre, légèrement ondulées.
    float band = 0.5 + 0.5 * sin(p.y * uBandFrequency - uTime * 3.0 + sin(p.x * uBandWobble + uTime) * 1.5);

    vec3 color = mix(uDeepColor, uBaseColor, 0.35 + 0.65 * facing * (0.6 + 0.4 * shimmer));
    color += uBaseColor * band * uBandStrength;
    color += uHotColor * fresnel * uFresnelStrength;

    // Étincelles brèves sur les facettes.
    float spark = pow(max(0.0, sin(uTime * 4.0 + facetRandom * 60.0)), 24.0);
    color += uSparkColor * spark * uSparkStrength;

    // Lumière du dessus : éclaire les facettes tournées vers le haut de l'écran.
    color += uHotColor * pow(max(0.0, dot(normal, normalize(vec3(0.3, 1.0, 0.5)))), 8.0) * uTopLightStrength;

    gl_FragColor = vec4(color * uBrightness, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Shader « opus-medium » : facettes qui miroitent, bandes magiques, bord clair, étincelles et lumière du dessus.
 * Source : opus-5.5-medium (gemFrag).
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { material, update(time) }.
 */
export function createOpusMediumShader({ color, shape }) {
  const params = {
    speed: 0.6,               // vitesse de toute l'animation (1 = vitesse d'origine, plus bas = plus lent)
    deepFactor: 0.28,         // facette sombre = couleur de la gemme × ce facteur
    hotWhiteness: 0.5,        // 0 = bord clair et lumière de la couleur de la gemme, 1 = blancs
    sparkWhiteness: 0.8,      // 0 = étincelles de la couleur de la gemme, 1 = blanches
    brightness: 1.25,         // multiplicateur final de la luminosité
    bandStrength: 0.35,       // intensité des bandes magiques
    bandFrequency: 22,        // bandes par unité de hauteur (gemme d'origine)
    bandWobble: 14,           // fréquence de l'ondulation horizontale des bandes (gemme d'origine)
    fresnelStrength: 1.6,     // intensité du bord clair
    sparkStrength: 2.5,       // intensité des étincelles sur les facettes
    topLightStrength: 0.8,    // intensité de la lumière du dessus
    seed: 3.7,                // décalage du hasard par facette : change quelles facettes miroitent ensemble
    referenceHeight: 0.6,     // hauteur de la gemme d'origine, pour garder la même échelle de motifs
  };

  const white = new THREE.Color(1, 1, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: params.seed },
      uPatternScale: { value: params.referenceHeight / shape.height },
      uDeepColor: { value: color.clone().multiplyScalar(params.deepFactor) },
      uBaseColor: { value: color.clone() },
      uHotColor: { value: color.clone().lerp(white, params.hotWhiteness) },
      uSparkColor: { value: color.clone().lerp(white, params.sparkWhiteness) },
      uBrightness: { value: params.brightness },
      uBandStrength: { value: params.bandStrength },
      uBandFrequency: { value: params.bandFrequency },
      uBandWobble: { value: params.bandWobble },
      uFresnelStrength: { value: params.fresnelStrength },
      uSparkStrength: { value: params.sparkStrength },
      uTopLightStrength: { value: params.topLightStrength },
    },
    vertexShader,
    fragmentShader,
  });

  const update = (time) => { material.uniforms.uTime.value = time * params.speed; };

  return { material, update };
}
