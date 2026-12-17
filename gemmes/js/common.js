// Utilitaires partagés par les variantes.
import * as THREE from 'three';

/**
 * Charge des scripts « classiques » (IIFE qui s'accrochent à window.LC) dans un espace isolé :
 * window.LC est remis à zéro avant le chargement puis restauré, ce qui permet de faire cohabiter
 * plusieurs variantes qui utilisent toutes le même nom (fable-5.2-hard, opus-5.5-extra-high).
 * Retourne l'objet LC propre à la variante.
 */
export async function loadClassic(baseUrl, files) {
  window.THREE = window.THREE || THREE;
  const prev = window.LC;
  window.LC = undefined;
  try {
    for (const f of files) {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = new URL(f, baseUrl).href;
        s.onload = res; s.onerror = () => rej(new Error(`échec du chargement de ${f}`));
        document.head.appendChild(s);
      });
    }
    return window.LC;
  } finally { window.LC = prev; }
}
