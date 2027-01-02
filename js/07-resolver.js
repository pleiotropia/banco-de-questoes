/*
 * Tela da questão e sessão que sobrevive ao fechamento do app.
 */
"use strict";

/** Aba Resolver: atalhos e filtros; com sessão aberta, mostra a questão. */
function telaResolver(a) {
  if (sessao.queue) {
    return telaQuestao(a);
  }
  cartaoRetomar(a, "res");
  const due = filaDoDia();
  const rapido = (n) => {
    const base = questoesFiltradas();
    const nv = embaralhar(base.filter((q) => situacaoConfere(q, "nova")).map((q) => q.id)),
      rest = embaralhar(base.map((q) => q.id));
    const dd = embaralhar(
      due.filter((i) => {
        const q = porId.get(i);
        return base.includes(q);
      }),
    );
    let ids = dd.slice(0, n);
    for (const i of nv.concat(rest)) {
      if (ids.length >= n) break;
      if (!ids.includes(i)) ids.push(i);
    }
    if (!ids.length) {
      avisar("Nenhuma questão nesse filtro.");
      return;
    }
    sessao = {
      queue: ids,
      i: 0,
      ans: {},
      mode: "res",
    };
    desenhar();
  };
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Atalhos"),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:4px 0 8px",
        },
        due.length
          ? `Você tem ${due.length} ${due.length === 1 ? "revisão" : "revisões"} para hoje.`
          : "Nenhuma revisão pendente hoje.",
      ),
      criar(
        "div",
        {
          style: "display:flex;gap:8px;flex-wrap:wrap",
        },
        criar(
          "button",
          {
            class: "b",
            disabled: !due.length,
            onclick: () => abrirRevisao(due, "Revisão", 1),
          },
          `Revisões de hoje (${due.length})`,
        ),
        criar(
          "button",
          {
            class: "b s",
            onclick: () => rapido(5),
          },
          "5 minutos (5 questões)",
        ),
        criar(
          "button",
          {
            class: "b s",
            onclick: () => rapido(10),
          },
          "10 questões",
        ),
      ),
      criar(
        "div",
        {
          class: "mut",
          style: "margin-top:8px",
        },
        "Para seguir a ordem dos PDFs ou do edital, use a aba Trilha. Os modos rápidos sorteiam questões, usam os filtros abaixo (disciplina, assunto etc.) e começam pelas revisões vencidas, depois questões que você ainda não fez.",
      ),
    ),
  );
  const card = criar("div", {
    class: "card",
  });
  a.append(card);
  const cnt = criar("div", {
    class: "sp",
    style: "margin-top:12px",
  });
  const draw = () => {
    card.replaceChildren(
      criar(
        "div",
        {
          class: "mut",
          style: "margin-bottom:8px",
        },
        "Escolha os filtros e comece a resolver. As respostas ficam salvas e alimentam o caderno de erros e as revisões.",
      ),
    );
    desenharFiltros(card, () => {
      draw();
    });
    const l = questoesFiltradas();
    cnt.replaceChildren(
      criar("span", {}, criar("b", {}, l.length), " questões nesse filtro"),
      criar(
        "span",
        {
          style: "display:flex;gap:8px;flex-wrap:wrap",
        },
        criar(
          "label",
          {
            style: "font-size:14px;display:flex;gap:6px;align-items:center",
          },
          criar("input", {
            type: "checkbox",
            id: "emb",
          }),
          "Embaralhar",
        ),
        criar(
          "button",
          {
            class: "b",
            disabled: !l.length,
            onclick: () => {
              let ids = l.map((q) => q.id);
              if (achar("#emb").checked) ids = embaralhar(ids);
              sessao = {
                queue: ids,
                i: 0,
                ans: {},
                mode: "res",
              };
              desenhar();
            },
          },
          "Começar",
        ),
      ),
    );
    card.append(cnt);
  };
  draw();
}

/** Ordem das alternativas já calculada. */
const cacheOrdem = new Map();

/** Ordem das alternativas. As das apostilas são embaralhadas a partir do id, então a ordem é sempre a mesma. */
function ordemAlternativas(q) {
  let o = cacheOrdem.get(q.id);
  if (o) return o;
  o = q.o.map((_, i) => i);
  if (q.sh) {
    let x = 2166136261;
    for (const c of q.id) {
      x ^= c.charCodeAt(0);
      x = Math.imul(x, 16777619);
    }
    const rnd = () => {
      x = (x + 0x6d2b79f5) | 0;
      let t = Math.imul(x ^ (x >>> 15), 1 | x);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = o.length - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      [o[i], o[j]] = [o[j], o[i]];
    }
  }
  cacheOrdem.set(q.id, o);
  return o;
}

/** Letra mostrada: C/E em certo ou errado, A a E nas demais. */
const letraAlternativa = (q, k) =>
  q.o.length === 2 && /^(cert|corret|verdad)/i.test(q.o[0][0]) ? "CE"[k] : "ABCDE"[k];

// visão da questão com as alternativas na mesma ordem mostrada na tela
/** Alternativas na ordem da tela, com a posição da correta e da que o usuário marcou. */
function visaoQuestao(q, r) {
  const od = ordemAlternativas(q),
    o = od.map((i) => q.o[i]);
  return {
    o,
    ci: o.findIndex((x) => x[1]),
    mine:
      r && r[R.alternativaErrada] != null && r[R.alternativaErrada] >= 0 && r[R.resultado] === 0
        ? od.indexOf(r[R.alternativaErrada])
        : null,
  };
}

// sessão em andamento: sobrevive a trocar de aba e a fechar o app
/** Início da chave da sessão guardada. */
const CHAVE_SESSAO = "rfb-banco-sessao-";

/** Guarda a sessão, para sobreviver ao fechamento do app. */
function guardarSessao() {
  if (!sessao.queue) return;
  const k = CHAVE_SESSAO + (sessao.mode === "sim" ? "sim" : "res");
  try {
    if (sessao.fim) localStorage.removeItem(k);
    else
      localStorage.setItem(
        k,
        JSON.stringify({
          cc: concursoId,
          S: sessao,
        }),
      );
  } catch (e) {
    console.error("Falha ao guardar a sessão aberta", e);
  }
}

/** Apaga a sessão guardada. */
function apagarSessao(m) {
  try {
    localStorage.removeItem(CHAVE_SESSAO + m);
  } catch (e) {}
}

/** Lê a sessão guardada, se ainda valer. */
function sessaoGuardada(m) {
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE_SESSAO + m) || "null");
    if (!x || x.cc !== concursoId || !x.S.queue || !x.S.queue.every((i) => porId.has(i))) return null;
    if (m === "res" && (x.S.queue.length < 2 || x.S.queue.every((i) => x.S.ans[i] && x.S.ans[i].rev)))
      return null;
    return x.S;
  } catch (e) {
    return null;
  }
}

/** Cartão 'Continuar de onde parei'. */
function cartaoRetomar(a, m) {
  const g = sessaoGuardada(m);
  if (!g) return;
  const f = g.queue.filter((i) => g.ans[i] && (m === "sim" ? g.ans[i].pick != null : g.ans[i].rev)).length;
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, m === "sim" ? "Simulado em andamento" : "Continuar de onde parei"),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:4px 0 8px",
        },
        (g.tit ? g.tit + " · " : "") +
          `${f} de ${g.queue.length} respondidas` +
          (m === "sim"
            ? `. O tempo continua contando: ${Math.max(0, Math.ceil((g.t0 + g.tmax - agora()) / 60000))} min restantes.`
            : ""),
      ),
      criar(
        "div",
        {
          style: "display:flex;gap:8px",
        },
        criar(
          "button",
          {
            class: "b sm",
            onclick: () => {
              sessao = g;
              aba = m === "sim" ? "simulado" : "resolver";
              desenharAbas();
              desenhar();
            },
          },
          "Continuar",
        ),
        criar(
          "button",
          {
            class: "b s sm",
            onclick: async () => {
              if (
                m === "sim" &&
                !(await confirmar(
                  "Descartar este simulado? As respostas dadas nele não serão contadas.",
                  "Descartar",
                ))
              )
                return;
              apagarSessao(m);
              desenhar();
            },
          },
          "Descartar",
        ),
      ),
    ),
  );
}

/** "Achei fácil": na primeira vez, a questão sai das revisões; depois, o intervalo cresce mais. */
function marcarFacil(id, ans) {
  const r = registroDe(id);
  ans.facil = 1;
  if (ans.antes) {
    [r[R.estabilidade], r[R.dificuldade], r[R.revista]] = ans.antes;
    atualizarMemoria(id, r, 4);
  } else {
    r[R.vence] = 0;
    r[R.dispensada] = 1;
  }
  r[R.alterado] = agora();
  salvar();
  achar("#hdr").textContent = textoResumo();
}

/** Tela de uma questão, usada em todas as abas e no simulado. */
function telaQuestao(a) {
  guardarSessao();
  const id = sessao.queue[sessao.i],
    q = porId.get(id),
    ord = ordemAlternativas(q);
  const ans = sessao.ans[id];
  const sim = sessao.mode === "sim" && !sessao.fim;
  const top = criar(
    "div",
    {
      class: "sp",
      style: "margin-bottom:10px",
    },
    criar(
      "span",
      {
        class: "mut",
      },
      `Questão ${sessao.i + 1} de ${sessao.queue.length}` + (sim ? "" : ""),
    ),
    criar(
      "span",
      {
        style: "display:flex;gap:8px;align-items:center",
      },
      sim
        ? criar(
            "b",
            {
              id: "tm",
            },
            "",
          )
        : criar("span", { id: "cron", class: "mut cron", title: "Tempo nesta questão" }, textoDoCronometro(id)),
      criar(
        "button",
        {
          class: "b s sm",
          onclick: async () => {
            if (!sim) return sairDaQuestao();
            const f = sessao.queue.filter((i) => !(sessao.ans[i] && sessao.ans[i].pick != null)).length;
            if (
              await confirmar(
                f
                  ? `Encerrar o simulado? ${f === 1 ? "Falta 1 questão" : "Faltam " + f + " questões"} sem resposta.`
                  : "Encerrar o simulado e ver o resultado?",
                "Encerrar",
              )
            )
              if (sessao.mode === "sim" && !sessao.fim) finalizarSimulado();
          },
        },
        sim ? "Finalizar" : "Sair",
      ),
    ),
  );
  if (sessao.tit)
    a.append(
      criar(
        "div",
        {
          class: "mut",
          style: "margin-bottom:4px",
        },
        sessao.tit,
      ),
    );
  a.append(top);
  if (sim) a.append(gradeQuestoes());
  const c = criar("div", {
    class: "card",
  });
  a.append(c);
  c.append(
    criar(
      "div",
      {
        class: "chips",
      },
      criar(
        "span",
        {
          class: "chip",
        },
        q.d,
      ),
      q.as_ && q.as_ !== "Geral" && q.d !== q.do && false ? null : null,
      criar(
        "span",
        {
          class: "chip",
        },
        q.as_,
      ),
      criar(
        "span",
        {
          class: "chip g",
        },
        q.s === "FGV" ? `${q.r} · Q${q.n}` : q.r,
      ),
      // no simulado não aparece: na prova ninguém avisa o que é importante
      sim ? null : etiquetaNivel(q.d, q.as_),
    ),
  );
  if (sessao.par && sessao.par[id])
    c.append(
      criar(
        "div",
        { class: "mut" },
        "Parecida com uma questão que você já fez. O resultado vale para as duas.",
      ),
    );
  c.append(
    criar(
      "div",
      {
        class: "stem",
      },
      q.t,
    ),
    ...mostrarFiguras(figurasDe(q).im),
  );
  if (q.inc)
    c.append(
      criar(
        "div",
        {
          class: "fb wa",
        },
        "Alternativa não extraída do PDF. Consulte a prova original.",
      ),
    );
  let pick = ans ? ans.pick : null;
  const done = !!ans && !!(ans.rev || sessao.fim);
  const btns = ord.map((oi, k) => {
    const o = q.o[oi];
    const b = criar(
      "button",
      {
        class: "opt",
        type: "button",
        disabled: done && false,
      },
      criar(
        "span",
        {
          class: "l",
        },
        letraAlternativa(q, k),
      ),
      criar("span", {}, conteudoAlternativa(q, oi)),
    );
    b.onclick = () => {
      if (done) return;
      pick = oi;
      sessao.ans[id] = Object.assign(sessao.ans[id] || {}, {
        pick: oi,
      });
      guardarSessao();
      btns.forEach((x, j) => x.classList.toggle("sel", ord[j] === oi));
      if (sim)
        setTimeout(() => {
          const g = achar(".sq");
          if (g) {
            g.replaceWith(gradeQuestoes());
          }
        }, 0);
      if (b2) b2.disabled = false;
    };
    if (done) {
      if (o[1]) b.classList.add("ok");
      else if (ans.pick === oi) b.classList.add("no");
    } else if (pick === oi) b.classList.add("sel");
    return b;
  });
  btns.forEach((b) => c.append(b));
  let b2 = null;
  if (!done) {
    const dv = criar(
      "label",
      {
        style: "font-size:14px;display:flex;gap:6px;align-items:center;margin:4px 0",
      },
      criar("input", {
        type: "checkbox",
        id: "duv",
        checked: !!(ans && ans.dv),
      }),
      "Estou em dúvida (chute)",
    );
    if (!q.an) c.append(dv);
    if (sessao.mode === "res") {
      b2 = criar(
        "button",
        {
          class: "b",
          disabled: pick == null && !q.an,
          onclick: () => {
            if (q.an) {
              sessao.ans[id] = {
                pick: -1,
                rev: 1,
              };
              desenhar();
              return;
            }
            const ok = !!q.o[pick][1],
              dvv = achar("#duv").checked;
            sessao.ans[id] = {
              pick,
              dv: dvv,
              rev: 1,
            };
            const r0 = registroDe(id);
            // memória de antes da resposta, para o botão "Achei fácil"; nula na primeira vez
            sessao.ans[id].antes =
              r0 && r0[R.estabilidade] ? [r0[R.estabilidade], r0[R.dificuldade], r0[R.revista]] : null;
            registrarResposta(id, ok, dvv, pick);
            desenhar(1);
          },
        },
        q.an ? "Ver observação" : "Responder",
      );
      c.append(b2);
    } else if (sim) {
      c.append(
        criar(
          "label",
          {
            style: "font-size:14px;display:flex;gap:6px;align-items:center",
          },
          criar("input", {
            type: "checkbox",
            onchange: (e) => {
              sessao.ans[id] = Object.assign(sessao.ans[id] || {}, {
                dv: e.target.checked,
              });
            },
          }),
          "",
        ),
      );
      c.lastChild.remove();
      c.querySelector("#duv")?.addEventListener("change", (e) => {
        sessao.ans[id] = Object.assign(sessao.ans[id] || {}, {
          dv: e.target.checked,
        });
      });
    }
  } else {
    const ok = q.an ? null : !!q.o[ans.pick]?.[1];
    if (q.an)
      c.append(
        criar(
          "div",
          {
            class: "fb wa",
          },
          "Questão anulada pela banca: não entra na sua estatística.",
        ),
      );
    else {
      const ci = q.o.findIndex((o) => o[1]);
      const L = letraAlternativa(q, ord.indexOf(ci));
      c.append(
        criar(
          "div",
          {
            class: "fb " + (ok ? "ok" : "no"),
          },
          ok
            ? ans.dv
              ? "Acertou, mas marcou dúvida: volta nas revisões."
              : "Correto."
            : `Incorreto. Gabarito: ${L}.`,
        ),
      );
    }
    if (q.c || figurasDe(q).ic)
      c.append(
        criar(
          "div",
          {
            class: "fb nt",
          },
          q.c || "",
          mostrarFiguras(figurasDe(q).ic),
        ),
      );
    if (q.pf)
      c.append(
        criar(
          "div",
          { class: "mut" },
          "Questão que o professor escreveu na aula. Nestas, o gabarito às vezes tem erro de digitação: em caso de dúvida, confira pelo comentário.",
        ),
      );
    if (q.s === "FGV")
      c.append(
        criar(
          "div",
          {
            class: "mut",
          },
          q.g + ". ",
          q.u
            ? criar(
                "a",
                {
                  href: q.u,
                  target: "_blank",
                  rel: "noopener noreferrer",
                },
                "Abrir a prova original (PDF)",
              )
            : null,
          q.d !== q.do && q.e ? ` · Disciplina na prova: ${q.do}` : "",
        ),
      );
    const rc = registroDe(id);
    const ultima = rc && !q.an && agora() - rc[R.quando] < 6e5 && ans.antes !== undefined;
    if (ultima)
      c.append(
        criar(
          "div",
          { class: "sp", id: "proxrev", style: "margin-top:8px" },
          criar("span", {}, textoProximaRevisao(id)),
          ok && !ans.dv && !ans.facil
            ? criar(
                "button",
                {
                  class: "b s sm",
                  onclick: () => {
                    marcarFacil(id, ans);
                    desenhar(1);
                  },
                },
                ans.antes ? "Achei fácil" : "Achei fácil: não rever",
              )
            : null,
        ),
      );
    const original = sessao.par && sessao.par[id];
    if (original)
      c.append(
        criar(
          "details",
          { style: "margin-top:8px" },
          criar("summary", { style: "cursor:pointer" }, "Ver a questão original que esta substituiu"),
          criar("div", { class: "stem", style: "margin-top:8px" }, porId.get(original).t),
          criar("div", { class: "mut" }, "Resposta: " + (porId.get(original).o.find((o) => o[1]) || [""])[0]),
        ),
      );
    c.append(
      criar(
        "div",
        {
          class: "sp",
          style: "margin-top:8px",
        },
        criar(
          "label",
          {
            style: "font-size:14px;display:flex;gap:6px;align-items:center",
          },
          criar("input", {
            type: "checkbox",
            checked: !!(rc && rc[R.marcada]),
            onchange: (e) => {
              const r = registroDe(id) || [agora(), 0, 0, 0, 0, 0, 0];
              r[R.marcada] = e.target.checked ? 1 : 0;
              r[R.alterado] = agora();
              progresso.q[id] = r;
              salvar();
            },
          }),
          "Marcar para rever",
        ),
        rc && rc[R.tentativas]
          ? criar(
              "span",
              {
                class: "mut",
              },
              `Você já respondeu ${rc[R.tentativas]}× e acertou ${rc[R.acertos]}×`,
            )
          : null,
      ),
    );
  }
  if (done && !sim && !q.an && (nomeDaIA() || ponteAndroid())) a.append(caixaIA(q));
  const nav2 = criar(
    "div",
    {
      class: "sp",
      style: "margin-top:12px",
    },
    criar(
      "button",
      {
        class: "b s",
        disabled: sessao.i === 0,
        onclick: () => {
          sessao.i--;
          desenhar();
        },
      },
      "Anterior",
    ),
    criar(
      "button",
      {
        class: "b",
        disabled: sessao.i >= sessao.queue.length - 1 && !sim && false,
        onclick: () => {
          if (sessao.i < sessao.queue.length - 1) {
            sessao.i++;
            desenhar();
          } else if (sim) {
            top.querySelector("button").click();
          } else {
            sairDaQuestao();
          }
        },
      },
      sessao.i < sessao.queue.length - 1 ? "Próxima" : sim ? "Finalizar" : "Concluir",
    ),
  );
  a.append(nav2);
  if (sim) iniciarRelogio();
}
