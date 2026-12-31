// Confere a sintaxe de todos os scripts do app e que o sw.js lista todos os arquivos que o index.html carrega.
"use strict";
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const html = fs.readFileSync("index.html", "utf8");
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const sw = fs.readFileSync("sw.js", "utf8");
let erros = 0;

for (const arquivo of [...scripts, "sw.js", "verificar.js"]) {
  if (!fs.existsSync(arquivo)) {
    console.error(`index.html carrega ${arquivo}, que não existe`);
    erros++;
    continue;
  }
  try {
    execFileSync(process.execPath, ["--check", arquivo], { stdio: "pipe" });
  } catch (e) {
    console.error(`Erro de sintaxe em ${arquivo}:\n${e.stderr}`);
    erros++;
  }
  if (arquivo !== "sw.js" && arquivo !== "verificar.js" && !sw.includes(`"${arquivo}"`)) {
    console.error(`${arquivo} é carregado pelo index.html mas não está na lista de cache do sw.js`);
    erros++;
  }
}
console.log(erros ? `${erros} problema(s)` : `ok: ${scripts.length} scripts verificados`);
process.exit(erros ? 1 : 0);
