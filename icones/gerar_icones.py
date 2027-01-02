"""Gera os ícones PNG do app a partir do mesmo desenho de icones/logo.svg (Pillow, sem outras dependências).

Uso: python icones/gerar_icones.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

AQUI = Path(__file__).parent
AZUL_CLARO, AZUL_ESCURO = (37, 99, 235), (30, 58, 138)
BRANCO, AMARELO = (255, 255, 255), (251, 191, 36)
S = 4  # supersampling para bordas suaves


def gradiente(n):
    img = Image.new("RGB", (n, n))
    px = img.load()
    for y in range(n):
        for x in range(n):
            t = (x + y) / (2 * n)
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(AZUL_CLARO, AZUL_ESCURO))
    return img


def linha(d, pts, largura, cor):
    """Traço com pontas arredondadas."""
    r = largura / 2
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        d.line([(x0, y0), (x1, y1)], fill=cor, width=round(largura))
    for x, y in pts:
        d.ellipse([x - r, y - r, x + r, y + r], fill=cor)


def desenho(tamanho, escala, cantos):
    """Desenha o símbolo (um Q com um visto dentro) numa grade de 512; `escala` encolhe o símbolo no centro."""
    n = tamanho * S
    img = gradiente(n).convert("RGBA")
    d = ImageDraw.Draw(img)
    k = n / 512 * escala
    o = n * (1 - escala) / 2  # deslocamento para centralizar
    P = lambda x, y: (o + x * k, o + y * k)
    cx, cy, r, w = 256, 236, 122, 46
    a, b = P(cx - r, cy - r), P(cx + r, cy + r)
    d.ellipse([a[0], a[1], b[0], b[1]], outline=BRANCO, width=round(w * k))
    linha(d, [P(210, 240), P(242, 274), P(304, 202)], 38 * k, AMARELO)
    linha(d, [P(336, 316), P(386, 368)], 50 * k, BRANCO)
    if cantos:
        m = Image.new("L", (n, n), 0)
        ImageDraw.Draw(m).rounded_rectangle([0, 0, n - 1, n - 1], radius=n * 0.22, fill=255)
        img.putalpha(m)
    return img.resize((tamanho, tamanho), Image.LANCZOS)


for nome, tam, escala, cantos in [
    ("icone-512.png", 512, 1.0, True),
    ("icone-192.png", 192, 1.0, True),
    ("icone-180.png", 180, 0.92, False),  # iOS arredonda sozinho
    ("icone-mascara-512.png", 512, 0.74, False),  # área segura dos ícones adaptáveis
]:
    desenho(tam, escala, cantos).save(AQUI / nome, optimize=True)
    print("ok", nome)
