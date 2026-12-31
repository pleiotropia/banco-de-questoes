/*
 * Simulado com tempo, avisos e confirmações.
 */
"use strict";

/** Aba Simulado: configuração, prova ou resultado. */
function telaSimulado(a) {
  if (sessao.fim) return telaResultado(a);
  if (sessao.queue && sessao.mode === "sim") return telaQuestao(a);
  cartaoRetomar(a, "sim");
  const c = criar(
    "div",
    {
      class: "card",
    },
    criar(
      "div",
      {
        class: "mut",
        style: "margin-bottom:8px",
      },
      "O simulado não mostra correção até o fim. As questões são sorteadas com equilíbrio entre as disciplinas escolhidas.",
    ),
  );
  a.append(c);
  const cfg =
    sessao.cfg ||
    (sessao.cfg = {
      n: 30,
      min: 90,
      fonte: banco.some((q) => q.s === "FGV") ? "FGV" : "",
      edital: true,
      disc: [],
    });
  const discs = [
    ...new Set(
      banco.filter((q) => (!cfg.edital || q.e) && (!cfg.fonte || q.s === cfg.fonte)).map((q) => q.d),
    ),
  ].sort((x, y) => x.localeCompare(y, "pt"));
  c.append(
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
            for: "sn",
          },
          "Número de questões",
        ),
        criar("input", {
          type: "number",
          id: "sn",
          min: 5,
          max: 140,
          value: cfg.n,
          onchange: (e) => {
            cfg.n = Math.min(140, Math.max(5, Math.round(+e.target.value) || 30));
            cfg.min = Math.min(360, Math.round(cfg.n * 3));
            e.target.value = cfg.n;
            achar("#sm").value = cfg.min;
          },
        }),
      ),
      criar(
        "div",
        {},
        criar(
          "label",
          {
            class: "f",
            for: "sm",
          },
          "Tempo (minutos)",
        ),
        criar("input", {
          type: "number",
          id: "sm",
          min: 5,
          max: 360,
          value: cfg.min,
          onchange: (e) => {
            cfg.min = Math.min(360, Math.max(5, Math.round(+e.target.value) || 60));
            e.target.value = cfg.min;
          },
        }),
      ),
      criar(
        "div",
        {},
        criar(
          "label",
          {
            class: "f",
            for: "sf",
          },
          "Fonte",
        ),
        criar(
          "select",
          {
            id: "sf",
            onchange: (e) => {
              cfg.fonte = e.target.value;
              cfg.disc = [];
              desenhar();
            },
          },
          [
            ["FGV", "Provas oficiais FGV"],
            ["Apostila", "Apostilas"],
            ["Importada", "Estratégia"],
            ["", "Todas"],
          ]
            .filter(([v]) => !v || banco.some((q) => q.s === v))
            .map(([v, t]) =>
              criar(
                "option",
                {
                  value: v,
                  selected: v === cfg.fonte,
                },
                t,
              ),
            ),
        ),
      ),
    ),
  );
  if (concursoId === "rfb")
    c.append(
      criar(
        "label",
        {
          style: "display:flex;gap:8px;align-items:center;font-size:14px;margin:8px 0",
        },
        criar("input", {
          type: "checkbox",
          checked: cfg.edital,
          onchange: (e) => {
            cfg.edital = e.target.checked;
            cfg.disc = [];
            desenhar();
          },
        }),
        "Somente disciplinas do edital RFB",
      ),
    );
  c.append(
    criar(
      "div",
      {
        class: "f",
        style: "font-size:12px;color:var(--mut)",
      },
      "Disciplinas (nenhuma marcada = todas)",
    ),
  );
  c.append(
    criar(
      "div",
      {
        style: "display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 12px",
      },
      discs.map((d) =>
        criar(
          "label",
          {
            class: "chip" + (cfg.disc.includes(d) ? "" : " g"),
            style: "cursor:pointer",
          },
          criar("input", {
            type: "checkbox",
            class: "hide",
            checked: cfg.disc.includes(d),
            onchange: (e) => {
              cfg.disc = e.target.checked ? [...cfg.disc, d] : cfg.disc.filter((x) => x !== d);
              desenhar();
            },
          }),
          d,
        ),
      ),
    ),
  );
  c.append(
    criar(
      "button",
      {
        class: "b",
        onclick: () => {
          const pool = banco.filter(
            (q) =>
              !q.an &&
              !q.inc &&
              (!cfg.edital || q.e) &&
              (!cfg.fonte || q.s === cfg.fonte) &&
              (!cfg.disc.length || cfg.disc.includes(q.d)),
          );
          if (pool.length < 5) {
            avisar("Poucas questões com esses filtros.");
            return;
          }
          const g = new Map();
          pool.forEach((q) => {
            if (!g.has(q.d)) g.set(q.d, []);
            g.get(q.d).push(q);
          });
          for (const [k, v] of g) g.set(k, embaralhar(v));
          const ids = [];
          const keys = [...g.keys()];
          let k = 0;
          while (ids.length < Math.min(cfg.n, pool.length)) {
            const kk = keys[k++ % keys.length];
            const l = g.get(kk);
            if (l.length) ids.push(l.pop().id);
            if (k > pool.length * 3) break;
          }
          const ordered = ids
            .map((i) => porId.get(i))
            .sort((x, y) => x.d.localeCompare(y.d, "pt"))
            .map((q) => q.id);
          sessao = {
            queue: ordered,
            i: 0,
            ans: {},
            mode: "sim",
            fim: false,
            t0: agora(),
            tmax: cfg.min * 60000,
            cfg,
          };
          desenhar();
        },
      },
      "Iniciar simulado",
    ),
  );
}

/** Aviso rápido no rodapé. */
function avisar(m) {
  document.querySelectorAll(".toast").forEach((x) => x.remove());
  const d = criar(
    "div",
    {
      class: "fb wa toast",
      role: "status",
    },
    m,
  );
  document.body.append(d);
  setTimeout(() => d.remove(), 4000);
}

/** Janela de confirmação; devolve uma promessa com verdadeiro ou falso. */
function confirmar(m, sim) {
  return new Promise((ok) => {
    const fim = (v) => {
        z.remove();
        ok(v);
      },
      z = criar(
        "div",
        {
          class: "modal",
          onclick: (e) => {
            if (e.target === z) fim(false);
          },
        },
        criar(
          "div",
          {
            class: "card",
            role: "dialog",
            "aria-modal": "true",
          },
          criar(
            "div",
            {
              style: "margin-bottom:14px",
            },
            m,
          ),
          criar(
            "div",
            {
              style: "display:flex;gap:8px;justify-content:flex-end",
            },
            criar(
              "button",
              {
                class: "b s",
                onclick: () => fim(false),
              },
              "Cancelar",
            ),
            criar(
              "button",
              {
                class: "b",
                onclick: () => fim(true),
              },
              sim || "Confirmar",
            ),
          ),
        ),
      );
    z.fechar = () => fim(false);
    document.body.append(z);
    z.querySelector("button").focus();
  });
}

/** Quadradinhos numerados do simulado. */
function gradeQuestoes() {
  return criar(
    "div",
    {
      class: "sq",
    },
    sessao.queue.map((id, i) => {
      const a = sessao.ans[id];
      return criar(
        "button",
        {
          class: (a && a.pick != null && a.pick >= 0 ? "a " : "") + (i === sessao.i ? "c" : ""),
          onclick: () => {
            sessao.i = i;
            desenhar();
          },
        },
        i + 1,
      );
    }),
  );
}

/** Relógio do simulado. */
let timerSimulado = null;

/** Atualiza o tempo e encerra quando acaba. */
function iniciarRelogio() {
  clearInterval(timerSimulado);
  const up = () => {
    const el = achar("#tm");
    if (!el || sessao.mode !== "sim" || sessao.fim) {
      clearInterval(timerSimulado);
      return;
    }
    const r = Math.max(0, sessao.t0 + sessao.tmax - agora());
    const m = Math.floor(r / 60000),
      s = Math.floor((r % 60000) / 1000);
    el.textContent = `${m}:${String(s).padStart(2, "0")}`;
    if (r <= 0) {
      clearInterval(timerSimulado);
      finalizarSimulado();
    }
  };
  up();
  timerSimulado = setInterval(up, 1000);
}

/** Grava as respostas, guarda no histórico e mostra o resultado. */
function finalizarSimulado() {
  if (sessao.fim) return;
  clearInterval(timerSimulado);
  sessao.fim = true;
  sessao.dur = Math.min(agora() - sessao.t0, sessao.tmax);
  apagarSessao("sim");
  for (const id of sessao.queue) {
    const a = sessao.ans[id];
    if (a && a.pick != null && a.pick >= 0) {
      const q = porId.get(id);
      registrarResposta(id, !!q.o[a.pick][1], !!a.dv, a.pick);
    }
  }
  const ac = sessao.queue.filter((id) => {
    const a = sessao.ans[id];
    return a && a.pick >= 0 && porId.get(id).o[a.pick][1];
  }).length;
  progresso.sim = (progresso.sim || [])
    .concat({
      t: sessao.t0,
      cc: concursoId,
      n: sessao.queue.length,
      a: ac,
      m: Math.round(sessao.dur / 60000),
      f: (sessao.cfg || {}).fonte || "",
    })
    .slice(-200);
  salvar();
  desenhar();
}

/** Resultado do simulado. */
function telaResultado(a) {
  const pd = new Map();
  let ac = 0,
    er = 0,
    br = 0;
  for (const id of sessao.queue) {
    const q = porId.get(id),
      x = sessao.ans[id];
    const r = pd.get(q.d) || {
      n: 0,
      a: 0,
      e: 0,
      b: 0,
    };
    r.n++;
    if (!x || x.pick == null || x.pick < 0) {
      r.b++;
      br++;
    } else if (q.o[x.pick][1]) {
      r.a++;
      ac++;
    } else {
      r.e++;
      er++;
    }
    pd.set(q.d, r);
  }
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar(
        "div",
        {
          class: "grid3",
        },
        criar(
          "div",
          {},
          criar(
            "div",
            {
              class: "mut",
            },
            "Acertos",
          ),
          criar(
            "div",
            {
              class: "big",
            },
            `${ac}/${sessao.queue.length}`,
          ),
        ),
        criar(
          "div",
          {},
          criar(
            "div",
            {
              class: "mut",
            },
            "Aproveitamento",
          ),
          criar(
            "div",
            {
              class: "big",
            },
            porcento(ac, sessao.queue.length) + "%",
          ),
        ),
        criar(
          "div",
          {},
          criar(
            "div",
            {
              class: "mut",
            },
            "Tempo",
          ),
          criar(
            "div",
            {
              class: "big",
            },
            Math.round(sessao.dur / 60000) + " min",
          ),
        ),
      ),
      criar(
        "div",
        {
          class: "mut",
          style: "margin-top:8px",
        },
        `${er} erradas, ${br} em branco. Todas as respondidas entram na agenda de revisões, começando pelas erradas.`,
      ),
    ),
  );
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar(
        "table",
        {},
        criar(
          "thead",
          {},
          criar(
            "tr",
            {},
            criar("th", {}, "Disciplina"),
            criar(
              "th",
              {
                class: "n",
              },
              "Acertos",
            ),
            criar(
              "th",
              {
                class: "n",
              },
              "%",
            ),
          ),
        ),
        criar(
          "tbody",
          {},
          [...pd]
            .sort((x, y) => x[0].localeCompare(y[0], "pt"))
            .map(([d, r]) =>
              criar(
                "tr",
                {},
                criar("td", {}, d),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  `${r.a}/${r.n}`,
                ),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  porcento(r.a, r.n) + "%",
                ),
              ),
            ),
        ),
      ),
    ),
  );
  const errs = sessao.queue.filter((id) => {
    const x = sessao.ans[id];
    const q = porId.get(id);
    return !x || x.pick == null || x.pick < 0 || !q.o[x.pick][1];
  });
  a.append(
    criar(
      "div",
      {
        class: "row",
      },
      criar(
        "button",
        {
          class: "b",
          disabled: !errs.length,
          onclick: () => {
            sessao = {
              queue: errs,
              i: 0,
              ans: {},
              mode: "res",
            };
            aba = "resolver";
            desenharAbas();
            desenhar();
          },
        },
        `Rever as ${errs.length} que errei ou deixei em branco`,
      ),
      criar(
        "button",
        {
          class: "b s",
          onclick: () => {
            sessao = {};
            desenhar();
          },
        },
        "Novo simulado",
      ),
    ),
  );
}
