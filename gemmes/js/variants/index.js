// Registre des variantes (ordre d'affichage dans la galerie). Chaque dossier exporte par défaut
// { id, label, bravo:{bg,html,css}, createGem(ctx), createVictory(ctx), init?(ctx), tilt?, victoryFov? }.
// Les imports sont dynamiques : une variante qui échoue ne casse pas les autres.
export const VARIANT_PATHS = [
  'astra-medium', 'astra-high', 'fable-medium', 'fable-hard', 'haiku',
  'opus-medium', 'opus-high', 'opus-bis', 'opus-xh',
  'sonnet-medium', 'sonnet-bis', 'by-step',
];
