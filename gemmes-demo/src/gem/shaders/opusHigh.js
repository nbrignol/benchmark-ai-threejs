import * as THREE from 'three';

// Vertex shader : transmet la position dans le repère de la caméra (normale, direction de l'œil, réflexion)
// et dans le repère de la forme (nuage, anneaux et identifiant de facette, qui voyagent avec la gemme).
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

// Bruit de valeur 3D (hash + interpolation) et fbm : somme de 4 octaves.
const noiseGlsl = /* glsl */`
  float hash13(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash13(i + vec3(0,0,0)), hash13(i + vec3(1,0,0)), f.x),
                   mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x),
                   mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float sum = 0.0, amplitude = 0.5;
    for (int i = 0; i < 4; i++) { sum += amplitude * vnoise(p); p *= 2.03; amplitude *= 0.5; }
    return sum;
  }
`;

// Fragment shader : un nuage (fbm) et des veines tourbillonnent à l'intérieur, vus à travers une « réfraction »
// de la facette ; s'y ajoutent reflets, facettes qui scintillent, bord clair et anneaux qui montent.
const fragmentShader = /* glsl */`
  uniform float uTime, uSeed, uPatternScale, uBrightness, uPulseAmount;
  uniform float uRefractionRatio, uCloudScale, uVeinsStrength, uBandFrequency, uBandStrength;
  uniform float uSpecularStrength, uTwinkleStrength, uFresnelStrength;
  uniform vec3 uDeepColor, uBaseColor, uVeinColor, uSparkleColor, uEdgeColor;
  varying vec3 vView;
  varying vec3 vObject;
  ${noiseGlsl}

  void main() {
    // Normale de la facette, recalculée à partir de la géométrie visible : facettes nettes quelle que soit la forme.
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    // Même facette dans le repère de la forme : identifiant stable pendant la rotation.
    vec3 objectNormal = normalize(cross(dFdx(vObject), dFdy(vObject)));
    vec3 toEye = normalize(-vView);
    vec3 p = vObject * uPatternScale;

    float fresnel = pow(1.0 - abs(dot(normal, toEye)), 2.5);

    // « Réfraction » : la direction du rayon dévié sert à lire le nuage, qui change donc d'une facette à l'autre.
    vec3 refracted = refract(-toEye, normal, uRefractionRatio);
    vec3 q = refracted * 1.6 + p * uCloudScale + uSeed;
    float swirl = fbm(q + vec3(0.0, -uTime * 0.55, uTime * 0.25));
    float veins = 1.0 - abs(fbm(q * 1.8 + vec3(uTime * 0.35, 0.0, -uTime * 0.2)) * 2.0 - 1.0);
    veins = pow(veins, 8.0);

    vec3 color = mix(uDeepColor, uBaseColor, smoothstep(0.28, 0.72, swirl));
    color += uVeinColor * veins * uVeinsStrength;

    // Éclat : deux reflets nets (l'un large, l'autre fin et plus bas) et facettes qui scintillent chacune à leur tour.
    vec3 reflected = reflect(-toEye, normal);
    float specular = pow(max(dot(reflected, normalize(vec3(0.4, 1.0, 0.35))), 0.0), 22.0)
                   + pow(max(dot(reflected, normalize(vec3(-0.7, 0.45, -0.4))), 0.0), 38.0) * 0.8;
    float facetId = hash13(floor(objectNormal * 6.0 + 0.5) + uSeed);
    float twinkle = pow(0.5 + 0.5 * sin(uTime * 2.6 + facetId * 40.0), 14.0);
    color += uSparkleColor * (specular * uSpecularStrength + twinkle * uTwinkleStrength);
    color += uEdgeColor * fresnel * uFresnelStrength;

    // Anneaux fins qui montent le long de l'axe de la gemme.
    float band = smoothstep(0.93, 1.0, sin(p.y * uBandFrequency - uTime * 3.2));
    color += uVeinColor * band * uBandStrength;

    // Légère respiration de la luminosité.
    float pulse = 1.0 - uPulseAmount + uPulseAmount * sin(uTime * 2.3 + uSeed);
    gl_FragColor = vec4(color * pulse * uBrightness, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Shader « opus-high » : nuage et veines qui tourbillonnent derrière une fausse réfraction,
 * reflets, facettes qui scintillent, bord clair et anneaux qui montent. Source : opus-5.5-high (createGemMaterial).
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { material, update(time) }.
 */
export function createOpusHighShader({ color, shape }) {
  const params = {
    deepFactor: 0.17,         // zones sombres du nuage = couleur de la gemme × ce facteur
    baseFactor: 1,            // zones claires du nuage = couleur de la gemme × ce facteur
    veinWhiteness: 0.35,      // 0 = veines de la couleur de la gemme, 1 = blanches
    sparkleWhiteness: 0.7,    // 0 = reflets de la couleur de la gemme, 1 = blancs
    edgeFactor: 1.3,          // bord clair = couleur de la gemme × ce facteur
    brightness: 0.8,          // multiplicateur final de la luminosité
    pulseAmount: 0.12,        // amplitude de la respiration de la luminosité (0 = aucune)
    refractionRatio: 0.62,    // rapport d'indices de la réfraction : plus il est bas, plus les facettes diffèrent
    cloudScale: 2.8,          // finesse du nuage (gemme d'origine) : plus grand = motifs plus petits
    veinsStrength: 1.1,       // intensité des veines
    specularStrength: 1.1,    // intensité des reflets nets
    twinkleStrength: 0.7,     // intensité du scintillement des facettes
    fresnelStrength: 1.3,     // intensité du bord clair
    bandFrequency: 28,        // anneaux par unité de hauteur (gemme d'origine)
    bandStrength: 0.4,        // intensité des anneaux (0 = aucun)
    seed: 3.7,                // décalage du bruit : change l'aspect du nuage
    referenceHeight: 0.7,     // hauteur de la gemme d'origine, pour garder la même échelle de motifs
  };

  const white = new THREE.Color(1, 1, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: params.seed },
      uPatternScale: { value: params.referenceHeight / shape.height },
      uDeepColor: { value: color.clone().multiplyScalar(params.deepFactor) },
      uBaseColor: { value: color.clone().multiplyScalar(params.baseFactor) },
      uVeinColor: { value: color.clone().lerp(white, params.veinWhiteness) },
      uSparkleColor: { value: color.clone().lerp(white, params.sparkleWhiteness) },
      uEdgeColor: { value: color.clone().multiplyScalar(params.edgeFactor) },
      uBrightness: { value: params.brightness },
      uPulseAmount: { value: params.pulseAmount },
      uRefractionRatio: { value: params.refractionRatio },
      uCloudScale: { value: params.cloudScale },
      uVeinsStrength: { value: params.veinsStrength },
      uSpecularStrength: { value: params.specularStrength },
      uTwinkleStrength: { value: params.twinkleStrength },
      uFresnelStrength: { value: params.fresnelStrength },
      uBandFrequency: { value: params.bandFrequency },
      uBandStrength: { value: params.bandStrength },
    },
    vertexShader,
    fragmentShader,
  });

  const update = (time) => { material.uniforms.uTime.value = time; };

  return { material, update };
}
