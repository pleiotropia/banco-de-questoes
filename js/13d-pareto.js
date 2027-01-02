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

/** Nível de alerta: até 50% da prova acumulada = 3 (cai muito); até 80% = 2; o resto = 1. 0 = sem dado. */
const PARETO_CAI_MUITO = 0.5;
const ROTULO_NIVEL = ["Sem dado de incidência", "Cai pouco", "Cai com frequência", "Cai muito"];

const estadoPareto = { on: false, mat: "" };

/**
 * Tabelas de incidência carregadas pela pessoa: concurso -> arquivo lido. Ficam no aparelho; o app não traz nenhuma.
 * materias: [{nome, d: matéria do banco, as: só estes assuntos dela, novos: assuntos sem histórico, grupos: [{as: [assuntos], p: {banca: %}}]}]
 */
let incidencias = {};
const incidenciaAberta = () => incidencias[concursoId] || null;

/** Confere o arquivo antes de guardar; devolve a mensagem de erro ou "". */
function erroNaIncidencia(x) {
  const textos = (l) => Array.isArray(l) && l.every((t) => typeof t === "string");
  if (!x || x.formato !== "incidencia" || x.v !== 1 || typeof x.concurso !== "string") return "Este arquivo não é uma tabela de incidência.";
  const ok =
    Array.isArray(x.materias) &&
    x.materias.every(
      (m) =>
        m &&
        typeof m.nome === "string" &&
        typeof m.d === "string" &&
        (!m.as || textos(m.as)) &&
        (!m.novos || textos(m.novos)) &&
        Array.isArray(m.grupos) &&
        m.grupos.every((g) => g && textos(g.as) && g.p && Object.values(g.p).every((n) => typeof n === "number" && n >= 0 && n <= 100)),
    );
  return ok ? "" : "A tabela de incidência está incompleta ou com números inválidos.";
}

/** Questão que caiu em prova (as inéditas dos cursos e das apostilas não medem o que a banca cobra). */
const caiuEmProva = (q) => !!q.b && q.b !== "Estratégia" && !/in[ée]dita/i.test(q.r || "");

/** Matérias do modo Pareto: as do banco, divididas como a tabela de incidência pedir. Sem as que estão fora do edital. */
function materiasPareto() {
  const inc = incidenciaAberta(),
    l = [];
  for (const d of new Set(banco.filter((q) => !q.an).map((q) => q.d))) {
    if (!d || /fora do edital/i.test(d)) continue;
    const daTabela = inc ? inc.materias.filter((m) => m.d === d) : [];
    if (daTabela.length) l.push(...daTabela);
    else l.push({ nome: d, d, grupos: [] });
  }
  return l.sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
}
const questoesDaMateria = (m) => banco.filter((q) => q.d === m.d && !q.an && (!m.as || m.as.includes(q.as_)));

/** Banca escolhida para este concurso: a do plano ou a sugerida pela tabela. "" = todas. */
const bancaEscolhida = () => plano().banca ?? (incidenciaAberta() || {}).banca ?? "";

/** Bancas que dão para escolher na matéria: {banca, n: questões de prova, tabela: há percentuais dela}. */
function bancasDaMateria(m) {
  const conta = new Map();
  for (const q of questoesDaMateria(m)) if (caiuEmProva(q) && q.b !== "Outras") conta.set(q.b, (conta.get(q.b) || 0) + 1);
  const comTabela = new Set(m.grupos.flatMap((g) => Object.keys(g.p)));
  return [...new Set([...conta.keys(), ...comTabela])]
    .map((banca) => ({ banca, n: conta.get(banca) || 0, tabela: comTabela.has(banca) }))
    .filter((x) => x.tabela || x.n >= PARETO_MIN_REAIS)
    .sort((a, b) => b.tabela - a.tabela || b.n - a.n);
}

/**
 * Assuntos da matéria, do que mais cai para o que menos cai.
 * Devolve {assuntos, nucleo, total, base, banca}: os primeiros "nucleo" assuntos somam 80%.
 * base: "tabela" (percentuais carregados pela pessoa), "provas" (contagem das questões de prova do banco) ou "todas" (inclui inéditas).
 * Cada assunto: {as_, n, parte: 0 a 1, nivel: 0 a 3, novo, ids, feitas, certas, dominado}.
 */
function contarPareto(m, daBanca, minimo = PARETO_MIN_REAIS) {
  const todas = questoesDaMateria(m),
    mapa = new Map();
  for (const q of todas) {
    const a = mapa.get(q.as_) || { as_: q.as_, n: 0, ids: [], feitas: 0, certas: 0, novo: !!(m.novos && m.novos.includes(q.as_)) };
    a.ids.push(q.id);
    const r = progresso.q[q.id];
    if (r && r[R.tentativas]) {
      a.feitas++;
      if (r[R.resultado] === 1) a.certas++;
    }
    mapa.set(q.as_, a);
  }
  let base = "todas",
    banca = "";
  if (daBanca && m.grupos.some((g) => daBanca in g.p)) {
    base = "tabela";
    banca = daBanca;
    for (const g of m.grupos) {
      // o percentual do grupo é repartido entre os assuntos do banco conforme as questões de cada um
      const alvo = g.as.map((x) => mapa.get(x)).filter(Boolean),
        soma = alvo.reduce((t, x) => t + x.ids.length, 0);
      for (const x of alvo) x.n += ((g.p[daBanca] || 0) * x.ids.length) / soma;
    }
  } else {
    const provas = todas.filter(caiuEmProva),
      soDela = provas.filter((q) => q.b === daBanca);
    let contadas = todas;
    if (daBanca && soDela.length >= minimo) [contadas, base, banca] = [soDela, "provas", daBanca];
    else if (provas.length >= minimo) [contadas, base] = [provas, "provas"];
    for (const q of contadas) mapa.get(q.as_).n++;
  }
  const assuntos = [...mapa.values()].sort((x, y) => y.n - x.n || x.as_.localeCompare(y.as_, "pt")),
    total = assuntos.reduce((t, x) => t + x.n, 0);
  let soma = 0,
    nucleo = 0;
  for (const a of assuntos) {
    a.parte = total ? a.n / total : 0;
    a.dominado = a.feitas >= PARETO_MIN_FEITAS && a.certas / a.feitas >= PARETO_DOMINIO;
    // a folga evita que o arredondamento da soma ponha um assunto a mais
    a.nivel = !a.n ? 0 : soma < total * PARETO_CAI_MUITO - 1e-9 ? 3 : soma < total * PARETO_ALVO - 1e-9 ? 2 : 1;
    if (a.nivel >= 2) nucleo++;
    soma += a.n;
  }
  return { assuntos, nucleo, total, base, banca };
}

/** Níveis de alerta do concurso aberto: "matéria|assunto" -> {nivel, parte, base, banca, novo}. */
let niveis = null,
  niveisChave = "";
function nivelDoAssunto(d, as_) {
  const banca = bancaEscolhida(),
    k = [concursoId, banco.length, banca].join("|");
  if (!niveis || niveisChave !== k) {
    niveis = new Map();
    niveisChave = k;
    for (const m of materiasPareto()) {
      const p = contarPareto(m, banca, PARETO_AMOSTRA_BOA);
      for (const a of p.assuntos)
        // com poucas questões de prova não há alerta: seria palpite
        if (a.novo || (p.base !== "todas" && a.nivel))
          niveis.set(m.d + "|" + a.as_, { nivel: a.nivel, parte: a.parte, base: p.base, banca: p.banca, novo: a.novo });
    }
  }
  return niveis.get(d + "|" + as_) || null;
}

/** Etiqueta do nível de alerta; null quando não há dado confiável. */
function etiquetaNivel(d, as_, curta) {
  const x = nivelDoAssunto(d, as_);
  if (!x) return null;
  if (!x.nivel && x.novo)
    return criar("span", { class: "chip n2", title: "Assunto novo no edital: ainda não há histórico de cobrança." }, curta ? "Tema novo" : "Tema novo, sem histórico");
  const parte = Math.round(x.parte * 100),
    fonte = (x.banca || "todas as bancas") + (x.base === "tabela" ? ", tabela de incidência" : ", questões de prova do seu banco");
  return criar(
    "span",
    { class: "chip n" + x.nivel, title: `Cerca de ${parte < 1 ? "menos de 1" : parte}% da matéria (${fonte})` },
    ROTULO_NIVEL[x.nivel] + (curta ? "" : ` · ${parte < 1 ? "menos de 1" : "cerca de " + parte}%${x.banca ? " na " + x.banca : ""}`),
  );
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
  const ms = materiasPareto();
  estadoPareto.on = true;
  if (!ms.some((m) => m.nome === estadoPareto.mat)) estadoPareto.mat = (ms.find((m) => m.nome === mat) || ms[0]).nome;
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

/** Frase que diz de onde vem a conta. */
function origemDaConta(p) {
  if (p.base === "tabela")
    return `Percentuais da ${p.banca} na tabela "${incidenciaAberta().nome}" (${incidenciaAberta().fonte || "fonte não informada"}), recalculados só com os assuntos que estão no seu banco. São uma estimativa do passado.`;
  if (p.base === "provas")
    return (
      `Conta feita com as ${p.total} questões de prova desta matéria no seu banco${p.banca ? " (" + p.banca + ")" : ""}. Não é estatística oficial da banca.` +
      (p.total < PARETO_AMOSTRA_BOA ? " Como são poucas, a ordem dos assuntos é aproximada." : "")
    );
  return `Há poucas questões de prova desta matéria no seu banco. A conta usou todas as ${p.total}, inclusive as inéditas: trate como indicação fraca.`;
}

function telaPareto(a) {
  const ms = materiasPareto(),
    m = ms.find((x) => x.nome === estadoPareto.mat) || ms[0],
    bancas = bancasDaMateria(m),
    escolhida = bancaEscolhida(),
    daBanca = bancas.some((x) => x.banca === escolhida) ? escolhida : "",
    p = contarPareto(m, daBanca),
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
      criar("div", { class: "sp" }, criar("span", { style: "flex:1 1 60%" }, x.as_), criar("b", {}, x.nivel ? `${porcento(x.n, p.total)}%` : "–")),
      criar("div", { class: "bar", style: "margin:6px 0" }, criar("i", { style: `width:${p.total ? (100 * x.n) / p.assuntos[0].n : 0}%` })),
      criar(
        "div",
        { class: "sp" },
        criar(
          "span",
          { style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap" },
          criar(
            "span",
            { class: "chip n" + (x.nivel || (x.novo ? 2 : 0)) },
            x.nivel ? ROTULO_NIVEL[x.nivel] : x.novo ? "Tema novo, sem histórico" : p.base === "tabela" ? "Sem dado na tabela" : "Não apareceu nas provas do banco",
          ),
          criar(
            "span",
            { class: x.dominado ? "meta-ok" : "mut" },
            (x.feitas ? `${porcento(x.certas, x.feitas)}% certas em ${x.feitas}` : "ainda não treinado") + (x.dominado ? " · dominado" : ""),
          ),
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
        escolha("pmat", "Matéria", ms.map((x) => [x.nome, x.nome]), m.nome, (v) => (estadoPareto.mat = v)),
        bancas.length
          ? escolha(
              "pbanca",
              "Banca",
              [["", "Todas (questões do banco)"], ...bancas.map((x) => [x.banca, x.banca + (x.tabela ? " (tabela)" : ` (${x.n} questões)`)])],
              daBanca,
              (v) => mudarPlano({ banca: v }),
            )
          : null,
      ),
      criar(
        "div",
        { style: "margin-top:12px" },
        criar("b", {}, `${p.nucleo} de ${p.assuntos.length} assuntos`),
        ` somam ${porcento(somaNucleo, p.total)}% ${p.base === "tabela" ? "da cobrança" : p.base === "provas" ? "das questões de prova" : "das questões"}.`,
      ),
      p.nucleo > p.assuntos.length * 0.6
        ? criar("div", { class: "fb wa" }, "Nesta matéria as questões estão espalhadas: cortar assuntos economiza pouco.")
        : null,
      criar(
        "button",
        { class: "b", id: "ptreinar", style: "margin-top:12px;width:100%", onclick: () => treinar(nucleo, "Pareto › " + m.nome) },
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
      criar("div", { class: "mut", style: "margin-top:8px" }, origemDaConta(p)),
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

/** Cartão da aba Mais: carregar ou remover a tabela de incidência do concurso aberto. */
function cartaoIncidencia() {
  const inc = incidenciaAberta();
  const guardar = async () => {
    niveis = null;
    await armazem.set("incidencias", incidencias);
    desenhar();
  };
  const arq = criar("input", {
    type: "file",
    accept: ".json,application/json",
    id: "incarq",
    style: "display:none",
    onchange: async () => {
      const f = arq.files[0];
      arq.value = "";
      if (!f) return;
      let x = null;
      try {
        x = JSON.parse(await f.text());
      } catch (e) {
        console.warn("Tabela de incidência ilegível", e);
      }
      const erro = erroNaIncidencia(x);
      if (erro) return avisar(erro);
      const c = concursos.find((y) => y.id === x.concurso);
      if (!c) return avisar("Esta tabela é de um concurso que não está neste aparelho.");
      incidencias[x.concurso] = x;
      try {
        await guardar();
        avisar(`Nível de alerta ativado em ${c.n}.`);
      } catch (e) {
        console.error("Falha ao guardar a tabela de incidência", e);
        avisar("Não consegui guardar a tabela neste aparelho.");
      }
    },
  });
  return criar(
    "div",
    { class: "card" },
    criar("b", {}, "Nível de alerta dos assuntos"),
    criar(
      "div",
      { class: "mut", style: "margin:4px 0 8px" },
      inc
        ? `Em uso: ${inc.nome} (${inc.fonte || "fonte não informada"}). Matérias fora da tabela usam a contagem das questões de prova do seu banco.`
        : "Mostra em cada questão o quanto o assunto cai. Sem tabela, usa a contagem das questões de prova do seu banco, quando há pelo menos 100 na matéria.",
    ),
    criar(
      "div",
      { class: "row" },
      criar("button", { class: "b s", onclick: () => arq.click() }, inc ? "Trocar tabela" : "Carregar tabela de incidência"),
      inc
        ? criar(
            "button",
            {
              class: "b s",
              onclick: async () => {
                delete incidencias[concursoId];
                await guardar();
                avisar("Tabela removida.");
              },
            },
            "Remover tabela",
          )
        : null,
      arq,
    ),
  );
}
