/** Affichages de la carte, les mêmes sur le site et dans l'app. */
import { tr } from './langue.ts';

/** `ocean` : la carte dessinée par Bouteille Ocean. `earth` : la vue 3D de Google Maps, car Google Earth ne s'intègre ni dans un site ni dans une app. */
export type Vue = 'ocean' | 'maps' | 'earth';
export const VUES: [Vue, string, string][] = [
  ['ocean', tr('Bouteille Ocean'), tr('Le monde dessiné. Les bouteilles y restent visibles sans réseau.')],
  ['maps', tr('Google Maps'), tr('Le plan, avec les rues et les bouteilles.')],
  ['earth', tr('Google Earth'), tr('Le globe en 3D et les photos aériennes de Google, avec les bouteilles.')],
];
