#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Una página por producto y por combo (/comida/<nombre>/) y una por categoría (/categoria/<id>/).

Las escribe tools/generar_paginas.py con lo que hay en
tools/catalogo-publicado.json (los precios de la base) y las direcciones fijas
de tools/direcciones-comida.json. Reglas:

  · agotado: la página sigue y lo dice; no se puede agregar desde ella;
  · retirado: su dirección manda a la página de su categoría;
  · los combos tienen ya su página (/combos-de-comida-para-cuba/): la
    categoría «combos» manda allí, dos páginas no van a por lo mismo;
  · el botón abre la ficha de la tienda con ?agregar=1, que lo mete en el
    carrito con las reglas de siempre (ubicación, existencias, tope). El
    precio de aquí es un cartel: el que se cobra lo pone el servidor.

    python3 tools/paginas_comida.py --catalogo x.json --direcciones y.json --salida DIR   # pruebas
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import maqueta as m  # noqa: E402

COMBOS = 'combos-de-comida-para-cuba/'
TODO = 'mercado-online-cuba/'

# Qué dice la lista de un combo de cada cosa que también se vende suelta:
# (en el nombre del producto, en la lista del combo, cómo se dice).
EN_COMBOS = [
    (r'pechuga', r'pechuga', 'pechuga de pollo'), (r'hígado', r'hígado', 'hígado de pollo'),
    (r'^pollo|pollo encuentro|muslo', r'lb de pollo$', 'pollo'), (r'chuleta', r'chuleta', 'chuletas de cerdo'),
    (r'(pierna|ribeye) de cerdo', r'cerdo deshuesad', 'cerdo deshuesado'), (r'salchicha', r'salchicha', 'salchichas'),
    (r'atún', r'atún', 'atún'), (r'sardina', r'sardina', 'sardinas'), (r'^arroz', r'\barroz\b', 'arroz'),
    (r'azúcar', r'azúcar', 'azúcar'), (r'^sal ', r'^sal |de sal', 'sal'), (r'espagueti', r'espagueti', 'espaguetis'),
    (r'coditos', r'coditos', 'coditos'), (r'^pasta de tomate', r'pasta de tomate', 'pasta de tomate'),
    (r'^aceite', r'\baceite\b', 'aceite'), (r'leche .*polvo', r'leche en polvo', 'leche en polvo'),
    (r'leche condensada', r'leche condensada', 'leche condensada'), (r'mayonesa', r'mayonesa', 'mayonesa'),
    (r'nutella', r'nutella', 'Nutella'), (r'^ajo', r'\bajo\b', 'ajo'), (r'^sazón completo', r'sazón completo', 'sazón completo'),
    (r'frijol(es)? negro', r'frijoles negros', 'frijoles negros'), (r'frijol(es)? colorado', r'frijoles colorados', 'frijoles colorados'),
    (r'frijol blanco', r'alubias', 'frijoles blancos (alubias)'), (r'garbanzo', r'garbanzo', 'garbanzos'),
    (r'chícharo', r'chícharo', 'chícharos'), (r'pasta de bocadito', r'pasta de bocadito', 'pasta de bocadito'),
    (r'cerveza importada', r'cervezas? importada', 'cerveza importada'), (r'whisky', r'whisky', 'whisky'),
    (r'vino frontera', r'vino frontera', 'vino Frontera'),
]
EN_LIBRAS = {'lb': 1.0, 'oz': 1 / 16.0, 'kg': 2.2046226, 'g': 2.2046226 / 1000}
EN_LITROS = {'l': 1.0, 'ml': 0.001}


def partes_descripcion(p):
    """(texto, lista): la descripción sin la línea «Trae: a; b; c.» y sin el plazo, que ya va en su sitio."""
    if p.get('combo_contenido'):
        return p['descripcion'] or '', ['%s × %s' % (c['cant'], c['nombre']) if c['cant'] and c['cant'] > 1 else c['nombre'] for c in p['combo_contenido']]
    t = p.get('descripcion') or ''
    r = re.search(r'Trae:\s*([^\n]+)', t)
    lista = [x.strip() for x in r.group(1).rstrip('. ').split(';') if x.strip()] if r else []
    parrafos = [x.strip() for x in t.split('\n') if x.strip() and not x.startswith('Trae:') and not x.startswith('Entrega a domicilio en La Habana')]
    return ' '.join(parrafos), lista


def presentacion(p):
    pres = (p.get('specs') or {}).get('Presentación')
    if pres:
        return pres
    if p.get('contenido_neto') and p.get('contenido_unidad') not in (None, 'u'):
        return '%s %s' % (m.numero(p['contenido_neto']), p['contenido_unidad'])
    return ''


def detalle(p):
    """La presentación, si el nombre no la dice ya («Pechuga de pollo 2 kg» no necesita otro «2 kg»)."""
    pres = presentacion(p)
    return '' if pres.lower() in p['nombre'].lower() else pres


def por_libra(p):
    n, u = p.get('contenido_neto'), (p.get('contenido_unidad') or '').lower()
    return p['precio_usd'] / (n * EN_LIBRAS[u]) if n and u in EN_LIBRAS else None


def por_unidad(p):
    """[(qué, cuánto)]: a cómo sale la libra y el kilo, el litro o la unidad."""
    n, u = p.get('contenido_neto'), (p.get('contenido_unidad') or '').lower()
    if not n:
        return []
    aprox = 'unos ' if re.search(r'\d+ a \d+', presentacion(p)) else ''
    lb = por_libra(p)
    if lb:
        return [('La libra sale a', aprox + m.usd(lb)), ('El kilo sale a', aprox + m.usd(lb * 2.2046226))]
    if u in EN_LITROS:
        return [('El litro sale a', m.usd(p['precio_usd'] / (n * EN_LITROS[u])))]
    if u == 'u' and n > 1:
        return [('Cada unidad sale a', m.usd(p['precio_usd'] / n))]
    return []


def nombre_corrido(n):
    """«Pollo (paquete de 10 lb)» → «Pollo en paquete de 10 lb», para el título."""
    n = re.sub(r'\s*\((paquete|caja|saco|bolsa) de ([^)]*)\)', r' en \1 de \2', n)
    n = re.sub(r'\s*\((\d+ a \d+ \w+)\)', r' de \1', n)
    return re.sub(r'\s*\(([^)]*)\)', r', \1', n)


def recorte(t, n):
    t = re.sub(r'\s+', ' ', t).strip()
    return t if len(t) <= n else t[:n - 1].rsplit(' ', 1)[0].rstrip(',.;:') + '…'


class Sitio:
    def __init__(self, cat, dirs, sitio, csp):
        self.cat, self.dirs, self.sitio, self.csp = cat, dirs, sitio, csp
        self.cats = {c['id']: c for c in cat['categorias']}
        self.productos = cat['productos']
        self.combos = sorted((p for p in self.productos if p['categoria'] == 'combos'), key=lambda p: (p['precio_usd'], p['sku']))
        self.salida, self.urls, self.manda = {}, [], {}

    # --- piezas ---------------------------------------------------------------
    def ruta_cat(self, cid):
        return COMBOS if cid == 'combos' else 'categoria/%s/' % cid if self.de_categoria(cid) else TODO

    def de_categoria(self, cid):
        suyas = {cid} | {c['id'] for c in self.cats.values() if c['padre'] == cid}
        return [p for p in self.productos if p['categoria'] in suyas] if cid in self.cats else []

    def pasos(self, cid):
        """Las migas hasta la categoría: portada, la de arriba y ella."""
        lista = [('Inicio', '/')]
        c = self.cats.get(cid)
        if c and c['padre'] in self.cats:
            lista.append((self.cats[c['padre']]['nombre'], '/' + self.ruta_cat(c['padre'])))
        if c:
            lista.append((c['nombre'], '/' + self.ruta_cat(cid)))
        return lista

    def entrega(self):
        e = self.cat['envio']
        gratis = ', gratis desde %s' % m.usd0(e['gratis_desde_usd']) if e.get('gratis_desde_usd') else ''
        return ('<p class="entrega">%s<span><strong>Llega a su casa %s.</strong> Envío %s%s, a cualquiera de los 15 municipios de La Habana.</span></p>'
                % (m.ic('camion'), m.PLAZO, m.usd0(e['tarifa_usd']), gratis))

    def combos_con(self, p):
        """(cómo se dice, [(combo, su línea)]) de los combos cuya lista trae esto, con sus palabras."""
        for en_nombre, en_lista, como in EN_COMBOS:
            if re.search(en_nombre, p['nombre'], re.I):
                hay = []
                for c in self.combos:
                    lineas = [x for x in partes_descripcion(c)[1] if re.search(en_lista, x, re.I)]
                    if lineas:
                        hay.append((c, lineas[0]))
                return como, hay[:3]
        return '', []

    # --- páginas --------------------------------------------------------------
    def producto(self, p):
        d = self.dirs['productos'][p['sku']]['dir']
        ruta, base = 'comida/' + d, '../../'
        texto, trae = partes_descripcion(p)
        titulo = nombre_corrido(p['nombre'])
        marca = p['marca'] if p.get('marca') and p['marca'].lower() not in p['nombre'].lower() + ' rico y más' else ''
        bajo_el_nombre = ' · '.join(x for x in [detalle(p), marca] if x)
        ficha = base + 'app/tienda/producto.html?sku=' + p['sku']
        if p['disponible']:
            boton = '<a class="btn" rel="nofollow" href="%s&amp;agregar=1">%sAgregar al carrito · %s</a>' % (m.esc(ficha), m.ic('carrito'), m.usd(p['precio_usd']))
        else:
            boton = '<a class="btn sec" href="%s">Avisarme cuando vuelva</a>' % m.esc(ficha)
        filas = [(k, v) for k, v in (p.get('specs') or {}).items() if k != 'Productos' and v]
        if p.get('marca'):
            filas.append(('Marca', p['marca']))
        filas += por_unidad(p) + [('Código', p['sku'])]
        como, en = self.combos_con(p) if p['categoria'] != 'combos' else ('', [])
        cuerpo = ['<div class="c">' + m.migas(base, self.pasos(p['categoria']), p['nombre']) +
                  '<div class="ficha"><div class="foto"><img src="%s" width="640" height="640" alt="%s" fetchpriority="high"/></div><div>'
                  % (m.esc(m.foto_de(p, base)), m.esc(p['nombre'])) +
                  '<h1>%s</h1>' % m.esc(p['nombre']) + ('<p class="detalle">%s</p>' % m.esc(bajo_el_nombre) if bajo_el_nombre else '') +
                  '<p class="valor"><strong>%s</strong>%s</p>' % (m.usd(p['precio_usd']), '<span class="hay">Disponible</span>' if p['disponible']
                                                                 else '<span class="hay no">Agotado</span>') +
                  '<div class="compra">%s</div>' % boton + self.entrega() + ('<p>%s</p>' % m.esc(texto) if texto else '') + '</div></div></div>']
        if trae:
            cuerpo.append('<section><div class="c"><h2>Lo que trae</h2><ul class="trae">%s</ul></div></section>'
                          % ''.join('<li>%s<span>%s</span></li>' % (m.ic('si'), m.esc(x)) for x in trae))
        columnas = ['<div><h2>Datos</h2><table class="datos"><tbody>%s</tbody></table></div>'
                    % ''.join('<tr><th scope="row">%s</th><td>%s</td></tr>' % (m.esc(k), m.esc(v)) for k, v in filas),
                    '<div><h2>Cómo llega</h2><p>Compras desde donde estés, pagas en dólares con tu tarjeta y lo llevamos a la casa de tu familia '
                    '%s, de 8:00 a 20:00. %s.</p><p>%s Municipios: %s.</p><p>Si llega mal, falta algo o no llega, lo reclamas desde tu cuenta: '
                    '<a href="%sapp/ayuda/compra-protegida.html">Compra Protegida</a>.</p></div>'
                    % (m.PLAZO, m.esc(m.texto_envio(self.cat)), m.esc(m.DONDE), m.esc(m.MUNICIPIOS), base)]
        cuerpo.append('<section><div class="c dos">%s</div></section>' % ''.join(columnas))
        if en:
            cuerpo.append('<section><div class="c"><h2>Combos que traen %s</h2><div class="tabla"><table><tbody>%s</tbody></table></div></div></section>' % (
                m.esc(como), ''.join('<tr><td><a href="../%s/">%s</a><br/>Trae %s</td><td class="n">%s</td></tr>'
                                     % (self.dirs['productos'][c['sku']]['dir'], m.esc(c['nombre']), m.esc(linea), m.usd(c['precio_usd'])) for c, linea in en)))
        vecinos = [x for x in self.productos if x['categoria'] == p['categoria'] and x['sku'] != p['sku']]
        vecinos.sort(key=lambda x: (not x['disponible'], x['nombre'].split()[0] != p['nombre'].split()[0], abs(x['precio_usd'] - p['precio_usd']), x['sku']))
        if vecinos:
            c = self.cats.get(p['categoria'])
            cuerpo.append('<section><div class="c"><h2>%s</h2><div class="rejilla">%s</div>%s</div></section>' % (
                'Otros combos' if p['categoria'] == 'combos' else 'Más de ' + m.esc((c or {}).get('nombre', 'la tienda').lower()),
                ''.join(m.tarjeta(x, self.dirs, base, detalle=detalle(x)) for x in vecinos[:4]),
                '<p><a class="btn sec" href="%s%s">Ver todo</a></p>' % (base, self.ruta_cat(p['categoria'])) if c else ''))
        url = self.sitio + '/' + ruta + '/'
        foto = m.foto_de(p, self.sitio + '/')
        ld = {'@type': 'Product', '@id': url + '#producto', 'name': p['nombre'], 'sku': p['sku'], 'image': [foto], 'url': url,
              'description': recorte(texto or p['nombre'], 500),
              'offers': {'@type': 'Offer', 'price': '%.2f' % p['precio_usd'], 'priceCurrency': 'USD', 'url': url,
                         'availability': 'https://schema.org/' + ('InStock' if p['disponible'] else 'OutOfStock'),
                         'itemCondition': 'https://schema.org/NewCondition', 'areaServed': {'@type': 'City', 'name': 'La Habana'},
                         'seller': {'@id': self.sitio + '/#organizacion'}}}
        if p.get('marca'):
            ld['brand'] = {'@type': 'Brand', 'name': p['marca']}
        desc = recorte('%s%s con entrega a domicilio en La Habana %s. %s' % (
            nombre_corrido(p['nombre']), ' por ' + m.usd(p['precio_usd']) if p['disponible'] else ' (agotado ahora)', m.PLAZO, texto), 200)
        completo = '%s a domicilio en La Habana' % titulo
        self.poner(ruta, p['desde'], completo + ' · Rico y Más', desc, '\n'.join(cuerpo),
                   [ld, m.migas_ld(self.sitio, self.pasos(p['categoria']) + [(p['nombre'], '/' + ruta + '/')])],
                   imagen=foto, tipo='product', clase='con-compra', og_titulo='%s · %s' % (p['nombre'], m.usd(p['precio_usd'])))

    def categoria(self, c):
        ruta, base = 'categoria/' + c['id'], '../../'
        ps = sorted(self.de_categoria(c['id']), key=lambda p: (not p['disponible'], p['nombre']))
        hijas = [x for x in self.cat['categorias'] if x['padre'] == c['id'] and self.de_categoria(x['id'])]
        baja, alta = min(p['precio_usd'] for p in ps), max(p['precio_usd'] for p in ps)
        cuantos = '%d producto%s' % (len(ps), '' if len(ps) == 1 else 's')
        intro = ('%s en %s, de %s a %s. Los compras desde fuera, pagas en dólares con tu tarjeta y se lo llevamos a tu familia %s.'
                 % (cuantos, c['nombre'].lower(), m.usd(baja), m.usd(alta), m.PLAZO))
        cuerpo = ['<div class="hero"><div class="c">%s<h1>%s a domicilio en La Habana</h1><p>%s</p><p>%s.</p>%s</div></div>' % (
            m.migas(base, self.pasos(c['id'])[:-1], c['nombre']), m.esc(c['nombre']), m.esc(intro), m.esc(m.texto_envio(self.cat)),
            '<ul class="otras">%s</ul>' % ''.join('<li><a href="../%s/">%s · %d</a></li>' % (x['id'], m.esc(x['nombre']), len(self.de_categoria(x['id']))) for x in hijas)
            if hijas else '')]
        grupos = [(x['nombre'], [p for p in ps if p['categoria'] == x['id']]) for x in hijas] + [('', [p for p in ps if p['categoria'] == c['id']])]
        for nombre, lista in grupos:
            if lista:
                cuerpo.append('<section><div class="c">%s<div class="rejilla">%s</div></div></section>' % (
                    '<h2>%s</h2>' % m.esc(nombre) if nombre else '<h2>Precios de hoy</h2>',
                    ''.join(m.tarjeta(p, self.dirs, base, detalle=detalle(p)) for p in lista)))
        libras = sorted(((por_libra(p), p) for p in ps if por_libra(p) and p['disponible']), key=lambda x: x[0])
        if len(libras) >= 3:
            cuerpo.append('<section><div class="c"><h2>A cómo sale la libra</h2><p>El mismo precio, partido por lo que pesa cada paquete. De menos a más.</p>'
                          '<div class="tabla"><table><thead><tr><th scope="col">Producto</th><th scope="col" class="n">Precio</th><th scope="col" class="n">La libra</th></tr></thead><tbody>%s</tbody></table></div></div></section>'
                          % ''.join('<tr><td><a href="%scomida/%s/">%s</a></td><td class="n">%s</td><td class="n">%s</td></tr>' % (
                              base, self.dirs['productos'][p['sku']]['dir'], m.esc(p['nombre']), m.usd(p['precio_usd']), m.usd(lb)) for lb, p in libras))
        hermanas = [x for x in self.cat['categorias'] if x['id'] != c['id'] and x['padre'] == c['padre'] and (x['id'] == 'combos' or self.de_categoria(x['id']))]
        if c['padre'] in self.cats:
            hermanas.insert(0, self.cats[c['padre']])
        cuerpo.append('<section><div class="c"><h2>Dónde y cuándo llega</h2><p>%s Municipios: %s.</p><p>Llevamos a la casa %s, de 8:00 a 20:00. '
                      'Si algo llega mal o falta, lo reclamas desde tu cuenta: <a href="%sapp/ayuda/compra-protegida.html">Compra Protegida</a>.</p></div></section>'
                      % (m.esc(m.DONDE), m.esc(m.MUNICIPIOS), m.PLAZO, base))
        cuerpo.append('<section><div class="c"><h2>Sigue mirando</h2><ul class="otras">%s</ul></div></section>'
                      % ''.join('<li><a href="%s%s">%s</a></li>' % (base, self.ruta_cat(x['id']), m.esc(x['nombre'])) for x in hermanas))
        url = self.sitio + '/' + ruta + '/'
        grafo = [{'@type': 'CollectionPage', '@id': url, 'url': url, 'name': c['nombre'] + ' a domicilio en La Habana', 'inLanguage': 'es',
                  'isPartOf': {'@id': self.sitio + '/#sitio'},
                  'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(ps), 'itemListElement': [
                      {'@type': 'ListItem', 'position': i + 1, 'name': p['nombre'],
                       'url': '%s/comida/%s/' % (self.sitio, self.dirs['productos'][p['sku']]['dir'])} for i, p in enumerate(ps)]}},
                 m.migas_ld(self.sitio, self.pasos(c['id']))]
        desc = recorte('%s a domicilio en La Habana: %s de %s a %s. Paga en dólares con tarjeta y llega %s a la casa de tu familia.'
                       % (c['nombre'], cuantos, m.usd(baja), m.usd(alta), m.PLAZO), 200)
        self.poner(ruta, max(p['desde'] for p in ps), c['nombre'] + ' a domicilio en La Habana · Rico y Más', desc, '\n'.join(cuerpo), grafo)

    def poner(self, ruta, desde, titulo, desc, cuerpo, grafo, **mas):
        self.salida[ruta + '/index.html'] = m.pagina(self.csp, self.sitio, ruta, titulo, desc, cuerpo, grafo, **mas)
        self.urls.append((self.sitio + '/' + ruta + '/', desde))

    def mandar(self, ruta, destino, titulo):
        self.salida[ruta + '/index.html'] = m.redireccion(self.csp, self.sitio, ruta, destino, titulo)
        self.manda['/' + ruta + '/'] = '/' + destino

    def generar(self):
        a_la_venta = {p['sku'] for p in self.productos}
        for p in self.productos:
            self.producto(p)
        for sku, d in sorted(self.dirs['productos'].items()):
            if sku not in a_la_venta:
                self.mandar('comida/' + d['dir'], self.ruta_cat(d['categoria']), 'Esto ya no se vende: mira lo que hay ahora')
        for cid in self.dirs['categorias']:
            if cid != 'combos' and self.de_categoria(cid):
                self.categoria(self.cats[cid])
            else:
                self.mandar('categoria/' + cid, self.ruta_cat(cid), 'Combos familiares' if cid == 'combos' else 'Todo el catálogo')
        self.mandar('comida', TODO, 'Todo el catálogo')
        self.mandar('categoria', TODO, 'Todo el catálogo')
        return self.salida, self.urls, self.manda


MODULO = """/* Rico y Más — la dirección de cada comida para buscadores y para compartir.
   Lo genera tools/paginas_comida.py con tools/direcciones-comida.json: no se
   edita a mano. La ficha (?sku=…) la usa de canónica y para «Compartir por
   WhatsApp», que así lleva la foto del producto. */
RYM.comida = %s;
"""


def modulo(cat, dirs):
    return MODULO % json.dumps({p['sku']: dirs['productos'][p['sku']]['dir'] for p in cat['productos']}, separators=(',', ':'), sort_keys=True)


def generar(sitio, meta_politica, cat=None, dirs=None):
    cat, dirs = cat or m.catalogo(), dirs or m.direcciones()
    return Sitio(cat, dirs, sitio, meta_politica()).generar()


if __name__ == '__main__':
    def op(n):
        return sys.argv[sys.argv.index(n) + 1]
    paginas, urls, manda = generar('https://ricoymass.com', lambda: '', m.catalogo(op('--catalogo')), m.direcciones(op('--direcciones')))
    for r, h in paginas.items():
        destino = os.path.join(op('--salida'), r)
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        with open(destino, 'w', encoding='utf-8') as f:
            f.write(h)
    print('%d páginas, %d en el mapa, %d que mandan a otra' % (len(paginas), len(urls), len(manda)))
