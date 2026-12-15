-- =========================================================================
-- Rico y Más — catálogo real, solo La Habana y sin datos de prueba (12/12/2026)
-- -------------------------------------------------------------------------
-- Lo escribe tools/catalogo_real.py desde tools/catalogo-inicial.json: no
-- editar a mano. NO es una migración: solo se corre en producción (la CI y
-- la pila local usan la semilla de la demo). Va entero en una transacción y
-- termina con sus comprobaciones: si una falla, no cambia nada.
-- Pedido de Juan (11/12/2026):
--   1. Respaldo de todo lo que se toca en rym_privado.respaldo_20261212_<tabla>
--      (dentro de lo nuestro y sin acceso desde la API).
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

-- 1. Respaldo ---------------------------------------------------------------
create table rym_privado.respaldo_20261212_usuarios as table rym.usuarios;
revoke all on rym_privado.respaldo_20261212_usuarios from public, anon, authenticated;
create table rym_privado.respaldo_20261212_sellers as table rym.sellers;
revoke all on rym_privado.respaldo_20261212_sellers from public, anon, authenticated;
create table rym_privado.respaldo_20261212_sellers_kyc as table rym.sellers_kyc;
revoke all on rym_privado.respaldo_20261212_sellers_kyc from public, anon, authenticated;
create table rym_privado.respaldo_20261212_seller_documentos as table rym.seller_documentos;
revoke all on rym_privado.respaldo_20261212_seller_documentos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_cuentas_liquidacion as table rym.cuentas_liquidacion;
revoke all on rym_privado.respaldo_20261212_cuentas_liquidacion from public, anon, authenticated;
create table rym_privado.respaldo_20261212_envio_config as table rym.envio_config;
revoke all on rym_privado.respaldo_20261212_envio_config from public, anon, authenticated;
create table rym_privado.respaldo_20261212_coberturas as table rym.coberturas;
revoke all on rym_privado.respaldo_20261212_coberturas from public, anon, authenticated;
create table rym_privado.respaldo_20261212_productos as table rym.productos;
revoke all on rym_privado.respaldo_20261212_productos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_combos as table rym.combos;
revoke all on rym_privado.respaldo_20261212_combos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_combo_items as table rym.combo_items;
revoke all on rym_privado.respaldo_20261212_combo_items from public, anon, authenticated;
create table rym_privado.respaldo_20261212_movimientos_stock as table rym.movimientos_stock;
revoke all on rym_privado.respaldo_20261212_movimientos_stock from public, anon, authenticated;
create table rym_privado.respaldo_20261212_precio_referencia as table rym.precio_referencia;
revoke all on rym_privado.respaldo_20261212_precio_referencia from public, anon, authenticated;
create table rym_privado.respaldo_20261212_pedidos as table rym.pedidos;
revoke all on rym_privado.respaldo_20261212_pedidos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_pedido_items as table rym.pedido_items;
revoke all on rym_privado.respaldo_20261212_pedido_items from public, anon, authenticated;
create table rym_privado.respaldo_20261212_pedido_eventos as table rym.pedido_eventos;
revoke all on rym_privado.respaldo_20261212_pedido_eventos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_pagos as table rym.pagos;
revoke all on rym_privado.respaldo_20261212_pagos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_pago_eventos as table rym.pago_eventos;
revoke all on rym_privado.respaldo_20261212_pago_eventos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_square_cobros as table rym.square_cobros;
revoke all on rym_privado.respaldo_20261212_square_cobros from public, anon, authenticated;
create table rym_privado.respaldo_20261212_riesgo_pagos as table rym.riesgo_pagos;
revoke all on rym_privado.respaldo_20261212_riesgo_pagos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_asientos as table rym.asientos;
revoke all on rym_privado.respaldo_20261212_asientos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_asiento_lineas as table rym.asiento_lineas;
revoke all on rym_privado.respaldo_20261212_asiento_lineas from public, anon, authenticated;
create table rym_privado.respaldo_20261212_disputas as table rym.disputas;
revoke all on rym_privado.respaldo_20261212_disputas from public, anon, authenticated;
create table rym_privado.respaldo_20261212_disputa_casos as table rym.disputa_casos;
revoke all on rym_privado.respaldo_20261212_disputa_casos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_disputa_mensajes as table rym.disputa_mensajes;
revoke all on rym_privado.respaldo_20261212_disputa_mensajes from public, anon, authenticated;
create table rym_privado.respaldo_20261212_reembolsos as table rym.reembolsos;
revoke all on rym_privado.respaldo_20261212_reembolsos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_liquidaciones as table rym.liquidaciones;
revoke all on rym_privado.respaldo_20261212_liquidaciones from public, anon, authenticated;
create table rym_privado.respaldo_20261212_liquidacion_eventos as table rym.liquidacion_eventos;
revoke all on rym_privado.respaldo_20261212_liquidacion_eventos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_ajustes_seller as table rym.ajustes_seller;
revoke all on rym_privado.respaldo_20261212_ajustes_seller from public, anon, authenticated;
create table rym_privado.respaldo_20261212_niveles_seller as table rym.niveles_seller;
revoke all on rym_privado.respaldo_20261212_niveles_seller from public, anon, authenticated;
create table rym_privado.respaldo_20261212_envios as table rym.envios;
revoke all on rym_privado.respaldo_20261212_envios from public, anon, authenticated;
create table rym_privado.respaldo_20261212_notificaciones as table rym.notificaciones;
revoke all on rym_privado.respaldo_20261212_notificaciones from public, anon, authenticated;
create table rym_privado.respaldo_20261212_salida as table rym.salida;
revoke all on rym_privado.respaldo_20261212_salida from public, anon, authenticated;
create table rym_privado.respaldo_20261212_archivos as table rym.archivos;
revoke all on rym_privado.respaldo_20261212_archivos from public, anon, authenticated;
create table rym_privado.respaldo_20261212_direcciones as table rym.direcciones;
revoke all on rym_privado.respaldo_20261212_direcciones from public, anon, authenticated;
create table rym_privado.respaldo_20261212_aceptaciones_legales as table rym.aceptaciones_legales;
revoke all on rym_privado.respaldo_20261212_aceptaciones_legales from public, anon, authenticated;
create table rym_privado.respaldo_20261212_carrito_items as table rym.carrito_items;
revoke all on rym_privado.respaldo_20261212_carrito_items from public, anon, authenticated;
create table rym_privado.respaldo_20261212_preferencias_aviso as table rym.preferencias_aviso;
revoke all on rym_privado.respaldo_20261212_preferencias_aviso from public, anon, authenticated;
create table rym_privado.respaldo_20261212_eventos_analitica as table rym.eventos_analitica;
revoke all on rym_privado.respaldo_20261212_eventos_analitica from public, anon, authenticated;
create table rym_privado.respaldo_20261212_banners as table rym.banners;
revoke all on rym_privado.respaldo_20261212_banners from public, anon, authenticated;
create table rym_privado.respaldo_20261212_campanas as table rym.campanas;
revoke all on rym_privado.respaldo_20261212_campanas from public, anon, authenticated;
create table rym_privado.respaldo_20261212_cupones as table rym.cupones;
revoke all on rym_privado.respaldo_20261212_cupones from public, anon, authenticated;
create table rym_privado.respaldo_20261212_colecciones as table rym.colecciones;
revoke all on rym_privado.respaldo_20261212_colecciones from public, anon, authenticated;
create table rym_privado.respaldo_20261212_ofertas as table rym.ofertas;
revoke all on rym_privado.respaldo_20261212_ofertas from public, anon, authenticated;
create table rym_privado.respaldo_20261212_listas_negras as table rym.listas_negras;
revoke all on rym_privado.respaldo_20261212_listas_negras from public, anon, authenticated;
create table rym_privado.respaldo_20261212_categorias as table rym.categorias;
revoke all on rym_privado.respaldo_20261212_categorias from public, anon, authenticated;
create table rym_privado.respaldo_20261212_zonas_entrega as table rym.zonas_entrega;
revoke all on rym_privado.respaldo_20261212_zonas_entrega from public, anon, authenticated;
create table rym_privado.respaldo_20261212_ajustes as table rym.ajustes;
revoke all on rym_privado.respaldo_20261212_ajustes from public, anon, authenticated;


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
  ('RYM-GRA-1001', 'Frijol negro Goya 14 oz', 'Goya', 'despensa-granos', 2.48, 'goya-frijol-negro', 'Frijol negro Goya, 14 oz. El de siempre para el congrí y los frijoles dormidos.', '{"Presentación": "14 oz"}'::jsonb, 14, 'oz', 50),
  ('RYM-GRA-1002', 'Frijol colorado Goya 14 oz', 'Goya', 'despensa-granos', 2.75, 'goya-frijol-colorado', 'Frijol colorado Goya, 14 oz.', '{"Presentación": "14 oz"}'::jsonb, 14, 'oz', 50),
  ('RYM-GRA-1003', 'Frijol blanco Goya 14 oz', 'Goya', 'despensa-granos', 3.3, 'goya-frijol-blanco', 'Frijol blanco (alubias) Goya, 14 oz.', '{"Presentación": "14 oz"}'::jsonb, 14, 'oz', 50),
  ('RYM-GRA-1004', 'Lentejas Goya 14 oz', 'Goya', 'despensa-granos', 2.48, 'goya-lentejas', 'Lentejas Goya, 14 oz.', '{"Presentación": "14 oz"}'::jsonb, 14, 'oz', 50),
  ('RYM-GRA-1005', 'Garbanzos 500 g', '', 'despensa-granos', 2.75, 'garbanzos-500', 'Garbanzos, paquete de 500 g.', '{"Presentación": "500 g"}'::jsonb, 500, 'g', 50),
  ('RYM-GRA-1006', 'Chícharo verde 500 g', '', 'despensa-granos', 2.48, 'chicharo-verde-500', 'Chícharo verde partido, paquete de 500 g.', '{"Presentación": "500 g"}'::jsonb, 500, 'g', 50),
  ('RYM-CAR-1001', 'Pollo (paquete de 10 lb)', '', 'carnes-pollo', 11.55, 'pollo-10-lb', 'Paquete de pollo congelado de 10 libras.', '{"Presentación": "10 lb", "Conservación": "Congelado"}'::jsonb, 10, 'lb', 50),
  ('RYM-CAR-1002', 'Pechuga de pollo 2 kg', '', 'carnes-pollo', 13.75, 'pechuga-pollo-2kg', 'Paquete de pechuga de pollo congelada de 2 kg.', '{"Presentación": "2 kg", "Conservación": "Congelado"}'::jsonb, 2, 'kg', 50),
  ('RYM-CAR-1003', 'Hígado de pollo 1 kg', '', 'carnes-pollo', 3.3, 'higado-pollo-1kg', 'Hígado de pollo congelado, 1 kg.', '{"Presentación": "1 kg", "Conservación": "Congelado"}'::jsonb, 1, 'kg', 50),
  ('RYM-CAR-1004', 'Caja de pollo encuentro 40 lb', '', 'carnes-pollo', 38.5, 'pollo-encuentro-40lb', 'Caja de 40 libras de encuentro de pollo (muslo y contramuslo) congelado. Para toda la familia o para guardar.', '{"Presentación": "Caja de 40 lb", "Conservación": "Congelado"}'::jsonb, 40, 'lb', 50),
  ('RYM-CAR-1005', 'Bandeja de chuleta de cerdo', '', 'carnes-cerdo', 8.25, 'chuleta-cerdo-bandeja', 'Bandeja de chuletas de cerdo congeladas.', '{"Presentación": "Bandeja", "Conservación": "Congelado"}'::jsonb, null, null, 50),
  ('RYM-CAR-1006', 'Pierna de cerdo deshuesada (22 a 25 lb)', '', 'carnes-cerdo', 103.4, 'pierna-cerdo', 'Pierna de cerdo deshuesada congelada, una pieza de 22 a 25 libras. Ideal para fiestas y fin de año.', '{"Presentación": "Pieza de 22 a 25 lb", "Conservación": "Congelado"}'::jsonb, 23.5, 'lb', 50),
  ('RYM-CAR-1007', 'Ribeye de cerdo deshuesado (5 a 10 lb)', '', 'carnes-cerdo', 37.13, 'ribeye-cerdo', 'Ribeye de cerdo deshuesado congelado, una pieza de 5 a 10 libras.', '{"Presentación": "Pieza de 5 a 10 lb", "Conservación": "Congelado"}'::jsonb, 7.5, 'lb', 50),
  ('RYM-CON-1001', 'Papas prefritas 2,5 kg', '', 'congelados', 9.35, 'papas-prefritas', 'Papas prefritas congeladas, bolsa de 2,5 kg. Listas para freír u hornear.', '{"Presentación": "2,5 kg", "Conservación": "Congelado"}'::jsonb, 2.5, 'kg', 50),
  ('RYM-CON-1002', 'Salchichas 480 g', '', 'congelados', 1.71, 'salchichas-480', 'Paquete de salchichas de 480 g.', '{"Presentación": "480 g", "Conservación": "Refrigerado"}'::jsonb, 480, 'g', 50),
  ('RYM-CON-1003', 'Jamón ahumado (1 lb)', '', 'carnes-cerdo', 2.75, 'jamon-ahumado', 'Jamón ahumado, una libra.', '{"Presentación": "1 lb", "Conservación": "Refrigerado"}'::jsonb, 1, 'lb', 50),
  ('RYM-CON-1004', 'Chorizo en barra (1 lb)', '', 'carnes-cerdo', 3.3, 'chorizo-barra', 'Chorizo en barra, una libra.', '{"Presentación": "1 lb", "Conservación": "Refrigerado"}'::jsonb, 1, 'lb', 50),
  ('RYM-PAS-1001', 'Espaguetis 500 g', '', 'despensa-granos', 1.32, 'espaguetis-500', 'Paquete de espaguetis de 500 g.', '{"Presentación": "500 g"}'::jsonb, 500, 'g', 50),
  ('RYM-PAS-1002', 'Pasta tornillo 250 g', '', 'despensa-granos', 0.94, 'pasta-tornillo-250', 'Pasta tornillo, paquete de 250 g.', '{"Presentación": "250 g"}'::jsonb, 250, 'g', 50),
  ('RYM-PAS-1003', 'Fideos 250 g', '', 'despensa-granos', 0.94, 'fideos-250', 'Fideos, paquete de 250 g. Para la sopa.', '{"Presentación": "250 g"}'::jsonb, 250, 'g', 50),
  ('RYM-PAS-1004', 'Macarrón corto (coditos) 250 g', '', 'despensa-granos', 0.94, 'macarron-corto-250', 'Macarrón corto (coditos), paquete de 250 g.', '{"Presentación": "250 g"}'::jsonb, 250, 'g', 50),
  ('RYM-ENL-1001', 'Pasta de tomate Vima 400 g', 'Vima', 'despensa-conservas', 2.2, 'pasta-tomate-vima', 'Pasta de tomate Vima, lata de 400 g.', '{"Presentación": "Lata de 400 g"}'::jsonb, 400, 'g', 50),
  ('RYM-ENL-1002', 'Pasta de tomate Silverfoods 400 g', 'Silverfoods', 'despensa-conservas', 2.2, 'pasta-tomate-silverfoods', 'Pasta de tomate Silverfoods, lata de 400 g.', '{"Presentación": "Lata de 400 g"}'::jsonb, 400, 'g', 50),
  ('RYM-ENL-1003', 'Maíz dulce en grano 425 g', '', 'despensa-conservas', 1.65, 'maiz-dulce-425', 'Maíz dulce en grano, lata de 425 g.', '{"Presentación": "Lata de 425 g"}'::jsonb, 425, 'g', 50),
  ('RYM-ENL-1004', 'Leche condensada 390 g', '', 'lacteos', 1.71, 'leche-condensada-390', 'Leche condensada, lata de 390 g. Para el flan y el café.', '{"Presentación": "Lata de 390 g"}'::jsonb, 390, 'g', 50),
  ('RYM-ENL-1005', 'Atún en aceite 142 g', '', 'despensa-conservas', 2.2, 'atun-aceite-142', 'Atún en aceite, lata de 142 g.', '{"Presentación": "Lata de 142 g"}'::jsonb, 142, 'g', 50),
  ('RYM-ENL-1006', 'Sardinas en tomate 125 g', '', 'despensa-conservas', 1.65, 'sardinas-tomate-125', 'Sardinas en salsa de tomate, lata de 125 g.', '{"Presentación": "Lata de 125 g"}'::jsonb, 125, 'g', 50),
  ('RYM-ENL-1007', 'Nutella 350 g', 'Nutella', 'cafe-dulces', 5.5, 'nutella-350', 'Crema de avellanas con cacao Nutella, pomo de 350 g.', '{"Presentación": "Pomo de 350 g"}'::jsonb, 350, 'g', 50),
  ('RYM-ENL-1008', 'Nutella 200 g', 'Nutella', 'cafe-dulces', 4.4, 'nutella-200', 'Crema de avellanas con cacao Nutella, pomo de 200 g.', '{"Presentación": "Pomo de 200 g"}'::jsonb, 200, 'g', 50),
  ('RYM-SAZ-1001', 'Ajo finamente picado 226,7 g', '', 'despensa-aceites', 2.75, 'ajo-picado', 'Ajo finamente picado en pomo, 226,7 g (8 oz).', '{"Presentación": "226,7 g"}'::jsonb, 226.7, 'g', 50),
  ('RYM-SAZ-1002', 'Comino molido Badia 56,7 g', 'Badia', 'despensa-aceites', 2.75, 'badia-comino', 'Comino molido Badia, 56,7 g (2 oz).', '{"Presentación": "56,7 g"}'::jsonb, 56.7, 'g', 50),
  ('RYM-SAZ-1003', 'Sazón completo Badia 99,2 g', 'Badia', 'despensa-aceites', 2.75, 'badia-sazon-completo', 'Sazón completo Badia, 99,2 g (3,5 oz).', '{"Presentación": "99,2 g"}'::jsonb, 99.2, 'g', 50),
  ('RYM-SAZ-1004', 'Salsa de soja 150 ml', '', 'despensa-aceites', 1.98, 'salsa-soja-150', 'Salsa de soja, 150 ml.', '{"Presentación": "150 ml"}'::jsonb, 150, 'ml', 50),
  ('RYM-BAS-1001', 'Azúcar blanca 1 kg', '', 'despensa-aceites', 2.81, 'azucar-blanca-1kg', 'Azúcar blanca refino, 1 kg.', '{"Presentación": "1 kg"}'::jsonb, 1, 'kg', 50),
  ('RYM-BAS-1002', 'Vinagre blanco San Jorge 250 ml', 'San Jorge', 'despensa-aceites', 1.1, 'vinagre-san-jorge', 'Vinagre blanco San Jorge, 250 ml.', '{"Presentación": "250 ml"}'::jsonb, 250, 'ml', 50),
  ('RYM-BAS-1003', 'Avena instantánea Goya 12 oz', 'Goya', 'despensa-granos', 2.42, 'goya-avena', 'Avena instantánea Goya, 12 oz. Para el desayuno de los niños.', '{"Presentación": "12 oz"}'::jsonb, 12, 'oz', 50),
  ('RYM-BAS-1004', 'Sal marina de mesa 500 g', '', 'despensa-aceites', 1.71, 'sal-marina-500', 'Sal marina de mesa, 500 g.', '{"Presentación": "500 g"}'::jsonb, 500, 'g', 50),
  ('RYM-DES-0001', 'Arroz blanco 1 kg', '', 'despensa-granos', 2.75, 'arroz-blanco-1kg', 'Arroz blanco, paquete de 1 kg.', '{"Presentación": "1 kg"}'::jsonb, 1, 'kg', 50),
  ('RYM-BAS-1005', 'Margarina Manicera 425 g', 'Manicera', 'despensa-aceites', 2.75, 'margarina-manicera', 'Margarina Manicera, 425 g.', '{"Presentación": "425 g"}'::jsonb, 425, 'g', 50),
  ('RYM-BAS-1006', 'Aceite vegetal 1 L', '', 'despensa-aceites', 4.95, 'aceite-vegetal-1l', 'Aceite vegetal, pomo de 1 litro.', '{"Presentación": "1 L"}'::jsonb, 1, 'L', 50),
  ('RYM-BAS-1007', 'Puré de papas 160 g', '', 'despensa-granos', 2.2, 'pure-papas-160', 'Puré de papas instantáneo, 160 g (varios sabores, según haya).', '{"Presentación": "160 g"}'::jsonb, 160, 'g', 50),
  ('RYM-BAS-1008', 'Mayonesa Celorrio 500 ml', 'Celorrio', 'despensa-aceites', 4.4, 'mayonesa-celorrio', 'Mayonesa Celorrio, pomo de 500 ml.', '{"Presentación": "500 ml"}'::jsonb, 500, 'ml', 50),
  ('RYM-BAS-1009', 'Pasta de bocadito 450 ml', '', 'despensa-conservas', 7.7, 'pasta-bocadito', 'Pasta de bocadito, 450 ml. Para los panes de la fiesta.', '{"Presentación": "450 ml"}'::jsonb, 450, 'ml', 50),
  ('RYM-BAS-1010', 'Leche entera en polvo 2,5 kg', '', 'lacteos', 8.25, 'leche-polvo-2500', 'Leche entera en polvo, 2,5 kg.', '{"Presentación": "2,5 kg"}'::jsonb, 2.5, 'kg', 50),
  ('RYM-BAS-1011', 'Aceitunas sin hueso 200 g', '', 'despensa-conservas', 5.5, 'aceitunas-sin-hueso', 'Aceitunas sin hueso, 200 g.', '{"Presentación": "200 g"}'::jsonb, 200, 'g', 50),
  ('RYM-BEB-1001', 'Jugo Goliat de piña 1 L', 'Goliat', 'bebidas', 2.2, 'jugo-goliat-pina', 'Jugo Goliat de piña, 1 litro.', '{"Presentación": "1 L"}'::jsonb, 1, 'L', 50),
  ('RYM-BEB-1002', 'Jugo Goliat de manzana 1 L', 'Goliat', 'bebidas', 2.2, 'jugo-goliat-manzana', 'Jugo Goliat de manzana, 1 litro.', '{"Presentación": "1 L"}'::jsonb, 1, 'L', 50),
  ('RYM-BEB-1003', 'Malta 3 Horses (caja de 24)', '3 Horses', 'bebidas', 20.57, 'malta-3-horses-24', 'Caja de 24 maltas 3 Horses.', '{"Presentación": "Caja de 24"}'::jsonb, 24, 'u', 50),
  ('RYM-BEB-1004', 'Cerveza importada (caja de 24)', '', 'bebidas', 20.57, 'cerveza-importada-24', 'Caja de 24 cervezas importadas (la marca según haya). Solo para mayores de 18 años.', '{"Presentación": "Caja de 24"}'::jsonb, 24, 'u', 50),
  ('RYM-BEB-1005', 'Cerveza Cristal en botella (caja de 24)', 'Cristal', 'bebidas', 24.2, 'cerveza-cristal-botella-24', 'Caja de 24 cervezas Cristal en botella. Solo para mayores de 18 años.', '{"Presentación": "Caja de 24 botellas"}'::jsonb, 24, 'u', 50),
  ('RYM-BEB-1006', 'Cerveza Cristal en lata (caja de 24)', 'Cristal', 'bebidas', 26.4, 'cerveza-cristal-lata-24', 'Caja de 24 cervezas Cristal en lata. Solo para mayores de 18 años.', '{"Presentación": "Caja de 24 latas"}'::jsonb, 24, 'u', 50),
  ('RYM-BEB-1007', 'Refresco de cola (caja de 24)', '', 'bebidas', 18.37, 'refresco-cola-24', 'Caja de 24 refrescos de cola.', '{"Presentación": "Caja de 24"}'::jsonb, 24, 'u', 50),
  ('RYM-BEB-1008', 'Refresco de limón (caja de 24)', '', 'bebidas', 18.37, 'refresco-limon-24', 'Caja de 24 refrescos de limón.', '{"Presentación": "Caja de 24"}'::jsonb, 24, 'u', 50),
  ('RYM-BEB-1009', 'Refresco de naranja (caja de 24)', '', 'bebidas', 18.37, 'refresco-naranja-24', 'Caja de 24 refrescos de naranja.', '{"Presentación": "Caja de 24"}'::jsonb, 24, 'u', 50),
  ('RYM-BEB-1010', 'Refresco de piña (caja de 24)', '', 'bebidas', 18.37, 'refresco-pina-24', 'Caja de 24 refrescos de piña.', '{"Presentación": "Caja de 24"}'::jsonb, 24, 'u', 50),
  ('RYM-BEB-1011', 'Whisky Chanceler 1 L', 'Chanceler', 'bebidas', 16.17, 'whisky-chanceler', 'Whisky Chanceler, botella de 1 litro. Solo para mayores de 18 años.', '{"Presentación": "1 L"}'::jsonb, 1, 'L', 50),
  ('RYM-BEB-1012', 'Vino Frontera Merlot', 'Frontera', 'bebidas', 9.9, 'vino-frontera-merlot', 'Vino tinto Frontera Merlot. Solo para mayores de 18 años.', '{"Variedad": "Merlot"}'::jsonb, null, null, 50),
  ('RYM-BEB-1013', 'Vino Casillero del Diablo Cabernet Sauvignon', 'Casillero del Diablo', 'bebidas', 15.4, 'vino-casillero-cabernet', 'Vino tinto Casillero del Diablo Cabernet Sauvignon. Solo para mayores de 18 años.', '{"Variedad": "Cabernet Sauvignon"}'::jsonb, null, null, 50),
  ('RYM-DUL-1001', 'Galletas de sal Dux (9 paquetes)', 'Dux', 'cafe-dulces', 2.75, 'galletas-sal-dux', 'Galletas de sal Dux, caja de 9 paquetes.', '{"Presentación": "9 paquetes"}'::jsonb, 9, 'u', 50),
  ('RYM-DUL-1002', 'Galletas de sal Dux queso y mantequilla (9 paquetes)', 'Dux', 'cafe-dulces', 2.75, 'galletas-sal-dux-queso', 'Galletas de sal Dux sabor queso y mantequilla, caja de 9 paquetes.', '{"Presentación": "9 paquetes"}'::jsonb, 9, 'u', 50),
  ('RYM-DUL-1003', 'Galletas dulces (10 paquetes)', '', 'cafe-dulces', 3.85, 'galletas-dulces-10', 'Galletas dulces, 10 paquetes.', '{"Presentación": "10 paquetes"}'::jsonb, 10, 'u', 50),
  ('RYM-DUL-1004', 'Gelatina en polvo', '', 'cafe-dulces', 1.1, 'gelatina-polvo', 'Gelatina en polvo (varios sabores, según haya).', '{}'::jsonb, null, null, 50),
  ('RYM-COM-1001', 'Combo familiar Estándar', 'Rico y Más', 'combos', 110.0, 'combo-familiar-estandar', 'Lo básico de la casa para el mes: pollo, cerdo, arroz, aceite, pastas y leche, en una sola compra.

Trae: 10 lb de pollo; 2 bandejas de chuletas de cerdo; 2 kg de hígado de pollo; 2 paquetes de salchichas; 2 latas de atún; 1 kg de arroz; 1 kg de azúcar; 1 kg de sal marina; 2 paquetes de espaguetis; 2 paquetes de coditos; 2 latas de pasta de tomate de 400 g; 1 pomo de aceite; 1 kg de leche en polvo; 1 lata de leche condensada.

Entrega a domicilio en La Habana en 24 a 48 horas.', '{"Productos": "14"}'::jsonb, null, null, 20),
  ('RYM-COM-1002', 'Combo familiar Regular', 'Rico y Más', 'combos', 165.0, 'combo-familiar-regular', 'Más carne y más despensa: pollo y pechuga, cerdo, enlatados, café, detergente y hasta Nutella.

Trae: 10 lb de pollo; 2 kg de pechuga de pollo; 2 bandejas de chuletas de cerdo; 2 kg de hígado de pollo; 2 paquetes de salchichas; 2 latas de atún; 2 latas de sardinas en tomate; 2 kg de arroz; 1 kg de azúcar; 1 kg de sal marina; 2 paquetes de espaguetis; 4 paquetes de coditos; 2 latas de pasta de tomate; 2 pomos de aceite; 1 pomo de mayonesa; 1 lata de leche condensada; 1 kg de leche en polvo; 1 paquete de café de 250 g; 1 paquete de detergente en polvo; 1 pomo de Nutella de 200 g.

Entrega a domicilio en La Habana en 24 a 48 horas.', '{"Productos": "20"}'::jsonb, null, null, 20),
  ('RYM-COM-1003', 'Combo familiar Premium', 'Rico y Más', 'combos', 220.0, 'combo-familiar-premium', 'El más completo: 10 lb de cerdo deshuesado, 15 lb de pollo, granos, pastas, enlatados y café para toda la familia.

Trae: 10 lb de carne de cerdo deshuesada; 10 lb de pollo; 5 lb de pechuga de pollo; 2 bandejas de chuletas de cerdo; 2 paquetes de hígado de pollo; 2 paquetes de salchichas; 2 latas de atún; 2 latas de sardinas en tomate; 4 kg de arroz; 2 kg de azúcar; 1 kg de sal marina; 1 paquete de frijoles negros; 1 paquete de frijoles colorados; 1 paquete de alubias; 1 paquete de chícharo; 1 paquete de garbanzos; 4 paquetes de espaguetis; 4 paquetes de coditos; 2 latas de pasta de tomate; 2 pomos de aceite; 1 pomo de ajo molido; 1 pomo de mayonesa; 1 pasta de bocadito; 1 kg de leche en polvo; 2 Nutella; 2 paquetes de café; 2 paquetes de detergente; 2 sazón completo.

Entrega a domicilio en La Habana en 24 a 48 horas.', '{"Productos": "28"}'::jsonb, null, null, 20),
  ('RYM-COM-1004', 'Combo familiar Festivo', 'Rico y Más', 'combos', 110.0, 'combo-familiar-festivo', 'Para celebrar: cerdo y pollo para la mesa, congrí, y cerveza, whisky y vino para la fiesta. Solo para mayores de 18 años.

Trae: 10 lb de carne de cerdo deshuesada; 10 lb de pollo; 2 kg de arroz; 1 pomo de aceite; sal marina; 1 paquete de frijoles negros; 1 pomo de ajo troceado; 1 sazón completo; 1 Nutella; 1 lata de leche condensada; 1 caja de 24 cervezas importadas; 1 botella de whisky Chanceler; 1 botella de vino Frontera.

Entrega a domicilio en La Habana en 24 a 48 horas.', '{"Productos": "13"}'::jsonb, null, null, 20),
  ('RYM-ENL-1009', 'Luncheon meat de cerdo Iberia 12 oz', 'Iberia', 'despensa-conservas', 3.3, 'iberia-luncheon-340', 'Luncheon meat de cerdo Iberia, lata de 12 oz (340 g). Para bocaditos, con arroz o frito con huevo; no necesita nevera hasta que se abre.', '{"Presentación": "Lata de 12 oz (340 g)"}'::jsonb, 12, 'oz', 3),
  ('RYM-ENL-1010', 'Leche condensada Fresko 390 g', 'Fresko', 'lacteos', 1.1, 'fresko-leche-condensada-390', 'Leche condensada azucarada Fresko, lata de 390 g. Para el flan, el dulce de leche y el café. Es rellenada: lleva grasa vegetal.', '{"Presentación": "Lata de 390 g", "Tipo": "Rellenada (con grasa vegetal)"}'::jsonb, 390, 'g', 15),
  ('RYM-BAS-1012', 'Mayonesa Yummy 32 oz', 'Yummy', 'despensa-aceites', 3.8, 'yummy-mayonesa-946', 'Mayonesa Yummy, pomo grande de 32 oz (946 ml). Para la ensalada fría, los bocaditos y las papas.', '{"Presentación": "Pomo de 32 oz (946 ml)"}'::jsonb, 32, 'oz', 7),
  ('RYM-DUL-1005', 'Caramelos duros Fresko de café o de menta 600 g', 'Fresko', 'cafe-dulces', 3.03, 'caramelos-cafe-menta-600', 'Caramelos duros Fresko, bolsa de 600 g, envueltos uno a uno. De café o de menta, según lo que haya.', '{"Presentación": "Bolsa de 600 g", "Sabor": "Café o menta"}'::jsonb, 600, 'g', 4),
  ('RYM-PAS-1005', 'Pasta tornillo tricolor Doria 16 oz', 'Doria', 'despensa-granos', 1.27, 'doria-tornillo-tricolor-454', 'Pasta tornillo tricolor Doria, paquete de 16 oz (454 g). Para la ensalada fría o con salsa.', '{"Presentación": "Paquete de 16 oz (454 g)"}'::jsonb, 16, 'oz', 19),
  ('RYM-GRA-1007', 'Arroz Canilla 20 lb', 'Canilla', 'despensa-granos', 12.65, 'canilla-arroz-20-lb', 'Arroz Canilla, saco de 20 lb (9,07 kg). Para el arroz de todos los días de toda la familia.', '{"Presentación": "Saco de 20 lb (9,07 kg)"}'::jsonb, 20, 'lb', 7),
  ('RYM-ENL-1012', 'Tomate frito Celorrio en caja', 'Celorrio', 'despensa-conservas', 1.27, 'celorrio-tomate-frito', 'Tomate frito Celorrio, hecho en España, en caja de cartón y listo para usar. Para el picadillo, el arroz con pollo o la pasta.', '{"Presentación": "Caja de cartón", "Origen": "España"}'::jsonb, null, null, 10),
  ('RYM-DUL-1006', 'Galletas María Iberia rellenas de chocolate 500 g', 'Iberia', 'cafe-dulces', 2.81, 'iberia-maria-chocolate-500', 'Galletas María Iberia con relleno sabor chocolate, paquete de 500 g. Para la merienda y el café con leche.', '{"Presentación": "Paquete de 500 g"}'::jsonb, 500, 'g', 7),
  ('RYM-PAS-1006', 'Espaguetis Doria 16 oz', 'Doria', 'despensa-granos', 1.27, 'doria-espaguetis-454', 'Espaguetis Doria, paquete de 16 oz (454 g).', '{"Presentación": "Paquete de 16 oz (454 g)"}'::jsonb, 16, 'oz', 33),
  ('RYM-SAZ-1005', 'Comino molido Badia 7 oz', 'Badia', 'despensa-aceites', 3.08, 'badia-comino-7oz', 'Comino molido Badia, pomo grande de 7 oz (198,5 g). Para los frijoles, el picadillo y el adobo.', '{"Presentación": "Pomo de 7 oz (198,5 g)"}'::jsonb, 7, 'oz', 12),
  ('RYM-BAS-1013', 'Aceite de canola Kirkland 2,84 L', 'Kirkland', 'despensa-aceites', 9.35, 'kirkland-aceite-canola', 'Aceite de canola Kirkland, garrafa de 2,84 L. Para freír y cocinar todos los días.', '{"Presentación": "Garrafa de 2,84 L"}'::jsonb, 2.84, 'L', 26),
  ('RYM-GRA-1008', 'Frijoles colorados pequeños Pipo 12 oz', 'Pipo', 'despensa-granos', 1.05, 'pipo-frijol-colorado-340', 'Frijoles colorados pequeños Pipo, paquete de 12 oz (340 g). Para el congrí y los frijoles colorados.', '{"Presentación": "Paquete de 12 oz (340 g)"}'::jsonb, 12, 'oz', 38)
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
  if (select count(*) from rym.productos) <> 78 or exists (select 1 from rym.productos where estado <> 'publicado' or seller_id <> 'SEL-014')
     or (select count(*) from rym.productos where sku in ('RYM-GRA-1001', 'RYM-GRA-1002', 'RYM-GRA-1003', 'RYM-GRA-1004', 'RYM-GRA-1005', 'RYM-GRA-1006', 'RYM-CAR-1001', 'RYM-CAR-1002', 'RYM-CAR-1003', 'RYM-CAR-1004', 'RYM-CAR-1005', 'RYM-CAR-1006', 'RYM-CAR-1007', 'RYM-CON-1001', 'RYM-CON-1002', 'RYM-CON-1003', 'RYM-CON-1004', 'RYM-PAS-1001', 'RYM-PAS-1002', 'RYM-PAS-1003', 'RYM-PAS-1004', 'RYM-ENL-1001', 'RYM-ENL-1002', 'RYM-ENL-1003', 'RYM-ENL-1004', 'RYM-ENL-1005', 'RYM-ENL-1006', 'RYM-ENL-1007', 'RYM-ENL-1008', 'RYM-SAZ-1001', 'RYM-SAZ-1002', 'RYM-SAZ-1003', 'RYM-SAZ-1004', 'RYM-BAS-1001', 'RYM-BAS-1002', 'RYM-BAS-1003', 'RYM-BAS-1004', 'RYM-DES-0001', 'RYM-BAS-1005', 'RYM-BAS-1006', 'RYM-BAS-1007', 'RYM-BAS-1008', 'RYM-BAS-1009', 'RYM-BAS-1010', 'RYM-BAS-1011', 'RYM-BEB-1001', 'RYM-BEB-1002', 'RYM-BEB-1003', 'RYM-BEB-1004', 'RYM-BEB-1005', 'RYM-BEB-1006', 'RYM-BEB-1007', 'RYM-BEB-1008', 'RYM-BEB-1009', 'RYM-BEB-1010', 'RYM-BEB-1011', 'RYM-BEB-1012', 'RYM-BEB-1013', 'RYM-DUL-1001', 'RYM-DUL-1002', 'RYM-DUL-1003', 'RYM-DUL-1004', 'RYM-COM-1001', 'RYM-COM-1002', 'RYM-COM-1003', 'RYM-COM-1004', 'RYM-ENL-1009', 'RYM-ENL-1010', 'RYM-BAS-1012', 'RYM-DUL-1005', 'RYM-PAS-1005', 'RYM-GRA-1007', 'RYM-ENL-1012', 'RYM-DUL-1006', 'RYM-PAS-1006', 'RYM-SAZ-1005', 'RYM-BAS-1013', 'RYM-GRA-1008')) <> 78 then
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
    'Sin datos de prueba (respaldo en rym_privado.respaldo_20261212_*), tienda «Rico y Más» con 78 productos y combos de Jesús, solo La Habana');
  raise notice 'catálogo real: todo en verde';
end $$;
