-- =========================================================================
-- Rico y Más — Ventas de la demo: lo que más se vende es comida
-- -------------------------------------------------------------------------
-- La semilla heredada solo tenía pedidos de hogar y electrodomésticos, así
-- que «Recomendados», «Más vendidos» y «Añadir lo más vendido» mostraban
-- una olla y un ventilador. Esta extensión de la semilla agrega el
-- historial de otra familia de la demo (una cuenta sin acceso: nadie entra
-- con ella): 14 pedidos cerrados de las últimas semanas, con su pago
-- verificado y ya liquidados al comercio. Las fechas son relativas al día
-- del reinicio.
--
-- No toca los pedidos de la cuenta comprador@demo.ricoymas (las suites
-- dependen de ellos) ni nada de otra app: suma esa cuenta a
-- rym_privado.cuenta_demo y crea rym_privado.sembrar_ext_ventas, que el reinicio de la demo llama después
-- de las demás extensiones (orden alfabético), y la ejecuta una vez.
-- =========================================================================

-- La familia del historial es una cuenta de prueba más: si no, sus pedidos
-- contarían como datos de una persona real y el reinicio de la demo se
-- negaría a correr con la cuenta superadmin@demo.ricoymas (y en la nube no
-- habría otra). No puede entrar: su clave no es un hash válido.
create or replace function rym_privado.cuenta_demo(p_email text) returns boolean
language sql immutable set search_path = '' as $$
  select p_email = any (array['comprador@demo.ricoymas', 'propietario@demo.ricoymas', 'precios@demo.ricoymas',
                              'operador@demo.ricoymas', 'superadmin@demo.ricoymas',
                              'operaciones@demo.ricoymas', 'finanzas@demo.ricoymas', 'repartidor@demo.ricoymas',
                              'familia.rodriguez@demo.ricoymas'])
$$;

-- Inserta una fila de semilla a partir de un JSON con todas sus columnas,
-- salvo las generadas (ref_clave, …), que Postgres calcula.
create or replace function rym_privado.semilla_insertar(p_tabla regclass, p_fila jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_cols text;
begin
  if p_tabla not in ('rym.pedidos'::regclass, 'rym.pagos'::regclass, 'rym.liquidaciones'::regclass) then
    raise exception 'semilla_insertar: tabla no prevista (%)', p_tabla;
  end if;
  select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
  from pg_attribute a
  where a.attrelid = p_tabla and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
  execute format('insert into %s (%s) select %s from jsonb_populate_record(null::%s, $1)', p_tabla, v_cols, v_cols, p_tabla)
  using p_fila;
end $$;

create or replace function rym_privado.sembrar_ext_ventas(p_auditoria boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_comprador constant uuid := 'a0000000-0000-4000-8000-0000000000f1';
  v_hoy timestamptz := date_trunc('day', now()) + interval '14 hours';
  t rym.pedidos;
  g rym.pagos;
  l rym.liquidaciones;
  r record;
  v_sub numeric;
  v_envio numeric;
  v_pago text;
  v_destino jsonb;
  v_casa constant jsonb := jsonb_build_object(
    'nombre', 'Casa de abuela', 'destinatario', 'Rosa Díaz Rodríguez', 'telefono', '+5353456789',
    'telefono_destinatario', '+5353456789', 'telefono_alterno', null,
    'autorizado_nombre', 'Ernesto Díaz Rodríguez', 'autorizado_telefono', '+5355678901',
    'linea', 'Calle San Lázaro #812, bajos', 'entre_calles', 'entre Belascoaín y Gervasio',
    'referencia', 'Puerta verde al lado de la bodega', 'reparto', 'Cayo Hueso', 'parroquia', 'Cayo Hueso',
    'municipio', 'Centro Habana', 'ciudad', 'Centro Habana', 'municipio_id', 'HAB-centro-habana',
    'provincia', 'La Habana', 'estado', 'La Habana', 'provincia_id', 'HAB', 'codigo', '');
  v_tia constant jsonb := jsonb_build_object(
    'nombre', 'Casa de tía Mercedes', 'destinatario', 'Mercedes Rodríguez Paz', 'telefono', '+5352223344',
    'telefono_destinatario', '+5352223344', 'telefono_alterno', '+5378305566',
    'autorizado_nombre', null, 'autorizado_telefono', null,
    'linea', 'Calle 19 #1054, apto 7', 'entre_calles', 'entre 12 y 14',
    'referencia', 'Edificio crema de cuatro pisos', 'reparto', 'Vedado', 'parroquia', 'Vedado',
    'municipio', 'Plaza de la Revolución', 'ciudad', 'Plaza de la Revolución', 'municipio_id', 'HAB-plaza-de-la-revolucion',
    'provincia', 'La Habana', 'estado', 'La Habana', 'provincia_id', 'HAB', 'codigo', '');
begin
  -- plantilla: un pedido cerrado de la semilla base (así no dependemos de
  -- cada columna); sin él (una base a medio sembrar), no se siembra nada
  select * into t from rym.pedidos where id = 'RM-2026-00415';
  if t.id is null then
    return;
  end if;
  select * into g from rym.pagos where id = t.pago_id;
  if g.id is null then
    return;
  end if;

  insert into rym.usuarios (id, email, clave_hash, nombre, rol)
  values (v_comprador, 'familia.rodriguez@demo.ricoymas', '!sin-acceso', 'Yamilé Rodríguez', 'comprador')
  on conflict do nothing;

  for r in
    select * from (values
      -- pedido,          comercio,  hace (días), destino, método,          franja,          líneas [sku, cantidad]
      ('RM-2026-00340', 'SEL-014', 40, 'casa', 'zelle',         '9:00 a 13:00',  '[["RYM-COM-0001",1],["RYM-CAR-0001",1],["RYM-DES-0001",3]]'),
      ('RM-2026-00341', 'SEL-022', 38, 'tia',  'zelle',         '13:00 a 17:00', '[["RYM-EXP-0002",2],["RYM-EXP-0001",2]]'),
      ('RM-2026-00342', 'SEL-014', 35, 'tia',  'tropipay',      '9:00 a 13:00',  '[["RYM-DES-0002",2],["RYM-DES-0001",4],["RYM-LAC-0001",1]]'),
      ('RM-2026-00343', 'SEL-014', 33, 'casa', 'zelle',         '13:00 a 17:00', '[["RYM-COM-0002",1],["RYM-CAF-0001",2],["RYM-LAC-0003",1]]'),
      ('RM-2026-00344', 'SEL-009', 31, 'casa', 'transferencia', '9:00 a 13:00',  '[["RYM-COM-0003",1],["RYM-ASE-0001",1]]'),
      ('RM-2026-00345', 'SEL-014', 28, 'casa', 'zelle',         '9:00 a 13:00',  '[["RYM-COM-0001",1],["RYM-DES-0002",1],["RYM-CAR-0002",2]]'),
      ('RM-2026-00346', 'SEL-014', 25, 'tia',  'zelle',         '17:00 a 20:00', '[["RYM-CAR-0001",1],["RYM-DES-0001",2],["RYM-LAC-0001",1]]'),
      ('RM-2026-00347', 'SEL-022', 23, 'tia',  'tropipay',      '9:00 a 13:00',  '[["RYM-EXP-0002",1],["RYM-EXP-0003",3]]'),
      ('RM-2026-00348', 'SEL-014', 21, 'casa', 'zelle',         '13:00 a 17:00', '[["RYM-COM-0001",2],["RYM-DES-0007",1]]'),
      ('RM-2026-00349', 'SEL-014', 18, 'tia',  'transferencia', '9:00 a 13:00',  '[["RYM-CAR-0001",1],["RYM-DES-0002",2],["RYM-LAC-0003",1],["RYM-DES-0003",4]]'),
      ('RM-2026-00350', 'SEL-009', 16, 'tia',  'zelle',         '13:00 a 17:00', '[["RYM-COM-0003",1],["RYM-LIM-0001",2]]'),
      ('RM-2026-00351', 'SEL-014', 14, 'casa', 'zelle',         '9:00 a 13:00',  '[["RYM-COM-0001",1],["RYM-COM-0002",1],["RYM-DES-0001",2]]'),
      ('RM-2026-00352', 'SEL-022', 12, 'tia',  'zelle',         '9:00 a 13:00',  '[["RYM-EXP-0002",2],["RYM-EXP-0001",1]]'),
      ('RM-2026-00353', 'SEL-014', 10, 'casa', 'tropipay',      '13:00 a 17:00', '[["RYM-CAR-0001",1],["RYM-LAC-0001",1],["RYM-CAF-0001",1],["RYM-DES-0002",1]]')
    ) x(id, seller, dias, destino, metodo, franja, lineas)
    where not exists (select 1 from rym.pedidos p where p.id = x.id)
      and not exists (
        select 1 from jsonb_array_elements(x.lineas::jsonb) e
        where not exists (select 1 from rym.productos p where p.sku = e ->> 0 and p.seller_id = x.seller))
  loop
    select coalesce(sum(p.precio_usd * (e ->> 1)::integer), 0) into v_sub
    from jsonb_array_elements(r.lineas::jsonb) e join rym.productos p on p.sku = e ->> 0;
    v_envio := case when v_sub >= 60 then 0 else 3.50 end;
    v_destino := case when r.destino = 'casa' then v_casa else v_tia end;
    v_pago := 'PAG-2026-9' || right(r.id, 4);

    perform rym_privado.semilla_insertar('rym.pagos', to_jsonb(g) || jsonb_build_object(
      'id', v_pago, 'comprador_id', v_comprador, 'metodo', r.metodo, 'moneda', 'USD', 'tasa', 1,
      'referencia', upper(left(r.metodo, 2)) || '-' || right(r.id, 5) || '17',
      'ref_clave', left(r.metodo, 1) || ':' || upper(left(r.metodo, 2)) || right(r.id, 5) || '17',
      'subtotal_usd', v_sub, 'envio_usd', v_envio, 'total_usd', v_sub + v_envio, 'total_bs', v_sub + v_envio,
      'creado', v_hoy - make_interval(days => r.dias), 'reportado_el', v_hoy - make_interval(days => r.dias),
      'fecha_pago', (v_hoy - make_interval(days => r.dias))::date,
      'verificado_el', v_hoy - make_interval(days => r.dias) + interval '50 minutes',
      'cupon', null, 'comprobante', null, 'observacion', null, 'movimiento_id', null, 'pagador', '{}'::jsonb));

    perform rym_privado.semilla_insertar('rym.pedidos', to_jsonb(t) || jsonb_build_object(
      'id', r.id, 'comprador_id', v_comprador, 'seller_id', r.seller, 'estado', 'cerrado',
      'creado', v_hoy - make_interval(days => r.dias),
      'entregado_el', v_hoy - make_interval(days => r.dias - 2) + interval '4 hours',
      'pago_id', v_pago, 'metodo', initcap(r.metodo), 'franja', r.franja,
      'ref', upper(left(r.metodo, 2)) || '-' || right(r.id, 5) || '17',
      'ref_numero', right(r.id, 5) || '17', 'monto_bs', v_sub + v_envio,
      'destino', v_destino,
      'envio_dir', (v_destino ->> 'linea') || ', ' || (v_destino ->> 'municipio') || ', ' || (v_destino ->> 'provincia'),
      'recibio_quien', 'destinatario', 'recibio_nombre', v_destino ->> 'destinatario',
      'guia', 'RM-GUIA-' || right(r.id, 5), 'costo_envio_usd', v_envio, 'tarifa_usd', 0.60, 'comision_pct', 10,
      'liquidacion', 'liquidado', 'liquidacion_id', null, 'disputa_id', null, 'descuento_usd', 0, 'descuento_rym_usd', 0,
      'credito_usd', 0, 'entrega_estado', null, 'entrega_motivo', null, 'entrega_intentos', 0, 'repartidor_id', null));

    insert into rym.pedido_items (pedido_id, sku, nombre, precio_usd, cant, img)
    select r.id, p.sku, p.nombre, p.precio_usd, (e ->> 1)::integer, p.img
    from jsonb_array_elements(r.lineas::jsonb) with ordinality e(e, n) join rym.productos p on p.sku = e ->> 0
    order by n;
  end loop;

  -- la liquidación quincenal ya pagada a cada comercio por esos pedidos
  select * into l from rym.liquidaciones where id = 'LIQ-2026-008';
  if l.id is null then
    return;
  end if;
  for r in
    select pe.seller_id, array_agg(pe.id order by pe.id) as ids,
           sum(i.bruto) as bruto, sum(i.bruto * pe.comision_pct / 100) as comision, sum(pe.tarifa_usd) as tarifa,
           max(pe.creado) as ultimo, min(pe.creado) as primero
    from rym.pedidos pe
    join (select pedido_id, sum(precio_usd * cant) as bruto from rym.pedido_items group by pedido_id) i on i.pedido_id = pe.id
    where pe.comprador_id = v_comprador and pe.liquidacion_id is null
    group by pe.seller_id
  loop
    perform rym_privado.semilla_insertar('rym.liquidaciones', to_jsonb(l) || jsonb_build_object(
      'id', 'LIQ-2026-9' || right(r.seller_id, 2), 'seller_id', r.seller_id, 'estado', 'pagada', 'ciclo', 'pagada',
      'pedidos', to_jsonb(r.ids),
      'periodo', to_char(r.primero, 'DD/MM/YYYY') || ' – ' || to_char(r.ultimo, 'DD/MM/YYYY'),
      'fecha', (r.ultimo + interval '3 days')::date,
      'bruto_usd', round(r.bruto, 2), 'comision_usd', round(r.comision, 2), 'tarifa_usd', round(r.tarifa, 2),
      'envio_usd', 0, 'ajustes_usd', 0, 'ajuste_ids', '[]'::jsonb,
      'neto_usd', round(r.bruto - r.comision - r.tarifa, 2), 'neto_bs', round(r.bruto - r.comision - r.tarifa, 2),
      'tasa_pago', 1, 'diferencial_bs', 0,
      'preparada_el', r.ultimo + interval '3 days', 'aprobada_el', r.ultimo + interval '3 days',
      'pagada_el', r.ultimo + interval '3 days 2 hours',
      'comprobante', 'CPR-2026-9' || right(r.seller_id, 2), 'referencia_pago', 'TRF-DEMO-9' || right(r.seller_id, 2),
      'comprobante_archivo', null, 'cuenta', null, 'motivo', null));
    update rym.pedidos set liquidacion_id = 'LIQ-2026-9' || right(r.seller_id, 2)
    where id = any (r.ids);
  end loop;
end $$;

revoke all on function rym_privado.semilla_insertar(regclass, jsonb) from public, anon, authenticated;
revoke all on function rym_privado.sembrar_ext_ventas(boolean) from public, anon, authenticated;

-- una vez, para la demo que ya está sembrada (el reinicio la vuelve a llamar)
select rym_privado.sembrar_ext_ventas(false);

notify pgrst, 'reload schema';
