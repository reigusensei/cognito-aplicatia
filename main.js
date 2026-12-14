// Tyto: aplicația Mac (Electron). O singură fereastră, fără internet; fișierele trec prin fisiere.js.
"use strict";
const {app, BrowserWindow, ipcMain, session, dialog, clipboard} = require("electron");
const {execFile} = require("child_process");
const path = require("path");
const fisiere = require("./fisiere");

// numele vine din package.json: „Tyto” (aplicația veche) sau „Cognito” (aplicația de studiu, interfața din INTERFATA.md; fost „Tyto nou”),
// construită separat, cu alt identificator și deci cu alt localStorage; amândouă scriu aceleași date prin fisiere.js.
// Orice alt nume decât „Tyto” primește interfața nouă, ca numele aplicației să nu decidă comportamentul.
const NUME = require("./package.json").productName || "Tyto";
const NOU = NUME !== "Tyto";
app.setName(NUME);
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
let pornitaLa = performance.timeOrigin;
// dacă interfața nu răspunde deloc la închidere (blocată), după atâta timp întreabă procesul principal
const FARA_RASPUNS_MS = 15000;

const raspuns = async f => { try { return {rezultat: await f()}; } catch (e) { return {eroare: String(e && e.message || e), cod: e && e.code}; } };
ipcMain.handle("fisiere:citeste", (_ev, radacina, nume) => raspuns(() => fisiere.citeste(radacina, nume)));
ipcMain.handle("fisiere:actualizeazaLexic", (_ev, radacina, schimbari) => raspuns(() => fisiere.actualizeazaLexic(radacina, schimbari)));
ipcMain.handle("fisiere:citesteRegistru", (_ev, radacina) => raspuns(() => fisiere.citesteRegistru(radacina)));
ipcMain.handle("fisiere:salveazaIncercareGrila", (_ev, radacina, incercare, runda) => raspuns(() => fisiere.salveazaIncercareGrila(radacina, incercare, runda)));
ipcMain.handle("fisiere:salveazaRundaGrile", (_ev, radacina, runda) => raspuns(() => fisiere.salveazaRundaGrile(radacina, runda)));
ipcMain.handle("fisiere:adaugaSemnalare", (_ev, radacina, fel, intrare) => raspuns(() => fisiere.adaugaSemnalare(radacina, fel, intrare)));
ipcMain.handle("fisiere:citesteSemnalari", (_ev, radacina) => raspuns(() => fisiere.citesteSemnalari(radacina)));
ipcMain.handle("fisiere:paginaSursa", (_ev, radacina, sursa, pagina, latime) => raspuns(() => fisiere.paginaSursa(radacina, sursa, pagina, latime)));
ipcMain.handle("fisiere:marcheazaCitite", (_ev, radacina, sectiune, data, profil) => raspuns(() => fisiere.marcheazaCitite(radacina, sectiune, data, profil)));
ipcMain.handle("fisiere:anuleazaCitite", (_ev, radacina, cerinte, data, motiv) => raspuns(() => fisiere.anuleazaCitite(radacina, cerinte, data, motiv)));

// „Discută grila” (doar Cognito): textul în clipboard, apoi aplicația de chat aleasă în Setări, numai una din listă (open -a).
// Aplicația nu iese ea pe internet: deschide doar aplicația de chat, iar Andrei lipește textul acolo.
const APLICATII_CHAT = ["Claude", "ChatGPT"];
function discutaInChat(text, aplicatie) {
  if (typeof text !== "string" || !text.trim() || text.length > 50000) throw new Error("textul grilei lipsește sau e prea lung");
  if (aplicatie != null && !APLICATII_CHAT.includes(aplicatie)) throw new Error("aplicație de chat necunoscută: " + aplicatie);
  clipboard.writeText(text);
  if (!aplicatie) return {copiat: true, deschisa: null};
  return new Promise((ok, nu) => execFile("/usr/bin/open", ["-a", aplicatie], {timeout: 10000}, err =>
    err ? nu(new Error(`Grila e copiată, dar ${aplicatie} nu s-a deschis (e instalată?). Deschide-o tu și lipește cu ⌘V.`)) : ok({copiat: true, deschisa: aplicatie})));
}
if (NOU) ipcMain.handle("chat:discuta", (_ev, text, aplicatie) => raspuns(() => discutaInChat(text, aplicatie)));

function fereastra() {
  pornitaLa ??= Date.now();
  const w = win = new BrowserWindow({
    width: 1200, height: 820, minWidth: 640, minHeight: 560,
    titleBarStyle: "hiddenInset", backgroundColor: NOU ? "#ECE7DB" : "#0c0a11", title: NUME, show: false,
    webPreferences: {preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false,
      ...(NOU ? {additionalArguments: ["--tyto-nou"]} : {})},
  });
  w.once("ready-to-show", () => w.show());
  // nimic nu pleacă din aplicație: fără ferestre noi, fără navigare în afara paginii
  w.webContents.setWindowOpenHandler(() => ({action: "deny"}));
  w.webContents.on("will-navigate", ev => ev.preventDefault());

  // Închiderea: fereastra se închide doar după ce interfața spune că a salvat (sau după „Închide oricum”).
  // Dacă salvarea eșuează sau întârzie, interfața rămâne deschisă și arată eroarea, cu „Încearcă din nou” și „Închide oricum”.
  let poateInchide = false, asteapta = false, timer = null;
  const inchide = () => { poateInchide = true; clearTimeout(timer); if (!w.isDestroyed()) w.close(); };
  const laRaspuns = (ev, ok) => {
    if (ev.sender !== w.webContents) return;
    asteapta = false; clearTimeout(timer);
    if (ok === true) inchide();
  };
  ipcMain.on("inchidere:raspuns", laRaspuns);
  w.on("close", ev => {
    if (poateInchide) return;
    const wc = w.webContents;
    if (wc.isCrashed() || wc.isLoading()) return;                // nimic de salvat dintr-o pagină căzută sau neîncărcată
    ev.preventDefault();
    if (asteapta) return;
    asteapta = true;
    wc.send("inchidere");
    timer = setTimeout(async () => {
      if (!asteapta || w.isDestroyed()) return;
      const {response} = await dialog.showMessageBox(w, {
        type: "warning", buttons: ["Așteaptă", "Închide oricum"], defaultId: 0, cancelId: 0,
        message: NUME + " nu răspunde.", detail: "Răspunsurile date de la ultima salvare s-ar putea să nu fie în lexic.json.",
      });
      if (response === 1) inchide(); else asteapta = false;
    }, FARA_RASPUNS_MS);
  });
  w.on("closed", () => { clearTimeout(timer); ipcMain.removeListener("inchidere:raspuns", laRaspuns); if (win === w) win = null; });
  w.loadFile(path.join(__dirname, "index.html"), {query: {pornitaLa: String(pornitaLa)}});
  pornitaLa = null;
}

app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on("window-all-closed", () => app.quit());
app.on("activate", () => { if (!win) fereastra(); });

app.whenReady().then(() => {
  // fără internet: doar fișierele aplicației (și imaginile desenate în pagină)
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({cancel: !/^(file|data|blob|devtools|chrome-extension):/.test(d.url)}));
  session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
  fereastra();
});
