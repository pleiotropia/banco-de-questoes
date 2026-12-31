/*
 * Revisões do dia, agenda, pontos fracos, resumos e configuração da IA.
 */
"use strict";

/** Estado da aba Revisão. */
const estadoRevisao = {
  mat: "",
};

/** Abre uma lista de questões para revisar. Com alternar, parte delas vira questão parecida. */
function abrirRevisao(ids, tit, alternar) {
  if (!ids.length) return;
  const { fila, par } = alternar ? alternarComParecidas(embaralhar(ids)) : { fila: ids, par: {} };
  sessao = {
    queue: fila,
    par,
    i: 0,
    ans: {},
    mode: "res",
    volta: "revisao",
    tit,
  };
  aba = "resolver";
  desenharAbas();
  desenhar();
}

/** Chave do resumo de um assunto. */
const chaveResumo = (d, as_) => concursoId + "|" + d + "|" + as_;

/** Cartão "Plano de revisão": data da prova, limite diário, questões parecidas e peso das matérias. */
function cartaoPlano(p) {
  const materias = [...new Set(banco.filter((q) => q.e).map((q) => q.d))].sort(
    (x, y) => (Number(p.pesos[y]) || 0) - (Number(p.pesos[x]) || 0) || x.localeCompare(y, "pt"),
  );
  const campo = (id, rotulo, atributos, gravar) =>
    criar(
      "div",
      {},
      criar("label", { class: "f", for: id }, rotulo),
      criar("input", Object.assign({ id, onchange: (e) => gravar(e.target) }, atributos)),
    );
  const data = p.prova ? p.prova.split("-").reverse().join("/") : "";
  return criar(
    "details",
    {
      class: "card",
      id: "plano",
      open: estadoRevisao.plano,
      ontoggle: (e) => (estadoRevisao.plano = e.target.open),
    },
    criar(
      "summary",
      { style: "cursor:pointer" },
      criar("b", {}, "Plano de revisão"),
      criar(
        "div",
        { class: "mut" },
        `Até ${p.limite} por dia` + (data ? ` · prova em ${data}` : " · sem data de prova"),
      ),
    ),
    criar(
      "div",
      { class: "row", style: "margin-top:10px" },
      campo("plim", "Revisões por dia", { type: "number", min: 5, max: 300, value: p.limite }, (e) => {
        mudarPlano({ limite: entre(Math.round(+e.value) || 30, 5, 300) });
        achar("#hdr").textContent = textoResumo();
        desenhar(1);
      }),
      campo("pprova", "Data da prova", { type: "date", value: p.prova }, (e) => {
        mudarPlano({ prova: e.value });
        remarcarTudo();
        desenhar(1);
        avisar(
          e.value
            ? "Data salva. As próximas revisões foram remarcadas."
            : "Sem data de prova. As próximas revisões foram remarcadas.",
        );
      }),
    ),
    criar(
      "label",
      { style: "font-size:14px;display:flex;gap:8px;align-items:flex-start;margin:10px 0" },
      criar("input", {
        type: "checkbox",
        id: "ppar",
        checked: p.parecidas,
        onchange: (e) => mudarPlano({ parecidas: e.target.checked }),
      }),
      criar(
        "span",
        {},
        "Trocar parte das revisões por questões parecidas do mesmo assunto, para não decorar a letra.",
      ),
    ),
    materias.length > 1
      ? criar(
          "details",
          {},
          criar("summary", { style: "cursor:pointer" }, "Peso das matérias"),
          criar(
            "div",
            { class: "mut", style: "margin:4px 0 8px" },
            "Pontos de cada matéria na prova: número de questões vezes o peso. Serve para escolher o que entra primeiro quando há mais revisões do que cabe no dia." +
              (concursoId === "rfb"
                ? " Os valores vêm do Edital nº 1/2026."
                : concursoId === "tcu"
                  ? " O edital de 2021 só dá o total por bloco; aqui ele foi dividido por igual entre as matérias. Ajuste se quiser."
                  : " Sem nenhum valor, todas pesam igual."),
          ),
          materias.map((d, k) =>
            criar(
              "div",
              { class: "sp", style: "padding:4px 0" },
              criar("label", { for: "pp" + k, style: "flex:1;font-size:14px" }, d),
              criar("input", {
                type: "number",
                id: "pp" + k,
                min: 0,
                max: 500,
                style: "width:80px",
                value: p.pesos[d] || 0,
                onchange: (e) => {
                  const n = entre(+e.target.value || 0, 0, 500);
                  e.target.value = n;
                  const meus = ((progresso.cfg || {})[concursoId] || {}).pesos || {};
                  mudarPlano({ pesos: Object.assign({}, meus, { [d]: n }) });
                },
              }),
            ),
          ),
        )
      : null,
  );
}

/** Aba Revisão: vencidas, agenda, pontos fracos e resumos. */
function telaRevisao(a) {
  if (estadoRevisao.res) return telaResumo(a);
  const ids = Object.keys(progresso.q).filter(
      (i) => porId.has(i) && progresso.q[i][R.tentativas] && !porId.get(i).an,
    ),
    t = agora();
  const vencidas = vencidasPorPrioridade(),
    p = plano(),
    feitas = revisoesFeitasHoje(),
    fila = vencidas.slice(0, Math.max(0, p.limite - feitas)),
    esperando = vencidas.length - fila.length,
    prova = diasAteProva();
  const c = criar("div", { class: "card", id: "hoje" }, criar("b", {}, "Para hoje"));
  a.append(c);
  if (prova)
    c.append(
      criar(
        "div",
        { class: "mut" },
        prova === 1 ? "A prova é amanhã." : `Faltam ${prova} dias para a prova.`,
      ),
    );
  if (feitas)
    c.append(
      criar(
        "div",
        { class: "mut", style: "margin:8px 0 4px" },
        `${feitas} de ${p.limite} revisões feitas hoje`,
      ),
      criar(
        "div",
        { class: "bar" },
        criar("i", { style: `width:${Math.min(100, porcento(feitas, p.limite))}%` }),
      ),
    );
  if (!vencidas.length)
    c.append(
      criar(
        "div",
        { class: "mut", style: "margin-top:6px" },
        ids.length
          ? "Nada para revisar agora. Cada questão volta quando você estiver perto de esquecê-la."
          : "Ainda não há o que revisar. Resolva questões na Trilha: cada uma volta aqui quando você estiver perto de esquecê-la.",
      ),
    );
  else {
    if (fila.length) {
      c.append(
        criar("div", { class: "big" }, fila.length),
        criar("div", { class: "mut" }, fila.length === 1 ? "questão para revisar" : "questões para revisar"),
        criar(
          "div",
          { style: "display:flex;gap:8px;flex-wrap:wrap;margin:10px 0" },
          [5, 10]
            .filter((n) => fila.length > n)
            .map((n) =>
              criar(
                "button",
                { class: "b s", onclick: () => abrirRevisao(fila.slice(0, n), "Revisão", 1) },
                `${n} questões`,
              ),
            ),
          criar(
            "button",
            { class: "b", onclick: () => abrirRevisao(fila, "Revisão", 1) },
            `Todas (${fila.length})`,
          ),
        ),
      );
    } else c.append(criar("div", { class: "fb ok" }, "Meta de hoje cumprida."));
    if (esperando)
      c.append(
        criar(
          "div",
          { class: "mut", style: "margin-top:6px" },
          `${esperando === 1 ? "Mais 1 questão espera" : `Mais ${esperando} questões esperam`} vaga nos próximos dias. Entram primeiro as que mais ajudam na prova.` +
            (esperando > 3 * p.limite
              ? " Você está fazendo mais questões novas do que este limite acompanha: aumente o limite no plano ou diminua as novas."
              : ""),
        ),
        fila.length
          ? ""
          : criar(
              "button",
              {
                class: "b s sm",
                style: "margin-top:8px",
                onclick: () => abrirRevisao(vencidas.slice(0, 10), "Revisão extra", 1),
              },
              `Fazer mais ${Math.min(10, esperando)}`,
            ),
      );
    const g = new Map();
    fila.forEach((i) => {
      const d = porId.get(i).d;
      if (!g.has(d)) g.set(d, []);
      g.get(d).push(i);
    });
    if (g.size > 1)
      for (const [d, l] of [...g].sort((x, y) => y[1].length - x[1].length))
        c.append(
          criar(
            "div",
            { class: "sp", style: "border-top:1px solid var(--bd);padding:8px 0" },
            criar("span", { style: "flex:1" }, d),
            criar(
              "button",
              { class: "b s sm", onclick: () => abrirRevisao(l, "Revisão › " + d, 1) },
              `Revisar ${l.length}`,
            ),
          ),
        );
  }
  a.append(cartaoPlano(p));
  // agenda
  const h0 = new Date();
  h0.setHours(0, 0, 0, 0);
  const dias = [...Array(7)].map((_, k) => {
    const d = new Date(h0);
    d.setDate(d.getDate() + k + 1);
    const f = new Date(d);
    f.setDate(f.getDate() + 1);
    return {
      d,
      n: ids.filter((i) => {
        const v = progresso.q[i][R.vence];
        return v > t && v >= +d && v < +f;
      }).length,
    };
  });
  const hoje = ids.filter((i) => {
    const v = progresso.q[i][R.vence];
    return v > t && v < +dias[0].d;
  }).length;
  if (hoje || dias.some((x) => x.n)) {
    const mx = Math.max(1, ...dias.map((x) => x.n));
    a.append(
      criar(
        "div",
        {
          class: "card",
        },
        criar("b", {}, "Revisões marcadas para os próximos 7 dias"),
        hoje
          ? criar(
              "div",
              {
                class: "mut",
                style: "margin-top:4px",
              },
              `Mais ${hoje} ainda hoje.`,
            )
          : null,
        criar(
          "table",
          {
            style: "margin-top:6px",
          },
          criar(
            "tbody",
            {},
            dias.map((x, k) =>
              criar(
                "tr",
                {},
                criar(
                  "td",
                  {
                    style: "white-space:nowrap",
                  },
                  k === 0
                    ? "Amanhã"
                    : x.d.toLocaleDateString("pt-BR", {
                        weekday: "short",
                        day: "2-digit",
                        month: "2-digit",
                      }),
                ),
                criar(
                  "td",
                  {
                    style: "width:60%",
                  },
                  criar(
                    "div",
                    {
                      class: "bar",
                    },
                    criar("i", {
                      style: `width:${(100 * x.n) / mx}%`,
                    }),
                  ),
                ),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  x.n,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
  // pontos fracos: pela última resposta de cada questão
  const m = new Map();
  ids.forEach((i) => {
    const q = porId.get(i),
      k = q.d + "|" + q.as_,
      o = m.get(k) || {
        d: q.d,
        as_: q.as_,
        n: 0,
        e: 0,
        ids: [],
      };
    o.n++;
    if (progresso.q[i][R.resultado] !== 1) {
      o.e++;
      o.ids.push(i);
    }
    m.set(k, o);
  });
  const fr = [...m.values()]
      .filter((o) => o.n >= 3 && o.e)
      .sort((x, y) => y.e / y.n - x.e / x.n || y.e - x.e)
      .slice(0, 8),
    nome = nomeDaIA();
  const cf = criar(
    "div",
    {
      class: "card",
    },
    criar("b", {}, "Pontos fracos"),
    criar(
      "div",
      {
        class: "mut",
        style: "margin:4px 0",
      },
      "Assuntos com ao menos 3 questões resolvidas e mais erros ou dúvidas na última resposta.",
    ),
  );
  a.append(cf);
  if (!fr.length)
    cf.append(
      criar(
        "div",
        {
          class: "mut",
          style: "margin-top:6px",
        },
        "Resolva mais algumas questões para ver esta lista.",
      ),
    );
  fr.forEach((o) => {
    const rs = resumos[chaveResumo(o.d, o.as_)];
    cf.append(
      criar(
        "div",
        {
          style: "border-top:1px solid var(--bd);padding:10px 0",
        },
        criar(
          "div",
          {
            class: "sp",
          },
          criar(
            "span",
            {
              style: "flex:1 1 60%",
            },
            o.as_,
            criar(
              "div",
              {
                class: "mut",
              },
              o.d,
            ),
          ),
          criar(
            "span",
            {
              class: "mut",
            },
            `${o.e} de ${o.n} a rever`,
          ),
        ),
        criar(
          "div",
          {
            style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:6px",
          },
          criar(
            "button",
            {
              class: "b sm",
              onclick: () => {
                const nv = banco
                  .filter((q) => q.d === o.d && q.as_ === o.as_ && !q.an && !progresso.q[q.id])
                  .map((q) => q.id);
                abrirRevisao(
                  embaralhar(o.ids).slice(0, 6).concat(embaralhar(nv)).slice(0, 10),
                  "Treino › " + o.as_,
                );
              },
            },
            "Treinar",
          ),
          rs || nome
            ? criar(
                "button",
                {
                  class: "b s sm",
                  onclick: () => {
                    estadoRevisao.res = {
                      d: o.d,
                      as_: o.as_,
                    };
                    desenhar();
                  },
                },
                rs ? "Ler resumo" : "Resumo com IA",
              )
            : null,
        ),
      ),
    );
  });
  // resumos salvos e novo resumo
  const sv = Object.keys(resumos)
    .filter((k) => k.startsWith(concursoId + "|"))
    .sort((x, y) => resumos[y].ts - resumos[x].ts);
  if (nome || sv.length) {
    const ds = [...new Set(banco.filter((q) => q.e).map((q) => q.d))];
    if (!ds.includes(estadoRevisao.mat)) estadoRevisao.mat = ds[0];
    const as = [...new Set(banco.filter((q) => q.d === estadoRevisao.mat).map((q) => q.as_))];
    let esc = as[0];
    a.append(
      criar(
        "div",
        {
          class: "card",
        },
        criar("b", {}, "Resumos"),
        criar(
          "div",
          {
            class: "mut",
            style: "margin:4px 0 8px",
          },
          "Ficam salvos neste aparelho para ler sem internet.",
        ),
        sv.map((k) => {
          const [, d, s] = k.split("|");
          return criar(
            "div",
            {
              class: "sp",
              style: "border-top:1px solid var(--bd);padding:8px 0",
            },
            criar(
              "span",
              {
                style: "flex:1",
              },
              s,
              criar(
                "div",
                {
                  class: "mut",
                },
                d,
              ),
            ),
            criar(
              "button",
              {
                class: "b s sm",
                onclick: () => {
                  estadoRevisao.res = {
                    d,
                    as_: s,
                  };
                  desenhar();
                },
              },
              "Ler",
            ),
          );
        }),
        nome
          ? criar(
              "div",
              {
                style: "border-top:1px solid var(--bd);padding-top:10px",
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
                      for: "rmat",
                    },
                    "Matéria",
                  ),
                  criar(
                    "select",
                    {
                      id: "rmat",
                      onchange: (e) => {
                        estadoRevisao.mat = e.target.value;
                        const y = scrollY;
                        desenhar();
                        scrollTo(0, y);
                      },
                    },
                    ds.map((d) =>
                      criar(
                        "option",
                        {
                          value: d,
                          selected: d === estadoRevisao.mat,
                        },
                        d,
                      ),
                    ),
                  ),
                ),
                criar(
                  "div",
                  {},
                  criar(
                    "label",
                    {
                      class: "f",
                      for: "rass",
                    },
                    "Assunto",
                  ),
                  criar(
                    "select",
                    {
                      id: "rass",
                      onchange: (e) => {
                        esc = e.target.value;
                      },
                    },
                    as.map((x) =>
                      criar(
                        "option",
                        {
                          value: x,
                        },
                        x,
                      ),
                    ),
                  ),
                ),
              ),
              criar(
                "button",
                {
                  class: "b",
                  style: "margin-top:10px",
                  onclick: () => {
                    estadoRevisao.res = {
                      d: estadoRevisao.mat,
                      as_: esc,
                    };
                    desenhar();
                  },
                },
                "Fazer resumo",
              ),
            )
          : null,
      ),
    );
  }
  if (!nome && ponteAndroid())
    a.append(
      criar(
        "div",
        {
          class: "card",
        },
        criar("b", {}, "Quer resumos e explicações por IA?"),
        criar(
          "div",
          {
            class: "mut",
            style: "margin:4px 0 8px",
          },
          "Escolha e ative uma IA na aba Mais. O resto do app funciona sem isso.",
        ),
        criar(
          "button",
          {
            class: "b s",
            onclick: () => {
              aba = "mais";
              desenharAbas();
              desenhar();
              const e = achar("#iacfg");
              if (e) e.scrollIntoView();
            },
          },
          "Ativar",
        ),
      ),
    );
}

/** Lê ou gera o resumo de um assunto. */
function telaResumo(a) {
  const { d, as_ } = estadoRevisao.res,
    k = chaveResumo(d, as_),
    corpo = criar("div", {}),
    est = criar("div", {
      class: "mut",
      style: "margin:8px 0",
    }),
    bt = criar(
      "button",
      {
        class: "b s sm",
      },
      "Refazer",
    ),
    ap = criar(
      "button",
      {
        class: "b s sm",
        onclick: () => {
          delete resumos[k];
          armazem.set("resumos", resumos).catch(() => {});
          estadoRevisao.res = null;
          desenhar();
        },
      },
      "Apagar",
    );
  const mostra = () => {
    const r = resumos[k];
    corpo.replaceChildren(r ? formatarMarkdown(r.t) : "");
    est.textContent = r
      ? `Feito por ${r.m} em ${new Date(r.ts).toLocaleDateString("pt-BR")}. Pode conter erros: confira a norma antes de decorar.`
      : "";
    ap.hidden = !r;
    bt.hidden = !nomeDaIA();
    bt.textContent = r ? "Refazer" : "Tentar de novo";
  };
  const gera = async () => {
    bt.disabled = true;
    est.textContent = nomeDaIA() + " está escrevendo o resumo…";
    const l = banco.filter((q) => q.d === d && q.as_ === as_ && !q.an);
    const er = l.filter(
        (q) => progresso.q[q.id] && progresso.q[q.id][R.tentativas] && progresso.q[q.id][R.resultado] !== 1,
      ),
      ot = l.filter((q) => !er.includes(q)),
      pas = Math.max(1, Math.floor(ot.length / 10)),
      sel = er
        .slice(0, 10)
        .concat(ot.filter((_, i) => i % pas === 0))
        .slice(0, 14);
    let tx = "";
    for (const q of sel) {
      const { o, ci } = visaoQuestao(q);
      const b = `\n[${er.includes(q) ? "ALUNO ERROU OU TEVE DÚVIDA" : "referência"}] ${q.t.slice(0, 900)}\nResposta correta: ${ci >= 0 ? o[ci][0] || "(em imagem)" : ""}\n${enviaComentario() && q.c ? "Comentário: " + q.c.slice(0, 900) + "\n" : ""}`;
      if (tx.length + b.length > 24000) break;
      tx += b;
    }
    try {
      const t = await pedirIA(
        [
          {
            role: "user",
            content: `Escreva um resumo de revisão do assunto "${as_}" (${d}), para ler em até 5 minutos.\n\nEstrutura: 1) o essencial, em linguagem simples; 2) regras e exceções que mais caem; 3) uma tabela comparando conceitos que se confundem, se fizer sentido; 4) pegadinhas, dando mais atenção ao que o aluno errou; 5) cinco perguntas rápidas com resposta.\n\n${tx ? "Use as questões abaixo para saber o que é cobrado. Não as copie.\n" + tx : "Não há questões deste assunto no banco: baseie-se no que a banca costuma cobrar."}`,
          },
        ],
        {
          max: 8192,
          onText: (x) => corpo.replaceChildren(formatarMarkdown(x)),
        },
      );
      resumos[k] = {
        t,
        ts: agora(),
        m: nomeDaIA(),
      };
      armazem.set("resumos", resumos).catch(() => {});
      mostra();
    } catch (e) {
      mostra();
      est.textContent = e.dito ? e.message : "Não consegui fazer o resumo.";
    }
    bt.disabled = false;
  };
  bt.onclick = gera;
  a.append(
    criar(
      "div",
      {
        class: "sp",
        style: "margin-bottom:10px",
      },
      criar(
        "button",
        {
          class: "b s sm",
          onclick: () => {
            estadoRevisao.res = null;
            desenhar();
          },
        },
        "Voltar",
      ),
      criar(
        "span",
        {
          style: "display:flex;gap:8px",
        },
        bt,
        ap,
      ),
    ),
    criar(
      "div",
      {
        class: "card",
      },
      criar(
        "div",
        {
          class: "mut",
        },
        d,
      ),
      criar(
        "div",
        {
          style: "font-size:20px;font-weight:700",
        },
        as_,
      ),
      est,
      corpo,
    ),
  );
  mostra();
  if (!resumos[k] && nomeDaIA()) gera();
}

/** Cartão 'Inteligência artificial' da aba Mais. */
function cartaoConfigIA() {
  const b = ponteAndroid(),
    c = criar(
      "div",
      {
        class: "card",
        id: "iacfg",
      },
      criar("b", {}, "Inteligência artificial"),
    ),
    re = () => {
      const n = cartaoConfigIA();
      c.replaceWith(n);
    };
  const tg = criar(
    "label",
    {
      style: "font-size:14px;display:flex;gap:8px;align-items:flex-start;margin-top:10px",
    },
    criar("input", {
      type: "checkbox",
      checked: enviaComentario(),
      onchange: (e) =>
        configIA({
          prof: e.target.checked,
        }),
    }),
    criar(
      "span",
      {},
      "Enviar também o comentário do professor. Melhora a resposta" +
        (b
          ? ", mas é material protegido do Estratégia" +
            (provedorAtual() === "gemini" ? " e, no plano gratuito, o Google pode usar o que recebe." : ".")
          : "."),
    ),
  );
  if (!b) {
    c.append(
      criar(
        "div",
        {
          class: "mut",
          style: "margin-top:4px",
        },
        claudeWeb
          ? "Nesta versão, a IA é o Claude, pela sua conta e sem chave. Na primeira vez, ele pede autorização. Conta no seu limite de uso. Para usar Gemini ou ChatGPT, use o aplicativo Android."
          : "A IA não está disponível neste navegador.",
      ),
    );
    if (claudeWeb)
      c.append(
        criar(
          "div",
          {
            style: "margin-top:10px",
          },
          criar(
            "label",
            {
              class: "f",
              for: "iatier",
            },
            "Modelo",
          ),
          criar(
            "select",
            {
              id: "iatier",
              onchange: (e) =>
                configIA({
                  tier: e.target.value,
                }),
            },
            [
              ["default", "Equilibrado"],
              ["complex", "Mais capaz (mais lento, gasta mais limite)"],
            ].map(([v, t]) =>
              criar(
                "option",
                {
                  value: v,
                  selected: v === (configIA().tier || "default"),
                },
                t,
              ),
            ),
          ),
        ),
        tg,
      );
    return c;
  }
  const p = provedorAtual(),
    V = PROVEDORES[p],
    tem = b.iaTemChave(p),
    st = criar("div", {
      class: "mut",
      id: "iast",
      style: "margin-top:8px",
    });
  c.append(
    criar(
      "div",
      {
        class: "row",
        style: "margin-top:8px",
      },
      criar(
        "div",
        {},
        criar(
          "label",
          {
            class: "f",
            for: "iaprov",
          },
          "IA dentro do app",
        ),
        criar(
          "select",
          {
            id: "iaprov",
            onchange: (e) => {
              configIA({
                prov: e.target.value,
              });
              re();
            },
          },
          Object.keys(PROVEDORES).map((k) =>
            criar(
              "option",
              {
                value: k,
                selected: k === p,
              },
              PROVEDORES[k].n + (b.iaTemChave(k) ? " (ativada)" : ""),
            ),
          ),
        ),
      ),
      tem
        ? criar(
            "div",
            {},
            criar(
              "label",
              {
                class: "f",
                for: "iamod",
              },
              "Modelo",
            ),
            criar(
              "select",
              {
                id: "iamod",
                onchange: (e) => escolherModelo(p, e.target.value),
              },
              [...new Set([modeloEscolhido(p), ...V.mods, ...((configIA().lista || {})[p] || [])])].map((m) =>
                criar(
                  "option",
                  {
                    value: m,
                    selected: m === modeloEscolhido(p),
                  },
                  m,
                ),
              ),
            ),
          )
        : null,
    ),
    criar(
      "div",
      {
        class: "mut",
        style: "margin:8px 0",
      },
      V.obs,
    ),
  );
  const teste = async () => {
    st.textContent = "Testando…";
    try {
      await pedirIA(
        [
          {
            role: "user",
            content: "Responda só: ok",
          },
        ],
        {
          max: 512,
        },
      );
      return "";
    } catch (x) {
      return x.dito ? x.message : "Falhou.";
    }
  };
  if (tem)
    c.append(
      criar(
        "div",
        {
          style: "display:flex;gap:8px;flex-wrap:wrap",
        },
        criar(
          "button",
          {
            class: "b s sm",
            onclick: async (e) => {
              e.target.disabled = true;
              st.textContent = (await teste()) || "Funcionou.";
              e.target.disabled = false;
            },
          },
          "Testar",
        ),
        criar(
          "button",
          {
            class: "b s sm",
            onclick: async (e) => {
              e.target.disabled = true;
              st.textContent = "Buscando modelos…";
              const r = await pedirAoAndroid((id) => b.iaModelos(id, p));
              let l = [];
              try {
                const j = JSON.parse(r.tx);
                l = (
                  p === "gemini"
                    ? (j.models || [])
                        .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
                        .map((m) => m.name.replace("models/", ""))
                    : (j.data || []).map((m) => m.id)
                )
                  .filter((m) => V.ok.test(m))
                  .sort()
                  .reverse()
                  .slice(0, 40);
              } catch (x) {}
              if (l.length) {
                configIA({
                  lista: Object.assign({}, configIA().lista, {
                    [p]: l,
                  }),
                });
                re();
                achar("#iast").textContent = `${l.length} modelos encontrados.`;
              } else {
                st.textContent = r.st === 0 ? "Sem conexão com a internet." : "Não consegui buscar a lista.";
                e.target.disabled = false;
              }
            },
          },
          "Atualizar modelos",
        ),
        criar(
          "button",
          {
            class: "b s sm",
            onclick: async () => {
              if (!(await confirmar(`Remover a chave do ${V.n} deste aparelho?`, "Remover"))) return;
              b.iaChave(p, "");
              re();
            },
          },
          "Remover chave",
        ),
      ),
    );
  else {
    const i = criar("input", {
      type: "password",
      autocomplete: "off",
      placeholder: "Cole aqui a sua chave",
      "aria-label": "Chave da API do " + V.n,
    });
    c.append(
      criar(
        "ol",
        {
          class: "mut",
          style: "padding-left:20px",
        },
        criar(
          "li",
          {},
          criar(
            "a",
            {
              href: V.url,
              target: "_blank",
              rel: "noopener noreferrer",
            },
            "Abra " + (p === "openai" ? "a " : "o ") + V.site,
          ),
          " e entre na sua conta.",
        ),
        criar("li", {}, "Crie uma chave de API e copie."),
        criar("li", {}, "Cole abaixo. Ela fica cifrada neste aparelho e não entra no backup."),
      ),
      i,
      criar(
        "button",
        {
          class: "b",
          style: "margin-top:8px",
          onclick: async () => {
            const v = i.value.trim();
            if (v.length < 20 || /\s/.test(v)) {
              st.textContent = "Essa chave parece incompleta.";
              return;
            }
            if (b.iaChave(p, v) === false) {
              st.textContent = "Este aparelho não conseguiu cifrar a chave, então ela não foi guardada.";
              return;
            }
            i.value = "";
            const er = await teste();
            if (/recusada/.test(er)) b.iaChave(p, "");
            re();
            achar("#iast").textContent = er || "";
            if (!er) avisar(V.n + " ativado.");
          },
        },
        "Salvar e testar",
      ),
    );
  }
  c.append(
    st,
    tg,
    criar(
      "div",
      {
        style: "border-top:1px solid var(--bd);margin-top:12px;padding-top:10px",
      },
      criar(
        "label",
        {
          class: "f",
          for: "iaapp",
        },
        "Botão “Enviar ao app” nas questões",
      ),
      criar(
        "select",
        {
          id: "iaapp",
          onchange: (e) =>
            configIA({
              app: e.target.value,
            }),
        },
        Object.keys(APPS_IA).map((k) =>
          criar(
            "option",
            {
              value: k,
              selected: k === (configIA().app || "gemini"),
            },
            APPS_IA[k],
          ),
        ),
      ),
      criar(
        "div",
        {
          class: "mut",
          style: "margin-top:6px",
        },
        "Manda a pergunta para o aplicativo instalado no celular, sem chave. É ali que vale a sua assinatura do Google, do ChatGPT ou do Claude.",
      ),
    ),
  );
  return c;
}
