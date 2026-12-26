#!/bin/bash
# Essaie l'app dans un simulateur iPhone, avec le vrai serveur du dépôt lancé en local.
# Usage : simulateur.sh <app compilée pour le simulateur> [alertes | captures]. Captures dans mobile/essai/vues.
# « alertes » essaie seulement l'alerte à 300 m, sur iOS 26 : les simulateurs iOS 27 ne savent pas surveiller une zone.
# « captures » prend les écrans de la fiche App Store, sur le plus grand iPhone.
set -euo pipefail
cd "$(dirname "$0")"
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=300000
APP=$1 ECHECS= LOG=$(mktemp) RACINE=$(cd ../.. && pwd) ID=com.bouteilleocean.app
mkdir -p vues/journal
export BO_LOCAL_DB=$(mktemp -d)/base.sqlite
serveur() { (cd "$RACINE" && exec env PHP_CLI_SERVER_WORKERS=4 php -S localhost:8080 scripts/serveur.php) >> "$LOG" 2>&1 & PHP=$!; sleep 2; }
arret() { pkill -P "$PHP" 2>/dev/null || true; kill "$PHP" 2>/dev/null || true; }
node -e 'require("http").createServer((q, r) => setTimeout(() => r.end("ok"), 8000)).listen(8099)' & PAUSE=$!
trap 'arret; kill $PAUSE' EXIT

serveur
MODELE='^iPhone \d+' DONNEES=preparer.mjs
[ "${2:-}" != captures ] || { MODELE='^iPhone \d+ Pro Max$' DONNEES=captures-donnees.mjs; }
export MODELE
node "$DONNEES" "$LOG"
UDID=$(xcrun simctl list devices available -j | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices;const l=Object.entries(d).filter(([k])=>k.includes("iOS")).flatMap(([,v])=>v).filter((x)=>new RegExp(process.env.MODELE).test(x.name));console.log(l.at(-1).udid)')
# Le simulateur se fige parfois au démarrage : chaque commande longue a une limite, et le démarrage trois essais.
limite() { perl -e 'alarm shift; exec @ARGV or exit 127' "$@"; }
demarrer() {
  for n in 1 2 3; do
    echo "== Démarrage du simulateur, essai $n"
    limite 60 xcrun simctl boot "$UDID" || true
    limite 420 xcrun simctl bootstatus "$UDID" && return
    limite 60 xcrun simctl shutdown "$UDID" || true
    [ -z "${CI:-}" ] || killall -9 com.apple.CoreSimulator.CoreSimulatorService || true
    sleep 5
  done
  echo "::error::Le simulateur ne démarre pas"; exit 1
}
demarrer
# iPhone en français pour la fiche App Store : noms de pays de la carte, clavier et correcteur.
if [ "${2:-}" = captures ]; then
  xcrun simctl spawn "$UDID" defaults write 'Apple Global Domain' AppleLanguages -array fr-FR
  xcrun simctl spawn "$UDID" defaults write 'Apple Global Domain' AppleLocale fr_FR
  xcrun simctl spawn "$UDID" defaults write 'Apple Global Domain' AppleKeyboards -array 'fr_FR@sw=AZERTY-French;hw=Automatic'
  limite 60 xcrun simctl shutdown "$UDID" || true
  demarrer
fi
xcrun simctl status_bar "$UDID" override --time 9:41 --batteryLevel 100 || true
limite 600 xcrun simctl install "$UDID" "$APP"
# Un flux en échec laisse son écran et son journal dans les captures ; les suivants tournent quand même.
flux() {
  local f=$1; shift
  echo "== $f"
  for n in 1 2; do
    limite "${DUREE:-540}" maestro --device "$UDID" test --debug-output "vues/journal/${f%.yaml}" --flatten-debug-output "$@" "$f" 2>&1 | tee flux.txt && return
    # Une panne de l'outil n'est pas un échec de l'app : un second essai. Un vrai échec s'écrit FAILED ; sans ce mot, l'outil s'est arrêté seul.
    grep -qE "Unreachable|not ready in time" flux.txt || ! grep -q FAILED flux.txt || break
    echo "-- Panne de l'outil d'essai, on recommence"
  done
  ECHECS+=" $f"
  xcrun simctl io "$UDID" screenshot "vues/echec-${f%.yaml}.png" || true
  limite 180 maestro --device "$UDID" hierarchy > "vues/journal/${f%.yaml}-ecran.json" 2>/dev/null || true
  echo "-- Écran au moment de l'échec"; node ecran.mjs "vues/journal/${f%.yaml}-ecran.json" || true
}

if [ "${2:-}" = captures ]; then
  xcrun simctl status_bar "$UDID" override --time 9:41 --batteryState discharging --batteryLevel 100 --cellularMode active --cellularBars 4 --wifiBars 3 || true
  # À 1 km du phare inventé : deux indices sur trois sont dévoilés.
  xcrun simctl location "$UDID" set 48.4300,-4.6910
  DUREE=1200 flux captures-1.yaml
  echo "== Ce que dit Google de la clé"
  limite 180 xcrun simctl spawn "$UDID" log show --last 15m --info --style compact --predicate 'process == "BouteilleOcean" AND (eventMessage CONTAINS[c] "google" OR eventMessage CONTAINS[c] "authoriz" OR eventMessage CONTAINS[c] "gmscore")' 2>/dev/null | sed -E 's/AIza[A-Za-z0-9_-]+/(clé)/g' | cut -c1-300 | sort -u -k3 | tail -30 || true
  xcrun simctl location "$UDID" set 47.3102,-3.2316
  flux captures-2.yaml -e CODE="$(node preparer.mjs "$LOG" code)"
  arret
  flux captures-3.yaml
  # Taille réelle, sans transparence : App Store Connect les accepte telles quelles.
  for f in $(find vues -name 'store-*.png' | sort); do
    sips -s format jpeg -s formatOptions 92 "$f" --out reduite.jpg > /dev/null; sips -g pixelWidth -g pixelHeight reduite.jpg
    echo "::group::Capture $(basename "$f" .png)"; base64 -i reduite.jpg | fold -w 1000; echo; echo "::endgroup::"
  done
  for f in $ECHECS; do sips -s format jpeg -s formatOptions 55 -Z 900 "vues/echec-${f%.yaml}.png" --out reduite.jpg > /dev/null || continue; echo "::group::Capture echec-${f%.yaml}"; base64 -i reduite.jpg | fold -w 1000; echo; echo "::endgroup::"; done
  [ -z "$ECHECS" ] || { echo "::error::Captures en échec :$ECHECS"; exit 1; }
  exit 0
fi
xcrun simctl location "$UDID" set 48.45,-4.60
flux 1-carte.yaml
if [ "${2:-}" = alertes ]; then
  flux 1-alertes.yaml
  sleep 60
  flux 1a-autoriser.yaml

  echo "== Alerte de proximité, app en arrière-plan"
  xcrun simctl launch "$UDID" com.apple.Preferences; sleep 3
  # Un vrai trajet de 4 km en 40 s : un saut d'un point à l'autre ne réveille pas toujours les zones d'iOS.
  xcrun simctl location "$UDID" start --speed=100 --interval=1 48.41,-4.53 48.3846,-4.4952; sleep 45
  xcrun simctl location "$UDID" set 48.3846,-4.4952; sleep 30
  xcrun simctl io "$UDID" screenshot vues/3-arrivee.png || true
  # La preuve est dans le journal d'iOS : l'app, en arrière-plan, a bien fait paraître une notification à l'arrivée.
  limite 150 xcrun simctl spawn "$UDID" log show --last 5m --info --style compact --predicate 'eventMessage CONTAINS "com.bouteilleocean.app" AND (process == "locationd" OR process == "SpringBoard")' > vues/journal/ios.log 2>&1 || true
  if grep "Posting notification id.*com.bouteilleocean.app" vues/journal/ios.log | cut -c1-200; then echo "-- Alerte reçue"
  else ECHECS+=" alerte-300-m"; grep -iE "fence|notif" vues/journal/ios.log | cut -c1-260 | tail -80 || true; fi
  # Le texte se lit dans le centre de notifications, qui ne s'ouvre pas à tous les coups.
  flux 1b-notification.yaml
else
  # Sur place, à côté du phare.
  xcrun simctl location "$UDID" set 48.3846,-4.4952
  flux 2-trouver.yaml
  flux 3-connexion.yaml
  CODE=$(node preparer.mjs "$LOG" code)
  flux 4-ecrire.yaml -e CODE="$CODE"
  arret
  flux 5-hors-ligne.yaml
  # Toujours sans serveur : relire une bouteille, puis en ouvrir une autre sur place, dans sa zone approximative.
  xcrun simctl location "$UDID" set 47.837,-4.352
  flux 5a-sur-place.yaml
  serveur
  flux 6-retour.yaml
  flux 6a-ouverte.yaml
fi
cp "$LOG" vues/journal/serveur.log
grep -E "\[[45][0-9]{2}\]" "$LOG" | tail -20 || true
# Captures réduites dans le journal, pour les relire là où l'artefact ne se télécharge pas.
for v in 1-carte 1b-affichages 1c-satellite 10a-cotes 10e-pres-de-moi 10d-guide $(for f in $ECHECS; do echo "echec-${f%.yaml}"; done); do
  f=$(find . -name "$v.png" | head -1)
  [ -n "$f" ] || { echo "Pas de capture $v"; continue; }
  sips -s format jpeg -s formatOptions 55 -Z 900 "$f" --out reduite.jpg || continue
  echo "::group::Capture $v"; base64 -i reduite.jpg | fold -w 180; echo; echo "::endgroup::"
done
[ -z "$ECHECS" ] || { echo "::error::Essais en échec :$ECHECS"; exit 1; }
