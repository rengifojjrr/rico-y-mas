# -*- coding: utf-8 -*-
"""Páginas de aterrizaje para buscadores (12/12/2026).

Páginas estáticas con texto de verdad (sin JavaScript) para lo que la gente
busca: «enviar comida a Cuba», «combos de comida para Cuba», «delivery en La
Habana», «regalos a Cuba», «mercado online Cuba», «envíos a Cuba desde Miami».
Cada una dice lo que hay (los productos y combos de tools/catalogo-inicial.json,
con su precio), cómo se compra, que por ahora entregamos solo en La Habana, sus
preguntas frecuentes (FAQPage) y enlaza a la tienda. Las escribe
tools/generar_paginas.py en <slug>/index.html y van al sitemap.
"""
import html
import json
import os

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ENVIO = 'Envío de $6 a cualquier municipio de La Habana, gratis en compras de $100 o más'
PLAZO = 'de 24 a 48 horas'
DONDE = 'Por ahora entregamos solo en La Habana (sus 15 municipios); pronto llegaremos a más provincias.'
MUNICIPIOS = ('Playa, Plaza de la Revolución, Centro Habana, La Habana Vieja, Regla, La Habana del Este, Guanabacoa, '
              'San Miguel del Padrón, Diez de Octubre, Cerro, Marianao, La Lisa, Boyeros, Arroyo Naranjo y Cotorro')

COMO = [
    ('Elige', 'Busca los productos o un combo familiar y ponlos en el carrito. Los precios están en dólares.'),
    ('Dinos quién recibe', 'Escribe el nombre y el teléfono de quien recibe en La Habana y marca su casa en el mapa.'),
    ('Paga con tarjeta', 'Pagas con tu tarjeta de crédito o débito, desde Estados Unidos o cualquier país, sin recargo.'),
    ('Llega a su casa', 'Lo llevamos a domicilio %s, de 8:00 a 20:00, y te avisamos cuando se entrega.' % PLAZO),
]

FAQ_BASE = [
    ('¿A qué partes de Cuba entregan?', DONDE + ' Entregamos en ' + MUNICIPIOS + '.'),
    ('¿Cuánto tarda la entrega?', 'La entrega a domicilio en La Habana tarda %s desde que confirmamos tu pago. ' % PLAZO +
     'El repartidor llama a quien recibe antes de llegar.'),
    ('¿Cuánto cuesta el envío?', ENVIO + '. El costo exacto lo ves en el carrito antes de pagar.'),
    ('¿Cómo pago?', 'Con tarjeta de crédito o débito (Visa, Mastercard, American Express, Discover), en dólares, '
     'desde Estados Unidos o cualquier otro país. El pago es seguro y no guardamos los datos de tu tarjeta.'),
    ('¿Quién puede recibir el pedido?', 'La persona que indiques (mayor de edad) o alguien que ella autorice. '
     'Puedes guardar varias direcciones: la casa de tu mamá, de tus hermanos, de tus abuelos…'),
    ('¿Qué pasa si algo llega mal o no llega?', 'Con la Compra Protegida, si un producto llega dañado, falta o el pedido no '
     'llega, lo reclamas desde tu cuenta y te devolvemos el dinero o lo reponemos.'),
]

PAGINAS = [
    {
        'slug': 'enviar-comida-a-cuba',
        'titulo': 'Enviar comida a Cuba: mercado y combos a domicilio en La Habana',
        'desc': 'Envía comida a tu familia en Cuba desde Estados Unidos: pollo, cerdo, arroz, frijoles, aceite y combos '
                'familiares con entrega a domicilio en La Habana en 24 a 48 horas. Paga con tarjeta.',
        'h1': 'Enviar comida a Cuba, a la puerta de tu familia',
        'intro': ['Con Rico y Más compras desde Estados Unidos (o desde cualquier país) la comida que tu familia necesita '
                  'en Cuba, pagas en dólares con tu tarjeta y se la llevamos a domicilio en La Habana %s.' % PLAZO,
                  'Pollo, cerdo, arroz, frijoles, aceite, leche en polvo, enlatados, pastas, bebidas y combos familiares '
                  'listos: todo con precio fijo en dólares y sin sorpresas al llegar.'],
        'bloques': ['combos', 'destacados', 'como', 'donde', 'faq', 'otras'],
        'destacados': ['RYM-CAR-1001', 'RYM-CAR-1002', 'RYM-DES-0001', 'RYM-GRA-1001', 'RYM-BAS-1006', 'RYM-BAS-1010',
                       'RYM-CAR-1006', 'RYM-ENL-1005'],
        'faq': [('¿Se puede enviar comida a Cuba desde Estados Unidos?', 'Sí. Compras en Rico y Más desde Estados Unidos, '
                 'pagas con tu tarjeta en dólares y entregamos la comida a domicilio en La Habana %s.' % PLAZO)],
    },
    {
        'slug': 'combos-de-comida-para-cuba',
        'titulo': 'Combos de comida para Cuba: combos familiares desde $110',
        'desc': 'Combos familiares de comida para Cuba: Estándar, Regular, Premium y Festivo, con pollo, cerdo, arroz, '
                'aceite y más. Entrega a domicilio en La Habana en 24 a 48 horas.',
        'h1': 'Combos de comida para tu familia en Cuba',
        'intro': ['Un combo familiar es la forma más fácil de llenar la despensa de tu familia en Cuba con una sola compra: '
                  'carne, pollo, arroz, aceite, pastas, enlatados y más, a un precio fijo en dólares.',
                  'Elige el que mejor le va a tu familia y se lo entregamos en su casa de La Habana %s.' % PLAZO],
        'bloques': ['combos', 'como', 'donde', 'faq', 'otras'],
        'faq': [('¿Qué trae cada combo?', 'Cada combo dice arriba todo lo que trae, producto por producto, y su precio fijo '
                 'en dólares.'),
                ('¿Puedo armar mi propio combo?', 'Sí: pon en el carrito los productos sueltos que quieras. En compras de $100 '
                 'o más el envío es gratis.')],
    },
    {
        'slug': 'delivery-la-habana',
        'titulo': 'Delivery en La Habana: comida a domicilio para tu familia',
        'desc': 'Delivery de comida en La Habana: pide desde fuera de Cuba y entregamos a domicilio en los 15 municipios de '
                'La Habana en 24 a 48 horas. Pollo, cerdo, despensa, bebidas y combos.',
        'h1': 'Delivery de comida en La Habana',
        'intro': ['Rico y Más es un mercado a domicilio en La Habana para quien compra desde fuera: eliges los productos, '
                  'pagas en dólares con tu tarjeta y nuestro reparto los lleva a la casa de tu familia %s.' % PLAZO,
                  'Entregamos de 8:00 a 20:00 en los 15 municipios de La Habana, con aviso cuando el pedido sale y cuando '
                  'se entrega.'],
        'bloques': ['donde', 'destacados', 'combos', 'como', 'faq', 'otras'],
        'destacados': ['RYM-CAR-1001', 'RYM-CAR-1005', 'RYM-CON-1001', 'RYM-CON-1002', 'RYM-BEB-1006', 'RYM-BEB-1007',
                       'RYM-BAS-1008', 'RYM-ENL-1004'],
        'faq': [],
    },
    {
        'slug': 'regalos-a-cuba',
        'titulo': 'Regalos a Cuba: cerveza, vino, dulces y combos para celebrar',
        'desc': 'Manda regalos a Cuba para cumpleaños, Navidad o el Día de las Madres: combo Festivo con cerdo, cerveza, '
                'whisky y vino, Nutella, galletas y más. Entrega a domicilio en La Habana.',
        'h1': 'Regalos para tu familia en Cuba',
        'intro': ['¿Un cumpleaños, la Navidad, fin de año o el Día de las Madres? Manda un regalo que se disfruta en la mesa: '
                  'el combo Festivo con pierna de cerdo, pollo, cerveza, whisky y vino, o algo dulce para los niños.',
                  'Lo entregamos a domicilio en La Habana %s y te avisamos cuando llega.' % PLAZO],
        'bloques': ['destacados', 'combos', 'como', 'donde', 'faq', 'otras'],
        'destacados': ['RYM-COM-1004', 'RYM-CAR-1006', 'RYM-BEB-1004', 'RYM-BEB-1005', 'RYM-BEB-1011', 'RYM-BEB-1013',
                       'RYM-ENL-1007', 'RYM-DUL-1003'],
        'faq': [('¿Puedo mandar cerveza y licor a Cuba?', 'Sí, a una persona mayor de 18 años. La cerveza, el whisky y el '
                 'vino se entregan solo a un adulto.')],
    },
    {
        'slug': 'mercado-online-cuba',
        'titulo': 'Mercado online para Cuba: compra la despensa de tu familia',
        'desc': 'Supermercado online para Cuba: arroz, frijoles, pollo, cerdo, aceite, leche, enlatados, pastas, sazones y '
                'bebidas con precio en dólares y entrega a domicilio en La Habana.',
        'h1': 'Mercado online para tu familia en Cuba',
        'intro': ['Todo lo de la despensa en un solo lugar y con precio fijo en dólares: granos, carnes, congelados, pastas, '
                  'enlatados, sazones, leche y bebidas, para entregar a domicilio en La Habana %s.' % PLAZO],
        'bloques': ['catalogo', 'combos', 'como', 'donde', 'faq', 'otras'],
        'faq': [],
    },
    {
        'slug': 'envios-a-cuba-desde-miami',
        'titulo': 'Envíos a Cuba desde Miami: comida a domicilio en La Habana',
        'desc': 'Desde Miami o cualquier ciudad de Estados Unidos: compra en línea comida y combos para tu familia en Cuba, '
                'paga con tarjeta y entregamos en La Habana en 24 a 48 horas. Sin agencias ni filas.',
        'h1': 'Envíos a Cuba desde Miami, sin agencias ni filas',
        'intro': ['No hace falta ir a una agencia ni esperar semanas: desde Miami (o desde cualquier ciudad de Estados Unidos, '
                  'España o donde vivas) compras en línea, pagas con tu tarjeta y tu familia recibe la comida en su casa de '
                  'La Habana %s.' % PLAZO,
                  'No mandas paquetes: compras productos que ya están en Cuba y nosotros los llevamos a domicilio.'],
        'bloques': ['como', 'combos', 'destacados', 'donde', 'faq', 'otras'],
        'destacados': ['RYM-CAR-1004', 'RYM-CAR-1001', 'RYM-DES-0001', 'RYM-BAS-1006', 'RYM-BAS-1010', 'RYM-BEB-1007',
                       'RYM-GRA-1002', 'RYM-ENL-1001'],
        'faq': [('¿Tengo que llevar el paquete a una agencia en Miami?', 'No. Los productos ya están en Cuba: tú compras en '
                 'línea y nosotros los entregamos en La Habana.')],
    },
]

GRUPOS = [  # catálogo completo por grupos (mercado online)
    ('Carnes y pollo', ['carnes-pollo', 'carnes-cerdo']),
    ('Congelados', ['congelados']),
    ('Arroz, granos y pastas', ['despensa-granos']),
    ('Aceite, azúcar y condimentos', ['despensa-aceites']),
    ('Conservas', ['despensa-conservas']),
    ('Leche', ['lacteos']),
    ('Bebidas', ['bebidas']),
    ('Dulces', ['cafe-dulces']),
]

CSS = """*{box-sizing:border-box}body{margin:0;font-family:'Open Sans',system-ui,-apple-system,Segoe UI,sans-serif;color:#272321;background:#fff;line-height:1.55}
a{color:#b10b16}a:hover{color:#8c0911}.c{max-width:1100px;margin:0 auto;padding:0 16px}
header{border-bottom:3px solid #b10b16;background:#fff}header .c{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:64px;flex-wrap:wrap}
.logo{display:flex;align-items:center;gap:10px;text-decoration:none;font-weight:800;font-size:20px;color:#b10b16}
nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 10px;font-weight:700;text-decoration:none}
.aviso{background:#f8f2db;color:#5c060b;padding:10px 0;font-size:15px}.aviso strong{color:#8c0911}
.hero{background:#fbe3e4;padding:36px 0 30px}h1{font-size:clamp(28px,4.5vw,42px);line-height:1.15;margin:0 0 14px;color:#8c0911}
.hero p{font-size:18px;max-width:760px;margin:0 0 12px}.btn{display:inline-flex;align-items:center;min-height:48px;padding:0 22px;border-radius:999px;background:#b10b16;color:#fff;font-weight:700;text-decoration:none;margin:8px 10px 0 0}
.btn:hover{background:#8c0911;color:#fff}.btn.sec{background:#fff;color:#b10b16;border:2px solid #b10b16}
section{padding:30px 0}h2{font-size:26px;margin:0 0 16px;color:#8c0911}h3{font-size:18px;margin:0 0 6px}
.rejilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:16px}
.tarjeta{border:1px solid #eadfb9;border-radius:14px;padding:12px;background:#fff;display:flex;flex-direction:column;text-decoration:none;color:inherit}
.tarjeta:hover{box-shadow:0 4px 14px rgba(0,0,0,.08)}.tarjeta img{width:100%;height:auto;aspect-ratio:1;object-fit:contain;border-radius:10px;background:#fff}
.precio{font-size:20px;font-weight:800;color:#b10b16;margin-top:auto}.combo{border:2px solid #b10b16}.combo ul{margin:6px 0 10px;padding-left:18px;font-size:14px}
.pasos{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:16px;counter-reset:p}.paso{background:#f8f2db;border-radius:14px;padding:16px}
.paso h3:before{counter-increment:p;content:counter(p) ". ";color:#b10b16}details{border-bottom:1px solid #eadfb9;padding:12px 0}summary{font-weight:700;cursor:pointer;min-height:32px}
table{border-collapse:collapse;width:100%;font-size:15px}td,th{border-bottom:1px solid #eadfb9;padding:8px 6px;text-align:left}td.n{text-align:right;white-space:nowrap;font-weight:700}
.otras{display:flex;flex-wrap:wrap;gap:10px}.otras a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid #eadfb9;border-radius:999px;text-decoration:none}
footer{background:#f8f2db;margin-top:30px;padding:24px 0;font-size:14px}.nota{font-size:13px;color:#5f5a55}
"""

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
<meta property="og:type" content="website"/>
<meta property="og:locale" content="es_US"/>
<meta property="og:title" content="%(titulo)s"/>
<meta property="og:description" content="%(desc)s"/>
<meta property="og:url" content="%(url)s"/>
<meta property="og:image" content="%(sitio)s/assets/img/app/compartir.jpg"/>
<meta name="twitter:card" content="summary_large_image"/>
<link rel="icon" type="image/png" sizes="32x32" href="../assets/img/app/icono-32.png"/>
<link rel="apple-touch-icon" href="../assets/img/app/icono-180.png"/>
<link rel="stylesheet" href="../assets/fuentes/fuentes.css"/>
<style>%(css)s</style>
<script type="application/ld+json">%(ld)s</script>
</head>
<body>
<header><div class="c"><a class="logo" href="../app/tienda/inicio.html"><img src="../assets/img/marca/logo-128.webp" width="44" height="44" alt=""/>Rico y Más</a>
<nav aria-label="Tienda"><a href="../app/tienda/combos.html">Combos</a><a href="../app/tienda/categorias.html">Catálogo</a><a href="../app/ayuda/envios.html">Entregas</a></nav></div></header>
<p class="aviso"><span class="c" style="display:block"><strong>Solo La Habana:</strong> %(donde)s</span></p>
<main>
<div class="hero"><div class="c"><h1>%(h1)s</h1>
%(intro)s
<a class="btn" href="../app/tienda/inicio.html">Ir a la tienda</a><a class="btn sec" href="../app/tienda/combos.html">Ver los combos</a></div></div>
%(cuerpo)s
</main>
<footer><div class="c"><p><strong>Rico y Más</strong> · Sabor que une a la familia. Compra desde fuera y entregamos a tu familia en La Habana.</p>
<p><a href="../app/ayuda/comprar.html">Cómo comprar</a> · <a href="../app/ayuda/envios.html">Entregas</a> · <a href="../app/ayuda/compra-protegida.html">Compra Protegida</a> · <a href="../app/ayuda/contacto.html">Contacto</a> · <a href="../app/ayuda/terminos.html">Términos</a> · <a href="../app/ayuda/privacidad.html">Privacidad</a></p>
<p class="nota">Precios en dólares al %(fecha)s; el precio y el envío exactos se ven en el carrito antes de pagar.</p></div></footer>
</body>
</html>
"""


def esc(t):
    return html.escape(str(t), quote=True)


def usd(n):
    return '$%.2f' % n


def productos():
    with open(os.path.join(RAIZ, 'tools', 'catalogo-inicial.json'), encoding='utf-8') as f:
        return json.load(f)['productos']


def tarjeta(p, sitio):
    url = '../app/tienda/producto.html?sku=' + p['sku']
    if p['categoria'] == 'combos':
        trae = ''.join('<li>%s</li>' % esc(x) for x in p.get('trae', []))
        return ('<a class="tarjeta combo" href="%s"><img src="../assets/img/fotos/%s.webp" width="640" height="640" loading="lazy" alt="%s"/>'
                '<h3>%s</h3><ul>%s</ul><span class="precio">%s</span></a>') % (esc(url), esc(p['img']), esc(p['nombre']),
                                                                              esc(p['nombre']), trae, usd(p['precio_usd']))
    return ('<a class="tarjeta" href="%s"><img src="../assets/img/fotos/%s.webp" width="640" height="640" loading="lazy" alt="%s"/>'
            '<h3>%s</h3><span class="precio">%s</span></a>') % (esc(url), esc(p['img']), esc(p['nombre']), esc(p['nombre']),
                                                               usd(p['precio_usd']))


def cuerpo(pg, todos, sitio):
    por_sku = {p['sku']: p for p in todos}
    combos = [p for p in todos if p['categoria'] == 'combos']
    faq = FAQ_BASE + pg['faq']
    partes = []
    for b in pg['bloques']:
        if b == 'combos':
            partes.append('<section><div class="c"><h2>Combos familiares</h2><div class="rejilla">%s</div></div></section>'
                          % ''.join(tarjeta(p, sitio) for p in combos))
        elif b == 'destacados':
            lista = [por_sku[s] for s in pg['destacados'] if s in por_sku]
            partes.append('<section><div class="c"><h2>Lo que más se pide</h2><div class="rejilla">%s</div>'
                          '<p><a class="btn sec" href="../app/tienda/categorias.html">Ver todo el catálogo</a></p></div></section>'
                          % ''.join(tarjeta(p, sitio) for p in lista))
        elif b == 'catalogo':
            filas = []
            for titulo, cats in GRUPOS:
                ps = [p for p in todos if p['categoria'] in cats]
                if not ps:
                    continue
                filas.append('<h3 style="margin-top:18px">%s</h3><table><tbody>%s</tbody></table>' % (esc(titulo), ''.join(
                    '<tr><td><a href="../app/tienda/producto.html?sku=%s">%s</a></td><td class="n">%s</td></tr>'
                    % (esc(p['sku']), esc(p['nombre']), usd(p['precio_usd'])) for p in ps)))
            partes.append('<section><div class="c"><h2>Todo el catálogo</h2>%s</div></section>' % ''.join(filas))
        elif b == 'como':
            partes.append('<section><div class="c"><h2>Cómo funciona</h2><div class="pasos">%s</div></div></section>'
                          % ''.join('<div class="paso"><h3>%s</h3><p>%s</p></div>' % (esc(t), esc(d)) for t, d in COMO))
        elif b == 'donde':
            partes.append('<section><div class="c"><h2>Dónde entregamos</h2><p>%s</p><p>Municipios: %s.</p><p>%s; entrega %s, '
                          'de 8:00 a 20:00.</p></div></section>' % (esc(DONDE), esc(MUNICIPIOS), esc(ENVIO), esc(PLAZO)))
        elif b == 'faq':
            partes.append('<section><div class="c"><h2>Preguntas frecuentes</h2>%s</div></section>'
                          % ''.join('<details><summary>%s</summary><p>%s</p></details>' % (esc(q), esc(a)) for q, a in faq))
        elif b == 'otras':
            otras = [o for o in PAGINAS if o['slug'] != pg['slug']]
            partes.append('<section><div class="c"><h2>También te puede servir</h2><div class="otras">%s</div></div></section>'
                          % ''.join('<a href="../%s/">%s</a>' % (o['slug'], esc(o['h1'])) for o in otras))
    return '\n'.join(partes)


def datos(pg, todos, sitio):
    url = sitio + '/' + pg['slug'] + '/'
    combos = [p for p in todos if p['categoria'] == 'combos']
    grafo = [
        {'@type': 'WebPage', '@id': url, 'url': url, 'name': pg['titulo'], 'description': pg['desc'], 'inLanguage': 'es',
         'isPartOf': {'@id': sitio + '/#sitio'}, 'about': {'@id': sitio + '/#organizacion'}},
        {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Rico y Más', 'item': sitio + '/app/tienda/inicio.html'},
            {'@type': 'ListItem', 'position': 2, 'name': pg['h1'], 'item': url}]},
        {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}}
                                            for q, a in FAQ_BASE + pg['faq']]},
    ]
    if 'combos' in pg['bloques']:
        grafo.append({'@type': 'ItemList', 'name': 'Combos familiares para Cuba', 'itemListElement': [
            {'@type': 'ListItem', 'position': i + 1, 'item': {
                '@type': 'Product', 'name': p['nombre'], 'image': sitio + '/assets/img/fotos/' + p['img'] + '.webp',
                'description': p['descripcion'].split('\n')[0], 'brand': {'@type': 'Brand', 'name': 'Rico y Más'},
                'url': sitio + '/app/tienda/producto.html?sku=' + p['sku'],
                'offers': {'@type': 'Offer', 'price': '%.2f' % p['precio_usd'], 'priceCurrency': 'USD',
                           'availability': 'https://schema.org/InStock',
                           'areaServed': {'@type': 'City', 'name': 'La Habana'},
                           'url': sitio + '/app/tienda/producto.html?sku=' + p['sku']}}}
            for i, p in enumerate(combos)]})
    return {'@context': 'https://schema.org', '@graph': grafo}


def generar(sitio, meta_politica, fecha='12/12/2026'):
    """{ruta: contenido} de las páginas de aterrizaje y la lista de sus URL."""
    todos = productos()
    salida, urls = {}, []
    for pg in PAGINAS:
        url = sitio + '/' + pg['slug'] + '/'
        urls.append(url)
        salida[pg['slug'] + '/index.html'] = PLANTILLA % {
            'csp': meta_politica(), 'titulo': esc(pg['titulo'] + ' · Rico y Más'), 'desc': esc(pg['desc']), 'url': esc(url),
            'sitio': esc(sitio), 'css': CSS, 'donde': esc(DONDE), 'h1': esc(pg['h1']),
            'intro': '\n'.join('<p>%s</p>' % esc(t) for t in pg['intro']), 'cuerpo': cuerpo(pg, todos, sitio),
            'fecha': esc(fecha), 'ld': json.dumps(datos(pg, todos, sitio), ensure_ascii=False).replace('</', '<\\/')}
    return salida, urls
