import { defineConfig } from 'vite';

// `base: './'` : les fichiers générés sont référencés par des chemins relatifs à l'index.html
// (./assets/...). Le contenu de `dist/` fonctionne donc dans n'importe quel dossier du serveur.
export default defineConfig({
  base: './',
});
