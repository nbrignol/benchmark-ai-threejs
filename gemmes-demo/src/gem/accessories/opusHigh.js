import * as THREE from 'three';

// Vertex shader : plan simple, on transmet seulement les coordonnées de texture.
const vertexShader = /* glsl */`
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Fragment shader : trois anneaux, une bande de texte qui tourne lentement entre les deux anneaux extérieurs,
// une étoile à 6 branches au centre (tourne en sens inverse) et une lueur. Une seule couleur, qui pulse.
const fragmentShader = /* glsl */`
  uniform float uTime, uOpacity, uBrightness, uPulseAmount, uTextSpeed, uStarSpeed;
  uniform vec3 uColor;
  uniform sampler2D uText;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);
    float ring1 = smoothstep(0.022, 0.0, abs(r - 0.86));
    float ring2 = smoothstep(0.014, 0.0, abs(r - 0.66));
    float ring3 = smoothstep(0.01, 0.0, abs(r - 0.3));

    // Texte : on lit la texture après l'avoir tournée autour du centre (l'image est un disque complet).
    float angle = uTime * uTextSpeed;
    vec2 q = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * p;
    float text = texture2D(uText, q * 0.5 + 0.5).a;

    // Étoile à 6 branches au centre.
    float starAngle = a - uTime * uStarSpeed;
    float star = smoothstep(0.02, 0.0, abs(r * cos(mod(starAngle, 1.0472) - 0.5236) - 0.26)) * step(r, 0.66);
    float glow = exp(-r * 3.5) * 0.45;

    float value = ring1 + ring2 * 0.8 + ring3 * 0.5 + text * 0.9 + star * 0.6 + glow;
    float pulse = 1.0 - uPulseAmount + uPulseAmount * sin(uTime * 1.8);
    vec3 color = uColor * value * pulse * uBrightness;
    gl_FragColor = vec4(color * uOpacity * smoothstep(1.0, 0.9, r), 1.0);
    #include <colorspace_fragment>
  }
`;

// Dessine le texte autour d'un cercle, lisible dans le sens horaire, le haut des lettres vers l'extérieur.
function createTextTexture(text, size, textRadius, fontSize) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.font = `bold ${fontSize}px monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  const half = size / 2;
  for (let i = 0; i < text.length; i++) {
    context.save();
    context.translate(half, half);
    context.rotate((i / text.length) * Math.PI * 2);
    context.translate(0, -textRadius * half);
    context.fillText(text[i], 0, 0);
    context.restore();
  }
  return new THREE.CanvasTexture(canvas);
}

/**
 * Accessoire « cercle magique autour » (opus-high) : disque lumineux d'anneaux, de texte et d'étoile,
 * qui entoure la gemme à mi-hauteur, incliné vers la caméra pour rester lisible de face.
 * Source : opus-5.5-high (createRuneCircle), avec du texte à la place des faux caractères.
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { object, update(time), dispose() }.
 */
export function createOpusHighCircle({ color, shape }) {
  const params = {
    text: 'lorem ipsum dolor sit amet ',  // texte écrit sur le contour (l'espace final sépare la fin du début)
    sizeFactor: 2.6,         // taille du disque = ce facteur × diamètre de la forme
    viewTilt: 0.9,           // inclinaison moyenne vers la caméra, en radians (0 = à plat, π/2 = de face)
    spinSpeed: 1.5,          // vitesse de rotation du disque sur lui-même, comme une toupie plate, en rad/s
    nodAmplitude: 0.35,      // amplitude du balancement de l'inclinaison vers le haut et le bas, en radians (0 = aucun)
    nodSpeed: 0.9,           // vitesse du balancement, en rad/s
    brightness: 1.6,         // luminosité de la couleur
    opacity: 1,              // opacité globale
    pulseAmount: 0.35,       // amplitude de la pulsation de luminosité (0 = aucune)
    textSpeed: 0.19,         // vitesse de rotation du texte, en rad/s
    starSpeed: 0.25,         // vitesse de rotation (sens inverse) de l'étoile centrale, en rad/s
    textRadius: 0.76,        // rayon du texte dans le disque (0 = centre, 1 = bord)
    fontSize: 62,            // taille des lettres, en pixels de la texture
    textureSize: 1024,       // résolution de la texture du texte
  };

  const texture = createTextTexture(params.text, params.textureSize, params.textRadius, params.fontSize);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: color.clone() },
      uText: { value: texture },
      uOpacity: { value: params.opacity },
      uBrightness: { value: params.brightness },
      uPulseAmount: { value: params.pulseAmount },
      uTextSpeed: { value: params.textSpeed },
      uStarSpeed: { value: params.starSpeed },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const diameter = params.sizeFactor * 2 * shape.radius;
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(diameter, diameter), material);
  disc.renderOrder = 2;

  // Le plan fait face à +Z : le groupe l'incline de (inclinaison − π/2), de sorte qu'il soit à plat quand l'inclinaison vaut 0.
  // Le disque tourne sur lui-même autour de son axe (Z local) ; le groupe oscille autour de l'inclinaison moyenne.
  const object = new THREE.Group();
  object.add(disc);

  const update = (time) => {
    material.uniforms.uTime.value = time;
    disc.rotation.z = time * params.spinSpeed;
    object.rotation.x = params.viewTilt - Math.PI / 2 + Math.sin(time * params.nodSpeed) * params.nodAmplitude;
  };
  const dispose = () => {
    disc.geometry.dispose();
    material.dispose();
    texture.dispose();
  };

  return { object, update, dispose };
}
