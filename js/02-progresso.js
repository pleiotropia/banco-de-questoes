/*
 * Gravação das respostas, agenda das revisões e junção do progresso de aparelhos diferentes.
 */
"use strict";

/**
 * Posições do registro de cada questão. progresso.q[id] é uma lista curta, para o arquivo salvo ficar pequeno.
 * Exemplo: progresso.q["ct-ee-1"][R.vence] diz quando a questão deve ser revista.
 */
const R = {
  quando: 0, // horário da última resposta
  resultado: 1, // 0 = errou, 1 = acertou, 2 = acertou com dúvida
  tentativas: 2, // 0 = nunca respondida (pode estar só marcada)
  acertos: 3,
  vence: 4, // horário da próxima revisão; 0 = não há
  etapa: 5, // só nas versões até a 3.0
  marcada: 6, // 1 = "marcar para rever"
  alternativaErrada: 7, // qual alternativa o usuário marcou quando errou
  alterado: 8, // última mudança sem responder: marcar, "já dominei", "fácil" ou revisão por questão parecida
  estabilidade: 9, // dias até a chance de lembrar cair para 90%
  dificuldade: 10, // de 1 a 10
  revista: 11, // última revisão, direta ou por questão parecida
  dispensada: 12, // 1 = o usuário não quer rever
  trocas: 13, // quantas vezes foi revista por uma questão parecida
};

// r[R.alterado]: última mudança sem responder (marcar, "já dominei")
/** Quando este registro mudou pela última vez (resposta, marcação ou 'já dominei'). */
const ultimaMudanca = (r) => Math.max(r[R.quando] || 0, r[R.alterado] || 0);

/** Lê o progresso salvo no aparelho. */
function carregarProgresso() {
  let bruto = null;
  try {
    bruto = localStorage.getItem(CHAVE_PROGRESSO);
    const x = JSON.parse(bruto || "null");
    if (x && x.q)
      progresso = Object.assign(
        {
          q: {},
          k: {},
          days: {},
        },
        x,
      );
  } catch (e) {
    // Texto corrompido: o próximo salvar() sobrescreveria tudo com um progresso vazio. Guarda uma cópia antes.
    console.error("Progresso ilegível no aparelho; cópia guardada em " + CHAVE_PROGRESSO + "-corrompido", e);
    try {
      if (bruto) localStorage.setItem(CHAVE_PROGRESSO + "-corrompido", bruto);
    } catch (e2) {
      console.error("Não foi possível guardar a cópia do progresso corrompido", e2);
    }
    avisoPendente = "Não consegui ler seu progresso salvo. Guardei uma cópia dos dados antigos neste aparelho antes de continuar.";
  }
}

/** Aviso a mostrar assim que a tela existir (a leitura do progresso acontece antes de desenhar). */
let avisoPendente = "";
/** Evita repetir o aviso de falha de gravação a cada resposta. */
let avisouFalhaGravacao = false;

/** Espera antes de enviar para a conta. */
let timerSalvar = null;

/** Grava o progresso no aparelho e agenda o envio para a conta (versão web). */
function salvar() {
  try {
    localStorage.setItem(CHAVE_PROGRESSO, JSON.stringify(progresso));
    avisouFalhaGravacao = false;
  } catch (e) {
    console.error("Falha ao gravar o progresso no aparelho", e);
    if (!avisouFalhaGravacao) {
      avisouFalhaGravacao = true;
      avisar("Não consegui salvar seu progresso neste aparelho (sem espaço?). Exporte um backup na aba Mais.");
    }
  }
  clearTimeout(timerSalvar);
  timerSalvar = setTimeout(enviarProgresso, 2500);
}

/** Junta dois progressos (dois aparelhos, ou um backup). Em cada questão, vale o registro mais recente. */
function juntarProgresso(a, b) {
  const o = {
    q: {},
    k: {},
    days: {},
  };
  for (const i of new Set([...Object.keys(a.k || {}), ...Object.keys(b.k || {})])) {
    const x = (a.k || {})[i] || 0,
      y = (b.k || {})[i] || 0;
    o.k[i] = Math.abs(x) >= Math.abs(y) ? x : y;
  }
  const sm = new Map();
  [...(a.sim || []), ...(b.sim || [])].forEach((x) => sm.set(x.t, x));
  if (sm.size) o.sim = [...sm.values()].sort((x, y) => x.t - y.t).slice(-200);
  if (a.rev || b.rev) {
    o.rev = Object.assign({}, a.rev);
    for (const d in b.rev || {}) o.rev[d] = Math.max(o.rev[d] || 0, b.rev[d]);
  }
  if (a.tempo || b.tempo) {
    o.tempo = Object.assign({}, a.tempo);
    for (const d in b.tempo || {}) o.tempo[d] = Math.max(o.tempo[d] || 0, b.tempo[d]);
  }
  if (a.cfg || b.cfg) {
    o.cfg = Object.assign({}, a.cfg);
    for (const c in b.cfg || {})
      if (!o.cfg[c] || (b.cfg[c].ts || 0) > (o.cfg[c].ts || 0)) o.cfg[c] = b.cfg[c];
  }
  const T1 = posicoesTrilha(a),
    T2 = posicoesTrilha(b);
  o.T = {};
  for (const c of new Set([...Object.keys(T1), ...Object.keys(T2)]))
    o.T[c] = [T1[c], T2[c]].filter(Boolean).sort((x, y) => (y.ts || 0) - (x.ts || 0))[0];
  for (const id of new Set([...Object.keys(a.q || {}), ...Object.keys(b.q || {})])) {
    const x = a.q[id],
      y = b.q[id];
    o.q[id] = !x ? y : !y ? x : ultimaMudanca(x) >= ultimaMudanca(y) ? x : y;
  }
  for (const d of new Set([...Object.keys(a.days || {}), ...Object.keys(b.days || {})])) {
    const x = (a.days || {})[d] || [0, 0],
      y = (b.days || {})[d] || [0, 0];
    o.days[d] = x[1] >= y[1] ? x : y;
  }
  return descartarRespostasInvalidas(o);
}

/** Posição na trilha de cada concurso; aceita o formato antigo. */
function posicoesTrilha(p) {
  return Object.assign(
    {},
    p.tr
      ? {
          rfb: p.tr,
        }
      : {},
    p.T || {},
  );
}

/** Guarda a posição na trilha do concurso aberto. */
function guardarPosicao(o) {
  progresso.T = posicoesTrilha(progresso);
  delete progresso.tr;
  progresso.T[concursoId] = Object.assign({}, progresso.T[concursoId], o, {
    ts: agora(),
  });
  salvar();
}

/** Questões cujo gabarito estava errado nas primeiras versões. */
let questoesCorrigidas = null;

/** Respostas a essas questões antes deste horário são descartadas. */
const MOMENTO_CORRECAO = 1798663980000;

/** Remove respostas dadas quando o gabarito estava errado. */
function descartarRespostasInvalidas(p) {
  if (questoesCorrigidas)
    for (const id of questoesCorrigidas) if (p.q[id] && p.q[id][R.quando] < MOMENTO_CORRECAO) delete p.q[id];
  return p;
}

/** Armazenamento da conta, só na versão web. */
let bancoRemoto = null;

/** Id do usuário na versão web. */
let usuarioId = null;

/** Já recebeu a primeira leitura da conta. */
let remotoPronto = false;

/** O último envio para a conta falhou. */
let remotoFalhou = false;

/** Versão web: recebe o progresso da conta e junta com o local. */
async function ligarSincronizacao() {
  try {
    const db = await claude.use("db"),
      user = await claude.use("user");
    if (!db || !user) return;
    usuarioId = await user.id();
    bancoRemoto = db;
    db.doc("data/users/" + usuarioId + "/progress").onSnapshot((snap) => {
      if (snap.metadata && snap.metadata.fromCache) return;
      const d = snap.exists ? snap.data() : null;
      if (d && d.json) {
        try {
          const an = JSON.stringify(progresso);
          progresso = juntarProgresso(progresso, JSON.parse(d.json));
          prepararMemoriaAntiga();
          if (!remotoPronto && JSON.stringify(progresso) !== d.json) setTimeout(enviarProgresso, 500);
          try {
            localStorage.setItem(CHAVE_PROGRESSO, JSON.stringify(progresso));
          } catch (e) {
            console.error("Falha ao gravar o progresso unido com a conta", e);
          }
        } catch (e) {
          console.error("Progresso recebido da conta ilegível", e);
        }
      }
      const first = !remotoPronto;
      remotoPronto = true;
      achar("#hdr").textContent = textoResumo();
      if (first && !d) enviarProgresso();
      if (aba === "stats") desenhar();
    });
  } catch (e) {}
}

/** Versão web: envia o progresso para a conta. */
async function enviarProgresso() {
  if (!bancoRemoto || !remotoPronto) return;
  try {
    await bancoRemoto.doc("data/users/" + usuarioId + "/progress").set({
      json: JSON.stringify(progresso),
      t: agora(),
    });
    remotoFalhou = false;
  } catch (e) {
    remotoFalhou = true;
  }
  achar("#hdr").textContent = textoResumo();
}

/** Registro de progresso de uma questão. */
function registroDe(id) {
  return progresso.q[id];
}

/**
 * Grava uma resposta e marca a próxima revisão (ver 02b-memoria.js).
 * Na primeira vez, acertar sem dúvida já conta como nota 4: você sabia antes de estudar por aqui.
 */
function registrarResposta(id, res, duvida, pick) {
  const q = porId.get(id);
  if (!q || q.an) return;
  const r = registroDe(id) || [0, 0, 0, 0, 0, 0, 0];
  const ok = res ? 1 : 0;
  r[R.quando] = agora();
  r[R.tentativas]++;
  r[R.acertos] += ok;
  r[R.resultado] = !ok ? 0 : duvida ? 2 : 1;
  if (!ok && pick != null && pick >= 0) r[R.alternativaErrada] = pick;
  else if (ok && !duvida) r[R.alternativaErrada] = null;
  const vencida = (x) => x[R.vence] && x[R.vence] <= agora();
  const original = sessao.par && sessao.par[id],
    ro = original && registroDe(original);
  let revisoes = vencida(r) ? 1 : 0;
  const primeira = !r[R.estabilidade];
  progresso.q[id] = r;
  atualizarMemoria(id, r, !ok ? 1 : duvida ? 2 : primeira ? 4 : 3);
  if (ro) {
    // esta questão entrou no lugar de outra: o resultado também vale para a memória da original
    if (vencida(ro)) revisoes = 1;
    ro[R.trocas] = (ro[R.trocas] || 0) + 1;
    ro[R.alterado] = agora();
    atualizarMemoria(original, ro, !ok ? 1 : duvida ? 2 : 3);
  }
  if (revisoes) {
    progresso.rev = progresso.rev || {};
    progresso.rev[chaveDoDia(hoje())] = revisoesFeitasHoje() + 1;
  }
  const d = chaveDoDia(hoje());
  const x = progresso.days[d] || [0, 0];
  x[1]++;
  x[0] += ok;
  progresso.days[d] = x;
  salvar();
  achar("#hdr").textContent = textoResumo();
}

/** Linha do topo: resolvidas, revisões vencidas e sincronização. */
function textoResumo() {
  const ids = Object.keys(progresso.q).filter((i) => porId.has(i) && progresso.q[i][R.tentativas]);
  const due = filaDoDia().length;
  return (
    `${ids.length} ${ids.length === 1 ? "resolvida" : "resolvidas"} · ${due} ${due === 1 ? "revisão" : "revisões"} para hoje` +
    (bancoRemoto && remotoPronto ? (remotoFalhou ? " · não sincronizado" : " · sincronizado") : "")
  );
}
