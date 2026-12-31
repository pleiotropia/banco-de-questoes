/* Guarda o programa para abrir sem internet. A versão é atualizada por montar.py: a versão muda quando qualquer arquivo muda. */
"use strict";
const PREFIXO = "banco-questoes-",
  CACHE = PREFIXO + "0ae4a6adbf7e",
  ARQUIVOS = [
  "./",
  "estilo.css",
  "importer.js",
  "falha-de-carga.js",
  "manifest.webmanifest",
  "icones/icone-192.png",
  "icones/icone-512.png",
  "js/00-pwa.js",
  "js/01-estado.js",
  "js/02-progresso.js",
  "js/02b-memoria.js",
  "js/03-armazenamento.js",
  "js/04-concursos-e-abas.js",
  "js/05-filtros.js",
  "js/06-trilha.js",
  "js/07-resolver.js",
  "js/08-simulado.js",
  "js/09-cartoes.js",
  "js/10-desempenho.js",
  "js/11-caderno-de-erros.js",
  "js/12a-ia-texto.js",
  "js/12-ia.js",
  "js/13a-revisao-calculos.js",
  "js/13-revisao.js",
  "js/13b-edital-leitura.js",
  "js/13c-estudo.js",
  "js/14-edital.js",
  "js/15-mais.js"
];
// Só servem para importar PDF: se falharem, o app ainda instala e abre sem internet.
const OPCIONAIS = ["pdf.min.js", "pdf.worker.min.js"];
self.addEventListener("install", (e) => {
  const pedir = (u) => new Request(u, { cache: "reload" });
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await c.addAll(ARQUIVOS.map(pedir));
      const r = await Promise.allSettled(OPCIONAIS.map((u) => c.add(pedir(u))));
      r.forEach((x, i) => x.status === "rejected" && console.warn("sw: não guardou " + OPCIONAIS[i], x.reason));
    }),
  );
});
self.addEventListener("activate", (e) => {
  // outros apps do mesmo endereço (usuario.github.io) têm os próprios caches: só apaga os deste
  e.waitUntil(
    caches
      .keys()
      .then((l) => Promise.all(l.filter((k) => k.startsWith(PREFIXO) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
// a página pede para ativar a versão nova quando o usuário toca em "Atualizar agora"
self.addEventListener("message", (e) => {
  if (e.data && e.data.tipo === "ativar") self.skipWaiting();
});
self.addEventListener("fetch", (e) => {
  const r = e.request,
    u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const g = await c.match(r.mode === "navigate" ? "./" : r, { ignoreSearch: true });
      if (g) return g;
      try {
        const rede = await fetch(r);
        // Guarda o que veio da rede (ex.: PDF.js na primeira importação) para a próxima vez sem internet.
        if (rede.ok && rede.type === "basic") c.put(r, rede.clone()).catch((er) => console.warn("sw: não guardou " + r.url, er));
        return rede;
      } catch (er) {
        // Sem internet e fora do cache: resposta clara em vez de erro de rede sem explicação.
        return new Response("Sem internet e este arquivo ainda não foi guardado no aparelho.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    }),
  );
});
