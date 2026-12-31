// Carrega os scripts do app (globais, sem módulos) num contexto isolado do Node, com o mínimo do navegador simulado.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const RAIZ = path.join(__dirname, "..");

/** Armazenamento em memória no lugar do localStorage. */
function criarArmazenamento() {
  const dados = new Map();
  return {
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => void dados.set(k, String(v)),
    removeItem: (k) => void dados.delete(k),
  };
}

/** Executa os arquivos na ordem dada e devolve o contexto; use avaliar() para ler as variáveis globais do app. */
function carregar(arquivos) {
  const contexto = vm.createContext({
    console,
    localStorage: criarArmazenamento(),
    setTimeout: () => 0,
    setInterval: () => 0,
    clearTimeout: () => {},
    addEventListener: () => {},
    document: { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, visibilityState: "visible" },
  });
  contexto.window = contexto;
  for (const arquivo of arquivos) vm.runInContext(fs.readFileSync(path.join(RAIZ, arquivo), "utf8"), contexto, { filename: arquivo });
  return { avaliar: (codigo) => vm.runInContext(codigo, contexto), contexto };
}

module.exports = { carregar };
