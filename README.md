# SeaCapsule

Écris ici. On te lira là-bas. Des messages en bouteille, partout dans le monde : leur aperçu est sur la carte, le reste se lit seulement sur place.
Application indépendante, prévue pour [seacapsule.app](https://seacapsule.app). L'app iPhone (`mobile/`) utilise les mêmes comptes, la même API et la même base.

## Marque et ancien nom

L'app s'appelait « Bouteille Ocean ». Tout ce qu'une personne voit dit maintenant **SeaCapsule** (cette orthographe, `seacapsule` en minuscules dans les adresses) et « capsule ». `test/marque.test.ts` le vérifie. Le site, l'adresse e-mail et Instagram s'écrivent dans `core/liens.ts`.

Le reste garde l'ancien nom, exprès : code (`bottle`, « bouteille » dans les commentaires et ce document), base, `api.bouteilleocean.com`, identifiant iPhone `com.bouteilleocean.app`, secrets.

`bouteilleocean.com` doit rester payé et branché à Netlify, comme domaine principal : l'app y appelle le serveur, et les liens déjà envoyés y mènent. Ses pages renvoient vers `seacapsule.app` (`netlify.toml`), sauf `/api`, `/globe`, `/trouvaille`, leurs fichiers et `/.well-known`.

Un aperçu Netlify d'une branche lit le vrai serveur mais n'y écrit rien (fin de `scripts/build.mjs`).

## Fonctionnement

- **Jeter** : un message, un endroit, et ce que les autres verront avant de l'ouvrir.
- **Visible ou caché** : chaque élément a une case « Cacher » : chaque paragraphe (ou seulement sa fin), titre, signature, chaque photo, message vocal ou vidéo, nom du lieu, ville, photo du lieu. Fichiers, photo du lieu et message sont cachés au départ. Un passage caché garde sa place à l'écran, jamais son texte ni sa longueur. Voir « Un élément visible ou caché » plus bas.
- **Trouver l'endroit** : un seul champ prend une adresse, une ville, un nom de lieu, un lien Google Maps (court compris) ou des coordonnées (`core/lieux.ts`). La recherche passe par notre serveur (`server/lib/Lieux.php`), qui interroge [Photon](https://github.com/komoot/photon) sans clé : 200 recherches par heure et par connexion, 3 000 par jour en tout. Sans réseau, la carte, la position et les coordonnées suffisent.
- **Reprendre** : l'étape, la recherche en cours et les changements d'un brouillon restent sur l'appareil (`core/reprise.ts`). Une page rechargée ou une app fermée après un détour par une autre app rouvre au même endroit.
- **Fiche du lieu** : nom, ville et photo, facultatifs, avec les coordonnées et le code plus calculés sur l'appareil. Une zone de 1 km cache d'office le nom et la photo, une zone de 10 km cache aussi la ville (`Api::shownPlace`). Aucun service extérieur n'est appelé pour la remplir.
- **Chercher** : une carte de toutes les bouteilles publiques. La page de chacune donne l'itinéraire : dans Google Maps sur le site, tracé sur la carte dans l'app, avec un bouton vers Google Maps pour le guidage vocal.
- **Recherche Google** : `/capsule/…` et `/sitemap.xml`, écrits par l'API (`server/lib/Page.php`), donnent à lire ce que la carte montre à tous, sans la signature. L'auteur peut l'éteindre, bouteille par bouteille (« Visible aussi sur Google ») : elle quitte alors aussi `/api/carte.kml`, lu par Google Earth. Le lien partagé reste `/carte/…`, dont l'aperçu ne dit rien de la bouteille.
- **Filtrer** : par mot, pays, bouteilles trouvées ou non, parcours, bouteilles uniques. Les bouteilles trop proches se groupent.
- **Ouvrir** : le serveur ne donne la partie cachée qu'à la distance choisie par l'auteur : 100 m, 1 km ou 10 km du vrai point (jusqu'à 50 m de plus si le GPS est imprécis). Les bouteilles jetées avant ce choix gardent 50 m. « De partout » (`reach` à 0) ouvre une bouteille publique et intemporelle sans se déplacer ; lue ainsi, elle ne compte ni dans les pays ni dans les kilomètres du carnet de bord (`finds.far`).
- **Avant de jeter** : l'essentiel d'abord, le reste dans « Plus d'options », puis un récapitulatif qui signale les réglages contradictoires (`core/recap.ts`, commun au site et à l'app). Aucune précision n'est choisie d'avance.
- **Phrase à découvrir** : courte phrase floue, plus nette en approchant (`core/papier.ts`), lettre par lettre ou mot par mot. Elle part en entier avec la carte, pour marcher sans réseau : c'est un jeu, pas un secret. La distance se compte depuis le bord de la zone montrée. Jamais donnée à Google.
- **Papier et mouvement** : quatre papiers (Feuille, Affiche, À la main, Nuit) et trois mouvements du texte à l'ouverture (Posé, Mot à mot, Marée), éteints si la personne a demandé moins de mouvement.
- **Guidez-moi** (bouteille privée à ouvrir sur place) : carte des environs gardée avec la bouteille (`server/lib/Plan.php`, `core/plan.ts`), 500 m, 1 km ou 2 km autour du point montré, téléchargée dès que le lien est ouvert ; flèche et mètres par-dessus, sans réseau. Le chemin s'enregistre sur l'appareil, page ouverte ; l'auteur ne le voit que si la personne le lui montre après l'ouverture, et seulement aux environs de la bouteille. L'auteur sait aussi quel jour le lien, puis la bouteille, ont été ouverts.
- **Deux écritures** : tout est en Alegreya Sans, titres en gras ; le message d'un membre est en italique, ou dans l'écriture de son papier. `.ecrit` et `said()` sur le site, `ECRIT`, `Nom` et `ecrit` dans l'app.
- **Corriger** : après le jet, l'auteur change ce qui est visible ou caché, la position montrée, la fiche du lieu, les indices, la phrase à découvrir, la date de fin et la présence sur Google. Jamais le message ni le vrai point. Une nouvelle photo du lieu repasse par la vérification.
- **Fin** : « Intemporelle » (elle ne disparaît jamais) ou « Unique » (seule la première personne sur place l'ouvre, et la carte la montre ensuite « Déjà trouvée »).
- **Photo, voix, vidéo** : cinq fichiers au plus par bouteille. Le lieu de prise de vue est effacé par le serveur.
- **Indices** : jusqu'à cinq, dévoilés à mesure qu'on approche.
- **Parcours** : une étape n'apparaît qu'après avoir ouvert la précédente. L'auteur voit ses étapes sur une carte et en ajoute.
- **Dates** : une bouteille s'ouvre tout de suite, ou à une date choisie. Une date de fin ne se choisit plus ; celles qui en ont une la gardent, et leur auteur peut la changer.
- **Mots laissés** : qui trouve une bouteille peut laisser un mot, lu par son auteur seulement.
- **Carnet de bord** (`/passeport`) : bouteilles trouvées, pays, distance et badges.
- **Nouvelles** : une bouteille trouvée ou un nouveau mot sont signalés sur « Carnet ». L'auteur peut demander un e-mail, au plus un par jour et par bouteille, et une notification dans l'app, proposée juste après le jet. Sur iPhone, le serveur l'envoie aussitôt par Apple (`server/lib/Push.php`) si `BO_APNS_KEY_P8` et `BO_APNS_KEY_ID` existent ; sinon, et sur Android, l'app cherche les nouvelles à ses réveils, parfois des heures après.
- **Depuis le début** : toutes les bouteilles jetées, en petits points, avec leur nombre et la carte qui se remplit jour après jour (`GET /carte/depuis`, `core/depuis.ts`). Les privées sont comptées, jamais placées ; une bouteille terminée garde un point, à une dizaine de kilomètres près.
- **Trajet du bateau** : dans l'app, sur demande, un point à chaque ouverture ou avec « Ajouter ma position », gardé sans réseau puis envoyé (`core/trajet.ts`, `POST /trace/points`). Jamais en arrière-plan. `GET /trace/<secret>` rend l'heure de chaque point (`times`) et la dernière position montrée (`last`), retard compris.
- **Mes bouteilles dans Google Earth** : l'auteur connecté enregistre un fichier KML de ses bouteilles jetées, privées comprises (titre, date, position exacte, jamais le message). Il est composé sur l'appareil (`core/kml.ts`) : aucune adresse ne le donne. Sur Android, l'app ouvre le site pour cela.
- **Bouteille privée** : absente de la carte, elle a un lien secret et les mêmes réglages qu'une publique. L'auteur choisit : lisible de partout avec le lien, ou seulement sur place (`onsite`), avec indices, distance et « Unique ». Sur place, le destinataire n'a pas besoin de compte. Ni parcours ni présence sur Google. Son lien est fait de mots lisibles et d'un code (`/b/pour-lea-…`) : seul le code compte, donc les mots se changent sans couper un lien déjà envoyé. Les liens d'avant marchent toujours.
- **Partager** : une feuille en bas de l'écran, avec WhatsApp, Instagram, Facebook, Telegram, SMS, Gmail et e-mail (`core/canaux.ts`), puis le menu du téléphone. L'app ne montre que les apps installées. Un lien privé ne se propose pas sur Facebook. « Voir l'endroit » ouvre Google Maps ou Plans si l'auteur montre le point exact.
- **Envoi direct** : le message part de l'app de messagerie de l'auteur, prêt à envoyer (`core/partage.ts`). Le contact reste sur son appareil. Instagram ne laisse pas préparer un message : il est copié, à coller.
- **Répondre** : le destinataire d'une bouteille privée laisse un mot sans compte, lu par l'auteur seulement. Une réponse par appareil, vingt par bouteille. Si elle s'ouvre sur place, il faut l'avoir ouverte.
- **Jeter à nouveau** : une de ses bouteilles redevient un brouillon neuf, fichiers compris, à compléter puis à jeter au même endroit ou ailleurs. L'ancienne ne bouge pas.
- **Faire voyager** : si l'auteur a coché « Elle peut voyager », qui trouve sa bouteille en jette une autre ailleurs, avec son mot (`Api::relay`). Rien n'est recopié : les messages d'avant sont lus chez leurs auteurs à l'ouverture, et disparaissent s'ils décochent ou suppriment la leur. Leur endroit n'est jamais donné. Les apps d'avant ne montrent que le dernier mot.
- **Montrer sa trouvaille** : une image à publier, dessinée sur l'appareil (`/trouvaille`), avec seulement ce que la carte montre déjà à tous.
- **Contacts en bas de page** : `core/liens.ts`. Le lien Instagram apparaît dès que `INSTAGRAM` contient le nom du compte.
- **Garder une copie** : après un jet ou une ouverture, une fenêtre propose d'envoyer la bouteille en PDF ou en ePub à l'adresse de son choix ; le bouton reste ensuite sur la page. Le fichier est composé par le serveur (`server/lib/Souvenir.php`), avec une carte dessinée ici, car Google interdit de sortir les siennes de ses services. Pour une bouteille publique trouvée, il ne montre que le lieu que la carte montre. L'adresse n'est pas gardée, l'e-mail ne contient aucun texte de la bouteille, et les envois sont limités par personne, par adresse et par jour.
- **Le recueil de mes bouteilles** : un compte avec un mot de passe reçoit, depuis le carnet de bord, un ePub de toutes ses bouteilles jetées et trouvées, une carte par page (`server/lib/Carnet.php`). La personne choisit son style : Atlas de nuit, Parchemin ou Aquarelle. Les couvertures se montrent avec son prénom et son nombre de bouteilles ; le titre et le prénom se changent avant l'envoi. Un recueil vide a une page neutre. Le titre d'origine de chaque style est dans `Carnet::TITLES`. Il est recomposé à chaque demande : une bouteille supprimée ou bloquée n'y est plus. 300 bouteilles et 30 photos au plus.
- **Sans réseau** : la bouteille est gardée sur l'appareil avec le lieu et l'heure du dépôt, puis publiée au retour du réseau, quand le site est ouvert. Une copie demandée part après elle.

La position vient de l'appareil : une personne décidée peut la falsifier. Ne rien cacher de confidentiel.

## Un élément visible ou caché

Ce qu'aucun de ces trois réglages ne montre ne quitte le serveur qu'à l'ouverture.

| Champ | Contenu | En base |
|---|---|---|
| `shown` | liste parmi `title`, `from`, `spot`, `city`, `cover` ; `body` si tout le message est visible | `shown` |
| `files_shown` | identifiants des photos, voix et vidéos visibles | `files_shown` |
| `parts` | message entier, en passages `{ text, hidden }` | `veil`, en longueurs |

- L'auteur envoie et relit ces champs (`PUT`, `PATCH`, `GET /bottles`). La carte et `GET /b/…/fiche` donnent `parts` avec un texte vide pour un passage caché, et `files` avec les seuls fichiers visibles.
- `preview` est tiré de `parts` par le serveur, pour Google, la recherche et les apps 12 et précédentes. Si tout le message est caché, il porte l'accroche écrite à part.
- Une app qui n'envoie pas `parts` ne défait pas les choix faits ailleurs, tant qu'elle ne change ni le message ni l'aperçu.
- Calculs communs au site et à l'app : `core/voile.ts`. Écrans : `web/src/voile.ts`, `mobile/src/voile.tsx`.
- `veil` vaut NULL pour une bouteille d'avant ce choix : elle garde son affichage, et une privée s'ouvre directement.

## Organisation

| Dossier | Contenu |
|---|---|
| `core/` | Calculs et file d'attente hors ligne, en TypeScript sans dépendance |
| `web/` | Page de présentation et app web |
| `mobile/` | App iPhone (Expo), Android possible |
| `server/` | API en PHP 8.4, base MySQL (SQLite dans les tests) |
| `deploy/`, `.github/` | Vérifications et mise en ligne chez OVH |

## Développer

```sh
npm ci
npm run check
npm run build && PHP_CLI_SERVER_WORKERS=4 php -S localhost:8080 scripts/serveur.php
```

Les codes de connexion s'affichent dans la console. `BO_LOCAL_GOOGLE=<clé>` active le globe 3D, `BO_LOCAL_ROUTES=<clé>` l'itinéraire. `BO_LOCAL_BETA=1` ferme l'inscription, comme en ligne : `moderation@essai.test` a alors le code d'invitation.

`node scripts/images.mjs` refait aussi `images/partage.jpg`, montrée quand un lien est partagé. Son texte vient de `scripts/build.mjs`, le même pour toutes les bouteilles.

Le style commun au site et à l'app (couleurs, taille des titres, affichettes, animations) est dans `core/affiche.ts`, le logo dans `web/public/icone.svg`. Après un changement du logo, `node scripts/images.mjs` refait les icônes (demande Playwright). Polices Alegreya Sans, IM Fell English (noms sur la carte), Shantell Sans et Archivo (papiers « À la main » et « Affiche »), et celles du recueil (`server/lib/carnet/`) : IM Fell English, Jim Nightshade, La Belle Aurore et Reenie Beanie sous licence OFL, Homemade Apple et Special Elite sous licence Apache 2.0.

L'identité tient en cinq règles, les mêmes sur le site et dans l'app : l'océan toujours présent (la carte ou le globe) ; une feuille blanche à coins ronds posée dessus pour tout ce qui se lit et s'écrit ; le bleu #12485F pour l'en-tête et les lettres ; le jaune #ECC55C pour agir et pour la page ouverte ; le liseré jaune et bleu des cartes marines. Le jaune vif #FFE500 ne sert qu'aux bulles de guidage (`core/bulles.ts`), montrées une fois chacune et remontrées par « Comment ça marche ».

« Notre Carte » est dessinée sans service extérieur par `web/src/atlas.ts` et `web/src/map.ts` ; le globe de l'accueil par `web/src/terre.ts`. L'app montre les mêmes, dans deux pages embarquées : après un changement, `npm run carte-app` les refait (un test le vérifie). `node scripts/fonds.mjs` refait les images des océans et du globe (demande Playwright).

L'ouverture d'une bouteille est un film de 3,7 s, le même pour le site et l'app : `web/public/films/ouverture.mp4` (H.264, 720 × 1280, 30 images par seconde, sans son). Ses durées sont dans `core/ouverture.ts`, sa scène Blender dans `scripts/ouverture/` (`pip install bpy numpy scipy pillow`, puis `anim.py`, `post.py` et `film.sh`). Pour le remplacer, garder le format, les bords bleu nuit #063A4F et une dernière image jaune #FFD447 : elle se fond dans la page du message.

Photos, toutes en CC0 : houle, Ryan McGilchrist (Magdeleine) ; plage au soir, Quino Al (Unsplash) ; bouteille sur le sable, Atlantios (Pixabay). Les bouteilles en verre clair et la feuille roulée sont des images de synthèse faites pour ce projet.

## App iPhone

Tout ce que fait le site, plus une alerte à l'approche d'une bouteille et l'envoi hors ligne quand l'app est fermée, au moment choisi par iOS.

```sh
cd mobile && npm ci && npm run check
EXPO_PUBLIC_SITE=http://localhost:8080 npx expo run:ios
```

- À chaque PR qui touche l'app, « App iPhone » contrôle les types et le paquet JavaScript, sans Mac. La compilation et les essais dans un simulateur (`mobile/essai/`) se lancent seulement à la main : Actions › App iPhone › Run workflow. Les captures sont jointes au passage, 7 jours.
- « TestFlight » se lance à la main. Il lui faut une clé App Store Connect propre à cette app : `BO_ASC_KEY_P8`, `BO_ASC_KEY_ID`, `BO_ASC_ISSUER_ID`, `BO_APPLE_TEAM`, et une clé Google Maps limitée à l'app iPhone : `BO_GOOGLE_MAPS_IOS_KEY`.
- Avant chaque envoi, écrire dans `mobile/testflight/a-tester.txt` les fonctions à tester de la version. Le workflow remplit « Éléments à tester » avec l'invitation, reprise de la version précédente dans TestFlight, puis cette liste. Si le code d'invitation change, corriger le lien dans TestFlight sur la dernière version : les suivantes le reprendront. Ne jamais l'écrire dans le dépôt, qui est public.
- « Vérifier les secrets » se lance à la main : il dit si Google reconnaît encore la clé de l'iPhone et si la boîte contact@ accepte son mot de passe, sans rien afficher.
- « Fiche App Store » se lance à la main : il remplit le brouillon chez Apple avec `mobile/store/` (textes, build, images). Il ne soumet jamais l'app. Relire `fiche.json` avant.

- Un lien `/b/…` ou `/carte/…` s'ouvre dans l'app iPhone installée. Il faut `BO_APPLE_TEAM` sur le serveur et le droit « Associated Domains » sur l'identifiant de l'app, dans le compte développeur Apple.

## App Android

Même code que l'iPhone. « App Android » la compile et l'essaie dans un émulateur, seulement à la demande : poser l'étiquette `essai-android` sur la PR, ou Actions › App Android › Run workflow. Pour relancer l'essai après un nouvel envoi de code, retirer l'étiquette puis la remettre. Aucun essai mobile n'est exigé pour fusionner.

- « Google Play » se lance à la main et construit le fichier signé (`.aab`) à déposer dans la Play Console. Il reste un jour dans les artefacts, visibles de toute personne connectée à GitHub. Le numéro de version suit celui du passage. Dans une PR, il se construit avec une clé jetable.
- « Captures Google Play » prend les écrans de la fiche dans un émulateur. À la main, avec le vrai fond de carte.
- `BO_ANDROID_CLE` : la clé d'envoi, mot de passe sur la première ligne, puis le fichier PKCS12 en base64 (nom de clé `bouteille-ocean`). Google signe l'app publiée avec une autre clé, qu'il garde : une clé d'envoi perdue se remplace dans la Play Console.
- `BO_GOOGLE_MAPS_ANDROID_KEY` : clé limitée à « Maps SDK for Android » et à l'app `app.seacapsule`, avec deux empreintes SHA-1, celle de la clé d'envoi et celle de Google (Play Console, signature de l'app). Sans la seconde, la carte est vide une fois l'app installée depuis Google Play.
- Les liens `/b/…` et `/carte/…` s'ouvrent dans l'app dès que `web/public/.well-known/assetlinks.json` contient l'empreinte SHA-256 de Google. D'ici là, ils s'ouvrent dans le navigateur.
- La position en arrière-plan sert seulement à l'alerte de proximité. Google demande une explication dans l'app avant l'autorisation (`turnAlerts`), une déclaration et une courte vidéo.

## Affichages de la carte

| | Site | App |
|---|---|---|
| « Notre Carte », à l'arrivée et sans réseau | contour des côtes | contour des côtes ; sans réseau, le fond gardé par Google à moins de 30 km de large |
| « Globe 3D », au premier toucher | 3D de Google, une fois l'accord donné | la même, par la page `/globe` du site affichée dans l'app (`core/globe.ts`) |
| Itinéraire | s'ouvre dans Google Maps | plan des rues de Google, avec un bouton vers Google Maps |

**Arrivée sur une bouteille** (`core/vol.ts`) : à l'ouverture, « Notre Carte » part du monde et descend vers une bouteille encore à ouvrir, la plus proche si la position est déjà connue, sinon la dernière jetée. Une fois par visite ou par lancement, sans demander la position ni rien à Google. Le premier geste l'arrête, et « Réduire les animations » la supprime. Le globe 3D s'ouvre ensuite sur l'endroit affiché.

Google Earth ne s'intègre ni dans un site ni dans une app : le globe est la 3D de Google Maps, sans limite d'inclinaison, de zoom ni de zone. Il se prépare sous notre carte, qui reste en main jusqu'à la première image complète. Chaque globe créé compte pour un chargement « Immersive Maps » chez Google (5 000 gratuits par mois). Choisir « Notre Carte » dans le menu fait rester sur cette carte et, sur le site, retire l'accord donné à Google.

L'itinéraire de l'app vient de la Routes API : le serveur la demande avec sa propre clé (`server/lib/Trajet.php`), au plus 300 fois par jour en tout, vers la position montrée et jamais vers le vrai point d'une zone.

La carte des environs ne vient pas de Google, qui interdit de la garder hors connexion ([règles](https://developers.google.com/maps/documentation/tile/policies)). Le serveur la dessine une fois à partir des tuiles OpenStreetMap d'OpenFreeMap ([règles](https://openfreemap.org/tos/)), sans clé, puis la garde dans la table `plans`. En local, `BO_LOCAL_TUILES=1` donne une carte inventée autour de 47.4735, -3.0967.

La carte montre au plus les 5 000 bouteilles les plus récentes (`Api::MAP_MAX`). Recherche, filtres et groupes se calculent sur l'appareil (`core/recherche.ts`, `core/grappes.ts`).

La vue 3D du site compte à part chez Google (« Immersive Maps »). Elle ne se charge qu'à la demande et n'est pas retenue d'une visite à l'autre.

## Modération

- Un texte visible des autres est refusé s'il contient un lien ou un mot de `server/lib/mots-refuses.txt`. Une bouteille privée n'est pas filtrée.
- Quand l'inscription est ouverte à tous, une bouteille publique avec un fichier attend un accord avant de paraître. Pendant la bêta, elle paraît tout de suite.
- `/moderation` montre ce qui est signalé ou en attente : garder, supprimer, bloquer un compte. Un e-mail prévient à chaque fois.
- Un signalement a un motif. Une bouteille est retirée en attendant la décision si une personne l'a ouverte et donne un motif grave (trois fois par jour au plus par connexion), ou si trois personnes l'ont ouverte et signalée. Une bouteille reçue par lien secret l'est dès le premier signalement. Gardée par la modération, elle n'est plus retirée sans décision.
- L'auteur reçoit par e-mail la mesure, son motif et comment la contester. Une personne connectée qui signale reçoit la décision.
- Chacun peut bloquer une personne : les deux ne voient plus leurs bouteilles sur la carte une fois connectées. Un visiteur sans compte voit toujours la carte publique.

## Compte et connexion

- Pendant la bêta, une adresse e-mail ou un numéro de téléphone suffit pour créer un compte, puis pour y revenir (`/auth/simple`) : rien n'est vérifié, c'est un choix pour un petit cercle de proches. Quiconque connaît l'adresse ou le numéro peut donc ouvrir un tel compte, jusqu'à ce qu'il ait un mot de passe, choisi dans « Mon compte ». `users.password` vaut alors `simple`, suivi des appareils de confiance. Eux seuls peuvent supprimer le compte, y mettre un mot de passe ou déconnecter les autres : l'appareil qui a créé le compte, tant qu'il reste connecté, et ceux qui ont reçu un code par e-mail. Un compte créé avec un numéro, sans son premier appareil, passe par le contact. Trois sortes de comptes restent protégés : la modération et l'examinateur (code), ceux créés avec un code (code), ceux qui ont un mot de passe. Un numéro tient la place de l'adresse dans `users.email` et ne reçoit aucun message : un mot de passe oublié ne s'y retrouve pas. Une fois l'inscription ouverte à tous, un nouveau compte repasse par le code.
- Un code à 6 chiffres, envoyé par e-mail, permet toujours d'entrer dans un compte qui a une adresse. Il vaut 30 minutes ; redemandé, le même repart. Le mot de passe est facultatif : le gestionnaire du téléphone ou du navigateur l'enregistre et le remplit. Seule son empreinte est gardée (bcrypt, mêlée à la clé du serveur).
- Pendant la bêta, un compte se crée avec un code d'invitation, ou avec une adresse de `BO_BETA_EMAILS`. Le code est dans la base, pas dans une version : il ne périme pas, et sert jusqu'à 100 comptes. Les comptes de `BO_ADMIN_EMAILS` le partagent et le changent dans « Mon compte », sur le site et dans l'app. Le lien `/invitation/…` l'envoie sans le montrer. Il s'ouvre toujours sur le site : les versions 11 et précédentes de l'app ne le connaissent pas. Un compte créé reste ouvert quand le code change. Le lien public TestFlight se colle au même endroit sur le site : il est proposé une fois le compte créé, donc l'invitation est le seul lien à envoyer. Sans invitation, l'écran la demande ; dans les versions 12 et précédentes de l'app, un e-mail dit qu'elle manque. « Inviter mes proches » compte les demandes de code des sept derniers jours, sans adresse : codes partis, invitations manquantes, pannes d'envoi.
- Une connexion dure six mois après le dernier usage. « Mon compte » liste les appareils connectés et permet de les déconnecter. Changer de mot de passe déconnecte les autres.
- Sur le site, la connexion est dans un cookie que les scripts ne lisent pas (`web/src/session.ts`). Le serveur ne l'accepte qu'avec l'en-tête `X-BO`, qu'un autre site ne peut pas envoyer. Dans l'app, elle est dans le trousseau.
- iOS propose d'enregistrer le mot de passe dans l'app grâce au domaine associé `webcredentials`, le même droit « Associated Domains » que pour les liens.

## Textes légaux et durées

`core/textes.ts` contient les conditions, la confidentialité, les mentions légales et les motifs, pour le site et pour l'app. Changer `TERMS` ici et dans `server/lib/Api.php` redemande l'accord de chacun. Les durées annoncées sont appliquées par `Api::daily()`, lancé une fois par jour après une réponse du serveur : bouteille finie depuis un an, compte inutilisé depuis trois ans (prévenu un mois avant), signalement traité depuis un an. Le lundi, ou à la première visite de la semaine, un bilan en totaux part au contact. Il est aussi sur `/moderation`.

## Faire évoluer la base

Ajouter une étape à la fin de `Store::migrate()` et augmenter `Store::VERSION`. Une étape doit pouvoir être rejouée, et chaque nouvelle colonne être facultative ou avoir une valeur par défaut. Ne jamais modifier une étape déjà en ligne.

## Surveiller et restaurer

- « Surveiller le site » vérifie plusieurs fois par jour (GitHub retarde ou saute des passages prévus chaque heure) le site, le serveur, la base et l'envoi des e-mails, y compris un mot de passe refusé par la boîte contact@. En cas de panne, il ouvre une issue assignée au propriétaire du dépôt, puis la ferme au retour. GitHub arrête ce contrôle après 60 jours sans activité dans un dépôt public.
- OVH sauvegarde seul la base et les fichiers de l'hébergement. La restauration se fait dans l'espace client OVH.

## Mettre en ligne

- **Site et app web** : Netlify construit `dist/` à chaque arrivée sur `main` (`netlify.toml`), et un aperçu pour chaque PR.
- **API et base** : chez OVH, sur `api.bouteilleocean.com`. GitHub vérifie puis envoie le serveur, si les secrets existent.
- **Revenir en arrière** : pour le site, republier un déploiement précédent dans Netlify (Deploys, « Publish deploy »). Pour le serveur, lancer « Mettre le serveur en ligne » à la main avec le numéro d'un commit précédent. La base ne recule pas, et n'en a pas besoin : ses évolutions ne font qu'ajouter.
- Netlify relaie `/api/*` vers OVH et signe chaque demande avec `BO_PROXY_KEY`, la même valeur des deux côtés.

| Secret GitHub | Valeur |
|---|---|
| `BO_SFTP_USER`, `BO_SFTP_PASSWORD` | accès SFTP |
| `BO_DB_HOST`, `BO_DB_NAME`, `BO_DB_PASSWORD` | base MySQL (`BO_DB_USER` seulement si l'utilisateur ne porte pas le nom de la base) |
| `BO_BETA_EMAILS` | adresses admises pendant la bêta sans code d'invitation ; la laisser remplie garde l'inscription fermée |
| `BO_PROXY_KEY` | longue phrase au hasard, aussi dans les variables Netlify |
| `BO_GOOGLE_MAPS_KEY` | facultatif, clé Google limitée au domaine et à l'API « Maps JavaScript » ; sans elle, le site garde sa carte simple |
| `BO_GOOGLE_ROUTES_KEY` | facultatif, clé Google à part, limitée à « Routes API » et gardée sur le serveur ; sans elle, l'app montre la bouteille et ouvre Google Maps pour l'itinéraire |
| `BO_ADMIN_EMAILS` | adresses qui ont accès à la page `/moderation` et au code d'invitation ; sans elles, personne n'y entre |
| `BO_SMTP_PASSWORD_SEACAPSULE` | mot de passe de la boîte contact@seacapsule.app ; les e-mails partent par elle, signés, et arrivent mieux. Refusé, l'envoi simple d'OVH prend le relais et la surveillance prévient |
| `BO_SMTP_PASSWORD` | mot de passe de l'ancienne boîte contact@bouteilleocean.com, prise tant que le secret ci-dessus manque |
| `BO_APNS_KEY_P8`, `BO_APNS_KEY_ID` | facultatif, clé « Apple Push Notifications service » du compte développeur (tout le fichier .p8, et son identifiant à 10 signes) ; demande aussi « Push Notifications » sur l'identifiant com.bouteilleocean.app, avant l'envoi TestFlight |
| `BO_REVIEW_EMAIL`, `BO_REVIEW_CODE` | facultatif, compte d'essai à code fixe (6 chiffres) pour l'examen d'Apple ; à retirer après l'examen |

Ce dépôt est public : aucun secret, aucune adresse personnelle et aucune vraie bouteille n'y entrent.

Côtes et pays, y compris ceux des copies (`server/lib/copie/cotes.gz`, échelle 1:10 000 000) : Natural Earth, domaine public (pays tirés du paquet `world-atlas`, licence ISC).

Contrôler la base en ligne : lancer à la main le workflow « Contrôler la base en ligne ». Il joue un parcours complet dans une transaction toujours annulée, donc rien ne reste dans la base.

## Licence

Le code est visible, mais aucune licence n'en autorise la réutilisation : tous droits réservés, hors éléments cités plus haut avec leur propre licence.
