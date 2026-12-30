# État de Bouteille Ocean (30/12/2026)

Source de vérité pour l'état et le reste à faire. Décisions : `docs/DECISIONS.md`.

## En ligne
- **Site et serveur** : à jour de la PR 51, base en version 10, bêta fermée (inscription sur invitation).
- **iPhone** : TestFlight 12, à jour de la PR 51, reçue par Apple le 30/12 ; pas encore essayée sur un téléphone. Elle ajoute à la 11 le mode nuit (49), l'invitation (50) et les onglets lisibles (51).
- **Android** : rien de publié. « Google Play » a échoué le 30/12 : `BO_ANDROID_CLE` ou `BO_GOOGLE_MAPS_ANDROID_KEY` manque.
- **App Store** : brouillon non soumis, rempli le 26/12, donc avec les anciens textes et images.

## Étapes
1. **En cours** : essais de la version 12, puis d'un petit cercle de proches invités par code, sur iPhone et Android.
2. **Ensuite, quand Ben le décide** : ouverture à tous, publication sur l'App Store et Google Play.

## PR en attente, à ne pas fusionner sans Ben
- **53**, ouverture à tous : elle agit sur le serveur, donc dès la fusion et pour toutes les versions de l'app. Elle contient aussi les visuels Instagram. Conditions à remplir : dans la PR.
- **46**, téléphone, Google et Apple : version suivante du compte. Elle prend la base en version 11.

## Pièges connus
- **Ouvrir l'inscription à tous** : vider `BO_BETA_EMAILS` ne l'ouvre pas, cela bloque la mise en ligne (`deploy/make-config.php` l'exige). C'est l'objet de la PR 53.
- **« Fiche App Store »** : `mobile/store/fiche.json` vise la build 9, et le programme refuse de remplacer des images déjà présentes. À régler avant de le lancer.
- **OdyssAI** s'appuiera sur cette API à partir de mi-février 2027 (sa PR 155) : connexion, brouillons, envoi de fichiers, trace, et le lien `bouteilleocean://ecrire/<id>`. Les changer peut la casser.

## Reste à faire
| Tâche | Qui |
|---|---|
| Essayer TestFlight 12 sur iPhone : onglets, volet, jeter et surligner, itinéraire, 3D, mot de passe, mode nuit, mode avion, blocage d'une personne. La trace attend les premiers envois d'OdyssAI | Ben |
| Partager le code d'invitation, et voir un premier proche créer son compte | Ben |
| Secrets Android, puis premier dépôt dans la Play Console | Ben |
| Relecture des textes légaux avant l'ouverture au public | Juriste, choisi par Ben |
| Retirer `BO_REVIEW_EMAIL` et `BO_REVIEW_CODE` après l'examen d'Apple | Ben |
| Android, jeter sans réseau puis publier au retour : pas vérifié. Le balayage de l'essai du 30/12 était bloqué par la carte ; corrigé dans la PR 51, pas relancé. Relire et ouvrir sur place sans réseau marchent | Claude, avec l'accord de Ben pour l'essai |
| Fiche App Store : images de la nouvelle version, bonne build, remplacement des images | Claude |
| `assetlinks.json`, quand l'empreinte SHA-256 de Google est connue | Claude |
