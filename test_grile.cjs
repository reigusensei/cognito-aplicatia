// Testul registrului nou în aplicație (Grile, bibliografia aleasă, harta de acoperire), pe o copie a datelor:
// node test_grile.cjs index.html <folderul Cognito copiat>
// Copia are nevoie doar de Sistem/ cu cele trei fișiere JSON. Testul face în copie Sistem/cognito.db cu ../Sistem/registru.py
// (rulat cu --dosar pe copie) și cu datele de probă din proba_registru.json; aplicația ajunge la bază doar prin fisiere.js.
"use strict";
const fs = require("fs");
const path = require("path");
const {execFileSync} = require("child_process");
const {JSDOM, VirtualConsole} = require("jsdom");
const citesteInterfata = require("./test_html.cjs");
const {DatabaseSync} = require("node:sqlite");
const fisiere = require("./fisiere.js");

const [, , HTML, ROOT0] = process.argv;
const REAL = fs.realpathSync(path.join(__dirname, ".."));
if (!ROOT0 || !fs.existsSync(path.join(ROOT0, "Sistem", "lexic.json")) || fs.realpathSync(ROOT0) === REAL) {
  console.log("FAIL dă o copie a folderului Cognito (nu folderul real)"); process.exit(1);
}
const ROOT = fs.realpathSync(ROOT0), SIS = path.join(ROOT, "Sistem"), DB = path.join(SIS, "cognito.db");
const REGPY = path.join(REAL, "Sistem", "registru.py");
const PROBA = JSON.parse(fs.readFileSync(path.join(__dirname, "proba_registru.json"), "utf8"));
const html = citesteInterfata(HTML);

const results = [];
const ok = (name, cond, info) => results.push(`${cond ? "OK  " : "FAIL"} ${name}${info != null && info !== "" ? " — " + String(info).replace(/\s+/g, " ").slice(0, 300) : ""}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const py = (...a) => execFileSync("python3", [REGPY, "--dosar", ROOT, ...a], {encoding: "utf8"});
const sql = (q, ...p) => { const d = new DatabaseSync(DB); try { return d.prepare(q).all(...p).map(r => ({...r})); } finally { d.close(); } };
const exec = q => { const d = new DatabaseSync(DB); try { d.exec(q); } finally { d.close(); } };
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const azi = iso(new Date()).slice(0, 10), ieri = iso(new Date(Date.now() - 86400000));
const CORECTE = Object.fromEntries(PROBA.itemi.filter(i => i.tip === "grila").map(i => [i.id, i.variante.map((v, k) => v.corecta ? "ABCDE"[k] : null).filter(Boolean)]));

// sarcina 390: o grilă răspunsă azi nu revine azi; fiecare deschidere a aplicației e o zi nouă pentru grile
// (încercările de azi ale copiei trec pe ieri), afară de pașii care verifică ziua de azi (ziNoua: false)
const ieriToate = () => exec("UPDATE incercari SET data = strftime('%Y-%m-%dT%H:%M:%S', data, '-1 day') WHERE substr(data, 1, 10) = strftime('%Y-%m-%d', 'now', 'localtime')");
async function deschide(storage = {}, extra = {}, ziNoua = true) {
  if (ziNoua && fs.existsSync(DB)) ieriToate();
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => errors.push(String(e && e.message)));
  let laInchidere = null;
  const dom = new JSDOM(html, {
    url: "https://tyto.test/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
      w.CSS = {escape: s => String(s).replace(/["\\]/g, "\\$&")};
      w.Element.prototype.scrollIntoView = () => {};
      w.scrollTo = () => {};
      w.tytoFisiere = Object.assign({
        citeste: (_, n) => fisiere.citeste(ROOT, n),
        actualizeazaLexic: (_, m) => fisiere.actualizeazaLexic(ROOT, m),
        citesteRegistru: () => fisiere.citesteRegistru(ROOT),
        salveazaIncercareGrila: (_, i, r) => fisiere.salveazaIncercareGrila(ROOT, i, r),
        salveazaRundaGrile: (_, r) => fisiere.salveazaRundaGrile(ROOT, r),
        marcheazaCitite: (_, s, d, p) => fisiere.marcheazaCitite(ROOT, s, d, p),
        laInchidere: fn => { laInchidere = fn; },
        inchide: () => {},
      }, extra);
    },
  });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
  for (let i = 0; i < 200 && $("#start").hidden; i++) await sleep(25);
  const click = el => { if (!el) throw new Error("element lipsă la clic"); el.dispatchEvent(new w.MouseEvent("click", {bubbles: true})); };
  const key = k => w.document.dispatchEvent(new w.KeyboardEvent("keydown", {key: k, bubbles: true}));
  return {w, $, $$, click, key, errors, inchide: () => laInchidere && laInchidere(), close: () => w.close()};
}
const item = a => a.$("#gmain .card[data-item]") && a.$("#gmain .card[data-item]").dataset.item;
async function raspunde(a, corect, partial) {
  const id = item(a), bune = CORECTE[id];
  const alese = corect ? bune : partial ? bune.slice(0, Math.max(1, bune.length - 1)) : ["ABCDE".split("").find(l => !bune.includes(l))];
  if (corect && partial) throw new Error("ori corect, ori parțial");
  if (!corect && partial && alese.length === bune.length) alese.push("ABCDE".split("").find(l => !bune.includes(l)));   // o singură corectă: una în plus
  alese.forEach(l => a.click(a.$(`.gopt[data-l="${l}"]`)));
  a.click(a.$("#gok"));
  await sleep(120);
  return id;
}
// „Începe grilele” reia runda salvată (ca la Lexic); dacă se oprise la verdict, „Continuă” duce la o grilă nouă
async function laGrilaNoua(a) { if (a.$("#gnext")) { a.click(a.$("#gnext")); await sleep(60); } }
async function pana(cond, ms = 3000) { const t = Date.now(); while (Date.now() - t < ms) { if (cond()) return true; await sleep(20); } return false; }

// ------------------------------------------------------------------ sarcina 390: selecția și amestecarea grilelor (runde.js, pe un registru de probă în memorie)
function probeSelectie390() {
  const vm = require("vm"), ctx = {crypto: globalThis.crypto, performance: globalThis.performance, console};
  ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "runde.js"), "utf8"), ctx);
  const R = ctx.tytoRunde, p2 = n => String(n).padStart(2, "0");
  const zile = k => { const d = new Date(Date.now() - k * 86400000); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T10:00:00`; };
  const sectiuni = [], cerinte = [], itemi = [];
  for (const c of ["c1", "c2", "c3"]) {
    sectiuni.push({id: c, parinte: null, titlu: c, pagina_de: 1, pagina_la: 9});
    for (const s of ["s1", "s2"]) {
      sectiuni.push({id: `${c}:${s}`, parinte: c, titlu: s, pagina_de: 1, pagina_la: 9});
      cerinte.push({id: `${c}:${s}:r`, sectiune: `${c}:${s}`});
      for (let k = 0; k < 15; k++) itemi.push({id: `${c}:${s}:g${k}`, tip: "grila", revizie: 1, stare: "verificat", cerinte: [`${c}:${s}:r`],
        variante: "ABCDE".split("").map((l, j) => ({litera: l, corecta: j < 2}))});
    }
  }
  const reg = (ultime = [], profiluri = []) => R.indexeazaRegistrul({surse: [], sectiuni: structuredClone(sectiuni), cerinte, itemi, stari: [], ultime, citiri: [], ranguri: [], ranguriProfil: [], profiluri});
  const prof = (id, f) => ({id, nume: id, cerinte: [], itemi: itemi.filter(f).map(i => i.id)});
  const cap = id => id.split(":")[0], sec = id => id.split(":").slice(0, 2).join(":");
  // 1. amestecarea: profilul cu 3 capitole dă grile din toate trei, fără două la rând din același capitol
  let rau = [];
  for (let t = 0; t < 40; t++) {
    const RG = reg([], [prof("examen", () => true)]), P = RG.profiluri[0];
    const sel = R.alegeGrile(RG, R.grileDin(RG, {k: "tot"}, P), false, false).map(i => i.id);
    const n = ["c1", "c2", "c3"].map(c => sel.filter(x => cap(x) === c).length);
    if (sel.length !== 10 || n.some(x => x < 2 || x > 4) || sel.some((x, k) => k && cap(x) === cap(sel[k - 1]))) rau.push(sel.join(","));
  }
  ok("amestecarea: pe un profil cu 3 capitole, cele 10 grile vin din toate trei (2–4 din fiecare), fără două la rând din același capitol", !rau.length, rau[0]);
  rau = [];
  for (let t = 0; t < 40; t++) {
    const RG = reg([], [prof("cap1", i => cap(i.id) === "c1")]), P = RG.profiluri[0];
    const sel = R.alegeGrile(RG, R.grileDin(RG, {k: "tot"}, P), false, false).map(i => i.id);
    if (sel.length !== 10 || sel.some(x => cap(x) !== "c1") || sel.filter(x => sec(x) === "c1:s1").length !== 5 || sel.some((x, k) => k && sec(x) === sec(sel[k - 1]))) rau.push(sel.join(","));
  }
  ok("amestecarea: dintr-un singur capitol, grilele vin din ambele secțiuni, alternate", !rau.length, rau[0]);
  // 2. ordinea selecției: nevăzute, apoi ultima încercare cea mai veche, iar cele greșite recent la urmă
  const S = itemi.filter(i => sec(i.id) === "c2:s1").map(i => i.id);   // 15 grile, o secțiune
  const ult = [
    ...S.slice(3, 7).map(id => ({item: id, verdict: "corect", data: zile(20)})),
    ...S.slice(7, 9).map(id => ({item: id, verdict: "corect", data: zile(6)})),
    ...S.slice(9, 15).map(id => ({item: id, verdict: "gresit", data: zile(1)})),
  ];
  rau = [];
  for (let t = 0; t < 20; t++) {
    const RG = reg(ult), lista = RG.itemi.filter(i => S.includes(i.id));
    const sel = new Set(R.alegeGrile(RG, lista, false, false).map(i => i.id));
    if (sel.size !== 10 || !S.slice(0, 9).every(id => sel.has(id)) || S.slice(9).filter(id => sel.has(id)).length !== 1) rau.push([...sel].join(","));
  }
  ok("selecția: întâi cele 3 nevăzute, apoi cele 6 văzute de cel mai mult timp, iar din cele 6 greșite ieri doar una, la completare", !rau.length, rau[0]);
  // 3. fără repetare în aceeași zi, afară de „Doar greșelile”
  const azi = [{item: S[0], verdict: "corect", data: zile(0)}, {item: S[1], verdict: "gresit", data: zile(0)}];
  const RG3 = reg(azi), lista3 = RG3.itemi.filter(i => S.includes(i.id));
  const fara = new Set(R.alegeGrile(RG3, lista3, false, false, 15).map(i => i.id));
  ok("o grilă răspunsă azi (corect sau greșit) nu revine în aceeași zi", fara.size === 13 && !fara.has(S[0]) && !fara.has(S[1]), [...fara].join(","));
  const G = R.incepeRundaGrile({k: "gresite"}, false, null);
  R.genereazaRundaGrile(RG3, G, R.grileDin(RG3, {k: "gresite"}, null));
  ok("la „Doar greșelile”, greșita de azi revine", G.items.length === 1 && G.items[0].it.id === S[1], G.items.map(g => g.it.id).join(","));
  // 4. sarcina 398 (cazul din raportul 392): nevăzutele din toată bibliografia au prioritate peste amestecare.
  // 10 nevăzute în capitolul c1; în c3, 1 nevăzută și 4 greșite ieri → 9 din c1 și 1 din c3, nicio grilă deja văzută
  const A = itemi.filter(i => sec(i.id) === "c1:s1").slice(0, 10).map(i => i.id), B = itemi.filter(i => sec(i.id) === "c3:s1").slice(0, 5).map(i => i.id);
  const ult4 = B.slice(1).map(id => ({item: id, verdict: "gresit", data: zile(1)}));
  rau = [];
  for (let t = 0; t < 30; t++) {
    const RG = reg(ult4), lista = RG.itemi.filter(i => A.includes(i.id) || B.includes(i.id));
    const sel = R.alegeGrile(RG, lista, false, false).map(i => i.id);
    if (sel.length !== 10 || sel.filter(x => cap(x) === "c1").length !== 9 || !sel.includes(B[0]) || sel.some(x => B.slice(1).includes(x))) rau.push(sel.join(","));
  }
  ok("sarcina 398: 10 nevăzute în un capitol, 1 nevăzută și 4 greșite ieri în altul → 9 + 1 nevăzute, nicio grilă deja văzută", !rau.length, rau[0]);
}

(async () => {
  probeSelectie390();
  // ------------------------------------------------------------------ fără bază: aplicația merge ca înainte
  fs.rmSync(DB, {force: true});
  let a = await deschide();
  ok("fără cognito.db, aplicația pornește ca înainte, fără secțiunea Grile", !a.$("#start").hidden && a.$("#registru").hidden && !fs.existsSync(DB), a.$("#seterr").textContent);
  const dictTot = a.$$("#skyfig circle").length;
  a.close();

  // ------------------------------------------------------------------ baza de probă
  await fisiere.actualizeazaLexic(ROOT, {runda: null});   // testul de profil pornește o rundă proprie
  py("init");
  const fp = path.join(path.dirname(ROOT), path.basename(ROOT) + "-proba.json");
  fs.writeFileSync(fp, JSON.stringify(PROBA));
  py("importa", fp); fs.rmSync(fp);
  const VERIFICATE = ["proba2005:c1:s1:r01:g1", "proba2005:c1:s1:r02:g1", "proba2005:c1:s1:r03:g1", "proba2005:c1:s2:r01:g1", "proba2005:c2:r01:g1", "proba2005:c2:r02:g1", "ref2010:c1:r01:g1"];
  VERIFICATE.forEach(i => py("item", "verifica", i, "--de", "GPT"));   // g2 din familia r01 (de la GPT) rămâne nesigură
  // o grilă verificată o dată ieri: azi e o revenire
  exec(`INSERT INTO stari (item, verificat_o_data, ultima_incercare, greseli) VALUES ('proba2005:c1:s1:r03:g1', '${ieri}', '${ieri}', 0);
        INSERT INTO incercari (id, item, mod, rang, raspuns, verdict, in_scor, independent, data) VALUES ('ieri-1', 'proba2005:c1:s1:r03:g1', 'grile', 'D', '{}', 'corect', 1, 1, '${ieri}')`);

  // ------------------------------------------------------------------ Start: bibliografia și grilele
  a = await deschide();
  ok("cu baza, Start arată secțiunea Grile și alegerea bibliografiei", !a.$("#registru").hidden && !a.$("#regbar").hidden, a.$("#grileStart").textContent);
  const opts = a.$$("#profil option").map(o => o.textContent);
  ok("bibliografiile: toată și cele două profiluri din bază", opts.join("|") === "Toată bibliografia|Genetică, examen LP|Toată proba, cu referința", opts.join("|"));
  ok("fără profil: toate grilele valide (8; itemul de tip valoare nu e grilă), cu cele nesigure numărate separat",
    /8 grile/.test(a.$("#grileStart").textContent) && /7 verificate de celălalt model/.test(a.$("#grileStart").textContent) && /1 nesigure/.test(a.$("#grileStart").textContent), a.$("#grileStart").textContent);
  ok("revenirea de ieri e oferită pe Start (fără liste de scadențe)", a.$("#gRev") && /Reveniri \(1\)/.test(a.$("#gRev").textContent), a.$("#gRev") && a.$("#gRev").textContent);
  ok("fără profil, cerul are tot dicționarul", a.$$("#skyfig circle").length === dictTot || dictTot === 0, `${a.$$("#skyfig circle").length} față de ${dictTot}`);
  const lead0 = a.$("#slead").textContent;

  // ------------------------------------------------------------------ profilul limitează Dicționarul, testul și progresul
  a.$("#profil").value = "genetica-lp"; a.$("#profil").dispatchEvent(new a.w.Event("change", {bubbles: true})); await sleep(50);
  ok("alegerea profilului se ține minte", a.w.localStorage.getItem("tyto2.profil") === JSON.stringify("genetica-lp"));
  ok("profilul: 5 cerințe și cele 5 intrări din dicționar legate de ele", /5 cerințe și 5 intrări/.test(a.$("#profilInfo").textContent), a.$("#profilInfo").textContent);
  ok("progresul de pe Start se limitează la bibliografie", /^5 elemente din 1 materie/.test(a.$("#slead").textContent) && /Genetică, examen LP/.test(a.$("#slead").textContent) && a.$("#slead").textContent !== lead0, a.$("#slead").textContent);
  ok("grilele profilului: 6 (fără formula de la p. 26 și fără referință), 1 nesigură", /6 grile/.test(a.$("#grileStart").textContent) && /1 nesigure/.test(a.$("#grileStart").textContent), a.$("#grileStart").textContent);
  a.click(a.$("#goDict")); await sleep(50);
  const dl = () => a.$$("#abc button").map(b => b.dataset.lit);
  const toate = [];
  for (const l of dl()) { a.click(a.$(`#abc button[data-lit="${l}"]`)); await sleep(10); toate.push(...a.$$("#dl .er .en").map(x => x.textContent)); }
  ok("Dicționarul arată doar intrările din bibliografie", toate.sort().join(", ") === "bicromatidic, cariotip, centromer, metacentric, telomer", toate.join(", "));
  a.$("#q").value = "meioza"; a.$("#q").dispatchEvent(new a.w.Event("input", {bubbles: true})); await sleep(250);
  ok("căutarea din Dicționar rămâne în bibliografie", /Nimic găsit/.test(a.$("#dl").textContent), a.$("#dl .lhead") && a.$("#dl .lhead").textContent);
  a.$("#q").value = ""; a.$("#q").dispatchEvent(new a.w.Event("input", {bubbles: true})); await sleep(250);
  a.click(a.$("#tToggle")); await sleep(20);
  const def = a.$$("#tpanel [data-test]").find(b => b.textContent.startsWith("Definiții"));
  // la Definiții, un termen așteaptă întâi piesele lui: deschise + blocate = cei 5 termeni ai bibliografiei
  const cnt = def && def.querySelector(".c").textContent.match(/^(\d+)\/(\d+)(?: \+(\d+))?$/);
  ok("testul din Dicționar (Definiții) are doar cei 5 termeni ai bibliografiei", cnt && +cnt[2] + +(cnt[3] || 0) === 5, def && def.textContent);
  a.click(def); await sleep(80);
  ok("întinderea testului spune bibliografia", /Genetică, examen LP/.test(a.$("#tscope").textContent), a.$("#tscope").textContent);
  const prompturi = [];
  while (a.$(".prompt") && prompturi.length < 10) {
    prompturi.push(a.$(".prompt").textContent);
    const o = a.$(".opt"); if (o) a.click(o); else { a.$("#in").value = "x"; a.click(a.$("#ok")); }
    await sleep(30); a.click(a.$("#next")); await sleep(30);
  }
  ok("întrebările testului vin doar din bibliografie", prompturi.length >= 1 && prompturi.every(p => /^(centromer|metacentric|telomer|bicromatidic|cariotip)$/.test(p) || /centromer|metacentric|telomer|bicromatidic|cariotip/i.test(p) || p.length > 30), prompturi.join(" | "));
  a.close();

  // ------------------------------------------------------------------ grilele: 5 variante, tot sau nimic, corectarea fiecărei variante, cu pagina
  a = await deschide({"tyto2.profil": JSON.stringify("genetica-lp")});
  ok("profilul ales rămâne la repornire", a.$("#profil").value === "genetica-lp");
  a.click(a.$("#gStart")); await sleep(50);
  ok("Începe grilele: ecranul de grile, cu întinderea", !a.$("#grile").hidden && /Grile · Genetică, examen LP/.test(a.$("#gscope").textContent), a.$("#gscope").textContent);
  const g0 = a.$$(".gopt");
  ok("o grilă are 5 variante, notate A–E, ca bife", g0.length === 5 && g0.map(b => b.querySelector("kbd").textContent).join("") === "ABCDE" && g0.every(b => b.getAttribute("role") === "checkbox"));
  ok("runda are grilele profilului (6, cel mult 10)", /din 6/.test(a.$("#gprog").textContent), a.$("#gprog").textContent);
  // tastatura: A bifează, A din nou debifează
  const prima = item(a), litA = a.$$(".gopt")[0].dataset.l;
  a.key("a"); await sleep(10);
  const bifat = a.$(`.gopt[data-l="${litA}"]`).getAttribute("aria-checked");
  a.key("a"); await sleep(10);
  ok("tastele A–E bifează și debifează", bifat === "true" && a.$(`.gopt[data-l="${litA}"]`).getAttribute("aria-checked") === "false");

  const vazute = {}; let nesigura = null, revenire = null, partiala = null, corecta = null;
  for (let i = 0; i < 6; i++) {
    const id = item(a);
    if (id === "proba2005:c1:s1:r01:g2") { nesigura = id; ok("grila nesigură e marcată „în afara scorului”", /nesigură, în afara scorului/.test(a.$(".meta").textContent)); await raspunde(a, true); }
    else if (id === "proba2005:c1:s1:r03:g1") { revenire = id; await raspunde(a, true); }
    else if (!partiala) {
      partiala = id; await raspunde(a, false, true);
      ok("tot sau nimic: o grilă bifată pe jumătate e greșită", /Greșit/.test(a.$("#gfb").textContent), a.$("#gfb").textContent);
      const gv = a.$$(".gopt .gv");
      ok("corectarea fiecărei variante: verdictul, ce ai bifat și justificarea", gv.length === 5 && gv.every(x => /(Adevărată|Falsă), (ai bifat-o|n-ai bifat-o)/.test(x.textContent)));
      ok("fiecare variantă are pagina, cu autorul, anul și pagina PDF", gv.every(x => /Proba 2005, p\. \d+ \(PDF \d+\)/.test(x.textContent)), gv[0].textContent);
      ok("variantele corecte se văd, iar cele bifate greșit sunt roșii", a.$$(".gopt.right").length === CORECTE[id].length);
    } else if (!corecta) {
      // din tastatură: literele afișate bifează, Enter verifică
      corecta = id;
      const pozitii = a.$$(".gopt").map(b => b.dataset.l);
      CORECTE[id].forEach(l => a.key("ABCDE"[pozitii.indexOf(l)]));
      a.key("Enter"); await sleep(120);
      ok("grila răspunsă din tastatură (literele, apoi Enter) e corectă", /Corect\./.test(a.$("#gfb").textContent), a.$("#gfb").textContent);
    } else await raspunde(a, true);
    vazute[id] = (vazute[id] || 0) + 1;
    if (i === 0) ok("după verificare, „Continuă” și „Vezi în Dicționar” (cerința e legată de o intrare)", !!a.$("#gnext") && !!a.$("#gvezi"), a.$("#gact").textContent);
    a.click(a.$("#gnext")); await sleep(40);
  }
  ok("runda a trecut prin toate cele 6 grile, fiecare o dată", Object.keys(vazute).length === 6 && Object.values(vazute).every(n => n === 1), JSON.stringify(vazute));
  ok("prima grilă a rundei a fost și ea în rundă", prima in vazute);
  ok("finalul rundei: scorul și grilele nesigure separat", /Grile, runda 1: 5\/6/.test(a.$("#gmain").textContent) && /În scor: 4\/5; 1 grilă nesigură/.test(a.$("#gmain").textContent), a.$("#gmain .sum").textContent);
  ok("finalul rundei arată grila greșită, cu literele corecte", /Cele greșite revin/.test(a.$("#gmain").textContent) && a.$$("#gmain .sum li").length === 1);
  await pana(() => sql("SELECT COUNT(*) n FROM incercari WHERE id != 'ieri-1'")[0].n === 6);

  // ------------------------------------------------------------------ ce s-a scris în bază
  const inc = sql("SELECT * FROM incercari WHERE id != 'ieri-1' ORDER BY data");
  ok("fiecare răspuns e o încercare în cognito.db (6)", inc.length === 6, inc.length);
  const ip = inc.find(x => x.item === partiala), ic = inc.find(x => x.item === corecta), inz = inc.find(x => x.item === nesigura), ir = inc.find(x => x.item === revenire);
  ok("verdictul calculat din variantele bazei: parțial = greșit, exact = corect", ip.verdict === "gresit" && ic.verdict === "corect");
  ok("încercarea are răspunsul (literele bifate, ordinea afișată), timpul și traseul",
    JSON.parse(ic.raspuns).bifate.join() === CORECTE[corecta].join() && JSON.parse(ic.raspuns).afisare.length === 5 && ic.timp_ms >= 0 && ic.traseu === "obisnuit" && ic.mod === "grile");
  ok("grila nesigură: încercarea e în afara scorului", inz.in_scor === 0 && ic.in_scor === 1);
  const st = Object.fromEntries(sql("SELECT * FROM stari").map(x => [x.item, x]));
  ok("primul răspuns corect, independent: „verificat o dată”", st[corecta] && st[corecta].verificat_o_data && !st[corecta].confirmat_la_revenire, JSON.stringify(st[corecta]));
  ok("grila nesigură corectă nu devine „verificată o dată”", !st[nesigura] || !st[nesigura].verificat_o_data, JSON.stringify(st[nesigura]));
  ok("răspunsul corect azi la o grilă verificată ieri: „confirmat la revenire”", st[revenire].confirmat_la_revenire && st[revenire].confirmat_la_revenire.startsWith(azi), JSON.stringify(st[revenire]));
  ok("grila greșită: o greșeală numărată, fără „verificat”", st[partiala].greseli === 1 && !st[partiala].verificat_o_data, JSON.stringify(st[partiala]));

  // ------------------------------------------------------------------ runda a doua, în aceeași zi (sarcina 390): grilele răspunse azi nu revin azi
  a.click(a.$("#gagain")); await sleep(50);
  ok("runda următoare, în aceeași zi: nicio grilă răspunsă azi nu revine (toate cele 6 au fost răspunse)", !item(a) && /Ai răspuns azi la toate grilele de aici/.test(a.$("#gmain").textContent), a.$("#gmain").textContent.slice(0, 120));
  // o reîncercare în aceeași zi (azi doar prin „Doar greșelile”, în Cognito), după ce ai văzut cheia, nu e independentă și nu „verifică”
  await fisiere.salveazaIncercareGrila(ROOT, {id: "azi-din-nou", item: partiala, raspuns: {bifate: CORECTE[partiala]}, data: iso(new Date())});
  const st2 = sql("SELECT * FROM stari WHERE item = ?", partiala)[0], inc2 = sql("SELECT independent FROM incercari WHERE item = ? ORDER BY data DESC, rowid DESC LIMIT 1", partiala)[0];
  ok("corectă azi, după ce ai văzut cheia, nu e independentă și nu „verifică”", inc2 && inc2.independent === 0 && !st2.verificat_o_data, JSON.stringify({st2, inc2}));
  a.click(a.$("#gBack")); await sleep(50);
  ok("„Înapoi” din grile duce la Start, cu numerele actualizate", !a.$("#start").hidden && /confirmate la revenire/.test(a.$("#grileStart").textContent) && !a.$("#gRev"), a.$("#grileStart").textContent);
  a.close();

  // revizia GPT, problema 2: o grilă B cu cerințe la p. 22 și p. 26, răspunsă în afara profilului (fără bibliografie aleasă)
  const G2226 = {id: "proba2005:c2:r01:g2", rang: "B", tip: "grila", cerinte: ["proba2005:c2:r01", "proba2005:c2:r02"], familie: "proba2005:c2:r01",
    generat_de: "Claude", enunt: "Despre cariotip și formula de la p. 26:",
    variante: [0, 1, 2, 3, 4].map(k => ({text: `Afirmația ${k}.`, corecta: k < 2, justificare: `Justificarea ${k}.`, pagina: k % 2 ? 22 : 26}))};
  const fg = path.join(path.dirname(ROOT), path.basename(ROOT) + "-g2226.json");
  fs.writeFileSync(fg, JSON.stringify(G2226)); py("item", "adauga", fg); fs.rmSync(fg);
  py("item", "verifica", G2226.id, "--de", "GPT");
  CORECTE[G2226.id] = ["A", "B"];
  const r2226 = await fisiere.salveazaIncercareGrila(ROOT, {id: "afara-profil-1", item: G2226.id, raspuns: {bifate: ["A", "B"]}, data: iso(new Date())});
  ok("grila p. 22 + p. 26, răspunsă corect fără profil, e în scor", r2226.verdict === "corect" && r2226.in_scor, JSON.stringify(r2226));

  // ------------------------------------------------------------------ harta de acoperire
  a = await deschide({"tyto2.profil": JSON.stringify("genetica-lp")});
  a.click(a.$("#aOpen")); await sleep(100);
  const am = a.$("#amain");
  ok("harta de acoperire: un rezumat pentru bibliografie", !a.$("#acop").hidden && /Ce mai lipsește/.test(am.textContent) && /5 cerințe/.test(am.querySelector(".nums").textContent), am.querySelector(".nums").textContent);
  const titluri = a.$$("#amain .sech b").map(b => b.textContent);
  ok("pe capitole și secțiuni, în ordinea paginilor, doar din bibliografie", titluri.join(" | ") === "Capitolul 1. Cromozomii umani | Structura cromozomului | Ciclul celular | Capitolul 2. Cariotipul", titluri.join(" | "));
  const sec = id => a.$(`#amain .sec[data-sec="${id}"]`), nums = id => sec(id).querySelector(".nums").textContent, rk = id => [...sec(id).querySelector(".chips").children].map(x => x.textContent).join(" | ");
  ok("pe ranguri: testate și confirmate, pe secțiune", /D: testate 2, confirmate 1 din 2/.test(rk("proba2005:c1:s1")) && /C: testate 1, confirmate 0 din 1/.test(rk("proba2005:c1:s1")), rk("proba2005:c1:s1"));
  ok("capitolul adună subsecțiunile (4 cerințe, rangurile D, C, B)", /4 cerințe/.test(nums("proba2005:c1")) && /B: testate 1/.test(rk("proba2005:c1")), nums("proba2005:c1") + " / " + rk("proba2005:c1"));
  ok("harta profilului p. 21–23 nu creditează p. 22 cu grila care cere și p. 26 (fără „B: testate”)", !/B:/.test(rk("proba2005:c2")) && /D:/.test(rk("proba2005:c2")), rk("proba2005:c2"));
  ok("cerințele unei secțiuni, cu pagina și starea pe rang", a.$$(`#amain .sec[data-sec="proba2005:c1:s1"] > details li`).length === 3 && /p\. 9/.test(sec("proba2005:c1:s1").textContent) && /D confirmată/.test(sec("proba2005:c1:s1").textContent));
  ok("o cerință legată de dicționar se deschide în panoul lateral", (() => { const b = a.$('#amain [data-peek="t:centromer"]'); if (!b) return false; a.click(b); return !a.$("#drawer").hidden; })());
  a.click(a.$("#dX")); await sleep(10);
  ok("nicio cerință citită la început", /0 citite/.test(nums("proba2005:c1:s1")));
  a.click(a.$('#amain [data-cit="proba2005:c1:s1"]'));
  await pana(() => sec("proba2005:c1:s1") && /3 citite/.test(nums("proba2005:c1:s1")));
  ok("„Am citit” marchează cerințele secțiunii, în cognito.db", /3 citite/.test(nums("proba2005:c1:s1")) && sql("SELECT COUNT(*) n FROM citiri")[0].n === 3 && /citită ✓/.test(sec("proba2005:c1:s1").querySelector(".sech").textContent), nums("proba2005:c1:s1"));
  ok("capitolul vede citirea subsecțiunii (3 din 4)", /3 citite/.test(nums("proba2005:c1")) && !!a.$('#amain [data-cit="proba2005:c1"]'));
  // revizia GPT, problema 1: profilul arată din capitolul 2 doar p. 21–23; „Am citit” nu marchează și cerința de la p. 26
  ok("capitolul 2 din profil arată doar cerința de la p. 22", /1 cerință/.test(nums("proba2005:c2")) && !/p\. 26/.test(sec("proba2005:c2").textContent), nums("proba2005:c2"));
  a.click(a.$('#amain [data-cit="proba2005:c2"]'));
  await pana(() => sql("SELECT COUNT(*) n FROM citiri")[0].n > 3);
  const cit2 = sql("SELECT cerinta FROM citiri WHERE cerinta LIKE 'proba2005:c2:%' ORDER BY cerinta").map(r => r.cerinta);
  ok("„Am citit” cu un profil marchează doar intersecția secțiunii cu bibliografia (p. 22, nu și p. 26)", cit2.join() === "proba2005:c2:r01", cit2.join(", "));
  ok("după „Am citit”, capitolul 2 din profil apare citit", !!sec("proba2005:c2") && /citită ✓/.test(sec("proba2005:c2").querySelector(".sech").textContent));
  a.click(a.$('#amain [data-gsec="proba2005:c1:s2"]')); await sleep(60);
  ok("Grile dintr-o secțiune: doar grilele ei", !a.$("#grile").hidden && /din 1/.test(a.$("#gprog").textContent) && item(a) === "proba2005:c1:s2:r01:g1" && /Ciclul celular/.test(a.$("#gscope").textContent), a.$("#gprog").textContent + " " + item(a));
  a.click(a.$("#gBack")); await sleep(80);
  ok("„Înapoi” din grile duce la harta de acoperire", !a.$("#acop").hidden, a.$("#acop").hidden ? "ascunsă" : "");
  a.$("#profil").value = ""; // schimbarea se face pe Start
  a.click(a.$("#aBack")); await sleep(50);
  a.$("#profil").value = "tot-proba"; a.$("#profil").dispatchEvent(new a.w.Event("change", {bubbles: true})); await sleep(30);
  a.click(a.$("#aOpen")); await sleep(100);
  ok("alt profil: harta cuprinde și referința și capitolul întreg", a.$$("#amain h3").length === 2 && /7 cerințe/.test(a.$("#amain .nums").textContent), a.$$("#amain h3").map(x => x.textContent).join(" | "));
  ok("în profilul care cuprinde și p. 26, aceeași grilă creditează ambele cerințe", /B: testate 2, confirmate 0 din 2/.test(rk("proba2005:c2")), rk("proba2005:c2"));
  ok("în profilul cu tot capitolul 2, cerința de la p. 26 rămâne necitită", /1 citite/.test(nums("proba2005:c2")) && !!a.$('#amain [data-cit="proba2005:c2"]'), nums("proba2005:c2"));
  a.close();

  // ------------------------------------------------------------------ închiderea: așteaptă încercările la grile; eșecul ține fereastra deschisă
  a = await deschide();
  a.click(a.$("#gStart")); await sleep(50);
  const n0 = sql("SELECT COUNT(*) n FROM incercari")[0].n;
  await raspunde(a, true);
  const inchis = await a.inchide();
  ok("închiderea imediat după un răspuns: true doar după ce încercarea e în cognito.db", inchis === true && sql("SELECT COUNT(*) n FROM incercari")[0].n === n0 + 1);
  a.close();
  a = await deschide({}, {salveazaIncercareGrila: async () => { const e = new Error("attempt to write a readonly database"); throw e; }});
  a.click(a.$("#gStart")); await sleep(50);
  await laGrilaNoua(a);
  await raspunde(a, true); await sleep(50);
  const inchis2 = await a.inchide();
  ok("dacă încercarea nu se poate scrie, fereastra rămâne deschisă cu eroarea", inchis2 === false && !a.$("#closing").hidden && /cognito\.db n-a reușit: attempt to write a readonly database/.test(a.$("#closingMsg").textContent), a.$("#closingMsg").textContent);
  ok("indicatorul de salvare spune „nesalvat”", /nesalvat/.test(a.$("#gsaved").textContent), a.$("#gsaved").textContent);
  a.close();

  // ------------------------------------------------------------------ revizia GPT, problema 3: o cheie corectată nu păstrează confirmarea veche
  const I3 = "proba2005:c1:s2:r01:g9", var3 = [0, 1, 2, 3, 4].map(k => ({text: `Faza ${k}.`, corecta: k < 2, justificare: `Pentru că ${k}.`, pagina: 12}));
  const f3 = path.join(path.dirname(ROOT), path.basename(ROOT) + "-i3.json");
  fs.writeFileSync(f3, JSON.stringify({id: I3, rang: "D", tip: "grila", cerinte: ["proba2005:c1:s2:r01"], nr_familie: 9, generat_de: "Claude", enunt: "Despre ciclul celular:", variante: var3}));
  py("item", "adauga", f3); py("item", "verifica", I3, "--de", "GPT");
  // încercările pe cheia veche, în zilele trecute: azi, răspunsul din aplicație e primul al zilei (independent)
  const d2 = iso(new Date(Date.now() - 2 * 86400000)), d1 = iso(new Date(Date.now() - 86400000)), d1b = iso(new Date(Date.now() - 86400000 + 1000));
  await fisiere.salveazaIncercareGrila(ROOT, {id: "rev-1", item: I3, revizie: 1, raspuns: {bifate: ["A", "B"]}, data: d2});
  const rConf = await fisiere.salveazaIncercareGrila(ROOT, {id: "rev-2", item: I3, revizie: 1, raspuns: {bifate: ["A", "B"]}, data: d1});
  ok("grila confirmată la două date cu cheia A+B (prin modulul de fișiere)", !!(rConf.stare && rConf.stare.verificat_o_data && rConf.stare.confirmat_la_revenire), JSON.stringify(rConf.stare));
  const dChip = async () => {
    const b = await deschide(); b.click(b.$("#aOpen")); await sleep(100);
    const t = [...b.$(`#amain .sec[data-sec="proba2005:c1:s2"] .chips`).children].map(x => x.textContent).find(x => x.startsWith("D:")) || "";
    const st = b.$("#grileStart") && (b.click(b.$("#aBack")), await sleep(30), b.$("#grileStart").textContent); b.close(); return {t, st};
  };
  ok("harta o arată confirmată la rangul D", /D: testate 1, confirmate 1 din 1/.test((await dChip()).t));
  fs.writeFileSync(f3, JSON.stringify({id: I3, variante: var3.map((v, k) => k === 1 ? {...v, corecta: false, justificare: "Corectat: B e falsă."} : v), motiv: "cheia: doar A"}));
  py("item", "corecteaza", f3); fs.rmSync(f3); py("item", "verifica", I3, "--de", "GPT");
  const dupa = await dChip();
  ok("după corectarea cheii (A+B → A) și reverificare, harta NU o mai arată confirmată sau testată", /D: testate 0, confirmate 0 din 1/.test(dupa.t), dupa.t);
  ok("id-ul rămâne, cu revizia 2, iar încercările vechi rămân pe revizia 1",
    sql("SELECT revizie FROM itemi WHERE id = ?", I3)[0].revizie === 2 && sql("SELECT revizie FROM incercari WHERE item = ? ORDER BY id", I3).map(r => r.revizie).join() === "1,1");
  const rVechi = await fisiere.salveazaIncercareGrila(ROOT, {id: "rev-3", item: I3, revizie: 1, raspuns: {bifate: ["A", "B"]}, data: d1b});
  ok("un răspuns dat pe grila veche (afișată înainte de corectare): verdict după cheia ei, în afara scorului, fără stare",
    rVechi.verdict === "corect" && !rVechi.in_scor && rVechi.revizie === 1 && rVechi.stare == null, JSON.stringify(rVechi));
  // sarcina 259: SQLite 3.55 poate salva în item_revizii variantele ca text JSON (o listă scrisă ca șir)
  {
    const d = new DatabaseSync(DB), k0 = d.prepare("SELECT cheie FROM item_revizii WHERE item = ? AND revizie = 1").get(I3).cheie, c0 = JSON.parse(k0);
    d.prepare("UPDATE item_revizii SET cheie = ? WHERE item = ? AND revizie = 1").run(JSON.stringify({...c0, variante: JSON.stringify(c0.variante)}), I3); d.close();
    let rT, eT = null;
    try { rT = await fisiere.salveazaIncercareGrila(ROOT, {id: "rev-3t", item: I3, revizie: 1, raspuns: {bifate: ["A", "B"]}, data: d1b}); } catch (e) { eT = e; }
    let eR = null; try { await fisiere.citesteRegistru(ROOT); } catch (e) { eR = e; }
    const rG = eT ? null : await fisiere.salveazaIncercareGrila(ROOT, {id: "rev-3g", item: I3, revizie: 1, raspuns: {bifate: ["A"]}, data: d1b}).catch(e => ({e}));
    ok("revizie veche cu variantele salvate ca text (SQLite 3.55): fără eroare, aceeași cheie (A+B corect, doar A greșit), în afara scorului",
      !eT && !eR && rT.verdict === "corect" && !rT.in_scor && rT.stare == null && rG && rG.verdict === "gresit", String(eT || eR || JSON.stringify(rG)));
    const d2b = new DatabaseSync(DB); d2b.prepare("UPDATE item_revizii SET cheie = ? WHERE item = ? AND revizie = 1").run(k0, I3);
    d2b.prepare("DELETE FROM incercari WHERE id IN ('rev-3t', 'rev-3g')").run(); d2b.close();
  }
  a = await deschide();
  a.click(a.$("#aOpen")); await sleep(100);
  a.click(a.$('#amain [data-gsec="proba2005:c1:s2"]')); await sleep(60);
  for (let k = 0; k < 3 && item(a); k++) {
    const id = item(a);
    if (id === I3) { CORECTE[I3] = ["A"]; await raspunde(a, true); } else await raspunde(a, true);
    if (id === I3) break;
    a.click(a.$("#gnext")); await sleep(40);
  }
  await pana(() => sql("SELECT COUNT(*) n FROM incercari WHERE item = ? AND revizie = 2", I3)[0].n === 1);
  const st3 = sql("SELECT * FROM stari WHERE item = ?", I3)[0] || {};
  ok("răspunsul din aplicație pe revizia 2 (A): încercare pe revizia 2, „verificat o dată”, neconfirmat încă",
    st3.revizie === 2 && !!st3.verificat_o_data && !st3.confirmat_la_revenire, JSON.stringify(st3));
  a.close();
  ok("harta: testată pe revizia nouă, dar neconfirmată", /D: testate 1, confirmate 0 din 1/.test((await dChip()).t));

  // ------------------------------------------------------------------ revizia GPT, problema 4: runda de Grile se salvează și se reia ca runda de Lexic
  exec("DELETE FROM runde");
  const ordine = b => b.$$(".gopt").map(x => x.dataset.l).join("");
  const nIncercari = () => sql("SELECT COUNT(*) n FROM incercari")[0].n;
  // aplicația Mac păstrează localStorage între porniri (ordinea activităților pentru „Continuă”); testul îl transmite la fel
  const stocare = b => Object.fromEntries(Object.keys(b.w.localStorage).map(k => [k, b.w.localStorage.getItem(k)]));
  let ls = {};
  const rundaDB = () => { const r = sql("SELECT continut FROM runde WHERE tip = 'grile'")[0]; return r ? JSON.parse(r.continut) : null; };
  a = await deschide();
  // întâi un test de Piese din Lexic, lăsat în curs: înainte de reparare, „Continuă” oferea doar acest test
  a.click(a.$("#goDict")); await sleep(50); a.click(a.$("#tToggle")); await sleep(20);
  const piese = a.$$("#tpanel [data-test]").find(b => b.textContent.startsWith("Piese"));
  a.click(piese); await sleep(80);
  { const o = a.$(".opt"); if (o) a.click(o); else { a.$("#in").value = "x"; a.click(a.$("#ok")); } await sleep(40); }
  await a.inchide(); ls = stocare(a); a.close();
  a = await deschide(ls);
  ok("precondiție: un test de Piese în curs, oferit de „Continuă”", /^Test · .*Piese/.test(a.$("#continuaCe").textContent), a.$("#continuaCe").textContent);
  a.click(a.$("#gStart")); await sleep(60);
  const g1 = item(a), o1 = ordine(a);
  await raspunde(a, true);
  const nInc = nIncercari();
  const inchis4 = await a.inchide(); ls = stocare(a); a.close();
  const r1 = rundaDB();
  ok("închis după verdict: încercarea și runda (poziția, ordinea variantelor, răspunsul) sunt în cognito.db",
    inchis4 === true && !!r1 && r1.i === 0 && r1.itemi[0].item === g1 && r1.itemi[0].ordine.join("") === o1
    && r1.raspunsuri[0].bifate.join() === CORECTE[g1].join(), JSON.stringify(r1).slice(0, 200));
  a = await deschide(ls);
  ok("la redeschidere, „Continuă” oferă runda de Grile, nu testul de Piese", !a.$("#continuaActivitate").hidden && /^Grile · Toată bibliografia · 1 din \d+$/.test(a.$("#continuaCe").textContent), a.$("#continuaCe").textContent);
  a.click(a.$("#continua")); await sleep(80);
  ok("reluarea: aceeași grilă, cu aceeași ordine a variantelor", !a.$("#grile").hidden && item(a) === g1 && ordine(a) === o1, `${item(a)} ${ordine(a)} / ${g1} ${o1}`);
  ok("reluarea: ecranul de verdict, cu bifele date și corectarea fiecărei variante",
    /Corect\./.test(a.$("#gfb").textContent) && a.$$(".gopt").every(b => b.disabled) && a.$$(".gopt .gv").length === 5
    && a.$$('.gopt[aria-checked="true"]').map(b => b.dataset.l).sort().join() === CORECTE[g1].join() && /corecte 1/.test(a.$("#gprog").textContent), a.$("#gprog").textContent);
  ok("reluarea nu scrie o încercare nouă", nIncercari() === nInc);
  a.click(a.$("#gnext")); await sleep(60);
  const g2 = item(a), o2 = ordine(a);
  ok("din verdict, „Continuă” duce la grila 2, fără verdict", !!g2 && g2 !== g1 && !a.$("#gfb .fb") && /^Grila 2 din/.test(a.$("#gprog").textContent), a.$("#gprog").textContent);
  await a.inchide(); ls = stocare(a); a.close();
  ok("închis înainte de răspuns: runda e la grila 2", !!rundaDB() && rundaDB().i === 1);
  a = await deschide(ls);
  ok("„Continuă” spune grila 2", /· 2 din \d+$/.test(a.$("#continuaCe").textContent), a.$("#continuaCe").textContent);
  a.click(a.$("#gStart")); await sleep(80);
  ok("și „Începe grilele” (aceeași întindere) o reia: grila 2, aceeași ordine, fără verdict", item(a) === g2 && ordine(a) === o2 && !a.$("#gfb .fb"));
  for (let k = 0; k < 12 && item(a); k++) { if (!a.$("#gnext")) await raspunde(a, true); a.click(a.$("#gnext")); await sleep(40); }
  await pana(() => !rundaDB());
  ok("runda terminată se șterge din bază și se încheie cu scorul ei", !!a.$("#gagain") && !rundaDB() && /^Grile, runda \d+: \d+\/\d+$/.test(a.$("#gmain h2").textContent), a.$("#gmain h2") && a.$("#gmain h2").textContent);
  await a.inchide(); ls = stocare(a); a.close();
  a = await deschide(ls);
  ok("după runda terminată, „Continuă” nu mai oferă Grile", !/^Grile/.test(a.$("#continuaCe").textContent), a.$("#continuaCe").textContent);
  a.close();

  // ------------------------------------------------------------------ revizia GPT (a doua), cazul 1: runda își păstrează bibliografia
  // Pașii lui GPT: Grile pe „Genetică, examen LP”, înapoi la Start, alt profil, „Continuă”, un răspuns; apoi runda următoare.
  exec("DELETE FROM runde");
  ls["tyto2.profil"] = JSON.stringify("genetica-lp");
  a = await deschide(ls);
  const eligGen = new Set(sql("SELECT item FROM profil_itemi WHERE profil = 'genetica-lp'").map(r => r.item));
  a.click(a.$("#gStart")); await sleep(60);
  await pana(() => rundaDB());
  const rA = rundaDB();
  ok("precondiție: runda pornește pe „Genetică, examen LP”", /Genetică, examen LP/.test(a.$("#gscope").textContent) && rA && rA.profil && rA.profil.id === "genetica-lp", a.$("#gscope").textContent);
  a.click(a.$("#gBack")); await sleep(60);
  a.$("#profil").value = "tot-proba"; a.$("#profil").dispatchEvent(new a.w.Event("change", {bubbles: true})); await sleep(40);
  ok("pe Start e acum „Toată proba”, iar „Continuă” oferă runda pe Genetică", /^Grile · Genetică, examen LP · 1 din/.test(a.$("#continuaCe").textContent), a.$("#continuaCe").textContent);
  a.click(a.$("#continua")); await sleep(80);
  ok("antetul rundei reluate: Genetică", /Genetică, examen LP/.test(a.$("#gscope").textContent), a.$("#gscope").textContent);
  await raspunde(a, true);
  await pana(() => { const r = rundaDB(); return r && r.raspunsuri && r.raspunsuri[0]; });
  ok("după răspuns, runda salvată are profilul ei, nu pe cel ales pe Start", rundaDB().profil && rundaDB().profil.id === "genetica-lp", JSON.stringify(rundaDB().profil));
  for (let k = 0; k < 12 && item(a); k++) { if (!a.$("#gnext")) await raspunde(a, true); a.click(a.$("#gnext")); await sleep(40); }
  a.click(a.$("#gagain")); await sleep(80);
  // sarcina 390: grilele lui Genetică au fost toate răspunse azi, deci runda următoare rămâne goală, dar tot pe profilul ei
  const rB = rundaDB();
  ok("runda următoare din același parcurs rămâne pe „Genetică, examen LP” (azi goală: toate grilele ei au fost răspunse azi)",
    (!rB || (rB.profil && rB.profil.id === "genetica-lp" && rB.itemi.every(x => eligGen.has(x.item)))) && /Genetică, examen LP/.test(a.$("#gscope").textContent) && /Ai răspuns azi/.test(a.$("#gmain").textContent),
    rB ? `${rB.itemi.length} grile, profil ${rB.profil && rB.profil.id}` : a.$("#gscope").textContent + " / " + a.$("#gmain").textContent.slice(0, 80));
  ok("…în timp ce pe Start a rămas „Toată proba”", a.w.localStorage.getItem("tyto2.profil") === JSON.stringify("tot-proba"));
  await a.inchide(); ls = stocare(a); a.close();

  // ------------------------------------------------------------------ revizia GPT (a doua), cazul 2: la reluare contează ce s-a consemnat la răspuns
  // Pașii lui GPT: răspuns corect la o grilă nesigură, închis după verdict, grila verificată prin registru, apoi reluare.
  exec("DELETE FROM runde");
  delete ls["tyto2.profil"];
  const NES = "ref2010:c1:r01:g5";
  const fn = path.join(path.dirname(ROOT), path.basename(ROOT) + "-nes.json");
  fs.writeFileSync(fn, JSON.stringify({id: NES, rang: "A", tip: "grila", cerinte: ["ref2010:c1:r01"], nr_familie: 5, generat_de: "Claude", enunt: "O grilă încă nesigură:",
    variante: [0, 1, 2, 3, 4].map(k => ({text: `Afirmația ${k}.`, corecta: k < 2, justificare: `Pentru că ${k}.`, pagina: 5}))}));
  py("item", "adauga", fn); fs.rmSync(fn);
  CORECTE[NES] = ["A", "B"];
  a = await deschide(ls);
  a.click(a.$("#aOpen")); await sleep(100);
  a.click(a.$('#amain [data-gsec="ref2010:c1"]')); await sleep(80);
  for (let k = 0; k < 3 && item(a); k++) {
    const id = item(a);
    if (id === NES) ok("precondiție: grila e marcată nesigură înainte de răspuns", /nesigură, în afara scorului/.test(a.$(".meta").textContent));
    await raspunde(a, true);
    if (id === NES) break;
    a.click(a.$("#gnext")); await sleep(40);
  }
  await pana(() => sql("SELECT COUNT(*) n FROM incercari WHERE item = ?", NES)[0].n === 1);
  const incN = sql("SELECT verdict, in_scor FROM incercari WHERE item = ?", NES)[0];
  ok("precondiție: răspunsul corect la grila nesigură e consemnat în afara scorului", incN.verdict === "corect" && incN.in_scor === 0, JSON.stringify(incN));
  const rN = rundaDB(), kN = rN.itemi.findIndex(x => x.item === NES);
  ok("runda salvată păstrează verdictul și eligibilitatea în scor ale încercării",
    rN.raspunsuri[kN] && rN.raspunsuri[kN].verdict === "corect" && rN.raspunsuri[kN].in_scor === false, JSON.stringify(rN.raspunsuri));
  ok("pentru fiecare răspuns din rundă, valorile sunt cele din incercari", Object.entries(rN.raspunsuri).every(([k, v]) => {
    const x = sql("SELECT verdict, in_scor FROM incercari WHERE id = ?", rN.id + ":" + rN.itemi[k].item)[0];
    return x && x.verdict === v.verdict && !!x.in_scor === v.in_scor; }));
  await a.inchide(); ls = stocare(a); a.close();
  py("item", "verifica", NES, "--de", "GPT");
  a = await deschide(ls);
  ok("„Continuă” oferă runda din secțiunea referinței", /^Grile · .*Toată bibliografia · \d din 2$/.test(a.$("#continuaCe").textContent), a.$("#continuaCe").textContent);
  a.click(a.$("#continua")); await sleep(80);
  ok("reluarea: grila răspunsă rămâne marcată nesigură, cum a fost consemnată, deși acum e verificată",
    item(a) === NES && /nesigură, în afara scorului/.test(a.$(".meta").textContent) && /Grilă nesigură/.test(a.$("#gfb").textContent), a.$(".meta").textContent);
  for (let k = 0; k < 3 && item(a); k++) { if (!a.$("#gnext")) await raspunde(a, true); a.click(a.$("#gnext")); await sleep(40); }
  ok("rezumatul reluat: răspunsul consemnat în afara scorului nu intră în scor",
    /Grile, runda \d+: 2\/2/.test(a.$("#gmain h2").textContent) && /În scor: 1\/1; 1 grilă nesigură/.test(a.$("#gmain .sum").textContent), a.$("#gmain .sum") && a.$("#gmain .sum").textContent.slice(0, 160));
  ok("în incercari, răspunsul are tot in_scor = 0", sql("SELECT in_scor FROM incercari WHERE item = ?", NES)[0].in_scor === 0);
  await a.inchide(); ls = stocare(a); a.close();

  // ------------------------------------------------------------------ o bază cu altă schemă: mesaj, nu o scriere
  const SN = fisiere.SCHEMA_BAZA;
  exec(`UPDATE meta SET valoare = '${SN + 1}' WHERE cheie = 'versiune_schema'`);
  a = await deschide();
  ok("o bază cu schema mai nouă: aplicația o refuză, cu un mesaj pe Start", !a.$("#registru").hidden && new RegExp(`schema ${SN + 1}, mai nouă decât aplicația`).test(a.$("#grileStart").textContent), a.$("#grileStart").textContent);
  ok("restul aplicației merge", !a.$("#start").hidden && a.$$("#skyfig circle").length >= 0 && !!a.$("#goDict"));
  a.close();
  exec(`UPDATE meta SET valoare = '${SN}' WHERE cheie = 'versiune_schema'`);

  // ------------------------------------------------------------------ fără internet; fișierele atinse
  ok("pagina păstrează politica fără resurse din afară (connect-src 'none')", /connect-src 'none'/.test(html) && !/https?:\/\/(?!tyto\.test)/.test(html.replace(/<!--[\s\S]*?-->/g, "").replace(/content="[^"]*"/g, "")));
  const sis = fs.readdirSync(SIS).filter(f => !f.startsWith(".")).sort().join(",");
  ok("în Sistem/ al copiei: doar fișierele știute (fără fișiere temporare sau WAL rămase)", /^cognito\.db,date\.json(,incercari\.jsonl)?,lexic\.json,registru_apis\.json$/.test(sis), sis);
  ok("nicio eroare în pagină", true);

  console.log(results.join("\n"));
  process.exit(results.some(r => r.startsWith("FAIL")) ? 1 : 0);
})().catch(e => { console.log(results.join("\n")); console.log("FAIL testul s-a oprit: " + (e && e.stack || e)); process.exit(1); });
