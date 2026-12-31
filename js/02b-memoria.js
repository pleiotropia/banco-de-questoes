/*
 * Revisão espaçada: calcula quando cada questão deve voltar e quais entram no dia.
 *
 * Usa o FSRS-6 (Free Spaced Repetition Scheduler). Cada questão tem duas medidas:
 *   estabilidade  em quantos dias a chance de lembrar cai para 90%
 *   dificuldade   de 1 (fácil) a 10 (difícil)
 * Cada resposta vira uma nota: 1 errou, 2 acertou com dúvida, 3 acertou, 4 achou fácil.
 */
"use strict";

/** Parâmetros padrão do FSRS-6, publicados pelo projeto. */
const PESOS_FSRS = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629,
  1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
];
const CURVA = -PESOS_FSRS[20];
const FATOR = Math.pow(0.9, 1 / CURVA) - 1;
const entre = (x, minimo, maximo) => Math.min(maximo, Math.max(minimo, x));

/** Chance de ainda lembrar depois de alguns dias, de 0 a 1. */
const chanceDeLembrar = (dias, estabilidade) => Math.pow(1 + (FATOR * dias) / estabilidade, CURVA);

const dificuldadeInicial = (nota) => PESOS_FSRS[4] - Math.exp(PESOS_FSRS[5] * (nota - 1)) + 1;

/**
 * Nova memória depois de uma resposta.
 * memoria = {estabilidade, dificuldade} ou null, na primeira vez; dias = desde a última revisão.
 */
function novaMemoria(memoria, nota, dias) {
  const w = PESOS_FSRS;
  if (!memoria)
    return {
      estabilidade: Math.max(0.001, w[nota - 1]),
      dificuldade: entre(dificuldadeInicial(nota), 1, 10),
    };
  const { estabilidade: s, dificuldade: d } = memoria;
  const passo = d + (-w[6] * (nota - 3) * (10 - d)) / 9;
  const dificuldade = entre(w[7] * dificuldadeInicial(4) + (1 - w[7]) * passo, 1, 10);
  let nova;
  if (dias < 1) {
    // de novo no mesmo dia: conta pouco
    let ganho = Math.pow(s, -w[19]) * Math.exp(w[17] * (nota - 3 + w[18]));
    if (nota >= 2) ganho = Math.max(1, ganho);
    nova = s * ganho;
  } else {
    const chance = chanceDeLembrar(dias, s);
    if (nota === 1)
      nova = Math.min(
        w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp(w[14] * (1 - chance)),
        s / Math.exp(w[17] * w[18]),
      );
    else
      nova =
        s *
        (1 +
          Math.exp(w[8]) *
            (11 - d) *
            Math.pow(s, -w[9]) *
            (Math.exp((1 - chance) * w[10]) - 1) *
            (nota === 2 ? w[15] : 1) *
            (nota === 4 ? w[16] : 1));
  }
  return { estabilidade: entre(nova, 0.001, 36500), dificuldade };
}

/* ---------- plano: prova, limite diário e peso das matérias ---------- */

/** Valores iniciais por concurso. O peso é o número de questões vezes o peso do bloco (Edital RFB nº 1/2026). */
const PLANO_PADRAO = {
  rfb: {
    prova: "2027-03-21",
    pesos: {
      "Legislação Tributária": 44,
      "Legislação Aduaneira": 44,
      "Direito Tributário e Previdenciário": 40,
      "Contabilidade Geral": 32,
      "Língua Portuguesa": 10,
      "Fluência em Dados": 10,
      "Língua Inglesa": 8,
      "Raciocínio Lógico-Matemático e Estatística": 8,
      "Administração Geral e Pública e Finanças Públicas": 8,
      "Direito Constitucional": 8,
      "Direito Administrativo": 8,
    },
  },
  // o edital de 2021 só dá o total por bloco (30, 20, 25 e 25 questões): aqui ele é dividido por igual entre as matérias
  tcu: {
    pesos: {
      Português: 6,
      Inglês: 6,
      "Matemática Básica e Matemática Financeira": 6,
      "Controle Externo": 6,
      "Administração Pública": 6,
      "Direito Constitucional": 4,
      "Direito Administrativo": 4,
      "Direito Civil": 4,
      "Direito Processual Civil": 4,
      "Sistema Normativo Anticorrupção": 4,
      "Crimes Praticados Contra as Finanças Públicas": 4,
      Estatística: 12.5,
      "Análise de Dados": 12.5,
      "Auditoria Governamental": 5,
      "Contabilidade Pública": 5,
      "Análise das Demonstrações Contábeis": 5,
      "Administração Financeira Orçamentária": 5,
      Economia: 5,
    },
  },
};

/** Plano do concurso aberto: {limite, prova, parecidas, metaQuestoes, metaMinutos, pesos}. */
function plano() {
  const padrao = PLANO_PADRAO[concursoId] || {};
  const meu = (progresso.cfg || {})[concursoId] || {};
  return Object.assign({ limite: 30, prova: "", parecidas: true, metaQuestoes: 20, metaMinutos: 60 }, padrao, meu, {
    pesos: Object.assign({}, padrao.pesos, meu.pesos),
  });
}

/** Grava uma mudança no plano. */
function mudarPlano(mudanca) {
  progresso.cfg = progresso.cfg || {};
  progresso.cfg[concursoId] = Object.assign({}, progresso.cfg[concursoId], mudanca, { ts: agora() });
  salvar();
}

/** Meia-noite do dia de um horário. */
function inicioDoDia(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return +d;
}
const diasEntre = (antes, depois) => Math.round((inicioDoDia(depois) - inicioDoDia(antes)) / 864e5);

/** Dias que faltam para a prova; nulo se não houver data ou se ela já passou. */
function diasAteProva() {
  const p = plano().prova;
  if (!/^\d{4}-\d\d-\d\d$/.test(p)) return null;
  const n = diasEntre(agora(), +new Date(p + "T00:00:00"));
  return n > 0 ? n : null;
}

/** Peso de uma matéria na prova, de 0,1 a 1. Sem pesos informados, todas valem o mesmo. */
function pesoDaMateria(materia, p) {
  const maior = Math.max(0, ...Object.values(p.pesos).map(Number));
  if (!maior) return 1;
  return entre((Number(p.pesos[materia]) || 0) / maior, 0.1, 1);
}

/* ---------- agenda ---------- */

/** Questões do concurso aberto que já foram respondidas e valem para revisão. */
const respondidas = () =>
  Object.keys(progresso.q).filter((id) => {
    const q = porId.get(id);
    return q && !q.an && progresso.q[id][R.tentativas];
  });

/** Quantas revisões já estão marcadas para daqui a n dias. */
function marcadasPorDia() {
  const conta = new Map(),
    t = agora();
  for (const id of respondidas()) {
    const v = progresso.q[id][R.vence];
    if (v > t) {
      const n = diasEntre(t, v);
      conta.set(n, (conta.get(n) || 0) + 1);
    }
  }
  return conta;
}

/**
 * Escolhe o dia da próxima revisão e devolve o horário (0 = não precisa voltar).
 * - Volta quando a chance de lembrar chegar a 90%.
 * - A partir de 4 dias, procura o dia menos cheio por perto (10% para mais ou para menos).
 * - Se cairia depois da prova: o que você já errou ou acertou com dúvida ganha uma última revisão, de 2 a 11
 *   dias antes dela; o que sempre acertou não volta.
 */
function escolherDia(id, r, conta) {
  const passados = diasEntre(r[R.revista], agora());
  const n = Math.max(1, Math.round(r[R.estabilidade]) - passados);
  const prova = diasAteProva();
  if (prova && n >= prova) {
    if (r[R.acertos] === r[R.tentativas] && r[R.resultado] === 1) return 0;
    let h = 0;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const ultima = prova - 2 - (h % 10);
    return ultima >= 2 ? inicioDoDiaDaquiA(ultima) : 0;
  }
  let dia = n;
  if (n >= 4) {
    const folga = Math.max(1, Math.round(n * 0.1));
    const fim = Math.min(n + folga, prova ? prova - 1 : Infinity, 365);
    let menor = Infinity;
    for (let k = Math.min(n - folga, fim); k <= fim; k++) {
      const cheio = (conta.get(k) || 0) + Math.abs(k - n) * 0.01;
      if (cheio < menor) {
        menor = cheio;
        dia = k;
      }
    }
  }
  return inicioDoDiaDaquiA(dia);
}

/** Atualiza a memória de uma questão com a nota dada e marca a próxima revisão. */
function atualizarMemoria(id, r, nota) {
  const antes = r[R.estabilidade] ? { estabilidade: r[R.estabilidade], dificuldade: r[R.dificuldade] } : null;
  const m = novaMemoria(antes, nota, antes ? Math.max(0, diasEntre(r[R.revista], agora())) : 0);
  r[R.estabilidade] = +m.estabilidade.toFixed(4);
  r[R.dificuldade] = +m.dificuldade.toFixed(4);
  r[R.revista] = agora();
  r[R.dispensada] = 0;
  r[R.vence] = escolherDia(id, r, marcadasPorDia());
}

/**
 * Prepara respostas de versões anteriores, que usavam 1, 7, 15 e 30 dias.
 * Datas já marcadas continuam; acertos que nunca voltariam passam a ter revisão.
 */
function prepararMemoriaAntiga() {
  let mudou = false,
    conta = null;
  for (const id of respondidas()) {
    const r = progresso.q[id];
    if (r[R.estabilidade] || r[R.dispensada]) continue;
    const nota = r[R.resultado] === 0 ? 1 : r[R.resultado] === 2 ? 2 : 4;
    const etapa = r[R.etapa] || 0;
    const m = novaMemoria(null, nota, 0);
    r[R.estabilidade] = nota === 4 && r[R.vence] && etapa ? INTERVALOS_REVISAO[etapa] : m.estabilidade;
    r[R.dificuldade] = +m.dificuldade.toFixed(4);
    r[R.revista] = r[R.quando];
    if (!r[R.vence]) {
      // "já dominei", no caderno de erros: o usuário não quer rever
      if ((r[R.alterado] || 0) > r[R.quando] && r[R.acertos] < r[R.tentativas] && !r[R.marcada])
        r[R.dispensada] = 1;
      else r[R.vence] = escolherDia(id, r, (conta = conta || marcadasPorDia()));
    }
    mudou = true;
  }
  return mudou;
}

/** Remarca o que ainda não venceu, quando a data da prova muda. */
function remarcarTudo() {
  const conta = new Map();
  for (const id of respondidas()) {
    const r = progresso.q[id];
    if (r[R.dispensada] || !r[R.estabilidade] || (r[R.vence] && r[R.vence] <= agora())) continue;
    r[R.vence] = escolherDia(id, r, conta);
    if (r[R.vence]) {
      const n = diasEntre(agora(), r[R.vence]);
      conta.set(n, (conta.get(n) || 0) + 1);
    }
    r[R.alterado] = agora();
  }
  salvar();
}

/* ---------- fila do dia ---------- */

/** Revisões já feitas hoje neste concurso. */
const revisoesFeitasHoje = () => (progresso.rev || {})[chaveDoDia(hoje())] || 0;

/**
 * Quanto uma revisão feita hoje aumenta a chance de lembrar no dia da prova (ou em 90 dias, sem data).
 * Compara o que se espera depois de revisar, acertando ou errando, com não revisar.
 */
function ganhoDeRevisar(r, horizonte) {
  const s = r[R.estabilidade] || 0.2,
    m = { estabilidade: s, dificuldade: r[R.dificuldade] || 5 },
    dias = Math.max(0, diasEntre(r[R.revista] || r[R.quando], agora())),
    chance = chanceDeLembrar(dias, s);
  const seAcertar = chanceDeLembrar(horizonte, novaMemoria(m, 3, dias).estabilidade),
    seErrar = chanceDeLembrar(horizonte, novaMemoria(m, 1, dias).estabilidade);
  return chance * seAcertar + (1 - chance) * seErrar - chanceDeLembrar(dias + horizonte, s);
}

/** Tudo o que já venceu, do mais importante para o menos: peso da matéria x ganho de revisar hoje. */
function vencidasPorPrioridade() {
  const p = plano(),
    t = agora(),
    horizonte = diasAteProva() || 90;
  return respondidas()
    .filter((id) => progresso.q[id][R.vence] && progresso.q[id][R.vence] <= t)
    .map((id) => [id, pesoDaMateria(porId.get(id).d, p) * ganhoDeRevisar(progresso.q[id], horizonte)])
    .sort((a, b) => b[1] - a[1])
    .map((x) => x[0]);
}

/** O que cabe hoje, descontando o que já foi feito. */
const filaDoDia = () => vencidasPorPrioridade().slice(0, Math.max(0, plano().limite - revisoesFeitasHoje()));

/** Quanto duas questões precisam ter em comum, de 0 a 1, para uma substituir a outra. */
const SEMELHANCA_MINIMA = 0.15;

const cachePalavras = new Map();
/** Enunciado sem a abertura padrão ("Acerca de..., julgue o item a seguir.") e sem o nome da prova. */
function semAbertura(t) {
  let x = t
    .replace(/^No item que avalie[^\n]{0,900}?(mencionad[oa]s\.|\n)/i, "")
    .replace(/\(?[^()\n]{0,90}[-–][^()\n]{0,60}(19|20)\d\d\)?/g, " ");
  for (let k = 0; k < 2; k++) {
    const y = x.replace(/^[\s\S]{0,350}?\bjulgue[^.:]{0,160}[.:]\s*/i, "");
    if (y.length < 40) break;
    x = y;
  }
  return x;
}
function palavrasDaQuestao(q) {
  if (!cachePalavras.has(q.id))
    cachePalavras.set(q.id, new Set(palavrasChave(semAbertura(q.t) + " " + q.o.map((o) => o[0]).join(" "))));
  return cachePalavras.get(q.id);
}

const cacheRaridade = new Map();
/** Raridade de cada palavra dentro do assunto: as que aparecem em quase toda questão valem pouco. */
function raridadeNoAssunto(q) {
  const k = q.d + "|" + q.as_;
  if (!cacheRaridade.has(k)) {
    const todas = banco.filter((x) => x.d === q.d && x.as_ === q.as_),
      conta = new Map();
    for (const x of todas) for (const w of palavrasDaQuestao(x)) conta.set(w, (conta.get(w) || 0) + 1);
    cacheRaridade.set(k, { todas, valor: (w) => Math.log((todas.length + 1) / (conta.get(w) || 1)) });
  }
  return cacheRaridade.get(k);
}

/** Questão ainda não feita, do mesmo assunto, que mais divide palavras raras com esta; nula se nenhuma servir. */
function questaoParecida(id, usadas) {
  const q = porId.get(id),
    a = palavrasDaQuestao(q),
    { todas, valor } = raridadeNoAssunto(q);
  let melhor = null,
    maior = SEMELHANCA_MINIMA;
  for (const x of todas) {
    if (x.id === id || x.an || x.inc || usadas.has(x.id)) continue;
    if (progresso.q[x.id] && progresso.q[x.id][R.tentativas]) continue;
    const b = palavrasDaQuestao(x);
    let iguais = 0,
      comum = 0,
      total = 0;
    for (const w of b) {
      total += valor(w);
      if (a.has(w)) {
        iguais++;
        comum += valor(w);
      }
    }
    for (const w of a) if (!b.has(w)) total += valor(w);
    if (iguais >= 4 && total && comum / total > maior) {
      maior = comum / total;
      melhor = x.id;
    }
  }
  return melhor;
}

/**
 * Troca parte das revisões por questões parecidas, para não decorar a letra: vale para a questão já respondida
 * duas vezes ou mais, uma vez sim, outra não. Devolve a fila e o par nova -> original.
 */
function alternarComParecidas(ids) {
  const par = {},
    usadas = new Set(ids);
  if (!plano().parecidas) return { fila: ids, par };
  const fila = ids.map((id) => {
    const n = progresso.q[id][R.tentativas] + (progresso.q[id][R.trocas] || 0);
    if (n < 2 || n % 2) return id;
    const nova = questaoParecida(id, usadas);
    if (!nova) return id;
    usadas.add(nova);
    par[nova] = id;
    return nova;
  });
  return { fila, par };
}

/** Texto mostrado depois da resposta: quando a questão volta. */
function textoProximaRevisao(id) {
  const r = progresso.q[id];
  if (!r) return "";
  if (r[R.vence] > agora()) {
    const n = diasEntre(agora(), r[R.vence]);
    const data = dataTexto(new Date(r[R.vence])).split("-").reverse().slice(0, 2).join("/");
    return n === 1 ? "Volta amanhã." : `Volta em ${n} dias (${data}).`;
  }
  if (r[R.dispensada]) return "Não volta nas revisões.";
  return diasAteProva() ? "Não precisa voltar antes da prova." : "";
}
