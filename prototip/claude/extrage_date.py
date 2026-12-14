#!/usr/bin/env python3
"""Extrage, doar cu citire, datele paginii Acasă din registrul real (Sistem/cognito.db) și le scrie în surse/date-acasa.json.
Stările unei cerințe: stăpânit = un item confirmat la revenire; fragil = ultima încercare greșită; în consolidare = testat, dar
nici confirmat, nici fragil; neînceput = fără încercări. Rulare: COGNITO_ROOT=... python3 extrage_date.py"""
import json, math, os, pathlib, re, sqlite3, datetime as dt

AICI = pathlib.Path(__file__).parent
RADACINA = pathlib.Path(os.environ.get("COGNITO_ROOT", pathlib.Path.home() / "Desktop/Medicina/Cognito"))
DB = RADACINA / "Sistem" / "cognito.db"
VECHI = json.loads((AICI / "surse" / "date-acasa-gpt.json").read_text(encoding="utf-8"))   # benzile, materiile, pdf-ul
SCURT = {"I": "Citogenetică", "II": "Tehnici de evidențiere", "III": "Cariotipul normal", "IV": "Mutații",
         "V": "Sindroame heterozomale", "VI": "Anomalii structurale", "VII": "Nomenclatură", "VIII": "Cromatina sexuală",
         "IX": "Arborele genealogic", "X": "Caractere monogenice", "XI": "Analiza moleculară", "XII": "Screening prenatal",
         "XIII": "Tratament"}
ROMAN = re.compile(r"^Capitolul\s+([IVXLC]+)\.\s*(.*)$")

c = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
cur = c.cursor()

def capitole(sursa):
    q = """
    with cap as (select id, titlu, pagina_de, decalaj_pdf from sectiuni where sursa=? and parinte is null),
     sec as (select s.id sid, coalesce(s.parinte, s.id) cap from sectiuni s where s.sursa=?),
     cer as (select c.id cid, sec.cap from cerinte c join sec on sec.sid=c.sectiune where c.exclusa is null),
     ult as (select i.item, i.verdict from incercari i join (select item, max(data) d from incercari group by item) m
             on m.item=i.item and m.d=i.data),
     st as (select cer.cid, cer.cap,
       max(case when s.confirmat_la_revenire is not null then 1 else 0 end) conf,
       max(case when s.verificat_o_data is not null or s.ultima_incercare is not null then 1 else 0 end) test,
       max(case when ult.verdict is not null and ult.verdict<>'corect' then 1 else 0 end) fragil
       from cer left join item_cerinte ic on ic.cerinta=cer.cid left join itemi it on it.id=ic.item and it.stare='verificat'
       left join stari s on s.item=it.id left join ult on ult.item=it.id group by cer.cid),
     gr as (select sec.cap, count(*) n from itemi it join cerinte ce on ce.id=it.familie join sec on sec.sid=ce.sectiune
            where it.stare='verificat' and it.tip='grila' group by sec.cap)
    select cap.id, cap.titlu, cap.pagina_de, cap.decalaj_pdf, count(st.cid), coalesce(sum(st.test),0), coalesce(sum(st.conf),0),
           coalesce(sum(st.fragil),0), coalesce((select n from gr where gr.cap=cap.id),0)
    from cap left join st on st.cap=cap.id group by cap.id order by cap.pagina_de"""
    out = []
    for cid, titlu, de, decalaj, total, testate, conf, fragil, grile in cur.execute(q, (sursa, sursa)):
        m = ROMAN.match(titlu)
        nr, titlu_scurt = (m.group(1), m.group(2)) if m else ("", titlu)
        out.append({"id": cid, "nr": nr, "titlu": titlu_scurt, "eticheta": SCURT.get(nr, titlu_scurt), "de": de,
                    "paginaPdf": de + (decalaj or 0), "total": total, "testate": testate, "confirmate": conf,
                    "fragile": fragil, "consolidare": max(0, testate - conf - fragil), "grile": grile})
    return out

caps = capitole("pascanu2005")
vechi_reg = {c["nr"]: c["region"] for c in VECHI["capitole"]}
for cp in caps:
    cp["region"] = vechi_reg.get(cp["nr"])

# încercările: rata de reușită și intervalul Wilson 95 %; zilele cu activitate (încercări sau citiri)
n, k = cur.execute("select count(*), sum(verdict='corect') from incercari where in_scor=1").fetchone()
k = k or 0
if n:
    p, z = k / n, 1.96
    den = 1 + z * z / n
    centru = (p + z * z / (2 * n)) / den
    marja = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    estimate = {"rate": p, "low": max(0, centru - marja), "high": min(1, centru + marja), "tested": n}
else:
    estimate = {"rate": None, "low": None, "high": None, "tested": 0}
zile_active = {r[0][:10] for r in cur.execute("select data from incercari union all select data from citiri")}
azi = dt.date.today()
zile = [((azi - dt.timedelta(days=i)).isoformat(), (azi - dt.timedelta(days=i)).isoformat() in zile_active) for i in range(4, -1, -1)]
serie = 0
for d in range(0, 60):
    if (azi - dt.timedelta(days=d)).isoformat() in zile_active:
        serie += 1
    elif d > 0:
        break

# runda începută (grile), dacă există
runda = None
r = cur.execute("select continut, modificat from runde where tip='grile'").fetchone()
if r:
    try:
        j = json.loads(r[0])
        itemi = j.get("itemi") or []
        raspunse = j.get("raspunsuri") or {}
        profil = (j.get("profil") or {}).get("nume")
        runda = {"total": len(itemi), "raspunse": len(raspunse), "curenta": int(j.get("i", 0)) + 1,
                 "gresite": sum(1 for r in raspunse.values() if r.get("verdict") == "gresit"), "profil": profil,
                 "modificat": r[1]}
    except Exception as e:  # conținut necunoscut: îl lăsăm deoparte, fără cifre inventate
        runda = {"eroare": str(e)}

# agenții: din tabloul atelierului, dacă e; altfel rămân cei din proba GPT
agenti = VECHI["agenti"]
tablou = RADACINA.parent / "Atelier" / "Echipa" / "Coada" / "stare" / "tablou.json"
if tablou.exists():
    try:
        t = json.loads(tablou.read_text(encoding="utf-8"))
        agenti = []
        for a in t.get("agenti", []):
            sapt = (a.get("cote") or {}).get("saptamana") or {}
            ramas = sapt.get("ramas")
            agenti.append({"id": a["agent"], "nume": a["nume"].split("/")[0], "cota": None if ramas is None else round(1 - ramas / 100, 3)})
    except Exception:
        pass

# nota Geneticii din lista materiilor vine tot din registru, nu din proba veche
for m in VECHI["materii"]:
    if m["id"] == "Genetica":
        m["nota"] = f"{sum(c['testate'] for c in caps)} / {sum(c['total'] for c in caps)} testate"

date = {
    "carte": "Pașcanu 2005", "sursa": "pascanu2005", "pdf": VECHI["pdf"], "capitole": caps,
    "totalCerinte": sum(c["total"] for c in caps), "totalTestate": sum(c["testate"] for c in caps),
    "totalConfirmate": sum(c["confirmate"] for c in caps), "totalFragile": sum(c["fragile"] for c in caps),
    "estimate": estimate, "zile": zile, "serie": serie, "runda": runda, "agenti": agenti,
    "materii": VECHI["materii"], "cromozom": VECHI["cromozom"],
    "extras": dt.datetime.now().isoformat(timespec="minutes"), "registru": str(DB),
}
(AICI / "surse" / "date-acasa.json").write_text(json.dumps(date, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps({k: date[k] for k in ("totalCerinte", "totalTestate", "totalConfirmate", "totalFragile", "estimate", "zile", "serie", "runda")}, ensure_ascii=False))
