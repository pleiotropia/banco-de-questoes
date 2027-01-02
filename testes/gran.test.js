"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar");

const LICENCA =
  "O conteúdo deste livro eletrônico é licenciado para MARIA DE TESTE - 00000000000, vedada, por quaisquer meios e a qualquer título, a sua reprodução, cópia, divulgação ou distribuição, sujeitando-se aos infratores à responsabilização civil e criminal.";
const CAB = "gran.com.br PDF SINTÉTICO direito teste Fulano de Tal";

/** Monta as páginas de um PDF do Gran com questões inventadas para o teste. */
function paginas(corpos) {
  const total = corpos.length + 2;
  return [
    "PDF SINTÉTICO DIREITO TESTE Livro Eletrônico",
    "Presidente: Fulano Vice-Presidente: Beltrano Todo o material desta apostila está protegido por direitos autorais.",
    ...corpos.map((c, i) => `${i + 3} de ${total} ${CAB} ${c} ${LICENCA}`),
  ];
}

const QUESTOES =
  "QUESTÕES DE CONCURSO QUESTÕES DE CONCURSO PRIMEIRO TEMA DE TESTE " +
  "001. 001. ( CESPE/ORGAO X/CARGO Y/2022 ) O sol nasce no leste e se põe no oeste, todos os dias do ano. " +
  "SEGUNDO TEMA DE TESTE " +
  "002. 002. ( FGV/ORGAO Z/ANALISTA/2023 ) Assinale a alternativa que indica a cor do céu em um dia sem nuvens. " +
  "a) verde. b) azul. c) vermelha. d) amarela. e) preta. ";
const QUESTOES_2 =
  "003. 003. ( VUNESP/ORGAO W/AUXILIAR/2021 ) Qual destes animais é um mamífero aquático de grande porte? a) cavalo. b) baleia. c) galinha. d) lagarto. ";
const GABARITO = "GABARITO GABARITO PRIMEIRO TEMA DE TESTE 1. C SEGUNDO TEMA DE TESTE 2. b 3. b ";
const COMENTADO =
  "GABARITO COMENTADO GABARITO COMENTADO PRIMEIRO TEMA DE TESTE " +
  "001. 001. ( CESPE/ORGAO X/CARGO Y/2022 ) O sol nasce no leste e se põe no oeste, todos os dias do ano. Comentário um: o sol nasce no leste. Certo. " +
  "SEGUNDO TEMA DE TESTE " +
  "002. 002. ( FGV/ORGAO Z/ANALISTA/2023 ) Assinale a alternativa que indica a cor do céu em um dia sem nuvens. a) verde. b) azul. c) vermelha. d) amarela. e) preta. Comentário dois: a luz azul se espalha mais. Letra b. " +
  "003. 003. ( VUNESP/ORGAO W/AUXILIAR/2021 ) Qual destes animais é um mamífero aquático de grande porte? a) cavalo. b) baleia. c) galinha. d) lagarto. Comentário três: baleias são mamíferos. Letra b. ";
const REFERENCIAS = "REFERÊNCIAS REFERÊNCIAS BRASIL. Uma obra qualquer. Abra caminhos crie futuros gran.com.br";

const pdf = () => paginas([QUESTOES, QUESTOES_2, GABARITO, COMENTADO, REFERENCIAS]);
const ler = (pags, nome = "DIREITO TESTE.pdf") => {
  const a = carregar(["importer-gran.js"]);
  a.contexto.__pags = pags;
  a.contexto.__nome = nome;
  return JSON.parse(JSON.stringify(a.avaliar("ImporterGran.ler(__pags, __nome)")));
};

test("lê as questões, a disciplina e separa Certo/Errado de múltipla escolha", () => {
  const r = ler(pdf());
  assert.equal(r.disc, "Direito Teste");
  assert.equal(r.found, 3);
  assert.equal(r.recs.length, 3);
  assert.deepEqual(r.descartadas, []);
  assert.deepEqual(r.recs.map((q) => q.o.length), [2, 5, 4]);
});

test("gabarito: maiúscula é Certo/Errado e minúscula é a alternativa", () => {
  const [ce, mc1, mc2] = ler(pdf()).recs;
  assert.deepEqual(ce.o, [["Certo", 1], ["Errado", 0]]);
  assert.equal(mc1.o.findIndex((x) => x[1]), 1);
  assert.equal(mc1.o[1][0], "azul.");
  assert.equal(mc2.o[1][0], "baleia.");
});

test("Certo/Errado ganha o 'Julgue o item a seguir' que o PDF não traz", () => {
  assert.match(ler(pdf()).recs[0].t, /^Julgue o item a seguir: O sol nasce/);
});

test("prova: banca, ano e rótulo; CESPE vira CEBRASPE", () => {
  const [a, b] = ler(pdf()).recs;
  assert.deepEqual({ b: a.b, a: a.a, r: a.r }, { b: "CEBRASPE", a: 2022, r: "CEBRASPE 2022 · ORGAO X / CARGO Y" });
  assert.deepEqual({ b: b.b, a: b.a }, { b: "FGV", a: 2023 });
});

test("tema vem do gabarito, e o título do tema seguinte não gruda no fim da questão anterior", () => {
  const r = ler(pdf());
  assert.deepEqual(r.recs.map((q) => q.as_), ["PRIMEIRO TEMA DE TESTE", "SEGUNDO TEMA DE TESTE", "SEGUNDO TEMA DE TESTE"]);
  assert.ok(!r.recs[0].t.includes("SEGUNDO TEMA"));
});

test("comentário é o que vem depois do texto da questão, sem referências nem licença", () => {
  const r = ler(pdf());
  assert.equal(r.recs[0].c, "Comentário um: o sol nasce no leste. Certo.");
  assert.equal(r.recs[1].c, "Comentário dois: a luz azul se espalha mais. Letra b.");
  assert.equal(r.recs[2].c, "Comentário três: baleias são mamíferos. Letra b.");
  for (const q of r.recs) assert.doesNotMatch(q.t + q.c + q.o.map((x) => x[0]).join(), /MARIA DE TESTE|licenciado|gran\.com\.br|REFERÊNCIAS/);
});

test("o nome de quem comprou o material nunca entra nas questões", () => {
  assert.doesNotMatch(JSON.stringify(ler(pdf())), /MARIA DE TESTE|00000000000/);
});

test("o mesmo texto gera o mesmo id, e textos diferentes geram ids diferentes", () => {
  const ids = ler(pdf()).recs.map((q) => q.id);
  assert.equal(new Set(ids).size, 3);
  assert.deepEqual(ids, ler(pdf()).recs.map((q) => q.id));
  assert.ok(ids.every((i) => /^pdf-g[0-9a-f]+$/.test(i)));
});

test("gabarito que não combina com o tipo da questão descarta a questão e avisa", () => {
  const trocado = pdf();
  trocado[4] = trocado[4].replace("1. C", "1. c");
  const r = ler(trocado);
  assert.equal(r.recs.length, 2);
  assert.deepEqual(r.descartadas.map((d) => d.n), [1]);
});

test("questão que depende de texto de apoio é descartada em vez de importada sem os dados", () => {
  const dependente = pdf();
  dependente[2] = dependente[2].replace(
    "SEGUNDO TEMA DE TESTE 002. 002. ( FGV/ORGAO Z/ANALISTA/2023 ) Assinale",
    "SEGUNDO TEMA DE TESTE 002. 002. ( FGV/ORGAO Z/ANALISTA/2023 ) Com base nesses dados, assinale",
  );
  const r = ler(dependente);
  assert.equal(r.recs.length, 2);
  assert.match(r.descartadas[0].motivo, /texto de apoio/);
});

test("PDF sem o formato do Gran devolve vazio, sem erro", () => {
  const r = ler(["Capa", "Créditos", "Só teoria, sem nenhuma questão numerada neste material."]);
  assert.equal(r.recs.length, 0);
});

test("ehGran reconhece o endereço do Gran no rodapé", () => {
  const a = carregar(["importer-gran.js"]);
  assert.equal(a.avaliar('ImporterGran.ehGran("12 de 40 gran.com.br PDF SINTÉTICO x")'), true);
  assert.equal(a.avaliar('ImporterGran.ehGran("Direito Processual Civil www.novaconcursos.com.br")'), false);
});
