/*
 * Estatísticas.
 */
"use strict";

/** Aba Desempenho. */
function telaDesempenho(a) {
  const ids = Object.keys(progresso.q).filter(
    (i) => porId.has(i) && progresso.q[i][R.tentativas] && !porId.get(i).an,
  );
  let n = 0,
    c = 0,
    dist = ids.length;
  const dd = new Map(),
    aa = new Map();
  ids.forEach((i) => {
    const r = progresso.q[i],
      q = porId.get(i);
    n += r[R.tentativas];
    c += r[R.acertos];
    const g = dd.get(q.d) || {
      q: 0,
      n: 0,
      c: 0,
    };
    g.q++;
    g.n += r[R.tentativas];
    g.c += r[R.acertos];
    dd.set(q.d, g);
    const k = q.d + " › " + q.as_,
      y = aa.get(k) || {
        n: 0,
        c: 0,
      };
    y.n += r[R.tentativas];
    y.c += r[R.acertos];
    aa.set(k, y);
  });
  const due = filaDoDia().length,
    err = ids.filter((i) => progresso.q[i][R.resultado] === 0).length;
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
            "Questões diferentes resolvidas",
          ),
          criar(
            "div",
            {
              class: "big",
            },
            `${dist}/${banco.filter((q) => !q.an).length}`,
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
            "Aproveitamento geral",
          ),
          criar(
            "div",
            {
              class: "big",
            },
            porcento(c, n) + "%",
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
            "Revisões para hoje",
          ),
          criar(
            "div",
            {
              class: "big",
            },
            due,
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
            "Em aberto (último erro)",
          ),
          criar(
            "div",
            {
              class: "big",
            },
            err,
          ),
        ),
      ),
    ),
  );
  if (due)
    a.append(
      criar(
        "div",
        {
          class: "row",
          style: "margin-bottom:12px",
        },
        criar(
          "button",
          {
            class: "b",
            onclick: () => {
              abrirRevisao(filaDoDia(), "Revisão", 1);
            },
          },
          `Fazer as ${due} revisões de hoje`,
        ),
      ),
    );
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Por disciplina"),
      criar(
        "table",
        {
          style: "margin-top:6px",
        },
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
              "Resolvidas",
            ),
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
                style: "width:25%",
              },
              "",
            ),
          ),
        ),
        criar(
          "tbody",
          {},
          [...dd]
            .sort((x, y) => porcento(x[1].c, x[1].n) - porcento(y[1].c, y[1].n))
            .map(([d, g]) =>
              criar(
                "tr",
                {},
                criar("td", {}, d),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  g.q,
                ),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  porcento(g.c, g.n) + "%",
                ),
                criar(
                  "td",
                  {},
                  criar(
                    "div",
                    {
                      class: "bar",
                    },
                    criar("i", {
                      style: `width:${porcento(g.c, g.n)}%`,
                    }),
                  ),
                ),
              ),
            ),
        ),
      ),
    ),
  );
  const fr = [...aa]
    .filter(([k, v]) => v.n >= 3)
    .sort((x, y) => porcento(x[1].c, x[1].n) - porcento(y[1].c, y[1].n) || y[1].n - x[1].n)
    .slice(0, 12);
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Assuntos mais fracos"),
      criar(
        "div",
        {
          class: "mut",
        },
        "Considera assuntos com ao menos 3 respostas.",
      ),
      fr.length
        ? criar(
            "table",
            {
              style: "margin-top:6px",
            },
            criar(
              "tbody",
              {},
              fr.map(([k, v]) =>
                criar(
                  "tr",
                  {},
                  criar("td", {}, k),
                  criar(
                    "td",
                    {
                      class: "n",
                    },
                    `${v.c}/${v.n}`,
                  ),
                  criar(
                    "td",
                    {
                      class: "n",
                    },
                    porcento(v.c, v.n) + "%",
                  ),
                ),
              ),
            ),
          )
        : criar(
            "div",
            {
              class: "mut",
              style: "margin-top:6px",
            },
            "Resolva mais algumas questões para ver este ranking.",
          ),
    ),
  );
  const sims = (progresso.sim || [])
    .filter((x) => x.cc === concursoId)
    .slice(-10)
    .reverse();
  if (sims.length)
    a.append(
      criar(
        "div",
        {
          class: "card",
        },
        criar("b", {}, "Simulados"),
        criar(
          "table",
          {
            style: "margin-top:6px",
          },
          criar(
            "tbody",
            {},
            sims.map((x) =>
              criar(
                "tr",
                {},
                criar("td", {}, dataTexto(new Date(x.t)).split("-").reverse().join("/")),
                criar(
                  "td",
                  {},
                  x.f === "FGV" ? "Provas FGV" : x.f === "Importada" ? "Estratégia" : x.f || "Todas",
                ),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  `${x.a}/${x.n}`,
                ),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  porcento(x.a, x.n) + "%",
                ),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  x.m + " min",
                ),
              ),
            ),
          ),
        ),
      ),
    );
  const dias = Object.keys(progresso.days || {})
    .filter((d) => (concursoId === "rfb" ? !d.includes("|") : d.startsWith(concursoId + "|")))
    .sort()
    .slice(-14);
  if (dias.length)
    a.append(
      criar(
        "div",
        {
          class: "card",
        },
        criar("b", {}, "Últimos dias"),
        criar(
          "table",
          {
            style: "margin-top:6px",
          },
          criar(
            "thead",
            {},
            criar(
              "tr",
              {},
              criar("th", {}, "Dia"),
              criar("th", { class: "n" }, "Acertos"),
              criar("th", { class: "n" }, "%"),
              criar("th", { class: "n" }, "Tempo"),
            ),
          ),
          criar(
            "tbody",
            {},
            dias.reverse().map((d) =>
              criar(
                "tr",
                {},
                criar("td", {}, d.split("|").pop().split("-").reverse().join("/")),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  `${progresso.days[d][0]}/${progresso.days[d][1]}`,
                ),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  porcento(progresso.days[d][0], progresso.days[d][1]) + "%",
                ),
                criar(
                  "td",
                  {
                    class: "n",
                  },
                  (progresso.tempo || {})[d] ? duracaoCurta(progresso.tempo[d]) : "–",
                ),
              ),
            ),
          ),
        ),
      ),
    );
}
