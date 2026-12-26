#!/bin/bash
# Donne la clé d'envoi à Gradle, pour signer l'app Android. Usage : signature.sh <dossier de travail> ; lit CLE (première ligne : mot de passe, suite : clé PKCS12 en base64).
# Sans CLE, fabrique une clé jetable : l'app se construit et se vérifie, mais Google Play la refuserait.
set -euo pipefail
umask 077
P12="$1/envoi.p12"
if [ -n "${CLE:-}" ]; then
  MDP=$(head -1 <<< "$CLE" | tr -d '\r ')
  echo "::add-mask::$MDP"
  tail -n +2 <<< "$CLE" | tr -d '\r\n ' | base64 -d > "$P12"
else
  MDP=jetable-$RANDOM$RANDOM
  keytool -genkeypair -storetype PKCS12 -keystore "$P12" -storepass "$MDP" -alias bouteille-ocean -keyalg RSA -keysize 2048 -validity 2 -dname 'CN=Essai' 2> /dev/null
  echo "Clé jetable : app non publiable."
fi
export MDP
keytool -list -keystore "$P12" -storepass:env MDP -alias bouteille-ocean > /dev/null || { echo "::error::BO_ANDROID_CLE est illisible : la recoller en entier."; exit 1; }
# Empreintes publiques : elles servent à limiter la clé Google Maps et à relier les liens du site à l'app.
keytool -list -v -keystore "$P12" -storepass:env MDP -alias bouteille-ocean | grep -E 'SHA1:|SHA256:' | tee "$1/empreintes.txt"
mkdir -p "$HOME/.gradle"
cat >> "$HOME/.gradle/gradle.properties" <<FIN
android.injected.signing.store.file=$P12
android.injected.signing.store.password=$MDP
android.injected.signing.key.alias=bouteille-ocean
android.injected.signing.key.password=$MDP
FIN
