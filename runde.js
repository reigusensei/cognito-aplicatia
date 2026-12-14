// Logica comună a rundelor Tyto. Interfețele furnizează datele și aplică modificările prin fisiere.js.
(() => {
  "use strict";

  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.,;:!?„”"«»]/g, " ").replace(/\s+/g, " ").trim();
  const pad = n => String(n).padStart(2, "0");
  const localISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const noPar = x => String(x || "").replace(/\s*\([^)]*\)/g, "").trim();
  const isTN = e => e.tip === "termen" || e.tip === "notiune";
  const dn = e => e.nume_lexic || e.element;
  const hasFisa = e => e.tip !== "capcana" && e.lexic !== false && !!e.glosa;
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let p = Array.from({length: n + 1}, (_, j) => j);
    for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
    return p[n];
  }

  const MODURI = [["piese", "Piese"], ["definitii", "Definiții"], ["cifre", "Cifre"], ["nume", "Nume"], ["liste", "Liste"]];
  const MODNUME = Object.fromEntries(MODURI);
  const GRUP_DATE = {cifre: ["valoare", "formula"], nume: ["nume"], liste: ["lista", "ordine"]};
  const STEP = {
    piese: {1: "piesă → sens, alegere", 2: "sens → piesă, cu indicii", 3: "sens → piesă, scris"},
    definitii: {1: "cuvânt → glosă, alegere", 2: "definiție → cuvânt, cu indicii", 3: "definiție → cuvânt, scris"},
    date: {1: "alegere", 2: "scris, cu indicii", 3: "scris"},
  };
  const stepName = (mod, t) => (STEP[mod] || STEP.date)[t];
  // formulele și valorile numerice n-au treapta cu indicii: de la alegere direct la scris
  const FARA_INDICII = new Set(["valoare", "formula"]);

  function forms(e) {
    const out = new Set(), add = x => { const v = norm(x); if (v) out.add(v); };
    add(e.element); add(dn(e)); add(noPar(e.element)); add(e.element.replace(/[()]/g, " ")); add(dn(e).replace(/[()]/g, " "));
    const b = noPar(dn(e)); add(b); b.split("/").forEach(add);
    [...(e.element.match(/\(([^)]*)\)/g) || []), ...(dn(e).match(/\(([^)]*)\)/g) || [])].forEach(p => { const inner = p.slice(1, -1); if (e.tip !== "parte" || inner.includes("-")) inner.split(",").forEach(add); });
    if (e.tip === "parte") [...out].forEach(f => out.add(f.replace(/-/g, "").trim()));
    return out;
  }
  // sigla: fără spații, cel mult 8 litere, cel mult 3 mici, cel puțin o majusculă (sau cel mult 3 litere): SNC, 5-HIAA, mGluR, GABA-T, bp
  function pareSigla(x) { const lit = [...x].filter(c => /\p{L}/u.test(c)), mici = lit.filter(c => c !== c.toUpperCase()).length; return lit.length > 0 && !/\s/.test(x) && lit.length <= 8 && mici <= 3 && (lit.length - mici >= 1 || lit.length <= 3); }
  // abrevierea unui termen cu formă lungă (ca tyto.abreviere): numele, dacă e siglă; altfel sigla din paranteză sau din nume
  function abreviere(e) {
    const baza = noPar(e.element);
    if (pareSigla(baza)) return baza;
    for (const g of (e.element.match(/\(([^)]*)\)/g) || [])) for (const x of g.slice(1, -1).split(/[,;]/)) if (pareSigla(x.trim())) return x.trim();
    const w = baza.split(/\s+/);
    return w.find(x => pareSigla(x) && /\p{Lu}/u.test(x)) || w.find(pareSigla) || baza;
  }
  function abrForms(e) {
    const f = new Set([abreviere(e)]);
    (e.element.match(/\(([^)]*)\)/g) || []).forEach(p => p.slice(1, -1).split(/[,;]/).forEach(x => { x = x.trim(); if ((x.match(/[A-Z]/g) || []).length >= 2) f.add(x); }));
    return new Set([...f].map(x => x.toLowerCase().replace(/[\s.\-–]/g, "")));
  }

  // Starea din lexic și loturile Apis.
  function aplicaModificarea(lex, m) {
    for (const [k, fields] of Object.entries(m.elemente || {})) {
      lex.elemente[k] = Object.assign(m.etichete?.[k] ? {element: m.etichete[k]} : {}, lex.elemente[k], fields);
    }
    for (const [k, delta] of Object.entries(m.greseli_t3 || {})) {
      const item = lex.elemente[k] ||= {};
      item.greseli_t3 = (item.greseli_t3 || 0) + delta;
    }
    for (const [k, v] of Object.entries(m.loturi_inchise || {})) {
      if (m.inchidere_automata && lex.stari_loturi?.[k] === "pauza") continue;
      if (v) lex.loturi_inchise[k] = v; else delete lex.loturi_inchise[k];
      if (lex.stari_loturi) delete lex.stari_loturi[k];
    }
    if (m.stare_lot) {
      const {id, stare, initiale} = m.stare_lot;
      const stari = lex.stari_loturi || initiale;
      const active = Object.keys(stari).filter(k => stari[k] === "activ" && !lex.loturi_inchise[k]);
      if (!lex.loturi_inchise[id] && (stare === "pauza" || active.includes(id) || active.length < 2)) lex.stari_loturi = {...stari, [id]: stare};
    }
    if (m.locuri_loturi) Object.assign(lex.locuri_loturi, m.locuri_loturi);
    if (Object.hasOwn(m, "runda")) lex.runda = m.runda ? {...m.runda, raspunsuri: {}} : null;
    const pas = m.pas_runda;
    if (pas && lex.runda?.id === pas.id) {
      lex.runda.i = pas.i;
      if (pas.raspuns) lex.runda.raspunsuri[pas.i] = pas.raspuns;
    }
  }
  function lexiculDinFisier(cur) {
    return {
      elemente: cur.elemente || {}, istoric: [], loturi_inchise: cur.loturi_inchise || {},
      runda: cur.tyto_app?.runda || null, stari_loturi: cur.tyto_app?.stari_loturi || null,
      locuri_loturi: cur.tyto_app?.locuri_loturi || {},
    };
  }
  const exclus = (elemente, id) => !!elemente[id]?.exclus;
  const stapanit = (elemente, k) => !!elemente[k]?.stapanit || exclus(elemente, k);
  function lotStates(LEX, LOTORD, ELOT) {
    const st = {}; let open = 0;
    // Lipsa selecției păstrează deschiderea în ordinea registrului pentru lexicul vechi.
    const manual = LEX.stari_loturi;
    LOTORD.forEach(k => {
      if (!(ELOT.get(k) || []).length) st[k] = "gol";
      else if (LEX.loturi_inchise[k]) st[k] = "închis";
      else if (manual?.[k] === "pauza") st[k] = "în pauză";
      else if (open < 2 && (!manual || manual[k] === "activ")) { st[k] = "deschis"; open++; }
      else st[k] = "în așteptare";
    });
    return st;
  }
  function lotRequired(ELOT, k) {
    // cheile care trebuie stăpânite ca lotul să se închidă; null dacă lotul are elemente fără fișă (Apis tyto n-a terminat)
    const keys = new Set(); let incomplet = false;
    (ELOT.get(k) || []).forEach(({e}) => {
      if (e.tip === "capcana" || e.lexic === false) return;
      if (!e.glosa) { incomplet = true; return; }
      if (e.tip === "parte") keys.add(e.id);
      else {
        if (e.forma_lunga) keys.add("fl:" + e.id);
        if (e.definitie) keys.add(e.id); else incomplet = true;
      }
    });
    return incomplet ? null : keys;
  }
  const poateReluaTestul = (runda, st) => runda && (runda.test.scope.k !== "lot" || (runda.test.scope.loturi || [runda.test.scope.lot]).every(k => st[k] === "deschis"));
  function schimbareStareLot(LEX, LOTORD, ELOT, k, stare) {
    const st = lotStates(LEX, LOTORD, ELOT), active = LOTORD.filter(id => st[id] === "deschis");
    if (stare === "pauza" ? st[k] !== "deschis"
      : active.length >= 2 || !["în pauză", "în așteptare"].includes(st[k])) return null;
    return {
      stare_lot: {id: k, stare, initiale: Object.fromEntries(active.map(id => [id, "activ"]))},
    };
  }
  function loturiDeInchis(LEX, LOTORD, ELOT) {
    const st = lotStates(LEX, LOTORD, ELOT);
    return LOTORD.filter(k => {
      if (st[k] !== "deschis") return false;
      const req = lotRequired(ELOT, k);
      return req && req.size && [...req].every(x => stapanit(LEX.elemente, x) || exclus(LEX.elemente, x.replace(/^fl:/, "")));
    });
  }

  // Bibliografia aleasă filtrează elementele și datele de examen.
  const numeFisier = f => norm(String(f || "").split("/").pop().replace(/\.[a-z0-9]+$/i, ""));
  function intervaleProfil(RG, p) {
    return p.continut.map(c => {
      const s = RG.surse.get(c.sursa), sec = c.sectiune && RG.sect.get(c.sectiune);
      return {nume: numeFisier(s && s.fisier), de: sec ? sec.pagina_de : c.pagina_de, la: sec ? sec.pagina_la : c.pagina_la};
    });
  }
  function sursaInProfil(PROF_INT, txt) {
    if (!PROF_INT || !txt) return false;
    return String(txt).split(";").some(parte => {
      const nume = norm(parte.split(",")[0].replace(/\([^)]*\)/g, "")), m = parte.match(/\bp\.\s*(\d+)/), pag = m ? +m[1] : null;
      if (nume.length < 4) return false;
      return PROF_INT.some(r => r.nume && (r.nume === nume || r.nume.startsWith(nume + " ")) &&
        (pag == null ? r.de == null && r.la == null : (r.de == null || pag >= r.de) && (r.la == null || pag <= r.la)));
    });
  }
  function elementeDinProfil(RG, PROFIL, REG, BYID) {
    const intervale = intervaleProfil(RG, PROFIL), elemente = new Set();
    PROFIL.cerinte.forEach(cid => { const c = RG.cer.get(cid); if (c && c.element && BYID.has(c.element)) elemente.add(c.element); });
    REG.forEach(e => { if (e.sursa && sursaInProfil(intervale, e.sursa)) elemente.add(e.id); });
    return {intervale, elemente};
  }

  // Întinderea testului și itemii eligibili.
  const inMat = (e, m) => !m || e.materie === m || (e.aparitii || []).some(a => String(a.lot || "").replace(/#\d+$/, "") === m);
  const subKey = e => { const t = norm(e.subtip); return t === "prefix" ? "prefix" : t === "sufix" ? "sufix" : t === "radacina" ? "rădăcină" : "altele"; };
  function scopeEls(s, {REG, ELOT, inProf}) {
    if (s.k === "lot" && s.loturi) {
      const unice = new Map();
      for (const k of s.loturi) for (const {e} of ELOT.get(k) || []) if (inProf(e)) unice.set(e.id, e);
      return [...unice.values()];
    }
    if (s.k === "lot") return (ELOT.get(s.lot) || []).map(x => x.e).filter(inProf);
    return REG.filter(e => inProf(e) && inMat(e, s.m) && (
      s.k === "tot" ? true :
      s.k === "clasa" ? isTN(e) && e.clasa === s.c :
      s.k === "cat" ? isTN(e) && e.categorie === s.c && (!s.cl || e.clasa === s.cl) :
      s.k === "parti" ? e.tip === "parte" && (!s.sub || subKey(e) === s.sub) :
      s.k === "fara" ? isTN(e) && !e.clasa : false));
  }
  function scopeData(s, els, {LOTS, DATA, elemente, dataInProf}) {
    const ids = new Set(els.map(e => e.id)), cats = new Set(els.filter(e => e.categorie).map(e => e.categorie));
    const lotM = s.k === "lot" ? (LOTS[s.lot] || {}).materie : null;
    return DATA.filter(it => {
      if (exclus(elemente, it.key) || !dataInProf(it)) return false;
      if (s.m && !it.materii.has(s.m)) return false;
      if (lotM && !it.materii.has(lotM)) return false;
      if (s.k === "tot") return true;
      if (it.leg.startsWith("cat:")) { const c = it.leg.slice(4); return [...cats].some(x => norm(x) === norm(c)) && (!lotM || it.materii.has(lotM)); }
      return ids.has(it.leg);
    });
  }
  function itemsFor(mod, s, date) {
    const {elemente, PARTS_OF} = date;
    const els = scopeEls(s, date).filter(e => !exclus(elemente, e.id));
    // Lectura poate restrânge un singur mod la cheile rezultatelor filtrate.
    const chei = s.lectura?.mod === mod ? new Set(s.lectura.chei) : null;
    if (mod === "piese") {
      const out = [], seen = new Set(), add = it => { if (!seen.has(it.key)) { seen.add(it.key); out.push(it); } };
      els.forEach(e => {
        if (e.tip === "parte" && hasFisa(e)) add({key: e.id, kind: "parte", e});
        if (isTN(e) && e.forma_lunga && e.lexic !== false) add({key: "fl:" + e.id, kind: "fl", e, abbr: abreviere(e)});
      });
      els.filter(isTN).forEach(e => (PARTS_OF[e.id] || []).forEach(q => { if (hasFisa(q) && !exclus(elemente, q.id) && !stapanit(elemente, q.id)) add({key: q.id, kind: "parte", e: q, nevoie: true}); }));
      return {items: chei ? out.filter(it => chei.has(it.key)) : out, blocate: []};
    }
    if (mod === "definitii") {
      const items = [], blocate = [];
      els.forEach(e => {
        if (!isTN(e) || !hasFisa(e) || !e.definitie || (chei && !chei.has(e.id))) return;
        const lipsa = (PARTS_OF[e.id] || []).filter(q => hasFisa(q) && !stapanit(elemente, q.id)).map(q => q.element);
        if (e.forma_lunga && !stapanit(elemente, "fl:" + e.id)) lipsa.push("forma lungă " + abreviere(e));
        (lipsa.length ? blocate : items).push(lipsa.length ? {e, lipsa} : {key: e.id, kind: "def", e});
      });
      return {items, blocate};
    }
    const tipuri = GRUP_DATE[mod] || [];
    return {items: scopeData(s, els, date).filter(it => chei ? chei.has(it.key) : tipuri.includes(it.d.tip)), blocate: []};
  }
  function modeCounts(s, date) {
    const out = {};
    MODURI.forEach(([m]) => { const {items, blocate} = itemsFor(m, s, date); out[m] = {n: items.length, st: items.filter(it => stapanit(date.elemente, it.key)).length, bl: blocate.length}; });
    return out;
  }

  // Selecția rundei și pregătirea întrebărilor.
  function stepOf(elemente, k) { const s = elemente[k]; return !s || s.treapta == null ? 1 : (s.stapanit ? 3 : s.treapta); }
  function pick(items, elemente, SESSION, lastWrong) {
    const g = {lucru: [], noi: [], vechi: [], acum: []};
    items.forEach(it => { const s = elemente[it.key]; if (!s || s.treapta == null) g.noi.push(it); else if (s.stapanit) (s.stapanit >= SESSION ? g.acum : g.vechi).push(it); else g.lucru.push(it); });
    Object.values(g).forEach(shuffle);
    const gr = it => (elemente[it.key] || {}).greseli_t3 || 0;
    g.lucru.sort((a, b) => (lastWrong.includes(b.key) - lastWrong.includes(a.key)) || (gr(b) - gr(a)));
    const out = [], take = (arr, n) => { for (const x of arr) { if (n <= 0) break; if (!out.includes(x)) { out.push(x); n--; } } };
    take(g.lucru, 6); take(g.noi, 10 - out.length); take(g.lucru, 10 - out.length); take(g.vechi, 10 - out.length);
    let reluare = false;
    if (!out.length) { g.acum.sort((a, b) => gr(b) - gr(a)); take(g.acum, 10); reluare = !!out.length; }
    return {sel: shuffle(out), reluare};
  }
  // ---------- variantele greșite
  const sinDecl = (a, b) => (a.sinonime || []).includes(b.element) || (b.sinonime || []).includes(a.element);
  const sensuri = e => new Set(String(e.glosa || "").replace(/\((gr|lat)\.?\)|\(la [^)]*\)/g, "").split(/[,;]/).map(x => norm(x)).filter(Boolean));
  const GOL = new Set("de la a al ale in din pe cu si sau mai un o cel cea care are este".split(" "));
  const cuvSens = e => new Set([...sensuri(e)].flatMap(x => x.split(" ")).filter(w => w.length > 2 && !GOL.has(w)));
  function apropiat(a, b) {
    if (a.tip !== "parte" || b.tip !== "parte") return false;
    const A = sensuri(a), B = sensuri(b); for (const x of A) if (B.has(x)) return true;
    const CA = cuvSens(a), CB = cuvSens(b); for (const w of CA) if (CB.has(w) || [...CB].some(v => v.length > 4 && w.length > 4 && v.slice(0, 5) === w.slice(0, 5))) return true;
    return false;
  }
  const omonim = (a, b) => norm(noPar(a.element)) === norm(noPar(b.element));
  function distractors(it, n, {REG, CONF, elemente}) {
    const e = it.e, text = x => it.kind === "fl" ? x.forma_lunga : x.glosa;
    let pools, ok;
    if (it.kind === "parte") {
      const parts = REG.filter(x => x.tip === "parte" && hasFisa(x) && x.id !== e.id && !exclus(elemente, x.id));
      pools = [(CONF[e.id] || []).filter(x => x.tip === "parte"), parts.filter(x => subKey(x) === subKey(e)), parts];
      ok = (x, out) => !apropiat(x, e) && !out.some(o => apropiat(o, x));
    } else if (it.kind === "fl") {
      const ab = REG.filter(x => isTN(x) && x.forma_lunga && x.id !== e.id && !exclus(elemente, x.id));
      pools = [ab.filter(x => x.categorie && x.categorie === e.categorie), ab.filter(x => x.clasa && x.clasa === e.clasa), ab];
      ok = () => true;
    } else {
      const defs = REG.filter(x => isTN(x) && hasFisa(x) && x.id !== e.id && !exclus(elemente, x.id));
      pools = [(CONF[e.id] || []).filter(x => isTN(x) && hasFisa(x)), defs.filter(x => x.categorie && x.categorie === e.categorie), defs.filter(x => x.clasa && x.clasa === e.clasa), defs];
      ok = () => true;
    }
    const out = [], seen = new Set([norm(text(e))]);
    for (const p of pools) {
      for (const x of shuffle(p.slice())) {
        if (out.length >= n) break;
        const t = norm(text(x));
        if (!t || seen.has(t) || out.includes(x) || omonim(x, e) || sinDecl(x, e) || out.some(o => sinDecl(o, x)) || !ok(x, out)) continue;
        out.push(x); seen.add(t);
      }
      if (out.length >= n) break;
    }
    return out;
  }
  const hintOf = word => { let k = 0; return [...String(word)].map(ch => /\p{L}/u.test(ch) ? (k++ % 2 === 0 ? ch : "_") : ch).join(" "); };
  function hintDate(d) {
    const r = String(d.raspuns), lit = r.replace(/\s/g, "");
    if (lit.length <= 3) return `răspuns scurt: ${lit.length === 1 ? "un singur caracter" : lit.length + " caractere"}`;
    if (d.tip === "lista" || d.tip === "ordine") { const n = itemsOf(r).length; return `${n} elemente${d.tip === "ordine" ? ", în ordine" : ", în orice ordine"}`; }
    if (/[a-zăâîșț]/i.test(r) && !/\d/.test(r)) return hintOf(r);
    return [...r].map(ch => /[\d<>≤≥]/.test(ch) ? "_" : ch).join(" ");
  }
  function makeItem(it, mod, date) {
    const t = stepOf(date.elemente, it.key), x = Object.assign({}, it, {t, mod});
    if (it.kind === "data") {
      if (t === 1) {
        const bune = [it.d.raspuns, ...(it.d.accepta || [])].map(a => nd(a));
        const v = [...new Set((it.d.variante || []).map(String))].filter(s => s.trim() && !bune.includes(nd(s))).slice(0, 3);
        if (v.length >= 2) x.opts = shuffle([{txt: String(it.d.raspuns), right: true}, ...v.map(txt => ({txt}))]); else x.t = 2;
      }
      if (x.t === 2 && FARA_INDICII.has(it.d.tip)) x.t = 3;
      if (x.t === 2) x.hint = hintDate(it.d);
      return x;
    }
    if (t === 1) { const d = distractors(it, 3, date); if (d.length >= 2) x.opts = shuffle([{el: it.e, right: true}, ...d.map(el => ({el}))]); else x.t = 2; }
    if (x.t === 2) x.hint = hintOf(it.kind === "fl" ? it.abbr : noPar(it.kind === "def" ? dn(it.e) : it.e.element));
    return x;
  }
  function optText(x, o) { return o.txt != null ? o.txt : x.kind === "fl" ? o.el.forma_lunga : o.el.glosa; }

  // ---------- evaluarea
  const SUF = ["i", "e", "ii", "uri", "ul", "le", "lor", "a", "ele"];
  function wordEq(x, y) {
    if (x === y) return true;
    const [l, s2] = x.length >= y.length ? [x, y] : [y, x];
    if (s2.length >= 4 && l.startsWith(s2) && SUF.includes(l.slice(s2.length))) return true;
    const st = w => w.replace(/(ele|ile|uri|ul|ii|le|a|e|i)$/, "");
    return x.length >= 5 && y.length >= 5 && st(x) === st(y);
  }
  function flexEq(a, f) { const A = a.split(/\s+/).filter(Boolean), B = f.split(/\s+/).filter(Boolean); return A.length === B.length && B.some(w => w.length >= 4) && A.every((w, k) => wordEq(w, B[k])); }
  function gradeTerm(e, ans, REG, BYFORM) {
    const a = norm(ans), ah = a.replace(/-/g, "").trim(), F = forms(e);
    if (!a) return {ok: false};
    if (F.has(a) || F.has(ah)) return {ok: true};
    for (const s2 of (e.sinonime || [])) { const o = REG.find(x => x.element === s2); const fs = o ? forms(o) : new Set([norm(s2), norm(noPar(s2))]); if ([...fs].some(f => f === a || flexEq(a, f))) return {ok: true, sinonim: o || {element: s2}}; }
    for (const f of F) if (flexEq(a, f)) return {ok: true, typo: true};
    const other = BYFORM.get(a) || BYFORM.get(ah);
    if (other && other.id !== e.id && !F.has(norm(other.element))) return {ok: false, other};
    for (const f of F) { if (f.length >= 8 && lev(a, f) <= 1) return {ok: true, typo: true}; }
    if (e.tip === "parte") {
      const orig = (String(e.origine || "").match(/(?:gr|lat)\.\s*[^\s,;„”()+]+/g) || []).map(x => norm(x.replace(/^(gr|lat)\.\s*/, "")).replace(/-/g, ""));
      // cuvântul-sursă, exact cum îl scrie originea (gr. kardia, gr. neuron): se acceptă, cu forma părții afișată
      if (orig.includes(ah)) return {ok: true, sursa: true};
    }
    return {ok: false};
  }
  function gradeAbbr(e, ans, REG) {
    const a = String(ans || "").toLowerCase().replace(/[\s.\-–]/g, "");
    if (!a) return {ok: false};
    if (abrForms(e).has(a)) return {ok: true};
    const o = REG.find(x => x !== e && isTN(x) && x.forma_lunga && abrForms(x).has(a));
    return o ? {ok: false, other: o} : {ok: false};
  }
  // cifrele: 150.000 = 150000; virgula sau punctul zecimal rămâne un semn (1,5 ≠ 15); 3:1 rămâne raport (≠ 31)
  const nd = s => norm(String(s || "").replace(/[–—−]/g, "-").replace(/[×·]/g, "*").replace(/²³/g, "^23")
    .replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1").replace(/(\d)[.,](?=\d)/g, "$1§").replace(/(\d)\s*:\s*(\d)/g, "$1÷$2")).replace(/\s+/g, "").replace(/([)\d])x([(\d])/g, "$1*$2");
  const ndf = s => nd(s).replace(/[()]/g, "").replace(/autozomi/g, "");
  function itemsOf(s) {
    s = String(s || "");
    if (!/[,;]/.test(s) && /^[\s\dxy\-–—]+$/i.test(s.trim()) && /\s/.test(s.trim())) s = s.trim().split(/\s+/).join(", ");
    return s.split(/[,;]|\s+(?:si|și|sau)\s+/i).map(x => x.trim()).filter(Boolean).flatMap(x => {
      const m = x.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
      if (m && +m[2] > +m[1] && +m[2] - +m[1] < 30) return Array.from({length: +m[2] - +m[1] + 1}, (_, k) => String(+m[1] + k));
      return [x];
    });
  }
  const cifre = s => s.replace(/[^\d§÷]/g, "");
  // o literă greșită se iartă doar în cuvinte, niciodată într-o cifră (2–9 mg/zi ≠ 2–8 mg/zi)
  const egal = (a, b) => { const x = nd(a), y = nd(b); if (x === y) return true; const l = Math.max(x.length, y.length); return /[a-z]/.test(y) && l >= 8 && cifre(x) === cifre(y) && lev(x, y) <= 1; };
  function gradeDate(d, raw) {
    const bune = [d.raspuns, ...(d.accepta || [])].map(String);
    if (!norm(raw)) return {ok: false};
    if (d.tip === "lista" || d.tip === "ordine") {
      const A = itemsOf(raw);
      for (const b of bune) {
        const B = itemsOf(b);
        if (A.length !== B.length) continue;
        if (d.tip === "ordine" ? A.every((x, k) => egal(x, B[k])) : B.every(y => A.some(x => egal(x, y))) && A.every(x => B.some(y => egal(x, y)))) return {ok: true};
      }
      if (bune.some(b => egal(raw, b))) return {ok: true};
      // altă despărțire (cu „și”, fără virgule) sau alte terminații: fiecare cuvânt al răspunsului se caută întreg
      const W = norm(raw).split(/[^a-z0-9]+/).filter(w => w.length >= 4), same = (w, k) => wordEq(w, k) || (Math.min(w.length, k.length) >= 8 && lev(w, k) <= 1);
      for (const b of bune) {
        const B = itemsOf(b).map(x => norm(x).split(/[^a-z0-9]+/).filter(w => w.length >= 4));
        if (!B.length || B.some(k => !k.length)) continue;
        const poz = B.map(k => k.every(w => W.some(x => same(x, w))) ? W.findIndex(x => same(x, k[0])) : -1);
        const total = B.reduce((n, k) => n + k.length, 0);
        if (poz.every(x => x >= 0) && W.length <= total + 2 && (d.tip !== "ordine" || poz.every((x, k) => !k || x > poz[k - 1]))) return {ok: true, typo: true};
      }
      return {ok: false};
    }
    if (d.tip === "formula") return {ok: bune.some(b => ndf(b) === ndf(raw))};
    const fara = x => nd(x).replace(/[()]/g, "");
    const sp = String(raw).replace(/(\d)\s+(\d)/g, "$1-$2");
    for (const b of bune) {
      if (nd(b) === nd(raw) || fara(b) === fara(raw)) return {ok: true};
      if (d.tip === "valoare" && /[–—-]/.test(b) && nd(b) === nd(sp)) return {ok: true, typo: true};
      if (egal(raw, b) || (/[a-z]/i.test(b) && flexEq(norm(raw), norm(b)))) return {ok: true, typo: true};
    }
    return {ok: false};
  }
  function schimbareTreapta(key, label, t, ok, fara2, incercare, pas_runda) {
    const now = incercare.data;
    const treapta = ok ? (t === 3 || (fara2 && t === 1) ? 3 : t + 1) : (fara2 && t === 3 ? 1 : Math.max(1, t - 1));
    return {
      incercare, pas_runda,
      elemente: {[key]: {treapta, stapanit: ok && t === 3 ? now : null, ultima: now}},
      etichete: {[key]: label},
      ...(!ok && t === 3 ? {greseli_t3: {[key]: 1}} : {}),
    };
  }
  const itemLabel = x => x.kind === "data" ? x.d.intrebare : x.kind === "fl" ? x.abbr : x.kind === "def" ? dn(x.e) : x.e.element;

  function correctText(x) {
    if (x.kind === "data") return String(x.d.raspuns);
    if (x.t === 1) return x.kind === "fl" ? x.e.forma_lunga : x.e.glosa;
    return x.kind === "fl" ? x.abbr : x.kind === "def" ? dn(x.e) : x.e.element;
  }

  // Starea rundei de Lexic și modificările transmise la salvare.
  function creeazaRundaLexic(T, date, SESSION, lastWrong) {
    const {items, blocate} = itemsFor(T.mod, T.scope, date);
    const {sel, reluare} = pick(items, date.elemente, SESSION, lastWrong);
    const R = {id: crypto.randomUUID(), items: sel.map(it => makeItem(it, T.mod, date)), i: 0, ok: 0, t3: 0, t3ok: 0, t3bad: [], wrong: [], tipo: [], answered: false, reluare};
    return {runda: R, blocate};
  }
  const aceeasiRundaLexic = (runda, scope, mod) => runda?.test.mod === mod && JSON.stringify(runda.test.scope) === JSON.stringify(scope);
  function salveazaRundaLexic(R, T, roundNo) {
    return {
      id: R.id, test: {...T}, numar: roundNo, i: 0, raspunsuri: {},
      itemi: JSON.parse(JSON.stringify(R.items)), reluare: R.reluare,
    };
  }
  function noteazaRaspuns(R, x, res, raw) {
    x.res = res; x.raw = raw;
    if (res.ok) R.ok++; else R.wrong.push(x);
    if (res.ok && res.typo) R.tipo.push({element: itemLabel(x), treapta: x.t, raspuns: raw});
    if (x.t === 3) { R.t3++; if (res.ok) R.t3ok++; else R.t3bad.push(itemLabel(x)); }
  }
  function reconstruiesteRundaLexic(runda) {
    const R = {id: runda.id, items: JSON.parse(JSON.stringify(runda.itemi)), i: runda.i, ok: 0, t3: 0,
      t3ok: 0, t3bad: [], wrong: [], tipo: [], answered: false, reluare: runda.reluare};
    for (const [i, raspuns] of Object.entries(runda.raspunsuri)) {
      const x = R.items[i], res = {...raspuns.res};
      if (raspuns.alegere != null) res.chosen = x.opts[raspuns.alegere];
      noteazaRaspuns(R, x, res, raspuns.raw);
    }
    R.answered = !!R.items[R.i].res;
    return R;
  }
  function raspundeLexic(R, T, raw, chosen, REG, BYFORM, masoaraPrimulRaspuns) {
    const x = R.items[R.i];
    let res;
    if (raw === null) res = {ok: false, nustiu: true};
    else if (x.opts) res = {ok: !!chosen.right, chosen};
    else if (x.kind === "data") res = gradeDate(x.d, raw);
    else if (x.kind === "fl") res = gradeAbbr(x.e, raw, REG);
    else res = gradeTerm(x.e, raw, REG, BYFORM);
    if (raw !== null && !x.opts && !res.ok && !norm(raw)) return null;
    R.answered = true; noteazaRaspuns(R, x, res, raw);
    const incercare = {
      id: R.id + ":" + R.i, runda: R.id, pozitie: R.i + 1,
      item: x.key, mod: T.mod, treapta: x.t,
      raspuns: chosen ? {tip: "alegere", text: optText(x, chosen), index: x.opts.indexOf(chosen) + 1}
        : {tip: raw === null ? "nu_stiu" : "scris", text: raw},
      verdict: res.ok ? (res.typo ? "corect_cu_greseala_de_tastare" : "corect") : "gresit",
      indiciu: x.t === 2 && !!x.hint, data: localISO(),
    };
    const masurare = masoaraPrimulRaspuns();
    if (masurare) incercare.masurare = masurare;
    const {chosen: _, ...rezultat} = res;
    const raspuns = {res: rezultat, raw, alegere: chosen ? x.opts.indexOf(chosen) : null};
    return schimbareTreapta(x.key, itemLabel(x), x.t, res.ok, x.kind === "data" && FARA_INDICII.has(x.d.tip), incercare,
      {id: R.id, i: R.i, raspuns});
  }
  function avanseazaRundaLexic(R) {
    R.i++; R.answered = false;
    return R.i < R.items.length;
  }
  function istoricRundaLexic(R, T, m, intindere) {
    const lex = T.mod === "piese" || T.mod === "definitii";
    return Object.assign({moment: localISO(), cheie: "aplicatie-" + R.id}, lex ? {mod_lexic: T.mod} : {mod: T.mod},
      {materie: m || "", intindere, random: T.scope.k === "tot" && !T.scope.m, sursa: "aplicatie", reluare: R.reluare,
        t3_total: R.t3, t3_corecte: R.t3ok, t3_gresiti: R.t3bad,
        greseli: R.wrong.map(x => ({element: itemLabel(x), treapta: x.t, tip: x.opts ? "alegere" : x.t === 2 ? "completare" : "scriere",
          raspuns: x.res.chosen ? optText(x, x.res.chosen) : (x.raw || "(nu știu)")})),
        acceptate_cu_greseala_de_tastare: R.tipo});
  }
  function progresLexic(mod, scope, date) {
    const {items, blocate} = itemsFor(mod, scope, date);
    let st = 0, t = {1: 0, 2: 0, 3: 0}, nou = 0;
    items.forEach(it => { const s = date.elemente[it.key]; if (!s || s.treapta == null) nou++; else if (s.stapanit) st++; else t[s.treapta] = (t[s.treapta] || 0) + 1; });
    return {n: items.length, blocate, st, t, nou};
  }

  // Registrul și selecția grilelor.
  const RANGURI = ["D", "C", "B", "A", "S"], LIT = ["A", "B", "C", "D", "E"];
  const zi = d => String(d || "").slice(0, 10);
  function indexeazaRegistrul(r) {
    const x = {
      surse: new Map(r.surse.map(s => [s.id, s])), sect: new Map(r.sectiuni.map(s => [s.id, Object.assign(s, {copii: []})])),
      cer: new Map(r.cerinte.map(c => [c.id, c])), itemi: r.itemi, stari: new Map(r.stari.map(s => [s.item, s])),
      ultime: new Map(r.ultime.map(u => [u.item, u])), runda: r.rundaGrile || null, citite: new Map(r.citiri.map(c => [c.cerinta, c.data])), ranguriTot: new Map(), ranguriProfil: new Map(), ranguri: new Map(),
      profiluri: r.profiluri.map(p => Object.assign(p, {cerinte: new Set(p.cerinte), itemi: new Set(p.itemi)})),
    };
    x.sect.forEach(s => { const p = s.parinte && x.sect.get(s.parinte); if (p) p.copii.push(s); });
    const pune = (m, g) => { if (!m.has(g.cerinta)) m.set(g.cerinta, {}); m.get(g.cerinta)[g.rang] = g; };
    r.ranguri.forEach(g => pune(x.ranguriTot, g));
    r.ranguriProfil.forEach(g => { if (!x.ranguriProfil.has(g.profil)) x.ranguriProfil.set(g.profil, new Map()); pune(x.ranguriProfil.get(g.profil), g); });
    return x;
  }

  const grilaValida = it => it.tip === "grila" && it.variante.map(v => v.litera).join("") === "ABCDE" && (n => n >= 1 && n <= 4)(it.variante.filter(v => v.corecta).length);
  const inScor = it => it.stare === "verificat";
  function sectInclude(RG, stramos, sid) { for (let s = RG.sect.get(sid), k = 0; s && k < 50; s = s.parinte && RG.sect.get(s.parinte), k++) if (s.id === stramos) return true; return false; }
  // Interfața furnizează profilul de pe Start sau profilul salvat în rundă.
  function grileDin(RG, sc, prof) {
    if (!RG) return [];
    return RG.itemi.filter(it => grilaValida(it) && (!prof || prof.itemi.has(it.id)) &&
      (sc.k !== "sectiune" || it.cerinte.some(c => { const x = RG.cer.get(c); return !!x && sectInclude(RG, sc.id, x.sectiune); })) &&
      (sc.k !== "gresite" || (u => !!u && u.verdict !== "corect")(RG.ultime.get(it.id))));
  }
  // o revenire: o grilă din scor, verificată o dată într-o zi anterioară și neconfirmată încă (Tyto §6); fără liste de scadențe
  function deRevenit(RG, it) { const s = RG.stari.get(it.id); return inScor(it) && !!s && !!s.verificat_o_data && !s.confirmat_la_revenire && zi(s.verificat_o_data) < zi(localISO()); }
  // capitolul grilei (secțiunea fără părinte a primei cerințe) și secțiunea ei; grilele fără secțiune stau împreună
  function locGrila(RG, it) {
    const c = (it.cerinte || []).map(id => RG.cer.get(id)).find(x => x && x.sectiune);
    if (!c) return {cap: "", sect: ""};
    let s = RG.sect.get(c.sectiune), cap = c.sectiune;
    for (let k = 0; s && k < 50; k++) { cap = s.id; s = s.parinte && RG.sect.get(s.parinte); }
    return {cap, sect: c.sectiune};
  }
  // Selecția (sarcinile 390 și 398, fără calendar și fără date de repetiție): întâi toate grilele niciodată văzute din
  // întindere (oricare capitol), apoi cele cu ultima încercare cea mai veche; cele greșite recent ajung, prin dată, la urmă. O grilă răspunsă azi nu revine în aceeași zi,
  // decât la „Doar greșelile”. Amestecarea (Principii: intercalarea): cele 10 vin din capitole diferite (dintr-un singur
  // capitol, din secțiuni diferite): fiecare grup dă întâi cel mult partea lui egală, apoi se completează după prioritate,
  // iar ordinea din rundă alternează grupurile.
  function alegeGrile(RG, lista, reveniri, doarGreseli, N = 10) {
    const azi = zi(localISO()), u = it => RG.ultime.get(it.id);
    let cand = lista.filter(it => doarGreseli || !u(it) || zi(u(it).data) < azi);
    if (reveniri) cand = cand.filter(it => deRevenit(RG, it));
    const cheie = new Map(shuffle(cand.slice()).map((it, k) => [it, {nou: u(it) ? 1 : 0, data: u(it) ? String(u(it).data || "") : "", k}]));
    cand.sort((a, b) => { const x = cheie.get(a), y = cheie.get(b); return x.nou - y.nou || (x.data < y.data ? -1 : x.data > y.data ? 1 : 0) || x.k - y.k; });
    const loc = new Map(cand.map(it => [it, locGrila(RG, it)]));
    const unCapitol = new Set(cand.map(it => loc.get(it).cap)).size <= 1;
    const grup = it => unCapitol ? loc.get(it).sect : loc.get(it).cap;
    // ordinea selecției are prioritate peste amestecare (sarcina 398): treptele (nevăzute, apoi cele văzute, după dată) se
    // iau pe rând; amestecarea împarte doar locurile unei trepte, iar treapta următoare intră numai dacă cea de dinainte nu ajunge
    const out = [], luate = new Map();
    for (const treapta of [cand.filter(it => !cheie.get(it).nou), cand.filter(it => cheie.get(it).nou)]) {
      if (out.length >= N) break;
      const nGrupuri = new Set(treapta.map(grup)).size, cota = Math.ceil(N / Math.max(1, nGrupuri));
      for (const it of treapta) { if (out.length >= N) break; const gk = grup(it), n = luate.get(gk) || 0; if (n < cota) { out.push(it); luate.set(gk, n + 1); } }
      for (const it of treapta) { if (out.length >= N) break; if (!out.includes(it)) { out.push(it); luate.set(grup(it), (luate.get(grup(it)) || 0) + 1); } }
    }
    // ordinea: la fiecare pas, grupul cu cele mai multe grile rămase (la egalitate, la întâmplare), altul decât cel de dinainte;
    // așa nu vin două la rând din același grup, cât se poate
    const cozi = new Map();
    shuffle(out.slice()).forEach(it => { const gk = grup(it); if (!cozi.has(gk)) cozi.set(gk, []); cozi.get(gk).push(it); });
    const rez = [];
    let ultim = null;
    while (rez.length < out.length) {
      const pline = shuffle([...cozi.keys()].filter(gk => cozi.get(gk).length)), alte = pline.filter(gk => gk !== ultim);
      const gk = (alte.length ? alte : pline).reduce((a, b) => cozi.get(b).length > cozi.get(a).length ? b : a);
      rez.push(cozi.get(gk).shift()); ultim = gk;
    }
    return rez;
  }
  // profilul unei runde ({id, nume}, salvat în ea): o rundă începută pe o bibliografie rămâne pe ea, oricare ar fi profilul
  // ales între timp pe Start; un profil șters din registru nu mai dă grile
  const profilRunda = (RG, p) => p ? (RG.profiluri.find(x => x.id === p.id) || {id: p.id, nume: p.nume, itemi: new Set(), cerinte: new Set()}) : null;

  // Starea rundei de Grile și forma din registru.
  // Runda în curs se salvează în cognito.db (tabelul runde) la fiecare pas, ca runda de Lexic în lexic.json:
  // itemii (cu revizia), ordinea variantelor, poziția și răspunsurile date. „Continuă” și „Începe grilele” (aceeași
  // întindere) o reiau exact: aceeași grilă, aceeași ordine, cu ecranul de verdict dacă se răspunsese.
  function salveazaRundaGrile(G) {
    return {id: G.rid, sc: G.sc, reveniri: G.reveniri, nr: G.nr, profil: G.profil || null, i: G.i,
      itemi: G.items.map(g => ({item: g.it.id, revizie: g.it.revizie, ordine: g.ordine})),
      raspunsuri: Object.fromEntries(G.items.map((g, k) => [k, g]).filter(([, g]) => g.bifate)
        .map(([k, g]) => [k, {bifate: g.bifate, verdict: g.ok ? "corect" : "gresit", in_scor: !!g.inScor}]))};
  }
  const aceeasiRunda = (r, sc, reveniri, PROFIL) => !!r && JSON.stringify(r.sc) === JSON.stringify(sc) && !!r.reveniri === !!reveniri && (r.profil ? r.profil.id : null) === (PROFIL ? PROFIL.id : null);

  function incepeRundaGrile(sc, reveniri, PROFIL) {
    return {sc, reveniri: !!reveniri, nr: 0, profil: PROFIL ? {id: PROFIL.id, nume: PROFIL.nume} : null};
  }
  function pregatesteGrila(G) {
    G.sel = new Set(); G.answered = false; G.t0 = performance.now();
  }
  function reiaVerdictGrila(G) {
    const g = G.items[G.i];
    if (!g.bifate) return false;
    G.sel = new Set(g.bifate); G.answered = true;
    return true;
  }
  function bifeazaVarianta(G, l) {
    if (!G || G.answered) return false;
    if (G.sel.has(l)) G.sel.delete(l); else G.sel.add(l);
    return true;
  }
  function avanseazaRundaGrile(G) {
    G.i++;
    return G.i < G.items.length;
  }
  function genereazaRundaGrile(RG, G, lista) {
    const sel = alegeGrile(RG, lista, G.reveniri, !!G.sc && G.sc.k === "gresite");
    G.nr++;
    Object.assign(G, {rid: crypto.randomUUID(), items: sel.map(it => ({it, ordine: shuffle(LIT.slice())})), i: 0, ok: 0, scor: {n: 0, ok: 0}, gresite: [], answered: false});
  }
  function reconstruiesteRundaGrile(RG, runda) {
    // grilele care nu mai sunt în registru sau au altă revizie de atunci ies din rundă
    const byId = new Map(RG.itemi.map(it => [it.id, it])), items = [];
    let i = null;
    runda.itemi.forEach((x, k) => {
      const it = byId.get(x.item);
      if (!it || it.revizie !== x.revizie || !grilaValida(it)) return;
      if (k >= runda.i && i == null) i = items.length;
      const r = (runda.raspunsuri && runda.raspunsuri[k]) || {};
      const g = {it, ordine: x.ordine, bifate: r.bifate || undefined};
      if (g.bifate) {
        // ce s-a consemnat la răspuns (verdictul și scorul încercării), nu starea de acum a grilei
        g.ok = r.verdict ? r.verdict === "corect" : g.bifate.join() === it.variante.filter(v => v.corecta).map(v => v.litera).sort().join();
        g.inScor = typeof r.in_scor === "boolean" ? r.in_scor : inScor(it);
      }
      items.push(g);
    });

    if (!items.length) return null;
    const G = {sc: runda.sc, reveniri: !!runda.reveniri, nr: runda.nr || 1, profil: runda.profil || null, rid: runda.id, items, i: i == null ? items.length - 1 : i, answered: false};
    recalcScor(G);
    return G;
  }

  function recalcScor(G) {
    G.ok = 0; G.scor = {n: 0, ok: 0}; G.gresite = [];
    G.items.forEach(g => {
      if (!g.bifate) return;
      if (g.ok) G.ok++; else G.gresite.push(g);
      if (g.inScor) { G.scor.n++; if (g.ok) G.scor.ok++; }
    });
  }
  function raspundeGrila(G, viaContinuare) {
    if (!G || G.answered || !G.items[G.i]) return null;
    const g = G.items[G.i], it = g.it, corecte = it.variante.filter(v => v.corecta).map(v => v.litera).sort();
    g.bifate = [...G.sel].sort(); g.ok = g.bifate.join() === corecte.join(); g.inScor = inScor(it);
    G.answered = true;
    recalcScor(G);
    return {id: G.rid + ":" + it.id, item: it.id, revizie: it.revizie, raspuns: {bifate: g.bifate, afisare: g.ordine}, data: localISO(),
      timp_ms: Math.round(performance.now() - G.t0), traseu: viaContinuare ? "continua" : "obisnuit"};
  }
  function confirmaVerdictGrila(G, x, r) {
    const g = x.inc && r && x.runda && G && G.rid === x.runda.id && G.items && G.items.find(y => y.it.id === x.inc.item);
    if (g && (g.ok !== (r.verdict === "corect") || !!g.inScor !== !!r.in_scor)) {
      g.ok = r.verdict === "corect";
      g.inScor = !!r.in_scor;
      recalcScor(G);
    }
  }

  globalThis.tytoRunde = Object.freeze({
    norm, pad, localISO, noPar, isTN, dn, hasFisa, MODURI, MODNUME, stepName, forms, abreviere,
    aplicaModificarea, lexiculDinFisier, exclus, stapanit, lotStates, lotRequired, poateReluaTestul, schimbareStareLot, loturiDeInchis,
    elementeDinProfil, sursaInProfil, itemsFor, modeCounts, itemLabel, optText, correctText, creeazaRundaLexic, salveazaRundaLexic,
    aceeasiRundaLexic, reconstruiesteRundaLexic, raspundeLexic, avanseazaRundaLexic, istoricRundaLexic, progresLexic,
    RANGURI, LIT, zi, indexeazaRegistrul, inScor, sectInclude, grileDin, deRevenit, profilRunda, alegeGrile, locGrila,
    salveazaRundaGrile, aceeasiRunda, incepeRundaGrile, genereazaRundaGrile, reconstruiesteRundaGrile,
    pregatesteGrila, reiaVerdictGrila, bifeazaVarianta, avanseazaRundaGrile, raspundeGrila, confirmaVerdictGrila,
  });
})();
