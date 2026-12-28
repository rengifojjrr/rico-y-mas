#!/usr/bin/env python3
"""Arma en sitio/ lo que se publica en Cloudflare Pages, y nada más.

  python3 tools/armar_sitio.py            # deja sitio/ listo para publicar
  python3 tools/armar_sitio.py --lista    # solo dice qué llevaría

GitHub Pages sirve todo lo de main (también docs/, supabase/ y tools/). En
Cloudflare Pages solo sale lo de esta lista blanca: una carpeta nueva del repo
no se publica hasta que se agregue aquí. sitio/ no entra a git: se rehace entera.

Además de copiar, escribe:
  · _headers: las cabeceras de seguridad. La política de contenido es la misma
    de la etiqueta de cada página (POLITICA de generar_paginas.py), sin las
    direcciones locales de las pruebas y con lo que la etiqueta no admite
    (frame-ancestors: nadie mete la tienda en un marco). Y noindex en las
    direcciones *.pages.dev, para que Google solo vea ricoymass.com.
  · _redirects: Cloudflare Pages manda «pagina.html» a «pagina» (308). El
    service worker y los enlaces usan la dirección con .html, y un service
    worker no puede contestar una navegación con una respuesta redirigida: cada
    página se sirve en su dirección de siempre (200). Y lo retirado manda a su
    categoría con un 301 de verdad.

En Cloudflare Pages: comando «python3 tools/armar_sitio.py», carpeta «sitio»,
rama «main». Sin dependencias. Los pasos, en docs/CLOUDFLARE.md.
"""
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import aterrizajes  # noqa: E402
import generar_paginas as gen  # noqa: E402
import maqueta  # noqa: E402
import paginas_comida  # noqa: E402

RAIZ = gen.RAIZ
DESTINO = os.path.join(RAIZ, 'sitio')

# --- Lo que se publica ------------------------------------------------------------
SUELTOS = ['index.html', '404.html', 'entrar.html', 'sin-conexion.html', 'sw.js', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml']
CARPETAS = ['app', 'assets', 'comida', 'categoria', 'guias'] + [p['slug'] for p in aterrizajes.PAGINAS]
OPCIONALES = {'guias'}
TIPOS = {'.html', '.js', '.css', '.webp', '.png', '.svg', '.jpg', '.woff2'}
LICENCIAS = {'LICENSE'}          # las de las bibliotecas de assets/js/vendor viajan con ellas
MAX_BYTES = 25 * 1024 * 1024     # tope de Cloudflare Pages por archivo
MAX_REGLAS, MAX_CABECERA, MAX_REDIRECCIONES = 100, 2000, 2000


def falla(m):
    print('armar_sitio: ' + m)
    sys.exit(1)


def archivos():
    """Las rutas (relativas a la raíz del repo) que se publican."""
    lista = []
    for r in SUELTOS:
        if not os.path.isfile(os.path.join(RAIZ, r)):
            falla('falta %s' % r)
        lista.append(r)
    for c in CARPETAS:
        base = os.path.join(RAIZ, c)
        if not os.path.isdir(base):
            if c in OPCIONALES:
                continue
            falla('falta la carpeta %s/' % c)
        for carpeta, subs, ficheros in os.walk(base):
            subs[:] = sorted(s for s in subs if not s.startswith('.'))
            for f in sorted(ficheros):
                if f.startswith('.'):
                    continue
                r = os.path.relpath(os.path.join(carpeta, f), RAIZ).replace(os.sep, '/')
                if os.path.splitext(f)[1].lower() not in TIPOS and f not in LICENCIAS:
                    falla('%s: no publico ese tipo de archivo (si debe salir, agrégalo a TIPOS)' % r)
                if os.path.getsize(os.path.join(carpeta, f)) > MAX_BYTES:
                    falla('%s pesa más de 25 MB: Cloudflare Pages no lo acepta' % r)
                lista.append(r)
    return lista


# --- _headers ---------------------------------------------------------------------
PERMISOS = ('accelerometer=(), camera=(), display-capture=(), geolocation=(self), gyroscope=(), magnetometer=(), microphone=(), '
            'midi=(), payment=(self %s), usb=()' % ' '.join('"%s"' % h for h in gen.SQ.split()))


def politica(vista=None, montar=False):
    p = gen.politica((gen.MONTAR,) if montar else (), gen.extra_de(vista))
    return re.sub(r'\s+', ' ', p.replace(gen.LOCALES, '')).replace(' ;', ';') + "; frame-ancestors 'none'"


def cabeceras():
    """[(ruta, [líneas])]. Con dos reglas para la misma ruta, la segunda quita («!») la política de la primera."""
    otra = lambda p: ['! Content-Security-Policy', 'Content-Security-Policy: ' + p]
    reglas = [
        ('/*', ['Content-Security-Policy: ' + politica(),
                'X-Frame-Options: DENY',
                'X-Content-Type-Options: nosniff',
                'Referrer-Policy: strict-origin-when-cross-origin',
                'Strict-Transport-Security: max-age=31536000',
                'Permissions-Policy: ' + PERMISOS,
                'Cross-Origin-Opener-Policy: same-origin-allow-popups']),
        ('/', otra(politica('tienda/inicio', True))),
        ('/index.html', otra(politica('tienda/inicio', True))),
        ('/app/*', otra(politica('seller/panel', True))),
    ]
    # la tienda suma el mapa de la dirección; las páginas del pago, Square
    reglas += [('/app/%s/*' % a, otra(politica(a + '/x', True))) for a in sorted(gen.vistas()) if gen.superficie(a) == 'tienda']
    for v in sorted(gen.EXTRA):
        reglas += [('/app/%s%s' % (v, fin), otra(politica(v, True))) for fin in ('.html', '')]
    reglas += [
        ('/sw.js', ['Cache-Control: no-cache']),
        ('/assets/img/*', ['Cache-Control: public, max-age=86400, stale-while-revalidate=604800']),
        ('/assets/fuentes/*', ['Cache-Control: public, max-age=86400, stale-while-revalidate=604800']),
        ('https://:proyecto.pages.dev/*', ['X-Robots-Tag: noindex']),
        ('https://:version.:proyecto.pages.dev/*', ['X-Robots-Tag: noindex']),
    ]
    if len(reglas) > MAX_REGLAS:
        falla('_headers lleva %d reglas; Cloudflare admite %d' % (len(reglas), MAX_REGLAS))
    for ruta, lineas in reglas:
        for x in lineas:
            if len(x) > MAX_CABECERA:
                falla('la cabecera de %s pasa de %d caracteres' % (ruta, MAX_CABECERA))
    return reglas


# --- _redirects -------------------------------------------------------------------
def redirecciones(lista):
    """[(desde, hacia, código)]"""
    reglas = []
    _, _, manda = paginas_comida.generar(gen.SITIO, gen.meta_politica, maqueta.catalogo(), maqueta.direcciones())
    for desde, hacia in sorted(manda.items()):
        reglas += [(desde, hacia, 301), (desde.rstrip('/'), hacia, 301)]
    reglas.append(('/index.html', '/', 200))
    for r in lista:
        if r.endswith('.html') and os.path.basename(r) not in ('index.html', '404.html'):
            reglas.append(('/' + r, '/' + r[:-5], 200))
    if len(reglas) > MAX_REDIRECCIONES:
        falla('_redirects lleva %d reglas; Cloudflare admite %d' % (len(reglas), MAX_REDIRECCIONES))
    return reglas


def principal():
    lista = archivos()
    if '--lista' in sys.argv[1:]:
        print('\n'.join(lista))
        return
    # lo generado tiene que estar al día: si no, se publicaría una versión a medias
    salida, version, _ = gen.generar()
    for r, contenido in salida.items():
        ruta = os.path.join(RAIZ, r)
        actual = open(ruta, encoding='utf-8').read() if os.path.isfile(ruta) else None
        if actual != contenido:
            falla('%s no está al día: corre python3 tools/generar_paginas.py' % r)
    if os.path.isdir(DESTINO):
        shutil.rmtree(DESTINO)
    for r in lista:
        a = os.path.join(DESTINO, r)
        os.makedirs(os.path.dirname(a), exist_ok=True)
        shutil.copyfile(os.path.join(RAIZ, r), a)
    cab, red = cabeceras(), redirecciones(lista)
    with open(os.path.join(DESTINO, '_headers'), 'w', encoding='utf-8') as f:
        f.write('\n'.join('%s\n%s\n' % (ruta, '\n'.join('  ' + x for x in lineas)) for ruta, lineas in cab))
    with open(os.path.join(DESTINO, '_redirects'), 'w', encoding='utf-8') as f:
        f.write('\n'.join('%s %s %d' % x for x in red) + '\n')
    total = sum(os.path.getsize(os.path.join(DESTINO, r)) for r in lista)
    print('sitio/ listo: %d archivos, %.1f MB · %d reglas de cabeceras · %d de direcciones · versión %s'
          % (len(lista), total / 1048576, len(cab), len(red), version))


if __name__ == '__main__':
    principal()
