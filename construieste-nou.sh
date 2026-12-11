#!/bin/zsh
# Construiește „Tyto nou.app” (interfața nouă, INTERFATA.md) din acest folder și o pune în /Applications.
# E separată de Tyto.app: alt nume, alt identificator (ro.cognito.tyto-nou), deci alt localStorage, și alt folder de construcție
# (~/.tyto-nou-build). Citește și scrie aceleași date prin același fisiere.js, cu același lacăt. Nu atinge Tyto.app și nici Sistem/.
# Rulare: ./construieste-nou.sh            (sau: ./construieste-nou.sh --fara-instalare)
set -euo pipefail
export PATH="$HOME/.local/node/bin:$PATH"
SRC="$(cd "$(dirname "$0")" && pwd)"
B="${TYTO_NOU_BUILD_DIR:-$HOME/.tyto-nou-build/app}"
case "$B" in "$HOME/.tyto-build"|"$HOME/.tyto-build/"*) echo "folderul de construcție al lui Tyto nou nu poate fi ~/.tyto-build" >&2; exit 1;; esac

mkdir -p "$B"
cp "$SRC/package.json" "$B/package.json"
cd "$B"
npm install --no-fund --no-audit --loglevel=error

# sursele aplicației: interfața nouă (nou.html) devine index.html; package.json primește numele „Tyto nou”
rm -rf "$B/src" && mkdir -p "$B/src"
cp "$SRC"/{main.js,preload.js,fisiere.js,runde.js} "$B/src/"
cp "$SRC/nou.html" "$B/src/index.html"
node -e 'const fs=require("fs"),p=JSON.parse(fs.readFileSync(process.argv[1]));p.name="tyto-nou";p.productName="Tyto nou";p.description="Tyto nou: interfața nouă (INTERFATA.md), pe aceleași date.";fs.writeFileSync(process.argv[2],JSON.stringify(p,null,2))' "$SRC/package.json" "$B/src/package.json"
mkdir -p "$B/src/fonturi" && cp "$SRC"/fonturi/{nou.css,manrope-*.woff2,cormorant-garamond-latin*-500-*.woff2,cormorant-garamond-latin*-600-*.woff2,atkinson-hyperlegible-latin*-normal.woff2,OFL-Manrope.txt,OFL-Cormorant-Garamond.txt,OFL-Atkinson-Hyperlegible.txt} "$B/src/fonturi/"

[ -f "$SRC/icon/Tyto.icns" ] || "$B/node_modules/.bin/electron" "$SRC/unelte/icon.cjs"

EV="$(node -p 'require("./node_modules/electron/package.json").version')"
arhiva_locala=()
if [ -n "${TYTO_ELECTRON_ZIP_DIR:-}" ]; then
  arhiva_locala=(--electron-zip-dir="$TYTO_ELECTRON_ZIP_DIR")
fi
"$B/node_modules/.bin/electron-packager" "$B/src" "Tyto nou" \
  --platform=darwin --arch=arm64 --electron-version="$EV" \
  --icon="$SRC/icon/Tyto.icns" --app-bundle-id=ro.cognito.tyto-nou \
  --app-category-type=public.app-category.education \
  --asar --no-prune --out="$B/out" --overwrite --quiet "${arhiva_locala[@]}"

APP="$B/out/Tyto nou-darwin-arm64/Tyto nou.app"
codesign --force --deep --sign - "$APP"
codesign --verify --deep "$APP"
echo "construit: $APP"

if [ "${1:-}" != "--fara-instalare" ]; then
  rm -rf "/Applications/Tyto nou.app"
  ditto "$APP" "/Applications/Tyto nou.app"
  echo "instalat: /Applications/Tyto nou.app"
fi
