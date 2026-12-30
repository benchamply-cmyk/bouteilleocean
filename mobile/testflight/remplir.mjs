// Écrit « Éléments à tester » sur une version TestFlight : node remplir.mjs <numéro>. Ne touche ni aux groupes ni aux testeurs, et n'affiche jamais le lien d'invitation.
import { readFileSync } from 'node:fs';
import { api, lien, patch } from '../store/apple.mjs';
import { elementsATester, lienInvitation, sansLien } from './elements.ts';

const numero = process.argv[2], attente = Number(process.env.ATTENTE_MS ?? 30_000), essais = 70;
const aTester = readFileSync(new URL('a-tester.txt', import.meta.url), 'utf8');
const textes = async (build) => (await api('GET', `builds/${build.id}/betaBuildLocalizations`)).data;
const mots = (t) => t.split(/\s+/).join(' ').trim();

async function remplir() {
  const app = (await api('GET', 'apps?filter[bundleId]=com.bouteilleocean.app')).data[0];
  const langue = app.attributes.primaryLocale;
  const builds = (await api('GET', `builds?filter[app]=${app.id}&sort=-uploadedDate&limit=20`)).data;
  const build = builds.find((b) => b.attributes.version === numero);
  if (!build) throw new Error(`Version ${numero} pas encore reçue par Apple`);
  const avant = [];
  for (const b of builds) if (b !== build) avant.push((await textes(b)).find((x) => x.attributes.locale === langue)?.attributes.whatsNew);
  const ici = (await textes(build)).find((x) => x.attributes.locale === langue);
  const invitation = lienInvitation([ici?.attributes.whatsNew, ...avant]);
  if (!invitation) throw Object.assign(new Error('Aucun lien d\'invitation dans les versions précédentes : l\'écrire à la main dans TestFlight'), { fin: true });
  const whatsNew = elementsATester(invitation, aTester);
  if (avant.includes(whatsNew)) console.log('::warning::Même liste que pour une version précédente : mobile/testflight/a-tester.txt n\'a pas été mis à jour.');
  if (ici) await patch('betaBuildLocalizations', ici.id, { whatsNew });
  else await api('POST', 'betaBuildLocalizations', { data: { type: 'betaBuildLocalizations', attributes: { locale: langue, whatsNew }, relationships: { build: lien('builds', build.id) } } });
  const relu = (await textes(build)).find((x) => x.attributes.locale === langue)?.attributes.whatsNew ?? '';
  if (mots(relu) !== mots(whatsNew)) throw new Error('Texte relu différent du texte envoyé');
}

for (let i = 1; ; i++) {
  try { await remplir(); console.log(`Version ${numero} : éléments à tester en place`); break; } catch (e) {
    if (e.fin || i === essais) { console.log(`::error::${sansLien(e.message)}`); process.exit(1); }
    console.log(sansLien(e.message));
    await new Promise((r) => setTimeout(r, attente));
  }
}
