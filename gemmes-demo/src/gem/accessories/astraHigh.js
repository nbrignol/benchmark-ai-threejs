import * as THREE from 'three';

// Anneau plat (couronne) couché dans le plan horizontal, additif, de la couleur choisie.
function createRing(radius, width, color, opacity, segments = 40) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(radius - width, radius, segments),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/**
 * Accessoire « cercle magique base » (astra-high) : un anneau, un hexagone et six petits losanges,
 * posés sous la gemme et inclinés vers la caméra pour rester lisibles de face.
 * Source : astra-6.3-high (seal), repris tel quel, d'une seule couleur.
 *
 * `color` : couleur choisie ; `shape` : { height, radius } de la forme courante.
 * Renvoie { object, update(time), dispose() }.
 */
export function createAstraHighSeal({ color, shape }) {
  const params = {
    viewTilt: 0.6,            // inclinaison vers la caméra, en radians (0 = à plat, π/2 = de face)
    opacity: 0.79,            // opacité des anneaux
    gapFactor: 0.33,          // écart entre la base de la gemme et le cercle = ce facteur × hauteur de la forme
    rotationSpeed: -0.66,     // vitesse de rotation du cercle sur lui-même, en rad/s (négatif = sens inverse de la gemme)
    referenceRadius: 0.36,    // rayon de la gemme d'origine, pour garder les proportions du cercle
    outerRingRadius: 0.58,    // rayon de l'anneau extérieur (gemme d'origine)
    outerRingWidth: 0.018,    // épaisseur de l'anneau extérieur
    hexagonRadius: 0.5,       // rayon de l'hexagone (gemme d'origine)
    hexagonWidth: 0.015,      // épaisseur de l'hexagone
    diamondCount: 6,          // nombre de petits losanges sur le cercle
    diamondRadius: 0.061,     // taille d'un losange
    diamondWidth: 0.05,       // épaisseur d'un losange
    diamondOrbit: 0.56,       // rayon du cercle sur lequel sont posés les losanges
  };

  const seal = new THREE.Group();
  seal.add(
    createRing(params.outerRingRadius, params.outerRingWidth, color, params.opacity),
    createRing(params.hexagonRadius, params.hexagonWidth, color, params.opacity, 6),
  );
  for (let i = 0; i < params.diamondCount; i++) {
    const angle = (i / params.diamondCount) * Math.PI * 2;
    const diamond = createRing(params.diamondRadius, params.diamondWidth, color, params.opacity, 4);
    diamond.position.set(params.diamondOrbit * Math.cos(angle), 0, params.diamondOrbit * Math.sin(angle));
    seal.add(diamond);
  }
  seal.scale.setScalar(shape.radius / params.referenceRadius);

  // Le cercle tourne autour de son axe vertical ; le groupe extérieur l'incline et le place sous la gemme.
  const object = new THREE.Group();
  object.position.y = -(shape.height / 2 + params.gapFactor * shape.height);
  object.rotation.x = params.viewTilt;
  object.add(seal);

  const update = (time) => { seal.rotation.y = time * params.rotationSpeed; };
  const dispose = () => {
    seal.traverse((child) => {
      child.geometry?.dispose();
      child.material?.dispose();
    });
  };

  return { object, update, dispose };
}
