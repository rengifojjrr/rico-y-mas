#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Las guías (/guias/<nombre>/) y su índice (/guias/).

Las escribe tools/generar_paginas.py. Reglas:

  · ningún precio, peso ni total se escribe a mano: todos salen de
    tools/catalogo-publicado.json, así que cambian con la base (la acción
    «Precios al día» rehace también estas páginas);
  · lo agotado o retirado se cae solo de las tablas y de las canastas;
  · lo que no es nuestro lleva su fuente oficial enlazada y su fecha;
  · una sola llamada por guía, y siempre «cuándo no te conviene»;
  · REVISADA es el día en que se revisó el texto por última vez: se cambia a
    mano, no con los precios.
"""
import re

import maqueta as m

REVISADA = '2026-12-28'
CAT = m.catalogo()
PROD = {p['sku'][4:]: p for p in CAT['productos']}
ENVIO, GRATIS = CAT['envio']['tarifa_usd'], CAT['envio'].get('gratis_desde_usd')
EN_LB = {'lb': 1.0, 'oz': 1 / 16.0, 'kg': 2.2046226, 'g': 2.2046226 / 1000}

FUENTES = {
    'cdc': ('CDC, «Desechar alimentos después de un apagón» (26 de agosto de 2026)',
            'https://www.cdc.gov/natural-disasters/es/psa-toolkit/desechar-alimentos-despues-de-un-apagon.html'),
    'cdc2': ('CDC, «Keep Food Safe After a Disaster or Emergency» (24 de noviembre de 2025, en inglés)',
            'https://www.cdc.gov/food-safety/foods/keep-food-safe-after-emergency.html'),
    'fda': ('FDA, «Food and Water Safety During Power Outages and Floods» (5 de marzo de 2024, en inglés)',
            'https://www.fda.gov/food/buy-store-serve-safe-food/food-and-water-safety-during-power-outages-and-floods'),
    'fda2': ('FDA, «Are You Storing Food Safely?» (18 de enero de 2023, en inglés)',
             'https://www.fda.gov/consumers/consumer-updates/are-you-storing-food-safely'),
    'ready': ('Ready.gov, «Food» (12 de marzo de 2026, en inglés)', 'https://www.ready.gov/food'),
}


# ---------------------------------------------------------------- cuentas

def hay(*skus):
    return all(s in PROD and PROD[s]['disponible'] for s in skus)


def precio(sku):
    return PROD[sku]['precio_usd']


def libras(p):
    n, u = p.get('contenido_neto'), (p.get('contenido_unidad') or '').lower()
    return n * EN_LB[u] if n and u in EN_LB else None


def libra(p):
    """A cómo sale la libra: (menos, más). En las piezas de peso variable, los dos extremos."""
    r = re.search(r'(\d+) a (\d+) lb', (p.get('specs') or {}).get('Presentación') or '')
    if r:
        return p['precio_usd'] / int(r.group(2)), p['precio_usd'] / int(r.group(1))
    lb = libras(p)
    return (p['precio_usd'] / lb, p['precio_usd'] / lb) if lb else None


def dice_libra(p):
    a, b = libra(p)
    return m.usd(a) if abs(a - b) < 0.005 else 'entre %s y %s' % (m.usd(a), m.usd(b))


def envio_de(comida):
    return 0 if GRATIS and comida >= GRATIS else ENVIO


def canasta(tope, lista):
    """Agrega en orden lo que hay y cabe en el tope, con el envío contado: ([(sku, cantidad, etiqueta)], comida).

    Si el tope da para llegar al envío gratis, el envío no se cuenta y la
    canasta se completa (una unidad más de lo más barato que ya lleva) hasta
    cruzarlo: una lista nuestra no puede quedarse en los $95 que la guía
    desaconseja."""
    llega = bool(GRATIS) and tope >= GRATIS
    dentro, comida = [], 0.0
    for sku, n, etiqueta in lista:
        nueva = round(comida + precio(sku) * n, 2) if hay(sku) else None
        if nueva is not None and nueva + (0 if llega else envio_de(nueva)) <= tope:
            dentro.append((sku, n, etiqueta))
            comida = nueva
    while llega and dentro and comida < GRATIS:
        i = min(range(len(dentro)), key=lambda k: (precio(dentro[k][0]), k))
        if comida + precio(dentro[i][0]) > tope:
            break
        dentro[i] = (dentro[i][0], dentro[i][1] + 1, dentro[i][2])
        comida = round(comida + precio(dentro[i][0]), 2)
    return dentro, comida


def gramos_al_dia(dentro, prefijos):
    """Gramos por día, repartido en 30 días, de lo que empieza por esos prefijos de código."""
    lb = sum((libras(PROD[s]) or 0) * n for s, n, _ in dentro if s.startswith(prefijos))
    return int(round(lb * 453.592 / 30 / 5.0) * 5)


# ---------------------------------------------------------------- piezas

def enlace(sku, dirs, texto=None):
    p = PROD[sku]
    return '<a href="../../comida/%s/">%s</a>' % (dirs['productos'][p['sku']]['dir'], m.esc(texto or p['nombre']))


def foto(guia, base):
    """La foto de una guía; si ese producto se retiró del catálogo, la general del sitio."""
    return m.foto_de(PROD.get(guia['foto'], {}), base)


def con_foto(sku, dirs):
    return '<span class="con-mini"><img src="%s" width="44" height="44" loading="lazy" alt=""/><span>%s</span></span>' % (
        m.esc(m.foto_de(PROD[sku], '../../')), enlace(sku, dirs))


def tabla(cabeza, filas, pie=''):
    n = len(cabeza)
    th = ''.join('<th scope="col"%s>%s</th>' % (' class="n"' if i == n - 1 else '', m.esc(c)) for i, c in enumerate(cabeza))
    tr = ''.join('<tr>%s</tr>' % ''.join('<td%s>%s</td>' % (' class="n"' if i == n - 1 else '', c) for i, c in enumerate(f)) for f in filas)
    return '<div class="tabla"><table><thead><tr>%s</tr></thead><tbody>%s</tbody>%s</table></div>' % (th, tr, pie)


def tabla_canasta(dentro, comida, dirs):
    e = envio_de(comida)
    pie = ('<tfoot><tr><td colspan="2">Comida</td><td class="n">%s</td></tr><tr><td colspan="2">Envío</td><td class="n">%s</td></tr>'
           '<tr class="total"><td colspan="2">Total</td><td class="n">%s</td></tr></tfoot>') % (m.usd(comida), m.usd(e) if e else 'Gratis', m.usd(comida + e))
    return tabla(('Producto', 'Cant.', 'Precio'), [(con_foto(s, dirs), str(n), m.usd(precio(s) * n)) for s, n, _ in dentro], pie)


def lista_y(cosas):
    return cosas[0] if len(cosas) == 1 else ', '.join(cosas[:-1]) + ' y ' + cosas[-1]


def h2(t):
    return '<h2>%s</h2>' % m.esc(t)


def ps(*ts):
    return ''.join('<p>%s</p>' % t for t in ts if t)


def ul(*ts):
    return '<ul>%s</ul>' % ''.join('<li>%s</li>' % t for t in ts if t)


def nota(t):
    return '<p class="nota">%s</p>' % t


def seccion(*partes):
    return '<section><div class="c">%s</div></section>' % ''.join(p for p in partes if p)


def fuente(k, texto):
    return '<a href="%s" rel="noopener">%s</a>' % (FUENTES[k][1], texto)


# ---------------------------------------------------------------- 1 · la compra del mes

CANASTAS = [
    (50, 50, [('CAR-1001', 1, '10 lb de pollo'), ('GRA-1007', 1, '20 lb de arroz'), ('GRA-1001', 1, 'frijol negro'), ('BAS-1006', 1, 'aceite'),
              ('BAS-1001', 1, 'azúcar'), ('GRA-1006', 1, 'chícharo'), ('PAS-1001', 1, 'espaguetis'), ('ENL-1001', 1, 'pasta de tomate'),
              ('BAS-1004', 1, 'sal'), ('ENL-1010', 1, 'leche condensada')]),
    (100, 103, [('CAR-1001', 2, '20 lb de pollo'), ('GRA-1007', 1, '20 lb de arroz'), ('CAR-1005', 1, 'chuletas de cerdo'), ('GRA-1001', 2, 'frijol negro'),
                ('BAS-1013', 1, 'aceite'), ('GRA-1004', 1, 'lentejas'), ('GRA-1005', 1, 'garbanzos'), ('BAS-1001', 2, 'azúcar'),
                ('PAS-1001', 2, 'espaguetis'), ('ENL-1001', 2, 'pasta de tomate'), ('ENL-1005', 3, 'atún'), ('BAS-1004', 1, 'sal'),
                ('BAS-1003', 1, 'avena'), ('ENL-1010', 2, 'leche condensada'), ('SAZ-1001', 1, 'ajo'), ('SAZ-1003', 1, 'sazón'),
                ('DUL-1001', 1, 'galletas de sal'), ('ENL-1009', 1, 'carne en lata')]),
    (150, 150, [('CAR-1004', 1, '40 lb de pollo'), ('GRA-1007', 1, '20 lb de arroz'), ('CAR-1005', 1, 'chuletas de cerdo'),
                ('CAR-1003', 1, 'hígado'), ('GRA-1001', 3, 'frijol negro'), ('GRA-1002', 2, 'frijol colorado'), ('GRA-1004', 2, 'lentejas'),
                ('GRA-1006', 1, 'chícharo'), ('BAS-1013', 1, 'aceite'), ('PAS-1001', 3, 'espaguetis'), ('PAS-1004', 2, 'coditos'),
                ('ENL-1001', 3, 'pasta de tomate'), ('BAS-1001', 2, 'azúcar'), ('BAS-1004', 1, 'sal'), ('ENL-1005', 4, 'atún'), ('BAS-1003', 2, 'avena'),
                ('ENL-1010', 4, 'leche condensada'), ('SAZ-1001', 1, 'ajo'), ('SAZ-1003', 1, 'sazón'), ('DUL-1001', 1, 'galletas de sal'),
                ('DUL-1003', 1, 'galletas dulces'), ('ENL-1009', 2, 'carne en lata')]),
]


def compra_del_mes(dirs):
    hechas = [(n,) + canasta(tope, lista) for n, tope, lista in CANASTAS]
    corta = 'Con $50 mandas la base: %s, con el envío ya contado.' % lista_y([e for _, _, e in hechas[0][1][:5]] or ['lo que haya en la despensa'])
    if GRATIS:
        corta += ' Desde %s en comida el envío es gratis, y esos %s también se vuelven comida.' % (m.usd0(GRATIS), m.usd0(ENVIO))
    intro = {50: 'Para que en la casa no falte lo de todos los días. Aquí no hay gustos: todo es de rendir.',
             100: 'Cabe más carne, más grano y algo para el desayuno.' + (
                 ' Pasa por poco de %s en comida a propósito: así no paga envío.' % m.usd0(GRATIS) if envio_de(hechas[1][2]) == 0 else ''),
             150: 'La carne sube de verdad y hay varios granos para no repetir. Pregunta antes si tienen dónde congelar tanto pollo.'}
    cuerpo = []
    for n, dentro, comida in hechas:
        arroz, pollo = gramos_al_dia(dentro, ('GRA-1007', 'DES-')), gramos_al_dia(dentro, ('CAR-1001', 'CAR-1002', 'CAR-1003', 'CAR-1004'))
        cuenta = (['%d gramos de arroz crudo' % arroz] if arroz else []) + (['%d gramos de pollo' % pollo] if pollo else [])
        cuerpo.append(seccion(h2('Con $%d' % n), ps(intro[n]), tabla_canasta(dentro, comida, dirs),
                              nota('Repartido en 30 días son unos %s al día para toda la casa.' % lista_y(cuenta)) if cuenta else ''))
    if GRATIS:
        cuerpo.append(seccion(h2('El detalle de los %s' % m.usd0(GRATIS)), ps(
            'El envío cuesta %s y es gratis desde %s en comida. Entre %s y %s pasa algo curioso: un carrito con menos comida termina costando '
            'lo mismo, o más, que uno de %s.' % (m.usd0(ENVIO), m.usd0(GRATIS), m.usd0(GRATIS - ENVIO), m.usd0(GRATIS), m.usd0(GRATIS)),
            'Un ejemplo: con %s de comida pagas %s. Si agregas %s más de arroz, aceite o latas, pagas %s y en la casa reciben más.' % (
                m.usd0(GRATIS - 4), m.usd0(GRATIS - 4 + ENVIO), m.usd0(4), m.usd0(GRATIS)))))
    sola = ('Cambia el saco de arroz por %s y el pollo por %s: pesa menos y se guarda mejor.' % (
        enlace('DES-0001', dirs, 'paquetes de 1 kg'), enlace('CAR-1003', dirs, 'hígado') + ' o ' + enlace('CAR-1002', dirs, 'pechuga'))
        if hay('DES-0001', 'CAR-1003', 'CAR-1002') else 'Paquetes chicos: pesan menos y se guardan mejor.')
    cuerpo += [
        seccion(h2('Cómo ajustarla a tu casa'), ps('Las tres listas son un punto de partida. Estos son los cambios que más se notan:'), ul(
            '<strong>Una persona mayor que vive sola.</strong> ' + sola,
            '<strong>Hay niños.</strong> Sube la avena, las galletas y la leche condensada antes que la carne.',
            '<strong>No hay congelador, o se va mucho la luz.</strong> Cambia la carne por latas y granos. Lo contamos en '
            '<a href="../comida-sin-refrigerador-apagon-cuba/">qué comida aguanta sin refrigerador</a>.',
            '<strong>Quieres más carne por el mismo dinero.</strong> Mira <a href="../precio-carne-cuba-pollo-cerdo-por-libra/">a cómo sale cada libra</a>.')),
        seccion(h2('Cuándo no te conviene'), ps('Una compra así no lo resuelve todo. Hay casos en que es mejor otra cosa:'), ul(
            'Si lo que falta es comida fresca. No vendemos huevos, pan, viandas ni vegetales frescos: para eso, dinero en la mano sirve más.',
            'Si tu familia vive fuera de La Habana. Por ahora no llegamos a otras provincias.',
            'Si la necesitan hoy mismo. Entregamos %s, de 8:00 a 20:00.' % m.PLAZO,
            'Si en la casa ya tienen arroz y grano de sobra. Llama antes y pregunta qué falta de verdad.')),
    ]
    faq = [('¿Es suficiente para todo el mes?',
            'Depende de cuántos comen y de qué más consiguen allá. Debajo de cada lista está cuánto arroz y cuánto pollo sale por día, para que hagas tu cuenta. '
            'Tómala como la base del mes, no como toda la comida.'),
           ('¿Los precios de esta página son los que voy a pagar?',
            'Son los del catálogo en la fecha que ves arriba, y la página se rehace sola cuando cambian. El que vale es el del carrito en el momento de pagar.'),
           ('¿Puedo quitar o cambiar productos?',
            'Sí. No es un paquete cerrado: cada producto se agrega por separado y pones la cantidad que quieras.')]
    return {'corta': corta, 'cuerpo': ''.join(cuerpo), 'faq': faq, 'fuentes': [],
            'llamada': ('Arma tu compra', '', 'Entra a la tienda, agrega lo que necesitan y mira el total con el envío antes de poner la tarjeta.')}


# ---------------------------------------------------------------- 2 · sin refrigerador

SIN_COCINAR = ['ENL-1006', 'ENL-1005', 'ENL-1009', 'ENL-1003', 'DUL-1001', 'DUL-1003', 'ENL-1010', 'ENL-1008']
PARA_COCINAR = ['GRA-1007', 'DES-0001', 'GRA-1001', 'GRA-1004', 'GRA-1006', 'PAS-1001', 'ENL-1001', 'BAS-1006', 'BAS-1001', 'BAS-1003', 'BAS-1007']
SIN_FRIO = [('ENL-1006', 4, 'sardinas'), ('ENL-1005', 3, 'atún'), ('ENL-1009', 2, 'carne en lata'), ('DUL-1001', 2, 'galletas de sal'), ('DES-0001', 2, 'arroz'),
            ('GRA-1004', 1, 'lentejas'), ('PAS-1001', 2, 'espaguetis'), ('ENL-1001', 1, 'pasta de tomate'), ('BAS-1006', 1, 'aceite'), ('ENL-1010', 2, 'leche condensada')]


def sin_refrigerador(dirs):
    def filas(skus):
        return [(con_foto(s, dirs), m.usd(precio(s))) for s in skus if hay(s)]
    frio = sorted((p for p in CAT['productos'] if (p.get('specs') or {}).get('Conservación') and p['disponible']),
                  key=lambda p: (p['specs']['Conservación'], p['nombre']))
    dentro, comida = canasta(50, SIN_FRIO)
    corta = ('Manda lo que no necesita frío: arroz, granos, pasta, aceite, latas y galletas. Si va carne congelada, cuenta con esto: sin luz, un congelador '
             'lleno y cerrado aguanta unas 48 horas; un refrigerador, 4.')
    cambio = ''
    if hay('ENL-1005', 'CAR-1001'):
        cambio = 'La libra de %s sale a %s, contando el aceite, y la de %s a %s. Si hay un congelador que funciona y la luz se va pocas horas, el pollo rinde mucho más.' % (
            enlace('ENL-1005', dirs, 'atún en lata'), m.usd(libra(PROD['ENL-1005'])[0]), enlace('CAR-1001', dirs, 'pollo congelado'), m.usd(libra(PROD['CAR-1001'])[0]))
    cuerpo = [
        seccion(h2('Cuánto aguanta cuando se va la luz'), ps(
            'Son los tiempos que dan dos agencias de salud de Estados Unidos, los %s y la %s. Valen con la puerta cerrada: cada vez que se abre, se va el frío.'
            % (fuente('cdc', 'CDC'), fuente('fda', 'FDA'))),
            tabla(('Dónde está la comida', 'Aguanta'), [
                ('Refrigerador cerrado', '4 horas'), ('Congelador lleno y cerrado', '48 horas'), ('Congelador a la mitad y cerrado', '24 horas'),
                ('Carne, leche o comida hecha, fuera del frío', '2 horas'), ('Lo mismo, con más de 32 °C de calor', '1 hora')]),
            nota('Un congelador lleno aguanta el doble que uno a la mitad. Es una razón para no mandar un solo paquete de carne.')),
        seccion(h2('Se come sin cocinar'), ps('Es lo primero que hace falta si la cocina es eléctrica. No necesita frío hasta que se abre.'),
                tabla(('Producto', 'Precio'), filas(SIN_COCINAR))),
        seccion(h2('No necesita frío, pero hay que cocinarlo'), ps('Es la base de la despensa. Se guarda en envases tapados.'),
                tabla(('Producto', 'Precio'), filas(PARA_COCINAR))),
        seccion(h2('Esto sí necesita frío'), ps(
            'De lo que vendemos, todo esto se guarda congelado o refrigerado. Mándalo solo si en la casa hay dónde, o si se cocina el mismo día.'),
            tabla(('Producto', 'Cómo se guarda'), [(enlace(p['sku'][4:], dirs), m.esc(p['specs']['Conservación'])) for p in frio])),
        seccion(h2('Una compra que no necesita frío'), ps('Una lista para una casa con apagones largos. Buena parte se come directo de la lata o del paquete.'),
                tabla_canasta(dentro, comida, dirs)),
        seccion(h2('Qué hacer cuando se va la luz'), ul(
            'No abras el refrigerador ni el congelador si no hace falta.',
            'Cocina primero lo del refrigerador; lo del congelador puede esperar más.',
            'Pasadas 4 horas sin luz, bota la carne, el pescado, los huevos, la leche y las sobras que estaban en el refrigerador.',
            'Lo del congelador que todavía tenga cristales de hielo se puede cocinar o volver a congelar.',
            'No pruebes la comida para saber si está buena. Si tienes la duda, no la comas.')),
        seccion(h2('Cuándo no te conviene'), ps('No todo tiene que ser lata:'), ul(
            cambio,
            'Las latas grandes no son mejores sin refrigerador: lo que sobra de una lata abierta ya cuenta como sobras, y fuera del frío son 2 horas.',
            'Algunos pomos piden frío después de abrirse. Lo dice la etiqueta: hay que leerla.')),
    ]
    faq = [('¿Se puede volver a congelar el pollo que se descongeló?',
            'Sí, si todavía tiene cristales de hielo o está a 4 °C o menos, según la FDA y los CDC. Si no, no.'),
           ('¿Sirve una lata golpeada?',
            'Si está inflada, si pierde líquido, si tiene un hueco o mucho óxido, a la basura. Ready.gov tampoco recomienda las abolladas, aunque la comida se vea bien.'),
           ('¿La leche en polvo necesita refrigerador?',
            'El polvo no, mientras esté cerrado y seco. Una vez preparada es leche: fuera del frío, 2 horas.')]
    return {'corta': corta, 'cuerpo': ''.join(cuerpo), 'faq': faq, 'fuentes': ['cdc', 'cdc2', 'fda', 'fda2', 'ready'],
            'llamada': ('Ver enlatados y conservas', 'categoria/despensa-conservas/', 'Lo que se guarda fuera del frío, con el precio de hoy.')}


# ---------------------------------------------------------------- 3 · la carne por libra

CARNES = ['CAR-1001', 'CAR-1002', 'CAR-1003', 'CAR-1004', 'CAR-1006', 'CAR-1007', 'CON-1002', 'CON-1003', 'CON-1004', 'ENL-1009']


def carne_por_libra(dirs):
    con = sorted((s for s in CARNES if hay(s) and libra(PROD[s])), key=lambda s: libra(PROD[s])[0])
    if not con:   # sin una sola carne en venta no hay guía que dar: se dice y ya
        return {'corta': 'Hoy no nos queda carne a la venta. Vuelve pronto: esta página se rehace sola cuando entra.', 'cuerpo': '', 'faq': [], 'fuentes': [],
                'llamada': ('Ver lo que hay hoy', '', 'Granos, latas, aceite y lo demás de la despensa.')}
    uno = PROD[con[0]]
    corto = {'CAR-1004': 'pollo en caja de 40 lb', 'CAR-1001': 'pollo en paquete de 10 lb', 'CAR-1003': 'hígado de pollo'}.get(con[0], uno['nombre'])
    corta = 'Hoy la libra más barata es la del %s: %s.' % (corto, dice_libra(uno))
    if hay('CAR-1001') and con[0] != 'CAR-1001':
        corta += ' En paquete de 10 lb, la libra de pollo sale a %s.' % dice_libra(PROD['CAR-1001'])
    if hay('CAR-1006'):
        corta += ' En cerdo, la pierna deshuesada queda %s la libra.' % dice_libra(PROD['CAR-1006'])
    cuerpo = [seccion(h2('Cada carne, por libra'), ps('De la más barata a la más cara. Es el precio del paquete dividido entre lo que pesa.'),
                      tabla(('Carne', 'Precio', 'La libra'), [(con_foto(s, dirs), m.usd(precio(s)), dice_libra(PROD[s]).replace('entre ', '').replace(' y ', ' a ')) for s in con]),
                      nota('La %s cuesta %s, pero su ficha no dice cuánto pesa. Por eso no está en la tabla.' % (
                          enlace('CAR-1005', dirs, 'bandeja de chuleta de cerdo'), m.usd(precio('CAR-1005')))) if hay('CAR-1005') and not libra(PROD['CAR-1005']) else '')]
    if hay('CAR-1001', 'CAR-1004'):
        cuatro, caja = precio('CAR-1001') * 4, precio('CAR-1004')
        cuerpo.append(seccion(h2('¿La caja de 40 libras o los paquetes de 10?'), ps(
            'Cuatro %s son 40 libras y cuestan %s. La %s cuesta %s. %s' % (
                enlace('CAR-1001', dirs, 'paquetes de 10 lb'), m.usd(cuatro), enlace('CAR-1004', dirs, 'caja de 40 lb'), m.usd(caja),
                'Con la caja te quedan %s para otra cosa.' % m.usd(cuatro - caja) if cuatro > caja else 'Hoy la caja no sale mejor.'),
            'La caja es toda de encuentro, o sea muslo y contramuslo. Y 40 libras son 18 kilos que tienen que entrar en un congelador el mismo día. '
            'Si no caben, el paquete de 10 es mejor compra aunque la libra cueste más.')))
    cuerpo += [
        seccion(h2('Cuál mandar según la casa'), ul(
            '<strong>Una o dos personas.</strong> %s o %s. Se acaban en pocas comidas y no llenan el congelador.' % (
                enlace('CAR-1002', dirs, 'Pechuga de 2 kg'), enlace('CAR-1003', dirs, 'hígado de 1 kg')) if hay('CAR-1002', 'CAR-1003') else '',
            '<strong>Una familia de cuatro.</strong> Un %s da 1,1 kilos por persona. Con dos ya hay para alternar con cerdo.' % enlace(
                'CAR-1001', dirs, 'paquete de pollo de 10 lb') if hay('CAR-1001') else '',
            '<strong>Una fiesta o fin de año.</strong> La %s es una sola pieza de 22 a 25 libras%s.' % (
                enlace('CAR-1006', dirs, 'pierna de cerdo deshuesada'),
                ' y, como pasa de %s, no paga envío' % m.usd0(GRATIS) if GRATIS and precio('CAR-1006') >= GRATIS else '') if hay('CAR-1006') else '',
            '<strong>Una casa sin congelador.</strong> La %s se guarda fuera del frío. Hay más opciones en <a href="../comida-sin-refrigerador-apagon-cuba/">la guía para apagones</a>.' % (
                enlace('ENL-1009', dirs, 'carne de cerdo en lata')) if hay('ENL-1009') else '')),
        seccion(h2('Lo que el precio por libra no dice'), ps('La libra más barata no siempre es la que más rinde:'), ul(
            'El hueso pesa. La pierna y el ribeye van deshuesados: casi todo lo que pagas se come. En una carne con hueso, no.',
            'Las piezas grandes no pesan todas igual. La pierna va de 22 a 25 libras y el ribeye de 5 a 10, al mismo precio. Por eso la libra sale entre dos números.',
            'Las salchichas, el jamón y el chorizo piden poca cocina: ahorran gas y tiempo, que también cuentan.',
            'El envío se paga una vez por compra, no por libra. Cuesta %s, y desde %s en total es gratis. Un solo paquete de pollo de 10 lb, con su envío, sale a %s la libra.' % (
                m.usd0(ENVIO), m.usd0(GRATIS), m.usd((precio('CAR-1001') + ENVIO) / 10)) if GRATIS and hay('CAR-1001') else '')),
        seccion(h2('Cuándo no te conviene'), ul(
            'Si en la casa no hay congelador, o la luz se va muchas horas. Fuera del frío, la carne aguanta 2 horas, y 1 si hace más de 32 °C (%s).' % fuente('fda', 'FDA'),
            'Si vas a mandar un solo paquete chico. El envío pesa demasiado: júntalo con el arroz, el aceite y los granos del mes, como en '
            '<a href="../compra-del-mes-cuba-50-100-150-dolares/">estas tres compras</a>.',
            'Si buscas res, pescado fresco o huevos. No los tenemos.',
            'Si la familia está fuera de La Habana. Todavía no llegamos.')),
    ]
    faq = [('¿Me cobran más si la pieza pesa más?',
            'No. La pierna y el ribeye tienen un precio por pieza: pagas lo que ves en la ficha, pese lo que pese dentro de su rango.'),
           ('¿Qué pasa si la carne llega mal?',
            'Tienes Compra Protegida: si no llega, o no es lo que pediste, reclamas desde tu pedido y el dinero del comercio queda retenido hasta que se decide.'),
           ('¿Puedo mandar carne y despensa en la misma compra?',
            'Sí, todo va en el mismo carrito y se paga un solo envío. Llega %s a cualquiera de los 15 municipios de La Habana.' % m.PLAZO)]
    return {'corta': corta, 'cuerpo': ''.join(cuerpo), 'faq': faq, 'fuentes': ['fda'],
            'llamada': ('Ver el pollo de hoy', 'categoria/carnes-pollo/', 'Precio, peso y foto de cada paquete.')}


GUIAS = [
    {'slug': 'compra-del-mes-cuba-50-100-150-dolares', 'hacer': compra_del_mes, 'foto': 'GRA-1007',
     'titulo': 'Compra del mes para Cuba con 50, 100 y 150 dólares',
     'desc': 'Tres listas con precios de hoy: qué comida entra con 50, con 100 y con 150 dólares, con el envío a La Habana ya contado.'},
    {'slug': 'comida-sin-refrigerador-apagon-cuba', 'hacer': sin_refrigerador, 'foto': 'ENL-1006',
     'titulo': 'Qué comida aguanta sin refrigerador y en un apagón',
     'desc': 'Qué mandar a una casa donde se va la luz: lo que se come sin cocinar, lo que no necesita frío y cuántas horas aguanta lo congelado.'},
    {'slug': 'precio-carne-cuba-pollo-cerdo-por-libra', 'hacer': carne_por_libra, 'foto': 'CAR-1001',
     'titulo': 'Qué carne mandar a Cuba: pollo y cerdo por libra',
     'desc': 'A cómo sale hoy la libra de pollo, de cerdo y de embutidos para mandar a La Habana, y cuál conviene según la casa.'},
]
TITULO_INDICE = 'Guías para mandar comida a Cuba'
DESC_INDICE = 'Listas de compra, precios por libra y qué aguanta sin refrigerador: guías cortas con los precios de hoy, para tu familia en La Habana.'


def firma(g):
    return '<div class="firma">%s</div>' % ps(
        'Escrita por el equipo de Rico y Más con ayuda de IA. Precios del catálogo del %s. Última revisión del texto: %s.' % (
            m.fecha_larga(CAT['actualizado']), m.fecha_larga(REVISADA)),
        'Fuentes: %s.' % '; '.join(fuente(k, m.esc(FUENTES[k][0])) for k in g['fuentes']) if g['fuentes'] else '')


def otras(base, menos=''):
    """Los enlaces a las guías, para ponerlos en otras páginas."""
    return ''.join('<li><a href="%sguias/%s/">%s</a></li>' % (base, g['slug'], m.esc(g['titulo'])) for g in GUIAS if g['slug'] != menos)


def generar(sitio, meta_politica, dirs):
    """{ruta: contenido} de las guías y la lista de sus URL con su fecha."""
    salida, urls, cortas = {}, [], {}
    fecha = max(CAT['actualizado'], REVISADA)
    for gu in GUIAS:
        g = gu['hacer'](dirs)
        cortas[gu['slug']] = g['corta']
        ruta = 'guias/' + gu['slug']
        url = '%s/%s/' % (sitio, ruta)
        texto, destino, debajo = g['llamada']
        cuerpo = ('<article><div class="hero"><div class="c">%s<h1>%s</h1><p class="corta">%s</p>%s</div></div>%s%s'
                  '<section><div class="c"><div class="caja"><p>%s</p><p><a class="btn" href="../../%s">%s</a></p></div></div></section>%s</article>%s') % (
            m.migas('../../', [('Tienda', ''), ('Guías', 'guias/')], gu['titulo']), m.esc(gu['titulo']), m.esc(g['corta']),
            nota('Precios del %s, en dólares. Entregas solo en La Habana, %s.' % (m.fecha_larga(CAT['actualizado']), m.PLAZO)), g['cuerpo'],
            seccion(h2('Preguntas'), ''.join('<details><summary>%s</summary><p>%s</p></details>' % (m.esc(q), m.esc(a)) for q, a in g['faq'])),
            m.esc(debajo), destino, m.esc(texto), seccion(firma(g)), seccion(h2('Más guías'), '<ul class="otras">%s</ul>' % otras('../../', gu['slug'])))
        imagen = foto(gu, sitio + '/')
        grafo = [
            {'@type': 'Article', '@id': url + '#guia', 'headline': gu['titulo'], 'description': gu['desc'], 'inLanguage': 'es', 'image': imagen,
             'datePublished': REVISADA, 'dateModified': fecha, 'mainEntityOfPage': url,
             'author': {'@type': 'Organization', 'name': 'Equipo de Rico y Más', 'url': sitio + '/'}, 'publisher': {'@id': sitio + '/#organizacion'}},
            m.migas_ld(sitio, [('Rico y Más', '/'), ('Guías', '/guias/'), (gu['titulo'], '/' + ruta + '/')]),
            {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in g['faq']]}]
        salida[ruta + '/index.html'] = m.pagina(meta_politica(), sitio, ruta, gu['titulo'] + ' · Rico y Más', gu['desc'], cuerpo, grafo,
                                                imagen=imagen, tipo='article', clase='guia')
        urls.append((url, fecha))
    tarjetas = ''.join('<a class="tarjeta" href="%s/"><img src="%s" width="640" height="640" loading="lazy" alt=""/><h2>%s</h2><p>%s</p></a>' % (
        g['slug'], m.esc(foto(g, '../')), m.esc(g['titulo']), m.esc(cortas[g['slug']])) for g in GUIAS)
    cuerpo = ('<div class="hero"><div class="c">%s<h1>%s</h1><p>Cortas, con precios de hoy, y también dicen cuándo no te conviene. Entregamos solo en La Habana, %s.</p></div></div>'
              '<section><div class="c"><div class="guias">%s</div></div></section>') % (
        m.migas('../', [('Tienda', '')], 'Guías'), m.esc(TITULO_INDICE), m.PLAZO, tarjetas)
    grafo = [{'@type': 'CollectionPage', '@id': sitio + '/guias/', 'url': sitio + '/guias/', 'name': TITULO_INDICE, 'description': DESC_INDICE, 'inLanguage': 'es',
              'isPartOf': {'@id': sitio + '/#sitio'}},
             m.migas_ld(sitio, [('Rico y Más', '/'), ('Guías', '/guias/')]),
             {'@type': 'ItemList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': g['titulo'], 'url': '%s/guias/%s/' % (sitio, g['slug'])}
                                                       for i, g in enumerate(GUIAS)]}]
    salida['guias/index.html'] = m.pagina(meta_politica(), sitio, 'guias', TITULO_INDICE + ' · Rico y Más', DESC_INDICE, cuerpo, grafo)
    urls.append((sitio + '/guias/', fecha))
    return salida, urls
