/*
 * Controle de estudo: tempo ativo de estudo, cronômetro da questão, metas do dia e sequência de dias.
 * O tempo só conta com uma questão aberta na tela, a aba visível e algum toque nos últimos 2 minutos,
 * para não somar o tempo em que o celular ficou parado em cima da mesa.
 */
"use strict";

/** Segundos sem nenhum toque depois dos quais o relógio de estudo pausa. */
const OCIOSO_MAX_SEG = 120;
/** De quantos em quantos segundos de estudo o tempo é gravado no aparelho. */
const GRAVAR_A_CADA_SEG = 30;

/** "1:05" para 65 segundos; "1:02:03" a partir de uma hora. */
function relogio(seg) {
  const t = Math.max(0, Math.floor(seg)),
    h = Math.floor(t / 3600),
    m = Math.floor((t % 3600) / 60),
    s = t % 60;
  const dois = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${dois(m)}:${dois(s)}` : `${m}:${dois(s)}`;
}

/** "42 min", "1h05" ou "30s": duração para ler de relance. */
function duracaoCurta(seg) {
  const t = Math.max(0, Math.round(seg));
  if (t < 60) return `${t}s`;
  const m = Math.round(t / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}

/** A data (AAAA-MM-DD) dentro de uma chave de dia, que nos outros concursos vem como "concurso|data". */
const dataDaChave = (k) => k.split("|").pop();

/** Dia anterior a uma data AAAA-MM-DD. */
function diaAnterior(texto) {
  const [a, m, d] = texto.split("-").map(Number);
  return dataTexto(new Date(a, m - 1, d - 1));
}

/** Datas em que houve estudo, em qualquer concurso: ao menos uma questão ou um minuto de tempo. */
function datasComEstudo(p) {
  const datas = new Set();
  for (const k in p.days || {}) if ((p.days[k] || [])[1] > 0) datas.add(dataDaChave(k));
  for (const k in p.tempo || {}) if (p.tempo[k] >= 60) datas.add(dataDaChave(k));
  return datas;
}

/** Dias seguidos estudando. Se hoje ainda não teve estudo, a contagem parte de ontem (o dia ainda não acabou). */
function sequenciaDeDias(p, hojeTexto) {
  const datas = datasComEstudo(p);
  let dia = datas.has(hojeTexto) ? hojeTexto : diaAnterior(hojeTexto),
    n = 0;
  while (datas.has(dia)) {
    n++;
    dia = diaAnterior(dia);
  }
  return n;
}

/** Segundos estudados hoje no concurso aberto. */
const tempoDeHoje = () => (progresso.tempo || {})[chaveDoDia(hoje())] || 0;

/** Segundos estudados nos últimos 7 dias (hoje incluído), no concurso aberto. */
function tempoDaSemana() {
  let total = 0,
    dia = hoje();
  for (let i = 0; i < 7; i++) {
    total += (progresso.tempo || {})[chaveDoDia(dia)] || 0;
    dia = diaAnterior(dia);
  }
  return total;
}

/* ---------- relógio de estudo ---------- */

let ultimoToque = Date.now();
let cronometro = { id: null, seg: 0 };
let segundosNaoGravados = 0;

/** Há uma questão na tela agora? (o cronômetro da questão ou o relógio do simulado existem no DOM) */
const questaoNaTela = () => !!(achar("#cron") || achar("#tm"));

/** Um passo de 1 segundo do relógio de estudo. */
function passoDeEstudo() {
  const ativo = document.visibilityState === "visible" && Date.now() - ultimoToque < OCIOSO_MAX_SEG * 1000;
  const id = sessao.queue && !sessao.fim ? sessao.queue[sessao.i] : null;
  if (ativo && id && questaoNaTela()) {
    if (cronometro.id !== id) cronometro = { id, seg: 0 };
    const respondida = sessao.ans && sessao.ans[id] && sessao.ans[id].pick != null;
    if (!respondida) cronometro.seg++;
    progresso.tempo = progresso.tempo || {};
    const k = chaveDoDia(hoje());
    progresso.tempo[k] = (progresso.tempo[k] || 0) + 1;
    if (++segundosNaoGravados >= GRAVAR_A_CADA_SEG) gravarTempo();
  }
  const el = achar("#cron");
  if (el && cronometro.id === id) el.textContent = relogio(cronometro.seg);
}

/** Grava o tempo acumulado no aparelho. */
function gravarTempo() {
  if (!segundosNaoGravados) return;
  segundosNaoGravados = 0;
  salvar();
}

/** Texto inicial do cronômetro da questão: continua de onde estava se a tela foi redesenhada. */
const textoDoCronometro = (id) => relogio(cronometro.id === id ? cronometro.seg : 0);

["pointerdown", "keydown", "touchstart", "scroll"].forEach((tipo) =>
  addEventListener(tipo, () => (ultimoToque = Date.now()), { passive: true }),
);
// ao sair da página o último trecho não pode se perder
addEventListener("pagehide", gravarTempo);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && gravarTempo());
setInterval(passoDeEstudo, 1000);

/* ---------- metas do dia ---------- */

/** Linha com rótulo, valor e barra de progresso. */
function linhaDeMeta(rotulo, valor, meta, texto) {
  const cumprida = meta > 0 && valor >= meta;
  return criar(
    "div",
    { class: "meta-linha" },
    criar("div", { class: "sp" }, criar("span", {}, rotulo), criar("span", { class: cumprida ? "meta-ok" : "mut" }, texto)),
    criar(
      "div",
      { class: "bar" + (cumprida ? " ok" : ""), role: "progressbar", "aria-label": rotulo, "aria-valuemin": 0, "aria-valuemax": meta, "aria-valuenow": Math.min(valor, meta) },
      criar("i", { style: `width:${meta > 0 ? Math.min(100, (valor / meta) * 100) : 0}%` }),
    ),
  );
}

/** Cartão "Hoje": metas de questões e de tempo, acertos e sequência de dias. */
function cartaoMetaDoDia() {
  const p = plano(),
    x = progresso.days[chaveDoDia(hoje())] || [0, 0],
    seg = tempoDeHoje(),
    seq = sequenciaDeDias(progresso, hoje());
  const resumo = [];
  if (x[1]) resumo.push(`${porcento(x[0], x[1])}% de acertos`);
  if (x[1] && seg >= 60) resumo.push(`${duracaoCurta(seg / x[1])} por questão`);
  resumo.push(`semana: ${duracaoCurta(tempoDaSemana())}`);
  return criar(
    "div",
    { class: "card meta", id: "meta-do-dia" },
    criar(
      "div",
      { class: "sp", style: "margin-bottom:8px" },
      criar("b", {}, "Hoje"),
      criar("span", { class: seq ? "meta-seq" : "mut" }, seq ? `${seq} ${seq === 1 ? "dia seguido" : "dias seguidos"}` : "sem sequência"),
    ),
    linhaDeMeta("Questões", x[1], p.metaQuestoes, `${x[1]} de ${p.metaQuestoes}`),
    linhaDeMeta("Tempo de estudo", seg / 60, p.metaMinutos, `${duracaoCurta(seg)} de ${p.metaMinutos} min`),
    criar("div", { class: "mut", style: "margin-top:6px;font-size:13px" }, resumo.join(" · ")),
  );
}
