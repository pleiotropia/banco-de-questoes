"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const app = () => carregar(["js/12a-ia-texto.js"]);
/** Chama uma função global e devolve o resultado como dado simples (sem protótipos do contexto do vm). */
const chamar = (a, nome, ...args) => JSON.parse(JSON.stringify(a.avaliar(`${nome}(${args.map((x) => JSON.stringify(x)).join(",")})`)));

test("lerInline separa negrito, itálico e código do texto comum", () => {
  assert.deepEqual(chamar(app(), "lerInline", "a **b** c `d` e *f* g"), [
    { tipo: "texto", texto: "a " },
    { tipo: "b", texto: "b" },
    { tipo: "texto", texto: " c " },
    { tipo: "code", texto: "d" },
    { tipo: "texto", texto: " e " },
    { tipo: "i", texto: "f" },
    { tipo: "texto", texto: " g" },
  ]);
});

test("lerInline: texto sem marcação vira um único trecho", () => {
  assert.deepEqual(chamar(app(), "lerInline", "só texto"), [{ tipo: "texto", texto: "só texto" }]);
});

test("lerMarkdown: título, parágrafo e linha em branco", () => {
  const b = chamar(app(), "lerMarkdown", "## Título\n\nTexto **forte**");
  assert.deepEqual(
    b.map((x) => x.tipo),
    ["titulo", "par"],
  );
  assert.equal(b[0].inline[0].texto, "Título");
  assert.equal(b[1].inline[1].tipo, "b");
});

test("lerMarkdown: itens seguidos formam uma lista; trocar de tipo abre outra", () => {
  const b = chamar(app(), "lerMarkdown", "- a\n- b\n3. c\n4. d");
  assert.equal(b.length, 2);
  assert.equal(b[0].ordenada, false);
  assert.equal(b[0].itens.length, 2);
  assert.equal(b[1].ordenada, true);
  assert.equal(b[1].inicio, "3", "lista numerada que não começa em 1 guarda o número inicial");
});

test("lerMarkdown: item recuado é marcado", () => {
  const b = chamar(app(), "lerMarkdown", "- a\n    - b");
  assert.deepEqual(
    b[0].itens.map((i) => i.recuado),
    [false, true],
  );
});

test("lerMarkdown: tabela ignora a linha separadora e mantém o cabeçalho como primeira linha", () => {
  const b = chamar(app(), "lerMarkdown", "| A | B |\n|---|:--:|\n| 1 | 2 |");
  assert.equal(b.length, 1);
  assert.equal(b[0].tipo, "tabela");
  assert.equal(b[0].linhas.length, 2);
  assert.equal(b[0].linhas[1][1][0].texto, "2");
});

test("lerMarkdown: bloco de código guarda o texto sem interpretar Markdown dentro dele", () => {
  const b = chamar(app(), "lerMarkdown", "```\n# não é título\n- nem lista\n```\ndepois");
  assert.deepEqual(
    b.map((x) => x.tipo),
    ["codigo", "par"],
  );
  assert.equal(b[0].texto, "# não é título\n- nem lista\n");
});

test("lerMarkdown: nunca produz HTML, só texto", () => {
  const b = chamar(app(), "lerMarkdown", "<img src=x onerror=alert(1)>");
  assert.equal(b[0].inline[0].texto, "<img src=x onerror=alert(1)>");
});

test("extrairJson acha o objeto no meio de texto e recusa resposta sem JSON", () => {
  const a = app();
  assert.deepEqual(chamar(a, "extrairJson", 'Claro! {"m":[0,1,-1]} Espero ter ajudado.'), { m: [0, 1, -1] });
  assert.throws(() => a.avaliar('extrairJson("sem json aqui")'), /não traz JSON/);
  assert.throws(() => a.avaliar('extrairJson("{quebrado")'));
});
