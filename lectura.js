// Biblioteca se orientează după pagina tipărită. „tip” din banca Tyto descrie evaluarea.
(() => {
  "use strict";
  const {norm, dn, isTN, abreviere, hasFisa} = globalThis.tytoRunde;
  const FILE = {carte:"Cartea", teme:"Întrebări pe teme", definitii:"Definiții", parti:"Părți de cuvânt", abrevieri:"Abrevieri", toate:"Index"};

  // Întrebări vechi fără pagină. Repere controlate în Texte/Pascanu 2005/p-NNN.txt.
  // Păstrăm pe disc datele și istoricul original. O revizie a întrebării sau a răspunsului invalidează reperul.
  const repere = new Map([
    ["gen-lp12-0-02", 8, 8, "De câte ori se repetă secvența telomerică (n)", "900–2000"],
    ["gen-lp12-0-03", 8, 8, "Lungimea telomerelor", "5–20 kb"],
    ["gen-lp12-0-06", 8, 8, "Câți kinetocori are centromerul", "2"],
    ["gen-lp12-0-04", 9, 9, "Cât se pierde din telomere la fiecare ciclu celular", "25–200 pb"],
    ["gen-lp12-0-05", 9, 9, "Lungimea critică a telomerelor, sub care celula nu se mai divide", "1,5 kb"],
    ["gen-lp12-0-07", 9, 9, "Anomaliile structurale produse de pierderea telomerelor prin rupturi", "cromozom inelar, cromozom dicentric"],
    ["gen-lp12-0-08", 9, 9, "Unde se reactivează telomeraza după naștere", "celulele stem din măduva osoasă, tumorile"],
    ["gen-lp12-1-09", 10, 10, "Cromozomii telocentrici, în cariotipul uman normal", "nu există"],
    ["gen-lp12-4-01", 11, 11, "Etapele interfazei, în ordine", "G1, S, G2"],
    ["gen-lp12-4-02", 11, 11, "Faza în care au loc schimburile între cromatidele surori (SCE)", "S"],
    ["gen-lp12-5a-03", 13, 13, "Câte cromatide are fiecare cromozom în profaza mitozei", "2 (bicromatidic)"],
    ["gen-lp12-5a-05", 14, 14, "Cum migrează cromatidele surori spre poli, în anafaza mitozei", "cu viteză egală"],
    ["gen-lp12-5b-01", 15, 15, "Câte tipuri de mitoză există, după celulele fiice", "4"],
    ["gen-lp12-6a-02", 15, 15, "Celulele rezultate din nondisjuncția cromatidiană în mitoză", "2n + 1, 2n − 1"],
    ["gen-lp12-6a-03", 15, 15, "Celulele rezultate din întârzierea anafazică în mitoză", "2n, 2n − 1"],
    ["gen-lp12-6a-05", 15, 15, "Factorul nociv evidențiat în special de testul micronucleilor", "radiațiile ionizante"],
    ["gen-lp12-6b-01", 16, 16, "Tipul morfologic al izocromozomilor", "perfect metacentrici"],
    ["gen-lp12-6b-02", 16, 16, "Notația izocromozomului pentru brațul lung", "i(q)"],
    ["gen-lp12-6b-03", 16, 16, "Ce dă un gamet cu izocromozom în zigot", "trisomie parțială, monosomie parțială"],
    ["gen-lp12-6b-04", 16, 16, "Celula rezultată din endomitoză", "4n, monocromatidici"],
    ["gen-lp12-6b-05", 16, 16, "Procesul fiziologic în care apare endomitoza", "regenerarea"],
    ["gen-lp12-6b-06", 16, 16, "Cauza mitozei multipolare", "diviziunea multiplă a centrozomului"],
    ["gen-lp12-9-02", 17, 17, "Faza în care are loc dansul cromozomilor", "anafaza I"],
    ["gen-lp12-9-03", 17, 17, "Celulele de la sfârșitul telofazei I", "n = 23, bicromatidici"],
    ["gen-lp12-9-05", 17, 17, "Ce lipsește între meioza I și meioza II", "interfaza (sinteza de ADN)"],
    ["gen-lp12-9-07", 17, 17, "Câte celule rezultă la sfârșitul meiozei II", "4"],
    ["gen-lp12-10-01", 17, 17, "Când începe gametogeneza masculină", "la pubertate"],
    ["gen-lp12-10-02", 17, 17, "Când începe gametogeneza feminină", "în viața intrauterină"],
    ["gen-lp12-10-03", 17, 17, "Câte spermatide dă o meioză la bărbat", "4"],
    ["gen-lp12-10-05", 17, 17, "Tipul de risc genetic la gametogeneza masculină", "genic (erori de copiere)"],
    ["gen-lp12-10-07", 17, 17, "Formula androspermatozoidului", "23,Y"],
    ["gen-lp12-10-08", 17, 17, "Continuitatea gametogenezei feminine", "discontinuă, până la menopauză"],
    ["gen-lp12-10-04", 18, 18, "Câți globuli polari rezultă, alături de ovul, într-un ciclu", "3"],
    ["gen-lp12-10-06", 18, 18, "Tipul de risc genetic la gametogeneza feminină", "cromozomial (erori de distribuție)"],
    ["gen-lp12-11b-01", 18, 18, "Formula zigotului", "46,XX sau 46,XY"],
    ["gen-lp12-11b-02", 18, 18, "Momentul în care se stabilește sexul genetic", "la fecundare"],
    ["gen-lp12-11b-03", 18, 18, "La naștere, ce sex predomină", "masculin"],
    ["gen-lp12-11b-04", 18, 18, "La vârste înaintate, ce sex predomină", "feminin"],
    ["gen-lp12-11a-02", 18, 18, "Ce produce crossing over-ul inegal", "deleții, duplicații"],
    ["gen-lp12-5a-01", 13, 14, "Fazele mitozei, în ordine", "profaza, metafaza, anafaza, telofaza"],
    ["gen-lp12-7-01", 16, 17, "Etapele profazei I, în ordine", "leptoten, zigoten, pahiten, diploten, diakineză"]
  ].map(([id, de, la, q, a]) => [id, {de, la, q, a}]));

  function trimiteri(d, carte) {
    const autor = norm(carte.autor_scurt || String(carte.autor || "").split(/[,;]/)[0].trim().split(/\s+/).pop());
    const an = String(carte.an || ""), pagini = new Set();
    for (const fragment of String(d.sursa || "").split(";")) {
      const m = /\bpp?\.\s*(\d+)(?:\s*[-–—]\s*(\d+))?/i.exec(fragment);
      if (!m) continue;
      const prefix = norm(fragment.slice(0, m.index)).split(/[^\p{L}\d]+/u);
      if (!autor || !prefix.includes(autor) || !an || !prefix.includes(an)) continue;
      const de = +m[1], la = +(m[2] || de);
      if (de < 1 || la < de || la - de > 500) continue;
      for (let p = de; p <= la; p++) pagini.add(p);
    }
    const r = repere.get(d.id);
    if (!d.sursa && carte.id === "pascanu2005" && r && r.q === d.intrebare && r.a === d.raspuns)
      for (let p = r.de; p <= r.la; p++) pagini.add(p);
    return [...pagini].sort((a,b) => a-b);
  }
  function capitole(rg, carte) {
    return [...rg.sect.values()].filter(s => !s.parinte && s.sursa === carte.id && s.pagina_de > 0)
      .sort((a,b) => a.pagina_de - b.pagina_de);
  }
  function paginiAlese(caps, selectie = {}) {
    const pagini = new Map();
    for (const c of caps) {
      if (selectie.capitole?.length && !selectie.capitole.includes(c.id)) continue;
      for (let p = c.pagina_de; p <= (c.pagina_la ?? c.pagina_de); p++) {
        if ((selectie.de && p < selectie.de) || (selectie.la && p > selectie.la)) continue;
        pagini.set(p,c);
      }
    }
    return pagini;
  }
  function intervale(pagini) {
    const iesire = [];
    for (const p of [...new Set(pagini)].sort((a,b) => a-b)) {
      const ultim = iesire[iesire.length-1];
      if (ultim && ultim.la+1 === p) ultim.la = p;
      else iesire.push({de:p,la:p});
    }
    return iesire.map(({de,la}) => de === la ? de : de + "–" + la).join(", ");
  }
  function tema(it, materie, e) {
    const modul = it.module.find(x => x.materie === materie) || it.module[0];
    const titlu = String(modul?.titlu || it.d.titlu_modul || "").replace(/\s*(?:— (?:memorare|premisă)|\(parcurse înainte\))$/i,"").trim();
    // Se păstrează subiectul din cuprins. Pentru module cu titlu foarte larg folosim termenul legat.
    const scurt = titlu.split(/[:;]/)[0].trim();
    if (!scurt || scurt.length > 65 || /^(mutațiile|genotipul|nomenclatura|elementele obligatorii ale cromozomului)$/i.test(scurt)) return dn(e);
    return scurt;
  }
  // Filtre suplimentare, fără categorie implicită. Nici o virgulă nu transformă un răspuns într-o enumerare.
  function filtru(d) {
    const a = String(d.raspuns).trim(), q = norm(d.intrebare);
    if (d.tip === "ordine" && /\b(?:fazele|etapele|etape|etapelor|evenimentelor|operatiile)\b/.test(q)) return "Etape";
    if (/^\d{2},[XY]/.test(a) && /\bcariotip/.test(q)) return "Cariotipuri";
    if (d.tip === "formula" && /[=\/×÷]|nr\. [XY]/.test(a) && !/\b(?:cariotip|mozaic|frecventa)\w*/.test(q)) return "Formule de calcul";
    if (d.tip !== "valoare") return "";
    if (/^(?:1[5-9]|20)\d\d$/.test(a) && /\b(?:an|anul|cand|data)\b/.test(q)) return "Ani";
    if (/\d\s*%/.test(a)) return "Procente";
    if (/\d\s*(?:de )?(?:ore?|oră|minute?|secunde?|zile|săptămâni|luni|ani)\b/i.test(a)) return "Durate și vârste";
    return "";
  }

  function continut({rg, carte, selectie, materie, elemente, date, parti, exclus}) {
    const file = Object.fromEntries(Object.keys(FILE).map(k=>[k,[]]));
    const pagini = carte ? paginiAlese(capitole(rg,carte), selectie) : new Map();
    const legaturi = new Map(), index = new Map(), intrebari = new Map();
    const adaugaReper = (id,p) => {
      if (!legaturi.has(id)) legaturi.set(id,new Set());
      legaturi.get(id).add(p);
    };
    if (carte) for (const c of rg.cer.values()) {
      if (c.element && rg.sect.get(c.sectiune)?.sursa === carte.id && pagini.has(c.pagina)) adaugaReper(c.element,c.pagina);
    }
    const surse = d => carte ? trimiteri(d,carte).filter(p => pagini.has(p)) : [];
    const vazute = new Set();
    for (const it of date) {
      if (!it.materii.has(materie) || exclus(it.key)) continue;
      const e = elemente.get(it.leg);
      if (!e || exclus(e.id)) continue;
      const d = it.d, pag = surse(d);
      if (carte && !pag.length) continue;
      const cheie = JSON.stringify([it.leg,d.intrebare.trim(),String(d.raspuns).trim()]);
      if (vazute.has(cheie)) continue;
      vazute.add(cheie);
      for (const p of pag) adaugaReper(e.id,p);
      const grupa = tema(it,materie,e);
      const r = {e, it, pag, grupa, filtru:filtru(d), key:it.key, lot:e.lot,
        cautare:norm([dn(e),e.element,grupa,d.intrebare,d.raspuns,...(e.sinonime || [])].join(" "))};
      file.teme.push(r);
      if (!intrebari.has(e.id)) intrebari.set(e.id,[]);
      intrebari.get(e.id).push(it);
    }
    for (const e of elemente.values()) {
      if (exclus(e.id)) continue;
      const directe = surse(e), repere = [...(legaturi.get(e.id) || [])].sort((a,b)=>a-b);
      if (carte && !directe.length && !repere.length) continue;
      const pag = directe.length ? directe : repere;
      const grupa = e.tip === "capcana" ? "Termeni de diferențiat" : e.categorie || e.subtip || "";
      const r = {e,lot:e.lot,pag,indirect:!directe.length,grupa,key:e.id,
        cautare:norm([e.element,dn(e),...(e.sinonime || []),grupa].join(" "))};
      index.set(e.id,r);
      file.toate.push({...r,cautare:r.cautare+" "+norm([e.glosa,e.sens,e.definitie].join(" "))});
      if (isTN(e) && hasFisa(e) && e.definitie)
        file.definitii.push({...r,cautare:r.cautare+" "+norm(e.definitie)});
      if (isTN(e) && e.lexic !== false && e.forma_lunga)
        file.abrevieri.push({...r,key:"fl:"+e.id,grupa:"",cautare:norm(abrText(e))});
    }
    // Piesele se citesc și după ce au fost învățate. Paginile sunt ale cuvintelor, nu ale etimologiei.
    const radacini = new Map();
    for (const r of index.values()) {
      for (const e of (r.e.tip === "parte" ? [r.e] : parti[r.e.id] || [])) {
        if (exclus(e.id) || !hasFisa(e)) continue;
        if (!radacini.has(e.id)) radacini.set(e.id,{e,key:e.id,lot:e.lot,pag:[],grupa:e.subtip || "",exemple:[],indirect:true});
        const piesa = radacini.get(e.id);
        piesa.pag.push(...r.pag);
        if (e !== r.e) piesa.exemple.push(dn(r.e));
      }
    }
    for (const r of radacini.values()) {
      r.pag = [...new Set(r.pag)].sort((a,b)=>a-b);
      r.cautare = norm([r.e.element,r.e.glosa,...r.exemple].join(" "));
      file.parti.push(r);
    }
    for (const f of ["parti","abrevieri"]) file[f].sort((a,b)=>a.e.element.localeCompare(b.e.element,"ro"));
    const prima = r => r.pag[0] || Infinity;
    const ordine = new Map();
    for (const r of file.teme) ordine.set(r.grupa,Math.min(prima(r),ordine.get(r.grupa) ?? Infinity));
    file.teme.sort((a,b)=>ordine.get(a.grupa)-ordine.get(b.grupa) || a.grupa.localeCompare(b.grupa,"ro") || prima(a)-prima(b) || a.e.element.localeCompare(b.e.element,"ro"));
    file.definitii.sort((a,b)=>prima(a)-prima(b));
    return {file,pagini,intrebari};
  }
  function abrText(e) { return [abreviere(e),e.element,e.forma_lunga].join(" "); }
  globalThis.cognitoLectura = Object.freeze({FILE,trimiteri,capitole,paginiAlese,intervale,continut,tema,filtru});
})();

