# Banco de Questões

App de treino de questões de concurso: trilha de estudo, simulado, caderno de erros, revisão espaçada e estatísticas. Instala no celular e funciona sem internet.

**Este repositório contém só o programa.** Nenhuma questão é distribuída aqui. O conteúdo entra por um pacote que cada pessoa carrega no próprio aparelho, ou por PDFs que ela já tem. Questões, progresso e chaves de IA ficam no aparelho.

## Arquivos

- `index.html`, `estilo.css`, `js/`: o app, em JavaScript puro, sem etapa de compilação.
- `js/00-pwa.js`: pacotes, instalação e o que é próprio da versão web.
- `sw.js`: uso sem internet.
- `importer.js`: leitura de PDFs, com a biblioteca [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0).
