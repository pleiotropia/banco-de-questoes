/*
 * Modo Pareto: para a matéria já estudada, treinar só os assuntos que concentram a maior parte das questões de prova.
 * A conta usa as questões do banco deste aparelho; não é estatística oficial da banca.
 * As funções de cálculo vêm primeiro (têm testes); a tela fica no fim.
 */
"use strict";

/** Parte das questões de prova que os assuntos escolhidos precisam somar. */
const PARETO_ALVO = 0.8;
/** Com menos questões de prova que isto na matéria, a conta usa todas as questões dela. */
const PARETO_MIN_REAIS = 20;
/** Abaixo disto, a tela avisa que a ordem dos assuntos é aproximada. */
const PARETO_AMOSTRA_BOA = 100;
/** Quantas questões tem um treino. */
const PARETO_TAMANHO = 20;
/** Um assunto conta como dominado com pelo menos tantas questões feitas e tal proporção de certas sem dúvida. */
const PARETO_MIN_FEITAS = 5;
const PARETO_DOMINIO = 0.8;
/** Assunto dominado recebe só esta fração das questões que receberia. */
const PARETO_PESO_DOMINADO = 0.35;

const estadoPareto = { on: false, mat: "", banca: "" };

/** Questão que caiu em prova (as inéditas dos cursos e das apostilas não medem o que a banca cobra). */
const caiuEmProva = (q) => !!q.b && q.b !== "Estratégia" && !/in[ée]dita/i.test(q.r || "");

/** Matérias do banco aberto, sem as que estão fora do edital. */
const materiasDoBanco = () =>
  [...new Set(banco.filter((q) => !q.an).map((q) => q.d))].filter((d) => d && !/fora do edital/i.test(d)).sort((a, b) => a.localeCompare(b, "pt"));

/** Bancas com questões de prova suficientes na matéria para uma conta só delas: [[banca, questões], ...]. */
function bancasDaMateria(mat) {
  const conta = new Map();
  for (const q of banco) if (q.d === mat && !q.an && caiuEmProva(q) && q.b !== "Outras") conta.set(q.b, (conta.get(q.b) || 0) + 1);
  return [...conta].filter(([, n]) => n >= PARETO_MIN_REAIS).sort((a, b) => b[1] - a[1]);
}

/**
 * Assuntos da matéria, do que mais cai para o que menos cai.
 * Devolve {assuntos, nucleo, total, soProvas}: os primeiros "nucleo" assuntos somam 80% das "total" questões contadas.
 * Cada assunto: {as_, n: questões contadas, parte: 0 a 1, ids: todas as questões dele, feitas, certas, dominado}.
 */
function contarPareto(mat, daBanca) {
  const todas = banco.filter((q) => q.d === mat && !q.an),
    reais = todas.filter((q) => caiuEmProva(q) && (!daBanca || q.b === daBanca)),
    soProvas = reais.length >= PARETO_MIN_REAIS,
    contadas = soProvas ? reais : todas;
  const mapa = new Map();
  for (const q of todas) {
    const a = mapa.get(q.as_) || { as_: q.as_, n: 0, ids: [], feitas: 0, certas: 0 };
    a.ids.push(q.id);
    const r = progresso.q[q.id];
    if (r && r[R.tentativas]) {
      a.feitas++;
      if (r[R.resultado] === 1) a.certas++;
    }
    mapa.set(q.as_, a);
  }
  for (const q of contadas) mapa.get(q.as_).n++;
  const assuntos = [...mapa.values()].sort((x, y) => y.n - x.n || x.as_.localeCompare(y.as_, "pt"));
  let soma = 0,
    nucleo = 0;
  for (const a of assuntos) {
    a.parte = a.n / contadas.length;
    a.dominado = a.feitas >= PARETO_MIN_FEITAS && a.certas / a.feitas >= PARETO_DOMINIO;
    if (soma < contadas.length * PARETO_ALVO) nucleo++;
    soma += a.n;
  }
  return { assuntos, nucleo, total: contadas.length, soProvas };
}

/** Ordem de escolha dentro do assunto: errada ou com dúvida, revisão vencida, nova, certa; por último as de hoje. null = não usar. */
function prioridadePareto(id) {
  const r = progresso.q[id];
  if (!r || !r[R.tentativas]) return 2;
  if (r[R.dispensada]) return null;
  if (diasEntre(r[R.quando], agora()) === 0) return 4;
  if (r[R.resultado] !== 1) return 0;
  return r[R.vence] && r[R.vence] <= agora() ? 1 : 3;
}

/** Monta o treino: reparte as questões conforme o que mais cai, com menos para o que já está dominado. */
function montarTreinoPareto(assuntos, tamanho, daBanca) {
  const filas = assuntos.map((a) => ({
    peso: a.n * (a.dominado ? PARETO_PESO_DOMINADO : 1),
    usadas: 0,
    ids: embaralhar(a.ids.slice())
      .map((id) => {
        const q = porId.get(id);
        // no empate, primeiro as da banca escolhida, depois as de prova, depois as inéditas
        return { id, p: prioridadePareto(id), o: daBanca && q.b === daBanca ? 0 : caiuEmProva(q) ? 1 : 2 };
      })
      .filter((x) => x.p !== null)
      .sort((x, y) => x.p - y.p || x.o - y.o)
      .map((x) => x.id),
  }));
  const fila = [];
  while (fila.length < tamanho) {
    // a vaga vai para o assunto mais atrasado em relação ao seu peso
    const livres = filas.filter((f) => f.usadas < f.ids.length);
    if (!livres.length) break;
    const f = livres.reduce((m, x) => ((x.usadas + 0.5) / x.peso < (m.usadas + 0.5) / m.peso ? x : m));
    fila.push(f.ids[f.usadas++]);
  }
  return embaralhar(fila);
}

/* ---------- tela ---------- */

/** Abre o modo Pareto na matéria dada ou na última usada. */
function abrirPareto(mat) {
  const ms = materiasDoBanco();
  estadoPareto.on = true;
  if (!ms.includes(estadoPareto.mat)) estadoPareto.mat = ms.includes(mat) ? mat : ms[0];
  desenhar();
  scrollTo(0, 0);
}

/** Cartão de entrada, na aba Trilha. */
const cartaoPareto = (mat) =>
  criar(
    "div",
    { class: "card" },
    criar("b", {}, "Já estudou a matéria?"),
    criar("div", { class: "mut", style: "margin:4px 0 8px" }, "O modo Pareto treina só os assuntos que concentram 80% das questões de prova."),
    criar("button", { class: "b s", id: "bpareto", onclick: () => abrirPareto(mat) }, "Modo Pareto 80/20"),
  );

function telaPareto(a) {
  const ms = materiasDoBanco(),
    mat = estadoPareto.mat,
    bancas = bancasDaMateria(mat);
  if (!bancas.some(([b]) => b === estadoPareto.banca)) estadoPareto.banca = "";
  const daBanca = estadoPareto.banca,
    p = contarPareto(mat, daBanca),
    nucleo = p.assuntos.slice(0, p.nucleo),
    resto = p.assuntos.slice(p.nucleo),
    somaNucleo = nucleo.reduce((s, x) => s + x.n, 0);
  const treinar = (assuntos, tit) => {
    const fila = montarTreinoPareto(assuntos, PARETO_TAMANHO, daBanca);
    if (!fila.length) return avisar("Você dispensou todas as questões destes assuntos.");
    sessao = { queue: fila, i: 0, ans: {}, mode: "res", tr: 1, tit };
    aba = "resolver";
    desenharAbas();
    desenhar();
  };
  const escolha = (id, rotulo, opcoes, atual, mudar) =>
    criar(
      "div",
      {},
      criar("label", { class: "f", for: id }, rotulo),
      criar("select", { id, onchange: (e) => (mudar(e.target.value), desenhar()) }, opcoes.map(([v, t]) => criar("option", { value: v, selected: v === atual }, t))),
    );
  const linha = (x) =>
    criar(
      "div",
      { style: "border-top:1px solid var(--bd);padding:10px 0" },
      criar("div", { class: "sp" }, criar("span", { style: "flex:1 1 60%" }, x.as_), criar("b", {}, `${porcento(x.n, p.total)}%`)),
      criar("div", { class: "bar", style: "margin:6px 0" }, criar("i", { style: `width:${(100 * x.n) / p.assuntos[0].n}%` })),
      criar(
        "div",
        { class: "sp" },
        criar(
          "span",
          { class: x.dominado ? "meta-ok" : "mut" },
          (x.feitas ? `${porcento(x.certas, x.feitas)}% certas em ${x.feitas}` : "ainda não treinado") + (x.dominado ? " · dominado" : ""),
        ),
        criar("button", { class: "b s sm", "aria-label": "Treinar " + x.as_, onclick: () => treinar([x], "Pareto › " + x.as_) }, "Treinar"),
      ),
    );
  a.append(
    criar("button", { class: "b s sm", style: "margin-bottom:12px", onclick: () => ((estadoPareto.on = false), desenhar()) }, "Voltar à trilha"),
    criar(
      "div",
      { class: "card" },
      criar("b", {}, "Modo Pareto"),
      criar(
        "div",
        { class: "row", style: "margin-top:8px" },
        escolha("pmat", "Matéria", ms.map((m) => [m, m]), mat, (v) => (estadoPareto.mat = v)),
        bancas.length
          ? escolha("pbanca", "Banca", [["", "Todas"], ...bancas.map(([b, n]) => [b, `${b} (${n})`])], daBanca, (v) => (estadoPareto.banca = v))
          : null,
      ),
      criar("div", { style: "margin-top:12px" }, criar("b", {}, `${p.nucleo} de ${p.assuntos.length} assuntos`), ` somam ${porcento(somaNucleo, p.total)}% das questões${p.soProvas ? " de prova" : ""}.`),
      p.nucleo > p.assuntos.length * 0.6
        ? criar("div", { class: "fb wa" }, "Nesta matéria as questões estão espalhadas: cortar assuntos economiza pouco.")
        : null,
      criar(
        "button",
        { class: "b", id: "ptreinar", style: "margin-top:12px;width:100%", onclick: () => treinar(nucleo, "Pareto › " + mat) },
        `Treinar ${Math.min(
          PARETO_TAMANHO,
          nucleo.reduce((s, x) => s + x.ids.length, 0),
        )} questões do que mais cai`,
      ),
      criar(
        "div",
        { class: "mut", style: "margin-top:8px" },
        "Começa pelo que você errou e pelas revisões vencidas. Assunto dominado recebe menos questões.",
      ),
      criar(
        "div",
        { class: "mut", style: "margin-top:8px" },
        p.soProvas
          ? `Conta feita com as ${p.total} questões de prova desta matéria no seu banco${daBanca ? " (" + daBanca + ")" : ""}. Não é estatística oficial da banca.${p.total < PARETO_AMOSTRA_BOA ? " Como são poucas, a ordem dos assuntos é aproximada." : ""}`
          : `Há poucas questões de prova desta matéria no seu banco. A conta usou todas as ${p.total}, inclusive as inéditas: trate como indicação fraca.`,
      ),
    ),
    criar("div", { class: "card" }, criar("b", {}, "O que mais cai"), nucleo.map(linha)),
  );
  if (resto.length)
    a.append(
      criar(
        "details",
        { class: "card" },
        criar("summary", { style: "cursor:pointer" }, criar("b", {}, `O que fica de fora (${resto.length})`)),
        criar("div", { class: "mut", style: "margin:6px 0" }, "Caem menos, mas caem. Passe por eles ao menos uma vez antes da prova."),
        resto.map(linha),
      ),
    );
}
