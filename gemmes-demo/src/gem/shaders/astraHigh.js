import * as THREE from 'three';

// Vertex shader : transmet la position dans le repère de la caméra (normale, direction de l'œil, réflexion),
// la position dans le repère de la forme (motifs qui voyagent avec la gemme) et les coordonnées
// barycentriques du sommet dans son triangle (attribut `edge`, pour dessiner les arêtes).
const vertexShader = /* glsl */`
  attribute vec3 edge;
  varying vec3 vView;
  varying vec3 vObject;
  varying vec3 vEdge;

  void main() {
    vObject = position;
    vEdge = edge;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vView = viewPosition.xyz;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

// Fragment shader : teinte par facette qui varie avec la réflexion, bord clair, reflet net,
// bande de lumière qui balaie la gemme et arêtes lumineuses.
const fragmentShader = /* glsl */`
  uniform float uTime, uPatternScale;
  uniform float uRimStrength, uRimPower, uGlossStrength, uGlossPower, uSheenStrength;
  uniform float uSweepStrength, uSweepSpeed, uSweepWidth, uSweepPeriod, uEdgeStrength;
  uniform vec3 uDarkColor, uBrightColor, uBottomTint, uRimColor, uSheenColor, uHighlightColor;
  varying vec3 vView;
  varying vec3 vObject;
  varying vec3 vEdge;

  void main() {
    // Normale de la facette, recalculée à partir de la géométrie visible : facettes nettes quelle que soit la forme.
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    vec3 toEye = normalize(-vView);
    vec3 reflected = reflect(-toEye, normal);
    vec3 p = vObject * uPatternScale;

    // Bord clair : plus la facette est de biais par rapport à l'œil, plus elle s'éclaire.
    float rim = pow(1.0 - abs(dot(normal, toEye)), uRimPower);

    // Teinte de la facette : oscille entre sombre et vive selon la direction de la réflexion.
    float facet = 0.5 + 0.5 * sin(dot(reflected, vec3(3.0, 4.0, 5.0)) + p.y * 4.0);

    // Reflet net : la réflexion pointe vers la source de lumière.
    float gloss = pow(max(0.0, dot(reflected, normalize(vec3(-0.6, 0.65, 0.68)))), uGlossPower);

    // Bande de lumière : une diagonale qui monte à travers la gemme, puis recommence.
    float sweepPosition = mod(uTime * uSweepSpeed, uSweepPeriod) - 1.0;
    float sweep = 1.0 - smoothstep(0.0, uSweepWidth, abs(p.y + p.x * 0.6 - sweepPosition));

    // Arêtes : distance au bord du triangle en pixels (les coordonnées barycentriques valent 0 sur les bords).
    vec3 edgeDistance = vEdge / max(fwidth(vEdge), vec3(0.0001));
    float edgeLine = 1.0 - smoothstep(0.0, 1.0, min(edgeDistance.x, min(edgeDistance.y, edgeDistance.z)));

    vec3 color = mix(uDarkColor, uBrightColor, facet);
    color += uBottomTint * (p.y + 0.6);
    color += uRimColor * rim * uRimStrength;
    color += uHighlightColor * (gloss * uGlossStrength + sweep * uSweepStrength + edgeLine * uEdgeStrength);
    color += uSheenColor * pow(facet, 7.0) * uSheenStrength;

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Shader « astra-high » : rubis à facettes avec arêtes lumineuses, reflet net et bande de lumière qui balaie.
 * Source : astra-6.3-high (ruby).
 *
 * Demande que la géométrie soit non indexée et porte l'attribut `edge` (coordonnées barycentriques) :
 * c'est le dispatch des formes (shapes/index.js) qui le garantit pour toutes les formes.
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { material, update(time) }.
 */
export function createAstraHighShader({ color, shape }) {
  const params = {
    darkFactor: 0.65,                 // facette sombre = couleur de la gemme × ce facteur
    brightFactor: 1.3,                // facette vive = couleur de la gemme × ce facteur
    bottomTintFactor: 0.35,           // teinte ajoutée vers le bas de la gemme (× couleur de la gemme)
    rimStrength: 1,                   // intensité du bord clair
    rimPower: 2,                      // finesse du bord clair (plus haut = plus fin)
    rimWhiteness: 0.6,                // 0 = bord de la couleur de la gemme, 1 = blanc
    sheenStrength: 0.3,               // intensité du voile clair sur les facettes les plus vives
    glossStrength: 1,                 // intensité du reflet net
    glossPower: 14,                   // finesse du reflet net (plus haut = plus petit)
    sweepStrength: 0.47,              // intensité de la bande de lumière
    sweepSpeed: 0.86,                 // vitesse de la bande
    sweepWidth: 0.115,                // largeur de la bande
    sweepPeriod: 3,                   // durée d'un cycle de la bande (en unités de distance parcourue)
    edgeStrength: 0.34,               // intensité des arêtes lumineuses
    highlightColor: [1, 0.87, 0.74],  // couleur des reflets, de la bande et des arêtes (blanc chaud)
    referenceHeight: 1.14,            // hauteur de la gemme d'origine, pour garder la même échelle de motifs
  };

  const white = new THREE.Color(1, 1, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPatternScale: { value: params.referenceHeight / shape.height },
      uDarkColor: { value: color.clone().multiplyScalar(params.darkFactor) },
      uBrightColor: { value: color.clone().multiplyScalar(params.brightFactor) },
      uBottomTint: { value: color.clone().multiplyScalar(params.bottomTintFactor) },
      uRimColor: { value: color.clone().lerp(white, params.rimWhiteness) },
      uSheenColor: { value: color.clone().lerp(white, params.rimWhiteness) },
      uHighlightColor: { value: new THREE.Color(...params.highlightColor) },
      uRimStrength: { value: params.rimStrength },
      uRimPower: { value: params.rimPower },
      uSheenStrength: { value: params.sheenStrength },
      uGlossStrength: { value: params.glossStrength },
      uGlossPower: { value: params.glossPower },
      uSweepStrength: { value: params.sweepStrength },
      uSweepSpeed: { value: params.sweepSpeed },
      uSweepWidth: { value: params.sweepWidth },
      uSweepPeriod: { value: params.sweepPeriod },
      uEdgeStrength: { value: params.edgeStrength },
    },
    vertexShader,
    fragmentShader,
  });

  const update = (time) => { material.uniforms.uTime.value = time; };

  return { material, update };
}
