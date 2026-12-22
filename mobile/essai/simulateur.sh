#!/bin/bash
# Essaie l'app dans un simulateur iPhone, avec le vrai serveur du dépôt lancé en local.
# Usage : simulateur.sh <app compilée pour le simulateur>. Captures dans mobile/essai/vues.
set -euo pipefail
cd "$(dirname "$0")"
: "${RUNNER_TEMP:=$(mktemp -d)}"
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=300000
APP=$1 ECHECS= LOG=$(mktemp) RACINE=$(cd ../.. && pwd) ID=com.bouteilleocean.app
mkdir -p vues/journal
export BO_LOCAL_DB=$(mktemp -d)/base.sqlite
serveur() { (cd "$RACINE" && exec env PHP_CLI_SERVER_WORKERS=4 php -S localhost:8080 scripts/serveur.php) >> "$LOG" 2>&1 & PHP=$!; sleep 2; }
arret() { pkill -P "$PHP" 2>/dev/null || true; kill "$PHP" 2>/dev/null || true; }
trap arret EXIT

serveur
node preparer.mjs "$LOG"
UDID=$(xcrun simctl list devices available -j | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices;const l=Object.entries(d).filter(([k])=>k.includes("iOS")).flatMap(([,v])=>v).filter((x)=>/^iPhone \d+/.test(x.name));console.log(l.at(-1).udid)')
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
xcrun simctl status_bar "$UDID" override --time 9:41 --batteryLevel 100 || true
limite 600 xcrun simctl install "$UDID" "$APP"
swiftc -O lire.swift -o "$RUNNER_TEMP/lire"
lire() { xcrun simctl io "$UDID" screenshot "$1" >/dev/null 2>&1; "$RUNNER_TEMP/lire" "$1"; }
# Un flux en échec laisse son écran et son journal dans les captures ; les suivants tournent quand même.
flux() {
  local f=$1; shift
  echo "== $f"
  for n in 1 2; do
    limite 540 maestro --device "$UDID" test --debug-output "vues/journal/${f%.yaml}" --flatten-debug-output "$@" "$f" 2>&1 | tee flux.txt && return
    # Une panne de l'outil n'est pas un échec de l'app : un second essai.
    grep -qE "Unreachable|not ready in time" flux.txt || break
    echo "-- Panne de l'outil d'essai, on recommence"
  done
  ECHECS+=" $f"
  echo "-- Capture au moment de l'échec"; lire "vues/echec-${f%.yaml}.png" || true
  limite 180 maestro --device "$UDID" hierarchy > "vues/journal/${f%.yaml}-ecran.json" 2>/dev/null || true
  echo "-- Écran au moment de l'échec"; node ecran.mjs "vues/journal/${f%.yaml}-ecran.json" || true
}

xcrun simctl location "$UDID" set 48.45,-4.60
flux 1-alertes.yaml
POINT=
for n in 1 2 3 4 5 6; do
  sleep 10
  echo "-- Question d'iOS, lecture $n"; lire vues/2-question.png | tee question.txt || true
  POINT=$(awk -F'\t' '$2 == "Allow" || $2 == "Autoriser" { print $1; exit }' question.txt)
  [ -z "$POINT" ] || break
done
rm -f question.txt
flux 1a-autoriser.yaml -e POINT="${POINT:-50%,50%}"

echo "== Alerte de proximité, app en arrière-plan"
xcrun simctl launch "$UDID" com.apple.Preferences; sleep 3
xcrun simctl location "$UDID" set 48.3846,-4.4952; sleep 25
flux 1b-notification.yaml

flux 2-trouver.yaml
flux 3-connexion.yaml
CODE=$(node preparer.mjs "$LOG" code)
flux 4-ecrire.yaml -e CODE="$CODE"
arret
flux 5-hors-ligne.yaml
serveur
flux 6-retour.yaml
cp "$LOG" vues/journal/serveur.log
grep -E "\[[45][0-9]{2}\]" "$LOG" | tail -20 || true
[ -z "$ECHECS" ] || { echo "::error::Essais en échec :$ECHECS"; exit 1; }
