/** « Notre Carte », dessinée en atlas de nuit : ses noms, ses courants et ses lignes. Le relief et les côtes sont dans web/public/monde. */
import type { Ring } from './geo.ts';
import { LANG } from './langue.ts';

/** Océan, mer, île, fond marin ou relief. */
export type Kind = 'o' | 'm' | 'i' | 'f' | 'r';
/** `|` coupe la ligne. `size` : corps en pixels. `from`, `to` : zooms où le nom se montre (`zoomOf`). `turn` : degrés. */
export type Name = { text: string; lat: number; lon: number; kind: Kind; size: number; from: number; to: number; turn: number; /** Triangle d'un sommet. */ peak?: boolean };
type Row = [fr: string, en: string, lat: number, lon: number, size: number, from: number, to: number, turn?: number];

/** Zoom d'une carte où le monde entier fait `world` pixels de large : 0 pour 256, un de plus à chaque doublement. */
export const zoomOf = (world: number): number => Math.log2(Math.max(1, world) / 256);

// Les premiers écrits gagnent quand deux noms se touchent.
const OCEANS: Row[] = [
  ['Océan|Atlantique', 'Atlantic|Ocean', 31.5, -44, 32, 0, 3.4], ['Océan|Atlantique', 'Atlantic|Ocean', 44.6, -19.5, 32, 3.4, 5.7], ['Océan|Atlantique', 'Atlantic|Ocean', 17, -38, 30, 3.4, 5.4],
  ['Atlantique|Sud', 'South|Atlantic', -32, -14, 24, 0, 5], ['Océan|Pacifique', 'Pacific|Ocean', -29, -112, 32, 0, 5], ['Océan|Pacifique', 'Pacific|Ocean', 24, -158, 32, 0, 5], ['Océan|Pacifique', 'Pacific|Ocean', 22, 157, 30, 2.8, 5], ['Océan|Indien', 'Indian|Ocean', -28, 79, 31, 0, 5],
  ['Océan Arctique', 'Arctic Ocean', 77.5, -5, 20, 2.6, 5], ['Océan Austral', 'Southern Ocean', -57, 60, 20, 2.6, 5],
];
const SEAS: Row[] = [
  ['Mer|Méditerranée', 'Mediterranean|Sea', 34.7, 19.3, 11, 2.7, 4.3], ['Mer Méditerranée', 'Mediterranean Sea', 34.4, 18.6, 23, 4.3, 7], ['Mer|Méditerranée', 'Mediterranean|Sea', 38.9, 5.8, 12, 3.4, 5],
  ['Mer des Caraïbes', 'Caribbean Sea', 14.8, -74.5, 12, 2.7, 6.5], ['Golfe du|Mexique', 'Gulf of|Mexico', 25.3, -90.5, 12.5, 2.7, 6.5], ['Mer d\'Arabie', 'Arabian Sea', 15.5, 64.5, 13, 2.7, 6], ['Golfe du|Bengale', 'Bay of|Bengal', 14, 88.5, 12.5, 2.7, 6],
  ['Mer du|Labrador', 'Labrador|Sea', 57, -52, 11.5, 2.7, 5.5], ['Baie|d\'Hudson', 'Hudson|Bay', 59.5, -85.5, 11.5, 2.6, 6], ['Golfe de|Guinée', 'Gulf of|Guinea', 1.8, 3, 11.5, 2.4, 6], ['Mer de|Norvège', 'Norwegian|Sea', 67.5, 1.5, 12.5, 2.8, 6], ['Mer de Barents', 'Barents Sea', 74, 38, 12, 2.8, 6],
  ['Mer du|Nord', 'North|Sea', 56.3, 3.2, 13, 3.3, 7], ['Mer|Baltique', 'Baltic|Sea', 56.8, 19.3, 11.5, 3.6, 7], ['Mer Noire', 'Black Sea', 43.2, 34.6, 11, 2.8, 7], ['Mer|Caspienne', 'Caspian|Sea', 41.6, 50.8, 10.5, 3.6, 7], ['Mer Rouge', 'Red Sea', 20.7, 38, 10.5, 2.9, 7, 58], ['Golfe Persique', 'Persian Gulf', 27, 51.4, 10, 4, 7, 38], ['Golfe d\'Aden', 'Gulf of Aden', 12.5, 48.2, 10, 4, 7, -12],
  ['Golfe de|Gascogne', 'Bay of|Biscay', 45.4, -5.4, 12, 3.3, 5.4], ['Golfe de|Gascogne', 'Bay of|Biscay', 45.7, -4.2, 20, 5.4, 6.8], ['Golfe de|Gascogne', 'Bay of|Biscay', 46.82, -3.35, 19, 6.8, 10], ['Mer|Celtique', 'Celtic|Sea', 50, -9, 11.5, 3.3, 7.5], ['Manche', 'English Channel', 50.15, -2.2, 12, 4.4, 9], ['Mer|d\'Irlande', 'Irish|Sea', 53.7, -5, 10.5, 4.7, 8.5], ['Mer|d\'Iroise', 'Iroise|Sea', 48.22, -5.05, 12, 6.4, 10], ['Golfe de|Saint-Malo', 'Gulf of|Saint-Malo', 48.95, -2.3, 11, 6.6, 10],
  ['Golfe|du Lion', 'Gulf of|Lion', 42.6, 4.2, 11.5, 4.5, 8], ['Mer|Ligure', 'Ligurian|Sea', 43.5, 8.9, 11, 5.2, 8], ['Mer|Tyrrhénienne', 'Tyrrhenian|Sea', 40, 12.2, 12.5, 4.4, 8], ['Mer Adriatique', 'Adriatic Sea', 42.9, 15.7, 12, 4.4, 8, 42], ['Mer|Ionienne', 'Ionian|Sea', 37.9, 18.9, 12.5, 4.4, 8], ['Mer|Égée', 'Aegean|Sea', 38.7, 25.1, 12, 4.4, 8], ['Mer|d\'Alboran', 'Alboran|Sea', 35.95, -3.2, 10.5, 5.2, 8], ['Détroit de|Gibraltar', 'Strait of|Gibraltar', 35.85, -6.3, 10.5, 6, 9.5], ['Mer des|Baléares', 'Balearic|Sea', 40.5, 1.9, 10.5, 5.2, 8], ['Golfe|de Cadix', 'Gulf of|Cádiz', 36.4, -7.8, 11, 5.2, 8],
  ['Mer des|Sargasses', 'Sargasso|Sea', 27.5, -62, 12.5, 3, 6], ['Golfe du|Saint-Laurent', 'Gulf of|St Lawrence', 48.2, -61.8, 10.5, 4.2, 8], ['Mer du|Groenland', 'Greenland|Sea', 74.5, -9, 11, 3.4, 6], ['Baie de|Baffin', 'Baffin|Bay', 73.5, -66, 11.5, 2.8, 6], ['Mer|de Béring', 'Bering|Sea', 57.5, -178, 12, 2.8, 6], ['Golfe|d\'Alaska', 'Gulf of|Alaska', 57, -146, 12, 3, 6],
  ['Mer|d\'Okhotsk', 'Sea of|Okhotsk', 54.5, 149, 11.5, 2.9, 6], ['Mer|du Japon', 'Sea of|Japan', 39.8, 134.6, 11, 2.9, 7], ['Mer de Chine|orientale', 'East|China Sea', 29, 125, 11, 3.2, 7], ['Mer de Chine|méridionale', 'South|China Sea', 14, 114.3, 12, 2.7, 6.5], ['Mer des|Philippines', 'Philippine|Sea', 17.5, 131.5, 12, 3, 6.5], ['Mer|de Java', 'Java|Sea', -5, 111, 10.5, 3.6, 7], ['Mer|d\'Arafura', 'Arafura|Sea', -9.7, 135.6, 10.5, 3.6, 7], ['Mer de|Corail', 'Coral|Sea', -17.5, 154, 12.5, 2.8, 6.5], ['Mer de|Tasman', 'Tasman|Sea', -38, 160.5, 13, 2.8, 6.5], ['Grande Baie|australienne', 'Great Australian|Bight', -34.5, 130, 11, 3.4, 7], ['Canal du|Mozambique', 'Mozambique|Channel', -19.5, 41.2, 10.5, 3.6, 7], ['Mer|de Scotia', 'Scotia|Sea', -56.5, -45, 11, 3.2, 6], ['Passage|de Drake', 'Drake|Passage', -57.3, -64.5, 11, 3.2, 6],
];
const LANDS: Row[] = [
  ['Andes', 'Andes', -17.5, -67.8, 13, 2.6, 6, 62], ['Rocheuses', 'Rockies', 44, -111, 12.5, 2.7, 6, 52], ['Himalaya', 'Himalayas', 29.4, 84, 13, 2.6, 6, 16], ['Sahara', 'Sahara', 23, 10, 16, 2.3, 6], ['Amazonie', 'Amazonia', -5, -61, 13, 2.3, 6], ['Alpes', 'Alps', 47, 10, 10.5, 3, 4.4], ['Alpes', 'Alps', 46.8, 9.8, 17, 4.4, 7, -8], ['Pyrénées', 'Pyrenees', 42.55, .4, 11.5, 3.5, 7.5, 7], ['Atlas', 'Atlas', 32.3, -4.4, 11, 2.8, 4.4, -20], ['Haut Atlas', 'High Atlas', 31.6, -6.4, 14, 4.4, 7, -26],
  ['Oural', 'Urals', 58, 60.5, 10.5, 2.8, 6, -80], ['Caucase', 'Caucasus', 43.4, 43.6, 10, 3.2, 7, 20], ['Appalaches', 'Appalachians', 38, -81.5, 10.5, 3, 6, -42], ['Congo', 'Congo', -1.5, 22, 12, 2.8, 6], ['Kalahari', 'Kalahari', -23, 22, 11, 3.2, 6], ['Patagonie', 'Patagonia', -45, -69.5, 11, 3, 6], ['Sibérie', 'Siberia', 64, 105, 16, 2.3, 6], ['Gobi', 'Gobi', 43, 105, 12, 2.8, 6], ['Tibet', 'Tibet', 33, 88, 12, 3.4, 6], ['Groenland', 'Greenland', 71, -40, 14, 2.4, 6], ['Outback', 'Outback', -24.5, 134, 13, 2.6, 6], ['Labrador', 'Labrador', 54, -64, 11, 3.2, 6], ['Alaska', 'Alaska', 65, -153, 12, 2.6, 6], ['Arabie', 'Arabia', 23, 46, 12, 2.8, 6],
  ['Massif|central', 'Massif|Central', 45.4, 2.9, 11, 4.8, 8], ['Apennins', 'Apennines', 43.4, 12.9, 11, 4.6, 7, 42], ['Carpates', 'Carpathians', 47.4, 25, 12.5, 4.2, 7, 35], ['Alpes dinariques', 'Dinaric Alps', 44.4, 17.4, 10.5, 4.9, 7, 38], ['Balkans', 'Balkans', 42.7, 24.6, 10.5, 4.6, 7], ['Vosges', 'Vosges', 48.1, 7, 10, 6, 9], ['Jura', 'Jura', 46.75, 6.1, 10, 5.8, 9, -48], ['Alpes scandinaves', 'Scandinavian Mountains', 63.4, 12.6, 11, 4, 7, -58], ['Highlands', 'Highlands', 57.2, -4.9, 10.5, 4.6, 8, -30], ['Meseta', 'Meseta', 39.6, -4, 11.5, 4.6, 7.5], ['Sierra Nevada', 'Sierra Nevada', 37.35, -2.9, 10, 6, 9, -10], ['Cordillère|Cantabrique', 'Cantabrian|Mountains', 42.8, -5.2, 10, 5.4, 8.5],
  ['Bretagne', 'Brittany', 48.15, -3.1, 17, 5.9, 10], ['Normandie', 'Normandy', 48.95, .1, 13, 5.9, 9.5], ['Provence', 'Provence', 43.85, 6, 13, 6, 9.5], ['Galice', 'Galicia', 42.8, -8, 12, 6, 9.5], ['Aquitaine', 'Aquitaine', 44.4, -.3, 13, 6, 9.5], ['Vendée', 'Vendée', 46.65, -1.3, 12, 6.8, 10], ['Cornouailles', 'Cornwall', 50.4, -4.7, 10.5, 6, 9.5], ['Algarve', 'Algarve', 37.25, -8.1, 11, 6.2, 9.5], ['Andalousie', 'Andalusia', 37.6, -5, 12, 5.8, 9.5],
  ['Monts d\'Arrée', 'Monts d\'Arrée', 48.42, -3.85, 10, 7.3, 11, -12],
];
const ISLES: Row[] = [
  ['Islande', 'Iceland', 64.9, -18.5, 12, 3, 8], ['Irlande', 'Ireland', 53.2, -7.9, 12, 4, 8], ['Açores', 'Azores', 39.6, -28.2, 11.5, 3.2, 7], ['Madère', 'Madeira', 33.3, -16.9, 11, 4, 8], ['Canaries', 'Canary Islands', 27.1, -15.6, 11.5, 3.6, 7.4], ['Cap-Vert', 'Cape Verde', 17.6, -24, 11.5, 3.3, 7.4], ['Sainte-Hélène', 'Saint Helena', -17, -5.7, 10.5, 3.6, 8], ['Ascension', 'Ascension', -9, -14.4, 10.5, 4, 8], ['Bermudes', 'Bermuda', 31.4, -64.8, 11, 3.6, 8], ['Bahamas', 'Bahamas', 26.6, -74.6, 11, 4, 8], ['Cuba', 'Cuba', 21.9, -78.5, 11.5, 3.8, 8, 14], ['Antilles', 'Antilles', 16.8, -59, 11, 3.6, 5.6], ['Madagascar', 'Madagascar', -19.3, 46.6, 11.5, 3.3, 7, -72], ['La Réunion', 'Réunion', -22.1, 55.5, 10.5, 4, 8], ['Maurice', 'Mauritius', -19.5, 58.3, 10.5, 4.4, 8], ['Seychelles', 'Seychelles', -5.6, 55.5, 10.5, 3.6, 8], ['Maldives', 'Maldives', 4, 71.2, 10.5, 3.6, 8], ['Sri Lanka', 'Sri Lanka', 6, 82.4, 10.5, 3.8, 8],
  ['Tahiti', 'Tahiti', -18.5, -149.4, 11, 3.2, 8], ['Marquises', 'Marquesas', -8.2, -139.5, 11, 3.2, 8], ['Hawaï', 'Hawaii', 18.7, -156, 11, 3.2, 8], ['Galápagos', 'Galápagos', -1.8, -91, 10.5, 3, 8], ['Île de Pâques', 'Easter Island', -28.2, -109.3, 10.5, 3.6, 8], ['Fidji', 'Fiji', -19.3, 178, 10.5, 3.4, 8], ['Nouvelle-|Calédonie', 'New|Caledonia', -23, 166.5, 10.5, 3.6, 8], ['Nouvelle-|Zélande', 'New|Zealand', -43, 176, 11.5, 3, 8], ['Tasmanie', 'Tasmania', -44.3, 146.8, 10.5, 3.6, 8], ['Japon', 'Japan', 36.2, 138, 11, 3.6, 7, -40], ['Bornéo', 'Borneo', .8, 114, 11, 3.2, 7], ['Sumatra', 'Sumatra', -.6, 101.6, 10.5, 3.6, 7, 48], ['Malouines', 'Falklands', -50.8, -59.4, 10.5, 3.2, 8], ['Géorgie du Sud', 'South Georgia', -55.2, -36.6, 10.5, 3.6, 8], ['Kerguelen', 'Kerguelen', -50.3, 69.5, 10.5, 3.2, 8], ['Terre-Neuve', 'Newfoundland', 48.7, -56, 11, 4, 8],
  ['Corse', 'Corsica', 42.15, 9.1, 11, 4.8, 9], ['Sardaigne', 'Sardinia', 40.1, 9.05, 11, 4.8, 9], ['Sicile', 'Sicily', 37.5, 14.2, 11, 4.8, 9], ['Crète', 'Crete', 34.7, 24.9, 11, 4.8, 9], ['Chypre', 'Cyprus', 34.4, 33.2, 11, 4.6, 9], ['Malte', 'Malta', 35.65, 14.4, 10.5, 5.4, 10], ['Majorque', 'Mallorca', 39.15, 3, 10.5, 5.2, 10], ['Minorque', 'Menorca', 40.2, 4.1, 10.5, 6, 10], ['Ibiza', 'Ibiza', 38.72, 1.4, 10.5, 5.8, 10], ['Shetland', 'Shetland', 60.9, -1.3, 10.5, 4.6, 9], ['Hébrides', 'Hebrides', 57.7, -8.4, 10.5, 4.8, 9], ['Féroé', 'Faroes', 61.6, -6.9, 10.5, 3.8, 9],
  ['Guadeloupe', 'Guadeloupe', 16.45, -61.1, 11, 5.6, 10], ['Martinique', 'Martinique', 14.65, -60.45, 11, 5.6, 10], ['Dominique', 'Dominica', 15.42, -60.95, 10.5, 6.4, 10], ['Sainte-Lucie', 'Saint Lucia', 13.9, -60.5, 10.5, 6.2, 10], ['Barbade', 'Barbados', 13.4, -59.5, 10.5, 5.6, 10], ['Grenade', 'Grenada', 11.95, -61.6, 10.5, 5.8, 10], ['Saint-Martin', 'Saint Martin', 18.25, -63.05, 10.5, 6, 10], ['Porto Rico', 'Puerto Rico', 18.75, -66.4, 10.5, 5, 9], ['Jamaïque', 'Jamaica', 17.55, -77.3, 10.5, 4.8, 9], ['Tobago', 'Tobago', 11.4, -60.5, 10.5, 6.4, 10],
  ['Ténérife', 'Tenerife', 28.1, -16.9, 10.5, 7.2, 11], ['Grande Canarie', 'Gran Canaria', 27.65, -15.6, 10.5, 7.2, 11], ['Lanzarote', 'Lanzarote', 29.3, -13.6, 10.5, 7.2, 11], ['Fuerteventura', 'Fuerteventura', 28.35, -13.45, 10.5, 7.2, 11], ['La Palma', 'La Palma', 28.9, -17.9, 10.5, 7.2, 11], ['São Miguel', 'São Miguel', 37.6, -25.45, 10.5, 7, 11], ['Faial', 'Faial', 38.68, -28.85, 10.5, 7, 11], ['São Vicente', 'São Vicente', 16.95, -25.15, 10.5, 7.2, 11], ['Santiago', 'Santiago', 14.85, -23.6, 10.5, 7.2, 11],
  ['Belle-Île', 'Belle-Île', 47.24, -3.2, 12, 6.9, 12], ['Groix', 'Groix', 47.58, -3.46, 11.5, 7.7, 12], ['Ouessant', 'Ushant', 48.52, -5.12, 11, 6.9, 12], ['Yeu', 'Yeu', 46.65, -2.4, 11, 7, 12], ['Noirmoutier', 'Noirmoutier', 47.03, -2.42, 10.5, 7.9, 12], ['Ré', 'Ré', 46.27, -1.5, 11, 7.8, 12], ['Oléron', 'Oléron', 45.9, -1.5, 11, 7.6, 12], ['Jersey', 'Jersey', 49.13, -2.1, 10.5, 7.2, 12], ['Guernesey', 'Guernsey', 49.53, -2.65, 10.5, 7.2, 12], ['Wight', 'Wight', 50.5, -1.3, 10.5, 6.8, 12], ['Scilly', 'Scilly', 49.8, -6.35, 10.5, 6.6, 12],
];
const FLOORS: Row[] = [
  ['Dorsale médio-atlantique', 'Mid-Atlantic Ridge', -13.4, -14, 10.5, 2.4, 5.4], ['Dorsale médio-atlantique', 'Mid-Atlantic Ridge', 46.4, -27.8, 10.5, 3.9, 6, -62], ['Fosse|des Mariannes', 'Mariana|Trench', 13.6, 147.5, 10.5, 2.9, 6.5], ['Plaine abyssale ibérique', 'Iberian Abyssal Plain', 42.6, -14.9, 10.5, 4.7, 7], ['Dorsale est-pacifique', 'East Pacific Rise', -12, -111, 10.5, 2.8, 5.4, -80], ['Fosse du Pérou', 'Peru Trench', -9.5, -80.6, 10, 3.6, 6.5, 58], ['Banc de|Rockall', 'Rockall|Bank', 57.3, -14.5, 10.5, 4.2, 7], ['Grands Bancs', 'Grand Banks', 45.4, -51.4, 10.5, 3.8, 7], ['Dorsale de|Walvis', 'Walvis|Ridge', -25.8, 6, 10.5, 3.4, 6], ['Fosse de|Porto Rico', 'Puerto Rico|Trench', 20.3, -65.6, 10.5, 4.6, 7.5], ['Plateau|des Kerguelen', 'Kerguelen|Plateau', -54.5, 76, 10.5, 3.6, 6], ['Fosse des Kermadec', 'Kermadec Trench', -32, -177, 10, 3.4, 6, 72], ['Plaine abyssale|du golfe de Gascogne', 'Biscay|Abyssal Plain', 44.95, -7.7, 10, 5.4, 7.5],
];
const PEAKS: Row[] = [
  ['Mont Blanc', 'Mont Blanc', 45.833, 6.865, 10.5, 4.9, 12], ['Etna', 'Etna', 37.75, 14.99, 10.5, 4.9, 12], ['Teide', 'Teide', 28.27, -16.64, 10.5, 6, 12], ['Toubkal', 'Toubkal', 31.06, -7.91, 10.5, 5, 12], ['Everest', 'Everest', 27.99, 86.93, 10.5, 3.9, 12], ['Aconcagua', 'Aconcagua', -32.65, -70.01, 10.5, 3.9, 12], ['Kilimandjaro', 'Kilimanjaro', -3.07, 37.35, 10.5, 3.6, 12], ['Denali', 'Denali', 63.07, -151, 10.5, 4, 12], ['Mont Fuji', 'Mount Fuji', 35.36, 138.73, 10.5, 4.6, 12], ['Mulhacén', 'Mulhacén', 37.05, -3.31, 10.5, 5.2, 12], ['Olympe', 'Olympus', 40.08, 22.36, 10.5, 5, 12], ['Aneto', 'Aneto', 42.63, .66, 10.5, 5.6, 12], ['Mont Cameroun', 'Mount Cameroon', 4.2, 9.17, 10.5, 4.4, 12], ['Montagne Pelée', 'Mount Pelée', 14.81, -61.17, 10.5, 7.2, 12], ['Pico', 'Pico', 38.47, -28.4, 10.5, 6.4, 12], ['Pico do Fogo', 'Pico do Fogo', 14.95, -24.35, 10.5, 6.4, 12],
];
const named = (kind: Kind, rows: Row[], peak?: boolean): Name[] => rows.map(([fr, en, lat, lon, size, from, to, turn = 0]) => ({ text: LANG === 'fr' ? fr : en, lat, lon, kind, size, from, to, turn, peak }));
export const NAMES: Name[] = [...named('o', OCEANS), ...named('m', SEAS), ...named('r', LANDS), ...named('r', PEAKS, true), ...named('i', ISLES), ...named('f', FLOORS)];

/** Courants de surface, tracé simplifié : [longitude, latitude] d'amont en aval. */
export type Current = { text: string; warm: boolean; path: [number, number][]; from: number; to: number };
const flow = (fr: string, en: string, warm: 0 | 1, path: [number, number][], from = 2.2, to = 5.6): Current => ({ text: LANG === 'fr' ? fr : en, warm: !!warm, path, from, to });
export const CURRENTS: Current[] = [
  flow('Gulf Stream', 'Gulf Stream', 1, [[-80, 25.5], [-79, 31], [-74, 36], [-66, 39.5], [-56, 41.5], [-47, 43]]),
  flow('Dérive nord-atlantique', 'North Atlantic Drift', 1, [[-44, 44], [-35, 47], [-25, 51.5], [-15, 57], [-6, 62], [3, 66]]),
  flow('Courant des Canaries', 'Canary Current', 0, [[-13, 43], [-14.5, 37], [-18, 31], [-21, 25], [-25, 19]]),
  flow('Courant nord-équatorial', 'North Equatorial Current', 1, [[-22, 12.5], [-32, 12], [-43, 13], [-54, 16]]),
  flow('Courant sud-équatorial', 'South Equatorial Current', 1, [[4, -6], [-8, -5], [-20, -5], [-32, -7]]),
  flow('Courant du Brésil', 'Brazil Current', 1, [[-33, -13], [-35.5, -19], [-40, -26.5], [-48, -34]]),
  flow('Courant de Benguela', 'Benguela Current', 0, [[14, -32.5], [10, -25.5], [7, -18], [2, -11.5]]),
  flow('Courant du Labrador', 'Labrador Current', 0, [[-60, 63], [-57, 58], [-50.5, 53], [-47.5, 47]]),
  flow('Courant de Humboldt', 'Humboldt Current', 0, [[-78, -40], [-76, -30], [-76, -20], [-82, -10], [-91, -5]]),
  flow('Courant de Californie', 'California Current', 0, [[-128, 45], [-126, 38], [-120, 30], [-114, 23]]),
  flow('Courant des Aiguilles', 'Agulhas Current', 1, [[41, -22], [38, -28], [31, -34.5], [22, -38]]),
  flow('Courant nord-équatorial', 'North Equatorial Current', 1, [[-112, 12], [-124, 12], [-136, 13], [-150, 13]]),
  flow('Courant sud-équatorial', 'South Equatorial Current', 1, [[-100, -5], [-115, -6], [-130, -6], [-145, -8]]),
  flow('Courant sud-équatorial', 'South Equatorial Current', 1, [[96, -13], [82, -14], [66, -14]]),
  flow('Courant de mousson', 'Monsoon Current', 1, [[54, 6], [63, 8], [72, 6], [80, 3]]),
  flow('Kuroshio', 'Kuroshio', 1, [[123, 23], [128, 29], [136, 32.5], [146, 36], [158, 38]]),
  flow('Dérive nord-pacifique', 'North Pacific Drift', 1, [[166, 40], [178, 42], [192, 43.5], [208, 45]]),
  flow('Oyashio', 'Oyashio', 0, [[163, 53], [156, 48], [149, 43], [145, 40]]),
  flow('Courant est-australien', 'East Australian Current', 1, [[155, -20], [156, -27], [153.5, -34], [151.5, -41]]),
  flow('Courant ouest-australien', 'West Australian Current', 0, [[110, -35], [107, -29], [103, -23], [96, -18]]),
  flow('Courant circumpolaire antarctique', 'Antarctic Circumpolar Current', 0, [[-46, -52], [-28, -50.5], [-10, -49.5], [10, -49], [30, -48.5]]),
  flow('Courant circumpolaire antarctique', 'Antarctic Circumpolar Current', 0, [[95, -52], [115, -53], [135, -54.5], [155, -56]]),
  flow('Courant circumpolaire antarctique', 'Antarctic Circumpolar Current', 0, [[-150, -56], [-130, -55], [-110, -55.5], [-90, -56]]),
  flow('Courant d\'Irminger', 'Irminger Current', 1, [[-24, 59], [-31, 61.5], [-37, 63.5]], 3.1),
];

/** Grandes lignes : leur latitude, et les longitudes où leur nom peut s'écrire, la première libre servant. */
export const PARALLELS: { text: string; lat: number; at: number[] }[] = ([
  ['Équateur', 'Equator', 0, [-26, -140, 75, 166, -9, -70, 20]], ['Tropique du Cancer', 'Tropic of Cancer', 23.436, [-43, -140, 63, 150, -10, -30, 30]], ['Tropique du Capricorne', 'Tropic of Capricorn', -23.436, [-19, -98, 75, -150, 165, 2, 130]],
  ['Cercle polaire arctique', 'Arctic Circle', 66.564, [-4, -100, 90, 160, -28]], ['Cercle polaire antarctique', 'Antarctic Circle', -66.564, [0, 90, -120]],
] as [string, string, number, number[]][]).map(([fr, en, lat, at]) => ({ text: LANG === 'fr' ? fr : en, lat, at }));
export const GREENWICH = { text: LANG === 'fr' ? 'Méridien de Greenwich' : 'Greenwich Meridian', at: [17, 48.4, 29.6, -20, -42, 40] };

/** Écart entre deux traits du quadrillage, en degrés : jamais plus serré que `room` pixels. */
export const gridStep = (world: number, room = 58): number => [30, 10, 5, 2, 1, .5, .2, .1, .05, .02, .01].reduce((kept, d) => ((d / 360) * world >= room ? d : kept), 30);

export type Rect = { x: number; y: number; w: number; h: number };
/** Cadre droit autour d'un texte de `w` sur `h`, centré en x, y et tourné de `turn` degrés. */
export function around(x: number, y: number, w: number, h: number, turn = 0): Rect {
  const a = (turn * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), W = w * c + h * s, H = w * s + h * c;
  return { x: x - W / 2, y: y - H / 2, w: W, h: H };
}
/** Garde la place d'un nom si elle est libre. Un nom penché compte pour plusieurs petits cadres le long de sa ligne. */
export class Room {
  private taken: Rect[] = [];
  take(boxes: Rect[]): boolean {
    if (boxes.some((b) => this.taken.some((t) => b.x < t.x + t.w && t.x < b.x + b.w && b.y < t.y + t.h && t.y < b.y + b.h))) return false;
    this.taken.push(...boxes);
    return true;
  }
}
/** Cadres d'une ligne de texte tournée : un par tranche aussi large que haute. */
export function along(x: number, y: number, w: number, h: number, turn: number): Rect[] {
  if (!turn) return [around(x, y, w, h)];
  const n = Math.max(1, Math.ceil(w / h)), a = (turn * Math.PI) / 180;
  return Array.from({ length: n }, (_, i) => { const d = ((i + .5) / n - .5) * w; return around(x + Math.cos(a) * d, y + Math.sin(a) * d, w / n, h, turn); });
}

/** Côtes de près : anneaux séparés par « ; », premier point puis écarts, en millièmes de degré. */
export function parseFine(src: string): Ring[] {
  return src.split(';').filter(Boolean).map((r) => {
    let x = 0, y = 0, minLon = 999, maxLon = -999, minLat = 99, maxLat = -99;
    const pts = r.split(' ').map((p): [number, number] => {
      const cut = p.indexOf(',');
      x += Number(p.slice(0, cut)); y += Number(p.slice(cut + 1));
      const lon = x / 1000, lat = y / 1000;
      minLon = Math.min(minLon, lon); maxLon = Math.max(maxLon, lon); minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
      return [lon, lat];
    });
    return { pts, minLon, maxLon, minLat, maxLat };
  });
}

/** Morceau du relief : 0 la mer, 1 la terre ; colonne, ligne et octets de l'image. */
export type Tile = { layer: number; x: number; y: number; bytes: Uint8Array };
/** Lit un fichier de relief : la longueur de l'index sur quatre octets, l'index en JSON, puis les images à la suite. */
export function readRelief(data: ArrayBuffer): Tile[] {
  const size = new DataView(data).getUint32(0, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as [number, number, number, number][];
  let at = 4 + size;
  return index.map(([layer, x, y, length]) => { const bytes = new Uint8Array(data, at, length); at += length; return { layer, x, y, bytes }; });
}
