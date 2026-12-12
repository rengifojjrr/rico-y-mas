#!/usr/bin/env python3
"""Provincias y municipios de Cuba para Rico y Más.

Lee referencias/municipios-cuba.json (15 provincias + Isla de la Juventud,
168 municipios) y escribe:

  · assets/js/rym-cuba.js: los datos del selector de ubicación y de las
    direcciones (la tienda y los paneles, con y sin backend);
  · el bloque «geo» de la migración de Cuba (rym.provincias, rym.municipios y
    rym.envio_estados), entre las marcas `-- geo:inicio` y `-- geo:fin`.

Uso:
  python3 tools/generar_cuba.py              # escribe los dos
  python3 tools/generar_cuba.py --comprobar  # falla si algo no está al día (CI)
"""
import json
import os
import re
import sys
import unicodedata

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUENTE = os.path.join(RAIZ, 'referencias', 'municipios-cuba.json')
JS = os.path.join(RAIZ, 'assets', 'js', 'rym-cuba.js')
MIGRACION = os.path.join(RAIZ, 'supabase', 'migrations', '20261025100000_rym_cuba.sql')

# código, nombre en la fuente, región de envío y municipio cabecera
PROVINCIAS = [
    ('PRI', 'Pinar del Río', 'occidente', 'Pinar del Río'),
    ('ART', 'Artemisa', 'occidente', 'Artemisa'),
    ('HAB', 'La Habana', 'habana', None),           # todos sus municipios son urbanos
    ('MAY', 'Mayabeque', 'occidente', 'San José de las Lajas'),
    ('MTZ', 'Matanzas', 'occidente', 'Matanzas'),
    ('CFG', 'Cienfuegos', 'centro', 'Cienfuegos'),
    ('VCL', 'Villa Clara', 'centro', 'Santa Clara'),
    ('SSP', 'Sancti Spíritus', 'centro', 'Sancti Spíritus'),
    ('CAV', 'Ciego de Ávila', 'centro', 'Ciego de Ávila'),
    ('CMG', 'Camagüey', 'centro', 'Camagüey'),
    ('LTU', 'Las Tunas', 'oriente', 'Las Tunas'),
    ('HOL', 'Holguín', 'oriente', 'Holguín'),
    ('GRA', 'Granma', 'oriente', 'Bayamo'),
    ('SCU', 'Santiago de Cuba', 'oriente', 'Santiago de Cuba'),
    ('GTM', 'Guantánamo', 'oriente', 'Guantánamo'),
    ('IJV', 'Isla de la Juventud', 'isla', None),    # un solo municipio
]


def slug(texto):
    t = unicodedata.normalize('NFD', texto)
    t = ''.join(c for c in t if unicodedata.category(c) != 'Mn').lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def sql_texto(t):
    return "'" + t.replace("'", "''") + "'"


def cargar():
    datos = json.load(open(FUENTE, encoding='utf-8'))
    por_nombre = {p['provincia']: p for p in datos['provincias']}
    if len(por_nombre) != len(PROVINCIAS):
        sys.exit('La fuente no trae 16 provincias.')
    salida = []
    for orden, (cod, nombre, region, cabecera) in enumerate(PROVINCIAS, 1):
        p = por_nombre[nombre]
        munis = []
        for m in sorted(p['municipios'], key=lambda x: slug(x['municipio'])):
            es_cab = cabecera is None or m['municipio'] == cabecera
            munis.append({
                'id': cod + '-' + slug(m['municipio']),
                'nombre': m['municipio'],
                'cabecera': es_cab,
                'lat': round(m['lat'], 4) if m.get('lat') is not None else None,
                'lng': round(m['lng'], 4) if m.get('lng') is not None else None,
            })
        if cabecera and not any(m['cabecera'] for m in munis):
            sys.exit('No encuentro la cabecera ' + cabecera + ' en ' + nombre)
        salida.append({'id': cod, 'nombre': nombre, 'region': region, 'orden': orden, 'municipios': munis})
    ids = [m['id'] for p in salida for m in p['municipios']]
    if len(ids) != len(set(ids)) or len(ids) != 168:
        sys.exit('Los municipios no son 168 o se repite algún identificador.')
    return salida


def js(provincias):
    filas = []
    for p in provincias:
        munis = ',\n'.join(
            '      [' + json.dumps(m['id']) + ', ' + json.dumps(m['nombre'], ensure_ascii=False) + ', ' +
            ('1' if m['cabecera'] else '0') + ', ' + json.dumps(m['lat']) + ', ' + json.dumps(m['lng']) + ']'
            for m in p['municipios'])
        filas.append('    { id: ' + json.dumps(p['id']) + ', nombre: ' + json.dumps(p['nombre'], ensure_ascii=False) +
                     ', region: ' + json.dumps(p['region']) + ', municipios: [\n' + munis + '\n    ] }')
    return """/* Generado por tools/generar_cuba.py desde referencias/municipios-cuba.json: no lo edites a mano.
 * Provincias y municipios de Cuba (15 provincias + Isla de la Juventud, 168 municipios).
 * Cada municipio: [id, nombre, cabecera (1/0), lat, lng]. lat/lng es un punto aproximado para centrar un mapa. */
(function (RYM) {
  'use strict';
  var PROVINCIAS = [
""" + ',\n'.join(filas) + """
  ];
  var MUNI = {};
  var PROV = {};
  PROVINCIAS.forEach(function (p) {
    PROV[p.id] = p;
    p.municipios = p.municipios.map(function (m) {
      var x = { id: m[0], nombre: m[1], cabecera: !!m[2], lat: m[3], lng: m[4], provincia_id: p.id, provincia: p.nombre };
      MUNI[x.id] = x;
      return x;
    });
  });
  function clave(t) {
    return String(t || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  // Tramo de la tarifa plana: La Habana, Artemisa y Mayabeque, resto de cabeceras, resto de municipios.
  function tramo(m) {
    if (!m) return null;
    if (m.provincia_id === 'HAB') return 'habana';
    if (m.provincia_id === 'ART' || m.provincia_id === 'MAY') return 'artemisa_mayabeque';
    return m.cabecera ? 'cabeceras' : 'resto';
  }
  /* Dónde entregamos hoy: Ajustes › Entrega en Cuba › «provincias» (el
     servidor lo hace cumplir en rym_privado.cubre); mientras ese ajuste no
     llega, RYM_CONFIG.provincias. Vacío o sin ninguno: toda Cuba. Rico y Más
     empezó solo en La Habana (Juan, 11/12/2026). */
  function servicio() {
    var a = RYM.crec && RYM.crec.ajustesPublicos ? RYM.crec.ajustesPublicos() : null;
    var l = a && a.entregas_cuba && Array.isArray(a.entregas_cuba.provincias) ? a.entregas_cuba.provincias : null;
    var cfg = window.RYM_CONFIG && Array.isArray(window.RYM_CONFIG.provincias) ? window.RYM_CONFIG.provincias : null;
    if (!l || !l.length) l = cfg;
    l = (l || []).filter(function (id) { return !!PROV[id]; });
    return l.length ? l : null;
  }
  function activas() {
    var s = servicio();
    return s ? PROVINCIAS.filter(function (p) { return s.indexOf(p.id) >= 0; }) : PROVINCIAS;
  }
  /* ¿Entregamos en ese municipio (o provincia)? */
  function atiende(id) {
    var s = servicio();
    if (!s) return !!(MUNI[id] || PROV[id]);
    var m = MUNI[id];
    return s.indexOf(m ? m.provincia_id : id) >= 0;
  }
  /* «La Habana», «La Habana y Artemisa»… o null si es toda Cuba. */
  function soloEn() {
    var s = servicio();
    if (!s) return null;
    var n = s.map(function (id) { return PROV[id].nombre; });
    return n.length === 1 ? n[0] : n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1];
  }
  RYM.cuba = {
    provincias: PROVINCIAS,
    activas: activas,
    atiende: atiende,
    soloEn: soloEn,
    provincia: function (id) { return PROV[id] || null; },
    municipio: function (id) { return MUNI[id] || null; },
    // por nombre (sin tildes); con la provincia si el nombre se repite
    buscarMunicipio: function (nombre, provincia) {
      var c = clave(nombre);
      var pc = clave(provincia);
      var hallado = null;
      Object.keys(MUNI).some(function (k) {
        var m = MUNI[k];
        if (clave(m.nombre) === c && (!pc || clave(m.provincia) === pc || m.provincia_id === provincia)) {
          hallado = m;
          return true;
        }
        return false;
      });
      return hallado;
    },
    tramo: tramo,
    clave: clave,
    // la primera visita propone La Habana › Plaza de la Revolución
    porOmision: 'HAB-plaza-de-la-revolucion'
  };
})(window.RYM = window.RYM || {});
"""


def sql(provincias):
    pv = ',\n'.join('  (' + sql_texto(p['id']) + ', ' + sql_texto(p['nombre']) + ', ' + sql_texto(p['region']) + ', ' +
                    str(p['orden']) + ')' for p in provincias)
    mu = ',\n'.join('  (' + sql_texto(m['id']) + ', ' + sql_texto(p['id']) + ', ' + sql_texto(m['nombre']) + ', ' +
                    ('true' if m['cabecera'] else 'false') + ', ' +
                    ('null' if m['lat'] is None else str(m['lat'])) + ', ' +
                    ('null' if m['lng'] is None else str(m['lng'])) + ')'
                    for p in provincias for m in p['municipios'])
    return ('-- geo:inicio (generado por tools/generar_cuba.py: no lo edites a mano)\n'
            'insert into rym.provincias (id, nombre, region, orden) values\n' + pv + '\non conflict (id) do nothing;\n\n'
            'insert into rym.municipios (id, provincia_id, nombre, cabecera, lat, lng) values\n' + mu +
            '\non conflict (id) do nothing;\n-- geo:fin')


def main():
    comprobar = '--comprobar' in sys.argv
    provincias = cargar()
    nuevo_js = js(provincias)
    bloque = sql(provincias)
    mig = open(MIGRACION, encoding='utf-8').read()
    if '-- geo:inicio' not in mig or '-- geo:fin' not in mig:
        sys.exit('La migración de Cuba no tiene las marcas -- geo:inicio / -- geo:fin.')
    nueva_mig = re.sub(r'-- geo:inicio.*?-- geo:fin', lambda _: bloque, mig, flags=re.S)
    actual_js = open(JS, encoding='utf-8').read() if os.path.exists(JS) else ''
    if comprobar:
        malos = [n for n, a, b in ((JS, actual_js, nuevo_js), (MIGRACION, mig, nueva_mig)) if a != b]
        if malos:
            sys.exit('Sin generar: ' + ', '.join(os.path.relpath(m, RAIZ) for m in malos) +
                     '. Corre python3 tools/generar_cuba.py')
        print('✓ Cuba: 16 provincias y 168 municipios al día')
        return
    open(JS, 'w', encoding='utf-8').write(nuevo_js)
    open(MIGRACION, 'w', encoding='utf-8').write(nueva_mig)
    print('✓ Cuba: escritos', os.path.relpath(JS, RAIZ), 'y el bloque geo de', os.path.relpath(MIGRACION, RAIZ))


if __name__ == '__main__':
    main()
