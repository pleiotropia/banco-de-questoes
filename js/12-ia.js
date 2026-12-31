/*
 * Conversa com Gemini, Claude ou ChatGPT.
 */
"use strict";

// No APK: Gemini, com a chave do usuário guardada pelo Android. Na web: Claude, pela conta de quem abre a página.
/** Ponte com o código Java (classe Bridge); nula fora do APK. */
const ponteAndroid = () => (window.AndroidBridge && AndroidBridge.iaPedir ? AndroidBridge : null);

/** IAs disponíveis no APK, com modelos e página da chave. */
const PROVEDORES = {
  gemini: {
    n: "Gemini",
    emp: "o Google",
    url: "https://aistudio.google.com/apikey",
    site: "Google AI Studio",
    obs: "Tem cota gratuita. Não ative o faturamento se quiser ficar só nela. No gratuito, o Google pode usar o que recebe para melhorar os produtos.",
    mods: ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
    ok: /^gemini-\d[\w.]*-(flash|pro|flash-lite)(-preview)?$/,
  },
  claude: {
    n: "Claude",
    emp: "a Anthropic",
    url: "https://console.anthropic.com/settings/keys",
    site: "Console da Anthropic",
    obs: "É pago por uso, separado da assinatura do Claude. Exige créditos na conta.",
    mods: ["claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6"],
    ok: /^claude-/,
  },
  openai: {
    n: "ChatGPT",
    emp: "a OpenAI",
    url: "https://platform.openai.com/api-keys",
    site: "plataforma da OpenAI",
    obs: "É pago por uso, separado da assinatura do ChatGPT. Exige créditos na conta.",
    mods: ["gpt-6-luna", "gpt-5.4-mini"],
    ok: /^gpt-\d(?!.*(audio|image|realtime|transcribe|tts|search|codex|live|cyber|healthcare|instruct))/,
  },
};

/** Aplicativos do botão 'Enviar ao app'. */
const APPS_IA = {
  gemini: "Gemini",
  openai: "ChatGPT",
  claude: "Claude",
  outro: "Outro aplicativo",
};

/** Acesso ao Claude na versão web. */
let claudeWeb = null;

/** Conversas com a IA, por questão. */
let conversas = {};

/** Resumos gerados, por assunto. */
let resumos = {};

/** IA escolhida pelo usuário. */
const provedorAtual = () => (PROVEDORES[configIA().prov] ? configIA().prov : "gemini");

/** Nome da IA pronta para uso, ou vazio. */
const nomeDaIA = () =>
  ponteAndroid()
    ? ponteAndroid().iaTemChave(provedorAtual())
      ? PROVEDORES[provedorAtual()].n
      : ""
    : claudeWeb
      ? "Claude"
      : "";

/** Modelo escolhido para um provedor. */
const modeloEscolhido = (p) => (configIA().mods || {})[p] || PROVEDORES[p].mods[0];

/** Guarda o modelo escolhido. */
const escolherModelo = (p, m) =>
  configIA({
    mods: Object.assign({}, configIA().mods, {
      [p]: m,
    }),
  });

/** Lê conversas e resumos e procura o Claude da versão web. */
async function iniciarIA() {
  try {
    conversas = (await armazem.get("ia")) || {};
    resumos = (await armazem.get("resumos")) || {};
  } catch (e) {}
  if (ponteAndroid()) return;
  try {
    if (window.claude && claude.use) {
      claudeWeb = await claude.use("sample");
      if (claudeWeb && sessao.queue) {
        const a = sessao.ans[sessao.queue[sessao.i]];
        if (a && a.rev) desenhar(1);
      }
    }
  } catch (e) {}
}

/** Onde ficam as preferências de IA (nunca as chaves). */
const CHAVE_CONFIG_IA = "rfb-banco-ia";

/** Lê as preferências de IA; com argumento, também grava. */
function configIA(o) {
  let c = {};
  try {
    c = JSON.parse(localStorage.getItem(CHAVE_CONFIG_IA) || "{}");
  } catch (e) {}
  if (o) {
    c = Object.assign(c, o);
    try {
      localStorage.setItem(CHAVE_CONFIG_IA, JSON.stringify(c));
    } catch (e) {}
  }
  return c;
}

/** O usuário permite enviar o comentário do professor? */
const enviaComentario = () => {
  const c = configIA().prof;
  return c == null ? !ponteAndroid() : c;
};

/** Pedidos ao Java que aguardam resposta. */
const pedidosPendentes = new Map();

/** Contador de pedidos. */
let numeroPedido = 0;

window.__ia = (id, st, b64) => {
  const f = pedidosPendentes.get(id);
  pedidosPendentes.delete(id);
  if (f)
    f({
      st,
      tx: new TextDecoder().decode(Uint8Array.from(atob(b64 || ""), (c) => c.charCodeAt(0))),
    });
};

/** Faz um pedido ao Java e espera a resposta, por até 170 segundos. */
const pedirAoAndroid = (f) =>
  new Promise((ok) => {
    const id = ++numeroPedido;
    pedidosPendentes.set(id, ok);
    setTimeout(() => {
      if (pedidosPendentes.has(id)) {
        pedidosPendentes.delete(id);
        ok({
          st: -1,
          tx: "",
        });
      }
    }, 170000);
    f(id);
  });

/** Erro cuja mensagem pode ser mostrada na tela. */
const erroParaUsuario = (m) => {
  const e = new Error(m);
  e.dito = 1;
  return e;
};

/** Instruções fixas dadas à IA. */
const instrucoesIA = () =>
  `Você é um professor experiente de concursos públicos brasileiros. O aluno estuda para: ${concursoAtual().ia || concursoAtual().n}. Responda em português do Brasil, de forma direta e didática, em Markdown simples (títulos curtos, listas e negrito; sem HTML). O gabarito informado é o oficial: explique-o. Se achar que ele está desatualizado ou é discutível, diga isso claramente, sem trocar a resposta. Cite lei, artigo, súmula ou norma só quando tiver certeza; se não tiver, diga que é preciso conferir. Nunca invente referência.`;

/** Envia a conversa à IA escolhida e devolve o texto. É aqui que se vê exatamente o que sai do aparelho. */
async function pedirIA(turnos, o = {}) {
  // turnos: [{role:"user"|"assistant",content}]
  if (ponteAndroid()) {
    const p = provedorAtual(),
      V = PROVEDORES[p];
    if (!ponteAndroid().iaTemChave(p))
      throw erroParaUsuario(`Falta a chave do ${V.n}. Configure na aba Mais.`);
    const imgs = o.imgs || [],
      mx = o.max || 4096,
      mime = (u) => u.slice(5, u.indexOf(";")),
      dado = (u) => u.slice(u.indexOf(",") + 1);
    const corpo = (m) =>
      JSON.stringify(
        p === "gemini"
          ? {
              system_instruction: {
                parts: [
                  {
                    text: instrucoesIA(),
                  },
                ],
              },
              contents: turnos.map((t, i) => ({
                role: t.role === "user" ? "user" : "model",
                parts: [
                  {
                    text: t.content,
                  },
                ].concat(
                  i
                    ? []
                    : imgs.map((u) => ({
                        inline_data: {
                          mime_type: mime(u),
                          data: dado(u),
                        },
                      })),
                ),
              })),
              generationConfig: Object.assign(
                {
                  maxOutputTokens: mx,
                },
                /^gemini-3/.test(m)
                  ? {
                      thinkingConfig: {
                        thinkingLevel: "low",
                      },
                    }
                  : {},
              ),
            }
          : p === "claude"
            ? {
                model: m,
                max_tokens: mx,
                system: instrucoesIA(),
                messages: turnos.map((t, i) => ({
                  role: t.role,
                  content:
                    i || !imgs.length
                      ? t.content
                      : [
                          ...imgs.map((u) => ({
                            type: "image",
                            source: {
                              type: "base64",
                              media_type: mime(u),
                              data: dado(u),
                            },
                          })),
                          {
                            type: "text",
                            text: t.content,
                          },
                        ],
                })),
              }
            : {
                model: m,
                max_completion_tokens: mx * 2,
                messages: [
                  {
                    role: "system",
                    content: instrucoesIA(),
                  },
                  ...turnos.map((t, i) => ({
                    role: t.role,
                    content:
                      i || !imgs.length
                        ? t.content
                        : [
                            {
                              type: "text",
                              text: t.content,
                            },
                            ...imgs.map((u) => ({
                              type: "image_url",
                              image_url: {
                                url: u,
                              },
                            })),
                          ],
                  })),
                ],
              },
      );
    const le = (j) =>
      p === "gemini"
        ? [
            ((((j.candidates || [])[0] || {}).content || {}).parts || [])
              .filter((x) => !x.thought)
              .map((x) => x.text || "")
              .join(""),
            ((j.candidates || [])[0] || {}).finishReason === "MAX_TOKENS",
          ]
        : p === "claude"
          ? [
              (j.content || [])
                .filter((x) => x.type === "text")
                .map((x) => x.text)
                .join(""),
              j.stop_reason === "max_tokens",
            ]
          : [
              (((j.choices || [])[0] || {}).message || {}).content || "",
              ((j.choices || [])[0] || {}).finish_reason === "length",
            ];
    // no Gemini, se o modelo escolhido estiver sem cota ou fora do ar, tenta os outros gratuitos
    const ms = p === "gemini" ? [...new Set([modeloEscolhido(p), ...V.mods])] : [modeloEscolhido(p)];
    let ult = null;
    for (const m of ms) {
      const r = await pedirAoAndroid((id) => ponteAndroid().iaPedir(id, p, m, corpo(m)));
      let j = {};
      try {
        j = JSON.parse(r.tx);
      } catch (e) {}
      if (r.st === 200) {
        const [t0, corte] = le(j),
          t = t0.trim();
        if (!t) throw erroParaUsuario(`O ${V.n} não respondeu a esta pergunta. Tente reformular.`);
        return t + (corte ? "\n\n*(Resposta cortada pelo limite de tamanho.)*" : "");
      }
      const er = j.error || {},
        msg = String(er.message || "");
      ult = r.st;
      if (r.st === 0)
        throw erroParaUsuario("Sem conexão com a internet. O resto do app continua funcionando.");
      if (r.st === -2)
        throw erroParaUsuario(
          `Não consegui ler a chave guardada do ${V.n}. Na aba Mais, toque em "Remover chave" e cole de novo.`,
        );
      if (r.st === -1) throw erroParaUsuario(`O ${V.n} demorou demais para responder. Tente de novo.`);
      if (r.st === 401 || r.st === 403 || (r.st === 400 && /api key/i.test(msg)))
        throw erroParaUsuario(`A chave foi recusada pel${V.emp}. Confira na aba Mais.`);
      if (er.code === "insufficient_quota" || /credit balance|billing/i.test(msg))
        throw erroParaUsuario(`Sua conta de API do ${V.n} está sem créditos.`);
      if (r.st === 404 && p !== "gemini")
        throw erroParaUsuario(
          `O modelo ${m} não está disponível para a sua chave. Escolha outro na aba Mais.`,
        );
      if (![404, 429, 500, 502, 503, 529].includes(r.st))
        throw erroParaUsuario(`O ${V.n} devolveu um erro (${r.st}). ` + msg.slice(0, 160));
    }
    if (ult === 429)
      throw erroParaUsuario(
        `O limite de uso do ${V.n} acabou por agora. Tente mais tarde ou use o botão que envia para o aplicativo.`,
      );
    throw erroParaUsuario(`O ${V.n} está indisponível no momento. Tente de novo daqui a pouco.`);
  }
  if (claudeWeb) {
    try {
      const op = {
        cache: false,
        modelTier: configIA().tier === "complex" ? "complex" : "default",
        onText: o.onText ? ({ text }) => o.onText(text) : undefined,
      };
      if (!op.onText) delete op.onText;
      if (o.imgs && o.imgs.length) {
        const l = await claudeWeb.limits().catch(() => null);
        if (l && l.images)
          op.images = await Promise.all(
            o.imgs.slice(0, l.images.maxCount).map(async (u) => {
              const b = Uint8Array.from(atob(u.slice(u.indexOf(",") + 1)), (c) => c.charCodeAt(0));
              return new Blob([b], {
                type: u.slice(5, u.indexOf(";")),
              });
            }),
          );
      }
      const r = await claudeWeb(
        [
          {
            role: "user",
            content: instrucoesIA(),
          },
          ...turnos,
        ],
        op,
      );
      return r.text + (r.truncated ? "\n\n*(Resposta cortada pelo limite de tamanho.)*" : "");
    } catch (e) {
      const c = e && e.code;
      if (c === "not_granted" || c === "sampling_disabled")
        throw erroParaUsuario("O uso do Claude não foi autorizado nesta página.");
      if (c === "rate_limited") throw erroParaUsuario("Você atingiu o limite de uso do Claude por agora.");
      throw erroParaUsuario("O Claude não respondeu. Tente de novo.");
    }
  }
  throw erroParaUsuario("A IA não está disponível aqui.");
}

/** Imagens enviadas junto com a questão, no máximo 8. */
const imagensDaQuestao = (q) => {
  const f = figurasDe(q);
  return (f.im || []).concat(...(f.oi || [])).slice(0, 8);
};

/** Texto da questão enviado à IA. */
function questaoParaIA(q) {
  const { o, ci, mine } = visaoQuestao(q, progresso.q[q.id]);
  const f = figurasDe(q);
  return (
    `Matéria: ${q.d} › ${q.as_}\nOrigem: ${q.r}\n\nENUNCIADO\n${q.t}\n\nALTERNATIVAS\n${o.map((x, k) => letraAlternativa(q, k) + ") " + (x[0] || "(em imagem)")).join("\n")}\n\nGABARITO OFICIAL: ${ci >= 0 ? letraAlternativa(q, ci) : "anulada"}` +
    (mine != null ? `\nO aluno marcou: ${letraAlternativa(q, mine)}` : "") +
    (imagensDaQuestao(q).length
      ? `\n\nAs figuras do enunciado${f.oi ? " e das alternativas" : ""} vão anexadas, na ordem em que aparecem.`
      : "") +
    (enviaComentario() && q.c ? `\n\nCOMENTÁRIO DO PROFESSOR\n${q.c.slice(0, 5000)}` : "")
  );
}

// Markdown simples -> elementos (sempre texto, nunca HTML)
/** Negrito, itálico e código dentro de uma linha. */
function formatarLinha(t) {
  const r = [];
  let m,
    rx = /\*\*(.+?)\*\*|`([^`]+)`|\*([^*\n]+)\*/g,
    i = 0;
  while ((m = rx.exec(t))) {
    if (m.index > i) r.push(t.slice(i, m.index));
    r.push(
      m[1] != null ? criar("b", {}, m[1]) : m[2] != null ? criar("code", {}, m[2]) : criar("i", {}, m[3]),
    );
    i = m.index + m[0].length;
  }
  if (i < t.length) r.push(t.slice(i));
  return r;
}

/** Transforma Markdown em elementos da tela, sem usar HTML. */
function formatarMarkdown(t) {
  const out = [];
  let ul = null,
    code = null,
    tab = null;
  const fim = () => {
    ul = null;
    tab = null;
  };
  for (const l of String(t).split("\n")) {
    if (/^\s*```/.test(l)) {
      if (code) code = null;
      else {
        fim();
        code = criar("pre", {});
        out.push(code);
      }
      continue;
    }
    if (code) {
      code.append(l + "\n");
      continue;
    }
    let m;
    if (!l.trim()) {
      tab = null;
      continue;
    }
    if ((m = l.match(/^\s*#{1,6}\s+(.*)$/))) {
      fim();
      out.push(
        criar(
          "div",
          {
            class: "mdh",
          },
          formatarLinha(m[1]),
        ),
      );
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      if (/^[\s|:\-]+$/.test(l)) continue;
      const cs = l.trim().slice(1, -1).split("|");
      if (!tab) {
        tab = criar("table", {});
        out.push(
          criar(
            "div",
            {
              style: "overflow-x:auto",
            },
            tab,
          ),
        );
        tab.append(
          criar(
            "tr",
            {},
            cs.map((c) => criar("th", {}, formatarLinha(c.trim()))),
          ),
        );
      } else
        tab.append(
          criar(
            "tr",
            {},
            cs.map((c) => criar("td", {}, formatarLinha(c.trim()))),
          ),
        );
      ul = null;
      continue;
    }
    if ((m = l.match(/^(\s*)(?:[-*•]|(\d+)[.)])\s+(.*)$/))) {
      tab = null;
      const tp = m[2] ? "ol" : "ul";
      if (!ul || ul.tagName.toLowerCase() !== tp) {
        ul = criar(
          tp,
          m[2] && m[2] !== "1"
            ? {
                start: m[2],
              }
            : {},
        );
        out.push(ul);
      }
      ul.append(
        criar(
          "li",
          {
            style: m[1].length > 1 ? "margin-left:18px" : null,
          },
          formatarLinha(m[3]),
        ),
      );
      continue;
    }
    if (/^\s*([-*_])\1{2,}\s*$/.test(l)) {
      fim();
      continue;
    }
    fim();
    out.push(criar("p", {}, formatarLinha(l)));
  }
  return criar(
    "div",
    {
      class: "md",
    },
    out,
  );
}

/** Acha o JSON dentro da resposta da IA. */
function extrairJson(t) {
  const a = t.indexOf("{"),
    b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw 0;
  return JSON.parse(t.slice(a, b + 1));
}

/** Quadro 'Tirar dúvida com IA' embaixo da questão. */
function caixaIA(q) {
  const nome = nomeDaIA(),
    cx = criar("div", {
      class: "card ia",
    }),
    log = criar("div", {}),
    est = criar("div", {
      class: "mut",
    });
  let ocup = false;
  const conv = () => conversas[q.id] || [];
  const pinta = () => {
    log.replaceChildren(
      ...conv()
        .map((t) =>
          t.role === "user"
            ? t.v
              ? criar(
                  "div",
                  {
                    class: "iap",
                  },
                  t.v,
                )
              : null
            : formatarMarkdown(t.content),
        )
        .filter(Boolean),
    );
  };
  const trava = (v) => {
    ocup = v;
    cx.querySelectorAll("button,input").forEach((b) => (b.disabled = v));
  };
  const pergunta = async (conteudo, visivel) => {
    if (ocup) return;
    trava(true);
    est.textContent = nome + " está pensando…";
    const par = criar("div", {});
    log.append(
      visivel
        ? criar(
            "div",
            {
              class: "iap",
            },
            visivel,
          )
        : "",
      par,
    );
    const base = conv(),
      turnos = base.length
        ? base.map(({ role, content }) => ({
            role,
            content,
          }))
        : [];
    const novo = {
      role: "user",
      content: base.length ? conteudo : questaoParaIA(q) + "\n\n---\n" + conteudo,
      v: visivel,
    };
    try {
      const t = await pedirIA(
        [
          ...turnos,
          {
            role: novo.role,
            content: novo.content,
          },
        ],
        {
          imgs: imagensDaQuestao(q),
          onText: (x) => par.replaceChildren(formatarMarkdown(x)),
        },
      );
      conversas[q.id] = [
        ...base,
        novo,
        {
          role: "assistant",
          content: t,
        },
      ];
      const ks = Object.keys(conversas);
      if (ks.length > 400) delete conversas[ks[0]];
      armazem.set("ia", conversas).catch(() => {});
      pinta();
      est.textContent = "Resposta de IA: pode conter erros. Confira a norma antes de decorar.";
    } catch (e) {
      pinta();
      est.textContent = e.dito ? e.message : "Não consegui falar com a IA.";
    }
    trava(false);
  };
  const parecida = async () => {
    if (ocup) return;
    trava(true);
    est.textContent = nome + " está criando uma questão…";
    const ce = q.o.length === 2;
    try {
      const t = await pedirIA(
        [
          {
            role: "user",
            content:
              questaoParaIA(q) +
              `\n\n---\nCrie UMA questão inédita que teste o mesmo conhecimento por outro ângulo, no estilo da banca${q.b && q.b !== "Outras" ? " " + q.b : ""}, ${ce ? 'do tipo Certo/Errado, com "o":["Certo","Errado"]' : "com " + q.o.length + " alternativas, sem letras no texto delas"}. Não copie o enunciado. Confira se há só uma resposta correta. Responda SOMENTE com JSON válido: {"t":"enunciado","o":["alternativa",...],"ci":índice da correta começando em 0,"c":"explicação da correta e do erro das demais"}`,
          },
        ],
        {
          imgs: imagensDaQuestao(q),
        },
      );
      const j = extrairJson(t);
      if (
        typeof j.t !== "string" ||
        !Array.isArray(j.o) ||
        j.o.length < 2 ||
        j.o.length > 5 ||
        !(Number.isInteger(j.ci) && j.ci >= 0 && j.ci < j.o.length)
      )
        throw 0;
      const c = criar(
        "div",
        {
          class: "iaq",
        },
        criar("b", {}, "Questão criada por IA"),
        criar(
          "div",
          {
            class: "mut",
          },
          "Pode conter erros. Não entra nas suas estatísticas.",
        ),
        criar(
          "div",
          {
            class: "stem",
          },
          j.t,
        ),
      );
      const bs = j.o.map((x, k) => {
        const b = criar(
          "button",
          {
            class: "opt",
            type: "button",
          },
          criar(
            "span",
            {
              class: "l",
            },
            LETRAS[k],
          ),
          criar("span", {}, String(x)),
        );
        b.onclick = () => {
          bs.forEach((y, i) => {
            y.onclick = null;
            if (i === j.ci) y.classList.add("ok");
            else if (i === k) y.classList.add("no");
          });
          c.append(
            criar(
              "div",
              {
                class: "fb " + (k === j.ci ? "ok" : "no"),
              },
              k === j.ci ? "Correto." : `Incorreto. Resposta: ${LETRAS[j.ci]}.`,
            ),
            formatarMarkdown(String(j.c || "")),
          );
        };
        return b;
      });
      c.append(...bs);
      log.append(c);
      est.textContent = "";
    } catch (e) {
      est.textContent = e && e.dito ? e.message : "A IA não devolveu uma questão válida. Tente de novo.";
    }
    trava(false);
  };
  const linha = criar("div", {
    style: "display:flex;gap:8px;flex-wrap:wrap;margin:8px 0",
  });
  cx.append(criar("b", {}, "Tirar dúvida com IA"));
  if (nome) {
    const r = progresso.q[q.id],
      errou = r && r[R.resultado] === 0;
    linha.append(
      criar(
        "button",
        {
          class: "b sm",
          onclick: () =>
            pergunta(
              errou
                ? "Explique por que a alternativa que marquei está errada, por que o gabarito está certo e o erro de cada uma das outras. Termine com a pegadinha da questão e uma frase para memorizar."
                : "Explique por que o gabarito está certo e o erro de cada uma das outras alternativas. Termine com a pegadinha da questão e uma frase para memorizar.",
              errou ? "Explique meu erro" : "Explique a questão",
            ),
        },
        errou ? "Explicar meu erro" : "Explicar",
      ),
      criar(
        "button",
        {
          class: "b s sm",
          onclick: parecida,
        },
        "Criar questão parecida",
      ),
    );
  }
  if (ponteAndroid())
    linha.append(
      criar(
        "button",
        {
          class: "b s sm",
          onclick: () => {
            ponteAndroid().enviarApp(configIA().app || "gemini", perguntaParaIA(q, progresso.q[q.id]));
          },
        },
        (configIA().app || "gemini") === "outro"
          ? "Enviar a outro app"
          : "Enviar ao app " + APPS_IA[configIA().app || "gemini"],
      ),
    );
  if (!nome && ponteAndroid())
    linha.append(
      criar(
        "button",
        {
          class: "b s sm",
          onclick: () => {
            sessao = {};
            aba = "mais";
            desenharAbas();
            desenhar();
            const e = achar("#iacfg");
            if (e) e.scrollIntoView();
          },
        },
        "Ativar a IA aqui",
      ),
    );
  if (conv().length)
    linha.append(
      criar(
        "button",
        {
          class: "b s sm",
          onclick: async () => {
            if (ocup || !(await confirmar("Apagar a conversa desta questão?", "Apagar"))) return;
            delete conversas[q.id];
            armazem.set("ia", conversas).catch(() => {});
            log.replaceChildren();
            est.textContent = "";
          },
        },
        "Apagar conversa",
      ),
    );
  cx.append(linha, log);
  if (nome) {
    const inp = criar("input", {
        type: "text",
        placeholder: "Sua dúvida sobre esta questão",
        "aria-label": "Sua dúvida",
      }),
      vai = () => {
        const v = inp.value.trim();
        if (v && !ocup) {
          inp.value = "";
          pergunta(v, v);
        }
      };
    inp.onkeydown = (e) => {
      if (e.key === "Enter") vai();
    };
    cx.append(
      criar(
        "div",
        {
          style: "display:flex;gap:8px;margin-top:8px",
        },
        inp,
        criar(
          "button",
          {
            class: "b sm",
            onclick: vai,
          },
          "Perguntar",
        ),
      ),
    );
  }
  cx.append(est);
  pinta();
  return cx;
}
