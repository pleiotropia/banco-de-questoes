"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const app = () => carregar(["js/01-estado.js", "js/13b-edital-leitura.js", "js/14-edital.js"]);
/** Chama uma função global do app com argumentos JSON e devolve o resultado como dado simples. */
const chamar = (a, nome, ...args) => JSON.parse(JSON.stringify(a.avaliar(`${nome}(${args.map((x) => JSON.stringify(x)).join(",")})`)));

test("semAcento tira acentos e põe em minúsculas", () => {
  assert.equal(chamar(app(), "semAcento", "Normalização É"), "normalizacao e");
});

test("separarTopicos corta o texto nos números 1, 2, 3 em sequência", () => {
  const t = chamar(app(), "separarTopicos", "1 Conceitos básicos. 2 Modelo relacional. 3 Normalização.", "");
  assert.deepEqual(
    t.map((x) => [x.num, x.t]),
    [
      ["1", "Conceitos básicos"],
      ["2", "Modelo relacional"],
      ["3", "Normalização"],
    ],
  );
});

test("separarTopicos não confunde números dentro do tópico (ano, lei) com o próximo item", () => {
  const t = chamar(app(), "separarTopicos", "1 Lei 8.112/1990 e alterações. 2 Regime jurídico.", "");
  assert.deepEqual(
    t.map((x) => x.t),
    ["Lei 8.112/1990 e alterações", "Regime jurídico"],
  );
});

test("lerEdital separa as matérias pelo título em maiúsculas e lista os tópicos de cada uma", () => {
  const texto =
    "CONHECIMENTOS ESPECÍFICOS\nBANCO DE DADOS\n1 Conceitos básicos de bancos de dados. 2 Modelo relacional e integridade.\n" +
    "REDES DE COMPUTADORES\n1 Modelo OSI e TCP/IP. 2 Protocolos de roteamento.";
  const m = chamar(app(), "lerEdital", texto);
  assert.deepEqual(
    m.map((x) => [x.n, x.top.length]),
    [
      ["BANCO DE DADOS", 2],
      ["REDES DE COMPUTADORES", 2],
    ],
  );
  assert.equal(m[1].top[1].t, "Protocolos de roteamento");
});

test("palavrasChave ignora palavras comuns e reduz ao radical", () => {
  assert.deepEqual(chamar(app(), "palavrasChave", "Modelo relacional e integridade"), ["modelo", "relacion", "integrid"]);
});
