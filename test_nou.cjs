// Testul interfeței noi (Cognito, fost „Tyto nou”; INTERFATA.md §8, etapele 1 și 2), pe o copie a datelor:
// node test_nou.cjs nou.html <folderul Cognito copiat>
// Copia are nevoie de Sistem/ cu cele trei fișiere JSON. Testul face în copie Sistem/cognito.db cu ../Sistem/registru.py
// (rulat cu --dosar pe copie) și proba_registru.json, iar alături de copie un Biblioteca/ cu un PDF de probă (pentru pagina reală).
// Aplicația ajunge la fișiere doar prin fisiere.js (toate funcțiile, inclusiv cele noi: semnalări, idei, pagina sursei).
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const {execFileSync} = require("child_process");
const {JSDOM, VirtualConsole} = require("jsdom");
const {DatabaseSync} = require("node:sqlite");
const fisiere = require("./fisiere.js");

const [, , HTML, ROOT0] = process.argv;
const REAL = fs.realpathSync(path.join(__dirname, ".."));
const REAL_COGNITO = path.join(os.homedir(), "Desktop", "Medicina", "Cognito");
if (!ROOT0 || !fs.existsSync(path.join(ROOT0, "Sistem", "lexic.json")) || [REAL, fs.existsSync(REAL_COGNITO) ? fs.realpathSync(REAL_COGNITO) : ""].includes(fs.realpathSync(ROOT0))) {
  console.log("FAIL dă o copie a folderului Cognito (nu folderul real)"); process.exit(1);
}
const ROOT = fs.realpathSync(ROOT0), SIS = path.join(ROOT, "Sistem"), DB = path.join(SIS, "cognito.db");
// registru.py: din folderul Cognito real (doar citit, rulat cu --dosar pe copie); în worktree, Sistem/ e alături de Cognito
const REGPY = [path.join(REAL, "Sistem", "registru.py"), path.join(REAL_COGNITO, "Sistem", "registru.py")].find(f => fs.existsSync(f));
const PROBA = JSON.parse(fs.readFileSync(path.join(__dirname, "proba_registru.json"), "utf8"));
const html = require("./test_html.cjs")(HTML);

const results = [];
const ok = (name, cond, info) => results.push(`${cond ? "OK  " : "FAIL"} ${name}${info != null && info !== "" ? " — " + String(info).replace(/\s+/g, " ").slice(0, 300) : ""}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const py = (...a) => execFileSync("python3", [REGPY, "--dosar", ROOT, ...a], {encoding: "utf8"});
const sql = (q, ...p) => { const d = new DatabaseSync(DB); try { return d.prepare(q).all(...p).map(r => ({...r})); } finally { d.close(); } };
// sarcina 390: o grilă răspunsă azi nu revine azi; pentru pașii care cer o rundă nouă, încercările copiei trec pe ziua de ieri
const ieriToate = () => { const d = new DatabaseSync(DB); try { d.exec("UPDATE incercari SET data = strftime('%Y-%m-%dT%H:%M:%S', data, '-1 day') WHERE substr(data, 1, 10) = strftime('%Y-%m-%d', 'now', 'localtime')"); } finally { d.close(); } };
const CORECTE = Object.fromEntries(PROBA.itemi.filter(i => i.tip === "grila").map(i => [i.id, i.variante.map((v, k) => v.corecta ? "ABCDE"[k] : null).filter(Boolean)]));
const linii = f => fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(l => l.trim()).map(l => JSON.parse(l)) : [];

// un PDF de probă, cu text pe fiecare pagină („Pagina k”), ca PDFKit să aibă ce desena
function pdfProba(n) {
  const obj = [], add = s => { obj.push(s); return obj.length; };
  const font = add("<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>");
  const pages = add("PAGES"), kids = [];
  for (let k = 1; k <= n; k++) {
    const txt = `BT /F1 28 Tf 60 400 Td (Pagina ${k}) Tj ET`;
    const c = add(`<</Length ${txt.length}>>\nstream\n${txt}\nendstream`);
    kids.push(add(`<</Type/Page/Parent ${pages} 0 R/MediaBox[0 0 420 560]/Contents ${c} 0 R/Resources<</Font<</F1 ${font} 0 R>>>>>>`));
  }
  obj[pages - 1] = `<</Type/Pages/Kids[${kids.map(k => k + " 0 R").join(" ")}]/Count ${n}>>`;
  const cat = add(`<</Type/Catalog/Pages ${pages} 0 R>>`);
  let out = "%PDF-1.4\n"; const off = [];
  obj.forEach((o, i) => { off.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = Buffer.byteLength(out);
  out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<</Size ${obj.length + 1}/Root ${cat} 0 R>>\nstartxref\n${x}\n%%EOF\n`;
  return out;
}

async function deschide(storage = {}, extra = {}, opt = {}) {
  if (opt.ziNoua !== false && fs.existsSync(DB)) ieriToate();   // fiecare deschidere e o zi nouă pentru grile (sarcina 390)
  const {__chat, ...fx} = extra;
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
      if (__chat) w.tytoChat = __chat;
      if (opt.laCreare) opt.laCreare(w);
      w.tytoFisiere = Object.assign({
        citeste: (_, n) => fisiere.citeste(ROOT, n),
        actualizeazaLexic: (_, m) => fisiere.actualizeazaLexic(ROOT, m),
        citesteRegistru: () => fisiere.citesteRegistru(ROOT),
        salveazaIncercareGrila: (_, i, r) => fisiere.salveazaIncercareGrila(ROOT, i, r),
        salveazaRundaGrile: (_, r) => fisiere.salveazaRundaGrile(ROOT, r),
        marcheazaCitite: (_, s, d, p) => fisiere.marcheazaCitite(ROOT, s, d, p),
        anuleazaCitite: (_, c, d, m) => fisiere.anuleazaCitite(ROOT, c, d, m),
        adaugaSemnalare: (_, f, i) => fisiere.adaugaSemnalare(ROOT, f, i),
        citesteSemnalari: () => fisiere.citesteSemnalari(ROOT),
        paginaSursa: (_, s, p, l) => fisiere.paginaSursa(ROOT, s, p, l),
        laInchidere: fn => { laInchidere = fn; },
        inchide: () => {},
      }, fx);
    },
  });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
  for (let i = 0; i < 200 && $("#start").hidden && !(opt.faraStart && $("#incarc").hidden); i++) await sleep(25);
  await sleep(30);
  const click = el => { if (!el) throw new Error("element lipsă la clic"); el.dispatchEvent(new w.MouseEvent("click", {bubbles: true})); };
  // ca în browser: Enter pe un buton focalizat îl apasă, dacă nimeni n-a oprit tasta
  const key = (k, o = {}) => {
    const t = w.document.activeElement && w.document.activeElement !== w.document.body ? w.document.activeElement : w.document;
    const ev = new w.KeyboardEvent("keydown", {key: k, bubbles: true, cancelable: true, ...o});
    t.dispatchEvent(ev);
    if (k === "Enter" && !ev.defaultPrevented && t.tagName === "BUTTON" && !t.disabled && t.isConnected) t.click();
  };
  const vizibil = sel => { let e = $(sel); if (!e) return false; for (; e && e !== w.document.body; e = e.parentElement) if (e.hidden) return false; return true; };
  return {w, $, $$, click, key, vizibil, errors, storage: () => Object.fromEntries(Object.entries(w.localStorage)), inchide: () => laInchidere && laInchidere(), close: () => w.close()};
}
const item = a => a.$("#gmain .card[data-item]") && a.$("#gmain .card[data-item]").dataset.item;
const bife = a => a.$$("#gmain .gopt").map(b => b.dataset.l + ":" + b.getAttribute("aria-checked")).join(",");
const afisate = a => a.$$("#gmain .gopt").map(b => b.dataset.l).join("");
// cele patru stări după verificare: textul, clasa și litera plină urmează adevărul variantei și bifa; „Falsă · ai lăsat-o” e neutră
// sarcina 365: bifat corect (verde, ✓), omis (contur verde, „trebuia bifat”), bifat greșit (sanguină, ✗), nebifat corect (fără marcaj la vedere)
const ETICHETE = {ab: "✓ bifat corect", ao: "○ trebuia bifat", fb: "✗ bifat greșit", fl: "nebifat, corect"};
async function verificaStari(a, cand) {
  const it = item(a), bune = CORECTE[it];
  const runda = () => { const r = sql("SELECT continut FROM runde WHERE tip = 'grile'")[0]; const x = r && JSON.parse(r.continut); return x && x.itemi[x.i] && x.itemi[x.i].item === it && x.raspunsuri[x.i] ? x.raspunsuri[x.i] : null; };
  await pana(runda);
  const bif = new Set((runda() || {}).bifate || []);
  const d = a.$$("#gmain .gopt.vd"), rau = [];
  d.forEach(x => {
    const l = x.dataset.l, k = (bune.includes(l) ? "a" : "f") + (bif.has(l) ? "b" : (bune.includes(l) ? "o" : "l"));
    if (x.dataset.stare !== k || !x.classList.contains("v-" + k) || x.querySelector(".gs").textContent !== ETICHETE[k] || ("bif" in x.dataset) !== bif.has(l)) rau.push(l + ":" + x.dataset.stare + "≠" + k);
    if (k === "fl" && (x.classList.contains("v-ab") || x.classList.contains("deschisa") || /[✓✗○]/.test(x.textContent))) rau.push(l + ": falsa lăsată nu e neutră");
  });
  const st = a.w.stareVarianta, unit = st(true, true).t === ETICHETE.ab && st(true, false).t === ETICHETE.ao && st(false, true).t === ETICHETE.fb && st(false, false).t === ETICHETE.fl;
  ok(`patru stări (${cand}): „✓ bifat corect”, „○ trebuia bifat”, „✗ bifat greșit”, nebifat corect fără marcaj, cu text, simbol și clasă`, d.length === 5 && !rau.length && unit, rau.join(" ") || d.map(x => x.dataset.stare).join(","));
  ok(`nebifat corect e neutru (fără culoare, fără semn la vedere), iar textul variantei se citește întreg (${cand})`, /\.gopt\.v-fl,\.gopt\.v-fl:hover\{border-color:var\(--ln\)\}/.test(html) && /\.gopt\.v-fl \.gs\{position:absolute;width:1px/.test(html) &&
    !/\.v-fl[^{]*\{[^}]*--(ok|bad)/.test(html) && !/\.gopt\.vd[^{]*\.gt\{[^}]*nowrap/.test(html));
}
async function pana(cond, ms = 4000) { const t = Date.now(); while (Date.now() - t < ms) { if (cond()) return true; await sleep(20); } return false; }
// bifează după literele afișate (A–E), cu tastele
function bifeazaTaste(a, litere) { litere.forEach(l => a.key(l.toLowerCase())); }
// literele afișate (A–E) ale variantelor corecte ale grilei curente
function corecteAfisate(a) { const bune = CORECTE[item(a)], ord = afisate(a); return bune.map(l => "ABCDE"[ord.indexOf(l)]).sort(); }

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
}

(async () => {
  probeSelectie390();
  // ------------------------------------------------------------------ pregătirea copiei: baza de probă și Biblioteca/
  if (!REGPY) { console.log("FAIL nu găsesc Sistem/registru.py"); process.exit(1); }
  for (const f of ["cognito.db", "cognito.db-wal", "cognito.db-shm", "semnalari.jsonl", "idei.jsonl"]) fs.rmSync(path.join(SIS, f), {force: true});
  py("init");
  const fp = path.join(path.dirname(ROOT), path.basename(ROOT) + "-proba.json");
  fs.writeFileSync(fp, JSON.stringify(PROBA)); py("importa", fp); fs.rmSync(fp);
  ["proba2005:c1:s1:r01:g1", "proba2005:c1:s1:r02:g1", "proba2005:c1:s1:r03:g1", "proba2005:c1:s2:r01:g1", "proba2005:c2:r01:g1", "proba2005:c2:r02:g1", "ref2010:c1:r01:g1"]
    .forEach(i => py("item", "verifica", i, "--de", "GPT"));
  // explicațiile pentru student (sarcina 39): toate grilele, în afară de două, ca blocul să apară și să lipsească
  const FARA_EXPL = new Set(["proba2005:c1:s1:r03:g1", "proba2005:c1:s1:r01:g2"]);
  const EXPL = Object.fromEntries(PROBA.itemi.filter(i => i.tip === "grila" && !FARA_EXPL.has(i.id))
    .map(i => [i.id, {de_ce: `De ce, la ${i.id}: așa scrie în sursă, la pagina variantelor.`, capcana: `Capcana la ${i.id}: varianta care seamănă cu definiția.`}]));
  const fe = path.join(path.dirname(ROOT), path.basename(ROOT) + "-explicatii.json");
  fs.writeFileSync(fe, JSON.stringify(Object.entries(EXPL).map(([id, x]) => ({id, ...x})))); py("explicatii", "importa", fe); fs.rmSync(fe);
  const BIB = path.join(path.dirname(ROOT), "Biblioteca");
  if (fs.existsSync(BIB) && fs.realpathSync(BIB) === fs.realpathSync(path.join(REAL_COGNITO, "..", "Biblioteca"))) { console.log("FAIL copia e lângă Biblioteca reală; pune copia în /tmp"); process.exit(1); }
  for (const s of PROBA.surse) { const f = path.join(BIB, s.fisier); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, pdfProba(40)); }
  // copia pornește fără o rundă de Lexic începută (reluarea ei e verificată mai jos, separat)
  const lx = JSON.parse(fs.readFileSync(path.join(SIS, "lexic.json"), "utf8"));
  if (lx.tyto_app) { delete lx.tyto_app.runda; if (!Object.keys(lx.tyto_app).length) delete lx.tyto_app; fs.writeFileSync(path.join(SIS, "lexic.json"), JSON.stringify(lx, null, 1)); }
  const lexic0 = fs.readFileSync(path.join(SIS, "lexic.json"), "utf8");

  // ================================================================== ETAPA 1: rama
  let a = await deschide();
  ok("pornește fără erori", !a.errors.length, a.errors.join(" | "));
  ok("bara laterală: Start, Teste, Progres, Dicționar, Bibliotecă; jos Semnalări și Setări",
    a.$$(".side [data-nav]").map(b => b.textContent.trim()).join("|") === "Start|Teste|Progres|Dicționar|Bibliotecă|Semnalări|Setări", a.$$(".side [data-nav]").map(b => b.textContent.trim()).join("|"));
  ok("bara de sus: calea, căutarea ⌘K, „Nu-mi place” și „Idee”, cu scurtăturile vizibile (nu doar la trecerea mouse-ului)",
    /Start/.test(a.$("#crumb").textContent) && /⌘K/.test(a.$("#kbtn").textContent) && /Nu-mi place\s*⌘⇧N/.test(a.$("#nuBtn").textContent) && /Idee\s*⌘⇧I/.test(a.$("#ideeBtn").textContent));
  ok("Start: un singur buton principal, „Testează-mă” (Enter), și trei variante mai mici",
    a.vizibil("#testeaza") && /Testează-mă/.test(a.$("#testeaza").textContent) && /Enter/.test(a.$("#testeaza").textContent) &&
    a.$$("#start .variante button").map(b => b.textContent.replace(/\s*\(\d+\)/, "").trim()).join("|") === "Doar greșelile|Alege secțiunea|Toată bibliografia" &&
    a.$$("#start .mare").length === 1, a.$$("#start .variante button").map(b => b.textContent).join("|"));
  ok("Start: titlul bibliografiei active și schimbarea ei", a.$("#start h1").textContent === "Toată bibliografia" && !!a.$("#pmat") && !a.$("#pcarte") && !a.$("#profil") &&
    a.$$("#pmat option").map(o => o.value).join("|") === "|Genetică medicală", a.$$("#pmat option").map(o => o.value).join("|"));
  {
    // „Schimbă bibliografia” grupată pe carte: profiluri din două surse, cu pagini amestecate, plus unul fără conținut
    const cr = new Date().toISOString().slice(0, 19);
    for (const [id, nume] of [["z-ref", "A ref, cap. 1"], ["z-c2", "A proba, cap. 2"], ["z-c2b", "B proba, cap. 2"], ["z-gol", "Fără conținut"]]) sql("INSERT INTO profiluri (id, nume, creat) VALUES (?, ?, ?)", id, nume, cr);
    for (const [p, s, sec, pd, pl] of [["z-ref", "ref2010", "ref2010:c1", null, null], ["z-c2", "proba2005", "proba2005:c2", null, null], ["z-c2b", "proba2005", null, 21, 29]])
      sql("INSERT INTO profil_continut (profil, sursa, sectiune, pagina_de, pagina_la) VALUES (?, ?, ?, ?, ?)", p, s, sec, pd, pl);
    // bibliografia pe trepte (sarcina 366): Materia → Cartea → Capitolul
    const b = await deschide();
    const vals = q => b.$$(q + " option").map(o => o.value).join(",");
    const alege = async (w, q, v) => { const x = w.$(q); x.value = v; x.dispatchEvent(new w.w.Event("change", {bubbles: true})); await sleep(20); };
    ok("bibliografia pe trepte: Materia are „Toată bibliografia” întâi, materiile (din dosarul sursei) și „Alte materii” la sfârșit; fără profil, nici Cartea, nici Capitolul",
      vals("#pmat") === ",Genetică medicală,Referinte,Alte materii" && b.$("#pmat").value === "" && !b.$("#pcarte") && !b.$("#profil") && !b.errors.length, vals("#pmat") + " " + b.errors.join(" | "));
    const tot = b.$("#cuprins").textContent;
    await alege(b, "#pmat", "Genetică medicală");
    ok("Materia aleasă restrânge Cartea la cărțile ei; Capitolul are întâi profilurile speciale ale cărții, apoi capitolele; se aplică primul, cu focus pe Carte",
      vals("#pcarte") === "proba2005" && vals("#profil") === "tot-proba,genetica-lp,z-c2b,z-c2" && b.$("#profil").value === "tot-proba" &&
      b.storage()["tyto2.profil"] === JSON.stringify("tot-proba") && b.w.document.activeElement === b.$("#pcarte"), vals("#pcarte") + " / " + vals("#profil"));
    await alege(b, "#profil", "z-c2");
    ok("alegerea unui capitol aplică profilul lui (cuprinsul se restrânge) și titlul arată calea Materie › Carte › Capitol",
      b.storage()["tyto2.profil"] === JSON.stringify("z-c2") && b.$("#start h1").textContent === "Genetică medicală › Proba 2005 › A proba, cap. 2" &&
      /^2 cerințe/.test(b.$("#cuprins").textContent) && b.$("#cuprins").textContent !== tot && b.w.document.activeElement === b.$("#profil"), b.$("#start h1").textContent + " / " + b.$("#cuprins").textContent);
    await alege(b, "#pmat", "Referinte");
    ok("altă materie: doar cartea și capitolul ei", vals("#pcarte") === "ref2010" && vals("#profil") === "z-ref" && b.storage()["tyto2.profil"] === JSON.stringify("z-ref") &&
      /^Referinte › Referință 2010 › /.test(b.$("#start h1").textContent), b.$("#start h1").textContent);
    await alege(b, "#pmat", "Alte materii");
    ok("profilul fără sursă: Alte materii › Alte", vals("#pcarte") === "" && vals("#profil") === "z-gol" && b.$("#start h1").textContent === "Alte materii › Alte › Fără conținut", b.$("#start h1").textContent);
    b.close();
    const c = await deschide({"tyto2.profil": JSON.stringify("z-c2")});
    ok("alegerea se păstrează la repornire, cu treptele puse pe ea", c.$("#pmat").value === "Genetică medicală" && c.$("#pcarte").value === "proba2005" && c.$("#profil").value === "z-c2" && !c.errors.length, c.errors.join(" | "));
    await alege(c, "#pmat", "");
    ok("„Toată bibliografia” (la Materie) scoate profilul: titlul, cuprinsul întreg, fără Carte și Capitol",
      c.$("#start h1").textContent === "Toată bibliografia" && c.storage()["tyto2.profil"] === "null" && !c.$("#pcarte") && !c.$("#profil") && c.$("#cuprins").textContent === tot,
      c.$("#start h1").textContent + " / " + c.storage()["tyto2.profil"] + " / " + c.$("#cuprins").textContent);
    c.close();
    sql("DELETE FROM profil_continut WHERE profil LIKE 'z-%'"); sql("DELETE FROM profiluri WHERE id LIKE 'z-%'");
  }
  ok("Start: sub butonul principal, ce conține bibliografia activă (cerințe cu grile, testate, greșite)",
    !!a.$("#testeaza + #cuprins") && /\d+ cerinț\S+: \d+ (are|au) grile · \d+ testat\S+ · \d+ cu (o grilă greșită|grile greșite)/.test(a.$("#cuprins").textContent), a.$("#cuprins") && a.$("#cuprins").textContent);
  ok("Start: fără hartă", !a.$("#start svg circle[data-id], #start .star, #skyfig"));
  const css = fs.readFileSync(path.join(__dirname, "fonturi", "nou.css"), "utf8");
  ok("fonturile Manrope, Atkinson Hyperlegible și Cormorant Garamond sunt locale, în fonturi/", /href="fonturi\/nou\.css"/.test(html) && /Manrope/.test(css) && /Cormorant Garamond/.test(css) && /Atkinson Hyperlegible/.test(css) &&
    [...css.matchAll(/url\(([^)]+)\)/g)].every(m => fs.existsSync(path.join(__dirname, "fonturi", m[1]))) && !/https?:/.test(css));
  const regula = sel => { const m = html.match(new RegExp("\\n" + sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\{([^}]*)\\}")); return m ? m[1] : ""; };
  ok("textul de citit (enunț, variante, justificări, Progres) e în Atkinson Hyperlegible, justificările fără italic; Cormorant doar la titluri",
    /var\(--txt\)/.test(regula(".prompt.long")) && /var\(--txt\)/.test(regula(".gopt")) && /var\(--txt\)/.test(regula(".gopt .gv .just")) && !/italic/.test(regula(".gopt .gv .just")) &&
    /var\(--txt\)/.test(regula(".acm")) && !/italic/.test(regula(".source .jus")) && /--txt:"Atkinson Hyperlegible"/.test(html) && /var\(--disp\)/.test(regula(".st h1")),
    [".prompt.long", ".gopt", ".gopt .gv .just", ".acm"].map(regula).join(" | "));
  ok("culorile sunt variabile (tema de noapte se poate adăuga)", /--bg:#ECE7DB/.test(html) && /--acc:#A3472B/.test(html) && /--ink:#1E2228/.test(html));

  // Enter pe Start pornește runda
  a.key("Enter"); await pana(() => !!item(a));
  await pana(() => sql("SELECT 1 FROM runde WHERE tip = 'grile'").length > 0);
  const rid0 = (sql("SELECT continut FROM runde WHERE tip = 'grile'")[0] || {}).continut;
  const g1 = item(a), ord1 = afisate(a);
  ok("Enter pe Start pornește o rundă (Grile, pe bibliografia activă), salvată în cognito.db", a.vizibil("#grile") && !!g1 && !!rid0 && JSON.parse(rid0).itemi[0].item === g1, g1);
  ok("în test: filele Grile · Piese · Definiții · Cifre · Nume · Liste", a.$$("#mtabs [data-mod]").map(b => b.textContent.replace(/[\d/]+$/, "").trim()).join("|") === "Grile|Piese|Definiții|Cifre|Nume|Liste",
    a.$$("#mtabs [data-mod]").map(b => b.textContent).join("|"));
  ok("calea arată unde ești: Teste / Grile / …", /^Teste\s*\/\s*Grile/.test(a.$("#crumb").textContent), a.$("#crumb").textContent);
  ok("ecranul întrebării: rangul, enunțul, variantele A–E, progresul pe segmente și butonul principal; fără decor",
    /^[DCBAS](Nivelul|Excelența|Standardul)/.test(a.$("#grang").textContent) && a.$$("#gmain .gopt kbd").map(k => k.textContent).join("") === "ABCDE" && a.$$("#gseg i").length >= 5 &&
    a.$$("#gmain button.pri").length === 1 && !a.$("#teste svg.ornament, #teste .ornament"));
  { // sarcina 365: eticheta arată litera și numele din Tyto §2; „?” deschide, într-un rând, ce înseamnă rangul și scara D → A
    const NUME = {D: "Nivelul de promovare", C: "Nivelul academic", B: "Excelența academică", A: "Standardul internațional", S: "Nivelul de cercetare"};
    const rg = String(PROBA.itemi.find(i => i.id === item(a)).rang).replace("!", ""), et = a.$("#grang").textContent;
    const inchis = a.$("#granguri").hidden && a.$("#grangq").getAttribute("aria-expanded") === "false" && a.$("#grangq").textContent === "?";
    a.click(a.$("#grangq"));
    const r = a.$("#granguri"), txt = r.textContent;
    ok("rangul: eticheta are litera și numele (fără „rangul”, fără „!”); „?” deschide un singur rând: numele, ce cere și scara D · C · B · A, cu rangul grilei marcat",
      inchis && et === rg + NUME[rg] && !/rangul|!/.test(a.$("#gmain .meta").textContent) && !r.hidden && r.tagName === "P" && a.$("#grangq").getAttribute("aria-expanded") === "true" &&
      txt.startsWith(`${rg} · ${NUME[rg]}: `) && /Scara: D promovare · C academic · B excelență · A internațional/.test(txt) && a.$("#granguri .scara .cur").textContent.startsWith(rg + " ") &&
      (a.click(a.$("#grangq")), a.$("#granguri").hidden), et + " | " + txt);
  }
  bifeazaTaste(a, ["C"]);
  const bifaC = a.$$("#gmain .gopt")[2];
  ok("bifa se vede clar înainte de verificare: aria-checked, chenar gros, fundal distinct, litera plină, ✓",
    bifaC.getAttribute("aria-checked") === "true" && /box-shadow:inset 0 0 0 1\.5px var\(--ink\)/.test(html) && /background:var\(--selbg\)/.test(html) &&
    /\.gopt\[aria-checked=true\]::after\{content:"✓"/.test(html) && /--selbg:#EFE3C6/.test(html));
  bifeazaTaste(a, ["C"]);
  ok("panoul sursei nu ocupă loc înainte de răspuns", a.$("#sursa").hidden && !a.$("#tlay").classList.contains("cu-sursa"));

  // ⌘⇧N în test: semnalarea, cu contextul corect
  bifeazaTaste(a, ["A"]);
  a.key("N", {metaKey: true, shiftKey: true}); await sleep(20);
  ok("⌘⇧N deschide „Nu-mi place”, cu contextul completat singur", a.vizibil("#cap") && a.$("#capT").textContent === "Nu-mi place" && a.$("#capCtx").textContent.includes(g1), a.$("#capCtx").textContent);
  a.$("#capTx").value = "Varianta A e ambiguă.";
  a.key("Enter");
  await pana(() => a.$("#cap").hidden && linii(path.join(SIS, "semnalari.jsonl")).length === 1);
  const s1 = linii(path.join(SIS, "semnalari.jsonl"))[0] || {}, runda1 = JSON.parse(rid0);
  const fam1 = PROBA.itemi.find(i => i.id === g1).cerinte[0];
  ok("semnalarea apare în Sistem/semnalari.jsonl cu contextul corect (ecran, mod, item, cerință, profil, rundă)",
    s1.text === "Varianta A e ambiguă." && s1.stare === "deschisa" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/.test(s1.la) && typeof s1.id === "string" &&
    JSON.stringify(s1.context) === JSON.stringify({ecran: "teste", mod: "grile", item: g1, cerinta: fam1, profil: null, runda: runda1.id}), JSON.stringify(s1));
  ok("după semnalare, testul e neatins (aceeași grilă, aceeași bifă)", item(a) === g1 && bife(a).includes(ord1[0] + ":true") && a.$("#cap").hidden);
  ok("bara laterală numără semnalările deschise", await pana(() => a.$("#nsemn").textContent === "1" && !a.$("#nsemn").hidden), a.$("#nsemn").textContent);

  // ⌘⇧I de pe Start: ideea
  a.click(a.$('.side [data-nav="start"]')); await sleep(20);
  a.key("I", {metaKey: true, shiftKey: true}); await sleep(20);
  a.$("#capTx").value = "Un mod pentru figuri."; a.click(a.$("#capDa"));
  await pana(() => linii(path.join(SIS, "idei.jsonl")).length === 1);
  const i1 = linii(path.join(SIS, "idei.jsonl"))[0] || {};
  ok("⌘⇧I scrie ideea în Sistem/idei.jsonl, cu contextul ecranului", i1.text === "Un mod pentru figuri." && i1.context && i1.context.ecran === "start" && i1.context.item === null && i1.stare === "deschisa", JSON.stringify(i1));
  a.key("I", {metaKey: true, shiftKey: true}); await sleep(10); a.click(a.$("#capDa")); await sleep(30);
  ok("o idee goală nu se scrie", /Scrie o frază/.test(a.$("#capErr").textContent) && linii(path.join(SIS, "idei.jsonl")).length === 1);
  a.key("Escape"); await sleep(10);
  ok("Esc închide întâi fereastra (rămâi pe Start)", a.$("#cap").hidden && a.vizibil("#start"));

  // Enter pe Start reia runda (din memorie: aceeași grilă, aceleași bife)
  a.key("Enter"); await sleep(40);
  ok("Enter pe Start reia runda începută: aceeași grilă, aceeași ordine, aceeași bifă", item(a) === g1 && afisate(a) === ord1 && bife(a).includes(ord1[0] + ":true"), bife(a));
  ok("„Testează-mă” nu pornește altă rundă", (sql("SELECT continut FROM runde WHERE tip = 'grile'")[0] || {}).continut && JSON.parse(sql("SELECT continut FROM runde WHERE tip = 'grile'")[0].continut).id === runda1.id);

  // stiva de navigare: Start → Progres → Dicționar; Esc → Progres; ⌘[ → Start
  a.click(a.$('.side [data-nav="start"]')); await sleep(10);
  a.click(a.$('.side [data-nav="progres"]')); await pana(() => a.vizibil("#acop"));
  a.click(a.$('.side [data-nav="dict"]')); await pana(() => a.vizibil("#dict"));
  a.w.document.activeElement.blur && a.w.document.activeElement.blur();
  a.key("Escape"); await sleep(30);
  const dupaEsc = a.vizibil("#acop");
  a.key("[", {metaKey: true}); await sleep(30);
  ok("Esc și ⌘[ duc înapoi pe drumul parcurs (Dicționar → Progres → Start)", dupaEsc && a.vizibil("#start"), `${dupaEsc} ${a.vizibil("#start")}`);
  a.key("[", {metaKey: true}); await sleep(30);
  ok("…și mai departe, la test (de unde veniserăm pe Start), cu bifa neatinsă", a.vizibil("#grile") && item(a) === g1 && bife(a).includes(ord1[0] + ":true"));
  a.key("Escape"); await sleep(20);
  ok("Esc din test duce înapoi (Start), iar testul rămâne cum era", a.vizibil("#start"));
  a.click(a.$('.side [data-nav="teste"]')); await sleep(20);
  ok("Teste, din bara laterală: testul exact cum era", a.vizibil("#grile") && item(a) === g1 && bife(a).includes(ord1[0] + ":true"));

  // ⌘K
  a.key("k", {metaKey: true}); await sleep(10);
  ok("⌘K deschide căutarea", a.vizibil("#pal") && a.w.document.activeElement === a.$("#pq"));
  const tip = s => { a.$("#pq").value = s; a.$("#pq").dispatchEvent(new a.w.Event("input", {bubbles: true})); };
  tip("p. 8");
  ok("⌘K găsește o pagină („p. 8”): secțiunea și cerințele ei", a.$$("#pres .pr").some(b => /Structura cromozomului/.test(b.textContent)) && a.$$("#pres .pr").some(b => /metacentrici/.test(b.textContent)), a.$("#pres").textContent);
  tip("ciclul");
  ok("⌘K găsește o secțiune", a.$$("#pres .pr").some(b => /Ciclul celular/.test(b.textContent)));
  tip("telomerii sunt");
  ok("⌘K găsește o cerință", a.$$("#pres .pr").some(b => /Telomerii sunt capetele/.test(b.textContent)));
  const REGJ = JSON.parse(fs.readFileSync(path.join(SIS, "registru_apis.json"), "utf8"));
  const lista = Array.isArray(REGJ) ? REGJ : (REGJ.elemente || Object.values(REGJ).find(Array.isArray) || []);
  const termen = lista.find(e => e && e.tip === "termen" && e.glosa && /^[a-zăâîșț]{6,}$/i.test(e.element));
  tip(termen ? termen.element : "zzz");
  ok("⌘K găsește un termen din dicționar", !!termen && a.$$("#pres .pr").some(b => b.querySelector(".lt").textContent === termen.element), termen && termen.element);

  // ================================================================== ETAPA 2: teste
  // termenul ales din ⌘K în test se deschide peste test; Esc îl închide și totul e identic
  bifeazaTaste(a, []);
  const k0 = a.$$("#pres .pr").findIndex(b => b.querySelector(".lt").textContent === termen.element);
  for (let k = 0; k < k0; k++) a.key("ArrowDown");
  a.key("Enter"); await sleep(20);
  ok("în test, termenul din ⌘K se deschide peste test (fișa modulară: termenul și sensul)", a.vizibil("#drawer") && a.vizibil("#grile") && a.$("#drawer article.fm h4").textContent === termen.element && !!a.$("#drawer .fsens .fgl").textContent);
  const inainte = {item: item(a), bife: bife(a), prog: a.$("#gprog").textContent, ord: afisate(a)};
  a.key("Escape"); await sleep(10);
  ok("Esc închide fișa: aceeași grilă, aceleași bife, aceeași poziție", a.$("#drawer").hidden && a.vizibil("#grile") && JSON.stringify(inainte) === JSON.stringify({item: item(a), bife: bife(a), prog: a.$("#gprog").textContent, ord: afisate(a)}));

  // verdictul: fiecare variantă cu verdictul și justificarea cu pagina
  bifeazaTaste(a, ["A"]);   // scoate bifa A
  const bune = corecteAfisate(a); bifeazaTaste(a, bune);
  a.key("Enter"); await pana(() => !!a.$("#gnext"));
  ok("după verdict, fiecare variantă își arată starea și are justificarea cu pagina",
    a.$$("#gmain .gopt").length === 5 && a.$$("#gmain .gopt").every(d => Object.values(ETICHETE).includes(d.querySelector(".gs").textContent) && d.querySelector(".just").textContent.length > 3 && /p\. \d+/.test(d.querySelector(".pgb").textContent)),
    a.$("#gmain .gopt .gs") && a.$("#gmain .gopt .gs").textContent);
  await verificaStari(a, "grila corectă");
  ok("grila corectă: nicio variantă desfăcută; verdictul „Corect” sus, cu „Corecte: … · Ai bifat: …”",
    a.$$("#gmain .gopt.deschisa").length === 0 && /^✓ Corect/.test(a.$("#gverdict").textContent) &&
    a.$("#gverdict .gl").textContent === `Corecte: ${bune.join(", ")} · Ai bifat: ${bune.join(", ")}` && !a.$("#gverdict .gdif"), a.$("#gverdict").textContent);
  const vA = a.$$("#gmain .gopt")[0];
  a.key("a"); const desfTasta = vA.classList.contains("deschisa") && vA.getAttribute("aria-expanded") === "true";
  a.key("a"); const strTasta = !vA.classList.contains("deschisa");
  a.click(vA.querySelector(".gt")); const desfClic = vA.classList.contains("deschisa");
  a.click(vA.querySelector(".gt")); const strClic = !vA.classList.contains("deschisa");
  ok("celelalte variante se desfac la cerere, cu tasta literei sau cu clic, și se strâng la fel", desfTasta && strTasta && desfClic && strClic && item(a) === g1 && !!a.$("#gnext"));
  ok("verdictul: corect, salvat în cognito.db", /Corect/.test(a.$("#gfb").textContent) && await pana(() => sql("SELECT verdict FROM incercari WHERE item = ?", g1).some(r => r.verdict === "corect")));
  ok("„Vezi pagina”, „Neclar” și „Nu-mi place” sunt la îndemână", !!a.$("#gpag") && !!a.$("#gneclar") && !!a.$("#gnu"));
  const verdict0 = a.$("#gmain").innerHTML, poz0 = a.$("#gprog").textContent;
  a.click(a.$("#gpag")); await sleep(10);
  ok("„Vezi pagina” deschide panoul sursei, cu justificarea deasupra", a.vizibil("#sursa") && a.$("#tlay").classList.contains("cu-sursa") && a.$("#sursa .jus").textContent.length > 5 && /p\. \d+/.test(a.$("#sursa .sh b").textContent), a.$("#sursa").textContent);
  { const h = a.$("#sursa .sh b").textContent, titluri = PROBA.surse.map(x => x.titlu);
    ok("titlul cărții: antetul paginii arată „Titlu, p. N”, nu „Autor an, p. N”",
      titluri.some(t => h.startsWith(t + ", p. ")) && !PROBA.surse.some(x => h.includes(`${x.autor} ${x.an}`)), h); }
  ok("panoul arată imaginea paginii reale din Biblioteca/ (PDF-ul sursei, cu decalajul)", await pana(() => { const i = a.$("#sursa img"); return !!i && i.src.startsWith("data:image/jpeg;base64,") && i.src.length > 1000; }, 20000), a.$("#sfig") && a.$("#sfig").textContent);
  a.key("Escape"); await sleep(10);
  ok("Esc închide pagina: verdictul și poziția sunt identice", a.$("#sursa").hidden && a.vizibil("#grile") && a.$("#gmain").innerHTML === verdict0 && a.$("#gprog").textContent === poz0);
  // un termen din justificare (sau fișa cerinței) se deschide peste test
  const ln = a.$("#gmain .gopt .ln");
  if (ln) a.click(ln); else if (a.$("#gvezi")) a.click(a.$("#gvezi"));
  ok("termenul din justificare deschide fișa peste test", a.vizibil("#drawer") && a.vizibil("#grile"), ln ? "din justificare" : "din „Fișa”");
  a.key("Escape"); await sleep(10);
  ok("…iar la închidere, verdictul e identic", a.$("#drawer").hidden && a.$("#gmain").innerHTML === verdict0);
  // criteriul etapei 2, cap-coadă: grilă bifată, termen deschis și închis, pagină deschisă și închisă
  a.key("Enter"); await sleep(60);   // următoarea grilă
  const g2 = item(a), bune2 = corecteAfisate(a), falsa2 = "ABCDE".split("").find(l => !bune2.includes(l));
  const bif2 = [...bune2.slice(1), falsa2].sort(); bifeazaTaste(a, bif2);
  const s0 = {item: g2, bife: bife(a), prog: a.$("#gprog").textContent};
  a.key("k", {metaKey: true}); tip(termen.element); a.key("Enter"); await sleep(10); a.key("Escape"); await sleep(10);
  const s1b = {item: item(a), bife: bife(a), prog: a.$("#gprog").textContent};
  a.key("Enter"); await pana(() => !!a.$("#gnext"));
  const v1 = a.$("#gmain").innerHTML;
  a.click(a.$("#gpag")); await sleep(10); a.key("Escape"); await sleep(10);
  a.click(a.$$("#gmain .pgb")[1]); await sleep(10);
  const panouDinPagina = a.vizibil("#sursa"); a.key("Escape"); await sleep(10);
  ok("în mijlocul unei grile bifate: termen deschis și închis, pagină deschisă și închisă — bifele, verdictul și poziția sunt identice",
    g2 !== g1 && JSON.stringify(s0) === JSON.stringify(s1b) && panouDinPagina && a.$("#gmain").innerHTML === v1 && item(a) === g2, JSON.stringify([s0, s1b]));
  await verificaStari(a, "grila greșită");
  const gfb = a.$("#gfb"), opts = a.$("#gmain .gopts"), enunt = a.$("#gmain .prompt");
  // sarcina 365: enunțul, variantele, verdictul mare imediat sub ele, apoi explicația și butoanele
  ok("verdictul stă imediat sub variante (enunț → variante → verdict → explicație → butoane)",
    !!gfb && enunt.compareDocumentPosition(opts) & a.w.Node.DOCUMENT_POSITION_FOLLOWING &&
    [...a.$("#gmain .card").children].filter(e => !e.hidden && !e.classList.contains("ranguri")).map(e => e.id || e.className).slice(1).join(",") === "prompt long,gopts vdone,gfb,gexp,gact",
    [...a.$("#gmain .card").children].map(e => (e.hidden ? "~" : "") + (e.id || e.className)).join(","));
  ok("grila greșită: „Greșit”, „Corecte: … · Ai bifat: …”, apoi „Ai omis: …. Ai bifat în plus: ….”",
    /^✗ Greșit/.test(a.$("#gverdict").textContent) && a.$("#gverdict .gl").textContent === `Corecte: ${bune2.join(", ")} · Ai bifat: ${bif2.join(", ")}` &&
    a.$("#gverdict .gdif").textContent === `Ai omis: ${bune2[0]}. Ai bifat în plus: ${falsa2}.`, a.$("#gverdict").textContent);
  ok("după verificare variantele rămân strânse; justificările celor greșite (omisă, bifată în plus) stau în explicație, sub verdict",
    a.$$("#gmain .gopt.deschisa").length === 0 && a.$$("#gexp .gj").map(p => p.querySelector(".gjs").textContent.slice(0, 1)).sort().join() === [bune2[0], falsa2].sort().join() &&
    a.$$("#gexp .gj").every(p => p.textContent.length > 20 && !!p.querySelector(".pgb")),
    a.$$("#gexp .gj").map(p => p.textContent.slice(0, 40)).join(" | "));

  // runda întreruptă se reia exact, după o repornire
  const st = a.storage(); a.close();
  a = await deschide(st);
  a.key("Enter"); await pana(() => !!item(a));
  ok("o rundă întreruptă se reia exact, după repornire: aceeași grilă, aceeași ordine a variantelor, ecranul de verdict", item(a) === g2 && !!a.$("#gnext") &&
    a.$$("#gmain .gopt.vd").length === 5 && !!a.$("#gverdict"), item(a));
  a.key("Enter"); await sleep(60);
  const g3 = item(a), ord3 = afisate(a);
  a.close(); a = await deschide(st);
  a.key("Enter"); await pana(() => !!item(a));
  ok("…și o grilă la care nu s-a răspuns se reia cu aceeași ordine a variantelor", item(a) === g3 && afisate(a) === ord3);

  // toate modurile în noul ecran
  const lexAinte = fs.readFileSync(path.join(SIS, "lexic.json"), "utf8");
  const moduri = a.$$("#mtabs [data-mod]:not([disabled])").map(b => b.dataset.mod).filter(m => m !== "grile");
  ok("modurile de Lexic au file active (datele reale din copie)", moduri.length >= 2, moduri.join(","));
  let toate = true, detalii = [];
  for (const m of moduri) {
    a.click(a.$(`#mtabs [data-mod="${m}"]`)); await sleep(40);
    const are = a.vizibil("#app") && (!!a.$("#main .prompt") || /Nimic de întrebat/.test(a.$("#main").textContent)) && a.$(`#mtabs [data-mod="${m}"]`).classList.contains("on");
    if (!are) toate = false; detalii.push(m + ":" + (a.$("#main .prompt") ? "întrebare" : a.$("#main").textContent.slice(0, 30)));
  }
  ok("fiecare mod (Piese, Definiții, Cifre, Nume, Liste) se deschide în noul ecran, cu fila lui", toate, detalii.join(" | "));
  // un răspuns la Piese: aceeași logică (treapta, încercarea în incercari.jsonl, lexic.json)
  a.click(a.$('#mtabs [data-mod="piese"]')); await sleep(40);
  const incAinte = linii(path.join(SIS, "incercari.jsonl")).length;
  if (a.$("#main .opt")) { ok("alegerea la Lexic se face cu tastele A–D", a.$$("#main .opt kbd").map(k => k.textContent).join("").startsWith("AB")); a.key("a"); }
  else { a.$("#in").value = "xyz"; a.click(a.$("#ok")); }
  await pana(() => !!a.$("#next"));
  await pana(() => linii(path.join(SIS, "incercari.jsonl")).length === incAinte + 1);
  ok("răspunsul la Piese trece prin logica existentă: încercarea în incercari.jsonl, starea în lexic.json", linii(path.join(SIS, "incercari.jsonl")).length === incAinte + 1 &&
    fs.readFileSync(path.join(SIS, "lexic.json"), "utf8") !== lexAinte && !!a.$("#fb .fb"));
  ok("după verdict la Lexic: „Neclar” și „Nu-mi place” la îndemână", !!a.$("#neclar") && !!a.$("#numi"));
  // „Glosă neclară” (sarcina 363): câmpul motivului se deschide, primește tastele și motivul ajunge în lexic.json (motiv_neclar)
  {
    a.click(a.$("#neclar"));
    await sleep(30);
    const inp = a.$("#motiv");
    // în bara lipită de jos (#act), nu după ea: acolo îl acoperea fâșia de 50 px a barei (cauza defectului)
    ok("„Glosă neclară”: câmpul motivului se deschide, vizibil, în bara de jos, cu focusul în el", !!inp && a.vizibil("#motivf") && !!inp.closest("#act") && a.w.document.activeElement === inp && /#act \.motiv\{flex:1 0 100%/.test(html), inp ? a.w.document.activeElement && (a.w.document.activeElement.id || a.w.document.activeElement.tagName) : "fără câmp");
    // tastele scrise în câmp nu sunt luate de scurtăturile ecranului (A–D, F, Enter)
    let furat = false;
    for (const ch of "ab f") { const ev = new a.w.KeyboardEvent("keydown", {key: ch, bubbles: true, cancelable: true}); (a.w.document.activeElement || a.w.document).dispatchEvent(ev); if (ev.defaultPrevented) furat = true; }
    ok("„Glosă neclară”: literele scrise în câmp rămân ale câmpului", !furat && a.w.document.activeElement === inp);
    if (inp) inp.value = "glosa spune altceva decât sursa";
    // Enter în câmp trimite formularul (ca în browser)
    a.key("Enter");
    if (a.$("#motiv")) a.$("#motivf").requestSubmit();
    await pana(() => Object.values(JSON.parse(fs.readFileSync(path.join(SIS, "lexic.json"), "utf8")).elemente || {}).some(s => s && s.motiv_neclar === "glosa spune altceva decât sursa"));
    const el = Object.entries(JSON.parse(fs.readFileSync(path.join(SIS, "lexic.json"), "utf8")).elemente || {}).find(([, s]) => s && s.motiv_neclar === "glosa spune altceva decât sursa");
    ok("„Glosă neclară”: motivul se salvează în harta lexicului (motiv_neclar), cu semnalarea", !!el && !!el[1].glosa_neclara && /Semnalat: „glosa spune/.test(a.$("#main").textContent), el ? el[0] : "nesalvat");
  }
  a.key("Enter");
  const salvata = await a.inchide();
  const p2 = a.$("#main .prompt") && a.$("#main .prompt").textContent;
  // runda de Lexic începută: după repornire, Enter pe Start o reia (e activitatea cea mai recentă)
  const st2 = a.storage(); a.close(); a = await deschide(st2);
  a.key("Enter"); await pana(() => a.vizibil("#app"));
  ok("Enter pe Start reia și runda de Lexic începută, la aceeași întrebare", salvata && a.vizibil("#app") && !!p2 && a.$("#main .prompt").textContent === p2 && a.$('#mtabs [data-mod="piese"]').classList.contains("on"), p2);
  // înapoi la Grile: runda de grile se reia exact
  a.click(a.$('#mtabs [data-mod="grile"]')); await pana(() => !!item(a));
  ok("fila Grile reia runda de grile exact (aceeași grilă, aceeași ordine)", a.vizibil("#grile") && item(a) === g3 && afisate(a) === ord3);

  // sfârșitul rundei: rezumatul, cu legături spre fiecare greșeală, și un singur pas următor
  for (let k = 0; k < 12 && !a.$("#gagain"); k++) {
    if (a.$("#gok")) { bifeazaTaste(a, ["A", "B", "C", "D", "E"]); a.key("Enter"); await pana(() => !!a.$("#gnext")); }
    a.key("Enter"); await sleep(50);
  }
  ok("sfârșitul rundei: rezumat cu legături spre fiecare greșeală și un singur pas următor propus", !!a.$("#gagain") && a.$$("#gmain [data-rev]").length >= 1 && a.$$("#gmain button.pri").length === 1, a.$("#gmain").textContent.slice(0, 200));
  a.click(a.$("#gmain [data-rev]")); await sleep(10);
  ok("legătura deschide greșeala peste rezumat", a.vizibil("#drawer") && /Grila greșită/.test(a.$("#drawer").textContent));
  a.key("Escape"); await sleep(10);
  ok("…iar Esc o închide, cu rezumatul neatins", a.$("#drawer").hidden && !!a.$("#gagain"));
  { // sarcina 365: caseta de greșeală se închide și cu Enter (fără să pornească runda următoare); rangul are numele, nu „rangul X”
    const rid = (sql("SELECT continut FROM runde WHERE tip = 'grile'")[0] || {}).continut || null;
    a.click(a.$("#gmain [data-rev]")); await sleep(10);
    const dh = a.$("#drawer .dh").textContent;
    a.key("Enter"); await sleep(30);
    ok("caseta de greșeală se închide cu Enter, iar rezumatul rămâne (Enter nu pornește și runda următoare)",
      /Grila greșită · [DCBAS] · (Nivelul|Excelența|Standardul)/.test(dh) && !/rangul/.test(dh) && a.$("#drawer").hidden && !!a.$("#gagain") &&
      ((sql("SELECT continut FROM runde WHERE tip = 'grile'")[0] || {}).continut || null) === rid, dh);
  }

  // „Doar greșelile” și „Alege secțiunea”
  a.click(a.$('.side [data-nav="start"]')); await sleep(20);
  const ngr = sql("SELECT x.item FROM incercari x WHERE x.rowid = (SELECT y.rowid FROM incercari y WHERE y.item = x.item ORDER BY y.data DESC, y.rowid DESC LIMIT 1) AND x.verdict != 'corect'").length;
  ok("„Doar greșelile” arată câte grile greșite sunt", a.$("#doarGresite").textContent.includes(`(${ngr})`) && ngr > 0, a.$("#doarGresite").textContent + " / " + ngr);
  a.click(a.$("#doarGresite")); await pana(() => !!item(a));
  await pana(() => { const r = sql("SELECT continut FROM runde WHERE tip = 'grile'")[0]; return !!r && JSON.parse(r.continut).sc.k === "gresite"; });
  const gr = new Set(sql("SELECT x.item FROM incercari x WHERE x.rowid = (SELECT y.rowid FROM incercari y WHERE y.item = x.item ORDER BY y.data DESC, y.rowid DESC LIMIT 1) AND x.verdict != 'corect'").map(r => r.item));
  const rG = JSON.parse(sql("SELECT continut FROM runde WHERE tip = 'grile'")[0].continut);
  ok("…și pornește o rundă doar cu ele", rG.itemi.every(x => gr.has(x.item)) && rG.itemi.length === gr.size && rG.sc.k === "gresite", rG.itemi.map(x => x.item).join(","));
  { const st = a.storage(); a.close(); ieriToate(); a = await deschide(st); }
  a.click(a.$("#alegeSec")); await pana(() => a.vizibil("#acop"));
  ok("„Alege secțiunea” deschide Progres în modul de alegere", /Alege secțiunea/.test(a.$("#amain").textContent) && a.$$("#amain [data-gsec]").length > 0);
  a.click(a.$('#amain [data-gsec="proba2005:c1:s1"]')); await pana(() => !!item(a));
  await pana(() => { const r = sql("SELECT continut FROM runde WHERE tip = 'grile'")[0]; return !!r && JSON.parse(r.continut).sc.k === "sectiune"; });
  const rS = JSON.parse(sql("SELECT continut FROM runde WHERE tip = 'grile'")[0].continut);
  const dinS = new Set(PROBA.itemi.filter(i => i.tip === "grila" && i.cerinte.some(c => c.startsWith("proba2005:c1:s1:"))).map(i => i.id));
  ok("„Testează aici” pe o secțiune pune în rundă doar itemii ei", rS.sc.k === "sectiune" && rS.itemi.length > 0 && rS.itemi.every(x => dinS.has(x.item)), rS.itemi.map(x => x.item).join(","));
  ok("nicio eroare în pagină", !a.errors.length, a.errors.join(" | "));
  a.close();

  // ================================================================== SARCINA 16: „Anulează” după „Am citit”, reluarea exactă
  // „Anulează” scoate doar marcajul pus acum; o citire mai veche (altă dată) rămâne
  { const d = new DatabaseSync(DB); d.prepare("DELETE FROM citiri").run(); d.prepare("DELETE FROM runde").run(); d.prepare("INSERT INTO citiri (cerinta, data) VALUES ('proba2005:c1:s1:r01', '2026-12-01T09:00:00')").run(); d.close(); }
  { const x = JSON.parse(fs.readFileSync(path.join(SIS, "lexic.json"), "utf8")); if (x.tyto_app) { delete x.tyto_app.runda; fs.writeFileSync(path.join(SIS, "lexic.json"), JSON.stringify(x, null, 1)); } }
  const modCit0 = sql("SELECT COUNT(*) n FROM modificari WHERE tabel = 'citiri'")[0].n;
  a = await deschide();
  a.click(a.$('.nav[data-nav="progres"]'));
  await pana(() => a.$('#amain [data-cit="proba2005:c1:s1"]'));
  ok("„Anulează” nu apare înainte de „Am citit”", !a.$("#amain [data-anul]"));
  a.click(a.$('#amain [data-cit="proba2005:c1:s1"]'));
  await pana(() => a.$('#amain [data-anul="proba2005:c1:s1"]'));
  const cit1 = sql("SELECT cerinta, data FROM citiri ORDER BY cerinta");
  ok("după „Am citit”, butonul „Anulează” apare imediat, lângă secțiune, și are focusul",
    !!a.$('#amain [data-anul="proba2005:c1:s1"]') && a.w.document.activeElement === a.$('#amain [data-anul="proba2005:c1:s1"]') && cit1.length === 3, cit1.map(r => r.cerinta).join(","));
  a.click(a.$('#amain [data-anul="proba2005:c1:s1"]'));
  await pana(() => a.$('#amain [data-cit="proba2005:c1:s1"]'));
  const cit2b = sql("SELECT cerinta, data FROM citiri"), mods = sql("SELECT id, inainte FROM modificari WHERE tabel = 'citiri' ORDER BY nr").slice(modCit0);
  ok("„Anulează” scoate exact marcajul pus acum; citirea veche (p. 7, 01.12) rămâne", cit2b.length === 1 && cit2b[0].cerinta === "proba2005:c1:s1:r01" && cit2b[0].data === "2026-12-01T09:00:00", JSON.stringify(cit2b));
  ok("anularea lasă urmă în modificari (tabel „citiri”, cu data veche), ca registru.py citiri anuleaza",
    mods.length === 2 && mods.every(m => JSON.parse(m.inainte).cerinta === m.id && /^\d{4}-\d\d-\d\dT/.test(JSON.parse(m.inainte).data)) && !mods.some(m => m.id === "proba2005:c1:s1:r01"), JSON.stringify(mods));
  ok("după anulare, secțiunea are din nou „Am citit” și „Anulează” dispare", !!a.$('#amain [data-cit="proba2005:c1:s1"]') && !a.$("#amain [data-anul]") && /1 citite/.test(a.$('#amain .sec[data-sec="proba2005:c1:s1"] .nums').textContent));
  ok("nicio eroare în pagină (Anulează)", !a.errors.length, a.errors.join(" | "));
  // reluarea exactă: închizi aplicația la mijloc (salvarea de la închidere) și, la redeschidere, „Continuă” duce în același loc
  const redeschide = async x => { const r = await x.inchide(); const st = x.storage(); x.close(); return {r, a: await deschide(st)}; };
  const continuaCe = x => (x.$("#continuaCe") || {}).textContent || "";
  // 1. o rundă de grile, după primul răspuns
  a.click(a.$('.nav[data-nav="start"]'));
  a.$("#testeaza").focus(); a.key("Enter");
  await pana(() => item(a));
  a.w.document.activeElement.blur && a.w.document.activeElement.blur();
  bifeazaTaste(a, corecteAfisate(a)); a.key("Enter");
  await pana(() => a.$("#gnext"));
  a.click(a.$("#gnext"));
  await pana(() => /Grila 2 din/.test(a.$("#gprog").textContent));
  const gItem = item(a), gProg = a.$("#gprog").textContent;
  let z = await redeschide(a); a = z.a;
  ok("reluare, grile: închiderea salvează, iar pe Start „Continuă” arată runda de grile, la grila 2", z.r === true && /^Grile · .* · 2 din \d+$/.test(continuaCe(a)), continuaCe(a));
  a.click(a.$("#continua"));
  await pana(() => item(a));
  ok("reluare, grile: „Continuă” duce la aceeași grilă (2), în aceeași rundă", a.vizibil("#grile") && item(a) === gItem && a.$("#gprog").textContent.split(" · ")[0] === gProg.split(" · ")[0], item(a) + " / " + gItem);
  // 2. o rundă de Lexic (Piese) și una de date (Cifre, Nume sau Liste), fiecare după un răspuns
  const rundaLexic = async (x, mod) => {
    x.click(x.$('.nav[data-nav="teste"]'));
    await pana(() => x.$(`#mtabs [data-mod="${mod}"]`));
    const tab = x.$(`#mtabs [data-mod="${mod}"]`); if (!tab || tab.disabled) return null;
    x.click(tab);
    await pana(() => x.vizibil("#app") && x.$("#main .prompt"));
    if (x.$("#main .opt")) x.click(x.$("#main .opt")); else x.click(x.$("#dk"));
    await pana(() => x.$("#next")); x.click(x.$("#next"));
    await pana(() => /^2 \//.test((x.$("#main .meta > span:last-child") || {}).textContent || ""));
    return {prompt: x.$("#main .prompt").textContent, poz: x.$("#main .meta > span:last-child").textContent};
  };
  const modDate = ["cifre", "nume", "liste"];
  for (const mod of ["piese", "date"]) {
    let m = mod, inainte = null;
    if (mod === "date") { for (const d of modDate) { inainte = await rundaLexic(a, d); if (inainte) { m = d; break; } } }
    else inainte = await rundaLexic(a, mod);
    if (!inainte) { ok(`reluare, ${mod}: copia are ce întreba`, false); continue; }
    z = await redeschide(a); a = z.a;
    const ce = continuaCe(a);
    ok(`reluare, ${m}: pe Start „Continuă” arată runda, la întrebarea 2`, z.r === true && ce.endsWith(" · 2 din " + inainte.poz.split("/ ")[1]), ce);
    a.click(a.$("#continua"));
    await pana(() => a.vizibil("#app") && a.$("#main .prompt"));
    ok(`reluare, ${m}: „Continuă” duce la aceeași întrebare`, a.vizibil("#app") && a.$("#main .prompt").textContent === inainte.prompt && a.$("#main .meta > span:last-child").textContent === inainte.poz, a.$("#main .prompt") && a.$("#main .prompt").textContent);
  }
  // 3. lectura unui lot, cu poziția (primul element vizibil în fereastra lecturii)
  a.click(a.$('.nav[data-nav="biblioteca"]'));
  await pana(() => a.$("#bmain [data-read]"));
  const lot = a.$("#bmain [data-read]") && a.$("#bmain [data-read]").dataset.read;
  ok("Bibliotecă: loturile în lucru se pot citi de aici", !!lot, a.$("#bmain").textContent.slice(-200));
  a.click(a.$("#bmain [data-read]"));
  await pana(() => a.vizibil("#lotv") && a.$$("#lread article.ent").length > 6);
  const arts = a.$$("#lread article.ent"), tinta = arts[5].dataset.id, lv = a.$("#lotv");
  ok("lectura lotului: fișele lotului, cu filele de filtru și „Testează din lot”", arts.length > 6 && a.$$("#lread .lfilt [data-filtru]").length === 6 && !!a.$("#ltest") && !a.$$("#lread [data-test]").length && /Lectură/.test(a.$("#crumb").textContent), arts.length);
  Object.defineProperty(lv, "scrollTop", {value: 1500, writable: true, configurable: true});
  arts.forEach((x, k) => { x.getBoundingClientRect = () => ({top: k < 5 ? -100 : 200, bottom: k < 5 ? 50 : 400, left: 0, right: 0, width: 0, height: 0}); });
  lv.dispatchEvent(new a.w.Event("scroll"));
  await pana(() => JSON.parse(a.storage()["tyto2.lotpos:" + lot] || "null") === tinta, 2000);
  z = await redeschide(a); a = z.a;
  const loc = (JSON.parse(fs.readFileSync(path.join(SIS, "lexic.json"), "utf8")).tyto_app || {}).locuri_loturi || {};
  ok("lectura: locul se scrie în lexic.json (tyto_app.locuri_loturi, comun cu Tyto) la derulare și la închidere", z.r === true && loc[lot] === tinta, JSON.stringify(loc));
  ok("reluare, lectură: pe Start „Continuă” arată lotul și fișa unde ai rămas", continuaCe(a).startsWith("Lectură · ") && continuaCe(a).includes(lot.split("#")[0]), continuaCe(a));
  let derulat = null;
  a.w.Element.prototype.scrollIntoView = function () { if (this.dataset && this.dataset.id) derulat = this.dataset.id; };
  a.click(a.$("#continua"));
  await pana(() => a.vizibil("#lotv") && derulat);
  ok("reluare, lectură: „Continuă” deschide lotul și derulează la aceeași fișă", a.vizibil("#lotv") && derulat === tinta && /Continuă de unde ai rămas/.test((a.$("#resume") || {}).textContent || ""), derulat + " / " + tinta);
  // Esc din lectură duce înapoi la Start; „Continuă” rămâne pe lot
  a.key("Escape");
  ok("Esc din lectură duce înapoi (Start)", a.vizibil("#start") && continuaCe(a).startsWith("Lectură"));
  // 3b. lectura ca listă unică, filtrele pe moduri, „Testează din lot” și fișa modulară (sarcina 363)
  {
    const reg = JSON.parse(fs.readFileSync(path.join(SIS, "registru_apis.json"), "utf8"));
    const ordApis = [];
    (reg.elemente || []).forEach(e => { if (e.lot === lot) ordApis.push([e.ordine ?? 1e6, e.id]); (e.aparitii || []).forEach(x => { if (x.lot === lot) ordApis.push([x.ordine ?? 1e6, e.id]); }); });
    ordApis.sort((x, y) => x[0] - y[0]);
    const byId = new Map((reg.elemente || []).map(e => [e.id, e]));
    const lexEl = () => JSON.parse(fs.readFileSync(path.join(SIS, "lexic.json"), "utf8")).elemente || {};
    const deschideLotul = async () => {
      a.click(a.$('.nav[data-nav="biblioteca"]')); await pana(() => a.$$("#bmain [data-read]").some(b => b.dataset.read === lot));
      a.click(a.$$("#bmain [data-read]").find(b => b.dataset.read === lot)); await pana(() => a.vizibil("#lotv") && a.$$("#lread article.ent").length > 0);
    };
    await deschideLotul();
    if (a.$('#lread [data-filtru="toate"]:not(.on)')) { a.click(a.$('#lread [data-filtru="toate"]')); await sleep(30); }
    const ids = a.$$("#lread article.ent").map(x => x.dataset.id);
    ok("lectura: o singură listă, în ordinea lui Apis, fără secțiuni sau grupuri pe clase", ids.length > 6 && JSON.stringify(ids) === JSON.stringify(ordApis.map(x => x[1])) && !a.$$("#lread h3, #lread .dsec, #lread details").length, ids.length + " / " + ordApis.length);
    const cuSens = a.$$("#lread article.ent.fm").filter(x => { const e = byId.get(x.dataset.id); return e && e.tip !== "capcana" && !x.querySelector(".small .go") && (e.glosa || e.sens); });
    ok("fișa modulară: fiecare element are blocul „Sens” cu glosa (cuvintele simple) în față", cuSens.length > 0 && cuSens.every(x => { const e = byId.get(x.dataset.id), b = x.querySelector(".fsens .fgl"); return b && x.querySelector(".fsens .fml").textContent === "Sens" && b.textContent.replace(/\s+/g, " ").trim() === String(e.glosa || e.sens).replace(/\s+/g, " ").trim(); }), cuSens.length);
    const cuStr = a.$$("#lread article.ent.fm").filter(x => { const e = byId.get(x.dataset.id); return e && !x.querySelector(".small .go") && e.descompunere && / \+ /.test(e.descompunere); });
    ok("fișa modulară: „Structura cuvântului” ca bucăți (dacă lotul are descompuneri)", cuStr.every(x => x.querySelectorAll(".fstr .structura .piesa").length >= 2), cuStr.length);
    const peCap = a.$$("#lread article.ent.fm").filter(x => x.querySelector(".fcap"));
    ok("fișa modulară: „Capcană” doar unde există, în blocul ei", peCap.every(x => /Capcană/.test(x.querySelector(".fcap .fml").textContent)), peCap.length);
    // filtrul Definiții: doar elementele cu definiție, fără să pornească testul
    const nToate = ids.length;
    a.click(a.$('#lread [data-filtru="definitii"]')); await sleep(40);
    const defs = a.$$("#lread article.ent").map(x => x.dataset.id), el0 = lexEl();
    const cuDef = defs.every(id => { const e = byId.get(id); return e && (e.tip === "termen" || e.tip === "notiune") && !!e.definitie && !!e.glosa && e.lexic !== false && !(el0[id] || {}).exclus; });
    const inOrdine = ordApis.map(x => x[1]).filter((id, i, v) => defs.includes(id) && v.indexOf(id) === i);
    ok("filtrul Definiții arată doar elementele cu definiție, în ordinea lui Apis, și nu pornește testul", a.vizibil("#lotv") && !a.vizibil("#app") && defs.length > 0 && defs.length < nToate && cuDef && JSON.stringify(defs) === JSON.stringify(inOrdine) && a.$('#lread [data-filtru="definitii"]').classList.contains("on"), defs.length + " din " + nToate);
    ok("pe filtru, fila arată câte fișe rămân, iar „Testează din lot” poartă modul ales", a.$('#lread [data-filtru="definitii"] .c').textContent === String(defs.length) && /Testează din lot · Definiții/.test(a.$("#ltest").textContent));
    // celelalte file: fiecare filtrează (Piese: părți și forme lungi; datele: doar elementele cu date de acel tip); niciuna nu pornește testul
    let faraTest = true; const det = [];
    for (const m of ["piese", "cifre", "nume", "liste"]) {
      const b = a.$(`#lread [data-filtru="${m}"]`); if (!b || b.disabled) { det.push(m + ":0"); continue; }
      a.click(b); await sleep(30);
      if (a.vizibil("#app") || !a.vizibil("#lotv")) faraTest = false;
      const lst = a.$$("#lread article.ent");
      if (m === "piese" && !lst.every(x => { const e = byId.get(x.dataset.id); return e && (e.tip === "parte" || e.forma_lunga); })) faraTest = false;
      if (m !== "piese" && !lst.every(x => x.querySelector(".datel"))) faraTest = false;
      det.push(m + ":" + lst.length);
    }
    ok("filele Piese, Cifre, Nume, Liste filtrează lista și nu pornesc testul", faraTest, det.join(" "));
    // filtrul ales se păstrează între deschideri (și după repornire)
    a.click(a.$('#lread [data-filtru="definitii"]')); await sleep(30);
    z = await redeschide(a); a = z.a;
    await deschideLotul();
    ok("filtrul ales se păstrează între deschideri (și după repornire)", a.$('#lread [data-filtru="definitii"]').classList.contains("on") && JSON.stringify(a.$$("#lread article.ent").map(x => x.dataset.id)) === JSON.stringify(defs));
    // „Testează din lot” pornește testul pe filtru: Definiții, pe lot; fila numără exact ce numără testul (de întrebat + care așteaptă piesele)
    a.click(a.$("#ltest"));
    await pana(() => a.vizibil("#app") && (a.$("#main .prompt") || /Nimic de întrebat/.test(a.$("#main").textContent)));
    const pt = a.$("#progtxt").textContent, mn = pt.match(/Stăpânite \d+\/(\d+)/), mb = pt.match(/așteaptă piesele (\d+)/);
    const nTest = (mn ? +mn[1] : -1) + (mb ? +mb[1] : 0);
    ok("„Testează din lot” pornește testul pe filtrul ales (Definiții, pe lot)", a.vizibil("#app") && a.$('#mtabs [data-mod="definitii"]').classList.contains("on") && /lotul/.test(a.$("#tscope").textContent), a.$("#tscope").textContent + " | " + pt);
    ok("filtrul Definiții numără exact ce intră în test (aceeași regulă ca runde.js)", nTest === defs.length, nTest + " / " + defs.length);
    // din Teste, filele rămân ce sunt: pornesc runda pe bibliografie
    a.click(a.$('#mtabs [data-mod="piese"]')); await sleep(40);
    ok("din Teste, filele rămân ce sunt: schimbă modul rundei (Piese)", a.vizibil("#app") && !a.vizibil("#lotv") && a.$('#mtabs [data-mod="piese"]').classList.contains("on"), a.$("#tscope").textContent);
    // și la Piese și la date: fila numără exact ce întreabă testul din lot (Piese: fișele; Cifre/Nume/Liste: datele de sub fișe)
    const par = [];
    for (const m of ["piese", "cifre", "nume", "liste"]) {
      await deschideLotul();
      const b = a.$(`#lread [data-filtru="${m}"]`); if (!b || b.disabled) continue;
      a.click(b); await sleep(30);
      const nLista = m === "piese" ? a.$$("#lread article.ent").length : a.$$("#lread article.ent .datel p.dh").length;
      if (!a.$("#ltest").dataset.mod) { par.push(m + ":fără test"); continue; }
      a.click(a.$("#ltest"));
      await pana(() => a.vizibil("#app") && a.$(`#mtabs [data-mod="${m}"]`).classList.contains("on") && /Stăpânite/.test(a.$("#progtxt").textContent));
      const mm = a.$("#progtxt").textContent.match(/Stăpânite \d+\/(\d+)/);
      par.push(`${m}:${nLista}/${mm ? mm[1] : "?"}`);
      if (!mm || +mm[1] !== nLista) par.push("≠");
    }
    ok("filele Piese, Cifre, Nume, Liste numără exact ce întreabă testul din lot", par.length && !par.includes("≠") && !par.some(x => /fără test|\?/.test(x)), par.join(" "));
    // sarcina 395: blocul „Date de examen” e pe orice fișă (și de completare), în orice filtru; pe filele de date, cele de felul filei sunt evidențiate.
    // Cazul din raportul 367: lotul 7 din Genetică medicală, „micronucleu” (fișă de completare), filtrul Nume: ambele date de examen apar.
    {
      const L7 = "Genetică medicală#7", MID = "t:micronucleu";
      const asteptate = [];
      (function cauta(o) { if (Array.isArray(o)) o.forEach(cauta); else if (o && typeof o === "object") { if (o.leg === MID && o.intrebare && !o.ref) asteptate.push(o); Object.values(o).forEach(cauta); } })(JSON.parse(fs.readFileSync(path.join(SIS, "date.json"), "utf8")));
      const ePe7 = !!byId.get(MID) && (byId.get(MID).aparitii || []).some(x => x.lot === L7);
      // lotul 7 activ în copie (tyto_app.stari_loturi), apoi starea de dinainte la loc
      const cuLot = async inapoi => {
        await a.inchide(); const st = a.storage(); a.close();
        const x = JSON.parse(fs.readFileSync(path.join(SIS, "lexic.json"), "utf8"));
        x.tyto_app = x.tyto_app || {};
        const vechi = {s: x.tyto_app.stari_loturi ?? null, i: (x.loturi_inchise || {})[L7] ?? null};
        const s = inapoi ? inapoi.s : {[L7]: "activ"}, i = inapoi ? inapoi.i : null;
        if (s == null) delete x.tyto_app.stari_loturi; else x.tyto_app.stari_loturi = s;
        if (x.loturi_inchise) { if (i) x.loturi_inchise[L7] = i; else delete x.loturi_inchise[L7]; }
        fs.writeFileSync(path.join(SIS, "lexic.json"), JSON.stringify(x, null, 1));
        a = await deschide(st); return vechi;
      };
      if (!ePe7 || asteptate.filter(d => d.tip === "nume").length < 2) ok("sarcina 395: copia are cazul din raport (micronucleu în lotul 7, cu două date de tip nume)", false, `${ePe7} ${asteptate.length}`);
      else {
        a.w.localStorage.setItem("tyto2.lotfiltru", JSON.stringify("toate"));
        const inapoi = await cuLot(null);
        const fisaMicro = () => a.$$("#lread article.ent").find(x => x.dataset.id === MID);
        const datePe = x => x ? [...x.querySelectorAll(".datel p")].map(p => ({t: p.textContent, dh: p.classList.contains("dh")})) : [];
        const are = (lst, dh) => asteptate.every(d => lst.some(p => p.t.includes(d.intrebare) && p.t.includes(d.raspuns) && p.dh === dh));
        a.click(a.$('.nav[data-nav="biblioteca"]')); await pana(() => a.$$("#bmain [data-read]").some(b => b.dataset.read === L7));
        const bl = a.$$("#bmain [data-read]").find(b => b.dataset.read === L7);
        if (bl) { a.click(bl); await pana(() => a.vizibil("#lotv") && a.$$("#lread article.ent").length > 0); }
        const peToate = datePe(fisaMicro()), compT = !!fisaMicro() && /completare/.test(fisaMicro().querySelector(".tip").textContent);
        ok("sarcina 395: pe „Toate”, fișa de completare „micronucleu” din lotul 7 arată ambele date de examen, neevidențiate", !!bl && compT && are(peToate, false), JSON.stringify(peToate));
        const b = a.$('#lread [data-filtru="nume"]');
        if (b && !b.disabled) { a.click(b); await sleep(30); }
        const peNume = datePe(fisaMicro());
        ok("sarcina 395: pe filtrul Nume (lotul 7, „micronucleu”), ambele date de examen apar și sunt evidențiate", !!b && !b.disabled && are(peNume, true), JSON.stringify(peNume));
        const fise = a.$$("#lread article.ent");
        ok("sarcina 395: pe filtrul Nume, fiecare fișă are blocul „Date de examen”, cu datele de tip nume evidențiate", fise.length > 0 && fise.every(x => x.querySelector(".datel p.dh")), fise.length);
        // pe celelalte file, fișa (unde apare) păstrează datele, neevidențiate (nu sunt de felul filei)
        let altele = true; const vaz = [];
        for (const m of ["piese", "definitii", "cifre", "liste"]) {
          const t = a.$(`#lread [data-filtru="${m}"]`); if (!t || t.disabled) continue;
          a.click(t); await sleep(30);
          const x = fisaMicro(); if (x) { vaz.push(m); if (!are(datePe(x), false)) altele = false; }
          if ((m === "cifre" || m === "liste") && !a.$$("#lread article.ent").every(y => y.querySelector(".datel p.dh"))) altele = false;
        }
        ok("sarcina 395: în celelalte filtre, fișa „micronucleu” (unde apare) păstrează datele de examen, neevidențiate", altele, vaz.join(","));
        a.w.localStorage.setItem("tyto2.lotfiltru", JSON.stringify("toate"));
        await cuLot(inapoi);
      }
    }
    a.w.localStorage.setItem("tyto2.lotfiltru", JSON.stringify("toate"));
    ok("nicio eroare în pagină (lectura lotului)", !a.errors.length, a.errors.join(" | "));
    a.click(a.$('.nav[data-nav="start"]')); await sleep(30);
  }
  // 4. o fișă din Dicționar
  a.click(a.$('.nav[data-nav="dict"]'));
  await pana(() => a.$$("#dl [data-sel]").length > 3);
  const fisa = a.$$("#dl [data-sel]")[3].dataset.sel;
  a.click(a.$$("#dl [data-sel]")[3]);
  await pana(() => a.$(`#det article.ent[data-id="${fisa}"]`));
  z = await redeschide(a); a = z.a;
  ok("reluare, Dicționar: pe Start „Continuă” arată fișa", z.r === true && continuaCe(a).startsWith("Dicționar · "), continuaCe(a));
  a.click(a.$("#continua"));
  await pana(() => a.vizibil("#dict") && a.$("#det article.ent"));
  ok("reluare, Dicționar: „Continuă” deschide aceeași fișă", a.vizibil("#dict") && !!a.$(`#det article.ent[data-id="${fisa}"]`), (a.$("#det article.ent") || {dataset: {}}).dataset.id + " / " + fisa);
  ok("nicio eroare în pagină (reluarea)", !a.errors.length, a.errors.join(" | "));
  a.close();

  // ------------------------------------------------------------------ explicațiile pentru student, pe ecranul de verdict (sarcina 39)
  const explBaza = () => JSON.stringify(sql("SELECT * FROM explicatii ORDER BY item"));
  const eb0 = explBaza(), itemi0 = JSON.stringify(sql("SELECT * FROM itemi ORDER BY id"));
  const rg = await fisiere.citesteRegistru(ROOT);
  const rgEx = Object.fromEntries(rg.itemi.filter(i => i.tip === "grila").map(i => [i.id, i.explicatie]));
  ok("fisiere.js: grila vine cu explicația ei (de_ce, capcana); fără explicație, null",
    Object.keys(rgEx).length >= 8 && Object.entries(rgEx).every(([id, x]) => EXPL[id] ? JSON.stringify(x) === JSON.stringify(EXPL[id]) : x === null), JSON.stringify(rgEx).slice(0, 200));
  ok("fisiere.js doar citește explicațiile (baza neschimbată)", explBaza() === eb0 && JSON.stringify(sql("SELECT * FROM itemi ORDER BY id")) === itemi0);
  sql("DELETE FROM runde");   // o rundă nouă, cu toate grilele
  a = await deschide();
  // Start reia runda de Lexic lăsată de testul reluării; „Toată bibliografia” pornește grilele
  a.click(a.$$("#start .variante button").find(b => /Toată bibliografia/.test(b.textContent))); await pana(() => !!item(a));
  ok("o rundă nouă de grile pornește pentru explicații (Start → Toată bibliografia)", !!item(a), a.$("#crumb").textContent);
  const vazute = {corect: 0, gresit: 0, lipsa: 0}, rele = [];
  for (let k = 0; k < 12 && item(a); k++) {
    const id = item(a), bune = corecteAfisate(a), gresit = k % 2 === 1;
    bifeazaTaste(a, gresit ? ["ABCDE".split("").find(l => !bune.includes(l))] : bune);
    a.click(a.$("#gok")); await pana(() => !!a.$("#gnext"));
    if (!a.$("#gnext")) { rele.push(`${id} (grila ${k + 1}): fără ecranul de verdict`); break; }
    // sarcina 365: variante → verdict → explicație → butoane; în explicație: De ce, Capcana, apoi justificarea fiecărei variante
    // bifate greșit sau omise (în ordinea afișării), iar la sfârșit „Vezi pagina”, la dreapta; fără explicație, „fără explicație încă” și justificările
    const ex = a.$("#gexp"), opts = a.$("#gmain .gopts"), pi = PROBA.itemi.find(i => i.id === id), ord = afisate(a);
    const vari = l => pi.variante["ABCDE".indexOf(l)], orig = d => ord["ABCDE".indexOf(d)];
    const bifO = new Set(gresit ? [orig("ABCDE".split("").find(l => !bune.includes(l)))] : bune.map(orig));
    const gr = ord.split("").filter(l => vari(l).corecta !== bifO.has(l));
    const asteptJ = gr.length ? gr : (EXPL[id] ? [] : ord.split("").filter(l => vari(l).corecta));
    const copii = ex ? [...ex.children].map(c => c.className || c.tagName) : [], js = ex ? [...ex.querySelectorAll(".gj")] : [];
    const jBune = js.length === asteptJ.length && js.every((p, k) => p.dataset.j === asteptJ[k] && p.textContent.includes(String(vari(asteptJ[k]).justificare).slice(0, 15)) && !!p.querySelector(".pgb"));
    const loc = !!ex && opts.nextElementSibling === a.$("#gfb") && a.$("#gfb").nextElementSibling === ex && ex.nextElementSibling === a.$("#gact");
    const pag = !!ex && ex.lastElementChild.className === "gexf" && ex.lastElementChild.lastElementChild === a.$("#gpag") && a.$("#gpag").previousElementSibling.className === "sp" && /Vezi pagina/.test(a.$("#gpag").textContent);
    const verd = /✓ Corect|✗ Greșit/.test(a.$("#gverdict").textContent) && (/✗ Greșit/.test(a.$("#gverdict").textContent) === gresit);
    if (EXPL[id]) {
      const bun = loc && pag && verd && jBune && copii[0] === "gde" && copii[1] === "gcap" &&
        ex.querySelector(".gde").textContent === "De ce" + EXPL[id].de_ce && ex.querySelector(".gcap").textContent === "Capcana" + EXPL[id].capcana &&
        (!gr.length || [...ex.children].findIndex(c => c.classList.contains("gj")) > copii.indexOf("gcap")) && !ex.querySelector(".gfara");
      if (bun) vazute[gresit ? "gresit" : "corect"]++; else rele.push(id + ": " + (ex ? copii.join(",") + " " + ex.textContent.slice(0, 200) : "lipsește"));
    } else if (loc && pag && verd && jBune && copii[0] === "gfara" && ex.querySelector(".gfara").textContent === "fără explicație încă" && !ex.querySelector(".gde, .gcap")) vazute.lipsa++;
    else rele.push(id + ": fără explicație, dar " + (ex ? copii.join(",") + " " + js.map(p => p.dataset.j).join("") + "≠" + asteptJ.join("") : "lipsește blocul"));
    const ultima = /Vezi runda/.test(a.$("#gnext").textContent);
    a.click(a.$("#gnext")); await sleep(40);
    if (ultima) break;
    if (a.$("#gexp") && !a.$("#gnext")) rele.push(id + ": blocul rămâne pe grila următoare");
  }
  ok("explicația, sub verdict: „De ce”, „Capcana”, apoi justificarea fiecărei variante bifate greșit sau omise, în ordine, și „Vezi pagina” la dreapta (la răspuns corect și la greșit)",
    vazute.corect >= 1 && vazute.gresit >= 1 && !rele.length, JSON.stringify(vazute) + " " + rele.join(" | "));
  ok("grila fără explicație: „fără explicație încă”, apoi justificările (ale greșelilor sau, la răspuns corect, ale cheii)", vazute.lipsa >= 1 && !rele.length, JSON.stringify(vazute));
  ok("explicația folosește tipografia textului de citit (Atkinson Hyperlegible), eticheta pe cea a interfeței",
    /var\(--txt\)/.test(regula(".gexp p")) && !/italic/.test(regula(".gexp p")) && /var\(--ui\)/.test(regula(".gexl")), regula(".gexp p"));
  ok("nicio eroare în pagină (explicațiile)", !a.errors.length, a.errors.join(" | "));
  a.close();
  // o grilă corectată după explicație: explicația nu se mai arată până nu e recitită (registru.py verifica avertizează)
  const ic = "proba2005:c2:r02:g1", vc = PROBA.itemi.find(i => i.id === ic).variante.map(v => ({...v}));
  const nrc = vc.filter(v => v.corecta).length, kc = vc.findIndex(v => nrc < 4 ? !v.corecta : v.corecta);
  vc[kc].corecta = !vc[kc].corecta;
  const fc = path.join(path.dirname(ROOT), path.basename(ROOT) + "-corectare.json");
  fs.writeFileSync(fc, JSON.stringify({id: ic, variante: vc, motiv: "test: cheia schimbată"})); py("item", "corecteaza", fc); fs.rmSync(fc);
  // de aici înainte grila corectată n-are explicație: probele care urmează nu se mai așteaptă la ea
  delete EXPL[ic]; CORECTE[ic] = vc.map((v, k) => v.corecta ? "ABCDE"[k] : null).filter(Boolean);
  const rg2 = await fisiere.citesteRegistru(ROOT), ver = py("verifica");
  ok("grila corectată după explicație: aplicația n-o mai arată, registru.py verifica cere recitirea",
    rg2.itemi.find(i => i.id === ic).explicatie === null && rg2.itemi.find(i => i.id === "proba2005:c2:r01:g1").explicatie !== null &&
    new RegExp(`ATENȚIE: explicația grilei ${ic} .*recitește explicația`).test(ver), ver.split("\n")[0]);

  // ================================================================== sarcina 42: pornirea, modul focus, fișa termenului, „Discută grila”
  // pornirea: cât se citesc datele, „Se încarcă…” (nu o fereastră goală)
  ok("pornirea: „Se încarcă…” e în pagină de la început, înaintea oricărui alt ecran", /<div id="incarc"[^>]*>\s*<p class="ce">Se încarcă…<\/p>/.test(html) && !/<div id="incarc"[^>]*hidden/.test(html));
  {
    let lasa; const poarta = new Promise(r => { lasa = r; }); let w0 = null;
    const pa = deschide({}, {citeste: async (_, n) => { await poarta; return fisiere.citeste(ROOT, n); }}, {laCreare: w => { w0 = w; }});
    await sleep(200);
    const d0 = w0.document, inc = d0.querySelector("#incarc");
    ok("cât se citesc datele, fereastra arată „Se încarcă…” și ce se citește, nu un ecran gol",
      !!inc && !inc.hidden && /Se încarcă…/.test(inc.textContent) && d0.querySelector("#shell").hidden && d0.querySelector("#setup").hidden && /registru_apis/.test(d0.querySelector("#incarcPas").textContent), inc && inc.textContent);
    lasa(); const a1 = await pa;
    ok("…iar după încărcare dispare și apare Start", a1.$("#incarc").hidden && a1.vizibil("#start") && !a1.errors.length, a1.errors.join(" | "));
    a1.close();
    const a2 = await deschide({}, {citeste: async () => { throw Object.assign(new Error("ENOENT: lipsește"), {code: "ENOENT"}); }}, {faraStart: true});
    await pana(() => !a2.$("#setup").hidden);
    ok("dacă datele nu se pot citi, „Se încarcă…” lasă locul alegerii folderului, cu eroarea", a2.$("#incarc").hidden && !a2.$("#setup").hidden && /Nu găsesc/.test(a2.$("#seterr").textContent), a2.$("#seterr").textContent);
    a2.close();
  }
  // o grilă la care încă nu s-a răspuns (runda în curs poate fi pe verdict sau pe rezumat)
  const neraspunsa = async x => { for (let k = 0; k < 40 && !x.$("#gok"); k++) { if (x.$("#gnext")) x.click(x.$("#gnext")); else if (x.$("#gagain")) x.click(x.$("#gagain")); await sleep(40); } return !!x.$("#gok"); };
  // „Discută grila”: textul ajunge la tytoChat (clipboardul și aplicația le face main.js), cu aplicația din Setări
  const apeluri = [];
  a = await deschide({}, {__chat: {discuta: async (t, app) => { apeluri.push({t, app}); return {copiat: true}; }}});
  a.click(a.$("#totBib")); await pana(() => !!item(a)); await neraspunsa(a);
  const gd = item(a), pd = PROBA.itemi.find(i => i.id === gd), bd = corecteAfisate(a), fd = "ABCDE".split("").find(l => !bd.includes(l));
  bifeazaTaste(a, [...bd, fd]); a.click(a.$("#gok")); await pana(() => !!a.$("#gnext"));
  ok("pe ecranul de verdict e butonul „Discută grila”", a.vizibil("#gdiscuta") && /Discută grila/.test(a.$("#gdiscuta").textContent));
  a.click(a.$("#gdiscuta")); await pana(() => apeluri.length > 0 && !a.$("#toast").hidden);
  const td = (apeluri[0] || {}).t || "";
  ok("„Discută grila” copiază grila ca întrebare: enunțul, toate variantele, cheia, bifele, justificările, explicația",
    td.includes(pd.enunt) && pd.variante.every(v => td.includes(v.text)) && td.includes(`Cheia: ${bd.join(", ")}`) &&
    td.includes(`Eu am bifat: ${[...bd, fd].sort().join(", ")} (greșit; am bifat în plus ${fd})`) && pd.variante.every(v => td.includes(v.justificare)) &&
    (!EXPL[gd] || (td.includes("De ce: " + EXPL[gd].de_ce) && td.includes("Capcana: " + EXPL[gd].capcana))) && /Ce nu înțeleg: $/.test(td) && td.includes(gd), td.slice(0, 300));
  ok("…și deschide aplicația implicită (Claude), cu un mesaj despre lipire", apeluri[0].app === "Claude" && /copiat/.test(a.$("#toast").textContent) && !a.$("#toast").hidden, a.$("#toast").textContent);
  a.click(a.$('.side [data-nav="setari"]')); await sleep(10);
  ok("Setări: alegerea aplicației de chat (Claude, ChatGPT sau doar copiază)", !!a.$("#xChat") && a.$$("#xChat option").map(o => o.value).join("|") === "Claude|ChatGPT|" && a.$("#xChat").value === "Claude");
  a.$("#xChat").value = "ChatGPT"; a.$("#xChat").dispatchEvent(new a.w.Event("change", {bubbles: true}));
  a.click(a.$('.side [data-nav="teste"]')); await sleep(10);
  a.click(a.$("#gdiscuta")); await pana(() => apeluri.length > 1);
  a.click(a.$('.side [data-nav="setari"]')); a.$("#xChat").value = ""; a.$("#xChat").dispatchEvent(new a.w.Event("change", {bubbles: true}));
  a.click(a.$('.side [data-nav="teste"]')); await sleep(10);
  a.click(a.$("#gdiscuta")); await pana(() => apeluri.length > 2);
  ok("aplicația aleasă în Setări se ține minte și se folosește; „doar copiază” nu deschide nimic",
    apeluri[1].app === "ChatGPT" && apeluri[2].app === null && a.storage()["tyto2.chat"] === '""' && apeluri[2].t === td, apeluri.map(x => x.app).join(","));
  ok("main.js deschide doar o aplicație din listă (open -a), iar preload.js dă tytoChat doar în Cognito",
    /APLICATII_CHAT = \["Claude", "ChatGPT"\]/.test(fs.readFileSync(path.join(__dirname, "main.js"), "utf8")) && /if \(NOU\) ipcMain\.handle\("chat:discuta"/.test(fs.readFileSync(path.join(__dirname, "main.js"), "utf8")) &&
    /if \(NOU\) contextBridge\.exposeInMainWorld\("tytoChat"/.test(fs.readFileSync(path.join(__dirname, "preload.js"), "utf8")));
  ok("nicio eroare în pagină („Discută grila”)", !a.errors.length, a.errors.join(" | "));

  // fișa termenului deschisă din grilă: o coloană, termenul, „Pe scurt”, apoi restul în ordine fixă; termenul din grilă rămâne marcat
  const vd0 = a.$("#gmain").innerHTML;
  const lnd = a.$("#gmain .gopt .ln") || a.$("#gmain .gexp .ln") || a.$("#gvezi");
  a.click(lnd); await sleep(10);
  // sarcina 365: caseta e fișa modulară din lectura lotului (Sens / Structura cuvântului / Capcană / Vecini de sens), aceeași ca în Dicționar
  const MODULE = ["Sens", "Structura cuvântului", "Capcană", "Vecini de sens"];
  const modulePe = sel => a.$$(`${sel} article.fm .fml`).map(x => x.textContent);
  const idFisa = a.$("#drawer article.fm") && a.$("#drawer article.fm").dataset.id, mdr = modulePe("#drawer"), pozm = mdr.map(x => MODULE.indexOf(x));
  ok("popoverul din grilă: fișa modulară (titlul, apoi Sens, Structura cuvântului, Capcană, Vecini de sens, în această ordine)",
    a.vizibil("#drawer") && !!idFisa && !!a.$("#drawer article.fm h4").textContent && mdr[0] === "Sens" && pozm.every((x, k) => x >= 0 && (k === 0 || x > pozm[k - 1])) &&
    !a.$("#drawer .pescurt, #drawer #dMai, #drawer #dFull"), mdr.join(" · "));   // așezarea lângă termen (aseazaFisa) cere geometrie reală: o vede testul Electron
  ok("termenul din care s-a deschis rămâne marcat în grilă cât e fișa deschisă", lnd.classList.contains("fisa-din") && a.$$(".fisa-din").length === 1 && /deschisă din grilă/.test(a.$("#drawer .dh").textContent));
  const leg = a.$("#drawer article.fm [data-peek], #drawer article.fm .ln, #drawer article.fm [data-go]");
  if (leg) {
    const t1 = a.$("#drawer article.fm h4").textContent;
    a.click(leg); await sleep(10);
    if (a.$("#drawer #pop") || !a.$("#pop").hidden) { const g = a.$("#pop [data-go]"); if (g) a.click(g); await sleep(10); }
    const t2 = a.$("#drawer article.fm h4").textContent, inapoi = !!a.$("#dInapoi");
    if (inapoi) { a.click(a.$("#dInapoi")); await sleep(10); }
    ok("o legătură din fișă deschide alt termen în aceeași casetă, cu „← înapoi”; termenul din grilă rămâne marcat",
      t2 !== t1 && inapoi && a.$("#drawer article.fm h4").textContent === t1 && !a.$("#dInapoi") && lnd.classList.contains("fisa-din"), `${t1} → ${t2}`);
  } else ok("o legătură din fișă deschide alt termen în aceeași casetă (fișa de probă n-are legături)", true, "fără legături de urmat");
  const fisaDr = a.$("#drawer article.fm").innerHTML;
  a.key("Escape"); await sleep(10);
  ok("Esc închide fișa: marcajul dispare, verdictul e identic", a.$("#drawer").hidden && !a.$$(".fisa-din").length && a.$("#gmain").innerHTML === vd0);
  a.click(lnd); await sleep(10);
  a.key("Enter"); await sleep(10);
  ok("Enter închide popoverul de peste verdict, fără să treacă la grila următoare", a.$("#drawer").hidden && !a.$$(".fisa-din").length && a.$("#gmain").innerHTML === vd0 && !!a.$("#gnext"));
  a.click(lnd); await sleep(10); a.click(a.$("#dOpen")); await pana(() => a.vizibil("#dict") && !!a.$("#det article.fm"));
  ok("aceeași fișă devine fișa din ecranul Dicționar (aceleași module, același conținut)",
    a.vizibil("#dict") && a.$("#det article.fm").dataset.id === idFisa && JSON.stringify(modulePe("#det")) === JSON.stringify(mdr) && a.$("#det article.fm").innerHTML === fisaDr, modulePe("#det").join(" · "));
  a.key("Escape"); await sleep(20);
  ok("…iar Esc te întoarce la verdict, neatins", a.vizibil("#grile") && a.$("#gmain").innerHTML === vd0, a.$("#crumb").textContent);
  if (!a.vizibil("#grile")) { a.click(a.$('.side [data-nav="teste"]')); await sleep(20); }
  a.key("k", {metaKey: true}); a.$("#pq").value = termen.element; a.$("#pq").dispatchEvent(new a.w.Event("input", {bubbles: true})); a.key("Enter"); await sleep(10);
  ok("din ⌘K, fișa se deschide fără termen marcat (nu vine dintr-un loc din grilă)", a.vizibil("#drawer") && !a.$$(".fisa-din").length && !/deschisă din grilă/.test(a.$("#drawer .dh").textContent));
  a.key("Escape"); await sleep(10);
  a.close();

  // modul focus: butonul și tasta F îl pornesc și îl opresc, Esc iese; alegerea rămâne între grile, între runde și la repornire
  a = await deschide();
  a.click(a.$("#totBib")); await pana(() => !!item(a)); await neraspunsa(a);
  const foc = () => a.w.document.body.classList.contains("focus");
  ok("pe ecranul de grile, butonul „Focus” cu tasta lui (F), oprit la început", a.vizibil("#gfocus") && /Focus\s*F/.test(a.$("#gfocus").textContent) && a.$("#gfocus").getAttribute("aria-pressed") === "false" && !foc());
  a.click(a.$("#gfocus"));
  ok("butonul pornește modul focus (și se ține minte)", foc() && a.$("#gfocus").getAttribute("aria-pressed") === "true" && /Ieși din focus\s*esc/.test(a.$("#gfocus").textContent) && a.storage()["tyto2.focus"] === "true");
  const gf = item(a);
  a.key("f");
  ok("tasta F îl oprește", !foc() && a.storage()["tyto2.focus"] === "false");
  a.key("F");
  ok("…și tot ea îl pornește", foc() && item(a) === gf);
  ok("în focus, bara laterală, bara de sus, filele, eticheta, contorul și butoanele secundare se ascund; progresul rămâne o linie subțire",
    /body\.focus \.side,body\.focus \.topbar,body\.focus \.ttabs\{display:none\}/.test(html) && /body\.focus #gmain \.meta,body\.focus #granguri,body\.focus #gask\{display:none\}/.test(html) &&
    /body\.focus #grile \.tmeta>span\{display:none\}/.test(html) && /body\.focus #gact>:not\(#gok\):not\(#gnext\):not\(#ginc\):not\(\.sp\)\{display:none\}/.test(html) && /body\.focus #gseg i\{max-width:none;height:2px\}/.test(html));
  ok("în focus, grila ocupă lățimea de citit a ferestrei, cu literă mai mare", /body\.focus #gmain\{max-width:min\(940px,100%\)\}/.test(html) && /body\.focus \.gopt\{font-size:19px/.test(html) && /body\.focus #gmain \.prompt\.long\{font-size:clamp\(20px/.test(html));
  const b0 = corecteAfisate(a); bifeazaTaste(a, b0);
  ok("în focus, tastele A–E bifează ca înainte", a.$$("#gmain .gopt[aria-checked=true]").length === b0.length && foc());
  a.click(a.$("#gok")); await pana(() => !!a.$("#gnext"));
  ok("după răspuns, focusul rămâne, cu verdictul și explicația", foc() && !!a.$("#gverdict") && (!EXPL[item(a)] || !!a.$("#gexp")));
  a.key("Escape"); await sleep(10);
  ok("Esc iese din focus, pe aceeași grilă (nu pleacă din test)", !foc() && a.vizibil("#grile") && item(a) === gf && !!a.$("#gnext") && a.storage()["tyto2.focus"] === "false");
  a.click(a.$("#gfocus"));
  const lnf = a.$("#gmain .gopt .ln") || a.$("#gmain .gexp .ln");
  if (lnf) { a.click(lnf); await sleep(10); a.key("Escape"); await sleep(10); }
  ok("cu o fișă deschisă în focus, Esc închide întâi fișa, iar focusul rămâne", a.$("#drawer").hidden && foc(), lnf ? "din justificare" : "fără termen în grilă");
  a.key("n", {metaKey: true, shiftKey: true}); await sleep(10);
  a.$("#capTx").focus(); a.key("f");
  ok("tasta F nu schimbă focusul cât scrii (fereastra „Nu-mi place”)", foc());
  a.key("Escape"); await sleep(10);
  a.click(a.$("#gnext")); await sleep(60);
  ok("focusul rămâne la grila următoare", foc() && !!a.$("#gok") && item(a) !== gf);
  a.click(a.$('.side [data-nav="start"]')); await sleep(10);
  ok("în afara grilelor (Start), modul focus nu se aplică, dar alegerea rămâne", !foc() && a.vizibil("#start") && a.storage()["tyto2.focus"] === "true");
  a.click(a.$('.side [data-nav="teste"]')); await sleep(10);
  ok("înapoi la grile, focusul revine singur", foc() && a.vizibil("#grile"));
  for (let k = 0; k < 15 && !a.$("#gagain"); k++) {
    if (a.$("#gok")) { a.click(a.$$("#gmain .gopt")[0]); a.click(a.$("#gok")); await pana(() => !!a.$("#gnext")); }
    if (a.$("#gnext")) { a.click(a.$("#gnext")); await sleep(40); }
  }
  const rezumat = !!a.$("#gagain");
  if (rezumat) { a.click(a.$("#gagain")); await sleep(60); }
  ok("alegerea se păstrează între runde", rezumat && foc() && !!a.$("#gok"));
  const stf = a.storage(); a.close();
  a = await deschide(stf);
  a.click(a.$("#totBib")); await pana(() => !!item(a));
  ok("…și după repornirea aplicației", foc() && a.$("#gfocus").getAttribute("aria-pressed") === "true");
  ok("nicio eroare în pagină (focus)", !a.errors.length, a.errors.join(" | "));
  a.close();

  // ------------------------------------------------------------------ titlul cărții în locul „autor an” (doar afișarea)
  {
    const JUS = " (Proba 2005, p. 12; Referință 2010, p. 3; Necunoscut 1999, p. 4; Proba 2010)";
    const d = new DatabaseSync(DB), jus0 = d.prepare("SELECT item, litera, justificare FROM variante").all().map(r => ({...r}));
    d.prepare("UPDATE variante SET justificare = justificare || ?").run(JUS); d.close();
    const T1 = PROBA.surse.find(x => x.id === "proba2005").titlu, T2 = PROBA.surse.find(x => x.id === "ref2010").titlu;
    a = await deschide();
    a.click(a.$("#totBib")); await pana(() => !!item(a)); await neraspunsa(a);
    bifeazaTaste(a, corecteAfisate(a)); a.click(a.$("#gok")); await pana(() => !!a.$("#gnext"));
    const just = a.$$("#gmain .gopt .just").map(x => x.textContent).join(" | ");
    ok("titlul cărții: în justificări „Proba 2005, p. 12” devine „Titlu, p. 12” (și „Referință 2010”)",
      just.includes(`(${T1}, p. 12; ${T2}, p. 3;`) && !/Proba 2005|Referință 2010/.test(just), just.slice(0, 300) || (a.$("#gmain") && a.$("#gmain").innerHTML.slice(0, 400)));
    ok("titlul cărții: o sursă care nu e în registru (sau alt an) rămâne cum e scrisă",
      just.includes("Necunoscut 1999, p. 4; Proba 2010)"), just.slice(0, 300));
    const jus1 = sql("SELECT item, litera, justificare FROM variante");
    ok("titlul cărții: datele rămân neschimbate (justificările din bază au tot „Proba 2005”)",
      jus1.length === jus0.length && jus1.every(r => r.justificare.endsWith(JUS)));
    ok("nicio eroare în pagină (titlul cărții)", !a.errors.length, a.errors.join(" | "));
    a.close();
    const d2 = new DatabaseSync(DB), up = d2.prepare("UPDATE variante SET justificare = ? WHERE item = ? AND litera = ?");
    jus0.forEach(r => up.run(r.justificare, r.item, r.litera)); d2.close();
  }

  // ------------------------------------------------------------------ sarcina 121: „/” în Dicționar, rândul „ultima sesiune”, Enter din ⌘K
  {
    // rândul despre ultima sesiune: grilele de azi (ultima încercare pe revizia curentă), câte complete, greșeala frecventă și Lexicul
    const pad2 = n => String(n).padStart(2, "0"), d0 = new Date(), azi = `${d0.getFullYear()}-${pad2(d0.getMonth() + 1)}-${pad2(d0.getDate())}`;
    const rg = await fisiere.citesteRegistru(ROOT), ult = rg.ultime.filter(u => String(u.data).slice(0, 10) === azi);
    const lx = Object.values(JSON.parse(fs.readFileSync(path.join(SIS, "lexic.json"), "utf8")).elemente || {}).filter(s => s && s.ultima && String(s.ultima).slice(0, 10) === azi).length;
    a = await deschide({}, {}, {ziNoua: false});
    const ul = a.$("#ultima"), tx = ul ? ul.textContent : "";
    const nc = ult.filter(u => u.verdict === "corect").length, gr = ult.length - nc;
    ok("Start: rândul „ultima sesiune” spune „azi”, câte grile și câte complete, din încercările de azi",
      ult.length > 0 && tx.startsWith(`azi: ${ult.length} ${ult.length === 1 ? "grilă" : "grile"}, ${nc} complete`), `${tx} / ${ult.length}, ${nc}`);
    ok("…cu greșeala frecventă doar dacă azi a fost o grilă greșită, și cu elementele de Lexic de azi",
      /greșeala frecventă: „/.test(tx) === gr > 0 && (lx ? tx.includes(`${lx} ${lx === 1 ? "element" : "elemente"} de Lexic`) : !/de Lexic/.test(tx)), `${tx} / greșite ${gr}, lexic ${lx}`);
    a.close();
    // fără nicio încercare și fără Lexic, rândul lipsește
    a = await deschide({}, {citesteRegistru: async () => { const r = await fisiere.citesteRegistru(ROOT); return {...r, ultime: []}; },
      citeste: async (_, n) => { const t = await fisiere.citeste(ROOT, n); if (n !== "lexic.json") return t; const x = JSON.parse(t); Object.values(x.elemente || {}).forEach(s => { if (s) delete s.ultima; }); return JSON.stringify(x); }});
    ok("…și lipsește când nu există nicio sesiune", a.vizibil("#start") && !a.$("#ultima") && !a.errors.length, (a.$("#ultima") || {}).textContent || a.errors.join(" | "));
    a.close();

    // Enter din ⌘K pe o secțiune, o pagină sau o cerință duce în Progres, cu ținta marcată
    a = await deschide();
    const tip = s => { a.$("#pq").value = s; a.$("#pq").dispatchEvent(new a.w.Event("input", {bubbles: true})); };
    const alege = async (q, re) => {
      a.key("k", {metaKey: true}); await pana(() => a.vizibil("#pal")); tip(q);
      const k0 = a.$$("#pres .pr").findIndex(b => re.test(b.querySelector(".lt").textContent));
      for (let k = 0; k < k0; k++) a.key("ArrowDown");
      a.key("Enter"); await pana(() => a.vizibil("#acop") && !!a.$("#amain .tinta"));
      return k0;
    };
    const sCic = rg.sectiuni.find(s => /Ciclul celular/.test(s.titlu));
    const k1 = await alege("ciclul", /Ciclul celular/), t1 = a.$("#amain .tinta");
    ok("⌘K, Enter pe o secțiune: se deschide Progres, cu secțiunea marcată, iar căutarea se închide",
      k1 >= 0 && a.vizibil("#acop") && a.$("#pal").hidden && !!t1 && t1.matches(".sec") && !!sCic && t1.dataset.sec === sCic.id && a.$$("#amain .tinta").length === 1, t1 && t1.outerHTML.slice(0, 120));
    a.key("Escape"); await sleep(30);
    const cTel = rg.cerinte.find(c => /Telomerii sunt capetele/.test(c.text));
    const k2 = await alege("telomerii sunt", /Telomerii sunt capetele/), t2 = a.$("#amain .tinta");
    ok("⌘K, Enter pe o cerință: Progres, cu cerința marcată și secțiunea ei desfăcută",
      k2 >= 0 && a.vizibil("#acop") && !!t2 && t2.matches("li[data-cer]") && !!cTel && t2.dataset.cer === cTel.id && (!t2.closest("details") || t2.closest("details").open), t2 && t2.outerHTML.slice(0, 120));
    a.key("Escape"); await sleep(30);
    const k3 = await alege("p. 8", /Structura cromozomului/), t3 = a.$("#amain .tinta");
    ok("⌘K, Enter pe o pagină: Progres, cu secțiunea paginii marcată", k3 >= 0 && !!t3 && t3.matches(".sec") && /Structura cromozomului/.test(t3.querySelector("b").textContent), t3 && t3.outerHTML.slice(0, 120));
    ok("nicio eroare în pagină (Enter din ⌘K)", !a.errors.length, a.errors.join(" | "));

    // „/” în Dicționar duce în căutare; în câmp se scrie ca orice literă; pe alt ecran nu face nimic
    a.click(a.$('.side [data-nav="dict"]')); await pana(() => a.vizibil("#dict"));
    if (a.w.document.activeElement && a.w.document.activeElement.blur) a.w.document.activeElement.blur();
    const ev1 = new a.w.KeyboardEvent("keydown", {key: "/", bubbles: true, cancelable: true}); a.w.document.body.dispatchEvent(ev1);
    ok("Dicționar: tasta „/” duce în căutare", ev1.defaultPrevented && a.w.document.activeElement === a.$("#q"));
    const ev2 = new a.w.KeyboardEvent("keydown", {key: "/", bubbles: true, cancelable: true}); a.$("#q").dispatchEvent(ev2);
    ok("…iar în căutare „/” se scrie ca orice caracter", !ev2.defaultPrevented && a.w.document.activeElement === a.$("#q"));
    a.click(a.$('.side [data-nav="start"]')); await pana(() => a.vizibil("#start"));
    if (a.w.document.activeElement && a.w.document.activeElement.blur) a.w.document.activeElement.blur();
    const ev3 = new a.w.KeyboardEvent("keydown", {key: "/", bubbles: true, cancelable: true}); a.w.document.body.dispatchEvent(ev3);
    ok("…și pe alt ecran (Start) „/” nu face nimic", !ev3.defaultPrevented && a.w.document.activeElement !== a.$("#q"));
    ok("nicio eroare în pagină (tasta /)", !a.errors.length, a.errors.join(" | "));
    a.close();
  }

  // ================================================================== SARCINA 351: Progres pe carte → capitol → cerințe, cu starea capitolului
  {
    // starea, calculată direct (stareCapitol): neînceput / în lucru / trecut / stăpânit, pe cerințele capitolului
    a = await deschide();
    const sc = a.w.stareCapitol, R = o => new Map(Object.entries(o)), C = (...ids) => ids.map(id => ({id}));
    const st = (l, r, cit) => sc(l, R(r), new Set(cit || [])).stare;
    ok("starea capitolului: gol → neînceput; nimic citit sau testat → neînceput; o cerință citită sau doar testată → în lucru",
      st([], {}) === "neinceput" && st(C("x", "y"), {}) === "neinceput" && st(C("x", "y"), {}, ["x"]) === "lucru" &&
      st(C("x"), {x: {D: {testata: 1, verificata: 0, confirmata: 0}}}) === "lucru" && st(C("x", "y"), {x: {D: {testata: 1, verificata: 1, confirmata: 0}}}) === "lucru");
    ok("…toate verificate o dată → trecut (chiar dacă una e și confirmată); toate confirmate la revenire → stăpânit",
      st(C("x"), {x: {D: {testata: 1, verificata: 1, confirmata: 0}}}) === "trecut" &&
      st(C("x", "y"), {x: {D: {testata: 1, verificata: 1, confirmata: 1}}, y: {C: {testata: 1, verificata: 1, confirmata: 0}}}) === "trecut" &&
      st(C("x", "y"), {x: {D: {testata: 1, verificata: 1, confirmata: 1}}, y: {D: {testata: 0, verificata: 0, confirmata: 0}, C: {testata: 1, verificata: 1, confirmata: 1}}}) === "stapanit");
    const s4 = sc(C("a", "b", "c", "d"), R({a: {D: {testata: 1, verificata: 1, confirmata: 1}}, b: {D: {testata: 1, verificata: 1, confirmata: 0}}, c: {D: {testata: 1, verificata: 0, confirmata: 0}}}), new Set());
    ok("…și cifrele: citite, verificate, confirmate și cele patru categorii ale barei", s4.n === 4 && s4.verificate === 2 && s4.confirmate === 1 && s4.testate === 3 &&
      JSON.stringify(s4.seg) === JSON.stringify({stapanit: 1, trecut: 1, lucru: 1, neinceput: 1}), JSON.stringify(s4));
    a.close();

    // pe baza de probă: c1 stăpânit (toate confirmate), c2 trecut (toate verificate), ref c1 în lucru (citită), un capitol gol neînceput
    const g = (cer, v, k) => ({cerinta: cer, rang: "D", itemi: 1, testata: 1, verificata: v, confirmata: k});
    const peste = async () => {
      const r = await fisiere.citesteRegistru(ROOT), c1 = r.cerinte.filter(c => c.sectiune.startsWith("proba2005:c1")), c2 = r.cerinte.filter(c => c.sectiune === "proba2005:c2");
      return {...r, ranguri: [...c1.map(c => g(c.id, 1, 1)), ...c2.map(c => g(c.id, 1, 0))], citiri: [{cerinta: "ref2010:c1:r01", data: "2026-12-14T09:00:00"}],
        // capitolul gol stă primul în listă, dar are paginile după c2 (ordinea se face pe pagina_de)
        sectiuni: [{id: "proba2005:c3", sursa: "proba2005", parinte: null, titlu: "Capitolul 3. Capitol fără cerințe", pagina_de: 30, pagina_la: 35, decalaj_pdf: 0, ordine: 0}, ...r.sectiuni],
        surse: r.surse.map(s => s.id === "ref2010" ? {...s, autor_scurt: "Ref", fel: "curs"} : s)};
    };
    a = await deschide({}, {citesteRegistru: peste});
    a.click(a.$('.nav[data-nav="progres"]')); await pana(() => a.vizibil("#acop") && !!a.$("#amain .cap"));
    const stareDe = id => { const c = a.$(`#amain .cap[data-cap="${id}"]`); return c ? c.dataset.stare + "/" + c.querySelector(".stare").textContent + "/" + c.querySelector(".stare").className : "lipsă"; };
    ok("Progres: cărțile, cu numele „autor_scurt an (fel)” dacă există, altfel autorul și anul",
      a.$$("#amain .carte").map(x => x.dataset.sursa + ":" + x.querySelector("h3").firstChild.textContent).join("|") === "proba2005:Proba 2005|ref2010:Ref 2010 (curs)",
      a.$$("#amain .carte h3").map(x => x.textContent).join("|"));
    ok("sub fiecare carte, capitolele fără părinte, în ordinea paginilor, cu numărul din titlu, titlul și paginile",
      a.$$('#amain .carte[data-sursa="proba2005"] > .cap').map(x => x.dataset.cap).join(",") === "proba2005:c1,proba2005:c2,proba2005:c3" &&
      a.$$('#amain .carte[data-sursa="proba2005"] .cap .capnr').map(x => x.textContent).join(",") === "1,2,3" &&
      a.$('#amain .cap[data-cap="proba2005:c1"] .capt').textContent === "Cromozomii umani" && /p\. 7–20/.test(a.$('#amain .cap[data-cap="proba2005:c1"] .capdes').textContent),
      a.$$("#amain .cap").map(x => x.dataset.cap + ":" + x.querySelector(".capdes").textContent).join(" | "));
    ok("starea capitolelor: stăpânit (toate confirmate), trecut (toate verificate), în lucru (o cerință citită), neînceput (capitol gol)",
      stareDe("proba2005:c1") === "stapanit/stăpânit/stare s-stapanit" && stareDe("proba2005:c2") === "trecut/trecut/stare s-trecut" &&
      stareDe("ref2010:c1") === "lucru/în lucru/stare s-lucru" && stareDe("proba2005:c3") === "neinceput/neînceput/stare s-neinceput",
      ["proba2005:c1", "proba2005:c2", "ref2010:c1", "proba2005:c3"].map(stareDe).join(" | "));
    const nums = id => a.$(`#amain .cap[data-cap="${id}"] .capnums`).textContent;
    ok("rândul capitolului: cerințe citite / verificate / confirmate din total și grilele greșite la ultima încercare",
      /0 citite · 4 verificate · 4 confirmate din 4 cerințe/.test(nums("proba2005:c1")) && /\d+ gril\S+ greșit\S+ la ultima încercare/.test(nums("proba2005:c1")) &&
      /1 citită · 0 verificate · 0 confirmate din 1 cerință/.test(nums("ref2010:c1")) && /Nicio cerință/.test(nums("proba2005:c3")), nums("proba2005:c1") + " / " + nums("ref2010:c1"));
    ok("bara subțire, segmentată pe cele patru categorii (doar cele care există), fără bară la capitolul gol",
      a.$$('#amain .cap[data-cap="proba2005:c1"] .bara i').map(i => i.className + ":" + i.getAttribute("style")).join(",") === "b-stapanit:flex:4" &&
      a.$$('#amain .cap[data-cap="proba2005:c2"] .bara i').map(i => i.className).join(",") === "b-trecut" && !a.$('#amain .cap[data-cap="proba2005:c3"] .bara'),
      a.$$('#amain .cap[data-cap="proba2005:c1"] .bara i').map(i => i.className + ":" + i.getAttribute("style")).join(","));
    ok("culorile stărilor: neînceput cerneală ștearsă, în lucru alamă, trecut verde sobru, stăpânit verde plin",
      /\.stare\.s-neinceput\{color:var\(--mut\)\}/.test(html) && /\.stare\.s-lucru\{color:var\(--alama\)/.test(html) && /\.stare\.s-trecut\{color:var\(--ok\)/.test(html) &&
      /\.stare\.s-stapanit\{color:var\(--pan\);background:var\(--ok\)/.test(html) && /--alama:#9C7A43/.test(html) && /--ok:#2F5D46/.test(html));
    ok("capitolul se desface la cerere (secțiunile și cerințele lui) și se strânge la loc",
      (() => { const b = a.$('#amain [data-capdes="proba2005:c1"]'), corp = a.$('#amain .cap[data-cap="proba2005:c1"] .capcorp');
        const inchis = corp.hidden && b.getAttribute("aria-expanded") === "false"; a.click(b); const des = !corp.hidden && b.getAttribute("aria-expanded") === "true" && !!corp.querySelector('.sec[data-sec="proba2005:c1:s1"]');
        a.click(b); return inchis && des && corp.hidden; })());
    ok("fără profil nu apare comutatorul (se vede deja toată biblioteca); nicio eroare", !a.$("#progTot") && !a.errors.length, a.errors.join(" | "));
    a.close();

    // bibliografia activă filtrează: cu „genetica-lp” (cap. 1 și p. 21–23), doar Proba 2005, cap. 1 și 2; „Toată biblioteca” arată tot
    a = await deschide({"tyto2.profil": JSON.stringify("genetica-lp")}, {citesteRegistru: peste});
    a.click(a.$('.nav[data-nav="progres"]')); await pana(() => a.vizibil("#acop") && !!a.$("#amain .cap"));
    const vad = () => a.$$("#amain .cap").map(x => x.dataset.cap).join(",");
    ok("filtrul pe profil: doar cărțile și capitolele cu cerințe din bibliografia activă, cu cifrele ei",
      vad() === "proba2005:c1,proba2005:c2" && /din 1 cerință/.test(nums("proba2005:c2")) && !!a.$("#progTot") && !a.$("#progTot").checked, vad() + " / " + nums("proba2005:c2"));
    a.$("#progTot").checked = true; a.$("#progTot").dispatchEvent(new a.w.Event("change", {bubbles: true})); await sleep(20);
    ok("„Toată biblioteca” arată toate cărțile și capitolele, cu toate cerințele, și ține minte alegerea",
      vad() === "proba2005:c1,proba2005:c2,proba2005:c3,ref2010:c1" && /din 2 cerințe/.test(nums("proba2005:c2")) && a.storage()["tyto2.progTot"] === "true" && /Toată biblioteca/.test(a.$("#amain .crumbp").textContent), vad());
    a.$("#progTot").checked = false; a.$("#progTot").dispatchEvent(new a.w.Event("change", {bubbles: true})); await sleep(20);
    ok("…iar debifat, revine la bibliografia activă", vad() === "proba2005:c1,proba2005:c2" && a.storage()["tyto2.progTot"] === "false", vad());
    // „Grile din capitol”: o rundă din cerințele capitolului (cu subsecțiunile), pe bibliografia activă
    a.click(a.$('#amain [data-gcap="proba2005:c1"]')); await pana(() => !!item(a));
    await pana(() => { const r = sql("SELECT continut FROM runde WHERE tip = 'grile'")[0]; return !!r && JSON.parse(r.continut).sc.id === "proba2005:c1"; });
    const rC = JSON.parse(sql("SELECT continut FROM runde WHERE tip = 'grile'")[0].continut);
    const dinC1 = new Set(PROBA.itemi.filter(i => i.tip === "grila" && i.cerinte.some(c => c.startsWith("proba2005:c1:"))).map(i => i.id));
    ok("„Grile din capitol” pornește o rundă doar din grilele capitolului, cu subsecțiunile lui",
      rC.sc.k === "sectiune" && rC.sc.id === "proba2005:c1" && rC.itemi.length > 0 && rC.itemi.every(x => dinC1.has(x.item)) && rC.profil && rC.profil.id === "genetica-lp", rC.itemi.map(x => x.item).join(","));
    ok("nicio eroare în pagină (Progres pe carte și capitol)", !a.errors.length, a.errors.join(" | "));
    a.close();
    sql("DELETE FROM runde");

    // sarcina 391: „trecut” cere și lotul Apis al capitolului (acoperirea pe paginile lui) închis, cu tot lexicul la ultima treaptă
    {
      const sc = a.w.stareCapitol, R = o => new Map(Object.entries(o)), toate = R({x: {D: {testata: 1, verificata: 1, confirmata: 0}}}), toateK = R({x: {D: {testata: 1, verificata: 1, confirmata: 1}}});
      ok("sarcina 391, starea direct: cerințele verificate și lexicul gata → trecut; lexicul negata → în lucru (și la stăpânit); fără lot → după cerințe",
        sc([{id: "x"}], toate, new Set(), {ok: true}).stare === "trecut" && sc([{id: "x"}], toate, new Set(), {ok: false}).stare === "lucru" &&
        sc([{id: "x"}], toateK, new Set(), {ok: false}).stare === "lucru" && sc([{id: "x"}], toate, new Set(), null).stare === "trecut" &&
        sc([{id: "x"}], R({}), new Set(["x"]), {ok: true}).stare === "lucru");
    }
    const cuLot = (inchis, stapanite) => ({
      citeste: async (_, n) => {
        const t = await fisiere.citeste(ROOT, n);
        if (n === "registru_apis.json") {
          const r = JSON.parse(t);
          r.loturi = {...r.loturi, "Probă#1": {materie: "Probă", nr: 1, data: "2026-12-14", creat: "2026-12-14T00:00:00", surse: "Proba 2005, p. 21–25", presupune: "",
            acoperire: [{sursa: "proba2005", pagina_de: 21, pagina_la: 25}]},
            // un lot pe altă carte, cu aceleași pagini, nu e al capitolului
            "Probă#2": {materie: "Probă", nr: 2, data: "2026-12-14", creat: "2026-12-14T00:00:01", surse: "Ref 2010", presupune: "", acoperire: [{sursa: "ref2010x", pagina_de: 1, pagina_la: 30}]}};
          r.elemente = [...r.elemente, ...["x1", "x2"].map((x, k) => ({id: "p:" + x + "-", element: x + "-", tip: "parte", sens: "probă", glosa: "probă " + x, materie: "Probă", data: "2026-12-14", ordine: k + 1, lot: "Probă#1"})),
            {id: "p:y1-", element: "y1-", tip: "parte", sens: "probă", glosa: "probă y1", materie: "Probă", data: "2026-12-14", ordine: 1, lot: "Probă#2"}];
          return JSON.stringify(r);
        }
        if (n === "lexic.json") {
          const x = JSON.parse(t); x.elemente = x.elemente || {}; x.loturi_inchise = {...(x.loturi_inchise || {})};
          stapanite.forEach(id => { x.elemente[id] = {treapta: 3, stapanit: true}; });
          if (inchis) x.loturi_inchise["Probă#1"] = "2026-12-14"; else delete x.loturi_inchise["Probă#1"];
          return JSON.stringify(x);
        }
        return t;
      },
      citesteRegistru: peste,
    });
    const progres = async (fx) => { a = await deschide({}, fx); a.click(a.$('.nav[data-nav="progres"]')); await pana(() => a.vizibil("#acop") && !!a.$("#amain .cap")); };
    const lexR = id => { const e = a.$(`#amain .cap[data-cap="${id}"] .lexc`); return e ? e.textContent : "lipsă"; };
    await progres(cuLot(true, ["p:x1-", "p:x2-"]));
    ok("sarcina 391: capitol cu cerințele verificate și lotul închis, cu tot lexicul la ultima treaptă → trecut",
      stareDe("proba2005:c2") === "trecut/trecut/stare s-trecut" && lexR("proba2005:c2") === "lexic: 2 din 2 la ultima treaptă" && !a.errors.length, stareDe("proba2005:c2") + " / " + lexR("proba2005:c2") + " / " + a.errors.join(" | "));
    ok("…capitolul fără lot (alt interval, altă carte) rămâne după cerințe și spune „fără lot Apis”",
      stareDe("proba2005:c1") === "stapanit/stăpânit/stare s-stapanit" && lexR("proba2005:c1") === "fără lot Apis" && lexR("ref2010:c1") === "fără lot Apis", lexR("proba2005:c1") + " / " + lexR("ref2010:c1"));
    a.close();
    await progres(cuLot(false, ["p:x1-"]));
    ok("…cu lotul deschis (un element încă jos) → în lucru, cu „lexic: 1 din 2 la ultima treaptă · lot deschis”",
      stareDe("proba2005:c2") === "lucru/în lucru/stare s-lucru" && lexR("proba2005:c2") === "lexic: 1 din 2 la ultima treaptă · lot deschis" && !a.errors.length, stareDe("proba2005:c2") + " / " + lexR("proba2005:c2"));
    a.close();
    await progres(cuLot(true, ["p:x1-"]));
    ok("…și cu lotul închis, dar un element sub ultima treaptă → tot în lucru", stareDe("proba2005:c2") === "lucru/în lucru/stare s-lucru" && lexR("proba2005:c2") === "lexic: 1 din 2 la ultima treaptă", lexR("proba2005:c2"));
    a.close();
  }

  // ------------------------------------------------------------------ sarcina 365: cele patru stări pe o grilă cu 2 corecte, verdictul, explicația, progresul
  {
    a = await deschide();
    a.click(a.$("#totBib")); await pana(() => !!item(a)); await neraspunsa(a);
    for (let k = 0; k < 30 && !(a.$("#gok") && CORECTE[item(a)].length === 2); k++) {
      if (a.$("#gok")) { bifeazaTaste(a, corecteAfisate(a)); a.click(a.$("#gok")); await pana(() => !!a.$("#gnext")); }
      if (a.$("#gnext")) a.click(a.$("#gnext")); else if (a.$("#gagain")) a.click(a.$("#gagain"));
      await sleep(40);
    }
    const id = item(a), bune = corecteAfisate(a), fals = "ABCDE".split("").filter(l => !bune.includes(l)), ord = afisate(a);
    ok("sarcina 365: o grilă cu două variante corecte, pentru cele patru stări", !!a.$("#gok") && bune.length === 2, id);
    // progresul rundei sus, subțire: un segment pe grilă, deasupra grilei
    const nr = +((a.$("#gmain .meta").textContent.match(/\/\s*(\d+)/) || [])[1] || 0);
    ok("progresul rundei (1–10) stă sus, ca linie subțire, câte un segment pe grilă",
      nr >= 1 && nr <= 10 && a.$$("#gseg i").length === nr && !!(a.$("#gseg").compareDocumentPosition(a.$("#gmain")) & a.w.Node.DOCUMENT_POSITION_FOLLOWING) &&
      /#gseg i\{max-width:none;height:3px\}/.test(html), `${nr} / ${a.$$("#gseg i").length}`);
    bifeazaTaste(a, [bune[0], fals[0]]); a.click(a.$("#gok")); await pana(() => !!a.$("#gnext"));
    const st = Object.fromEntries(a.$$("#gmain .gopt.vd").map((d, k) => ["ABCDE"[k], d.dataset.stare]));
    const asteptat = Object.fromEntries("ABCDE".split("").map(l => [l, l === bune[0] ? "ab" : l === bune[1] ? "ao" : l === fals[0] ? "fb" : "fl"]));
    const gs = l => a.$$("#gmain .gopt.vd")["ABCDE".indexOf(l)].querySelector(".gs").textContent;
    ok("patru stări pe grila cu 2 corecte: bifat corect (✓), omis („trebuia bifat”), bifat greșit (✗), nebifat corect (fără marcaj)",
      JSON.stringify(st) === JSON.stringify(asteptat) && gs(bune[0]) === "✓ bifat corect" && gs(bune[1]) === "○ trebuia bifat" && gs(fals[0]) === "✗ bifat greșit" &&
      fals.slice(1).every(l => !/[✓✗○]/.test(a.$$("#gmain .gopt.vd")["ABCDE".indexOf(l)].textContent)), JSON.stringify(st));
    ok("stările se despart prin culoare: verde plin (bifat corect), doar contur verde (omis), sanguină plină (bifat greșit), fără culoare (nebifat corect)",
      /\.gopt\.v-ab,\.gopt\.v-ab:hover\{border-color:var\(--ok\);box-shadow:inset 4px 0 0 var\(--ok\);background:var\(--okbg\)\}/.test(html) &&
      /\.gopt\.v-ao,\.gopt\.v-ao:hover\{border:1\.5px dashed var\(--ok\);box-shadow:none;background:var\(--pan\)\}/.test(html) &&
      /\.gopt\.v-fb,\.gopt\.v-fb:hover\{border-color:var\(--bad\);box-shadow:inset 4px 0 0 var\(--bad\);background:var\(--badbg\)\}/.test(html) &&
      /--ok:#2F5D46/.test(html) && /--bad:#A3472B/.test(html) && /\.gopt\.v-fl \.gs\{position:absolute/.test(html));
    const ch = [...a.$("#gmain .card").children].filter(e => !e.hidden && !e.classList.contains("ranguri")).map(e => e.id || e.className);
    ok("verdictul mare („✗ Greșit”) vine imediat sub variante, înaintea explicației",
      ch.indexOf("gfb") === ch.indexOf("gopts vdone") + 1 && ch.indexOf("gexp") === ch.indexOf("gfb") + 1 && /^✗ Greșit/.test(a.$("#gverdict").textContent) &&
      a.$("#gverdict").classList.contains("gverd") && /#gfb \.fb\.gverd>b:first-child\{font:700 28px/.test(html), ch.join(","));
    const ex = a.$("#gexp"), copii = [...ex.children].map(c => c.classList.contains("gexl") ? c.textContent : c.className), js = a.$$("#gexp .gj").map(p => p.dataset.j);
    const ordJ = ord.split("").filter(l => [bune[1], fals[0]].map(d => ord["ABCDE".indexOf(d)]).includes(l));
    const cuExpl = !!EXPL[id];
    ok("explicația în ordine: de ce e cheia așa, capcana, apoi justificarea variantei omise și a celei bifate greșit, apoi „Vezi pagina” la dreapta",
      (cuExpl ? copii[0] === "gde" && copii[1] === "gcap" : copii[0] === "gfara") && copii.includes("Unde ai greșit") &&
      copii.indexOf("Unde ai greșit") > (cuExpl ? 1 : 0) && JSON.stringify(js) === JSON.stringify(ordJ) &&
      a.$$("#gexp .gj").every(p => /^[A-E] · (○ trebuia bifat|✗ bifat greșit)/.test(p.textContent)) && copii[copii.length - 1] === "gexf" &&
      ex.lastElementChild.lastElementChild === a.$("#gpag"), copii.join(" > ") + " " + js.join(""));
    a.click(a.$("#gpag")); await sleep(10);
    ok("„Vezi pagina”, la cerere, deschide pagina în dreapta", a.vizibil("#sursa") && a.$("#tlay").classList.contains("cu-sursa"));
    a.key("Escape"); await sleep(10);
    // după răspuns, totul (enunț, variante, verdict) încape fără derulare: enunțul are 16–17 px, variantele rămân pe rândul lor
    ok("enunțul grilei e în Atkinson Hyperlegible, de 17 px; variantele nu se desfac singure (verdictul rămâne pe același ecran)",
      /#gmain \.prompt\.long\{font:400 17px\/1\.5 var\(--txt\)/.test(html) && a.$$("#gmain .gopt.deschisa").length === 0);
    // focusul păstrat: în focus, verdictul și explicația rămân, cu „Vezi pagina”
    a.click(a.$("#gfocus"));
    ok("în modul focus rămân variantele cu stările lor, verdictul și explicația cu „Vezi pagina”", a.w.document.body.classList.contains("focus") && a.$$("#gmain .gopt.vd").length === 5 && !!a.$("#gverdict") && !!a.$("#gexp #gpag"));
    a.click(a.$("#gfocus"));
    ok("nicio eroare în pagină (sarcina 365)", !a.errors.length, a.errors.join(" | "));
    a.close();
  }

  // ================================================================== SARCINA 389: încrederea („sigur” / „ghicesc”) la grile
  {
    { const d = new DatabaseSync(DB); d.prepare("DELETE FROM runde").run(); d.close(); }
    const raspunsDe = id => { const r = sql("SELECT raspuns, verdict FROM incercari WHERE id = ?", id)[0]; return r ? {...JSON.parse(r.raspuns), verdict: r.verdict} : null; };
    const ultimaInc = it => sql("SELECT id FROM incercari WHERE item = ? ORDER BY rowid DESC LIMIT 1", it).map(r => r.id)[0];
    const nInc = () => sql("SELECT COUNT(*) n FROM incercari")[0].n;
    let a = await deschide();
    a.w.startGrile({k: "tot"}); await pana(() => !!item(a));
    const btn = () => a.$$("#ginc .ginc").map(b => b.dataset.inc + ":" + b.getAttribute("aria-pressed")).join(",");
    ok("înainte de „Verifică”: „Sigur” (S) și „Ghicesc” (G), niciunul ales implicit", btn() === "sigur:false,ghicesc:false" && /Sigur/.test(a.$("#ginc").textContent) && /Ghicesc/.test(a.$("#ginc").textContent), btn());
    a.key("s"); const s1 = btn(); a.key("s"); const s2 = btn(); a.key("g"); const s3 = btn();
    ok("tastele S și G aleg încrederea; a doua apăsare o scoate", s1 === "sigur:true,ghicesc:false" && s2 === "sigur:false,ghicesc:false" && s3 === "sigur:false,ghicesc:true", [s1, s2, s3].join(" | "));
    // 1) ghicesc + corect → „de confirmat”
    let n0 = nInc();
    const i1 = item(a); bifeazaTaste(a, corecteAfisate(a)); a.click(a.$("#gok"));
    await pana(() => !!a.$("#gnext")); await pana(() => nInc() > n0);
    const r1 = raspunsDe(ultimaInc(i1));
    ok("încrederea se salvează în răspunsul încercării (raspuns.incredere = „ghicesc”)", !!r1 && r1.incredere === "ghicesc" && r1.verdict === "corect", JSON.stringify(r1));
    ok("„ghicesc și corect” apare ca „de confirmat”", !!a.$("#gincet .badge.dc") && /de confirmat/.test(a.$("#gincet").textContent) && /Doar greșelile/.test(a.$("#gincet").textContent) && !a.$("#gexp.desfacuta"), a.$("#gfb").textContent);
    // 2) sigur + greșit → eticheta sanguină și explicația desfăcută
    a.click(a.$("#gnext")); await pana(() => !!a.$("#gok"));
    n0 = nInc();
    const i2 = item(a); a.click(a.$('#ginc [data-inc="sigur"]')); bifeazaTaste(a, ["A", "B", "C", "D", "E"]); a.click(a.$("#gok"));
    await pana(() => !!a.$("#gnext")); await pana(() => nInc() > n0);
    const r2 = raspunsDe(ultimaInc(i2));
    ok("„sigur și greșit”: încrederea salvată și eticheta vizibilă, sanguină", !!r2 && r2.incredere === "sigur" && r2.verdict === "gresit" && !!a.$("#gincet .badge.sg") && /sigur, dar greșit/.test(a.$("#gincet").textContent) &&
      /\.badge\.sg\{color:var\(--pan\);background:var\(--bad\)/.test(html), JSON.stringify(r2));
    ok("…și explicația se deschide desfăcută: toate justificările variantelor, la vedere", !!a.$("#gexp.desfacuta") && a.$$("#gmain .gopt.vd").length === 5 && a.$$("#gmain .gopt.vd").every(d => d.classList.contains("deschisa")));
    // reluarea după repornire păstrează încrederea pe ecranul de verdict
    await sleep(80);
    const st = a.storage(); a.close(); a = await deschide(st);
    a.key("Enter"); await pana(() => !!item(a));
    ok("runda reluată arată același verdict, cu „sigur, dar greșit”", item(a) === i2 && !!a.$("#gnext") && !!a.$("#gincet .badge.sg"), item(a));
    // 3) fără alegere: nimic nou
    a.click(a.$("#gnext")); await pana(() => !!a.$("#gok"));
    n0 = nInc();
    const i3 = item(a); bifeazaTaste(a, corecteAfisate(a)); a.click(a.$("#gok"));
    await pana(() => !!a.$("#gnext")); await pana(() => nInc() > n0);
    const r3 = raspunsDe(ultimaInc(i3));
    ok("fără alegere: răspunsul nu are încredere și verdictul arată ca înainte", !!r3 && !("incredere" in r3) && r3.verdict === "corect" && !a.$("#gincet") && !a.$("#gexp.desfacuta"), JSON.stringify(r3));
    ok("nicio eroare în pagină (sarcina 389)", !a.errors.length, a.errors.join(" | "));
    await sleep(80); a.close();
    // „Doar greșelile”, după repornire (din bază): greșitele și cele de confirmat
    a = await deschide();
    a.click(a.$("#doarGresite")); await pana(() => !!item(a));
    await pana(() => { const r = sql("SELECT continut FROM runde WHERE tip = 'grile'")[0]; return !!r && JSON.parse(r.continut).sc.k === "gresite"; });
    const gres = new Set(JSON.parse(sql("SELECT continut FROM runde WHERE tip = 'grile'")[0].continut).itemi.map(x => x.item));
    a.click(a.$('.side [data-nav="start"]')); await sleep(20);
    const ngrSql = sql("SELECT x.item FROM incercari x JOIN itemi i ON i.id = x.item AND i.revizie = x.revizie WHERE x.rowid = (SELECT y.rowid FROM incercari y WHERE y.item = x.item AND y.revizie = x.revizie ORDER BY y.data DESC, y.rowid DESC LIMIT 1) AND x.verdict != 'corect'").length;
    ok("„ghicesc și corect” intră la „Doar greșelile”, „sigur și greșit” la fel, iar cea fără alegere, corectă, nu", gres.has(i1) && gres.has(i2) && !gres.has(i3) &&
      a.$("#doarGresite").textContent.includes(`(${ngrSql + 1})`), [...gres].join(",") + " / " + a.$("#doarGresite").textContent + " / " + ngrSql);
    a.close();
    // până la un răspuns corect sigur: un corect fără alegere o lasă de confirmat, unul sigur o scoate
    const rev1 = sql("SELECT revizie FROM itemi WHERE id = ?", i1)[0].revizie;
    const incerc = (id, incredere, min) => fisiere.salveazaIncercareGrila(ROOT, {id, item: i1, revizie: rev1, data: `2099-01-01T10:0${min}:00`,
      raspuns: {bifate: CORECTE[i1], afisare: "ABCDE".split(""), ...(incredere ? {incredere} : {})}, timp_ms: 1000, traseu: "obisnuit"});
    const ultima1 = async () => (await fisiere.citesteRegistru(ROOT)).ultime.find(u => u.item === i1);
    await incerc("t389-1", null, 1); const u1 = await ultima1();
    await incerc("t389-2", "sigur", 2); const u2 = await ultima1();
    const rea = await incerc("t389-3", "poate", 3).then(() => false, e => /Încrederea/.test(e.message));
    ok("„de confirmat” rămâne după un corect fără alegere și dispare după un corect sigur; altă valoare de încredere e refuzată",
      !!u1 && u1.de_confirmat === true && u1.incredere == null && !!u2 && u2.de_confirmat === false && u2.incredere === "sigur" && rea, JSON.stringify([u1, u2]));
  }

  // ------------------------------------------------------------------ fisiere.js: semnalările sub lacătul comun
  const lacat = path.join(SIS, "lexic.json.lock");
  fs.writeFileSync(lacat, JSON.stringify({pid: process.pid, host: os.hostname(), cine: "test", moment: new Date().toISOString()}));
  const t0 = Date.now();
  const p = fisiere.adaugaSemnalare(ROOT, "semnalari", {id: "test-lacat-1", la: "2026-12-10T10:12:00+02:00", text: "sub lacăt", context: {ecran: "teste"}});
  await sleep(400);
  const scrisSubLacat = linii(path.join(SIS, "semnalari.jsonl")).some(x => x.id === "test-lacat-1");
  fs.unlinkSync(lacat); await p;
  ok("semnalarea așteaptă lacătul comun (lexic.json.lock) și scrie după ce e lăsat", !scrisSubLacat && linii(path.join(SIS, "semnalari.jsonl")).some(x => x.id === "test-lacat-1") && Date.now() - t0 >= 400);
  await fisiere.adaugaSemnalare(ROOT, "semnalari", {id: "test-lacat-1", la: "2026-12-10T10:12:00+02:00", text: "sub lacăt", context: {}});
  ok("aceeași semnalare (același id) trimisă de două ori rămâne una", linii(path.join(SIS, "semnalari.jsonl")).filter(x => x.id === "test-lacat-1").length === 1);
  const respins = await fisiere.adaugaSemnalare(ROOT, "altceva", {id: "abcdef", la: "2026-12-10T10:12:00+02:00", text: "x"}).then(() => false, () => true);
  const faraFus = await fisiere.adaugaSemnalare(ROOT, "idei", {id: "abcdefg", la: "2026-12-10T10:12:00", text: "x"}).then(() => false, () => true);
  ok("fisiere.js refuză alt fișier decât semnalari/idei și un moment fără fus orar", respins && faraFus && !fs.existsSync(lacat));
  const pagRea = await fisiere.paginaSursa(ROOT, "proba2005", 999).then(() => false, e => /nu există/.test(e.message));
  const sursaRea = await fisiere.paginaSursa(ROOT, "nu-exista", 3).then(() => false, () => true);
  ok("pagina sursei: refuză o pagină sau o sursă care nu există", pagRea && sursaRea);
  ok("formatele vechi neatinse: lexic.json rămâne JSON valid, cu aceleași chei de sus", (() => { const x = JSON.parse(fs.readFileSync(path.join(SIS, "lexic.json"), "utf8")), y = JSON.parse(lexic0); return Object.keys(y).every(k => k in x); })());

  console.log(results.join("\n"));
  const fail = results.filter(r => r.startsWith("FAIL")).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join("\n")); console.log("FAIL excepție: " + (e && e.stack || e)); process.exit(1); });
