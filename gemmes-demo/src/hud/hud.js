import './hud.css';

/**
 * Construit le HUD à partir du JSON général : une section repliable par catégorie,
 * un bouton radio par option (coché selon `choices`). Appelle `onChange(categorie, idOption)` à chaque choix.
 */
export function createHud(container, categories, choices, onChange) {
  for (const [categoryId, category] of Object.entries(categories)) {
    container.appendChild(createSection(categoryId, category, choices[categoryId], onChange));
  }
}

function createSection(categoryId, category, selectedId, onChange) {
  const section = document.createElement('details');
  section.open = false; // toutes les sections sont repliées au chargement de la page

  const title = document.createElement('summary');
  title.textContent = category.label;
  section.appendChild(title);

  for (const option of category.options) {
    section.appendChild(createRadio(categoryId, option, selectedId, onChange));
  }
  return section;
}

function createRadio(categoryId, option, selectedId, onChange) {
  const label = document.createElement('label');

  const input = document.createElement('input');
  input.type = 'radio';
  input.name = categoryId;
  input.value = option.id;
  input.checked = option.id === selectedId;
  input.addEventListener('change', () => onChange(categoryId, option.id));

  label.append(input, ` ${option.label}`);
  return label;
}
