/* Guarda o programa para abrir sem internet. Gerado por montar.py: a versão muda quando qualquer arquivo muda. */
"use strict";
const PREFIXO = "banco-questoes-",
  CACHE = PREFIXO + "a7fde2810e79",
  ARQUIVOS = [
  "./",
  "estilo.css",
  "importer.js",
  "pdf.min.js",
  "pdf.worker.min.js",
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
  "js/12-ia.js",
  "js/13-revisao.js",
  "js/14-edital.js",
  "js/15-mais.js"
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: "reload" })))));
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
self.addEventListener("fetch", (e) => {
  const r = e.request,
    u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const g = await c.match(r.mode === "navigate" ? "./" : r, { ignoreSearch: true });
      return g || fetch(r);
    }),
  );
});
