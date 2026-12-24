import { api } from './api';
import { refreshMap } from './carte';
import { dropCopy } from './copies';
import { changed } from './stock';
import { forgetSteps } from './trouvailles';

/** Bloque une personne, puis efface de ce téléphone ce qu'il gardait de ses bouteilles : copies, étapes et repères de la carte. */
export async function block(who: { bottle_id: string } | { find_id: string }): Promise<void> {
  const { hidden } = await api<{ hidden: string[] }>('POST', '/blocks', who);
  for (const id of hidden) dropCopy(id);
  forgetSteps(hidden);
  changed();
  await refreshMap().catch(() => {});
}
