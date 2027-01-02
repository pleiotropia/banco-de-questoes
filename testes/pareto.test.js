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
    const mat = (nome) => materiasPareto().find((m) => m.nome === nome);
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
  const p = dado(app(), 'contarPareto(mat("Constitucional"), "")');
  assert.deepEqual(p.assuntos.map((x) => [x.as_, x.n]), [["A", 16], ["B", 8], ["C", 4], ["D", 2]]);
  assert.equal(p.total, 30);
  assert.equal(p.nucleo, 2, "A + B = 24 de 30 = 80%");
  assert.equal(p.base, "provas");
});

test("assunto sem questão de prova continua na lista, fora do núcleo", () => {
  const a = app();
  a.avaliar('por("E", 3, undefined); banco.forEach((q) => porId.set(q.id, q))');
  const p = dado(a, 'contarPareto(mat("Constitucional"), "")');
  assert.deepEqual([p.assuntos[4].as_, p.assuntos[4].n, p.total, p.nucleo], ["E", 0, 30, 2]);
  assert.equal(dado(a, 'montarTreinoPareto(contarPareto(mat("Constitucional"), "").assuntos.slice(4), 20, "")').length, 3);
});

test("com poucas questões de prova, conta todas e avisa", () => {
  const p = dado(app(), 'contarPareto(mat("Pequena"), "")');
  assert.equal(p.base, "todas");
  assert.equal(p.total, 12);
});

test("matéria fora do edital não aparece; banca só aparece com questões suficientes", () => {
  const a = app();
  assert.deepEqual(dado(a, "materiasPareto().map((m) => m.nome)"), ["Constitucional", "Pequena"]);
  assert.deepEqual(dado(a, 'bancasDaMateria(mat("Constitucional")).map((x) => [x.banca, x.n])'), []);
  a.avaliar('por("B", 30, "FGV")');
  assert.deepEqual(dado(a, 'bancasDaMateria(mat("Constitucional")).map((x) => [x.banca, x.n])'), [["FGV", 40]]);
  assert.equal(dado(a, 'contarPareto(mat("Constitucional"), "FGV")').assuntos[0].as_, "B");
});

test("o treino reparte conforme o que mais cai e não repete questão", () => {
  const ids = dado(app(), 'montarTreinoPareto(contarPareto(mat("Constitucional"), "").assuntos.slice(0, 2), 12, "")');
  assert.equal(new Set(ids).size, 12);
  assert.equal(ids.filter((i) => i[0] === "A").length, 8);
  assert.equal(ids.filter((i) => i[0] === "B").length, 4);
});

test("assunto dominado recebe menos questões", () => {
  const a = app();
  a.avaliar('for (let i = 0; i < 6; i++) resposta("AFGV" + i, 1, 5)');
  const p = dado(a, 'contarPareto(mat("Constitucional"), "")');
  assert.ok(p.assuntos[0].dominado && !p.assuntos[1].dominado);
  const ids = dado(a, 'montarTreinoPareto(contarPareto(mat("Constitucional"), "").assuntos.slice(0, 2), 12, "")');
  assert.ok(ids.filter((i) => i[0] === "A").length < 6);
});

test("dentro do assunto: errada, vencida, nova, certa; a de hoje por último e a dispensada nunca", () => {
  const a = app();
  a.avaliar(`
    resposta("CFCC0", 1, 3, { vence: 1 }); resposta("CFCC1", 0, 3); resposta("CFCC2", 0, 0); resposta("CFCC3", 0, 9, { dispensada: 1 });
  `);
  const fila = (n) => dado(a, `montarTreinoPareto(contarPareto(mat("Constitucional"), "").assuntos.filter((x) => x.as_ === "C"), ${n}, "")`);
  assert.deepEqual(fila(1), ["CFCC1"]);
  assert.deepEqual(fila(2).sort(), ["CFCC0", "CFCC1"]);
  assert.deepEqual(fila(9).sort(), ["CFCC0", "CFCC1", "CFCC2"]);
});

const TABELA = {
  formato: "incidencia", v: 1, nome: "T", fonte: "teste", concurso: "geral", banca: "FGV",
  materias: [
    { nome: "Parte 1", d: "Constitucional", as: ["A", "B", "C"], novos: ["C"], grupos: [{ as: ["A"], p: { FGV: 10 } }, { as: ["B"], p: { FGV: 30, FCC: 5 } }] },
    { nome: "Parte 2", d: "Constitucional", as: ["D"], grupos: [] },
  ],
};
const comTabela = () => {
  const a = app();
  a.avaliar(`incidencias.geral = ${JSON.stringify(TABELA)}; niveis = null;`);
  return a;
};

test("com tabela, valem os percentuais dela, e a matéria pode ser dividida", () => {
  const a = comTabela();
  assert.deepEqual(dado(a, "materiasPareto().map((m) => m.nome)"), ["Parte 1", "Parte 2", "Pequena"]);
  const p = dado(a, 'contarPareto(mat("Parte 1"), bancaEscolhida())');
  assert.deepEqual([p.base, p.banca, p.nucleo], ["tabela", "FGV", 2]);
  assert.deepEqual(p.assuntos.map((x) => [x.as_, x.parte, x.nivel, x.novo]), [["B", 0.75, 3, false], ["A", 0.25, 2, false], ["C", 0, 0, true]]);
});

test("percentual de um grupo é repartido pelas questões de cada assunto", () => {
  const a = comTabela();
  a.avaliar('incidencias.geral.materias[0].grupos = [{ as: ["A", "B", "não existe"], p: { FGV: 24 } }]');
  const p = dado(a, 'contarPareto(mat("Parte 1"), "FGV")');
  assert.deepEqual(p.assuntos.slice(0, 2).map((x) => [x.n, x.nivel, x.conjunto]), [[16, 3, true], [8, 3, true]], "o nível é o do tema inteiro");
});

test("alerta: tabela vale; tema novo avisa; sem tabela e com poucas provas, não há alerta", () => {
  const a = comTabela();
  assert.equal(dado(a, 'nivelDoAssunto("Constitucional", "B")').nivel, 3);
  assert.equal(dado(a, 'nivelDoAssunto("Constitucional", "C")').novo, true);
  assert.equal(dado(a, 'nivelDoAssunto("Constitucional", "D")'), null);
  a.avaliar('incidencias = {}; niveis = null; por("B", 80, "FGV"); banco.forEach((q) => porId.set(q.id, q));');
  assert.equal(dado(a, 'nivelDoAssunto("Constitucional", "B")').base, "provas");
});

test("arquivo de incidência inválido é recusado", () => {
  const a = app();
  const erro = (x) => a.avaliar(`erroNaIncidencia(${JSON.stringify(x)})`);
  assert.equal(erro(TABELA), "");
  assert.notEqual(erro(null), "");
  assert.notEqual(erro({ ...TABELA, formato: "outro" }), "");
  assert.notEqual(erro({ ...TABELA, materias: [{ nome: "x", d: "y", grupos: [{ as: ["A"], p: { FGV: "10" } }] }] }), "");
});

const PROVA = {
  formato: "incidencia", v: 1, nome: "Raio-X", fonte: "teste", concurso: "geral", banca: "Recorte", bancaReal: { Recorte: "FCC" },
  materias: [
    { nome: "Constitucional", d: "Constitucional", grupos: [{ as: ["A"], p: { Recorte: 10 } }, { as: ["B"], p: { Recorte: 10 } }] },
    {
      nome: "Prova inteira", d: ["Constitucional", "Pequena"], geral: true,
      grupos: [{ as: ["A"], p: { Recorte: 10 } }, { as: ["B"], p: { Recorte: 10 } }, { as: ["X"], p: { Recorte: 40 } }],
      notas: { Recorte: { C: { t: "Fora do edital", n: 0 }, D: { t: "No edital, não caiu", n: 2 } } },
      faltam: [{ t: "Linux", p: { Recorte: 20 } }, { t: "Outro", p: { Recorte: 0 } }],
    },
  ],
};

test("tabela da prova inteira junta matérias, conta o que falta e vale para as etiquetas", () => {
  const a = app();
  assert.equal(a.avaliar(`erroNaIncidencia(${JSON.stringify(PROVA)})`), "");
  a.avaliar(`incidencias.geral = ${JSON.stringify(PROVA)}; niveis = null;`);
  assert.deepEqual(dado(a, "materiasPareto().map((m) => m.nome)"), ["Prova inteira", "Constitucional", "Pequena"]);
  const p = dado(a, 'contarPareto(mat("Prova inteira"), "Recorte")');
  assert.deepEqual(p.assuntos.map((x) => x.as_), ["X", "A", "B", "D", "Y", "C"], "fora do edital por último");
  assert.equal(p.assuntos[0].parte, 0.5, "40 de 80, contando os 20 que faltam");
  assert.deepEqual(p.faltam.map((f) => [f.t, f.parte]), [["Linux", 0.25]]);
  const x = dado(a, 'nivelDoAssunto("Constitucional", "A")');
  assert.deepEqual([x.geral, x.parte], [true, 0.125]);
  assert.equal(dado(a, 'nivelDoAssunto("Constitucional", "C")').nota.t, "Fora do edital");
  assert.equal(a.avaliar('bancaReal("Recorte")'), "FCC");
});

test("notas e temas em falta malformados são recusados", () => {
  const a = app(),
    troca = (k, v) => ({ ...PROVA, materias: [{ ...PROVA.materias[1], [k]: v }] });
  for (const x of [troca("faltam", [{ t: "x", p: { a: 200 } }]), troca("notas", { Recorte: { C: { t: "x", n: 9 } } }), troca("d", [1])])
    assert.notEqual(a.avaliar(`erroNaIncidencia(${JSON.stringify(x)})`), "");
});
