#!/usr/bin/env python3
"""Construiește cognito-acasa.html din șablon + surse/date-acasa.json (extras din registrul real cu extrage_date.py).
A patra trecere (14.12): aceeași structură; materiale (piatră, fildeș, obsidian, bordeaux adânc, alamă veche), mișcare cu
inerție pe toate interacțiunile, indicatoare glisante, paletă de comenzi pe ⌘K, riglă de precizie la estimare, emblemă și
ex libris, fără zgomot tehnic pe ecran. Tasta V comută coloana (A închisă / B hârtie), fără comutator vizibil."""
import json, pathlib

AICI = pathlib.Path(__file__).parent
date = json.loads((AICI / "surse" / "date-acasa.json").read_text(encoding="utf-8"))
for m in date["materii"]:
    m.pop("arta", None)
date["cromozom"].pop("sha256", None)

LAT = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"
FONTURI = []
for fam, w, st, nume in [("Cormorant Garamond", 500, "normal", "cormorant-garamond"), ("Cormorant Garamond", 500, "italic", "cormorant-garamond"),
                         ("Cormorant Garamond", 600, "normal", "cormorant-garamond"),
                         ("Manrope", 400, "normal", "manrope"), ("Manrope", 500, "normal", "manrope"), ("Manrope", 600, "normal", "manrope")]:
    for sub, rng in [("latin-ext", EXT), ("latin", LAT)]:
        FONTURI.append(f'@font-face{{font-family:"{fam}";font-weight:{w};font-style:{st};font-display:swap;'
                       f'src:url("../../fonturi/{nume}-{sub}-{w}-{st}.woff2") format("woff2");unicode-range:{rng}}}')

GRAIN = ("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'>"
         "<filter id='g'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/>"
         "<feColorMatrix values='0 0 0 0 .1 0 0 0 0 .08 0 0 0 0 .06 0 0 0 .9 0'/></filter>"
         "<rect width='240' height='240' filter='url(%23g)'/></svg>")

SABLON = r"""<!DOCTYPE html>
<html lang="ro">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cognito · Acasă</title>
<style>
__FONTURI__

:root{
  --fundal:#EDE7DB; --fisa:#FBF8F1; --fisa-2:#F3EEE3; --fisa-3:#E6DFD1;
  --ink:#151210; --ink-2:#4A4036; --ink-3:#564B41;
  --rule:rgba(21,18,16,.12); --rule-2:rgba(21,18,16,.3);
  --accent:#6E1B20; --accent-2:#581519; --alama:#A88851; --alama-2:rgba(168,136,81,.45);
  --stapanit:#3E6B52; --consolidare:#B5842E; --fragil:#7C2424; --neinceput:#DED5C5;
  --rail:#1D1814; --rail-ink:#EAE2D4; --rail-ink-2:#B9AC99; --rail-rule:rgba(168,136,81,.28);
  --serif:"Cormorant Garamond",Georgia,serif; --sans:Manrope,"Helvetica Neue",Arial,sans-serif;
  --ease:cubic-bezier(.22,1,.36,1);
}
*{box-sizing:border-box}
html{background:var(--fundal)}
body{margin:0;min-height:100vh;display:grid;grid-template-columns:232px minmax(0,1fr);color:var(--ink);font-family:var(--sans);font-size:15px;line-height:1.5;font-variant-numeric:lining-nums tabular-nums;-webkit-font-smoothing:antialiased}
body::after{content:"";position:fixed;inset:0;z-index:50;pointer-events:none;background-image:url("__GRAIN__");opacity:.045;mix-blend-mode:multiply}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
h1,h2,h3{font-family:var(--serif);font-weight:500;margin:0;font-variant-numeric:lining-nums;letter-spacing:-.005em}
.eticheta{font-family:var(--sans);font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important}}

.fisa{background:var(--fisa);border:1px solid var(--rule);border-radius:4px;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 0 0 1px rgba(255,255,255,.35),0 1px 1px rgba(21,18,16,.04),0 10px 24px -18px rgba(21,18,16,.28);
  transition:box-shadow .5s var(--ease)}
.fisa:hover{box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(255,255,255,.5),0 1px 1px rgba(21,18,16,.05),0 14px 30px -18px rgba(21,18,16,.32)}
.buton{display:inline-flex;align-items:center;gap:8px;padding:9px 15px;border:1px solid var(--rule-2);border-radius:3px;font-size:13.5px;font-weight:600;color:var(--ink);background:var(--fisa);
  transition:border-color .25s var(--ease),background .25s var(--ease),transform .18s var(--ease),color .25s var(--ease)}
.buton:hover{border-color:var(--ink)}
.buton:active{transform:scale(.985)}
.buton.plin{background:var(--accent);border-color:var(--accent);color:#F6EFE3;padding:12px 20px;font-size:15px}
.buton.plin:hover{background:var(--accent-2);border-color:var(--accent-2)}
.buton svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;transition:transform .3s var(--ease)}
.buton:hover svg{transform:translateX(2px)}

/* ——— coloana laterală ——— */
.rail{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;padding:32px 0 22px;background:var(--rail);color:var(--rail-ink);border-right:1px solid var(--rail-rule)}
.brand{display:block;padding:0 26px 18px;margin:0 0 4px;border-bottom:1px solid var(--rail-rule)}
.brand .rand{display:flex;align-items:center;gap:12px}
.brand svg{flex:none;width:34px;height:34px;stroke:var(--alama);fill:none;stroke-width:.9;stroke-linejoin:round}
.brand .nume{font-family:var(--serif);font-weight:600;font-size:29px;line-height:1;letter-spacing:.01em}
.brand small{display:block;margin-top:10px;font-family:var(--sans);font-size:11px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--alama);white-space:nowrap}
.rail nav{position:relative;padding:18px 0}
.rail .eticheta{display:block;padding:0 26px;margin-bottom:8px;color:var(--rail-ink-2)}
.rail nav a{display:block;padding:9px 26px;font-size:15px;font-weight:500;color:var(--rail-ink-2);transition:color .3s var(--ease)}
.rail nav a:hover{color:var(--rail-ink)}
.rail nav a[aria-current]{color:var(--rail-ink);font-weight:600}
.rail .indicator{position:absolute;left:0;width:2px;background:var(--alama);transition:top .38s var(--ease),height .38s var(--ease),opacity .3s}
.rail-foot{position:relative;margin-top:auto;padding:14px 26px 0;border-top:1px solid var(--rail-rule)}
.agenti summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:12px;color:var(--rail-ink-2);transition:color .3s var(--ease)}
.agenti summary:hover{color:var(--rail-ink)}
.agenti summary::-webkit-details-marker{display:none}
.agenti summary i{width:6px;height:6px;border-radius:50%;background:var(--alama);flex:none}
.agenti summary b{font-weight:600;color:var(--rail-ink)}
.agenti .pop{position:absolute;left:18px;right:18px;bottom:calc(100% + 8px);padding:12px 14px;font-size:12.5px;color:var(--ink-2);animation:apare .3s var(--ease)}
.agenti .pop .eticheta{padding:0;margin-bottom:6px;color:var(--ink-3)}
.agenti .pop dl{margin:0;display:grid;grid-template-columns:1fr auto;gap:3px 12px}
.agenti .pop dt{font-weight:500}
.agenti .pop dd{margin:0;font-weight:600;color:var(--ink)}
.agenti .pop p{margin:8px 0 0;font-size:12.5px;color:var(--ink-3)}
@keyframes apare{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}

body.varianta-b .rail{background:var(--fisa-3);color:var(--ink);border-right-color:var(--rule)}
body.varianta-b .brand{border-color:var(--rule)}
body.varianta-b .rail .eticheta,body.varianta-b .rail nav a,body.varianta-b .agenti summary{color:var(--ink-3)}
body.varianta-b .rail nav a:hover,body.varianta-b .rail nav a[aria-current],body.varianta-b .agenti summary b{color:var(--ink)}
body.varianta-b .rail-foot{border-color:var(--rule)}

/* ——— pagina ——— */
.page{min-width:0;max-width:1340px;padding:34px 64px 72px}
.top{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:26px}
.top h1{font-size:34px;line-height:1.05}
.top h1 em{font-style:italic;font-weight:500}
.top .eticheta{display:block;margin-top:6px}
.cmd{display:flex;align-items:center;gap:10px;width:300px;padding:9px 10px 9px 14px;border-radius:4px;color:var(--ink-2);cursor:text;text-align:left}
.cmd svg{flex:none;width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round}
.cmd span{flex:1;font-size:14px;color:var(--ink-3)}
.cmd kbd{font-family:var(--sans);font-size:11px;font-weight:600;letter-spacing:.04em;color:var(--ink-3);padding:2px 6px;border:1px solid var(--rule-2);border-radius:3px;background:var(--fisa-2)}

/* paleta de comenzi */
.paleta{position:fixed;inset:0;z-index:80;display:grid;place-items:start center;padding-top:14vh}
.paleta[hidden]{display:none}
.paleta .fundal{position:absolute;inset:0;background:rgba(60,48,36,.28);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:fundal .3s var(--ease)}
@keyframes fundal{from{opacity:0}to{opacity:1}}
.paleta .panou-cmd{position:relative;width:min(620px,92vw);padding:0;overflow:hidden;animation:apare .32s var(--ease)}
.paleta input{width:100%;padding:16px 20px;border:0;border-bottom:1px solid var(--rule);background:none;font:inherit;font-size:16px;color:var(--ink)}
.paleta input::placeholder{color:var(--ink-3)}
.paleta input:focus{outline:none}
.paleta ol{margin:0;padding:8px;list-style:none;max-height:min(420px,56vh);overflow:auto}
.paleta li{display:flex;align-items:baseline;gap:12px;padding:9px 12px;border-radius:3px;font-size:14px;cursor:pointer;transition:background .2s var(--ease)}
.paleta li .fel{flex:none;min-width:64px;font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.paleta li .text{flex:1}
.paleta li .text small{margin-left:8px;color:var(--ink-3)}
.paleta li[aria-selected="true"]{background:var(--fisa-2);box-shadow:inset 2px 0 0 var(--alama)}
.paleta .ajutor{margin:0;padding:10px 20px;border-top:1px solid var(--rule);font-size:11.5px;color:var(--ink-3)}
.paleta .ajutor kbd{font-family:var(--sans);padding:1px 5px;border:1px solid var(--rule-2);border-radius:3px;background:var(--fisa-2);font-size:10.5px}
.paleta .nimic{padding:18px 12px;font-size:14px;color:var(--ink-3)}

/* sesiunea de azi */
.sesiune{position:relative;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:48px;padding:36px 44px 36px 40px;overflow:hidden}
.sesiune .eticheta{display:block;margin-bottom:12px}
.sesiune h2{font-size:31px;line-height:1.1}
.sesiune .sub{margin:5px 0 0;font-size:13.5px;color:var(--ink-2)}
.pasi{display:flex;gap:5px;margin:20px 0 10px}
.pasi i{flex:1;height:6px;border-radius:1px;background:var(--neinceput);transform-origin:left;transition:background .4s var(--ease)}
.pasi i.gata{background:var(--ink)}
.pasi i.gresit{background:var(--fragil)}
.pasi i.acum{outline:1px solid var(--alama);outline-offset:1px;background:var(--fisa)}
.sesiune .runda-text{margin:0 0 22px;font-size:13.5px;color:var(--ink-2)}
.sesiune .actiuni{display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.sesiune .leg{display:inline-flex;align-items:center;gap:6px;font-size:13.5px;font-weight:600;color:var(--accent);transition:gap .3s var(--ease)}
.sesiune .leg:hover{gap:10px}
.sesiune .leg svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.sesiune .col{position:relative;z-index:1;padding-left:44px;border-left:1px solid var(--rule)}
.bloc + .bloc{margin-top:22px;padding-top:18px;border-top:1px solid var(--rule)}
.bloc .valoare{font-family:var(--serif);font-weight:500;font-size:30px;line-height:1.1}
.bloc p{margin:6px 0 0;font-size:13px;color:var(--ink-2)}
.rigla{display:block;width:100%;height:40px;margin-top:4px;overflow:visible}
.rigla text{font-family:var(--sans);font-size:10.5px;font-weight:600;fill:var(--ink-3)}
.rigla .grad{stroke:var(--rule-2);stroke-width:1}
.rigla .grad.mare{stroke:var(--ink-3)}
.rigla .prag{stroke:var(--alama);stroke-width:1}
.rigla .interval{fill:rgba(110,27,32,.13)}
.rigla .halo{fill:rgba(110,27,32,.14);transition:cx 1.1s var(--ease)}
.rigla .ac{fill:var(--accent);stroke:var(--fisa);stroke-width:1.5;transition:cx 1.1s var(--ease)}
.zile{display:flex;gap:6px;margin:4px 0 0}
.zile span{display:grid;grid-template-rows:14px 24px;justify-items:center;width:32px;font-size:12px;font-weight:600;color:var(--ink-2)}
.zile small{font-size:10px;font-weight:600;letter-spacing:.04em;color:var(--ink-3)}
.zile i{display:grid;place-items:center;width:32px;height:24px;border:1px solid var(--rule-2);border-radius:2px;font-style:normal;background:var(--fisa)}
.zile .da i{background:var(--ink);border-color:var(--ink);color:var(--fisa)}
.zile .azi i{outline:1px solid var(--alama);outline-offset:2px}
.sesiune .filigran{position:absolute;right:-22px;bottom:-70px;width:290px;height:auto;mix-blend-mode:multiply;opacity:.15;pointer-events:none;z-index:0;-webkit-mask-image:linear-gradient(to top left,#000 35%,transparent 78%);mask-image:linear-gradient(to top left,#000 35%,transparent 78%)}

/* harta de stăpânire */
.harta{position:relative;margin-top:28px;padding:32px 44px 28px 40px}
.harta .cap{display:flex;align-items:flex-start;justify-content:space-between;gap:24px}
.harta h2{font-size:31px;line-height:1.1}
.harta .cap p{margin:5px 0 0;font-size:13.5px;color:var(--ink-2)}
.ajutor-btn{position:relative;flex:none;width:26px;height:26px;border:1px solid var(--rule-2);border-radius:50%;font-family:var(--serif);font-size:16px;color:var(--ink-3);display:grid;place-items:center;transition:border-color .25s var(--ease),color .25s var(--ease)}
.ajutor-btn:hover,.ajutor-btn[aria-expanded="true"]{border-color:var(--ink);color:var(--ink)}
.ajutor-pop{position:absolute;right:44px;top:72px;z-index:5;width:360px;padding:16px 18px;font-size:12.5px;color:var(--ink-2);animation:apare .3s var(--ease)}
.ajutor-pop[hidden]{display:none}
.ajutor-pop dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:6px 12px}
.ajutor-pop dt{font-weight:600;color:var(--ink)}
.ajutor-pop dd{margin:0}
.ajutor-pop i{display:inline-block;width:9px;height:9px;margin-right:6px;border-radius:1px;vertical-align:baseline}
.ajutor-pop p{margin:10px 0 0;font-size:12px;color:var(--ink-3)}
.file{position:relative;display:flex;gap:4px;flex-wrap:wrap;margin:18px 0 0;padding:0 0 12px;list-style:none;border-bottom:1px solid var(--rule)}
.file button{padding:7px 12px;border-radius:3px;font-size:13.5px;font-weight:500;color:var(--ink-2);transition:color .3s var(--ease),background .3s var(--ease)}
.file button:hover{background:var(--fisa-2);color:var(--ink)}
.file button[aria-selected="true"]{color:var(--ink);font-weight:600}
.file button small{margin-left:6px;font-size:11.5px;color:var(--ink-3)}
.file .glisor{position:absolute;top:0;height:2px;background:var(--accent);transition:left .38s var(--ease),width .38s var(--ease),top .38s var(--ease)}
.corp{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:0 44px;margin-top:6px}
.randuri{margin:0;padding:0;list-style:none}
.randuri li{display:grid;grid-template-columns:200px minmax(0,1fr) 44px;align-items:center;gap:16px;padding:7px 8px 7px 12px;border-radius:3px;cursor:pointer;
  transition:background .3s var(--ease),box-shadow .3s var(--ease),transform .18s var(--ease)}
.randuri li:hover{background:var(--fisa-2)}
.randuri li:active{transform:scale(.995)}
.randuri li.ales{background:var(--fisa-2);box-shadow:inset 2px 0 0 var(--alama)}
.randuri .nume{font-size:13.5px;font-weight:500;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.randuri .nume b{display:inline-block;min-width:30px;font-weight:600;font-size:11px;letter-spacing:.08em;color:var(--ink-3)}
.bara{display:flex;height:14px;border-radius:1px;overflow:hidden;background:var(--neinceput)}
.bara i{display:block;height:100%;width:0;transition:width .9s var(--ease)}
.bara .s{background:var(--stapanit)}
.bara .c{background:var(--consolidare)}
.bara .f{background:var(--fragil)}
.randuri .n{font-size:12.5px;font-weight:600;color:var(--ink-2);text-align:right}
.gol{padding:28px 26px;border:1px dashed var(--rule-2);border-radius:4px;font-size:14px;color:var(--ink-2)}
.panou{padding-left:40px;border-left:1px solid var(--rule)}
.panou .continut{transition:opacity .22s var(--ease),transform .32s var(--ease)}
.panou .continut.schimba{opacity:0;transform:translateY(5px)}
.panou .eticheta{display:block;margin-bottom:8px}
.panou h3{font-size:24px;line-height:1.15;min-height:2.3em}
.panou h3 span{color:var(--accent);margin-right:8px}
.panou .cifre{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px;margin:14px 0 0;padding:0;list-style:none}
.panou .cifre li{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)}
.panou .cifre b{display:block;font-family:var(--serif);font-weight:500;font-size:25px;letter-spacing:0;text-transform:none;color:var(--ink);line-height:1.1}
.panou .cifre i{display:inline-block;width:8px;height:8px;margin-right:5px;border-radius:1px;vertical-align:baseline}
.panou .actiuni{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}
.panou .mini{margin-top:22px;padding-top:14px;border-top:1px solid var(--rule)}
.panou .mini .eticheta{margin-bottom:6px}
.panou .mini .eticheta span{text-transform:none;letter-spacing:0;font-weight:500}
.ideograma{display:block;width:100%;height:auto;overflow:visible}
.ideograma .contur{fill:none;stroke:var(--ink-2);stroke-width:1}
.ideograma .regiune{fill:rgba(110,27,32,.2);transition:x .55s var(--ease),width .55s var(--ease)}
.ideograma .acolada{fill:none;stroke:var(--alama);stroke-width:1.2;transition:d .55s var(--ease)}
.ideograma .brat{font-family:var(--sans);font-size:10px;font-weight:600;letter-spacing:.1em;fill:var(--ink-3)}
.legenda{display:flex;gap:14px 20px;flex-wrap:wrap;margin:20px 0 0;padding:16px 0 0;list-style:none;border-top:1px solid var(--rule);font-size:12.5px;color:var(--ink-2)}
.legenda li{display:flex;align-items:center;gap:7px}
.legenda i{display:inline-block;width:12px;height:12px;border-radius:1px}
.legenda b{font-weight:600;color:var(--ink)}

/* materiile */
.materii-sectiune{margin-top:34px}
.materii-sectiune h2{font-size:31px;line-height:1.1}
.materii-sectiune .eticheta{display:block;margin:18px 0 10px}
.active{margin:0;padding:8px 44px 8px 40px;list-style:none}
.active li{display:grid;grid-template-columns:210px minmax(0,1fr) auto auto;align-items:center;gap:26px;padding:16px 0;border-bottom:1px solid var(--rule)}
.active li:last-child{border-bottom:0}
.active .nume{font-family:var(--serif);font-weight:500;font-size:25px;line-height:1.1}
.active .nume small{display:block;font-family:var(--sans);font-size:12.5px;color:var(--ink-2);margin-top:3px}
.active .bara{height:10px}
.insigna{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:2px;font-size:12px;font-weight:600;color:var(--accent);background:rgba(110,27,32,.08)}
.insigna i{width:6px;height:6px;border-radius:50%;background:var(--accent)}
.neincepute{margin:0;padding:0;list-style:none;border-top:1px solid var(--rule)}
.neincepute li{display:grid;grid-template-columns:210px minmax(0,1fr) auto;align-items:center;gap:26px;padding:11px 12px 11px 0;border-bottom:1px solid var(--rule);transition:background .3s var(--ease)}
.neincepute li:hover{background:rgba(251,248,241,.6)}
.neincepute .nume{font-family:var(--serif);font-weight:500;font-size:21px;line-height:1.1}
.neincepute .nota{font-size:13px;color:var(--ink-2)}
.neincepute a{font-size:13px;font-weight:600;color:var(--ink-3);transition:color .3s var(--ease)}
.neincepute a:hover{color:var(--accent)}

@media (max-width:1180px){.sesiune{grid-template-columns:1fr}.sesiune .col{padding:0;border:0}.sesiune .filigran{display:none}.corp{grid-template-columns:1fr}.panou{padding:18px 0 0;border-left:0;border-top:1px solid var(--rule);margin-top:14px}}
@media (max-width:760px){body{grid-template-columns:1fr}.rail{position:static;height:auto}.page{padding:22px 18px 48px}.randuri li,.active li,.neincepute li{grid-template-columns:1fr}}
</style>
</head>
<body class="varianta-a">

<aside class="rail" aria-label="Navigare">
  <a class="brand" href="#">
    <span class="rand"><svg viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15"/><rect x="6.4" y="6.4" width="21.2" height="21.2"/><path d="M17 2v30M2 17h30"/><circle cx="17" cy="17" r="4.2"/></svg><span class="nume">Cognito</span></span>
    <small>Ex libris · Andrei · An II</small>
  </a>
  <nav aria-label="Studiu" id="nav">
    <span class="indicator" id="indicator" aria-hidden="true"></span>
    <span class="eticheta">Studiu</span>
    <a href="#" aria-current="page">Acasă</a>
    <a href="#">Bibliotecă</a>
    <a href="#">Dicționar Apis</a>
    <a href="#">Grile</a>
    <a href="#">Plan și progres</a>
    <a href="#">Statistici</a>
  </nav>
  <div class="rail-foot">
    <details class="agenti">
      <summary><i aria-hidden="true"></i><span id="agenti-sumar"></span></summary>
      <div class="pop fisa"><span class="eticheta">Uzura agenților</span><dl id="agenti"></dl><p>Cota săptămânală folosită de fiecare agent.</p></div>
    </details>
  </div>
</aside>

<main class="page">
  <header class="top">
    <div><h1>Bun venit, <em>Andrei</em></h1><span class="eticheta">Medicină generală · Anul II</span></div>
    <button class="cmd fisa" id="cmd" type="button" aria-haspopup="dialog" aria-controls="paleta"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><span>Caută sau sari la…</span><kbd>⌘K</kbd></button>
  </header>

  <section class="sesiune fisa" aria-labelledby="t-sesiune">
    <div>
      <span class="eticheta" id="t-sesiune">Sesiunea de azi</span>
      <h2 id="sesiune-titlu"></h2>
      <p class="sub" id="sesiune-sub"></p>
      <div class="pasi" id="pasi" aria-hidden="true"></div>
      <p class="runda-text" id="runda-text"></p>
      <div class="actiuni">
        <a class="buton plin" href="#" id="continua">Continuă runda <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg></a>
        <a class="leg" href="#" id="fragile-leg"></a>
      </div>
    </div>
    <div class="col">
      <div class="bloc">
        <span class="eticheta">Estimare la examen</span>
        <div class="valoare" id="estimare"></div>
        <svg class="rigla" id="rigla" aria-hidden="true"></svg>
        <p id="estimare-text"></p>
      </div>
      <div class="bloc">
        <span class="eticheta">Ritmul de studiu</span>
        <div class="zile" id="zile"></div>
        <p id="serie"></p>
      </div>
    </div>
    <img class="filigran" src="surse/inima.webp" width="303" height="421" alt="">
  </section>

  <section class="harta fisa" aria-labelledby="t-harta">
    <div class="cap">
      <div><h2 id="t-harta">Harta de stăpânire</h2><p id="harta-sub"></p></div>
      <button class="ajutor-btn" id="ajutor-btn" type="button" aria-expanded="false" aria-controls="ajutor-pop" aria-label="Ce înseamnă stările">?</button>
    </div>
    <div class="ajutor-pop fisa" id="ajutor-pop" hidden>
      <dl>
        <dt><i style="background:var(--stapanit)"></i>Stăpânit</dt><dd>răspuns corect și la revenire, în altă zi: cunoaștere fixată în arhiva ta</dd>
        <dt><i style="background:var(--consolidare)"></i>În consolidare</dt><dd>testat, ultima dată corect; se fixează la revenire</dd>
        <dt><i style="background:var(--fragil)"></i>Fragil</dt><dd>ultima încercare greșită; acestea sunt „de reluat”</dd>
        <dt><i style="background:var(--neinceput)"></i>Neînceput</dt><dd>nicio încercare</dd>
      </dl>
      <p>O cerință e o afirmație verificabilă din carte. Benzile cromozomului: UCSC cytoBand, GRCh38; un capitol ocupă o regiune, împărțire vizuală.</p>
    </div>
    <ul class="file" id="file" role="tablist"><span class="glisor" id="glisor" aria-hidden="true"></span></ul>
    <div class="corp">
      <div id="harta-corp"></div>
      <aside class="panou" id="panou">
        <div class="continut" id="panou-continut">
          <span class="eticheta" id="p-eticheta"></span>
          <h3 id="p-titlu"></h3>
          <ul class="cifre" id="p-cifre"></ul>
          <div class="actiuni" id="p-actiuni"></div>
        </div>
        <div class="mini" id="p-mini">
          <span class="eticheta">Pe cromozomul 1 · <span id="p-benzi"></span></span>
          <svg class="ideograma" id="ideograma" viewBox="0 0 300 46" role="img" aria-label="Cromozomul 1 cu benzi G; regiunea capitolului ales"></svg>
        </div>
      </aside>
    </div>
    <ul class="legenda" id="legenda"></ul>
  </section>

  <section class="materii-sectiune" aria-labelledby="t-materii">
    <h2 id="t-materii">Materiile tale</h2>
    <span class="eticheta">În studiu</span>
    <ul class="active fisa" id="active"></ul>
    <span class="eticheta" id="t-neincepute"></span>
    <ul class="neincepute" id="neincepute"></ul>
  </section>
</main>

<div class="paleta" id="paleta" hidden role="dialog" aria-modal="true" aria-label="Sari la">
  <div class="fundal" id="paleta-fundal"></div>
  <div class="panou-cmd fisa">
    <input id="paleta-cauta" type="text" placeholder="Sari la o materie, un capitol, o acțiune…" autocomplete="off" spellcheck="false">
    <ol id="paleta-lista" role="listbox"></ol>
    <p class="ajutor"><kbd>↑</kbd> <kbd>↓</kbd> alege · <kbd>Enter</kbd> deschide · <kbd>Esc</kbd> închide</p>
  </div>
</div>

<script id="date" type="application/json">__DATE__</script>
<script>
(function(){
  const D = JSON.parse(document.getElementById('date').textContent);
  const $ = (id) => document.getElementById(id);
  const pct = (x) => Math.round(x*100) + '%';
  const svgNS = 'http://www.w3.org/2000/svg';
  const el = (n, at, txt) => { const e = document.createElementNS(svgNS, n); for (const k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; };
  const caps = D.capitole;
  const plural = (n, s, p) => n + ' ' + (n === 1 ? s : p);
  const raf2 = (f) => requestAnimationFrame(() => requestAnimationFrame(f));
  const porneste = (radacina) => raf2(() => radacina.querySelectorAll('.bara i[data-w]').forEach(i => { i.style.width = i.dataset.w; }));

  // —— coloana: indicatorul glisant ——
  const nav = $('nav'), ind = $('indicator');
  const muta = (a) => { if (!a) return; ind.style.top = (a.offsetTop + 10) + 'px'; ind.style.height = (a.offsetHeight - 20) + 'px'; };
  const activ = () => nav.querySelector('a[aria-current]');
  muta(activ());
  nav.querySelectorAll('a').forEach(a => a.addEventListener('mouseenter', () => muta(a)));
  nav.addEventListener('mouseleave', () => muta(activ()));

  // —— sesiunea de azi ——
  const R = D.runda;
  const capRunda = caps.find(c => R && R.profil && R.profil.includes('capitolul ' + (caps.indexOf(c)+1) + ' ')) || caps[0];
  $('sesiune-titlu').textContent = 'Genetică · capitolul ' + capRunda.nr + ', ' + D.carte;
  $('sesiune-sub').textContent = capRunda.titlu;
  if (R && R.total) {
    $('pasi').innerHTML = Array.from({length:R.total}, (_, i) => '<i class="' + (i < R.raspunse ? (i < R.gresite ? 'gresit' : 'gata') : (i === R.raspunse ? 'acum' : '')) + '"></i>').join('');
    $('runda-text').textContent = 'Runda începută: ' + R.raspunse + ' din ' + R.total + ' răspunse' + (R.gresite ? ', ' + plural(R.gresite, 'greșită', 'greșite') : '') + ' · continui de la întrebarea ' + (R.raspunse + 1);
  } else { $('pasi').remove(); $('runda-text').textContent = 'Nicio rundă începută.'; }
  $('fragile-leg').innerHTML = plural(D.totalFragile, 'cerință fragilă', 'cerințe fragile') + ' de reluat <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>';

  // rigla de precizie a estimării: gradații la 5 % și 10 %, pragul de 50 %, intervalul, acul cu halo care se așază
  const E = D.estimate, rg = $('rigla');
  if (E.rate == null) { $('estimare').textContent = '—'; $('estimare-text').textContent = 'Nicio încercare punctată încă.'; }
  else {
    $('estimare').textContent = pct(E.rate);
    $('estimare-text').textContent = 'intervalul probabil ' + pct(E.low) + '–' + pct(E.high) + ', din ' + plural(E.tested, 'încercare punctată', 'încercări punctate');
    const Y = 16;
    rg.appendChild(el('line', { class:'grad mare', x1:'0%', x2:'100%', y1:Y, y2:Y }));
    for (let t = 0; t <= 100; t += 5) {
      const mare = t % 10 === 0, h = t % 50 === 0 ? 9 : mare ? 6 : 3.5;
      rg.appendChild(el('line', { class:'grad' + (mare ? ' mare' : ''), x1:t+'%', x2:t+'%', y1:Y, y2:Y - h }));
    }
    rg.appendChild(el('line', { class:'prag', x1:'50%', x2:'50%', y1:Y - 12, y2:Y + 7 }));
    rg.appendChild(el('rect', { class:'interval', x:pct(E.low), width:Math.round((E.high-E.low)*100)+'%', y:Y + 1, height:5 }));
    const halo = el('circle', { class:'halo', cy:Y, r:9 }), ac = el('circle', { class:'ac', cy:Y, r:4 });
    halo.style.cx = '0%'; ac.style.cx = '0%'; rg.appendChild(halo); rg.appendChild(ac);
    raf2(() => { halo.style.cx = pct(E.rate); ac.style.cx = pct(E.rate); });
    rg.appendChild(el('text', { x:'0%', y:Y + 20 }, '0'));
    rg.appendChild(el('text', { x:'50%', y:Y + 20, 'text-anchor':'middle' }, '50'));
    rg.appendChild(el('text', { x:'100%', y:Y + 20, 'text-anchor':'end' }, '100%'));
  }
  const ZI = ['Du','Lu','Ma','Mi','Jo','Vi','Sâ'], azi = D.zile[D.zile.length-1][0];
  $('zile').innerHTML = D.zile.map(([iso, da]) => { const d = new Date(iso + 'T12:00:00');
    return '<span class="' + (da ? 'da ' : '') + (iso === azi ? 'azi' : '') + '" title="' + iso + '"><small>' + ZI[d.getDay()] + '</small><i>' + d.getDate() + '</i></span>'; }).join('');
  $('serie').textContent = 'Serie: ' + plural(D.serie, 'zi', 'zile') + ' · ultimele cinci zile';

  // —— agenții ——
  $('agenti').innerHTML = D.agenti.map(a => '<dt>' + a.nume + '</dt><dd>' + (a.cota == null ? '—' : pct(a.cota)) + '</dd>').join('');
  $('agenti-sumar').innerHTML = 'Agenți · ' + D.agenti[0].nume + ' <b>' + pct(D.agenti[0].cota) + '</b>';

  // —— harta de stăpânire ——
  const materii = D.materii.map(m => Object.assign({}, m, m.id === 'Genetica' ? { capitole:caps } : {}));
  const maxTotal = Math.max(...caps.map(c => c.total));
  $('harta-sub').textContent = 'Cerințele fiecărui capitol, în patru stări.';
  const tot = { s:D.totalConfirmate, c:D.totalTestate - D.totalConfirmate - D.totalFragile, f:D.totalFragile, n:D.totalCerinte - D.totalTestate };
  $('legenda').innerHTML = [['--stapanit','Stăpânit',tot.s],['--consolidare','În consolidare',tot.c],['--fragil','Fragil',tot.f],['--neinceput','Neînceput',tot.n]]
    .map(([v, n, k]) => '<li><i style="background:var(' + v + ')"></i>' + n + ' <b>' + k + '</b></li>').join('');
  const ajutorBtn = $('ajutor-btn'), ajutorPop = $('ajutor-pop');
  ajutorBtn.addEventListener('click', () => { const d = ajutorPop.hidden; ajutorPop.hidden = !d; ajutorBtn.setAttribute('aria-expanded', String(d)); });
  document.addEventListener('click', e => { if (!ajutorPop.hidden && !ajutorPop.contains(e.target) && e.target !== ajutorBtn) { ajutorPop.hidden = true; ajutorBtn.setAttribute('aria-expanded', 'false'); } });

  const file = $('file'), glisor = $('glisor');
  file.insertAdjacentHTML('beforeend', materii.map((m, i) => '<li role="presentation"><button role="tab" data-i="' + i + '" aria-selected="' + (i === 0) + '">' + m.nume + '<small>' + (m.capitole ? m.capitole.length + ' capitole' : m.nota.replace(/ \/ /g,'/').replace(' intrări stăpânite',' stăpânite')) + '</small></button></li>').join(''));
  const mutaGlisor = (b) => { glisor.style.left = b.offsetLeft + 'px'; glisor.style.width = b.offsetWidth + 'px'; glisor.style.top = (b.offsetTop + b.offsetHeight + 1) + 'px'; };
  file.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) arataMateria(+b.dataset.i); });

  // cromozomul mic se desenează o dată; regiunea și acolada doar glisează
  const C = D.cromozom, L = C.length, X0 = 3, X1 = 297, YC = 24, H = 9, W = 4.5, RR = 8, T = 14;
  const xAt = (bp) => X0 + (X1 - X0) * bp / L, xc = xAt(C.centromere[1]);
  const corp = 'M' + (X0+RR) + ' ' + (YC-H) + ' H' + (xc-T) + ' C' + (xc-T/2) + ' ' + (YC-H) + ' ' + (xc-T/2) + ' ' + (YC-W) + ' ' + xc + ' ' + (YC-W) +
    ' C' + (xc+T/2) + ' ' + (YC-W) + ' ' + (xc+T/2) + ' ' + (YC-H) + ' ' + (xc+T) + ' ' + (YC-H) + ' H' + (X1-RR) + ' A' + RR + ' ' + H + ' 0 0 1 ' + (X1-RR) + ' ' + (YC+H) +
    ' H' + (xc+T) + ' C' + (xc+T/2) + ' ' + (YC+H) + ' ' + (xc+T/2) + ' ' + (YC+W) + ' ' + xc + ' ' + (YC+W) + ' C' + (xc-T/2) + ' ' + (YC+W) + ' ' + (xc-T/2) + ' ' + (YC+H) + ' ' + (xc-T) + ' ' + (YC+H) +
    ' H' + (X0+RR) + ' A' + RR + ' ' + H + ' 0 0 1 ' + (X0+RR) + ' ' + (YC-H) + ' Z';
  const svg = $('ideograma');
  const defs = el('defs', {}), clip = el('clipPath', { id:'corp-mic' }); clip.appendChild(el('path', { d:corp })); defs.appendChild(clip);
  const grad = el('linearGradient', { id:'cil-mic', x1:0, y1:0, x2:0, y2:1 });
  [['0','rgba(255,252,244,.5)'],['.4','rgba(255,252,244,0)'],['.6','rgba(21,18,16,0)'],['1','rgba(21,18,16,.3)']].forEach(([o, k]) => grad.appendChild(el('stop', { offset:o, 'stop-color':k })));
  defs.appendChild(grad); svg.appendChild(defs);
  const culoare = { gneg:'#F8F2E6', gpos25:'#D4C7B1', gpos50:'#A99785', gpos75:'#746454', gpos100:'#3A3028', acen:'#B8948E', gvar:'#C3B29C', stalk:'#C3B29C' };
  const g = el('g', { 'clip-path':'url(#corp-mic)' }); let prev = 0;
  C.bands.forEach(([end, name, stain]) => { g.appendChild(el('rect', { x:xAt(prev), y:YC-H, width:Math.max(.4, xAt(end)-xAt(prev)), height:2*H, fill:culoare[stain] || '#C3B29C' })); prev = end; });
  g.appendChild(el('rect', { x:X0, y:YC-H, width:X1-X0, height:2*H, fill:'url(#cil-mic)' }));
  const regiune = el('rect', { class:'regiune', y:YC-H, height:2*H }); g.appendChild(regiune);
  svg.appendChild(g);
  svg.appendChild(el('path', { class:'contur', d:corp }));
  const acolada = el('path', { class:'acolada' }); svg.appendChild(acolada);
  svg.appendChild(el('text', { class:'brat', x:X0, y:YC+H+11 }, 'p'));
  svg.appendChild(el('text', { class:'brat', x:X1, y:YC+H+11, 'text-anchor':'end' }, 'q'));
  function arataRegiunea(c){
    const x1 = xAt(c.region.start), x2 = xAt(c.region.end);
    regiune.style.x = x1 + 'px'; regiune.style.width = (x2 - x1) + 'px';
    acolada.style.d = 'path("M' + x1.toFixed(2) + ' ' + (YC-H-7) + ' v3 H' + x2.toFixed(2) + ' v-3")';
  }

  let materiaCurenta = 0, alesId = null;
  function arataMateria(i){
    materiaCurenta = i;
    const m = materii[i];
    file.querySelectorAll('button').forEach(b => { b.setAttribute('aria-selected', String(+b.dataset.i === i)); if (+b.dataset.i === i) mutaGlisor(b); });
    $('p-mini').hidden = !m.capitole;
    if (!m.capitole) {
      $('harta-corp').innerHTML = '<div class="gol">' + m.nume + ' n-are încă cerințe pe capitole. În bibliotecă: ' + m.nota + '. Harta apare după prima extragere a cerințelor din sursa materiei.</div>';
      schimbaPanoul(() => {
        $('p-eticheta').textContent = 'Următorul pas'; $('p-titlu').textContent = m.nume;
        $('p-cifre').innerHTML = ''; $('p-actiuni').innerHTML = '<a class="buton" href="#">Alege sursa</a>';
      });
      return;
    }
    $('harta-corp').innerHTML = '<ol class="randuri">' + m.capitole.map(c => {
      const w = (x) => (100 * x / c.total).toFixed(2) + '%';
      return '<li data-id="' + c.id + '" tabindex="0" role="button" aria-label="Capitolul ' + c.nr + ', ' + c.titlu + '"><span class="nume"><b>' + c.nr + '</b>' + c.eticheta + '</span>' +
        '<span class="bara" style="width:' + (100 * c.total / maxTotal).toFixed(1) + '%" title="' + c.testate + ' din ' + c.total + ' testate"><i class="s" data-w="' + w(c.confirmate) + '"></i><i class="c" data-w="' + w(c.consolidare) + '"></i><i class="f" data-w="' + w(c.fragile) + '"></i></span>' +
        '<span class="n">' + c.total + '</span></li>';
    }).join('') + '</ol>';
    porneste($('harta-corp'));
    $('harta-corp').querySelectorAll('li').forEach(li => {
      li.addEventListener('click', () => alege(li.dataset.id));
      li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alege(li.dataset.id); } });
    });
    const implicit = [...m.capitole].sort((a, b) => (b.fragile - a.fragile) || (b.testate - a.testate))[0];
    alege(implicit.id, implicit.fragile > 0, true);
  }
  function schimbaPanoul(f){
    const p = $('panou-continut'); p.classList.add('schimba');
    setTimeout(() => { f(); p.classList.remove('schimba'); }, 130);
  }
  function alege(id, castig, fara){
    if (id === alesId && !fara) return;
    alesId = id;
    const c = caps.find(k => k.id === id), nein = c.total - c.testate;
    document.querySelectorAll('.randuri li').forEach(li => li.classList.toggle('ales', li.dataset.id === id));
    const umple = () => {
      $('p-eticheta').textContent = castig ? 'Cel mai mare câștig acum' : 'Capitolul ales';
      $('p-titlu').innerHTML = '<span>' + c.nr + '</span>' + c.titlu;
      $('p-cifre').innerHTML = '<li><b><i style="background:var(--stapanit)"></i>' + c.confirmate + '</b>stăpânite</li><li><b><i style="background:var(--consolidare)"></i>' + c.consolidare + '</b>în consolidare</li><li><b><i style="background:var(--fragil)"></i>' + c.fragile + '</b>fragile</li><li><b><i style="background:var(--neinceput)"></i>' + nein + '</b>neîncepute</li>';
      $('p-actiuni').innerHTML = (c.fragile ? '<a class="buton plin" href="#" style="padding:9px 14px;font-size:13.5px">Antrenează fragilele</a>' : '') + '<a class="buton" href="#">Grile din capitol · ' + c.grile + '</a><a class="buton" href="' + D.pdf + '#page=' + c.paginaPdf + '">Carte · p. ' + c.de + '</a>';
      $('p-benzi').textContent = 'benzile ' + c.region.label;
    };
    if (fara) umple(); else schimbaPanoul(umple);
    arataRegiunea(c);
  }
  arataMateria(0);
  window.addEventListener('resize', () => { const b = file.querySelector('button[aria-selected="true"]'); if (b) mutaGlisor(b); muta(activ()); });

  // —— materiile ——
  const inStudiu = [], deInceput = [];
  D.materii.forEach(m => {
    const f = m.nota.match(/^(\d+)\s*\/\s*(\d+)\s+(.+)$/);
    if (m.id === 'Genetica') inStudiu.push(Object.assign({}, m, { bara:tot, total:D.totalCerinte, text:D.totalTestate + ' din ' + D.totalCerinte + ' cerințe testate · ' + D.carte, insigna:D.totalFragile ? D.totalFragile + ' de reluat' : null }));
    else if (f) inStudiu.push(Object.assign({}, m, { bara:{ s:+f[1], c:0, f:0 }, total:+f[2], text:f[1] + ' din ' + f[2] + ' ' + f[3] + ' · dicționarul Apis', insigna:null }));
    else deInceput.push(m);
  });
  $('active').innerHTML = inStudiu.map(m => {
    const w = (x) => (100 * x / m.total).toFixed(2) + '%';
    return '<li><div class="nume">' + m.nume + '<small>' + m.text + '</small></div>' +
      '<span class="bara"><i class="s" data-w="' + w(m.bara.s) + '"></i><i class="c" data-w="' + w(m.bara.c) + '"></i><i class="f" data-w="' + w(m.bara.f) + '"></i></span>' +
      '<span>' + (m.insigna ? '<span class="insigna"><i></i>' + m.insigna + '</span>' : '') + '</span><a class="buton" href="#">Continuă</a></li>';
  }).join('');
  porneste($('active'));
  $('t-neincepute').textContent = 'De început · ' + deInceput.reduce((s, m) => s + parseInt(m.nota), 0) + ' materiale în bibliotecă';
  $('neincepute').innerHTML = deInceput.map(m => '<li><span class="nume">' + m.nume + '</span><span class="nota">' + m.nota + ' · nicio cerință extrasă</span><a href="#">Începe →</a></li>').join('');

  // —— paleta de comenzi (⌘K): materii, capitole, acțiuni; ↑ ↓ Enter Esc ——
  const paleta = $('paleta'), pIn = $('paleta-cauta'), pLista = $('paleta-lista');
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const intrari = [
    { fel:'Acțiune', text:'Continuă runda', sub:D.runda ? D.runda.profil : '', fa:() => $('continua').focus() },
    { fel:'Acțiune', text:'Reia cerințele fragile', sub:plural(D.totalFragile, 'cerință', 'cerințe'), fa:() => $('fragile-leg').focus() },
    { fel:'Acțiune', text:'Deschide cartea', sub:D.carte, fa:() => window.open(D.pdf) },
    ...materii.map((m, i) => ({ fel:'Materie', text:m.nume, sub:m.capitole ? m.capitole.length + ' capitole' : m.nota, fa:() => { arataMateria(i); $('t-harta').scrollIntoView({ behavior:'smooth', block:'start' }); } })),
    ...caps.map(c => ({ fel:'Capitol', text:c.nr + ' · ' + c.titlu, sub:c.testate + '/' + c.total + ' testate', fa:() => { if (materiaCurenta !== 0) arataMateria(0); alege(c.id); $('t-harta').scrollIntoView({ behavior:'smooth', block:'start' }); } })),
    ...['Bibliotecă','Dicționar Apis','Grile','Plan și progres','Statistici'].map(n => ({ fel:'Pagină', text:n, sub:'', fa:() => {} })),
  ];
  let vizibile = [], sel = 0;
  function filtreaza(){
    const q = norm(pIn.value.trim());
    vizibile = q ? intrari.filter(e => norm(e.text + ' ' + e.sub + ' ' + e.fel).includes(q)) : intrari.slice(0, 12);
    sel = 0; redaLista();
  }
  function redaLista(){
    pLista.innerHTML = vizibile.length ? vizibile.map((e, i) => '<li role="option" data-i="' + i + '" aria-selected="' + (i === sel) + '"><span class="fel">' + e.fel + '</span><span class="text">' + e.text + (e.sub ? '<small>' + e.sub + '</small>' : '') + '</span></li>').join('') : '<li class="nimic">Nimic cu numele acesta.</li>';
    const a = pLista.querySelector('[aria-selected="true"]'); if (a) a.scrollIntoView({ block:'nearest' });
  }
  function deschide(){ paleta.hidden = false; pIn.value = ''; filtreaza(); pIn.focus(); }
  function inchide(){ paleta.hidden = true; $('cmd').focus(); }
  function executa(i){ const e = vizibile[i]; if (!e) return; inchide(); e.fa(); }
  $('cmd').addEventListener('click', deschide);
  $('paleta-fundal').addEventListener('click', inchide);
  pIn.addEventListener('input', filtreaza);
  pLista.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) executa(+li.dataset.i); });
  pLista.addEventListener('mousemove', e => { const li = e.target.closest('li[data-i]'); if (li && +li.dataset.i !== sel) { sel = +li.dataset.i; pLista.querySelectorAll('li[data-i]').forEach(l => l.setAttribute('aria-selected', String(+l.dataset.i === sel))); } });
  pIn.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, vizibile.length - 1); redaLista(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); redaLista(); }
    else if (e.key === 'Enter') { e.preventDefault(); executa(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); inchide(); }
  });
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); paleta.hidden ? deschide() : inchide(); return; }
    if (e.key === 'Escape' && !paleta.hidden) { inchide(); return; }
    if ((e.key === 'v' || e.key === 'V') && e.target.tagName !== 'INPUT' && paleta.hidden) document.body.classList.toggle('varianta-b'), document.body.classList.toggle('varianta-a');
  });
})();
</script>
</body>
</html>
"""

html = (SABLON.replace("__FONTURI__", "\n".join(FONTURI))
               .replace("__GRAIN__", GRAIN)
               .replace("__DATE__", json.dumps(date, ensure_ascii=False, separators=(",", ":"))))
(AICI / "cognito-acasa.html").write_text(html, encoding="utf-8")
print("scris", AICI / "cognito-acasa.html", len(html) // 1024, "kB")
