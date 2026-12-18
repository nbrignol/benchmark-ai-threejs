import './hud.css';

/**
 * Construit le HUD à partir du JSON général : une section repliable par catégorie,
 * un bouton radio par option. Appelle `onChange(categorie, idOption)` à chaque choix.
 */
export function createHud(container, categories, onChange) {
  for (const [categoryId, category] of Object.entries(categories)) {
    container.appendChild(createSection(categoryId, category, onChange));
  }
}

function createSection(categoryId, category, onChange) {
  const section = document.createElement('details');
  section.open = true;

  const title = document.createElement('summary');
  title.textContent = category.label;
  section.appendChild(title);

  for (const option of category.options) {
    section.appendChild(createRadio(categoryId, option, category.default, onChange));
  }
  return section;
}

function createRadio(categoryId, option, defaultId, onChange) {
  const label = document.createElement('label');

  const input = document.createElement('input');
  input.type = 'radio';
  input.name = categoryId;
  input.value = option.id;
  input.checked = option.id === defaultId;
  input.addEventListener('change', () => onChange(categoryId, option.id));

  label.append(input, ` ${option.label}`);
  return label;
}
