/** Textes légaux et motifs de signalement : une seule source pour le site et l'app. */
import { tr } from './langue.ts';

/** Partie d'un texte. Une ligne précédée de « site: » ou « app: » ne concerne que l'un des deux. */
export type Part = { title: string; items: string[] };
export type Doc = { title: string; path: string; parts: Part[] };

/** Version des conditions. La changer redemande l'accord de chacun ; la même valeur est dans server/lib/Api.php (TERMS). */
export const TERMS = '2026-12-24';
/** Âge minimum, repris dans les conditions et à l'inscription. */
export const AGE = 15;

/** Motifs proposés, dans l'ordre d'affichage. `grave` : une seule personne sur place suffit à retirer la bouteille, le temps d'une vérification. */
export const MOTIFS = [
  { id: 'illegal', label: tr('Contenu illégal, haineux, violent ou sexuel'), grave: true },
  { id: 'personne', label: tr('Vie privée ou harcèlement d\'une personne'), grave: true },
  { id: 'danger', label: tr('Lieu dangereux, interdit ou privé'), grave: true },
  { id: 'pub', label: tr('Publicité ou arnaque'), grave: false },
  { id: 'autre', label: tr('Autre raison'), grave: false },
] as const;
export type Motif = (typeof MOTIFS)[number]['id'];
export const motifLabel = (id: string): string => MOTIFS.find((m) => m.id === id)?.label ?? tr('Autre raison');

const CONFIDENTIALITE: Doc = { title: tr('Confidentialité'), path: '/confidentialite', parts: [
  { title: tr('Qui est responsable'), items: [
    tr('L\'éditeur de Bottle Earth, un particulier, décide de l\'usage des données. Tu peux lui écrire à l\'adresse en bas de cette page.'),
  ] },
  { title: tr('Ce que le service garde'), items: [
    tr('Ton adresse e-mail ou ton numéro de téléphone, pour te connecter, et ta signature.'),
    tr('Une empreinte de ton mot de passe, si tu en choisis un. Le mot de passe lui-même n\'est jamais gardé.'),
    tr('Les appareils connectés à ton compte : type d\'appareil et dates. Sur le site, un cookie réservé à la connexion la garde. Il ne sert à aucun suivi.'),
    tr('Tes bouteilles : texte, photos, voix, vidéos, aperçu, position, nom et ville du lieu, dates, et nombre de personnes qui les ont trouvées.'),
    tr('Tes découvertes : lieu, date, et le mot que tu laisses dans une bouteille trouvée. Sans compte, ton carnet de bord reste sur ton appareil.'),
    tr('La trace de ton bateau, si tu l\'enregistres dans l\'app ou l\'envoies depuis une autre app reliée à ton compte : positions et heures. L\'app ne note un point qu\'à son ouverture, jamais en arrière-plan.'),
    tr('Les signalements, avec leur motif, et les personnes que tu bloques.'),
    tr('Une empreinte de ton adresse IP pendant 24 heures environ, pour limiter les abus.'),
    tr('L\'adresse à laquelle tu fais envoyer la copie d\'une bouteille sert à cet envoi seulement. Le serveur n\'en garde qu\'une empreinte pendant 24 heures environ, pour limiter les abus. Ton appareil retient la dernière, pour te la proposer.'),
    tr('Des totaux, comme le nombre de bouteilles jetées dans la semaine. Ils ne désignent personne.'),
    tr('Il n\'y a ni publicité ni outil de suivi. Aucune donnée n\'est vendue.'),
  ] },
  { title: tr('Pourquoi, et sur quelle base'), items: [
    tr('Compte, bouteilles et découvertes : pour rendre le service que tu demandes (exécution du contrat).'),
    tr('Limites d\'usage, signalements et modération : pour protéger les personnes et le service (intérêt légitime, et obligations légales sur les contenus illicites).'),
    tr('Position de l\'appareil, vues de Google sur le site, alertes et e-mails de nouvelles : seulement avec ton accord, que tu peux retirer à tout moment.'),
  ] },
  { title: tr('Combien de temps'), items: [
    tr('Une bouteille reste jusqu\'à ce que tu la supprimes. Si tu lui as donné une date de fin, elle quitte la carte ce jour-là et elle est effacée un an après.'),
    tr('Une connexion inutilisée pendant 6 mois est effacée. Tu peux aussi déconnecter chaque appareil dans « Mon compte ».'),
    tr('Un compte inutilisé pendant 3 ans est effacé, avec ses bouteilles. Un e-mail prévient un mois avant, si ton compte a une adresse.'),
    tr('Un signalement traité et la trace de la décision sont effacés au plus tard un an après.'),
    tr('Les sauvegardes de l\'hébergeur gardent une copie pendant un mois au plus après un effacement.'),
  ] },
  { title: tr('Ce que les autres voient'), items: [
    tr('Une bouteille publique montre à tous l\'aperçu et les éléments que tu as choisis, sa position avec la précision choisie, et sa date.'),
    tr('Le nom et la ville du lieu sont publics si la position est exacte, sauf si tu les caches. Avec une zone de 1 km, seule la ville l\'est. Avec une zone de 10 km, rien ne l\'est avant l\'ouverture. La photo du lieu reste cachée jusque-là, sauf si tu choisis de la montrer avec un point exact.'),
    tr('Sa partie cachée est donnée aux personnes dont l\'appareil indique qu\'elles sont sur place, ou à tous si tu choisis « De partout ». Un appareil peut mentir sur sa position : n\'y mets rien de confidentiel.'),
    tr('L\'auteur d\'une bouteille privée sait quel jour son lien a été ouvert pour la première fois, puis quel jour elle a été ouverte.'),
    tr('Une bouteille publique a une page que les moteurs de recherche comme Google peuvent montrer, avec ce que la carte montre à tous, sauf ta signature. Après une suppression, un moteur peut la citer encore quelque temps.'),
    tr('Tu peux refuser cette présence dans les moteurs de recherche et dans Google Earth, bouteille par bouteille, avec « Visible aussi sur Google ».'),
    tr('La carte publique peut être téléchargée. Une copie déjà téléchargée ne disparaît pas quand tu supprimes ta bouteille.'),
    tr('Une bouteille privée se lit avec son lien. Toute personne qui a ce lien peut la lire.'),
    tr('Le contact de la personne à qui tu l\'envoies reste sur ton appareil. Un compte Instagram n\'est gardé avec la bouteille que si tu l\'écris dedans.'),
    tr('Si tu coches « Elle peut voyager », qui trouve ta bouteille peut en jeter une autre ailleurs, où ton message et ses fichiers se lisent aussi. Si tu décoches ou supprimes la tienne, ils n\'y sont plus donnés.'),
    tr('La trace de ton bateau n\'est vue que de toi. Si tu crées un lien, toute personne qui l\'a peut la voir avec ta signature, jusqu\'à ce que tu arrêtes le partage.'),
    tr('Le mot, le prénom et la photo laissés dans une bouteille trouvée ou reçue sont lus par la personne qui l\'a écrite. Elle peut les retirer.'),
    tr('Une personne chargée de la modération peut lire et supprimer toute bouteille publique, même sans signalement. Elle ne lit une bouteille privée ou un mot que s\'ils sont signalés.'),
    tr('Ton adresse e-mail et ton numéro ne sont jamais montrés. Une personne bloquée n\'est pas prévenue.'),
  ] },
  { title: tr('Ta position'), items: [
    tr('Ton appareil la demande seulement quand tu touches un bouton qui en a besoin.'),
    tr('Pour ouvrir une bouteille ou recevoir un indice, elle est envoyée au service, comparée, puis oubliée.'),
    tr('app: Sans réseau, elle attend sur ton téléphone avec l\'heure de ton passage, et en est effacée une fois la bouteille ouverte.'),
    tr('app: Les alertes de proximité sont facultatives. Le téléphone compare lui-même ta position à la carte, même app fermée. Elle n\'est envoyée à personne.'),
    tr('Avec « Guidez-moi », le chemin que tu fais vers une bouteille privée reste sur ton appareil. Son auteur ne le voit que si tu choisis de le lui montrer après l\'ouverture, sans ton point de départ s\'il est loin. Tu peux le lui retirer.'),
  ] },
  { title: tr('Photos, voix et vidéos'), items: [
    tr('Le lieu et la date de prise de vue des photos sont effacés, comme le lieu des vidéos. Ce qu\'on voit ou entend peut quand même révéler un endroit.'),
    tr('Sauf les fichiers que leur auteur choisit de montrer, seules les personnes qui ouvrent la bouteille y ont accès. Rien ne les empêche d\'en garder une copie.'),
    tr('app: En attendant le réseau, les fichiers restent sur ton téléphone. Ils en sont effacés après l\'envoi.'),
    tr('app: Les bouteilles que tu as ouvertes restent aussi sur ton téléphone, avec leurs photos et messages vocaux, pour être relues sans réseau.'),
  ] },
  { title: tr('Qui d\'autre reçoit des données'), items: [
    tr('OVH, en France, héberge le serveur, la base et les e-mails.'),
    tr('app: Sur iPhone, si tu demandes à être prévenu, Apple transmet la notification : elle porte le numéro ou le titre public de la bouteille, jamais son message.'),
    tr('Netlify, aux États-Unis, publie le site et relaie les échanges de l\'app avec le serveur. OVH et Netlify tiennent leurs propres journaux techniques.'),
    tr('OpenFreeMap fournit la carte des environs d\'une bouteille privée. Notre serveur la lui demande pour l\'endroit montré, sans dire qui la demande.'),
    tr('site: Google, si tu choisis ses vues de la carte, 3D comprise. Il reçoit alors ton adresse IP et ce que tu regardes sur la carte.'),
    tr('Quand tu cherches une adresse, notre serveur transmet les mots tapés à Photon, un service de komoot, en Allemagne, sans ton nom, ton compte ni ton adresse IP. Si tu colles un lien court de Google Maps, il demande à Google où ce lien mène. Nous ne gardons pas ces recherches.'),
    tr('app: Quand tu demandes un itinéraire, notre serveur transmet ta position à Google, qui calcule le chemin, sans ton nom ni ton compte. Nous ne la gardons pas.'),
    tr('app: La carte vient de Google Maps, ou d\'Apple Plans si l\'app est compilée sans Google. Le fournisseur reçoit ton adresse IP et la zone regardée.'),
  ] },
  { title: tr('Tes droits'), items: [
    tr('Tu peux supprimer une bouteille ou tout ton compte dans ton carnet, sous « Jetées », sur le site, ou dans les réglages de l\'app. L\'effacement est immédiat, sauf pour une bouteille signalée : elle reste retirée jusqu\'à la décision, ou jusqu\'à la suppression du compte.'),
    tr('Tu peux télécharger une copie de tes données au même endroit. Tu peux aussi demander leur correction, leur effacement ou la limitation de leur usage, ou t\'y opposer. Écris à l\'adresse ci-dessous : la réponse arrive en un mois au plus.'),
    tr('Si la réponse ne te convient pas, tu peux saisir la CNIL, sur cnil.fr.'),
  ] },
] };

const CONDITIONS: Doc = { title: tr('Conditions d\'utilisation'), path: '/conditions', parts: [
  { title: tr('Le service'), items: [
    tr('Bottle Earth permet de cacher un message à un endroit et d\'aller chercher ceux des autres. Il est gratuit et sans publicité.'),
    tr`Il est réservé aux personnes de ${AGE} ans et plus.`,
    tr('Il peut changer, s\'interrompre ou s\'arrêter. En cas d\'arrêt prévu, tu es prévenu par e-mail pour garder une copie de tes bouteilles.'),
  ] },
  { title: tr('Ce que tu publies'), items: [
    tr('Tes messages restent à toi. Tu nous autorises seulement à les garder et à les montrer selon tes réglages, le temps qu\'ils sont en ligne.'),
    tr('Tu es responsable de ce que tu écris, et du lieu que tu choisis.'),
    tr('Sont interdits : les contenus illégaux, haineux, violents ou sexuels ; le harcèlement ; les informations privées sur quelqu\'un sans son accord ; la publicité et les arnaques.'),
    tr('Ne cache rien dans un lieu dangereux, interdit au public ou privé, comme une voie ferrée, un chantier, une école ou le terrain de quelqu\'un.'),
  ] },
  { title: tr('Aller chercher une bouteille'), items: [
    tr('Tu y vas sous ta responsabilité. Respecte la loi, les lieux et les personnes, et renonce si l\'endroit te paraît dangereux.'),
    tr('La carte n\'est pas une aide à la navigation. En mer, vérifie la météo et ton équipement avant de partir.'),
  ] },
  { title: tr('Modération'), items: [
    tr('Un filtre automatique refuse les liens et certains mots dans ce qui est public. Une photo, une voix ou une vidéo publique peut être vérifiée par une personne avant de paraître.'),
    tr('Chacun peut signaler une bouteille. Pour un motif grave donné par une personne qui l\'a ouverte, ou après plusieurs signalements, elle est retirée le temps d\'une vérification. Une personne prend la décision.'),
    tr('Un contenu qui ne respecte pas ces conditions peut être supprimé. En cas d\'abus grave ou répété, le compte peut être bloqué.'),
    tr('La personne concernée reçoit par e-mail la mesure prise et son motif.'),
  ] },
  { title: tr('Contester une décision'), items: [
    tr('Réponds à l\'e-mail reçu, ou écris à l\'adresse ci-dessous, en expliquant pourquoi. Une personne relit ta demande. Tu peux aussi saisir la justice.'),
  ] },
  { title: tr('Ces conditions'), items: [
    tr('Si elles changent de façon importante, ton accord est demandé de nouveau. Tu peux partir à tout moment en supprimant ton compte.'),
    tr('Le droit français s\'applique, sans te priver des protections de ton pays de résidence.'),
  ] },
] };

const MENTIONS: Doc = { title: tr('Mentions légales'), path: '/mentions-legales', parts: [
  { title: tr('Éditeur'), items: [
    tr('Bottle Earth est édité à titre non professionnel par un particulier. Comme le permet l\'article 1-1 de la loi du 21 juin 2004 pour la confiance dans l\'économie numérique, il reste anonyme : ses hébergeurs connaissent son identité.'),
  ] },
  { title: tr('Hébergeurs'), items: [
    tr('Serveur, base de données et e-mails : OVH SAS, 2 rue Kellermann, 59100 Roubaix, France. ovhcloud.com'),
    tr('Pages du site : Netlify, Inc., PMB 87587, San Francisco, CA 94120-7775, États-Unis. netlify.com'),
  ] },
  { title: tr('Contact'), items: [
    tr('L\'adresse ci-dessous sert à toutes les demandes, en français ou en anglais : utilisateurs, titulaires de droits et autorités.'),
    tr('Pour un contenu illicite, le plus rapide est le lien « Signaler ce message », sous chaque bouteille ouverte. Sinon, écris-nous avec l\'adresse de la page et le motif.'),
  ] },
  { title: tr('Crédits'), items: [
    tr('Côtes et pays : Natural Earth, domaine public. Relief et fonds marins : tuiles Terrain Tiles de Mapzen, données NOAA et USGS. Recherche d\'adresse : données © les contributeurs d\'OpenStreetMap, licence ODbL. Photos : Ryan McGilchrist, Quino Al et Atlantios, sous licence CC0. Image de la Terre sur la page Voyage : Solar System Scope, d\'après la NASA, licence CC BY 4.0. Polices Archivo, Newsreader, Shantell Sans et IM Fell, sous licence OFL.'),
  ] },
] };

export const DOCS = { confidentialite: CONFIDENTIALITE, conditions: CONDITIONS, mentions: MENTIONS } as const;
export type DocId = keyof typeof DOCS;

/** Rappel montré sur une bouteille qui semble en mer. */
export const SEA_ADVICE = tr('Cette bouteille semble en mer. Vérifie la météo et ton équipement, préviens quelqu\'un, et renonce au moindre doute. Cette carte n\'est pas une aide à la navigation.');
/** Rappel montré avant de jeter une bouteille publique. */
export const PLACE_ADVICE = tr('Choisis un lieu public et sans danger, jamais ton domicile. Pas d\'école, de voie ferrée, de chantier, de zone militaire ni de terrain privé.');

/** Parties d'un texte pour le site ou pour l'app. */
export const partsFor = (doc: Doc, where: 'site' | 'app'): Part[] => doc.parts.map((p) => ({ title: p.title,
  items: p.items.filter((t) => !/^(site|app): /.test(t) || t.startsWith(`${where}: `)).map((t) => t.replace(/^(site|app): /, '')) }));
