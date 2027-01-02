"""Atualiza a versão do cache do sw.js.

A versão é um hash do conteúdo de todos os arquivos que o app serve. Quando qualquer um muda, o hash muda e os
aparelhos baixam a versão nova. Rode `python montar.py` depois de editar qualquer arquivo do app, e
`python montar.py --conferir` para só checar (é o que o CI faz).
"""
import hashlib
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).parent
SW = RAIZ / "sw.js"
PADRAO_VERSAO = re.compile(r'(CACHE = PREFIXO \+ ")[0-9a-f]+(")')


def arquivos_servidos(texto_sw: str) -> list[str]:
    """Arquivos listados no sw.js (obrigatórios e opcionais) mais o index.html, que a lista chama de './'."""
    nomes = re.findall(r'"([^"]+\.(?:css|js|webmanifest|png|svg))"', texto_sw)
    return sorted(set(nomes) | {"index.html"})


def calcular_versao(texto_sw: str) -> str:
    resumo = hashlib.sha256()
    for nome in arquivos_servidos(texto_sw):
        caminho = RAIZ / nome
        if not caminho.is_file():
            sys.exit(f"montar.py: {nome} está no sw.js mas não existe")
        dados = caminho.read_bytes()
        if not nome.endswith(".png"):
            # o Git no Windows pode trocar LF por CRLF ao baixar; o hash tem de ser o mesmo no CI (Linux)
            dados = dados.replace(b"\r\n", b"\n")
        resumo.update(dados)
    return resumo.hexdigest()[:12]


def main() -> int:
    texto = SW.read_text(encoding="utf-8")
    versao = calcular_versao(texto)
    atual = PADRAO_VERSAO.search(texto)
    if not atual:
        sys.exit("montar.py: não achei a linha CACHE no sw.js")
    if "--conferir" in sys.argv:
        if f'"{versao}"' not in atual.group(0):
            print(f"sw.js desatualizado: a versão deveria ser {versao}. Rode: python montar.py")
            return 1
        print(f"sw.js em dia (versão {versao})")
        return 0
    SW.write_text(PADRAO_VERSAO.sub(rf"\g<1>{versao}\g<2>", texto), encoding="utf-8", newline="")
    print(f"sw.js atualizado para a versão {versao}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
