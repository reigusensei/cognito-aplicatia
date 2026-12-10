"use strict";
// node test_loturi.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {JSDOM, VirtualConsole} = require("jsdom");
const fisiere = require("./fisiere.js");

const genetic = nr => "Genetică medicală#" + nr;
const farmacie = "Farmacologie#1";
const surse = [
  "Cartea „Aplicații practice în genetica umană” (Pașcanu, Csép, Mureșan, 2005) și caietul „Genetică medicală” (Csép, 2021). Paginile: Carte, p. 7–10",
  "Pașcanu, Csép, Mureșan, „Aplicații practice în genetica umană” (2005), cap. I, p. 7–20",
  "Pascanu 2005, cap. II, p. 21–29",
  "Pascanu 2005, cap. III, p. 30–40",
  "Pascanu 2005, capitolul IV, pp. 41–50",
  "Pașcanu, Csép, Mureșan, „Aplicații practice în genetica umană” (2012), cap. I",
];
const loturi = {[farmacie]: {materie: "Farmacologie", nr: 1, data: "2026-12-03", surse: "LP 1 (M2)"}};
const elemente = [{id: "p:anti-", tip: "parte", element: "anti-", glosa: "împotriva", materie: "Farmacologie", lot: farmacie}];
surse.forEach((sursa, i) => {
  const nr = i + 1, lot = genetic(nr), materie = "Genetică medicală";
  loturi[lot] = {materie, nr, data: "2026-12-" + String(i === 0 ? 1 : nr + 7).padStart(2, "0"), surse: sursa};
  elemente.push(
    {id: "p:început-" + nr, tip: "parte", element: "început-" + nr, glosa: "prima glosă", materie, lot, ordine: 1},
    {id: "p:sfârșit-" + nr, tip: "parte", element: "sfârșit-" + nr, glosa: "a doua glosă", materie, lot, ordine: 2},
  );
});
const idCitit = "p:sfârșit-1";
const lexicVechi = {
  elemente: {[idCitit]: {treapta: 2, greseli_t3: 1, ultima: "2026-12-02"}},
  loturi_inchise: {}, istoric: [{cheie: "istoric-de-probă"}],
};

async function deschide(root, html, storage = {}) {
  const errors = [], virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", e => errors.push(e));
  let inchide;
  const {window: w} = new JSDOM(html, {
    url: "https://tyto.test/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole,
    beforeParse(w) {
      for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, JSON.stringify(v));
      w.CSS = {escape: s => String(s).replace(/["\\]/g, "\\$&")};
      w.scrollTo = (_, y) => { w.scrollY = y; };
      w.Element.prototype.scrollIntoView = function () { w.loculReluat = this.dataset.id; };
      w.tytoFisiere = {
        citeste: (_, n) => fisiere.citeste(root, n),
        actualizeazaLexic: (_, m) => fisiere.actualizeazaLexic(root, m),
        laInchidere: fn => { inchide = fn; },
      };
    },
  });
  const $ = sel => w.document.querySelector(sel), $$ = sel => [...w.document.querySelectorAll(sel)];
  for (let i = 0; i < 100 && $("#start").hidden; i++) await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal($("#start").hidden, false, $("#seterr").textContent);
  return {
    w, $, $$, click: sel => { assert.ok($(sel), sel); $(sel).click(); },
    active: () => $$("[data-read]").map(b => b.dataset.read).sort(),
    inchide: async () => { assert.equal(await inchide(), true); assert.deepEqual(errors, []); w.close(); },
  };
}
const selector = (actiune, lot) => `[data-${actiune}="${lot}"]`;

(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "tyto-loturi-"));
  const sistem = path.join(root, "Sistem");
  const scrie = (nume, val) => fs.writeFile(path.join(sistem, nume), JSON.stringify(val));
  const citeste = () => fisiere.citeste(root, "lexic.json").then(JSON.parse);
  await fs.mkdir(sistem);
  await scrie("registru_apis.json", {loturi, elemente});
  await scrie("date.json", {banci: []});
  await scrie("lexic.json", lexicVechi);
  const html = (await fs.readFile(path.join(__dirname, "index.html"), "utf8")).replace('<script type="module">', "<script>");

  let ui = await deschide(root, html, {"tyto2.lotpos:Farmacologie#1": "p:anti-"});
  assert.deepEqual(ui.active(), [farmacie, genetic(1)]);
  assert.deepEqual(await citeste(), lexicVechi);
  const grup = ui.$(selector("lot", genetic(2))).closest(".lot-group");
  assert.match(grup.querySelector("h3").textContent, /Aplicații practice în genetica umană.*2005/);
  assert.deepEqual([...grup.querySelectorAll("[data-lot]")].map(b => b.dataset.lot), [2, 3, 4, 5].map(genetic));
  assert.notEqual(ui.$(selector("lot", genetic(1))).closest(".lot-group"), grup);
  assert.match(ui.$(selector("lot", genetic(6))).closest(".lot-group").querySelector("h3").textContent, /2012/);
  assert.equal(ui.$(selector("activate", genetic(2))).disabled, true);
  console.log("OK lexicul vechi pornește cu aceleași două loturi, iar cărțile și edițiile grupează loturi distincte");

  ui.click(selector("read", genetic(1)));
  const iduri = ui.$$("#lread article.ent").map(el => el.dataset.id);
  ui.$(`#lread article[data-id="${idCitit}"]`).getBoundingClientRect = () => ({bottom: 170});
  ui.w.scrollY = 350;
  ui.click("#lPause");
  assert.equal(ui.$("#start").hidden, false);
  assert.deepEqual(ui.active(), [farmacie]);
  assert.match(ui.$(selector("lot", genetic(1))).textContent, /Pe pauză/);
  assert.equal(ui.$("#continuaActivitate").hidden, true);
  ui.click(selector("activate", genetic(4)));
  assert.deepEqual(ui.active(), [farmacie, genetic(4)]);
  ui.click(selector("activate", genetic(2)));
  assert.deepEqual(ui.active(), [farmacie, genetic(4)]);
  ui.click(selector("pause", farmacie));
  ui.click(selector("activate", genetic(2)));
  assert.deepEqual(ui.active(), [genetic(2), genetic(4)]);
  ui.click(selector("read", genetic(4)));
  assert.deepEqual(ui.$$("#lread article.ent").map(el => el.dataset.id), ["p:început-4", "p:sfârșit-4"]);
  await ui.inchide();
  const salvat = await citeste();
  assert.deepEqual(salvat.loturi_inchise, {});
  assert.deepEqual(salvat.elemente, lexicVechi.elemente);
  assert.deepEqual(salvat.istoric, lexicVechi.istoric);
  assert.deepEqual(salvat.tyto_app.locuri_loturi, {[genetic(1)]: idCitit, [farmacie]: "p:anti-"});
  console.log("OK pauza eliberează manual locul, păstrează progresul și permite alegerea separată a loturilor mici");

  ui = await deschide(root, html);
  assert.deepEqual(ui.active(), [genetic(2), genetic(4)]);
  ui.click(selector("pause", genetic(4)));
  ui.click(selector("activate", genetic(1)));
  assert.equal(ui.$(selector("read", genetic(1))).textContent, "Continuă lectura");
  ui.click(selector("read", genetic(1)));
  assert.equal(ui.w.loculReluat, idCitit);
  assert.deepEqual(ui.$$("#lread article.ent").map(el => el.dataset.id), iduri);
  ui.click("#lread [data-test]");
  assert.equal(ui.$("#app").hidden, false);
  ui.click("#tBack");
  ui.click("#lPause");
  await ui.inchide();
  const runda = (await citeste()).tyto_app.runda;
  assert.equal(runda.test.scope.lot, genetic(1));
  assert.ok(runda.itemi.some(x => x.key === idCitit && x.t === 2));
  ui = await deschide(root, html);
  assert.equal(ui.$("#continuaActivitate").hidden, true);
  ui.click(selector("activate", genetic(1)));
  ui.click("#continua");
  assert.equal(ui.$("#app").hidden, false);
  await ui.inchide();
  assert.deepEqual((await citeste()).tyto_app.runda, runda);
  console.log("OK reluarea după repornire restaurează elementul citit, ordinea, treapta și runda salvată");

  await fisiere.actualizeazaLexic(root, {
    stare_lot: {id: genetic(1), stare: "pauza", initiale: {}},
    elemente: Object.fromEntries(iduri.map(id => [id, {stapanit: "2026-12-10"}])),
  });
  ui = await deschide(root, html);
  assert.match(ui.$(selector("lot", genetic(1))).textContent, /Pe pauză/);
  await ui.inchide();
  await fisiere.actualizeazaLexic(root, {
    loturi_inchise: {[genetic(1)]: "2026-12-10"},
    inchidere_automata: true,
  });
  assert.deepEqual((await citeste()).loturi_inchise, {});
  console.log("OK un lot pe pauză rămâne acolo și când toate piesele lui sunt stăpânite");

  await Promise.all([3, 4].map(nr => fisiere.actualizeazaLexic(root, {
    stare_lot: {id: genetic(nr), stare: "activ", initiale: {}},
  })));
  const {stari_loturi, runda: rundaDupa} = (await citeste()).tyto_app;
  assert.equal(Object.values(stari_loturi).filter(v => v === "activ").length, 2);
  assert.equal(stari_loturi[genetic(2)], "activ");
  assert.deepEqual(rundaDupa, runda);
  console.log("OK două cereri concurente pentru același loc respectă limita și păstrează runda");

  ui = await deschide(root, html);
  ui.click(selector("close", genetic(2)));
  ui.click(selector("yes", genetic(2)));
  assert.equal(ui.active().length, 1);
  assert.ok(ui.$(selector("reopen", genetic(2))));
  ui.click(selector("reopen", genetic(2)));
  assert.match(ui.$(selector("lot", genetic(2))).textContent, /În așteptare/);
  await ui.inchide();
  assert.deepEqual((await citeste()).loturi_inchise, {});
  console.log("OK închiderea și redeschiderea rămân operații distincte, cu locul liber pentru o alegere manuală");
})().catch(err => { console.error(err); process.exitCode = 1; });
