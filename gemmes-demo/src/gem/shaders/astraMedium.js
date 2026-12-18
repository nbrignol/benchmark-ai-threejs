import * as THREE from 'three';

// Vertex shader : transmet la position dans le repère de la caméra (pour la normale et la direction de l'œil)
// et la position dans le repère de la forme (pour le motif du reflet, qui voyage avec la gemme).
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

// Fragment shader : couleur de base nuancée par facette, lumière venant du haut, bord clair (fresnel)
// et bande de reflet qui défile sur la gemme.
const fragmentShader = /* glsl */`
  uniform float uTime, uPatternScale;
  uniform float uBaseBrightness, uSideVariation, uTopLightBias;
  uniform float uRimStrength, uRimPower;
  uniform float uShineStrength, uShineThreshold, uShineSpeed;
  uniform vec2 uShineFrequency;
  uniform vec3 uColor, uTopLightColor;
  varying vec3 vView;
  varying vec3 vObject;

  void main() {
    // Normale de la facette, recalculée à partir de la géométrie visible : facettes nettes quelle que soit la forme.
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    vec3 toEye = normalize(-vView);

    // Bord clair : plus la facette est de biais par rapport à l'œil, plus elle s'éclaire.
    float rim = pow(1.0 - abs(dot(normal, toEye)), uRimPower);

    // Bande de reflet : sinus diagonal sur la position, qui défile avec le temps ; seul le haut du sinus est gardé.
    vec3 p = vObject * uPatternScale;
    float shine = smoothstep(uShineThreshold, 1.0,
                  sin(p.y * uShineFrequency.x + p.x * uShineFrequency.y - uTime * uShineSpeed));

    vec3 base = uColor * (uBaseBrightness + uSideVariation * normal.x); // facettes de gauche/droite plus ou moins claires
    vec3 topLight = uTopLightColor * (normal.y + uTopLightBias);        // facettes tournées vers le haut plus claires
    vec3 color = base + topLight + vec3(rim * uRimStrength + shine * uShineStrength);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Shader « astra-medium » : couleur nuancée par facette, bord clair et reflet qui défile.
 * Source : astra-6.3-medium.
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { material, update(time) }.
 */
export function createAstraMediumShader({ color, shape }) {
  const params = {
    baseBrightness: 1.15,    // multiplicateur de la couleur de base
    sideVariation: 0.26,     // écart de clarté entre facettes de gauche et de droite
    topLight: 0.32,          // intensité de la lumière venant du haut
    topLightBias: 0.6,       // plus la valeur est haute, moins les facettes du bas sont sombres
    topLightWhiteness: 0.75, // 0 = lumière de la couleur de la gemme, 1 = blanche
    rimStrength: 0.67,       // intensité du bord clair
    rimPower: 2,             // finesse du bord clair (plus haut = plus fin)
    shineStrength: 0.45,     // intensité de la bande de reflet
    shineThreshold: 0.92,    // finesse de la bande (plus proche de 1 = plus fine)
    shineFrequency: [8, 5],  // nombre de bandes par unité sur y et sur x (orientation de la diagonale)
    shineSpeed: 3,           // vitesse de défilement du reflet
    referenceHeight: 0.92,   // hauteur de la gemme d'origine, pour garder la même densité de bandes
  };

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPatternScale: { value: params.referenceHeight / shape.height },
      uColor: { value: color.clone() },
      uTopLightColor: { value: color.clone().lerp(new THREE.Color(1, 1, 1), params.topLightWhiteness).multiplyScalar(params.topLight) },
      uBaseBrightness: { value: params.baseBrightness },
      uSideVariation: { value: params.sideVariation },
      uTopLightBias: { value: params.topLightBias },
      uRimStrength: { value: params.rimStrength },
      uRimPower: { value: params.rimPower },
      uShineStrength: { value: params.shineStrength },
      uShineThreshold: { value: params.shineThreshold },
      uShineFrequency: { value: new THREE.Vector2(...params.shineFrequency) },
      uShineSpeed: { value: params.shineSpeed },
    },
    vertexShader,
    fragmentShader,
  });

  const update = (time) => { material.uniforms.uTime.value = time; };

  return { material, update };
}
