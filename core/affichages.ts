/** Affichages de la carte, les mêmes sur le site et dans l'app. */
import { tr } from './langue.ts';

/** `ocean` : la carte dessinée par Bouteille Ocean, montrée à l'arrivée. `globe` : la 3D de Google, au premier toucher. Ce n'est pas Google Earth, qui ne s'intègre ni dans un site ni dans une app. */
export type Vue = 'ocean' | 'globe';
export const VUES: [Vue, string, string][] = [
  ['ocean', tr('Notre Carte'), tr('Le monde dessiné. Les bouteilles y restent visibles sans réseau.')],
  ['globe', tr('Globe 3D'), tr('Le relief, les villes et les photos aériennes de Google, avec les bouteilles.')],
];
