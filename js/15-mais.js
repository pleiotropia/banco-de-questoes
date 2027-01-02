/*
 * Informações, backup e importação de PDFs. No fim, o botão voltar do Android e a partida do app.
 */
"use strict";

/** Aba Mais: IA, backup e importação. */
function telaMais(a) {
  const fg = banco.filter((q) => q.s === "FGV"),
    ap = banco.filter((q) => q.s === "Apostila");
  a.append(TEMA.cartao());
  const provas = new Map();
  fg.forEach((q) => provas.set(q.r, (provas.get(q.r) || 0) + 1));
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "O que há no banco"),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:4px 0 8px",
        },
        `${concursoAtual().n}: ${banco.length} questões` +
          (fg.length
            ? `, sendo ${fg.length} de provas da FGV, ${ap.length} das apostilas e ${banco.length - fg.length - ap.length} dos seus PDFs, com comentário do professor. Os gabaritos das provas FGV vêm dos arquivos oficiais da banca.`
            : " dos seus PDFs, com comentário do professor."),
      ),
      criar(
        "table",
        {},
        criar(
          "tbody",
          {},
          [...provas].map(([r, n]) =>
            criar(
              "tr",
              {},
              criar("td", {}, r),
              criar(
                "td",
                {
                  class: "n",
                },
                n,
              ),
            ),
          ),
        ),
      ),
    ),
  );
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Atenção"),
      criar(
        "ul",
        {
          class: "mut",
        },
        criar(
          "li",
          {},
          "Provas antigas refletem as normas e versões da época. Confira a regra vigente antes de decorar um gabarito.",
        ),
        concursoId === "rfb"
          ? criar(
              "li",
              {},
              "A classificação por assunto das provas FGV é automática e pode errar em alguns casos.",
            )
          : null,
        fg.length
          ? criar(
              "li",
              {},
              "Provas oficiais da FGV com tabelas ou figuras podem aparecer com o texto achatado; use o link para a prova original.",
            )
          : null,
        criar(
          "li",
          {},
          "Uso pessoal, para estudo. O material do Estratégia é protegido por direitos autorais: " + (window.PWA ? "não compartilhe os pacotes de questões." : "não compartilhe este app."),
        ),
      ),
    ),
  );
  if (window.PWA) {
    const c = PWA.cartaoPacotes();
    c.append(PWA.cartaoInstalar());
    a.append(c);
  }
  if (banco.length) a.append(cartaoIncidencia());
  a.append(cartaoConfigIA());
  const ta = criar("textarea", {
    id: "exp",
  });
  const bk = criar("input", {
    type: "file",
    accept: ".json,application/json",
    id: "bkarq",
    style: "display:none",
    onchange: async () => {
      const f = bk.files[0];
      bk.value = "";
      if (!f) return;
      let x;
      try {
        x = JSON.parse(await f.text());
        if (x.q)
          x = {
            P: x,
          };
        if (!x.P || !x.P.q) throw 0;
      } catch (e) {
        avisar("Este arquivo não é um backup do app.");
        return;
      }
      if (
        !(await confirmar(
          "Restaurar este backup? Ele será somado ao que já existe neste aparelho.",
          "Restaurar",
        ))
      )
        return;
      try {
        progresso = juntarProgresso(progresso, x.P);
        salvar();
        const un = async (k, id) => {
          if (!Array.isArray(x[k])) return;
          const at = (await armazem.get(k)) || [],
            t = new Set(at.map((q) => q[id]));
          await armazem.set(k, at.concat(x[k].filter((q) => q && q[id] && !t.has(q[id]))));
        };
        await un("extra", "id");
        await un("conc", "id");
        if (x.editais) {
          for (const c in x.editais) editais[c] = Object.assign({}, x.editais[c], editais[c]);
          await armazem.set("editais", editais);
        }
        if (x.incidencias) {
          for (const c in x.incidencias) if (!erroNaIncidencia(x.incidencias[c])) incidencias[c] = incidencias[c] || x.incidencias[c];
          await armazem.set("incidencias", incidencias);
        }
        if (x.resumos) {
          resumos = Object.assign({}, x.resumos, resumos);
          await armazem.set("resumos", resumos);
        }
        if (x.imp)
          try {
            const a = JSON.parse(localStorage.getItem(CHAVE_QUESTOES_COLADAS) || "[]"),
              t = new Set(a.map((q) => q.id));
            localStorage.setItem(
              CHAVE_QUESTOES_COLADAS,
              JSON.stringify(a.concat(JSON.parse(x.imp).filter((q) => !t.has(q.id)))),
            );
          } catch (e) {}
        concursos = CONCURSOS_EMBUTIDOS.concat((await armazem.get("conc")) || []);
        await abrirConcurso(concursoId);
        avisar("Backup restaurado.");
      } catch (e) {
        avisar("Não consegui restaurar tudo (" + ((e && e.message) || e) + ").");
      }
    },
  });
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Backup do progresso"),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:4px 0 8px",
        },
        "O progresso é salvo no navegador e, quando disponível, na sua conta. Copie o texto abaixo para guardar um backup ou cole um backup para restaurar.",
      ),
      ta,
      criar(
        "div",
        {
          class: "row",
          style: "margin-top:8px",
        },
        criar(
          "button",
          {
            class: "b s",
            onclick: async () => {
              ta.value = JSON.stringify(progresso);
              avisar(
                (await copiarTexto(ta.value)) ? "Backup copiado." : "Selecione e copie o texto do campo.",
              );
            },
          },
          "Mostrar e copiar backup",
        ),
        criar(
          "button",
          {
            class: "b s",
            onclick: () => {
              try {
                const x = JSON.parse(ta.value);
                if (!x.q) throw 0;
                progresso = juntarProgresso(progresso, x);
                prepararMemoriaAntiga();
                salvar();
                achar("#hdr").textContent = textoResumo();
                avisar("Backup restaurado.");
              } catch (e) {
                avisar("Texto de backup inválido.");
              }
            },
          },
          "Restaurar do texto",
        ),
      ),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:14px 0 8px;border-top:1px solid var(--bd);padding-top:10px",
        },
        "O backup completo em arquivo inclui também as questões que você importou, os concursos criados, os editais e os resumos. As chaves de IA nunca entram.",
      ),
      criar(
        "div",
        {
          class: "row",
        },
        criar(
          "button",
          {
            class: "b s",
            onclick: async () => {
              const g = async (k) => (await armazem.get(k)) || null;
              salvarArquivo(
                `backup-treino-de-questoes-${hoje()}.json`,
                "application/json",
                JSON.stringify({
                  v: 3,
                  P: progresso,
                  extra: await g("extra"),
                  conc: await g("conc"),
                  editais: await g("editais"),
                  resumos: await g("resumos"),
                  incidencias: await g("incidencias"),
                  imp: localStorage.getItem(CHAVE_QUESTOES_COLADAS),
                }),
              );
            },
          },
          "Salvar backup completo",
        ),
        criar(
          "button",
          {
            class: "b s",
            onclick: () => bk.click(),
          },
          "Restaurar de arquivo",
        ),
        bk,
      ),
    ),
  );
  const nq = (q) =>
    (String(q.t).replace(/^julgue o item[^:]*:\s*/i, "") + "|" + q.o.map((o) => o[0]).join("|"))
      .toLowerCase()
      .replace(/[^\p{L}\p{N}|]+/gu, "");
  const inp = criar("input", {
      type: "file",
      accept: ".pdf,application/pdf",
      multiple: true,
      style: "display:none",
    }),
    log = criar("div", {
      class: "mut",
      id: "implog",
      style: "margin-top:8px;white-space:pre-line",
    });
  inp.onchange = async () => {
    const files = [...inp.files];
    if (!files.length) return;
    log.textContent = "";
    let tot = 0;
    const ini = concursoId,
      outros = new Map(),
      idx = new Map();
    const indice = async (id) => {
      if (idx.has(id)) return idx.get(id);
      let l = id === concursoId ? banco : [];
      if (id !== concursoId) {
        const c = concursos.find((x) => x.id === id);
        if (c && c.arq)
          try {
            l = await lerBanco(c);
          } catch (e) {}
        l = l.concat(extra.filter((q) => (q.cc || "rfb") === id));
      }
      const c0 = concursos.find((x) => x.id === id);
      let eq = [];
      if (c0 && c0.arq)
        try {
          eq = (id === concursoId ? trilha : await lerJson(c0.arq[1])).eq || [];
        } catch (e) {}
      const r = {
        qid: new Set(l.map((q) => String(q.id).split("-").pop()).concat(eq)),
        key: new Set(l.map(nq)),
      };
      idx.set(id, r);
      return r;
    };
    let extra = [];
    try {
      extra = (await armazem.get("extra")) || [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i],
          cab = `(${i + 1}/${files.length}) ${f.name}: `;
        log.textContent += cab + "lendo…\n";
        const upd = (t) => {
          const L = log.textContent.split("\n");
          L[L.length - 2] = t;
          log.textContent = L.join("\n");
        };
        try {
          const r = await Importer.importFile(f, (p, n) => upd(cab + `página ${p} de ${n}…`));
          if (!r.recs.length) {
            upd(cab + "nenhuma questão com gabarito encontrada (o formato pode ser diferente).");
            continue;
          }
          // concurso pelo rodapé do PDF; sem rodapé reconhecível, vai para o concurso aberto
          let c = concursos.find((x) => x.id === ini);
          if (r.org) {
            const k = chaveConcurso(r.org, r.cargo);
            c =
              concursos.find((x) => chaveConcurso(x.org, x.cargo) === k) ||
              concursos.find((x) => x.aceita && x.org === r.org && r.cargo.includes(x.aceita));
            if (!c) {
              c = {
                id: "c" + k.replace(/\|/g, "_").slice(0, 60),
                n: `${r.org} · ${r.cargo}`,
                org: r.org,
                cargo: r.cargo,
              };
              concursos.push(c);
              await armazem.set("conc", concursos.slice(CONCURSOS_EMBUTIDOS.length));
              desenharSeletor();
            }
          }
          const ix = await indice(c.id),
            nova = [];
          for (const q of r.recs) {
            const qid = q.id.split("-").pop(),
              k = nq(q);
            if (ix.qid.has(qid) || (!temImg(q) && ix.key.has(k))) continue;
            ix.qid.add(qid);
            ix.key.add(k);
            q.cc = c.id;
            q.id = c.id === "rfb" ? "pdf-" + qid : `pdf-${c.id}-${qid}`;
            if (r.cp) q.cp = r.cp;
            nova.push(q);
          }
          extra = extra.concat(nova);
          if (nova.length) await armazem.set("extra", extra);
          if (c.id === concursoId)
            nova.forEach((q) => {
              banco.push(q);
              porId.set(q.id, q);
            });
          else if (nova.length) outros.set(c.id, (outros.get(c.id) || 0) + nova.length);
          tot += nova.length;
          upd(
            cab +
              `${c.n} › ${r.disc || "matéria não identificada"} · ${r.recs.length} questões lidas, ${nova.length} novas, ${r.recs.length - nova.length} já existiam.` +
              (r.descartadas && r.descartadas.length
                ? ` ${r.descartadas.length} ficaram de fora: ${[...new Set(r.descartadas.map((d) => d.motivo))].join("; ")}.`
                : ""),
          );
        } catch (e) {
          upd(cab + `não consegui ler (${(e && e.message) || e}).`);
        }
      }
      log.textContent += `\nPronto: ${tot} questões novas adicionadas.`;
      achar("#hdr").textContent = textoResumo();
      for (const [id, n] of outros) {
        const c = concursos.find((x) => x.id === id);
        log.append(
          criar(
            "div",
            {
              style: "margin-top:8px",
            },
            criar(
              "button",
              {
                class: "b sm",
                onclick: () => {
                  aba = "trilha";
                  abrirConcurso(id);
                },
              },
              `Abrir ${c.n} (${n} novas)`,
            ),
          ),
        );
      }
    } catch (e) {
      log.textContent += "\nErro: " + ((e && e.message) || e);
    }
    inp.value = "";
  };
  const temImg = (q) => !!(q.im || q.oi);
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Importar PDFs de questões"),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:4px 0 8px",
        },
        "Escolha um ou vários PDFs de aulas com questões comentadas (Estratégia Concursos ou PDF Sintético do Gran Cursos). O app lê o arquivo neste aparelho, identifica o concurso, a matéria e o capítulo pelo rodapé, e adiciona as questões novas, com figuras, gabarito e comentário do professor. Se for um concurso novo, ele é criado na hora. Nada é enviado para fora e o que você importa fica salvo aqui.",
      ),
      criar(
        "button",
        {
          class: "b",
          onclick: () => inp.click(),
        },
        "Escolher PDFs",
      ),
      inp,
      log,
      criar(
        "button",
        {
          class: "b s",
          style: "margin-top:10px",
          onclick: async () => {
            if (
              !(await confirmar(
                `Remover as questões que você importou para ${concursoAtual().n}?`,
                "Remover",
              ))
            )
              return;
            const id = concursoId,
              u = concursos.slice(CONCURSOS_EMBUTIDOS.length);
            await armazem.set(
              "extra",
              ((await armazem.get("extra")) || []).filter((q) => (q.cc || "rfb") !== id),
            );
            if (u.some((c) => c.id === id)) {
              concursos = CONCURSOS_EMBUTIDOS.concat(u.filter((c) => c.id !== id));
              await armazem.set("conc", concursos.slice(CONCURSOS_EMBUTIDOS.length));
              garantirConcurso();
              await armazem.set("conc", concursos.slice(CONCURSOS_EMBUTIDOS.length));
              await abrirConcurso(concursos[0].id);
            } else await abrirConcurso(id);
            avisar("Removidas.");
          },
        },
        "Remover questões importadas deste concurso",
      ),
      criar(
        "button",
        {
          class: "b s",
          style: "margin:10px 0 0 8px",
          onclick: async () => {
            const c0 = concursoAtual(),
              id = c0.id;
            if (
              !(await confirmar(
                `Excluir ${c0.n} deste aparelho? Apaga as questões importadas e o pacote dele. O seu progresso continua salvo.`,
                "Excluir",
              ))
            )
              return;
            await armazem.set(
              "extra",
              ((await armazem.get("extra")) || []).filter((q) => (q.cc || "rfb") !== id),
            );
            if (window.PWA && c0.arq) {
              const l = await PWA.lista();
              for (const k of Object.keys(l)) if ((l[k].arquivos || []).includes(c0.arq[1])) await PWA.remover(k);
            }
            concursos = CONCURSOS_EMBUTIDOS.concat(concursos.slice(CONCURSOS_EMBUTIDOS.length).filter((c) => c.id !== id));
            garantirConcurso();
            await armazem.set("conc", concursos.slice(CONCURSOS_EMBUTIDOS.length));
            await abrirConcurso(concursos[0].id);
            avisar("Concurso excluído.");
          },
        },
        "Excluir este concurso do aparelho",
      ),
    ),
  );
  const tb = criar("textarea", {
    id: "imp",
    placeholder:
      '[{"disc":"Direito Tributário e Previdenciário","assunto":"CTN","stem":"Enunciado...","opts":["A","B","C","D","E"],"ans":0,"comment":"opcional"}]',
  });
  a.append(
    criar(
      "div",
      {
        class: "card",
      },
      criar("b", {}, "Importar mais questões"),
      criar(
        "div",
        {
          class: "mut",
          style: "margin:4px 0 8px",
        },
        "Cole uma lista de questões em JSON (disc, assunto, stem, opts com 5 textos, ans com o índice 0 a 4 da correta). Ficam salvas neste navegador.",
      ),
      tb,
      criar(
        "button",
        {
          class: "b s",
          style: "margin-top:8px",
          onclick: () => {
            try {
              const x = JSON.parse(tb.value);
              if (!Array.isArray(x)) throw 0;
              const ex = JSON.parse(localStorage.getItem(CHAVE_QUESTOES_COLADAS) || "[]");
              let k = 0;
              for (const y of x) {
                if (
                  !y.stem ||
                  !Array.isArray(y.opts) ||
                  y.opts.length < 2 ||
                  !(y.ans >= 0 && y.ans < y.opts.length)
                )
                  continue;
                const q = {
                  cc: concursoId,
                  id: "imp-" + agora() + "-" + k++,
                  s: "Importada",
                  r: "Importada por você",
                  a: new Date().getFullYear(),
                  n: k,
                  d: y.disc || "Outras disciplinas",
                  do: y.disc || "Outras disciplinas",
                  e: 1,
                  as_: y.assunto || "Geral",
                  t: String(y.stem),
                  o: y.opts.map((t, i) => [String(t), i === y.ans ? 1 : 0]),
                  sh: 0,
                  c: y.comment || "",
                };
                ex.push(q);
                banco.push(q);
                porId.set(q.id, q);
              }
              localStorage.setItem(CHAVE_QUESTOES_COLADAS, JSON.stringify(ex));
              avisar(`${k} questões importadas.`);
              tb.value = "";
            } catch (e) {
              avisar("JSON inválido.");
            }
          },
        },
        "Importar",
      ),
    ),
  );
}

window.__voltar = () => {
  const m = document.querySelector(".modal");
  if (m) {
    m.fechar();
    return true;
  }
  const z = document.querySelector(".zoom");
  if (z) {
    z.remove();
    return true;
  }
  if (sessao.queue && sessao.mode !== "sim") {
    const t = sessao.tr ? "trilha" : sessao.volta;
    sessao = {};
    if (t) aba = t;
    desenharAbas();
    desenhar();
    return true;
  }
  if (sessao.queue || sessao.cq) {
    sessao = {};
    desenharAbas();
    desenhar();
    return true;
  }
  if (estadoRevisao.res) {
    estadoRevisao.res = null;
    desenhar();
    return true;
  }
  if (estadoEdital.on) {
    if (estadoEdital.disc) estadoEdital.disc = null;
    else estadoEdital.on = false;
    desenhar();
    return true;
  }
  if (estadoPareto.on && aba === "trilha") {
    estadoPareto.on = false;
    desenhar();
    return true;
  }
  if (aba !== "trilha") {
    aba = "trilha";
    sessao = {};
    desenharAbas();
    desenhar();
    return true;
  }
  return false;
};

iniciar();
