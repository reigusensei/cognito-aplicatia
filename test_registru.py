#!/usr/bin/env python3
"""Testul registrului nou (Sistem/registru.py și Sistem/cognito.db), doar în foldere temporare:
python3 test_registru.py [drumul lui registru.py]   (implicit ../Sistem/registru.py)

Scriptul se copiază într-un folder Cognito temporar și rulează de acolo, ca să nu poată atinge Sistem/ real.
Fiecare rând trebuie să înceapă cu „OK”.
"""
import hashlib
import importlib.util
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

AICI = Path(__file__).resolve().parent
SURSA = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else (AICI.parent / "Sistem" / "registru.py").resolve()
PROBA = json.loads((AICI / "proba_registru.json").read_text(encoding="utf-8"))


def versiune_script():
    spec = importlib.util.spec_from_file_location("registru_versiune", SURSA)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m.VERSIUNE


# revizia GPT, problema 2: o grilă B cu cerințe la p. 22 (în profilul genetica-lp) și la p. 26 (în afara lui)
GRILA_22_26 = {"id": "proba2005:c2:r01:g2", "rang": "B", "tip": "grila", "cerinte": ["proba2005:c2:r01", "proba2005:c2:r02"],
               "familie": "proba2005:c2:r01", "generat_de": "Claude", "enunt": "Despre cariotip și formula de la p. 26:",
               "variante": [{"text": f"Afirmația {k}.", "corecta": k < 2, "justificare": f"Justificarea {k}.", "pagina": 22 if k % 2 else 26} for k in range(5)]}
REAL = (AICI.parent / "Sistem").resolve()
rezultate = []


def ok(nume, cond, info=""):
    info = " | ".join(str(info).splitlines()) if info else ""
    rezultate.append(("OK  " if cond else "FAIL") + " " + nume + (" — " + info if info else ""))


class Cognito:
    """Un folder Cognito temporar, cu registru.py copiat în Sistem/."""

    def __init__(self):
        self.dir = Path(tempfile.mkdtemp(prefix="cognito-test-")).resolve()
        assert not str(self.dir).startswith(str(REAL.parent)), "folderul temporar nu poate fi în Cognito"
        (self.dir / "Sistem").mkdir()
        shutil.copy(SURSA, self.dir / "Sistem" / "registru.py")
        self.db = self.dir / "Sistem" / "cognito.db"

    def r(self, *args, intrare=None):
        p = subprocess.run([sys.executable, str(self.dir / "Sistem" / "registru.py"), *args], cwd=self.dir,
                           input=intrare, capture_output=True, text=True)
        return p.returncode, (p.stdout + p.stderr).strip()

    def fisier(self, nume, obiect):
        f = self.dir / nume
        f.write_text(json.dumps(obiect, ensure_ascii=False), encoding="utf-8")
        return str(f)

    def con(self):
        c = sqlite3.connect(str(self.db))
        c.row_factory = sqlite3.Row
        return c

    def q(self, sql, *p):
        c = self.con()
        try:
            return c.execute(sql, p).fetchall()
        finally:
            c.close()

    def amprenta(self):
        # conținutul tuturor tabelelor obișnuite, ca să vedem că o comandă refuzată n-a schimbat nimic
        c = self.con()
        try:
            h = hashlib.sha256()
            for (t,) in c.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'texte%' AND name NOT LIKE 'sqlite_%' ORDER BY name"):
                for r in c.execute(f"SELECT * FROM {t} ORDER BY 1"):
                    h.update(repr(tuple(r)).encode())
            return h.hexdigest()
        finally:
            c.close()

    def copii(self):
        d = self.dir / "Sistem" / ".copii"
        return sorted(d.glob("cognito-*.db")) if d.is_dir() else []

    def sterge(self):
        shutil.rmtree(self.dir, ignore_errors=True)


def item(id_, **schimbari):
    """Un item din fișierul de probă, cu id nou și câmpurile schimbate."""
    baza = next(x for x in PROBA["itemi"] if x["id"] == "proba2005:c1:s1:r01:g1")
    o = json.loads(json.dumps(baza))
    o["id"] = id_
    o.pop("familie", None)
    o.update(schimbari)
    return o


def refuzat(cg, nume, args, asteptat, intrare=None):
    inainte, n0 = cg.amprenta(), len(cg.copii())
    cod, out = cg.r(*args, intrare=intrare)
    ok(nume, cod != 0 and out.startswith("EROARE") and asteptat in out and cg.amprenta() == inainte, out.splitlines()[0] if out else "fără mesaj")
    return n0


def main():
    if not SURSA.is_file():
        print(f"FAIL nu găsesc registru.py la {SURSA}")
        sys.exit(1)
    VERS = versiune_script()

    # ------------------------------------------------------------------ init, WAL, schema
    cg = Cognito()
    try:
        cod, out = cg.r("versiune")
        ok("fără bază, „versiune” spune că nu există, fără s-o creeze", cod == 0 and "nu există" in out and not cg.db.exists(), out)
        cod, out = cg.r("item", "lista")
        ok("fără bază, comenzile cer întâi init", cod != 0 and "init" in out and not cg.db.exists(), out)
        cod, out = cg.r("init")
        ok("init creează baza", cod == 0 and cg.db.is_file(), out)
        ok("baza e în mod WAL", cg.q("PRAGMA journal_mode")[0][0] == "wal")
        v = dict((r["cheie"], r["valoare"]) for r in cg.q("SELECT * FROM meta"))
        ok("schema e versionată în tabelul meta, cu data fiecărei migrări", v.get("versiune_schema") == str(VERS) and all(f"migrare_{k}" in v for k in range(1, VERS + 1)), v)
        tabele = {r[0] for r in cg.q("SELECT name FROM sqlite_master WHERE type IN ('table', 'view')")}
        cerute = {"surse", "sectiuni", "cerinte", "itemi", "profiluri", "incercari", "stari", "texte", "variante", "item_cerinte",
                  "profil_continut", "citiri", "modificari", "profil_cerinte", "profil_itemi", "itemi_in_scor", "cerinte_ranguri", "profil_cerinte_ranguri"}
        ok("tabelele din REGISTRU.md (plus variantele, legăturile, citirile, jurnalul) și vederile există", cerute <= tabele, sorted(cerute - tabele))
        ok("indexul de text e FTS5", "fts5" in (cg.q("SELECT sql FROM sqlite_master WHERE name = 'texte'")[0][0] or "").lower())
        cod, out = cg.r("init")
        ok("init pe o bază la zi nu schimbă nimic și nu face copie", cod == 0 and "la zi" in out and not cg.copii(), out)
        ok("o bază goală trece verificările", cg.r("verifica")[0] == 0)

        # ------------------------------------------------------------------ importul și copiile
        f = cg.fisier("proba.json", PROBA)
        cod, out = cg.r("importa", f)
        ok("importul fișierului de probă (surse, secțiuni, cerințe, itemi, profiluri, texte)", cod == 0 and "9 itemi" in out, out)
        copii = cg.copii()
        ok("înainte de scriere, o copie a bazei în Sistem/.copii/", len(copii) == 1, [p.name for p in copii])
        c0 = sqlite3.connect(str(copii[0]))
        ok("copia are starea de dinainte de scriere (fără itemi)", c0.execute("SELECT COUNT(*) FROM itemi").fetchone()[0] == 0)
        c0.close()
        ok("toată baza trece verificările după import", cg.r("verifica")[0] == 0, cg.r("verifica")[1])
        n = {t: cg.q(f"SELECT COUNT(*) FROM {t}")[0][0] for t in ("surse", "sectiuni", "cerinte", "itemi", "variante", "profiluri", "profil_continut")}
        ok("numărul rândurilor după import", n == {"surse": 2, "sectiuni": 5, "cerinte": 7, "itemi": 9, "variante": 40, "profiluri": 2, "profil_continut": 4}, n)
        ok("itemii noi sunt nesiguri", {r[0] for r in cg.q("SELECT stare FROM itemi")} == {"nesigur"})
        fam = cg.q("SELECT familie, nr_familie FROM itemi WHERE id = 'proba2005:c1:s1:r01:g2'")[0]
        ok("familia: id-ul cerinței și numărul, dat automat", tuple(fam) == ("proba2005:c1:s1:r01", 2), tuple(fam))
        refuzat(cg, "importul refăcut e refuzat întreg, fără nicio parte scrisă (id-urile există)", ["importa", f], "există deja")

        # ------------------------------------------------------------------ verificările itemilor
        def var(n, cor):
            return [{"text": f"Varianta {k + 1}", "corecta": k < cor, "justificare": "Pentru că așa scrie.", "pagina": 7} for k in range(n)]
        refuzat(cg, "grilă cu 4 variante: refuzată", ["item", "adauga", cg.fisier("i.json", item("t:g4", variante=var(4, 2)))], "exact 5 variante")
        refuzat(cg, "grilă cu 6 variante: refuzată", ["item", "adauga", cg.fisier("i.json", item("t:g6", variante=var(6, 2)))], "exact 5 variante")
        refuzat(cg, "grilă fără nicio variantă corectă: refuzată", ["item", "adauga", cg.fisier("i.json", item("t:c0", variante=var(5, 0)))], "între 1 și 4")
        refuzat(cg, "grilă cu 5 variante corecte: refuzată", ["item", "adauga", cg.fisier("i.json", item("t:c5", variante=var(5, 5)))], "între 1 și 4")
        v = var(5, 2); del v[1]["corecta"]
        refuzat(cg, "variantă fără verdict: refuzată", ["item", "adauga", cg.fisier("i.json", item("t:fv", variante=v))], "verdictul")
        v = var(5, 2); v[2]["justificare"] = "  "
        refuzat(cg, "variantă fără justificare: refuzată", ["item", "adauga", cg.fisier("i.json", item("t:fj", variante=v))], "justificarea")
        v = var(5, 2); del v[3]["pagina"]
        refuzat(cg, "variantă fără pagină: refuzată", ["item", "adauga", cg.fisier("i.json", item("t:fp", variante=v))], "pagina")
        v = var(5, 2); v[4]["pagina"] = 12
        refuzat(cg, "pagina unei variante în afara secțiunii cerinței: refuzată", ["item", "adauga", cg.fisier("i.json", item("t:pa", variante=v))], "în afara secțiunii")
        for r in ("C/B", "SS", "", "E", ["C", "B"]):
            refuzat(cg, f"rangul {json.dumps(r, ensure_ascii=False)}: refuzat (un singur rang)", ["item", "adauga", cg.fisier("i.json", item("t:rg", rang=r, variante=var(5, 2)))], "un singur rang")
        cod, out = cg.r("item", "adauga", cg.fisier("i.json", item("t:rang-semn", rang="B!", variante=var(5, 2))))
        ok("rangul cu „!” (jumătatea de sus) e acceptat", cod == 0, out)
        refuzat(cg, "un item nou nu poate intra direct „verificat”", ["item", "adauga", cg.fisier("i.json", item("t:dv", stare="verificat", variante=var(5, 2)))], "nesigur")
        refuzat(cg, "un item legat de o cerință care nu există: refuzat", ["item", "adauga", cg.fisier("i.json", item("t:nc", cerinte=["nu:exista"], variante=var(5, 2)))], "nu există")
        refuzat(cg, "id instabil (majuscule, spații): refuzat", ["item", "adauga", cg.fisier("i.json", item("Grila 1", variante=var(5, 2)))], "id stabil")
        refuzat(cg, "un item care nu e grilă nu are variante", ["item", "adauga", cg.fisier("i.json", item("t:vv", tip="valoare", raspuns="46", variante=var(5, 2)))], "doar grilele")
        refuzat(cg, "un item care nu e grilă are răspuns", ["item", "adauga", cg.fisier("i.json", item("t:fr", tip="valoare", variante=[]))], "raspuns")
        refuzat(cg, "aceeași familie și același număr: refuzat", ["item", "adauga", cg.fisier("i.json", item("t:dub", nr_familie=1, variante=var(5, 2)))], "are deja grila nr. 1")

        # ------------------------------------------------------------------ secțiuni, cerințe, surse, profiluri
        refuzat(cg, "cerință cu pagina în afara secțiunii: refuzată", ["cerinta", "adauga", cg.fisier("c.json", {"id": "t:c", "sectiune": "proba2005:c1:s1", "pagina": 11, "text": "x", "tip": "definiție"})], "în afara secțiunii")
        refuzat(cg, "subsecțiune care iese din capitol: refuzată", ["sectiune", "adauga", cg.fisier("s.json", {"id": "t:s", "sursa": "proba2005", "parinte": "proba2005:c1", "titlu": "x", "pagina_de": 19, "pagina_la": 22})], "ies din părintele")
        refuzat(cg, "secțiune cu paginile inversate: refuzată", ["sectiune", "adauga", cg.fisier("s.json", {"id": "t:s", "sursa": "proba2005", "titlu": "x", "pagina_de": 30, "pagina_la": 29})], "e după")
        refuzat(cg, "sursă cu fel necunoscut: refuzată", ["sursa", "adauga", cg.fisier("s.json", {"id": "t:sr", "fisier": "x.pdf", "autor": "x", "titlu": "x", "fel": "carte"})], "facultate")
        refuzat(cg, "profil cu o secțiune din altă sursă: refuzat", ["profil", "adauga", cg.fisier("p.json", {"id": "t:p", "nume": "x", "continut": [{"sursa": "ref2010", "sectiune": "proba2005:c1"}]})], "nu e din sursa")
        refuzat(cg, "micșorarea unei secțiuni care și-ar pierde cerințele: refuzată", ["sectiune", "corecteaza", cg.fisier("s.json", {"id": "proba2005:c1:s1", "pagina_la": 8})], "ar ieși")
        cod, out = cg.r("sursa", "adauga", cg.fisier("s.json", {"id": "noua2021", "fisier": "Anul II/Genetica/Caiet 2021.pdf", "autor": "Csép", "titlu": "Caiet", "an": 2021, "fel": "facultate"}))
        ok("sursa adauga", cod == 0, out)
        cod, out = cg.r("sectiune", "adauga", cg.fisier("s.json", [{"id": "noua2021:c1", "sursa": "noua2021", "titlu": "Cromozomii", "pagina_de": 3, "pagina_la": 5}]))
        ok("sectiune adauga (o listă)", cod == 0, out)
        cod, out = cg.r("cerinta", "adauga", cg.fisier("c.json", {"id": "noua2021:c1:r01", "sectiune": "noua2021:c1", "pagina": 4, "text": "Cromozomii se clasifică după poziția centromerului.", "tip": "clasificare"}))
        ok("cerinta adauga", cod == 0, out)
        cod, out = cg.r("profil", "adauga", cg.fisier("p.json", {"id": "caiet", "nume": "Doar caietul", "continut": [{"sursa": "noua2021"}]}))
        ok("profil adauga", cod == 0, out)
        cod, out = cg.r("sectiune", "lista", "--sursa", "noua2021")
        ok("sectiune lista", cod == 0 and "noua2021:c1" in out, out)
        cod, out = cg.r("cerinta", "lista", "--sectiune", "proba2005:c1")
        ok("cerinta lista pe un capitol include subsecțiunile", cod == 0 and out.count("\n") + 1 == 4, out.count("\n") + 1)
        cod, out = cg.r("sursa", "lista")
        ok("sursa lista", cod == 0 and "noua2021" in out and "proba2005" in out)
        cod, out = cg.r("profil", "lista")
        ok("profil lista", cod == 0 and "genetica-lp" in out and "caiet" in out)

        # ------------------------------------------------------------------ verificarea de către celălalt model
        cod, out = cg.r("item", "verifica", "proba2005:c1:s1:r01:g1", "--de", "Claude")
        ok("același model care l-a generat nu-l poate verifica", cod != 0 and "celălalt model" in out, out)
        cod, out = cg.r("item", "verifica", "proba2005:c1:s1:r01:g1", "--de", "GPT")
        ok("celălalt model îl verifică: intră în scor", cod == 0 and cg.q("SELECT stare, verificat_de FROM itemi WHERE id = 'proba2005:c1:s1:r01:g1'")[0][:] == ("verificat", "GPT"), out)
        ok("itemii nesiguri sunt în afara scorului (vederea itemi_in_scor)", [r[0] for r in cg.q("SELECT id FROM itemi_in_scor")] == ["proba2005:c1:s1:r01:g1"])

        # ------------------------------------------------------------------ corectarea, excluderea, înlocuirea: nimic nu se șterge
        cod, out = cg.r("item", "corecteaza", cg.fisier("i.json", {"id": "proba2005:c1:s1:r01:g1", "enunt": "Despre centromer, sunt adevărate:", "motiv": "virgulă"}))
        r = cg.q("SELECT stare, verificat_de, enunt FROM itemi WHERE id = 'proba2005:c1:s1:r01:g1'")[0]
        ok("corectarea păstrează id-ul și trimite itemul înapoi la verificare", cod == 0 and r["stare"] == "nesigur" and r["verificat_de"] is None and r["enunt"].startswith("Despre centromer,"), out)
        ok("corectarea păstrează variantele și cerințele dacă nu le schimbi", cg.q("SELECT COUNT(*) FROM variante WHERE item = 'proba2005:c1:s1:r01:g1'")[0][0] == 5)
        m = cg.q("SELECT inainte, motiv FROM modificari WHERE tabel = 'itemi' AND id = 'proba2005:c1:s1:r01:g1' ORDER BY nr DESC LIMIT 1")[0]
        ok("forma veche stă în jurnalul modificărilor, cu variantele și motivul", json.loads(m["inainte"])["enunt"] == "Despre centromer sunt adevărate:" and len(json.loads(m["inainte"])["variante"]) == 5 and m["motiv"] == "virgulă")
        v = var(5, 2); v[0]["pagina"] = 40
        refuzat(cg, "o corectare care strică verificările e refuzată", ["item", "corecteaza", cg.fisier("i.json", {"id": "proba2005:c1:s1:r01:g1", "variante": v})], "în afara secțiunii")
        n0 = cg.q("SELECT COUNT(*) FROM itemi")[0][0]
        cod, out = cg.r("item", "exclude", "proba2005:c1:s1:r03:g1", "--motiv", "formulare ambiguă")
        ok("excluderea marchează, nu șterge", cod == 0 and cg.q("SELECT COUNT(*) FROM itemi")[0][0] == n0 and cg.q("SELECT stare FROM itemi WHERE id = 'proba2005:c1:s1:r03:g1'")[0][0] == "exclus", out)
        refuzat(cg, "excluderea fără motiv: refuzată", ["item", "exclude", "proba2005:c1:s1:r02:g1"], "motiv")
        nou = item("proba2005:c1:s2:r01:g2", cerinte=["proba2005:c1:s2:r01"], rang="B", generat_de="GPT",
                   variante=[dict(x, pagina=12) for x in var(5, 2)])
        cod, out = cg.r("item", "inlocuieste", "proba2005:c1:s2:r01:g1", cg.fisier("i.json", nou))
        r = cg.q("SELECT inlocuit_de FROM itemi WHERE id = 'proba2005:c1:s2:r01:g1'")[0][0]
        ok("înlocuirea: cel vechi rămâne, marcat cu „înlocuit de”", cod == 0 and r == "proba2005:c1:s2:r01:g2" and cg.q("SELECT COUNT(*) FROM itemi")[0][0] == n0 + 1, out)
        cod, out = cg.r("cerinta", "exclude", "noua2021:c1:r01", "--motiv", "nu e de examen")
        ok("o cerință exclusă rămâne în bază și iese din profiluri", cod == 0 and cg.q("SELECT COUNT(*) FROM cerinte WHERE id = 'noua2021:c1:r01'")[0][0] == 1
           and not cg.q("SELECT 1 FROM profil_cerinte WHERE cerinta = 'noua2021:c1:r01'"), out)

        # ------------------------------------------------------------------ profilurile: bibliografia aleasă
        pc = sorted(r[0] for r in cg.q("SELECT cerinta FROM profil_cerinte WHERE profil = 'genetica-lp'"))
        ok("profilul: capitolul ales (cu subsecțiunile) și intervalul de pagini, fără restul sursei și fără referință",
           pc == ["proba2005:c1:s1:r01", "proba2005:c1:s1:r02", "proba2005:c1:s1:r03", "proba2005:c1:s2:r01", "proba2005:c2:r01"], pc)
        pi = {r[0] for r in cg.q("SELECT item FROM profil_itemi WHERE profil = 'genetica-lp'")}
        ok("itemii profilului: cei ale căror cerințe sunt toate în bibliografie", "proba2005:c2:r02:g1" not in pi and "ref2010:c1:r01:g1" not in pi and "proba2005:c2:r01:g1" in pi, sorted(pi))
        ok("profilul cu toată sursa și referința le cuprinde pe toate", len(cg.q("SELECT 1 FROM profil_cerinte WHERE profil = 'tot-proba'")) == 7)
        cod, out = cg.r("item", "lista", "--profil", "genetica-lp")
        ok("item lista --profil", cod == 0 and "proba2005:c2:r02:g1" not in out and "proba2005:c2:r01:g1" in out)

        # ------------------------------------------------------------------ acoperirea și scorul: itemii nesiguri nu contează
        c = cg.con()
        c.execute("INSERT INTO incercari (id, item, mod, rang, raspuns, verdict, in_scor, independent, data) VALUES ('x1', 'proba2005:c1:s1:r02:g1', 'grile', 'C', '{}', 'corect', 0, 1, '2026-12-01T10:00:00')")
        c.execute("INSERT INTO stari (item, verificat_o_data, ultima_incercare) VALUES ('proba2005:c1:s1:r02:g1', NULL, '2026-12-01T10:00:00')")
        c.commit(); c.close()
        cr = cg.q("SELECT * FROM cerinte_ranguri WHERE cerinta = 'proba2005:c1:s1:r02'")
        ok("o încercare la un item nesigur nu face cerința „testată” (nesigur = în afara scorului)", not cr)
        cg.r("item", "verifica", "proba2005:c1:s1:r01:g1", "--de", "GPT")
        c = cg.con()
        rv = c.execute("SELECT revizie FROM itemi WHERE id = 'proba2005:c1:s1:r01:g1'").fetchone()[0]   # revizia curentă, după corectările de mai sus
        c.execute("INSERT INTO incercari (id, item, mod, rang, raspuns, verdict, in_scor, independent, data, revizie) VALUES ('x2', 'proba2005:c1:s1:r01:g1', 'grile', 'D', '{}', 'corect', 1, 1, '2026-12-01T10:00:00', ?)", (rv,))
        c.execute("INSERT INTO stari (item, verificat_o_data, confirmat_la_revenire, ultima_incercare, revizie) VALUES ('proba2005:c1:s1:r01:g1', '2026-12-01T10:00:00', '2026-12-03T09:00:00', '2026-12-03T09:00:00', ?)", (rv,))
        c.execute("INSERT INTO citiri (cerinta, data) VALUES ('proba2005:c1:s1:r01', '2026-12-01T09:00:00')")
        c.commit(); c.close()
        cr = cg.q("SELECT rang, testata, confirmata FROM cerinte_ranguri WHERE cerinta = 'proba2005:c1:s1:r01'")
        ok("un item verificat, încercat și confirmat: cerința e testată și confirmată la rangul lui", [tuple(x) for x in cr] == [("D", 1, 1)], [tuple(x) for x in cr])
        cod, out = cg.r("acoperire", "--profil", "genetica-lp")
        ok("acoperirea pe capitol și secțiuni: cerințe, citite, testate și confirmate pe rang",
           cod == 0 and "Structura cromozomului (p. 7–10): 3 cerințe, citite 1; D: testate 1, confirmate 1 din 1" in out and "Capitolul 2. Cariotipul (p. 21–29): 1 cerințe" in out, out)
        # revizia GPT, problema 2: grila B cu p. 22 și p. 26, răspunsă în afara profilului, nu creditează p. 22 în harta profilului
        cod, out = cg.r("item", "adauga", cg.fisier("g22.json", GRILA_22_26))
        cg.r("item", "verifica", "proba2005:c2:r01:g2", "--de", "GPT")
        c = cg.con()
        c.execute("INSERT INTO incercari (id, item, mod, rang, raspuns, verdict, in_scor, independent, data) VALUES ('x3', 'proba2005:c2:r01:g2', 'grile', 'B', '{}', 'corect', 1, 1, '2026-12-02T10:00:00')")
        c.execute("INSERT INTO stari (item, verificat_o_data, ultima_incercare) VALUES ('proba2005:c2:r01:g2', '2026-12-02T10:00:00', '2026-12-02T10:00:00')")
        c.commit(); c.close()
        ok("grila cu p. 22 și p. 26 nu e eligibilă pentru profilul p. 21–23", not cg.q("SELECT 1 FROM profil_itemi WHERE profil = 'genetica-lp' AND item = 'proba2005:c2:r01:g2'"))
        ok("vederea pe profil nu o socotește la p. 22", not cg.q("SELECT 1 FROM profil_cerinte_ranguri WHERE profil = 'genetica-lp' AND rang = 'B' AND cerinta = 'proba2005:c2:r01'"))
        cod, out = cg.r("acoperire", "--profil", "genetica-lp")
        cap2 = [l for l in out.splitlines() if "Capitolul 2" in l]
        ok("acoperire --profil: p. 22 nu apare „B: testate 1” pentru o grilă din afara profilului", cod == 0 and cap2 and "B:" not in cap2[0], cap2)
        cod, out = cg.r("acoperire", "--profil", "tot-proba")
        cap2 = [l for l in out.splitlines() if "Capitolul 2" in l]
        ok("în profilul care cuprinde și p. 26, aceeași grilă creditează capitolul", cod == 0 and cap2 and "B: testate 2, confirmate 0 din 2" in cap2[0], cap2)
        cod, out = cg.r("acoperire")
        ok("fără profil, acoperirea e cea globală", cod == 0 and "B: testate 2" in [l for l in out.splitlines() if "Capitolul 2" in l][0], out)

        # ------------------------------------------------------------------ citiri: lista și anularea lui „Am citit” (sarcina 16)
        c = cg.con()
        for ce in ("proba2005:c1:s1:r02", "proba2005:c1:s1:r03", "proba2005:c2:r01"):
            c.execute("INSERT INTO citiri (cerinta, data) VALUES (?, '2026-12-10T16:38:46')", (ce,))
        c.commit(); c.close()
        cod, out = cg.r("citiri", "lista")
        ok("citiri lista: toate citirile, cu data", cod == 0 and "4 citiri." in out and "proba2005:c1:s1:r01 · 2026-12-01T09:00:00" in out, out)
        cod, out = cg.r("citiri", "lista", "--sectiune", "proba2005:c1:s1")
        ok("citiri lista --sectiune: doar secțiunea (și subsecțiunile)", cod == 0 and "3 citiri." in out and "c2:r01" not in out, out)
        refuzat(cg, "citiri anuleaza refuză o cerință necitită și nu anulează nici restul", ["citiri", "anuleaza", "proba2005:c1:s1:r02", "proba2005:c1:s2:r01"], "Nu sunt marcate citite: proba2005:c1:s2:r01")
        refuzat(cg, "citiri anuleaza fără cerințe și fără secțiune e refuzat", ["citiri", "anuleaza"], "citiri anuleaza ID")
        refuzat(cg, "citiri anuleaza cu ID și --sectiune deodată e refuzat", ["citiri", "anuleaza", "proba2005:c1:s1:r02", "--sectiune", "proba2005:c1"], "citiri anuleaza ID")
        refuzat(cg, "citiri anuleaza --sectiune fără citiri în ea e refuzat", ["citiri", "anuleaza", "--sectiune", "proba2005:c1:s2"], "Nicio citire")
        c0 = set(cg.copii())
        cod, out = cg.r("citiri", "anuleaza", "proba2005:c1:s1:r02")
        m = cg.q("SELECT inainte, motiv FROM modificari WHERE tabel = 'citiri' AND id = 'proba2005:c1:s1:r02'")
        ok("citiri anuleaza ID: scoate citirea și o scrie în modificari, cu data veche și motivul implicit",
           cod == 0 and not cg.q("SELECT 1 FROM citiri WHERE cerinta = 'proba2005:c1:s1:r02'") and len(m) == 1
           and json.loads(m[0]["inainte"]) == {"cerinta": "proba2005:c1:s1:r02", "data": "2026-12-10T16:38:46"} and m[0]["motiv"] == "citire anulată", out)
        ok("citiri anuleaza face copia bazei înainte", len(set(cg.copii()) - c0) == 1)
        cod, out = cg.r("citiri", "anuleaza", "--sectiune", "proba2005:c1", "--motiv", "marcate din greșeală")
        ok("citiri anuleaza --sectiune: toate citirile capitolului (cu subsecțiunile), nu și ale altui capitol",
           cod == 0 and "OK: 2 citiri anulate" in out and [r[0] for r in cg.q("SELECT cerinta FROM citiri")] == ["proba2005:c2:r01"]
           and cg.q("SELECT COUNT(*) FROM modificari WHERE tabel = 'citiri' AND motiv = 'marcate din greșeală'")[0][0] == 2, out)
        cod, out = cg.r("acoperire")
        ok("după anulare, acoperirea arată capitolul necitit", cod == 0 and "Structura cromozomului (p. 7–10): 3 cerințe, citite 0" in out, out)
        cod, out = cg.r("verifica")
        ok("după anulare, baza trece verificările", cod == 0, out)

        # ------------------------------------------------------------------ revizia GPT, problema 3: cheia schimbată face o revizie nouă
        I3 = "proba2005:c2:r01:g1"   # cheia A+B+C (r03:g1, cu A+B, a fost exclusă mai sus)
        cg.r("item", "verifica", I3, "--de", "GPT")
        c = cg.con()
        rv = c.execute("SELECT revizie FROM itemi WHERE id = ?", (I3,)).fetchone()[0]
        for k, d in (("r3a", "2026-12-01T10:00:00"), ("r3b", "2026-12-03T10:00:00")):
            c.execute("INSERT INTO incercari (id, item, mod, rang, raspuns, verdict, in_scor, independent, data, revizie) VALUES (?, ?, 'grile', 'D', '{\"bifate\": [\"A\", \"B\"]}', 'corect', 1, 1, ?, ?)", (k, I3, d, rv))
        c.execute("INSERT INTO stari (item, verificat_o_data, confirmat_la_revenire, ultima_incercare, revizie) VALUES (?, '2026-12-01T10:00:00', '2026-12-03T10:00:00', '2026-12-03T10:00:00', ?)", (I3, rv))
        c.commit(); c.close()
        cr = lambda: [tuple(x) for x in cg.q("SELECT testata, confirmata FROM cerinte_ranguri WHERE cerinta = 'proba2005:c2:r01' AND rang = 'D'")]
        ok("grila confirmată la două date, cu cheia A+B+C: cerința e confirmată la rangul D", cr() == [(1, 1)], cr())
        var3 = [dict(v) for v in next(i for i in PROBA["itemi"] if i["id"] == I3)["variante"]]
        var3[1] = dict(var3[1], corecta=False, justificare="Corectat: varianta B e falsă.")
        cod, out = cg.r("item", "corecteaza", cg.fisier("i3.json", {"id": I3, "variante": var3, "motiv": "cheia: B e falsă"}))
        cg.r("item", "verifica", I3, "--de", "GPT")
        ok("corectarea cheii (A+B+C → A+C) păstrează id-ul și face revizia următoare",
           cod == 0 and cg.q("SELECT revizie FROM itemi WHERE id = ?", I3)[0][0] == rv + 1 and len(cg.q("SELECT 1 FROM item_revizii WHERE item = ?", I3)) == rv + 1, out)
        ok("după corectare și reverificare, harta NU mai arată cerința testată sau confirmată (nicio încercare pe cheia nouă)", cr() == [(0, 0)], cr())
        ok("istoricul rămâne: încercările vechi, cu revizia lor, și starea veche în jurnal",
           [tuple(x) for x in cg.q("SELECT id, revizie FROM incercari WHERE item = ? ORDER BY id", I3)] == [("r3a", rv), ("r3b", rv)]
           and not cg.q("SELECT 1 FROM stari WHERE item = ?", I3)
           and cg.q("SELECT COUNT(*) FROM modificari WHERE tabel = 'stari' AND id = ?", I3)[0][0] == 1)
        c = cg.con()
        c.execute("INSERT INTO incercari (id, item, mod, rang, raspuns, verdict, in_scor, independent, data, revizie) VALUES ('r3c', ?, 'grile', 'D', '{}', 'corect', 1, 1, '2026-12-05T10:00:00', ?)", (I3, rv + 1))
        c.execute("INSERT INTO stari (item, verificat_o_data, ultima_incercare, revizie) VALUES (?, '2026-12-05T10:00:00', '2026-12-05T10:00:00', ?)", (I3, rv + 1))
        c.commit(); c.close()
        ok("o încercare pe revizia nouă o face din nou testată (dar nu confirmată)", cr() == [(1, 0)], cr())
        var3[0] = dict(var3[0], justificare="Altă formulare a justificării, același sens.")
        cg.r("item", "corecteaza", cg.fisier("i3.json", {"id": I3, "variante": var3, "motiv": "justificare"}))
        ok("o corectare doar a justificării nu face revizie nouă și păstrează starea",
           cg.q("SELECT revizie FROM itemi WHERE id = ?", I3)[0][0] == rv + 1 and cg.q("SELECT revizie FROM stari WHERE item = ?", I3)[0][0] == rv + 1)
        cg.r("item", "verifica", I3, "--de", "GPT")
        cod, out = cg.r("item", "arata", I3)
        ok("item arata: revizia curentă și istoricul reviziilor", cod == 0 and json.loads(out)["revizie"] == rv + 1 and len(json.loads(out)["revizii"]) == rv + 1, out[:200])
        c = cg.con(); c.execute("UPDATE variante SET corecta = 1 WHERE item = ? AND litera = 'B'", (I3,)); c.commit(); c.close()
        cod, out = cg.r("verifica")
        ok("o cheie schimbată direct în bază, fără revizie, e semnalată de „verifica”", cod != 0 and "cheia s-a schimbat fără o revizie nouă" in out, out)
        c = cg.con(); c.execute("UPDATE variante SET corecta = 0 WHERE item = ? AND litera = 'B'", (I3,)); c.commit(); c.close()
        cod, out = cg.r("verifica")
        ok("refăcută, baza trece din nou verificările", cod == 0, out)

        # ------------------------------------------------------------------ explicațiile pentru student (sarcina 39)
        G1, G2 = "proba2005:c1:s1:r01:g1", "proba2005:c2:r01:g2"   # verificate, alături de I3
        cod, out = cg.r("explicatii", "lipsa")
        ok("explicatii lipsa: grilele verificate fără explicație (nu și cele nesigure)",
           cod == 0 and {G1, G2, I3} <= set(out.splitlines()) and "proba2005:c1:s1:r02:g1" not in out and "3 grile verificate fără explicație" in out, out)
        def grila_asa_cum_e():
            c = cg.con()
            try:
                r = {i: (dict(c.execute("SELECT * FROM itemi WHERE id = ?", (i,)).fetchone()), reg.amprenta_grilei(reg.versiune_grila(c, i)),
                         [tuple(x) for x in c.execute("SELECT * FROM stari WHERE item = ?", (i,))], c.execute("SELECT COUNT(*) FROM item_revizii WHERE item = ?", (i,)).fetchone()[0])
                     for i in (G1, G2, I3)}
            finally:
                c.close()
            return r
        spec_e = importlib.util.spec_from_file_location("registru_expl", SURSA)
        reg = importlib.util.module_from_spec(spec_e); spec_e.loader.exec_module(reg)
        g0, m0 = grila_asa_cum_e(), cg.q("SELECT COUNT(*) FROM modificari")[0][0]
        EX = [{"id": G1, "de_ce": "Centromerul leagă cromatidele surori.", "capcana": "Nu e telomerul."},
              {"id": I3, "de_ce": "Cariotipul se citește în metafază.", "capcana": "Nu în interfază."}]
        u0 = cg.copii()[-1].name
        cod, out = cg.r("explicatii", "importa", cg.fisier("ex1.json", EX))
        ok("explicatii importa: raportează noi, schimbate, neschimbate", cod == 0 and "1 fișier: 2 noi, 0 schimbate, 0 neschimbate" in out, out)
        ok("importul face copia bazei înainte și ține revizia grilei de acum",
           cg.copii()[-1].name != u0 and dict((r[0], r[1]) for r in cg.q("SELECT item, revizie_item FROM explicatii")) == {G1: g0[G1][0]["revizie"], I3: g0[I3][0]["revizie"]})
        ok("explicația nu schimbă grila: starea, revizia, `modificat`, amprenta, stările, reviziile; nici jurnalul",
           grila_asa_cum_e() == g0 and cg.q("SELECT COUNT(*) FROM modificari")[0][0] == m0)
        a0, u0 = cg.amprenta(), cg.copii()[-1].name
        cod, out = cg.r("explicatii", "importa", cg.fisier("ex1.json", EX))
        ok("a doua rulare nu schimbă nimic (nici copie nouă) și le arată neschimbate",
           cod == 0 and "0 noi, 0 schimbate, 2 neschimbate" in out and cg.amprenta() == a0 and cg.copii()[-1].name == u0, out)
        dex = cg.dir / "explicatii"; dex.mkdir()
        (dex / "a.json").write_text(json.dumps([dict(EX[0], capcana="Nu e telomerul, nici satelitul.")], ensure_ascii=False), encoding="utf-8")
        (dex / "b.json").write_text(json.dumps([EX[1], {"id": G2, "de_ce": "Formula de la p. 26.", "capcana": "Pagina 22 nu ajunge."}], ensure_ascii=False), encoding="utf-8")
        cod, out = cg.r("explicatii", "importa", str(dex))
        m = cg.q("SELECT inainte, motiv FROM modificari WHERE tabel = 'explicatii' AND id = ?", G1)
        ok("un dosar: toate fișierele .json; schimbarea păstrează forma veche în modificari",
           cod == 0 and "2 fișiere: 1 noi, 1 schimbate, 1 neschimbate" in out and len(m) == 1 and json.loads(m[0]["inainte"])["capcana"] == "Nu e telomerul."
           and cg.q("SELECT capcana, modificat IS NOT NULL FROM explicatii WHERE item = ?", G1)[0][:] == ("Nu e telomerul, nici satelitul.", 1), out)
        ok("nici importul din dosar nu atinge grilele", grila_asa_cum_e() == g0)
        cod, out = cg.r("explicatii", "lipsa")
        ok("explicatii lipsa, după import: nicio grilă verificată fără explicație", cod == 0 and out.strip() == "0 grile verificate fără explicație.", out)
        cod, out = cg.r("item", "arata", G1)
        ok("item arata: explicația grilei", cod == 0 and json.loads(out)["explicatie"]["capcana"] == "Nu e telomerul, nici satelitul.", out[-200:])
        refuzat(cg, "explicație pentru o grilă care nu există: refuzată", ["explicatii", "importa", cg.fisier("e.json", [{"id": "proba2005:nu:exista", "de_ce": "x", "capcana": "y"}])], "nu există")
        refuzat(cg, "explicație cu „de_ce” gol: refuzată, fără nicio parte scrisă",
                ["explicatii", "importa", cg.fisier("e.json", [{"id": "proba2005:c1:s1:r02:g1", "de_ce": "Bun.", "capcana": "Bună."}, {"id": G2, "de_ce": "  ", "capcana": "y"}])], "lipsește „de_ce”")
        refuzat(cg, "explicație fără „capcana”: refuzată", ["explicatii", "importa", cg.fisier("e.json", {"id": G2, "de_ce": "x"})], "lipsește „capcana”")
        refuzat(cg, "explicație cu un câmp necunoscut: refuzată", ["explicatii", "importa", cg.fisier("e.json", [{"id": G2, "de_ce": "x", "capcana": "y", "pagina": 3}])], "câmpuri necunoscute")
        refuzat(cg, "aceeași grilă de două ori: refuzată", ["explicatii", "importa", cg.fisier("e.json", [EX[0], EX[0]])], "două explicații")
        refuzat(cg, "explicație pentru un item care nu e grilă: refuzată", ["explicatii", "importa", cg.fisier("e.json", [{"id": "proba2005:c2:r01:v1", "de_ce": "x", "capcana": "y"}])], "explicațiile sunt pentru grile")
        refuzat(cg, "un dosar fără fișiere .json: refuzat", ["explicatii", "importa", str(cg.dir / "Sistem" / ".copii")], "Niciun fișier .json")
        cod, out = cg.r("verifica")
        ok("verifica: fără avertisment cât explicațiile sunt pe revizia curentă", cod == 0 and "ATENȚIE" not in out and "3 explicatii" in out, out)
        var3[1] = dict(var3[1], corecta=True, justificare="Corectat iar: B e adevărată.")
        cod, out = cg.r("item", "corecteaza", cg.fisier("i3.json", {"id": I3, "variante": var3, "motiv": "cheia: B e adevărată"}))
        rv3 = cg.q("SELECT revizie FROM itemi WHERE id = ?", I3)[0][0]
        cod, out = cg.r("verifica")
        ok("verifica avertizează când grila a fost corectată după explicație (explicația trebuie recitită), fără să pice",
           cod == 0 and rv3 == rv + 2 and f"ATENȚIE: explicația grilei {I3} e scrisă pe revizia {rv + 1}, grila e acum la revizia {rv + 2}: recitește explicația" in out
           and out.count("ATENȚIE") == 1 and out.splitlines()[-1].startswith("OK"), out)
        cod, out = cg.r("explicatii", "importa", cg.fisier("ex3.json", [{"id": I3, "de_ce": "Recitită: cariotipul se citește în metafază.", "capcana": "Nu în interfază."}]))
        cod, out = cg.r("verifica")
        ok("explicația rescrisă ia revizia nouă a grilei; avertismentul dispare", cod == 0 and "ATENȚIE" not in out
           and cg.q("SELECT revizie_item FROM explicatii WHERE item = ?", I3)[0][0] == rv + 2, out)
        c = cg.con(); c.execute("UPDATE explicatii SET revizie_item = revizie_item + 5 WHERE item = ?", (I3,)); c.commit(); c.close()
        cod, out = cg.r("verifica")
        ok("o explicație pe o revizie de după cea a grilei e o eroare", cod != 0 and f"explicația grilei {I3}: revizia {rv + 7}" in out, out)
        c = cg.con(); c.execute("UPDATE explicatii SET revizie_item = ? WHERE item = ?", (rv + 2, I3)); c.commit(); c.close()

        # ------------------------------------------------------------------ textul OCR
        cod, out = cg.r("text", "cauta", "constrictia", "bratul")
        ok("căutarea în textul OCR, fără diacritice, găsește și forma cu sedilă (ţ, ş)", cod == 0 and "proba2005, p. 7 (proba2005:c1:s1)" in out, out)
        cod, out = cg.r("text", "cauta", "brațul scurt")
        ok("căutarea cu diacritice corecte găsește aceeași pagină", cod == 0 and "p. 7" in out, out)
        ok("textul se scrie cu ș și ț (virgulă dedesubt)", "ţ" not in cg.q("SELECT text FROM texte WHERE pagina = 7")[0][0] and "ț" in cg.q("SELECT text FROM texte WHERE pagina = 7")[0][0])
        cod, out = cg.r("text", "adauga", "-", intrare=json.dumps([{"sursa": "proba2005", "pagina": 7, "text": "Centromerul, text refăcut."}]))
        ok("o pagină de text refăcută înlocuiește textul vechi și îl păstrează în jurnal", cod == 0 and len(cg.q("SELECT 1 FROM texte WHERE sursa = 'proba2005' AND pagina = 7")) == 1
           and cg.q("SELECT COUNT(*) FROM modificari WHERE tabel = 'texte'")[0][0] == 1, out)

        # ------------------------------------------------------------------ copiile: înainte de fiecare scriere, ultimele 10; una pe lot
        u0 = cg.copii()[-1].name
        cg.r("profil", "corecteaza", cg.fisier("p.json", {"id": "caiet", "nume": "Doar caietul, ed. 2021"}))
        u1 = cg.copii()[-1].name
        ok("fiecare scriere face o copie nouă", u1 != u0)
        cg.r("item", "lista")
        ok("o citire nu face copie", cg.copii()[-1].name == u1)
        p = subprocess.run([sys.executable, str(cg.dir / "Sistem" / "registru.py"), "profil", "corecteaza", cg.fisier("p.json", {"id": "caiet", "nume": "Doar caietul, lot"})],
                           cwd=cg.dir, env=dict(os.environ, COGNITO_COPIE_FACUTA="1"), capture_output=True, text=True)
        ok("într-un lot (COGNITO_COPIE_FACUTA=1) scrierea nu mai face copie", p.returncode == 0 and cg.copii()[-1].name == u1, p.stdout + p.stderr)
        ok("se păstrează cel mult 10 copii", len(cg.copii()) <= 10, len(cg.copii()))
        for _ in range(3):
            cg.r("profil", "corecteaza", cg.fisier("p.json", {"id": "caiet", "nume": "Doar caietul"}))
        ok("copiile sunt baze SQLite întregi", all(sqlite3.connect(str(p)).execute("PRAGMA integrity_check").fetchone()[0] == "ok" for p in cg.copii()[-3:]))
    finally:
        cg.sterge()

    # ------------------------------------------------------------------ migrările numerotate, în proces
    spec = importlib.util.spec_from_file_location("registru_test", SURSA)
    reg = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(reg)
    ok("migrările sunt numerotate de la 1, fără goluri", [n for n, _ in reg.MIGRARI] == list(range(1, len(reg.MIGRARI) + 1)))
    cg = Cognito()
    try:
        reg.init(cg.dir)
        cg.r("importa", cg.fisier("proba.json", PROBA))
        N = len(reg.MIGRARI)
        reg.MIGRARI.append((N + 1, "CREATE TABLE proba_migrare (x INTEGER);\nINSERT INTO proba_migrare VALUES (7);"))
        reg.VERSIUNE = reg.MIGRARI[-1][0]
        n0 = len(cg.copii())
        out = reg.init(cg.dir)
        ok("o migrare nouă se aplică o singură dată, după o copie, și păstrează datele",
           f"Migrări aplicate: {N + 1}" in out and len(cg.copii()) == n0 + 1 and cg.q("SELECT x FROM proba_migrare")[0][0] == 7 and cg.q("SELECT COUNT(*) FROM itemi")[0][0] == 9, out)
        ok("după migrare, versiunea din meta e cea nouă", cg.q("SELECT valoare FROM meta WHERE cheie = 'versiune_schema'")[0][0] == str(N + 1))
        reg.MIGRARI.pop(); reg.VERSIUNE = reg.MIGRARI[-1][0]
        cod, out = cg.r("item", "lista")
        ok("un script mai vechi decât baza refuză s-o folosească", cod != 0 and "mai nouă decât scriptul" in out, out)
        reg.MIGRARI.append((N + 1, "CREATE TABLE proba_esuata (x INTEGER);\nINSERT INTO nu_exista VALUES (1);"))
        reg.VERSIUNE = N + 1
        c = cg.con(); c.execute("UPDATE meta SET valoare = ? WHERE cheie = 'versiune_schema'", (str(N),)); c.execute("DROP TABLE proba_migrare"); c.commit(); c.close()
        try:
            reg.init(cg.dir)
            ok("o migrare care eșuează se anulează întreagă", False, "n-a dat eroare")
        except Exception:
            ok("o migrare care eșuează se anulează întreagă", not cg.q("SELECT 1 FROM sqlite_master WHERE name = 'proba_esuata'")
               and cg.q("SELECT valoare FROM meta WHERE cheie = 'versiune_schema'")[0][0] == str(N))
        reg.MIGRARI.pop(); reg.VERSIUNE = reg.MIGRARI[-1][0]

        # ------------------------------------------------------------------ o bază reală la schema 1, cu date, trece prin migrările următoare
        cg1 = Cognito()
        try:
            toate = list(reg.MIGRARI)
            reg.MIGRARI[:] = toate[:1]; reg.VERSIUNE = 1
            reg.init(cg1.dir)
            # datele scrise direct, ca de un registru.py de la schema 1 (codul de acum cere schema curentă)
            c = cg1.con()
            c.execute("INSERT INTO surse (id, fisier, autor, titlu, fel, creat) VALUES ('s', 'S.pdf', 'Autor', 'Titlu', 'facultate', '2026-12-01T09:00:00')")
            c.execute("INSERT INTO sectiuni (id, sursa, titlu, pagina_de, pagina_la, creat) VALUES ('s:c1', 's', 'Capitolul 1', 1, 10, '2026-12-01T09:00:00')")
            c.execute("INSERT INTO cerinte (id, sectiune, pagina, text, tip, creat) VALUES ('s:c1:r01', 's:c1', 3, 'O cerință.', 'definitie', '2026-12-01T09:00:00')")
            c.execute("INSERT INTO itemi (id, rang, tip, familie, nr_familie, enunt, stare, generat_de, verificat_de, creat) VALUES "
                      "('proba2005:c1:s1:r01:g1', 'D', 'grila', 's:c1:r01', 1, 'Enunț', 'verificat', 'Claude', 'GPT', '2026-12-01T09:00:00')")
            c.execute("INSERT INTO item_cerinte VALUES ('proba2005:c1:s1:r01:g1', 's:c1:r01')")
            for k, l in enumerate("ABCDE"):
                c.execute("INSERT INTO variante VALUES ('proba2005:c1:s1:r01:g1', ?, ?, ?, 'De ce.', 3)", (l, f"Varianta {l}", 1 if k < 2 else 0))
            c.execute("INSERT INTO incercari (id, item, mod, rang, raspuns, verdict, in_scor, independent, data) VALUES ('v1', 'proba2005:c1:s1:r01:g1', 'grile', 'D', '{\"bifate\": [\"A\", \"B\"]}', 'corect', 1, 1, '2026-12-01T10:00:00')")
            c.execute("INSERT INTO stari (item, verificat_o_data, ultima_incercare) VALUES ('proba2005:c1:s1:r01:g1', '2026-12-01T10:00:00', '2026-12-01T10:00:00')")
            c.commit(); c.close()
            reg.MIGRARI[:] = toate; reg.VERSIUNE = toate[-1][0]
            out = reg.init(cg1.dir)
            ok("o bază la schema 1, cu date, trece prin toate migrările numerotate, după o copie",
               out.startswith("Migrări aplicate: " + ", ".join(str(k) for k in range(2, reg.VERSIUNE + 1))) and len(cg1.copii()) >= 1
               and cg1.q("SELECT valoare FROM meta WHERE cheie = 'versiune_schema'")[0][0] == str(reg.VERSIUNE), out)
            ok("după migrare, itemii, încercările și stările vechi sunt întregi, pe revizia 1",
               cg1.q("SELECT COUNT(*) FROM itemi")[0][0] == 1 and cg1.q("SELECT revizie FROM incercari")[0][0] == 1
               and cg1.q("SELECT verificat_o_data, revizie FROM stari")[0][:] == ("2026-12-01T10:00:00", 1)
               and cg1.q("SELECT testata FROM cerinte_ranguri")[0][0] == 1)
            ok("migrarea 3 dă fiecărui item revizia 1, cu cheia lui de acum",
               cg1.q("SELECT COUNT(*) FROM item_revizii r JOIN itemi_cheie k ON k.item = r.item AND k.cheie = r.cheie WHERE r.revizie = 1")[0][0] == 1)
            cod, out = cg1.r("verifica")
            ok("baza migrată trece verificările", cod == 0, out)
            ok("migrarea 5 face tabelul explicatii, gol, fără să atingă grilele",
               cg1.q("SELECT COUNT(*) FROM explicatii")[0][0] == 0 and cg1.q("SELECT stare, revizie, modificat FROM itemi")[0][:] == ("verificat", 1, None))
            cod, out = cg1.r("explicatii", "lipsa")
            ok("pe baza migrată, explicatii lipsa arată grila verificată", cod == 0 and out.splitlines() == ["proba2005:c1:s1:r01:g1", "1 grilă verificată fără explicație."], out)
            cod, out = cg1.r("explicatii", "importa", cg1.fisier("e.json", [{"id": "proba2005:c1:s1:r01:g1", "de_ce": "De ce.", "capcana": "Capcana."}]))
            ok("pe baza migrată, importul explicațiilor merge", cod == 0 and "1 noi" in out and cg1.q("SELECT revizie_item FROM explicatii")[0][0] == 1, out)
        finally:
            reg.MIGRARI[:] = toate; reg.VERSIUNE = toate[-1][0]
            cg1.sterge()

        # ------------------------------------------------------------------ copiile păstrate: ultimele 10
        reg.COPII_PASTRATE = 3
        for _ in range(5):
            reg.copie_de_siguranta(cg.dir)
        ok("se păstrează doar ultimele copii (aici 3, în script 10)", len(cg.copii()) == 3)

        # ------------------------------------------------------------------ baza ocupată de altă scriere
        reg.ASTEPTARE_MS = 300
        tine = sqlite3.connect(str(cg.db), isolation_level=None)
        tine.execute("BEGIN IMMEDIATE")
        inainte = cg.q("SELECT COUNT(*) FROM profiluri")[0][0]
        try:
            with reg.Scriere(cg.dir) as con:
                reg.scrie_profil(con, {"id": "ocupat", "nume": "x", "continut": [{"sursa": "proba2005"}]})
            ok("o scriere cât baza e ținută de altcineva renunță, fără să scrie", False, "a scris")
        except sqlite3.OperationalError as e:
            tine.execute("ROLLBACK")
            ok("o scriere cât baza e ținută de altcineva renunță, fără să scrie", "locked" in str(e) and cg.q("SELECT COUNT(*) FROM profiluri")[0][0] == inainte, str(e))
        tine.close()
    finally:
        cg.sterge()

    for r in rezultate:
        print(r)
    sys.exit(1 if any(r.startswith("FAIL") for r in rezultate) else 0)


if __name__ == "__main__":
    main()
