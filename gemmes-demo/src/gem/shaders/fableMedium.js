import * as THREE from 'three';

// Vertex shader : transmet la position dans le repère de la caméra (normale, direction de l'œil, réflexion)
// et dans le repère de la forme (cœur et pulsation, qui voyagent avec la gemme).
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

// Fragment shader : fausse réfraction par facette (le sinus de la réflexion change de teinte d'une facette à l'autre),
// reflet net, bord clair (fresnel) et cœur lumineux dont une onde pulse le long de la gemme.
const fragmentShader = /* glsl */`
  uniform float uTime, uPatternScale, uBrightness;
  uniform float uFacetSpeed, uPulseSpeed, uPulseFrequency, uCoreRadius;
  uniform float uFresnelStrength, uGlintStrength, uSheenStrength, uCoreGlow;
  uniform vec3 uDeepColor, uMidColor, uHotColor;
  varying vec3 vView;
  varying vec3 vObject;

  void main() {
    // Normale de la facette, recalculée à partir de la géométrie visible : facettes nettes quelle que soit la forme.
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    vec3 toEye = normalize(-vView);
    vec3 reflected = reflect(-toEye, normal);
    vec3 p = vObject * uPatternScale;

    // Bord clair : plus la facette est de biais par rapport à l'œil, plus elle s'éclaire.
    float fresnel = pow(1.0 - abs(dot(normal, toEye)), 3.0);

    // Teinte de la facette : oscille avec la direction de la réflexion et le temps.
    float facet = 0.5 + 0.5 * sin(dot(reflected, vec3(3.1, 4.7, 5.3)) * 3.0 + uTime * uFacetSpeed);

    // Reflet net : la réflexion pointe vers la source de lumière.
    float glint = pow(max(dot(reflected, normalize(vec3(0.3, 0.9, 0.4))), 0.0), 14.0);

    // Cœur : tache lumineuse au centre de la gemme, avec une onde qui monte le long de l'axe.
    float core = smoothstep(uCoreRadius, 0.0, length(p * vec3(1.0, 0.7, 1.0)));
    float pulse = 0.5 + 0.5 * sin(uTime * uPulseSpeed - p.y * uPulseFrequency);

    vec3 color = mix(uDeepColor, uMidColor, facet * 0.75 + core * 0.25);
    color += uMidColor * core * (0.4 + pulse) * uCoreGlow;
    color += uHotColor * (fresnel * uFresnelStrength + glint * uGlintStrength + pow(facet, 8.0) * uSheenStrength);

    gl_FragColor = vec4(color * uBrightness, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Shader « fable-medium » : réfraction simulée par facette, reflet net, bord clair et cœur qui pulse.
 * Source : fable-5.2-medium (gemMat).
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { material, update(time) }.
 */
export function createFableMediumShader({ color, shape }) {
  const params = {
    deepFactor: 0.3,         // facette sombre = couleur de la gemme × ce facteur
    midFactor: 1.25,         // facette moyenne = couleur de la gemme × ce facteur
    hotWhiteness: 0.55,      // 0 = reflets de la couleur de la gemme, 1 = blancs
    brightness: 1.1,         // multiplicateur final de la luminosité
    facetSpeed: 2.2,         // vitesse de changement de teinte des facettes
    pulseSpeed: 3,           // vitesse de l'onde qui monte dans le cœur
    pulseFrequency: 14,      // nombre d'ondes par unité de hauteur (gemme d'origine)
    coreRadius: 0.34,        // rayon du cœur lumineux (gemme d'origine)
    coreGlow: 0.5,           // intensité de la lueur du cœur
    fresnelStrength: 0.6,    // intensité du bord clair
    glintStrength: 0.9,      // intensité du reflet net
    sheenStrength: 0.3,      // intensité du voile clair sur les facettes les plus vives
    referenceHeight: 0.66,   // hauteur de la gemme d'origine, pour garder la même échelle de motifs
  };

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPatternScale: { value: params.referenceHeight / shape.height },
      uDeepColor: { value: color.clone().multiplyScalar(params.deepFactor) },
      uMidColor: { value: color.clone().multiplyScalar(params.midFactor) },
      uHotColor: { value: color.clone().lerp(new THREE.Color(1, 1, 1), params.hotWhiteness) },
      uBrightness: { value: params.brightness },
      uFacetSpeed: { value: params.facetSpeed },
      uPulseSpeed: { value: params.pulseSpeed },
      uPulseFrequency: { value: params.pulseFrequency },
      uCoreRadius: { value: params.coreRadius },
      uCoreGlow: { value: params.coreGlow },
      uFresnelStrength: { value: params.fresnelStrength },
      uGlintStrength: { value: params.glintStrength },
      uSheenStrength: { value: params.sheenStrength },
    },
    vertexShader,
    fragmentShader,
  });

  const update = (time) => { material.uniforms.uTime.value = time; };

  return { material, update };
}
