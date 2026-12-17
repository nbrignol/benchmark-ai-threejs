// Réglages de qualité : appareils tactiles / petits écrans = rendu allégé
export const LOW = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
export const MAX_DPR = LOW ? 1.5 : 2;
