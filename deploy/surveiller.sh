#!/bin/bash
# Contrôle le site public et l'API. Écrit une ligne par problème, et rien si tout va bien.
SITE=${1:-https://bottle-earth.com}
page() { curl -fsS --max-time 20 --retry 3 --retry-delay 20 --retry-all-errors "$1" 2>/dev/null; }
# Page lue en entier avant la recherche : « grep -q » coupe le tuyau, et curl prendrait cela pour une panne à réessayer.
accueil=$(page "$SITE/")
grep -q "Bottle Earth" <<< "$accueil" || echo "La page d'accueil ne répond pas."
# Passe par le relais du site : la carte lit la base, donc une panne du relais, du serveur ou de la base se voit ici.
carte=$(page "$SITE/api/carte")
grep -q '"bottles"' <<< "$carte" || echo "La carte ne répond pas : relais, serveur ou base en panne."
sante=$(page "$SITE/api/health")
if ! grep -q '"ok":true' <<< "$sante"; then echo "Le serveur ne répond pas au contrôle de santé."
elif grep -q '"mail":false' <<< "$sante"; then echo "Le dernier code de connexion n'est pas parti par e-mail."; fi
# Les codes arrivent quand même, par l'envoi simple d'OVH : sans cette ligne, un mot de passe refusé ne se verrait pas.
! grep -q '"signed":false' <<< "$sante" || echo "Les e-mails partent sans signature : la boîte contact@ refuse le mot de passe (BO_SMTP_PASSWORD_BOTTLE_EARTH) ou ne répond pas. Ils arrivent plus souvent dans les indésirables."
