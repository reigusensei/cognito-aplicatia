# Aplicația Tyto: sursa comună

Aici stă codul oficial al aplicației Tyto. Din 2026-12-09, Tyto e o aplicație Mac separată, făcută cu Electron: `/Applications/Tyto.app`, construită din acest folder. Versiunea pentru artifactul Claude rămâne ca rezervă în `index.artifact.html` și nu se mai schimbă odată cu aplicația.

## Fișierele
- `index.html`: interfața (HTML, CSS și JavaScript, un singur fișier). Ajunge la fișiere doar prin `window.tytoFisiere`.
- `fisiere.js`: **tot accesul la fișiere**, într-un singur loc. Citește doar `Sistem/registru_apis.json`, `Sistem/lexic.json` și `Sistem/date.json` și scrie doar `Sistem/lexic.json` (prin `lexic.json.tmp`, apoi redenumire). `preload.js` e legătura dintre el și interfață. O mutare pe altă platformă, de exemplu pe tabletă, înlocuiește doar `fisiere.js` și `preload.js`.
- `main.js`: fereastra (bara de titlu ascunsă, 1200×820), fără internet și fără ferestre noi. La închidere așteaptă să se termine scrierea în `lexic.json`.
- `fonturi/`: Atkinson Hyperlegible și Cormorant Garamond, incluse local (licența OFL).
- `icon/Tyto.icns`: pictograma, refăcută cu `unelte/icon.cjs` (bufnița din artifact).
- `construieste.sh`: construiește `Tyto.app` și o pune în `/Applications`. Pachetele (Electron) stau în `~/.tyto-build`, în afara Cognito.
- `index.artifact.html`: rezerva, versiunea artifactului. Merge doar în aplicația Claude, prin `claude.use("desktop")`.

## Cum lucrăm
- Un asistent odată (regula „Echipa” din `Protocoale/Nucleu_vX.md`). Implicit implementează Claude Code și verifică Codex; schimbările care pornesc din Corvus le implementează Codex și le verifică Claude.
- Orice schimbare: modifici sursa, rulezi testele, salvezi în Git (dacă e pornit), îi spui lui Andrei ce s-a schimbat, cum se reproduce și ce teste au trecut. În `Echipa/Jurnal.md` scrii doar când el spune „tellhim”. Nu schimba datele reale din `Sistem/`.
- Ce decide Andrei (aspect, funcții noi) trece prin el. Regulile de studiu sunt în `Protocoale/`, iar istoricul în `Protocoale/Changelog_sistem.md`.

## Node și construirea
Node.js e instalat local, în `~/.local/node` (fără Homebrew). Pune-l în PATH în fiecare terminal:
```
export PATH="$HOME/.local/node/bin:$PATH"
./construieste.sh                      # construiește și instalează în /Applications/Tyto.app
./construieste.sh --fara-instalare     # doar construiește, în ~/.tyto-build/app/out
```

## Testele (pe o copie a datelor, niciodată pe `Sistem/`)
```
export PATH="$HOME/.local/node/bin:$PATH"
mkdir -p ~/.tyto-build/lucru && (cd ~/.tyto-build/lucru && npm i jsdom)     # o dată, în afara Cognito
export NODE_PATH=~/.tyto-build/lucru/node_modules
T=/tmp/tyto; copie() { rm -rf $T && mkdir -p $T/Sistem && cp ../Sistem/registru_apis.json ../Sistem/lexic.json ../Sistem/date.json $T/Sistem/; }
copie; node test_tyto.cjs index.html $T
copie; node test_neclar.cjs index.html $T
copie; ~/.tyto-build/app/node_modules/.bin/electron test_electron.cjs $T     # aplicația Electron propriu-zisă
```
Toate rândurile trebuie să înceapă cu „OK”. Testele scriu în copia `lexic.json`, așa că refaci copia înainte de fiecare rulare. `test_tyto.cjs` și `test_neclar.cjs` folosesc chiar `fisiere.js`, cu folderul Cognito mutat pe copie. `test_electron.cjs` pornește `main.js` și verifică fonturile, blocarea internetului, fișierele atinse și răspunsul salvat la închiderea ferestrei.

## Capcane cunoscute
- Fâșia de sus a ferestrei (36 px, `#drag`) mută fereastra, așa că nu pune în ea nimic de apăsat (bara `.chrome` e doar titlu).
- `localStorage` ține doar lucruri mărunte (poziția în lot, ultima intrare); progresul stă în `Sistem/lexic.json`. Scrierea citește din nou fișierul și înlocuiește doar cheile schimbate, pentru că scriptul `tyto.py` poate scrie între timp. Aplicația Mac are propriul `localStorage`, separat de cel al artifactului.
- Drumul implicit al folderului: `~/Desktop/Medicina/Cognito`.
- Pagina are o politică de securitate (CSP) care oprește orice resursă din afară; un font sau o bibliotecă nouă se pune în aplicație, nu se ia de pe internet.
