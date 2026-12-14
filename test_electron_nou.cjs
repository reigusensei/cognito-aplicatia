// Probă pe Cognito (fost „Tyto nou”) în Electron (main.js, preload.js, fisiere.js, nou.html), pe o copie a datelor:
// electron test_electron_nou.cjs <folderul Cognito copiat> [folderul pentru capturi]
// TYTO_HTML=alt.html (în acest folder) încarcă altă interfață, de exemplu versiunea dinainte, pentru capturile „înainte”
// main.js primește numele „Cognito” (ca în construieste-nou.sh) și încarcă nou.html; toate funcțiile din fisiere.js sunt mutate
// pe copie. Alături de copie se face un Biblioteca/ cu un PDF de probă, ca pagina reală să treacă prin PDFKit, ca în aplicație.
const path = require("path");
const fs = require("fs");
const os = require("os");
const Module = require("module");
const {app, BrowserWindow} = require("electron");

const args = process.argv.slice(process.argv.findIndex(a => /test_electron_nou\.cjs$/.test(a)) + 1).filter(a => !a.startsWith("-"));
const ROOT = path.resolve(args[0] || ""), CAPT = args[1] ? path.resolve(args[1]) : null;
const SIS = path.join(ROOT, "Sistem"), LEXP = path.join(SIS, "lexic.json");
if (!fs.existsSync(LEXP)) { console.log("FAIL copia datelor lipsește: " + LEXP); process.exit(1); }
if (fs.realpathSync(ROOT) === fs.realpathSync(path.join(os.homedir(), "Desktop", "Medicina", "Cognito"))) { console.log("FAIL dă o copie, nu folderul real"); process.exit(1); }
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "tyto-nou-test-")));

// numele aplicației, ca în pachetul construit: „Cognito”
const pj = require.resolve("./package.json"), m = new Module(pj);
m.exports = {...JSON.parse(fs.readFileSync(pj, "utf8")), productName: "Cognito"}; m.loaded = true; m.filename = pj; require.cache[pj] = m;
const loadFile = BrowserWindow.prototype.loadFile;
BrowserWindow.prototype.loadFile = function (f, o) { return loadFile.call(this, String(f).replace(/index\.html$/, process.env.TYTO_HTML || "nou.html"), o); };

const fisiere = require("./fisiere");
const PREF = "~/Desktop/Medicina/Cognito";
const map = r => { if (!String(r).startsWith(PREF)) throw new Error("drum neașteptat: " + r); return ROOT + String(r).slice(PREF.length); };
const atinse = [];
for (const [nume, f] of Object.entries(fisiere)) {
  if (typeof f !== "function") continue;
  fisiere[nume] = (r, ...a) => { atinse.push(nume === "citeste" ? "citește " + a[0] : nume); return f(map(r), ...a); };
}
const {execFileSync} = require("child_process");
const REGPY = [path.join(__dirname, "..", "Sistem", "registru.py"), path.join(os.homedir(), "Desktop", "Medicina", "Cognito", "Sistem", "registru.py")].find(f => fs.existsSync(f));
const DB = path.join(SIS, "cognito.db");
const py = (...a) => execFileSync("python3", [REGPY, "--dosar", ROOT, ...a], {encoding: "utf8"});
for (const f of ["cognito.db", "cognito.db-wal", "cognito.db-shm", "semnalari.jsonl", "idei.jsonl"]) fs.rmSync(path.join(SIS, f), {force: true});
py("init");
const PROBA = JSON.parse(fs.readFileSync(path.join(__dirname, "proba_registru.json"), "utf8")), PF = path.join(os.tmpdir(), `tyto-nou-proba-${process.pid}.json`);
fs.writeFileSync(PF, JSON.stringify(PROBA)); py("importa", PF); fs.rmSync(PF);
py("item", "verifica", "proba2005:c1:s2:r01:g1", "--de", "GPT");
// explicațiile pentru student (sarcina 39), la fiecare grilă de probă
const PE = path.join(os.tmpdir(), `tyto-nou-explicatii-${process.pid}.json`);
fs.writeFileSync(PE, JSON.stringify(PROBA.itemi.filter(i => i.tip === "grila").map(i => ({id: i.id,
  de_ce: `Variantele adevărate spun exact ce scrie la p. ${i.variante[0].pagina}: fiecare se sprijină pe o propoziție din sursă, pe care o vezi cu „Vezi pagina”.`,
  capcana: "Variantele false folosesc aceleași cuvinte ca sursa, dar schimbă un singur detaliu (brațul, numărul sau etapa); citește-le până la capăt."}))));
py("explicatii", "importa", PE); fs.rmSync(PE);
// fără runda de Lexic din copie: Enter pe Start pornește grilele
const lx = JSON.parse(fs.readFileSync(LEXP, "utf8")); if (lx.tyto_app) { delete lx.tyto_app.runda; fs.writeFileSync(LEXP, JSON.stringify(lx, null, 1)); }
// Biblioteca/ de probă, alături de copie (PDF-ul fiecărei surse din proba_registru.json)
function pdfProba(n) {
  const obj = [], add = s => { obj.push(s); return obj.length; };
  const font = add("<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"), pages = add("PAGES"), kids = [];
  for (let k = 1; k <= n; k++) { const t = `BT /F1 28 Tf 60 400 Td (Pagina ${k}) Tj ET`; const c = add(`<</Length ${t.length}>>\nstream\n${t}\nendstream`); kids.push(add(`<</Type/Page/Parent ${pages} 0 R/MediaBox[0 0 420 560]/Contents ${c} 0 R/Resources<</Font<</F1 ${font} 0 R>>>>>>`)); }
  obj[pages - 1] = `<</Type/Pages/Kids[${kids.map(k => k + " 0 R").join(" ")}]/Count ${n}>>`;
  const cat = add(`<</Type/Catalog/Pages ${pages} 0 R>>`);
  let out = "%PDF-1.4\n"; const off = [];
  obj.forEach((o, i) => { off.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = Buffer.byteLength(out);
  return out + `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<</Size ${obj.length + 1}/Root ${cat} 0 R>>\nstartxref\n${x}\n%%EOF\n`;
}
const BIB = path.join(path.dirname(ROOT), "Biblioteca");
for (const s of PROBA.surse) { const f = path.join(BIB, s.fisier); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, pdfProba(40)); }

const results = [];
const ok = (name, cond, info) => results.push(`${cond ? "OK  " : "FAIL"} ${name}${info ? " — " + info : ""}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const timer = setTimeout(() => { console.log(results.join("\n")); console.log("FAIL proba n-a terminat în 120 s"); app.exit(1); }, 120000);

require("./main.js");
app.removeAllListeners("window-all-closed");

async function asteapta(cond, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await cond(); if (v) return v; await sleep(50); } return null; }
app.whenReady().then(async () => {
  let win = null;
  for (let i = 0; i < 100 && !win; i++) { win = BrowserWindow.getAllWindows()[0]; if (!win) await sleep(50); }
  const js = code => Promise.race([win.webContents.executeJavaScript(code, true), sleep(15000).then(() => { throw new Error("pagina n-a răspuns: " + code.slice(0, 80)); })]);
  const captura = async nume => { if (!CAPT) return; fs.mkdirSync(CAPT, {recursive: true}); fs.writeFileSync(path.join(CAPT, nume + ".png"), (await win.webContents.capturePage()).toPNG()); };
  await asteapta(() => js(`!document.querySelector("#start").hidden`).catch(() => false), 10000);
  await sleep(300);
  ok("Cognito pornește din main.js, cu interfața nouă și datele din copie", await js(`!document.querySelector("#shell").hidden && !!document.querySelector("#testeaza")`) && win.getTitle() === "Cognito", win.getTitle());
  ok("numele aplicației e „Cognito” (alt localStorage decât Tyto)", app.getName() === "Cognito", app.getName());
  ok("pagina n-are acces la Node (izolată)", await js(`typeof require === "undefined" && typeof process === "undefined"`));
  const chei = await js(`Object.keys(window.tytoFisiere).sort().join(",")`);
  ok("modulul de fișiere e singura legătură cu discul, cu funcțiile noi (semnalări, idei, pagina sursei, anularea citirii)", chei === "actualizeazaLexic,adaugaSemnalare,anuleazaCitite,citeste,citesteRegistru,citesteSemnalari,inchide,laInchidere,marcheazaCitite,paginaSursa,salveazaIncercareGrila,salveazaRundaGrile", chei);
  const fonts = await js(`document.fonts.ready.then(() => Promise.all([document.fonts.load('16px Manrope'), document.fonts.load('600 16px Manrope'), document.fonts.load('500 30px "Cormorant Garamond"'), document.fonts.load('italic 500 18px "Cormorant Garamond"'), document.fonts.load('16px "Atkinson Hyperlegible"'), document.fonts.load('700 16px "Atkinson Hyperlegible"')])).then(() => [...new Set([...document.fonts].filter(f => f.status === "loaded").map(f => f.family.replace(/"/g, "") + " " + f.weight + (f.style === "italic" ? " italic" : "")))])`);
  ok("fonturile Manrope, Atkinson Hyperlegible și Cormorant Garamond se încarcă din aplicație", fonts.some(f => f.startsWith("Atkinson Hyperlegible 400")) && fonts.some(f => f.startsWith("Atkinson Hyperlegible 700")) && fonts.some(f => f.startsWith("Manrope 400")) && fonts.some(f => f.startsWith("Manrope 600")) && fonts.some(f => f.startsWith("Cormorant Garamond 500")) && fonts.some(f => /Cormorant Garamond 500 italic/.test(f)), fonts.join(", "));
  const res = await js(`performance.getEntriesByType("resource").map(e => e.name)`);
  ok("nicio cerere în afara fișierelor aplicației", res.every(u => u.startsWith("file:")), res.filter(u => !u.startsWith("file:")).join(", ") || res.length + " fișiere locale");
  ok("internetul e blocat", await js(`fetch("https://example.com/").then(() => "a mers", e => "blocat")`) === "blocat");
  const tinte = await js(`[...document.querySelectorAll(".nav, #testeaza, .variante button, #kbtn, #nuBtn, #ideeBtn")].map(b => Math.round(b.getBoundingClientRect().height))`);
  ok("țintele de clic au cel puțin 32 px", tinte.every(h => h >= 32), tinte.join(","));
  const culori = await js(`(() => { const c = getComputedStyle(document.body); return c.backgroundColor + " / " + c.color; })()`);
  ok("tema de zi: fundal #ECE7DB, cerneală #1E2228", culori === "rgb(236, 231, 219) / rgb(30, 34, 40)", culori);
  await captura("1-start");

  // Enter pe Start: o rundă de grile; verdictul; pagina reală prin PDFKit
  win.webContents.sendInputEvent({type: "keyDown", keyCode: "Enter"}); win.webContents.sendInputEvent({type: "keyUp", keyCode: "Enter"});
  const it = await asteapta(() => js(`(document.querySelector("#gmain .card[data-item]") || {dataset: {}}).dataset.item || null`), 5000);
  ok("Enter pe Start pornește runda (tasta adevărată, prin Electron)", !!it, it);
  const bune = PROBA.itemi.find(i => i.id === it).variante.map((v, k) => v.corecta ? "ABCDE"[k] : null).filter(Boolean);
  await js(`(() => { const ord = [...document.querySelectorAll("#gmain .gopt")].map(b => b.dataset.l); ${JSON.stringify(bune)}.forEach(l => document.querySelectorAll("#gmain .gopt")[ord.indexOf(l)].click()); })()`);
  await captura("2-grila");
  // modul focus (sarcina 42): tasta F adevărată îl pornește și îl oprește
  if (await js(`!!document.querySelector("#gfocus")`)) {
    win.webContents.sendInputEvent({type: "keyDown", keyCode: "F"}); win.webContents.sendInputEvent({type: "char", keyCode: "f"}); win.webContents.sendInputEvent({type: "keyUp", keyCode: "F"});
    const pornit = await asteapta(() => js(`document.body.classList.contains("focus")`), 2000);
    const lat = await js(`[getComputedStyle(document.querySelector(".side")).display, Math.round(document.querySelector("#gmain").getBoundingClientRect().width)].join(" ")`);
    ok("tasta F (adevărată) pornește modul focus: fără bara laterală, grila mai lată", !!pornit && /^none \d+/.test(lat) && +lat.split(" ")[1] > 780, lat);
    await sleep(200); await captura("2-grila-focus");
    win.webContents.sendInputEvent({type: "keyDown", keyCode: "Escape"}); win.webContents.sendInputEvent({type: "keyUp", keyCode: "Escape"});
    ok("Esc iese din focus", !!await asteapta(() => js(`!document.body.classList.contains("focus") && !document.querySelector("#grile").hidden`), 2000));
  }
  ok("„Discută grila” are legătura ei (tytoChat), separată de fișiere", !process.env.TYTO_HTML ? await js(`!!window.tytoChat && typeof window.tytoChat.discuta === "function"`) : true);
  await js(`document.querySelector("#gok").click()`);
  await asteapta(() => js(`!!document.querySelector("#gnext")`), 3000);
  const ex = await js(`(() => { const e = document.querySelector("#gexp"); if (!e) return null; const r = e.getBoundingClientRect(), p = e.querySelector("p");
    return {h: Math.round(r.height), dupa: e.previousElementSibling.id === "gfb" && e.previousElementSibling.previousElementSibling.classList.contains("gopts"), font: getComputedStyle(p).fontFamily, et: [...e.querySelectorAll(".gexl")].map(x => x.textContent).join("|")}; })()`);
  ok("verdictul arată „De ce” și „Capcana” sub verdict (care stă sub variante), în Atkinson Hyperlegible", !!ex && ex.h > 40 && ex.dupa && /Atkinson Hyperlegible/.test(ex.font) && /^De ce\|Capcana/.test(ex.et), JSON.stringify(ex));
  // sarcina 365: enunțul, variantele și verdictul încap pe ecran fără derulare (deasupra barei de jos lipite)
  const vf = await js(`(() => { const s = document.querySelector("#stage"), v = document.querySelector("#gverdict"), b = document.querySelector("#gact");
    return {jos: Math.round(v.getBoundingClientRect().bottom), bara: Math.round(Math.min(s.getBoundingClientRect().bottom, b.getBoundingClientRect().top)), scroll: s.scrollTop}; })()`);
  ok("după răspuns, verdictul se vede fără derulare", vf.scroll === 0 && vf.jos <= vf.bara, JSON.stringify(vf));
  await js(`document.querySelector("#gexp").scrollIntoView({block: "end"})`); await sleep(150);
  await captura("3-verdict-explicatie");
  await js(`window.scrollTo(0, 0)`);
  await js(`document.querySelector("#gpag").click()`);
  const img = await asteapta(() => js(`(() => { const i = document.querySelector("#sursa img"); return i && i.complete && i.naturalWidth > 100 ? i.naturalWidth + "×" + i.naturalHeight : null; })()`), 20000);
  ok("„Vezi pagina” arată imaginea paginii din PDF (PDFKit, prin procesul principal)", !!img, img || await js(`(document.querySelector("#sfig") || {}).textContent`));
  await sleep(200); await captura("3-verdict-pagina");
  win.webContents.sendInputEvent({type: "keyDown", keyCode: "Escape"}); win.webContents.sendInputEvent({type: "keyUp", keyCode: "Escape"});
  await sleep(100);
  ok("Esc închide pagina, verdictul rămâne", await js(`document.querySelector("#sursa").hidden && !!document.querySelector("#gnext")`));
  // fișa termenului deschisă dintr-un termen din grilă (sarcina 42: termenul marcat, caseta lângă el), pentru capturi
  const dinGrila = await js(`(() => { const l = document.querySelector("#gmain .gopt.vd .ln, #gmain .gexp .ln"); if (l) { const g = l.closest(".gopt"); if (g && !g.classList.contains("deschisa")) g.click(); l.click(); return "termen"; }
    const b = document.querySelector("#gvezi"); if (b) { b.click(); return "Fișa"; } return null; })()`);
  if (dinGrila) {
    await asteapta(() => js(`!document.querySelector("#drawer").hidden`), 2000); await sleep(250); await captura("5-fisa");
    await js(`document.querySelector("#dMai") && document.querySelector("#dMai").click()`); await sleep(200); await captura("5-fisa-mai-mult");
    win.webContents.sendInputEvent({type: "keyDown", keyCode: "Escape"}); win.webContents.sendInputEvent({type: "keyUp", keyCode: "Escape"});
    ok("fișa deschisă din grilă se închide cu Esc, verdictul rămâne", !!await asteapta(() => js(`document.querySelector("#drawer").hidden && !!document.querySelector("#gnext")`), 2000), dinGrila);
    if (!process.env.TYTO_HTML && await js(`!!document.querySelector("#gfocus")`)) {
      await js(`document.querySelector("#gfocus").click()`); await sleep(250); await captura("3-verdict-focus");
      await js(`document.querySelector("#gfocus").click()`); await sleep(100);
    }
  }

  // ⌘⇧N: semnalarea în copie
  win.webContents.sendInputEvent({type: "keyDown", keyCode: "N", modifiers: ["meta", "shift"]}); win.webContents.sendInputEvent({type: "keyUp", keyCode: "N", modifiers: ["meta", "shift"]});
  const deschis = await asteapta(() => js(`!document.querySelector("#cap").hidden`), 2000);
  await js(`document.querySelector("#capTx").value = "Probă din Electron."; document.querySelector("#capDa").click()`);
  const sem = await asteapta(() => { try { return fs.readFileSync(path.join(SIS, "semnalari.jsonl"), "utf8").trim(); } catch (e) { return null; } }, 3000);
  const s = sem ? JSON.parse(sem.split("\n")[0]) : {};
  ok("⌘⇧N (tasta adevărată) deschide „Nu-mi place”, iar semnalarea ajunge în copie, cu contextul grilei", !!deschis && s.text === "Probă din Electron." && s.context && s.context.item === it && s.context.mod === "grile", sem);

  // ⌘K și fișa termenului peste test
  win.webContents.sendInputEvent({type: "keyDown", keyCode: "K", modifiers: ["meta"]}); win.webContents.sendInputEvent({type: "keyUp", keyCode: "K", modifiers: ["meta"]});
  ok("⌘K deschide căutarea", !!await asteapta(() => js(`!document.querySelector("#pal").hidden`), 2000));
  await js(`(() => { const q = document.querySelector("#pq"); q.value = "p. 9"; q.dispatchEvent(new Event("input")); })()`);
  await sleep(100); await captura("4-cautare");
  await js(`document.querySelector("#pal").click()`);
  ok("aplicația atinge doar fișierele ei (cele trei JSON, lexic.json, registrul, semnalările, pagina sursei)",
    [...new Set(atinse)].every(n => /^(citește (registru_apis|lexic|date)\.json|actualizeazaLexic|citesteRegistru|salveazaIncercareGrila|salveazaRundaGrile|adaugaSemnalare|citesteSemnalari|paginaSursa)$/.test(n)), [...new Set(atinse)].sort().join(", "));

  // închiderea: fereastra se închide după salvare
  let inchisa = false; win.on("closed", () => { inchisa = true; });
  win.close();
  await asteapta(() => inchisa, 6000);
  ok("fereastra se închide normal, după salvare", inchisa);
  ok("niciun lacăt sau fișier temporar rămas în Sistem/ al copiei", !fs.readdirSync(SIS).some(f => /\.lock|\.tmp/.test(f)), fs.readdirSync(SIS).join(","));
  clearTimeout(timer);
  console.log(results.join("\n"));
  app.exit(results.some(r => r.startsWith("FAIL")) ? 1 : 0);
});
