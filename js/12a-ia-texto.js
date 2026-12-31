/*
 * Texto que vai e volta da IA: lê Markdown simples em blocos de dados e acha o JSON dentro da resposta.
 * Só calcula (texto entra, dados saem). Transformar os blocos em elementos da tela fica em 12-ia.js.
 *
 * Bloco de Markdown:
 *   {tipo:"titulo", inline}   {tipo:"par", inline}   {tipo:"codigo", texto}
 *   {tipo:"lista", ordenada, inicio, itens:[{recuado, inline}]}
 *   {tipo:"tabela", linhas:[[inline, ...], ...]}   a primeira linha é o cabeçalho
 * inline = [{tipo:"texto"|"b"|"i"|"code", texto}]
 */
"use strict";

/** Negrito, itálico e código dentro de uma linha. */
function lerInline(t) {
  const r = [];
  const rx = /\*\*(.+?)\*\*|`([^`]+)`|\*([^*\n]+)\*/g;
  let m,
    i = 0;
  while ((m = rx.exec(t))) {
    if (m.index > i) r.push({ tipo: "texto", texto: t.slice(i, m.index) });
    r.push(
      m[1] != null
        ? { tipo: "b", texto: m[1] }
        : m[2] != null
          ? { tipo: "code", texto: m[2] }
          : { tipo: "i", texto: m[3] },
    );
    i = m.index + m[0].length;
  }
  if (i < t.length) r.push({ tipo: "texto", texto: t.slice(i) });
  return r;
}

/** Divide um texto em Markdown nos blocos descritos acima. */
function lerMarkdown(t) {
  const blocos = [];
  let lista = null,
    codigo = null,
    tabela = null;
  const fim = () => {
    lista = null;
    tabela = null;
  };
  for (const l of String(t).split("\n")) {
    if (/^\s*```/.test(l)) {
      if (codigo) codigo = null;
      else {
        fim();
        codigo = { tipo: "codigo", texto: "" };
        blocos.push(codigo);
      }
      continue;
    }
    if (codigo) {
      codigo.texto += l + "\n";
      continue;
    }
    let m;
    if (!l.trim()) {
      tabela = null;
      continue;
    }
    if ((m = l.match(/^\s*#{1,6}\s+(.*)$/))) {
      fim();
      blocos.push({ tipo: "titulo", inline: lerInline(m[1]) });
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      if (/^[\s|:\-]+$/.test(l)) continue; // linha separadora do cabeçalho
      if (!tabela) {
        tabela = { tipo: "tabela", linhas: [] };
        blocos.push(tabela);
      }
      tabela.linhas.push(
        l
          .trim()
          .slice(1, -1)
          .split("|")
          .map((c) => lerInline(c.trim())),
      );
      lista = null;
      continue;
    }
    if ((m = l.match(/^(\s*)(?:[-*•]|(\d+)[.)])\s+(.*)$/))) {
      tabela = null;
      const ordenada = !!m[2];
      if (!lista || lista.ordenada !== ordenada) {
        lista = { tipo: "lista", ordenada, inicio: ordenada && m[2] !== "1" ? m[2] : null, itens: [] };
        blocos.push(lista);
      }
      lista.itens.push({ recuado: m[1].length > 1, inline: lerInline(m[3]) });
      continue;
    }
    if (/^\s*([-*_])\1{2,}\s*$/.test(l)) {
      fim();
      continue;
    }
    fim();
    blocos.push({ tipo: "par", inline: lerInline(l) });
  }
  return blocos;
}

/** Acha o JSON dentro da resposta da IA; falha se não houver JSON ou se ele estiver quebrado. */
function extrairJson(t) {
  const a = t.indexOf("{"),
    b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("A resposta da IA não traz JSON");
  return JSON.parse(t.slice(a, b + 1));
}
