#!/bin/bash
# Démarre l'app dans un émulateur Android, avec le vrai serveur du dépôt : la carte, une bouteille ouverte sur place, une autre jetée, et l'app sans réseau.
# « captures » prend à la place les écrans de la fiche Google Play, avec des bouteilles inventées.
# Usage : emulateur.sh <app.apk> [captures]. Il faut un émulateur nommé « essai ».
set -euo pipefail
APK=$(realpath "$1")
cd "$(dirname "$0")"
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=180000
LOG=$(mktemp) RACINE=$(cd ../.. && pwd) ECHECS=
export BO_LOCAL_DB=$(mktemp -d)/base.sqlite
mkdir -p vues/journal
(cd "$RACINE" && exec env PHP_CLI_SERVER_WORKERS=4 php -S 127.0.0.1:8080 scripts/serveur.php) >> "$LOG" 2>&1 & PHP=$!
node -e 'require("http").createServer((q, r) => setTimeout(() => r.end("ok"), 8000)).listen(8099)' & PAUSE=$!
emulator -avd essai -no-window -no-audio -no-boot-anim -no-snapshot -partition-size 4096 -memory 4096 -cores 4 -gpu swiftshader_indirect > vues/journal/emulateur.log 2>&1 & EMU=$!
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
DONNEES=preparer.mjs
[ "${2:-}" != captures ] || DONNEES=captures-donnees.mjs
node "$DONNEES" "$LOG"
timeout 300 adb wait-for-device
timeout 300 bash -c 'until [ "$(adb shell getprop sys.boot_completed | tr -d "\r")" = 1 ]; do sleep 3; done'
# « L'application ne répond pas » : au démarrage, ce message d'Android couvrirait l'écran.
adb shell settings put global hide_error_dialogs 1
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb reverse tcp:8080 tcp:8080
timeout 180 adb install -r "$APK"
# Petite image dans le journal, pour voir l'écran sans télécharger les captures.
image() {
  [ -f "$1" ] || return 0
  echo "-- Image $1"
  php -r '$i=imagescale(imagecreatefrompng($argv[1]),300); imagejpeg($i,"php://stdout",45);' "$1" | base64 -w 0 || true
  echo
}
flux() {
  local f=$1; shift
  echo "== $f"
  timeout "${DUREE:-600}" maestro test -e APP_ID=com.bottleearth.app --debug-output "vues/journal/${f%.yaml}" --flatten-debug-output "$@" "$f" && return
  set -- "$f"
  ECHECS+=" $1"
  adb exec-out screencap -p > "vues/echec-${1%.yaml}.png" || true
  # De quoi comprendre sans télécharger les captures : textes à l'écran, messages de l'app, demandes reçues, petite image.
  echo '-- Textes à l'\''écran'
  { adb exec-out uiautomator dump /dev/tty | grep -oE '(text|content-desc)="[^"]+"' | sort -u | head -60; } || true
  echo "-- Journal de l'app"
  { adb logcat -d | grep -v ' Maestro ' | grep -E 'ReactNativeJS|AndroidRuntime|ANR in|FATAL|Google Maps|Google Android Maps' | tail -40 | cut -c1-300; } || true
  echo '-- Serveur'
  tail -15 "$LOG" | cut -c1-200
  image "vues/echec-${1%.yaml}.png"
}
# Longitude d'abord. Répétée : l'émulateur n'annonce une position qu'au moment où il la reçoit.
ici() {
  [ -z "$GEO" ] || kill "$GEO" 2>/dev/null || true
  while true; do adb emu geo fix "$1" "$2" > /dev/null 2>&1 || true; sleep 2; done & GEO=$!
}
if [ "${2:-}" = captures ]; then
  # Barre du haut propre : 9 h 41, Wi-Fi et batterie pleins, sans notification.
  demo() { adb shell am broadcast -a com.android.systemui.demo "$@" > /dev/null; }
  adb shell settings put global sysui_demo_allowed 1
  # Le correcteur, en anglais, souligne en rouge le français des captures.
  adb shell settings put secure spell_checker_enabled 0
  demo -e command enter
  demo -e command clock -e hhmm 0941
  demo -e command battery -e level 100 -e plugged false
  demo -e command network -e wifi show -e level 4 -e fully true
  demo -e command network -e mobile hide
  demo -e command notifications -e visible false
  # À 1 km du phare inventé : deux indices sur trois sont dévoilés.
  ici -4.6910 48.4300
  DUREE=1200 flux captures-1.yaml
  ici -3.2316 47.3102
  sleep 5
  flux captures-2.yaml -e CODE="$(node preparer.mjs "$LOG" code)"
  adb reverse --remove tcp:8080
  flux captures-3.yaml
  echo '-- Ce que dit Google de la clé'
  adb logcat -d | grep -E 'Google Maps Android API' | sed -E 's/AIza[A-Za-z0-9_-]+/(clé)/g' | sort -u -k6 | head -12 | cut -c1-250 || true
  for f in $(find . -name 'store-*.png' -o -name 'echec-*.png' | sort); do
    echo "::group::Capture $(basename "$f" .png)"
    php -r 'imagejpeg(imagecreatefrompng($argv[1]),"php://stdout",92);' "$f" | base64 -w 1000; echo; echo '::endgroup::'
  done
  [ -z "$ECHECS" ] || { echo "::error::Captures en échec :$ECHECS"; exit 1; }
  exit 0
fi
ici -4.4952 48.3846
flux 1-carte.yaml
flux 2-trouver.yaml
# Le parcours d'un proche : se connecter, jeter, puis se servir de l'app sans réseau et le retrouver.
flux 3-connexion.yaml
flux 4a-jeter.yaml -e CODE="$(node preparer.mjs "$LOG" code)"
adb reverse --remove tcp:8080
flux 5-hors-ligne.yaml
ici -4.352 47.837
flux 5a-sur-place.yaml
adb reverse tcp:8080 tcp:8080
flux 6-retour.yaml
flux 6a-ouverte.yaml
adb shell cmd uimode night yes || true
sleep 4
adb exec-out screencap -p > vues/14-nuit.png || true
# Selon sa version, Maestro range les captures ici ou dans son journal.
for v in 0-accueil 1-carte 1b-affichages 4-bouteille 5-trouvee 6-mot-de-passe 6-ecrire 8-lieu 8b-avant-de-jeter 9-partie 10-attente 10a-cotes 10d-guide 11-miennes 12-carnet-de-bord 13-ouverte-apres-coup 14-nuit; do
  f=$(find . -name "$v.png" | head -1); image "${f:-$v.png}"; [ -n "$f" ] || echo "Capture absente : $v"
done
# Une clé refusée laisse la carte vide : Google le dit ici.
adb logcat -d | grep -E 'Google Maps|Google Android Maps' | sort -u -k6 | head -20 | cut -c1-300 || true
adb logcat -d -b crash > vues/journal/pannes.log || true
if grep -q com.bottleearth.app vues/journal/pannes.log; then ECHECS+=" arret-de-l-app"; head -60 vues/journal/pannes.log; fi
[ -z "$ECHECS" ] || { echo "::error::Échecs :$ECHECS"; exit 1; }
