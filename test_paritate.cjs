"use strict";

// node test_paritate.cjs index.html <calea către nou.html>
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {JSDOM, VirtualConsole} = require("jsdom");
const citesteInterfata = require("./test_html.cjs");
const fisiere = require("./fisiere.js");

const [, , veche, noua] = process.argv;
assert(veche && noua, "Dă căile către index.html și nou.html.");
const lot = "Probă#1", pauza = "Probă#2";
const element = (id, nume, glosa, inLot = lot) => ({
  id, element: nume, glosa, definitie: `Definiția pentru ${nume}`, tip: "termen", materie: "Probă", lot: inLot,
});
const registruApis = {
  loturi: {[lot]: {}, [pauza]: {}},
  elemente: [
    element("unu", "calcit", "mineral alb"),
    element("doi", "peridot", "mineral verde"),
    element("trei", "ametistin", "mineral violet"),
    element("alt", "cuarț", "mineral transparent", pauza),
    {...element("parte", "geo-", "pământ"), tip: "parte", subtip: "prefix"},
  ],
};
const banca = {banci: [{materie: "Probă", itemi: [
  {id: "masa", leg: "unu", tip: "valoare", intrebare: "Cât măsoară?", raspuns: "1,5", variante: ["15", "1", "5"]},
  {id: "nume", leg: "unu", tip: "nume", intrebare: "Cum se numește?", raspuns: "calcit", variante: []},
  {id: "lista", leg: "unu", tip: "lista", intrebare: "Ce minerale sunt aici?", raspuns: "calcit, peridot", variante: []},
]}]};
const lexicInitial = {
  elemente: {
    doi: {treapta: 2},
    trei: {treapta: 3},
    alt: {treapta: 3, stapanit: "2026-01-01"},
  },
  tyto_app: {stari_loturi: {[lot]: "activ", [pauza]: "pauza"}},
};

const grila = (id, stare, cerinta = "unu") => ({
  id, stare, revizie: 1, tip: "grila", rang: "D", enunt: `Enunț ${id}`, cerinte: [cerinta],
  variante: [..."ABCDE"].map((litera, i) => ({
    litera, text: `Varianta ${litera}`, corecta: i === 0 || i === 2, justificare: `Justificare ${litera}`, pagina: 1,
  })),
});
const itemi = [
  grila("corecta", "verificat"),
  grila("gresita", "verificat"),
  grila("nesigura", "propus"),
  grila("alta-bibliografie", "verificat", "alt"),
];
const registru = {
  exista: true, surse: [{id: "sursa", autor: "Probă"}],
  sectiuni: [{id: "sect", sursa: "sursa", titlu: "Secțiune"}],
  cerinte: registruApis.elemente.map(e => ({id: e.id, element: e.id, sectiune: "sect"})),
  itemi, stari: [], ultime: [], citiri: [], ranguri: [], ranguriProfil: [],
  profiluri: [{id: "proba", nume: "Profil de probă", continut: [], cerinte: ["unu", "doi", "trei", "parte"],
    itemi: ["corecta", "gresita", "nesigura"]}],
};

async function pana(observa, mesaj) {
  for (let i = 0; i < 100; i++) {
    const rezultat = observa();
    if (rezultat) return rezultat;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail(mesaj);
}

async function probeaza(prima, aDoua) {
  const radacina = await fs.mkdtemp(path.join(os.tmpdir(), "tyto-paritate-"));
  const sistem = path.join(radacina, "Sistem");
  const citesteLex = async () => JSON.parse(await fisiere.citeste(radacina, "lexic.json"));
  const scrie = (nume, date) => fs.writeFile(path.join(sistem, nume), JSON.stringify(date));
  await fs.mkdir(sistem);
  await Promise.all([
    scrie("registru_apis.json", registruApis),
    scrie("date.json", banca),
    scrie("lexic.json", lexicInitial),
  ]);

  const ferestre = [], incercariGrile = [];
  let rundaGrile = null, id = 0;
  async function deschide(fisier) {
    const erori = [], consola = new VirtualConsole();
    consola.on("jsdomError", err => erori.push(err));
    let salveaza;
    const dom = new JSDOM(citesteInterfata(fisier), {
      url: "https://tyto.test/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: consola,
      beforeParse(w) {
        let samanta = 1873;
        const Data = w.Date, moment = new Data(2026, 11, 10, 12).getTime();
        w.Date = class extends Data {
          constructor(...args) { super(...(args.length ? args : [moment])); }
          static now() { return moment; }
        };
        w.Math.random = () => (samanta = (16807 * samanta) % 2147483647) / 2147483647;
        w.crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++id).padStart(12, "0")}`;
        w.performance.now = () => 25;
        w.CSS = {escape: String};
        w.scrollTo = () => {};
        w.Element.prototype.scrollIntoView = () => {};
        w.localStorage.setItem("tyto2.profil", JSON.stringify("proba"));
        w.tytoFisiere = {
          citeste: (_, nume) => fisiere.citeste(radacina, nume),
          actualizeazaLexic: (_, m) => fisiere.actualizeazaLexic(radacina, m),
          citesteRegistru: async () => structuredClone({...registru, rundaGrile}),
          salveazaRundaGrile: async (_, runda) => { rundaGrile = structuredClone(runda); },
          salveazaIncercareGrila: async (_, incercare, runda) => {
            rundaGrile = structuredClone(runda);
            const verdict = rundaGrile.raspunsuri[runda.i];
            incercariGrile.push({...structuredClone(incercare), verdict: verdict.verdict, in_scor: verdict.in_scor});
            return verdict;
          },
          laInchidere: fn => { salveaza = fn; },
        };
      },
    });
    ferestre.push(dom.window);
    const $ = s => dom.window.document.querySelector(s);
    const $$ = s => [...dom.window.document.querySelectorAll(s)];
    const click = b => { assert(b && !b.disabled, `Control indisponibil în ${fisier}`); b.click(); };
    await pana(() => $("#profil")?.value === "proba" && !$("#start").hidden, `Pornirea a eșuat în ${fisier}`);
    const verdict = s => $(s).querySelector(".fb").classList.contains("ok");
    return {
      $, $$, click: s => click($(s)), verdict,
      continua: () => click($("#continua") || $("#testeaza")),
      incepeGrilele: () => click($("#gStart") || $("#totBib")),
      incepeLexic(nume) {
        click($("#goDict") || $('[data-nav="dict"]'));
        click($$("#tpanel [data-test]").find(b => b.firstChild.textContent.trim() === nume));
      },
      raspunde(x, raspuns) {
        if (x.opts) click($$("#main .opt")[x.opts.findIndex(o => o.right)]);
        else { $("#in").value = raspuns; click($("#ok")); }
      },
      async salveaza() {
        const rezultat = await salveaza();
        assert.equal(rezultat, true, $("#closingMsg").textContent);
        assert.deepEqual(erori, []);
      },
    };
  }

  try {
    let ui = await deschide(prima);
    ui.incepeLexic("Definiții");
    await ui.salveaza();
    const lex = (await citesteLex()).tyto_app.runda;
    assert.deepEqual(lex.itemi.map(x => x.key).sort(), ["doi", "trei", "unu"]);
    assert.deepEqual(lex.itemi.map(x => x.t).sort(), [1, 2, 3]);
    const raspuns = {doi: "calcit", trei: "ametistim"};
    const verdicteLexic = [];
    for (const [i, x] of lex.itemi.entries()) {
      ui.raspunde(x, raspuns[x.key]);
      if (i === 0) {
        await ui.salveaza();
        ui = await deschide(aDoua);
        ui.continua();
      }
      verdicteLexic.push({item: x.key, corect: ui.verdict("#fb")});
      ui.click("#next");
    }
    const scorLexic = ui.$("#main .sum h2").textContent;
    assert.match(scorLexic, /2\/3$/);
    await ui.salveaza();
    const dupaLexic = await citesteLex();
    assert.equal(dupaLexic.elemente.unu.treapta, 2);
    assert.equal(dupaLexic.elemente.doi.treapta, 1);
    assert.equal(dupaLexic.elemente.trei.stapanit, "2026-12-10T12:00:00");

    ui.incepeLexic("Cifre");
    await ui.salveaza();
    const cifre = (await citesteLex()).tyto_app.runda;
    ui.raspunde(cifre.itemi[0]);
    ui.click("#next");
    ui.click("#again");
    assert.match(ui.$("#main .meta").textContent, /treapta 3/);
    ui.raspunde({opts: null}, "15");
    assert.equal(ui.verdict("#fb"), false);
    ui.click("#next");
    await ui.salveaza();
    assert.equal((await citesteLex()).elemente["date:masa"].treapta, 1);
    const alteRunde = [];
    for (const [mod, cheie, raspuns] of [
      ["Piese", "parte", "geo-"], ["Nume", "date:nume", "calcit"], ["Liste", "date:lista", "peridot, calcit"],
    ]) {
      ui.incepeLexic(mod);
      await ui.salveaza();
      const runda = (await citesteLex()).tyto_app.runda;
      assert.deepEqual(runda.itemi.map(x => x.key), [cheie]);
      ui.raspunde(runda.itemi[0], raspuns);
      assert.equal(ui.verdict("#fb"), true);
      ui.click("#next");
      const scor = ui.$("#main .sum h2").textContent;
      assert.match(scor, /1\/1$/);
      alteRunde.push({runda, scor});
      await ui.salveaza();
    }
    const lexicActual = await citesteLex();

    ui = await deschide(prima);
    ui.incepeGrilele();
    await ui.salveaza();
    const grile = structuredClone(rundaGrile);
    assert.deepEqual(grile.itemi.map(x => x.item).sort(), ["corecta", "gresita", "nesigura"]);
    const verdicteGrile = [];
    for (const [i, {item, ordine}] of grile.itemi.entries()) {
      assert.equal(ui.$("#gmain [data-item]").dataset.item, item);
      assert.deepEqual(ui.$$(".gopt").map(b => b.dataset.l), ordine);
      ui.click('.gopt[data-l="A"]');
      if (item !== "gresita") ui.click('.gopt[data-l="C"]');
      ui.click("#gok");
      if (i === 0) {
        await ui.salveaza();
        ui = await deschide(aDoua);
        ui.continua();
        assert.equal(ui.$("#gmain [data-item]").dataset.item, item);
      }
      verdicteGrile.push({item, corect: ui.verdict("#gfb")});
      ui.click("#gnext");
    }
    const scorGrile = ui.$("#gmain .sum h2").textContent;
    assert.match(scorGrile, /2\/3$/);
    assert.match(ui.$("#gmain .sum .small").textContent, /În scor: 1\/2/);
    await ui.salveaza();
    assert.equal(rundaGrile, null);

    // O rundă salvată de Tyto într-un lot pus pe pauză rămâne acolo
    // chiar dacă toate fișele din lot sunt deja stăpânite.
    lexicActual.tyto_app.runda = {
      ...lex, test: {mod: "definitii", scope: {k: "lot", lot: pauza}},
      itemi: [{key: "alt", t: 3, mod: "definitii", kind: "def", e: registruApis.elemente.find(e => e.id === "alt")}],
    };
    await scrie("lexic.json", lexicActual);
    ui = await deschide(prima);
    const continuaVeche = ui.$("#continuaActivitate");
    if (continuaVeche) assert.equal(continuaVeche.hidden, true);
    else assert.doesNotMatch(ui.$("#testeazaCe").textContent, /^Reia:/);
    await ui.salveaza();
    const final = await citesteLex();
    assert.equal(final.tyto_app.stari_loturi[pauza], "pauza");
    assert.deepEqual(final.tyto_app.runda, lexicActual.tyto_app.runda);
    assert.equal(final.loturi_inchise[pauza], undefined);

    const jurnal = (await fs.readFile(path.join(sistem, "incercari.jsonl"), "utf8")).trim().split("\n").map(linie => {
      const {masurare, ...incercare} = JSON.parse(linie);
      return incercare;
    });
    assert.equal(jurnal.find(i => i.item === "trei").verdict, "corect_cu_greseala_de_tastare");
    return {lex, cifre, alteRunde, dupaLexic, lexicFinal: final, jurnal, verdicteLexic, scorLexic,
      grile, incercariGrile, verdicteGrile, scorGrile};
  } finally {
    for (const f of ferestre) f.close();
  }
}

(async () => {
  assert.deepEqual(await probeaza(veche, noua), await probeaza(noua, veche));
  console.log("OK Lexic și Grile: aceiași itemi, ordine, verdicte, trepte și scoruri");
  console.log("OK Rundele se reiau cu verdictul salvat în cealaltă interfață, în ambele sensuri");
  console.log("OK Lotul pe pauză păstrează runda și nu se închide automat");
})().catch(err => { console.error(err); process.exitCode = 1; });
