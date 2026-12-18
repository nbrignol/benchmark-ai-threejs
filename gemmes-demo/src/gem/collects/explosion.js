import * as THREE from 'three';

// Fonctions d'adoucissement locales (0 → 1).
const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3);
const easeInBack = (k) => k * k * (2.7 * k - 1.7);
const easeOutBack = (k) => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);

// Vertex shader des particules : taille en pixels selon la distance (`uScale` = pointScale de la scène).
const particleVertexShader = /* glsl */`
  uniform float uScale;
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(-viewPosition.z, 0.05);
    gl_Position = projectionMatrix * viewPosition;
  }
`;

// Fragment shader des particules : disque flou, additif.
const particleFragmentShader = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a = a * a * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a, a);
    #include <colorspace_fragment>
  }
`;

// Texture d'un anneau flou (onde de choc) : transparent au centre, plus clair vers 55 % du rayon.
function createRingTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,0)');
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  gradient.addColorStop(0.7, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Texture d'un disque lumineux (éclair) : opaque au centre, transparent au bord.
function createGlowTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Système de particules (calculé sur le CPU, un seul dessin). Chaque particule a une vitesse,
// un frottement (`drag`), une poussée vers le haut (`lift`) et une durée de vie ; sa taille et son opacité décroissent.
function createParticleSystem(capacity, pointScale) {
  const position = new Float32Array(capacity * 3);
  const velocity = new Float32Array(capacity * 3);
  const color = new Float32Array(capacity * 3);
  const size = new Float32Array(capacity);
  const alpha = new Float32Array(capacity);
  const life = new Float32Array(capacity);
  const maxLife = new Float32Array(capacity);
  const baseSize = new Float32Array(capacity);
  const drag = new Float32Array(capacity);
  const lift = new Float32Array(capacity);
  let cursor = 0;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    uniforms: { uScale: pointScale },
    vertexShader: particleVertexShader,
    fragmentShader: particleFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;

  function emit(p, v, rgb, particleSize, duration, particleDrag, particleLift) {
    const i = cursor;
    cursor = (cursor + 1) % capacity;
    position.set([p.x, p.y, p.z], i * 3);
    velocity.set([v.x, v.y, v.z], i * 3);
    color.set([rgb.r, rgb.g, rgb.b], i * 3);
    baseSize[i] = particleSize;
    life[i] = duration;
    maxLife[i] = duration;
    drag[i] = particleDrag;
    lift[i] = particleLift;
  }

  function update(delta) {
    for (let i = 0; i < capacity; i++) {
      if (life[i] <= 0) { alpha[i] = 0; continue; }
      life[i] -= delta;
      const remaining = Math.max(0, life[i] / maxLife[i]);
      const damping = Math.exp(-drag[i] * delta);
      const j = i * 3;
      velocity[j] *= damping;
      velocity[j + 1] = velocity[j + 1] * damping + lift[i] * delta;
      velocity[j + 2] *= damping;
      position[j] += velocity[j] * delta;
      position[j + 1] += velocity[j + 1] * delta;
      position[j + 2] += velocity[j + 2] * delta;
      alpha[i] = Math.min(1, remaining * 2.5) * (remaining > 0.92 ? (1 - remaining) / 0.08 : 1);
      size[i] = baseSize[i] * (0.4 + 0.6 * remaining);
    }
    const attributes = geometry.attributes;
    attributes.position.needsUpdate = true;
    attributes.aAlpha.needsUpdate = true;
    attributes.aSize.needsUpdate = true;
    attributes.aColor.needsUpdate = true;
  }

  const dispose = () => { geometry.dispose(); material.dispose(); };
  return { points, emit, update, dispose };
}

/**
 * Collecte « explosion » (opus-high) : au clic, tout le groupe grossit en tournant de plus en plus vite, puis implose ; une explosion de particules
 * en sphère et en spirale, une onde de choc et un éclair blanc cachent sa disparition. Après un court temps invisible,
 * le groupe revient simplement avec une animation d'échelle. Durée totale : `totalDuration`.
 * Source : opus-5.5-high (Gem.collect, emitGemBurst, Shockwaves).
 *
 * `target` : le groupe qui contient la gemme et ses effets ; `color` : couleur choisie ;
 * `shape` : { height, radius } de la forme courante ; `pointScale` : { value } maintenu par la scène.
 * Renvoie { start(), update(time, delta), dispose() }.
 */
export function createExplosionCollect({ target, color, shape, pointScale }) {
  const params = {
    totalDuration: 2,         // durée totale avant le retour complet de la gemme, en secondes
    swellDuration: 0.5,       // durée du gonflement avant l'implosion, en secondes
    implodeDuration: 0.22,    // durée de l'implosion (la gemme se réduit presque à rien), en secondes
    growDuration: 0.6,        // durée du retour à la taille normale, en secondes
    swellSpinSpeed: 12,      // vitesse de rotation de tout le groupe à la fin du gonflement, en rad/s (elle accélère depuis 0)
    implodeSpinSpeed: 28,     // vitesse de rotation pendant l'implosion, en rad/s
    swellScale: 1.25,         // échelle maximale du gonflement (1 = taille normale)
    minScale: 0.0001,         // échelle « zéro » : évite une matrice nulle, qui casserait certains shaders
    hideBelowScale: 0.02,     // sous cette échelle, le groupe est masqué (la taille des points ne suit pas l'échelle : ils laisseraient un éclat)
    referenceSize: 0.45,      // taille de la gemme d'origine, pour ramener l'explosion à la forme courante
    speedFactor: 0.5,         // multiplicateur de la portée de l'explosion (1 = proportionnelle à la gemme d'origine)
    particleCount: 170,       // particules projetées dans toutes les directions
    spiralCount: 60,          // particules de la spirale ascendante
    colorBoost: 2.4,          // luminosité des particules (au-dessus de 1, elles déclenchent le bloom)
    lightWhiteness: 0.5,      // 0 = particules claires de la couleur de la gemme, 1 = blanches
    warmWhiteness: 0.25,      // idem pour la troisième teinte de particules
    shockwaveSizeFactor: 4,   // diamètre final de l'onde de choc = ce facteur × taille de la forme
    shockwaveDuration: 0.75,  // durée de l'onde de choc, en secondes
    flashSizeFactor: 4,       // diamètre de l'éclair blanc = ce facteur × taille de la forme
    flashDuration: 0.4,       // durée de l'éclair blanc, en secondes
  };

  const shapeSize = Math.max(shape.height, 2 * shape.radius);
  const sizeScale = shapeSize / params.referenceSize;   // rapport entre la forme courante et la gemme d'origine
  const hiddenDuration = params.totalDuration - params.swellDuration - params.implodeDuration - params.growDuration;
  const burstTime = params.swellDuration + params.implodeDuration;   // instant de l'explosion
  const hiddenEnd = burstTime + hiddenDuration;

  // Trois teintes de particules dérivées de la couleur choisie (vive, claire, un peu éclaircie).
  const white = new THREE.Color(1, 1, 1);
  const tints = [
    color.clone().multiplyScalar(params.colorBoost),
    color.clone().lerp(white, params.lightWhiteness).multiplyScalar(params.colorBoost + 0.1),
    color.clone().lerp(white, params.warmWhiteness).multiplyScalar(params.colorBoost - 0.2),
  ];

  let elapsed = null;      // null = au repos, sinon temps écoulé depuis le clic
  let effects = null;      // objets de l'explosion créés au moment du burst, retirés à la fin
  const scratchVelocity = new THREE.Vector3();
  const scratchPosition = new THREE.Vector3();

  // Échelle du groupe à l'instant `t`.
  function scaleAt(t) {
    if (t < params.swellDuration) return 1 + (params.swellScale - 1) * easeOutCubic(t / params.swellDuration);
    if (t < burstTime) {
      const k = (t - params.swellDuration) / params.implodeDuration;
      return params.swellScale * (1 - easeInBack(k));
    }
    if (t < hiddenEnd) return 0;
    return easeOutBack((t - hiddenEnd) / params.growDuration);
  }

  // Fait tourner tout le groupe autour de l'axe vertical : de plus en plus vite pendant le gonflement, très vite pendant l'implosion.
  function spinGroup(t, delta) {
    const swellProgress = Math.min(1, t / params.swellDuration);
    const speed = t < params.swellDuration ? swellProgress * swellProgress * params.swellSpinSpeed : params.implodeSpinSpeed;
    target.rotation.y += speed * delta;
  }

  // Applique l'échelle et masque complètement le groupe quand elle est quasi nulle.
  function setScale(scale) {
    target.scale.setScalar(Math.max(params.minScale, scale));
    target.visible = scale > params.hideBelowScale;
  }

  // Racine de la scène : l'explosion y est ajoutée, pour ne pas subir l'échelle du groupe ni le mouvement de la gemme.
  function sceneRoot() {
    let node = target;
    while (node.parent) node = node.parent;
    return node;
  }

  // Projette les particules en sphère, puis en spirale ascendante, autour de `origin`.
  function emitBurst(system, origin) {
    for (let i = 0; i < params.particleCount; i++) {
      const u = Math.random() * 2 - 1;
      const angle = Math.random() * Math.PI * 2;
      const ring = Math.sqrt(1 - u * u);
      const speed = (1.5 + Math.random() * 4.5) * sizeScale * params.speedFactor;
      scratchVelocity.set(ring * Math.cos(angle) * speed, (u * speed * 0.8) + 0.8 * sizeScale * params.speedFactor, ring * Math.sin(angle) * speed);
      system.emit(origin, scratchVelocity, tints[i % 3], (0.05 + Math.random() * 0.09) * sizeScale, 0.9 + Math.random() * 1.3, 2.4, 0.9 * sizeScale * params.speedFactor);
    }
    for (let i = 0; i < params.spiralCount; i++) {
      const progress = i / params.spiralCount;
      const angle = progress * Math.PI * 6;
      const radius = (0.25 + progress * 0.4) * sizeScale;
      scratchPosition.set(
        origin.x + Math.cos(angle) * radius,
        origin.y + (-0.4 + progress * 0.6) * sizeScale,
        origin.z + Math.sin(angle) * radius,
      );
      const swirl = 1.2 * sizeScale * params.speedFactor;
      scratchVelocity.set(-Math.sin(angle) * swirl, (1.6 + Math.random()) * sizeScale * params.speedFactor, Math.cos(angle) * swirl);
      system.emit(scratchPosition, scratchVelocity, tints[1], 0.07 * sizeScale, 1.4 + Math.random() * 0.6, 1.0, 0.6 * sizeScale * params.speedFactor);
    }
  }

  // Crée l'explosion, l'onde de choc et l'éclair à la position actuelle de la gemme.
  function triggerBurst() {
    target.rotation.y = 0;   // le groupe est invisible : on le remet droit pour son retour
    const parent = sceneRoot();
    const origin = target.getWorldPosition(new THREE.Vector3());

    const particles = createParticleSystem(params.particleCount + params.spiralCount, pointScale);
    emitBurst(particles, origin);
    parent.add(particles.points);

    const ringTexture = createRingTexture();
    const shockwave = new THREE.Sprite(new THREE.SpriteMaterial({
      map: ringTexture, color: color.clone(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    shockwave.position.copy(origin);
    shockwave.scale.setScalar(0.1);
    shockwave.renderOrder = 6;
    parent.add(shockwave);

    const glowTexture = createGlowTexture();
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    }));
    flash.position.copy(origin);
    flash.scale.setScalar(params.flashSizeFactor * shapeSize);
    flash.renderOrder = 7;
    parent.add(flash);

    effects = { parent, particles, shockwave, ringTexture, flash, glowTexture, startedAt: elapsed };
  }

  // Fait avancer l'onde de choc (anneau qui s'agrandit et s'éteint) et l'éclair (qui s'éteint).
  function updateEffects(delta) {
    const age = elapsed - effects.startedAt;
    effects.particles.update(delta);

    const shockwaveProgress = Math.min(1, age / params.shockwaveDuration);
    effects.shockwave.scale.setScalar(0.1 + easeOutCubic(shockwaveProgress) * params.shockwaveSizeFactor * shapeSize);
    effects.shockwave.material.opacity = (1 - shockwaveProgress) * (1 - shockwaveProgress) * 1.4;

    const flashProgress = Math.min(1, age / params.flashDuration);
    effects.flash.material.opacity = (1 - flashProgress) * (1 - flashProgress);
  }

  function removeEffects() {
    if (!effects) return;
    const { parent, particles, shockwave, ringTexture, flash, glowTexture } = effects;
    parent.remove(particles.points, shockwave, flash);
    particles.dispose();
    shockwave.material.dispose();
    flash.material.dispose();
    ringTexture.dispose();
    glowTexture.dispose();
    effects = null;
  }

  const start = () => { if (elapsed === null) elapsed = 0; };

  function update(time, delta) {
    if (elapsed === null) return;
    elapsed += delta;
    if (!effects && elapsed >= burstTime && elapsed < params.totalDuration) triggerBurst();
    if (effects) updateEffects(delta);
    if (elapsed < burstTime) spinGroup(elapsed, delta);
    if (elapsed >= params.totalDuration) {
      elapsed = null;
      removeEffects();
      target.scale.setScalar(1);
      target.rotation.y = 0;
      target.visible = true;
      return;
    }
    setScale(scaleAt(elapsed));
  }

  // Remet le groupe à sa taille normale et retire l'explosion si on change de collecte en pleine animation.
  const dispose = () => {
    elapsed = null;
    removeEffects();
    target.scale.setScalar(1);
    target.rotation.y = 0;
    target.visible = true;
  };

  return { start, update, dispose };
}
