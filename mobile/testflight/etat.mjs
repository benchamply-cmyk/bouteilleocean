// Dit quelles versions TestFlight reçoit chaque groupe. Lecture seule : aucun envoi, aucun changement. N'affiche ni lien public, ni nom, ni adresse.
import { api } from '../store/apple.mjs';

const lire = (path) => api('GET', path);
const app = (await lire('apps?filter[bundleId]=com.bouteilleocean.app')).data[0];
const builds = (await lire(`builds?filter[app]=${app.id}&sort=-uploadedDate&limit=20`)).data;
console.log('Versions chez Apple');
for (const b of builds) {
  const d = (await lire(`builds/${b.id}/buildBetaDetail`)).data?.attributes ?? {};
  const revue = (await lire(`builds/${b.id}/betaAppReviewSubmission`).catch(() => ({}))).data?.attributes?.betaReviewState ?? 'aucune';
  const a = b.attributes;
  console.log(`  ${a.version} : ${a.processingState}, périmée ${a.expired}, chiffrement déclaré ${a.usesNonExemptEncryption !== null} | interne ${d.internalBuildState} | externe ${d.externalBuildState} | contrôle Apple ${revue} | prévenir seul ${d.autoNotifyEnabled}`);
}
const groupes = (await lire(`apps/${app.id}/betaGroups?limit=50`)).data;
for (const [i, g] of groupes.entries()) {
  const a = g.attributes;
  const versions = (await lire(`betaGroups/${g.id}/builds?limit=50`)).data.map((b) => b.attributes.version);
  const testeurs = (await lire(`betaGroups/${g.id}/betaTesters?limit=200`)).data.length;
  console.log(`Groupe ${i + 1} : ${a.isInternalGroup ? 'interne' : 'externe'}, toutes les versions ${a.hasAccessToAllBuilds}, lien public ${!!a.publicLinkEnabled}, limite ${a.publicLinkLimitEnabled ? a.publicLinkLimit : 'aucune'}, testeurs ${testeurs}, versions [${versions.join(', ')}]`);
}
const r = (await lire(`apps/${app.id}/betaAppReviewDetail`)).data?.attributes ?? {};
console.log('Fiche de contrôle remplie :', ['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail', 'demoAccountRequired', 'demoAccountName', 'demoAccountPassword', 'notes'].map((k) => `${k} ${!!r[k]}`).join(', '));
for (const l of (await lire(`apps/${app.id}/betaAppLocalizations`)).data) console.log(`Présentation ${l.attributes.locale} : description ${!!l.attributes.description}, e-mail de retour ${!!l.attributes.feedbackEmail}`);
