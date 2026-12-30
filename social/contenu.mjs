// Tout le contenu Instagram : scènes, légendes et textes alternatifs. Mode d'emploi dans LISEZMOI.md.
// Le dépôt est public : rien d'interne ici, ni date de publication, ni vraie bouteille, ni position.
const FIN = { fond: 'soir', d: 2.6, t: 'Écris ici.\nOn te lira là-bas.', s: 'bouteilleocean.com', b: { x: 0.6, y: 0.66, h: 0.4 }, h: 0.32 };

export const REELS = [
  { code: 'R01', titre: 'Il y a un message caché', objectif: 'Portée', envoi: 'Envoie cette vidéo à la personne la plus curieuse que tu connais.',
    couverture: { fond: 'soir', t: 'Je ne te dirai pas ce qu\'il dit', b: { x: 0.55, y: 0.68, h: 0.4 }, h: 0.45 },
    scenes: [
      { d: 2, fond: 'soir', t: 'Il y a un message caché quelque part' },
      { d: 1.8, fond: 'jaune', t: 'Je ne te dirai pas ce qu\'il dit' },
      { d: 1.8, fond: 'nuit', t: 'Je ne te l\'enverrai pas' },
      { d: 3.4, fond: 'mer', lancer: true },
      { d: 1.8, fond: 'jaune', t: 'Il faut y aller' }, FIN],
    legende: `Il y a un message caché quelque part. Je ne te dirai pas ce qu'il dit.

Bouteille Ocean, c'est la version moderne des messages en bouteille : quelqu'un écrit, choisit un vrai lieu, et le message ne s'ouvre que sur place.

Pas de raccourci. Juste une carte, et tes jambes.

Envoie cette vidéo à la personne la plus curieuse que tu connais.`,
    en: 'There is a message hidden somewhere. I won\'t tell you what it says. You have to go there.', tags: '#bouteilleocean #messageenbouteille #chasseautresor #balade #mer',
    alt: 'Texte animé : il y a un message caché quelque part, il faut y aller. Une bouteille est lancée dans la mer.' },
  { code: 'R02', titre: '131 ans dans le sable', objectif: 'Portée', envoi: 'Tu aurais écrit quoi, toi, pour dans 131 ans ?',
    couverture: { fond: 'plage', t: '131 ans dans le sable', h: 0.4 },
    scenes: [
      { d: 2, fond: 'plage', compte: { de: 0, a: 131, duree: 1.4, unite: 'ans' }, t: 'Le temps qu\'a attendu ce message', h: 0.3 },
      { d: 2.6, fond: 'nuit', k: '12 juin 1886', t: 'Un voilier allemand jette une bouteille', s: 'Au milieu de l\'océan Indien.' },
      { d: 3, carte: { de: [100, -28, 70], a: [115.2, -30.8, 14], duree: 2.4, points: [[115.2, -30.8]] }, fond: 'nuit', k: '21 janvier 2018', t: 'Wedge Island, Australie', h: 0.25 },
      { d: 2.8, fond: 'jaune', t: 'Une promeneuse ramasse des déchets', s: 'Elle garde une jolie bouteille. Le papier est encore dedans.' },
      { d: 2.4, fond: 'soir', t: 'Le plus vieux message en bouteille connu', s: 'Record Guinness : 131 ans et 223 jours.' },
      { d: 2.4, fond: 'jaune', t: 'Et toi, tu écrirais quoi ?' }, FIN],
    legende: `131 ans et 223 jours. C'est le temps que ce message a attendu.

Le 12 juin 1886, un voilier allemand jette une bouteille dans l'océan Indien, pour étudier les courants. Le 21 janvier 2018, Tonya Illman ramasse des déchets sur une plage d'Australie. Elle garde une jolie bouteille ancienne. Le papier est encore dedans.

Tu aurais écrit quoi, toi, pour dans 131 ans ?

Source : Guinness World Records.`,
    en: 'This message waited 131 years on a beach. What would you have written?', tags: '#bouteilleocean #histoirevraie #messageenbouteille #ocean #histoire',
    alt: 'Texte animé et carte : une bouteille jetée en 1886 dans l\'océan Indien est retrouvée en 2018 en Australie.' },
  { code: 'R03', titre: '973 mètres', objectif: 'Comprendre', envoi: 'Envoie ça à la personne avec qui tu irais.',
    couverture: { fond: 'jaune', t: 'Tu es trop loin pour lire', b: { x: 0.55, y: 0.68, h: 0.4 }, h: 0.42 },
    scenes: [
      { d: 2.4, fond: 'jaune', compte: { de: 2000, a: 973, duree: 1.6 }, t: 'Trop loin. Elle reste fermée', h: 0.32 },
      { d: 2.8, fond: 'nuit', compte: { de: 973, a: 412, duree: 1.6 }, papier: { titre: 'Indice', texte: 'Compte les marches avant de monter.' } },
      { d: 2.2, fond: 'jaune', compte: { de: 412, a: 96, duree: 1.8 }, t: 'Tu y es presque', h: 0.25 },
      { d: 2.4, fond: 'soir', ouvrir: { y: 0.62, h: 0.42 }, t: 'Tu y es', h: 0.12 },
      { d: 4.2, fond: 'jaune', k: 'Exemple', papier: { titre: 'Le phare endormi', texte: 'Quarante-deux marches. À la dernière, retourne-toi.|| Mon père faisait toujours ça avant de rentrer.', signe: 'Ana', tape: 1.8 } },
      { d: 2, fond: 'nuit', t: 'La suite se lit là-bas' }, FIN],
    legende: `973 m : fermée.
412 m : un indice.
96 m : elle s'ouvre.

Tu vois le début du message sur la carte. Pour la suite, il faut marcher. C'est tout le principe.

Pas besoin de compte pour chercher. Lien dans la bio.

Envoie ça à la personne avec qui tu irais.`,
    en: 'Too far: it stays closed. Walk. Under 100 m, it opens.', tags: '#bouteilleocean #chasseautresor #rando #ideesortie #balade',
    alt: 'Un compteur de distance descend de 2 000 à 96 mètres, puis une bouteille s\'ouvre et montre une lettre d\'exemple.' },
  { code: 'R04', titre: 'Zéro verre à la mer', objectif: 'Portée', envoi: 'Enregistre pour le jour où on te proposera d\'en jeter une vraie.',
    couverture: { fond: 'houle', t: 'Ne jette jamais une bouteille à la mer', h: 0.6 },
    scenes: [
      { d: 2.4, fond: 'houle', t: 'Ne jette jamais une bouteille à la mer' },
      { d: 2.2, fond: 'jaune', t: 'C\'est beau dans les films', s: 'En vrai, c\'est un déchet.' },
      { d: 2.4, fond: 'nuit', t: 'Alors on a gardé le message', s: 'Et enlevé le verre.' },
      { d: 3.4, fond: 'mer', lancer: true },
      { d: 2.8, fond: 'jaune', liste: ['0 verre', '0 bouchon', '0 plastique', '1 message, à un vrai endroit'], pas: 0.4 }, FIN],
    legende: `Ne jette jamais une bouteille à la mer.

C'est beau dans les films. En vrai, c'est un déchet de plus.

Alors on a gardé le meilleur : un message, un endroit, quelqu'un qui passe un jour. Et on a enlevé le verre.

Enregistre pour le jour où on te proposera d'en jeter une vraie.`,
    en: 'Never throw a bottle into the sea. We kept the message and removed the glass.', tags: '#bouteilleocean #ocean #zerodechet #plage #messageenbouteille',
    alt: 'Texte animé : ne jette jamais une bouteille à la mer, c\'est un déchet. Une bouteille numérique est lancée.' },
  { code: 'R05', titre: '3 messages à laisser demain', objectif: 'Commentaires', envoi: 'Lequel tu laisserais en premier ? 1, 2 ou 3 ?',
    couverture: { fond: 'jaune', t: '3 messages à laisser demain', h: 0.6 },
    scenes: [
      { d: 1.8, fond: 'jaune', t: '3 messages à laisser demain' },
      { d: 3.4, fond: 'soir', k: '1. Sur le banc où tu attendais', papier: { texte: 'J\'ai eu peur ici, un mardi. Ça s\'est bien passé.|| Toi aussi, ça ira.', tape: 1.5 } },
      { d: 3.4, fond: 'houle', k: '2. En haut de la montée', papier: { texte: 'Si tu lis ça, tu as fini la côte.|| Assieds-toi, le plus beau est à gauche.', tape: 1.4 } },
      { d: 3.4, fond: 'nuit', k: '3. Devant ton ancienne école', papier: { texte: 'Au fond de cette cour, j\'ai promis un truc à quelqu\'un.|| Je l\'ai tenu.', tape: 1.5 } },
      { d: 1.8, fond: 'jaune', t: '1, 2 ou 3 ?' }, FIN],
    legende: `Trois messages que tu pourrais laisser demain :

1. Sur le banc où tu attendais
2. En haut de la montée
3. Devant ton ancienne école

Lequel tu laisserais en premier ? 1, 2 ou 3 ?`,
    en: 'Three messages you could leave tomorrow. Which one first?', tags: '#bouteilleocean #ecriture #souvenirs #ideesortie #messageenbouteille',
    alt: 'Trois lettres d\'exemple, à laisser sur un banc, en haut d\'une montée et devant une école.' },
  { code: 'R06', titre: 'Un pique-nique, treize ans plus tard', objectif: 'Portée', envoi: 'Envoie ça à la personne avec qui tu l\'aurais écrite.',
    couverture: { fond: 'plage', t: 'Sont-ils encore ensemble ?', h: 0.45 },
    scenes: [
      { d: 2.4, fond: 'plage', t: 'Sont-ils encore ensemble ?', h: 0.4 },
      { d: 2.8, fond: 'jaune', k: '2012, Bell Island, Canada', t: 'Ils pique-niquent. Ils écrivent. Ils lancent', h: 0.6 },
      { d: 3.2, carte: { de: [-52.9, 47.6, 12], a: [-31, 47, 68], duree: 1.7, points: [[-52.9, 47.6], [-10, 52.25]], ligne: true }, fond: 'nuit', k: '13 ans plus tard, Irlande', t: 'La bouteille arrive', h: 0.16 },
      { d: 2.8, fond: 'soir', t: 'Une association cherche le couple en ligne', s: 'Une heure plus tard, elle répond.' },
      { d: 3, fond: 'jaune', t: 'Oui. Mariés, trois enfants', b: { x: 0.55, y: 0.66, h: 0.36 }, h: 0.45 }, FIN],
    legende: `2012 : Brad et Anita pique-niquent sur Bell Island, au Canada. Ils écrivent un mot, le glissent dans une bouteille et la lancent.

2025 : elle est trouvée sur une plage d'Irlande. Une association locale publie la lettre et cherche le couple. Une heure plus tard, Anita répond.

Ils sont toujours ensemble. Mariés, trois enfants.

Envoie ça à la personne avec qui tu l'aurais écrite.

Source : NBC News, juillet 2025.`,
    en: 'They threw a bottle in 2012. It was found 13 years later. Are they still together?', tags: '#bouteilleocean #histoirevraie #amour #irlande #messageenbouteille',
    alt: 'Texte et carte : une bouteille lancée au Canada en 2012 arrive en Irlande treize ans plus tard. Le couple est toujours ensemble.' },
  { code: 'R07', titre: 'Tu as 7 secondes', objectif: 'Rétention', envoi: 'Tu as réussi à lire la fin ? Dis-moi ce que tu crois.',
    couverture: { fond: 'jaune', t: 'Tu as 7 secondes pour lire ça', h: 0.6 },
    scenes: [
      { d: 1.5, fond: 'jaune', t: 'Tu as 7 secondes pour lire ça' },
      { d: 7, fond: 'nuit', k: 'Exemple', papier: { titre: 'La dernière vague', texte: 'Ici, on entend la mer avant de la voir. Je venais tous les dimanches avec quelqu\'un qui ne disait jamais rien. Sauf une fois. Ce jour-là, elle a posé son sac, elle a regardé le ponton et elle a dit :|| garde ma place, je reviens.', tape: 5.2 } },
      { d: 1.8, fond: 'jaune', t: 'Trop loin' },
      { d: 2, fond: 'soir', t: 'La fin se lit sur place' }],
    legende: `Tu as 7 secondes. La dernière phrase, elle, ne se lit pas ici.

À ton avis, qu'est-ce qu'elle a dit ? Écris la fin en commentaire.

(Message d'exemple. Les vrais t'attendent dehors.)`,
    en: 'You have 7 seconds to read this. The last line can only be read on the spot.', tags: '#bouteilleocean #histoirecourte #ecriture #mystere #mer',
    alt: 'Une lettre s\'écrit à l\'écran, mais sa dernière phrase est floue. Texte : la fin se lit sur place.' },
  { code: 'R08', titre: 'La prochaine personne sur ce banc', objectif: 'Commentaires', envoi: 'Écris-lui en commentaire. Une phrase suffit.',
    couverture: { fond: 'soir', t: 'Quelqu\'un va s\'asseoir après toi', h: 0.5 },
    scenes: [
      { d: 2.2, fond: 'soir', t: 'Quelqu\'un va s\'asseoir ici après toi' },
      { d: 1.8, fond: 'nuit', t: 'Tu ne le verras jamais' },
      { d: 2, fond: 'jaune', t: 'Tu lui dis quoi ?' },
      { d: 4.6, fond: 'soir', liste: ['« Regarde à gauche. »', '« Reste encore cinq minutes. »', '« Rappelle ta sœur. »', '« Moi aussi, j\'ai hésité. »'], pas: 0.8 },
      { d: 2, fond: 'jaune', t: 'À toi. Une phrase' }, FIN],
    legende: `Quelqu'un va s'asseoir là, juste après toi. Tu ne le verras jamais.

Tu lui dis quoi ?

Une phrase, en commentaire.`,
    en: 'Someone will sit here after you. What would you tell them? One sentence.', tags: '#bouteilleocean #ecriture #unephrase #poesie #balade',
    alt: 'Texte animé : quelqu\'un va s\'asseoir ici après toi, tu lui dis quoi ? Quatre exemples de phrases.' },
  { code: 'R09', titre: 'Pour une seule personne', objectif: 'Envois', envoi: 'Envoie cette vidéo à quelqu\'un qui habite loin. Sans explication.',
    couverture: { fond: 'plage', t: 'Un message pour une seule personne', h: 0.55 },
    scenes: [
      { d: 2.2, fond: 'plage', t: 'Celle-ci n\'est pas sur la carte' },
      { d: 2.2, fond: 'jaune', t: 'Elle est pour une seule personne' },
      { d: 3.8, fond: 'nuit', k: 'Exemple', papier: { titre: 'Pour Lou', texte: 'Tu te souviens de la cabane ?|| J\'y suis retourné. Elle tient encore.', signe: 'T.', tape: 1.6 } },
      { d: 2.4, fond: 'soir', t: 'Tu envoies le lien. Elle ouvre', b: { x: 0.55, y: 0.66, h: 0.36 }, h: 0.4 }, FIN],
    legende: `Toutes les bouteilles ne sont pas sur la carte.

Certaines sont pour une seule personne. Tu écris, tu choisis l'endroit, tu envoies le lien toi-même.

Envoie cette vidéo à quelqu'un qui habite loin. Sans explication.`,
    en: 'This one is not on the map. It is for one person only.', tags: '#bouteilleocean #amitie #distance #lettre #souvenirs',
    alt: 'Texte animé : une bouteille privée, destinée à une seule personne, s\'ouvre avec un lien.' },
  { code: 'R10', titre: 'Sans réseau', objectif: 'Comprendre', envoi: 'Tu l\'écrirais où, toi ? Sommet, large ou désert ?',
    couverture: { fond: 'mer', t: 'Aucun réseau. Et alors ?', h: 0.5 },
    scenes: [
      { d: 2, fond: 'mer', t: 'Aucun réseau. Et alors ?' },
      { d: 2.6, fond: 'nuit', t: 'Au large. Au sommet. Au milieu de rien', h: 0.6 },
      { d: 3.2, fond: 'jaune', liste: ['Tu écris', 'Ton téléphone garde le lieu et l\'heure', 'Elle part quand le réseau revient'], pas: 0.6 },
      { d: 3.4, fond: 'houle', lancer: true }, FIN],
    legende: `Les meilleurs endroits n'ont pas de réseau.

Au large, au sommet, au milieu de rien : tu écris, ton téléphone garde le lieu et l'heure. La bouteille part quand le réseau revient.

Tu l'écrirais où, toi ? Sommet, large ou désert ?`,
    en: 'No signal? Your bottle keeps the place and the time, and leaves when you are back online.', tags: '#bouteilleocean #voile #randonnee #horsreseau #voyage',
    alt: 'Texte animé : sans réseau, la bouteille garde le lieu et l\'heure et part au retour du réseau.' },
  { code: 'R11', titre: 'L\'homme aux 4 800 bouteilles', objectif: 'Portée', envoi: 'Tu répondrais, toi ?',
    couverture: { fond: 'houle', t: 'Il a lancé 4 800 bouteilles', h: 0.45 },
    scenes: [
      { d: 2.4, fond: 'houle', compte: { de: 0, a: 4800, duree: 1.6, unite: '' }, t: 'bouteilles. Un seul homme', h: 0.3 },
      { d: 2.8, carte: { de: [-40, 47, 80], a: [-63.5, 47, 14], duree: 2.2, points: [[-64, 46.95]] }, fond: 'nuit', k: 'Harold Hackett, Canada', t: 'Pendant quinze ans', h: 0.2 },
      { d: 2.4, fond: 'jaune', t: 'Quelqu\'un a répondu ?' },
      { d: 2.8, fond: 'soir', compte: { de: 0, a: 3100, duree: 1.8, unite: '' }, t: 'réponses', h: 0.2 },
      { d: 2.2, fond: 'jaune', t: 'Tu répondrais, toi ?' }, FIN],
    legende: `Harold Hackett vit sur l'île-du-Prince-Édouard, au Canada. En quinze ans, il a lancé 4 800 messages en bouteille dans l'Atlantique.

Il a reçu plus de 3 100 réponses.

Tu répondrais, toi ?

(Nous, on préfère la version sans verre dans l'eau. Mais quelle patience.)

Source : BBC, 2011, citée par NBC News.`,
    en: '4,800 bottles. 3,100 replies. One very patient man. Would you write back?', tags: '#bouteilleocean #histoirevraie #canada #lettres #messageenbouteille',
    alt: 'Compteurs animés : 4 800 bouteilles lancées par Harold Hackett, 3 100 réponses reçues.' },
  { code: 'R12', titre: 'Trois bouteilles, une piste', objectif: 'Envois', envoi: 'Envoie ça à la personne qui organise toujours tout.',
    couverture: { fond: 'nuit', t: 'Le meilleur cadeau tient en 3 bouteilles', h: 0.6 },
    scenes: [
      { d: 2.4, fond: 'nuit', t: 'Le meilleur cadeau tient en 3 bouteilles' },
      { d: 2.2, fond: 'jaune', k: 'Bouteille 1', t: 'Là où on s\'est rencontrés' },
      { d: 2.2, fond: 'soir', k: 'Bouteille 2', t: 'Là où on s\'est perdus' },
      { d: 2.2, fond: 'plage', k: 'Bouteille 3', t: 'Là où je t\'attends' },
      { d: 2.8, fond: 'nuit', t: 'La suivante n\'apparaît que si tu ouvres la précédente', h: 0.6 }, FIN],
    legende: `Bouteille 1 : là où on s'est rencontrés.
Bouteille 2 : là où on s'est perdus.
Bouteille 3 : là où je t'attends.

Ça s'appelle un parcours. Chaque étape n'apparaît que si on a ouvert la précédente. Anniversaire, demande, EVJF, sortie avec les enfants : tu composes la piste.

Envoie ça à la personne qui organise toujours tout.`,
    en: 'The best gift fits in 3 bottles. Each one appears only once you open the last.', tags: '#bouteilleocean #ideecadeau #chasseautresor #anniversaire #surprise',
    alt: 'Texte animé : un parcours de trois bouteilles, chacune dévoilée après la précédente.' },
];

export const CARROUSELS = [
  { code: 'C01', titre: 'Bouteille Ocean, c\'est quoi ?', objectif: 'Comprendre, à épingler',
    scenes: [
      { fond: 'soir', t: 'Un message en bouteille. Sans la mer', b: { x: 0.62, y: 0.68, h: 0.46 }, h: 0.45 },
      { fond: 'jaune', k: '1', t: 'Quelqu\'un écrit', s: 'Un souvenir, une énigme, un secret. Avec une photo ou sa voix, s\'il veut.', h: 0.45 },
      { fond: 'nuit', k: '2', t: 'Il choisit un vrai endroit', s: 'Un banc, une crique, un sommet. Le message y reste.', h: 0.5 },
      { fond: 'jaune', k: '3. La carte t\'en montre le début (exemple)', apercu: { titre: 'La cale des pêcheurs', texte: 'Assieds-toi sur la cale et attends que le phare s\'allume.' } },
      { fond: 'soir', k: '4. La suite se lit sur place', papier: { titre: 'La cale des pêcheurs', texte: 'Mon grand-père amarrait son canot ici tous les soirs. Reste cinq minutes, et|| regarde le phare s\'allumer. Laisse-moi un mot.', signe: 'Anne' } },
      { fond: 'jaune', t: 'Va lire dehors', s: 'Aucun compte à créer pour chercher. La carte est dans la bio.', b: { x: 0.65, y: 0.68, h: 0.42 }, h: 0.32 }],
    legende: `Bouteille Ocean, en six images.

Quelqu'un laisse un message à un vrai endroit. La carte t'en montre le début. Pour la suite, il faut y aller.

Chercher : sans compte. Écrire : sur invitation, pendant la bêta.

Une question ? Pose-la en commentaire.`,
    tags: '#bouteilleocean #messageenbouteille #chasseautresor #balade #appli', alt: 'Six images expliquent le principe : écrire, choisir un lieu, voir l\'aperçu sur la carte, lire la suite sur place.' },
  { code: 'C02', titre: 'Quatre bouteilles qui ont pris leur temps', objectif: 'Enregistrements',
    scenes: [
      { fond: 'houle', t: '4 bouteilles qui ont pris leur temps', s: 'Et ce qu\'il y avait dedans.' },
      { fond: 'jaune', k: '1886 → 2018', t: '131 ans', s: 'Un voilier allemand la jette dans l\'océan Indien pour étudier les courants. Une promeneuse la trouve en Australie, en ramassant des déchets.' },
      { fond: 'nuit', k: '1916 → 2025', t: '109 ans', s: 'Deux soldats australiens écrivent sur le bateau qui les mène à la guerre. L\'un souhaite à qui la trouvera d\'aller aussi bien qu\'eux.' },
      { fond: 'soir', k: '1906 → 2015', t: '108 ans', s: 'Des chercheurs britanniques en lâchent en mer du Nord pour suivre les courants. Celle-ci arrive sur une plage allemande.' },
      { fond: 'jaune', k: '2012 → 2025', t: '13 ans', s: 'Un couple canadien la lance après un pique-nique. Elle arrive en Irlande. Ils sont toujours ensemble.' },
      { fond: 'nuit', t: 'Et la tienne, elle dirait quoi ?', b: { x: 0.62, y: 0.7, h: 0.42 }, h: 0.38 }],
    legende: `131, 109, 108 et 13 ans d'attente.

Quatre bouteilles, quatre histoires vraies. La plus vieille servait à étudier les courants. La plus jeune parlait d'un pique-nique.

Laquelle tu aurais voulu trouver ?

Sources : Guinness World Records, Smithsonian Magazine, NBC News.`,
    tags: '#bouteilleocean #histoirevraie #histoire #ocean #messageenbouteille', alt: 'Quatre messages en bouteille retrouvés après 131, 109, 108 et 13 ans.' },
  { code: 'C03', titre: '10 débuts de message', objectif: 'Enregistrements',
    scenes: [
      { fond: 'jaune', t: '10 débuts pour ne plus caler', s: 'Prends-en un, finis la phrase, cache-la.' },
      { fond: 'nuit', liste: ['« La première fois que je suis venu ici… »', '« Si tu lis ça, c\'est que tu as marché. »', '« Je n\'ai jamais dit à personne que… »'] },
      { fond: 'soir', liste: ['« Regarde à gauche. Tu vois… »', '« Il y a dix ans, à cet endroit… »', '« Ce que je voudrais te dire, inconnu… »'] },
      { fond: 'jaune', liste: ['« Reste cinq minutes, puis… »', '« Mon grand-père disait toujours… »', '« J\'ai choisi cet endroit parce que… »', '« La prochaine fois que tu as peur… »'] },
      { fond: 'nuit', t: 'Garde-les. Ça reviendra', s: 'Enregistre, et ressors-les la prochaine fois que tu es bien quelque part.' }],
    legende: `Page blanche ? Voilà dix débuts.

Prends-en un, finis la phrase en commentaire. Les plus beaux finiront peut-être dans une bouteille, si leur auteur est d'accord.

Enregistre pour la prochaine fois que tu es bien quelque part.`,
    tags: '#bouteilleocean #ecriture #atelierdecriture #journal #inspiration', alt: 'Dix débuts de phrases pour écrire un message.' },
  { code: 'C04', titre: 'La bouteille du Titanic', objectif: 'Portée et enregistrements',
    scenes: [
      { fond: 'houle', t: 'Il a jeté une bouteille depuis le Titanic', h: 0.75 },
      { fond: 'nuit', k: 'Avril 1912', t: 'Jeremiah Burke a 19 ans', s: 'Il quitte Glanmire, en Irlande. Sa mère lui donne une petite bouteille d\'eau bénite.', h: 0.5 },
      { fond: 'soir', papier: { texte: '« From Titanic. Goodbye all. Burke of Glanmire, Cork. »' }, s: '« Du Titanic. Adieu à tous. »' },
      { fond: 'nuit', k: 'Un an plus tard', t: 'Elle s\'échoue tout près de chez lui', s: 'Selon sa famille, sa mère reconnaît la bouteille, et l\'écriture.', h: 0.5 },
      { fond: 'houle', t: 'Un siècle après, on la lit encore', s: 'La famille l\'a confiée au musée de Cobh, en Irlande.', h: 0.5 },
      { fond: 'nuit', t: 'Les mots courts voyagent loin' }],
    legende: `« From Titanic. Goodbye all. Burke of Glanmire, Cork. »

Jeremiah Burke avait 19 ans. Sa bouteille a été retrouvée environ un an plus tard, tout près de la maison de ses parents. Sa famille raconte que sa mère a reconnu la bouteille, puis l'écriture.

Les récits varient sur la date exacte et sur la personne qui l'a trouvée. Le mot, lui, est au musée de Cobh.

Sources : The Journal, IrishCentral, Irish Examiner.`,
    tags: '#bouteilleocean #titanic #histoirevraie #irlande #histoire', alt: 'L\'histoire du message en bouteille de Jeremiah Burke, passager du Titanic, retrouvé près de chez lui.' },
  { code: 'C05', titre: 'Cacher une bonne bouteille', objectif: 'Enregistrements',
    scenes: [
      { fond: 'jaune', t: 'L\'art de cacher une bouteille', b: { x: 0.62, y: 0.7, h: 0.42 }, h: 0.38 },
      { fond: 'nuit', k: 'Le lieu', t: 'Là où on a envie de s\'arrêter', s: 'Public, sûr, accessible à pied. Jamais chez toi, ni chez les autres.', h: 0.5 },
      { fond: 'jaune', k: 'L\'aperçu', t: 'Ouvre une porte. Ne la franchis pas', s: 'Plutôt « Compte les marches » que « Belle vue ».', h: 0.5 },
      { fond: 'soir', k: 'L\'indice', t: 'Un détail qui ne se voit que sur place', s: 'La couleur d\'un volet, un bruit, une odeur.', h: 0.5 },
      { fond: 'nuit', k: 'Le message', t: 'Une chose vraie. Une seule', s: 'Puis donne quelque chose à faire : regarder, attendre, répondre.', h: 0.5 },
      { fond: 'jaune', t: 'Enregistre. Sors. Écris' }],
    legende: `Une bonne bouteille, c'est quatre choix :

Le lieu, l'aperçu, l'indice, le message.

Le secret : ne dis jamais « belle vue ». Dis « compte les marches ».

Enregistre avant ta prochaine balade.`,
    tags: '#bouteilleocean #chasseautresor #ecriture #enigme #balade', alt: 'Conseils pour choisir le lieu, l\'aperçu, l\'indice et le message d\'une bouteille.' },
  { code: 'C06', titre: '7 endroits de ta ville', objectif: 'Envois',
    scenes: [
      { fond: 'soir', t: '7 endroits où ta ville attend un message' },
      { fond: 'jaune', liste: ['1. Le banc que personne ne remarque', '2. La marche où tout le monde attend', '3. Le pont, côté courant'] },
      { fond: 'nuit', liste: ['4. L\'arbre des premiers rendez-vous', '5. Le bout de la digue'] },
      { fond: 'plage', liste: ['6. Le point de vue sans panneau', '7. La place où tu as appris à faire du vélo'] },
      { fond: 'jaune', t: 'Et le huitième ?', s: 'Donne ta ville et ton endroit en commentaire.' }],
    legende: `Sept endroits que toutes les villes ont. Et un huitième, que seule la tienne connaît.

Donne ta ville et ton endroit en commentaire. On lit tout.

Envoie ça à quelqu'un qui connaît ta ville par cœur.`,
    tags: '#bouteilleocean #ideesortie #balade #maville #secretspot', alt: 'Sept types de lieux où laisser un message dans une ville.' },
  { code: 'C07', titre: 'Le bon indice', objectif: 'Commentaires',
    scenes: [
      { fond: 'nuit', t: 'Trop facile. Trop dur. Parfait', s: 'L\'art de l\'indice, en trois exemples.' },
      { fond: 'jaune', k: 'Trop facile', papier: { texte: '« Sous le grand phare blanc, à droite du parking. »' }, s: 'On a déjà trouvé. On ne cherche plus.' },
      { fond: 'soir', k: 'Trop dur', papier: { texte: '« Là où le temps se souvient. »' }, s: 'Joli. Mais on tourne en rond.' },
      { fond: 'jaune', k: 'Parfait', papier: { texte: '« Elle ne dort que le jour. Compte ses marches. »' }, s: 'On hésite, on lève la tête, on sourit.' },
      { fond: 'nuit', t: 'Un indice doit faire lever la tête', h: 0.6 }],
    legende: `Trop facile : on ne cherche plus.
Trop dur : on tourne en rond.
Parfait : on lève la tête.

À toi : écris un indice pour l'endroit où tu es, là, maintenant. Les autres devinent.`,
    tags: '#bouteilleocean #enigme #jeu #chasseautresor #indice', alt: 'Trois exemples d\'indices : trop facile, trop dur et parfait.' },
  { code: 'C08', titre: 'Ce qu\'on ne met pas dans une bouteille', objectif: 'Confiance',
    scenes: [
      { fond: 'jaune', t: 'Ne mets jamais ça dans une bouteille' },
      { fond: 'nuit', liste: ['Une adresse, un numéro de téléphone', 'Le nom complet de quelqu\'un', 'Un secret qui n\'est pas le tien'] },
      { fond: 'soir', t: 'Et ne la cache jamais là', liste: ['Chez toi, ou chez quelqu\'un', 'Au bord d\'une falaise', 'Dans un lieu interdit'], h: 0.35 },
      { fond: 'jaune', t: 'Tu en trouves une qui te gêne ?', s: 'Signale-la depuis sa page. Quelqu\'un la relit, et décide.', h: 0.5 },
      { fond: 'nuit', t: 'Le reste, écris-le' }],
    legende: `Une bouteille est lue par des inconnus. C'est sa beauté, et sa règle.

Pas d'adresse, pas de numéro, pas de lieu dangereux. Et si une bouteille te gêne, signale-la depuis sa page : quelqu'un la relit et décide.

Le reste, écris-le.`,
    tags: '#bouteilleocean #messageenbouteille #conseils #balade #ecriture', alt: 'Ce qu\'il ne faut pas écrire dans une bouteille et les lieux à éviter.' },
];

const affiche = (code, scene, legende, tags = '#bouteilleocean #messageenbouteille #mer #balade #ecriture') => ({ code, titre: scene.t.replace(/\n/g, ' '), objectif: 'Partages en story', scene, legende, tags, alt: `Affiche : ${scene.t.replace(/\n/g, ' ')}` });
export const AFFICHES = [
  affiche('A01', { fond: 'jaune', t: 'Si tu lis ça, tu es trop loin', milieu: true }, 'Trop loin. Approche-toi.\n\n(La carte est dans la bio.)'),
  affiche('A02', { fond: 'soir', t: 'Certaines phrases ont une adresse', bas: true }, 'Laquelle est la tienne ? Une phrase, un lieu.'),
  affiche('A03', { fond: 'nuit', t: 'Laisse un mot. Pas un like', milieu: true }, 'Alors, pour une fois, pas de cœur. Un mot en commentaire.'),
  affiche('A04', { fond: 'plage', t: 'Quelqu\'un passera', bas: true, h: 0.36 }, 'Demain, ou dans dix ans.'),
  affiche('A05', { fond: 'blanc', t: 'Va lire dehors', b: { x: 0.68, y: 0.66, h: 0.5, r: 8 }, h: 0.4 }, 'Ton prochain chapitre est à vingt minutes à pied.', '#bouteilleocean #lecture #balade #dehors #weekend'),
  affiche('A06', { fond: 'jaune', t: 'Écris à quelqu\'un que tu ne verras jamais', milieu: true }, 'C\'est étrangement plus facile.'),
  affiche('A07', { fond: 'mer', t: 'Cette phrase continue ailleurs et', milieu: true }, 'Pas ici, en tout cas.'),
  affiche('A08', { fond: 'nuit', t: 'Avant, on appelait ça une promenade', milieu: true }, 'Maintenant, il y a un message au bout.', '#bouteilleocean #promenade #balade #dimanche #marche'),
  affiche('A09', { fond: 'houle', t: 'Le message est court. Le chemin, non', bas: true }, 'C\'est ce qui le rend beau.'),
  affiche('A10', { fond: 'jaune', t: 'Tu ne peux pas scroller jusqu\'à la mer', milieu: true }, 'On a vérifié.', '#bouteilleocean #mer #dehors #deconnexion #balade'),
  affiche('A11', { fond: 'soir', t: 'Reste cinq minutes de plus', bas: true, h: 0.55 }, 'Quelqu\'un l\'a fait avant toi, au même endroit.'),
  affiche('A12', { fond: 'blanc', t: 'Zéro notification. Un message', b: { i: 'droite', x: 0.7, y: 0.67, h: 0.5, r: 6 }, h: 0.4 }, 'Un seul. Mais il faut aller le chercher.', '#bouteilleocean #deconnexion #dehors #balade #messageenbouteille'),
];

// Le grand vide laissé au milieu ou en bas reçoit l'autocollant Instagram indiqué.
export const STORIES = [
  { code: 'S01', autocollant: 'Sondage : Oui / J\'y vais à pied', scene: { fond: 'jaune', t: 'Tu ferais 2 km pour lire un message ?', h: 0.5 } },
  { code: 'S02', autocollant: 'Questions : « Ta phrase »', scene: { fond: 'soir', t: 'Une phrase pour un inconnu', h: 0.45 } },
  { code: 'S03', autocollant: 'Lien : bouteilleocean.com/carte', scene: { fond: 'nuit', t: 'La carte est ouverte', s: 'Sans compte. Juste tes jambes.', b: { x: 0.55, y: 0.62, h: 0.34 }, h: 0.28 } },
  { code: 'S04', autocollant: 'Quiz : 13 / 58 / 131 ans (bonne réponse : 131)', scene: { fond: 'plage', t: 'Le plus vieux message en bouteille a attendu…', h: 0.45 } },
  { code: 'S05', autocollant: 'Questions : « Ma ville, mon endroit »', scene: { fond: 'jaune', t: 'On cache la prochaine où ?', h: 0.42 } },
  { code: 'S06', autocollant: 'Curseur : bouteille ou vague', scene: { fond: 'mer', t: 'À quel point tu as envie de mer ?', h: 0.48 } },
  { code: 'S07', autocollant: 'Compte à rebours : heure d\'ouverture', scene: { fond: 'nuit', t: 'Une bouteille s\'ouvre bientôt', h: 0.42 } },
  { code: 'S08', autocollant: 'Sondage : Seul / À deux', scene: { fond: 'soir', t: 'Tu irais la chercher avec qui ?', h: 0.45 } },
  { code: 'S09', autocollant: 'Aucun. À publier quand une bouteille est trouvée', scene: { fond: 'jaune', t: 'Trouvée', s: 'Quelqu\'un y est allé.', b: { i: 'vide', x: 0.5, y: 0.62, h: 0.4 }, max: 190, h: 0.2 } },
  { code: 'S10', autocollant: 'Questions : « Mon indice »', scene: { fond: 'nuit', t: 'Un indice pour l\'endroit où tu es', s: 'Les autres devinent.', h: 0.42 } },
  { code: 'S11', autocollant: 'Republier la publication du jour au milieu', scene: { fond: 'jaune', t: 'Nouveau', max: 170, h: 0.12 } },
  { code: 'S12', autocollant: 'Sondage : Mer / Montagne', scene: { fond: 'houle', t: 'Ta bouteille, tu la caches où ?', h: 0.45 } },
];

const rond = (path, ring) => `<svg viewBox="-12 -12 48 48" width="1080" height="1080" style="display:block"><g fill="none" stroke="#063A4F" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/>${ring ? `<circle cx="12" cy="${ring[0]}" r="${ring[1]}"/>` : ''}</g></svg>`;
export const PROFIL = [
  { nom: 'photo-de-profil', fond: '#FFD447', html: '<img src="ICONE" style="display:block;width:1080px;height:1080px;border-radius:0">' },
  { nom: 'a-la-une-cest-quoi', fond: '#FFD447', html: rond('M10 3h4v4.5c0 1.5 3 2.5 3 6V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-5.5c0-3.5 3-4.5 3-6zM10 15h4') },
  { nom: 'a-la-une-carte', fond: '#FFD447', html: rond('M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z', [9.5, 2.4]) },
  { nom: 'a-la-une-trouvees', fond: '#FFD447', html: rond('M4 12.5l5.5 5.5L20 7') },
  { nom: 'a-la-une-vos-mots', fond: '#FFD447', html: rond('M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5') },
  { nom: 'a-la-une-histoires', fond: '#FFD447', html: rond('M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14') },
];

// Modèles à remplir. Les textes ci-dessous sont des exemples : ne pas les publier tels quels.
// « photo » accepte le chemin d'une image, par exemple photo: 'mes-photos/pont.jpg'.
export const MODELES = [
  { code: 'M1-bouteille-de-la-semaine', scene: { fond: 'jaune', k: 'La bouteille de la semaine, à Ville', apercu: { titre: 'Titre de la bouteille', texte: 'L\'aperçu tel qu\'il est sur la carte. Une ou deux phrases.' }, pied: 'La suite se lit là-bas' } },
  { code: 'M2-mot-laisse', scene: { fond: 'soir', k: 'Laissé par quelqu\'un qui l\'a trouvée', papier: { texte: '« Le mot, publié avec l\'accord de son auteur. »' }, pied: true } },
  { code: 'M3-journal-de-bord', scene: { fond: 'houle', k: 'Journal de bord', t: 'Jour 12', s: 'Une phrase vraie, courte, écrite sur place.', bas: true, h: 0.3, pied: true } },
  { code: 'M4-trouvee', scene: { fond: 'nuit', k: 'À Ville', t: 'Trouvée', s: 'Titre de la bouteille. Première ouverture après 9 jours.', h: 0.4, b: { i: 'vide', x: 0.7, y: 0.68, h: 0.42, r: 6 }, pied: true } },
];
