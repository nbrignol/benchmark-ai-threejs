// Fonctions d'adoucissement locales (0 → 1) : accélération en entrée, rebond léger en sortie.
const easeIn = (k) => k * k * k;
const easeOutBack = (k) => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);

/**
 * Collecte « scale » : au clic, tout le groupe rétrécit jusqu'à l'échelle 0, reste invisible un instant,
 * puis revient à l'échelle 1. Aucun autre effet.
 *
 * `target` : le groupe qui contient la gemme et ses effets.
 * Renvoie { start(), update(time, delta), dispose() }.
 */
export function createScaleCollect({ target }) {
  const params = {
    shrinkDuration: 0.6,   // durée du rétrécissement, en secondes
    hiddenDuration: 0.8,   // durée pendant laquelle le groupe reste invisible, en secondes
    growDuration: 0.6,     // durée du retour à la taille normale, en secondes (total = 2 s)
    minScale: 0.0001,      // échelle « zéro » : évite une matrice nulle, qui casserait certains shaders
  };

  const total = params.shrinkDuration + params.hiddenDuration + params.growDuration;
  let elapsed = null;      // null = animation au repos, sinon temps écoulé depuis le clic

  // Échelle du groupe à l'instant `t` de l'animation.
  function scaleAt(t) {
    if (t < params.shrinkDuration) return 1 - easeIn(t / params.shrinkDuration);
    const hiddenEnd = params.shrinkDuration + params.hiddenDuration;
    if (t < hiddenEnd) return 0;
    return easeOutBack((t - hiddenEnd) / params.growDuration);
  }

  const start = () => { if (elapsed === null) elapsed = 0; };

  function update(time, delta) {
    if (elapsed === null) return;
    elapsed += delta;
    if (elapsed >= total) {
      elapsed = null;
      target.scale.setScalar(1);
      return;
    }
    target.scale.setScalar(Math.max(params.minScale, scaleAt(elapsed)));
  }

  // Remet le groupe à sa taille normale si on change de collecte en pleine animation.
  const dispose = () => { elapsed = null; target.scale.setScalar(1); };

  return { start, update, dispose };
}
