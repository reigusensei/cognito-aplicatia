// Tyto: tot accesul la fișiere, într-un singur loc.
// Interfața (index.html) vede doar `window.tytoFisiere` (citeste, actualizeazaLexic, laInchidere, inchide), dat de preload.js;
// pe Mac, citirea și scrierea propriu-zise se fac aici, în procesul principal Electron.
// O mutare pe altă platformă (de exemplu pe tabletă) înlocuiește doar acest fișier și preload.js.
"use strict";
const fs = require("fs/promises");
const os = require("os");
const path = require("path");

// Doar cele trei fișiere din Sistem/; se scrie doar harta lexicului.
const CITIRE = new Set(["registru_apis.json", "lexic.json", "date.json"]);
const SCRIERE = new Set(["lexic.json"]);

function cale(radacina, nume, permise) {
  if (!permise.has(nume)) throw new Error("Fișier nepermis pentru Tyto: " + nume);
  let r = String(radacina || "").trim();
  if (r === "~" || r.startsWith("~/")) r = path.join(os.homedir(), r.slice(1));
  if (!path.isAbsolute(r)) throw new Error("Drumul folderului Cognito trebuie să fie complet (de exemplu ~/Desktop/Medicina/Cognito): " + radacina);
  return path.join(r, "Sistem", nume);
}

// Textul unui fișier din Sistem/. Eroarea păstrează mesajul Node („ENOENT: …”), pe care îl citește interfața.
async function citeste(radacina, nume) {
  const text = await fs.readFile(cale(radacina, nume, CITIRE), "utf8");
  if (nume === "lexic.json" && text.trim() && JSON.parse(text).tyto_app?.salvare_incercare) {
    return JSON.stringify(await actualizeazaLexic(radacina));
  }
  return text;
}

// ----------------------------------------------------------------------- lacătul comun cu tyto.py
// `lexic.json.lock`, creat exclusiv, ținut pe toată recitirea, îmbinarea și scrierea. Aceleași reguli ca în Sistem/tyto.py:
// conținutul spune cine îl ține ({pid, host, cine, moment}); un lacăt e părăsit dacă procesul lui nu mai trăiește
// (pe același calculator) sau dacă e mai vechi de LACAT_VECHI_MS; cel părăsit se scoate prin redenumire, ca doi
// care îl găsesc deodată să nu scoată unul lacătul nou al celuilalt.
const LACAT_VECHI_MS = 30000;
const LACAT_ASTEPTARE_MS = 10000;
const pauza = ms => new Promise(r => setTimeout(r, ms));

function traieste(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

// conținutul lacătului, dacă e părăsit; null dacă e încă ținut (sau a dispărut între timp)
async function parasit(lacat) {
  let st, text;
  try { st = await fs.stat(lacat); text = await fs.readFile(lacat, "utf8"); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
  let info = {}; try { info = JSON.parse(text); } catch (e) {}
  const mort = info.host === os.hostname() && Number.isInteger(info.pid) && !traieste(info.pid);
  return mort || Date.now() - st.mtimeMs > LACAT_VECHI_MS ? text : null;
}

async function scoateParasit(lacat, text) {
  const mutat = `${lacat}.parasit-${process.pid}-${Math.random().toString(36).slice(2)}`;
  try { await fs.rename(lacat, mutat); } catch (e) { if (e.code === "ENOENT") return; throw e; }
  // dacă între timp altcineva a pus un lacăt nou și pe acela l-am mutat, îl pun la loc
  if ((await fs.readFile(mutat, "utf8").catch(() => text)) !== text) await fs.link(mutat, lacat).catch(() => {});
  await fs.unlink(mutat).catch(() => {});
}

async function iaLacat(lacat) {
  const text = JSON.stringify({pid: process.pid, host: os.hostname(), cine: "aplicatia Tyto", moment: new Date().toISOString()});
  const t0 = Date.now();
  for (;;) {
    try { await fs.writeFile(lacat, text, {flag: "wx"}); return text; } catch (e) { if (e.code !== "EEXIST") throw e; }
    const vechi = await parasit(lacat);
    if (vechi !== null) { await scoateParasit(lacat, vechi); continue; }
    if (Date.now() - t0 > LACAT_ASTEPTARE_MS) {
      const cine = await fs.readFile(lacat, "utf8").then(t => { try { const i = JSON.parse(t); return `${i.cine || "alt proces"}, pid ${i.pid}`; } catch (e) { return "alt proces"; } }, () => "alt proces");
      throw new Error(`lexic.json e ocupat de ${cine} de peste ${LACAT_ASTEPTARE_MS / 1000} secunde`);
    }
    await pauza(40 + Math.random() * 40);
  }
}

async function lasaLacat(lacat, text) {
  // doar lacătul nostru: dacă a fost scos ca părăsit și altcineva l-a luat, rămâne al lui
  if (await fs.readFile(lacat, "utf8").catch(() => null) === text) await fs.unlink(lacat).catch(() => {});
}

function imbinaLexicul(cur, m) {
  for (const [k, fields] of Object.entries(m.elemente || {})) {
    if (fields) {
      const initial = m.etichete?.[k] ? {element: m.etichete[k]} : {};
      cur.elemente[k] = {...initial, ...cur.elemente[k], ...fields};
    }
  }
  for (const [k, delta] of Object.entries(m.greseli_t3 || {})) {
    const item = cur.elemente[k] ||= {};
    item.greseli_t3 = (item.greseli_t3 || 0) + delta;
  }
  for (const [k, v] of Object.entries(m.loturi_inchise || {})) {
    if (v) cur.loturi_inchise[k] = v; else delete cur.loturi_inchise[k];
  }
  for (const rand of m.istoric || []) {
    if (!cur.istoric.some(h => h.cheie === rand.cheie)) cur.istoric.push(rand);
  }
  if (Object.hasOwn(m, "runda")) {
    if (m.runda) (cur.tyto_app ||= {}).runda = m.runda;
    else if (cur.tyto_app) delete cur.tyto_app.runda;
  }
  const pas = m.pas_runda;
  const runda = cur.tyto_app?.runda;
  if (pas && runda?.id === pas.id) {
    runda.i = pas.i;
    if (pas.raspuns) runda.raspunsuri[pas.i] = pas.raspuns;
  }
}

async function scrieLexicul(c, cur) {
  const tmp = c + ".app.tmp";
  await fs.writeFile(tmp, JSON.stringify(cur, null, 1), {encoding: "utf8", flush: true});
  await fs.rename(tmp, c);
}

async function stareIncercari(log) {
  try {
    const {size, ino, dev, mtimeMs} = await fs.stat(log);
    return {size, versiune: [size, ino, dev, mtimeMs].join(":")};
  } catch (e) {
    if (e.code === "ENOENT") return {size: 0, versiune: "lipsa"};
    throw e;
  }
}

// Indexăm identificatorii la prima scriere din proces. Actualizăm indexul după propriile adăugări.
const indecsi = new Map();
async function indexIncercari(log) {
  const stare = await stareIncercari(log);
  const vechi = indecsi.get(log);
  if (vechi?.versiune === stare.versiune) return vechi;
  const text = stare.size ? await fs.readFile(log, "utf8") : "";
  const ids = new Set(text.split("\n").filter(linie => linie.trim()).map(linie => JSON.parse(linie).id));
  const index = {...stare, ids};
  indecsi.set(log, index);
  return index;
}

// Intenția reține exact ce mai trebuie scris înainte de prima adăugare în fișierul JSONL.
// La recuperare completăm numai sufixul lipsă, apoi aplicăm efectul și ștergem intenția
// printr-o singură înlocuire a lexicului. Toate operațiile se fac sub același lacăt.
async function finalizeazaIncercarea(c, log, cur) {
  const {offset, incercare, modificari} = cur.tyto_app.salvare_incercare;
  const linie = Buffer.from(JSON.stringify(incercare) + "\n");
  const {size} = await stareIncercari(log);
  const scris = size - offset;
  if (scris < 0 || scris > linie.length) throw new Error("Fișierul de încercări a fost schimbat în timpul salvării.");
  if (scris) {
    const f = await fs.open(log, "r");
    const prefix = Buffer.alloc(scris);
    try {
      const {bytesRead} = await f.read(prefix, 0, scris, offset);
      if (bytesRead !== scris || !prefix.equals(linie.subarray(0, scris))) {
        throw new Error("Încercarea în curs nu corespunde fișierului de pe disc.");
      }
    } finally { await f.close(); }
  }
  if (scris < linie.length) await fs.appendFile(log, linie.subarray(scris), {flush: true});
  const index = indecsi.get(log);
  if (index && index.size === offset) {
    Object.assign(index, await stareIncercari(log));
    index.ids.add(incercare.id);
  }
  imbinaLexicul(cur, modificari);
  delete cur.tyto_app.salvare_incercare;
  if (!Object.keys(cur.tyto_app).length) delete cur.tyto_app;
  await scrieLexicul(c, cur);
}

async function actualizeazaLexic(radacina, m) {
  const c = cale(radacina, "lexic.json", SCRIERE), lacat = c + ".lock";
  const log = path.join(path.dirname(c), "incercari.jsonl");
  const al = await iaLacat(lacat);
  try {
    let cur;
    try { const t = await fs.readFile(c, "utf8"); cur = String(t).trim() ? JSON.parse(t) : {}; } catch (e) { if (e.code !== "ENOENT") throw e; cur = {}; }
    cur.elemente = cur.elemente || {}; cur.istoric = cur.istoric || []; cur.loturi_inchise = cur.loturi_inchise || {};
    if (cur.tyto_app?.salvare_incercare) await finalizeazaIncercarea(c, log, cur);
    if (!m) return cur;
    const {incercare, ...modificari} = m;
    if (incercare) {
      if (typeof incercare.id !== "string" || !incercare.id) throw new Error("Încercarea nu are un identificator.");
      const index = await indexIncercari(log);
      if (index.ids.has(incercare.id)) return cur;
      (cur.tyto_app ||= {}).salvare_incercare = {offset: index.size, incercare, modificari};
      await scrieLexicul(c, cur);
      await finalizeazaIncercarea(c, log, cur);
    } else {
      imbinaLexicul(cur, modificari);
      await scrieLexicul(c, cur);
    }
    return cur;
  } finally {
    await lasaLacat(lacat, al);
  }
}

module.exports = {citeste, actualizeazaLexic, LACAT_VECHI_MS, LACAT_ASTEPTARE_MS};
