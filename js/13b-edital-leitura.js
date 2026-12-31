/*
 * Leitura do edital: separa matérias e tópicos de um texto e liga os capítulos do banco a eles.
 * Só calcula (texto entra, estrutura sai); a tela e a gravação ficam em 14-edital.js. Por isso tem testes.
 */
"use strict";


/** Minúsculas e sem acento. */
const semAcento = (t) =>
  String(t)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Palavras ignoradas na comparação. */
const PALAVRAS_COMUNS = new Set(
  "a o e as os de da do das dos em no na nos nas para por com sem ao aos um uma ou que se sobre entre lei leis decreto parte partes nocoes noções conceito conceitos geral gerais basico basicos introducao introdutorios topicos aspectos principais outros outras demais tipos regras questoes prova federal nº n apostila"
    .split(" ")
    .map(semAcento),
);

/** Palavras relevantes de um texto, reduzidas ao começo para juntar singular e plural. */
const palavrasChave = (t) => [
  ...new Set(
    semAcento(t)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1 && !PALAVRAS_COMUNS.has(w))
      .map((w) =>
        /^\d+$/.test(w)
          ? w
          : w
              .replace(/(oes|aes|aos)$/, "ao")
              .replace(/s$/, "")
              .slice(0, 8),
      ),
  ),
];

/** Letras maiúsculas, para as expressões regulares. */
const MAIUSCULAS = "A-ZÀ-ÖØ-Þ";

/** Cabeçalhos e rodapés: linhas que se repetem no começo ou no fim de boa parte das páginas. */
function linhasDeCabecalho(L) {
  const paginas = new Map(),
    n = new Map();
  for (const l of L) {
    if (!paginas.has(l.p)) paginas.set(l.p, []);
    paginas.get(l.p).push(l.t.replace(/\s+/g, " ").replace(/\d+/g, "#").trim());
  }
  for (const l of paginas.values())
    new Set([...l.slice(0, 4), ...l.slice(-4)]).forEach((t) => t && n.set(t, (n.get(t) || 0) + 1));
  return new Set([...n].filter(([, v]) => v >= 3 && v >= paginas.size * 0.4).map(([t]) => t));
}

/** Palavras que levam hífen mesmo quando a linha quebra: "político-", "sintático-". */
const COM_HIFEN = /(?:[iíáóú]c|iv|ári|sóci)o-$/i;

/** Junta as linhas do PDF em um texto, sem números de página nem cabeçalhos. */
function linhasParaTexto(L) {
  const cab = linhasDeCabecalho(L);
  let t = "";
  for (const l of L) {
    const s = l.t.replace(/\s+/g, " ").trim();
    if (!s || cab.has(s.replace(/\d+/g, "#"))) continue;
    if (/^(página\s*)?\d{1,3}(\s*(de|\/)\s*\d{1,3})?$/i.test(s)) continue;
    if (/[a-zà-ú]-$/.test(t) && /^[a-zà-ú]/.test(s)) t = (COM_HIFEN.test(t) ? t : t.slice(0, -1)) + s;
    else t += (t ? "\n" : "") + s;
  }
  return t;
}

// "1 Tema. 1.1 Sub. 2 Outro" ou "1. Tema. 1.1. Sub. 2. Outro": segue a contagem do primeiro nível
/** Separa '1 Tema. 1.1 Sub. 2 Outro' seguindo a contagem 1, 2, 3. */
function separarTopicos(tx, pre) {
  const out = [];
  let pos = 0,
    n = 1,
    ini = -1;
  const p = pre ? pre.replace(/\./g, "\\.") + "\\." : "";
  for (;;) {
    const rx = new RegExp(
      "(?:^|[^\\d.,ºª°/§\\w])(" + p + n + ')(?:\\.(?!\\d)|\\)|\\s*[-–])?\\s+(?=["' + MAIUSCULAS + "“‘(])",
      "g",
    );
    rx.lastIndex = pos;
    let m;
    while ((m = rx.exec(tx))) {
      const antes = tx.slice(Math.max(0, m.index - 14), m.index + 1);
      if (
        /(\bn[º°.o]*|\blei|\bart\.?|\bitem|\bCPC|\bNBC TG|\bdecreto|\bparte|\bmódulo|\banexo)\s*$/i.test(
          antes,
        )
      ) {
        continue;
      }
      break;
    }
    if (!m) break;
    const i = m.index + m[0].length;
    if (ini >= 0) out.push(tx.slice(ini, m.index + 1));
    ini = i;
    pos = i;
    n++;
    if (n > 80) break;
  }
  if (ini >= 0) out.push(tx.slice(ini));
  return out
    .map((x, k) => {
      x = x.replace(/\s+/g, " ").trim();
      const num = (pre ? pre + "." : "") + (k + 1);
      const sub = x.search(new RegExp("\\s" + num.replace(/\./g, "\\.") + "\\.1\\.?\\s"));
      let t = (sub > 0 ? x.slice(0, sub) : x).trim();
      if (t.length > 110) {
        const f = t.slice(20).search(/[.;:](\s|$)/);
        t = f >= 0 && f < 110 ? t.slice(0, 20 + f) : t.slice(0, 105).replace(/\s+\S*$/, "") + "…";
      }
      return {
        num,
        t: t.replace(/[.;:,\s]+$/, ""),
        tx: x,
      };
    })
    .filter((o) => o.t.length > 2);
}

/** Acha as matérias do conteúdo programático e os tópicos de cada uma. */
function lerEdital(tx) {
  // só o conteúdo programático, quando dá para achar
  const marcas = [
    ...tx.matchAll(
      /conte[úu]dos?\s+program[áa]ticos?|objetos\s+de\s+avalia[çc][ãa]o|conhecimentos\s+espec[íi]ficos/gi,
    ),
  ].map((m) => m.index);
  const cab = new RegExp(
    "(^|\\n|[.;]\\s+|\\s(?=[" +
      MAIUSCULAS +
      "]{4}))((?:[" +
      MAIUSCULAS +
      '][^\\n.:;]{2,95}?))\\s*[:.]?\\s*\\n?\\s*(?=1(?:\\.(?!\\d)|\\)|\\s*[-–])?\\s+["' +
      MAIUSCULAS +
      "“])",
    "g",
  );
  const hs = [];
  let m;
  while ((m = cab.exec(tx))) {
    let n = m[2].replace(/\s+/g, " ").trim();
    const i = m.index + m[1].length;
    cab.lastIndex = m.index + m[0].length;
    n = n.replace(/^.*?(CONHECIMENTOS (?:BÁSICOS|ESPECÍFICOS|GERAIS))\s+/, "");
    const dp = /:\s*\n?\s*$/.test(tx.slice(i, m.index + m[0].length)),
      mai = n === n.toUpperCase(),
      linha = /\n/.test(m[1]) || i === 0;
    if (
      !/[a-zà-ú]{3}|[A-ZÀ-Ú]{4}/.test(n) ||
      /^(art|item|lei|anexo|tabela|quadro|etapa|fase|cap[íi]tulo|cargo)\b/i.test(n) ||
      n.split(" ").length > 14
    )
      continue;
    if (!(dp || mai || linha)) continue;
    hs.push({
      n,
      i,
      f: m.index + m[0].length,
    });
  }
  const res = [];
  hs.forEach((x, k) => {
    const corpo = tx
      .slice(x.f, k + 1 < hs.length ? hs[k + 1].i : Math.min(tx.length, x.f + 30000))
      // título do próximo bloco ("CONHECIMENTOS ESPECÍFICOS") ou do anexo seguinte, que não é do último tópico
      .replace(new RegExp("\\n(?:ANEXO\\b[\\s\\S]*|(?:[\\d.]+\\s*)?[" + MAIUSCULAS + "\\s–-]{8,})$"), "");
    const top = separarTopicos(corpo);
    if (top.length < 2) return;
    if (marcas.length && x.i < marcas[0]) return;
    // último cargo/área citado em maiúsculas antes da matéria
    const ant = tx.slice(Math.max(0, x.i - 60000), x.i),
      cg = [
        ...ant.matchAll(
          /(?:^|\n)[^\n]{0,30}?((?:CARGOS?|AUDITOR|ANALISTA|T[ÉE]CNICO|ESPECIALISTA|AGENTE|M[ÓO]DULO|[ÁA]REA|ORIENTA[ÇC][ÃA]O|CONHECIMENTOS)[^\n]{0,90})/g,
        ),
      ]
        .map((y) => y[1].trim())
        .filter((y) => y.replace(/[^a-zà-ú]/g, "").length < y.length * 0.35);
    res.push({
      n: x.n.replace(/[.:\s]+$/, ""),
      ctx: (cg.pop() || "").slice(0, 90),
      top,
    });
    // matéria dividida em grandes blocos (ex.: 1 Direito Tributário, 2 Direito Previdenciário): oferece cada bloco
    if (top.length <= 4)
      top.forEach((o) => {
        const s = separarTopicos(o.tx, o.num);
        if (s.length >= 3)
          res.push({
            n: x.n.replace(/[.:\s]+$/, "") + " › " + o.t,
            ctx: res[res.length - 1].ctx,
            top: s,
            bl: 1,
          });
      });
  });
  return res;
}

/** De 0 a 1: quanto dois nomes têm palavras em comum. */
const semelhanca = (a, b) => {
  const x = palavrasChave(a),
    y = palavrasChave(b);
  if (!x.length || !y.length) return 0;
  const c = x.filter((t) => y.includes(t)).length;
  return c / (x.length + y.length - c);
};

/** Mesma palavra com outra terminação: pública e público, inglês e inglesa. */
function mesmaRaiz(a, b) {
  const r = (w) => w.replace(/[aeo]$/, ""),
    [x, y] = [r(a), r(b)].sort((m, n) => m.length - n.length);
  return x === y || (x.length >= 4 && y.length - x.length <= 2 && y.startsWith(x));
}

/** Matéria do edital mais parecida com a do material. */
function melhorMateria(mat) {
  let b = -1,
    v = 0;
  estadoEdital.disc.forEach((d, i) => {
    const s = semelhanca(mat, d.n.split(" › ").pop());
    if (s > v + 1e-9) {
      v = s;
      b = i;
    }
  });
  if (v >= 0.5) return [b];
  // "Economia" e "Economia do Setor Público e da Regulação": todas as palavras do material estão em uma única matéria do edital
  const ws = palavrasChave(mat),
    cabem = estadoEdital.disc
      .map((d, i) => [i, palavrasChave(d.n)])
      .filter(
        ([i, l]) => !estadoEdital.disc[i].bl && ws.length && ws.every((w) => l.some((x) => mesmaRaiz(w, x))),
      );
  return cabem.length === 1 ? [cabem[0][0]] : [];
}

/** Seções de uma matéria, na ordem dos PDFs. */
const secoesDaMateria = (mat) => [
  ...new Set(listarCapitulos(mat, "pdf", 1).flatMap((c) => c.s.map((s) => s.k))),
];

/** Nome de uma seção. */
const nomeDaSecao = (k) => (k.startsWith("x:") ? k.slice(k.indexOf("|") + 1) : (trilha.sec[k] || {}).n || "");

/** Siglas comuns e o que significam. */
const SIGLAS = {
  ipi: "imposto produtos industrializados",
  irpf: "imposto renda pessoa fisica",
  irpj: "imposto renda pessoa juridica",
  irrf: "imposto renda fonte",
  ir: "imposto renda",
  itr: "imposto propriedade territorial rural",
  iof: "imposto operacoes credito cambio seguro",
  cide: "contribuicao intervencao dominio economico",
  csll: "contribuicao social lucro liquido",
  pis: "contribuicoes sociais pasep cofins",
  cofins: "contribuicoes sociais pis",
  cbs: "contribuicao social bens servicos",
  ibs: "imposto bens servicos",
  icms: "imposto circulacao mercadorias estados",
  iss: "imposto servicos municipios",
  lgpd: "protecao dados pessoais 13709",
  lai: "acesso informacao 12527",
  bi: "inteligencia negocio",
  dw: "data warehouse inteligencia negocio",
  etl: "integracao dados",
  sql: "linguagem banco dados relacional",
  dre: "demonstracao resultado demonstracoes contabeis",
  dfc: "demonstracao fluxo caixa demonstracoes contabeis",
  dva: "demonstracao valor adicionado demonstracoes contabeis",
  dmpl: "demonstracao mutacoes patrimonio demonstracoes contabeis",
  dlpa: "demonstracao lucros prejuizos demonstracoes contabeis",
  rgps: "regime geral previdencia",
  rpps: "regimes proprios previdencia",
  oea: "operador economico autorizado",
  paf: "processo administrativo fiscal",
  afo: "administracao financeira orcamentaria",
  pln: "processamento linguagem natural",
};

/** Acrescenta o significado das siglas. */
const expandirSiglas = (t) =>
  t +
  " " +
  semAcento(t)
    .split(/[^a-z0-9]+/)
    .map((w) => SIGLAS[w] || "")
    .join(" ");

/** Associa cada capítulo a um tópico do edital. Soma três pistas: o nome do capítulo, as palavras das questões e os capítulos vizinhos. É a parte mais sujeita a erro. */
function ligarCapitulos(mat, tops) {
  const ks = secoesDaMateria(mat),
    T = tops.map((o) => ({
      tit: palavrasChave(expandirSiglas(o.t)),
      tx: new Set(palavrasChave(expandirSiglas(o.tx))),
    })),
    df = new Map();
  T.forEach((o) => o.tx.forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  const idf = (w) => (df.has(w) ? Math.log(1 + T.length / df.get(w)) : 0),
    r = tops.map(() => []),
    fora = [];
  // em que fração das questões de cada capítulo aparece cada palavra dos tópicos
  const freq = ks.map((k) => {
    const l = secaoTrilha(k).i,
      p = Math.max(1, Math.floor(l.length / 40)),
      a = l.filter((_, i) => i % p === 0).slice(0, 40),
      m = new Map();
    a.forEach((id) => {
      const q = porId.get(id);
      palavrasChave(q.t + " " + q.o.map((o) => o[0]).join(" ") + " " + (q.c || "").slice(0, 1200)).forEach(
        (w) => {
          if (df.has(w)) m.set(w, (m.get(w) || 0) + 1 / a.length);
        },
      );
    });
    return m;
  });
  const med = new Map();
  df.forEach((_, w) => med.set(w, freq.reduce((x, m) => x + (m.get(w) || 0), 0) / freq.length));
  const pts = ks.map((k, x) => {
    const ws = palavrasChave(expandirSiglas(nomeDaSecao(k))),
      tot = ws.reduce((a, w) => a + (idf(w) || Math.log(1 + T.length) * 0.5), 0) || 1;
    return T.map((o) => {
      let nome = 0;
      ws.forEach((w) => {
        if (o.tx.has(w)) nome += idf(w) * (o.tit.includes(w) ? 1.6 : 1);
      });
      nome /= tot;
      const pt = o.tit.filter((w) => ws.includes(w)).length / (o.tit.length || 1);
      let c = 0,
        n = 0;
      o.tx.forEach((w) => {
        const d = idf(w) * (o.tit.includes(w) ? 2.5 : 1);
        c += d * Math.max(0, (freq[x].get(w) || 0) - (med.get(w) || 0));
        n += d;
      });
      return nome + 0.6 * pt + (2.2 * c) / Math.sqrt(n || 1);
    });
  });
  // capítulos vizinhos costumam ser do mesmo tópico: pequeno empurrão
  const f = pts.map((p, x) =>
    p.map((v, i) => v + 0.12 * (((pts[x - 1] || [])[i] || 0) + ((pts[x + 1] || [])[i] || 0))),
  );
  ks.forEach((k, x) => {
    let b = 0;
    f[x].forEach((v, i) => {
      if (v > f[x][b]) b = i;
    });
    if (f[x][b] > 0.35) r[b].push(k);
    else fora.push(k);
  });
  return {
    r,
    fora,
  };
}

/** Cria a ordem do edital para uma matéria. */
function montarOrdemEdital(mat, ids) {
  const ds = ids.map((i) => estadoEdital.disc[i]),
    tops = ds.flatMap((d) =>
      d.top.map((o) => ({
        t: (ds.length > 1 ? d.n.split(" › ").pop() + " · " : "") + o.num.split(".").pop() + ". " + o.t,
        tx: d.n + " " + o.tx,
      })),
    ),
    { r, fora } = ligarCapitulos(mat, tops);
  const l = tops.map((o, i) => [o.t, r[i], o.tx.slice(0, 1500)]);
  if (fora.length) l.push(["Capítulos sem tópico no edital", fora]);
  return l;
}
