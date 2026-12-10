#!/bin/zsh
# Construiește Tyto.app din sursele din acest folder și o pune în /Applications.
# Pachetele (Electron) stau în ~/.tyto-build, în afara Cognito. Nu atinge Sistem/.
# Rulare: ./construieste.sh            (sau: ./construieste.sh --fara-instalare)
set -euo pipefail
export PATH="$HOME/.local/node/bin:$PATH"
SRC="$(cd "$(dirname "$0")" && pwd)"
B="${TYTO_BUILD_DIR:-$HOME/.tyto-build/app}"

mkdir -p "$B"
cp "$SRC/package.json" "$B/package.json"
cd "$B"
npm install --no-fund --no-audit --loglevel=error

# sursele aplicației, fără teste și unelte
rm -rf "$B/src" && mkdir -p "$B/src"
cp "$SRC"/{package.json,main.js,preload.js,fisiere.js,runde.js,index.html} "$B/src/"
cp -R "$SRC/fonturi" "$B/src/fonturi"

[ -f "$SRC/icon/Tyto.icns" ] || "$B/node_modules/.bin/electron" "$SRC/unelte/icon.cjs"

EV="$(node -p 'require("./node_modules/electron/package.json").version')"
arhiva_locala=()
if [ -n "${TYTO_ELECTRON_ZIP_DIR:-}" ]; then
  arhiva_locala=(--electron-zip-dir="$TYTO_ELECTRON_ZIP_DIR")
fi
"$B/node_modules/.bin/electron-packager" "$B/src" Tyto \
  --platform=darwin --arch=arm64 --electron-version="$EV" \
  --icon="$SRC/icon/Tyto.icns" --app-bundle-id=ro.cognito.tyto \
  --app-category-type=public.app-category.education \
  --asar --no-prune --out="$B/out" --overwrite --quiet "${arhiva_locala[@]}"

APP="$B/out/Tyto-darwin-arm64/Tyto.app"
codesign --force --deep --sign - "$APP"
codesign --verify --deep "$APP"
echo "construit: $APP"

if [ "${1:-}" != "--fara-instalare" ]; then
  rm -rf /Applications/Tyto.app
  ditto "$APP" /Applications/Tyto.app
  echo "instalat: /Applications/Tyto.app"
fi
