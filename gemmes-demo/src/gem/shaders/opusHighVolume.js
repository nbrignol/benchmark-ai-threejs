import * as THREE from 'three';

// Vertex shader : transmet la position dans le repère de la caméra (normale, direction de l'œil, réflexion)
// et dans le repère de la forme (nuage, rayon, anneaux), ainsi que la position de la caméra dans ce même repère.
const vertexShader = /* glsl */`
  varying vec3 vView;
  varying vec3 vObject;
  varying vec3 vCameraObject;

  void main() {
    vObject = position;
    // Origine de la caméra (0,0,0 en repère caméra) ramenée dans le repère de la forme.
    vCameraObject = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vView = viewPosition.xyz;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

// Bruit de valeur 3D (hash + interpolation) et fbm : somme de 3 octaves (moins que la version « surface »,
// car il est évalué à chaque pas du rayon).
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
    for (int i = 0; i < 3; i++) { sum += amplitude * vnoise(p); p *= 2.03; amplitude *= 0.5; }
    return sum;
  }
`;

// Fragment shader : le rayon de vue entre dans la gemme, est dévié par la facette, puis traverse un ellipsoïde
// qui approxime l'intérieur. Le nuage et les veines sont lus en plusieurs points de ce trajet (volume).
// Reflets, scintillement, bord clair et anneaux restent sur les faces.
const fragmentShader = /* glsl */`
  uniform float uTime, uSeed, uPatternScale, uBrightness, uPulseAmount;
  uniform float uRefractionRatio, uCloudScale, uVeinsStrength, uBandFrequency, uBandStrength;
  uniform float uSpecularStrength, uTwinkleStrength, uFresnelStrength, uVeinsGain;
  uniform vec3 uRadii;
  uniform vec3 uDeepColor, uBaseColor, uVeinColor, uSparkleColor, uEdgeColor;
  varying vec3 vView;
  varying vec3 vObject;
  varying vec3 vCameraObject;
  ${noiseGlsl}

  // Distance le long du rayon (origine, direction) jusqu'à la sortie de l'ellipsoïde ; 0 si le rayon le rate.
  // On se ramène à une sphère de rayon 1 en divisant les positions par les rayons.
  float exitDistance(vec3 origin, vec3 direction) {
    vec3 o = origin / uRadii;
    vec3 d = direction / uRadii;
    float a = dot(d, d);
    float b = dot(o, d);
    float c = dot(o, o) - 1.0;
    float discriminant = b * b - a * c;
    if (discriminant < 0.0) return 0.0;
    return max((-b + sqrt(discriminant)) / a, 0.0);
  }

  void main() {
    // Normale de la facette, recalculée à partir de la géométrie visible : facettes nettes quelle que soit la forme.
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    // Même facette dans le repère de la forme : identifiant stable, et rayon dévié dans l'espace de la forme.
    vec3 objectNormal = normalize(cross(dFdx(vObject), dFdy(vObject)));
    vec3 toEye = normalize(-vView);

    float fresnel = pow(1.0 - abs(dot(normal, toEye)), 2.5);

    // Rayon : de la caméra vers le point de surface, dévié par la facette.
    vec3 incident = normalize(vObject - vCameraObject);
    vec3 ray = normalize(refract(incident, objectNormal, uRefractionRatio));

    // Marche dans l'ellipsoïde : à chaque pas, on lit le nuage et les veines à cette profondeur.
    float pathLength = exitDistance(vObject, ray);
    float cloud = 0.0;
    float veins = 0.0;
    for (int i = 0; i < STEPS; i++) {
      float t = (float(i) + 0.5) / float(STEPS);
      vec3 q = (vObject + ray * pathLength * t) * uPatternScale * uCloudScale + uSeed;
      float swirl = fbm(q + vec3(0.0, -uTime * 0.55, uTime * 0.25));
      float vein = 1.0 - abs(fbm(q * 1.8 + vec3(uTime * 0.35, 0.0, -uTime * 0.2)) * 2.0 - 1.0);
      cloud += smoothstep(0.28, 0.72, swirl);
      veins += pow(vein, 8.0);
    }
    cloud /= float(STEPS);
    veins = veins / float(STEPS) * uVeinsGain;

    vec3 color = mix(uDeepColor, uBaseColor, cloud);
    color += uVeinColor * veins * uVeinsStrength;

    // Éclat sur la face : deux reflets nets et facettes qui scintillent chacune à leur tour.
    vec3 reflected = reflect(-toEye, normal);
    float specular = pow(max(dot(reflected, normalize(vec3(0.4, 1.0, 0.35))), 0.0), 22.0)
                   + pow(max(dot(reflected, normalize(vec3(-0.7, 0.45, -0.4))), 0.0), 38.0) * 0.8;
    float facetId = hash13(floor(objectNormal * 6.0 + 0.5) + uSeed);
    float twinkle = pow(0.5 + 0.5 * sin(uTime * 2.6 + facetId * 40.0), 14.0);
    color += uSparkleColor * (specular * uSpecularStrength + twinkle * uTwinkleStrength);
    color += uEdgeColor * fresnel * uFresnelStrength;

    // Anneaux fins qui montent le long de l'axe de la gemme.
    float band = smoothstep(0.93, 1.0, sin(vObject.y * uPatternScale * uBandFrequency - uTime * 3.2));
    color += uVeinColor * band * uBandStrength;

    // Légère respiration de la luminosité.
    float pulse = 1.0 - uPulseAmount + uPulseAmount * sin(uTime * 2.3 + uSeed);
    gl_FragColor = vec4(color * pulse * uBrightness, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Shader « opus-high-volume » : variante de opus-high où le nuage et les veines sont lus à l'intérieur
 * de la gemme (marche de rayon dans un ellipsoïde) au lieu d'être posés sur les faces.
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { material, update(time) }.
 */
export function createOpusHighVolumeShader({ color, shape }) {
  const params = {
    radius1: 2,               // rayon horizontal de l'ellipsoïde = ce facteur × rayon de la forme (1 = juste à la forme)
    radius2: 2,            // rayon vertical de l'ellipsoïde = ce facteur × demi-hauteur de la forme
    steps: 12,                // nombre de pas de la marche dans le volume (plus = plus lisse, plus coûteux)
    deepFactor: 0.17,         // zones sombres du nuage = couleur de la gemme × ce facteur
    baseFactor: 1,            // zones claires du nuage = couleur de la gemme × ce facteur
    veinWhiteness: 0.35,      // 0 = veines de la couleur de la gemme, 1 = blanches
    sparkleWhiteness: 0.7,    // 0 = reflets de la couleur de la gemme, 1 = blancs
    edgeFactor: 1.3,          // bord clair = couleur de la gemme × ce facteur
    brightness: 0.8,          // multiplicateur final de la luminosité
    pulseAmount: 0.12,        // amplitude de la respiration de la luminosité (0 = aucune)
    refractionRatio: 0.62,    // rapport d'indices de la réfraction : plus il est bas, plus le rayon est dévié
    cloudScale: 2.8,          // finesse du nuage (gemme d'origine) : plus grand = motifs plus petits
    veinsStrength: 1.1,       // intensité des veines
    veinsGain: 4,             // compense la moyenne des veines (fines) sur le trajet du rayon
    specularStrength: 0,      // intensité des reflets nets (TEMPORAIRE : 0 = désactivé, valeur d'origine 1.1)
    twinkleStrength: 0,       // intensité du scintillement des facettes (TEMPORAIRE : 0 = désactivé, valeur d'origine 0.7)
    fresnelStrength: 0,       // intensité du bord clair (TEMPORAIRE : 0 = désactivé, valeur d'origine 1.3)
    bandFrequency: 28,        // anneaux par unité de hauteur (gemme d'origine)
    bandStrength: 0,          // intensité des anneaux (TEMPORAIRE : 0 = désactivé, valeur d'origine 0.4)
    seed: 3.7,                // décalage du bruit : change l'aspect du nuage
    referenceHeight: 0.7,     // hauteur de la gemme d'origine, pour garder la même échelle de motifs
  };

  const horizontalRadius = params.radius1 * shape.radius;
  const verticalRadius = params.radius2 * shape.height / 2;
  const white = new THREE.Color(1, 1, 1);

  const material = new THREE.ShaderMaterial({
    // Le nombre de pas est une constante de compilation (boucle du fragment shader).
    defines: { STEPS: Math.max(1, Math.round(params.steps)) },
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: params.seed },
      uPatternScale: { value: params.referenceHeight / shape.height },
      uRadii: { value: new THREE.Vector3(horizontalRadius, verticalRadius, horizontalRadius) },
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
      uVeinsGain: { value: params.veinsGain },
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
