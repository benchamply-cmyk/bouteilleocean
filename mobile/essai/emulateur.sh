#!/bin/bash
# Démarre l'app dans un émulateur Android, avec le vrai serveur du dépôt : la carte, puis une bouteille ouverte sur place.
# Usage : emulateur.sh <app.apk>. Il faut un émulateur nommé « essai ».
set -euo pipefail
APK=$(realpath "$1")
cd "$(dirname "$0")"
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=180000
LOG=$(mktemp) RACINE=$(cd ../.. && pwd) ECHECS=
export BO_LOCAL_DB=$(mktemp -d)/base.sqlite
mkdir -p vues/journal
(cd "$RACINE" && exec env PHP_CLI_SERVER_WORKERS=4 php -S localhost:8080 scripts/serveur.php) >> "$LOG" 2>&1 & PHP=$!
node -e 'require("http").createServer((q, r) => setTimeout(() => r.end("ok"), 8000)).listen(8099)' & PAUSE=$!
emulator -avd essai -no-window -no-audio -no-boot-anim -no-snapshot -partition-size 4096 -gpu swiftshader_indirect > vues/journal/emulateur.log 2>&1 & EMU=$!
GEO=
fin() {
  local code=$?
  kill $GEO $PHP $PAUSE $EMU 2>/dev/null || true
  # Sans émulateur, rien d'autre n'explique l'échec : son journal est montré ici.
  [ $code = 0 ] || { echo "-- Fin du journal de l'émulateur"; tail -25 vues/journal/emulateur.log; }
}
trap fin EXIT
sleep 5
kill -0 $EMU 2>/dev/null || { echo '::error::L'\''émulateur ne démarre pas'; exit 1; }
node preparer.mjs "$LOG"
timeout 300 adb wait-for-device
timeout 300 bash -c 'until [ "$(adb shell getprop sys.boot_completed | tr -d "\r")" = 1 ]; do sleep 3; done'
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb reverse tcp:8080 tcp:8080
timeout 180 adb install -r "$APK"
flux() {
  echo "== $1"
  timeout 600 maestro test --debug-output "vues/journal/${1%.yaml}" --flatten-debug-output "$1" && return
  ECHECS+=" $1"
  adb exec-out screencap -p > "vues/echec-${1%.yaml}.png" || true
}
# Longitude d'abord. Répétée : l'émulateur n'annonce une position qu'au moment où il la reçoit.
while true; do adb emu geo fix -4.4952 48.3846 > /dev/null 2>&1 || true; sleep 2; done & GEO=$!
flux 1-carte.yaml
flux 2-trouver.yaml
adb logcat -d -b crash > vues/journal/pannes.log || true
if grep -q com.bouteilleocean.app vues/journal/pannes.log; then ECHECS+=" arret-de-l-app"; head -60 vues/journal/pannes.log; fi
[ -z "$ECHECS" ] || { echo "::error::Échecs :$ECHECS"; exit 1; }
