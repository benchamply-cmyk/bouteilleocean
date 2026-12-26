#!/bin/bash
# Installe l'émulateur Android « essai » et l'outil d'essai sur une machine GitHub.
set -euo pipefail
# Accès à la machine virtuelle : sans lui, l'émulateur est trop lent pour servir.
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules
sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm
B="$ANDROID_HOME/cmdline-tools/latest/bin"
mkdir -p "$ANDROID_AVD_HOME"
(yes || true) | "$B/sdkmanager" --install emulator platform-tools 'system-images;android-35;google_apis;x86_64' > /dev/null
echo no | "$B/avdmanager" create avd -n essai -k 'system-images;android-35;google_apis;x86_64' -d pixel_6
"$ANDROID_HOME/emulator/emulator" -list-avds | grep -x essai
curl -fsSL https://get.maestro.mobile.dev | bash
echo "$HOME/.maestro/bin" >> "$GITHUB_PATH"
echo "$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools" | tr ':' '\n' >> "$GITHUB_PATH"
