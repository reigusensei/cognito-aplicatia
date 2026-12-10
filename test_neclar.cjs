// Reproduce cele 7 semnalări „Neclar” din 2026-12-02 în aplicația Tyto, pe o copie a datelor:
// node test_neclar.cjs app.html <folderul Cognito copiat>
const fs = require("fs");
const {JSDOM, VirtualConsole} = require("jsdom");
const citesteInterfata = require("./test_html.cjs");
// modulul de fișiere al aplicației, cu folderul Cognito mutat pe copia datelor
const fisiere = require(require("path").join(__dirname, "fisiere.js"));
const [, , HTML, ROOT] = process.argv;
const PREF = "~/Desktop/Medicina/Cognito";
const map = p => p.startsWith(PREF) ? ROOT + p.slice(PREF.length) : p;
const LEXP = ROOT + "/Sistem/lexic.json";
const LEX0 = fs.readFileSync(LEXP, "utf8");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const ok = (name, cond, info) => results.push(`${cond ? "OK  " : "FAIL"} ${name}${info ? " — " + info : ""}`);

async function deschide(stari) {
  const lex = JSON.parse(LEX0);
  Object.assign(lex.elemente, stari);
  fs.writeFileSync(LEXP, JSON.stringify(lex, null, 1));
  const errors = [];
  let salveaza;
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => errors.push(String(e && e.message)));
  const html = citesteInterfata(HTML);
  const dom = new JSDOM(html, {url: "https://tyto.test/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.CSS = {escape: s => String(s).replace(/["\\]/g, "\\$&")};
      w.Element.prototype.scrollIntoView = function () {};
      w.scrollTo = () => {};
      w.tytoFisiere = {
        citeste: (r, n) => fisiere.citeste(map(r), n),
        actualizeazaLexic: (r, m) => fisiere.actualizeazaLexic(map(r), m),
        laInchidere: fn => { salveaza = fn; },
      };
    }});
  const w = dom.window, d = w.document;
  for (let i = 0; i < 100 && d.querySelector("#start").hidden; i++) await sleep(50);
  return {w, d, errors, salveaza};
}
const click = (w, el) => el.dispatchEvent(new w.MouseEvent("click", {bubbles: true}));

// pornește modul pe Genetică și ajunge la itemul cerut (e singurul „în lucru”, deci vine primul)
async function laItem(w, d, mod, intrebare) {
  click(w, d.querySelector("#goDict")); await sleep(40);
  const sel = d.querySelector("#tmat"); sel.value = "Genetică medicală"; sel.dispatchEvent(new w.Event("change", {bubbles: true})); await sleep(40);
  const b = [...d.querySelectorAll("#read .tline [data-test]")].find(x => x.textContent.startsWith(mod));
  click(w, b); await sleep(80);
  for (let i = 0; i < 10; i++) {
    if (d.querySelector(".prompt") && d.querySelector(".prompt").textContent === intrebare) return true;
    if (d.querySelector(".opt")) click(w, d.querySelector(".opt")); else { d.querySelector("#in").value = "x"; click(w, d.querySelector("#ok")); }
    await sleep(20); if (d.querySelector("#next")) { click(w, d.querySelector("#next")); await sleep(20); }
  }
  return false;
}
async function scrie(w, d, text) { d.querySelector("#in").value = text; click(w, d.querySelector("#ok")); await sleep(40); return d.querySelector("#fb").textContent; }

const CAZURI = [
  {id: "gen-lp12-3-06", mod: "Cifre", q: "Formula lungimii relative (Lr)", ras: "(p + q)/(23 cromozomi) × 1000", bun: true, text: "set haploid", nume: "Lr: varianta „23 cromozomi” e acceptată"},
  {id: "gen-lp12-3-06", mod: "Cifre", q: "Formula lungimii relative (Lr)", ras: "(p + q)/(46 cromozomi) × 1000", bun: false, text: "set haploid", nume: "Lr: „46 cromozomi” rămâne greșit, iar nota explică setul haploid", neclar: true},
  {id: "gen-lp12-3-05", mod: "Cifre", q: "Formula indicelui morfologic (Im)", ras: "q/p", bun: false, text: "La ce folosește", nume: "Im: după răspuns apare la ce folosește formula"},
  {id: "gen-lp12-3-09", mod: "Nume", q: "Exemplu de agent cromozomoclazic folosit la evidențierea situsurilor fragile", ras: "colchicina", bun: false, text: "Antifolic =", nume: "antifolic: după răspuns apare ce înseamnă"},
  {id: "gen-lp12-1-03", mod: "Liste", q: "Cromozomii metacentrici", ras: "1, 9, 16, Y", bun: false, text: "Celelalte liste", nume: "metacentrici: după răspuns apare ce sunt celelalte liste"},
  {id: "gen-lp12-0-08", mod: "Liste", q: "Unde se reactivează telomeraza după naștere", ras: "celulele stem din măduva osoasă, tumorile", bun: true, text: "", nume: "telomeraza: răspunsul cărții e acceptat, iar nicio variantă greșită nu mai e de fapt corectă"},
  {id: "gen-lp12-16-10", mod: "Nume", q: "Tipul și mărimea cromozomilor din grupa F", ras: "metacentrici, mici", bun: true, text: "", nume: "grupa F: „metacentrici, mici” e acceptat"},
  {id: "gen-lp12-16-10", mod: "Nume", q: "Tipul și mărimea cromozomilor din grupa F", ras: "mici metacentrici", bun: true, text: "", nume: "grupa F: „mici metacentrici” e acceptat"},
];

(async () => {
  for (const c of CAZURI) {
    const {w, d, errors, salveaza} = await deschide({["date:" + c.id]: {element: c.q, treapta: 3, stapanit: null, greseli_t3: 0}});
    const gasit = await laItem(w, d, c.mod, c.q);
    if (!gasit) {
      ok(c.nume, false, "itemul n-a apărut în rundă");
      await salveaza();
      w.close();
      continue;
    }
    const fb = await scrie(w, d, c.ras);
    const corect = /^Corect/.test(fb);
    ok(c.nume, corect === c.bun && (!c.text || fb.includes(c.text)) && !errors.length, fb.slice(0, 140) + (errors.length ? " | erori: " + errors.join("; ") : ""));
    if (c.neclar) {
      click(w, d.querySelector("#neclar"));
      const salvat = await salveaza();
      const st = JSON.parse(fs.readFileSync(LEXP, "utf8")).elemente["date:" + c.id] || {};
      ok("„Neclar” salvează răspunsul scris, verdictul și treapta", salvat && st.raspuns_neclar === c.ras && st.verdict_neclar === "greșit" && st.treapta_neclar === 3 && !!st.glosa_neclara,
        JSON.stringify({raspuns_neclar: st.raspuns_neclar, verdict_neclar: st.verdict_neclar, treapta_neclar: st.treapta_neclar}));
    } else if (!await salveaza()) ok("runda s-a salvat înainte de închidere", false);
    w.close();
  }
  // varianta greșită „gameții, celulele stem” (corectă de fapt) nu mai e printre variante
  const D = JSON.parse(fs.readFileSync(ROOT + "/Sistem/date.json", "utf8"));
  const t = D.banci.flatMap(b => b.itemi).find(x => x.id === "gen-lp12-0-08");
  ok("telomeraza: „gameții, celulele stem” nu mai e variantă greșită", !t.variante.some(v => /gamet/.test(v)), t.variante.join(" | "));
  fs.writeFileSync(LEXP, LEX0);
  console.log(results.join("\n"));
  if (results.some(r => r.startsWith("FAIL"))) process.exitCode = 1;
})().catch(e => {
  console.log(results.join("\n"));
  console.error("EXCEPȚIE:", e);
  fs.writeFileSync(LEXP, LEX0);
  process.exitCode = 1;
});
