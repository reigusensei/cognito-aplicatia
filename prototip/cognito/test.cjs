// Proba prototipului Cognito (sarcinile 263 și 264), cu jsdom, ca test_nou.cjs:
//   export PATH="$HOME/.local/node/bin:$PATH"; export NODE_PATH=~/.tyto-build/lucru/node_modules
//   node test.cjs /tmp/copie/Sistem/cognito.db [sămânța]      (TOATE=1 compară toate cifrele, nu trei la întâmplare)
// Baza dată e copia din care s-a făcut index.html; se deschide doar pentru citire.
"use strict";
const fs = require("fs");
const path = require("path");
const {JSDOM, VirtualConsole} = require("jsdom");
const {DatabaseSync} = require("node:sqlite");

const [, , DB, SAMANTA] = process.argv;
if (!DB || !fs.existsSync(DB) || fs.realpathSync(DB).includes("/Cognito/Sistem/")) { console.log("FAIL dă copia bazei (nu Sistem/ real)"); process.exit(1); }
const AICI = __dirname, HTML = path.join(AICI, "index.html");
const rez = [];
const ok = (n, c, info) => rez.push(`${c ? "OK  " : "FAIL"} ${n}${info != null && info !== "" ? " — " + String(info).replace(/\s+/g, " ").slice(0, 300) : ""}`);
const db = new DatabaseSync(DB, {readOnly: true});
const sql = (q, ...p) => db.prepare(q).all(...p).map(r => ({...r}));
const unu = (q, ...p) => Object.values(sql(q, ...p)[0])[0];

// --- sursele: fără albastru/cyan, fără rețea, contrastul, mărimea textului
const surse = ["stil.css", "app.js", "sablon.html"].map(f => fs.readFileSync(path.join(AICI, f), "utf8")).join("\n");
const hex = [...surse.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)].map(m => m[1].length === 3 ? m[1].replace(/./g, c => c + c) : m[1]);
const rgbs = [...surse.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)].map(m => [+m[1], +m[2], +m[3]]);
const nuanta = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; if (d < 0.08) return null;
  const h = M === r ? 60 * (((g - b) / d) % 6) : M === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4); return (h + 360) % 360; };
const albastre = [...hex.map(h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16)]), ...rgbs].filter(c => { const h = nuanta(c); return h != null && h > 160 && h < 270; });
ok("fără albastru și fără cyan în culori", !albastre.length && !/\b(blue|cyan|aqua|teal|navy|azure)\b/i.test(surse.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "")), JSON.stringify(albastre.slice(0, 5)));
// singura adresă din rețea permisă e legătura Corvus spre ChatGPT (se deschide în browser, nu e o resursă a paginii)
ok("fără resurse din rețea", !/https?:\/\//.test(surse.replace(/href="https:\/\/chatgpt\.com\/"/g, "")));
const vars = Object.fromEntries([...fs.readFileSync(path.join(AICI, "stil.css"), "utf8").matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map(m => [m[1], m[2]]));
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const perechi = [["cerneala", "perg"], ["cerneala", "perg-2"], ["cerneala", "perg-3"], ["cerneala-2", "perg"], ["cerneala-2", "perg-2"], ["cerneala-2", "perg-3"], ["cerneala", "perg-antet"], ["cerneala-2", "perg-antet"],
  ["sanguina-text", "perg"], ["sanguina-text", "perg-3"], ["verde-text", "perg"], ["verde-text", "perg-3"], ["hartie-pe-fond", "verde"], ["hartie-pe-fond", "rosu"],
  ["hartie-pe-fond", "sanguina-text"], ["perg", "cerneala"], ["pe-lemn", "lemn"], ["pe-lemn", "lemn-2"], ["pe-lemn-2", "lemn"], ["pe-lemn-2", "lemn-2"]];
const slabe = perechi.map(([a, b]) => [a, b, contrast(vars[a], vars[b])]).filter(([, , c]) => !(c >= 7));
ok("contrastul textului ≥ 7:1 (pergament și ramă)", !slabe.length, slabe.map(([a, b, c]) => `${a}/${b} ${c.toFixed(2)}`).join(", ") ||
  `cel mai mic: ${Math.min(...perechi.map(([a, b]) => contrast(vars[a], vars[b]))).toFixed(2)}`);
const marimi = [...fs.readFileSync(path.join(AICI, "stil.css"), "utf8").matchAll(/font(?:-size)?:[^;]*?(\d+)px/g)].map(m => +m[1]);
ok("textul de bază are cel puțin 16 px", /body\s*\{[^}]*font:\s*16px/.test(surse), `cel mai mic text din CSS: ${Math.min(...marimi)} px (etichete și axe)`);

// --- pagina
async function deschide() {
  const erori = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => erori.push(String(e && (e.stack || e.message))));
  vc.on("error", (...a) => erori.push(a.join(" ")));
  const dom = new JSDOM(fs.readFileSync(HTML, "utf8"), {runScripts: "dangerously", url: "file://" + HTML, virtualConsole: vc, pretendToBeVisual: true});
  await new Promise(r => setTimeout(r, 50));
  return {dom, w: dom.window, d: dom.window.document, erori};
}
const tasta = (w, key, el) => (el || w.document).dispatchEvent(new w.KeyboardEvent("keydown", {key, bubbles: true}));
const clic = (w, el) => el.dispatchEvent(new w.MouseEvent("click", {bubbles: true}));
const nr = s => +String(s).replace(/[^\d]/g, "");

(async () => {
  const {w, d, erori} = await deschide();
  const DATE = w.eval("DATE");
  ok("pagina pornește pe Acasă", d.querySelector(".antet h1").textContent.includes("Bun venit"));
  for (const id of ["card-continua", "card-plan", "card-predictie", "card-progres", "card-zile", "card-agenti"]) ok(`Acasă: ${id}`, !!d.getElementById(id));
  ok("Acasă: cele 8 materii ca plăci", d.querySelectorAll(".placa").length === 8, [...d.querySelectorAll(".placa b")].map(b => b.textContent).join(", "));
  ok("Acasă: fără examen ales, predicția cere examenul", d.getElementById("card-predictie").textContent.includes("Alege examenul") && !!d.getElementById("alege-examen"));
  ok("Acasă: OSPE, cazurile clinice și hărțile Corvus doar „în curând”", d.querySelectorAll(".acces .in-curand-b[disabled]").length === 3);
  ok("Corvus deschide ChatGPT", d.getElementById("corvus-sus").getAttribute("href") === "https://chatgpt.com/");
  clic(w, d.getElementById("continua"));
  const r0 = DATE.runda, n0 = Object.keys(r0.raspunsuri).length;
  ok("„Continuă” reia runda din bază, cu răspunsurile ei", d.querySelectorAll("[data-patrat]").length === r0.itemi.length && d.querySelectorAll(".patrat.corect, .patrat.gresit").length === n0, `${r0.itemi.length} pătrate, ${n0} răspunsuri`);
  clic(w, d.querySelector('#meniu [data-ecran="acasa"]'));
  const sel = d.getElementById("alege-examen"); sel.value = "Genetica"; sel.dispatchEvent(new w.Event("change"));
  const est = d.getElementById("estimare");
  ok("Acasă: cu examen ales, estimarea are interval și regulă", (est || d.getElementById("card-predictie")).closest(".card").textContent.match(/interval|cel puțin 5/) && d.getElementById("card-predictie").textContent.includes("Regula"), d.getElementById("card-predictie").textContent.slice(0, 160));
  ok("decorul nu are text deasupra (antet, obiecte)", [...d.querySelectorAll(".antet-desen, .loc-obiect")].every(e => !e.textContent.trim()));
  ok("imaginile de decor se ascund singure când lipsesc", [...d.querySelectorAll("img.decor")].every(i => /lipsa/.test(i.getAttribute("onerror") || "") && i.getAttribute("src").startsWith("../decor/")));

  // decorul (sarcina 264)
  const DECOR = path.join(AICI, "..", "decor");
  const fisDecor = fs.existsSync(DECOR) ? fs.readdirSync(DECOR).filter(f => f.endsWith(".png")) : [];
  const ceruteSurse = new Set([...surse.matchAll(/\.\.\/decor\/([\w-]+\.png)/g)].map(m => m[1]));
  for (const m of DATE.materii) if (m.decor) ceruteSurse.add(m.decor);
  for (const i of d.querySelectorAll('img[src^="../decor/"]')) ceruteSurse.add(i.getAttribute("src").slice(9));   // și cele puse de app.js pe Acasă
  const lipsa = [...ceruteSurse].filter(f => !fisDecor.includes(f));
  ok("decorul: fiecare imagine cerută de pagină există în decor/", !lipsa.length, lipsa.join(", "));
  const nefolosite = fisDecor.filter(f => !/^(referinta|materie)-/.test(f) && !ceruteSurse.has(f));
  ok("decorul: toate imaginile din decor/ sunt folosite (fără referințe și plăci)", !nefolosite.length, nefolosite.join(", ") || `${ceruteSurse.size} imagini`);
  const placiCuImg = DATE.materii.map(m => [m.id, !!d.querySelector(`.placa[data-materie="${m.id}"] .desen img`), fisDecor.includes("materie-" + m.id.toLowerCase() + ".png")]);
  ok("plăcile: imaginea materiei doar când fișierul există, altfel inițiala", placiCuImg.every(([, img, f]) => img === f) && [...d.querySelectorAll(".placa .initiala")].length === 8,
    placiCuImg.map(([m, img]) => `${m}:${img ? "imagine" : "inițială"}`).join(" "));
  const embl = sel => [...d.querySelectorAll(sel + " .emblema img")].map(i => i.getAttribute("src").replace("../decor/emblema-", "").replace(".png", ""));
  ok("emblemele în bara de sus", ["cognito", "apis", "corvus", "tyto"].every(e => embl("#sus").includes(e)), embl("#sus").join(","));
  ok("emblemele în meniu", ["cognito", "apis", "corvus", "tyto"].every(e => embl("#meniu").includes(e)), embl("#meniu").join(","));
  ok("coloana laterală în meniu, sub elemente", !!d.querySelector("#meniu nav ~ img.coloana[src$='coloana-laterala.png']"));
  const obAcasa = [...d.querySelectorAll("img.obiect")].map(i => i.getAttribute("src").replace("../decor/obiect-", "").replace(".png", ""));
  ok("Acasă: cele șase obiecte în ramă", ["sfera", "carti", "microscop", "clepsidra", "pana", "craniu"].every(o => obAcasa.includes(o)), obAcasa.join(","));
  ok("obiectele stau doar în ramă (meniu, panou, colțul de sus), pe locul lor", [...d.querySelectorAll("img.obiect")].every(i => i.closest(".loc-obiect, .colt-sus") && i.closest("#meniu, #panou, #sus")) &&
    [...d.querySelectorAll(".loc-obiect, .colt-sus")].every(e => !e.textContent.trim() && !e.querySelector("button, a, input, select")));
  ok("obiectele la baza meniului și a panoului", d.querySelector("#meniu > .loc-obiect:last-child") && d.querySelector("#panou > .loc-obiect:last-child"));
  const cssText = fs.readFileSync(path.join(AICI, "stil.css"), "utf8");
  const h = cssText.match(/--antet-h:\s*clamp\((\d+)px,\s*[\d.]+vh,\s*(\d+)px\)/);
  ok("antetele au 220–240 px și desenul la înălțimea întreagă (lățimea din raportul imaginii)", h && +h[1] >= 220 && +h[2] <= 240 && /--antet-w:\s*calc\(var\(--antet-h\) \* 1672 \/ 941\)/.test(cssText) &&
    /\.antet-desen \{[^}]*\/ contain no-repeat/.test(cssText), h && h[0]);
  ok("titlul antetului e pe foaia goală, în afara desenului", [...d.querySelectorAll(".antet")].every(a => a.querySelector(".titlu h1") && !a.querySelector(".antet-desen *") && a.querySelector(".titlu").nextElementSibling.classList.contains("antet-desen")));
  ok("Acasă: inelul de progres, separatoarele desenate, accesul ilustrat", !!d.querySelector("#card-progres svg.inel") && d.querySelectorAll("#continut .sectiune").length >= 3 && d.querySelectorAll(".acces .tigla .decor").length === 5);

  // modul focus
  tasta(w, "f");
  ok("F pornește modul focus", d.body.classList.contains("focus") && w.getComputedStyle(d.getElementById("meniu")).display === "none" && w.getComputedStyle(d.getElementById("panou")).display === "none",
    `display meniu: ${w.getComputedStyle(d.getElementById("meniu")).display}`);
  ok("în focus, decorul e ascuns", [...d.querySelectorAll(".decor, .antet-desen, .coloana, .loc-obiect, .colt-sus, img")].every(e => w.getComputedStyle(e).display === "none" || !e.closest("body") || [...d.querySelectorAll("#sus, #meniu, #panou")].some(r => r.contains(e)) && w.getComputedStyle(e.closest("#sus, #meniu, #panou")).display === "none"),
    [...d.querySelectorAll(".decor, .antet-desen, img")].filter(e => w.getComputedStyle(e).display !== "none" && !e.closest("#sus, #meniu, #panou")).map(e => e.className).join(","));
  tasta(w, "f");
  ok("F îl oprește", !d.body.classList.contains("focus") && w.getComputedStyle(d.getElementById("meniu")).display !== "none");
  clic(w, d.getElementById("bfocus")); ok("butonul Focus", d.body.classList.contains("focus")); clic(w, d.getElementById("iesi-focus"));

  // Grile: antrenament
  clic(w, d.querySelector('#meniu [data-ecran="grile"]'));
  ok("Grile: filtrele materie, carte, capitol, rang, mod", ["f-materie", "f-carte", "f-cap"].every(i => d.getElementById(i)) && d.querySelectorAll("[data-rang]").length === 6 && d.querySelectorAll("[data-mod]").length === 2);
  clic(w, d.getElementById("sesiune-noua"));
  ok("Grile: 20 de pătrate", d.querySelectorAll("[data-patrat]").length === 20);
  ok("Grile: în antrenament nu e cronometru", !d.getElementById("cronometru"));
  ok("Grile: „Vezi pagina” cu titlul cărții", /Vezi pagina · Aplicații practice în genetica umană, p\. \d+/.test(d.querySelector(".vezi-pagina").textContent) && /#page=\d+$/.test(d.querySelector(".vezi-pagina").getAttribute("href")));
  ok("Grile: rezultatele pe ranguri, în dreapta", d.querySelectorAll("#rezultate-ranguri tr").length === 7);
  // un răspuns greșit: bifăm o variantă falsă
  const S = () => w.eval("S");
  const id0 = S().itemi[S().i], falsa = DATE.grile.find(g => g.id === id0).var.find(v => !v.ok).l;
  clic(w, d.querySelector(`.varianta[data-var="${falsa}"]`));
  tasta(w, "Enter");
  ok("Grile: la greșeală caseta se deschide singură", !d.getElementById("caseta").hidden && /Greșit/.test(d.getElementById("caseta-titlu").textContent));
  const cas = d.getElementById("caseta").textContent;
  ok("Caseta: corect față de al tău, de ce, termenii, pagina", ["Răspunsul corect", "Răspunsul tău", "De ce", "Termenii legați", "Pagina"].every(t => cas.includes(t)), cas.slice(0, 120));
  ok("Grile: pătratul greșit are ✗ și culoarea lui", d.querySelector('[data-patrat="0"]').classList.contains("gresit"));
  tasta(w, "Enter");
  ok("Enter închide caseta", d.getElementById("caseta").hidden);
  tasta(w, "Enter");
  ok("Enter, apoi, trece la întrebarea următoare", S().i === 1);
  // a doua: răspunsul corect, cu tastele
  const id1 = S().itemi[1];
  for (const v of DATE.grile.find(g => g.id === id1).var.filter(v => v.ok)) tasta(w, "ABCDE"[S().ordine[id1].indexOf(v.l)].toLowerCase());
  tasta(w, "Enter");
  ok("răspuns corect: fără casetă, pătrat verde cu ✓", d.getElementById("caseta").hidden && d.querySelector('[data-patrat="1"]').classList.contains("corect"));
  clic(w, d.getElementById("arata-caseta")); ok("butonul deschide caseta și la corect", !d.getElementById("caseta").hidden);
  clic(w, d.getElementById("inchide-caseta")); ok("butonul „Am înțeles” închide caseta", d.getElementById("caseta").hidden);

  // Grile: examen
  clic(w, d.querySelector('[data-mod="examen"]')); clic(w, d.getElementById("sesiune-noua"));
  const cr = d.getElementById("cronometru");
  ok("Grile: în modul examen apare cronometrul", !!cr && /^\d\d:\d\d$/.test(cr.textContent), cr && cr.textContent);
  const id2 = S().itemi[0]; clic(w, d.querySelector(`.varianta[data-var="${DATE.grile.find(g => g.id === id2).var.find(v => !v.ok).l}"]`)); tasta(w, "Enter");
  ok("examen: fără casetă și fără verdict până la final", d.getElementById("caseta").hidden && d.querySelector('[data-patrat="0"]').classList.contains("raspuns"));
  clic(w, d.getElementById("termina"));
  ok("examen terminat: cronometrul dispare, pătratele se colorează", !d.getElementById("cronometru") && d.querySelector('[data-patrat="0"]').classList.contains("gresit") && !!d.getElementById("rezultat-sesiune"));
  clic(w, d.querySelector('[data-mod="antrenament"]')); clic(w, d.getElementById("sesiune-noua"));
  ok("înapoi în antrenament: fără cronometru", !d.getElementById("cronometru"));

  // Statistici
  clic(w, d.querySelector('#meniu [data-ecran="statistici"]'));
  ok("Statistici: cele 4 file", [...d.querySelectorAll("[data-fila]")].map(b => b.textContent).join("|") === "General|Pe materii|Pe bibliografie|Pe niveluri");
  ok("Statistici: filtrele perioadă, materie, carte, capitol, rang", ["s-perioada", "s-materie", "s-carte", "s-cap", "s-rang"].every(i => d.getElementById(i)));
  const gen = d.getElementById("continut").textContent;
  ok("Statistici: medaliile de sus și gogoașa", d.querySelectorAll("#medalii .medalie").length === 4 && !!d.querySelector("#st-feluri .gogoasa svg") && !!d.querySelector("#continut .sectiune"));
  ok("Statistici: graficele (evoluția, corect/parțial/greșit, ranguri, acoperire, zile)", ["Evoluția", "Corect, parțial, greșit", "Rezultatele pe ranguri", "Acoperirea pe capitole", "Zilele de studiu"].every(t => gen.includes(t)));
  for (const f of ["materii", "bibliografie", "niveluri"]) { clic(w, d.querySelector(`[data-fila="${f}"]`)); ok(`Statistici: fila ${f}`, !!d.getElementById("tabel-" + f)); }
  const s = d.getElementById("s-materie"); s.value = "Histologie"; s.dispatchEvent(new w.Event("change")); clic(w, d.querySelector('[data-fila="general"]'));
  ok("Statistici: materie fără date → card gol cu motivul, fără cifre inventate", d.querySelectorAll("#continut .gol").length >= 2 && d.getElementById("continut").textContent.includes("Histologie nu există"));
  s.value = ""; d.getElementById("s-materie").value = ""; d.getElementById("s-materie").dispatchEvent(new w.Event("change"));

  // Dicționar
  clic(w, d.querySelector('#meniu [data-ecran="dictionar"]'));
  const q = d.getElementById("q-dictionar"); q.value = "receptor"; q.dispatchEvent(new w.Event("input"));
  const fisa = d.getElementById("fisa").textContent;
  ok("Dicționar: căutare și fișa termenului", d.querySelector("#fisa h2").textContent === "receptor" && ["Definiția", "Etimologia", "Structura cuvântului", "Vezi și"].filter(t => fisa.includes(t)).length >= 3, fisa.slice(0, 150));
  ok("Dicționar: structura din părți", d.querySelectorAll("#fisa .structura .piesa").length >= 2);
  const cuCapcana = DATE.dictionar.find(e => e.tip === "termen" && /^hiper/.test(e.element));
  if (cuCapcana) { d.getElementById("q-dictionar").value = cuCapcana.element; d.getElementById("q-dictionar").dispatchEvent(new w.Event("input")); ok("Dicționar: capcanele, când există", d.getElementById("fisa").textContent.includes("Capcane"), cuCapcana.element); }
  clic(w, d.querySelector('[data-tip="parte"]')); ok("Dicționar: filtrul de fel", w.eval("ST.d.tip") === "parte");
  clic(w, d.querySelector('#meniu [data-ecran="biblioteca"]')); ok("Bibliotecă", d.querySelectorAll("#continut .card").length === 8);

  // trei cifre la întâmplare, față de copia bazei
  clic(w, d.querySelector('#meniu [data-ecran="acasa"]'));
  // cifrele de pe Acasă se citesc mereu de pe Acasă (o cifră din Statistici, aleasă înainte, schimbă ecranul)
  const cifra = (sel, eticheta) => { clic(w, d.querySelector('#meniu [data-ecran="acasa"]')); const el = [...d.querySelectorAll(sel + " .lista-cifre span")].find(x => x.textContent === eticheta); return el ? el.nextElementSibling.textContent : null; };
  const caps = sql("SELECT id FROM sectiuni WHERE parinte IS NULL ORDER BY pagina_de");
  const candidati = [
    ["Grile în bancă (Acasă)", () => nr(cifra("#card-progres", "Grile în bancă")), () => unu("SELECT count(*) FROM itemi WHERE tip = 'grila' AND stare = 'verificat' AND inlocuit_de IS NULL")],
    ["Răspunsuri la grile (Acasă)", () => nr(cifra("#card-progres", "Răspunsuri la grile")), () => unu("SELECT count(*) FROM incercari WHERE mod = 'grile'")],
    ["Cerințe testate (Acasă)", () => +cifra("#card-progres", "Cerințe testate").split("/")[0], () => unu("SELECT count(DISTINCT cerinta) FROM cerinte_ranguri WHERE testata > 0")],
    ["Cerințe în total (Acasă)", () => +cifra("#card-progres", "Cerințe testate").split("/")[1], () => unu("SELECT count(*) FROM cerinte WHERE exclusa IS NULL")],
    ...["D", "C", "B", "A", "S"].map(r => [`Grile de rang ${r} (Statistici › Pe niveluri)`, () => { clic(w, d.querySelector('#meniu [data-ecran="statistici"]')); clic(w, d.querySelector('[data-fila="niveluri"]'));
      const tr = [...d.querySelectorAll("#tabel-niveluri tr")].find(t => t.querySelector(".rang") && t.querySelector(".rang").textContent === r); return nr(tr.children[1].textContent); },
      () => unu("SELECT count(*) FROM itemi WHERE tip = 'grila' AND stare = 'verificat' AND inlocuit_de IS NULL AND substr(rang, 1, 1) = ?", r)]),
    ...caps.map((c, k) => [`Cerințele capitolului ${k + 1} (Statistici › Acoperirea)`, () => { clic(w, d.querySelector('#meniu [data-ecran="statistici"]')); clic(w, d.querySelector('[data-fila="general"]'));
      const tr = [...d.querySelectorAll("#continut .tabel tr")].filter(t => t.children.length === 4 && /^[IVXL]+\./.test(t.children[0].textContent))[k]; return +tr.children[2].textContent.split("/")[1]; },
      () => unu("SELECT count(*) FROM cerinte c JOIN sectiuni_stramosi s ON s.sectiune = c.sectiune WHERE s.stramos = ? AND c.exclusa IS NULL", c.id)]),
  ];
  let sam = SAMANTA ? +SAMANTA : Math.floor(Math.random() * 1e6);
  const rnd = () => { sam = (sam * 1103515245 + 12345) % 2147483648; return sam / 2147483648; };
  const alese = [];
  const pool = [...candidati];
  while (alese.length < 3 && pool.length) alese.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  if (process.env.TOATE) alese.splice(0, alese.length, ...candidati);   // TOATE=1: toate cifrele, nu doar trei
  for (const [n, pag, baza] of alese) { let a, b, e = ""; try { a = pag(); b = baza(); } catch (x) { e = x.message; } ok(`cifra la întâmplare: ${n}`, e === "" && a === b && a != null, `pagina ${a}, copia bazei ${b}${e ? " · " + e : ""}`); }
  rez.push(`(sămânța: ${SAMANTA || "aleasă acum"})`);

  ok("fără erori în consolă", !erori.length, erori.slice(0, 3).join(" | "));
  console.log(rez.join("\n"));
  process.exit(rez.some(r => r.startsWith("FAIL")) ? 1 : 0);
})().catch(e => { console.log(rez.join("\n")); console.log("FAIL " + (e.stack || e)); process.exit(1); });
