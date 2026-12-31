/*
 * Tela do edital: importar, ligar os capítulos com ajuda da IA e guardar.
 */
"use strict";

// Tela do conteúdo programático (PDF ou texto colado). A leitura do texto está em 13b-edital-leitura.js.
/** Estado da tela do edital. */
const estadoEdital = {
  on: false,
  disc: null,
  mat: "",
  erro: "",
};

/** Editais salvos: concurso -> matéria -> tópicos e capítulos. */
let editais = {};

/** Grava e aplica os editais. */
async function salvarEditais() {
  await armazem.set("editais", editais);
  aplicarEditais();
}

/** Coloca os editais do usuário no lugar da ordem embutida. */
function aplicarEditais() {
  const e = editais[concursoId];
  if (!trilha.ed0) trilha.ed0 = trilha.edital;
  trilha.edital = Object.assign({}, trilha.ed0, e || {});
}

/** Pede à IA para refazer as ligações. */
async function ligarComIA(mat, est) {
  const l = editais[concursoId][mat],
    ks = [...new Set(l.flatMap((x) => x[1]))],
    tops = l.filter((x) => x[0] !== "Capítulos sem tópico no edital");
  const t = await pedirIA(
    [
      {
        role: "user",
        content: `Ligue cada capítulo de um curso ao tópico do edital em que ele se encaixa melhor.\n\nMATÉRIA: ${mat}\n\nTÓPICOS\n${tops.map((x, i) => i + ": " + x[0] + (x[2] ? " — " + x[2].slice(0, 500) : "")).join("\n")}\n\nCAPÍTULOS\n${ks.map((k, i) => i + ": " + nomeDaSecao(k)).join("\n")}\n\nResponda SOMENTE com JSON: {"m":[t0,t1,...]} com ${ks.length} números, um por capítulo, na ordem. Use -1 quando nenhum tópico servir.`,
      },
    ],
    {
      max: 4096,
    },
  );
  const m = extrairJson(t).m;
  if (!Array.isArray(m) || m.length !== ks.length)
    throw erroParaUsuario("A IA devolveu uma resposta incompleta. Tente de novo.");
  const n = tops.map((x) => [x[0], [], x[2]]),
    fora = [];
  ks.forEach((k, i) => {
    const j = m[i];
    Number.isInteger(j) && j >= 0 && j < n.length ? n[j][1].push(k) : fora.push(k);
  });
  if (fora.length) n.push(["Capítulos sem tópico no edital", fora]);
  editais[concursoId][mat] = n;
  await salvarEditais();
}

/** Tela do edital: enviar, escolher matérias e conferir ligações. */
function telaEdital(a) {
  const ms = listarMaterias(),
    volta = () => {
      estadoEdital.on = false;
      estadoEdital.disc = null;
      estadoEdital.erro = "";
      desenhar();
    };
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
          onclick: volta,
        },
        "Voltar",
      ),
      criar("b", {}, "Edital · " + concursoAtual().n),
    ),
  );
  const est = criar(
    "div",
    {
      class: "mut",
      id: "edest",
      style: "margin-top:8px",
    },
    estadoEdital.erro,
  );
  const processa = (tx) => {
    estadoEdital.disc = lerEdital(tx);
    estadoEdital.erro = estadoEdital.disc.length
      ? ""
      : "Não encontrei matérias com tópicos numerados. Copie do edital só o conteúdo programático e cole no campo de texto.";
    if (!estadoEdital.disc.length) estadoEdital.disc = null;
    else {
      estadoEdital.sel = {};
      ms.forEach((m) => (estadoEdital.sel[m] = melhorMateria(m)));
    }
    desenhar();
  };
  if (!estadoEdital.disc) {
    const inp = criar("input", {
        type: "file",
        accept: ".pdf,application/pdf",
        style: "display:none",
        id: "edpdf",
      }),
      ta = criar("textarea", {
        id: "edtx",
        placeholder: "Contabilidade Geral: 1 Patrimônio. 1.1 Ativo… 2 Escrituração…",
      });
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      est.textContent = "Lendo o PDF…";
      try {
        const L = await Importer.pdfToLines(f, (p, n) => (est.textContent = `Lendo a página ${p} de ${n}…`));
        if (L.pdf) L.pdf.destroy();
        const tx = linhasParaTexto(L);
        if (tx.length < 500) {
          est.textContent =
            "Este PDF parece ser uma imagem escaneada, sem texto. Use a versão original do site da banca ou cole o conteúdo programático abaixo.";
          return;
        }
        processa(tx);
      } catch (e) {
        est.textContent = "Não consegui ler este PDF (" + ((e && e.message) || e) + ").";
      }
      inp.value = "";
    };
    a.append(
      criar(
        "div",
        {
          class: "card",
        },
        criar("b", {}, "Enviar o edital"),
        criar(
          "div",
          {
            class: "mut",
            style: "margin:4px 0 10px",
          },
          "Escolha o PDF do edital. O app acha o conteúdo programático, separa as matérias e os tópicos e liga os capítulos do seu material a eles. A leitura é feita neste aparelho.",
        ),
        criar(
          "button",
          {
            class: "b",
            disabled: !ms.length,
            onclick: () => inp.click(),
          },
          "Escolher PDF do edital",
        ),
        inp,
        est,
        !ms.length
          ? criar(
              "div",
              {
                class: "mut",
              },
              "Importe antes os PDFs do curso, para haver capítulos a ligar.",
            )
          : null,
        criar(
          "details",
          {
            style: "margin-top:12px",
          },
          criar(
            "summary",
            {
              style: "cursor:pointer",
            },
            "Ou colar o conteúdo programático",
          ),
          ta,
          criar(
            "button",
            {
              class: "b s",
              style: "margin-top:8px",
              onclick: () => processa(ta.value),
            },
            "Ler o texto",
          ),
        ),
      ),
    );
  } else {
    const cab = criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, `${estadoEdital.disc.filter((d) => !d.bl).length} matérias encontradas no edital`),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:4px 0",
        },
        "Confira qual matéria do edital corresponde a cada matéria do seu material. Pode marcar mais de uma. Se o edital tiver vários cargos, a mesma matéria aparece repetida: escolha a do seu cargo.",
      ),
    );
    a.append(cab);
    ms.forEach((m) => {
      const s = estadoEdital.sel[m];
      const c = criar(
        "details",
        {
          class: "card",
          open: !s.length,
        },
        criar(
          "summary",
          {
            style: "cursor:pointer",
          },
          criar("b", {}, m),
          criar(
            "div",
            {
              class: "mut",
            },
            s.length
              ? s.map((i) => estadoEdital.disc[i].n).join(" + ")
              : "nenhuma escolhida: não terá ordem do edital",
          ),
        ),
      );
      const idx = estadoEdital.disc
        .map((d, i) => [semelhanca(m, d.n.split(" › ").pop()), i])
        .sort((x, y) => y[0] - x[0] || x[1] - y[1])
        .map((x) => x[1]);
      idx.forEach((i) => {
        const d = estadoEdital.disc[i];
        c.append(
          criar(
            "label",
            {
              style:
                "display:flex;gap:8px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--bd)",
            },
            criar("input", {
              type: "checkbox",
              checked: s.includes(i),
              onchange: (e) => {
                estadoEdital.sel[m] = e.target.checked
                  ? [...estadoEdital.sel[m], i].sort((x, y) => x - y)
                  : estadoEdital.sel[m].filter((x) => x !== i);
                c.querySelector("summary .mut").textContent =
                  estadoEdital.sel[m].map((j) => estadoEdital.disc[j].n).join(" + ") ||
                  "nenhuma escolhida: não terá ordem do edital";
              },
            }),
            criar(
              "span",
              {},
              d.n,
              criar(
                "div",
                {
                  class: "mut",
                },
                `${d.top.length} tópicos: ${d.top
                  .slice(0, 3)
                  .map((o) => o.t.slice(0, 45))
                  .join("; ")}…` + (d.ctx ? ` · ${d.ctx}` : ""),
              ),
            ),
          ),
        );
      });
      a.append(c);
    });
    a.append(
      criar(
        "div",
        {
          style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px",
        },
        criar(
          "button",
          {
            class: "b",
            id: "edok",
            onclick: async () => {
              const u = ms.filter((m) => estadoEdital.sel[m].length);
              if (!u.length) {
                avisar("Escolha ao menos uma matéria do edital.");
                return;
              }
              editais[concursoId] = editais[concursoId] || {};
              u.forEach((m) => (editais[concursoId][m] = montarOrdemEdital(m, estadoEdital.sel[m])));
              await salvarEditais();
              estadoEdital.disc = null;
              estadoEdital.mat = u[0];
              u.forEach((m) => {});
              guardarPosicao({
                ord: "edital",
              });
              desenhar();
              avisar("Ordem do edital montada. Confira as ligações.");
            },
          },
          "Montar a ordem",
        ),
        criar(
          "button",
          {
            class: "b s",
            onclick: () => {
              estadoEdital.disc = null;
              desenhar();
            },
          },
          "Enviar outro",
        ),
      ),
    );
    return;
  }
  // conferência
  const meus = Object.keys(editais[concursoId] || {}).filter((m) => ms.includes(m));
  if (!meus.length) return;
  if (!meus.includes(estadoEdital.mat)) estadoEdital.mat = meus[0];
  const mat = estadoEdital.mat,
    l = editais[concursoId][mat],
    nl = [...new Set(listarCapitulos(mat, "pdf", 1).flatMap((c) => c.s.map((s) => s.k)))].filter(
      (k) => !l.some((x) => x[1].includes(k)),
    );
  const st = criar("div", {
    class: "mut",
  });
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Conferir as ligações"),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:4px 0 8px",
        },
        "A ligação automática compara as palavras e pode errar. Para mudar, escolha outro tópico no capítulo.",
      ),
      criar(
        "label",
        {
          class: "f",
          for: "edmat",
        },
        "Matéria",
      ),
      criar(
        "select",
        {
          id: "edmat",
          onchange: (e) => {
            estadoEdital.mat = e.target.value;
            desenhar();
          },
        },
        meus.map((m) =>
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
      criar(
        "div",
        {
          style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:10px",
        },
        nomeDaIA()
          ? criar(
              "button",
              {
                class: "b s sm",
                onclick: async (e) => {
                  e.target.disabled = true;
                  st.textContent = nomeDaIA() + " está conferindo…";
                  try {
                    await ligarComIA(mat);
                    desenhar(1);
                    avisar("Ligações refeitas pela IA. Confira.");
                  } catch (x) {
                    st.textContent = x.dito ? x.message : "A IA não respondeu direito.";
                    e.target.disabled = false;
                  }
                },
              },
              "Refazer com IA",
            )
          : null,
        criar(
          "button",
          {
            class: "b s sm",
            onclick: async () => {
              if (!(await confirmar(`Apagar a ordem do edital de ${mat}?`, "Apagar"))) return;
              delete editais[concursoId][mat];
              await salvarEditais();
              desenhar();
            },
          },
          "Apagar esta ordem",
        ),
      ),
      st,
    ),
  );
  const muda = async (k, j) => {
    l.forEach((x) => {
      x[1] = x[1].filter((y) => y !== k);
    });
    if (j >= 0) l[j][1].push(k);
    else {
      let f = l.find((x) => x[0] === "Capítulos sem tópico no edital");
      if (!f) {
        f = ["Capítulos sem tópico no edital", []];
        l.push(f);
      }
      f[1].push(k);
    }
    await salvarEditais();
    desenhar(1);
  };
  const tl = l.map((x, i) => [x[0], i]).filter((x) => x[0] !== "Capítulos sem tópico no edital");
  const linha = (k, j) =>
    criar(
      "div",
      {
        style: "border-top:1px solid var(--bd);padding:8px 0",
      },
      nomeDaSecao(k),
      criar(
        "select",
        {
          "aria-label": "Tópico de " + nomeDaSecao(k),
          style: "margin-top:4px",
          onchange: (e) => muda(k, +e.target.value),
        },
        criar(
          "option",
          {
            value: -1,
          },
          "Sem tópico no edital",
        ),
        tl.map(([t, i]) =>
          criar(
            "option",
            {
              value: i,
              selected: i === j,
            },
            t.slice(0, 90),
          ),
        ),
      ),
    );
  l.concat(nl.length ? [["Capítulos ainda não ligados", nl]] : []).forEach((x, i) =>
    a.append(
      criar(
        "div",
        {
          class: "card",
        },
        criar("b", {}, x[0]),
        x[1].length
          ? x[1].map((k) => linha(k, x[0].startsWith("Capítulos") ? -1 : i))
          : criar(
              "div",
              {
                class: "mut",
              },
              "Nenhum capítulo do seu material.",
            ),
      ),
    ),
  );
}
