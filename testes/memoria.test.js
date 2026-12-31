"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const app = () => carregar(["js/01-estado.js", "js/02-progresso.js", "js/02b-memoria.js"]);

test("a chance de lembrar é 90% quando passa exatamente o tempo da estabilidade", () => {
  const chance = app().avaliar("chanceDeLembrar(7, 7)");
  assert.ok(Math.abs(chance - 0.9) < 1e-9, `veio ${chance}`);
});

test("a chance de lembrar só cai com o passar dos dias", () => {
  const { avaliar } = app();
  assert.equal(avaliar("chanceDeLembrar(0, 5)"), 1);
  assert.ok(avaliar("chanceDeLembrar(10, 5)") < avaliar("chanceDeLembrar(2, 5)"));
});

test("primeira resposta: nota maior dá estabilidade maior e dificuldade menor", () => {
  const { avaliar } = app();
  const por = (n) => avaliar(`novaMemoria(null, ${n}, 0)`);
  for (let n = 1; n < 4; n++) {
    assert.ok(por(n + 1).estabilidade > por(n).estabilidade, `estabilidade nota ${n + 1}`);
    assert.ok(por(n + 1).dificuldade < por(n).dificuldade, `dificuldade nota ${n + 1}`);
  }
});

test("acertar na hora de rever aumenta a estabilidade; errar a reduz", () => {
  const { avaliar } = app();
  const antes = { estabilidade: 10, dificuldade: 5 };
  const depois = (nota) => avaliar(`novaMemoria(${JSON.stringify(antes)}, ${nota}, 10)`);
  assert.ok(depois(3).estabilidade > antes.estabilidade);
  assert.ok(depois(4).estabilidade > depois(3).estabilidade);
  assert.ok(depois(2).estabilidade < depois(3).estabilidade);
  assert.ok(depois(1).estabilidade < antes.estabilidade);
});

test("estabilidade e dificuldade ficam dentro dos limites mesmo em casos extremos", () => {
  const { avaliar } = app();
  for (const nota of [1, 2, 3, 4])
    for (const dias of [0, 1, 30, 3650]) {
      const m = avaliar(`novaMemoria({estabilidade: 36000, dificuldade: 10}, ${nota}, ${dias})`);
      assert.ok(m.estabilidade >= 0.001 && m.estabilidade <= 36500, `estab ${m.estabilidade}`);
      assert.ok(m.dificuldade >= 1 && m.dificuldade <= 10, `dif ${m.dificuldade}`);
    }
});

test("juntarProgresso: vale o registro mais recente de cada questão", () => {
  const { avaliar } = app();
  const r = avaliar(`(() => {
    const reg = (quando) => { const x = []; x[R.quando] = quando; return x; };
    const a = { q: { q1: reg(100), q2: reg(500) }, k: {}, days: {} };
    const b = { q: { q1: reg(300), q3: reg(50) }, k: {}, days: {} };
    const j = juntarProgresso(a, b);
    return { q1: j.q.q1[R.quando], q2: j.q.q2[R.quando], q3: j.q.q3[R.quando] };
  })()`);
  assert.deepEqual({ ...r }, { q1: 300, q2: 500, q3: 50 });
});

test("juntarProgresso: juntar duas vezes o mesmo progresso não muda nada", () => {
  const { avaliar } = app();
  const igual = avaliar(`(() => {
    const reg = (quando) => { const x = []; x[R.quando] = quando; return x; };
    const a = { q: { q1: reg(100) }, k: { q1: 1 }, days: { "2026-01-01": [3, 5] } };
    return JSON.stringify(juntarProgresso(a, a)) === JSON.stringify(juntarProgresso(juntarProgresso(a, a), a));
  })()`);
  assert.equal(igual, true);
});

test("carregarProgresso: texto corrompido não se perde, vai para uma cópia", () => {
  const { avaliar, contexto } = app();
  contexto.localStorage.setItem("rfb-banco-v1", "{quebrado");
  const silenciar = avaliar("console.error"); // o app registra o erro no console; o teste não precisa poluir a saída
  contexto.console = { ...console, error: () => {} };
  avaliar("carregarProgresso()");
  contexto.console.error = silenciar;
  assert.equal(contexto.localStorage.getItem("rfb-banco-v1-corrompido"), "{quebrado");
  assert.ok(avaliar("avisoPendente").length > 0);
});
