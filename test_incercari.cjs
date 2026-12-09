"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const fisiere = require("./fisiere.js");

(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "tyto-incercari-"));
  const sistem = path.join(root, "Sistem");
  const log = path.join(sistem, "incercari.jsonl");
  try {
    await fs.mkdir(sistem);
    for (const caz of ["după jurnal", "adăugare parțială"]) {
      const id = "runda:" + caz;
      const m = {incercare: {id, item: id, raspuns: {text: "țesut"}}, elemente: {[id]: {treapta: 2}}, greseli_t3: {[id]: 1}};
      const rename = fs.rename, appendFile = fs.appendFile;
      let renames = 0;
      if (caz === "după jurnal") {
        fs.rename = async (...args) => { if (++renames === 2) throw new Error("oprire simulată"); await rename(...args); };
      } else {
        fs.appendFile = async (fisier, buffer, options) => {
          await appendFile(fisier, buffer.subarray(0, buffer.length - 4), options);
          throw new Error("oprire simulată");
        };
      }
      try {
        await assert.rejects(fisiere.actualizeazaLexic(root, m), /oprire simulată/);
      } finally {
        fs.rename = rename;
        fs.appendFile = appendFile;
      }
      const peDisc = JSON.parse(await fs.readFile(path.join(sistem, "lexic.json"), "utf8"));
      assert.equal(peDisc.elemente[id], undefined);
      assert.equal(peDisc.tyto_app.salvare_incercare.incercare.id, id);
      const recuperat = JSON.parse(await fisiere.citeste(root, "lexic.json"));
      assert.deepEqual(recuperat.elemente[id], {treapta: 2, greseli_t3: 1});
      assert.equal(recuperat.tyto_app?.salvare_incercare, undefined);
      const repetat = await fisiere.actualizeazaLexic(root, m);
      assert.deepEqual(repetat.elemente[id], recuperat.elemente[id]);
      const inregistrari = (await fs.readFile(log, "utf8")).trim().split("\n").map(JSON.parse);
      assert.equal(inregistrari.filter(x => x.id === id).length, 1);
      console.log("OK recuperare fără dubluri:", caz);
    }
    console.log("OK încercări în JSONL valid, progres aplicat o singură dată");
  } finally {
    await fs.rm(root, {recursive: true, force: true});
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
