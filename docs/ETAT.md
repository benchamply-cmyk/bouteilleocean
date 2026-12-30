# État de Bouteille Ocean (30/12/2026)

Source de vérité pour l'état et le reste à faire. Décisions : `docs/DECISIONS.md`.

## En ligne
- **Site et serveur** : à jour de la PR 50, base en version 10, bêta fermée.
- **iPhone** : TestFlight 11, à jour de la PR 48. Il lui manque le mode nuit (49) et l'invitation (50) ; ses onglets se lisent mal, corrigé par la PR 51.
- **Android** : rien de publié. « Google Play » a échoué le 30/12 : `BO_ANDROID_CLE` ou `BO_GOOGLE_MAPS_ANDROID_KEY` manque.
- **App Store** : brouillon non soumis, rempli le 26/12, donc avec les anciens textes et images.

## Pièges connus
- **Ouvrir l'inscription à tous** : vider `BO_BETA_EMAILS` ne l'ouvre pas, cela bloque la mise en ligne (`deploy/make-config.php` l'exige). Il faut une PR.
- **« Fiche App Store »** : `mobile/store/fiche.json` vise la build 9, et le programme refuse de remplacer des images déjà présentes. À régler avant de le lancer.
- **OdyssAI** s'appuiera sur cette API à partir de mi-février 2027 (sa PR 155) : connexion, brouillons, envoi de fichiers, trace, et le lien `bouteilleocean://ecrire/<id>`. Les changer peut la casser.

## Reste à faire
| Tâche | Qui |
|---|---|
| Revoir la PR 51 à l'écran, puis TestFlight 12 | Ben |
| Essayer sur iPhone : itinéraire, 3D, mot de passe, mode nuit, trace | Ben |
| Secrets Android, puis premier dépôt dans la Play Console | Ben |
| Relecture des textes légaux avant l'ouverture au public | Juriste, choisi par Ben |
| Retirer `BO_REVIEW_EMAIL` et `BO_REVIEW_CODE` après l'examen d'Apple | Ben |
| Essai Android : « hors ligne » et « retour » en échec, à revoir avec la PR 51 | Claude |
| Fiche App Store : images de la nouvelle version, bonne build, remplacement des images | Claude |
| `assetlinks.json`, quand l'empreinte SHA-256 de Google est connue | Claude |
| Prévoir l'ouverture au public dans `make-config.php` | Claude |
