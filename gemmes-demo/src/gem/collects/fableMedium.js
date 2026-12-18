import * as THREE from 'three';

// Fonctions d'adoucissement locales.
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const smooth = (k) => k * k * (3 - 2 * k);
const easeOutBack = (k) => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);

// Vertex shader des étincelles : tout est calculé sur le GPU. Chaque point part du centre dans sa direction (`position`),
// s'éloigne vite puis ralentit (`e`), retombe selon sa graine (`aSeed`) ; `uProgress` va de 0 à 1.
const vertexShader = /* glsl */`
  uniform float uScale, uProgress, uSpread;
  attribute float aSeed;
  varying float vAlpha;

  void main() {
    float e = 1.0 - pow(1.0 - uProgress, 3.0);
    vec3 p = position * e * (0.9 + aSeed * 1.6);
    p.y += 0.5 * e - 1.4 * uProgress * uProgress * aSeed;
    float size = (0.05 + 0.1 * aSeed) * (1.0 - uProgress);
    vAlpha = 1.0 - uProgress * uProgress;
    vec4 viewPosition = modelViewMatrix * vec4(p * uSpread, 1.0);
    gl_PointSize = size * uSpread * uScale / max(0.1, -viewPosition.z);
    gl_Position = projectionMatrix * viewPosition;
  }
`;

// Fragment shader des étincelles : disque flou, additif, de la couleur choisie.
const fragmentShader = /* glsl */`
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(uColor * a * a * vAlpha, 1.0);
    #include <colorspace_fragment>
  }
`;

// Crée les étincelles : `count` points dont la position est une direction aléatoire sur la sphère.
function createSparks(count, uniforms) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const direction = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    direction.randomDirection();
    positions.set([direction.x, direction.y, direction.z], i * 3);
    seeds[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

/**
 * Collecte « fable-medium » : au clic, tout le groupe file vers la caméra en tournant de plus en plus vite,
 * rétrécit puis disparaît, pendant qu'une gerbe de points part de sa position de départ. Après un court temps
 * invisible, le groupe revient simplement avec une animation d'échelle. Durée totale : `totalDuration`.
 * Source : fable-5.2-medium (collect / update en état « collecting »).
 *
 * `target` : le groupe qui contient la gemme et ses effets ; `color` : couleur choisie ;
 * `shape` : { height, radius } de la forme courante ; `pointScale` : { value } maintenu par la scène.
 * Renvoie { start(), update(time, delta), dispose() }.
 */
export function createFableMediumCollect({ target, color, shape, pointScale }) {
  const params = {
    totalDuration: 2.5,       // durée totale avant le retour complet de la gemme, en secondes (le reste du vol et du retour est le temps invisible)
    flightDuration: 1.25,     // durée du vol vers la caméra jusqu'à la disparition, en secondes
    growDuration: 0.6,        // durée du retour à la taille normale, en secondes
    approachDistance: 1.4,    // distance parcourue vers la caméra pendant le vol (unités de la scène)
    arcHeight: 0.25,          // hauteur de l'arc que dessine la gemme pendant son vol
    shrinkDuringFlight: 0.35, // part de taille perdue pendant le vol, avant la disparition finale (0,35 = 35 %)
    vanishStart: 0.78,        // moment (0 → 1 du vol) où la gemme commence à disparaître pour de bon
    startSpinSpeed: 2,        // vitesse de rotation du groupe au départ, en rad/s
    spinGain: 14,             // vitesse ajoutée à la fin du vol, en rad/s (elle augmente linéairement)
    minScale: 0.0001,         // échelle « zéro » : évite une matrice nulle, qui casserait certains shaders
    hideBelowScale: 0.02,     // sous cette échelle, le groupe est masqué (la taille des points ne suit pas l'échelle : ils laisseraient un éclat)
    referenceSize: 1.05,      // taille de la gemme d'origine, pour ramener la gerbe à la forme courante
    sparkCount: 70,           // nombre d'étincelles de la gerbe
    sparkSpread: 1.6,         // portée de la gerbe (gemme d'origine)
    colorBoost: 3,            // luminosité des étincelles (au-dessus de 1, elles déclenchent le bloom)
    whiteness: 0.3,           // 0 = étincelles de la couleur de la gemme, 1 = blanches
  };

  const shapeSize = Math.max(shape.height, 2 * shape.radius);
  const sizeScale = shapeSize / params.referenceSize;   // rapport entre la forme courante et la gemme d'origine
  const hiddenDuration = params.totalDuration - params.flightDuration - params.growDuration;
  const hiddenEnd = params.flightDuration + hiddenDuration;

  const sparkColor = color.clone().lerp(new THREE.Color(1, 1, 1), params.whiteness).multiplyScalar(params.colorBoost);
  const uniforms = {
    uScale: pointScale,
    uProgress: { value: 0 },
    uSpread: { value: params.sparkSpread * sizeScale },
    uColor: { value: sparkColor },
  };

  let elapsed = null;      // null = au repos, sinon temps écoulé depuis le clic
  let sparks = null;       // gerbe créée au clic, retirée à la fin

  // Racine de la scène : la gerbe y est ajoutée, pour ne pas subir l'échelle du groupe ni le mouvement de la gemme.
  function sceneRoot() {
    let node = target;
    while (node.parent) node = node.parent;
    return node;
  }

  // Applique l'échelle et masque complètement le groupe quand elle est quasi nulle.
  function setScale(scale) {
    target.scale.setScalar(Math.max(params.minScale, scale));
    target.visible = scale > params.hideBelowScale;
  }

  // Avancement du vol (0 → 1) : la position, l'échelle et la rotation en dépendent.
  function applyFlight(progress, delta) {
    const approach = smooth(clamp(progress / params.vanishStart, 0, 1));
    target.position.set(0, Math.sin(approach * Math.PI) * params.arcHeight * sizeScale, approach * params.approachDistance * sizeScale);
    const shrink = 1 - params.shrinkDuringFlight * approach;
    const vanish = 1 - smooth(clamp((progress - params.vanishStart) / (1 - params.vanishStart), 0, 1));
    setScale(shrink * vanish);
    target.rotation.y += (params.startSpinSpeed + progress * params.spinGain) * delta;
  }

  function removeSparks() {
    if (!sparks) return;
    sparks.parent?.remove(sparks);
    sparks.geometry.dispose();
    sparks.material.dispose();
    sparks = null;
  }

  // Remet le groupe en place, droit et à l'échelle 1.
  function resetTarget() {
    target.position.set(0, 0, 0);
    target.rotation.y = 0;
    target.scale.setScalar(1);
    target.visible = true;
  }

  function start() {
    if (elapsed !== null) return;
    elapsed = 0;
    uniforms.uProgress.value = 0;
    sparks = createSparks(params.sparkCount, uniforms);
    sparks.position.copy(target.getWorldPosition(new THREE.Vector3()));
    sceneRoot().add(sparks);
  }

  function update(time, delta) {
    if (elapsed === null) return;
    elapsed += delta;
    if (elapsed >= params.totalDuration) {
      elapsed = null;
      removeSparks();
      resetTarget();
      return;
    }
    if (elapsed < params.flightDuration) {
      const progress = elapsed / params.flightDuration;
      uniforms.uProgress.value = progress;
      applyFlight(progress, delta);
    } else if (elapsed < hiddenEnd) {
      // Invisible : on remet position et rotation à zéro avant le retour.
      resetTarget();
      setScale(0);
      removeSparks();
    } else {
      setScale(easeOutBack((elapsed - hiddenEnd) / params.growDuration));
    }
  }

  // Remet le groupe en place et retire la gerbe si on change de collecte en pleine animation.
  const dispose = () => {
    elapsed = null;
    removeSparks();
    resetTarget();
  };

  return { start, update, dispose };
}
