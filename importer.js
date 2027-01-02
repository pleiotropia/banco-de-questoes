/* Importador de PDFs do Estratégia Concursos (questões comentadas).
   Lê o PDF no próprio aparelho com pdf.js, reconstrói as linhas e extrai as questões. */
const Importer = (() => {
  const LIG = {
    ﬁ: "fi",
    ﬂ: "fl",
    ﬃ: "ffi",
    ﬄ: "ffl",
    ﬀ: "ff",
    ﬅ: "st",
    ﬆ: "st",
    "\u00a0": " ",
    "\u200b": "",
  };
  const fixLig = (s) => s.replace(/[ﬁﬂﬃﬄﬀﬅﬆ\u00a0\u200b]/g, (c) => LIG[c]);
  const clean = (s) => s.replace(/\s+/g, " ").trim();
  let pdfjsReady = null;
  function loadPdfjs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfjsReady) return pdfjsReady;
    pdfjsReady = new Promise((ok, err) => {
      const s = document.createElement("script");
      s.src = "pdf.min.js";
      s.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = "pdf.worker.min.js";
        ok(window.pdfjsLib);
      };
      s.onerror = () => err(new Error("Não consegui carregar o leitor de PDF."));
      document.head.appendChild(s);
    });
    return pdfjsReady;
  }

  /* ---------- PDF -> linhas ---------- */
  function median(a) {
    if (!a.length) return 0;
    const b = [...a].sort((x, y) => x - y);
    return b[b.length >> 1];
  }
  async function pageLines(page) {
    const tc = await page.getTextContent();
    const it = tc.items
      .filter((i) => i.str && i.str.trim() !== "")
      .map((i) => ({
        s: fixLig(i.str),
        x: i.transform[4],
        y: i.transform[5],
        w: i.width,
        h: i.height || Math.abs(i.transform[3]),
      }));
    if (!it.length) return [];
    const cw = median(it.filter((i) => i.s.length >= 4).map((i) => i.w / i.s.length)) || 4.5;
    it.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const i of it) {
      const r = rows[rows.length - 1];
      if (r && Math.abs(r.y - i.y) <= Math.max(2.5, i.h * 0.35)) r.it.push(i);
      else rows.push({ y: i.y, it: [i] });
    }
    const lines = rows.map((r) => {
      r.it.sort((a, b) => a.x - b.x);
      let t = "",
        end = null;
      for (const i of r.it) {
        if (end !== null) {
          const gap = i.x - end;
          t += gap > cw * 1.2 ? "  " : gap > cw * 0.15 && !/\s$/.test(t) ? " " : "";
        }
        t += i.s;
        end = i.x + i.w;
      }
      return { t, x: r.it[0].x, y: r.y, xr: end, h: median(r.it.map((i) => i.h)) };
    });
    // linhas em branco (para separar parágrafos), a partir do passo vertical típico
    const gaps = [];
    for (let k = 1; k < lines.length; k++) gaps.push(lines[k - 1].y - lines[k].y);
    const pitch = median(gaps.filter((g) => g > 3)) || 10.5;
    const out = [];
    lines.forEach((l, k) => {
      if (k > 0) {
        const g = lines[k - 1].y - l.y;
        const bl = Math.max(0, Math.round((2 * g) / pitch) - 2);
        for (let b = 0; b < bl; b++) out.push({ t: "", x: 0, blank: true });
      }
      out.push(l);
    });
    return out;
  }
  async function pdfToLines(file, onProg) {
    const lib = await loadPdfjs();
    const buf = await file.arrayBuffer();
    const pdf = await lib.getDocument({ data: buf }).promise;
    const L = [];
    L.pdf = pdf;
    for (let p = 1; p <= pdf.numPages; p++) {
      const pg = await pdf.getPage(p);
      const ls = await pageLines(pg);
      for (const l of ls) {
        l.p = p;
        L.push(l);
      }
      L.push({ t: "", x: 0, blank: true });
      if (onProg && p % 5 === 0) onProg(p, pdf.numPages);
      pg.cleanup();
    }
    return L;
  }
  // junta linhas de texto corrido e mantém a quebra (e o recuo) quando a linha anterior termina antes da margem: código, listas, tabelas
  function juntar(ls, qx) {
    const lim = qx + 0.8 * (596 - 2 * qx);
    let out = "",
      prev = null;
    const base = Math.min(...ls.filter((l) => l.t.trim()).map((l) => l.x));
    for (const l of ls) {
      const t = l.t.replace(/[\ue000-\uf8ff]/g, "").trim();
      if (!t || /^Texto de apoio$/.test(t)) continue;
      if (t === "Enunciado") {
        if (out) out += "\n";
        if (prev) prev = { xr: 0 };
        continue;
      }
      if (!prev) {
        out = t;
      } else if (prev.xr < lim) {
        const ind = Math.min(24, Math.max(0, Math.round((l.x - base) / 5)));
        out +=
          "\n" +
          (ind > 1 ? " ".repeat(ind) : "") +
          (l.xr < lim ? t.replace(/\s{3,}/g, "  ") : t.replace(/\s+/g, " "));
      } else out += " " + t.replace(/\s+/g, " ");
      prev = l;
    }
    return out.trim();
  }

  /* ---------- linhas -> questões ---------- */
  // rodapé: "<Disciplina> para <Órgão> (<Cargo>)   N/M"
  const FOOTG = /^\s*(\S.*?) para (\S.*?) \(([^()]+)\).*?\d+\/\d+\s*$/;
  /** Rodapé de curso avulso, sem "para <Órgão>"; preenchido em parseLines. */
  let rodapeAvulso = "";
  let rodapeSobra = ""; // segunda linha do rodapé, quando ele não cabe em uma
  const isFoot = (t) =>
    FOOTG.test(t) ||
    (rodapeSobra && clean(t) === rodapeSobra) ||
    (rodapeAvulso &&
      clean(t).startsWith(rodapeAvulso) &&
      /\d+\/\d+/.test(clean(t).slice(rodapeAvulso.length)));
  const QST = /^\s*Questão\s+(\d{5,})\s*(.*)$/;
  const OPT = /^\s*([A-E])\)\s*(.*)$/;
  const GAB = /^\s*Gabarito:\s*(.*)$/;
  const YEAR = /^\s*(19|20)\d\d\s{2,}\S/;
  function parseLines(L) {
    const full = L.map((l) => l.t).join("\n");
    const ct = new Map();
    rodapeAvulso = rodapeSobra = "";
    for (const l of L) {
      const m = l.t.match(FOOTG);
      if (m) {
        const k = [m[1], m[2], m[3]].map(clean).join("|");
        ct.set(k, (ct.get(k) || 0) + 1);
      }
    }
    const top = [...ct].sort((a, b) => b[1] - a[1])[0];
    let [disc, org, cargo] = top ? top[0].split("|") : ["", "", ""];
    let inteiro = top ? `${disc} para ${org} (${cargo})` : "";
    if (top) rodapeAvulso = `${disc} para ${org} (`;
    else {
      // cursos avulsos: rodapé só com o nome do curso e "N/M"
      const n = new Map();
      for (const l of L) {
        const m = l.t.match(/^\s*(\S.{8,140}?)\s+\d{1,4}\/\d{1,4}\s*$/);
        if (m) n.set(clean(m[1]), (n.get(clean(m[1])) || 0) + 1);
      }
      const [t, k] = [...n].sort((x, y) => y[1] - x[1])[0] || ["", 0];
      if (k >= 3) {
        inteiro = rodapeAvulso = t;
        disc = t.replace(/\s*\([^()]*\)?\s*$/, "");
        const m = t.match(/^(.+?) para (\S+) \(([^()]*)\)?$/);
        if (m) {
          [, disc, org, cargo] = m;
          if (!t.endsWith(")")) {
            const i = L.findIndex((l) => l.t.trim() && clean(l.t).startsWith(t)),
              r = i < 0 ? "" : clean((L.slice(i + 1).find((l) => l.t.trim()) || { t: "" }).t);
            if (/^[^()]{1,40}\)$/.test(r)) {
              rodapeSobra = r;
              cargo = clean(cargo + " " + r.slice(0, -1));
            }
          }
        }
      }
    }
    if (/^Direito (Tributário|Previdenciário)/.test(disc)) disc = "Direito Tributário e Previdenciário";
    disc = disc.replace(/^A (?=Sistema )/, "");
    // título do capítulo (capa)
    let cover = "";
    {
      let on = false,
        t = [];
      for (const l of L.slice(0, 120)) {
        if (/^\s*Capítulo\s+\d+/.test(l.t)) {
          on = true;
          continue;
        }
        if (on) {
          if (
            (disc && clean(l.t).startsWith(disc.slice(0, 18) + "") && / para /.test(l.t + " ")) ||
            / para (Receita|\S+ \()/.test(l.t) ||
            /^\s*Autor/.test(l.t)
          )
            break;
          if (l.t.trim()) t.push(l.t.trim());
        }
      }
      // o nome da matéria vem logo depois do título, às vezes quebrado em várias linhas
      for (let i = 1; i < t.length; i++) {
        const resto = clean(t.slice(i).join(" "));
        if (inteiro && (inteiro.startsWith(resto) || resto.startsWith(inteiro))) {
          t.length = i;
          break;
        }
      }
      cover = clean(t.join(" "));
    }
    // sem a capa de capítulo: o título e o número estão no alto de cada página
    let cpTopo = 0;
    if (!cover) {
      const n = new Map();
      for (const l of L) {
        const m = !l.blank && l.y > 780 && l.t.trim().match(/^(\d{1,3}\.\s+.{4,})$/);
        if (m) n.set(clean(m[1]), (n.get(clean(m[1])) || 0) + 1);
      }
      const f = [...n].sort((x, y) => y[1] - x[1])[0];
      const m = f && f[0].match(/^(\d+)\.\s+(?:Aula\s+\d+\s*[-–:]\s*)?(.+)$/);
      if (m) {
        cpTopo = +m[1];
        cover = m[2].slice(0, 90);
      }
    }
    const starts = [];
    L.forEach((l, k) => {
      if (QST.test(l.t)) starts.push(k);
    });
    const res = [];
    starts.forEach((k, si) => {
      let end = si + 1 < starts.length ? starts[si + 1] : L.length;
      const qx = L[k].x;
      for (let j = k + 1; j < end; j++) {
        const l = L[j];
        if (
          (l.t.trim() && l.x < qx - 5 && !l.blank && !isFoot(l.t)) ||
          /^(Referências e links deste capítulo|Denuncie a pirataria)$/.test(l.t.trim())
        ) {
          end = j;
          break;
        }
      }
      let blk = L.slice(k, end).filter(
        (l, i) => i === 0 || !(isFoot(l.t) || l.y > 790 || (l.x > qx + 200 && /^\s*\d+\.\s+\S/.test(l.t))),
      );
      while (blk.length && (!blk[blk.length - 1].t.trim() || YEAR.test(blk[blk.length - 1].t))) blk.pop();
      const m = blk[0].t.match(QST);
      const qid = m[1];
      let meta = m[2]
        .trim()
        .split(/\s{2,}/)
        .filter(Boolean);
      let body = blk.slice(1);
      if (!meta.length) {
        for (let b = 1; b < 4; b++) {
          if (k - b >= 0 && YEAR.test(L[k - b].t)) {
            meta = L[k - b].t
              .trim()
              .split(/\s{2,}/)
              .filter(Boolean);
            break;
          }
        }
      }
      const far = (l) => l.t.trim() && l.x > qx + 120;
      while (
        body.length > 1 &&
        (!body[0].t.trim() || far(body[0])) &&
        body.slice(0, 3).some((l) => l.t.trim())
      ) {
        if (body[0].t.trim())
          meta = meta.concat(
            body[0].t
              .trim()
              .split(/\s{2,}/)
              .filter(Boolean),
          );
        body = body.slice(1);
        if (body.length && body[0].t.trim() && !far(body[0])) break;
      }
      // resto do nome do cargo que quebrou de linha no cabeçalho da questão
      for (let g = 0; g < 3; g++) {
        const i = body.findIndex((l) => l.t.trim());
        if (
          i >= 0 &&
          body[i].x > qx + 60 &&
          /\([^()]*[A-Z]{2}[^()]*\)\s*$/.test(body[i].t) &&
          body[i].t.trim().length < 90 &&
          !OPT.test(body[i].t)
        ) {
          meta.push(body[i].t.trim());
          body = body.slice(i + 1);
        } else break;
      }
      const bt = body.map((l) => l.t);
      const gi = bt.findIndex((l) => GAB.test(l));
      if (gi < 0) return;
      const pl = body.slice(0, gi).filter((l) => !/^\s*Solução:\s*$/.test(l.t));
      const pre = pl.map((l) => l.t);
      const pos = [];
      for (const ch of "ABCDE") {
        let last = -1;
        pre.forEach((l, x) => {
          const o = l.match(OPT);
          if (o && o[1] === ch) last = x;
        });
        if (last >= 0) pos.push(last);
      }
      let stem, ops;
      if (pos.length >= 2) {
        stem = juntar(pl.slice(0, pos[0]), qx);
        ops = pos.map((p, x) =>
          juntar(
            [Object.assign({}, pl[p], { t: pre[p].match(OPT)[2], x: pl[p].x + 20 })].concat(
              pl.slice(p + 1, x + 1 < pos.length ? pos[x + 1] : pl.length),
            ),
            qx,
          ),
        );
      } else {
        stem = juntar(pl, qx);
        ops = ["Certo", "Errado"];
      }
      stem = stem
        .replace(/^Texto de apoio[^\n]{0,4}\n+/, "")
        .replace(/\n\s*Enunciado\s*\n+/, "\n\n")
        .trim();
      const gab = clean(bt[gi].match(GAB)[1]);
      const cm = bt.findIndex((l) => l.includes("Comentário do professor"));
      const comm = cm >= 0 ? body.slice(cm + 1) : [];
      const paras = [];
      let buf = [],
        blank = 0,
        pv = null;
      const lim = qx + 0.78 * (596 - 2 * qx);
      for (const l of comm) {
        if (!l.t.trim()) {
          blank++;
          continue;
        }
        const s = l.t.trim();
        const np =
          blank >= 2 ||
          (pv && pv.xr < lim) ||
          /^(A letra [A-E]|Letra [A-E]\b|Gabarito|Comentário|Item [IVX]+|Alternativa [A-E])/.test(s);
        if (np && buf.length) {
          paras.push(clean(buf.join(" ")));
          buf = [];
        }
        buf.push(s);
        blank = 0;
        pv = l;
      }
      if (buf.length) paras.push(clean(buf.join(" ")));
      res.push({
        qid,
        meta,
        stem,
        ops,
        gab,
        comm: fimCom(paras),
        pos: {
          ini: L[k],
          op: pos.map((x) => pl[x]),
          gab: body.slice(0, gi).find((l) => /^\s*Solução:\s*$/.test(l.t)) || body[gi],
          com: cm >= 0 ? body[cm] : null,
          fim: end < L.length ? L.slice(end).find((l) => l.t.trim()) : null,
        },
      });
    });
    res.push(...lerDoProfessor(L));
    let cp = cpTopo;
    for (const l of cp ? [] : L.slice(0, 40)) {
      const m = l.t.match(/^\s*Capítulo\s+(\d+)/);
      if (m) {
        cp = +m[1];
        break;
      }
    }
    if (!cp) {
      const f = L.find((l) => l.t.trim());
      const m = f && f.t.trim().match(/^(\d+)\.\s/);
      if (m) cp = +m[1];
    }
    return { disc, org, cargo, cover, cp, qs: res };
  }

  /* ---------- questões que o professor escreve no meio da aula ---------- */
  // "12. (FGV/TCE-PI/2025) Enunciado… a) … e) … Comentários: … Gabarito: C". Na dúvida, a questão fica de fora.
  const NOMES =
    "CEBRASPE|CESPE|FGV|FCC|ESAF|VUNESP|CESGRANRIO|QUADRIX|IBFC|IADES|CONSULPLAN|FUNDATEC|AOCP|INSTITUTO|IDECAN|FEPESE|CPCON|SELECON|AVANÇA|FUNDEP|FUNCAB|CONSULTEC|IBADE|OBJETIVA|LEGALLE|FAURGS|FADESP|UFPR|NC-UFPR|UPENET|COPEVE|IESES|CETREDE|FUMARC";
  const INEDITA = "PROF\\.?[^)/]{3,60}\\/\\s*IN[ÉE]DITA";
  // com número ("12. (FGV/2025)") ou, dentro dos quadros de prática, só o parêntese ("(FGV/2025)")
  const INICIO = new RegExp(
    "^\\s*(?:(?:Questão\\s+)?\\d{1,3}\\s*[.)–-]?\\s*-?\\s*\\(?|\\()\\s*(?:(?:" +
      NOMES +
      ")\\b|" +
      INEDITA +
      ")",
    "i",
  );
  const COMENTARIO = /^\s*coment[áa]rios?(\s+do\s+professor)?\s*[:.]?\s*$/i;
  const GABARITO =
    /^\s*(?:(?:portanto|logo|assim|dessa forma|desse modo),?\s+)?(?:o\s+)?(?:nosso\s+)?gabarito\b/i;
  const ALTERNATIVA = /^\s*\(?\s*([A-Ea-e])\s*[).]\s*(.*)$/;
  const CERTO_ERRADO =
    /^\s*(\(\s*\)\s*)?(certo|errado|c\s*[-–]\s*certo|e\s*[-–]\s*errado)(\s*\(\s*\))?(\s+(\(\s*\)\s*)?errado(\s*\(\s*\))?)?\s*[.;]?\s*$/i;
  /** A letra (ou C/E) escrita na linha do gabarito; "" quando não dá para ter certeza. */
  function letraDoGabarito(t, multipla) {
    let r = clean(t).replace(/^.*?gabarito/i, "");
    if (/anulad|alterad|preliminar/i.test(r)) return "";
    r = r.replace(
      /^[\s:.,–-]*(portanto|assim|logo)?[\s:.,–-]*(da questão|preliminar|definitivo|oficial)?[\s:.,–-]*(é|foi)?\s*(a|o|item|assertiva)?\s*(?=letra|alternativa|opção|certo|errado|corret|incorret|[“"'(]|[A-E]\b|:)/i,
      "",
    );
    r = r.replace(/^[\s:.,–-]*((a\s+)?(letra|alternativa|opção))?[\s:.,–\-“”"'(]*/i, "");
    if (multipla) {
      const m = r.match(/^([A-E])(?=$|[\s.,;:)”"'])/i);
      return m && r.length < 40 ? m[1].toUpperCase() : "";
    }
    if (/^(certo|certa|correto|correta|c)(?=$|[\s.,;:)”"'])/i.test(r)) return "C";
    if (/^(errado|errada|incorreto|incorreta|e)(?=$|[\s.,;:)”"'])/i.test(r)) return "E";
    return "";
  }
  /** O comentário aponta outra resposta? */
  function contradiz(com, g, multipla, enunciado) {
    if (multipla) {
      if (/incorret|errad|exce[tç]|falsa|n[ãa]o /i.test(enunciado.slice(-260))) return false;
      const c = [
        ...com.matchAll(
          /(?:letra|alternativa|op[çc][ãa]o)\s*[“"'(]?([A-E])[”"')]?\s*(?:est[áa]|é|:|[-–])?\s*(?:a\s+)?(corret|cert)[ao]/gi,
        ),
      ].map((m) => m[1].toUpperCase());
      return c.length > 0 && !c.includes(g);
    }
    const ini = com.slice(0, 90);
    if (
      /^\W*(o\s+|a\s+)?(item|quest[ãa]o|assertiva|afirma\S+|enunciado)?\s*(est[áa]\s+)?(errad|incorret|fals)[oa]\b/i.test(
        ini,
      )
    )
      return g !== "E";
    if (
      /^\W*(o\s+|a\s+)?(item|quest[ãa]o|assertiva|afirma\S+|enunciado)?\s*(est[áa]\s+)?(cert|corret|perfeit|exat)[oa]\b/i.test(
        ini,
      )
    )
      return g !== "C";
    return false;
  }
  /** Número estável feito do texto, para a mesma questão ter sempre o mesmo id. */
  function impressao(t) {
    let a = 0x811c9dc5,
      b = 0x1b873593;
    for (const c of t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")) {
      const k = c.codePointAt(0);
      a = Math.imul(a ^ k, 0x01000193) >>> 0;
      b = Math.imul(b ^ k, 0x5bd1e995) >>> 0;
    }
    return "p" + a.toString(36) + b.toString(36);
  }
  /** Fração ou expoente que o PDF separou em linhas soltas: o enunciado ficaria errado. */
  const formulaQuebrada = (t) =>
    /\n\s*[^\p{L}\n]{1,4}(?=\n|$)/u.test(t) ||
    /^\s*[^\p{L}\n]{0,4}\n/u.test(t) ||
    /\n\s*[a-zA-Z]\s*(?=\n|$)/.test(t);
  /** Linha justificada chega com dois espaços entre as palavras. */
  const semEspacoDuplo = (l) => {
    const n = (l.t.trim().match(/ {2,}/g) || []).length,
      w = (l.t.trim().match(/\S+/g) || []).length;
    return n > 1 && n >= (w - 1) * 0.5 && w > 4 ? Object.assign({}, l, { t: l.t.replace(/ {2,}/g, " ") }) : l;
  };
  /** O enunciado fala de tabela, gráfico ou dados que não vieram junto? */
  function faltaMaterial(q, stem) {
    if (q.im && q.im.length) return false;
    const linhas = (stem.match(/\n[^\n]*\d/g) || []).length;
    if (
      linhas < 3 &&
      /\btabela|gráfico|\bfigura|\bquadro\b|diagrama|histograma|(fluxo|informações|dados|valores|saldos|contas)[^.\n]{0,40}(a seguir|abaixo|seguintes?)|seguintes? (informações|dados|valores|saldos|contas|fluxo|balan)/i.test(
        stem,
      )
    )
      return true;
    return !/\d/.test(stem) && q.ops.length > 2 && q.ops.every((o) => /^[R$\s\d.,;:%()+−–-]+$/.test(o));
  }
  function lerDoProfessor(L) {
    const ini = [],
      out = [];
    L.forEach((l, k) => {
      if (l.blank || !INICIO.test(l.t) || l.y > 790) return;
      if (/\b(19|20)\d\d\b/.test(l.t + " " + (L[k + 1] ? L[k + 1].t : ""))) ini.push(k);
    });
    ini.forEach((k, n) => {
      let fim = n + 1 < ini.length ? ini[n + 1] : L.length;
      for (let j = k + 1; j < fim; j++) if (QST.test(L[j].t)) fim = j;
      const b = L.slice(k, fim)
        .filter((l) => l.t.trim() && !isFoot(l.t) && !(l.y > 790) && !/^\s*#\S+#\s*$/.test(l.t))
        .map(semEspacoDuplo);
      const ic = b.findIndex((l) => COMENTARIO.test(l.t));
      if (ic < 1) return;
      const ig = b.findIndex((l, i) => i > ic && GABARITO.test(l.t));
      if (ig < 0 || ig - ic > 140) return;
      // cabeçalho: até o parêntese que fecha depois do ano, ou a linha inteira
      let q = b.slice(0, ic);
      const cab0 = q[0].t
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^(Questão\s+)?\d{1,3}\s*[.)–-]?\s*-?\s*(?=\D)/i, "");
      // o cabeçalho pode ocupar até três linhas e ter parênteses dentro: "(CEBRASPE (CESPE)/APO (MPO)/2024)"
      const fecha = (t) => {
        let n = 0;
        for (let i = 0; i < t.length; i++) {
          if (t[i] === "(") n++;
          else if (t[i] === ")" && --n === 0) return i;
        }
        return -1;
      };
      let junto = cab0,
        usadas = 1;
      const incompleto = () =>
        !/\b(19|20)\d\d\b/.test(junto) || (junto[0] === "(" && fecha(junto) < 0 && junto.length < 260);
      while (incompleto() && usadas < 3 && q[usadas])
        junto += " " + q[usadas++].t.replace(/\s+/g, " ").trim();
      const ma = [...junto.matchAll(/\b(19|20)\d\d\b/g)][0];
      if (!ma || ma.index > 170) return;
      let corte = junto.length;
      const par0 = junto[0] === "(" ? fecha(junto) : -1,
        f = par0 > ma.index ? par0 : junto.indexOf(")", ma.index);
      // sem parêntese de abertura também vale: "FGV / CGM Cuiabá / 2025) Enunciado"
      if (
        f >= 0 &&
        (f === par0 || f - ma.index < 60) &&
        (junto[0] === "(" || !junto.slice(ma.index, f).includes("("))
      )
        corte = f + 1;
      else {
        const pt = junto.slice(ma.index).search(/\.\s+[A-ZÀ-Ý“"]/);
        if (pt >= 0) corte = ma.index + pt + 1;
        else if (junto.length - ma.index > 90) return;
      }
      const cab = junto
          .slice(0, corte)
          .replace(/^\(/, "")
          .replace(/[).\s]+$/, ""),
        resto = junto.slice(corte).replace(/^[\s–.:-]+/, "");
      q = (resto ? [Object.assign({}, q[usadas - 1], { t: resto })] : []).concat(q.slice(usadas));
      if (!q.length) return;
      const qx = Math.min(...q.map((l) => l.x));
      // alternativas: a última sequência a, b, c, d (e)
      let pos = [];
      for (let i = q.length - 1; i >= 0 && !pos.length; i--) {
        const m = q[i].t.match(ALTERNATIVA);
        if (!m || m[1].toUpperCase() !== "A") continue;
        const p = [i];
        for (let j = i + 1; j < q.length && p.length < 5; j++) {
          const x = q[j].t.match(ALTERNATIVA);
          if (x && x[1].toUpperCase() === "ABCDE"[p.length]) p.push(j);
        }
        if (p.length >= 4) pos = p;
        else if (p.length > 1) return;
      }
      let stem,
        ops,
        multipla = pos.length > 0;
      if (multipla) {
        stem = juntar(q.slice(0, pos[0]), qx);
        ops = pos.map((p, x) =>
          juntar(
            [Object.assign({}, q[p], { t: q[p].t.match(ALTERNATIVA)[2] })].concat(
              q.slice(p + 1, x + 1 < pos.length ? pos[x + 1] : q.length),
            ),
            qx,
          ),
        );
      } else {
        stem = juntar(
          q.filter((l) => !CERTO_ERRADO.test(l.t)),
          qx,
        );
        ops = ["Certo", "Errado"];
      }
      const gab = letraDoGabarito(b[ig].t, multipla);
      if (!multipla) {
        const porExtenso = /cert[oa]|errad[oa]|corret[oa]/i.test(b[ig].t),
          temOpcoes = q.some((l) => CERTO_ERRADO.test(l.t)),
          deJulgar = /cespe|cebraspe|quadrix/i.test(cab);
        if (!porExtenso && !temOpcoes && !deJulgar) return;
        if (/assinale|(op[çc][ãa]o|alternativa) (in)?corret|correto afirmar que\s*:?$/i.test(stem)) return;
      }
      // expoente jogado para o fim da linha ou fórmula que virou imagem no meio da frase
      if (/[a-zà-ú=]\s+\d{1,2}\n/.test(stem) || /[a-zà-úA-Z0-9]\s+,(\s|$)/.test(stem)) return;
      if (
        !multipla &&
        stem.length < 300 &&
        /\b(no período|referid[oa]s?|mencionad[oa]s?|nessa situação|em questão|(essa|a) empresa)\b/i.test(
          stem,
        )
      )
        return;
      if (/^[a-zà-ú]/.test(stem) || [stem, ...ops].some(formulaQuebrada)) return;
      if (!gab || (multipla && "ABCDE".indexOf(gab) >= ops.length)) return;
      // depende de um texto que ficou antes da questão
      if (
        stem.length < 420 &&
        /\btexto\b|precedente|acima|anterior(es)?\b/i.test(stem) &&
        !/[“"][^”"]{40,}/.test(stem)
      )
        return;
      if (stem.length < 30) return;
      const par = [];
      let buf = [],
        pv = null;
      for (const l of b.slice(ic + 1, ig)) {
        const s = l.t.trim();
        if (
          buf.length &&
          ((pv && pv.xr < qx + 0.78 * (596 - 2 * qx)) ||
            /^(\(?[A-Ea-e]\)|A letra|Letra [A-E]|Item [IVX]+|Alternativa)/.test(s))
        ) {
          par.push(clean(buf.join(" ")));
          buf = [];
        }
        buf.push(s);
        pv = l;
      }
      if (buf.length) par.push(clean(buf.join(" ")));
      const comm = par.join("\n");
      if (contradiz(comm, gab, multipla, stem)) return;
      const inedita = new RegExp(INEDITA, "i").test(cab);
      const nome = inedita
          ? "Inédita"
          : cab.match(new RegExp(NOMES, "i"))[0].toUpperCase().replace("CESPE", "CEBRASPE"),
        cargo = inedita
          ? ""
          : clean(
              cab
                .replace(ma[0], "")
                .replace(/CEBRASPE\s*(\(CESPE\)|\/\s*CESPE)|CESPE\s*(\(CEBRASPE\)|\/\s*CEBRASPE)/i, "")
                .replace(
                  /^\s*(CEBRASPE|CESPE|FGV|FCC|ESAF|VUNESP|CESGRANRIO|QUADRIX|IBFC|IADES|FUNDATEC|IDECAN|FEPESE)\b/i,
                  "",
                )
                .replace(/\s*[/–-]\s*(?=[/–-]|$)/g, "")
                .replace(/^[\s/–.,-]+|[\s/–.,-]+$/g, ""),
            );
      out.push({
        qid: impressao(stem + ops.join("|")),
        meta: [ma[0], nome, cargo].filter(Boolean),
        prof: 1,
        stem,
        ops,
        gab: multipla ? gab + ")" : gab === "C" ? "Certo" : "Errado",
        comm,
        pos: { ini: L[k], op: pos.map((x) => q[x]), gab: b[ic], com: b[ic], fim: b[ig] },
      });
    });
    return out;
  }

  // depois do "Gabarito: X" que fecha o comentário só vem sobra de teoria
  function fimCom(p) {
    let i = -1;
    p.forEach((l, k) => {
      if (/^((Portanto|Logo|Assim),?\s+)?(o\s+)?gabarito\b/i.test(l) && l.length < 60) i = k;
    });
    if (i > 0 && i < p.length - 1 && p.slice(i + 1).join(" ").length < 200) p = p.slice(0, i + 1);
    return p.join("\n");
  }

  /* ---------- figuras ---------- */
  const mul = (m, n) => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  async function caixas(page) {
    const O = window.pdfjsLib.OPS,
      ol = await page.getOperatorList();
    let m = [1, 0, 0, 1, 0, 0];
    const st = [],
      r = [];
    ol.fnArray.forEach((f, i) => {
      const a = ol.argsArray[i];
      if (f === O.save) st.push(m);
      else if (f === O.restore) m = st.pop() || m;
      else if (f === O.transform) m = mul(m, a);
      else if (f === O.paintFormXObjectBegin) {
        st.push(m);
        if (a && a[0]) m = mul(m, a[0]);
      } else if (f === O.paintFormXObjectEnd) m = st.pop() || m;
      else if (
        f === O.paintImageXObject ||
        f === O.paintInlineImageXObject ||
        f === O.paintJpegXObject ||
        f === O.paintImageMaskXObject
      ) {
        const xs = [m[4], m[4] + m[0], m[4] + m[2], m[4] + m[0] + m[2]],
          ys = [m[5], m[5] + m[1], m[5] + m[3], m[5] + m[1] + m[3]];
        r.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
      }
    });
    // fora: cabeçalho, fundo de página inteira; junta as que se sobrepõem
    let b = r.filter(
        (q) => q[1] < 780 && q[3] > 35 && q[3] - q[1] < 640 && q[2] - q[0] >= 14 && q[3] - q[1] >= 8,
      ),
      ch = true;
    while (ch) {
      ch = false;
      out: for (let i = 0; i < b.length; i++)
        for (let j = i + 1; j < b.length; j++) {
          const p = b[i],
            q = b[j];
          if (p[0] <= q[2] + 1 && q[0] <= p[2] + 1 && p[1] <= q[3] + 1 && q[1] <= p[3] + 1) {
            b[i] = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])];
            b.splice(j, 1);
            ch = true;
            break out;
          }
        }
    }
    return b.sort((p, q) => q[3] - p[3]);
  }
  async function figuras(L, qs, onProg) {
    const pdf = L.pdf,
      cx = new Map(),
      want = new Map();
    // chave de posição: página crescente, y decrescente
    const K = (p, y) => p * 2000 + (1000 - y);
    const kl = (l) => K(l.p, l.y);
    const pg = async (p) => {
      if (!cx.has(p)) {
        const g = await pdf.getPage(p);
        cx.set(p, await caixas(g));
        g.cleanup();
      }
      return cx.get(p);
    };
    let n = 0;
    for (const q of qs) {
      const o = q.pos;
      q.im = [];
      q.oi = q.ops.map(() => []);
      q.ic = [];
      const a = kl(o.ini),
        g = kl(o.gab),
        c = o.com ? kl(o.com) : g,
        f = o.fim ? kl(o.fim) : K(o.gab.p + 1, 0);
      const last = Math.min(pdf.numPages, o.fim ? o.fim.p : o.gab.p + 1);
      for (let p = o.ini.p; p <= last; p++)
        for (const b of await pg(p)) {
          const mid = K(p, (b[1] + b[3]) / 2);
          if (mid <= a || mid >= f) continue;
          const w = b[2] - b[0],
            h = b[3] - b[1];
          let dest = null;
          if (mid < g) {
            let t = -1;
            o.op.forEach((l, i) => {
              if (kl(l) < K(p, b[1])) t = i;
            });
            dest = t < 0 ? q.im : q.oi[t];
          } else if (mid > c && w >= 60 && h >= 24) dest = q.ic;
          if (dest) {
            const it = { p, b };
            dest.push(it);
            if (!want.has(p)) want.set(p, []);
            want.get(p).push(it);
          }
        }
      if (onProg && ++n % 20 === 0) onProg(o.ini.p, pdf.numPages);
    }
    const E = 1.7;
    for (const [p, l] of want) {
      const g = await pdf.getPage(p),
        v = g.getViewport({ scale: E }),
        cv = document.createElement("canvas");
      cv.width = v.width;
      cv.height = v.height;
      await g.render({ canvasContext: cv.getContext("2d"), viewport: v }).promise;
      for (const it of l) {
        const [x0, y0, x1, y1] = it.b,
          X = Math.max(0, x0 * E - 3),
          Y = Math.max(0, v.height - y1 * E - 3),
          W = Math.min(cv.width - X, (x1 - x0) * E + 6),
          H = Math.min(cv.height - Y, (y1 - y0) * E + 6);
        const c2 = document.createElement("canvas");
        c2.width = W;
        c2.height = H;
        c2.getContext("2d").drawImage(cv, X, Y, W, H, 0, 0, W, H);
        it.u = c2.toDataURL("image/webp", 0.6);
      }
      g.cleanup();
      cv.width = cv.height = 0;
    }
    for (const q of qs) {
      q.im = q.im.map((i) => i.u);
      q.oi = q.oi.map((x) => x.map((i) => i.u));
      q.ic = q.ic.map((i) => i.u);
      delete q.pos;
    }
  }

  /* ---------- questão -> registro do banco ---------- */
  const BANCAS =
    /^(FGV|ESAF|CESPE.*|CEBRASPE|FCC|CESGRANRIO|QUADRIX|VUNESP|IBFC|IADES|IDECAN|FUNDATEC|FUNCAB|FEPESE|AOCP|Instituto AOCP|CONSULPLAN|Instituto Consulplan|COPS UEL|NC UFPR|UFPR|FAURGS|SELECON|OBJETIVA.*|FUMARC|LEGALLE|AVANÇA SP|IBADE|CS UFG|COMPERVE.*|FADESP|UECE|CETREDE|FUNRIO|MPE SC|FURB|IESES|INAZ.*|GUALIMP|AMEOSC|OMNI|UNIFIL|ITAME|FACET|COSEAC.*|UPENET.*|FUNDEP.*|CKM|NUCEPE.*|IF ?\w+|ADM&TEC|IVIN|EDUCA.*|FAFIPA|FAPEC|FUNDEPES|Instituto \w+)$/i;
  function rot(meta) {
    const m = meta.filter((x) => x !== "Inédita" && x !== "Questão Adaptada");
    const ano = m.find((x) => /^(19|20)\d\d$/.test(x));
    if (meta.some((x) => /Adaptada/.test(x)))
      return [("Questão adaptada (Estratégia) " + (ano || "")).trim(), +ano || 0, "Estratégia"];
    if (meta.some((x) => /Inédita/.test(x))) return ["Inédita Estratégia", +ano || 2026, "Estratégia"];
    const rest = m.filter((x) => x !== ano);
    if (!rest.length) return [("Estratégia " + (ano || "")).trim(), +ano || 0, "Outras"];
    let banca =
      rest.find((x) => BANCAS.test(x)) || (ano && rest.length >= 3 && m.indexOf(ano) === 0 ? rest[0] : "");
    const l = rest.filter((x) => x !== banca),
      cargo = l.length ? l[l.length - 1] : "";
    if (/^CESPE|^CEBRASPE/i.test(banca)) banca = "CEBRASPE";
    if (/^quadrix$/i.test(banca)) banca = "Quadrix";
    return [
      ([banca, ano].filter(Boolean).join(" ") + (cargo ? (banca || ano ? " · " : "") + cargo : ""))
        .trim()
        .slice(0, 120),
      +ano || 0,
      banca || "Outras",
    ];
  }
  function toRecords(parsed, fonte) {
    const out = [],
      seen = new Set();
    for (const q of parsed.qs) {
      if (seen.has(q.qid)) continue;
      const g = q.gab.trim();
      let idx = null;
      if (q.ops.length === 2 && q.ops[0] === "Certo") idx = /^cert/i.test(g) ? 0 : /^err/i.test(g) ? 1 : null;
      else {
        const mm = g.match(/^([A-E])\)/);
        if (mm) idx = "ABCDE".indexOf(mm[1]);
      }
      const an = /anulad/i.test(g) ? 1 : 0;
      if (idx === null && !an) continue;
      let stem = q.stem.replace(/^(\d+\.\s*)?Prof\. [^/]+(\/[^/]+?)*?\/\d{4}\s+/, "");
      if (stem.length < 16 && !(q.im && q.im.length)) continue;
      if (q.ops.length === 2 && q.ops[0] === "Certo" && !/julgue/i.test(stem))
        stem = "Julgue o item a seguir: " + stem;
      if (q.prof && faltaMaterial(q, stem)) continue;
      seen.add(q.qid);
      const [r, a, bc] = rot(q.meta);
      const fg = {};
      if (q.im && q.im.length) fg.im = q.im;
      if (q.oi && q.oi.some((x) => x.length)) fg.oi = q.oi;
      if (q.ic && q.ic.length) fg.ic = q.ic;
      out.push({
        id: "pdf-" + q.qid,
        s: "Importada",
        r: r,
        a: a,
        b: bc,
        n: 0,
        d: parsed.disc || "Outras disciplinas",
        do: parsed.cover || "",
        e: 1,
        as_: parsed.cover || "Geral",
        t: stem,
        o: q.ops.map((t, i) => [t, i === idx ? 1 : 0]),
        sh: 0,
        c: q.comm.replace(/\n?Gabarito:[^\n]*$/, "").trim(),
        u: "",
        g: "",
        an: an,
        ...(q.prof ? { pf: 1 } : {}),
        ...fg,
      });
    }
    return out;
  }
  /** Texto corrido de cada página, para os formatos que não dependem da posição das linhas. */
  async function textoDasPaginas(pdf, onProg) {
    const paginas = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const pg = await pdf.getPage(p);
      const tc = await pg.getTextContent();
      paginas.push(fixLig(tc.items.map((i) => i.str).join(" ")).replace(/\s+/g, " ").trim());
      if (onProg && p % 5 === 0) onProg(p, pdf.numPages);
      pg.cleanup();
    }
    return paginas;
  }
  /** PDFs do Gran Cursos têm outro formato (gabarito em lista separada). Devolve null se o arquivo não for um deles. */
  async function importarGran(file, onProg) {
    const lib = await loadPdfjs();
    const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    try {
      // o endereço do Gran está no topo das páginas de conteúdo (a capa e a página de créditos não o trazem)
      let ehGran = false;
      for (const n of [3, Math.ceil(pdf.numPages / 2)]) {
        const amostra = await (await pdf.getPage(Math.min(n, pdf.numPages))).getTextContent();
        ehGran = ehGran || ImporterGran.ehGran(amostra.items.map((i) => i.str).join(" "));
      }
      if (!ehGran) return null;
      const r = ImporterGran.ler(await textoDasPaginas(pdf, onProg), file.name);
      if (!r.recs.length) return null;
      if (r.descartadas.length) console.warn("Gran: questões descartadas", r.descartadas);
      return { disc: r.disc, cover: "", org: "", cargo: "", cp: 0, found: r.found, recs: r.recs, descartadas: r.descartadas };
    } finally {
      await pdf.destroy();
    }
  }
  async function importFile(file, onProg) {
    const gran = await importarGran(file, onProg);
    if (gran) return gran;
    const L = await pdfToLines(file, onProg);
    const p = parseLines(L);
    try {
      await figuras(L, p.qs, onProg);
    } catch (e) {
      console.warn("figuras", e);
    }
    await L.pdf.destroy();
    return {
      disc: p.disc,
      cover: p.cover,
      org: p.org,
      cargo: p.cargo,
      cp: p.cp,
      found: p.qs.length,
      recs: toRecords(p),
    };
  }
  return { importFile, figuras, parseLines, toRecords, pdfToLines };
})();
