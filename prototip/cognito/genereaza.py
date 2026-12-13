#!/usr/bin/env python3
"""Prototipul aplicației Cognito (sarcinile 263 și 264): face index.html din sursele de aici și din datele reale.

    python3 genereaza.py /tmp/copie [/tmp/copie/tablou.json]

`/tmp/copie` e o copie a datelor: un folder cu Sistem/ (cognito.db, registru_apis.json, date.json, lexic.json și,
dacă există, incercari.jsonl) sau chiar acel Sistem/. Al doilea argument e o copie a tabloului coadei
(Atelier/Echipa/Coada/stare/tablou.json), pentru uzura agenților; implicit `tablou.json` din copie.
Scriptul doar citește (baza e deschisă read-only) și refuză folderul real Sistem/.
Sursele paginii: sablon.html, stil.css, app.js. Fonturile vin din ../../fonturi, decorul din ../decor (după nume;
când un fișier lipsește, pagina folosește fundalul desenat în CSS). Plăcile materiilor primesc materie-<nume>.png
doar dacă fișierul există acum în ../decor (altfel rămâne inițiala, fără cerere spre un fișier care lipsește). Biblioteca e doar listată (nume de fișiere).
"""
import datetime
import json
import pathlib
import re
import sqlite3
import sys

AICI = pathlib.Path(__file__).resolve().parent
REAL = (pathlib.Path.home() / "Desktop" / "Medicina" / "Cognito" / "Sistem").resolve()
BIBLIOTECA = pathlib.Path.home() / "Desktop" / "Medicina" / "Biblioteca" / "Anul II"
# calea relativă din prototip/cognito/ până la Biblioteca/ (Tyto-nou și Biblioteca stau amândouă în Medicina/)
BIBLIOTECA_REL = "../../../Biblioteca/Anul II"
DECOR = AICI.parent / "decor"

# Cele 8 materii din Biblioteca/Anul II: dosarul, numele afișat, numele din dicționar/Lexic, imaginea de decor.
MATERII = [
    ("Genetica", "Genetică", "Genetică medicală"),
    ("Farmacologie", "Farmacologie", "Farmacologie"),
    ("Fiziologie", "Fiziologie", None),
    ("Fiziopatologie", "Fiziopatologie", None),
    ("Histologie", "Histologie", None),
    ("Microbiologie", "Microbiologie", None),
    ("Embriologie", "Embriologie", None),
    ("Anatopatologie", "Anatomie patologică", None),
]
# Baza nu ține materia sursei: legătura o dau profilurile („Genetică…”) și dosarul PDF-ului din Bibliotecă.
MATERIE_SURSA = {"pascanu2005": "Genetica"}
SCURT_SURSA = {"pascanu2005": "Pașcanu 2005"}
PDF_SURSA = {"pascanu2005": "Genetica/Pascanu 2005 - Aplicatii practice in genetica umana.pdf"}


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
    r = ""
    for k, s in [(10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")]:
        while n >= k:
            r += s
            n -= k
    return r


def biblioteca():
    """Doar numele fișierelor din fiecare materie (fără ~$ și fișiere ascunse)."""
    out = {}
    for dosar, _, _ in MATERII:
        d = BIBLIOTECA / dosar
        fis = []
        if d.is_dir():
            for f in sorted(d.rglob("*")):
                if f.is_file() and not f.name.startswith(("~$", ".")):
                    fis.append(str(f.relative_to(d)))
        out[dosar] = fis
    return out


def date_baza(d):
    db = sqlite3.connect(f"file:{d / 'cognito.db'}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    q = lambda s, *p: [dict(r) for r in db.execute(s, p)]

    surse = []
    for s in q("SELECT id, autor, titlu, an FROM surse ORDER BY id"):
        s["materie"] = MATERIE_SURSA.get(s["id"])
        s["scurt"] = SCURT_SURSA.get(s["id"], s["titlu"])
        pdf = PDF_SURSA.get(s["id"])
        s["pdf"] = f"{BIBLIOTECA_REL}/{pdf}" if pdf and (BIBLIOTECA / pdf).exists() else None
        surse.append(s)

    sec = {s["id"]: s for s in q("SELECT id, sursa, parinte, titlu, pagina_de, pagina_la, decalaj_pdf, ordine FROM sectiuni")}

    def capitol(sid):
        s = sec[sid]
        while s["parinte"]:
            s = sec[s["parinte"]]
        return s["id"]

    capitole = []
    for sursa in {s["sursa"] for s in sec.values()}:
        caps = sorted([s for s in sec.values() if not s["parinte"] and s["sursa"] == sursa], key=lambda s: (s["pagina_de"], s["ordine"]))
        for k, c in enumerate(caps, 1):
            capitole.append({"id": c["id"], "sursa": sursa, "nr": roman(k), "k": k,
                             "titlu": re.sub(r"^Capitolul [IVXLC]+\.\s*", "", c["titlu"]),
                             "de": c["pagina_de"], "la": c["pagina_la"], "dec": c["decalaj_pdf"] or 0})
    capitole.sort(key=lambda c: (c["sursa"], c["k"]))

    ranguri = {}
    for r in q("SELECT cerinta, rang, itemi, testata, verificata, confirmata FROM cerinte_ranguri"):
        ranguri.setdefault(r["cerinta"], {})[r["rang"]] = [r["itemi"], r["testata"], r["verificata"], r["confirmata"]]
    citite = {r["cerinta"] for r in q("SELECT cerinta FROM citiri")}
    cerinte = [{"id": c["id"], "cap": capitol(c["sectiune"]), "p": c["pagina"], "t": c["text"], "el": c["element"],
                "cit": c["id"] in citite, "r": ranguri.get(c["id"], {})}
               for c in q("SELECT id, sectiune, pagina, text, element FROM cerinte WHERE exclusa IS NULL ORDER BY pagina, ordine")]
    cer_cap = {c["id"]: c["cap"] for c in cerinte}

    cer_item = {}
    for r in q("SELECT item, cerinta FROM item_cerinte"):
        cer_item.setdefault(r["item"], []).append(r["cerinta"])
    stari = {r["item"]: r for r in q("SELECT s.item, s.verificat_o_data, s.confirmat_la_revenire, s.greseli, s.ultima_incercare "
                                      "FROM stari s JOIN itemi i ON i.id = s.item AND i.revizie = s.revizie")}
    expl = {r["item"]: r for r in q("SELECT e.item, e.de_ce, e.capcana FROM explicatii e JOIN itemi i ON i.id = e.item "
                                     "AND i.revizie = e.revizie_item")}
    var = {}
    for v in q("SELECT item, litera, text, corecta, justificare, pagina FROM variante ORDER BY item, litera"):
        var.setdefault(v["item"], []).append({"l": v["litera"], "t": v["text"], "ok": bool(v["corecta"]), "j": v["justificare"], "p": v["pagina"]})
    grile = []
    for i in q("SELECT id, rang, familie, enunt, revizie FROM itemi WHERE tip = 'grila' AND stare = 'verificat' "
               "AND inlocuit_de IS NULL ORDER BY id"):
        st, e = stari.get(i["id"]) or {}, expl.get(i["id"]) or {}
        cer = cer_item.get(i["id"], [i["familie"]])
        grile.append({"id": i["id"], "rang": i["rang"][0], "semn": i["rang"].endswith("!"), "cap": cer_cap.get(i["familie"]),
                      "sursa": sec[cer_cap[i["familie"]]]["sursa"] if i["familie"] in cer_cap else None,
                      "cer": cer, "enunt": i["enunt"], "rev": i["revizie"], "var": var.get(i["id"], []),
                      "de_ce": e.get("de_ce"), "capcana": e.get("capcana"),
                      "vod": st.get("verificat_o_data"), "crv": st.get("confirmat_la_revenire"), "gres": st.get("greseli", 0),
                      "ult": st.get("ultima_incercare")})

    incercari = []
    for x in q("SELECT item, rang, verdict, data, in_scor, revizie, raspuns, timp_ms FROM incercari WHERE mod = 'grile' ORDER BY data"):
        try:
            bif = json.loads(x["raspuns"]).get("bifate", [])
        except (ValueError, AttributeError):
            bif = []
        incercari.append({"item": x["item"], "rang": (x["rang"] or "?")[0], "v": x["verdict"], "data": x["data"],
                          "scor": bool(x["in_scor"]), "rev": x["revizie"], "bif": bif, "ms": x["timp_ms"]})

    profiluri = [{"id": p["id"], "nume": p["nume"],
                  "cer": [r["cerinta"] for r in q("SELECT cerinta FROM profil_cerinte WHERE profil = ?", p["id"])]}
                 for p in q("SELECT id, nume FROM profiluri ORDER BY creat")]

    runda = None
    for r in q("SELECT continut, modificat FROM runde WHERE tip = 'grile'"):
        c = json.loads(r["continut"])
        runda = {"profil": (c.get("profil") or {}).get("nume"), "i": c.get("i", 0), "modificat": r["modificat"],
                 "itemi": [{"item": x["item"], "ordine": x.get("ordine")} for x in c.get("itemi", [])],
                 "raspunsuri": {k: {"bif": v.get("bifate", []), "v": v.get("verdict")} for k, v in (c.get("raspunsuri") or {}).items()}}
    db.close()
    return {"surse": surse, "capitole": capitole, "cerinte": cerinte, "grile": grile, "incercari": incercari,
            "profiluri": profiluri, "runda": runda}


def date_lexic(d):
    reg = json.loads((d / "registru_apis.json").read_text())
    campuri = ("id", "element", "tip", "materie", "sens", "glosa", "definitie", "descompunere", "origine", "subtip",
               "categorie", "clasa", "forma_lunga", "sinonime", "sursa")
    dictionar = [{k: e[k] for k in campuri if e.get(k)} for e in reg["elemente"]]
    mat_el = {e["id"]: e.get("materie") for e in reg["elemente"]}
    banca = json.loads((d / "date.json").read_text())["banci"]
    for b in banca:
        for it in b["itemi"]:
            mat_el["date:" + it["id"]] = b["materie"]

    lex = json.loads((d / "lexic.json").read_text())
    stapanite, in_lexic = {}, {}
    for k, v in lex["elemente"].items():
        if v.get("exclus"):
            continue
        m = mat_el.get(k)
        if not m:
            continue
        in_lexic[m] = in_lexic.get(m, 0) + 1
        if v.get("stapanit"):
            stapanite[m] = stapanite.get(m, 0) + 1
    rl = (lex.get("tyto_app") or {}).get("runda")
    runda_lexic = {"mod": rl["test"]["mod"], "n": rl["numar"], "i": rl["i"]} if rl else None

    incercari = []
    f = d / "incercari.jsonl"
    if f.exists():
        for linie in f.read_text().splitlines():
            if linie.strip():
                x = json.loads(linie)
                incercari.append({"d": x["data"][:10], "v": "corect" if x["verdict"].startswith("corect") else "gresit",
                                  "mod": x.get("mod"), "mat": mat_el.get(x["item"]) or mat_el.get(x["item"].split(":", 1)[-1])})
    zile_istoric = sorted({h["moment"][:10] for h in lex.get("istoric", [])})
    return {"dictionar": dictionar, "lexic": {"stapanite": stapanite, "in_lexic": in_lexic, "runda": runda_lexic,
                                              "incercari": incercari, "zile_istoric": zile_istoric}}


def date_agenti(f):
    if not f or not f.exists():
        return None
    t = json.loads(f.read_text())
    ag = []
    for a in t.get("agenti", []):
        c = a.get("cote") or {}
        ses, sapt = c.get("sesiune"), c.get("saptamana")
        ag.append({"nume": a.get("nume"), "sesiune": ses and ses.get("ramas"), "saptamana": sapt and sapt.get("ramas"),
                   "reset_sesiune": ses and ses.get("reset"), "reset_saptamana": sapt and sapt.get("reset"),
                   "lipsa": c.get("lipsa"), "tokeni_azi": (a.get("tokeni") or {}).get("azi"),
                   "tokeni_7": (a.get("tokeni") or {}).get("sapte_zile"), "acum": (a.get("acum") or {}).get("stare")})
    return {"actualizat": t.get("actualizat"), "agenti": ag}


def placa(materie):
    """Numele imaginii plăcii (materie-genetica.png…), doar dacă fișierul e în ../decor."""
    f = "materie-" + materie.lower() + ".png"
    return f if (DECOR / f).is_file() else None


def json_in_html(o):
    return json.dumps(o, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def main():
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    d = dosar_date(sys.argv[1])
    tablou = pathlib.Path(sys.argv[2]).expanduser() if len(sys.argv) == 3 else d.parent / "tablou.json"
    acum = datetime.datetime.now()
    bib = biblioteca()
    date = {"generat": acum.strftime("%Y-%m-%d %H:%M"), "azi": acum.date().isoformat(), "copie": str(d),
            "materii": [{"id": m, "nume": n, "reg": r, "decor": placa(m), "fisiere": bib[m]} for m, n, r in MATERII],
            **date_baza(d), **date_lexic(d), "agenti": date_agenti(tablou)}
    html = (AICI / "sablon.html").read_text()
    html = (html.replace("/*CSS*/", (AICI / "stil.css").read_text()).replace("/*DATE*/", json_in_html(date))
            .replace("/*JS*/", (AICI / "app.js").read_text()))
    (AICI / "index.html").write_text(html)
    print(f"index.html  {len(html) // 1024} KB · {len(date['grile'])} grile, {len(date['incercari'])} încercări la grile, "
          f"{len(date['lexic']['incercari'])} la Lexic, {len(date['dictionar'])} termeni, agenți: {'da' if date['agenti'] else 'nu'}")


if __name__ == "__main__":
    main()
