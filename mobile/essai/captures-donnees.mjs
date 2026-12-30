// Prépare les captures de la fiche App Store : des bouteilles inventées, et un compte qui en a déjà trouvé. Usage : node captures-donnees.mjs <journal du serveur>
import { readFileSync } from 'node:fs';
import { TERMS } from '../../core/textes.ts';

const API = 'http://localhost:8080/api', log = process.argv[2];
async function compte(email, name) {
  let token = '';
  const call = async (method, path, body) => {
    const r = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    if (!r.ok) throw new Error(`${method} ${path} : ${r.status} ${await r.text()}`);
    return r.json();
  };
  await call('POST', '/auth/code', { email });
  await new Promise((ok) => setTimeout(ok, 500));
  const code = [...readFileSync(log, 'utf8').matchAll(/Ton code de connexion : (\d{6})/g)].at(-1)[1];
  token = (await call('POST', '/auth/verify', { email, code })).token;
  await call('POST', '/me/terms', { terms: TERMS });
  await call('PATCH', '/me', { name });
  return call;
}

// Identifiant, titre, aperçu, message, latitude, longitude, jours écoulés depuis que Sam l'a trouvée.
const BOUTEILLES = [
  ['capture-lisbonne', 'Le tram jaune', 'Assieds-toi à gauche, près de la fenêtre.', 'Je suis monté ici un matin de pluie, sans savoir où il allait.', 38.7117, -9.1303, 62],
  ['capture-reykjavik', 'Sous le vent', 'Le banc rouge, face à la baie.', "Il faisait nuit à trois heures de l'après-midi. J'ai attendu les lumières.", 64.1475, -21.9226, 40],
  ['capture-marrakech', "L'heure du thé", 'La terrasse la plus haute.', 'Demande un verre à la menthe et regarde la place se remplir.', 31.6258, -7.9891, 19],
  ['capture-belle-ile', 'La crique aux galets', 'Descends par le sentier, pas par la route.', "J'ai lancé mon premier caillou ici avec mon grand-père. Trois ricochets.\n\nPrends-en un, fais un vœu, et laisse ta place au suivant.", 47.3102, -3.2316, 4],
  ['capture-phare', 'Le phare endormi', 'Compte les marches avant de monter.', 'Cent quatre-vingt-douze. Tu as trouvé pareil ?', 48.4236, -4.7, 0,
    [[20_000, "Le vent d'ouest y arrive en premier."], [5_000, 'Cherche la lanterne rouge et blanche.'], [500, "Derrière la chapelle, le muret le plus bas."]]],
  ['capture-new-york', 'Quai numéro 7', 'Au coucher du soleil, tourne-toi vers le pont.', 'Rendez-vous ici dans dix ans.', 40.7033, -73.9943, 0],
  ['capture-rio', 'Avant la foule', 'Viens à six heures.', 'La mer était à nous.', -22.9868, -43.189, 0],
  ['capture-dakar', 'La pirogue bleue', 'Celle qui porte un oiseau.', 'Elle rentre toujours la dernière.', 14.7455, -17.5267, 0],
  ['capture-le-cap', 'Deux océans', 'Le point où les vagues changent de couleur.', 'On ne sait jamais lequel gagne.', -34.3568, 18.4972, 0],
  ['capture-athenes', "L'olivier", 'Il a deux mille ans, dit-on.', 'Pose la main sur le tronc.', 37.9715, 23.7267, 0],
  ['capture-quebec', 'Première neige', 'Le long du fleuve.', 'Le silence, enfin.', 46.8123, -71.2023, 0],
  ['capture-acores', 'La baleine', 'Regarde au large, longtemps.', "Je l'ai vue deux fois.", 38.5333, -28.6256, 0],
];

const ana = await compte('ana@essai.test', 'Ana'), sam = await compte('sam@essai.test', 'Sam');
for (const [id, title, preview, body, lat, lon, , hints = []] of BOUTEILLES) {
  await ana('PUT', `/bottles/${id}`, { title, preview, body, shown: ['title', 'from'], visibility: 'publique', place: 'exacte', reach: 100, lat, lon, hints: hints.map(([m, text]) => ({ m, text })) });
  await ana('POST', `/bottles/${id}/throw`, {});
}
for (const [id, , , , lat, lon, days] of BOUTEILLES) if (days) await sam('POST', `/carte/${id}/open`, { lat, lon, accuracy: 5, at: new Date(Date.now() - days * 86_400_000).toISOString() });
