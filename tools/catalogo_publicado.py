#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""El catálogo que está a la venta hoy, tal como lo ve quien entra sin cuenta.

Lee la base por las mismas funciones públicas que usa la tienda (rym_cargar y
rym_cobertura_municipio, con la clave publicable de assets/js/rym-config.js) y
lo guarda en tools/catalogo-publicado.json. De ahí salen los precios de las
páginas para buscadores (tools/paginas_comida.py y tools/aterrizajes.py): ni
uno escrito a mano. Solo lee; no escribe nada en la base.

    python3 tools/catalogo_publicado.py               # baja y guarda
    python3 tools/catalogo_publicado.py --comprobar   # sale con 1 si lo guardado no cuadra con la base
    python3 tools/catalogo_publicado.py --desde x.json   # lo mismo con respuestas guardadas (pruebas)

Lo corre cada día .github/workflows/catalogo-diario.yml. Si la base responde
con un catálogo vacío, con precios que no son precios o con menos de la mitad
de los productos de ayer, no guarda nada y sale con error: mejor los precios
de ayer que páginas vacías.

De las existencias solo se guarda si hay o no hay (las unidades cambian con
cada venta y no hacen falta fuera de la tienda).

tools/direcciones-comida.json guarda la dirección (/comida/<nombre>/) de cada
producto. Se pone una vez y no cambia aunque el producto cambie de nombre, y
no se borra aunque se retire: su página manda entonces a la categoría.
"""
import json
import os
import re
import sys
import unicodedata
import urllib.request
from datetime import datetime, timedelta, timezone

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARCHIVO = os.path.join(RAIZ, 'tools', 'catalogo-publicado.json')
DIRECCIONES = os.path.join(RAIZ, 'tools', 'direcciones-comida.json')
MUNICIPIO = 'HAB-plaza-de-la-revolucion'   # toda La Habana tiene la misma tarifa y el mismo plazo
CAMPOS = ('sku', 'nombre', 'marca', 'img', 'categoria', 'descripcion', 'specs', 'contenido_neto', 'contenido_unidad')
SKU = re.compile(r'^[A-Z0-9][A-Z0-9-]{2,39}$')


def falla(texto):
    sys.exit('catalogo_publicado: ' + texto)


def llamar(funcion, params):
    with open(os.path.join(RAIZ, 'assets', 'js', 'rym-config.js'), encoding='utf-8') as f:
        conf = f.read()
    url = re.search(r"supabaseUrl:\s*'(https://[^']+)'", conf)
    clave = re.search(r"supabaseKey:\s*'([^']+)'", conf)
    if not url or not clave:
        falla('assets/js/rym-config.js no tiene la conexión del sitio')
    pet = urllib.request.Request(url.group(1).rstrip('/') + '/rest/v1/rpc/' + funcion,
                                 data=json.dumps(params).encode('utf-8'),
                                 headers={'apikey': clave.group(1), 'content-type': 'application/json'})
    with urllib.request.urlopen(pet, timeout=60) as r:
        return json.loads(r.read().decode('utf-8'))


def hoy_habana():
    try:
        from zoneinfo import ZoneInfo
        ahora = datetime.now(ZoneInfo('America/Havana'))
    except Exception:   # sin la base de zonas horarias: UTC-5
        ahora = datetime.now(timezone.utc) - timedelta(hours=5)
    return ahora.strftime('%Y-%m-%d')


def slug(nombre):
    t = unicodedata.normalize('NFD', nombre.lower())
    t = ''.join(c for c in t if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')[:70].strip('-')


def limpio(cargar, cobertura):
    """De las respuestas de la base a lo que se guarda, comprobado."""
    ps = [p for p in cargar.get('productos') or [] if p.get('estado') == 'publicado']
    if not ps:
        falla('la base no trajo ningún producto a la venta: no se guarda nada')
    salida = []
    for p in ps:
        sku, precio = str(p.get('sku') or ''), p.get('precio_usd')
        if not SKU.match(sku) or not str(p.get('nombre') or '').strip():
            falla('un producto vino sin código o sin nombre: %r' % sku)
        if isinstance(precio, bool) or not isinstance(precio, (int, float)) or not 0 < precio < 5000:
            falla('%s vino con un precio que no es un precio: %r' % (sku, precio))
        x = {k: p.get(k) for k in CAMPOS}
        x['precio_usd'] = round(precio, 2)
        x['disponible'] = (p.get('stock_fis') or 0) - (p.get('stock_res') or 0) > 0
        if p.get('combo_contenido'):
            x['combo_contenido'] = [{'sku': c.get('sku'), 'nombre': c.get('nombre'), 'cant': c.get('cant')} for c in p['combo_contenido']]
        fotos = [i.get('url') for i in p.get('imagenes') or [] if isinstance(i, dict) and i.get('url')]
        if fotos:
            x['foto'] = fotos[0]
        salida.append(x)
    salida.sort(key=lambda p: p['sku'])
    zona = ((cobertura or {}).get('zonas') or {}).get('regular') or {}
    if not zona.get('tarifa_usd') and zona.get('tarifa_usd') != 0:
        falla('la base no dijo cuánto cuesta el envío en La Habana')
    # las de arriba dicen si se ven; el árbol entero (con las de dentro) viene en catalogo.categorias
    a_la_vista = {c['id'] for c in cargar.get('categorias') or [] if c.get('visible')}
    cats = [{k: c.get(k) for k in ('id', 'nombre', 'padre', 'orden')} for c in (cargar.get('catalogo') or {}).get('categorias') or []
            if (c.get('padre') or c['id']) in a_la_vista]
    cats.sort(key=lambda c: (c['orden'] or 0, c['id']))
    return {'envio': {'tarifa_usd': zona['tarifa_usd'], 'gratis_desde_usd': zona.get('gratis_desde_usd')},
            'categorias': cats, 'productos': salida}


def leer(ruta, vacio):
    if not os.path.exists(ruta):
        return vacio
    with open(ruta, encoding='utf-8') as f:
        return json.load(f)


def escribir(ruta, dato):
    with open(ruta, 'w', encoding='utf-8') as f:
        f.write(json.dumps(dato, ensure_ascii=False, indent=1, sort_keys=True) + '\n')


def con_fechas(nuevo, viejo, dia):
    """La fecha en que cambió cada producto por última vez (lastmod del mapa) y la del catálogo entero."""
    antes = {p['sku']: p for p in viejo.get('productos', [])}
    for p in nuevo['productos']:
        a = dict(antes.get(p['sku']) or {})
        fecha = a.pop('desde', None)
        p['desde'] = fecha if fecha and a == p else dia
    iguales = {k: v for k, v in viejo.items() if k != 'actualizado'} == nuevo
    return dict(nuevo, actualizado=viejo.get('actualizado') if iguales else dia)


def direcciones(cat, viejas):
    """Una dirección por producto, para siempre; las de lo retirado se conservan."""
    d = {'productos': dict(viejas.get('productos') or {}), 'categorias': sorted(set(viejas.get('categorias') or []))}
    usadas = {v['dir'] for v in d['productos'].values()}
    for p in cat['productos']:
        suya = d['productos'].get(p['sku'])
        if not suya:
            base = slug(p['nombre']) or slug(p['sku'])
            s, n = base, 2
            while s in usadas:
                s, n = '%s-%d' % (base, n), n + 1
            usadas.add(s)
            suya = {'dir': s}
        d['productos'][p['sku']] = {'dir': suya['dir'], 'categoria': p['categoria']}
    con_algo = {p['categoria'] for p in cat['productos']}
    con_algo |= {c['padre'] for c in cat['categorias'] if c['padre'] and c['id'] in con_algo}
    d['categorias'] = sorted(set(d['categorias']) | {c['id'] for c in cat['categorias'] if c['id'] in con_algo})
    return d


def principal(args):
    def opcion(n, por_omision):
        return args[args.index(n) + 1] if n in args else por_omision
    archivo, dirs = opcion('--catalogo', ARCHIVO), opcion('--direcciones', DIRECCIONES)
    if '--desde' in args:
        r = leer(opcion('--desde', ''), None) or falla('no encuentro las respuestas guardadas')
        cargar, cobertura = r['cargar'], r['cobertura']
    else:
        cargar = llamar('rym_cargar', {'p_sesion': None})
        cobertura = llamar('rym_cobertura_municipio', {'p_municipio': MUNICIPIO})
    viejo = leer(archivo, {})
    nuevo = con_fechas(limpio(cargar, cobertura), viejo, hoy_habana())
    antes, ahora = len(viejo.get('productos', [])), len(nuevo['productos'])
    if '--comprobar' in args:
        guardado = {p['sku']: p for p in viejo.get('productos', [])}
        real = {p['sku']: p for p in nuevo['productos']}
        mal = ['%s: aquí %s, en la base %s' % (s, (guardado.get(s) or {}).get('precio_usd', 'no está'), (real.get(s) or {}).get('precio_usd', 'no está'))
               for s in sorted(set(guardado) | set(real)) if guardado.get(s) != real.get(s)]
        if mal or viejo.get('envio') != nuevo['envio']:
            falla('lo guardado no cuadra con la base (corre python3 tools/catalogo_publicado.py): ' + '; '.join(mal[:8]))
        print('Catálogo publicado: los %d productos, sus precios y el envío cuadran con la base.' % ahora)
        return
    if antes and ahora * 2 < antes and '--forzar' not in args:
        falla('la base trajo %d productos y ayer había %d: no se guarda (si es verdad, --forzar)' % (ahora, antes))
    escribir(archivo, nuevo)
    escribir(dirs, direcciones(nuevo, leer(dirs, {})))
    print('Catálogo publicado: %d productos, %d agotados, al %s.'
          % (ahora, sum(1 for p in nuevo['productos'] if not p['disponible']), nuevo['actualizado']))


if __name__ == '__main__':
    principal(sys.argv[1:])
