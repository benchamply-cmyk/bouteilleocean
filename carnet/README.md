# CARNET — Carnet d'équipage — v0.1 — INT

Un blog de voyage écrit à plusieurs, sur WordPress. Indépendant de l'app Bouteille Océan : autre site, autre base, autres comptes. Rien ici n'est mis en ligne par les workflows du dépôt.

| Dossier | Contenu |
|---|---|
| `extension/carnet-equipage/` | comptes, connexion par code, page « Écrire », contenu interne, protection des fichiers, archives |
| `theme/carnet/` | l'apparence, modifiable dans Apparence › Éditeur |
| `essais/` | site jetable et essai de bout en bout |

## Installer chez OVH

1. Acheter le domaine du carnet, à part de bouteilleocean.com. Espace client OVH › Hébergement › Multisite : l'ajouter avec un dossier à lui (`carnet`) et le SSL. **Ne pas utiliser `www`** : l'API de Bouteille Océan y est. Un hébergement séparé convient aussi, et isole mieux les deux sites.
2. Modules en 1 clic : installer WordPress sur ce domaine, en français, de préférence dans une base séparée.
3. `./carnet/construire.sh` crée `dist-carnet/carnet.zip` et `dist-carnet/carnet-equipage.zip`.
4. Dans WordPress : Apparence › Thèmes › Ajouter › Téléverser `carnet.zip`, activer. Puis Extensions › Ajouter › Téléverser `carnet-equipage.zip`, activer.
5. Réglages › Général : titre, fuseau horaire. Supprimer le texte et la page d'exemple.
6. Menu **Équipage** : la ligne « Protection des fichiers internes vérifiée » doit paraître. Sinon, ne rien envoyer de confidentiel.
7. Inviter une première personne et vérifier que son e-mail arrive : la connexion par code en dépend. S'il tombe dans les indésirables, installer une extension SMTP reliée à une vraie boîte, de préférence à l'adresse du nouveau domaine.

## Sauvegarder

1. Installer l'extension gratuite **UpdraftPlus**, quitter son assistant.
2. Réglages : fichiers et base chaque jour, 14 copies gardées, envoi vers un Google Drive ou un autre espace **hors d'OVH**. L'accès à cet espace donne accès au contenu interne : le garder pour soi, avec la double authentification.
3. Lancer une première sauvegarde. Le menu **Équipage** montre la date de la dernière et prévient si elle a échoué, vieillit ou reste sans copie extérieure.
4. Restaurer : UpdraftPlus › Restaurer, cocher « Uploads » et « Database ».

En plus, **Équipage › Archive** télécharge un mois en ZIP : un dossier par texte, rangé par date, lisible sans WordPress. Elle ne sert pas à restaurer le site.

## Écrire

- **Au téléphone** : `/ecrire/`. Texte, photos, vidéos, voix enregistrée sur place, sons, PDF, GPX, liens YouTube ou Vimeo. 2 Go au plus par fichier. Sans réseau, l'envoi attend et reprend où il en était, page ouverte. Le texte commencé reste sur l'appareil ; les fichiers sont à rajouter si la page se ferme.
- **À l'ordinateur** : l'éditeur WordPress, avec le bloc « Équipage seulement ».
- **À plusieurs** : chaque équipier peut compléter les textes et brouillons des autres. WordPress garde les versions et signale si quelqu'un modifie déjà le texte. Les auteurs sont cités ensemble. Un équipier ne supprime que ses textes et n'a pas accès aux réglages.

## Public ou interne

| | Public | Équipage |
|---|---|---|
| Texte « Tout le monde » | oui | oui |
| Texte « L'équipage » (privé dans WordPress) | non | oui |
| Note ou fichier « Équipage seulement » dans un texte public | non | oui |
| Nom du lieu | suit le texte | oui |
| Coordonnées GPS | jamais | oui |
| Photo d'origine en grande taille | jamais | oui |

- La page « Écrire » propose « L'équipage » d'abord. **L'éditeur WordPress et son app proposent « Public »** : vérifier la visibilité avant de publier. Un brouillon commencé pour l'équipage reste interne à sa première publication.
- Un fichier est public seulement si un texte public le montre. Repasser le texte en interne ferme aussi ses fichiers, mais une copie déjà vue peut rester une heure dans un navigateur.
- Lieu et appareil sont retirés des photos JPEG montrées au public, et effacés des PNG, WebP et vidéos à l'envoi. Une vidéo dont la trace GPS ne s'efface pas (caméra d'action) reste réservée à l'équipage. Un PDF ou un GPX est publié tel quel.
- Une extension de cache de pages doit ignorer les personnes connectées. Un hébergement sans Apache (Nginx seul) ne convient pas.
- Désactiver l'extension repasse en interne les textes publics qui ont une note d'équipage : les republier ensuite à la main.

## Limites connues

- L'écriture demande une page déjà ouverte : il n'y a pas de mode hors ligne complet.
- Une vidéo d'iPhone au format HEVC peut ne pas se lire sur certains appareils. Dans Réglages › Appareil photo › Formats, choisir « Le plus compatible ».
- Les sauvegardes et le ménage partent lors d'une visite du site. S'il n'en reçoit presque aucune, programmer chez OVH un appel quotidien à `wp-cron.php`.

## Essayer

Demande Docker, ffmpeg, Python avec Pillow, et Playwright.

```sh
carnet/essais/monter.sh
node carnet/essais/essai.mjs
```

## Licence

GPL 2.0 ou ultérieure pour ce dossier, comme WordPress l'exige d'une extension ou d'un thème diffusés. Polices Alegreya Sans sous licence OFL. Le reste du dépôt garde sa propre licence.

## Historique

- **v0.1** : première version, non mise en ligne. Adresse décidée : un domaine à part.
