/*
 * Leitor de PDFs do Gran Cursos ("PDF Sintético"): enunciados numerados, gabarito em lista e gabarito comentado.
 * Recebe o texto corrido de cada página e devolve as questões prontas; não depende de posição de linhas nem do navegador.
 *
 * Como o PDF é organizado (cada seção repete o título, por isso o "GABARITO GABARITO"):
 *   QUESTÕES DE CONCURSO   TEMA  001. 001. ( BANCA/ÓRGÃO/CARGO/ANO ) enunciado  a) ...  b) ...
 *   GABARITO               TEMA  1. E  2. c  ...   (maiúscula: Certo/Errado; minúscula: alternativa)
 *   GABARITO COMENTADO     001. 001. ( ... ) enunciado, alternativas e depois o comentário do professor
 */
"use strict";

const ImporterGran = (() => {
  const LICENCA = /O conteúdo deste livro eletrônico é licenciado para .*?criminal\./g;
  const MAIUSCULAS = "A-ZÇÃÕÁÉÍÓÚÂÊÔÀ";
  /** "007. 007. ( CESPE/MJ/CARGO/2022 )": o número aparece duas vezes e a prova fica entre parênteses. */
  const CABECALHO = /(\d{3})\.\s*\1\.\s*\(\s*([^()]{3,250}?)\s*\)/g;
  const ITEM_GABARITO = /(\d+)\.\s*([A-Ea-e])(?=\s|$)/g;
  const MIN_ALTERNATIVAS = 4;
  /**
   * Enunciado que se apoia em dados ou informações de um texto anterior. No PDF esse texto vem colado no fim da questão
   * de cima, e não dá para separá-lo com segurança: a questão é descartada em vez de importada sem os dados.
   */
  const DEPENDE_DE_TEXTO_DE_APOIO =
    /^(?:julgue o item a seguir:\s*)?(?:com base n(?:esses|essas|os|as|o|a|esse|essa)\b|considerando (?:esses|essas|os|as) (?:dados|informações)|a partir d(?:esses|essas|os|as) (?:dados|informações))/i;

  const normalizar = (t) => t.replace(/\s+/g, " ").trim();

  /** É um PDF do Gran? Basta o endereço do rodapé, repetido em todas as páginas. */
  const ehGran = (texto) => /gran\.com\.br|grancursosonline\.com\.br/.test(texto);

  /** Disciplina a partir da capa ("PDF SINTÉTICO CONTABILIDADE PÚBLICA Livro Eletrônico") ou, sem ela, do nome do arquivo. */
  function disciplina(capa, nomeArquivo) {
    const m = capa.match(/PDF SINTÉTICO\s+(.+?)\s+Livro Eletrônico/i);
    const bruto = m ? m[1] : (nomeArquivo || "").replace(/\.pdf$/i, "");
    const pequenas = new Set(["de", "da", "do", "das", "dos", "e", "em", "a", "o"]);
    return normalizar(bruto)
      .toLowerCase()
      .split(" ")
      .map((p, i) => (i > 0 && pequenas.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
      .join(" ");
  }

  /** Cabeçalho que se repete no topo de toda página: "gran.com.br PDF SINTÉTICO <título> <autor>". */
  function cabecalhoComum(paginas) {
    const corpos = paginas.map((p) => p.replace(/^\d+ de \d+ /, "")).filter((p) => /^gran\.com\.br/.test(p));
    if (corpos.length < 3) return "";
    let prefixo = corpos[0];
    for (const c of corpos) {
      let i = 0;
      while (i < prefixo.length && prefixo[i] === c[i]) i++;
      prefixo = prefixo.slice(0, i);
    }
    return prefixo.replace(/\S*$/, "").trim();
  }

  /** Tira o cabeçalho de página e a linha de licença (que traz o nome de quem comprou o material). */
  function limparPaginas(paginas) {
    const cab = cabecalhoComum(paginas);
    return paginas.map((p) => {
      let t = normalizar(p.replace(LICENCA, " ").replace(/^\d+ de \d+ /, ""));
      if (cab && t.startsWith(cab)) t = t.slice(cab.length);
      return t.trim();
    });
  }

  /** Lista do gabarito: [{n, letra, tema}], com o tema (título em maiúsculas) que antecede cada grupo. */
  function lerGabarito(texto) {
    const itens = [];
    let fim = 0,
      tema = "";
    for (const m of texto.matchAll(ITEM_GABARITO)) {
      const antes = normalizar(texto.slice(fim, m.index)).replace(/^(GABARITO\s+)+/, "");
      if (antes) tema = antes;
      itens.push({ n: +m[1], letra: m[2], tema });
      fim = m.index + m[0].length;
    }
    return itens;
  }

  /** Divide um trecho nos blocos de cada questão: [{n, meta, corpo}]. */
  function blocos(texto) {
    const achados = [...texto.matchAll(CABECALHO)];
    return achados.map((m, i) => ({
      n: +m[1],
      meta: m[2],
      corpo: texto.slice(m.index + m[0].length, i + 1 < achados.length ? achados[i + 1].index : texto.length).trim(),
    }));
  }

  /** Remove do fim do bloco o título do tema seguinte (que vem colado antes do próximo enunciado). */
  function semTituloNoFim(corpo, temas) {
    let t = corpo.trim();
    for (let mudou = true; mudou; ) {
      mudou = false;
      for (const tema of temas)
        if (tema && t.endsWith(tema)) {
          t = t.slice(0, -tema.length).trim();
          mudou = true;
        }
    }
    // título de tema que o gabarito não traz igual: sequência longa só de maiúsculas colada no fim
    return t.replace(new RegExp(`\\s+[${MAIUSCULAS}0-9][${MAIUSCULAS}0-9 ,\\-–/]{14,}$`), "").trim();
  }

  /** Acha a) b) c) d) [e)] em ordem; devolve o enunciado e as alternativas, ou só o enunciado se não houver. */
  function separarAlternativas(corpo) {
    const inicios = [...corpo.matchAll(/(?:^|\s)a\)\s/g)];
    for (const a of inicios) {
      const pos = [a.index + (a[0].startsWith(" ") ? 1 : 0)];
      for (const letra of "bcde") {
        const re = new RegExp(`\\s${letra}\\)\\s`, "g");
        re.lastIndex = pos[pos.length - 1] + 2;
        const m = re.exec(corpo);
        if (!m) break;
        pos.push(m.index + 1);
      }
      if (pos.length < MIN_ALTERNATIVAS) continue;
      return {
        enunciado: corpo.slice(0, pos[0]).trim(),
        alternativas: pos.map((p, i) => corpo.slice(p + 2, i + 1 < pos.length ? pos[i + 1] : undefined).trim()),
      };
    }
    return { enunciado: corpo.trim(), alternativas: [] };
  }

  /** "CESPE/MJ/CARGO/2022" -> {banca, ano, rotulo}; a banca é a primeira parte e o ano, a última. */
  function lerProva(meta) {
    const partes = meta.split("/").map((x) => x.trim()).filter(Boolean);
    const ano = /^(19|20)\d\d$/.test(partes[partes.length - 1]) ? partes.pop() : "";
    let banca = partes.shift() || "";
    if (/^cespe|^cebraspe/i.test(banca)) banca = "CEBRASPE";
    const resto = partes.join(" / ");
    const rotulo = ([banca, ano].filter(Boolean).join(" ") + (resto ? " · " + resto : "")).trim().slice(0, 120);
    return { banca: banca || "Outras", ano: +ano || 0, rotulo };
  }

  /** Identificador estável a partir do texto da questão (o mesmo texto, em outro PDF, gera o mesmo id). */
  function idDoTexto(texto) {
    let h = 0x811c9dc5;
    for (const c of normalizar(texto).toLowerCase()) {
      h ^= c.codePointAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return "g" + h.toString(16);
  }

  /** Separa o comentário do professor: é o que vem depois do texto da questão, repetido no gabarito comentado. */
  function comentarioDe(corpo, textoQuestao) {
    const c = normalizar(corpo),
      q = normalizar(textoQuestao);
    // a cauda longa evita acertar um trecho repetido; a curta salva os casos em que o PDF quebrou o texto de outro jeito
    for (const tamanho of [40, 20]) {
      const cauda = q.slice(-tamanho);
      const i = cauda ? c.lastIndexOf(cauda) : -1;
      if (i >= 0) return c.slice(i + cauda.length).trim();
    }
    return "";
  }

  /**
   * Lê o PDF inteiro. paginas: texto corrido de cada página. Devolve {disc, found, recs, descartadas}.
   * descartadas: [{n, motivo}] das questões que não deu para montar com segurança.
   */
  function ler(paginas, nomeArquivo) {
    const limpas = limparPaginas(paginas);
    const tudo = limpas.join(" ");
    const iQuestoes = tudo.search(/QUESTÕES DE CONCURSO/),
      iComentado = tudo.search(/GABARITO COMENTADO/);
    const iGabarito = tudo.slice(Math.max(iQuestoes, 0)).search(/GABARITO(?!\s+COMENTADO)/) + Math.max(iQuestoes, 0);
    const vazio = { disc: "", found: 0, recs: [], descartadas: [] };
    if (iQuestoes < 0 || iGabarito <= iQuestoes) return vazio;

    const gabarito = lerGabarito(tudo.slice(iGabarito, iComentado > iGabarito ? iComentado : undefined));
    if (!gabarito.length) return vazio;
    const letraDe = new Map(gabarito.map((g) => [g.n, g]));
    const temas = [...new Set(gabarito.map((g) => g.tema).filter(Boolean))].sort((a, b) => b.length - a.length);

    const comentarios = new Map();
    const secaoQuestoes = blocos(tudo.slice(iQuestoes, iGabarito));
    const corpoDaQuestao = new Map();
    const recs = [],
      descartadas = [];
    const disc = disciplina(paginas[0] || "", nomeArquivo);

    for (const b of secaoQuestoes) corpoDaQuestao.set(b.n, semTituloNoFim(b.corpo, temas));
    if (iComentado > iGabarito) {
      // depois do último comentário vêm as referências bibliográficas e o rodapé do material
      const iRef = tudo.slice(iComentado).search(/REFERÊNCIAS(?:\s+REFERÊNCIAS)?\s+[A-ZÇ]/);
      for (const b of blocos(tudo.slice(iComentado, iRef > 0 ? iComentado + iRef : undefined))) {
        const corpo = corpoDaQuestao.get(b.n);
        if (corpo) comentarios.set(b.n, semTituloNoFim(comentarioDe(b.corpo, corpo), temas));
      }
    }

    for (const b of secaoQuestoes) {
      const g = letraDe.get(b.n);
      if (!g) {
        descartadas.push({ n: b.n, motivo: "sem gabarito na lista" });
        continue;
      }
      const { enunciado, alternativas } = separarAlternativas(corpoDaQuestao.get(b.n));
      const certoErrado = alternativas.length === 0;
      const maiuscula = g.letra === g.letra.toUpperCase();
      if (certoErrado !== maiuscula || (certoErrado && !/^[CE]$/.test(g.letra))) {
        descartadas.push({ n: b.n, motivo: "o gabarito não combina com o tipo da questão" });
        continue;
      }
      const certa = certoErrado ? (g.letra === "C" ? 0 : 1) : "abcde".indexOf(g.letra);
      if (certa >= (certoErrado ? 2 : alternativas.length)) {
        descartadas.push({ n: b.n, motivo: "a alternativa do gabarito não existe" });
        continue;
      }
      if (DEPENDE_DE_TEXTO_DE_APOIO.test(enunciado)) {
        descartadas.push({ n: b.n, motivo: "depende de um texto de apoio que fica na questão anterior" });
        continue;
      }
      if (enunciado.length < 16) {
        descartadas.push({ n: b.n, motivo: "enunciado não encontrado" });
        continue;
      }
      const prova = lerProva(b.meta);
      const stem = certoErrado && !/julgue/i.test(enunciado) ? "Julgue o item a seguir: " + enunciado : enunciado;
      const opcoes = certoErrado ? ["Certo", "Errado"] : alternativas;
      recs.push({
        id: "pdf-" + idDoTexto(enunciado + " " + alternativas.join(" ")),
        s: "Importada",
        r: prova.rotulo,
        a: prova.ano,
        b: prova.banca,
        n: 0,
        d: disc || "Outras disciplinas",
        do: g.tema || "Geral",
        e: 1,
        as_: g.tema || "Geral",
        t: stem,
        o: opcoes.map((t, i) => [t, i === certa ? 1 : 0]),
        sh: 0,
        c: comentarios.get(b.n) || "",
        u: "",
        g: "",
        an: 0,
      });
    }
    return { disc, found: secaoQuestoes.length, recs, descartadas };
  }

  return { ehGran, ler };
})();
