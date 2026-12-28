# -*- coding: utf-8 -*-
"""La maqueta de las páginas para buscadores: cabecera, pie y piezas comunes.

La usan tools/aterrizajes.py, tools/paginas_comida.py y tools/guias.py. Son
páginas quietas: se leen enteras sin JavaScript, pesan poco y llevan el
aspecto de la tienda (assets/css/rym-paginas.css). El único dato que cambia,
el catálogo, sale de tools/catalogo-publicado.json (tools/catalogo_publicado.py).
"""
import html
import json
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PLAZO = 'en 24 a 48 horas'
DONDE = 'Por ahora entregamos solo en La Habana (sus 15 municipios); pronto llegaremos a más provincias.'
MUNICIPIOS = ('Playa, Plaza de la Revolución, Centro Habana, La Habana Vieja, Regla, La Habana del Este, Guanabacoa, '
              'San Miguel del Padrón, Diez de Octubre, Cerro, Marianao, La Lisa, Boyeros, Arroyo Naranjo y Cotorro')

IC = {   # trazos propios: así estas páginas no bajan la fuente de iconos
    'carrito': '<path d="M3 4h2.4l2.2 11h10.6l2-8H6.4"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
    'camion': '<path d="M3 6h11v10H3zM14 9.5h4l3 3.5v3h-7z"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
    'si': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    'lupa': '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
}


def ic(nombre, clase='ic'):
    return ('<svg class="%s" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" '
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>') % (clase, IC[nombre])


def esc(t):
    return html.escape(str(t), quote=True)


def usd(n):
    """Como en la tienda: $11,55 (y $110, sin ceros, en los textos corridos: usd0)."""
    return ('$%.2f' % n).replace('.', ',')


def usd0(n):
    return '$%d' % n if float(n) == int(n) else usd(n)


def numero(n):
    return ('%g' % round(n, 2)).replace('.', ',')


def catalogo(ruta=None):
    with open(ruta or os.path.join(RAIZ, 'tools', 'catalogo-publicado.json'), encoding='utf-8') as f:
        return json.load(f)


def direcciones(ruta=None):
    with open(ruta or os.path.join(RAIZ, 'tools', 'direcciones-comida.json'), encoding='utf-8') as f:
        return json.load(f)


def fecha_larga(iso):
    meses = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split()
    a, m, d = iso.split('-')
    return '%d de %s de %s' % (int(d), meses[int(m) - 1], a)


def texto_envio(cat):
    e = cat['envio']
    t = 'Envío de %s a cualquier municipio de La Habana' % usd0(e['tarifa_usd'])
    return t + (', gratis en compras de %s o más' % usd0(e['gratis_desde_usd']) if e.get('gratis_desde_usd') else '')


def foto_de(p, base):
    """La foto del producto: la del sitio o, si el comercio subió la suya, esa."""
    if p.get('img') and os.path.exists(os.path.join(RAIZ, 'assets/img/fotos/%s.webp' % p['img'])):
        return base + 'assets/img/fotos/%s.webp' % p['img']
    return p.get('foto') or base + 'assets/img/app/compartir.jpg'


def ld_json(dato):
    return json.dumps(dato, ensure_ascii=False).replace('<', '\\u003c')   # nada dentro puede cerrar ni abrir una etiqueta


def migas_ld(sitio, pasos):
    """pasos: [(nombre, ruta), …] desde la portada."""
    return {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': sitio + r} for i, (n, r) in enumerate(pasos)]}


def migas(base, pasos, aqui):
    return ('<nav class="migas" aria-label="Dónde estás">%s<span aria-current="page">%s</span></nav>'
            % (''.join('<a href="%s">%s</a><i aria-hidden="true">/</i>' % (esc(base + r.lstrip('/')), esc(n)) for n, r in pasos), esc(aqui)))


def tarjeta(p, dirs, base, nivel='h3', detalle='', trae=None):
    d = dirs['productos'][p['sku']]['dir']
    lista = '<ul>%s</ul>' % ''.join('<li>%s</li>' % esc(x) for x in trae) if trae else ''
    return ('<a class="tarjeta%s" href="%scomida/%s/"><img src="%s" width="640" height="640" loading="lazy" alt=""/>'
            '<%s>%s</%s>%s<span class="precio">%s%s</span>%s</a>') % (
        ' combo' if trae else '', base, d, esc(foto_de(p, base)), nivel, esc(p['nombre']), nivel,
        '<span class="detalle">%s</span>' % esc(detalle) if detalle else '', usd(p['precio_usd']),
        '' if p['disponible'] else ' <em>Agotado</em>', lista)


PLANTILLA = """<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8"/>
%(csp)s
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<meta name="robots" content="index, follow"/>
<title>%(titulo)s</title>
<meta name="description" content="%(desc)s"/>
<meta name="theme-color" content="#b10b16"/>
<link rel="canonical" href="%(url)s"/>
<meta property="og:site_name" content="Rico y Más"/>
<meta property="og:type" content="%(tipo)s"/>
<meta property="og:locale" content="es_US"/>
<meta property="og:title" content="%(og_titulo)s"/>
<meta property="og:description" content="%(desc)s"/>
<meta property="og:url" content="%(url)s"/>
<meta property="og:image" content="%(imagen)s"/>
<meta name="twitter:card" content="summary_large_image"/>
<link rel="icon" type="image/png" sizes="32x32" href="%(base)sassets/img/app/icono-32.png"/>
<link rel="apple-touch-icon" href="%(base)sassets/img/app/icono-180.png"/>
<link rel="preload" href="%(base)sassets/fuentes/opensans.woff2" as="font" type="font/woff2" crossorigin/>
<link rel="stylesheet" href="%(base)sassets/fuentes/fuentes.css"/>
<link rel="stylesheet" href="%(base)sassets/css/rym-paginas.css"/>
<script type="application/ld+json">%(ld)s</script>
</head>
<body class="%(clase)s">
<a class="saltar" href="#contenido">Ir al contenido</a>
<header><div class="c"><a class="logo" href="%(base)s" aria-label="Rico y Más: ir a la tienda"><img src="%(base)sassets/img/marca/logo-128.webp" width="48" height="48" alt=""/><span>Rico y Más</span></a>
<nav aria-label="Tienda"><a href="%(base)scombos-de-comida-para-cuba/">Combos</a><a href="%(base)smercado-online-cuba/">Catálogo</a><a class="ancho" href="%(base)sapp/ayuda/envios.html">Entregas</a><a class="cesta" href="%(base)sapp/tienda/carrito.html" aria-label="Tu carrito">%(cesta)s</a></nav></div></header>
<main id="contenido">
%(cuerpo)s
</main>
<footer><div class="c"><p><strong>Rico y Más</strong> · Sabor que une a la familia. Compra desde fuera y entregamos a tu familia en La Habana.</p>
<p class="enlaces"><a href="%(base)sapp/ayuda/comprar.html">Cómo comprar</a><a href="%(base)sapp/ayuda/envios.html">Entregas</a><a href="%(base)sapp/ayuda/compra-protegida.html">Compra Protegida</a><a href="%(base)sapp/ayuda/contacto.html">Contacto</a><a href="%(base)sapp/ayuda/terminos.html">Términos</a><a href="%(base)sapp/ayuda/privacidad.html">Privacidad</a></p>
<p class="nota">Precios en dólares, los del catálogo. El precio y el envío exactos se ven en el carrito antes de pagar.</p></div></footer>
</body>
</html>
"""


def pagina(csp, sitio, ruta, titulo, desc, cuerpo, grafo, imagen=None, tipo='website', clase='', og_titulo=None):
    """El documento completo de una página en /<ruta>/ (ruta sin barras al borde)."""
    base = '../' * (ruta.count('/') + 1)
    return PLANTILLA % {
        'csp': csp, 'titulo': esc(titulo), 'desc': esc(desc), 'url': esc(sitio + '/' + ruta + '/'), 'tipo': tipo, 'base': base,
        'og_titulo': esc(og_titulo or titulo), 'imagen': esc(imagen or sitio + '/assets/img/app/compartir.jpg'), 'clase': clase,
        'ld': ld_json({'@context': 'https://schema.org', '@graph': grafo}), 'cuerpo': cuerpo, 'cesta': ic('carrito')}


def no_encontrada(csp, sitio):
    """404.html: lo que se ve en una dirección que no existe (a cualquier profundidad: todo desde la raíz)."""
    cuerpo = ('<section class="hero"><div class="c"><h1>Esa página no está</h1>'
              '<p class="guia-corta">Puede que el enlace esté incompleto o que el producto ya no se venda.</p>'
              '<p><a class="btn" href="../">Ir a la tienda</a></p>'
              '<p><a href="../%s">Ver todos los productos y precios</a></p></div></section>' % 'mercado-online-cuba/')
    s = pagina(csp, sitio, '404', 'Esa página no está · Rico y Más', 'La dirección que buscas no existe en Rico y Más.', cuerpo, [])
    s = s.replace('content="index, follow"', 'content="noindex"').replace('"../', '"/')
    return re.sub(r'<link rel="canonical"[^>]*>\n|<meta property="og:[^>]*>\n|<meta name="twitter:[^>]*>\n|<script type="application/ld\+json">.*?</script>\n', '', s)


REDIRECCION = """<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8"/>
%(csp)s
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<meta http-equiv="refresh" content="0; url=%(relativa)s"/>
<title>%(titulo)s</title>
<link rel="canonical" href="%(url)s"/>
</head>
<body>
<p><a href="%(relativa)s">%(titulo)s</a></p>
</body>
</html>
"""


def redireccion(csp, sitio, ruta, destino, titulo):
    """Una dirección que ya no tiene página propia manda a otra (destino: ruta con barra final).

    En GitHub Pages lo hace la etiqueta; en Cloudflare, además, un 301 de verdad
    (tools/armar_sitio.py la lee de aquí)."""
    base = '../' * (ruta.count('/') + 1)
    return REDIRECCION % {'csp': csp, 'relativa': esc(base + destino), 'url': esc(sitio + '/' + destino), 'titulo': esc(titulo)}
