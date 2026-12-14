// Tyto: legătura dintre interfață și fisiere.js. Interfața primește doar `window.tytoFisiere`.
const {contextBridge, ipcRenderer} = require("electron");

async function apel(canal, ...args) {
  const r = await ipcRenderer.invoke(canal, ...args);
  if (r && r.eroare) { const e = new Error(r.eroare); e.code = r.cod; throw e; }
  return r ? r.rezultat : undefined;
}

// Cognito (fost „Tyto nou”; main.js trimite --tyto-nou) mai primește semnalările, ideile, pagina reală din Biblioteca/ și „Anulează” după „Am citit”
const NOU = process.argv.includes("--tyto-nou");
const extra = NOU ? {
  adaugaSemnalare: (radacina, fel, intrare) => apel("fisiere:adaugaSemnalare", radacina, fel, intrare),
  citesteSemnalari: radacina => apel("fisiere:citesteSemnalari", radacina),
  paginaSursa: (radacina, sursa, pagina, latime) => apel("fisiere:paginaSursa", radacina, sursa, pagina, latime),
  anuleazaCitite: (radacina, cerinte, data, motiv) => apel("fisiere:anuleazaCitite", radacina, cerinte, data, motiv),
} : {};

// „Discută grila” (Cognito): copiază textul și deschide aplicația de chat; separat de fișiere
if (NOU) contextBridge.exposeInMainWorld("tytoChat", {discuta: (text, aplicatie) => apel("chat:discuta", text, aplicatie)});

contextBridge.exposeInMainWorld("tytoFisiere", {
  ...extra,
  citeste: (radacina, nume) => apel("fisiere:citeste", radacina, nume),
  actualizeazaLexic: (radacina, schimbari) => apel("fisiere:actualizeazaLexic", radacina, schimbari),
  // registrul nou (Sistem/cognito.db): citirea, încercările la grile, „Am citit”
  citesteRegistru: radacina => apel("fisiere:citesteRegistru", radacina),
  salveazaIncercareGrila: (radacina, incercare, runda) => apel("fisiere:salveazaIncercareGrila", radacina, incercare, runda),
  salveazaRundaGrile: (radacina, runda) => apel("fisiere:salveazaRundaGrile", radacina, runda),
  marcheazaCitite: (radacina, sectiune, data, profil) => apel("fisiere:marcheazaCitite", radacina, sectiune, data, profil),
  // la închiderea ferestrei: fn() întoarce true doar după o salvare reușită; altfel fereastra rămâne deschisă
  laInchidere: fn => {
    ipcRenderer.on("inchidere", async () => {
      let ok = false;
      try { ok = (await fn()) === true; } catch (e) {}
      ipcRenderer.send("inchidere:raspuns", ok);
    });
  },
  // „Închide oricum” sau salvarea reușită după „Încearcă din nou”
  inchide: () => ipcRenderer.send("inchidere:raspuns", true),
});
