/** Textes légaux et motifs de signalement : une seule source pour le site et l'app. */

/** Partie d'un texte. Une ligne précédée de « site: » ou « app: » ne concerne que l'un des deux. */
export type Part = { title: string; items: string[] };
export type Doc = { title: string; path: string; parts: Part[] };

/** Version des conditions. La changer redemande l'accord de chacun ; la même valeur est dans server/lib/Api.php (TERMS). */
export const TERMS = '2026-12-24';
/** Âge minimum, repris dans les conditions et à l'inscription. */
export const AGE = 15;

/** Motifs proposés, dans l'ordre d'affichage. `grave` : une seule personne sur place suffit à retirer la bouteille, le temps d'une vérification. */
export const MOTIFS = [
  { id: 'illegal', label: 'Contenu illégal, haineux, violent ou sexuel', grave: true },
  { id: 'personne', label: 'Vie privée ou harcèlement d\'une personne', grave: true },
  { id: 'danger', label: 'Lieu dangereux, interdit ou privé', grave: true },
  { id: 'pub', label: 'Publicité ou arnaque', grave: false },
  { id: 'autre', label: 'Autre raison', grave: false },
] as const;
export type Motif = (typeof MOTIFS)[number]['id'];
export const motifLabel = (id: string): string => MOTIFS.find((m) => m.id === id)?.label ?? 'Autre raison';

const CONFIDENTIALITE: Doc = { title: 'Confidentialité', path: '/confidentialite', parts: [
  { title: 'Qui est responsable', items: [
    'L\'éditeur de Bouteille Ocean, un particulier, décide de l\'usage des données. Tu peux lui écrire à l\'adresse en bas de cette page.',
  ] },
  { title: 'Ce que le service garde', items: [
    'Ton adresse e-mail, pour te connecter, et ta signature.',
    'Tes bouteilles : texte, photos, voix, vidéos, aperçu, position, nom et ville du lieu, dates, et nombre de personnes qui les ont trouvées.',
    'Tes découvertes : lieu, date, et le mot que tu laisses dans une bouteille trouvée. Sans compte, ton carnet de bord reste sur ton appareil.',
    'Les signalements, avec leur motif, et les personnes que tu bloques.',
    'Une empreinte de ton adresse IP pendant 24 heures environ, pour limiter les abus.',
    'Des totaux, comme le nombre de bouteilles jetées dans la semaine. Ils ne désignent personne.',
    'Il n\'y a ni publicité ni outil de suivi. Aucune donnée n\'est vendue.',
  ] },
  { title: 'Pourquoi, et sur quelle base', items: [
    'Compte, bouteilles et découvertes : pour rendre le service que tu demandes (exécution du contrat).',
    'Limites d\'usage, signalements et modération : pour protéger les personnes et le service (intérêt légitime, et obligations légales sur les contenus illicites).',
    'Position de l\'appareil, vues de Google sur le site, alertes et e-mails de nouvelles : seulement avec ton accord, que tu peux retirer à tout moment.',
  ] },
  { title: 'Combien de temps', items: [
    'Une bouteille reste jusqu\'à ce que tu la supprimes. Si tu lui as donné une date de fin, elle quitte la carte ce jour-là et elle est effacée un an après.',
    'Un compte inutilisé pendant 3 ans est effacé, avec ses bouteilles. Un e-mail prévient un mois avant.',
    'Un signalement traité est effacé au plus tard un an après la décision.',
    'Les sauvegardes de l\'hébergeur gardent une copie pendant un mois au plus après un effacement.',
  ] },
  { title: 'Ce que les autres voient', items: [
    'Une bouteille publique montre à tous l\'aperçu et les éléments que tu as choisis, sa position avec la précision choisie, et sa date.',
    'Le nom, la ville et la photo du lieu sont publics si la position est exacte. Avec une zone de 1 km, seule la ville l\'est. Avec une zone de 10 km, rien ne l\'est avant l\'ouverture.',
    'Sa partie cachée est donnée aux personnes dont l\'appareil indique qu\'elles sont sur place. Un appareil peut mentir sur sa position : n\'y mets rien de confidentiel.',
    'Une bouteille publique a une page que les moteurs de recherche comme Google peuvent montrer, avec ce que la carte montre à tous, sauf ta signature. Après une suppression, un moteur peut la citer encore quelque temps.',
    'La carte publique peut être téléchargée. Une copie déjà téléchargée ne disparaît pas quand tu supprimes ta bouteille.',
    'Une bouteille privée se lit avec son lien. Toute personne qui a ce lien peut la lire.',
    'Le mot, le prénom et la photo laissés dans une bouteille trouvée sont lus par la personne qui l\'a écrite. Elle peut les retirer.',
    'Une personne chargée de la modération peut lire une bouteille ou un mot signalé, et une bouteille publique qui contient un fichier.',
    'Ton adresse e-mail n\'est jamais montrée. Une personne bloquée n\'est pas prévenue.',
  ] },
  { title: 'Ta position', items: [
    'Ton appareil la demande seulement quand tu touches un bouton qui en a besoin.',
    'Pour ouvrir une bouteille ou recevoir un indice, elle est envoyée au service, comparée, puis oubliée.',
    'app: Sans réseau, elle attend sur ton téléphone avec l\'heure de ton passage, et en est effacée une fois la bouteille ouverte.',
    'app: Les alertes de proximité sont facultatives. Le téléphone compare lui-même ta position à la carte, même app fermée. Elle n\'est envoyée à personne.',
  ] },
  { title: 'Photos, voix et vidéos', items: [
    'Le lieu et la date de prise de vue des photos sont effacés, comme le lieu des vidéos. Ce qu\'on voit ou entend peut quand même révéler un endroit.',
    'Sauf la photo du lieu, seules les personnes qui ouvrent la bouteille y ont accès. Rien ne les empêche d\'en garder une copie.',
    'app: En attendant le réseau, les fichiers restent sur ton téléphone. Ils en sont effacés après l\'envoi.',
    'app: Les bouteilles que tu as ouvertes restent aussi sur ton téléphone, avec leurs photos et messages vocaux, pour être relues sans réseau.',
  ] },
  { title: 'Qui d\'autre reçoit des données', items: [
    'OVH, en France, héberge le serveur, la base et les e-mails.',
    'Netlify, aux États-Unis, publie le site et relaie les échanges de l\'app avec le serveur. OVH et Netlify tiennent leurs propres journaux techniques.',
    'site: Google, si tu choisis ses vues de la carte, 3D comprise. Il reçoit alors ton adresse IP et ce que tu regardes sur la carte.',
    'app: La carte vient de Google Maps, ou d\'Apple Plans si l\'app est compilée sans Google. Le fournisseur reçoit ton adresse IP et la zone regardée.',
  ] },
  { title: 'Tes droits', items: [
    'Tu peux supprimer une bouteille ou tout ton compte dans « Mes bouteilles » sur le site, ou dans les réglages de l\'app. L\'effacement est immédiat, sauf pour une bouteille signalée : elle reste retirée jusqu\'à la décision, ou jusqu\'à la suppression du compte.',
    'Tu peux télécharger une copie de tes données au même endroit. Tu peux aussi demander leur correction, leur effacement ou la limitation de leur usage, ou t\'y opposer. Écris à l\'adresse ci-dessous : la réponse arrive en un mois au plus.',
    'Si la réponse ne te convient pas, tu peux saisir la CNIL, sur cnil.fr.',
  ] },
] };

const CONDITIONS: Doc = { title: 'Conditions d\'utilisation', path: '/conditions', parts: [
  { title: 'Le service', items: [
    'Bouteille Ocean permet de cacher un message à un endroit et d\'aller chercher ceux des autres. Il est gratuit et sans publicité.',
    `Il est réservé aux personnes de ${AGE} ans et plus.`,
    'Il peut changer, s\'interrompre ou s\'arrêter. En cas d\'arrêt prévu, tu es prévenu par e-mail pour garder une copie de tes bouteilles.',
  ] },
  { title: 'Ce que tu publies', items: [
    'Tes messages restent à toi. Tu nous autorises seulement à les garder et à les montrer selon tes réglages, le temps qu\'ils sont en ligne.',
    'Tu es responsable de ce que tu écris, et du lieu que tu choisis.',
    'Sont interdits : les contenus illégaux, haineux, violents ou sexuels ; le harcèlement ; les informations privées sur quelqu\'un sans son accord ; la publicité et les arnaques.',
    'Ne cache rien dans un lieu dangereux, interdit au public ou privé, comme une voie ferrée, un chantier, une école ou le terrain de quelqu\'un.',
  ] },
  { title: 'Aller chercher une bouteille', items: [
    'Tu y vas sous ta responsabilité. Respecte la loi, les lieux et les personnes, et renonce si l\'endroit te paraît dangereux.',
    'La carte n\'est pas une aide à la navigation. En mer, vérifie la météo et ton équipement avant de partir.',
  ] },
  { title: 'Modération', items: [
    'Un filtre automatique refuse les liens et certains mots dans ce qui est public. Une photo, une voix ou une vidéo publique peut être vérifiée par une personne avant de paraître.',
    'Chacun peut signaler une bouteille. Pour un motif grave donné par une personne qui l\'a ouverte, ou après plusieurs signalements, elle est retirée le temps d\'une vérification. Une personne prend la décision.',
    'Un contenu qui ne respecte pas ces conditions peut être supprimé. En cas d\'abus grave ou répété, le compte peut être bloqué.',
    'La personne concernée reçoit par e-mail la mesure prise et son motif.',
  ] },
  { title: 'Contester une décision', items: [
    'Réponds à l\'e-mail reçu, ou écris à l\'adresse ci-dessous, en expliquant pourquoi. Une personne relit ta demande. Tu peux aussi saisir la justice.',
  ] },
  { title: 'Ces conditions', items: [
    'Si elles changent de façon importante, ton accord est demandé de nouveau. Tu peux partir à tout moment en supprimant ton compte.',
    'Le droit français s\'applique, sans te priver des protections de ton pays de résidence.',
  ] },
] };

const MENTIONS: Doc = { title: 'Mentions légales', path: '/mentions-legales', parts: [
  { title: 'Éditeur', items: [
    'Bouteille Ocean est édité à titre non professionnel par un particulier. Comme le permet l\'article 1-1 de la loi du 21 juin 2004 pour la confiance dans l\'économie numérique, il reste anonyme : ses hébergeurs connaissent son identité.',
  ] },
  { title: 'Hébergeurs', items: [
    'Serveur, base de données et e-mails : OVH SAS, 2 rue Kellermann, 59100 Roubaix, France. ovhcloud.com',
    'Pages du site : Netlify, Inc., PMB 87587, San Francisco, CA 94120-7775, États-Unis. netlify.com',
  ] },
  { title: 'Contact', items: [
    'L\'adresse ci-dessous sert à toutes les demandes, en français ou en anglais : utilisateurs, titulaires de droits et autorités.',
    'Pour un contenu illicite, le plus rapide est le lien « Signaler ce message », sous chaque bouteille ouverte. Sinon, écris-nous avec l\'adresse de la page et le motif.',
  ] },
  { title: 'Crédits', items: [
    'Côtes et pays : Natural Earth, domaine public. Photos : Ryan McGilchrist, Quino Al et Atlantios, sous licence CC0. Police Archivo, sous licence OFL.',
  ] },
] };

export const DOCS = { confidentialite: CONFIDENTIALITE, conditions: CONDITIONS, mentions: MENTIONS } as const;
export type DocId = keyof typeof DOCS;

/** Rappel montré sur une bouteille qui semble en mer. */
export const SEA_ADVICE = 'Cette bouteille semble en mer. Vérifie la météo et ton équipement, préviens quelqu\'un, et renonce au moindre doute. Cette carte n\'est pas une aide à la navigation.';
/** Rappel montré avant de jeter une bouteille publique. */
export const PLACE_ADVICE = 'Choisis un lieu public et sans danger, jamais ton domicile. Pas d\'école, de voie ferrée, de chantier, de zone militaire ni de terrain privé.';

/** Parties d'un texte pour le site ou pour l'app. */
export const partsFor = (doc: Doc, where: 'site' | 'app'): Part[] => doc.parts.map((p) => ({ title: p.title,
  items: p.items.filter((t) => !/^(site|app): /.test(t) || t.startsWith(`${where}: `)).map((t) => t.replace(/^(site|app): /, '')) }));
