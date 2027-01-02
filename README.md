# Treino de Questões

App pessoal. O endereço e os identificadores internos (`banco-questoes-…`) continuam com o nome antigo de propósito: trocá-los faria os aparelhos perderem pacotes, chaves e progresso.

App de treino de questões de concurso: trilha de estudo, simulado, caderno de erros, revisão espaçada e estatísticas. Instala no celular e funciona sem internet.

**Este repositório contém só o programa.** Nenhuma questão é distribuída aqui. O conteúdo entra por um pacote que cada pessoa carrega no próprio aparelho, ou por PDFs que ela já tem. Questões, progresso e chaves de IA ficam no aparelho.

## Arquivos

- `index.html`, `estilo.css`, `js/`: o app, em JavaScript puro, sem etapa de compilação.
- O app começa sem concurso nenhum ("Meus estudos", vazio): o concurso é criado ao importar o primeiro PDF. `CONCURSOS_ANTIGOS` (`js/01-estado.js`) só existe para devolver os concursos das versões antigas a quem já tinha pacote ou questões deles.
- `js/00-pwa.js`: pacotes, instalação e o que é próprio da versão web.
- `js/13d-pareto.js`: modo Pareto, que treina os assuntos que somam 80% das questões de prova da matéria, e o nível de alerta de cada assunto. Aceita uma tabela de incidência carregada pela pessoa (o repositório não traz nenhuma).
- `sw.js`: uso sem internet.
- `icones/`: logotipo (`logo.svg`) e ícones do app; `python icones/gerar_icones.py` gera os PNG.
- `importer-gran.js`: leitura dos PDFs do Gran Cursos ("PDF Sintético": enunciados numerados, gabarito em lista e gabarito comentado). O `importer.js` escolhe sozinho entre o formato do Estratégia e o do Gran.
- `importer.js`: leitura de PDFs, com a biblioteca [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0).
- `falha-de-carga.js`: mostra uma mensagem com botão de recarregar se o app não conseguir abrir.
- `pdf.min.js`, `pdf.worker.min.js`: PDF.js **3.11.174**, copiado sem alterações (Apache 2.0). Para atualizar, troque os dois arquivos e rode `python montar.py`.

## Desenvolvimento

Não há etapa de compilação nem dependências. Precisa de Node 20+ e Python 3.

```
npm run verificar      # sintaxe dos scripts e lista de cache do sw.js
npm test               # testes da revisão espaçada e da junção de progresso
python montar.py       # atualiza a versão do cache em sw.js
```

**Sempre que mudar qualquer arquivo do app, rode `python montar.py`.** O `sw.js` guarda uma versão calculada a partir do conteúdo dos arquivos; sem atualizá-la, quem já instalou o app continua com a versão antiga. O CI (`.github/workflows/verificar.yml`) falha se ela estiver desatualizada.

Para um arquivo novo do app: crie-o, inclua no `index.html` e na lista `ARQUIVOS` do `sw.js`, e rode `python montar.py`.

Os testes carregam os mesmos `js/*.js` do navegador em um contexto do Node (`testes/carregar.js`), então testam o código real.
