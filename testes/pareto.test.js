"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

/** Constitucional com 30 questões de prova: A 16, B 8, C 4, D 2; e 10 inéditas do assunto D, que não contam. */
function app() {
  const a = carregar(["js/01-estado.js", "js/02-progresso.js", "js/02b-memoria.js", "js/13d-pareto.js"]);
  a.avaliar(`
    salvar = () => {};
    const por = (as_, n, b, d = "Constitucional") => { for (let i = 0; i < n; i++) banco.push({ id: as_ + b + i, d, as_, b, r: "" }); };
    por("A", 10, "FGV"); por("A", 6, "CEBRASPE"); por("B", 8, "CEBRASPE"); por("C", 4, "FCC"); por("D", 2, "FCC");
    por("D", 10, "Estratégia");
    por("X", 3, "FGV", "Pequena"); por("Y", 9, "Estratégia", "Pequena"); por("Z", 5, "FGV", "Outras disciplinas (fora do edital)");
    banco.forEach((q) => porId.set(q.id, q));
    const DIA = 864e5;
    const resposta = (id, resultado, dias, extra = {}) => {
      const r = []; r[R.quando] = agora() - dias * DIA; r[R.tentativas] = 1; r[R.resultado] = resultado; r[R.vence] = agora() + 50 * DIA;
      for (const k in extra) r[R[k]] = extra[k];
      progresso.q[id] = r;
    };
  `);
  return a;
}
const dado = (a, codigo) => JSON.parse(JSON.stringify(a.avaliar(codigo)));

test("o núcleo é o menor grupo de assuntos que chega a 80%, sem contar inéditas", () => {
  const p = dado(app(), 'contarPareto("Constitucional", "")');
  assert.deepEqual(p.assuntos.map((x) => [x.as_, x.n]), [["A", 16], ["B", 8], ["C", 4], ["D", 2]]);
  assert.equal(p.total, 30);
  assert.equal(p.nucleo, 2, "A + B = 24 de 30 = 80%");
  assert.ok(p.soProvas);
});

test("assunto sem questão de prova continua na lista, fora do núcleo", () => {
  const a = app();
  a.avaliar('por("E", 3, undefined); banco.forEach((q) => porId.set(q.id, q))');
  const p = dado(a, 'contarPareto("Constitucional", "")');
  assert.deepEqual([p.assuntos[4].as_, p.assuntos[4].n, p.total, p.nucleo], ["E", 0, 30, 2]);
  assert.equal(dado(a, 'montarTreinoPareto(contarPareto("Constitucional", "").assuntos.slice(4), 20, "")').length, 3);
});

test("com poucas questões de prova, conta todas e avisa", () => {
  const p = dado(app(), 'contarPareto("Pequena", "")');
  assert.equal(p.soProvas, false);
  assert.equal(p.total, 12);
});

test("matéria fora do edital não aparece; banca só aparece com questões suficientes", () => {
  const a = app();
  assert.deepEqual(dado(a, "materiasDoBanco()"), ["Constitucional", "Pequena"]);
  assert.deepEqual(dado(a, 'bancasDaMateria("Constitucional")'), []);
  a.avaliar('por("B", 30, "FGV")');
  assert.deepEqual(dado(a, 'bancasDaMateria("Constitucional")'), [["FGV", 40]]);
  assert.equal(dado(a, 'contarPareto("Constitucional", "FGV")').assuntos[0].as_, "B");
});

test("o treino reparte conforme o que mais cai e não repete questão", () => {
  const ids = dado(app(), 'montarTreinoPareto(contarPareto("Constitucional", "").assuntos.slice(0, 2), 12, "")');
  assert.equal(new Set(ids).size, 12);
  assert.equal(ids.filter((i) => i[0] === "A").length, 8);
  assert.equal(ids.filter((i) => i[0] === "B").length, 4);
});

test("assunto dominado recebe menos questões", () => {
  const a = app();
  a.avaliar('for (let i = 0; i < 6; i++) resposta("AFGV" + i, 1, 5)');
  const p = dado(a, 'contarPareto("Constitucional", "")');
  assert.ok(p.assuntos[0].dominado && !p.assuntos[1].dominado);
  const ids = dado(a, 'montarTreinoPareto(contarPareto("Constitucional", "").assuntos.slice(0, 2), 12, "")');
  assert.ok(ids.filter((i) => i[0] === "A").length < 6);
});

test("dentro do assunto: errada, vencida, nova, certa; a de hoje por último e a dispensada nunca", () => {
  const a = app();
  a.avaliar(`
    resposta("CFCC0", 1, 3, { vence: 1 }); resposta("CFCC1", 0, 3); resposta("CFCC2", 0, 0); resposta("CFCC3", 0, 9, { dispensada: 1 });
  `);
  const fila = (n) => dado(a, `montarTreinoPareto(contarPareto("Constitucional", "").assuntos.filter((x) => x.as_ === "C"), ${n}, "")`);
  assert.deepEqual(fila(1), ["CFCC1"]);
  assert.deepEqual(fila(2).sort(), ["CFCC0", "CFCC1"]);
  assert.deepEqual(fila(9).sort(), ["CFCC0", "CFCC1", "CFCC2"]);
});
