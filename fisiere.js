// Tyto: tot accesul la fișiere, într-un singur loc.
// Interfața (index.html) vede doar `window.tytoFisiere` (citeste, actualizeazaLexic, citesteRegistru, salveazaIncercareGrila,
// marcheazaCitite, anuleazaCitite, laInchidere, inchide), dat de preload.js;
// pe Mac, citirea și scrierea propriu-zise se fac aici, în procesul principal Electron.
// O mutare pe altă platformă (de exemplu pe tabletă) înlocuiește doar acest fișier și preload.js.
"use strict";
const fs = require("fs/promises");
const os = require("os");
const path = require("path");

// Cele trei fișiere JSON din Sistem/ (se scrie doar harta lexicului, plus încercările din incercari.jsonl) și registrul nou,
// Sistem/cognito.db (mai jos), pe care aplicația nu-l creează.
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
    const stari = cur.tyto_app?.stari_loturi;
    if (m.inchidere_automata && stari?.[k] === "pauza") continue;
    if (v) cur.loturi_inchise[k] = v; else delete cur.loturi_inchise[k];
    if (stari) delete stari[k];
  }
  if (m.stare_lot) {
    // Prima alegere preia loturile active din modul vechi. Verifică locul liber după recitirea sub lacăt.
    const {id, stare, initiale} = m.stare_lot;
    const stari = cur.tyto_app?.stari_loturi || initiale;
    const active = Object.keys(stari).filter(k => stari[k] === "activ" && !cur.loturi_inchise[k]);
    if (!cur.loturi_inchise[id] && (stare === "pauza" || active.includes(id) || active.length < 2)) {
      (cur.tyto_app ||= {}).stari_loturi = {...stari, [id]: stare};
    }
  }
  if (m.locuri_loturi) {
    const app = cur.tyto_app ||= {};
    app.locuri_loturi = {...app.locuri_loturi, ...m.locuri_loturi};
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

// ----------------------------------------------------------------------- registrul nou: Sistem/cognito.db (SQLite)
// Baza o creează și o migrează doar Sistem/registru.py; aplicația o deschide doar dacă există și are schema pe care o știe.
// Aplicația citește registrul și scrie doar încercările la grile (cu starea itemului) și citirile cerințelor (și anularea lor).
// Regulile de profil și de acoperire stau în vederile bazei (profil_cerinte, profil_itemi, cerinte_ranguri).
const BAZA = new Set(["cognito.db"]);
const SCHEMA_BAZA = 5;   // 5: explicatii (sarcina 39)
const BAZA_ASTEPTARE_MS = 3000;   // o scriere a lui registru.py e scurtă; procesul principal nu trebuie să stea mult

async function cuBaza(radacina, fn) {
  const c = cale(radacina, "cognito.db", BAZA);
  try { await fs.access(c); } catch (e) { if (e.code === "ENOENT") return null; throw e; }   // n-o creăm noi
  const {DatabaseSync} = require("node:sqlite");
  const db = new DatabaseSync(c, {timeout: BAZA_ASTEPTARE_MS});
  try {
    db.exec("PRAGMA foreign_keys = ON");
    const meta = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get();
    const v = meta ? Number((db.prepare("SELECT valoare FROM meta WHERE cheie = 'versiune_schema'").get() || {}).valoare || 0) : 0;
    if (v !== SCHEMA_BAZA) {
      throw new Error(v > SCHEMA_BAZA
        ? `cognito.db are schema ${v}, mai nouă decât aplicația (${SCHEMA_BAZA}); reconstruiește Tyto din Aplicatia/.`
        : `cognito.db are schema ${v}; aplicația cere ${SCHEMA_BAZA}. Rulează: python3 Sistem/registru.py init`);
    }
    return fn(db);
  } finally {
    db.close();
  }
}

const simplu = r => r && Object.assign({}, r);
const toate = (db, sql, ...p) => db.prepare(sql).all(...p).map(simplu);

// Tot registrul de care are nevoie interfața (fără textul OCR); null dacă baza nu există încă.
async function citesteRegistru(radacina) {
  return cuBaza(radacina, db => {
    const itemi = toate(db, "SELECT id, revizie, rang, tip, familie, nr_familie, enunt, raspuns, pas_decisiv, stare, generat_de, verificat_de FROM itemi " +
      "WHERE stare != 'exclus' AND inlocuit_de IS NULL ORDER BY familie, nr_familie");
    const cer = new Map(), varz = new Map();
    for (const r of toate(db, "SELECT item, cerinta FROM item_cerinte")) { if (!cer.has(r.item)) cer.set(r.item, []); cer.get(r.item).push(r.cerinta); }
    for (const r of toate(db, "SELECT item, litera, text, corecta, justificare, pagina FROM variante ORDER BY item, litera")) {
      if (!varz.has(r.item)) varz.set(r.item, []);
      varz.get(r.item).push({litera: r.litera, text: r.text, corecta: !!r.corecta, justificare: r.justificare, pagina: r.pagina});
    }
    // explicația pentru student (tabelul explicatii, doar citit): doar cea scrisă pe revizia curentă a grilei;
    // una scrisă înainte de o corectare a grilei așteaptă să fie recitită (registru.py verifica) și nu se arată
    const expl = new Map(toate(db, "SELECT e.item, e.de_ce, e.capcana FROM explicatii e JOIN itemi i ON i.id = e.item AND e.revizie_item = i.revizie")
      .map(r => [r.item, {de_ce: r.de_ce, capcana: r.capcana}]));
    itemi.forEach(it => { it.cerinte = cer.get(it.id) || []; it.variante = varz.get(it.id) || []; it.explicatie = expl.get(it.id) || null; });
    // ordinea din „Schimbă bibliografia”: pe sursă, apoi pe prima pagină a conținutului, apoi pe nume;
    // sursa = prima sursă din conținut (doar citire, ca interfața să grupeze pe carte)
    const profiluri = toate(db, "SELECT p.id, p.nume, p.punctaj, (SELECT MIN(pc.sursa) FROM profil_continut pc WHERE pc.profil = p.id) AS sursa FROM profiluri p ORDER BY " +
      "(SELECT MIN(pc.sursa) FROM profil_continut pc WHERE pc.profil = p.id), " +
      "(SELECT MIN(COALESCE(pc.pagina_de, s.pagina_de, 0)) FROM profil_continut pc LEFT JOIN sectiuni s ON s.id = pc.sectiune WHERE pc.profil = p.id), p.nume");
    profiluri.forEach(p => {
      try { p.punctaj = JSON.parse(p.punctaj); } catch (e) { p.punctaj = {}; }
      p.continut = toate(db, "SELECT sursa, sectiune, pagina_de, pagina_la FROM profil_continut WHERE profil = ? ORDER BY ordine", p.id);
      p.cerinte = toate(db, "SELECT cerinta FROM profil_cerinte WHERE profil = ?", p.id).map(r => r.cerinta);
      p.itemi = toate(db, "SELECT item FROM profil_itemi WHERE profil = ?", p.id).map(r => r.item);
    });
    return {
      exista: true, schema: SCHEMA_BAZA,
      // materia (Start: Materie › Carte › Capitol) doar dacă registrul are coloana; altfel o socotește interfața din dosarul sursei
      surse: toate(db, "SELECT id, fisier, autor, titlu, an, editia, fel, limba" +
        (toate(db, "PRAGMA table_info(surse)").some(c => c.name === "materie") ? ", materie" : "") + " FROM surse ORDER BY autor, an"),
      sectiuni: toate(db, "SELECT id, sursa, parinte, titlu, pagina_de, pagina_la, decalaj_pdf, ordine FROM sectiuni ORDER BY sursa, pagina_de, ordine"),
      cerinte: toate(db, "SELECT id, sectiune, pagina, text, tip, element, ordine FROM cerinte WHERE exclusa IS NULL ORDER BY sectiune, pagina, ordine"),
      itemi, profiluri,
      // starea și ultima încercare contează doar pe revizia curentă a itemului (o cheie corectată pornește de la zero)
      stari: toate(db, "SELECT s.* FROM stari s JOIN itemi i ON i.id = s.item AND s.revizie = i.revizie"),
      // incredere: „sigur” / „ghicesc” / null, din raspuns (sarcina 389); de_confirmat = 1 dacă grila a fost ghicită corect
      // pe revizia curentă și n-a avut după aceea un răspuns corect sigur (Cognito o pune la „Doar greșelile”)
      ultime: toate(db, "SELECT x.item, x.verdict, x.data, " + INCREDERE_SQL("x") + " AS incredere, " +
        "EXISTS (SELECT 1 FROM incercari g WHERE g.item = x.item AND g.revizie = x.revizie AND g.verdict = 'corect' AND " + INCREDERE_SQL("g") + " = 'ghicesc' " +
        "AND NOT EXISTS (SELECT 1 FROM incercari s WHERE s.item = g.item AND s.revizie = g.revizie AND s.verdict = 'corect' AND " + INCREDERE_SQL("s") + " = 'sigur' " +
        "AND (s.data > g.data OR (s.data = g.data AND s.rowid > g.rowid)))) AS de_confirmat " +
        "FROM incercari x JOIN itemi i ON i.id = x.item AND x.revizie = i.revizie " +
        "WHERE x.rowid = (SELECT y.rowid FROM incercari y WHERE y.item = x.item AND y.revizie = x.revizie ORDER BY y.data DESC, y.rowid DESC LIMIT 1)")
        .map(u => ({...u, de_confirmat: !!u.de_confirmat})),
      citiri: toate(db, "SELECT cerinta, data FROM citiri"),
      ranguri: toate(db, "SELECT cerinta, rang, itemi, testata, verificata, confirmata FROM cerinte_ranguri"),
      // pe profil: doar itemii eligibili (profil_itemi), ca grila cu o pagină din afara bibliografiei să nu crediteze harta
      rundaGrile: (r => { try { return r ? JSON.parse(r.continut) : null; } catch (e) { return null; } })(db.prepare("SELECT continut FROM runde WHERE tip = 'grile'").get()),
      ranguriProfil: toate(db, "SELECT profil, cerinta, rang, itemi, testata, verificata, confirmata FROM profil_cerinte_ranguri"),
    };
  });
}

// O încercare la o grilă: verdictul se calculează aici, din variantele din bază (tot sau nimic), apoi starea itemului
// (Tyto §6): „verificat o dată” la primul răspuns corect independent; „confirmat la revenire” la un răspuns corect
// independent într-o zi ulterioară. Independent = prima încercare a itemului în acea zi (o reîncercare nu confirmă).
// Itemii nesiguri (neverificați de celălalt model) se înregistrează, dar sunt în afara scorului și nu schimbă starea.
// Reviziile: încercarea poartă revizia afișată (inc.revizie; lipsă = cea curentă). Verdictul se calculează după cheia
// acelei revizii (item_revizii), iar o încercare pe o revizie veche (grila corectată între timp) rămâne în istoric,
// în afara scorului, fără să schimbe starea. Starea se socotește doar pe revizia curentă.
// Aceeași încercare (același id) scrisă de două ori rămâne una.
// runda (opțional): starea rundei în curs după acest răspuns, scrisă în aceeași tranzacție (null o șterge).
// Răspunsul acestei încercări din rundă primește verdictul și eligibilitatea în scor consemnate în incercari.
// încrederea dată la o încercare de grilă (câmpul raspuns, JSON); un răspuns care nu e JSON valid nu are încredere
const INCREDERE_SQL = t => `CASE WHEN json_valid(${t}.raspuns) THEN json_extract(${t}.raspuns, '$.incredere') END`;

async function salveazaIncercareGrila(radacina, inc, runda) {
  if (!inc || typeof inc.id !== "string" || !inc.id || typeof inc.item !== "string") throw new Error("Încercarea nu are un identificator sau un item.");
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(String(inc.data || ""))) throw new Error("Încercarea nu are data.");
  const bifate = [...new Set((inc.raspuns && inc.raspuns.bifate) || [])].sort();
  if (!bifate.every(l => /^[A-E]$/.test(l))) throw new Error("Răspunsul conține alte litere decât A–E.");
  const incredere = inc.raspuns && inc.raspuns.incredere;
  if (incredere != null && incredere !== "sigur" && incredere !== "ghicesc") throw new Error("Încrederea poate fi doar „sigur” sau „ghicesc”.");
  const r = await cuBaza(radacina, db => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const it = db.prepare("SELECT id, rang, tip, stare, inlocuit_de, revizie FROM itemi WHERE id = ?").get(inc.item);
      if (!it) throw new Error("Itemul " + inc.item + " nu există în cognito.db.");
      if (it.tip !== "grila") throw new Error("Itemul " + inc.item + " nu e o grilă.");
      const rev = inc.revizie == null ? it.revizie : Number(inc.revizie), curenta = rev === it.revizie;
      let corecte;
      if (curenta) corecte = db.prepare("SELECT litera FROM variante WHERE item = ? AND corecta = 1 ORDER BY litera").all(inc.item).map(x => x.litera);
      else {
        const k = Number.isInteger(rev) && rev >= 1 && rev < it.revizie && db.prepare("SELECT cheie FROM item_revizii WHERE item = ? AND revizie = ?").get(inc.item, rev);
        if (!k) throw new Error(`Itemul ${inc.item} n-are revizia ${inc.revizie} (revizia curentă: ${it.revizie}).`);
        // SQLite 3.55 poate salva în cheie lista variantelor ca text JSON (ca registru.chei_evaluare_egale)
        let vs = JSON.parse(k.cheie).variante;
        if (typeof vs === "string") vs = JSON.parse(vs);
        if (vs != null && !Array.isArray(vs)) throw new Error(`Cheia reviziei ${rev} a itemului ${inc.item} nu are o listă de variante.`);
        corecte = (vs || []).filter(v => Number(v[2]) === 1).map(v => v[0]).sort();
      }
      const verdict = corecte.join() === bifate.join() ? "corect" : "gresit";
      const nou = !db.prepare("SELECT 1 FROM incercari WHERE id = ?").get(inc.id), zi = inc.data.slice(0, 10);
      const independent = nou && !db.prepare("SELECT 1 FROM incercari WHERE item = ? AND substr(data, 1, 10) = ?").get(inc.item, zi);
      const inScor = it.stare === "verificat" && !it.inlocuit_de && curenta;
      if (nou) {
        db.prepare("INSERT INTO incercari (id, item, mod, rang, treapta, raspuns, verdict, indiciu, in_scor, independent, data, timp_ms, traseu, revizie) " +
          "VALUES (?, ?, 'grile', ?, NULL, ?, ?, 0, ?, ?, ?, ?, ?, ?)").run(
          inc.id, inc.item, it.rang, JSON.stringify({...inc.raspuns, bifate}), verdict, inScor ? 1 : 0, independent ? 1 : 0, inc.data,
          Number.isFinite(inc.timp_ms) ? Math.round(inc.timp_ms) : null, inc.traseu == null ? null : String(inc.traseu), rev);
      }
      if (nou && curenta) {
        const vechi = simplu(db.prepare("SELECT * FROM stari WHERE item = ?").get(inc.item));
        const st = vechi && vechi.revizie === rev ? vechi : {item: inc.item, verificat_o_data: null, confirmat_la_revenire: null, greseli: 0};
        st.ultima_incercare = inc.data;
        if (verdict !== "corect") st.greseli = (st.greseli || 0) + 1;
        if (inScor && independent && verdict === "corect") {
          if (!st.verificat_o_data) st.verificat_o_data = inc.data;
          else if (!st.confirmat_la_revenire && zi > st.verificat_o_data.slice(0, 10)) st.confirmat_la_revenire = inc.data;
        }
        db.prepare("INSERT INTO stari (item, verificat_o_data, confirmat_la_revenire, ultima_incercare, greseli, revizie) VALUES (?, ?, ?, ?, ?, ?) " +
          "ON CONFLICT(item) DO UPDATE SET verificat_o_data = excluded.verificat_o_data, confirmat_la_revenire = excluded.confirmat_la_revenire, " +
          "ultima_incercare = excluded.ultima_incercare, greseli = excluded.greseli, revizie = excluded.revizie").run(
          inc.item, st.verificat_o_data, st.confirmat_la_revenire, st.ultima_incercare, st.greseli || 0, rev);
      }
      const x = simplu(db.prepare("SELECT in_scor, independent, verdict, revizie FROM incercari WHERE id = ?").get(inc.id));
      if (runda !== undefined) {
        // în rundă rămâne ce s-a consemnat pentru această încercare (verdictul și scorul), ca reluarea să nu le recalculeze
        // după starea de mai târziu a grilei (verificată, corectată)
        const k = runda && Array.isArray(runda.itemi) ? runda.itemi.findIndex(e => e && e.item === inc.item) : -1;
        if (k >= 0 && runda.raspunsuri && runda.raspunsuri[k]) Object.assign(runda.raspunsuri[k], {verdict: x.verdict, in_scor: !!x.in_scor});
        scrieRunda(db, runda);
      }
      db.exec("COMMIT");
      return {verdict: x.verdict, in_scor: !!x.in_scor, independent: !!x.independent, corecte, revizie: x.revizie,
        stare: simplu(db.prepare("SELECT s.* FROM stari s JOIN itemi i ON i.id = s.item AND s.revizie = i.revizie WHERE s.item = ?").get(inc.item))};
    } catch (e) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw e;
    }
  });
  if (!r) throw new Error("Sistem/cognito.db nu există; grilele nu se pot salva.");
  return r;
}

// Runda de Grile în curs (tabelul runde): ce trebuie ca aplicația s-o reia exact, ca pe cea de Lexic.
function scrieRunda(db, runda) {
  if (runda === null) { db.prepare("DELETE FROM runde WHERE tip = 'grile'").run(); return; }
  if (!runda || typeof runda.id !== "string" || !Array.isArray(runda.itemi) || !Number.isInteger(runda.i)) throw new Error("Runda de grile nu e întreagă.");
  db.prepare("INSERT INTO runde (tip, continut, modificat) VALUES ('grile', ?, ?) ON CONFLICT(tip) DO UPDATE SET continut = excluded.continut, modificat = excluded.modificat")
    .run(JSON.stringify(runda), new Date().toISOString());
}
async function salveazaRundaGrile(radacina, runda) {
  const r = await cuBaza(radacina, db => { scrieRunda(db, runda === undefined ? null : runda); return {ok: true}; });
  if (!r) throw new Error("Sistem/cognito.db nu există; runda de grile nu se poate salva.");
  return r;
}

// „Am citit”: cerințele (neexcluse) ale secțiunii și ale subsecțiunilor ei; cu un profil, doar cele din bibliografia lui
// (intersecția cu profil_cerinte, ce vede studentul pe hartă). O citire veche rămâne cu data ei.
// Întoarce și cerințele marcate acum (`cerinte`), ca „Anulează” să scoată exact marcajul acesta, nu și citirile vechi.
async function marcheazaCitite(radacina, sectiune, data, profil) {
  if (typeof sectiune !== "string" || !sectiune) throw new Error("Lipsește secțiunea.");
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(String(data || ""))) throw new Error("Lipsește data citirii.");
  const r = await cuBaza(radacina, db => {
    if (!db.prepare("SELECT 1 FROM sectiuni WHERE id = ?").get(sectiune)) throw new Error("Secțiunea " + sectiune + " nu există.");
    if (profil != null && !db.prepare("SELECT 1 FROM profiluri WHERE id = ?").get(String(profil))) throw new Error("Profilul " + profil + " nu există.");
    const sql = "SELECT c.id FROM cerinte c JOIN sectiuni_stramosi st ON st.sectiune = c.sectiune " +
      "WHERE st.stramos = ? AND c.exclusa IS NULL AND c.id NOT IN (SELECT cerinta FROM citiri)" +
      (profil == null ? "" : " AND c.id IN (SELECT pc.cerinta FROM profil_cerinte pc WHERE pc.profil = ?)") + " ORDER BY c.id";
    db.exec("BEGIN IMMEDIATE");
    try {
      const cerinte = db.prepare(sql).all(...(profil == null ? [sectiune] : [sectiune, String(profil)])).map(x => x.id);
      const ins = db.prepare("INSERT INTO citiri (cerinta, data) VALUES (?, ?)");
      cerinte.forEach(c => ins.run(c, data));
      db.exec("COMMIT");
      return {noi: cerinte.length, cerinte};
    } catch (e) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw e;
    }
  });
  if (!r) throw new Error("Sistem/cognito.db nu există.");
  return r;
}

// „Anulează” după „Am citit”: scoate citirile date (cerința și data marcajului), fiecare scrisă întâi în `modificari`
// (tabel „citiri”, ca `registru.py citiri anuleaza`). Doar rândurile cu exact acea dată: o citire mai veche rămâne.
const momentLocal = (d = new Date()) => { const p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
async function anuleazaCitite(radacina, cerinte, data, motiv) {
  if (!Array.isArray(cerinte) || !cerinte.length || !cerinte.every(c => typeof c === "string" && c)) throw new Error("Lipsesc cerințele de anulat.");
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(String(data || ""))) throw new Error("Lipsește data citirii de anulat.");
  const r = await cuBaza(radacina, db => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const acum = momentLocal(), jurnal = db.prepare("INSERT INTO modificari (moment, tabel, id, inainte, motiv) VALUES (?, 'citiri', ?, ?, ?)");
      const sterge = db.prepare("DELETE FROM citiri WHERE cerinta = ? AND data = ?");
      const anulate = [];
      for (const c of [...new Set(cerinte)]) {
        const x = db.prepare("SELECT cerinta, data FROM citiri WHERE cerinta = ? AND data = ?").get(c, data);
        if (!x) continue;
        jurnal.run(acum, c, JSON.stringify({cerinta: x.cerinta, data: x.data}), motiv || "„Anulează” în Tyto");
        sterge.run(c, data);
        anulate.push(c);
      }
      db.exec("COMMIT");
      return {anulate};
    } catch (e) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw e;
    }
  });
  if (!r) throw new Error("Sistem/cognito.db nu există.");
  return r;
}

// ----------------------------------------------------------------------- Tyto nou: semnalările și ideile (INTERFATA.md §7)
// Sistem/semnalari.jsonl („Nu-mi place”) și Sistem/idei.jsonl („Idee”): aplicația doar adaugă linii la sfârșit, sub lacătul
// comun cu tyto.py (lexic.json.lock). Starea (`rezolvata`, cu versiunea) o schimbă doar Octopus.
const JURNALE = {semnalari: "semnalari.jsonl", idei: "idei.jsonl"};
const CONTEXT = ["ecran", "mod", "item", "cerinta", "profil", "runda"];
const LA_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?([+-]\d\d:\d\d|Z)$/;

async function adaugaSemnalare(radacina, fel, intrare) {
  const nume = JURNALE[fel];
  if (!nume) throw new Error("Fel necunoscut de semnalare: " + fel);
  const text = String((intrare && intrare.text) || "").trim();
  if (!text) throw new Error("Semnalarea n-are text.");
  if (text.length > 4000) throw new Error("Semnalarea e prea lungă (peste 4000 de caractere).");
  const la = String(intrare.la || "");
  if (!LA_RE.test(la)) throw new Error("Semnalarea n-are momentul („la”), cu fusul orar.");
  const id = String(intrare.id || "");
  if (!/^[A-Za-z0-9:._-]{6,80}$/.test(id)) throw new Error("Semnalarea n-are un identificator.");
  const ctx = intrare.context || {}, context = {};
  for (const k of CONTEXT) context[k] = ctx[k] == null || ctx[k] === "" ? null : String(ctx[k]);
  const rand = {id, la, text, context, stare: "deschisa"};
  const c = cale(radacina, "lexic.json", SCRIERE), lacat = c + ".lock", f = path.join(path.dirname(c), nume);
  const al = await iaLacat(lacat);
  try {
    // aceeași semnalare (același id) trimisă de două ori rămâne una
    const vechi = await fs.readFile(f, "utf8").catch(e => { if (e.code === "ENOENT") return ""; throw e; });
    if (vechi.split("\n").some(l => { try { return l.trim() && JSON.parse(l).id === id; } catch (e) { return false; } })) return {id, nou: false};
    const prefix = vechi && !vechi.endsWith("\n") ? "\n" : "";
    await fs.appendFile(f, prefix + JSON.stringify(rand) + "\n", {encoding: "utf8", flush: true});
    return {id, nou: true};
  } finally {
    await lasaLacat(lacat, al);
  }
}

// Semnalările și ideile, pentru bara laterală și ecranul Semnalări; o linie mai nouă cu același id (scrisă de Octopus) o înlocuiește.
async function citesteSemnalari(radacina) {
  const dir = path.dirname(cale(radacina, "lexic.json", CITIRE)), out = {};
  for (const [fel, nume] of Object.entries(JURNALE)) {
    const t = await fs.readFile(path.join(dir, nume), "utf8").catch(e => { if (e.code === "ENOENT") return ""; throw e; });
    const m = new Map();
    t.split("\n").forEach(l => { if (!l.trim()) return; try { const x = JSON.parse(l); if (x && x.id) m.set(x.id, Object.assign(m.get(x.id) || {}, x)); } catch (e) {} });
    out[fel] = [...m.values()];
  }
  return out;
}

// ----------------------------------------------------------------------- Tyto nou: pagina reală din Biblioteca/
// Imaginea unei pagini din PDF-ul sursei (surse.fisier, relativ la Biblioteca/, alături de folderul Cognito), făcută cu
// PDFKit din macOS (osascript, fără pachete în plus) și ținută într-un folder temporar. Doar citire: nu scrie în Cognito.
const PAGINA_JXA = `ObjC.import("PDFKit"); ObjC.import("AppKit");
function run(argv) {
  const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]));
  if (!doc || doc.isNil()) throw new Error("PDF-ul nu se poate deschide");
  const n = Number(doc.pageCount), k = Number(argv[1]);
  if (!(k >= 1 && k <= n)) throw new Error("pagina " + k + " nu există (PDF-ul are " + n + ")");
  const p = doc.pageAtIndex(k - 1), b = p.boundsForBox($.kPDFDisplayBoxMediaBox), W = Number(argv[3]);
  const img = p.thumbnailOfSizeForBox($.NSMakeSize(W, Math.round(W * b.size.height / b.size.width)), $.kPDFDisplayBoxMediaBox);
  const rep = $.NSBitmapImageRep.imageRepWithData(img.TIFFRepresentation);
  rep.representationUsingTypeProperties($.NSBitmapImageFileTypeJPEG, $({})).writeToFileAtomically(argv[2], true);
  return String(n);
}`;
const PAGINI_CACHE = path.join(os.tmpdir(), "tyto-nou-pagini");

async function paginaSursa(radacina, sursa, paginaPdf, latime) {
  const k = Number(paginaPdf), W = Math.max(400, Math.min(2400, Number(latime) || 1400));
  if (!Number.isInteger(k) || k < 1) throw new Error("Pagina PDF lipsește.");
  const s = await cuBaza(radacina, db => simplu(db.prepare("SELECT id, fisier FROM surse WHERE id = ?").get(String(sursa))));
  if (s === null) throw new Error("Sistem/cognito.db nu există.");
  if (!s || !s.fisier) throw new Error("Sursa " + sursa + " nu are fișier în Biblioteca/.");
  const r = cale(radacina, "lexic.json", CITIRE), bib = path.resolve(path.dirname(r), "..", "..", "Biblioteca");
  const f = path.resolve(bib, s.fisier);
  if (!f.startsWith(bib + path.sep) || !/\.pdf$/i.test(f)) throw new Error("Fișierul sursei nu e un PDF din Biblioteca/: " + s.fisier);
  const st = await fs.stat(f).catch(() => null);
  if (!st) throw new Error("Nu găsesc în Biblioteca/ fișierul " + s.fisier);
  if (process.platform !== "darwin") throw new Error("Pagina se poate afișa doar pe Mac (PDFKit).");
  const cheie = require("crypto").createHash("sha1").update([f, st.size, st.mtimeMs, k, W].join("|")).digest("hex").slice(0, 20);
  const out = path.join(PAGINI_CACHE, cheie + ".jpg");
  if (!(await fs.stat(out).catch(() => null))) {
    await fs.mkdir(PAGINI_CACHE, {recursive: true});
    const tmp = out + "." + process.pid + ".tmp.jpg";
    await new Promise((ok, nu) => require("child_process").execFile("osascript", ["-l", "JavaScript", "-e", PAGINA_JXA, f, String(k), tmp, String(W)],
      {timeout: 20000}, (e, _o, err) => e ? nu(new Error("Pagina " + k + " nu s-a putut desena: " + String(err || e.message).trim().split("\n").pop())) : ok()));
    await fs.rename(tmp, out);
  }
  return {sursa: s.id, pagina: k, img: "data:image/jpeg;base64," + (await fs.readFile(out)).toString("base64")};
}

module.exports = {citeste, actualizeazaLexic, citesteRegistru, salveazaIncercareGrila, salveazaRundaGrile, marcheazaCitite, anuleazaCitite,
  adaugaSemnalare, citesteSemnalari, paginaSursa, LACAT_VECHI_MS, LACAT_ASTEPTARE_MS, SCHEMA_BAZA};
