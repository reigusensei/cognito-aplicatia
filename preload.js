// Tyto: legătura dintre interfață și fisiere.js. Interfața primește doar `window.tytoFisiere`.
const {contextBridge, ipcRenderer} = require("electron");

async function apel(canal, ...args) {
  const r = await ipcRenderer.invoke(canal, ...args);
  if (r && r.eroare) { const e = new Error(r.eroare); e.code = r.cod; throw e; }
  return r ? r.text : undefined;
}

contextBridge.exposeInMainWorld("tytoFisiere", {
  citeste: (radacina, nume) => apel("fisiere:citeste", radacina, nume),
  scrie: (radacina, nume, text) => apel("fisiere:scrie", radacina, nume, text),
  // la închiderea ferestrei: interfața termină scrierea în curs, apoi fereastra se închide
  laInchidere: fn => {
    ipcRenderer.on("inchidere", async () => {
      try { await fn(); } catch (e) {}
      ipcRenderer.send("inchidere:gata");
    });
  },
});
