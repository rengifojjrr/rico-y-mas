#!/usr/bin/env python3
"""Ilustraciones propias de los productos de la demo (assets/img/<nombre>.svg).

Dibujos planos y sencillos con la paleta de Rico y Más: fondo marfil, acentos
en rojo y trazo carbón. Ninguna marca real: las etiquetas dicen solo qué es.
Se generan desde aquí para que se puedan rehacer y revisar; el nombre del
archivo es la columna `img` del producto en la semilla
(rym_privado.sembrar_ext_catalogo_cuba).

    python3 tools/generar_imagenes.py              # escribe los SVG
    python3 tools/generar_imagenes.py --comprobar  # falla si alguno no está al día
"""
import os
import sys

RAIZ = os.path.normpath(os.path.join(os.path.dirname(__file__), '..'))
DESTINO = os.path.join(RAIZ, 'assets', 'img')

MARFIL = '#F8F2DB'
ROJO = '#B10B16'
CARBON = '#272321'
BLANCO = '#FFFFFF'
FUENTE = "'Open Sans Condensed','Arial Narrow',Arial,sans-serif"
T = 'stroke="%s" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"' % CARBON


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def texto(x, y, s, tam=30, color=CARBON, peso=700):
    return ('<text x="%d" y="%d" text-anchor="middle" font-family="%s" font-weight="%d" font-size="%d" fill="%s">%s</text>'
            % (x, y, FUENTE, peso, tam, color, esc(s)))


def cabe(s, ancho, tam):
    """Tamaño de letra para que `s` quepa en `ancho` (≈0,62 em por letra en la fuente de reserva)."""
    return max(14, min(tam, int((ancho - 14) / (0.62 * max(len(s), 1)))))


def etiqueta(x, y, w, h, l1, l2=None, fondo=ROJO, color=BLANCO):
    s = '<rect x="%d" y="%d" width="%d" height="%d" rx="10" fill="%s"/>' % (x, y, w, h, fondo)
    if l2:
        s += (texto(x + w // 2, y + h // 2 - 4, l1, cabe(l1, w, 28), color)
              + texto(x + w // 2, y + h // 2 + 24, l2, cabe(l2, w, 20), color, 600))
    else:
        s += texto(x + w // 2, y + h // 2 + 10, l1, cabe(l1, w, 28), color)
    return s


# --- formas -------------------------------------------------------------------
def bolsa(color, l1, l2=None):
    return ('<path d="M120 110 Q120 86 144 86 L256 86 Q280 86 280 110 L292 318 Q294 340 270 340 L130 340 Q106 340 108 318 Z" fill="%s" %s/>'
            '<path d="M128 110 L272 110" stroke="%s" stroke-width="4" stroke-dasharray="10 8"/>' % (color, T, CARBON)
            + etiqueta(132, 180, 136, 96, l1, l2))


def saco(color, l1, l2=None):
    return ('<path d="M110 120 Q200 70 290 120 L300 320 Q300 346 270 346 L130 346 Q100 346 100 320 Z" fill="%s" %s/>'
            '<path d="M150 104 Q200 120 250 104" fill="none" %s/>' % (color, T, T)
            + etiqueta(128, 200, 144, 100, l1, l2))


def botella(color, liquido, l1, l2=None, tapa=ROJO):
    return ('<rect x="176" y="58" width="48" height="34" rx="6" fill="%s" %s/>'
            '<path d="M180 92 L220 92 L222 120 Q262 140 262 180 L262 326 Q262 346 242 346 L158 346 Q138 346 138 326 L138 180 Q138 140 178 120 Z" fill="%s" %s/>'
            '<path d="M146 190 L254 190 L254 326 Q254 338 242 338 L158 338 Q146 338 146 326 Z" fill="%s" opacity=".55"/>'
            % (tapa, T, color, T, liquido)
            + etiqueta(144, 210, 112, 84, l1, l2))


def carton(color, l1, l2=None):
    return ('<path d="M140 110 L200 70 L260 110 L260 340 L140 340 Z" fill="%s" %s/>'
            '<path d="M140 110 L260 110" %s/><rect x="214" y="70" width="16" height="22" fill="%s" %s/>' % (color, T, T, ROJO, T)
            + etiqueta(148, 170, 104, 104, l1, l2))


def lata(color, l1, l2=None):
    return ('<rect x="128" y="120" width="144" height="210" rx="14" fill="%s" %s/>'
            '<ellipse cx="200" cy="120" rx="72" ry="18" fill="#d9d4c7" %s/>' % (color, T, T)
            + etiqueta(136, 180, 128, 100, l1, l2))


def latas(color, l1, l2=None):
    s = ''
    for i, x in enumerate((92, 160, 228)):
        s += ('<rect x="%d" y="%d" width="80" height="150" rx="10" fill="%s" %s/>'
              '<ellipse cx="%d" cy="%d" rx="40" ry="10" fill="#d9d4c7" %s/>' % (x, 150 + (i % 2) * 20, color, T, x + 40, 150 + (i % 2) * 20, T))
    return s + etiqueta(110, 300, 180, 64, l1, l2)


def huevos(filas, l1, l2=None):
    s = '<rect x="80" y="170" width="240" height="130" rx="16" fill="#d8c9a3" %s/>' % T
    cols = 4 if filas == 3 else 3
    for f in range(filas if filas < 3 else 2):
        for c in range(cols):
            x = 112 + c * (176 // (cols - 1))
            y = 196 + f * 48
            s += '<ellipse cx="%d" cy="%d" rx="24" ry="30" fill="%s" %s/>' % (x, y - 10, '#f3e3c3', T)
    return s + etiqueta(124, 312, 152, 60, l1, l2)


def bandeja(carne, l1, l2=None, forma='pieza'):
    s = '<path d="M80 200 L320 200 L300 300 L100 300 Z" fill="#ffffff" %s/>' % T
    if forma == 'pieza':
        s += '<path d="M130 210 Q150 150 210 160 Q290 170 270 230 Q250 270 180 260 Q120 250 130 210 Z" fill="%s" %s/>' % (carne, T)
        s += '<path d="M240 190 L292 150" %s/><circle cx="296" cy="146" r="10" fill="#f6efe0" %s/>' % (T, T)
    elif forma == 'molida':
        for i in range(9):
            x, y = 140 + (i % 3) * 60, 200 + (i // 3) * 22
            s += '<circle cx="%d" cy="%d" r="22" fill="%s" %s/>' % (x, y, carne, T)
    elif forma == 'lomo':
        s += '<rect x="120" y="190" width="160" height="70" rx="34" fill="%s" %s/>' % (carne, T)
        s += '<path d="M150 200 L150 250 M190 200 L190 250 M230 200 L230 250" stroke="#f6efe0" stroke-width="5"/>'
    else:  # salchichas
        for i in range(4):
            s += '<rect x="%d" y="%d" width="170" height="30" rx="15" fill="%s" %s/>' % (115, 178 + i * 22, carne, T)
    return s + etiqueta(130, 312, 140, 60, l1, l2)


def queso(l1, l2=None):
    return ('<path d="M90 280 L300 280 L300 200 L120 160 Z" fill="#f4c542" %s/><path d="M90 280 L120 160 L300 200" fill="none" %s/>'
            '<circle cx="180" cy="240" r="12" fill="#e2ad22"/><circle cx="240" cy="250" r="9" fill="#e2ad22"/><circle cx="260" cy="225" r="7" fill="#e2ad22"/>'
            % (T, T) + etiqueta(130, 300, 140, 60, l1, l2))


def caja(color, l1, l2=None):
    return ('<path d="M110 130 L250 100 L300 130 L300 330 L160 350 L110 330 Z" fill="%s" %s/>'
            '<path d="M110 130 L160 150 L300 130 M160 150 L160 350" fill="none" %s/>' % (color, T, T)
            + etiqueta(170, 200, 120, 96, l1, l2))


def pan(l1, l2=None):
    return ('<path d="M90 280 L90 190 Q90 130 150 130 L250 130 Q310 130 310 190 L310 280 Z" fill="#d89a52" %s/>'
            '<path d="M140 160 L170 190 M190 156 L220 186 M240 160 L270 190" stroke="#a96a2a" stroke-width="6" stroke-linecap="round"/>'
            % T + etiqueta(120, 296, 160, 60, l1, l2))


def platano(l1, l2=None):
    s = ''
    for i, r in enumerate((-18, 0, 18)):
        s += ('<path d="M120 250 Q190 300 290 200 Q300 190 288 186 Q200 250 130 230 Z" fill="#7fae3a" %s transform="rotate(%d 200 230)"/>'
              % (T, r))
    return s + etiqueta(120, 304, 160, 60, l1, l2)


def papas(l1, l2=None):
    s = ''
    for x, y, rx in ((150, 230, 50), (240, 226, 56), (196, 180, 48), (200, 268, 52)):
        s += '<ellipse cx="%d" cy="%d" rx="%d" ry="38" fill="#c79a5a" %s/>' % (x, y, rx, T)
    return s + etiqueta(120, 308, 160, 60, l1, l2)


def rollos(l1, l2=None):
    s = '<rect x="96" y="120" width="208" height="210" rx="18" fill="#e9f1f7" %s/>' % T
    for f in range(2):
        for c in range(3):
            s += '<circle cx="%d" cy="%d" r="28" fill="#ffffff" %s/><circle cx="%d" cy="%d" r="9" fill="#d9d4c7"/>' % (
                140 + c * 60, 160 + f * 62, T, 140 + c * 60, 160 + f * 62)
    return s + etiqueta(120, 280, 160, 60, l1, l2)


def barras(color, n, l1, l2=None):
    s = ''
    for i in range(n):
        s += '<rect x="%d" y="%d" width="170" height="56" rx="18" fill="%s" %s/>' % (115, 150 + i * 50, color, T)
    return s + etiqueta(120, 160 + n * 50 + 10, 160, 60, l1, l2)


def tubo(l1, l2=None):
    return ('<path d="M100 170 L280 150 L300 250 L110 250 Q90 250 90 230 L90 190 Q90 172 100 170 Z" fill="#ffffff" %s/>'
            '<rect x="296" y="180" width="30" height="50" rx="6" fill="%s" %s/>' % (T, ROJO, T)
            + etiqueta(120, 270, 160, 60, l1, l2))


def olla(color, l1, l2=None, asas=True, alto=110):
    y = 330 - alto
    s = '<path d="M110 %d L290 %d L280 330 Q280 342 266 342 L134 342 Q120 342 120 330 Z" fill="%s" %s/>' % (y, y, color, T)
    s += '<path d="M100 %d Q200 %d 300 %d" fill="#d9d4c7" %s/><circle cx="200" cy="%d" r="10" fill="%s" %s/>' % (y, y - 40, y, T, y - 26, CARBON, T)
    if asas:
        s += '<path d="M110 %d L80 %d M290 %d L320 %d" %s/>' % (y + 20, y + 20, y + 20, y + 20, T)
    return s + etiqueta(140, y + 30, 120, 60, l1, l2)


def olla_multiuso(l1, l2=None):
    return ('<rect x="100" y="150" width="200" height="190" rx="60" fill="#f4f4f4" %s/>'
            '<path d="M110 170 Q200 120 290 170" fill="#d9d4c7" %s/><rect x="170" y="290" width="60" height="22" rx="6" fill="%s"/>'
            % (T, T, ROJO) + etiqueta(130, 200, 140, 70, l1, l2))


def olla_presion(l1, l2=None):
    return olla('#cfd6dc', l1, l2, asas=False) + '<path d="M290 230 L350 214" %s/><rect x="186" y="150" width="28" height="30" rx="5" fill="%s" %s/>' % (T, ROJO, T)


def juego_ollas(l1, l2=None):
    s = ('<path d="M70 230 L190 230 L184 320 Q184 330 172 330 L88 330 Q76 330 76 320 Z" fill="%s" %s/>'
         '<path d="M200 200 L340 200 L332 320 Q332 332 318 332 L222 332 Q208 332 208 320 Z" fill="%s" %s/>'
         '<path d="M190 250 L220 250" %s/>' % (CARBON, T, '#3a3431', T, T))
    return s + etiqueta(120, 120, 160, 64, l1, l2)


def cafetera(l1, l2=None):
    return ('<path d="M150 200 L250 200 L268 330 L132 330 Z" fill="#c9ced3" %s/>'
            '<path d="M160 200 L180 110 L220 110 L240 200" fill="#dde1e4" %s/>'
            '<path d="M220 120 L262 100 M250 230 Q300 240 290 300" fill="none" %s/><circle cx="200" cy="100" r="12" fill="%s" %s/>'
            % (T, T, T, CARBON, T) + etiqueta(140, 250, 120, 60, l1, l2))


def cocina_induccion(l1, l2=None):
    return ('<rect x="70" y="160" width="260" height="150" rx="18" fill="%s" %s/>'
            '<circle cx="145" cy="225" r="44" fill="none" stroke="#8a8582" stroke-width="5"/>'
            '<circle cx="255" cy="225" r="44" fill="none" stroke="#8a8582" stroke-width="5"/>'
            '<rect x="150" y="282" width="100" height="14" rx="7" fill="%s"/>' % (CARBON, T, ROJO)
            + etiqueta(120, 90, 160, 60, l1, l2))


def horno(l1, l2=None):
    return ('<rect x="70" y="140" width="260" height="180" rx="18" fill="#e4e0d8" %s/>'
            '<rect x="90" y="166" width="170" height="128" rx="10" fill="%s" %s/>'
            '<circle cx="296" cy="190" r="14" fill="%s" %s/><circle cx="296" cy="240" r="14" fill="%s" %s/>'
            % (T, CARBON, T, ROJO, T, ROJO, T) + etiqueta(120, 60, 160, 60, l1, l2))


def licuadora(l1, l2=None):
    return ('<path d="M150 90 L250 90 L240 240 L160 240 Z" fill="#dff1f8" %s/><rect x="140" y="76" width="120" height="20" rx="6" fill="%s" %s/>'
            '<path d="M140 240 L260 240 L280 330 L120 330 Z" fill="%s" %s/><circle cx="200" cy="290" r="14" fill="%s"/>'
            % (T, CARBON, T, ROJO, T, BLANCO) + etiqueta(260, 120, 120, 60, l1, l2).replace('x="260"', 'x="262"'))


def ventilador(l1, l2=None):
    s = '<circle cx="200" cy="160" r="100" fill="#eef4f6" %s/>' % T
    for r in (0, 120, 240):
        s += '<ellipse cx="200" cy="112" rx="26" ry="46" fill="%s" opacity=".85" transform="rotate(%d 200 160)"/>' % (ROJO, r)
    s += '<circle cx="200" cy="160" r="16" fill="%s"/><path d="M200 260 L200 330 M150 340 L250 340" %s/>' % (CARBON, T)
    return s + etiqueta(270, 300, 110, 56, l1, l2)


def toallas(l1, l2=None):
    s = ''
    for i, c in enumerate(('#7fb7c9', '#f2a7a0', '#f3d27b', '#b9d6a4')):
        s += '<rect x="100" y="%d" width="200" height="44" rx="12" fill="%s" %s/>' % (120 + i * 46, c, T)
    return s + etiqueta(120, 318, 160, 56, l1, l2)


def cesta(cosas, l1, l2=None):
    s = ''
    for i, c in enumerate(cosas):
        x = 120 + i * (160 // max(len(cosas) - 1, 1))
        s += '<rect x="%d" y="%d" width="56" height="110" rx="12" fill="%s" %s/>' % (x - 28, 120 + (i % 2) * 20, c, T)
    s += ('<path d="M80 210 L320 210 L294 340 L106 340 Z" fill="#c8894a" %s/>'
          '<path d="M100 250 L300 250 M108 290 L292 290" stroke="#9c6430" stroke-width="5"/>'
          '<path d="M120 210 Q200 90 280 210" fill="none" stroke="#9c6430" stroke-width="10"/>' % T)
    return s + etiqueta(110, 350, 180, 44, l1, l2).replace('height="44"', 'height="44"')


# --- catálogo -----------------------------------------------------------------
IMAGENES = {
    # equipo y hogar
    'olla-multiuso': lambda: olla_multiuso('OLLA', '6 L'),
    'ventilador': lambda: ventilador('18"'),
    'horno': lambda: horno('HORNO', '25 L'),
    'cafetera': lambda: cafetera('6 TAZAS'),
    'cocina-induccion': lambda: cocina_induccion('INDUCCIÓN', '2 hornillas'),
    'toallas': lambda: toallas('TOALLAS', '4 piezas'),
    'olla-presion': lambda: olla_presion('PRESIÓN', '6 L'),
    'licuadora': lambda: licuadora('600 W'),
    'juego-ollas': lambda: juego_ollas('OLLAS', '7 piezas'),
    # despensa
    'arroz': lambda: bolsa('#fbfaf5', 'ARROZ', '1 kg'),
    'aceite': lambda: botella('#f7e7a6', '#e9b928', 'ACEITE', '1 L'),
    'frijoles': lambda: lata('#3a3431', 'FRIJOLES', '425 g'),
    'azucar': lambda: bolsa('#ffffff', 'AZÚCAR', '1 kg'),
    'espaguetis': lambda: caja('#f3d27b', 'PASTA', '500 g'),
    'atun': lambda: lata('#5f8fb0', 'ATÚN', '170 g'),
    'saco-arroz': lambda: saco('#efe6cc', 'ARROZ', '10 kg'),
    # lácteos y huevos
    'huevos': lambda: huevos(3, 'HUEVOS', '30'),
    'huevos-12': lambda: huevos(2, 'HUEVOS', '12'),
    'leche': lambda: carton('#ffffff', 'LECHE', '1 L'),
    'leche-polvo': lambda: bolsa('#e6f0f7', 'LECHE', 'polvo 1 kg'),
    'queso': lambda: queso('QUESO', '1 kg'),
    # carnes
    'pollo': lambda: bandeja('#f2c9a0', 'POLLO', '4,5 kg'),
    'picadillo': lambda: bandeja('#e9a68a', 'PICADILLO', '1 kg', 'molida'),
    'cerdo': lambda: bandeja('#e8998c', 'CERDO', '1 kg', 'lomo'),
    'salchichas': lambda: bandeja('#d9785f', 'SALCHICHAS', '500 g', 'salchichas'),
    # frutas y verduras
    'papa': lambda: papas('PAPA', '5 kg'),
    'platano': lambda: platano('PLÁTANO', '2 kg'),
    # café y dulces
    'cafe': lambda: bolsa('#5a3a28', 'CAFÉ', '250 g'),
    'galletas': lambda: caja('#f6d8a8', 'GALLETAS', '200 g'),
    'chocolate': lambda: bolsa('#7a4a2e', 'CHOCOLATE', '400 g'),
    # bebidas
    'agua': lambda: botella('#dff1f8', '#9fd3e6', 'AGUA', '1,5 L ×6', tapa='#2f7fb5'),
    'refresco-caja': lambda: latas(ROJO, 'COLA', '24 latas'),
    'refresco': lambda: botella('#e7d3c8', '#4a2a1e', 'COLA', '1,5 L'),
    'jugo-mango': lambda: carton('#f7c25b', 'MANGO', '1 L'),
    # limpieza y aseo
    'detergente': lambda: caja('#6fb0d8', 'DETERGENTE', '1 kg'),
    'jabon-lavar': lambda: barras('#8fc7e8', 3, 'JABÓN', '3 barras'),
    'lavavajillas': lambda: botella('#d8f0b8', '#9ccc55', 'FREGAR', '750 ml', tapa='#5a9a2a'),
    'cloro': lambda: botella('#ffffff', '#e8eef2', 'CLORO', '1 L', tapa='#2f7fb5'),
    'papel-higienico': lambda: rollos('PAPEL', '12 rollos'),
    'jabon-tocador': lambda: barras('#f6c6d4', 2, 'JABÓN', '4 × 90 g'),
    'pasta-dental': lambda: tubo('DENTAL', '100 ml'),
    # bodegón express
    'pan': lambda: pan('PAN', '500 g'),
    # combos
    'combo-despensa': lambda: cesta(['#fbfaf5', '#f7e7a6', '#3a3431', '#f3d27b'], 'DESPENSA'),
    'combo-desayuno': lambda: cesta(['#5a3a28', '#ffffff', '#f6d8a8'], 'DESAYUNO'),
    'combo-limpieza': lambda: cesta(['#6fb0d8', '#d8f0b8', '#ffffff', '#8fc7e8'], 'LIMPIEZA'),
    # catálogo ampliado (20261209100000_rym_catalogo_ampliado.sql): respaldo de la foto de assets/img/fotos/
    'arroz-5': lambda: saco('#fbfaf5', 'ARROZ', '5 kg'),
    'frijoles-rojos': lambda: bolsa('#b5463a', 'FRIJOLES', 'colorados 1 kg'),
    'chicharos': lambda: bolsa('#f2d36b', 'CHÍCHAROS', '500 g'),
    'lentejas': lambda: bolsa('#a07a4a', 'LENTEJAS', '500 g'),
    'garbanzos': lambda: bolsa('#e8c98f', 'GARBANZOS', '500 g'),
    'harina': lambda: bolsa('#ffffff', 'HARINA', 'trigo 1 kg'),
    'harina-maiz': lambda: bolsa('#f5d76e', 'HARINA', 'maíz 1 kg'),
    'coditos': lambda: caja('#f3d27b', 'CODITOS', '500 g'),
    'avena': lambda: caja('#e9d8b4', 'AVENA', '500 g'),
    'sal': lambda: bolsa('#eef4f8', 'SAL', '1 kg'),
    'azucar-morena': lambda: bolsa('#c58a4a', 'AZÚCAR', 'morena 1 kg'),
    'vinagre': lambda: botella('#f4f4ec', '#f0ead2', 'VINAGRE', '1 L'),
    'comino': lambda: lata('#c8902e', 'COMINO', '50 g'),
    'aceite-oliva': lambda: botella('#dfe7b0', '#a9b83a', 'OLIVA', '500 ml', tapa='#4d6b2a'),
    'mayonesa': lambda: lata('#fbf3d5', 'MAYONESA', '400 g'),
    'pure-tomate': lambda: lata('#e2553f', 'TOMATE', 'puré 400 g'),
    'sardinas': lambda: lata('#5f8fb0', 'SARDINAS', '125 g'),
    'maiz-lata': lambda: lata('#f2c94c', 'MAÍZ', '340 g'),
    'melocotones': lambda: lata('#f4a261', 'MELOCOTÓN', '820 g'),
    'carne-lata': lambda: lata('#c98b7a', 'CARNE', '340 g'),
    'pechuga': lambda: bandeja('#f2c9a0', 'PECHUGA', '2 kg'),
    'alas': lambda: bandeja('#f2c9a0', 'ALAS', '2 kg'),
    'pollo-entero': lambda: bandeja('#f2c9a0', 'POLLO', 'entero 1,8 kg'),
    'chuletas': lambda: bandeja('#e8998c', 'CHULETAS', '1 kg', 'lomo'),
    'jamon': lambda: bandeja('#f0a8a0', 'JAMÓN', '500 g', 'lomo'),
    'chorizo': lambda: bandeja('#c0563f', 'CHORIZO', '250 g', 'salchichas'),
    'res-molida': lambda: bandeja('#c96f5f', 'RES', 'molida 1 kg', 'molida'),
    'tocino': lambda: bandeja('#e9a68a', 'TOCINO', '500 g', 'lomo'),
    'yogur': lambda: carton('#ffffff', 'YOGUR', '1 L'),
    'mantequilla': lambda: caja('#f7e7a6', 'MANTEQUILLA', '250 g'),
    'queso-crema': lambda: caja('#eaf2f8', 'QUESO CREMA', '227 g'),
    'leche-condensada': lambda: lata('#f3e6c8', 'CONDENSADA', '395 g'),
    'mozzarella': lambda: queso('MOZZARELLA', '500 g'),
    'cebolla': lambda: cesta(['#efe1c0', '#e6cfa0', '#f3e8cf'], 'CEBOLLA', '2 kg'),
    'ajo': lambda: cesta(['#f4efe6', '#ece3d3'], 'AJO', '250 g'),
    'tomate': lambda: cesta(['#d6402f', '#e2553f', '#c7372a'], 'TOMATE', '1 kg'),
    'boniato': lambda: papas('BONIATO', '2 kg'),
    'yuca': lambda: papas('YUCA', '2 kg'),
    'malanga': lambda: papas('MALANGA', '2 kg'),
    'aguacate': lambda: cesta(['#4f7a2a', '#6b8f3a'], 'AGUACATE', '2'),
    'limon': lambda: cesta(['#8cc63f', '#a8d45a', '#7cb342'], 'LIMÓN', '1 kg'),
    'banana': lambda: platano('PLÁTANO', 'fruta 1 kg'),
    'mango': lambda: cesta(['#f4a020', '#e8892b', '#f2c14e'], 'MANGO', '1 kg'),
    'guayaba': lambda: cesta(['#b8d67a', '#a3c95f'], 'GUAYABA', '1 kg'),
    'calabaza': lambda: cesta(['#e8892b', '#f4a020'], 'CALABAZA', '2 kg'),
    'pimiento': lambda: cesta(['#3f8f3a', '#4caf50'], 'PIMIENTO', '500 g'),
    'malta': lambda: latas('#4a2a1e', 'MALTA', '6 latas'),
    'jugo-naranja': lambda: carton('#f7a531', 'NARANJA', '1 L'),
    'agua-garrafon': lambda: botella('#dff1f8', '#9fd3e6', 'AGUA', '5 L', tapa='#2f7fb5'),
    'cafe-grano': lambda: bolsa('#3b2618', 'CAFÉ', 'grano 500 g'),
    'galletas-dulces': lambda: caja('#f2b8a0', 'GALLETAS', 'dulces 300 g'),
    'mermelada': lambda: lata('#e07a8a', 'MERMELADA', '500 g'),
    'cereal': lambda: caja('#f5c542', 'CEREAL', '500 g'),
    'miel': lambda: botella('#f9e2a0', '#e0a420', 'MIEL', '500 g', tapa='#a86b1a'),
    'te-negro': lambda: caja('#7a3b2e', 'TÉ NEGRO', '25 bolsitas'),
    'suavizante': lambda: botella('#f3e0f0', '#d7a6d6', 'SUAVIZANTE', '1 L', tapa='#8e5aa8'),
    'desinfectante': lambda: botella('#e0f2e9', '#7cc4a0', 'PISOS', '1 L', tapa='#2e8b57'),
    'esponjas': lambda: barras('#f2d24a', 3, 'ESPONJAS', '3'),
    'bolsas-basura': lambda: caja('#3a3431', 'BOLSAS', '30 × 50 L'),
    'escoba': lambda: caja('#e9d8b4', 'ESCOBA', '1 unidad'),
    'champu': lambda: botella('#d9ecf7', '#8fc1e3', 'CHAMPÚ', '400 ml', tapa='#2f7fb5'),
    'desodorante': lambda: tubo('DESODORANTE', '50 ml'),
    'cepillo-dientes': lambda: caja('#dff1f8', 'CEPILLOS', '2 unidades'),
    'panales': lambda: caja('#cfe3f5', 'PAÑALES', 'talla M · 36'),
    'jabon-liquido': lambda: botella('#f6e1ea', '#f0b6c8', 'JABÓN', 'manos 500 ml', tapa='#b5466b'),
    'pan-cubano': lambda: pan('PAN', 'cubano'),
    'leche-express': lambda: carton('#ffffff', 'LECHE', '1 L'),
}


def svg(nombre):
    cuerpo = IMAGENES[nombre]()
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="Ilustración de demostración">'
            '<rect width="400" height="400" fill="%s"/><circle cx="200" cy="220" r="170" fill="#ffffff" opacity=".55"/>'
            '%s</svg>\n' % (MARFIL, cuerpo))


def main():
    comprobar = '--comprobar' in sys.argv
    malos = []
    for nombre in sorted(IMAGENES):
        ruta = os.path.join(DESTINO, nombre + '.svg')
        nuevo = svg(nombre)
        actual = open(ruta, encoding='utf-8').read() if os.path.exists(ruta) else None
        if actual != nuevo:
            if comprobar:
                malos.append(nombre)
            else:
                with open(ruta, 'w', encoding='utf-8') as f:
                    f.write(nuevo)
    if comprobar and malos:
        print('Ilustraciones sin generar o desactualizadas: ' + ', '.join(malos) + '. Corre python3 tools/generar_imagenes.py')
        sys.exit(1)
    print('%d ilustraciones %s.' % (len(IMAGENES), 'al día' if comprobar else 'generadas'))


if __name__ == '__main__':
    main()
