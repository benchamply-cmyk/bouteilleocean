# Bouteille Ocean

Site, app iPhone et Android, et API de bouteilleocean.com. **À lire d'abord** : `docs/ETAT.md` (où on en est, pièges connus) et `docs/DECISIONS.md` (ce qui est décidé). Le fonctionnement est dans `README.md` : lire la partie concernée avant de modifier.

## Avant d'envoyer

- `npm ci`, puis `npm run check` : types, tests, serveur PHP et build. GitHub rejoue ces contrôles, et le serveur sur MySQL.
- Si `mobile/` ou `core/` change : `cd mobile && npm ci && npm run check`.
- Une branche et une PR par sujet. Pas de fusion sans « GO MERGE » de Ben : une arrivée sur `main` publie le site et le serveur.

## Règles à ne pas casser

- **Dépôt public** : aucun secret, aucune adresse personnelle, aucune vraie bouteille.
- **Partie cachée et vrai point d'une bouteille** : le serveur ne les donne qu'à la distance choisie par l'auteur. Ne jamais les ajouter à une réponse publique, à un lien partagé, à une page Google ou à un journal.
- **Base** : ajouter une étape à la fin de `Store::migrate()` et augmenter `Store::VERSION`. L'étape se rejoue sans dégât, et une nouvelle colonne est facultative ou a une valeur par défaut. Ne jamais modifier une étape déjà en ligne.
- **Site et app** : ce qui est commun va dans `core/`, sans dépendance. Une app déjà installée doit continuer à marcher avec le nouveau serveur.
- **Conditions d'utilisation** : changer `TERMS` se fait dans `core/textes.ts` et dans `server/lib/Api.php`, et redemande l'accord de chacun. Demander à Ben avant.
- **OdyssAI** utilisera l'API de connexion, de brouillon, de fichiers et de trace, et le lien `bouteilleocean://ecrire/<id>` : ne pas les changer sans vérifier sa PR 155.
- **Textes** : le français et l'anglais (`core/anglais.ts`) changent ensemble.

## Seulement avec l'accord de Ben

TestFlight, Google Play, Fiche App Store, essais dans un simulateur ou un émulateur : un accord vaut pour un seul lancement.

Les PR en attente listées dans `docs/ETAT.md` ne se fusionnent pas sans lui. La PR 53 ouvre l'inscription à tous dès sa fusion.

## Documentation

- Un changement de fonctionnement met à jour `README.md` dans la même PR.
- Une décision de Ben s'écrit dans `docs/DECISIONS.md`. Si elle en remplace une, marquer l'ancienne « remplacée par NNN ».
- `docs/ETAT.md` se met à jour dans la même PR. Une tâche faite en sort.
