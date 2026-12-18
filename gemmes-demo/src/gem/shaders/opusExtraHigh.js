import * as THREE from 'three';

// Vertex shader : transmet la position dans le repère de la caméra (normale, direction de l'œil, réflexion)
// et dans le repère de la forme (identifiant de facette et bande, qui voyagent avec la gemme).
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

// Fragment shader : la lumière rebondit dans la pierre (plus vive aux angles moyens), faux environnement
// (lueur du dessus et reflet principal), facettes qui scintillent l'une après l'autre,
// bande de lumière qui balaie la gemme de bas en haut, bord clair et respiration.
const fragmentShader = /* glsl */`
  uniform float uTime, uSeed, uPatternScale, uCenterOffset, uBrightness, uPulseAmount;
  uniform float uBaseMix, uEnvStrength, uTwinkleStrength, uBandSpeed, uBandWidth, uBandStrength, uFresnelStrength;
  uniform vec3 uDeepColor, uBaseColor, uEnvColor, uGlintColor, uBandColor, uRimColor;
  varying vec3 vView;
  varying vec3 vObject;

  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

  void main() {
    // Normale de la facette, recalculée à partir de la géométrie visible : facettes nettes quelle que soit la forme.
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    // Même facette dans le repère de la forme : identifiant stable pendant la rotation.
    vec3 objectNormal = normalize(cross(dFdx(vObject), dFdy(vObject)));
    vec3 toEye = normalize(-vView);
    float facing = clamp(dot(normal, toEye), 0.0, 1.0);
    float facet = hash(floor(objectNormal * 9.0 + 0.5) + uSeed);

    // Lumière qui rebondit dans la pierre : la plus vive quand la facette est vue à un angle moyen.
    float internal = clamp(1.0 - abs(facing - 0.55) * 1.7, 0.0, 1.0);
    internal *= internal;
    vec3 color = mix(uDeepColor, uBaseColor, uBaseMix + (1.0 - uBaseMix) * facet * internal);

    // Faux environnement : lueur venant du dessus et reflet principal.
    vec3 reflected = reflect(-toEye, normal);
    float env = smoothstep(0.45, 1.0, reflected.y) * 0.7
              + pow(max(0.0, dot(reflected, normalize(vec3(0.55, 0.45, 0.3)))), 14.0) * 1.8;
    color += uEnvColor * env * uEnvStrength * (0.35 + 0.65 * facet);

    // Les facettes scintillent l'une après l'autre.
    float twinkle = pow(0.5 + 0.5 * sin(uTime * 3.2 + facet * 47.0), 18.0);
    color += uGlintColor * twinkle * uTwinkleStrength * (0.35 + 0.65 * facing);

    // Bande de lumière qui monte à travers la gemme (hauteur ramenée à l'échelle de la gemme d'origine).
    float height = vObject.y * uPatternScale + uCenterOffset;
    float bandPosition = fract(uTime * uBandSpeed + uSeed * 0.37) * 1.3 - 0.75;
    float band = exp(-pow((height - bandPosition) / uBandWidth, 2.0));
    color += uBandColor * band * uBandStrength;

    // Bord clair.
    color += uRimColor * pow(1.0 - facing, 3.0) * uFresnelStrength;

    // Légère respiration de la luminosité.
    float pulse = 1.0 - uPulseAmount + uPulseAmount * sin(uTime * 2.3 + uSeed * 7.0);
    gl_FragColor = vec4(color * uBrightness * pulse, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Shader « opus-extra-high » : lumière qui rebondit dans la pierre, faux environnement, facettes qui scintillent,
 * bande de lumière qui monte et bord clair. Source : opus-5.5-extra-high (S.gemMaterial).
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { material, update(time) }.
 */
export function createOpusExtraHighShader({ color, shape }) {
  const params = {
    deepFactor: 0.1,          // facette sombre = couleur de la gemme × ce facteur
    baseFactor: 0.78,         // facette claire = couleur de la gemme × ce facteur
    baseMix: 0.18,            // part minimale de teinte claire sur toutes les facettes (0 = très contrasté)
    envFactor: 0.95,          // lueur de l'environnement = couleur de la gemme × ce facteur
    glintWhiteness: 1,        // 0 = scintillements de la couleur de la gemme, 1 = blancs (blanc : dépasse le seuil du bloom, quelle que soit la couleur)
    brightness: 1,            // multiplicateur final de la luminosité
    pulseAmount: 0.18,        // amplitude de la respiration de la luminosité (0 = aucune)
    envStrength: 0.5,         // intensité de la lueur de l'environnement
    twinkleStrength: 3.5,     // intensité du scintillement des facettes (au-dessus de 1, ils déclenchent le bloom)
    bandSpeed: 0.42,          // vitesse de montée de la bande de lumière
    bandWidth: 0.1,           // épaisseur de la bande (gemme d'origine)
    bandStrength: 0.85,       // intensité de la bande
    fresnelStrength: 1.1,     // intensité du bord clair
    seed: 3.7,                // décalage du hasard par facette : change quelles facettes scintillent ensemble
    referenceHeight: 0.55,    // hauteur de la gemme d'origine, pour garder la même échelle de motifs
    referenceCenter: -0.125,  // hauteur du centre de la gemme d'origine (la forme courante est centrée en 0)
  };

  const white = new THREE.Color(1, 1, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: params.seed },
      uPatternScale: { value: params.referenceHeight / shape.height },
      uCenterOffset: { value: params.referenceCenter },
      uDeepColor: { value: color.clone().multiplyScalar(params.deepFactor) },
      uBaseColor: { value: color.clone().multiplyScalar(params.baseFactor) },
      uEnvColor: { value: color.clone().multiplyScalar(params.envFactor) },
      uGlintColor: { value: color.clone().lerp(white, params.glintWhiteness) },
      uBandColor: { value: color.clone() },
      uRimColor: { value: color.clone() },
      uBaseMix: { value: params.baseMix },
      uBrightness: { value: params.brightness },
      uPulseAmount: { value: params.pulseAmount },
      uEnvStrength: { value: params.envStrength },
      uTwinkleStrength: { value: params.twinkleStrength },
      uBandSpeed: { value: params.bandSpeed },
      uBandWidth: { value: params.bandWidth },
      uBandStrength: { value: params.bandStrength },
      uFresnelStrength: { value: params.fresnelStrength },
    },
    vertexShader,
    fragmentShader,
  });

  const update = (time) => { material.uniforms.uTime.value = time; };

  return { material, update };
}
