#!/bin/bash
# Essaie l'app dans un simulateur iPhone, avec le vrai serveur du dépôt lancé en local.
# Usage : simulateur.sh <app compilée pour le simulateur>. Captures dans mobile/essai/vues.
set -euo pipefail
cd "$(dirname "$0")"
APP=$1 LOG=$(mktemp) RACINE=$(cd ../.. && pwd) ID=com.bouteilleocean.app
mkdir -p vues
export BO_LOCAL_DB=$(mktemp -d)/base.sqlite
serveur() { (cd "$RACINE" && exec env PHP_CLI_SERVER_WORKERS=4 php -S localhost:8080 scripts/serveur.php) >> "$LOG" 2>&1 & PHP=$!; sleep 2; }
arret() { pkill -P "$PHP" 2>/dev/null || true; kill "$PHP" 2>/dev/null || true; }
trap arret EXIT

serveur
node preparer.mjs "$LOG"
UDID=$(xcrun simctl list devices available -j | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices;const l=Object.entries(d).filter(([k])=>k.includes("iOS")).flatMap(([,v])=>v).filter((x)=>/^iPhone \d+/.test(x.name));console.log(l.at(-1).udid)')
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b
xcrun simctl status_bar "$UDID" override --time 9:41 --batteryLevel 100 || true
xcrun simctl install "$UDID" "$APP"
flux() { echo "== $1"; local f=$1; shift; maestro --device "$UDID" test "$@" "$f"; }

xcrun simctl location "$UDID" set 48.45,-4.60
flux 1-alertes.yaml

echo "== Alerte de proximité, app en arrière-plan"
xcrun simctl launch "$UDID" com.apple.Preferences; sleep 3
xcrun simctl location "$UDID" set 48.3846,-4.4952; sleep 25
xcrun simctl io "$UDID" screenshot vues/3-notification.png

flux 2-trouver.yaml
flux 3-connexion.yaml
CODE=$(node preparer.mjs "$LOG" code)
flux 4-ecrire.yaml -e CODE="$CODE"
arret
flux 5-hors-ligne.yaml
serveur
flux 6-retour.yaml
