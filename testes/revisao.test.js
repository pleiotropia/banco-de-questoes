"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

/** App com 4 questões: duas de Direito (assunto X), duas de Contabilidade (assunto Y). */
function app() {
  const a = carregar(["js/01-estado.js", "js/02-progresso.js", "js/13a-revisao-calculos.js"]);
  a.avaliar(`
    const q = (id, d, as_) => ({ id, d, as_ });
    for (const x of [q("d1", "Direito", "X"), q("d2", "Direito", "X"), q("d3", "Direito", "X"), q("c1", "Contab", "Y")]) porId.set(x.id, x);
    const reg = (resultado, vence) => { const r = []; r[R.resultado] = resultado; r[R.vence] = vence; return r; };
    progresso.q = { d1: reg(0, 0), d2: reg(0, 0), d3: reg(1, 0), c1: reg(0, 0) };
  `);
  return a;
}
const dado = (a, codigo) => JSON.parse(JSON.stringify(a.avaliar(codigo)));

test("agruparPorMateria agrupa e põe a matéria com mais questões primeiro", () => {
  const g = dado(app(), 'agruparPorMateria(["c1", "d1", "d2"])');
  assert.deepEqual(g, [
    ["Direito", ["d1", "d2"]],
    ["Contab", ["c1"]],
  ]);
});

test("pontosFracos exige 3 respostas e ordena pela proporção de erros", () => {
  const f = dado(app(), 'pontosFracos(["d1", "d2", "d3", "c1"])');
  assert.equal(f.length, 1, "Contab/Y tem só 1 resposta e não entra");
  assert.deepEqual({ d: f[0].d, as_: f[0].as_, n: f[0].n, e: f[0].e, ids: f[0].ids }, { d: "Direito", as_: "X", n: 3, e: 2, ids: ["d1", "d2"] });
});

test("pontosFracos: assunto sem erro não aparece", () => {
  const a = app();
  a.avaliar('progresso.q.d1[R.resultado] = 1; progresso.q.d2[R.resultado] = 1;');
  assert.deepEqual(dado(a, 'pontosFracos(["d1", "d2", "d3"])'), []);
});

test("agendaDaSemana separa o que vence hoje do que vence nos próximos dias", () => {
  const a = app();
  const r = dado(
    a,
    `(() => {
      const agora = new Date(2026, 2, 10, 15, 0).getTime();
      const dia = (n, h) => new Date(2026, 2, 10 + n, h, 0).getTime();
      progresso.q.d1[R.vence] = dia(0, 20);  // hoje, mais tarde
      progresso.q.d2[R.vence] = dia(1, 8);   // amanhã
      progresso.q.d3[R.vence] = dia(3, 8);   // daqui a 3 dias
      progresso.q.c1[R.vence] = dia(-1, 8);  // já venceu: fica fora da agenda
      const g = agendaDaSemana(["d1", "d2", "d3", "c1"], agora);
      return { hoje: g.hoje, n: g.dias.map((x) => x.n) };
    })()`,
  );
  assert.deepEqual(r, { hoje: 1, n: [1, 0, 1, 0, 0, 0, 0] });
});
