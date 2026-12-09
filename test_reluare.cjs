"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {JSDOM, VirtualConsole} = require("jsdom");
const fisiere = require("./fisiere.js");

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function asteapta(conditie) {
  for (let i = 0; i < 100; i++) {
    if (conditie()) return;
    await sleep(20);
  }
  throw new Error("Condiția nu a apărut");
}
async function deschide(root, html, storage = {}) {
  let inchide;
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", e => errors.push(e));
  const {window: w} = new JSDOM(html, {
    url: "https://tyto.test/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole,
    beforeParse(w) {
      for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
      w.CSS = {escape: s => String(s).replace(/["\\]/g, "\\$&")};
      w.Element.prototype.scrollIntoView = () => {};
      w.scrollTo = () => {};
      w.tytoFisiere = {
        citeste: (_, n) => fisiere.citeste(root, n),
        actualizeazaLexic: (_, m) => fisiere.actualizeazaLexic(root, m),
        laInchidere: fn => { inchide = fn; },
      };
    },
  });
  const $ = sel => w.document.querySelector(sel);
  await asteapta(() => !$("#start").hidden);
  assert.deepEqual(errors, []);
  return {
    w, $, click: sel => $(sel).click(), inchide: () => inchide(),
    intrebare: () => [$(".prompt").textContent, $(".meta").textContent, ...[...w.document.querySelectorAll(".opt")].map(b => b.textContent)],
    raspunde() {
      if ($(".opt")) ($(".opt[data-i='1']") || $(".opt")).click();
      else { $("#in").value = "răspuns de probă"; $("#ok").click(); }
    },
    storage: () => Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)])),
  };
}

(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "tyto-reluare-"));
  const sistem = path.join(root, "Sistem");
  const lexic = () => fs.readFile(path.join(sistem, "lexic.json"), "utf8").then(JSON.parse);
  const incercari = async () => (await fs.readFile(path.join(sistem, "incercari.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
  try {
    await fs.mkdir(sistem);
    for (const f of ["registru_apis.json", "date.json", "lexic.json"]) {
      await fs.copyFile(path.join(__dirname, "..", "Sistem", f), path.join(sistem, f));
    }
    const html = (await fs.readFile(path.join(__dirname, "index.html"), "utf8")).replace('<script type="module">', "<script>");
    let ui = await deschide(root, html);
    ui.click("#goDict");
    const selector = ui.$("#tmat");
    selector.value = "Genetică medicală";
    selector.dispatchEvent(new ui.w.Event("change", {bubbles: true}));
    [...ui.w.document.querySelectorAll("#read [data-test]")].find(b => b.textContent.startsWith("Piese")).click();
    const prima = ui.intrebare();
    assert.equal(await ui.inchide(), true);
    ui.w.close();

    ui = await deschide(root, html);
    ui.click("#continua");
    assert.deepEqual(ui.intrebare(), prima);
    assert.equal(ui.$("#fb").textContent, "");
    console.log("OK reluare înainte de răspuns, cu aceleași variante în aceeași ordine");

    // Întrerupere după JSONL, înainte de salvarea progresului și a verdictului în rundă.
    const rename = fs.rename;
    let renames = 0;
    fs.rename = async (...args) => { if (++renames >= 2) throw new Error("oprire simulată"); await rename(...args); };
    ui.raspunde();
    const feedback = ui.$("#fb").textContent;
    const alese = [...ui.w.document.querySelectorAll(".opt")].map(b => b.className);
    try {
      await asteapta(() => ui.$("#saved").textContent.includes("nesalvat"));
    } finally { fs.rename = rename; ui.w.close(); }

    ui = await deschide(root, html);
    ui.click("#continua");
    assert.deepEqual(ui.intrebare(), prima);
    assert.equal(ui.$("#fb").textContent, feedback);
    assert.deepEqual([...ui.w.document.querySelectorAll(".opt")].map(b => b.className), alese);
    const primaIncercare = await incercari();
    assert.equal(primaIncercare.length, 1);
    assert.equal(primaIncercare[0].masurare.pornire, "continua");
    assert.ok(primaIncercare[0].masurare.prima_intrebare_ms >= 0);
    assert.ok(primaIncercare[0].masurare.primul_raspuns_ms >= primaIncercare[0].masurare.prima_intrebare_ms);
    console.log("OK după întreruperea dintre scrieri se refac verdictul, încercarea și poziția");

    ui.click("#next");
    const aDoua = ui.intrebare();
    assert.equal(await ui.inchide(), true);
    ui.w.close();
    ui = await deschide(root, html);
    ui.click("#continua");
    assert.deepEqual(ui.intrebare(), aDoua);
    while (!ui.$("#again")) { ui.raspunde(); ui.click("#next"); }
    const total = Number(prima[1].match(/\/\s*(\d+)/)[1]);
    assert.match(ui.$("#main h2").textContent, new RegExp("/" + total + "$"));
    assert.equal(await ui.inchide(), true);
    ui.w.close();
    const randuri = await incercari();
    assert.equal(randuri.length, total);
    assert.equal(new Set(randuri.map(x => x.id)).size, total);
    assert.equal(randuri.filter(x => x.masurare).length, 2);
    console.log("OK timpii apar doar la primul răspuns al fiecărei sesiuni");
    assert.equal((await lexic()).tyto_app?.runda, undefined);
    ui = await deschide(root, html);
    assert.equal(ui.$("#continuaActivitate").hidden, true);
    const butonLot = ui.$("[data-read]");
    const lot = butonLot.dataset.read;
    butonLot.click();
    assert.equal(await ui.inchide(), true);
    let storage = ui.storage();
    ui.w.close();
    ui = await deschide(root, html, storage);
    assert.match(ui.$("#continuaCe").textContent, /^Lectură/);
    ui.click("#continua");
    assert.equal(ui.$("#lotv").hidden, false);
    assert.equal(ui.$("#lwhere").textContent.includes(lot.split("#")[0]), true);
    ui.click("#lDict");
    ui.$("#dl [data-sel]").click();
    const id = ui.$("#det article").dataset.id;
    storage = ui.storage();
    ui.w.close();
    ui = await deschide(root, html, storage);
    assert.match(ui.$("#continuaCe").textContent, /^Dicționar/);
    ui.click("#continua");
    assert.equal(ui.$("#det article").dataset.id, id);
    ui.w.close();
    console.log("OK Continuă reia ultimul lot sau ultima intrare din Dicționar");
    console.log("OK reluare la întrebarea următoare și închidere definitivă a rundei");
    ui = await deschide(root, html);
    ui.click("#goDict");
    [...ui.w.document.querySelectorAll("#read [data-test]")].find(b => b.textContent.startsWith("Piese")).click();
    ui.raspunde();
    assert.equal(await ui.inchide(), true);
    assert.equal((await incercari()).at(-1).masurare.pornire, "obisnuit");
    ui.w.close();
    console.log("OK măsurarea distinge traseul obișnuit de Continuă");
  } finally { await fs.rm(root, {recursive: true, force: true}); }
})().catch(err => { console.error(err); process.exitCode = 1; });
