# Registrul nou (SQLite): proiectul
Scris de Octopus (Claude), 2026-12-09, după decizia lui Andrei. Implementarea: Claude Code, verificarea: Codex (GPT) și Octopus. Reguli: `Protocoale/Nucleu_vX.md` §3 (Sursa), `Protocoale/Sistem_echipa.md` (Progresul pe bibliografie), `Protocoale/Tyto_vX.md` §2–§3, `Protocoale/Principii_invatare.md`.

## De ce
Volumul crește (zeci de materiale, cărți de referință, grile pe ranguri, încercări). Fișierele JSON de azi (`registru_apis.json`, `date.json`, `lexic.json`) nu au legături între surse, pagini, cerințe și itemi, se scriu întregi la fiecare schimbare și devin greu de verificat. Un singur fișier SQLite (`Sistem/cognito.db`) dă: legături verificabile, scrieri sigure (tranzacții), căutare rapidă (index de text), fără server și fără cost.

## Ce intră în prima etapă (doar ce nu există încă)
Lucrurile noi se creează direct în baza de date; nimic din ce există nu se mută în această etapă.

| Tabel | Ce ține | Câmpuri principale |
|---|---|---|
| `surse` | cărțile, cursurile, prezentările | id stabil, fișierul din Biblioteca (drum relativ), autor, titlu, an, ediția, felul (facultate / referință), limba, are text (OCR da/nu) |
| `sectiuni` | cuprinsul fiecărei surse | id, sursa, părintele (capitol → subcapitol), titlul, pagina tipărită de început și de sfârșit, decalajul față de PDF (sau pagina PDF), ordinea |
| `cerinte` | lista finită de cerințe verificabile ale unei secțiuni (`Sistem_echipa.md`, „Progresul pe bibliografie”) | id, secțiunea, pagina, textul cerinței (o afirmație scurtă), tipul (definiție, mecanism, valoare, listă, excepție…), legătura opțională spre un element din dicționar |
| `itemi` | grilele și datele noi | id stabil, cerința (sau cerințele), rangul (D, C, B, A, S), tipul (grilă, valoare, nume, listă…), familia (id-ul cerinței + numărul), enunțul, variantele (5, cu verdictul, justificarea și pagina fiecăreia), starea (nesigur / verificat de celălalt model / exclus), cine l-a generat și cine l-a verificat |
| `profiluri` | bibliografiile de examen | id, numele (de ex. „Genetică, examen LP”), lista de surse cu intervalele de pagini sau secțiunile, regulile de punctaj la simulare |
| `incercari` | (mutate din `incercari.jsonl` când aplicația trece pe baza de date) | id stabil, itemul, modul, rangul, treapta, răspunsul, verdictul, indiciul, data, timpul, traseul |
| `stari` | starea fiecărui item pentru Andrei | itemul, „verificat o dată” (data), „confirmat la revenire” (data), ultima încercare, numărul de greșeli |
| `explicatii` | (migrarea 5, sarcina 39) explicația pentru student a fiecărei grile; sursa rămâne `Lucru/explicatii/*.json` | grila, „de ce”, „capcana”, revizia grilei pe care a fost scrisă; nu schimbă grila |

Plus un index de text (FTS5) peste textul OCR al secțiunilor, pentru căutare și pentru comparația la import.

## Ce rămâne neschimbat în prima etapă
- `registru_apis.json` (dicționarul) și `date.json` (banca de date) rămân sursa lor; `apis.py` și `tyto.py` lucrează ca acum. Baza nouă le referă prin id-urile lor (de ex. `t:meioza`, `gen-lp12-3-04`).
- `lexic.json` rămâne progresul de la Lexic (Piese, Definiții); aplicația scrie în continuare cu lacătul comun.

## Etapa a doua (după proba pe Genetică)
Mutarea dicționarului și a băncii în baza de date, cu exporturi JSON pentru chaturi și scripturi, ca nimeni să nu depindă de formatul intern; apoi trecerea aplicației și a lui `tyto.py` pe aceleași tabele. Fiecare pas cu teste înainte și după, pe o copie, și cu verificarea că numărul de elemente, itemi și stări e identic.

## Reguli de implementare
- Un singur modul de acces (în aplicație `fisiere.js`, în scripturi un modul Python comun); nimeni altcineva nu deschide baza direct.
- Mod WAL și tranzacții; scrierile scurte; aceeași regulă „un asistent odată”.
- Id-uri stabile, care nu se schimbă la corectare; nimic nu se șterge fizic, se marchează (exclus, înlocuit de).
- Copie automată a bazei înainte de fiecare scriere a unui script (ca azi în `Sistem/.copii/`), plus copia de siguranță a întregului folder (Time Machine, recomandat).
- Schema versionată (tabel `meta` cu versiunea) și migrări numerotate.
- Testele rulează doar pe copii; `Sistem/` real nu se atinge la teste.

## Prima probă
Capitolul 1 din `Pascanu 2005 - Aplicatii practice in genetica umana.pdf` (OCR făcut; cifrele verificate pe imaginea paginii): sursa și secțiunile lui, cerințele, itemii D–B cu familiile pornite cu o grilă pe cerință, profilul „Genetică, examen LP” și harta de acoperire în aplicație. Criteriul de reușită: Andrei trimite capitolul, începe direct, poate relua și vede ce îi mai lipsește pentru examen.
