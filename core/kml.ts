import type { MyBottle } from './types.ts';
import { LOCALE, tr } from './langue.ts';

export const KML_FILE = 'bouteille-ocean-mes-bouteilles.kml';
export const KML_TYPE = 'application/vnd.google-earth.kml+xml';

const xml = (t: string): string => t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Bouteilles qui vont dans le fichier : toutes celles déjà jetées, privées et terminées comprises. */
export const exportable = (bottles: MyBottle[]): MyBottle[] => bottles.filter((b) => b.thrown_at !== null && b.lat !== null && b.lon !== null);

/**
 * Fichier Google Earth des bouteilles de l'auteur : titre, date et position exacte, jamais le message.
 * Composé sur l'appareil, il n'a pas d'adresse que d'autres pourraient ouvrir.
 * La date est un simple texte : une balise TimeStamp ferait dépendre l'affichage du curseur de temps de Google Earth.
 */
export function myKml(bottles: MyBottle[]): string {
  const marks = exportable(bottles).map((b) => {
    const date = new Date(b.thrown_at!).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
    return `<Placemark><name>${xml(b.title || tr`Bouteille n° ${b.num}`)}</name><description>${xml(tr`Jetée le ${date}`)}</description>`
      + `<Point><coordinates>${b.lon!.toFixed(6)},${b.lat!.toFixed(6)},0</coordinates></Point></Placemark>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(tr('Mes bouteilles'))}</name>${marks.join('')}</Document></kml>\n`;
}
