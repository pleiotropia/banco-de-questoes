/*
 * Filtros da aba Resolver.
 */
"use strict";

/** A questão está na situação pedida (nova, feita, errada, com dúvida, vencida ou marcada)? */
function situacaoConfere(q, st) {
  const r = registroDe(q.id),
    f = !!r && r[R.tentativas] > 0;
  if (!st) return true;
  if (st === "nova") return !f;
  if (st === "feita") return f;
  if (st === "erro") return f && r[R.resultado] === 0;
  if (st === "duvida") return !!r && r[R.resultado] === 2;
  if (st === "rev") return !!r && r[R.vence] && r[R.vence] <= agora();
  if (st === "marc") return !!r && !!r[R.marcada];
  return true;
}

/** Questões que passam em todos os filtros. */
function questoesFiltradas(f) {
  f = f || filtro;
  const b = semAcento(f.busca.trim());
  return banco.filter(
    (q) =>
      (!f.fonte || q.s === f.fonte) &&
      (!f.disc || q.d === f.disc) &&
      (!f.as || q.as_ === f.as) &&
      (!f.banca || q.b === f.banca) &&
      (!f.prova || q.r === f.prova) &&
      (!f.edital || q.e) &&
      situacaoConfere(q, f.status) &&
      (!b || semAcento(q.t + " " + q.o.map((o) => o[0]).join(" ")).includes(b)),
  );
}

/** Opções de uma lista, cada uma com a quantidade de questões. */
function opcoesComContagem(list, sel, all, nat) {
  const m = new Map();
  list.forEach((x) => m.set(x, (m.get(x) || 0) + 1));
  return [
    criar(
      "option",
      {
        value: "",
      },
      all,
    ),
    ...(nat ? [...m] : [...m].sort((a, b) => String(a[0]).localeCompare(String(b[0]), "pt"))).map(([v, n]) =>
      criar(
        "option",
        {
          value: v,
          selected: v === sel,
        },
        `${v} (${n})`,
      ),
    ),
  ];
}

/** Desenha os filtros da aba Resolver. */
function desenharFiltros(box, ondone) {
  const base = banco.filter((q) => (!filtro.edital || q.e) && (!filtro.fonte || q.s === filtro.fonte));
  const sel = (id, lab, list, key, all, reset) =>
    criar(
      "div",
      {},
      criar(
        "label",
        {
          class: "f",
          for: id,
        },
        lab,
      ),
      criar(
        "select",
        {
          id,
          onchange: (e) => {
            filtro[key] = e.target.value;
            (reset || []).forEach((k) => (filtro[k] = ""));
            ondone();
          },
        },
        opcoesComContagem(list, filtro[key], all, key === "as"),
      ),
    );
  const dlist = base.map((q) => q.d),
    alist = base.filter((q) => !filtro.disc || q.d === filtro.disc).map((q) => q.as_),
    plist = base
      .filter((q) => (!filtro.disc || q.d === filtro.disc) && (!filtro.banca || q.b === filtro.banca))
      .map((q) => q.r);
  box.append(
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
            for: "ffonte",
          },
          "Fonte",
        ),
        criar(
          "select",
          {
            id: "ffonte",
            onchange: (e) => {
              filtro.fonte = e.target.value;
              filtro.disc = filtro.as = filtro.prova = filtro.banca = "";
              ondone();
            },
          },
          [
            ["", "Todas"],
            ["FGV", "Provas oficiais FGV"],
            ["Apostila", "Apostilas (comentadas)"],
            ["Importada", "Estratégia (comentadas)"],
          ]
            .filter(([v]) => !v || banco.some((q) => q.s === v))
            .map(([v, t]) =>
              criar(
                "option",
                {
                  value: v,
                  selected: v === filtro.fonte,
                },
                t,
              ),
            ),
        ),
      ),
      sel("fdisc", "Disciplina", dlist, "disc", "Todas", ["as", "prova", "banca"]),
      sel("fas", "Assunto", alist, "as", "Todos"),
      sel(
        "fbanca",
        "Banca",
        base.filter((q) => q.b && (!filtro.disc || q.d === filtro.disc)).map((q) => q.b),
        "banca",
        "Todas",
        ["prova"],
      ),
      sel("fprova", "Prova", plist, "prova", "Todas"),
    ),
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
            for: "fst",
          },
          "Situação",
        ),
        criar(
          "select",
          {
            id: "fst",
            onchange: (e) => {
              filtro.status = e.target.value;
              ondone();
            },
          },
          [
            ["", "Todas"],
            ["nova", "Ainda não resolvidas"],
            ["feita", "Já resolvidas"],
            ["erro", "Que errei (última vez)"],
            ["duvida", "Acertei com dúvida"],
            ["rev", "Revisão vencida"],
            ["marc", "Marcadas"],
          ].map(([v, t]) =>
            criar(
              "option",
              {
                value: v,
                selected: v === filtro.status,
              },
              t,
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
            for: "fbusca",
          },
          "Buscar no texto",
        ),
        criar("input", {
          type: "text",
          id: "fbusca",
          value: filtro.busca,
          onchange: (e) => {
            filtro.busca = e.target.value;
            ondone();
          },
        }),
      ),
      concursoId !== "rfb"
        ? null
        : criar(
            "label",
            {
              style: "display:flex;gap:8px;align-items:center;font-size:14px;margin-top:18px",
            },
            criar("input", {
              type: "checkbox",
              checked: filtro.edital,
              onchange: (e) => {
                filtro.edital = e.target.checked;
                filtro.disc = filtro.as = filtro.prova = "";
                ondone();
              },
            }),
            "Somente disciplinas do edital RFB",
          ),
    ),
  );
}
