// Test al aplicației Tyto (tema de noapte, dicționarul cu listă și intrare, istoricul „Înapoi”) pe o copie a datelor reale:
// node test_tyto.cjs index.html <folderul Cognito copiat>
const fs = require("fs");
const {JSDOM, VirtualConsole} = require("jsdom");
// modulul de fișiere al aplicației, cu folderul Cognito mutat pe copia datelor
const fisiere = require(require("path").join(__dirname, "fisiere.js"));
const [, , HTML, ROOT] = process.argv;
const PREF = "~/Desktop/Medicina/Cognito";
const map = p => p.startsWith(PREF) ? ROOT + p.slice(PREF.length) : p;
const errors = [];
const vc = new VirtualConsole();
vc.on("jsdomError", e => errors.push("jsdomError: " + (e && e.message)));
vc.on("error", e => errors.push("console.error: " + e));
const html = fs.readFileSync(HTML, "utf8").replace('<script type="module">', "<script>");
const dom = new JSDOM(html, {
  url: "https://tyto.test/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) {
    w.CSS = {escape: s => String(s).replace(/["\\]/g, "\\$&")};
    w.Element.prototype.scrollIntoView = function () { w.__scrolled = this.dataset ? (this.dataset.id || this.dataset.sel) : "?"; };
    w.scrollTo = () => {};
    w.tytoFisiere = {citeste: (r, n) => fisiere.citeste(map(r), n), actualizeazaLexic: (r, m) => fisiere.actualizeazaLexic(map(r), m)};
  },
});
const w = dom.window, d = w.document, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const ok = (name, cond, info) => results.push(`${cond ? "OK  " : "FAIL"} ${name}${info ? " — " + info : ""}`);
const click = el => { if (!el) throw new Error("element lipsă la clic"); el.dispatchEvent(new w.MouseEvent("click", {bubbles: true})); };
const art = id => d.querySelector(`#det article.ent[data-id="${id}"]`);
const row = id => d.querySelector(`#dl [data-sel="${id}"]`);
const letter = c => $$(".abc button").find(b => b.textContent === c);
const search = async q => { $("#q").value = q; $("#q").dispatchEvent(new w.Event("input", {bubbles: true})); await sleep(250); };

(async () => {
  for (let i = 0; i < 100 && $("#start").hidden; i++) await sleep(50);
  ok("pornește și arată ecranul de start", !$("#start").hidden, $("#seterr").textContent);
  ok("ecranul de start are legenda cerului", /stăpânite|noi|în lucru/.test($("#slegend").textContent), $("#slegend").textContent);
  const lotBtns = $$("[data-read]");
  ok("loturile deschise au butonul de citire", lotBtns.length >= 1, lotBtns.map(b => b.dataset.read + ": " + b.textContent).join(" | "));
  const gen = lotBtns.find(b => b.dataset.read.startsWith("Genetic"));

  // lotul: citire, apoi „continuă de unde ai rămas”
  click(gen); await sleep(50);
  ok("lotul se deschide, fără butonul de continuare la prima citire", !$("#lotv").hidden && !$("#resume"));
  ok("în lot, butonul înapoi spune unde duce", $("#lStart").textContent === "← Start", $("#lStart").textContent);
  w.localStorage.setItem("tyto2.lotpos:" + gen.dataset.read, JSON.stringify("t:indicele centromeric (ic)"));
  click($("#lStart")); await sleep(30);
  ok("„Înapoi” din lot duce la Start", !$("#start").hidden);
  const gen2 = $$("[data-read]").find(b => b.dataset.read === gen.dataset.read);
  ok("pe start, butonul devine „Continuă lectura”", gen2 && gen2.textContent === "Continuă lectura", gen2 && gen2.textContent);
  w.__scrolled = null; click(gen2); await sleep(50);
  ok("„Continuă lectura” duce la elementul la care ai rămas", w.__scrolled === "t:indicele centromeric (ic)", w.__scrolled);
  ok("în lot apare butonul „Continuă de unde ai rămas”", !!$("#resume") && $("#resume").textContent.includes("indicele centromeric"), $("#resume") && $("#resume").textContent);

  // părțile din descompunere, clicabile; panoul lateral
  const withDec = $$("#lread .dec button[data-peek]");
  ok("în lot, părțile din descompuneri se deschid cu un clic", withDec.length > 50, withDec.length + " linkuri");
  click(withDec[0]); await sleep(30);
  ok("clicul pe o parte deschide panoul lateral, fără să părăsească lotul", !$("#drawer").hidden && !$("#lotv").hidden, $("#drawer h4") && $("#drawer h4").textContent);
  click($("#dX")); await sleep(10);

  // Dicționarul
  click($("#lDict")); await sleep(50);
  ok("Dicționarul nu mai are meniul de clase", !$("#tree") && !$("#nav") && !$("#dmat"));
  ok("Dicționarul are bara de litere", $$(".abc button").length > 10, $$(".abc button").map(b => b.textContent).join(""));
  ok("Dicționarul are testul pe tot dicționarul sau pe o materie", !!$("#tmat") && $$("#tmat option").length >= 3, $$("#tmat option").map(o => o.textContent).join(", "));
  ok("din Dicționar, înapoi duce la lot", /lotul/.test($("#dStart").textContent), $("#dStart").textContent);

  // căutarea „Ic”
  await search("Ic");
  const hits = $$("#read .hit b").map(b => b.textContent);
  ok("căutarea „Ic” dă întâi indicele centromeric", hits[0] === "indicele centromeric (Ic)", hits.slice(0, 4).join(" | "));
  await search("-ploid");
  const h2 = $$("#read .hit b").map(b => b.textContent);
  ok("căutarea „-ploid” dă întâi partea de cuvânt", h2[0] === "-ploid", h2.slice(0, 4).join(" | "));
  await search("ploid");
  const h3 = $$("#read .hit b").map(b => b.textContent);
  ok("căutarea „ploid”, fără cratimă, dă tot partea de cuvânt întâi", h3[0] === "-ploid", h3.slice(0, 4).join(" | "));
  click($("#read .hit")); await sleep(50);
  const pl = art("p:-ploid");
  ok("fișa părții -ploid arată cuvintele în care apare", !!pl && /aneuploidie/.test(pl.textContent) && /triploid/.test(pl.textContent));
  ok("rezultatele căutării rămân în listă după alegere", $$("#read .hit").length > 1);
  await search("Ic");
  click($("#read .hit")); await sleep(50);
  const ic = art("t:indicele centromeric (ic)");
  ok("clic pe rezultat: fișa Ic, la litera I", !!ic && $(".abc button.on").textContent === "I");
  const icRel = ic && ic.querySelector(".rel");
  ok("fișa Ic are „Apare în: criterii cantitative”", !!icRel && /criterii cantitative/.test(icRel.textContent), icRel && icRel.textContent);

  // linkul din fișă deschide altă intrare, iar „Înapoi” se întoarce la Ic
  const cc = $$("#det [data-peek]").find(b => b.dataset.peek === "t:criterii cantitative");
  click(cc); await sleep(30);
  const ca = art("t:criterii cantitative");
  const links = ca ? [...ca.querySelectorAll(".ln")].map(x => x.textContent + "→" + x.dataset.id) : [];
  ok("în „criterii cantitative”, L, Lr, R, Ic, Im se deschid cu un clic", ["L", "Lr", "R", "Ic", "Im"].every(a => links.some(l => l.startsWith(a + "→"))), links.join(", "));
  ok("după un link, butonul înapoi numește intrarea de dinainte", $("#dStart").textContent === "← indicele centromeric (Ic)", $("#dStart").textContent);
  click($("#dStart")); await sleep(30);
  ok("„Înapoi” se întoarce la Ic", !!art("t:indicele centromeric (ic)") && !$("#dict").hidden);
  await search("raportul brațelor");
  click($$("#read .hit").find(h => /raportul brațelor/.test(h.textContent))); await sleep(50);
  const rr = art("t:raportul bratelor (r)"), rrel = rr && rr.querySelector(".rel");
  ok("„benzile R” (acridin orange, marcaj T) nu mai trimit la raportul brațelor", !!rr && !/acridin|marcaj T/i.test(rrel ? rrel.textContent : ""), rrel ? rrel.textContent : "fără „Apare în”");

  // elementele scoase din Lexic se văd
  click(letter("L")); await sleep(50);
  ok("clic pe o literă golește căutarea", $("#q").value === "" && !$$("#read .hit").length);
  ok("lungimea relativă (Lr), scoasă din Lexic, apare în Dicționar", !!row("t:lungimea relativa (lr)"));
  click(letter("G")); await sleep(50); click(row("t:grupele de cromozomi (a–g)")); await sleep(30);
  const ga = art("t:grupele de cromozomi (a–g)");
  ok("grupele de cromozomi (A–G) apar, cu datele lor de examen", !!ga && ga.querySelectorAll(".datel p").length >= 5, ga && ga.querySelectorAll(".datel p").length + " date");
  click(letter("M")); await sleep(50); click(row("t:meioza")); await sleep(30);
  const mei = art("t:meioza");
  ok("datele legate înainte de categorii apar pe termen (meioză)", !!mei && /profazei I/.test(mei.textContent), "");

  // câte intrări are tot alfabetul
  const reg = JSON.parse(fs.readFileSync(ROOT + "/Sistem/registru_apis.json", "utf8"));
  const asteptate = reg.elemente.filter(e => e.tip !== "capcana").map(e => e.id).sort();
  const alfabet = [], lit = $$(".abc button").map(b => b.textContent);
  for (const c of lit) { click(letter(c)); await sleep(5); alfabet.push(...$$("#dl .er").map(b => b.dataset.sel)); }
  ok("toate elementele din registrul copiat (fără capcane) sunt în alfabet, fiecare o dată",
    JSON.stringify(alfabet.sort()) === JSON.stringify(asteptate), alfabet.length + " intrări pe " + lit.length + " litere");

  // testul de formule: fără treapta cu indicii
  const lex = JSON.parse(fs.readFileSync(ROOT + "/Sistem/lexic.json", "utf8"));
  const greseliMax = Math.max(0, ...Object.values(lex.elemente).map(v => v.greseli_t3 || 0));
  lex.elemente["date:gen-lp12-3-04"] = {element: "Formula Ic", treapta: 2, stapanit: null, greseli_t3: greseliMax + 1};
  fs.writeFileSync(ROOT + "/Sistem/lexic.json", JSON.stringify(lex, null, 1));
  w.dispatchEvent(new w.Event("focus")); await sleep(100);
  click($("#tToggle")); await sleep(10);
  ok("butonul „Testează” deschide panoul cu testul", !$("#tpanel").hidden);
  $("#tmat").value = "Genetică medicală"; $("#tmat").dispatchEvent(new w.Event("change", {bubbles: true})); await sleep(50);
  const cif = $$("#read .tline [data-test]").find(b => /Cifre/.test(b.textContent));
  click(cif); await sleep(80);
  ok("din test, înapoi duce la intrarea din Dicționar", $("#tBack").textContent === "← meioză", $("#tBack").textContent);
  let sawFormulaT3 = false, sawT2data = false;
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 10 && $(".card") && !$(".card.sum"); i++) {
      const badge = $(".badge").textContent, prompt = $(".prompt").textContent;
      if (/treapta 2/.test(badge)) sawT2data = true;
      if (/Formula indicelui centromeric/.test(prompt)) { sawFormulaT3 = /treapta 3/.test(badge) && !$(".hint"); $("#in").value = "p/(p + q) × 100"; click($("#ok")); }
      else if ($(".opt")) { const opts = $$(".opt"); click(opts[0]); }
      else { $("#in").value = "x"; click($("#ok")); }
      await sleep(20);
      click($("#next")); await sleep(20);
    }
    if ($("#again")) { click($("#again")); await sleep(40); }
  }
  await sleep(300);
  const lex2 = JSON.parse(fs.readFileSync(ROOT + "/Sistem/lexic.json", "utf8"));
  ok("formula aflată la treapta 2 e întrebată la treapta 3, fără indicii", sawFormulaT3);
  ok("nicio formulă sau valoare nu apare la treapta 2", !sawT2data);
  const banca = JSON.parse(fs.readFileSync(ROOT + "/Sistem/date.json", "utf8"));
  const cifre = new Set(banca.banci.flatMap(b => b.itemi.filter(i => ["valoare", "formula"].includes(i.tip)).map(i => "date:" + i.id)));
  const fv = Object.entries(lex2.elemente).filter(([k, v]) => cifre.has(k) && v.treapta === 2);
  ok("după răspunsuri, nicio dată cu cifre nu stă la treapta 2", fv.length === 0, fv.map(([k]) => k).join(", "));
  ok("formula Ic e stăpânită după răspunsul corect", !!(lex2.elemente["date:gen-lp12-3-04"] || {}).stapanit);
  click($("#tBack")); await sleep(50);
  ok("„Înapoi” din test se întoarce în Dicționar, la meioză", !$("#dict").hidden && !!art("t:meioza"));
  click($("#dStart")); await sleep(30);
  ok("încă un „Înapoi” duce la lot", !$("#lotv").hidden);
  click($("#lStart")); await sleep(30);
  ok("și încă unul la Start", !$("#start").hidden);
  d.dispatchEvent(new w.KeyboardEvent("keydown", {key: "[", metaKey: true, bubbles: true})); await sleep(20);
  ok("⌘[ pe Start nu strică nimic", !$("#start").hidden);

  ok("fără erori JavaScript", errors.length === 0, errors.slice(0, 5).join(" || "));
  console.log(results.join("\n"));
  process.exitCode = results.some(x => x.startsWith("FAIL")) ? 1 : 0;
  w.close();
})().catch(e => { console.log(results.join("\n")); console.log("EXCEPȚIE:", e && e.stack); process.exit(1); });
