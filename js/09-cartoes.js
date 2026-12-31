/*
 * Cartões de memorização.
 */
"use strict";

/** Aba Cartões. */
function telaCartoes(a) {
  if (sessao.cq) {
    const c = sessao.cq[sessao.ci],
      ct = criar("div", {
        class: "card",
      });
    a.append(ct);
    ct.append(
      criar(
        "div",
        {
          class: "sp",
        },
        criar(
          "span",
          {
            class: "mut",
          },
          `${sessao.ci + 1} de ${sessao.cq.length}`,
        ),
        criar(
          "button",
          {
            class: "b s sm",
            onclick: () => {
              sessao = {};
              desenhar();
            },
          },
          "Sair",
        ),
      ),
      criar(
        "div",
        {
          class: "chips",
          style: "margin-top:8px",
        },
        criar(
          "span",
          {
            class: "chip",
          },
          c.d,
        ),
        criar(
          "span",
          {
            class: "chip g",
          },
          c.as_,
        ),
      ),
      criar(
        "div",
        {
          class: "card-fl",
        },
        c.q,
      ),
    );
    if (!sessao.flip)
      ct.append(
        criar(
          "button",
          {
            class: "b",
            onclick: () => {
              sessao.flip = 1;
              desenhar();
            },
          },
          "Mostrar resposta",
        ),
      );
    else {
      ct.append(
        criar(
          "div",
          {
            class: "fb nt card-fl",
            style: "min-height:60px",
          },
          c.a,
        ),
        criar(
          "div",
          {
            class: "row",
          },
          criar(
            "button",
            {
              class: "b",
              onclick: () => {
                progresso.k[c.i] = agora();
                salvar();
                prox();
              },
            },
            "Lembrei",
          ),
          criar(
            "button",
            {
              class: "b s",
              onclick: () => {
                progresso.k[c.i] = -agora();
                salvar();
                prox();
              },
            },
            "Revisar de novo",
          ),
        ),
      );
    }
    function prox() {
      sessao.flip = 0;
      sessao.ci++;
      if (sessao.ci >= sessao.cq.length) {
        sessao = {};
        avisar("Fim dos cartões.");
      }
      desenhar();
    }
    return;
  }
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
      `${cartoes.length} cartões de pergunta e resposta, tirados das revisões de cada capítulo das apostilas.`,
    ),
  );
  a.append(c);
  const cfg =
    sessao.cc ||
    (sessao.cc = {
      d: "",
      so: true,
    });
  const ds = [...new Set(cartoes.map((x) => x.d))].sort();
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
            for: "cd",
          },
          "Disciplina",
        ),
        criar(
          "select",
          {
            id: "cd",
            onchange: (e) => {
              cfg.d = e.target.value;
              desenhar();
            },
          },
          [
            criar(
              "option",
              {
                value: "",
              },
              "Todas",
            ),
            ...ds.map((d) =>
              criar(
                "option",
                {
                  value: d,
                  selected: d === cfg.d,
                },
                `${d} (${cartoes.filter((x) => x.d === d).length})`,
              ),
            ),
          ],
        ),
      ),
      criar(
        "label",
        {
          style: "display:flex;gap:8px;align-items:center;font-size:14px;margin-top:18px",
        },
        criar("input", {
          type: "checkbox",
          checked: cfg.so,
          onchange: (e) => {
            cfg.so = e.target.checked;
          },
        }),
        "Pular os que já lembrei",
      ),
    ),
  );
  c.append(
    criar(
      "button",
      {
        class: "b",
        style: "margin-top:10px",
        onclick: () => {
          let l = cartoes
            .map((x, i) =>
              Object.assign(
                {
                  i,
                },
                x,
              ),
            )
            .filter((x) => (!cfg.d || x.d === cfg.d) && (!cfg.so || !(progresso.k[x.i] > 0)));
          if (!l.length) {
            avisar("Nenhum cartão com esse filtro.");
            return;
          }
          sessao = {
            cq: embaralhar(l),
            ci: 0,
            flip: 0,
            cc: cfg,
          };
          desenhar();
        },
      },
      "Começar",
    ),
  );
}
