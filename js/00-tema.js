/*
 * Modo claro, escuro ou igual ao do aparelho. Carregado no <head>, antes de desenhar a tela, para não piscar.
 */
"use strict";

const TEMA = {
  chave: "banco-questoes-tema",
  sistema: window.matchMedia("(prefers-color-scheme: dark)"),
  /** Escolha salva: "auto", "claro" ou "escuro". */
  escolha: "auto",
  escuro() {
    return this.escolha === "escuro" || (this.escolha === "auto" && this.sistema.matches);
  },
  aplicar() {
    const e = this.escuro();
    document.documentElement.dataset.tema = e ? "escuro" : "claro";
    // cor da barra do navegador ou do app instalado
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => (m.content = e ? "#14171c" : "#f7f6f2"));
    const b = document.getElementById("btema");
    if (b) {
      b.textContent = e ? "☀" : "☾";
      b.title = e ? "Usar modo claro" : "Usar modo escuro";
      b.setAttribute("aria-label", b.title);
    }
    document.querySelectorAll("[data-op-tema]").forEach((x) => {
      const on = x.dataset.opTema === this.escolha;
      x.classList.toggle("s", !on);
      x.setAttribute("aria-pressed", on);
    });
  },
  mudar(v) {
    this.escolha = v;
    try {
      localStorage.setItem(this.chave, v);
    } catch (e) {}
    this.aplicar();
  },
  /** Cartão da aba Mais. */
  cartao() {
    const d = document.createElement("div");
    d.className = "card";
    d.innerHTML =
      '<b>Aparência</b><div class="mut" style="margin:4px 0 8px">Automático acompanha o modo do seu aparelho.</div><div class="row">' +
      [
        ["auto", "Automático"],
        ["claro", "Claro"],
        ["escuro", "Escuro"],
      ]
        .map(([v, t]) => `<button class="b" style="flex:1 1 90px" data-op-tema="${v}">${t}</button>`)
        .join("") +
      "</div>";
    d.querySelectorAll("button").forEach((b) => {
      const on = b.dataset.opTema === this.escolha;
      b.classList.toggle("s", !on);
      b.setAttribute("aria-pressed", on);
      b.onclick = () => this.mudar(b.dataset.opTema);
    });
    return d;
  },
};
try {
  const v = localStorage.getItem(TEMA.chave);
  if (v === "claro" || v === "escuro") TEMA.escolha = v;
} catch (e) {}
TEMA.aplicar();
if (TEMA.sistema.addEventListener) TEMA.sistema.addEventListener("change", () => TEMA.aplicar());
document.addEventListener("DOMContentLoaded", () => {
  const b = document.getElementById("btema");
  if (b) b.onclick = () => TEMA.mudar(TEMA.escuro() ? "claro" : "escuro");
  TEMA.aplicar();
});
