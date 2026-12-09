// Scrierile concurente în lexic.json, aplicația (fisiere.js) și tyto.py, pe o copie a datelor:
// node test_lacat.cjs <folderul Cognito copiat>
// Copia are nevoie doar de Sistem/ cu cele trei fișiere. Testul pune în copie tyto.py și apis.py (luate din ../Sistem,
// doar citite) și un Harta/Harta_cunoasterii.md gol, ca tyto.py să lucreze doar în copie, și le rulează de acolo.
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const os = require("os");
const {spawn} = require("child_process");
const fisiere = require(path.join(__dirname, "fisiere.js"));

const ROOT = path.resolve(process.argv[2] || "");
const REAL = fs.realpathSync(path.join(__dirname, ".."));
if (!fs.existsSync(path.join(ROOT, "Sistem", "lexic.json")) || fs.realpathSync(ROOT) === REAL) { console.log("FAIL dă o copie a folderului Cognito (nu folderul real)"); process.exit(1); }
const SIS = path.join(ROOT, "Sistem"), LEXP = path.join(SIS, "lexic.json"), LACAT = LEXP + ".lock";
for (const f of ["tyto.py", "apis.py"]) fs.copyFileSync(path.join(REAL, "Sistem", f), path.join(SIS, f));
fs.mkdirSync(path.join(ROOT, "Harta"), {recursive: true});
fs.writeFileSync(path.join(ROOT, "Harta", "Harta_cunoasterii.md"), "");
fs.mkdirSync(path.join(ROOT, "chei-test"), {recursive: true});
const LEX0 = fs.readFileSync(LEXP, "utf8");

const results = [];
const ok = (name, cond, info) => results.push(`${cond ? "OK  " : "FAIL"} ${name}${info ? " — " + info : ""}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const citeste = () => JSON.parse(fs.readFileSync(LEXP, "utf8"));
const reface = () => { fs.writeFileSync(LEXP, LEX0); for (const f of fs.readdirSync(SIS)) if (/^lexic\.json\..+/.test(f)) fs.rmSync(path.join(SIS, f), {force: true}); };
const straini = () => fs.readdirSync(SIS).filter(f => /^lexic\.json\./.test(f));

// tyto.py rezultat, cu o cheie nouă de n itemi (id-urile py:<eticheta>-<i>)
let nrCheie = 0;
function tytoPy(eticheta, n = 5) {
  const c = path.join(ROOT, "chei-test", `cheie-${++nrCheie}.json`);
  const itemi = Array.from({length: n}, (_, i) => ({nr: i + 1, id: `py:${eticheta}-${i}`, termen: `${eticheta}-${i}`, treapta: 1}));
  fs.writeFileSync(c, JSON.stringify({mod: "lexic", mod_lexic: "piese", materie: "Test", intindere: "lotul 1", itemi}));
  const ev = itemi.map(it => `${it.nr} da`).join(", ");
  return new Promise(res => {
    const p = spawn("python3", ["-I", path.join(SIS, "tyto.py"), "--dosar", ROOT, "rezultat", c, ev], {stdio: ["ignore", "pipe", "pipe"]});
    let out = ""; p.stdout.on("data", d => out += d); p.stderr.on("data", d => out += d);
    p.on("close", code => res({code, out, chei: itemi.map(it => it.id), cheie: path.basename(c)}));
  });
}
const aplicatia = (k, extra = {}) => fisiere.actualizeazaLexic(ROOT, Object.assign({elemente: {[k]: {element: k, treapta: 2, stapanit: null, greseli_t3: 0}}, istoric: [{cheie: "aplicatie-" + k}]}, extra));
// scrierea veche, fără lacăt (ca înainte): citește, îmbină, scrie; doar pentru proba de control
async function faraLacat(k) {
  const cur = JSON.parse(await fsp.readFile(LEXP, "utf8"));
  cur.elemente[k] = {element: k, treapta: 2}; cur.istoric.push({cheie: "aplicatie-" + k});
  await sleep(15);
  await fsp.writeFile(LEXP + ".app.tmp", JSON.stringify(cur, null, 1)); await fsp.rename(LEXP + ".app.tmp", LEXP);
}

// rulează tyto.py de `runde` ori (câte `paralel` deodată), iar aplicația scrie fără oprire în același timp
async function concurenta(scrie, runde, paralel) {
  let gata = false, n = 0; const app = [], py = [];
  const bucla = (async () => { while (!gata) { const k = `app:${n++}`; await scrie(k); app.push(k); await sleep(Math.random() * 6); } })();
  for (let r = 0; r < runde; r += paralel) py.push(...await Promise.all(Array.from({length: Math.min(paralel, runde - r)}, (_, i) => tytoPy(`r${r + i}`))));
  gata = true; await bucla;
  const lex = citeste(), ist = new Set(lex.istoric.map(h => h.cheie));
  const lipsaApp = app.filter(k => !lex.elemente[k] || !ist.has("aplicatie-" + k));
  const lipsaPy = py.flatMap(r => r.chei.filter(k => !lex.elemente[k] || lex.elemente[k].treapta !== 2)).concat(py.filter(r => !ist.has(r.cheie)).map(r => "istoric " + r.cheie));
  return {app, py, lipsaApp, lipsaPy, erori: py.filter(r => r.code !== 0)};
}

(async () => {
  // 1. aplicația și tyto.py scriu deodată, de multe ori
  reface();
  let r = await concurenta(aplicatia, 16, 2);
  ok("aplicația și tyto.py scriu deodată: niciun răspuns al aplicației pierdut", !r.lipsaApp.length, `${r.app.length} scrieri ale aplicației, lipsă: ${r.lipsaApp.length}`);
  ok("aplicația și tyto.py scriu deodată: niciun rezultat tyto.py pierdut", !r.lipsaPy.length && !r.erori.length, `${r.py.length} rulări tyto.py (câte 2 deodată), lipsă: ${r.lipsaPy.length}` + (r.erori.length ? ", erori: " + r.erori[0].out.slice(0, 120) : ""));
  const lex1 = citeste(), vechi = JSON.parse(LEX0);
  ok("cheile care erau deja în lexic.json rămân neschimbate", Object.entries(vechi.elemente).every(([k, v]) => JSON.stringify(lex1.elemente[k]) === JSON.stringify(v)) && lex1.istoric.length === vechi.istoric.length + r.app.length + r.py.length);
  ok("după scrieri nu rămâne niciun lacăt sau fișier temporar", !straini().length, straini().join(", "));

  // Același item: semnalarea dintr-o interfață veche păstrează răspunsul salvat între timp.
  const item = "app:acelasi-item";
  await fisiere.actualizeazaLexic(ROOT, {elemente: {[item]: {treapta: 2, ultima: "veche", greseli_t3: 4}}});
  await fisiere.actualizeazaLexic(ROOT, {elemente: {[item]: {treapta: 3, ultima: "noua"}}, greseli_t3: {[item]: 1}});
  await fisiere.actualizeazaLexic(ROOT, {elemente: {[item]: {glosa_neclara: "semnalat"}}, greseli_t3: {[item]: 2}});
  const acelasi = citeste().elemente[item];
  ok("același item: Neclar păstrează treapta și data noi", acelasi.treapta === 3 && acelasi.ultima === "noua" && acelasi.glosa_neclara === "semnalat");
  ok("același item: incrementele se adună la valoarea de pe disc", acelasi.greseli_t3 === 7);

  // 2. proba de control: fără lacăt (scrierea veche), aceleași scrieri pierd date
  reface();
  r = await concurenta(faraLacat, 16, 2);
  ok("proba de control: fără lacăt, testul vede pierderile", r.lipsaApp.length + r.lipsaPy.length > 0, `lipsă: ${r.lipsaApp.length} ale aplicației, ${r.lipsaPy.length} ale tyto.py`);

  // 3. lacătul unui proces oprit nu blochează
  reface();
  const mort = await new Promise(res => { const p = spawn("true"); p.on("exit", () => res(p.pid)); });
  const pune = (pid, cine, varsta = 0) => { fs.writeFileSync(LACAT, JSON.stringify({pid, host: os.hostname(), cine, moment: "proba"})); if (varsta) { const t = (Date.now() - varsta) / 1000; fs.utimesSync(LACAT, t, t); } };
  pune(mort, "tyto.py");
  let t0 = Date.now(); await aplicatia("app:dupa-mort");
  ok("aplicația ia lacătul lăsat de un proces oprit", !!citeste().elemente["app:dupa-mort"] && Date.now() - t0 < 1000 && !fs.existsSync(LACAT), (Date.now() - t0) + " ms");
  pune(mort, "aplicatia Tyto");
  t0 = Date.now(); let py = await tytoPy("dupa-mort", 2);
  ok("tyto.py ia lacătul lăsat de un proces oprit", py.code === 0 && !!citeste().elemente["py:dupa-mort-0"] && !fs.existsSync(LACAT), (Date.now() - t0) + " ms");
  // un lacăt mai vechi de 30 s, chiar al unui proces viu (de exemplu un pid refolosit), e părăsit
  pune(process.pid, "tyto.py", fisiere.LACAT_VECHI_MS + 5000);
  await aplicatia("app:dupa-vechi");
  ok("aplicația ia un lacăt mai vechi de 30 de secunde", !!citeste().elemente["app:dupa-vechi"] && !fs.existsSync(LACAT));
  pune(process.pid, "aplicatia Tyto", fisiere.LACAT_VECHI_MS + 5000);
  py = await tytoPy("dupa-vechi", 2);
  ok("tyto.py ia un lacăt mai vechi de 30 de secunde", py.code === 0 && !!citeste().elemente["py:dupa-vechi-0"] && !fs.existsSync(LACAT), py.out.replace(/\s+/g, " ").slice(0, 80));

  // 4. un lacăt ținut: aplicația așteaptă și scrie după ce se eliberează
  pune(process.pid, "tyto.py");
  setTimeout(() => fs.rmSync(LACAT, {force: true}), 1200);
  t0 = Date.now(); await aplicatia("app:dupa-asteptare");
  ok("aplicația așteaptă un lacăt ținut și scrie după eliberare", !!citeste().elemente["app:dupa-asteptare"] && Date.now() - t0 >= 1150, (Date.now() - t0) + " ms");

  // 5. un lacăt ținut prea mult: amândouă renunță după 10 s, fără să scrie nimic
  pune(process.pid, "proba");
  const inainte = fs.readFileSync(LEXP, "utf8");
  t0 = Date.now();
  const [ea, ep] = await Promise.all([aplicatia("app:nu-trebuie").then(() => null, e => e), tytoPy("nu-trebuie", 2)]);
  ok("aplicația renunță după 10 s, cu eroare, fără să scrie", !!ea && /ocupat/.test(ea.message) && Date.now() - t0 >= fisiere.LACAT_ASTEPTARE_MS, ea && ea.message);
  ok("tyto.py renunță după 10 s, cu eroare, fără să scrie", ep.code !== 0 && /ocupat/.test(ep.out), ep.out.trim().slice(0, 120));
  ok("lexic.json a rămas neschimbat, iar lacătul celuilalt e la locul lui", fs.readFileSync(LEXP, "utf8") === inainte && fs.existsSync(LACAT));
  fs.rmSync(LACAT, {force: true});

  reface();
  ok("niciun fișier străin rămas lângă lexic.json", !straini().length, straini().join(", "));
  console.log(results.join("\n"));
  if (results.some(r => r.startsWith("FAIL"))) process.exitCode = 1;
})().catch(e => { console.log(results.join("\n")); console.log("EXCEPȚIE:", e && e.stack); process.exit(1); });
