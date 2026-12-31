/*
 * Cálculos da aba Revisão: agrupar a fila por matéria, montar a agenda dos próximos dias e achar os pontos fracos.
 * Só calcula a partir do progresso e do banco; desenhar os cartões fica em 13-revisao.js. Por isso tem testes.
 */
"use strict";

/** Quantas matérias a fila do dia, de ids de questão, tem em cada uma: [[matéria, ids], ...], da maior para a menor. */
function agruparPorMateria(ids) {
  const grupos = new Map();
  for (const i of ids) {
    const d = porId.get(i).d;
    if (!grupos.has(d)) grupos.set(d, []);
    grupos.get(d).push(i);
  }
  return [...grupos].sort((x, y) => y[1].length - x[1].length);
}

/**
 * Revisões que vencem depois de agora, em ids de questão já respondidas.
 * Devolve {hoje, dias}: hoje = as que vencem ainda hoje; dias = os 7 dias seguintes, [{d: Date da meia-noite, n}].
 */
function agendaDaSemana(ids, agoraMs) {
  const meiaNoite = new Date(agoraMs);
  meiaNoite.setHours(0, 0, 0, 0);
  const dias = [...Array(7)].map((_, k) => {
    const d = new Date(meiaNoite);
    d.setDate(d.getDate() + k + 1);
    const seguinte = new Date(d);
    seguinte.setDate(seguinte.getDate() + 1);
    const n = ids.filter((i) => {
      const v = progresso.q[i][R.vence];
      return v > agoraMs && v >= +d && v < +seguinte;
    }).length;
    return { d, n };
  });
  const hoje = ids.filter((i) => {
    const v = progresso.q[i][R.vence];
    return v > agoraMs && v < +dias[0].d;
  }).length;
  return { hoje, dias };
}

/** Quantos assuntos fracos mostrar no máximo. */
const MAX_PONTOS_FRACOS = 8;
/** Respostas mínimas de um assunto para ele entrar no ranking. */
const MIN_RESPOSTAS_PONTO_FRACO = 3;

/**
 * Assuntos com mais erros ou dúvidas na última resposta de cada questão.
 * Cada item: {d: matéria, as_: assunto, n: questões respondidas, e: erradas ou com dúvida, ids: as erradas}.
 */
function pontosFracos(ids) {
  const porAssunto = new Map();
  for (const i of ids) {
    const q = porId.get(i),
      k = q.d + "|" + q.as_,
      o = porAssunto.get(k) || { d: q.d, as_: q.as_, n: 0, e: 0, ids: [] };
    o.n++;
    if (progresso.q[i][R.resultado] !== 1) {
      o.e++;
      o.ids.push(i);
    }
    porAssunto.set(k, o);
  }
  return [...porAssunto.values()]
    .filter((o) => o.n >= MIN_RESPOSTAS_PONTO_FRACO && o.e)
    .sort((x, y) => y.e / y.n - x.e / x.n || y.e - x.e)
    .slice(0, MAX_PONTOS_FRACOS);
}
