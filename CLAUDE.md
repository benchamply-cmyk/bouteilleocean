# Bouteille Ocean

Site, app iPhone et Android, et API de bouteilleocean.com. Le fonctionnement complet est dans `README.md` : lire la partie concernée avant de modifier.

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
- **Textes** : le français et l'anglais (`core/anglais.ts`) changent ensemble.

## Lancés à la main, par Ben

TestFlight, Google Play, Fiche App Store, essais dans un simulateur ou un émulateur.

## Documentation

Un changement de fonctionnement met à jour `README.md` dans la même PR.
