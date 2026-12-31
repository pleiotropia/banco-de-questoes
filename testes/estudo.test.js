"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const app = () => carregar(["js/01-estado.js", "js/02-progresso.js", "js/02b-memoria.js", "js/13c-estudo.js"]);

test("relogio formata minutos e horas", () => {
  const { avaliar } = app();
  assert.equal(avaliar("relogio(0)"), "0:00");
  assert.equal(avaliar("relogio(65)"), "1:05");
  assert.equal(avaliar("relogio(3723)"), "1:02:03");
  assert.equal(avaliar("relogio(-5)"), "0:00");
});

test("duracaoCurta escolhe a unidade pelo tamanho", () => {
  const { avaliar } = app();
  assert.equal(avaliar("duracaoCurta(30)"), "30s");
  assert.equal(avaliar("duracaoCurta(2520)"), "42 min");
  assert.equal(avaliar("duracaoCurta(3900)"), "1h05");
});

test("sequência: conta dias seguidos até hoje", () => {
  const { avaliar } = app();
  const n = avaliar(`sequenciaDeDias({ days: { "2026-03-10": [3, 5], "2026-03-09": [1, 2], "2026-03-08": [4, 4] } }, "2026-03-10")`);
  assert.equal(n, 3);
});

test("sequência: hoje sem estudo ainda não zera, parte de ontem", () => {
  const { avaliar } = app();
  assert.equal(avaliar(`sequenciaDeDias({ days: { "2026-03-09": [1, 2], "2026-03-08": [1, 1] } }, "2026-03-10")`), 2);
});

test("sequência: um dia sem estudar quebra a contagem", () => {
  const { avaliar } = app();
  assert.equal(avaliar(`sequenciaDeDias({ days: { "2026-03-10": [1, 1], "2026-03-08": [1, 1] } }, "2026-03-10")`), 1);
  assert.equal(avaliar(`sequenciaDeDias({ days: { "2026-03-07": [1, 1] } }, "2026-03-10")`), 0);
});

test("sequência: cruza virada de mês e de ano, e soma estudo só por tempo e outros concursos", () => {
  const { avaliar } = app();
  const n = avaliar(`sequenciaDeDias({ days: { "2026-01-01": [1, 1], "tcu|2025-12-31": [1, 1] }, tempo: { "2025-12-30": 600 } }, "2026-01-01")`);
  assert.equal(n, 3);
});

test("menos de 1 minuto de tempo não conta como dia de estudo", () => {
  const { avaliar } = app();
  assert.equal(avaliar(`sequenciaDeDias({ days: {}, tempo: { "2026-03-10": 40 } }, "2026-03-10")`), 0);
});

test("juntarProgresso guarda o maior tempo de cada dia", () => {
  const { avaliar } = app();
  const t = JSON.parse(
    avaliar(`JSON.stringify(juntarProgresso({ q: {}, k: {}, days: {}, tempo: { d1: 100, d2: 50 } }, { q: {}, k: {}, days: {}, tempo: { d1: 80, d3: 7 } }).tempo)`),
  );
  assert.deepEqual(t, { d1: 100, d2: 50, d3: 7 });
});

test("plano traz metas padrão e respeita as do usuário", () => {
  const { avaliar } = app();
  assert.equal(avaliar("plano().metaQuestoes"), 20);
  assert.equal(avaliar("plano().metaMinutos"), 60);
  avaliar("mudarPlano({ metaQuestoes: 35 })");
  assert.equal(avaliar("plano().metaQuestoes"), 35);
});
