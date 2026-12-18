// État partageable dans l'URL : les choix du HUD (une clé par catégorie) et, plus tard,
// les paramètres réglés au HUD (clés `p.<catégorie>.<paramètre>`).
// Seuls les écarts aux valeurs par défaut sont écrits, pour garder une URL courte.

const PARAM_PREFIX = 'p.';

/**
 * Lit l'URL courante. Part des valeurs par défaut du JSON et applique ce qui est valide :
 * un choix inconnu est ignoré. Les paramètres sont gardés tels quels (clé → nombre), sans valeur illisible.
 * Renvoie { choices, overrides }.
 */
export function readUrlState(categories) {
  const query = new URLSearchParams(location.search);
  return {
    choices: readChoices(categories, query),
    overrides: readOverrides(query),
  };
}

function readChoices(categories, query) {
  const choices = {};
  for (const [categoryId, category] of Object.entries(categories)) {
    const requested = query.get(categoryId);
    const isKnown = category.options.some((option) => option.id === requested);
    choices[categoryId] = isKnown ? requested : category.default;
  }
  return choices;
}

function readOverrides(query) {
  const overrides = {};
  for (const [key, text] of query.entries()) {
    if (!key.startsWith(PARAM_PREFIX)) continue;
    const value = Number(text);
    if (text !== '' && Number.isFinite(value)) overrides[key.slice(PARAM_PREFIX.length)] = value;
  }
  return overrides;
}

/**
 * Écrit l'état dans l'URL (sans recharger la page ni empiler l'historique).
 * `overrides` : { 'shader.brightness': 1.2, ... } ; une valeur absente ou à `undefined` n'est pas écrite.
 */
export function writeUrlState(categories, choices, overrides = {}) {
  const query = new URLSearchParams();
  for (const [categoryId, category] of Object.entries(categories)) {
    if (choices[categoryId] !== category.default) query.set(categoryId, choices[categoryId]);
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) query.set(PARAM_PREFIX + key, value);
  }
  const search = query.toString();
  const url = `${location.pathname}${search ? `?${search}` : ''}${location.hash}`;
  history.replaceState(null, '', url);
}
