# Aplicația Tyto: sursa comună

Aici stă codul oficial al aplicației Tyto. Din 2026-12-09, Tyto e o aplicație Mac separată, făcută cu Electron: `/Applications/Tyto.app`, construită din acest folder. Versiunea pentru artifactul Claude rămâne ca rezervă în `index.artifact.html` și nu se mai schimbă odată cu aplicația.

## Fișierele
- `index.html`: interfața (HTML, CSS și stratul de prezentare; încarcă `./runde.js` pentru logica rundelor). Ajunge la fișiere doar prin `window.tytoFisiere`. Dacă `Sistem/cognito.db` există, Start arată și **Grile** (runde de 10, 5 variante, 1–4 corecte, tot sau nimic, corectarea fiecărei variante cu pagina; cele nesigure se văd, dar sunt în afara scorului; reveniri oferite după rundă, fără liste de scadențe), alegerea **bibliografiei** (un profil din bază, ținut în `localStorage`, limitează Dicționarul, testele, cifrele de pe Start și grilele) și **Harta de acoperire** (pe sursă, capitol și secțiune: cerințe citite, testate și confirmate, pe ranguri; butonul „Am citit” marchează cerințele unei secțiuni). Fără bază, aplicația merge ca înainte; aplicația nu creează baza.
- `runde.js`: **logica comună a rundelor**, identică pe ramurile `main` și `interfata-noua` (`index.html` și `nou.html`). Ține selecția, evaluarea, treptele, scorurile și starea rundelor pentru cele cinci moduri de Lexic și pentru Grile (inclusiv păstrarea rundei și excluderea de la închiderea automată pentru loturile pe pauză); interfețele furnizează datele și aplică scrierile prin `fisiere.js`.
- `fisiere.js`: **tot accesul la fișiere**, într-un singur loc. Interfața poate citi `Sistem/registru_apis.json`, `Sistem/lexic.json` și `Sistem/date.json`. Salvarea (`actualizeazaLexic`) ia lacătul comun cu `tyto.py` (`lexic.json.lock`), îmbină câmpurile schimbate, adună incrementele și înlocuiește lexicul prin `lexic.json.app.tmp`. Încercările cu ID stabil se adaugă în `Sistem/incercari.jsonl`. O intenție temporară în `lexic.json` permite completarea adăugării și aplicarea efectului, o singură dată, după o oprire. Registrul nou (`Sistem/cognito.db`, prin `node:sqlite` din Electron) se citește cu `citesteRegistru` și se scrie doar în trei locuri: `salveazaIncercareGrila` (încercarea, cu verdictul recalculat din variantele din bază, și starea grilei: „verificat o dată”, „confirmat la revenire”) , `salveazaRundaGrile` (runda în curs, tabelul `runde`; și `salveazaIncercareGrila` o poate scrie în aceeași tranzacție) și `marcheazaCitite` (tabelul `citiri`, doar cerințele din bibliografia aleasă). Funcțiile refuză o bază cu altă versiune de schemă decât `SCHEMA_BAZA`; o migrare nouă în `registru.py` cere și actualizarea aplicației. `preload.js` e legătura dintre el și interfață. O mutare pe altă platformă, de exemplu pe tabletă, înlocuiește doar `fisiere.js` și `preload.js`.
- `main.js`: fereastra (bara de titlu ascunsă, 1200×820), fără internet și fără ferestre noi. Fereastra se închide (și ⌘Q iese) doar după o salvare reușită; dacă salvarea eșuează sau întârzie peste 5 secunde, rămâne deschisă cu eroarea, „Încearcă din nou” și „Închide oricum”.
- `fonturi/`: Atkinson Hyperlegible și Cormorant Garamond, incluse local (licența OFL).
- `icon/Tyto.icns`: pictograma, refăcută cu `unelte/icon.cjs` (bufnița din artifact).
- `construieste.sh`: construiește `Tyto.app` și o pune în `/Applications`. Pachetele (Electron) stau în `~/.tyto-build`, în afara Cognito.
- `../Sistem/registru.py`: **registrul nou** (`Sistem/cognito.db`, SQLite, etapa 1 din `REGISTRU.md`), singurul modul Python care deschide baza: schema versionată (tabelul `meta`) cu migrări numerotate, mod WAL, comenzile pentru surse, secțiuni, cerințe, itemi, profiluri și textul OCR, verificările automate și copia bazei în `Sistem/.copii/` înainte de fiecare scriere (ultimele 50). Stă în `Sistem/`, deci nu e în acest Git (ca `tyto.py`). Vederile din bază (`profil_cerinte`, `profil_itemi`, `itemi_in_scor`, `cerinte_ranguri` și, pe profil, `profil_cerinte_ranguri`, care socotește doar itemii eligibili) țin regulile de profil și de acoperire într-un singur loc, pentru script și pentru aplicație. **Reviziile itemilor** (migrarea 3): id-ul și istoricul rămân, dar o corectare care schimbă cheia evaluării (vederea `itemi_cheie`: enunțul, tipul, răspunsul, textul și corectitudinea variantelor) face o revizie nouă în `item_revizii`; starea (`stari`) și acoperirea se socotesc doar din încercările pe revizia curentă. O corectare doar a justificării sau a paginii nu face revizie. `verifica` semnalează o cheie schimbată direct în bază, fără revizie.
- `proba_registru.json`: datele de probă ale testelor (o sursă fictivă, „Sursă de probă”, cu secțiuni, cerințe, grile și două profiluri); nu sunt date reale.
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
python3 test_registru.py                                                  # registrul nou, în foldere temporare
copie; node test_grile.cjs index.html $T                                   # Grile, bibliografia, harta de acoperire (baza de probă în copie)
node test_incercari.cjs
node test_reluare.cjs
node test_paritate.cjs index.html ../../Tyto-nou/nou.html                  # paritatea Tyto vechi ↔ Tyto nou (din Tyto-nou/: index.html nou.html)
copie; node test_lacat.cjs $T                                              # aplicația și tyto.py scriu deodată
copie; ~/.tyto-build/app/node_modules/.bin/electron test_electron.cjs $T     # aplicația Electron propriu-zisă
```
Toate rândurile trebuie să înceapă cu „OK”. Testele scriu în copia `lexic.json`, așa că refaci copia înainte de fiecare rulare. `test_tyto.cjs` și `test_neclar.cjs` folosesc chiar `fisiere.js`, cu folderul Cognito mutat pe copie. `test_paritate.cjs` verifică în foldere temporare paritatea dintre `index.html` și `nou.html` pe cele cinci moduri de Lexic și pe Grile, reluarea rundelor în ambele sensuri și păstrarea lotului pe pauză. `test_lacat.cjs` pune în copie `tyto.py`, `apis.py` și un `Harta/Harta_cunoasterii.md` gol (ca `tyto.py` să nu caute folderul real) și verifică scrierile concurente, lacătele părăsite și cele ținute prea mult. `test_registru.py` copiază `registru.py` într-un folder Cognito temporar și verifică baza (WAL, schema, migrările, copiile), comenzile și fiecare verificare refuzată, fără nicio schimbare în bază. `test_grile.cjs` face în copie o bază de probă (cu `../Sistem/registru.py --dosar` și `proba_registru.json`) și verifică grilele, profilul (Dicționarul, testul, cifrele), harta de acoperire, „Am citit”, ce se scrie în bază și închiderea cu o încercare nesalvată. `test_electron.cjs` mută pe copie toate funcțiile din `fisiere.js`, pune și el în copie baza de probă și verifică o grilă, fonturile, blocarea internetului, fișierele atinse și închiderea: normală, cu salvarea întârziată, eșuată, „Închide oricum” și ⌘Q. `test_electron.cjs` are nevoie de o sesiune grafică (pe un Mac cu ecran); fără ea, Electron se poate opri la pornire.

## Capcane cunoscute
- Fâșia de sus a ferestrei (36 px, `#drag`) mută fereastra, așa că nu pune în ea nimic de apăsat (bara `.chrome` e doar titlu).
- `localStorage` ține poziția în lot, ultima intrare și ordinea activităților pentru butonul „Continuă”. Progresul și runda în curs stau în `Sistem/lexic.json`; runda de Grile în curs stă în `Sistem/cognito.db` (tabelul `runde`, migrarea 4), cu bibliografia ei (profilul ales la începutul rundei, folosit și la salvare și la rundele următoare din același parcurs, oricare ar fi profilul ales între timp pe Start), itemii și reviziile lor, ordinea variantelor, poziția și răspunsurile, fiecare cu verdictul și eligibilitatea în scor consemnate în `incercari` (la reluare, feedbackul și scorul folosesc aceste valori, nu starea de acum a grilei), scrisă odată cu fiecare încercare. „Continuă” și „Începe grilele” (aceeași întindere și bibliografie) o reiau exact, cu ecranul de verdict dacă se răspunsese. La fiecare pornire, prima încercare conține timpii până la prima întrebare și primul răspuns, plus traseul folosit. Aplicația și `tyto.py` (comanda `rezultat`) scriu în el doar sub lacătul `lexic.json.lock`, ținut de la recitire până la scriere; fiecare are fișierul lui temporar (`lexic.json.app.tmp`, `lexic.json.py.tmp`). Un lacăt e părăsit dacă procesul lui nu mai trăiește sau dacă e mai vechi de 30 de secunde; cine așteaptă un lacăt ținut renunță după 10 secunde, fără să scrie. Regulile sunt aceleași în `fisiere.js` și în `tyto.py`: o schimbare la una se face și la cealaltă. Aplicația Mac are propriul `localStorage`, separat de cel al artifactului.
- Drumul implicit al folderului: `~/Desktop/Medicina/Cognito`.
- Pagina are o politică de securitate (CSP) care oprește orice resursă din afară; un font sau o bibliotecă nouă se pune în aplicație, nu se ia de pe internet.

## Tyto nou (ramura `interfata-noua`, INTERFATA.md)
- `nou.html`: interfața nouă (etapele 1 și 2). Împarte logica de studiu (runde, trepte, selecție, evaluare, scoruri) cu `index.html` prin modulul comun `runde.js` (identic pe ambele ramuri) și scrie prin `fisiere.js`; echivalența se verifică cu `node test_paritate.cjs index.html nou.html`.
- `fisiere.js` are în plus `adaugaSemnalare` (`Sistem/semnalari.jsonl`, `Sistem/idei.jsonl`, doar adăugare, sub lacătul `lexic.json.lock`), `citesteSemnalari` și `paginaSursa` (imaginea paginii din PDF-ul din `../Biblioteca/`, cu PDFKit prin `osascript`, ținută în `$TMPDIR/tyto-nou-pagini`). `preload.js` le dă doar când `main.js` rulează ca „Tyto nou” (numele vine din `package.json`).
- `fonturi/nou.css`: Manrope (interfața), Atkinson Hyperlegible (textul de citit: enunț, variante, justificări, Progres; fără italic) și Cormorant Garamond (doar titlurile mari), din @fontsource.
- Construirea: `./construieste-nou.sh` → `/Applications/Tyto nou.app` (identificator `ro.cognito.tyto-nou`, construită în `~/.tyto-nou-build`). Nu atinge `Tyto.app`.
- Testele: `node test_nou.cjs nou.html $T` (criteriile etapelor 1 și 2; copia trebuie să fie în /tmp, pentru că testul face `Biblioteca/` de probă alături de ea) și `~/.tyto-nou-build/app/node_modules/.bin/electron test_electron_nou.cjs $T [folder pentru capturi]`.
