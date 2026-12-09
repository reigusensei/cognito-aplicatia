// Tyto: tot accesul la fișiere, într-un singur loc.
// Interfața (index.html) vede doar `window.tytoFisiere` (citeste, scrie, laInchidere), dat de preload.js;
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
  return fs.readFile(cale(radacina, nume, CITIRE), "utf8");
}

// Scrierea întreagă, prin fișierul temporar de lângă el (ca până acum), ca o întrerupere să nu lase fișierul pe jumătate.
// Combinarea cu ce a scris tyto.py între timp (citire din nou, doar cheile schimbate) o face interfața, chiar înainte.
async function scrie(radacina, nume, text) {
  const c = cale(radacina, nume, SCRIERE), tmp = c + ".tmp";
  await fs.writeFile(tmp, String(text), "utf8");
  await fs.rename(tmp, c);
}

module.exports = {citeste, scrie};
