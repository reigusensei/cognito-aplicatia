// Cognito, prototip (sarcinile 263 și 264). Datele (DATE) le pune genereaza.py dintr-o copie a bazei; pagina nu scrie nimic în ele.
// Ce alege Andrei aici (examenul, modul focus) stă doar în localStorage, cu prefixul „cognito.”.
"use strict";
const D = DATE;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const norm = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const RANGURI = ["D", "C", "B", "A", "S", "SS"];
const LITERE = "ABCDE";
const LUNI = ["ian.", "feb.", "mar.", "apr.", "mai", "iun.", "iul.", "aug.", "sept.", "oct.", "nov.", "dec."];
const AZI = D.azi;
const ziua = iso => { const [, l, z] = iso.slice(0, 10).split("-"); return `${+z} ${LUNI[+l - 1]}`; };
const plusZile = (iso, n) => { const d = new Date(iso.slice(0, 10) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const MEMORIE = {};   // când browserul nu dă localStorage (unele pagini deschise ca fișier), alegerea ține până la închidere
const stocare = {
  get(k, d) { try { const v = localStorage.getItem("cognito." + k); if (v != null) return JSON.parse(v); } catch (e) { /* fără stocare */ } return k in MEMORIE ? MEMORIE[k] : d; },
  set(k, v) { MEMORIE[k] = v; try { localStorage.setItem("cognito." + k, JSON.stringify(v)); } catch (e) { /* rămâne în MEMORIE */ } },
};
const decor = (nume, cls = "") => `<img class="decor ${cls}" src="../decor/${esc(nume)}" alt="" onerror="this.classList.add('lipsa')">`;
// obiectele de la baza panoului din dreapta (sfera și clepsidra stau la baza meniului, pana și în colțul de sus)
const obiecte = (...n) => `<div class="loc-obiect" aria-hidden="true">${n.map(x => decor(`obiect-${x}.png`, `obiect o-${x}`)).join("")}</div>`;
const sectiune = (t, extra = "") => `<h2 class="sectiune"${extra}>${t}</h2>`;

// ---------- indexurile ----------
const GRILA = new Map(D.grile.map(g => [g.id, g]));
const CAP = new Map(D.capitole.map(c => [c.id, c]));
const SURSA = new Map(D.surse.map(s => [s.id, s]));
const CER = new Map(D.cerinte.map(c => [c.id, c]));
const EL = new Map(D.dictionar.map(e => [e.id, e]));
const MAT = new Map(D.materii.map(m => [m.id, m]));
const matGrila = g => (SURSA.get(g.sursa) || {}).materie;
const capTitlu = id => { const c = CAP.get(id); return c ? `Cap. ${c.nr}. ${c.titlu}` : "fără capitol"; };
const ITEMI_CER = new Map();
for (const g of D.grile) for (const c of g.cer) { if (!ITEMI_CER.has(c)) ITEMI_CER.set(c, []); ITEMI_CER.get(c).push(g.id); }

// încercările la grile: în scor (grila era sigură când ai răspuns) și ultima pe fiecare grilă
const IN_SCOR = D.incercari.filter(x => x.scor);
const ULTIMA = new Map();   // ultima încercare (oricare) pe revizia curentă
for (const x of D.incercari) { const g = GRILA.get(x.item); if (g && x.rev === g.rev) ULTIMA.set(x.item, x); }
const ULTIMA_SCOR = new Map();   // ultima încercare în scor pe revizia curentă (ca „testata” din cerinte_ranguri)
for (const x of IN_SCOR) { const g = GRILA.get(x.item); if (g && x.rev === g.rev) ULTIMA_SCOR.set(x.item, x); }
// corect / parțial / greșit. Parțial = grila e greșită (tot sau nimic), dar 4 din 5 variante sunt judecate bine.
function fel(x) {
  if (x.v === "corect") return "corect";
  const g = GRILA.get(x.item);
  if (!g || g.rev !== x.rev) return "gresit";
  const bif = new Set(x.bif);
  return g.var.filter(v => v.ok === bif.has(v.l)).length >= 4 ? "partial" : "gresit";
}

// ---------- zilele de studiu (grile + Lexic) ----------
const ZILE = new Map();
const adaugaZi = (z, cat) => { const o = ZILE.get(z) || {grile: 0, lexic: 0}; o[cat] += 1; ZILE.set(z, o); };
for (const x of D.incercari) adaugaZi(x.data.slice(0, 10), "grile");
for (const x of D.lexic.incercari) adaugaZi(x.d, "lexic");
for (const z of D.lexic.zile_istoric) if (!ZILE.has(z)) ZILE.set(z, {grile: 0, lexic: 0});
function serii() {
  const zile = [...ZILE.keys()].sort();
  let lunga = 0, cur = 0, prev = null;
  for (const z of zile) { cur = prev && plusZile(prev, 1) === z ? cur + 1 : 1; lunga = Math.max(lunga, cur); prev = z; }
  let actuala = 0, z = ZILE.has(AZI) ? AZI : plusZile(AZI, -1);
  while (ZILE.has(z)) { actuala++; z = plusZile(z, -1); }
  const ultimele30 = zile.filter(x => x > plusZile(AZI, -30)).length;
  return {total: zile.length, lunga, actuala, ultimele30};
}

// ---------- examenul ales, bibliografia lui, predicția și planul ----------
function bibliografie(materie) {
  const cer = new Set();
  for (const p of D.profiluri) for (const c of p.cer) { const k = CER.get(c); if (k && (SURSA.get((CAP.get(k.cap) || {}).sursa) || {}).materie === materie) cer.add(c); }
  return cer;
}
function wilson(k, n, z = 1.96) {
  const p = k / n, den = 1 + z * z / n, mij = (p + z * z / (2 * n)) / den;
  const jum = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den;
  return [Math.max(0, mij - jum), Math.min(1, mij + jum)];
}
function predictie(materie) {
  const bib = bibliografie(materie);
  let n = 0, k = 0;
  for (const c of bib) {
    const ult = (ITEMI_CER.get(c) || []).map(i => ULTIMA_SCOR.get(i)).filter(Boolean).sort((a, b) => a.data < b.data ? -1 : 1).pop();
    if (ult) { n++; if (ult.v === "corect") k++; }
  }
  return {total: bib.size, n, k, interval: n ? wilson(k, n) : null};
}
function planZilei(materie) {
  const bib = materie ? bibliografie(materie) : null;
  const inScope = g => !bib || g.cer.some(c => bib.has(c));
  const grile = D.grile.filter(inScope);
  const reveniri = grile.filter(g => { const u = ULTIMA.get(g.id); return u && (u.v !== "corect" || (!g.crv && u.data.slice(0, 10) < AZI)); });
  const peCap = new Map();
  for (const g of grile) { const o = peCap.get(g.cap) || {cap: g.cap, n: 0, ok: 0, incercate: 0, total: 0}; o.total++; const u = ULTIMA.get(g.id); if (u) o.incercate++; const s = ULTIMA_SCOR.get(g.id); if (s) { o.n++; if (s.v === "corect") o.ok++; } peCap.set(g.cap, o); }
  const caps = [...peCap.values()].sort((a, b) => (CAP.get(a.cap)?.k || 0) - (CAP.get(b.cap)?.k || 0));
  const slab = caps.filter(c => c.n >= 3).sort((a, b) => a.ok / a.n - b.ok / b.n)[0] || null;
  const neinceput = caps.find(c => c.incercate === 0) || null;
  return {reveniri, slab, neinceput, grile: grile.length};
}

// ---------- starea paginii ----------
const ST = {
  ecran: "acasa",
  g: {materie: "Genetica", carte: "", cap: "", rang: "", mod: "antrenament"},
  st: {fila: "general", perioada: "tot", materie: "", carte: "", cap: "", rang: ""},
  d: {q: "", materie: "", tip: "", id: null},
};
let S = null;            // sesiunea de grile
let ceas = null;         // cronometrul (doar în modul examen)
let casetaPentru = null; // indicele întrebării din casetă

// ---------- navigarea ----------
function mergi(ecran) {
  ST.ecran = ecran;
  try { if (location.hash !== "#" + ecran) history.replaceState(null, "", "#" + ecran); } catch (e) { /* unele browsere nu schimbă adresa unui fișier local */ }
  deseneaza();
  $("#continut").scrollTop = 0;
}
function deseneaza() {
  const e = ST.ecran;
  $$("[data-ecran]").forEach(b => b.classList.toggle("activ", b.dataset.ecran === e));
  const ec = {acasa: ecranAcasa, grile: ecranGrile, statistici: ecranStatistici, dictionar: ecranDictionar, biblioteca: ecranBiblioteca}[e] || ecranAcasa;
  ec();
}
const antet = (cls, titlu, sub) => `<div class="antet"><div class="titlu"><h1>${titlu}</h1><p>${sub}</p></div><div class="antet-desen ${cls}" aria-hidden="true"></div></div>`;

// ---------- piese comune ----------
function inel(val, eticheta, D = 132, sub = "") {
  // cadranul de alamă: gradații, pista și arcul umplut până la val (0–1), cu procentul în mijloc
  const v = Math.max(0, Math.min(1, val)), c = D / 2, mic = D < 90, R = mic ? D / 2 - 6 : D / 2 - 16, C = 2 * Math.PI * R;
  if (mic) return `<svg class="inel" width="${D}" height="${D}" viewBox="0 0 ${D} ${D}" role="img" aria-label="${esc(eticheta)}: ${Math.round(v * 100)}%">
    <circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#D8C29B" stroke-width="8"/>${v > 0.004 ? `<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#A3472B" stroke-width="8" stroke-dasharray="${(v * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 ${c} ${c})"/>` : ""}
    <circle cx="${c}" cy="${c}" r="${R - 7}" fill="none" stroke="#9C7A43" stroke-width="1"/></svg>`;
  let g = "";
  for (let k = 0; k < 60; k++) { const a = k * 6 * Math.PI / 180, r1 = R + 8, r2 = R + (k % 5 ? 11 : 14);
    g += `<line x1="${(c + r1 * Math.sin(a)).toFixed(1)}" y1="${(c - r1 * Math.cos(a)).toFixed(1)}" x2="${(c + r2 * Math.sin(a)).toFixed(1)}" y2="${(c - r2 * Math.cos(a)).toFixed(1)}" stroke="#7A5A30" stroke-width="${k % 5 ? .8 : 1.5}"/>`; }
  return `<svg class="inel" width="${D}" height="${D}" viewBox="0 0 ${D} ${D}" role="img" aria-label="${esc(eticheta)}: ${Math.round(v * 100)}%">
    <circle cx="${c}" cy="${c}" r="${R + 15}" fill="none" stroke="#9C7A43" stroke-width="1"/>${g}
    <circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#D8C29B" stroke-width="10"/>
    ${v > 0.004 ? `<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#A3472B" stroke-width="10" stroke-dasharray="${(v * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 ${c} ${c})"/>` : ""}
    <circle cx="${c}" cy="${c}" r="${R - 9}" fill="none" stroke="#B89766" stroke-width=".8"/>
    <text x="${c}" y="${c + (sub ? 4 : 9)}" text-anchor="middle" style="font:600 ${Math.round(D / 4.4)}px 'Cormorant Garamond',serif;fill:#1F1A15">${Math.round(v * 100)}%</text>
    ${sub ? `<text x="${c}" y="${c + 22}" text-anchor="middle" style="font:600 13px Manrope,sans-serif;fill:#463A2E">${esc(sub)}</text>` : ""}</svg>`;
}
function calendarZile(saptamani = 6) {
  const d = new Date(AZI + "T12:00:00Z"), zs = (d.getUTCDay() + 6) % 7;
  const start = plusZile(AZI, -zs - 7 * (saptamani - 1));
  let h = ["L", "Ma", "Mi", "J", "V", "S", "D"].map(x => `<span class="cap">${x}</span>`).join("");
  for (let k = 0; k < saptamani * 7; k++) {
    const z = plusZile(start, k), o = ZILE.get(z), n = o ? o.grile + o.lexic : 0;
    const cls = z > AZI ? "" : !o ? "" : n >= 50 ? "n3" : n >= 10 ? "n2" : "n1";
    const t = z > AZI ? "" : o ? `${ziua(z)}: ${o.grile} grile, ${o.lexic} la Lexic` : `${ziua(z)}: fără studiu`;
    h += `<span class="z ${cls} ${z === AZI ? "azi" : ""}" ${t ? `aria-label="${t}"` : ""}>${z > AZI ? "" : +z.slice(8)}</span>`;
  }
  return `<div class="zile">${h}</div>`;
}
function cardZile(mare) {
  const s = serii();
  if (!s.total) return `<div class="card"><h3>Zilele de studiu</h3><p class="gol">Nu există încă nicio încercare, deci nicio zi de studiu.</p></div>`;
  const ultime = [...ZILE.keys()].sort().slice(-4).map(z => { const o = ZILE.get(z); return `${ziua(z)}: ${o.grile} grile, ${o.lexic} Lexic`; });
  return `<div class="card" id="card-zile"><h3>Zilele de studiu</h3>
    ${calendarZile(mare ? 8 : 6)}
    <div class="lista-cifre" style="margin-top:8px"><span>Zile cu studiu, în total</span><b>${s.total}</b><span>În ultimele 30 de zile</span><b>${s.ultimele30}</b>
    <span>Seria de acum</span><b>${s.actuala} ${s.actuala === 1 ? "zi" : "zile"}</b><span>Cea mai lungă serie</span><b>${s.lunga} zile</b></div>
    ${mare ? `<p class="mic">${ultime.join(" · ")}</p>` : ""}
    <p class="regula"><b>Regula:</b> o zi contează dacă ai răspuns la cel puțin o întrebare, la grile sau la Lexic. Culoarea arată câte: deschis sub 10, mijlociu sub 50, închis de la 50.</p></div>`;
}
function cardProgresGeneral() {
  const testate = D.cerinte.filter(c => (ITEMI_CER.get(c.id) || []).some(i => ULTIMA_SCOR.has(i))).length;
  const confirmate = D.grile.filter(g => g.crv).length;
  const stap = Object.values(D.lexic.stapanite).reduce((a, b) => a + b, 0), inLex = Object.values(D.lexic.in_lexic).reduce((a, b) => a + b, 0);
  return `<div class="card" id="card-progres"><h3>Progresul general</h3>
    <div class="progres-inel">${inel(testate / Math.max(1, D.cerinte.length), "Cerințe testate", 136, "testate")}
    <div class="lista-cifre"><span>Cerințe testate</span><b>${testate} / ${D.cerinte.length}</b><span>Grile în bancă</span><b>${D.grile.length}</b>
    <span>Confirmate la revenire</span><b>${confirmate}</b><span>Răspunsuri la grile</span><b>${D.incercari.length}</b>
    <span>Lexic stăpânit</span><b>${stap} / ${inLex}</b></div></div>
    <p class="mic">Inelul: cerințele din bibliografie pe care le-ai încercat cel puțin o dată, în scor.</p></div>`;
}
function cardAgenti() {
  const a = D.agenti;
  if (!a || !a.agenti.length) return `<div class="card"><h3>Uzura agenților</h3><p class="gol">Tabloul coadei nu a fost găsit când s-a făcut pagina.</p></div>`;
  const reset = s => s ? new Date(s * 1000).toLocaleString("ro-RO", {weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bucharest"}) : "";
  const rand = (et, ramas, r) => ramas == null ? "" : `<div class="mic" style="margin-top:4px">${et}: folosit ${Math.round(100 - ramas)}%${r ? `, se reface ${reset(r)}` : ""}</div><div class="bara alama"><i style="width:${Math.max(0, Math.min(100, 100 - ramas))}%"></i></div>`;
  return `<div class="card" id="card-agenti"><h3>Uzura agenților</h3>${a.agenti.map(x => `<div style="margin-top:8px"><b>${esc(x.nume)}</b>${x.acum === "lucreaza" ? ' <span class="mic">· lucrează acum</span>' : ""}
    ${x.lipsa ? `<div class="mic">${esc(x.lipsa)}</div>` : rand("5 ore", x.sesiune, x.reset_sesiune) + rand("Săptămâna", x.saptamana, x.reset_saptamana)}</div>`).join("")}
    <p class="mic" style="margin-top:8px">Din tabloul coadei, ${esc(String(a.actualizat || "").replace("T", " ").slice(0, 16))}.</p></div>`;
}

// ---------- Acasă ----------
// plăcile de acces rapid: partea desenată a antetului sistemului, deasupra numelui
const tigla = (desen, titlu, sub, atr, principala = false) => {
  const tag = atr.startsWith("href") ? "a" : "button";
  return `<${tag} class="tigla${principala ? " principala" : ""}" ${atr}><span class="decor ${desen}" aria-hidden="true"></span><span class="text"><b>${titlu}</b><small>${sub}</small></span></${tag}>`;
};
function ecranAcasa() {
  const ex = stocare.get("examen", null);
  const r = D.runda;
  const cont = r && r.itemi.length ? `<p><b>Grile</b> · ${esc(r.profil || "bibliografia aleasă")}</p><p class="mic">întrebarea ${Math.min(r.i + 1, r.itemi.length)} din ${r.itemi.length} · ${Object.keys(r.raspunsuri).length === 1 ? "un răspuns dat" : Object.keys(r.raspunsuri).length + " răspunsuri date"} · ${ziua(r.modificat)}</p>
      <div class="bara" style="margin:8px 0"><i style="width:${pct(Object.keys(r.raspunsuri).length, r.itemi.length)}%"></i></div>
      <button class="buton" id="continua">Continuă</button>`
    : `<p class="gol">Nu e nicio sesiune de grile începută în bază.</p>`;
  const lex = D.lexic.runda ? `<p class="mic" style="margin-top:8px">Și o rundă de Lexic (${esc(D.lexic.runda.mod)}, ${D.lexic.runda.i} din ${D.lexic.runda.n}), care se reia în Tyto.</p>` : "";
  // planul zilei
  const p = planZilei(ex);
  const plan = `<ul style="margin:0;padding-left:18px">
      <li>${p.reveniri.length ? `<b>Reveniri:</b> ${p.reveniri.length} ${p.reveniri.length === 1 ? "grilă" : "grile"} <button class="legatura" data-plan="reveniri">începe</button>` : "<b>Reveniri:</b> niciuna azi"}</li>
      <li>${p.slab ? `<b>Cel mai slab:</b> ${esc(capTitlu(p.slab.cap))} (${p.slab.ok} din ${p.slab.n} corecte) <button class="legatura" data-plan="slab">începe</button>` : "<b>Cel mai slab:</b> încă niciun capitol cu cel puțin 3 grile în scor"}</li>
      <li>${p.neinceput ? `<b>Neînceput:</b> ${esc(capTitlu(p.neinceput.cap))} <button class="legatura" data-plan="neinceput">începe</button>` : "<b>Neînceput:</b> ai început toate capitolele"}</li></ul>`;
  // predicția
  const opt = D.materii.map(m => `<option value="${m.id}" ${ex === m.id ? "selected" : ""}>${esc(m.nume)}</option>`).join("");
  let pred;
  if (!ex) pred = `<p>Alege examenul, ca estimarea să se socotească pe bibliografia lui.</p><label class="camp">Examenul<select id="alege-examen"><option value="">— alege —</option>${opt}</select></label>`;
  else {
    const e = predictie(ex);
    const alegere = `<label class="camp" style="margin-top:8px">Examenul<select id="alege-examen"><option value="">— niciunul —</option>${opt}</select></label>`;
    if (!e.total) pred = `<p class="gol">Pentru ${esc(MAT.get(ex).nume)} nu există încă o bibliografie în bază, deci nu se poate estima nimic.</p>${alegere}`;
    else if (e.n < 5) pred = `<p class="gol">Doar ${e.n} din ${e.total} cerințe au o grilă în scor; trebuie cel puțin 5 pentru o estimare.</p>${alegere}`;
    else pred = `<p class="sub">Estimare pentru ${esc(MAT.get(ex).nume)}</p><p><span class="cifra" id="estimare">${pct(e.k, e.n)}%</span> <span class="mic">interval ${Math.round(e.interval[0] * 100)}–${Math.round(e.interval[1] * 100)}%</span></p>
      <p class="mic">pe ${e.n} din ${e.total} cerințe testate (${pct(e.n, e.total)}% din bibliografie)</p>${alegere}`;
  }
  const regulaPred = `<p class="regula"><b>Regula:</b> pe fiecare cerință a bibliografiei contează ultima ta grilă în scor. Estimarea e partea celor corecte; intervalul (95%, Wilson) arată cât de sigură e. Cerințele netestate nu intră: estimarea presupune că seamănă cu cele testate.</p>`;
  // plăcile materiilor
  const placi = D.materii.map(m => {
    const grile = D.grile.filter(g => matGrila(g) === m.id);
    const cer = D.cerinte.filter(c => (SURSA.get((CAP.get(c.cap) || {}).sursa) || {}).materie === m.id);
    const test = cer.filter(c => (ITEMI_CER.get(c.id) || []).some(i => ULTIMA_SCOR.has(i))).length;
    const st = m.reg ? D.lexic.stapanite[m.reg] || 0 : 0, inl = m.reg ? D.lexic.in_lexic[m.reg] || 0 : 0;
    let txt = "";
    if (grile.length) txt += `<span class="mic">Grile: ${test} / ${cer.length} cerințe testate</span><div class="bara"><i style="width:${pct(test, cer.length)}%"></i></div>`;
    if (inl) txt += `<span class="mic">Lexic: ${st} / ${inl} stăpânite</span><div class="bara alama"><i style="width:${pct(st, inl)}%"></i></div>`;
    if (!txt) txt = `<span class="mic">Fără date încă: ${m.fisiere.length} ${m.fisiere.length === 1 ? "fișier" : "fișiere"} în Bibliotecă, nimic importat.</span>`;
    return `<button class="placa" data-materie="${m.id}"><span class="desen">${m.decor ? decor(m.decor) : ""}<span class="initiala">${esc(m.nume[0])}</span></span><span class="text"><b>${esc(m.nume)}</b>${txt}</span></button>`;
  }).join("");
  $("#continut").innerHTML = antet("acasa", "Bun venit, Andrei", "Medicină generală · Anul II") + `
    <div class="acasa-sus">
      <div class="card" id="card-continua"><h2>Continuă</h2>${cont}${lex}</div>
      <div class="card" id="card-plan"><h2>Planul zilei</h2>${p.grile ? plan : '<p class="gol">Nu există grile în bibliografia examenului ales.</p>'}
        <p class="regula"><b>Regula:</b> întâi revenirile (grilele greșite la ultima încercare și cele corecte o singură dată, într-o zi trecută), apoi capitolul cu cea mai mică parte de răspunsuri corecte (cel puțin 3 grile în scor), apoi primul capitol neînceput${ex ? ", toate din bibliografia examenului" : ""}.</p></div>
      <div class="card" id="card-predictie"><h2>Predicția pentru examen</h2>${pred}${ex ? regulaPred : ""}</div>
    </div>
    ${sectiune("Materiile")}
    <div class="placi">${placi}</div>
    <div class="acasa-jos">
      <div>${sectiune("Acces rapid")}
        <div class="acces">
          <div class="acces-tigle">
            ${tigla("tyto", "Începe grilele", "Tyto", 'data-ecran-dus="grile"', true)}
            ${tigla("apis", "Caută un termen", "Apis · Dicționar", 'data-ecran-dus="dictionar"')}
            ${tigla("statistici", "Statistici", "rezultate și acoperire", 'data-ecran-dus="statistici"')}
            ${tigla("corvus", "Corvus", "deschide ChatGPT ↗", 'href="https://chatgpt.com/"')}
            ${tigla("biblioteca", "Bibliotecă", "materialele anului II", 'data-ecran-dus="biblioteca"')}
          </div>
          <div class="acces-curand">
            <button class="buton al-doilea in-curand-b" disabled>OSPE / OSCE</button>
            <button class="buton al-doilea in-curand-b" disabled>Cazuri clinice</button>
            <button class="buton al-doilea in-curand-b" disabled>Hărțile Corvus</button>
          </div>
        </div></div>
      <div>${sectiune("Ritmul de studiu")}${cardZile(false)}</div>
    </div>`;
  $("#panou").innerHTML = cardProgresGeneral() + cardAgenti() + obiecte("carti", "craniu", "microscop");
  const c = $("#continua");
  if (c) c.onclick = () => { S = sesiuneDinRunda(); mergi("grile"); };
  const sel = $("#alege-examen");
  if (sel) sel.onchange = () => { stocare.set("examen", sel.value || null); ecranAcasa(); };
  $$("[data-plan]").forEach(b => b.onclick = () => {
    const k = b.dataset.plan;
    if (k === "reveniri") S = sesiuneNoua(p.reveniri.map(g => g.id), "Reveniri", "antrenament");
    else { const cap = (k === "slab" ? p.slab : p.neinceput).cap; ST.g.cap = cap; S = sesiuneNoua(alegeGrile({...ST.g, cap}), capTitlu(cap), "antrenament"); }
    mergi("grile");
  });
  $$(".placa").forEach(b => b.onclick = () => {
    const m = b.dataset.materie;
    if (D.grile.some(g => matGrila(g) === m)) { ST.g = {...ST.g, materie: m, carte: "", cap: ""}; mergi("grile"); }
    else if (MAT.get(m).reg && D.dictionar.some(e => e.materie === MAT.get(m).reg)) { ST.d.materie = MAT.get(m).reg; mergi("dictionar"); }
    else mergi("biblioteca");
  });
  $$("[data-ecran-dus]").forEach(b => b.onclick = () => mergi(b.dataset.ecranDus));
}

// ---------- Grile ----------
function amesteca(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function alegeGrile(f) {
  return D.grile.filter(g => (!f.materie || matGrila(g) === f.materie) && (!f.carte || g.sursa === f.carte) && (!f.cap || g.cap === f.cap) && (!f.rang || g.rang === f.rang)).map(g => g.id);
}
function sesiuneNoua(ids, titlu, mod) {
  const itemi = amesteca(ids).slice(0, 20);
  return {titlu, mod, itemi, ordine: Object.fromEntries(itemi.map(id => [id, amesteca(GRILA.get(id).var.map(v => v.l))])),
          i: 0, bif: {}, rasp: {}, terminat: false, sfarsit: mod === "examen" ? Date.now() + itemi.length * 90 * 1000 : null, inceput: Date.now()};
}
function sesiuneDinRunda() {
  const r = D.runda, itemi = r.itemi.map(x => x.item).filter(id => GRILA.has(id));
  const s = {titlu: r.profil || "Runda din bază", mod: "antrenament", itemi, ordine: {}, i: 0, bif: {}, rasp: {}, terminat: false, sfarsit: null, dinBaza: true};
  r.itemi.forEach((x, k) => {
    if (!GRILA.has(x.item)) return;
    s.ordine[x.item] = x.ordine || GRILA.get(x.item).var.map(v => v.l);
    const a = r.raspunsuri[String(k)];
    if (a) s.rasp[itemi.indexOf(x.item)] = {bif: a.bif, v: a.v || verdict(x.item, a.bif)};
  });
  s.i = Math.min(r.i, itemi.length - 1);
  return s;
}
const corecte = id => GRILA.get(id).var.filter(v => v.ok).map(v => v.l);
function verdict(id, bif) { const c = corecte(id); return c.length === bif.length && c.every(l => bif.includes(l)) ? "corect" : "gresit"; }
const afisLit = (id, orig) => LITERE[S.ordine[id].indexOf(orig)];
const pagina = (g, p) => { const s = SURSA.get(g.sursa), c = CAP.get(g.cap); return s && s.pdf && p ? `${encodeURI(s.pdf)}#page=${p + (c ? c.dec : 0)}` : null; };
function veziPagina(g, p) {
  const s = SURSA.get(g.sursa), url = pagina(g, p);
  const t = `Vezi pagina · ${esc(s ? s.titlu : "sursa")}, p. ${p}`;
  return url ? `<a class="vezi-pagina" href="${url}" target="_blank">${t}</a>` : `<span class="mic">${t} (PDF-ul nu e în Bibliotecă)</span>`;
}
function ecranGrile() {
  const f = ST.g;
  const materiiCuGrile = new Set(D.grile.map(matGrila));
  const carti = D.surse.filter(s => !f.materie || s.materie === f.materie);
  const caps = D.capitole.filter(c => carti.some(s => s.id === c.sursa) && (!f.carte || c.sursa === f.carte));
  const nDisp = alegeGrile(f).length;
  const filtre = `<div class="filtre card" id="filtre-grile">
    <label class="camp">Materia<select id="f-materie"><option value="">toate</option>${D.materii.map(m => `<option value="${m.id}" ${f.materie === m.id ? "selected" : ""} ${materiiCuGrile.has(m.id) ? "" : "disabled"}>${esc(m.nume)}${materiiCuGrile.has(m.id) ? "" : " (fără grile)"}</option>`).join("")}</select></label>
    <label class="camp">Cartea<select id="f-carte"><option value="">toate</option>${carti.map(s => `<option value="${s.id}" ${f.carte === s.id ? "selected" : ""}>${esc(s.scurt)}</option>`).join("")}</select></label>
    <label class="camp">Capitolul<select id="f-cap" style="max-width:260px"><option value="">toate</option>${caps.map(c => `<option value="${c.id}" ${f.cap === c.id ? "selected" : ""}>${c.nr}. ${esc(c.titlu)}</option>`).join("")}</select></label>
    <div class="camp"><span class="mic">Rangul</span><div class="ranguri-alegere">${RANGURI.map(r => { const n = D.grile.filter(g => g.rang === r).length; return `<button class="pastila" data-rang="${r}" aria-pressed="${f.rang === r}" ${n ? "" : "disabled"} title="${n ? n + " grile" : "nicio grilă de acest rang în bază"}">${r}</button>`; }).join("")}</div></div>
    <div class="camp"><span class="mic">Modul</span><div class="rand"><button class="pastila" data-mod="antrenament" aria-pressed="${f.mod === "antrenament"}">Antrenament</button><button class="pastila" data-mod="examen" aria-pressed="${f.mod === "examen"}">Examen</button></div></div>
    <button class="buton" id="sesiune-noua" ${nDisp ? "" : "disabled"}>Sesiune nouă (${Math.min(20, nDisp)})</button></div>`;
  let corp;
  if (!S) corp = nDisp ? `<div class="card"><p>Alege filtrele și apasă „Sesiune nouă”: ${Math.min(20, nDisp)} grile din ${nDisp} potrivite.</p></div>`
    : `<div class="card"><p class="gol">${f.materie && !materiiCuGrile.has(f.materie) ? `Pentru ${esc(MAT.get(f.materie).nume)} nu există încă grile în bază.` : "Nicio grilă nu se potrivește cu filtrele alese."}</p></div>`;
  else corp = corpSesiune();
  $("#continut").innerHTML = antet("tyto", "Tyto", "Grilele: verificare și examen") + filtre + corp;
  panouGrile();
  // legăturile
  $("#f-materie").onchange = e => { f.materie = e.target.value; f.carte = ""; f.cap = ""; ecranGrile(); };
  $("#f-carte").onchange = e => { f.carte = e.target.value; f.cap = ""; ecranGrile(); };
  $("#f-cap").onchange = e => { f.cap = e.target.value; ecranGrile(); };
  $$("[data-rang]").forEach(b => b.onclick = () => { f.rang = f.rang === b.dataset.rang ? "" : b.dataset.rang; ecranGrile(); });
  $$("[data-mod]").forEach(b => b.onclick = () => { f.mod = b.dataset.mod; ecranGrile(); });
  $("#sesiune-noua").onclick = () => {
    const t = [f.materie && MAT.get(f.materie).nume, f.cap && capTitlu(f.cap), f.rang && "rang " + f.rang].filter(Boolean).join(" · ") || "Toate grilele";
    S = sesiuneNoua(alegeGrile(f), t, f.mod); ecranGrile();
  };
  if (S) legaturiSesiune();
  pornesteCeas();
}
function corpSesiune() {
  const id = S.itemi[S.i], g = GRILA.get(id), r = S.rasp[S.i], bif = r ? r.bif : (S.bif[S.i] || []);
  const examenInCurs = S.mod === "examen" && !S.terminat, aratat = r && !examenInCurs;
  const patrate = S.itemi.map((x, k) => { const a = S.rasp[k]; const cls = !a ? "" : examenInCurs ? "raspuns" : a.v === "corect" ? "corect" : "gresit";
    return `<button class="patrat ${cls} ${k === S.i ? "curent" : ""}" data-patrat="${k}" aria-label="Întrebarea ${k + 1}${a ? (examenInCurs ? ", răspunsă" : a.v === "corect" ? ", corect" : ", greșit") : ""}">${k + 1}</button>`; }).join("");
  const nr = Object.keys(S.rasp).length, ok = Object.values(S.rasp).filter(a => a.v === "corect").length;
  const variante = S.ordine[id].map((l, k) => {
    const v = g.var.find(x => x.l === l), b = bif.includes(l);
    let semn = "", cls = "";
    if (aratat) { const bine = v.ok === b; cls = v.ok ? "e-corecta" : b ? "e-gresita" : ""; semn = `<span class="semn ${bine ? "ok" : "ko"}">${v.ok ? "adevărată" : "falsă"}${b ? ", bifată" : ""}</span>`; }
    return `<button class="varianta ${cls}" data-var="${l}" aria-pressed="${b}" ${aratat ? "disabled" : ""}><span class="lit">${LITERE[k]}</span><span>${esc(v.t)}</span>${semn}</button>`;
  }).join("");
  const pag = (g.var.find(v => v.ok) || g.var[0]).p;
  let butoane;
  if (examenInCurs) butoane = `<button class="buton" id="principal">${S.i < S.itemi.length - 1 ? "Răspunde și mergi mai departe" : "Răspunde"} <kbd>Enter</kbd></button><button class="buton al-doilea dreapta" id="termina">Termină examenul</button>`;
  else if (!r) butoane = `<button class="buton" id="principal" ${bif.length ? "" : "disabled"}>Verifică <kbd>Enter</kbd></button><span class="mic">Bifează variantele adevărate (1–4), cu clic sau cu tastele A–E.</span>`;
  else butoane = `<button class="buton" id="principal">${S.i < S.itemi.length - 1 ? "Următoarea" : "Gata"} <kbd>Enter</kbd></button><button class="buton al-doilea" id="arata-caseta">${r.v === "corect" ? "Explicația" : "De ce am greșit"}</button>`;
  const rezultat = S.terminat || (S.mod === "antrenament" && nr === S.itemi.length)
    ? `<div class="card" id="rezultat-sesiune" style="margin-bottom:14px"><h3>Rezultatul sesiunii</h3><p><span class="cifra">${ok} / ${S.itemi.length}</span> <span class="ok">${ok} corecte</span> · <span class="ko">${nr - ok} greșite</span>${S.itemi.length - nr ? ` · ${S.itemi.length - nr} fără răspuns` : ""}</p><p class="mic">Apasă pe un pătrat ca să vezi grila și explicația.</p></div>` : "";
  return `${rezultat}<div class="grile-corp">
    <div class="stiva">
      <div class="card"><h3>Sesiunea</h3><p class="mic" style="margin:0">${esc(S.titlu)}</p><p class="mic" style="margin:4px 0 0">${S.mod === "examen" ? "Examen: fără explicații până la final" : "Antrenament: explicația apare la greșeală"}${S.dinBaza ? " · runda din bază" : ""}</p></div>
      <div class="card" id="progres-sesiune"><h3>${nr} / ${S.itemi.length}</h3><div class="patrate">${patrate}</div>
        <div class="legenda"><span class="ok">corect</span><span class="ko">greșit</span>${S.mod === "examen" ? "<span>• răspuns</span>" : ""}<span>▢ fără răspuns</span></div></div>
    </div>
    <div class="card intrebare" id="intrebare">
      <div class="eticheta"><b style="color:var(--cerneala)">Întrebarea ${S.i + 1} / ${S.itemi.length}</b><span class="rang" title="rangul grilei">${g.rang}${g.semn ? "!" : ""}</span><span>${esc(capTitlu(g.cap))}</span>
        ${examenInCurs ? `<span id="cronometru" style="margin-left:auto" aria-live="off">--:--</span>` : ""}</div>
      <p class="enunt">${esc(g.enunt)}</p>
      <div class="variante">${variante}</div>
      <div class="actiuni">${butoane}</div>
      <p style="margin:12px 0 0">${veziPagina(g, pag)}</p>
    </div></div>`;
}
function legaturiSesiune() {
  $$("[data-patrat]").forEach(b => b.onclick = () => { S.i = +b.dataset.patrat; ecranGrile(); });
  $$(".varianta:not([disabled])").forEach(b => b.onclick = () => comuta(b.dataset.var));
  const p = $("#principal"); if (p) p.onclick = actiunePrincipala;
  const t = $("#termina"); if (t) t.onclick = terminaExamen;
  const a = $("#arata-caseta"); if (a) a.onclick = () => deschideCaseta(S.i);
}
function comuta(l) {
  if (!S || S.rasp[S.i] && !(S.mod === "examen" && !S.terminat)) return;
  if (S.mod === "examen" && S.rasp[S.i]) { S.bif[S.i] = [...S.rasp[S.i].bif]; delete S.rasp[S.i]; }
  const b = new Set(S.bif[S.i] || []); b.has(l) ? b.delete(l) : b.add(l); S.bif[S.i] = [...b];
  ecranGrile();
}
function actiunePrincipala() {
  if (!S) return;
  const id = S.itemi[S.i], r = S.rasp[S.i];
  if (S.mod === "examen" && !S.terminat) {
    const bif = S.bif[S.i] || [];
    if (bif.length) S.rasp[S.i] = {bif, v: verdict(id, bif)};
    const urm = S.itemi.findIndex((x, k) => k > S.i && !S.rasp[k]);
    if (urm >= 0) S.i = urm; else if (Object.keys(S.rasp).length === S.itemi.length) return terminaExamen(); else S.i = Math.min(S.i + 1, S.itemi.length - 1);
    return ecranGrile();
  }
  if (!r) {
    const bif = S.bif[S.i] || [];
    if (!bif.length) return;
    S.rasp[S.i] = {bif, v: verdict(id, bif)};
    ecranGrile();
    if (S.rasp[S.i].v === "gresit") deschideCaseta(S.i);
    return;
  }
  const urm = S.itemi.findIndex((x, k) => k > S.i && !S.rasp[k]);
  S.i = urm >= 0 ? urm : Math.min(S.i + 1, S.itemi.length - 1);
  ecranGrile();
}
function terminaExamen() { S.terminat = true; S.durata = Date.now() - S.inceput; opresteCeas(); ecranGrile(); }
function pornesteCeas() {
  opresteCeas();
  if (!S || S.mod !== "examen" || S.terminat || ST.ecran !== "grile") return;
  const tic = () => {
    const el = $("#cronometru"), rest = Math.max(0, S.sfarsit - Date.now());
    if (el) { const s = Math.round(rest / 1000); el.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; el.classList.toggle("putin", s < 120); }
    if (!rest) terminaExamen();
  };
  tic(); ceas = setInterval(tic, 1000);
}
function opresteCeas() { if (ceas) clearInterval(ceas); ceas = null; }
function panouGrile() {
  // rezultatele pe ranguri: toate încercările în scor din bază, plus sesiunea de acum
  const rows = RANGURI.map(r => {
    const xs = IN_SCOR.filter(x => x.rang === r), ok = xs.filter(x => x.v === "corect").length;
    const ses = S ? S.itemi.map((id, k) => [GRILA.get(id), S.rasp[k]]).filter(([g, a]) => a && g.rang === r && !(S.mod === "examen" && !S.terminat)) : [];
    const sok = ses.filter(([, a]) => a.v === "corect").length;
    const inBanca = D.grile.filter(g => g.rang === r).length;
    return `<tr class="${xs.length ? "" : "fara"}"><td><span class="rang">${r}</span></td><td>${xs.length ? `<div class="bara"><i style="width:${pct(ok, xs.length)}%"></i></div>` : inBanca ? "neîncercat" : "nicio grilă"}</td>
      <td class="n">${xs.length ? `${pct(ok, xs.length)}% <span class="mic">(${ok}/${xs.length})</span>` : "—"}</td><td class="n">${ses.length ? `${sok}/${ses.length}` : "—"}</td></tr>`;
  }).join("");
  const s = D.surse.find(x => !ST.g.carte || x.id === ST.g.carte);
  const cer = s ? D.cerinte.filter(c => (CAP.get(c.cap) || {}).sursa === s.id) : [];
  const t = cer.filter(c => (ITEMI_CER.get(c.id) || []).some(i => ULTIMA_SCOR.has(i))).length;
  $("#panou").innerHTML = `<div class="card" id="rezultate-ranguri"><h3>Rezultatele pe ranguri</h3><table class="tabel"><tr><th>Rang</th><th></th><th class="n">În total</th><th class="n">Acum</th></tr>${rows}</table>
      <p class="mic" style="margin-top:6px">„În total”: încercările în scor din bază (${IN_SCOR.length} din ${D.incercari.length}; celelalte erau pe grile încă nesigure). SS nu există încă în registru.</p></div>
    ${s ? `<div class="card"><h3>Acoperirea cărții</h3><p style="margin:0">${esc(s.titlu)}</p><div class="bara" style="margin:6px 0"><i style="width:${pct(t, cer.length)}%"></i></div><p class="mic" style="margin:0">${t} din ${cer.length} cerințe testate</p></div>` : ""}
    ${obiecte("craniu", "pana")}`;
}

// ---------- caseta de după greșeală ----------
function termeniLegati(g) {
  const reg = (MAT.get(matGrila(g)) || {}).reg, gasiti = new Map();
  for (const c of g.cer) { const el = CER.get(c)?.el; if (el && EL.has(el)) gasiti.set(el, EL.get(el)); }
  const text = " " + norm([g.enunt, ...g.var.map(v => v.t)].join(" ")).replace(/[^a-z0-9-]+/g, " ") + " ";
  for (const e of D.dictionar) {
    if (gasiti.size >= 6) break;
    if (e.materie !== reg || e.tip === "parte" || e.tip === "capcana") continue;
    const n = norm(e.element).replace(/[^a-z0-9-]+/g, " ").trim();
    if (n.length >= 5 && text.includes(" " + n + " ")) gasiti.set(e.id, e);
  }
  return [...gasiti.values()];
}
function deschideCaseta(k) {
  casetaPentru = k;
  const id = S.itemi[k], g = GRILA.get(id), r = S.rasp[k];
  const bif = r.bif, cor = corecte(id), lit = l => afisLit(id, l);
  const gresite = g.var.filter(v => v.ok !== bif.includes(v.l)), term = termeniLegati(g);
  const pagini = [...new Set((gresite.length ? gresite : g.var.filter(v => v.ok)).map(v => v.p))];
  $("#caseta").innerHTML = `<h2 id="caseta-titlu">${r.v === "corect" ? '<span class="ok">Corect</span>' : '<span class="ko">Greșit</span>'} · întrebarea ${k + 1}</h2>
    <p style="font:18px/1.45 var(--f-text);margin:8px 0">${esc(g.enunt)}</p>
    <div class="fata-in-fata">
      <div><div class="titlu-mic ok">Răspunsul corect</div><div class="litere">${cor.map(lit).sort().join(", ")}</div></div>
      <div><div class="titlu-mic ${r.v === "corect" ? "ok" : "ko"}">Răspunsul tău</div><div class="litere">${bif.map(lit).sort().join(", ") || "nimic"}</div></div>
    </div>
    ${gresite.length ? `<div class="caseta-sectiune"><h3>Unde ai greșit</h3><ul>${gresite.sort((a, b) => lit(a.l) < lit(b.l) ? -1 : 1).map(v => `<li><b>${lit(v.l)}.</b> ${esc(v.t)} — <span class="${v.ok ? "ok" : "ko"}">${v.ok ? "e adevărată, n-ai bifat-o" : "e falsă, ai bifat-o"}</span><br><span class="mic">${esc(v.j)} (p. ${v.p})</span></li>`).join("")}</ul></div>` : ""}
    <div class="caseta-sectiune"><h3>De ce</h3>${g.de_ce ? `<p>${esc(g.de_ce)}</p>` : '<p class="gol">Grila nu are încă o explicație scrisă pe revizia ei.</p>'}</div>
    ${g.capcana ? `<div class="caseta-sectiune"><h3>Capcana</h3><p>${esc(g.capcana)}</p></div>` : ""}
    <div class="caseta-sectiune"><h3>Termenii legați</h3>${term.length ? `<ul>${term.map(e => `<li><button class="legatura" data-termen="${esc(e.id)}">${esc(e.element)}</button> — ${esc(e.glosa || e.sens)}</li>`).join("")}</ul>` : '<p class="gol">Niciun termen din dicționar nu apare în grilă.</p>'}</div>
    <div class="caseta-sectiune"><h3>Pagina</h3><p>${pagini.map(p => veziPagina(g, p)).join("<br>")}</p></div>
    <div class="caseta-jos"><span class="mic">Enter sau Esc închid caseta.</span><button class="buton" id="inchide-caseta">Am înțeles <kbd>Enter</kbd></button></div>`;
  $("#caseta").hidden = false; $("#fundal-caseta").hidden = false;
  $("#inchide-caseta").onclick = inchideCaseta;
  $("#fundal-caseta").onclick = inchideCaseta;
  $$("#caseta [data-termen]").forEach(b => b.onclick = () => { inchideCaseta(); ST.d.id = b.dataset.termen; ST.d.q = ""; mergi("dictionar"); });
  $("#inchide-caseta").focus();
}
function inchideCaseta() { $("#caseta").hidden = true; $("#fundal-caseta").hidden = true; casetaPentru = null; const p = $("#principal"); if (p) p.focus(); }
const casetaDeschisa = () => !$("#caseta").hidden;

// ---------- Statistici ----------
function incercariFiltrate(f) {
  const de = f.perioada === "tot" ? "" : plusZile(AZI, -(+f.perioada - 1));
  return IN_SCOR.filter(x => {
    const g = GRILA.get(x.item);
    if (de && x.data.slice(0, 10) < de) return false;
    if (f.rang && x.rang !== f.rang) return false;
    if (!g) return !f.materie && !f.carte && !f.cap;
    return (!f.materie || matGrila(g) === f.materie) && (!f.carte || g.sursa === f.carte) && (!f.cap || g.cap === f.cap);
  });
}
function graficEvolutie(xs) {
  const zile = [...new Set(xs.map(x => x.data.slice(0, 10)))].sort();
  if (!zile.length) return `<p class="gol">Nicio grilă în scor în perioada și filtrele alese.</p>`;
  const W = 560, H = 210, L = 44, B = 34, T = 12, R = 44, n = zile.length, w = (W - L - R) / n;
  const date = zile.map(z => { const d = xs.filter(x => x.data.startsWith(z)); return {z, n: d.length, ok: d.filter(x => x.v === "corect").length}; });
  const maxN = Math.max(...date.map(d => d.n));
  const y = p => T + (H - T - B) * (1 - p);
  let s = "";
  for (const p of [0, .25, .5, .75, 1]) s += `<line class="grila-linie" x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}"/><text x="${L - 6}" y="${y(p) + 5}" text-anchor="end">${p * 100}%</text>`;
  s += `<text x="${W - R + 6}" y="${y(1) + 5}">${maxN}</text><text x="${W - R + 6}" y="${y(0) + 5}">0</text>`;
  date.forEach((d, k) => {
    const x = L + k * w, bh = (H - T - B) * d.n / maxN;
    s += `<rect x="${x + w * .25}" y="${y(0) - bh}" width="${w * .5}" height="${bh}" fill="#D8C29B" stroke="#9C7A43"/><text x="${x + w / 2}" y="${H - 12}" text-anchor="middle">${ziua(d.z)}</text>`;
  });
  const pts = date.map((d, k) => [L + k * w + w / 2, y(d.ok / d.n)]);
  s += `<polyline points="${pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="#A3472B" stroke-width="2.5"/>`;
  pts.forEach((p, k) => s += `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#F5EDDB" stroke="#6E2412" stroke-width="2"/><text x="${p[0]}" y="${p[1] - 10}" text-anchor="middle" style="font-weight:700">${pct(date[k].ok, date[k].n)}%</text>`);
  return `<svg class="grafic" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evoluția pe zile">${s}</svg>
    <p class="mic">Linia: partea de răspunsuri corecte în ziua aceea (scara din stânga). Coloanele: câte grile în scor (scara din dreapta).</p>`;
}
function cardFeluri(xs) {
  if (!xs.length) return `<p class="gol">Nicio grilă în scor în perioada și filtrele alese.</p>`;
  const c = {corect: 0, partial: 0, gresit: 0}; xs.forEach(x => c[fel(x)]++);
  const n = xs.length;
  let X = 0, dr = "";
  for (const [k, cul] of [["corect", "#2F5A2A"], ["partial", "#C9A66B"], ["gresit", "#8C2F1A"]]) {
    if (!c[k]) continue;
    const w = 520 * c[k] / n;
    dr += `<rect x="${X.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="34" fill="${cul}"/>`;
    if (w > 34) dr += `<text x="${(X + w / 2).toFixed(1)}" y="23" text-anchor="middle" style="fill:${k === "partial" ? "#1F1A15" : "#FBF4E4"};font-weight:700">${k === "corect" ? "✓" : k === "gresit" ? "✗" : "≈"} ${c[k]}</text>`;
    X += w;
  }
  const bara = `<svg class="grafic" viewBox="0 0 520 34" role="img" aria-label="corect ${c.corect}, parțial ${c.partial}, greșit ${c.gresit}">${dr}</svg>`;
  // gogoașa: aceleași trei părți, pe cerc
  const R = 46, C = 2 * Math.PI * R;
  let pus = 0, inel = "";
  for (const [k, cul] of [["corect", "#2F5A2A"], ["partial", "#C9A66B"], ["gresit", "#8C2F1A"]]) {
    if (!c[k]) continue;
    const l = C * c[k] / n;
    inel += `<circle cx="64" cy="64" r="${R}" fill="none" stroke="${cul}" stroke-width="18" stroke-dasharray="${l.toFixed(1)} ${(C - l).toFixed(1)}" stroke-dashoffset="${(-pus).toFixed(1)}" transform="rotate(-90 64 64)"/>`;
    pus += l;
  }
  const gogoasa = `<svg width="128" height="128" viewBox="0 0 128 128" role="img" aria-label="${n} grile în scor">${inel}<circle cx="64" cy="64" r="${R + 13}" fill="none" stroke="#9C7A43" stroke-width="1"/>
    <text x="64" y="66" text-anchor="middle" style="font:600 28px 'Cormorant Garamond',serif;fill:#1F1A15">${n}</text><text x="64" y="84" text-anchor="middle" style="font:600 13px Manrope,sans-serif;fill:#463A2E">în scor</text></svg>`;
  return `<div class="gogoasa">${gogoasa}<div>${bara}<div class="lista-cifre" style="margin-top:8px"><span class="ok">corect</span><b>${c.corect} (${pct(c.corect, n)}%)</b><span class="part">parțial</span><b>${c.partial} (${pct(c.partial, n)}%)</b><span class="ko">greșit</span><b>${c.gresit} (${pct(c.gresit, n)}%)</b></div></div></div>
    <p class="regula"><b>Regula:</b> grilele se notează tot sau nimic. „Parțial” e o grilă greșită la care ai judecat bine 4 din 5 variante.</p>`;
}
function cardRanguri(xs) {
  return `<table class="tabel">${RANGURI.map(r => { const a = xs.filter(x => x.rang === r), ok = a.filter(x => x.v === "corect").length, inB = D.grile.filter(g => g.rang === r).length;
    return `<tr class="${a.length ? "" : "fara"}"><td style="width:42px"><span class="rang">${r}</span></td><td>${a.length ? `<div class="bara"><i style="width:${pct(ok, a.length)}%"></i></div>` : inB ? `neîncercat (${inB} în bancă)` : "nicio grilă de acest rang în registru"}</td><td class="n">${a.length ? `${pct(ok, a.length)}% (${ok}/${a.length})` : "—"}</td></tr>`; }).join("")}</table>`;
}
function cardAcoperire(f) {
  const caps = D.capitole.filter(c => (!f.carte || c.sursa === f.carte) && (!f.materie || (SURSA.get(c.sursa) || {}).materie === f.materie) && (!f.cap || c.id === f.cap));
  if (!caps.length) return `<p class="gol">${f.materie ? `Pentru ${esc(MAT.get(f.materie).nume)} nu există încă nicio carte în bază.` : "Niciun capitol în bază."}</p>`;
  return `<table class="tabel"><tr><th>Capitolul</th><th style="width:34%">Testate</th><th class="n">Cerințe</th><th class="n">Confirmate</th></tr>${caps.map(c => {
    const cer = D.cerinte.filter(x => x.cap === c.id), t = cer.filter(x => (ITEMI_CER.get(x.id) || []).some(i => ULTIMA_SCOR.has(i))).length;
    const conf = cer.filter(x => Object.entries(x.r).some(([r, v]) => (!f.rang || r === f.rang) && v[3])).length;
    return `<tr class="${t ? "" : "fara"}"><td>${c.nr}. ${esc(c.titlu)}</td><td><div class="bara"><i style="width:${pct(t, cer.length)}%"></i></div></td><td class="n">${t} / ${cer.length}</td><td class="n">${conf}</td></tr>`; }).join("")}</table>
    <p class="mic" style="margin-top:6px">Testată: cerința are cel puțin o grilă încercată în scor. Confirmată: o grilă a ei a ieșit corect și la revenire.</p>`;
}
function medalii(f, xs) {
  const ok = xs.filter(x => x.v === "corect").length;
  const carti = D.surse.filter(s => !f.materie || s.materie === f.materie).filter(s => !f.carte || s.id === f.carte);
  const caps = D.capitole.filter(c => carti.some(s => s.id === c.sursa) && (!f.cap || c.id === f.cap));
  const active = new Set(xs.map(x => (GRILA.get(x.item) || {}).cap).filter(c => caps.some(k => k.id === c))).size;
  const cuTimp = xs.filter(x => x.ms), ms = cuTimp.reduce((a, x) => a + x.ms, 0), s = serii();
  const timp = ms >= 3600000 ? `${Math.floor(ms / 3600000)} h ${Math.round(ms % 3600000 / 60000)} min` : `${Math.round(ms / 60000)} min`;
  const m = (semn, cifra, txt, id = "") => `<div class="card medalie"${id ? ` id="${id}"` : ""}><span class="semn-desen" aria-hidden="true">${semn}</span><div><span class="cifra">${cifra}</span><span class="mic">${txt}</span></div></div>`;
  return `<div class="medalii" id="medalii">
    ${m(xs.length ? inel(ok / xs.length, "Răspunsuri corecte", 56) : decor("emblema-tyto.png"), xs.length ? pct(ok, xs.length) + "%" : "—", xs.length ? `corecte, din ${xs.length} grile în scor` : "nicio grilă în scor aici", "med-corecte")}
    ${m(decor("obiect-carti.png"), `${active} / ${caps.length}`, "capitole cu grile în scor")}
    ${m(decor("obiect-sfera.png"), s.total, `zile de studiu · seria de acum ${s.actuala}`)}
    ${m(decor("obiect-clepsidra.png"), cuTimp.length ? timp : "—", cuTimp.length ? `timp măsurat, pe ${cuTimp.length} grile` : "nicio grilă cu timp măsurat")}
  </div>`;
}
function ecranStatistici() {
  const f = ST.st;
  const carti = D.surse.filter(s => !f.materie || s.materie === f.materie);
  const caps = D.capitole.filter(c => carti.some(s => s.id === c.sursa) && (!f.carte || c.sursa === f.carte));
  const xs = incercariFiltrate(f);
  const filtre = `<div class="filtre card">
    <label class="camp">Perioada<select id="s-perioada">${[["7", "ultimele 7 zile"], ["30", "ultimele 30 de zile"], ["tot", "de la început"]].map(([v, t]) => `<option value="${v}" ${f.perioada === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <label class="camp">Materia<select id="s-materie"><option value="">toate</option>${D.materii.map(m => `<option value="${m.id}" ${f.materie === m.id ? "selected" : ""}>${esc(m.nume)}</option>`).join("")}</select></label>
    <label class="camp">Cartea<select id="s-carte"><option value="">toate</option>${carti.map(s => `<option value="${s.id}" ${f.carte === s.id ? "selected" : ""}>${esc(s.scurt)}</option>`).join("")}</select></label>
    <label class="camp">Capitolul<select id="s-cap" style="max-width:240px"><option value="">toate</option>${caps.map(c => `<option value="${c.id}" ${f.cap === c.id ? "selected" : ""}>${c.nr}. ${esc(c.titlu)}</option>`).join("")}</select></label>
    <label class="camp">Rangul<select id="s-rang"><option value="">toate</option>${RANGURI.map(r => `<option ${f.rang === r ? "selected" : ""}>${r}</option>`).join("")}</select></label></div>`;
  const file = [["general", "General"], ["materii", "Pe materii"], ["bibliografie", "Pe bibliografie"], ["niveluri", "Pe niveluri"]];
  let corp;
  if (f.fila === "general") corp = `${medalii(f, xs)}${sectiune("Rezultatele")}<div class="grila-2">
      <div class="card"><h3>Evoluția</h3>${graficEvolutie(xs)}</div>
      <div class="stiva"><div class="card" id="st-feluri"><h3>Corect, parțial, greșit</h3>${cardFeluri(xs)}</div>
        <div class="card"><h3>Rezultatele pe ranguri</h3>${cardRanguri(xs)}</div></div>
      <div class="card"><h3>Acoperirea pe capitole</h3>${cardAcoperire(f)}</div>
      ${cardZile(true)}</div>
      <p class="mic" style="margin-top:10px">Se socotesc doar grilele în scor (${IN_SCOR.length} din ${D.incercari.length} răspunsuri; celelalte erau pe grile încă nesigure). Filtrele se aplică acestor grile; zilele de studiu cuprind și Lexicul.</p>`;
  else if (f.fila === "materii") corp = `<div class="card"><h3>Pe materii</h3><table class="tabel" id="tabel-materii"><tr><th>Materia</th><th class="n">Grile în scor</th><th class="n">Corecte</th><th class="n">Răspunsuri Lexic</th><th class="n">Corecte</th><th class="n">Lexic stăpânit</th><th class="n">Fișiere în Bibliotecă</th></tr>${D.materii.map(m => {
      const g = incercariFiltrate({...f, materie: m.id}), gok = g.filter(x => x.v === "corect").length;
      const de = f.perioada === "tot" ? "" : plusZile(AZI, -(+f.perioada - 1));
      const lx = m.reg ? D.lexic.incercari.filter(x => x.mat === m.reg && (!de || x.d >= de)) : [], lok = lx.filter(x => x.v === "corect").length;
      const st = m.reg ? D.lexic.stapanite[m.reg] || 0 : 0, inl = m.reg ? D.lexic.in_lexic[m.reg] || 0 : 0;
      if (!g.length && !lx.length && !inl) return `<tr class="fara"><td>${esc(m.nume)}</td><td colspan="5">fără date: nicio grilă și nicio rundă de Lexic${m.fisiere.length ? ", materialele n-au fost importate" : ""}</td><td class="n">${m.fisiere.length}</td></tr>`;
      return `<tr><td>${esc(m.nume)}</td><td class="n">${g.length || "—"}</td><td class="n">${g.length ? pct(gok, g.length) + "%" : "—"}</td><td class="n">${lx.length || "—"}</td><td class="n">${lx.length ? pct(lok, lx.length) + "%" : "—"}</td><td class="n">${inl ? `${st} / ${inl}` : "—"}</td><td class="n">${m.fisiere.length}</td></tr>`; }).join("")}</table>
      <p class="mic" style="margin-top:6px">Filtrele de carte, capitol și rang privesc doar grilele.</p></div>`;
  else if (f.fila === "bibliografie") corp = `<div class="card"><h3>Pe bibliografie</h3><table class="tabel" id="tabel-bibliografie"><tr><th>Bibliografia (profilul)</th><th style="width:28%">Testate</th><th class="n">Cerințe</th><th class="n">Corecte la ultima</th></tr>${D.profiluri.filter(p => !f.materie || bibliografie(f.materie).has(p.cer[0])).map(p => {
      let t = 0, ok = 0;
      for (const c of p.cer) { const u = (ITEMI_CER.get(c) || []).map(i => ULTIMA_SCOR.get(i)).filter(Boolean).filter(x => !f.rang || x.rang === f.rang).pop(); if (u) { t++; if (u.v === "corect") ok++; } }
      return `<tr class="${t ? "" : "fara"}"><td>${esc(p.nume)}</td><td><div class="bara"><i style="width:${pct(t, p.cer.length)}%"></i></div></td><td class="n">${t} / ${p.cer.length}</td><td class="n">${t ? `${ok} (${pct(ok, t)}%)` : "—"}</td></tr>`; }).join("")}</table>
      <p class="mic" style="margin-top:6px">Câte cerințe ale fiecărei bibliografii au o grilă încercată în scor și câte au ieșit corect la ultima încercare.</p></div>`;
  else corp = `<div class="card"><h3>Pe niveluri</h3><table class="tabel" id="tabel-niveluri"><tr><th>Rangul</th><th class="n">Grile în bancă</th><th class="n">Cerințe cu grile</th><th class="n">Testate</th><th class="n">Verificate o dată</th><th class="n">Confirmate</th><th class="n">Răspunsuri corecte</th></tr>${RANGURI.map(r => {
      const cer = D.cerinte.filter(c => c.r[r] && (!f.cap || c.cap === f.cap)), sum = k => cer.reduce((a, c) => a + (c.r[r][k] ? 1 : 0), 0);
      const a = xs.filter(x => x.rang === r), ok = a.filter(x => x.v === "corect").length, inB = D.grile.filter(g => g.rang === r).length;
      if (!inB) return `<tr class="fara"><td><span class="rang">${r}</span></td><td colspan="6">nicio grilă de acest rang în registru</td></tr>`;
      return `<tr><td><span class="rang">${r}</span></td><td class="n">${inB}</td><td class="n">${cer.length}</td><td class="n">${sum(1)}</td><td class="n">${sum(2)}</td><td class="n">${sum(3)}</td><td class="n">${a.length ? `${ok} / ${a.length}` : "—"}</td></tr>`; }).join("")}</table>
      <p class="mic" style="margin-top:6px">Din registru: pe fiecare rang, câte cerințe au grile, câte au fost testate, verificate o dată și confirmate la revenire.</p></div>`;
  $("#continut").innerHTML = antet("statistici", "Statistici", "Rezultatele, acoperirea și zilele de studiu") + filtre +
    `<div class="file" role="tablist">${file.map(([k, t]) => `<button role="tab" data-fila="${k}" aria-selected="${f.fila === k}">${t}</button>`).join("")}</div>` + corp;
  const ex = stocare.get("examen", null), e = ex ? predictie(ex) : null;
  $("#panou").innerHTML = `<div class="card"><h3>Pe scurt</h3><div class="lista-cifre"><span>Grile în scor (filtrate)</span><b>${xs.length}</b><span>Corecte</span><b>${pct(xs.filter(x => x.v === "corect").length, xs.length)}%</b>
      <span>Timp mediu pe grilă</span><b>${xs.filter(x => x.ms).length ? Math.round(xs.filter(x => x.ms).reduce((a, x) => a + x.ms, 0) / xs.filter(x => x.ms).length / 1000) + " s" : "—"}</b><span>Zile de studiu</span><b>${serii().total}</b></div></div>
    <div class="card"><h3>Estimarea pentru examen</h3>${!ex ? '<p class="gol">Niciun examen ales; îl alegi pe Acasă.</p>' : !e.total ? `<p class="gol">${esc(MAT.get(ex).nume)} nu are încă bibliografie în bază.</p>` : e.n < 5 ? `<p class="gol">Prea puține cerințe testate (${e.n}).</p>` : `<p><span class="cifra">${pct(e.k, e.n)}%</span> <span class="mic">interval ${Math.round(e.interval[0] * 100)}–${Math.round(e.interval[1] * 100)}%</span></p><p class="mic">pe ${e.n} din ${e.total} cerințe; regula e pe Acasă.</p>`}</div>
    ${obiecte("microscop", "carti")}`;
  const leg = (id, k) => { $(id).onchange = e => { f[k] = e.target.value; if (k === "materie") { f.carte = ""; f.cap = ""; } if (k === "carte") f.cap = ""; ecranStatistici(); }; };
  leg("#s-perioada", "perioada"); leg("#s-materie", "materie"); leg("#s-carte", "carte"); leg("#s-cap", "cap"); leg("#s-rang", "rang");
  $$("[data-fila]").forEach(b => b.onclick = () => { f.fila = b.dataset.fila; ecranStatistici(); });
}

// ---------- Dicționar ----------
const NUME_TIP = {termen: "termen", notiune: "noțiune", parte: "parte de cuvânt", capcana: "capcană"};
function cautaDictionar(f) {
  const q = norm(f.q).trim();
  let r = D.dictionar.filter(e => (!f.materie || e.materie === f.materie) && (!f.tip || e.tip === f.tip));
  if (q) {
    r = r.map(e => { const n = norm(e.element); const s = n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : norm([e.sens, e.glosa, e.definitie, e.sinonime].join(" ")).includes(q) ? 3 : 9; return [s, e]; })
      .filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].element.localeCompare(b[1].element, "ro")).map(([, e]) => e);
  } else r = [...r].sort((a, b) => a.element.localeCompare(b.element, "ro"));
  return r;
}
function parti(e) {
  if (!e.descompunere) return null;
  const [st, dr] = e.descompunere.split("→");
  const bucati = st.split(/\s\+\s/).map(b => b.trim()).filter(Boolean).map(b => {
    const m = b.match(/^(\S+)\s*(.*)$/), tok = m ? m[1] : b, rest = m ? m[2] : "";
    const p = EL.get("p:" + tok);
    return {tok, sens: rest.replace(/^\(|\)$/g, "") || (p ? p.sens : ""), id: p ? p.id : null};
  });
  return {bucati, rezultat: dr ? dr.trim() : ""};
}
function capcaneFor(e, pr) {
  const n = norm(e.element), toks = (pr ? pr.bucati.map(b => norm(b.tok)) : []).filter(t => t.replace(/-/g, "").length >= 3);
  return D.dictionar.filter(c => c.tip === "capcana" && c.id !== e.id && (norm(c.element).includes(n) || toks.some(t => norm(c.element).includes(t)))).slice(0, 4);
}
function veziSi(e, pr) {
  const out = new Map();
  if (pr) for (const b of pr.bucati) if (b.id && b.id !== e.id) out.set(b.id, EL.get(b.id));
  if (e.tip === "parte") { const t = norm(e.element); for (const x of D.dictionar) { if (out.size >= 10) break; if (x.descompunere && x.id !== e.id && norm(x.descompunere).split(/\s\+\s|→/).some(p => p.trim().startsWith(t))) out.set(x.id, x); } }
  if (e.categorie) for (const x of D.dictionar) { if (out.size >= 10) break; if (x.id !== e.id && x.categorie === e.categorie && x.materie === e.materie) out.set(x.id, x); }
  return [...out.values()];
}
function fisaTermen(e) {
  if (!e) return `<div class="card"><p class="gol">Alege un termen din listă.</p></div>`;
  const pr = parti(e), cap = e.tip === "capcana" ? [] : capcaneFor(e, pr), vs = veziSi(e, pr);
  const nCer = D.cerinte.filter(c => c.el === e.id).length;
  const sectiune = (t, h) => h ? `<section><h3>${t}</h3>${h}</section>` : "";
  return `<div class="card fisa" id="fisa">
    <h2>${esc(e.element)}</h2><p class="fel">${esc(NUME_TIP[e.tip] || e.tip)}${e.subtip ? " · " + esc(e.subtip) : ""} · ${esc(e.materie)}${e.categorie ? " · " + esc(e.categorie) : ""}</p>
    ${sectiune(e.tip === "capcana" ? "Capcana" : "Definiția", `<p>${esc(e.definitie || e.sens)}</p>${e.definitie && e.sens && e.definitie !== e.sens ? `<p class="mic">Pe scurt: ${esc(e.glosa || e.sens)}</p>` : ""}`)}
    ${sectiune("Etimologia", e.origine ? `<p>${esc(e.origine)}</p>` : "")}
    ${sectiune("Structura cuvântului", pr ? `<div class="structura">${pr.bucati.map((b, k) => `${k ? '<span class="plus">+</span>' : ""}<div class="piesa"><b>${esc(b.tok)}</b><span>${esc(b.sens)}</span></div>`).join("")}${pr.rezultat ? `<span class="plus">=</span><div class="piesa" style="border-style:dashed"><span>${esc(pr.rezultat)}</span></div>` : ""}</div>` : "")}
    ${sectiune("Forma lungă", e.forma_lunga ? `<p>${esc(e.forma_lunga)}</p>` : "")}
    ${sectiune("Sinonime", e.sinonime ? `<p>${esc(Array.isArray(e.sinonime) ? e.sinonime.join(", ") : e.sinonime)}</p>` : "")}
    ${sectiune("Capcane", cap.length ? `<ul style="margin:0;padding-left:20px">${cap.map(c => `<li style="font:17px/1.5 var(--f-text)"><b>${esc(c.element)}</b>: ${esc(c.sens)}</li>`).join("")}</ul>` : "")}
    ${sectiune("Sursa", e.sursa ? `<p class="mic">${esc(e.sursa)}${nCer ? ` · apare în ${nCer} ${nCer === 1 ? "cerință" : "cerințe"} din carte` : ""}</p>` : nCer ? `<p class="mic">Apare în ${nCer} ${nCer === 1 ? "cerință" : "cerințe"} din carte.</p>` : "")}
    ${sectiune("Vezi și", vs.length ? `<div class="vezi-si">${vs.map(x => `<button class="pastila" data-el="${esc(x.id)}">${esc(x.element)}</button>`).join("")}</div>` : "")}
  </div>`;
}
function ecranDictionar() {
  const f = ST.d, r = cautaDictionar(f);
  if (!f.id || !EL.has(f.id) || (f.q && !r.some(e => e.id === f.id))) f.id = r[0] ? r[0].id : null;
  const materii = D.materii.map(m => [m.reg, m.nume, m.reg ? D.dictionar.filter(e => e.materie === m.reg).length : 0]);
  const lista = r.slice(0, 150).map(e => `<button data-el="${esc(e.id)}" aria-current="${e.id === f.id}"><b>${esc(e.element)}</b><span>${esc(NUME_TIP[e.tip])} · ${esc(e.glosa || e.sens).slice(0, 60)}</span></button>`).join("");
  $("#continut").innerHTML = antet("apis", "Apis · Dicționar", "Definiții, etimologie, structura cuvântului, capcane") + `
    <div class="card" style="margin-bottom:14px"><div class="cautare-dictionar"><input id="q-dictionar" type="search" placeholder="Caută un termen, o parte de cuvânt sau un sens…" value="${esc(f.q)}" aria-label="Caută în dicționar"></div>
      <div class="rand"><span class="mic">Materia</span><button class="pastila" data-mat="" aria-pressed="${!f.materie}">toate</button>${materii.map(([reg, nume, n]) => `<button class="pastila" data-mat="${esc(reg || "")}" aria-pressed="${!!reg && f.materie === reg}" ${n ? "" : "disabled"}>${esc(nume)}${n ? "" : " · gol"}</button>`).join("")}</div>
      <div class="rand" style="margin-top:8px"><span class="mic">Felul</span><button class="pastila" data-tip="" aria-pressed="${!f.tip}">toate</button>${Object.entries(NUME_TIP).map(([k, t]) => `<button class="pastila" data-tip="${k}" aria-pressed="${f.tip === k}">${t}</button>`).join("")}</div></div>
    <div class="dictionar"><div class="card"><h3>Rezultate (${r.length})</h3>${r.length ? `<div class="rezultate" id="rezultate">${lista}</div>${r.length > 150 ? `<p class="mic">Se văd primele 150; restrânge căutarea.</p>` : ""}` : `<p class="gol">Niciun termen nu se potrivește${f.q ? ` cu „${esc(f.q)}”` : ""}. Dicționarul are deocamdată doar Genetică și Farmacologie.</p>`}</div>
    ${fisaTermen(f.id ? EL.get(f.id) : null)}</div>`;
  const reg = f.id ? EL.get(f.id).materie : null;
  const nCuDesc = D.dictionar.filter(e => e.descompunere).length;
  $("#panou").innerHTML = `<div class="card"><h3>Lexicul</h3>${D.materii.filter(m => m.reg).map(m => { const st = D.lexic.stapanite[m.reg] || 0, n = D.lexic.in_lexic[m.reg] || 0, t = D.dictionar.filter(e => e.materie === m.reg).length;
      return `<div style="margin-top:8px"><b>${esc(m.nume)}</b>${reg === m.reg ? ' <span class="mic">· termenul de acum</span>' : ""}<div class="mic">${t} în dicționar · ${st} din ${n} stăpânite</div><div class="bara alama"><i style="width:${pct(st, n)}%"></i></div></div>`; }).join("")}
      <p class="mic" style="margin-top:8px">Celelalte ${D.materii.filter(m => !m.reg).length} materii nu au încă termeni. ${nCuDesc} termeni au structura cuvântului.</p></div>
    ${obiecte("carti", "pana")}`;
  const q = $("#q-dictionar");
  q.oninput = () => { f.q = q.value; const poz = q.selectionStart; ecranDictionar(); const n = $("#q-dictionar"); n.focus(); n.setSelectionRange(poz, poz); };
  $$("[data-el]").forEach(b => b.onclick = () => { f.id = b.dataset.el; if (f.q && !cautaDictionar(f).some(e => e.id === f.id)) f.q = ""; ecranDictionar(); });
  $$("[data-mat]").forEach(b => b.onclick = () => { f.materie = b.dataset.mat; ecranDictionar(); });
  $$("[data-tip]").forEach(b => b.onclick = () => { f.tip = b.dataset.tip; ecranDictionar(); });
}

// ---------- Bibliotecă ----------
function ecranBiblioteca() {
  $("#continut").innerHTML = antet("biblioteca", "Biblioteca", "Anul II: ce e în dosare și ce a ajuns în bază") + `<div class="grila-2">${D.materii.map(m => {
    const surse = D.surse.filter(s => s.materie === m.id);
    return `<div class="card"><h3>${esc(m.nume)}</h3>${surse.map(s => `<p style="margin:0 0 6px"><b>În bază:</b> ${esc(s.titlu)} (${esc(s.autor)}, ${s.an}) · ${D.cerinte.filter(c => (CAP.get(c.cap) || {}).sursa === s.id).length} cerințe · ${D.grile.filter(g => g.sursa === s.id).length} grile</p>`).join("")}
      ${m.fisiere.length ? `<ul class="mic" style="margin:0;padding-left:18px">${m.fisiere.slice(0, 8).map(x => `<li>${esc(x)}</li>`).join("")}${m.fisiere.length > 8 ? `<li>și încă ${m.fisiere.length - 8}</li>` : ""}</ul>` : '<p class="gol">Dosarul e gol.</p>'}
      ${!surse.length ? '<p class="mic" style="margin-top:6px">Nimic importat încă în bază.</p>' : ""}</div>`; }).join("")}</div>`;
  $("#panou").innerHTML = cardProgresGeneral() + obiecte("carti", "craniu");
}

// ---------- modul focus, tastele, pornirea ----------
function seteazaFocus(on) {
  document.body.classList.toggle("focus", on);
  $("#bfocus").setAttribute("aria-pressed", String(on));
  stocare.set("focus", on);
}
const scrie = el => el && (el.tagName === "INPUT" || el.tagName === "SELECT" || el.tagName === "TEXTAREA" || el.isContentEditable);
document.addEventListener("keydown", e => {
  if (casetaDeschisa()) {
    if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); inchideCaseta(); }
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (document.body.classList.contains("focus")) seteazaFocus(false); $("#q-sus").focus(); return; }
  if (scrie(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === "f") { e.preventDefault(); seteazaFocus(!document.body.classList.contains("focus")); return; }
  if (e.key === "Escape" && document.body.classList.contains("focus")) { seteazaFocus(false); return; }
  if (ST.ecran === "grile" && S) {
    if (e.key === "Enter" && !(e.target && e.target.tagName === "BUTTON" && e.target.id !== "principal")) { e.preventDefault(); actiunePrincipala(); }
    else if ("abcde".includes(k) && k.length === 1) { const l = S.ordine[S.itemi[S.i]][LITERE.indexOf(k.toUpperCase())]; if (l) { e.preventDefault(); comuta(l); } }
  }
});
$("#bfocus").onclick = () => seteazaFocus(!document.body.classList.contains("focus"));
$("#iesi-focus").onclick = () => seteazaFocus(false);
$$("#sus [data-ecran], #meniu [data-ecran]").forEach(b => b.onclick = e => { e.preventDefault(); mergi(b.dataset.ecran); });
$("#cauta-sus").onsubmit = e => { e.preventDefault(); ST.d.q = $("#q-sus").value; ST.d.id = null; mergi("dictionar"); };
window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (h && h !== ST.ecran) { ST.ecran = h; deseneaza(); } });
seteazaFocus(!!stocare.get("focus", false));
ST.ecran = ["acasa", "grile", "statistici", "dictionar", "biblioteca"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "acasa";
deseneaza();
