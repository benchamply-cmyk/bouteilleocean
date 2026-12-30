# Générateur de visuels Instagram

Fabrique les images, stories et vidéos de Bouteille Ocean à partir d'un seul fichier de textes. Le dépôt est public : aucune date de publication, aucune vraie bouteille et aucune position n'entrent ici.

## Lancer

```bash
node social/rendre.mjs images            # tout ce qui est fixe
node social/rendre.mjs planches R01 R02  # images clés d'une vidéo, pour relire vite
node social/rendre.mjs videos R01        # la vidéo finale, avec le son
node social/rendre.mjs tout
```

Il faut Node, Playwright avec Chromium, ffmpeg, et Python avec numpy. Le résultat va dans `social/sortie/`, qui reste hors de Git. Une ligne d'alerte s'affiche si un texte déborde.

## Fichiers

| Fichier | Rôle |
|---|---|
| `contenu.mjs` | Textes, scènes, légendes, mots-dièse et textes alternatifs. C'est le seul à modifier d'habitude |
| `scene.js`, `style.css` | Dessin et animation |
| `son.py` | Son de mer et tintements, entièrement synthétiques, donc sans droits |
| `rendre.mjs` | Fabrication des fichiers |

## Codes et tailles

| Code | Quoi | Taille |
|---|---|---|
| R01 à R12 | Vidéos et leurs couvertures | 1080 × 1920, 30 images par seconde |
| C01 à C08 | Carrousels | 1080 × 1440 |
| A01 à A12 | Affiches | 1080 × 1440 |
| S01 à S12 | Fonds de story, avec la place de l'autocollant | 1080 × 1920 |
| M1 à M4 | Modèles : bouteille de la semaine, mot laissé, journal de bord, trouvée | 1080 × 1440 |

## Faire une nouvelle publication

1. Dans `contenu.mjs`, copier l'entrée la plus proche et changer son code.
2. Écrire le texte : une idée par image, 8 mots au plus pour la première.
3. Rendre avec `planches` ou `images`, relire, puis rendre la vidéo.

Les modèles M1 à M4 acceptent `photo: 'chemin/de/la/photo.jpg'` à la place du fond.

## Règles

- Une lettre inventée porte la mention « Exemple ».
- Une histoire vraie cite sa source dans la légende.
- Un mot laissé par quelqu'un ne se publie qu'avec son accord.
- Jamais plus de 5 mots-dièse. Le texte alternatif est obligatoire.
- Ne jamais montrer une vraie bouteille jetée à l'eau.
