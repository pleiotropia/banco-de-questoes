/*
 * Estudo na ordem dos PDFs ou do edital.
 */
"use strict";

/** Fecha a sessão e volta para a aba de origem. */
function sairDaQuestao() {
  apagarSessao("res");
  const t = sessao.tr ? "trilha" : sessao.volta;
  sessao = {};
  if (t) {
    aba = t;
    desenharAbas();
  }
  desenhar();
}

/** Uma seção da trilha com as suas questões válidas. */
function secaoTrilha(k) {
  const s = trilha.sec[k];
  if (!s) {
    const x = importadasPorSecao().get(k);
    return x
      ? {
          k,
          n: k.slice(k.indexOf("|") + 1),
          i: x.filter((id) => porId.has(id) && !porId.get(id).an),
        }
      : null;
  }
  const x = importadasPorSecao().get(k);
  return {
    k,
    n: s.n,
    ap: s.ap,
    i: (x ? s.i.concat(x) : s.i).filter((id) => porId.has(id) && !porId.get(id).an),
  };
}

// questões importadas de PDFs no próprio app: entram no capítulo de mesmo nome ou viram capítulo novo
/** Resultado guardado de importadasPorSecao. */
let cacheImportadas = null;

/** Tamanho do banco quando o cache foi feito. */
let cacheImportadasTamanho = -1;

/** Distribui as questões importadas: no capítulo de mesmo nome ou em um capítulo novo. */
function importadasPorSecao() {
  if (cacheImportadasTamanho === banco.length && cacheImportadas) return cacheImportadas;
  const m = new Map(),
    known = new Map();
  cacheImportadasTamanho = banco.length;
  for (const k in trilha.sec)
    if (!trilha.sec[k].ap)
      known.set(trilha.disc[materiaDaSecao(k)] + "|" + soLetrasENumeros(trilha.sec[k].n), k);
  for (const q of banco) {
    if (!/^(pdf|imp)-/.test(q.id)) continue;
    const k = known.get(q.d + "|" + soLetrasENumeros(q.as_)) || "x:" + q.d + "|" + q.as_;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(q.id);
  }
  return (cacheImportadas = m);
}

/** Texto em minúsculas, só com letras e números, para comparar nomes. */
const soLetrasENumeros = (t) =>
  String(t)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

/** Cache: seção -> matéria. */
let materiaPorSecao = null;

/** Trilha usada no cache. */
let materiaPorSecaoOrigem = null;

/** Matéria a que uma seção pertence. */
function materiaDaSecao(k) {
  if (materiaPorSecaoOrigem !== trilha) {
    materiaPorSecaoOrigem = trilha;
    materiaPorSecao = {};
    for (const m in trilha.pdf)
      for (const [, ks] of trilha.pdf[m]) ks.forEach((x) => (materiaPorSecao[x] = m));
  }
  return materiaPorSecao[k] || "";
}

/** Matérias do concurso aberto. */
function listarMaterias() {
  const l = Object.keys(trilha.pdf),
    x = new Set();
  for (const k of importadasPorSecao().keys()) if (k.startsWith("x:")) x.add(k.slice(2).split("|")[0]);
  for (const d of x) if (!l.includes(d)) l.push(d);
  return l;
}

/** Capítulos de uma matéria, na ordem dos PDFs ou do edital. */
function listarCapitulos(mat, ord) {
  const fonte = (ord === "edital" ? trilha.edital : trilha.pdf)[mat] || [],
    ja = new Set(fonte.flatMap((x) => x[1])),
    base = fonte.map(([t, ks]) => ({
      t,
      ed: ord === "edital",
      s: ks.map(secaoTrilha).filter((s) => s && s.i.length),
    }));
  const nov = [...importadasPorSecao()]
    .filter(([k]) => k.startsWith("x:" + mat + "|") && !ja.has(k))
    .map(([k, ids]) => {
      const q = porId.get(ids[0]);
      return {
        cp: q.cp || 999,
        t: (q.cp ? `PDF ${q.cp} · ` : "") + q.as_,
        s: [
          {
            k,
            n: q.as_,
            i: ids.filter((id) => !porId.get(id).an),
          },
        ],
      };
    })
    .sort((a, b) => a.cp - b.cp);
  return base.concat(nov).filter((c) => c.s.length || c.ed);
}

/** Total, feitas, certas e erradas de uma lista de questões. */
function contarProgresso(ids) {
  let f = 0,
    ok = 0,
    er = 0;
  for (const id of ids) {
    const r = progresso.q[id];
    if (!r || !r[R.tentativas]) continue;
    f++;
    if (r[R.resultado] === 0) er++;
    else ok++;
  }
  return {
    n: ids.length,
    f,
    ok,
    er,
  };
}

/** Abre um capítulo na primeira questão não feita, do início ou só com os erros. */
function abrirCapitulo(s, modo, mat, cap) {
  let q = s.i.slice(),
    i = 0;
  if (modo === "erros")
    q = q.filter(
      (id) => progresso.q[id] && progresso.q[id][R.tentativas] && progresso.q[id][R.resultado] === 0,
    );
  else if (modo !== "inicio") {
    i = q.findIndex((id) => !progresso.q[id] || !progresso.q[id][R.tentativas]);
    if (i < 0) i = 0;
  }
  if (!q.length) return;
  guardarPosicao({
    mat,
    k: s.k,
  });
  sessao = {
    queue: q,
    i,
    ans: {},
    mode: "res",
    tr: 1,
    tit: cap + (s.n && !cap.includes(s.n) ? " › " + s.n : "") + (modo === "erros" ? " · só os erros" : ""),
  };
  aba = "resolver";
  desenharAbas();
  desenhar();
}

/** Próxima seção com questão por fazer. */
function proximaSecao(cs, k) {
  const l = cs.flatMap((c) =>
    c.s.map((s) => ({
      c,
      s,
    })),
  );
  const at = Math.max(
    0,
    l.findIndex((x) => x.s.k === k),
  );
  const livre = (x) => {
    const p = contarProgresso(x.s.i);
    return p.f < p.n;
  };
  return l.slice(at).find(livre) || l.find(livre) || null;
}

/** Nível de alerta do capítulo: o mais alto entre os assuntos dele. */
function alertaDoCapitulo(cp) {
  let melhor = null;
  const vistos = new Set();
  for (const id of cp.s.flatMap((s) => s.i)) {
    const q = porId.get(id),
      k = q.d + "|" + q.as_;
    if (vistos.has(k)) continue;
    vistos.add(k);
    const n = nivelDoAssunto(q.d, q.as_);
    if (n && (!melhor || n.nivel > melhor.n)) melhor = { n: n.nivel, q };
  }
  const e = melhor && etiquetaNivel(melhor.q.d, melhor.q.as_, true);
  return e ? criar("span", { style: "margin-left:8px" }, e) : null;
}

/** Aba Trilha. */
function telaTrilha(a) {
  if (estadoEdital.on) return telaEdital(a);
  if (estadoPareto.on && banco.length) return telaPareto(a);
  const T = posicoesTrilha(progresso)[concursoId] || {},
    ms = listarMaterias();
  if (ms.length) a.append(cartaoMetaDoDia());
  if (!ms.length) {
    a.append(
      criar(
        "div",
        {
          class: "card",
        },
        criar("b", {}, "Este concurso ainda não tem questões"),
        criar(
          "div",
          {
            class: "mut",
            style: "margin:6px 0 10px",
          },
          "Importe na aba Mais os PDFs de questões comentadas do Estratégia ou do Gran. O app cria o concurso sozinho a partir do PDF.",
        ),
        criar(
          "button",
          {
            class: "b",
            onclick: () => {
              aba = "mais";
              desenharAbas();
              desenhar();
            },
          },
          "Importar PDFs",
        ),
      ),
    );
    return;
  }
  const mat = ms.includes(T.mat) ? T.mat : ms[0],
    temEd = !!trilha.edital[mat],
    ord = temEd ? T.ord || "pdf" : "pdf";
  const set = (o) => {
    guardarPosicao(
      Object.assign(
        {
          mat,
          ord,
        },
        o,
      ),
    );
    desenhar();
  };
  const cs = listarCapitulos(mat, ord),
    all = [...new Set(cs.flatMap((c) => c.s.flatMap((s) => s.i)))],
    g = contarProgresso(all),
    nx = proximaSecao(cs, T.mat === mat ? T.k : null);
  const c = criar(
    "div",
    {
      class: "card",
    },
    criar(
      "div",
      {
        class: "row",
      },
      criar(
        "div",
        {},
        criar(
          "label",
          {
            class: "f",
            for: "tmat",
          },
          "Matéria",
        ),
        criar(
          "select",
          {
            id: "tmat",
            onchange: (e) =>
              set({
                mat: e.target.value,
                k: null,
              }),
          },
          ms.map((m) =>
            criar(
              "option",
              {
                value: m,
                selected: m === mat,
              },
              m,
            ),
          ),
        ),
      ),
      !temEd
        ? null
        : criar(
            "div",
            {},
            criar(
              "label",
              {
                class: "f",
                for: "tord",
              },
              "Seguir a ordem",
            ),
            criar(
              "select",
              {
                id: "tord",
                onchange: (e) =>
                  set({
                    ord: e.target.value,
                  }),
              },
              [
                ["pdf", "Dos PDFs"],
                ["edital", concursoAtual().ordemEdital || "Do edital"],
              ].map(([v, t]) =>
                criar(
                  "option",
                  {
                    value: v,
                    selected: v === ord,
                  },
                  t,
                ),
              ),
            ),
          ),
    ),
    criar(
      "div",
      {
        style: "margin-top:8px",
      },
      criar(
        "button",
        {
          class: "b s sm",
          id: "tedit",
          onclick: () => {
            estadoEdital.on = true;
            estadoEdital.mat = mat;
            desenhar();
          },
        },
        editais[concursoId] && editais[concursoId][mat]
          ? "Conferir ou trocar o edital"
          : temEd
            ? "Usar outro edital (PDF)"
            : "Enviar edital (PDF)",
      ),
    ),
    criar(
      "div",
      {
        class: "sp",
        style: "margin:12px 0 4px",
      },
      criar("span", {}, criar("b", {}, `${g.f} de ${g.n}`), " questões resolvidas"),
      g.f
        ? criar(
            "span",
            {
              class: "mut",
            },
            `${porcento(g.ok, g.f)}% certas`,
          )
        : null,
    ),
    criar(
      "div",
      {
        class: "bar",
      },
      criar("i", {
        style: `width:${porcento(g.f, g.n)}%`,
      }),
    ),
    nx
      ? criar(
          "button",
          {
            class: "b",
            id: "tcont",
            style: "margin-top:12px;width:100%",
            onclick: () => abrirCapitulo(nx.s, "", mat, nx.c.t),
          },
          (g.f ? "Continuar: " : "Começar: ") + (nx.c.s.length > 1 ? nx.s.n : nx.c.t),
        )
      : criar(
          "div",
          {
            class: "fb ok",
          },
          "Você resolveu todas as questões desta matéria.",
        ),
  );
  a.append(c, cartaoPareto(mat));
  cs.forEach((cp) => {
    if (!cp.s.length) {
      a.append(
        criar(
          "div",
          {
            class: "card",
          },
          criar("b", {}, cp.t),
          criar(
            "div",
            {
              class: "mut",
              style: "margin-top:4px",
            },
            "Nenhuma questão no banco para este tópico.",
          ),
          nomeDaIA()
            ? criar(
                "button",
                {
                  class: "b s sm",
                  style: "margin-top:8px",
                  onclick: () => {
                    estadoRevisao.res = {
                      d: mat,
                      as_: cp.t.replace(/^\d+\.\s*/, ""),
                    };
                    aba = "revisao";
                    desenharAbas();
                    desenhar();
                  },
                },
                "Resumo com IA",
              )
            : null,
        ),
      );
      return;
    }
    const p = contarProgresso([...new Set(cp.s.flatMap((s) => s.i))]),
      multi = cp.s.length > 1,
      atual = nx && nx.c === cp;
    const linha = (s) => {
      const q = contarProgresso(s.i);
      return criar(
        "div",
        {
          style: multi ? "border-top:1px solid var(--bd);padding:10px 0" : "padding-top:8px",
        },
        multi
          ? criar(
              "div",
              {
                class: "sp",
              },
              criar(
                "span",
                {
                  style: "flex:1 1 60%",
                },
                s.n,
              ),
              criar(
                "span",
                {
                  class: "mut",
                },
                `${q.f}/${q.n}` + (q.f ? ` · ${porcento(q.ok, q.f)}%` : ""),
              ),
            )
          : null,
        criar(
          "div",
          {
            style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:6px",
          },
          criar(
            "button",
            {
              class: "b sm" + (q.f === q.n ? " s" : ""),
              onclick: () => abrirCapitulo(s, q.f === q.n ? "inicio" : "", mat, cp.t),
            },
            !q.f
              ? "Começar"
              : q.f < q.n
                ? `Continuar na ${s.i.findIndex((id) => !progresso.q[id] || !progresso.q[id][R.tentativas]) + 1}ª`
                : "Refazer",
          ),
          q.f && q.f < q.n
            ? criar(
                "button",
                {
                  class: "b s sm",
                  onclick: () => abrirCapitulo(s, "inicio", mat, cp.t),
                },
                "Do início",
              )
            : null,
          q.er
            ? criar(
                "button",
                {
                  class: "b s sm",
                  onclick: () => abrirCapitulo(s, "erros", mat, cp.t),
                },
                `Erros (${q.er})`,
              )
            : null,
        ),
      );
    };
    a.append(
      criar(
        "details",
        {
          class: "card",
          open: !!atual,
        },
        criar(
          "summary",
          {
            style: "cursor:pointer",
          },
          criar("b", {}, cp.t),
          criar(
            "span",
            {
              class: "mut",
              style: "margin-left:8px",
            },
            `${p.f}/${p.n}` + (p.f ? ` · ${porcento(p.ok, p.f)}% certas` : ""),
          ),
          alertaDoCapitulo(cp),
        ),
        criar(
          "div",
          {
            class: "bar",
            style: "margin-top:8px",
          },
          criar("i", {
            style: `width:${porcento(p.f, p.n)}%`,
          }),
        ),
        cp.s.map(linha),
      ),
    );
  });
}
