// Probă pe aplicația Electron adevărată (main.js, preload.js, fisiere.js, index.html), pe o copie a datelor:
// electron test_electron.cjs <folderul Cognito copiat>
// Verifică: pornirea, fonturile locale, nicio cerere în afara fișierelor aplicației,
// accesul doar la cele trei fișiere și un răspuns care rămâne salvat când fereastra se închide imediat după el.
const path = require("path");
const fs = require("fs");
const os = require("os");
const {app, BrowserWindow} = require("electron");

const ROOT = path.resolve(process.argv[process.argv.length - 1]);
const LEXP = path.join(ROOT, "Sistem", "lexic.json");
if (!fs.existsSync(LEXP)) { console.log("FAIL copia datelor lipsește: " + LEXP); process.exit(1); }
const LEX0 = JSON.parse(fs.readFileSync(LEXP, "utf8"));
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "tyto-test-")));   // fără poziții salvate: drumul implicit

// folderul Cognito implicit (~/Desktop/Medicina/Cognito) e mutat pe copie; orice alt drum e refuzat
const fisiere = require("./fisiere");
const PREF = "~/Desktop/Medicina/Cognito";
const map = r => { if (!String(r).startsWith(PREF)) throw new Error("drum neașteptat: " + r); return ROOT + String(r).slice(PREF.length); };
const atinse = [];
const c0 = fisiere.citeste, s0 = fisiere.scrie;
fisiere.citeste = (r, n) => { atinse.push("citește " + n); return c0(map(r), n); };
fisiere.scrie = (r, n, t) => { atinse.push("scrie " + n); return s0(map(r), n, t); };

const results = [];
const ok = (name, cond, info) => results.push(`${cond ? "OK  " : "FAIL"} ${name}${info ? " — " + info : ""}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const timer = setTimeout(() => { console.log(results.join("\n")); console.log("FAIL proba n-a terminat în 60 s"); app.exit(1); }, 60000);

require("./main.js");

app.whenReady().then(async () => {
  let win = null;
  for (let i = 0; i < 100 && !win; i++) { win = BrowserWindow.getAllWindows()[0]; if (!win) await sleep(50); }
  const js = code => win.webContents.executeJavaScript(code, true);
  for (let i = 0; i < 200; i++) { try { if (await js(`!!document.querySelector("#start") && !document.querySelector("#start").hidden`)) break; } catch (e) {} await sleep(50); }
  ok("pornește din main.js și arată ecranul de start, cu datele din copie", await js(`!document.querySelector("#start").hidden`), await js(`document.querySelector("#seterr").textContent`));
  const opt = win.webContents.getLastWebPreferences ? win.webContents.getLastWebPreferences() : {};
  ok("pagina n-are acces la Node (izolată)", await js(`typeof require === "undefined" && typeof process === "undefined"`) && opt.contextIsolation !== false);
  ok("modulul de fișiere e singura legătură cu discul", await js(`Object.keys(window.tytoFisiere).sort().join(",")`) === "citeste,laInchidere,scrie");
  ok("bara de sus a ferestrei mută fereastra", await js(`getComputedStyle(document.querySelector("#drag")).height === "36px"`));

  // fonturile locale
  const fonts = await js(`document.fonts.ready.then(() => Promise.all([document.fonts.load('16px "Atkinson Hyperlegible"'), document.fonts.load('600 20px "Cormorant Garamond"')])).then(() => [...document.fonts].filter(f => f.status === "loaded").map(f => f.family.replace(/"/g, "") + " " + f.weight))`);
  ok("fonturile se încarcă din aplicație", fonts.some(f => f.startsWith("Atkinson Hyperlegible")) && fonts.some(f => f.startsWith("Cormorant Garamond")), [...new Set(fonts)].join(", "));
  const res = await js(`performance.getEntriesByType("resource").map(e => e.name)`);
  ok("nicio cerere în afara fișierelor aplicației", res.every(u => u.startsWith("file:")), res.filter(u => !u.startsWith("file:")).join(", ") || res.length + " fișiere locale");
  const net = await js(`fetch("https://example.com/").then(() => "a mers", e => "blocat")`);
  ok("internetul e blocat", net === "blocat", net);

  // un răspuns, apoi închiderea imediată a ferestrei
  await js(`document.querySelector("#goDict").click()`); await sleep(100);
  await js(`(() => { const s = document.querySelector("#tmat"); s.value = "Genetică medicală"; s.dispatchEvent(new Event("change", {bubbles: true})); })()`); await sleep(100);
  await js(`[...document.querySelectorAll("#read .tline [data-test]")].find(b => b.textContent.startsWith("Piese")).click()`); await sleep(200);
  const intrebare = await js(`(document.querySelector(".prompt") || {}).textContent || ""`);
  ok("testul pornește", !!intrebare, intrebare);
  const t0 = Date.now();
  await js(`(() => { const o = document.querySelector(".opt"); if (o) o.click(); else { document.querySelector("#in").value = "x"; document.querySelector("#ok").click(); } })()`);
  win.on("closed", () => {
    const lex = JSON.parse(fs.readFileSync(LEXP, "utf8"));
    const noi = Object.entries(lex.elemente).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(LEX0.elemente[k]));
    ok("răspunsul dat chiar înainte de închiderea ferestrei e în lexic.json", noi.length === 1 && !!noi[0][1].ultima, noi.map(([k, v]) => k + " → treapta " + v.treapta).join(", "));
    ok("celelalte chei din lexic.json au rămas neschimbate", Object.keys(LEX0.elemente).every(k => k in lex.elemente) && JSON.stringify(lex.loturi_inchise || {}) === JSON.stringify(LEX0.loturi_inchise || {}));
    ok("închiderea a așteptat scrierea, fără să atârne", Date.now() - t0 < 5000, (Date.now() - t0) + " ms");
    const fis = [...new Set(atinse)].sort();
    ok("aplicația atinge doar cele trei fișiere și scrie doar lexic.json", fis.every(a => /^(citește (registru_apis|lexic|date)\.json|scrie lexic\.json)$/.test(a)), fis.join(", "));
    ok("niciun fișier străin rămas în Sistem/ al copiei", fs.readdirSync(path.join(ROOT, "Sistem")).sort().join(",") === "date.json,lexic.json,registru_apis.json", fs.readdirSync(path.join(ROOT, "Sistem")).join(","));
    clearTimeout(timer);
    console.log(results.join("\n"));
  });
  win.close();
});
