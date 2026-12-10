"use strict";
const fs = require("node:fs");
const path = require("node:path");

// jsdom nu execută scripturile de tip module. Rulează aceleași fișiere
// locale în ordinea din pagină, în fereastra de test.
module.exports = function citesteInterfata(fisier) {
  return fs.readFileSync(fisier, "utf8")
    .replace('<script src="./runde.js"></script>', () =>
      "<script>\n" + fs.readFileSync(path.join(path.dirname(fisier), "runde.js"), "utf8") + "</script>")
    .replace('<script type="module">', "<script>");
};
