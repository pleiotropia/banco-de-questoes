/*
 * Erros, exportação, cópia e gravação de arquivos.
 */
"use strict";

/** Filtros do caderno de erros. */
const filtroErros = {
  disc: "",
  duv: false,
  marc: false,
  n: 40,
};

/** Letras das alternativas. */
const LETRAS = "ABCDE";

/** Questão em Markdown, para exportar. */
function questaoEmTexto(q, r, i, full) {
  const { o, ci, mine } = visaoQuestao(q, r);
  const lines = [
    `## ${i}. ${q.d} › ${q.as_}`,
    `*${q.r}*`,
    "",
    q.t,
    ...(temFigura(q) ? ["", "[Esta questão tem figura: veja no app]"] : []),
    "",
  ];
  o.forEach((x, k) => lines.push(`${letraAlternativa(q, k)}) ${x[0]}  `));
  lines.push("", `**Gabarito:** ${ci >= 0 ? letraAlternativa(q, ci) + ") " + o[ci][0] : "(anulada)"}`);
  if (mine != null) lines.push("", `**Sua resposta:** ${letraAlternativa(q, mine)}) ${o[mine][0]}`);
  if (full && q.c) lines.push("", `**Comentário:** ${q.c}`);
  return lines.join("\n");
}

/** Pergunta pronta para colar em um aplicativo de IA. */
function perguntaParaIA(q, r) {
  const { o, ci, mine } = visaoQuestao(q, r);
  return (
    `Questão de concurso (${concursoAtual().ia || concursoAtual().n}). Explique de forma didática por que o gabarito está correto e onde está o erro de cada alternativa incorreta (ou, se for Certo/Errado, o erro do item), citando a base (lei, artigo, súmula, norma ou conceito técnico) e a pegadinha típica da banca.\n\nDisciplina: ${q.d} › ${q.as_}\n\n${q.t}\n\n${temFigura(q) ? "[A questão tem uma figura; vou anexar a captura de tela.]\n\n" : ""}${o.map((x, k) => letraAlternativa(q, k) + ") " + x[0]).join("\n")}\n\nGabarito: ${ci >= 0 ? letraAlternativa(q, ci) : "anulada"}` +
    (mine != null ? `\nMinha resposta: ${letraAlternativa(q, mine)}` : "")
  );
}

/** Copia; se o aparelho não deixar, mostra o texto na tela. */
async function copiarTexto(t) {
  if (window.AndroidBridge && AndroidBridge.copyText) {
    try {
      if (AndroidBridge.copyText(t) === "ok") return true;
    } catch (e) {}
  }
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch (e) {}
  const ta = document.createElement("textarea");
  ta.value = t;
  ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (e) {}
  ta.remove();
  if (!ok) mostrarTextoParaCopiar(t);
  return ok;
}

/** Mostra um texto para copiar à mão. */
function mostrarTextoParaCopiar(t) {
  const ta = criar("textarea", {
    readonly: true,
    style: "min-height:200px",
  });
  ta.value = t;
  const c = criar(
    "div",
    {
      class: "card",
    },
    criar(
      "div",
      {
        class: "sp",
      },
      criar("b", {}, "Copie o texto abaixo"),
      criar(
        "button",
        {
          class: "b s sm",
          onclick: () => c.remove(),
        },
        "Fechar",
      ),
    ),
    ta,
  );
  achar("#app").prepend(c);
  window.scrollTo(0, 0);
  ta.focus();
  ta.select();
}

/** Salva um arquivo: pelo Android, pelo Claude ou mostrando o texto. */
async function salvarArquivo(nome, mime, texto) {
  if (window.AndroidBridge && AndroidBridge.saveText) {
    AndroidBridge.saveText(nome, mime, texto);
    return;
  }
  let dl = null;
  try {
    if (window.claude && claude.use) dl = await claude.use("downloads");
  } catch (e) {}
  if (dl) {
    try {
      await dl.save({
        filename: nome,
        data: texto,
      });
      avisar("Arquivo salvo: " + nome);
    } catch (e) {
      avisar("O arquivo não foi salvo. O texto está abaixo para copiar.");
      mostrarTextoParaCopiar(texto);
    }
    return;
  }
  mostrarTextoParaCopiar(texto);
}

/** Questões do caderno, da mais recente para a mais antiga. */
function listarErros() {
  const ids = Object.keys(progresso.q).filter((i) => porId.has(i));
  return ids
    .filter((i) => {
      const r = progresso.q[i],
        q = porId.get(i);
      if (q.an) return false;
      const e =
        (r[R.tentativas] && r[R.resultado] === 0) ||
        (filtroErros.duv && r[R.resultado] === 2) ||
        (filtroErros.marc && r[R.marcada]);
      return e && (!filtroErros.disc || q.d === filtroErros.disc);
    })
    .sort((x, y) => progresso.q[y][R.quando] - progresso.q[x][R.quando]);
}

/** Aba Erros. */
function telaErros(a) {
  const l = listarErros();
  const todos = Object.keys(progresso.q)
    .filter(
      (i) =>
        porId.has(i) && progresso.q[i][R.tentativas] && progresso.q[i][R.resultado] === 0 && !porId.get(i).an,
    )
    .map((i) => porId.get(i).d);
  const m = new Map();
  todos.forEach((d) => m.set(d, (m.get(d) || 0) + 1));
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Caderno de erros"),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:4px 0 8px",
        },
        "Reúne as questões que você errou na última vez. Ao acertar sem dúvida, a questão sai daqui sozinha. Dá para refazer, exportar para estudar e levar para uma IA explicar.",
      ),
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
              for: "cedisc",
            },
            "Disciplina",
          ),
          criar(
            "select",
            {
              id: "cedisc",
              onchange: (e) => {
                filtroErros.disc = e.target.value;
                filtroErros.n = 40;
                desenhar();
              },
            },
            [
              criar(
                "option",
                {
                  value: "",
                },
                `Todas (${todos.length})`,
              ),
              ...[...m]
                .sort((x, y) => String(x[0]).localeCompare(String(y[0]), "pt"))
                .map(([d, n]) =>
                  criar(
                    "option",
                    {
                      value: d,
                      selected: d === filtroErros.disc,
                    },
                    `${d} (${n})`,
                  ),
                ),
            ],
          ),
        ),
      ),
      criar(
        "div",
        {
          style: "display:flex;gap:14px;flex-wrap:wrap;margin-top:8px",
        },
        criar(
          "label",
          {
            style: "font-size:14px;display:flex;gap:6px;align-items:center",
          },
          criar("input", {
            type: "checkbox",
            checked: filtroErros.duv,
            onchange: (e) => {
              filtroErros.duv = e.target.checked;
              filtroErros.n = 40;
              desenhar();
            },
          }),
          "Incluir acertos com dúvida",
        ),
        criar(
          "label",
          {
            style: "font-size:14px;display:flex;gap:6px;align-items:center",
          },
          criar("input", {
            type: "checkbox",
            checked: filtroErros.marc,
            onchange: (e) => {
              filtroErros.marc = e.target.checked;
              filtroErros.n = 40;
              desenhar();
            },
          }),
          "Incluir marcadas para rever",
        ),
      ),
      criar(
        "div",
        {
          class: "sp",
          style: "margin-top:10px",
        },
        criar("span", {}, criar("b", {}, l.length), " questões no caderno"),
      ),
    ),
  );
  if (!l.length) {
    a.append(
      criar(
        "div",
        {
          class: "card mut",
        },
        "Nenhum erro por enquanto. Quando você errar uma questão, ela aparece aqui.",
      ),
    );
    return;
  }
  const stamp = hoje();
  const md = () =>
    `# Caderno de erros · ${concursoAtual().n}\n\nGerado em ${stamp} · ${l.length} questões${filtroErros.disc ? " · " + filtroErros.disc : ""}\n\n` +
    l.map((id, i) => questaoEmTexto(porId.get(id), progresso.q[id], i + 1, true)).join("\n\n---\n\n") +
    "\n";
  const ia = () =>
    `Vou te mandar questões de concurso que errei (${concursoAtual().ia || concursoAtual().n}). Para cada uma, explique por que o gabarito está correto, onde está o erro das demais alternativas (ou do item, se for Certo/Errado), a base legal ou técnica e a pegadinha da banca. No fim, resuma os temas em que mais errei.\n\n` +
    l
      .slice(0, 30)
      .map((id, i) => questaoEmTexto(porId.get(id), progresso.q[id], i + 1, false))
      .join("\n\n---\n\n");
  const anki = () =>
    l
      .map((id) => {
        const q = porId.get(id),
          r = progresso.q[id],
          { o, ci } = visaoQuestao(q, r);
        const esc = (t) => String(t).replace(/\t/g, " ").replace(/\n/g, "<br>");
        return (
          esc(`${q.t}<br><br>${o.map((x, k) => letraAlternativa(q, k) + ") " + x[0]).join("<br>")}`) +
          "\t" +
          esc(
            `<b>Gabarito: ${ci >= 0 ? letraAlternativa(q, ci) + ") " + o[ci][0] : "anulada"}</b>` +
              (q.c ? "<br><br>" + q.c : ""),
          ) +
          "\t" +
          esc(q.d + " " + q.as_)
        );
      })
      .join("\n");
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Estudar e exportar"),
      criar(
        "div",
        {
          style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px",
        },
        criar(
          "button",
          {
            class: "b",
            onclick: () => {
              sessao = {
                queue: embaralhar(l.slice()),
                i: 0,
                ans: {},
                mode: "res",
              };
              aba = "resolver";
              desenharAbas();
              desenhar();
            },
          },
          `Refazer estes erros (${l.length})`,
        ),
        criar(
          "button",
          {
            class: "b s",
            onclick: () => salvarArquivo(`caderno-de-erros-${stamp}.md`, "text/markdown", md()),
          },
          "Salvar arquivo (.md)",
        ),
        criar(
          "button",
          {
            class: "b s",
            onclick: () => salvarArquivo(`erros-anki-${stamp}.txt`, "text/plain", anki()),
          },
          "Exportar para Anki",
        ),
        criar(
          "button",
          {
            class: "b s",
            onclick: async () => {
              avisar(
                (await copiarTexto(ia()))
                  ? `Copiado (${Math.min(30, l.length)} questões). Cole no Claude.`
                  : "Não consegui copiar automaticamente. Use o texto acima.",
              );
            },
          },
          "Copiar para pedir explicações à IA",
        ),
      ),
      criar(
        "div",
        {
          class: "mut",
          style: "margin-top:8px",
        },
        "O arquivo .md abre em qualquer editor de texto, no Obsidian ou no Notion. O de Anki é importado como texto separado por tabulação (frente, verso, etiqueta). Para a IA, envio as 30 mais recentes por vez.",
      ),
    ),
  );
  l.slice(0, filtroErros.n).forEach((id) => {
    const q = porId.get(id),
      r = progresso.q[id],
      { o: oo, mine } = visaoQuestao(q, r);
    const c = criar("div", {
      class: "card",
    });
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
          q.r,
        ),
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
    const oq = ordemAlternativas(q);
    oo.forEach((o, k) => {
      const b = criar(
        "div",
        {
          class: "opt " + (o[1] ? "ok" : k === mine ? "no" : ""),
          style: "cursor:default",
        },
        criar(
          "span",
          {
            class: "l",
          },
          letraAlternativa(q, k),
        ),
        criar("span", {}, conteudoAlternativa(q, oq[k])),
      );
      c.append(b);
    });
    if (mine != null)
      c.append(
        criar(
          "div",
          {
            class: "mut",
          },
          `Você marcou ${letraAlternativa(q, mine)}.`,
        ),
      );
    if (q.c || figurasDe(q).ic) {
      const d = criar(
        "details",
        {},
        criar(
          "summary",
          {
            style: "cursor:pointer;margin:6px 0",
          },
          "Ver comentário",
        ),
        criar(
          "div",
          {
            class: "fb nt",
          },
          q.c || "",
          mostrarFiguras(figurasDe(q).ic),
        ),
      );
      c.append(d);
    }
    const busca =
      "https://www.google.com/search?q=" +
      encodeURIComponent(q.t.slice(0, 160) + " " + q.d + " gabarito explicação");
    const ask = "https://claude.ai/new?q=" + encodeURIComponent(perguntaParaIA(q, r).slice(0, 1800));
    c.append(
      criar(
        "div",
        {
          style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px",
        },
        criar(
          "button",
          {
            class: "b s sm",
            onclick: () => {
              sessao = {
                queue: [id],
                i: 0,
                ans: {},
                mode: "res",
              };
              aba = "resolver";
              desenharAbas();
              desenhar();
            },
          },
          "Refazer",
        ),
        nomeDaIA() || ponteAndroid()
          ? criar(
              "button",
              {
                class: "b s sm",
                onclick: (e) => {
                  const x = c.querySelector(".ia");
                  if (x) x.remove();
                  else c.append(caixaIA(q));
                },
              },
              "Tirar dúvida com IA",
            )
          : null,
        criar(
          "button",
          {
            class: "b s sm",
            onclick: async () => {
              avisar(
                (await copiarTexto(perguntaParaIA(q, r)))
                  ? "Pergunta copiada. Cole no Claude."
                  : "Não consegui copiar automaticamente. Use o texto acima.",
              );
            },
          },
          "Copiar pergunta p/ IA",
        ),
        criar(
          "a",
          {
            class: "b s sm",
            href: ask,
            target: "_blank",
            rel: "noopener noreferrer",
            style: "text-decoration:none;display:inline-block",
          },
          "Abrir no Claude",
        ),
        criar(
          "a",
          {
            class: "b s sm",
            href: busca,
            target: "_blank",
            rel: "noopener noreferrer",
            style: "text-decoration:none;display:inline-block",
          },
          "Pesquisar",
        ),
        criar(
          "button",
          {
            class: "b s sm",
            onclick: () => {
              const x = progresso.q[id];
              x[R.resultado] = 1;
              x[R.vence] = 0;
              x[R.dispensada] = 1;
              x[R.alterado] = agora();
              salvar();
              desenhar(1);
            },
          },
          "Já dominei",
        ),
      ),
    );
    a.append(c);
  });
  if (l.length > filtroErros.n)
    a.append(
      criar(
        "button",
        {
          class: "b s",
          onclick: () => {
            filtroErros.n += 40;
            desenhar();
          },
        },
        `Mostrar mais (${l.length - filtroErros.n} restantes)`,
      ),
    );
}
