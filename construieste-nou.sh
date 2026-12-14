#!/bin/zsh
# Construiește „Cognito.app” (aplicația de studiu, interfața din INTERFATA.md; fost „Tyto nou”) din acest folder și o pune în /Applications.
# E separată de Tyto.app: alt nume, alt identificator (ro.cognito.app), deci alt localStorage, și alt folder de construcție.
# Citește și scrie aceleași date prin același fisiere.js, cu același lacăt. Nu atinge Tyto.app și nici Sistem/.
# Rulare: ./construieste-nou.sh            (sau: ./construieste-nou.sh --fara-instalare)
set -euo pipefail
export PATH="$HOME/.local/node/bin:$PATH"
SRC="$(cd "$(dirname "$0")" && pwd)"
# Folderul de construcție rămâne ~/.tyto-nou-build/app și după redenumirea în Cognito: are deja modulele și Electronul
# descărcate, iar fără rețea un folder nou n-ar mai putea fi umplut.
B="${TYTO_NOU_BUILD_DIR:-$HOME/.tyto-nou-build/app}"
case "$B" in "$HOME/.tyto-build"|"$HOME/.tyto-build/"*) echo "folderul de construcție al lui Cognito nu poate fi ~/.tyto-build" >&2; exit 1;; esac

mkdir -p "$B"
cp "$SRC/package.json" "$B/package.json"
cd "$B"
npm install --no-fund --no-audit --loglevel=error

# sursele aplicației: interfața nouă (nou.html) devine index.html; package.json primește numele „Cognito”
rm -rf "$B/src" && mkdir -p "$B/src"
cp "$SRC"/{main.js,preload.js,fisiere.js,runde.js} "$B/src/"
cp "$SRC/nou.html" "$B/src/index.html"
node -e 'const fs=require("fs"),p=JSON.parse(fs.readFileSync(process.argv[1]));p.name="cognito";p.productName="Cognito";p.description="Cognito: aplicația de studiu (INTERFATA.md), pe aceleași date.";fs.writeFileSync(process.argv[2],JSON.stringify(p,null,2))' "$SRC/package.json" "$B/src/package.json"
mkdir -p "$B/src/fonturi" && cp "$SRC"/fonturi/{nou.css,manrope-*.woff2,cormorant-garamond-latin*-500-*.woff2,cormorant-garamond-latin*-600-*.woff2,atkinson-hyperlegible-latin*-normal.woff2,OFL-Manrope.txt,OFL-Cormorant-Garamond.txt,OFL-Atkinson-Hyperlegible.txt} "$B/src/fonturi/"

[ -f "$SRC/icon/Tyto.icns" ] || "$B/node_modules/.bin/electron" "$SRC/unelte/icon.cjs"

EV="$(node -p 'require("./node_modules/electron/package.json").version')"
arhiva_locala=()
if [ -n "${TYTO_ELECTRON_ZIP_DIR:-}" ]; then
  arhiva_locala=(--electron-zip-dir="$TYTO_ELECTRON_ZIP_DIR")
fi
"$B/node_modules/.bin/electron-packager" "$B/src" "Cognito" \
  --platform=darwin --arch=arm64 --electron-version="$EV" \
  --icon="$SRC/icon/Tyto.icns" --app-bundle-id=ro.cognito.app \
  --app-category-type=public.app-category.education \
  --asar --no-prune --out="$B/out" --overwrite --quiet "${arhiva_locala[@]}"

APP="$B/out/Cognito-darwin-arm64/Cognito.app"
codesign --force --deep --sign - "$APP"
codesign --verify --deep "$APP"
echo "construit: $APP"

if [ "${1:-}" != "--fara-instalare" ]; then
  rm -rf "/Applications/Cognito.app"
  ditto "$APP" "/Applications/Cognito.app"
  echo "instalat: /Applications/Cognito.app"
fi
