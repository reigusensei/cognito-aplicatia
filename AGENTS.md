# Aplicația Tyto: sursa comună

Aici stă codul oficial al aplicației Tyto (`index.html`, un singur fișier: HTML, CSS și JavaScript). Aplicația pe care o folosește Andrei e un artifact Claude, instalat ca aplicație desktop din aplicația Claude; doar Claude (Octopus) o poate publica, din acest fișier.

## Cum lucrăm
- Un asistent odată (regula „Echipa” din `Protocoale/Nucleu_vX.md`). Implicit implementează Claude Code și verifică Codex; schimbările care pornesc din Corvus le implementează Codex și le verifică Claude. Claude (Octopus, din chatul proiectului) probează aplicația instalată și publică.
- Orice schimbare: modifici `index.html`, rulezi testele, salvezi în Git (dacă e pornit), îi spui lui Andrei ce s-a schimbat, cum se reproduce și ce teste au trecut; în `Echipa/Jurnal.md` scrii doar când el spune „tellhim”. Nu publica și nu schimba datele reale din `Sistem/`.
- Ce decide Andrei (aspect, funcții noi) trece prin el; regulile de studiu sunt în `Protocoale/`, istoricul în `Protocoale/Changelog_sistem.md`.

## Testele (pe o copie a datelor, niciodată pe `Sistem/`)
```
mkdir -p /tmp/tyto/Sistem && cp ../Sistem/registru_apis.json ../Sistem/lexic.json ../Sistem/date.json /tmp/tyto/Sistem/
npm i jsdom            # o dată, într-un folder de lucru în afara Cognito
node test_tyto.cjs index.html /tmp/tyto
node test_neclar.cjs index.html /tmp/tyto
```
Toate rândurile trebuie să înceapă cu „OK”. Testele scriu în copia `lexic.json`; refă copia înainte de fiecare rulare.

## Ce există doar în aplicația Claude (nu inventa altceva)
Aplicația citește și scrie fișierele prin `await claude.use("desktop")`, care dă:
- `fs.readFile(cale, "utf8")`, `fs.writeFile(cale, text, "utf8")`, `fs.rename(a, b)`, `fs.mkdir(cale, {recursive: true})` (căile pot începe cu `~/`);
- `permissions.state("full-access")`;
- `install.state()` și `install.request()` (în afara aplicației instalate);
- `app.dock.setIcon(pngDataUrl)`;
- `window.setOptions({...})`: opțiunile trebuie să rămână identice de la o pornire la alta, altfel fereastra se reîncarcă.
În teste, `claude.use` e înlocuit cu `fs` din Node. Orice funcție nouă din `claude.use` trebuie verificată de Claude înainte de publicare.

## Capcane cunoscute
- Fâșia de sus a ferestrei (36 px) mută fereastra: nimic de apăsat în ea (bara `.chrome` e doar titlu).
- `localStorage` ține doar lucruri mărunte (poziția în lot, ultima intrare); progresul stă în `Sistem/lexic.json`, scris citind din nou fișierul și înlocuind doar cheile schimbate (scriptul `tyto.py` poate scrie între timp).
- Drumul implicit al folderului: `~/Desktop/Medicina/Cognito`.
