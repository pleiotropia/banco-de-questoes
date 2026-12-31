/*
 * Só na versão web instalável (PWA). O site publicado traz apenas o programa: as questões entram por um pacote que o
 * usuário carrega e que fica neste aparelho. Também faz aqui o que no APK é feito em Java: chave de IA, salvar arquivo,
 * enviar a outro app e botão voltar.
 */
"use strict";

window.PWA = (() => {
  const FORMATO = "banco-de-questoes";

  // ---------------------------------------------------------------- pacotes de questões
  const abrirBase = (nome, loja) =>
    new Promise((ok, er) => {
      const r = indexedDB.open(nome, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(loja);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => er(r.error);
    });
  const ler1 = async (nome, loja, k) => {
    const d = await abrirBase(nome, loja);
    try {
      return await new Promise((ok, er) => {
        const q = d.transaction(loja).objectStore(loja).get(k);
        q.onsuccess = () => ok(q.result);
        q.onerror = () => er(q.error);
      });
    } finally {
      d.close();
    }
  };
  const mudar = async (nome, loja, f) => {
    const d = await abrirBase(nome, loja);
    try {
      return await new Promise((ok, er) => {
        const t = d.transaction(loja, "readwrite");
        f(t.objectStore(loja));
        t.oncomplete = () => ok();
        t.onerror = t.onabort = () => er(t.error || new Error("gravação cancelada"));
      });
    } finally {
      d.close();
    }
  };
  const PAC = "banco-questoes-pacotes";

  /** Lê um arquivo de dados de um pacote já carregado. */
  async function ler(f) {
    const b = await ler1(PAC, "kv", "arq:" + f);
    if (!b) throw new Error("sem pacote: " + f);
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
  }

  /** Pacotes carregados: id -> {nome, arquivos, bytes, data}. */
  const lista = async () => (await ler1(PAC, "kv", "lista").catch(() => null)) || {};

  /** Formato do pacote: uma linha JSON com o índice e, em seguida, os arquivos compactados, um atrás do outro. */
  async function carregar(file, passo) {
    const ini = new Uint8Array(await file.slice(0, 65536).arrayBuffer()),
      fim = ini.indexOf(10);
    let h = null;
    try {
      h = JSON.parse(new TextDecoder().decode(ini.subarray(0, fim)));
    } catch (e) {}
    if (!h || h.formato !== FORMATO || !Array.isArray(h.arquivos))
      throw new Error("Este arquivo não é um pacote de questões do app.");
    const total = h.arquivos.reduce((s, a) => s + a[1], fim + 1);
    if (file.size !== total) throw new Error("O pacote está incompleto. Baixe o arquivo de novo.");
    if (navigator.storage && navigator.storage.persist) await navigator.storage.persist().catch(() => false);
    let p = fim + 1;
    for (let i = 0; i < h.arquivos.length; i++) {
      const [nome, n] = h.arquivos[i];
      passo(`Guardando ${i + 1} de ${h.arquivos.length}…`);
      const dados = await file.slice(p, p + n).arrayBuffer();
      p += n;
      await mudar(PAC, "kv", (s) => s.put(dados, "arq:" + nome));
    }
    const l = await lista(),
      velho = l[h.id];
    l[h.id] = { nome: h.nome, arquivos: h.arquivos.map((a) => a[0]), bytes: file.size, versao: h.versao };
    await mudar(PAC, "kv", (s) => {
      s.put(l, "lista");
      if (velho) velho.arquivos.filter((a) => !l[h.id].arquivos.includes(a)).forEach((a) => s.delete("arq:" + a));
    });
    return h;
  }

  async function remover(id) {
    const l = await lista();
    if (!l[id]) return;
    const a = l[id].arquivos;
    delete l[id];
    await mudar(PAC, "kv", (s) => {
      a.forEach((x) => s.delete("arq:" + x));
      s.put(l, "lista");
    });
  }

  /** Botão que escolhe e carrega um pacote. */
  function botaoCarregar(texto, classe) {
    const st = criar("div", { class: "mut", role: "status", style: "margin-top:8px" }),
      // sem "accept": o seletor do Android esconde extensões que não conhece
      inp = criar("input", { type: "file", style: "display:none", "aria-label": "Pacote de questões" }),
      bt = criar("button", { class: classe, onclick: () => inp.click() }, texto);
    inp.onchange = async () => {
      const f = inp.files[0];
      inp.value = "";
      if (!f) return;
      bt.disabled = true;
      try {
        const h = await carregar(f, (t) => (st.textContent = t));
        st.textContent = "Pronto. Abrindo…";
        try {
          localStorage.setItem(CHAVE_CONCURSO, h.id);
        } catch (e) {}
        location.reload();
      } catch (e) {
        st.textContent =
          e && e.name === "QuotaExceededError"
            ? "Não há espaço livre suficiente neste aparelho."
            : (e && e.message) || "Não consegui carregar o pacote.";
        bt.disabled = false;
      }
    };
    return [bt, inp, st];
  }

  /** Tela mostrada quando o concurso aberto ainda não tem pacote. */
  function telaSemPacote(c) {
    return criar(
      "div",
      { class: "card" },
      criar("b", {}, "Carregue as questões"),
      criar(
        "p",
        { class: "mut" },
        `Este site traz só o programa. As questões de "${c.n}" entram por um pacote, um arquivo com final .bq que você já tem. Ele fica guardado neste aparelho e não é enviado para lugar nenhum.`,
      ),
      ...botaoCarregar("Escolher pacote", "b"),
      cartaoInstalar(),
    );
  }

  /** Cartão da aba Mais. */
  function cartaoPacotes() {
    const corpo = criar("div", {}),
      c = criar(
        "div",
        { class: "card" },
        criar("b", {}, "Pacotes de questões"),
        criar(
          "div",
          { class: "mut", style: "margin:4px 0 8px" },
          "Ficam só neste aparelho. Carregar uma versão nova substitui a antiga e não mexe no seu progresso.",
        ),
        corpo,
        ...botaoCarregar("Carregar pacote", "b s"),
      );
    lista().then((l) =>
      corpo.replaceChildren(
        ...Object.keys(l).map((id) =>
          criar(
            "div",
            { style: "display:flex;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px" },
            criar("span", {}, `${l[id].nome} (${Math.max(1, Math.round(l[id].bytes / 1e6))} MB)`),
            criar(
              "button",
              {
                class: "b s sm",
                onclick: async () => {
                  if (!(await confirmar(`Remover as questões de ${l[id].nome}? O progresso continua salvo.`, "Remover")))
                    return;
                  await remover(id);
                  location.reload();
                },
              },
              "Remover",
            ),
          ),
        ),
      ),
    );
    return c;
  }

  // ---------------------------------------------------------------- instalação e atualização
  let convite = null;
  const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const locais = new Set();
  function cartaoInstalar() {
    const d = criar("div", {});
    const desenha = () => {
      if (instalado()) return d.replaceChildren();
      const ios = /iphone|ipad/i.test(navigator.userAgent);
      d.replaceChildren(
        criar(
          "div",
          { style: "border-top:1px solid var(--bd);margin-top:12px;padding-top:10px" },
          convite
            ? criar(
                "button",
                {
                  class: "b s",
                  onclick: async () => {
                    const x = convite;
                    convite = null;
                    await x.prompt();
                    await x.userChoice;
                    desenha();
                  },
                },
                "Instalar neste aparelho",
              )
            : criar(
                "span",
                { class: "mut" },
                ios
                  ? "Para instalar: no Safari, toque em Compartilhar e em Adicionar à Tela de Início. Instale antes de carregar as questões."
                  : "Para instalar: abra o menu do Chrome e toque em Instalar app ou Adicionar à tela inicial.",
              ),
        ),
      );
    };
    locais.add(desenha);
    desenha();
    return d;
  }
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    convite = e;
    locais.forEach((f) => f());
  });
  /** Faixa fixa "Há uma versão nova", com botão que ativa a versão que está esperando e recarrega o app. */
  function oferecerAtualizacao(esperando) {
    if (document.getElementById("faixa-atualizacao")) return;
    const faixa = criar(
      "div",
      { id: "faixa-atualizacao", class: "fb nt faixa", role: "status" },
      criar("span", {}, "Há uma versão nova do app."),
      criar(
        "span",
        { class: "faixa-botoes" },
        criar(
          "button",
          {
            class: "b sm",
            onclick: (e) => {
              e.target.disabled = true;
              e.target.textContent = "Atualizando…";
              esperando.postMessage({ tipo: "ativar" });
            },
          },
          "Atualizar agora",
        ),
        criar("button", { class: "b s sm", onclick: () => faixa.remove() }, "Depois"),
      ),
    );
    document.body.append(faixa);
  }
  if ("serviceWorker" in navigator)
    addEventListener("load", async () => {
      try {
        const tinha = !!navigator.serviceWorker.controller,
          r = await navigator.serviceWorker.register("sw.js");
        let recarregando = false;
        // a versão nova assumiu o controle: recarrega uma vez para o app inteiro vir dela (a sessão aberta já está guardada)
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (!tinha || recarregando) return;
          recarregando = true;
          if (typeof gravarTempo === "function") gravarTempo();
          location.reload();
        });
        // versão que ficou esperando de uma visita anterior
        if (r.waiting && tinha) oferecerAtualizacao(r.waiting);
        r.addEventListener("updatefound", () => {
          const n = r.installing;
          n.addEventListener("statechange", () => {
            if (n.state === "installed" && tinha) oferecerAtualizacao(n);
          });
        });
        // quem deixa o app aberto por horas também fica sabendo de versão nova
        setInterval(() => r.update().catch((e) => console.warn("Não consegui procurar versão nova do app", e)), 60 * 60 * 1000);
      } catch (e) {
        console.error("Não foi possível ativar o uso sem internet (service worker)", e);
        avisar("O uso sem internet não foi ativado neste aparelho. O app funciona, mas só com conexão.");
      }
    });

  // ---------------------------------------------------------------- chave de IA, cifrada
  // A chave que cifra é criada como "não exportável": o navegador faz a conta sem entregá-la nem a esta página.
  const COFRE = "banco-questoes-chaves",
    tem = new Set();
  const pronto = (async () => {
    const d = await abrirBase(COFRE, "kv");
    await new Promise((ok) => {
      const q = d.transaction("kv").objectStore("kv").getAllKeys();
      q.onsuccess = () => {
        q.result.filter((k) => k !== "mestra").forEach((k) => tem.add(k));
        ok();
      };
      q.onerror = () => ok();
    });
    d.close();
  })().catch(() => {});
  const mestra = async () => {
    let k = await ler1(COFRE, "kv", "mestra");
    if (!k) {
      k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      await mudar(COFRE, "kv", (s) => s.put(k, "mestra"));
    }
    return k;
  };
  let gravando = Promise.resolve();
  const guardarChave = (p, texto) => {
    if (texto) tem.add(p);
    else tem.delete(p);
    gravando = gravando
      .then(async () => {
        if (!texto) return mudar(COFRE, "kv", (s) => s.delete(p));
        const iv = crypto.getRandomValues(new Uint8Array(12)),
          c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await mestra(), new TextEncoder().encode(texto));
        return mudar(COFRE, "kv", (s) => s.put({ iv, c }, p));
      })
      .catch(() => tem.delete(p));
    return true;
  };
  const lerChave = async (p) => {
    await gravando;
    const x = await ler1(COFRE, "kv", p);
    return x
      ? new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv }, await mestra(), x.c))
      : null;
  };

  const ENDERECO = {
    gemini: (k, m) => [
      "https://generativelanguage.googleapis.com/v1beta/models" + (m ? `/${m}:generateContent` : "?pageSize=200"),
      { "x-goog-api-key": k },
    ],
    claude: (k, m) => [
      "https://api.anthropic.com/v1/" + (m ? "messages" : "models?limit=100"),
      { "x-api-key": k, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
    ],
    openai: (k, m) => [
      "https://api.openai.com/v1/" + (m ? "chat/completions" : "models"),
      { Authorization: "Bearer " + k },
    ],
  };
  async function pedir(id, p, m, corpo) {
    let st = 0,
      b = new Uint8Array();
    try {
      let k = null;
      try {
        k = await lerChave(p);
      } catch (e) {}
      if (!k) st = -2;
      else if (m && !/^[\w.-]+$/.test(m)) st = 404;
      else {
        const [u, h] = ENDERECO[p](k, m);
        const r = await fetch(u, {
          method: corpo ? "POST" : "GET",
          headers: corpo ? Object.assign({ "content-type": "application/json" }, h) : h,
          body: corpo || undefined,
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        b = new Uint8Array(await r.arrayBuffer());
        st = r.status;
      }
    } catch (e) {
      st = 0;
    }
    let s = "";
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    window.__ia(id, st, btoa(s));
  }

  /** Mesmos nomes da ponte Java do APK, para o resto do app não precisar saber onde está. */
  window.AndroidBridge = {
    iaTemChave: (p) => tem.has(p),
    iaChave: guardarChave,
    iaPedir: pedir,
    iaModelos: (id, p) => pedir(id, p, null, null),
    async enviarApp(app, texto) {
      if (navigator.share)
        try {
          await navigator.share({ text: texto });
          return;
        } catch (e) {
          if (e && e.name === "AbortError") return;
        }
      const ok = await copiarTexto(texto);
      if (ok) avisar("Pergunta copiada. Cole na conversa.");
    },
    saveText(nome, mime, texto) {
      const u = URL.createObjectURL(new Blob([texto], { type: mime })),
        a = criar("a", { href: u, download: nome });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
      avisar("Arquivo salvo nos downloads: " + nome);
    },
  };

  // ---------------------------------------------------------------- botão voltar
  history.replaceState({ raiz: 1 }, "");
  history.pushState({ app: 1 }, "");
  addEventListener("popstate", (e) => {
    if (!e.state || !e.state.raiz) return;
    if (window.__voltar && window.__voltar()) history.pushState({ app: 1 }, "");
    else history.back();
  });

  return { ler, pronto, telaSemPacote, cartaoPacotes, cartaoInstalar };
})();
