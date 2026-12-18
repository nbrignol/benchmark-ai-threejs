/**
 * Mesure la forme courante pour que les effets (particules, halos) s'adaptent à n'importe quelle gemme.
 * - height : hauteur de la forme (axe Y)
 * - radius : distance maximale d'un sommet à l'axe Y (rayon du cylindre qui l'enveloppe)
 */
export function measureShape(geometry) {
  geometry.computeBoundingBox();
  const position = geometry.attributes.position;

  let radiusSquared = 0;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    radiusSquared = Math.max(radiusSquared, x * x + z * z);
  }

  return {
    height: geometry.boundingBox.max.y - geometry.boundingBox.min.y,
    radius: Math.sqrt(radiusSquared),
  };
}
