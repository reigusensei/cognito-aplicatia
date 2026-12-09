// Probă pe aplicația Electron adevărată (main.js, preload.js, fisiere.js, index.html), pe o copie a datelor:
// electron test_electron.cjs <folderul Cognito copiat>
// Verifică: pornirea, fonturile locale, nicio cerere în afara fișierelor aplicației, accesul doar la cele trei fișiere,
// și închiderea: fereastra se închide doar după o salvare reușită; la o salvare întârziată sau eșuată rămâne deschisă,
// cu eroarea, „Încearcă din nou” și „Închide oricum” (și la ⌘Q).
const path = require("path");
const fs = require("fs");
const os = require("os");
const {app, BrowserWindow} = require("electron");

const ROOT = path.resolve(process.argv[process.argv.length - 1]);
const SIS = path.join(ROOT, "Sistem"), LEXP = path.join(SIS, "lexic.json"), LACAT = LEXP + ".lock";
if (!fs.existsSync(LEXP)) { console.log("FAIL copia datelor lipsește: " + LEXP); process.exit(1); }
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "tyto-test-")));   // fără poziții salvate: drumul implicit

// folderul Cognito implicit (~/Desktop/Medicina/Cognito) e mutat pe copie; orice alt drum e refuzat
const fisiere = require("./fisiere");
const PREF = "~/Desktop/Medicina/Cognito";
const map = r => { if (!String(r).startsWith(PREF)) throw new Error("drum neașteptat: " + r); return ROOT + String(r).slice(PREF.length); };
// fiecare funcție a modulului care primește folderul (și cele care vor veni) e mutată pe copie, ca niciuna să nu atingă Sistem/ real
const atinse = [];
for (const [nume, f] of Object.entries(fisiere)) {
  if (typeof f !== "function") continue;
  fisiere[nume] = (r, ...a) => { atinse.push(nume === "citeste" ? "citește " + a[0] : nume); return f(map(r), ...a); };
}
// registrul nou: o bază de probă în copie, făcută cu registru.py (pe copie) din proba_registru.json
const {execFileSync} = require("child_process");
const REGPY = path.join(__dirname, "..", "Sistem", "registru.py"), DB = path.join(SIS, "cognito.db");
const py = (...a) => execFileSync("python3", [REGPY, "--dosar", ROOT, ...a], {encoding: "utf8"});
fs.rmSync(DB, {force: true}); fs.rmSync(path.join(SIS, ".copii"), {recursive: true, force: true});
py("init");
const PROBA = path.join(os.tmpdir(), `tyto-proba-${process.pid}.json`);
fs.copyFileSync(path.join(__dirname, "proba_registru.json"), PROBA); py("importa", PROBA); fs.rmSync(PROBA);
py("item", "verifica", "proba2005:c1:s2:r01:g1", "--de", "GPT");
const rundaDB = () => { const {DatabaseSync} = require("node:sqlite"); const d = new DatabaseSync(DB); try { const r = d.prepare("SELECT continut FROM runde WHERE tip = 'grile'").get(); return r ? JSON.parse(r.continut) : null; } finally { d.close(); } };
const incercariDB = () => { const {DatabaseSync} = require("node:sqlite"); const d = new DatabaseSync(DB); try { return d.prepare("SELECT COUNT(*) n FROM incercari").get().n; } finally { d.close(); } };

const results = [];
const ok = (name, cond, info) => results.push(`${cond ? "OK  " : "FAIL"} ${name}${info ? " — " + info : ""}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const citesteLex = () => JSON.parse(fs.readFileSync(LEXP, "utf8"));
const scrisDupa = (lex0, lex) => Object.keys(lex.elemente).filter(k => JSON.stringify(lex.elemente[k]) !== JSON.stringify(lex0.elemente[k]));
const blocheaza = () => fs.chmodSync(SIS, 0o555), deblocheaza = () => fs.chmodSync(SIS, 0o755);
const timer = setTimeout(() => { deblocheaza(); console.log(results.join("\n")); console.log("FAIL proba n-a terminat în 120 s"); app.exit(1); }, 120000);

require("./main.js");
app.removeAllListeners("window-all-closed");   // între probe aplicația rămâne pornită; fiecare probă are fereastra ei

async function fereastraNoua(prima) {
  if (!prima) app.emit("activate");
  let win = null;
  for (let i = 0; i < 100 && !win; i++) { win = BrowserWindow.getAllWindows()[0]; if (!win) await sleep(50); }
  // o fereastră închisă nu mai răspunde: fără limită, proba ar aștepta până la cele 120 s
  const js = code => Promise.race([win.webContents.executeJavaScript(code, true),
    sleep(10000).then(() => { throw new Error("pagina n-a răspuns în 10 s la: " + code.slice(0, 80)); })]);
  for (let i = 0; i < 200; i++) { try { if (await js(`!document.querySelector("#start").hidden`)) break; } catch (e) {} await sleep(50); }
  let inchisa = false; win.on("closed", () => { inchisa = true; });
  return {win, js, inchisa: () => inchisa};
}
async function pornesteTestul(js) {
  await js(`document.querySelector("#goDict").click()`); await sleep(100);
  await js(`(() => { const s = document.querySelector("#tmat"); s.value = "Genetică medicală"; s.dispatchEvent(new Event("change", {bubbles: true})); })()`); await sleep(100);
  await js(`[...document.querySelectorAll("#read .tline [data-test]")].find(b => b.textContent.startsWith("Piese")).click()`); await sleep(200);
  return js(`(document.querySelector(".prompt") || {}).textContent || ""`);
}
// Runda în curs se reia la aceeași întrebare, cu verdictul afișat dacă se răspunsese: atunci „Continuă” duce la următoarea.
async function raspunde(js) {
  for (let i = 0; i < 5; i++) {
    const r = await js(`(() => {
      const o = document.querySelector(".opt:not(:disabled)"), inp = document.querySelector("#in"), okb = document.querySelector("#ok");
      if (o) { o.click(); return "raspuns"; }
      if (inp && okb) { inp.value = "x"; okb.click(); return "raspuns"; }
      const n = document.querySelector("#next"); if (n) { n.click(); return "continua"; }
      return "nimic";
    })()`);
    if (r === "raspuns") return;
    if (r === "nimic") break;
    await sleep(200);
  }
  throw new Error("nu găsesc o întrebare la care să răspund");
}
const fereastraInchidere = js => js(`(() => { const d = document.querySelector("#closing"); return d.hidden ? null : {msg: document.querySelector("#closingMsg").textContent, sus: Math.min(...[...d.querySelectorAll("button")].map(b => b.getBoundingClientRect().top)), activ: !document.querySelector("#closeRetry").disabled}; })()`);
async function asteapta(cond, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await cond(); if (v) return v; await sleep(50); } return null; }

app.whenReady().then(async () => {
  // ---------------------------------------------------------------- pornirea, izolarea, fonturile, rețeaua
  let {win, js, inchisa} = await fereastraNoua(true);
  ok("pornește din main.js și arată ecranul de start, cu datele din copie", await js(`!document.querySelector("#start").hidden`), await js(`document.querySelector("#seterr").textContent`));
  ok("pagina n-are acces la Node (izolată)", await js(`typeof require === "undefined" && typeof process === "undefined"`));
  ok("modulul de fișiere e singura legătură cu discul", await js(`Object.keys(window.tytoFisiere).sort().join(",")`) === "actualizeazaLexic,citeste,citesteRegistru,inchide,laInchidere,marcheazaCitite,salveazaIncercareGrila,salveazaRundaGrile");
  ok("bara de sus a ferestrei mută fereastra", await js(`getComputedStyle(document.querySelector("#drag")).height === "36px"`));
  const fonts = await js(`document.fonts.ready.then(() => Promise.all([document.fonts.load('16px "Atkinson Hyperlegible"'), document.fonts.load('600 20px "Cormorant Garamond"')])).then(() => [...document.fonts].filter(f => f.status === "loaded").map(f => f.family.replace(/"/g, "") + " " + f.weight))`);
  ok("fonturile se încarcă din aplicație", fonts.some(f => f.startsWith("Atkinson Hyperlegible")) && fonts.some(f => f.startsWith("Cormorant Garamond")), [...new Set(fonts)].join(", "));
  const res = await js(`performance.getEntriesByType("resource").map(e => e.name)`);
  ok("nicio cerere în afara fișierelor aplicației", res.every(u => u.startsWith("file:")), res.filter(u => !u.startsWith("file:")).join(", ") || res.length + " fișiere locale");
  ok("internetul e blocat", await js(`fetch("https://example.com/").then(() => "a mers", e => "blocat")`) === "blocat");

  // ---------------------------------------------------------------- registrul: grilele din cognito.db, prin modulul de fișiere
  ok("cu cognito.db în copie, Start arată grilele", await js(`!document.querySelector("#registru").hidden && /8 grile/.test(document.querySelector("#grileStart").textContent)`), await js(`document.querySelector("#grileStart").textContent`));
  await js(`document.querySelector("#gStart").click()`); await sleep(150);
  ok("o grilă are 5 variante", await js(`document.querySelectorAll(".gopt").length`) === 5);
  await js(`document.querySelector(".gopt").click(); document.querySelector("#gok").click()`);
  ok("răspunsul la grilă ajunge în cognito.db", !!await asteapta(() => incercariDB() === 1, 3000));
  const rg = await asteapta(() => { const r = rundaDB(); return r && r.raspunsuri && r.raspunsuri[0] ? r : null; }, 3000);
  ok("runda de grile, cu răspunsul dat, ajunge în cognito.db prin preload (pentru „Continuă”)", !!rg && rg.i === 0 && rg.itemi[0].ordine.length === 5, JSON.stringify(rg || {}).slice(0, 120));
  ok("corectarea arată pagina fiecărei variante", await js(`[...document.querySelectorAll(".gopt .pg")].length === 5 && [...document.querySelectorAll(".gopt .pg")].every(p => /p[.] [0-9]+ [(]PDF [0-9]+[)]/.test(p.textContent))`), await js(`(document.querySelector(".gopt .pg") || {}).textContent`));
  await js(`document.querySelector("#gBack").click()`); await sleep(100);
  ok("„Înapoi” din grile duce la Start", await js(`!document.querySelector("#start").hidden`));

  // ---------------------------------------------------------------- 1. închiderea normală, imediat după un răspuns
  let lex0 = citesteLex();
  ok("testul pornește", !!await pornesteTestul(js));
  let t0 = Date.now();
  await raspunde(js); win.close();
  await asteapta(() => inchisa(), 5000);
  let noi = scrisDupa(lex0, citesteLex());
  ok("închiderea imediat după un răspuns: fereastra se închide după salvare, răspunsul e în lexic.json", inchisa() && noi.length === 1, `${noi.join(", ")}, ${Date.now() - t0} ms`);

  // ---------------------------------------------------------------- 2. salvarea întârzie (lexic.json ținut de alt proces)
  ({win, js, inchisa} = await fereastraNoua());
  lex0 = citesteLex(); await pornesteTestul(js);
  fs.writeFileSync(LACAT, JSON.stringify({pid: process.pid, host: os.hostname(), cine: "tyto.py (proba)", moment: "proba"}));
  await raspunde(js); t0 = Date.now(); win.close();
  let f = await asteapta(() => fereastraInchidere(js), 7000);
  ok("salvarea întârzie: fereastra rămâne deschisă și spune de ce", !inchisa() && !!f && /întârzie/.test(f.msg) && Date.now() - t0 >= 4900, f ? `${Date.now() - t0} ms: ${f.msg.slice(0, 70)}` : "fără mesaj");
  ok("butoanele ferestrei de închidere nu stau în fâșia de sus", !!f && f.sus > 36, f && "la " + Math.round(f.sus) + " px");
  fs.rmSync(LACAT, {force: true});
  await sleep(300);
  await js(`document.querySelector("#closeRetry").click()`);
  await asteapta(() => inchisa(), 5000);
  noi = scrisDupa(lex0, citesteLex());
  ok("după eliberarea lui lexic.json, „Încearcă din nou” salvează și închide", inchisa() && noi.length === 1, noi.join(", "));

  // ---------------------------------------------------------------- 3. salvarea eșuează, apoi reușește
  ({win, js, inchisa} = await fereastraNoua());
  lex0 = citesteLex(); await pornesteTestul(js);
  blocheaza();
  try {
    await raspunde(js); t0 = Date.now(); win.close();
    f = await asteapta(() => fereastraInchidere(js), 3000);
    ok("salvarea eșuează: fereastra rămâne deschisă, cu eroarea", !inchisa() && !!f && /n-a reușit/.test(f.msg) && /EACCES/.test(f.msg), f ? `${Date.now() - t0} ms: ${f.msg.slice(0, 90)}` : "fără mesaj");
    await js(`document.querySelector("#closeRetry").click()`);
    await sleep(800);
    f = await fereastraInchidere(js);
    ok("„Încearcă din nou” cât timp tot nu se poate scrie: rămâne deschisă", !inchisa() && !!f && f.activ && /n-a reușit/.test(f.msg));
  } finally { deblocheaza(); }
  await js(`document.querySelector("#closeRetry").click()`);
  await asteapta(() => inchisa(), 5000);
  noi = scrisDupa(lex0, citesteLex());
  ok("după repararea folderului, „Încearcă din nou” salvează și închide", inchisa() && noi.length === 1, noi.join(", "));

  // ---------------------------------------------------------------- 4. „Închide oricum”
  ({win, js, inchisa} = await fereastraNoua());
  lex0 = citesteLex(); await pornesteTestul(js);
  blocheaza();
  try {
    await raspunde(js); win.close();
    f = await asteapta(() => fereastraInchidere(js), 3000);
    await js(`document.querySelector("#closeAnyway").click()`);
    await asteapta(() => inchisa(), 3000);
  } finally { deblocheaza(); }
  ok("„Închide oricum” închide fereastra fără salvare", !!f && inchisa() && scrisDupa(lex0, citesteLex()).length === 0);

  // ---------------------------------------------------------------- 5. ⌘Q cu salvarea eșuată
  ({win, js, inchisa} = await fereastraNoua());
  lex0 = citesteLex(); await pornesteTestul(js);
  let iese = false; app.once("will-quit", ev => { iese = true; ev.preventDefault(); });
  blocheaza();
  try {
    await raspunde(js); app.quit();
    f = await asteapta(() => fereastraInchidere(js), 3000);
    await sleep(500);
    ok("⌘Q cu salvarea eșuată: aplicația nu iese, fereastra arată eroarea", !inchisa() && !iese && !!f && /n-a reușit/.test(f.msg));
  } finally { deblocheaza(); }
  await js(`document.querySelector("#closeRetry").click()`);
  await asteapta(() => inchisa(), 5000);
  noi = scrisDupa(lex0, citesteLex());
  ok("după reparare, „Încearcă din nou” salvează și închide", inchisa() && noi.length === 1, noi.join(", "));

  // ---------------------------------------------------------------- fișierele
  const fis = [...new Set(atinse)].sort();
  ok("aplicația atinge doar cele trei fișiere, lexic.json și registrul (citire, încercări la grile)", fis.every(a => /^(citește (registru_apis|lexic|date)\.json|actualizeazaLexic|citesteRegistru|salveazaIncercareGrila|salveazaRundaGrile)$/.test(a)), fis.join(", "));
  const ramase = fs.readdirSync(SIS).filter(f => !f.startsWith(".")).sort().join(",");
  ok("niciun lacăt sau fișier temporar rămas în Sistem/ al copiei", ramase === "cognito.db,date.json,incercari.jsonl,lexic.json,registru_apis.json", ramase);
  clearTimeout(timer);
  console.log(results.join("\n"));
  app.exit(results.some(r => r.startsWith("FAIL")) ? 1 : 0);
}).catch(e => {
  // o probă care se oprește spune unde, în loc să aștepte limita de 120 s
  clearTimeout(timer); deblocheaza(); fs.rmSync(LACAT, {force: true});
  console.log(results.join("\n")); console.log("FAIL proba s-a oprit: " + (e && e.message || e)); app.exit(1);
});
