// Une entrée par halo : id → fonction qui renvoie { object, update?, dispose? }.
// 'none' ne crée rien.
const HALOS = {
  none: () => null,
};

/** Dispatch : crée le halo `id` (ou null). */
export function createHalo(id, ctx) {
  const create = HALOS[id];
  if (!create) throw new Error(`Halo inconnu : ${id}`);
  return create(ctx);
}
