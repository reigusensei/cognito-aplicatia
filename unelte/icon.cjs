// Desenează pictograma Tyto (aceeași bufniță pe care artifactul o punea în Dock) și face icon/Tyto.icns.
// Rulare (din Aplicatia/): electron unelte/icon.cjs
const {app, BrowserWindow} = require("electron");
const fs = require("fs");
const path = require("path");
const {execFileSync} = require("child_process");

// desenul din index.artifact.html, pe 256 de unități, scalat la mărimea cerută
function deseneaza(n) {
  const c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d"); x.scale(n / 256, n / 256);
  x.fillStyle = "#1a1128"; x.beginPath(); x.roundRect(8, 8, 240, 240, 54); x.fill();
  x.fillStyle = "#efe7f7"; x.beginPath(); x.ellipse(128, 140, 92, 84, 0, 0, Math.PI * 2); x.fill();
  [[92, 128], [164, 128]].forEach(([cx, cy]) => { x.fillStyle = "#ffffff"; x.beginPath(); x.arc(cx, cy, 30, 0, Math.PI * 2); x.fill(); x.fillStyle = "#1a1128"; x.beginPath(); x.arc(cx, cy + 2, 15, 0, Math.PI * 2); x.fill(); });
  x.fillStyle = "#e9d4a3"; x.beginPath(); x.moveTo(116, 160); x.lineTo(140, 160); x.lineTo(128, 182); x.closePath(); x.fill();
  x.fillStyle = "#bfaaff"; x.beginPath(); x.moveTo(50, 70); x.lineTo(84, 82); x.lineTo(62, 104); x.closePath(); x.fill(); x.beginPath(); x.moveTo(206, 70); x.lineTo(172, 82); x.lineTo(194, 104); x.closePath(); x.fill();
  return c.toDataURL("image/png");
}

app.whenReady().then(async () => {
  const w = new BrowserWindow({show: false});
  await w.loadURL("data:text/html,<meta charset=utf-8>");
  const set = path.join(require("os").tmpdir(), "Tyto.iconset");
  fs.rmSync(set, {recursive: true, force: true}); fs.mkdirSync(set);
  for (const b of [16, 32, 128, 256, 512]) for (const k of [1, 2]) {
    const url = await w.webContents.executeJavaScript(`(${deseneaza})(${b * k})`);
    fs.writeFileSync(path.join(set, `icon_${b}x${b}${k === 2 ? "@2x" : ""}.png`), Buffer.from(url.split(",")[1], "base64"));
  }
  const out = path.join(__dirname, "..", "icon", "Tyto.icns");
  execFileSync("iconutil", ["-c", "icns", set, "-o", out]);
  console.log("scris:", out);
  app.quit();
});
