# -*- coding: utf-8 -*-
"""Escribe tools/catalogo-real.sql desde tools/catalogo-inicial.json.

    python3 tools/catalogo_real.py             # escribe el SQL
    python3 tools/catalogo_real.py --comprobar # sale con 1 si no está al día

El SQL NO es una migración: solo se corre en producción (la CI y la pila local
usan la semilla de la demo). Se aplica con apply_migration y todo va en una sola
transacción: si una de las comprobaciones del final falla, no cambia nada.
"""
import json
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUENTE = os.path.join(RAIZ, 'tools', 'catalogo-inicial.json')
DESTINO = os.path.join(RAIZ, 'tools', 'catalogo-real.sql')

# Lo que se guarda en el respaldo antes de tocar nada (todo lo que cambia).
RESPALDO = ['usuarios', 'sellers', 'sellers_kyc', 'seller_documentos', 'cuentas_liquidacion', 'envio_config', 'coberturas',
            'productos', 'combos', 'combo_items', 'movimientos_stock', 'precio_referencia', 'pedidos', 'pedido_items',
            'pedido_eventos', 'pagos', 'pago_eventos', 'square_cobros', 'riesgo_pagos', 'asientos', 'asiento_lineas',
            'disputas', 'disputa_casos', 'disputa_mensajes', 'reembolsos', 'liquidaciones', 'liquidacion_eventos',
            'ajustes_seller', 'niveles_seller', 'envios', 'notificaciones', 'salida', 'archivos', 'direcciones',
            'aceptaciones_legales', 'carrito_items', 'preferencias_aviso', 'eventos_analitica', 'banners', 'campanas',
            'cupones', 'colecciones', 'ofertas', 'listas_negras', 'categorias', 'zonas_entrega', 'ajustes']

CABECERA = """-- =========================================================================
-- Rico y Más — catálogo real, solo La Habana y sin datos de prueba (12/12/2026)
-- -------------------------------------------------------------------------
-- Lo escribe tools/catalogo_real.py desde tools/catalogo-inicial.json: no
-- editar a mano. NO es una migración: solo se corre en producción (la CI y
-- la pila local usan la semilla de la demo). Va entero en una transacción y
-- termina con sus comprobaciones: si una falla, no cambia nada.
-- Pedido de Juan (11/12/2026):
--   1. Respaldo de todo lo que se toca en el esquema rym_respaldo_20261212
--      (sin acceso desde la API).
--   2. Fuera todo lo de prueba: las 9 cuentas demo y lo suyo (21 pedidos,
--      21 pagos, la disputa DSP-0098, el reembolso R-1, sus asientos), los
--      comercios SEL-009, SEL-017, SEL-021 y SEL-022, las 4 liquidaciones,
--      los productos de la semilla, banners, colecciones, campañas, cupones,
--      ofertas y listas negras de la demo. Se queda lo real: las cuentas de
--      Juan, el pedido RM-2026-00436 con su pago PAG-2026-00008 (Square,
--      $12,20), sus asientos 616 y 617 y la auditoría (intacta).
--   3. SEL-014 pasa a ser la tienda «Rico y Más» con el catálogo de Jesús
--      (precio de venta = lista + 10 %) y los 4 combos familiares.
--   4. Solo La Habana: Ajustes › Entrega en Cuba › provincias = ["HAB"]
--      (la migración 20261212100000 hace que el servidor lo cumpla), la
--      cobertura del comercio y las zonas de entrega.
-- =========================================================================
"""


def lit(v):
    if v is None:
        return 'null'
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return repr(v)
    return "'" + str(v).replace("'", "''") + "'"


def jlit(v):
    return lit(json.dumps(v, ensure_ascii=False)) + '::jsonb'


def sql(productos):
    filas = []
    for p in productos:
        filas.append('  (%s)' % ', '.join([
            lit(p['sku']), lit(p['nombre']), lit(p['marca']), lit(p['categoria']), lit(p['precio_usd']), lit(p['img']),
            lit(p['descripcion']), jlit(p['specs']), lit(p['contenido_neto']), lit(p['contenido_unidad']), lit(p['stock'])]))
    n = len(productos)
    skus = ', '.join(lit(p['sku']) for p in productos)
    partes = [CABECERA, """
-- 1. Respaldo ---------------------------------------------------------------
create schema rym_respaldo_20261212;
revoke all on schema rym_respaldo_20261212 from public, anon, authenticated;
""", ''.join('create table rym_respaldo_20261212.%s as table rym.%s;\n' % (t, t) for t in RESPALDO), """revoke all on all tables in schema rym_respaldo_20261212 from public, anon, authenticated;

-- 2. Fuera lo de prueba -------------------------------------------------------
do $$
declare
  v_aud bigint := (select count(*) from rym.auditoria);
begin
  perform set_config('rym.reinicio_libro', 'si', true);   -- el libro mayor deja borrar solo dentro de esta transacción
  perform set_config('rym.stock_tipo', 'entrada', true);
  perform set_config('rym.stock_motivo', 'Catálogo real (lista de Jesús, 12/12/2026)', true);

  create temporary table _u on commit drop as select id from rym.usuarios where rym_privado.cuenta_demo(email);
  create temporary table _s on commit drop as select unnest(array['SEL-009', 'SEL-017', 'SEL-021', 'SEL-022']) id;
  create temporary table _ped on commit drop as select id, liquidacion_id from rym.pedidos where comprador_id in (select id from _u);
  create temporary table _pag on commit drop as select id from rym.pagos where comprador_id in (select id from _u);
  create temporary table _liq on commit drop as
    select liquidacion_id id from _ped where liquidacion_id is not null
    union select id from rym.liquidaciones where seller_id in (select id from _s) or seller_id = 'SEL-014';
  create temporary table _ree on commit drop as select id from rym.reembolsos where pedido_id in (select id from _ped);

  if (select count(*) from _u) <> 9 then raise exception 'FALLA: esperaba 9 cuentas demo y hay %', (select count(*) from _u); end if;
  if exists (select 1 from _ped where id = 'RM-2026-00436') or exists (select 1 from _pag where id = 'PAG-2026-00008') then
    raise exception 'FALLA: el pedido o el pago real quedó entre lo de prueba';
  end if;
  -- lo que no es de una cuenta demo no se borra: un pedido real de un comercio de prueba detiene todo
  if exists (select 1 from rym.pedidos where (seller_id in (select id from _s)) and id not in (select id from _ped)) then
    raise exception 'FALLA: hay un pedido de una cuenta real en un comercio de prueba';
  end if;
  if exists (select 1 from rym.liquidaciones l join rym.pedidos p on p.liquidacion_id = l.id
             where l.id in (select id from _liq) and p.id not in (select id from _ped)) then
    raise exception 'FALLA: una liquidación de prueba tiene pedidos reales';
  end if;

  -- reclamos, reembolsos y envíos de los pedidos de prueba
  delete from rym.disputa_mensajes where disputa_id in (select id from rym.disputas where pedido_id in (select id from _ped) or comprador_id in (select id from _u));
  delete from rym.disputa_casos where disputa_id in (select id from rym.disputas where pedido_id in (select id from _ped) or comprador_id in (select id from _u));
  delete from rym.reembolsos where id in (select id from _ree);
  delete from rym.disputas where pedido_id in (select id from _ped) or comprador_id in (select id from _u);
  delete from rym.envios where pedido_id in (select id from _ped);
  -- el libro: los asientos de los pagos, liquidaciones y reembolsos de prueba
  delete from rym.asiento_lineas where asiento_id in (select id from rym.asientos
    where referencia in (select id from _pag) or referencia in (select id from _liq) or referencia in (select 'R-' || id from _ree));
  delete from rym.asientos where referencia in (select id from _pag) or referencia in (select id from _liq)
                              or referencia in (select 'R-' || id from _ree);
  -- pedidos (con sus líneas y eventos) y pagos
  delete from rym.pedidos where id in (select id from _ped);
  delete from rym.riesgo_pagos where pago_id in (select id from _pag);
  delete from rym.pago_eventos where pago_id in (select id from _pag);
  delete from rym.square_cobros where pago_id in (select id from _pag);
  delete from rym.pagos where id in (select id from _pag);
  -- liquidaciones y lo del comercio
  delete from rym.liquidacion_eventos where liquidacion_id in (select id from _liq);
  delete from rym.ajustes_seller where seller_id in (select id from _s) or liquidacion_id in (select id from _liq);
  delete from rym.liquidaciones where id in (select id from _liq);
  delete from rym.cuentas_liquidacion where seller_id in (select id from _s) or seller_id = 'SEL-014';
  delete from rym.niveles_seller where seller_id in (select id from _s) or seller_id = 'SEL-014';
  -- avisos de lo de prueba (los reales —RM-2026-00436, seguridad, acceso— se quedan)
  delete from rym.notificaciones where para in (select 'usr:' || id from _u)
    or para in (select 'seller:' || id from _s)
    or texto ~ '(RM-2026-00(3[0-9][0-9]|4[0-2][0-9]|43[0-5])|PAG-2026-0000[1-7]|PAG-2026-9|DSP-|TRF-|SEL-0(09|17|21|22))';
  -- marketing de la demo
  delete from rym.ofertas where demo or seller_id in (select id from _s) or seller_id = 'SEL-014';
  delete from rym.cupones where demo or seller_id in (select id from _s);
  delete from rym.banners where demo;
  delete from rym.colecciones where demo;
  delete from rym.campanas where demo;
  delete from rym.listas_negras where demo;
  -- productos de la semilla (el arroz RYM-DES-0001 se queda: lo lleva el pedido real; abajo pasa a ser el de Jesús)
  delete from rym.productos where seller_id in (select id from _s) or (seller_id = 'SEL-014' and sku <> 'RYM-DES-0001');
  delete from rym.precio_referencia where sku is not null and sku not in (select sku from rym.productos);
  delete from rym.eventos_analitica where (sku is not null and sku not in (select sku from rym.productos))
                                       or seller_id in (select id from _s);
  -- archivos de la demo (los objetos quedan en el bucket privado, sin fila que los muestre)
  delete from rym.archivos where propietario in (select id from _u) or seller_id in (select id from _s);
  -- cuentas y comercios de prueba (lo demás de cada uno se va en cascada)
  delete from rym.usuarios where id in (select id from _u);
  delete from rym.sellers where id in (select id from _s);

  if (select count(*) from rym.auditoria) < v_aud then raise exception 'FALLA: la auditoría perdió filas'; end if;
end $$;

-- 3. La tienda de la casa: «Rico y Más» (SEL-014) ----------------------------
update rym.sellers set nombre = 'Rico y Más', ciudad = 'La Habana',
  descripcion = 'La tienda de Rico y Más: comida, bebidas y combos familiares para tu familia en Cuba, con entrega a domicilio en La Habana en 24 a 48 horas.'
where id = 'SEL-014';
delete from rym.coberturas where seller_id = 'SEL-014' and provincia_id <> 'HAB';
update rym.envio_config set dias_preparacion = 1, gratis_desde_usd = null, vacaciones = false, actualizado = now(),
  por = 'Catálogo real', origen_ciudad = 'La Habana', origen_estado = 'La Habana'
where seller_id = 'SEL-014';

insert into rym.categorias (id, nombre, icono, orden, padre, visible)
values ('congelados', 'Congelados', 'ac_unit', 3, null, true)
on conflict (id) do update set nombre = excluded.nombre, icono = excluded.icono, visible = true;

-- 4. El catálogo de Jesús (precio de venta en USD) ----------------------------
do $$
begin
  perform set_config('rym.stock_tipo', 'entrada', true);
  perform set_config('rym.stock_motivo', 'Catálogo real (lista de Jesús, 12/12/2026)', true);
  insert into rym.productos as p (sku, seller_id, nombre, marca, categoria, precio_usd, img, descripcion, specs,
                                  contenido_neto, contenido_unidad, stock_fis, estado, iva, tipo_envio, tope_pedido,
                                  marca_propia, condicion, imagenes, precio_anterior_usd, oferta_hasta, es_combo)
  select v.sku, 'SEL-014', v.nombre, v.marca, v.categoria, v.precio, v.img, v.descripcion, v.specs, v.cn, v.cu, v.stock,
         'publicado', 'exento', 'regular', 10, false, 'nuevo', '[]'::jsonb, null, null, false
  from (values
""", ',\n'.join(filas), """
  ) v (sku, nombre, marca, categoria, precio, img, descripcion, specs, cn, cu, stock)
  on conflict (sku) do update set
    nombre = excluded.nombre, marca = excluded.marca, categoria = excluded.categoria, precio_usd = excluded.precio_usd,
    img = excluded.img, descripcion = excluded.descripcion, specs = excluded.specs, contenido_neto = excluded.contenido_neto,
    contenido_unidad = excluded.contenido_unidad, stock_fis = excluded.stock_fis + p.stock_res, estado = 'publicado',
    iva = 'exento', tipo_envio = 'regular', tope_pedido = 10, marca_propia = false, imagenes = '[]'::jsonb,
    precio_anterior_usd = null, oferta_hasta = null, actualizado = now();
end $$;

-- 5. Solo La Habana ------------------------------------------------------------
update rym.ajustes set valor = jsonb_set(valor, '{provincias}', '["HAB"]'::jsonb), actualizado = now(), por = 'Catálogo real'
where clave = 'entregas_cuba';
-- todo sale en un solo envío regular: 24 a 48 horas (1 día de preparación + 0 a 1 de reparto), $6, gratis desde $100
update rym.zonas_entrega set tarifa_usd = 6, dias_min = 0, dias_max = 1, gratis_desde_usd = 100, ejemplo = false,
  activa = true, actualizado = now(), por = 'Catálogo real'
where tramo = 'habana' and tipo in ('regular', 'pesado', 'refrigerado');
update rym.zonas_entrega set activa = false, actualizado = now(), por = 'Catálogo real'
where coalesce(tramo, '') <> 'habana' or tipo = 'express';
update rym.ajustes set valor = '["Combos", "Pollo", "Cerdo", "Arroz", "Frijoles", "Aceite", "Leche", "Cerveza"]'::jsonb,
  actualizado = now(), por = 'Catálogo real'
where clave = 'chips_rapidos';
-- las categorías sin nada a la venta no se muestran (vuelven solas al cambiar esto)
update rym.categorias c set visible = exists (
  select 1 from rym.productos p where p.estado = 'publicado' and (p.categoria = c.id or p.categoria in (select h.id from rym.categorias h where h.padre = c.id)));

-- 6. Comprobaciones (si una falla, no cambia nada) ---------------------------------
do $$
declare
  r jsonb;
  m text;
begin
  if not exists (select 1 from rym.pagos where id = 'PAG-2026-00008' and estado = 'verificado') then raise exception 'FALLA: el pago real PAG-2026-00008'; end if;
  if (select count(*) from rym.square_cobros where pago_id = 'PAG-2026-00008') <> 1 then raise exception 'FALLA: el cobro de Square del pago real'; end if;
  if (select count(*) from rym.pago_eventos where pago_id = 'PAG-2026-00008') <> 2 then raise exception 'FALLA: los eventos del pago real'; end if;
  if not exists (select 1 from rym.pedido_items where pedido_id = 'RM-2026-00436' and sku = 'RYM-DES-0001') then raise exception 'FALLA: el pedido real RM-2026-00436'; end if;
  if (select count(*) from rym.asientos where id in (616, 617)) <> 2 then raise exception 'FALLA: los asientos del pago real'; end if;
  if exists (select 1 from rym.asiento_lineas l where not exists (select 1 from rym.asientos a where a.id = l.asiento_id)) then raise exception 'FALLA: líneas sin asiento'; end if;
  if (select count(*) from rym.pedidos) <> 1 or (select count(*) from rym.pagos) <> 1 then raise exception 'FALLA: quedan pedidos o pagos de prueba'; end if;
  if exists (select 1 from rym.usuarios where rym_privado.cuenta_demo(email)) then raise exception 'FALLA: quedan cuentas demo'; end if;
  if (select count(*) from rym.usuarios where email in ('admin@ricoymass.com', 'curiosidadesjjrr@gmail.com')) <> 2 then raise exception 'FALLA: las cuentas de Juan'; end if;
  if (select array_agg(id) from rym.sellers) <> array['SEL-014'] then raise exception 'FALLA: comercios: %', (select array_agg(id) from rym.sellers); end if;
  if (select count(*) from rym.productos) <> """ + str(n) + """ or exists (select 1 from rym.productos where estado <> 'publicado' or seller_id <> 'SEL-014')
     or (select count(*) from rym.productos where sku in (""" + skus + """)) <> """ + str(n) + """ then
    raise exception 'FALLA: el catálogo (% productos)', (select count(*) from rym.productos);
  end if;
  if (select stock_fis - stock_res from rym.productos where sku = 'RYM-DES-0001') <> 50 then raise exception 'FALLA: el stock del arroz'; end if;
  if exists (select 1 from rym.banners where demo) or exists (select 1 from rym.colecciones where demo) or exists (select 1 from rym.cupones where demo) then
    raise exception 'FALLA: queda marketing de la demo';
  end if;
  if exists (select 1 from rym.coberturas where provincia_id <> 'HAB') then raise exception 'FALLA: cobertura fuera de La Habana'; end if;
  if rym_privado.provincia_atendida('ART') or not rym_privado.provincia_atendida('HAB') then raise exception 'FALLA: provincias (¿falta la migración 20261212100000?)'; end if;
  r := public.rym_cobertura_municipio('HAB-playa');
  if not coalesce((r -> 'llega') @> '[{"seller_id": "SEL-014", "tipo": "regular"}]'::jsonb, false) or (r -> 'zonas' -> 'regular' ->> 'tarifa_usd')::numeric <> 6 then
    raise exception 'FALLA: a Playa no llega la tienda: %', r;
  end if;
  select id into m from rym.municipios where provincia_id = 'ART' limit 1;
  r := public.rym_cobertura_municipio(m);
  if jsonb_array_length(r -> 'llega') <> 0 or (r ->> 'atendida')::boolean then raise exception 'FALLA: Artemisa sigue atendida: %', r; end if;
  if exists (select 1 from rym.categorias c where c.visible and c.padre is not null and not exists (select 1 from rym.productos p where p.categoria = c.id)) then
    raise exception 'FALLA: una categoría vacía se ve';
  end if;
  perform rym_privado.auditar(null::rym.usuarios, 'Catálogo real',
    'Sin datos de prueba (respaldo en rym_respaldo_20261212), tienda «Rico y Más» con """ + str(n) + """ productos y combos de Jesús, solo La Habana');
  raise notice 'catálogo real: todo en verde';
end $$;
"""]
    return ''.join(partes)


def principal():
    with open(FUENTE, encoding='utf-8') as f:
        productos = json.load(f)['productos']
    texto = sql(productos)
    if '--comprobar' in sys.argv[1:]:
        actual = open(DESTINO, encoding='utf-8').read() if os.path.exists(DESTINO) else None
        if actual != texto:
            sys.exit('catalogo_real: tools/catalogo-real.sql no está al día (corre python3 tools/catalogo_real.py)')
        print('tools/catalogo-real.sql al día')
        return
    with open(DESTINO, 'w', encoding='utf-8') as f:
        f.write(texto)
    print('tools/catalogo-real.sql: %d productos' % len(productos))


if __name__ == '__main__':
    principal()
