import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { getConfig } from '../api';
import { Link, Page, S, T } from '../ui';

const PARTS: [string, string[]][] = [
  ['Ce que le service garde', [
    'Ton adresse e-mail, pour te connecter, et ta signature.',
    'Tes bouteilles : texte, photos, voix, vidéos, aperçu, position, dates, et nombre de personnes qui les ont trouvées.',
    'Tes découvertes : lieu, date, et le mot que tu laisses dans un carnet. Sans compte, ton passeport reste sur ton téléphone.',
    'Une empreinte de ton adresse IP pendant 24 heures environ, pour limiter les abus.',
    'Tes données sont chez OVH. L\'app passe par le site, publié par Netlify. Tous deux tiennent leurs propres journaux techniques.']],
  ['Ta position', [
    'Pour écrire, voir les bouteilles proches ou en ouvrir une, l\'app la demande quand tu touches un bouton.',
    'Pour ouvrir une bouteille ou recevoir un indice, elle est envoyée au service, comparée, puis oubliée. Sans réseau, elle attend sur ton téléphone avec l\'heure de ton passage, et en est effacée une fois la bouteille ouverte.',
    'Les alertes de proximité sont facultatives. Le téléphone compare lui-même ta position à la carte, même app fermée. Elle n\'est envoyée à personne.',
    'La carte vient de Google Maps, ou d\'Apple Plans si l\'app est compilée sans Google. Le fournisseur reçoit ton adresse IP et la zone regardée.']],
  ['Ce que les autres voient', [
    'Une bouteille publique montre à tous l\'aperçu et les éléments que tu as choisis, sa position avec la précision choisie, et sa date.',
    'Sa partie cachée est donnée aux personnes dont l\'appareil indique qu\'elles sont sur place. Un appareil peut mentir sur sa position : n\'y mets rien de confidentiel.',
    'La carte publique peut être téléchargée. Une copie déjà téléchargée ne disparaît pas quand tu supprimes ta bouteille.',
    'Une bouteille privée se lit avec son lien. Toute personne qui a ce lien peut la lire.',
    'Ton adresse e-mail n\'est jamais montrée.']],
  ['Photos, voix et vidéos', [
    'Le lieu et la date de prise de vue des photos sont effacés, comme le lieu des vidéos. Ce qu\'on voit ou entend peut quand même révéler un endroit.',
    'Seules les personnes qui ouvrent la bouteille y ont accès. Rien ne les empêche d\'en garder une copie.',
    'En attendant le réseau, les fichiers restent sur ton téléphone. Ils en sont effacés après l\'envoi.',
    'Les bouteilles que tu as ouvertes restent aussi sur ton téléphone, avec leurs photos et messages vocaux, pour être relues sans réseau.']],
  ['Tes droits', [
    'Tu peux supprimer une bouteille ou tout ton compte dans l\'app. L\'effacement est immédiat.',
    'Une bouteille signalée est retirée, puis vérifiée.',
    'Une personne chargée de la modération peut lire une bouteille ou un mot signalé, et une bouteille publique qui contient un fichier.',
    'Quand tu bloques quelqu\'un, le service garde ce choix jusqu\'à ce que tu le retires. La personne n\'est pas prévenue.',
    'Le mot, le prénom et la photo laissés dans un carnet sont lus par la personne qui a écrit la bouteille. Elle peut les retirer.']],
];

export function Confidentialite() {
  const [contact, setContact] = useState('');
  useEffect(() => { getConfig().then((c) => setContact(c.contact)).catch(() => {}); }, []);
  return (
    <Page>
      {PARTS.map(([title, items]) => <View key={title} style={S.bloc}><Text accessibilityRole="header" style={T.h2}>{title}</Text>{items.map((t) => <Text key={t} style={T.p}>{t}</Text>)}</View>)}
      {contact ? <Link label={`Nous écrire : ${contact}`} onPress={() => Linking.openURL(`mailto:${contact}`)} /> : null}
    </Page>
  );
}
