# Cognito: specificația interfeței

Scrisă de Octopus (Claude) pe 10 decembrie 2026, din propunerea mea, din propunerea lui GPT (Echipa/Jurnal.md, „Atlasul Tyto · feedback”) și din ce a cerut Andrei. Prototipurile de referință sunt în `Aplicatia/prototip/`: `atlas.html` pentru stil, iar `hartie.html` și `octopus-hartie.html` arată ce s-a respins.

## 1. Pentru ce e aplicația

Andrei citește un material o singură dată, apoi se testează. Ordinea sarcinilor, după frecvență:

1. se testează: Grile, Piese, Definiții, Cifre, Nume, Liste;
2. caută un termen în timpul testului;
3. vede ce-i lipsește și unde greșește, ca să aleagă pe ce se testează;
4. adaugă un material după ce l-a citit (rar);
5. setări (foarte rar).

Interfața costă cel mai puțin la sarcina 1 și cel mai mult la 5.

## 2. Principiile (fiecare regulă de mai jos decurge din ele)

- **Efort zero în jurul învățării, efort real în întrebare.** Navigarea, căutarea și reluarea sunt fără frecare. Întrebarea nu dă indicii pe care nu le cere treapta.
- **O singură acțiune principală pe ecran**, mare și mereu în același loc (legile lui Fitts și Hick).
- **Nimic nu se pierde.** O căutare, o fereastră sau o trecere în alt ecran nu șterge bifele, verdictul sau poziția în rundă. Revenirea te duce exact unde erai.
- **Recunoaștere, nu amintire.** Nicio informație nu e disponibilă doar la trecerea mouse-ului. Pe tabletă n-ar exista.
- **Răspuns imediat** la fiecare acțiune: sub 0,1 s pentru stări vizuale, sub 0,4 s pentru schimbări de ecran.
- **Comportamentul unei aplicații de Mac:** bară laterală, ⌘K, scurtături, gesturi de trackpad.
- **Fără tehnici de captare:** fără serii de zile, puncte, confetti, notificări sau liste de scadențe.
- **Decorul stă în ramă:** detaliile de atlas apar pe Start, în Progres și la tranziții. Ecranul de test e aproape gol.

## 3. Cum se construiește, fără risc

- Ramura Git `interfata-noua`. Aplicația actuală rămâne neatinsă și folosibilă.
- A doua aplicație, **Cognito** (fost „Tyto nou”; alt nume și alt identificator de aplicație în `construieste.sh`), care citește și scrie **aceleași date** prin **același** `fisiere.js`, cu același lacăt.
- **Formatele datelor nu se schimbă.** Logica existentă (runde, trepte, verdicte, încercări, selecție, registru) se păstrează și se mută în module reutilizate. Se rescrie doar stratul de interfață.
- **Construcția merge pe etape** (§8). După fiecare etapă: testele vechi trec, testele noi ale etapei trec, revizia lui GPT, apoi proba lui Andrei.
- Când toate etapele sunt gata și Andrei e de acord, Cognito (fost „Tyto nou”) devine aplicația principală.

## 4. Structura

**Bara laterală:** Start · Teste · Progres · Dicționar · Bibliotecă. Jos: Semnalări (cu numărul celor deschise) și Setări.

**Bara de sus:** calea curentă (de exemplu „Progres / Pașcanu / cap. I / Meioza”), căutarea ⌘K și butoanele „Nu-mi place” și „Idee”.

**Peste tot:**
- **⌘K:** caută cerințe, termeni, secțiuni și pagini („p. 17”). Enter duce acolo. Dacă ești în test, termenul se deschide peste test (§5.2).
- **⌘⇧N „Nu-mi place”** (cu prioritate) și **⌘⇧I „Idee”:** o fereastră mică cu o frază. Contextul se completează singur. Se salvează în `Sistem/semnalari.jsonl` și `Sistem/idei.jsonl` (§7).
- **⌘[ sau Esc:** înapoi, pe stiva de navigare. Esc închide întâi fereastra deschisă, dacă există.
- **Bibliografia activă** (profilul) se alege pe Start și se vede în calea din bara de sus.

## 5. Ecranele

### 5.1 Start
- Titlul bibliografiei active și schimbarea ei (de exemplu „Genetică, capitolul 1 Pașcanu” sau „Genetică, examen LP”).
- **Un singur buton principal: „Testează-mă” (Enter).** Dacă există o rundă începută, o reia exact de unde a rămas. Altfel construiește o rundă după logica de selecție existentă, pe bibliografia activă.
- Sub el, trei variante mai mici: **Doar greșelile** · **Alege secțiunea** (deschide Progres în modul de alegere) · **Toată bibliografia**.
- O linie despre ultima sesiune (de exemplu „ieri: 12 grile, 9 complete; greșeala frecventă: SCE ↔ crossing over”).
- Fără hartă pe Start.

### 5.2 Teste
- Filele modurilor: **Grile · Piese · Definiții · Cifre · Nume · Liste**, cu treptele existente.
- Ecranul întrebării conține doar: calea scurtă, rangul sau treapta, enunțul, variantele sau câmpul de scris, progresul rundei (segmente subțiri) și butonul principal. Tastele A–E bifează, Enter verifică, iar după verdict Enter trece la următoarea.
- **După verdict:**
  - fiecare variantă își arată verdictul (corectă, greșită, lipsea) și justificarea cu pagina, sub ea;
  - **„Vezi pagina”** deschide panoul sursei din dreapta, cu imaginea paginii reale din `Biblioteca/` și justificarea afișată deasupra. Panoul nu ocupă loc înainte de răspuns;
  - termenii din justificare sunt legături care deschid fișa termenului peste test;
  - „Neclar” și „Nu-mi place” rămân la îndemână.
- **Căutarea în timpul testului** (⌘K sau clic pe un termen) deschide o fereastră peste test, nu alt ecran. Esc o închide și ești exact unde erai: aceleași bife, același verdict, aceeași poziție.
- **Sfârșitul rundei:** un rezumat scurt (complete și greșite, cu legături spre fiecare greșeală) și un singur pas următor propus.

### 5.3 Progres
Două vederi ale aceleiași ierarhii, comutate dintr-un buton: **Listă** și **Atlas**. Oricare ar fi alese, deschid aceleași cerințe și duc la același „Testează aici”.

**Nivelurile:** bibliografie → capitol → zonă (secțiunile de nivel 1, de exemplu Cromozomii, Mitoza, Meioza, Fecundarea) → secțiune → cerință.

- **Lista:** rânduri care se deschid în arbore, fiecare cu starea (câte cerințe din câte, verificate o dată, confirmate la revenire) și cu „Testează aici”. E traseul principal pe tabletă.
- **Atlasul:**
  - la nivelul capitolului se văd doar **zonele**, ca 4–5 regiuni mari, cu nume și cu o schiță tehnică discretă. Fără stelele cerințelor;
  - clic pe o zonă: harta se apropie lin, apar secțiunile și cerințele ei, iar calea de înapoi e vizibilă;
  - **stelele:** neatinsă (contur întrerupt), verificată o dată (punct de cerneală), confirmată la revenire (stea de sanguină);
  - fiecare stea are eticheta vizibilă la apropiere. Nicio informație nu stă doar la trecerea mouse-ului;
  - **examenul** e destinația, la nivelul bibliografiei, cu drumul parcurs;
  - **gesturi:** două degete pe trackpad mută harta, ciupitul face zoom, dublu clic apropie, iar clicul doar alege. Busola readuce vederea întregului nivel. La prima deschidere, un rând discret arată gesturile, apoi nu mai apare.
- **Panoul din dreapta** (pentru elementul ales): textul cerinței, pagina, termenii legați, grilele pe ranguri, starea și butoanele **„Testează aici”** și **„Vezi pagina”**.
- **Stările sunt reale**, citite din `cognito.db` (`stari`). Fără stări demonstrative în aplicație.

### 5.4 Dicționar
- O singură coloană de citire: căutarea sus, lista sub ea, iar la alegere intrarea se deschide pe loc.
- **Intrarea, la deschidere:** termenul și definiția scurtă (glosa). Atât.
- **„Mai mult”** deschide: descompunerea, originea, sursa (cu „Vezi pagina”), **vecinii de sens**, capcanele și **„Apare în”** (cerințele și termenii unde e folosit, fiecare cu legătură și cu „Testează pe acestea”).
- Aceeași fișă e și fereastra deschisă peste test.

### 5.5 Bibliotecă
- Cărțile bibliografiei active, cu starea fiecăreia: importat (ce capitole), de importat, fără text (scanat). Progresul e pe cerințele fiecărei cărți.
- **„Adaugă material”** nu importă din aplicație, pentru că importul îl fac agenții. Butonul copiază cererea gata scrisă pentru Claude Code („Material: Pascanu 2005, capitolul N”) și arată unde se lipește.

### 5.6 Semnalări
- Lista semnalărilor și a ideilor, fiecare cu contextul și starea (deschisă, rezolvată în versiunea X). Andrei doar le citește. Starea o scrie Octopus.

## 6. Sistemul vizual

- **Paleta (tema de zi):**
  - fundal #ECE7DB;
  - harta #F3EFE5;
  - panouri #FAF8F2 și #F6F2E9;
  - cerneală #1E2228 (textul);
  - text secundar #6B6862;
  - linii subțiri rgba(30,34,40,.11) și .2;
  - sanguină #A3472B (accent: starea confirmată, verdictul, drumul spre examen);
  - alamă #9C7A43 (doar pe instrumente).
- **Tema de noapte** vine mai târziu. Culorile se definesc de la început ca variabile, ca să se poată adăuga fără a reface ecranele.
- **Fonturile, incluse local în `fonturi/`:** Manrope (interfața, 400/500/600) și Cormorant Garamond (titluri, termeni în dicționar, enunțuri, adnotări pe hartă). Fără fonturi de mână.
- **Instrumentele de progres:** un arc gradat de sextant pentru cât s-a acoperit (capitol, zonă, secțiune). Fără roți dințate și fără cadrane rotunde de ceas.
- **Detaliile de atlas** (gradații, semne de colț, gravura discretă a zonei) apar doar pe Start, în Progres și pe hartă. Niciodată în ecranul de test.
- **Mișcarea:** 150–250 ms pentru interfață. Singura mișcare lungă e apropierea hărții când intri într-o zonă (~0,8 s). Se respectă setarea macOS „Reduce motion”.
- **Contrastul:** textul principal trece de raportul 7:1 față de fundal, iar cel secundar de 4,5:1. Ținta de clic are cel puțin 32 px.

## 7. Date noi

`Sistem/semnalari.jsonl` și `Sistem/idei.jsonl`, scrise numai prin `fisiere.js`, cu lacătul comun. Aplicația doar adaugă linii la sfârșit:

```
{"id": "...", "la": "2026-12-10T10:12:00+02:00", "text": "...",
 "context": {"ecran": "teste", "mod": "grile", "item": "pascanu2005:c1:g042",
             "cerinta": null, "profil": "...", "runda": "..."},
 "stare": "deschisa"}
```

Starea o schimbă doar Octopus (`rezolvata`, cu versiunea).

## 8. Etapele

Fiecare etapă e folosibilă singură și are criterii de acceptare verificate prin teste jsdom pe copii.

1. **Rama.** Bara laterală, bara de sus, ⌘K, ⌘⇧N și ⌘⇧I cu scrierea în `semnalari.jsonl` și `idei.jsonl`, stiva de navigare, Start cu „Testează-mă” și cele trei variante.
   *Acceptare:* Enter pe Start pornește sau reia runda; o semnalare apare în fișier cu contextul corect; Esc și ⌘[ duc înapoi pe drumul parcurs.
2. **Teste.** Toate modurile în noul ecran, verdictul cu justificări, panoul sursei cu pagina reală, fișa termenului peste test.
   *Acceptare:* în mijlocul unei grile bifate, deschizi un termen, îl închizi, deschizi pagina, o închizi, și bifele, verdictul și poziția sunt identice; o rundă întreruptă se reia exact.
3. **Progres.** Lista și Atlasul pe niveluri, cu stări reale, panoul elementului ales și „Testează aici”.
   *Acceptare:* aceeași cerință aleasă în Listă și în Atlas deschide același panou; „Testează aici” pe o secțiune pune în rundă doar itemii ei; gesturile de trackpad funcționează (verificare fizică făcută de Andrei).
4. **Dicționar** într-o singură coloană, cu „Mai mult”, „Apare în” și vecinii de sens.
5. **Bibliotecă și Semnalări.**

## 9. Ce nu se face

- Informație disponibilă doar la trecerea mouse-ului.
- Stări demonstrative în aplicație.
- Mai mult de o acțiune principală pe ecran.
- Pierderea stării la navigare.
- Decor în ecranul de test.
- Serii de zile, puncte, recompense, notificări, liste de scadențe.
- Imagini anatomice sau histologice generate în exerciții.
- Schimbarea formatelor de date existente.
