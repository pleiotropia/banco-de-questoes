/*
 * Rede de segurança da primeira tela: se um script falhar antes do app desenhar, troca "Abrindo o app…"
 * por uma mensagem com botão para recarregar. Fica fora dos outros arquivos para rodar mesmo se eles quebrarem.
 */
"use strict";

(() => {
  const mostrarFalha = (detalhe) => {
    const carga = document.getElementById("carga");
    // Só age enquanto a tela inicial ainda está lá; depois que o app desenha, o card some.
    if (!carga || !carga.isConnected) return;
    console.error("O app não terminou de abrir", detalhe);
    carga.textContent = "Não foi possível abrir o app. ";
    const botao = document.createElement("button");
    botao.type = "button";
    botao.textContent = "Recarregar";
    botao.addEventListener("click", () => location.reload());
    carga.append(botao);
  };
  addEventListener("error", (ev) => mostrarFalha(ev.error || ev.message));
  addEventListener("unhandledrejection", (ev) => mostrarFalha(ev.reason));
})();
