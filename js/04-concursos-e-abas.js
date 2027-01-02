/*
 * Início do app, troca de concurso, abas e figuras.
 */
"use strict";

/** Primeira função a rodar: carrega progresso, concursos, dados e IA. */
async function iniciar() {
  if (window.PWA) await PWA.pronto;
  carregarProgresso();
  try {
    const u = await armazem.get("conc");
    if (Array.isArray(u)) concursos = CONCURSOS_EMBUTIDOS.concat(u);
    editais = (await armazem.get("editais")) || {};
    incidencias = (await armazem.get("incidencias")) || {};
    await ajustarListaDeConcursos();
  } catch (e) {
    console.error("Falha ao ler concursos e editais guardados", e);
    avisoPendente = "Não consegui ler os concursos importados deste aparelho.";
  }
  garantirConcurso();
  let c = concursos[0].id;
  try {
    c = localStorage.getItem(CHAVE_CONCURSO) || c;
  } catch (e) {}
  const abriu = await abrirConcurso(concursos.some((x) => x.id === c) ? c : concursos[0].id);
  if (avisoPendente) {
    avisar(avisoPendente);
    avisoPendente = "";
  }
  if (!abriu && !window.PWA) return;
  ligarSincronizacao();
  iniciarIA();
}

/** Número da carga em curso; evita que uma troca lenta sobrescreva outra mais nova. */
let cargaAtual = 0;

/**
 * Acerta a lista de concursos na abertura:
 * - quem já usava o app tem pacote ou questões dos concursos que vinham prontos antes: eles voltam para a lista;
 * - o espaço vazio "Meus estudos" sai quando já existe outro concurso e nada foi importado nele.
 */
async function ajustarListaDeConcursos() {
  const antes = concursos.map((c) => c.id).join();
  let pacotes = {},
    extra = [];
  try {
    pacotes = window.PWA ? await PWA.lista() : {};
  } catch (e) {}
  try {
    extra = (await armazem.get("extra")) || [];
  } catch (e) {}
  const arquivos = new Set(Object.values(pacotes).flatMap((p) => p.arquivos || []));
  const ids = new Set(concursos.map((c) => c.id));
  const voltam = CONCURSOS_ANTIGOS.filter(
    (c) => !ids.has(c.id) && (arquivos.has(c.arq[1]) || extra.some((q) => q.cc === c.id)),
  );
  concursos = CONCURSOS_EMBUTIDOS.concat(voltam, concursos.slice(CONCURSOS_EMBUTIDOS.length));
  if (concursos.length > 1 && !extra.some((q) => q.cc === CONCURSO_INICIAL.id))
    concursos = concursos.filter((c) => c.id !== CONCURSO_INICIAL.id);
  if (concursos.map((c) => c.id).join() !== antes) await armazem.set("conc", concursos.slice(CONCURSOS_EMBUTIDOS.length));
}

/** Troca de concurso: baixa os dados, acrescenta as questões importadas e redesenha a tela. */
async function abrirConcurso(id) {
  const c = concursos.find((x) => x.id === id),
    sq = ++cargaAtual;
  achar("#app").replaceChildren(
    criar(
      "div",
      {
        class: "card",
      },
      "Carregando as questões…",
    ),
  );
  achar("#nav").replaceChildren();
  let d;
  try {
    d = c.arq
      ? await Promise.all(c.arq.map((f, i) => (i === 2 ? null : i === 0 ? lerBanco(c) : lerJson(f))))
      : [
          [],
          {
            sec: {},
            pdf: {},
            edital: {},
            disc: {},
          },
          {},
          null,
        ];
  } catch (e) {
    if (window.PWA) {
      if (sq !== cargaAtual) return false;
      concursoId = id;
      sessao = {};
      desenharSeletor();
      achar("#hdr").textContent = "";
      achar("#app").replaceChildren(PWA.telaSemPacote(c));
      return false;
    }
    achar("#app").replaceChildren(
      criar(
        "div",
        {
          class: "card",
        },
        "Não foi possível carregar as questões. Recarregue a página.",
      ),
    );
    return false;
  }
  if (sq !== cargaAtual) return false;
  concursoId = id;
  [banco, trilha, figuras] = d;
  figuras = {};
  figurasPedidas.clear();
  if (c.arq && c.arq[2]) baixarFiguras(c.arq[2]);
  cartoes = d[3] || [];
  if (trilha.fix) {
    questoesCorrigidas = trilha.fix;
    descartarRespostasInvalidas(progresso);
  }
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE_QUESTOES_COLADAS) || "[]");
    if (Array.isArray(x)) banco = banco.concat(x.filter((q) => (q.cc || "rfb") === id));
  } catch (e) {
    console.error("Questões coladas ilegíveis", e);
  }
  try {
    const ex = await armazem.get("extra");
    if (Array.isArray(ex)) {
      const have = new Set(banco.map((q) => q.id));
      banco = banco.concat(ex.filter((q) => (q.cc || "rfb") === id && !have.has(q.id)));
    }
  } catch (e) {
    console.error("Falha ao ler as questões extras guardadas", e);
  }
  if (sq !== cargaAtual) return false;
  aplicarEditais();
  estadoEdital.on = false;
  estadoEdital.disc = null;
  estadoPareto.on = false;
  niveis = null;
  porId.clear();
  banco.forEach((q) => porId.set(q.id, q));
  cachePalavras.clear();
  cacheRaridade.clear();
  if (prepararMemoriaAntiga()) salvar();
  cacheImportadasTamanho = -1;
  cacheImportadas = null;
  sessao = {};
  estadoRevisao.res = null;
  Object.assign(filtro, {
    fonte: "",
    disc: "",
    as: "",
    prova: "",
    banca: "",
    status: "",
    busca: "",
  });
  filtroErros.disc = "";
  try {
    localStorage.setItem(CHAVE_CONCURSO, id);
  } catch (e) {}
  if (!abasVisiveis().some(([k]) => k === aba)) aba = "trilha";
  desenharSeletor();
  achar("#hdr").textContent = textoResumo();
  desenharAbas();
  desenhar();
  return true;
}

/** Lista de concursos no topo. */
function desenharSeletor() {
  const e = achar("#conc");
  e.replaceChildren(
    ...concursos.map((c) =>
      criar(
        "option",
        {
          value: c.id,
          selected: c.id === concursoId,
        },
        c.n,
      ),
    ),
  );
  e.onchange = () => abrirConcurso(e.value);
}

/** Abas disponíveis (Cartões some se não houver cartões). */
const abasVisiveis = () => ABAS.filter(([k]) => k !== "cartoes" || cartoes.length);

/** Figuras de uma questão, embutida ou importada. */
function figurasDe(q) {
  const f = trilha && trilha.fig && trilha.fig[q.d];
  if (f) baixarFiguras(f);
  return figuras[q.id] || q;
}

/** Arquivos de figuras já pedidos no concurso aberto. */
const figurasPedidas = new Set();

/** Baixa um arquivo de figuras uma única vez e redesenha se a questão na tela tiver figura. */
function baixarFiguras(f) {
  if (figurasPedidas.has(f)) return;
  figurasPedidas.add(f);
  const sq = cargaAtual;
  lerJson(f)
    .then((x) => {
      if (sq !== cargaAtual) return;
      Object.assign(figuras, x);
      if (sessao.queue ? figuras[sessao.queue[sessao.i]] && !achar(".ia .iap") : aba === "erros") desenhar(1);
    })
    .catch(() => sq === cargaAtual && figurasPedidas.delete(f));
}

/** Abre a figura em tela cheia. */
function ampliarFigura(u) {
  const z = criar(
    "div",
    {
      class: "zoom",
      onclick: () => z.remove(),
    },
    criar("img", {
      src: u,
      alt: "Figura ampliada",
    }),
  );
  document.body.append(z);
}

/** Cria as imagens; nas alternativas, tocar marca a resposta e 'Ampliar' amplia. */
function mostrarFiguras(l, alt) {
  return (l || []).flatMap((u) => {
    const i = criar("img", {
      class: "fig",
      src: u,
      alt: alt ? "Figura da alternativa" : "Figura da questão (toque para ampliar)",
    });
    if (!alt) {
      i.onclick = () => ampliarFigura(u);
      return [i];
    }
    i.style.cursor = "pointer";
    return [
      i,
      criar(
        "span",
        {
          class: "mut",
          role: "button",
          style: "text-decoration:underline",
          onclick: (e) => {
            e.stopPropagation();
            ampliarFigura(u);
          },
        },
        "Ampliar",
      ),
    ];
  });
}

/** Texto e figuras de uma alternativa. */
const conteudoAlternativa = (q, oi) => [q.o[oi][0], ...mostrarFiguras((figurasDe(q).oi || [])[oi], true)];

/** A questão tem figura no enunciado ou nas alternativas? */
const temFigura = (q) => {
  const f = figurasDe(q);
  return !!((f.im && f.im.length) || (f.oi && f.oi.some((x) => x.length)));
};

/** Abas, na ordem. */
const ABAS = [
  ["trilha", "Trilha"],
  ["revisao", "Revisão"],
  ["resolver", "Resolver"],
  ["simulado", "Simulado"],
  ["cartoes", "Cartões"],
  ["erros", "Erros"],
  ["stats", "Desempenho"],
  ["mais", "Mais"],
];

/** Desenha a barra de abas. */
function desenharAbas() {
  const n = achar("#nav");
  n.replaceChildren(
    ...abasVisiveis().map(([k, t]) =>
      criar(
        "button",
        {
          class: k === aba ? "on" : "",
          onclick: () => {
            aba = k;
            sessao = {};
            estadoRevisao.res = null;
            desenharAbas();
            desenhar();
          },
        },
        t,
      ),
    ),
  );
  const on = n.querySelector(".on");
  if (on) n.scrollLeft = on.offsetLeft - n.offsetLeft - (n.clientWidth - on.offsetWidth) / 2;
}

/** Redesenha a aba aberta. Com fica = verdadeiro, mantém a rolagem. */
function desenhar(fica) {
  const y0 = scrollY;
  const a = achar("#app");
  a.replaceChildren();
  ({
    trilha: telaTrilha,
    revisao: telaRevisao,
    resolver: telaResolver,
    simulado: telaSimulado,
    cartoes: telaCartoes,
    erros: telaErros,
    stats: telaDesempenho,
    mais: telaMais,
  })[aba](a);
  window.scrollTo(0, fica ? y0 : 0);
}
