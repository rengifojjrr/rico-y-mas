# -*- coding: utf-8 -*-
"""Páginas de aterrizaje para buscadores (12/12/2026).

Páginas estáticas con texto de verdad (sin JavaScript) para lo que la gente
busca: «enviar comida a Cuba», «combos de comida para Cuba», «delivery en La
Habana», «regalos a Cuba», «mercado online Cuba», «envíos a Cuba desde Miami».
Cada una dice lo que hay (los productos y combos que están a la venta en la
base, con su precio de hoy: tools/catalogo-publicado.json), cómo se compra, que
por ahora entregamos solo en La Habana, sus preguntas frecuentes (FAQPage) y
enlaza a la página de cada producto. Las escribe tools/generar_paginas.py en
<slug>/index.html con la maqueta de tools/maqueta.py y van al sitemap.
"""
import guias
import maqueta as m
import paginas_comida
from maqueta import DONDE, MUNICIPIOS, PLAZO, esc

CAT = m.catalogo()
ENVIO = m.texto_envio(CAT)

COMO = [
    ('Elige', 'Busca los productos o un combo familiar y ponlos en el carrito. Los precios están en dólares.'),
    ('Dinos quién recibe', 'Escribe el nombre y el teléfono de quien recibe en La Habana y marca su casa en el mapa.'),
    ('Paga con tarjeta', 'Pagas con tu tarjeta de crédito o débito, desde Estados Unidos o cualquier país, sin recargo.'),
    ('Llega a su casa', 'Lo llevamos a domicilio %s, de 8:00 a 20:00, y te avisamos cuando se entrega.' % PLAZO),
]

FAQ_BASE = [
    ('¿A qué partes de Cuba entregan?', DONDE + ' Entregamos en ' + MUNICIPIOS + '.'),
    ('¿Cuánto tarda la entrega?', 'La entrega a domicilio en La Habana tarda de 24 a 48 horas desde que confirmamos tu pago. '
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
        'titulo_destacados': 'Para empezar la compra',
        'destacados': ['RYM-CAR-1001', 'RYM-CAR-1002', 'RYM-DES-0001', 'RYM-GRA-1001', 'RYM-BAS-1006', 'RYM-BAS-1010',
                       'RYM-CAR-1006', 'RYM-ENL-1005'],
        'faq': [('¿Se puede enviar comida a Cuba desde Estados Unidos?', 'Sí. Compras en Rico y Más desde Estados Unidos, '
                 'pagas con tu tarjeta en dólares y entregamos la comida a domicilio en La Habana %s.' % PLAZO)],
    },
    {
        'slug': 'combos-de-comida-para-cuba',
        'titulo': 'Combos de comida para Cuba: combos familiares desde {combo}',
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
        'titulo_destacados': 'Para la semana',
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
        'titulo_destacados': 'Para celebrar',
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
        'titulo_destacados': 'Lo que ya está en La Habana',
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



def tarjeta(p, dirs):
    """Los combos, con todo lo que traen; lo demás, con su peso."""
    trae = paginas_comida.partes_descripcion(p)[1] if p['categoria'] == 'combos' else None
    return m.tarjeta(p, dirs, '../', detalle='' if trae else paginas_comida.detalle(p), trae=trae)


def cuerpo(pg, todos, dirs):
    por_sku = {p['sku']: p for p in todos}
    combos = [p for p in todos if p['categoria'] == 'combos']
    faq = FAQ_BASE + pg['faq']
    partes = []
    for b in pg['bloques']:
        if b == 'combos':
            partes.append('<section><div class="c"><h2>Combos familiares</h2><div class="rejilla">%s</div></div></section>'
                          % ''.join(tarjeta(p, dirs) for p in combos))
        elif b == 'destacados':
            lista = [por_sku[s] for s in pg['destacados'] if s in por_sku]
            partes.append('<section><div class="c"><h2>%s</h2><div class="rejilla">%s</div>'
                          '<p><a class="btn sec" href="../mercado-online-cuba/">Ver todo el catálogo</a></p></div></section>'
                          % (esc(pg['titulo_destacados']), ''.join(tarjeta(p, dirs) for p in lista)))
        elif b == 'catalogo':
            filas = []
            for titulo, cats in GRUPOS:
                ps = sorted((p for p in todos if p['categoria'] in cats), key=lambda p: p['nombre'])
                if not ps:
                    continue
                filas.append('<h3 style="margin:22px 0 4px;font-size:19px"><a href="../categoria/%s/">%s</a></h3><table><tbody>%s</tbody></table>' % (
                    cats[0] if len(cats) == 1 else cats[0].split('-')[0], esc(titulo), ''.join(
                        '<tr><td><a href="../comida/%s/">%s</a></td><td class="n">%s</td></tr>'
                        % (dirs['productos'][p['sku']]['dir'], esc(p['nombre']), m.usd(p['precio_usd']) if p['disponible'] else 'Agotado')
                        for p in ps)))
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
            partes.append('<section><div class="c"><h2>También te puede servir</h2><ul class="otras">%s%s</ul></div></section>'
                          % (''.join('<li><a href="../%s/">%s</a></li>' % (o['slug'], esc(o['h1'])) for o in otras), guias.otras('../')))
    return '\n'.join(partes)


def datos(pg, titulo, todos, dirs, sitio):
    url = sitio + '/' + pg['slug'] + '/'
    combos = [p for p in todos if p['categoria'] == 'combos']
    grafo = [
        {'@type': 'WebPage', '@id': url, 'url': url, 'name': titulo, 'description': pg['desc'], 'inLanguage': 'es',
         'isPartOf': {'@id': sitio + '/#sitio'}, 'about': {'@id': sitio + '/#organizacion'}},
        m.migas_ld(sitio, [('Rico y Más', '/'), (pg['h1'], '/' + pg['slug'] + '/')]),
        {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}}
                                            for q, a in FAQ_BASE + pg['faq']]},
    ]
    if 'combos' in pg['bloques']:
        # solo la lista: el producto entero, con su precio, está en la página de cada combo
        grafo.append({'@type': 'ItemList', 'name': 'Combos familiares para Cuba', 'itemListElement': [
            {'@type': 'ListItem', 'position': i + 1, 'name': p['nombre'], 'url': '%s/comida/%s/' % (sitio, dirs['productos'][p['sku']]['dir'])}
            for i, p in enumerate(combos)]})
    return grafo


def generar(sitio, meta_politica):
    """{ruta: contenido} de las páginas de aterrizaje y la lista de sus URL con su fecha."""
    dirs = m.direcciones()
    todos = sorted(CAT['productos'], key=lambda p: (p['precio_usd'], p['sku']) if p['categoria'] == 'combos' else (0, p['sku']))
    combo = m.usd0(min([p['precio_usd'] for p in todos if p['categoria'] == 'combos'] or [0]))
    salida, urls = {}, []
    for pg in PAGINAS:
        titulo = pg['titulo'].replace('{combo}', combo)
        entrada = ('<p class="aviso"><span class="c"><strong>Solo La Habana:</strong> %s</span></p>\n<div class="hero"><div class="c"><h1>%s</h1>\n%s\n'
                   '<a class="btn" href="../">Ir a la tienda</a><a class="btn sec" href="%s">%s</a></div></div>\n') % (
            esc(DONDE), esc(pg['h1']), '\n'.join('<p>%s</p>' % esc(t) for t in pg['intro']),
            '../mercado-online-cuba/' if pg['slug'].startswith('combos') else '../combos-de-comida-para-cuba/',
            'Ver todo el catálogo' if pg['slug'].startswith('combos') else 'Ver los combos')
        salida[pg['slug'] + '/index.html'] = m.pagina(
            meta_politica(), sitio, pg['slug'], titulo + ' · Rico y Más', pg['desc'], entrada + cuerpo(pg, todos, dirs),
            datos(pg, titulo, todos, dirs, sitio))
        urls.append((sitio + '/' + pg['slug'] + '/', CAT['actualizado']))
    return salida, urls
