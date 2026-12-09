// Tyto: aplicația Mac (Electron). O singură fereastră, fără internet; fișierele trec prin fisiere.js.
"use strict";
const {app, BrowserWindow, ipcMain, session} = require("electron");
const path = require("path");
const fisiere = require("./fisiere");

app.setName("Tyto");
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;

ipcMain.handle("fisiere:citeste", async (_ev, radacina, nume) => {
  try { return {text: await fisiere.citeste(radacina, nume)}; } catch (e) { return {eroare: String(e && e.message || e), cod: e && e.code}; }
});
ipcMain.handle("fisiere:scrie", async (_ev, radacina, nume, text) => {
  try { await fisiere.scrie(radacina, nume, text); return {}; } catch (e) { return {eroare: String(e && e.message || e), cod: e && e.code}; }
});

function fereastra() {
  win = new BrowserWindow({
    width: 1200, height: 820, minWidth: 640, minHeight: 560,
    titleBarStyle: "hiddenInset", backgroundColor: "#0c0a11", title: "Tyto", show: false,
    webPreferences: {preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false},
  });
  win.once("ready-to-show", () => win.show());
  // nimic nu pleacă din aplicație: fără ferestre noi, fără navigare în afara paginii
  win.webContents.setWindowOpenHandler(() => ({action: "deny"}));
  win.webContents.on("will-navigate", ev => ev.preventDefault());

  // la închidere, interfața termină întâi scrierea în lexic.json (cel mult 5 secunde)
  let inchid = false, gata = false;
  win.on("close", ev => {
    if (gata) return;
    ev.preventDefault();
    if (inchid) return;
    inchid = true;
    const w = win, fin = () => { if (gata) return; gata = true; clearTimeout(t); ipcMain.removeListener("inchidere:gata", laGata); if (!w.isDestroyed()) w.close(); };
    const laGata = ev2 => { if (ev2.sender === w.webContents) fin(); };
    const t = setTimeout(fin, 5000);
    ipcMain.on("inchidere:gata", laGata);
    if (w.webContents.isCrashed()) fin(); else w.webContents.send("inchidere");
  });
  win.on("closed", () => { win = null; });
  win.loadFile(path.join(__dirname, "index.html"));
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
