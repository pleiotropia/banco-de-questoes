/*
 * Variáveis que o app inteiro usa e funções pequenas de apoio. Comece por aqui: progresso, sessao, banco e criar() aparecem em todos os outros arquivos.
 */
"use strict";

/*
 * Como é uma questão (q):
 *   q.id   identificador            q.t    enunciado
 *   q.d    matéria                  q.o    alternativas: [[texto, 1 se for a correta], ...]
 *   q.as_  assunto (capítulo)       q.c    comentário do professor
 *   q.s    fonte: FGV, Apostila ou Importada (Estratégia)
 *   q.r    rótulo da prova          q.b    banca          q.a   ano
 *   q.an   anulada                  q.sh   embaralhar as alternativas
 *   q.cc   concurso, nas importadas q.cp   número do PDF de origem
 *   q.pf   1 se foi escrita pelo professor no meio da aula, fora do formato padrão
 *
 * Como é a sessão, quando há questões abertas:
 *   sessao.queue  ids na ordem      sessao.i     posição atual
 *   sessao.ans    respostas: id -> {pick: alternativa, dv: dúvida, rev: já corrigida}
 *   sessao.mode   "res" (resolver) ou "sim" (simulado)
 */

/** Intervalos das versões até a 3.0, usados só para converter o progresso antigo. */
const INTERVALOS_REVISAO = [1, 7, 15, 30];

/** Onde o progresso fica no localStorage. */
const CHAVE_PROGRESSO = "rfb-banco-v1";

/** Onde ficam as questões coladas em JSON na aba Mais. */
const CHAVE_QUESTOES_COLADAS = "rfb-banco-extra-v1";

/** O app não traz concurso nenhum: cada pessoa cria o seu e importa os próprios PDFs. */
const CONCURSOS_EMBUTIDOS = [];

/**
 * Concursos que vinham prontos nas versões antigas. Só servem para não perder dados de quem já os usava:
 * se houver questões, pacote ou plano deles neste aparelho, voltam para a lista (ver recuperarConcursosAntigos).
 */
const CONCURSOS_ANTIGOS = [
  {
    id: "rfb",
    n: "Receita Federal · Analista-Tributário",
    org: "Receita Federal",
    cargo: "Analista Tributário",
    ia: "Receita Federal, Analista-Tributário, banca FGV",
    arq: ["banco.json", "trilha.json", "fig-rfb.json", "cartoes.json"],
  },
  {
    id: "tcu",
    n: "TCU · Auditor Federal de Controle Externo",
    org: "TCU",
    cargo: "Auditor Federal de Controle Externo",
    ia: "TCU, Auditor Federal de Controle Externo",
    // curso completo: o banco vem em partes e as figuras de cada matéria só são baixadas quando ela é aberta (trilha.fig)
    arq: [["banco-tcu-1.json", "banco-tcu-2.json"], "trilha-tcu.json", null, null],
  },
  {
    // base de TI para vários concursos: PDFs do curso da CGU, com a segunda ordem pelos tópicos do edital TCU 2025
    id: "ti",
    n: "TI · Núcleo duro (curso CGU)",
    org: "CGU",
    cargo: "Auditor Federal de Finanças e Controle - TI",
    ia: "Tecnologia da Informação para concursos de alto nível (CGU, TCU)",
    aceita: "Finanças e Controle - TI", // as três especialidades do curso (dados, sistemas, infraestrutura) entram aqui
    ordemEdital: "Dos tópicos do TCU 2025 (TI)",
    arq: ["banco-ti.json", "trilha-ti.json", null, null],
  },
];

/** Todos os concursos do aparelho: os que a pessoa criou ou que a importação de PDFs criou. */
let concursos = CONCURSOS_EMBUTIDOS.slice();

/** Id do concurso aberto. */
let concursoId = "geral";

/** Espaço de estudo vazio que existe só enquanto a pessoa não tem nenhum concurso. Some sozinho quando ela importa o primeiro PDF. */
const CONCURSO_INICIAL = { id: "geral", n: "Meus estudos", org: "", cargo: "", ia: "concursos públicos" };

/** Garante que haja ao menos um concurso para abrir. */
function garantirConcurso() {
  if (!concursos.length) concursos.push({ ...CONCURSO_INICIAL });
}

/** Figuras recortadas dos PDFs: id da questão -> {im: enunciado, oi: alternativas, ic: comentário}. */
let figuras = {};

/** Último concurso aberto. */
const CHAVE_CONCURSO = "rfb-banco-concurso";

/** Devolve o concurso aberto. */
const concursoAtual = () => concursos.find((c) => c.id === concursoId) || concursos[0];

/** Órgão + cargo para comparar concursos. O rodapé dos PDFs varia ("Auditor de Controle Externo", "Auditor Federal de Controle Externo", "Auditor de Controle - Área Controle Externo"): só contam as palavras que distinguem um cargo do outro. */
const chaveConcurso = (orgao, cargo) => {
  const palavras = (t) =>
    String(t)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  return (
    palavras(orgao).join("") +
    "|" +
    [...new Set(palavras(cargo).filter((w) => !/^(d[aeo]s?|e|em|federal|area|cargo|especialidade)$/.test(w)))]
      .sort()
      .join("")
  );
};

/** Chave do dia no histórico; cada concurso tem a sua. */
const chaveDoDia = (d) => (concursoId === "rfb" ? d : concursoId + "|" + d);

/** Baixa um arquivo JSON do próprio app. */
const lerJson = (f) =>
  f && window.PWA
    ? PWA.ler(f)
    : f
    ? fetch(f).then((r) => {
        if (!r.ok) throw new Error(f);
        return r.json();
      })
    : Promise.resolve(null);

/** Questões que vêm com o app. Nas partes compactas, "base" guarda os campos iguais em todas as questões. */
const lerBanco = async (c) =>
  (await Promise.all([].concat(c.arq[0]).map(lerJson))).flatMap((x) =>
    Array.isArray(x) ? x : x.q.map((q) => Object.assign({ do: q.as_ }, x.base, q)),
  );

/** Todas as questões do concurso aberto. */
let banco = [];

/** Cartões de pergunta e resposta. */
let cartoes = [];

/** Tudo o que o usuário fez. progresso.q[id] é uma lista; ver LEIA-ME, 'Formato dos dados'. */
let progresso = {
  q: {},
  k: {},
  days: {},
};

/** O que está na tela agora: fila de questões, posição e respostas. Vazio quando não há questão aberta. */
let sessao = {};

/** Aba aberta. */
let aba = "trilha";

/** Filtros da aba Resolver. */
const filtro = {
  banca: "",
  fonte: "",
  disc: "",
  as: "",
  prova: "",
  status: "",
  edital: true,
  busca: "",
};

/** Índice id -> questão, só do concurso aberto. */
const porId = new Map();

/** Capítulos e as duas ordens (PDF e edital). */
let trilha = null;

/** Atalho para document.querySelector. */
const achar = (s) => document.querySelector(s);

/** Cria um elemento HTML: criar('div', {class:'x', onclick:f}, filhos...). Textos entram sempre como texto, nunca como HTML. */
function criar(t, a, ...c) {
  const e = document.createElement(t);
  for (const k in a || {}) {
    const v = a[k];
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const x of c.flat())
    if (x != null && x !== false) e.append(x.nodeType ? x : document.createTextNode(String(x)));
  return e;
}

/** Horário atual em milissegundos. */
const agora = () => Date.now();

/** Data local no formato AAAA-MM-DD. */
const dataTexto = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Data de hoje, no fuso do aparelho. */
const hoje = () => dataTexto(new Date());

// revisões vencem no começo do dia, não na mesma hora da resposta
/** Meia-noite de daqui a n dias. As revisões vencem no começo do dia. */
const inicioDoDiaDaquiA = (n) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return +d;
};

/** Devolve uma cópia da lista em ordem aleatória. */
function embaralhar(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** a em relação a b, em porcentagem inteira. */
const porcento = (a, b) => (b ? Math.round((100 * a) / b) : 0);
