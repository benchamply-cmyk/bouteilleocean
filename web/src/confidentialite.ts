import { getConfig } from './api.ts';
import { h } from './dom.ts';

export function privacyPage(): HTMLElement {
  const contact = h('p', {}, 'Contact : adresse indisponible pour le moment.');
  getConfig().then((c) => c.contact && contact.replaceChildren('Contact : ', h('a', { href: `mailto:${c.contact}` }, c.contact))).catch(() => {});
  const part = (title: string, ...items: string[]) => h('section', {}, h('h2', {}, title), h('ul', {}, ...items.map((t) => h('li', {}, t))));
  return h('main.page.prose', {}, h('h1', {}, 'Confidentialité'),
    part('Ce que le site garde',
      'Ton adresse e-mail, pour te connecter, et ta signature.',
      'Tes bouteilles : texte, photos, voix, vidéos, aperçu, position, dates, et nombre de personnes qui les ont trouvées.',
      'Tes découvertes : lieu, date, et le mot que tu laisses dans un carnet. Sans compte, ton passeport reste sur ton appareil.',
      'Une empreinte de ton adresse IP pendant 24 heures environ, pour limiter les abus.',
      'Tes données sont chez OVH. Le site passe par Netlify. Tous deux tiennent leurs propres journaux techniques.'),
    part('Ce que les autres voient',
      'Une bouteille publique montre à tous l\'aperçu et les éléments que tu as choisis, sa position avec la précision choisie, et sa date.',
      'Sa partie cachée est donnée aux personnes dont l\'appareil indique qu\'elles sont sur place. Un appareil peut mentir sur sa position : n\'y mets rien de confidentiel.',
      'La carte publique peut être téléchargée. Une copie déjà téléchargée ne disparaît pas quand tu supprimes ta bouteille.',
      'Une bouteille privée se lit avec son lien. Toute personne qui a ce lien peut la lire.',
      'Ton adresse e-mail n\'est jamais montrée.'),
    part('Photos, voix et vidéos',
      'Le lieu et la date de prise de vue des photos sont effacés, comme le lieu des vidéos. Ce qu\'on voit ou entend peut quand même révéler un endroit.',
      'Seules les personnes qui ouvrent la bouteille y ont accès. Rien ne les empêche d\'en garder une copie.'),
    part('Les carnets',
      'Le mot, le prénom et la photo laissés dans un carnet sont lus par la personne qui a écrit la bouteille. Elle peut les retirer.',
      'Supprimer ton compte efface tes découvertes et tes mots.'),
    part('Ta position',
      'Ton appareil la demande seulement quand tu touches un bouton qui en a besoin.',
      'Pour ouvrir une bouteille, elle est envoyée au site, comparée, puis oubliée.'),
    part('Google',
      'Les vues Google Maps, 3D comprise, ne se chargent que si tu les choisis. Google reçoit alors ton adresse IP et ce que tu regardes sur la carte.'),
    part('Tes droits',
      'Tu peux supprimer une bouteille ou tout ton compte dans « Mes bouteilles ». L\'effacement est immédiat.',
      'Une bouteille signalée est retirée, puis vérifiée. Elle disparaît aussi si tu supprimes ton compte.',
      'Une personne chargée de la modération peut lire une bouteille ou un mot signalé, et une bouteille publique qui contient un fichier.',
      'Quand tu bloques quelqu\'un, le site garde ce choix jusqu\'à ce que tu le retires. La personne n\'est pas prévenue.'),
    contact);
}
