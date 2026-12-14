#!/usr/bin/env python3
"""Cele trei variante de organizare pentru Tyto nou (sarcina 262): A.html, B.html, C.html și index.html.

    python3 genereaza.py /tmp/copie

`/tmp/copie` e o copie a datelor: fie un folder Cognito copiat (cu Sistem/), fie direct un folder cu
cognito.db, registru_apis.json, date.json și lexic.json. Scriptul doar citește copia (baza e deschisă
read-only) și refuză folderul real Sistem/. Fiecare variantă iese ca un singur fișier HTML static, cu
datele, fonturile (din ../../fonturi) și codul puse înăuntru, ca să meargă deschis direct, fără rețea.
Sursele variantelor stau în sabloane/: comun.css și comun.js (datele, socotelile, grila, caseta,
dicționarul), apoi câte un A/B/C.css, .html și .js (organizarea proprie a fiecărei variante).
"""
import base64
import datetime
import json
import pathlib
import re
import sqlite3
import sys

AICI = pathlib.Path(__file__).resolve().parent
SAB = AICI / "sabloane"
FONTURI = AICI.parent.parent / "fonturi"
REAL = (pathlib.Path.home() / "Desktop" / "Medicina" / "Cognito" / "Sistem").resolve()

# Sursa din bază nu are materie; legătura o ține bibliografia (profilurile „Genetică…”) și dicționarul.
MATERIE_SURSA = {"pascanu2005": "Genetică medicală"}
SCURT_SURSA = {"pascanu2005": "Pașcanu 2005"}
FONTURI_ALESE = [  # doar ce folosește interfața: latin și latin-ext, drept
    ("Manrope", 400), ("Manrope", 500), ("Manrope", 600),
    ("Atkinson Hyperlegible", 400), ("Atkinson Hyperlegible", 700),
    ("Cormorant Garamond", 500), ("Cormorant Garamond", 600),
]


def dosar_date(arg):
    d = pathlib.Path(arg).expanduser().resolve()
    if (d / "Sistem").is_dir():
        d = d / "Sistem"
    if d == REAL:
        sys.exit("Dă o copie a datelor (de exemplu în /tmp), nu Sistem/ real.")
    for f in ("cognito.db", "registru_apis.json", "date.json", "lexic.json"):
        if not (d / f).exists():
            sys.exit(f"Lipsește {f} din {d}")
    return d


def roman(n):
    v = [(10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")]
    r = ""
    for k, s in v:
        while n >= k:
            r += s
            n -= k
    return r


def date_din(d):
    db = sqlite3.connect(f"file:{d / 'cognito.db'}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    q = lambda s, *p: [dict(r) for r in db.execute(s, p)]

    surse = q("SELECT id, autor, titlu, an, fel, are_text FROM surse ORDER BY id")
    for s in surse:
        s["materie"] = MATERIE_SURSA.get(s["id"], "Fără materie")
        s["scurt"] = SCURT_SURSA.get(s["id"], s["titlu"])
    sectiuni = q("SELECT id, sursa, parinte, titlu, pagina_de AS de, pagina_la AS la, ordine FROM sectiuni")
    sec = {s["id"]: s for s in sectiuni}

    def capitol(sid):
        s = sec[sid]
        while s["parinte"]:
            s = sec[s["parinte"]]
        return s["id"]

    for s in sectiuni:
        s["cap"] = capitol(s["id"])
    caps = sorted([s for s in sectiuni if not s["parinte"]], key=lambda s: (s["sursa"], s["de"], s["ordine"]))
    for k, s in enumerate([c for c in caps if c["sursa"] == "pascanu2005"], 1):
        s["nr"] = roman(k)
        s["scurt"] = re.sub(r"^Capitolul [IVXLC]+\.\s*", "", s["titlu"])

    citite = {r["cerinta"] for r in q("SELECT cerinta FROM citiri")}
    ranguri = {}
    for r in q("SELECT cerinta, rang, itemi, testata, verificata, confirmata FROM cerinte_ranguri"):
        ranguri.setdefault(r["cerinta"], {})[r["rang"]] = [r["itemi"], r["testata"], r["verificata"], r["confirmata"]]
    cerinte = []
    for c in q("SELECT id, sectiune, pagina, text, tip, element FROM cerinte WHERE exclusa IS NULL ORDER BY pagina, ordine"):
        cerinte.append({"id": c["id"], "s": c["sectiune"], "cap": capitol(c["sectiune"]), "p": c["pagina"], "t": c["text"],
                        "tip": c["tip"], "el": c["element"], "cit": c["id"] in citite, "r": ranguri.get(c["id"], {})})

    cer_item = {}
    for r in q("SELECT item, cerinta FROM item_cerinte"):
        cer_item.setdefault(r["item"], []).append(r["cerinta"])
    stari = {r["item"]: r for r in q("SELECT s.item, s.verificat_o_data, s.confirmat_la_revenire, s.greseli, s.ultima_incercare "
                                      "FROM stari s JOIN itemi i ON i.id = s.item AND i.revizie = s.revizie")}
    itemi = []
    for i in q("SELECT id, rang, familie FROM itemi WHERE stare = 'verificat' AND inlocuit_de IS NULL ORDER BY id"):
        st = stari.get(i["id"]) or {}
        itemi.append({"id": i["id"], "rang": i["rang"][0], "semn": i["rang"].endswith("!"), "cer": cer_item.get(i["id"], [i["familie"]]),
                      "vod": st.get("verificat_o_data"), "crv": st.get("confirmat_la_revenire"), "gres": st.get("greseli", 0),
                      "ult": st.get("ultima_incercare")})
    incercari = q("SELECT x.item, x.rang, x.verdict, x.data, x.in_scor, x.timp_ms FROM incercari x ORDER BY x.data")

    profiluri = []
    for p in q("SELECT id, nume FROM profiluri ORDER BY creat"):
        cer = [r["cerinta"] for r in q("SELECT cerinta FROM profil_cerinte WHERE profil = ?", p["id"])]
        profiluri.append({"id": p["id"], "nume": p["nume"], "n": len(cer),
                          "capitole": sorted({capitol(c["s"]) for c in cerinte if c["id"] in set(cer)})})

    runda = None
    for r in q("SELECT continut, modificat FROM runde WHERE tip = 'grile'"):
        c = json.loads(r["continut"])
        runda = {"profil": (c.get("profil") or {}).get("nume"), "profil_id": (c.get("profil") or {}).get("id"),
                 "i": c.get("i", 0), "n": len(c.get("itemi", [])), "raspunse": len(c.get("raspunsuri", {}) or {}),
                 "modificat": r["modificat"], "nr": c.get("nr")}

    # grilele pentru ecranul de probă: cele pe care Andrei le-a greșit cel puțin o dată și au explicație
    gres = q("SELECT DISTINCT item FROM incercari WHERE verdict = 'gresit'")
    alese = []
    for g in gres:
        i = q("SELECT i.id, i.rang, i.enunt, i.pas_decisiv, i.familie, e.de_ce, e.capcana FROM itemi i JOIN explicatii e "
              "ON e.item = i.id AND e.revizie_item = i.revizie WHERE i.id = ? AND i.stare = 'verificat'", g["item"])
        if i:
            alese.append(i[0])
    alese.sort(key=lambda i: ("SABCD".index(i["rang"][0]), i["id"]))
    alese = (alese[:2] + sorted(alese[2:], key=lambda i: i["id"]))[:6]
    alese.sort(key=lambda i: i["id"])
    grile = []
    for i in alese:
        var = q("SELECT litera, text, corecta, justificare, pagina FROM variante WHERE item = ? ORDER BY litera", i["id"])
        istoric = q("SELECT verdict, data FROM incercari WHERE item = ? ORDER BY data", i["id"])
        cer = next((c for c in cerinte if c["id"] == i["familie"]), None)
        grile.append({"id": i["id"], "rang": i["rang"], "enunt": i["enunt"], "pas": i["pas_decisiv"], "de_ce": i["de_ce"],
                      "capcana": i["capcana"], "cer": cer["id"] if cer else None, "istoric": istoric,
                      "variante": [{"l": v["litera"], "t": v["text"], "ok": bool(v["corecta"]), "j": v["justificare"], "p": v["pagina"]} for v in var]})
    db.close()

    pag_cap = [(c["de"], c["la"], c["id"]) for c in caps if c["sursa"] == "pascanu2005"]

    def cap_din_pagina(text):
        m = re.search(r"Pa[sș]canu[^,]*,\s*p\.\s*(\d+)", text or "")
        if not m:
            return None
        p = int(m.group(1))
        return next((c for de, la, c in pag_cap if de <= p <= la), None)

    reg = json.loads((d / "registru_apis.json").read_text())
    cap_el = {}
    for c in cerinte:
        if c["el"]:
            cap_el.setdefault(c["el"], c["cap"])
    dictionar = []
    for e in reg["elemente"]:
        x = {k: e[k] for k in ("id", "element", "tip", "materie", "sens", "glosa", "definitie", "descompunere", "origine", "subtip",
                                "categorie", "clasa", "forma_lunga", "sinonime", "sursa", "lot") if e.get(k)}
        x["cap"] = cap_din_pagina(e.get("sursa")) or cap_el.get(e["id"])
        dictionar.append(x)

    banca = json.loads((d / "date.json").read_text())["banci"]
    date_ex, module = [], {}
    for b in banca:
        module.update({k: v for k, v in (b.get("module") or {}).items()})
        for it in b["itemi"]:
            date_ex.append({"id": it["id"], "materie": b["materie"], "modul": it.get("modul"), "tm": it.get("titlu_modul"), "tip": it["tip"],
                            "q": it["intrebare"], "a": it["raspuns"], "ctx": it.get("context"), "leg": it.get("leg"),
                            "sursa": it.get("sursa"), "cap": cap_din_pagina(it.get("sursa"))})

    lex = json.loads((d / "lexic.json").read_text())
    progres_lexic = {k: {"tr": v.get("treapta"), "st": bool(v.get("stapanit")), "ult": v.get("ultima"), "ex": bool(v.get("exclus"))}
                     for k, v in lex["elemente"].items()}
    istoric = [{"m": h["moment"], "mod": h["mod_lexic"], "mat": h["materie"], "int": h["intindere"], "n": h["t3_total"], "ok": h["t3_corecte"]}
               for h in lex.get("istoric", [])]
    rl = (lex.get("tyto_app") or {}).get("runda")
    runda_lexic = {"mod": rl["test"]["mod"], "n": rl["numar"], "i": rl["i"]} if rl else None

    activ = next((p for p in profiluri if runda and p["id"] == runda["profil_id"]), profiluri[0] if profiluri else None)
    return {
        "generat": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), "azi": datetime.date.today().isoformat(),
        "surse": surse, "sectiuni": sectiuni, "cerinte": cerinte, "itemi": itemi, "incercari": incercari,
        "profiluri": profiluri, "activ": activ["capitole"] if activ else [], "runda": runda, "grile": grile,
        "dictionar": dictionar, "date": date_ex, "module": module, "lexic": progres_lexic, "istoric": istoric, "rundaLexic": runda_lexic,
    }


def fonturi_css():
    css = (FONTURI / "nou.css").read_text()
    out = []
    for bloc in re.findall(r"@font-face\s*\{[^}]*\}", css):
        fam = re.search(r"font-family:\s*'([^']+)'", bloc).group(1)
        w = int(re.search(r"font-weight:\s*(\d+)", bloc).group(1))
        stil = re.search(r"font-style:\s*(\w+)", bloc).group(1)
        f = re.search(r"url\(([^)]+)\)", bloc).group(1)
        if stil != "normal" or (fam, w) not in FONTURI_ALESE or not re.search(r"-latin(-ext)?-", f):
            continue
        b64 = base64.b64encode((FONTURI / f).read_bytes()).decode()
        out.append(bloc.replace(f"url({f})", f"url(data:font/woff2;base64,{b64})"))
    return "\n".join(out)


def json_in_html(o):
    return json.dumps(o, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


VARIANTE = {
    "A": ("Tabloul", "Totul pe un ecran, în plăci: deschizi și vezi dintr-o privire ce poți face, unde ai rămas și cum stai."),
    "B": ("Raftul", "Întâi alegi ce (raftul cu bibliografia rămâne mereu în stânga), apoi tot ecranul lucrează doar pe alegerea ta."),
    "C": ("Cele trei uși", "Start e un lansator după verb: Testează, Citește, Analizează; fiecare ușă duce într-un ecran construit doar pentru ea."),
}


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    d = dosar_date(sys.argv[1])
    date = date_din(d)
    fonturi = fonturi_css()
    comun_css, comun_js = (SAB / "comun.css").read_text(), (SAB / "comun.js").read_text()
    for v, (nume, _) in VARIANTE.items():
        html = (SAB / f"{v}.html").read_text()
        html = (html.replace("/*FONTURI*/", fonturi).replace("/*COMUN_CSS*/", comun_css).replace("/*CSS*/", (SAB / f"{v}.css").read_text())
                .replace("/*DATE*/", json_in_html(date)).replace("/*COMUN_JS*/", comun_js).replace("/*JS*/", (SAB / f"{v}.js").read_text()))
        (AICI / f"{v}.html").write_text(html)
        print(f"{v}.html  {len(html) // 1024} KB  ({nume})")
    idx = (SAB / "index.html").read_text().replace("/*FONTURI*/", fonturi).replace("/*COMUN_CSS*/", comun_css)
    idx = idx.replace("<!--VARIANTE-->", "\n".join(
        f'<a class="var" href="{v}.html"><span class="lit">{v}</span><span><b>{n}</b><br>{esc(t)}</span></a>' for v, (n, t) in VARIANTE.items()))
    idx = idx.replace("<!--GENERAT-->", f"Date din copia {esc(str(d))}, {date['generat']}.")
    (AICI / "index.html").write_text(idx)
    print("index.html")


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


if __name__ == "__main__":
    main()
