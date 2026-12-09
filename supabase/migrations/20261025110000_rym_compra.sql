-- =============================================================================
-- Rico y Más · Compra: detalles del producto, combos, compra rápida y ofertas
-- =============================================================================
-- Sobre el catálogo y el checkout heredados (solo agrega):
--   1. Detalles del producto que pide el concepto: tipo de envío, marca
--      propia, precio anterior (tachado con su %), tope por pedido, oferta
--      con fecha de fin, envío gratis y contenido neto (precio por kg, lb o
--      litro). Los guarda rym_producto_detalles, aparte de la ficha.
--   2. Categorías visibles u ocultas (las de equipos y ferretería empiezan
--      ocultas) y la imagen del producto con nombre libre (ilustraciones
--      propias de la demo).
--   3. Combos: un combo es un producto (una línea en el carrito y en el
--      pedido) con sus componentes en rym.combo_items, todos del mismo
--      comercio. Su stock es el mínimo que permiten los componentes y todo lo
--      que mueve el stock del combo (reserva, despacho, cancelación,
--      devolución) se aplica a sus componentes en la misma transacción. En
--      el pedido, la línea del combo lleva su desglose (componentes).
--   4. Tope por pedido: el carrito no pasa del tope del producto.
--   5. Compra rápida: más vendidos (última hora, si no hay, el día, la semana
--      o el mes; del municipio y, si no alcanza, de todos), «Añadir lo más
--      vendido» (6 que llegan al municipio), «Comprar de nuevo» un pedido y
--      sugerencias («Completa tu compra» y «También te puede interesar»).
--   6. Ofertas con fecha de fin: al vencer vuelve el precio anterior (tarea
--      diaria). Chips de búsqueda rápida configurables (ajuste).
--   7. rym_cargar lleva a la tienda los campos nuevos del producto.
-- =============================================================================

alter table rym.productos
  add column marca_propia boolean not null default false,
  add column precio_anterior_usd numeric(12,2) check (precio_anterior_usd > 0 and precio_anterior_usd <= 100000),
  add column tope_pedido integer check (tope_pedido between 1 and 99),
  add column oferta_hasta date,
  add column envio_gratis boolean not null default false,
  add column contenido_neto numeric(10,3) check (contenido_neto > 0 and contenido_neto <= 100000),
  add column contenido_unidad text check (contenido_unidad in ('g', 'kg', 'lb', 'oz', 'ml', 'L', 'u')),
  add column es_combo boolean not null default false,
  add column combo_contenido jsonb;

-- La imagen de la demo: una ilustración propia de assets/img (nombre libre).
alter table rym.productos drop constraint productos_img_check;
alter table rym.productos add constraint productos_img_check check (img ~ '^[a-z0-9][a-z0-9-]{2,39}$');

-- Categorías ocultas: siguen existiendo (un producto puede estar en ellas)
-- pero la tienda no las muestra en la navegación.
alter table rym.categorias add column visible boolean not null default true;

-- El desglose de un combo en la línea del pedido (por unidad del combo).
alter table rym.pedido_items add column componentes jsonb;

-- Los detalles del producto (todos opcionales en p_datos: lo que no viene
-- no cambia). El precio anterior tiene que ser mayor que el precio.
create function public.rym_producto_detalles(p_sesion text, p_sku text, p_datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['seller', 'operador', 'superadmin', 'ops']);
  d jsonb := case when jsonb_typeof(p_datos) = 'object' then p_datos else '{}'::jsonb end;
  p rym.productos;
  v_tipo text;
  v_ant numeric;
  v_tope integer;
  v_hasta date;
  v_neto numeric;
  v_unidad text;
begin
  select * into p from rym.productos where sku = p_sku for update;
  if p.sku is null or (yo.rol in ('seller', 'operador') and p.seller_id is distinct from yo.seller_id) then
    raise exception 'Producto % no encontrado.', p_sku;
  end if;
  perform rym_privado.exigir_si_real(yo, rym_privado.seller_real(p.seller_id));
  v_tipo := coalesce(nullif(d ->> 'tipo_envio', ''), p.tipo_envio);
  if v_tipo not in ('regular', 'pesado', 'refrigerado', 'express') then
    raise exception 'Elige el tipo de envío: regular, pesado, refrigerado o express.';
  end if;
  begin
    v_ant := case when d ? 'precio_anterior_usd' then nullif(d ->> 'precio_anterior_usd', '')::numeric else p.precio_anterior_usd end;
    v_tope := case when d ? 'tope_pedido' then nullif(d ->> 'tope_pedido', '')::integer else p.tope_pedido end;
    v_hasta := case when d ? 'oferta_hasta' then nullif(d ->> 'oferta_hasta', '')::date else p.oferta_hasta end;
    v_neto := case when d ? 'contenido_neto' then nullif(d ->> 'contenido_neto', '')::numeric else p.contenido_neto end;
  exception when others then
    raise exception 'Revisa el precio anterior, el tope, la fecha de la oferta o el contenido neto.';
  end;
  v_unidad := case when d ? 'contenido_unidad' then nullif(d ->> 'contenido_unidad', '') else p.contenido_unidad end;
  if v_unidad is not null and v_unidad not in ('g', 'kg', 'lb', 'oz', 'ml', 'L', 'u') then
    raise exception 'La unidad del contenido es g, kg, lb, oz, ml, L o u.';
  end if;
  if (v_neto is null) <> (v_unidad is null) then
    raise exception 'El contenido neto va con su unidad (por ejemplo 1 kg o 425 g).';
  end if;
  if v_neto is not null and (v_neto <= 0 or v_neto > 100000) then
    raise exception 'Revisa el contenido neto.';
  end if;
  if v_ant is not null and v_ant <= p.precio_usd then
    raise exception 'El precio anterior tiene que ser mayor que el precio actual (%).', rym_privado.fmt_usd(p.precio_usd);
  end if;
  if v_ant is not null and v_ant > 100000 then
    raise exception 'El precio anterior es demasiado alto.';
  end if;
  if v_tope is not null and (v_tope < 1 or v_tope > 99) then
    raise exception 'El tope por pedido va de 1 a 99 unidades (o vacío).';
  end if;
  if v_hasta is not null and v_hasta < rym_privado.hoy() then
    raise exception 'La oferta tiene que terminar hoy o después.';
  end if;
  update rym.productos
  set tipo_envio = v_tipo,
      marca_propia = coalesce((d ->> 'marca_propia')::boolean, marca_propia),
      precio_anterior_usd = v_ant, tope_pedido = v_tope, oferta_hasta = v_hasta,
      envio_gratis = coalesce((d ->> 'envio_gratis')::boolean, envio_gratis),
      contenido_neto = v_neto, contenido_unidad = v_unidad,
      actualizado = now()
  where sku = p_sku
  returning * into p;
  perform rym_privado.auditar(yo, 'Detalles del producto', p_sku || ' · ' || v_tipo);
  return jsonb_build_object('sku', p.sku, 'tipo_envio', p.tipo_envio, 'marca_propia', p.marca_propia,
                            'precio_anterior_usd', p.precio_anterior_usd, 'tope_pedido', p.tope_pedido,
                            'oferta_hasta', p.oferta_hasta, 'envio_gratis', p.envio_gratis,
                            'contenido_neto', p.contenido_neto, 'contenido_unidad', p.contenido_unidad);
end $$;

-- ---------------------------------------------------------------------------
-- 3. Combos
-- ---------------------------------------------------------------------------
create table rym.combos (
  sku     text primary key references rym.productos (sku) on delete cascade,
  creado  timestamptz not null default now(),
  por     text
);
alter table rym.combos enable row level security;
revoke all on rym.combos from public, anon, authenticated;

create table rym.combo_items (
  combo_sku text not null references rym.combos (sku) on delete cascade,
  sku       text not null references rym.productos (sku) on delete cascade,
  cant      integer not null check (cant between 1 and 20),
  primary key (combo_sku, sku),
  check (combo_sku <> sku)
);
create index combo_items_sku_idx on rym.combo_items (sku);
alter table rym.combo_items enable row level security;
revoke all on rym.combo_items from public, anon, authenticated;

-- Cuántos combos alcanzan con lo disponible de cada componente (un
-- componente que no está publicado deja el combo sin stock).
create function rym_privado.combo_disponible(p_combo text) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(min(case when p.estado = 'publicado' then greatest(p.stock_fis - p.stock_res, 0) / ci.cant else 0 end), 0)::integer
  from rym.combo_items ci join rym.productos p on p.sku = ci.sku
  where ci.combo_sku = p_combo
$$;

create function rym_privado.combo_contenido(p_combo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('sku', p.sku, 'nombre', p.nombre, 'img', p.img, 'cant', ci.cant, 'precio_usd', p.precio_usd)
                   order by p.nombre, p.sku)
  from rym.combo_items ci join rym.productos p on p.sku = ci.sku
  where ci.combo_sku = p_combo
$$;

-- Recalcula lo que el combo toma de sus componentes: el stock (lo reservado
-- más lo que alcanza), el desglose y el precio anterior (la suma de los
-- componentes, si el combo ahorra). Con la marca rym.combo_sync puesta, el
-- disparador del combo no mueve los componentes.
create function rym_privado.combo_refrescar(p_combo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_antes text := coalesce(current_setting('rym.combo_sync', true), '');
begin
  perform set_config('rym.combo_sync', 'on', true);
  update rym.productos c
  set stock_fis = c.stock_res + rym_privado.combo_disponible(c.sku),
      combo_contenido = rym_privado.combo_contenido(c.sku),
      precio_anterior_usd = (select case when sum(p.precio_usd * ci.cant) > c.precio_usd then sum(p.precio_usd * ci.cant) end
                             from rym.combo_items ci join rym.productos p on p.sku = ci.sku where ci.combo_sku = c.sku)
  where c.sku = p_combo and c.es_combo;
  perform set_config('rym.combo_sync', v_antes, true);
end $$;

-- Después de que algo mueve el stock del combo (la reserva del checkout, el
-- despacho, la cancelación, la devolución: todas trabajan sobre la línea del
-- pedido), lo mismo se aplica a sus componentes. Va en un disparador AFTER:
-- un pedido puede traer el combo y uno de sus componentes suelto, y la misma
-- sentencia los actualiza a los dos. Lo físico solo se mueve cuando sale o
-- vuelve mercancía (despacho, unidad que falta, devolución); un número
-- puesto a mano en el stock del combo no toca nada y se recalcula.
create function rym_privado.combo_despues() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_res integer := new.stock_res - old.stock_res;
  v_fis integer := new.stock_fis - old.stock_fis;
  v_mover integer := 0;
begin
  if coalesce(current_setting('rym.combo_sync', true), '') = 'on' then
    return null;
  end if;
  if (v_fis < 0 and v_fis = v_res) or (v_fis > 0 and v_res = 0 and coalesce(current_setting('rym.stock_tipo', true), '') = '') then
    v_mover := v_fis;
  end if;
  if v_res <> 0 or v_mover <> 0 then
    perform set_config('rym.combo_sync', 'on', true);
    perform set_config('rym.combo_actual', new.sku, true);
    begin
      update rym.productos p
      set stock_fis = p.stock_fis + v_mover * ci.cant, stock_res = p.stock_res + v_res * ci.cant, actualizado = now()
      from rym.combo_items ci
      where ci.combo_sku = new.sku and p.sku = ci.sku;
    exception when check_violation then
      raise exception 'Ya no hay stock suficiente de los productos del combo «%».', new.nombre;
    end;
    perform set_config('rym.combo_actual', '', true);
    perform set_config('rym.combo_sync', '', true);
  end if;
  perform rym_privado.combo_refrescar(new.sku);
  return null;
end $$;

create trigger productos_combo_despues
  after update on rym.productos
  for each row when (old.es_combo and new.es_combo)
  execute function rym_privado.combo_despues();

-- Un componente cambia (stock, estado, precio, nombre, imagen): sus combos se
-- recalculan (menos el que lo está moviendo, que se recalcula al final).
create function rym_privado.combo_componente_despues() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actual text := coalesce(nullif(current_setting('rym.combo_actual', true), ''), '-');
  c text;
begin
  for c in select ci.combo_sku from rym.combo_items ci where ci.sku = new.sku and ci.combo_sku <> v_actual order by ci.combo_sku loop
    perform rym_privado.combo_refrescar(c);
  end loop;
  return null;
end $$;

create trigger productos_combo_componente
  after update of stock_fis, stock_res, estado, precio_usd, nombre, img on rym.productos
  for each row when (not new.es_combo)
  execute function rym_privado.combo_componente_despues();

-- La línea del pedido de un combo lleva su desglose.
create function rym_privado.pedido_item_combo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select case when p.es_combo then (select jsonb_agg(x - 'precio_usd') from jsonb_array_elements(p.combo_contenido) x) end
    into new.componentes
  from rym.productos p where p.sku = new.sku;
  return new;
end $$;

create trigger pedido_items_combo
  before insert on rym.pedido_items
  for each row execute function rym_privado.pedido_item_combo();

-- Arma o cambia un combo: el producto (ya creado con su precio fijo, en la
-- categoría Combos) y sus componentes [{sku, cant}], del mismo comercio,
-- de 2 a 15 productos que no sean combos. Con items vacío deja de ser combo.
create function public.rym_combo_guardar(p_sesion text, p_sku text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['seller', 'operador', 'superadmin', 'ops']);
  p rym.productos;
  x jsonb;
  c rym.productos;
  v_n integer;
begin
  select * into p from rym.productos where sku = p_sku for update;
  if p.sku is null or (yo.rol in ('seller', 'operador') and p.seller_id is distinct from yo.seller_id) then
    raise exception 'Producto % no encontrado.', p_sku;
  end if;
  perform rym_privado.exigir_si_real(yo, rym_privado.seller_real(p.seller_id));
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Envía los productos del combo como una lista.';
  end if;
  v_n := jsonb_array_length(p_items);
  if p.stock_res > 0 then
    raise exception 'El combo tiene pedidos en curso: espera a despacharlos para cambiar lo que trae.';
  end if;
  if v_n = 0 then
    if p.es_combo then
      update rym.productos set es_combo = false, combo_contenido = null, precio_anterior_usd = null, stock_fis = 0, actualizado = now()
      where sku = p_sku;
      delete from rym.combos where sku = p_sku;
      perform rym_privado.auditar(yo, 'Combo deshecho', p_sku);
    end if;
    return jsonb_build_object('sku', p_sku, 'es_combo', false);
  end if;
  if v_n < 2 or v_n > 15 then
    raise exception 'Un combo trae de 2 a 15 productos distintos.';
  end if;
  if exists (select 1 from rym.combo_items where sku = p_sku) then
    raise exception 'Este producto es parte de otro combo: no puede ser un combo.';
  end if;
  insert into rym.combos (sku, por) values (p_sku, yo.nombre) on conflict (sku) do nothing;
  delete from rym.combo_items where combo_sku = p_sku;
  for x in select * from jsonb_array_elements(p_items) loop
    select * into c from rym.productos where sku = x ->> 'sku';
    if c.sku is null or c.seller_id <> p.seller_id then
      raise exception 'El producto % no es de este comercio.', coalesce(x ->> 'sku', '(vacío)');
    end if;
    if c.es_combo or c.sku = p_sku then
      raise exception 'Un combo no puede traer otro combo (%).', c.sku;
    end if;
    if not coalesce((x ->> 'cant') ~ '^[0-9]{1,2}$', false) or (x ->> 'cant')::integer not between 1 and 20 then
      raise exception 'De cada producto van entre 1 y 20 unidades (%).', c.nombre;
    end if;
    insert into rym.combo_items (combo_sku, sku, cant) values (p_sku, c.sku, (x ->> 'cant')::integer)
    on conflict (combo_sku, sku) do update set cant = rym.combo_items.cant + excluded.cant;
  end loop;
  if not p.es_combo then
    perform set_config('rym.combo_sync', 'on', true);
    update rym.productos set es_combo = true, stock_fis = 0, stock_res = 0, actualizado = now() where sku = p_sku;
    perform set_config('rym.combo_sync', '', true);
  end if;
  perform rym_privado.combo_refrescar(p_sku);
  select * into p from rym.productos where sku = p_sku;
  perform rym_privado.auditar(yo, 'Combo guardado', p_sku || ' · ' || (select count(*) from rym.combo_items where combo_sku = p_sku) || ' productos');
  return jsonb_build_object('sku', p.sku, 'es_combo', true, 'contenido', p.combo_contenido, 'precio_usd', p.precio_usd,
                            'precio_anterior_usd', p.precio_anterior_usd, 'disponible', p.stock_fis - p.stock_res);
end $$;

-- ---------------------------------------------------------------------------
-- 4. Tope por pedido: el carrito no pasa del tope del producto
-- ---------------------------------------------------------------------------
-- (se recorta en silencio, como el tope de 10 de la fusión del carrito: la
-- tienda no deja pedir más y muestra el tope)
create function rym_privado.carrito_tope() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tope integer;
begin
  select p.tope_pedido into v_tope from rym.productos p where p.sku = new.sku;
  if v_tope is not null and new.cant > v_tope then
    new.cant := v_tope;
  end if;
  return new;
end $$;

create trigger carrito_items_tope
  before insert or update of cant on rym.carrito_items
  for each row execute function rym_privado.carrito_tope();

-- ---------------------------------------------------------------------------
-- 5. Compra rápida
-- ---------------------------------------------------------------------------
-- ¿Se puede comprar este producto y llega a este municipio? (sin municipio,
-- solo que esté a la venta y con stock)
create function rym_privado.vendible(p rym.productos, m rym.municipios) returns boolean
language sql stable security definer set search_path = '' as $$
  select p.estado = 'publicado' and p.stock_fis - p.stock_res > 0
     and exists (select 1 from rym.sellers s where s.id = p.seller_id and s.estado = 'aprobado')
     and (m.id is null or (rym_privado.cubre(p.seller_id, m, p.tipo_envio)
                           and (rym_privado.zona_entrega(m, p.tipo_envio)).id is not null))
$$;

-- Los más vendidos: de la última hora y, si hay menos de 4, del día, la
-- semana o el mes; primero los pedidos a ese municipio y después los de
-- todos. Sin ventas, los mejor valorados del catálogo. Pública.
create function public.rym_mas_vendidos(p_municipio text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m rym.municipios;
  v_alc text;
  v_h integer;
  v_skus jsonb;
begin
  select * into m from rym.municipios where id = p_municipio;
  foreach v_alc in array array['municipio', 'general'] loop
    continue when v_alc = 'municipio' and m.id is null;
    foreach v_h in array array[1, 24, 168, 720] loop
      select coalesce(jsonb_agg(x.sku order by x.u desc, x.sku), '[]'::jsonb) into v_skus
      from (select i.sku, sum(i.cant) as u
            from rym.pedido_items i
            join rym.pedidos pe on pe.id = i.pedido_id
            join rym.productos p on p.sku = i.sku
            where pe.creado > now() - make_interval(hours => v_h)
              and pe.estado not in ('cancelado', 'reembolsado')
              and (v_alc = 'general' or pe.destino ->> 'municipio_id' = m.id)
              and rym_privado.vendible(p, m)
            group by i.sku
            order by sum(i.cant) desc, i.sku
            limit 12) x;
      if jsonb_array_length(v_skus) >= 4 then
        return jsonb_build_object('horas', v_h, 'alcance', v_alc, 'skus', v_skus);
      end if;
    end loop;
  end loop;
  return jsonb_build_object('horas', null, 'alcance', 'catalogo', 'skus', coalesce((
    select jsonb_agg(x.sku order by x.resenas desc, x.sku) from (
      select p.sku, p.resenas from rym.productos p where rym_privado.vendible(p, m)
      order by p.resenas desc, p.sku limit 12) x), '[]'::jsonb));
end $$;

-- «Añadir lo más vendido»: los 6 primeros que llegan al municipio y no están
-- ya en el carrito, una unidad de cada uno.
create function public.rym_carrito_mas_vendido(p_sesion text, p_municipio text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  m rym.municipios;
  r jsonb;
  v_sku text;
  v_ok text[] := '{}';
begin
  select * into m from rym.municipios where id = p_municipio;
  if m.id is null then
    raise exception 'Elige tu municipio para saber qué llega.';
  end if;
  perform rym_privado.bloquear_usuario(yo.id, 'carrito');
  r := public.rym_mas_vendidos(m.id);
  for v_sku in select x #>> '{}' from jsonb_array_elements(r -> 'skus') x loop
    exit when cardinality(v_ok) >= 6;
    continue when exists (select 1 from rym.carrito_items c where c.usuario_id = yo.id and c.sku = v_sku);
    insert into rym.carrito_items (usuario_id, sku, cant) values (yo.id, v_sku, 1) on conflict do nothing;
    v_ok := v_ok || v_sku;
  end loop;
  return jsonb_build_object('agregados', to_jsonb(v_ok), 'horas', r -> 'horas', 'alcance', r ->> 'alcance');
end $$;

-- «Comprar de nuevo» un pedido: sus líneas al carrito (sumadas a lo que ya
-- hay, hasta lo disponible, el tope y 10); lo que ya no se vende, aparte.
create function public.rym_comprar_de_nuevo(p_sesion text, p_pedido text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  i record;
  v_cant integer;
  v_ok jsonb := '[]'::jsonb;
  v_no jsonb := '[]'::jsonb;
begin
  if not exists (select 1 from rym.pedidos where id = p_pedido and comprador_id = yo.id) then
    raise exception 'No encontramos ese pedido.';
  end if;
  perform rym_privado.bloquear_usuario(yo.id, 'carrito');
  for i in select it.sku, it.nombre, it.cant, p as prod
           from rym.pedido_items it join rym.productos p on p.sku = it.sku
           where it.pedido_id = p_pedido order by it.sku loop
    if not rym_privado.vendible(i.prod, null::rym.municipios) then
      v_no := v_no || jsonb_build_object('sku', i.sku, 'nombre', i.nombre);
      continue;
    end if;
    v_cant := least(10, (i.prod).stock_fis - (i.prod).stock_res,
                    coalesce((i.prod).tope_pedido, 10),
                    i.cant + coalesce((select c.cant from rym.carrito_items c where c.usuario_id = yo.id and c.sku = i.sku), 0));
    insert into rym.carrito_items (usuario_id, sku, cant) values (yo.id, i.sku, v_cant)
    on conflict (usuario_id, sku) do update set cant = excluded.cant;
    v_ok := v_ok || jsonb_build_object('sku', i.sku, 'cant', v_cant);
  end loop;
  return jsonb_build_object('agregados', v_ok, 'no_disponibles', v_no);
end $$;

-- Sugerencias para unos productos (los del carrito o el de la ficha):
--   completa · lo que más se compra en los mismos pedidos;
--   interes  · de las mismas categorías, lo más vendido.
-- Solo lo que se vende y llega al municipio (si se indica). Pública.
create function public.rym_sugerencias(p_skus text[], p_municipio text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m rym.municipios;
  v_skus text[] := (select coalesce(array_agg(distinct y.x), '{}') from (
                      select x from unnest(coalesce(p_skus, '{}')) x where x ~ '^[A-Za-z0-9-]{1,40}$' limit 50) y);
  v_completa jsonb;
  v_interes jsonb;
begin
  select * into m from rym.municipios where id = p_municipio;
  select coalesce(jsonb_agg(x.sku order by x.n desc, x.sku), '[]'::jsonb) into v_completa
  from (select i2.sku, count(*) as n
        from rym.pedido_items i1
        join rym.pedido_items i2 on i2.pedido_id = i1.pedido_id and i2.sku <> all (v_skus)
        join rym.productos p on p.sku = i2.sku
        where i1.sku = any (v_skus) and rym_privado.vendible(p, m)
        group by i2.sku order by count(*) desc, i2.sku limit 6) x;
  select coalesce(jsonb_agg(x.sku order by x.u desc nulls last, x.resenas desc, x.sku), '[]'::jsonb) into v_interes
  from (select p.sku, p.resenas, (select sum(i.cant) from rym.pedido_items i where i.sku = p.sku) as u
        from rym.productos p
        where p.categoria in (select q.categoria from rym.productos q where q.sku = any (v_skus))
          and p.sku <> all (v_skus) and rym_privado.vendible(p, m)
        order by u desc nulls last, p.resenas desc, p.sku limit 8) x;
  return jsonb_build_object('completa', v_completa, 'interes', v_interes);
end $$;

-- ---------------------------------------------------------------------------
-- 6. Ofertas con fecha de fin y chips de búsqueda rápida
-- ---------------------------------------------------------------------------
-- Al vencer la oferta vuelve el precio anterior (si lo hay).
create function rym_privado.tarea_ofertas_vencidas() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  perform rym_privado.contexto_stock(null, null, null, 'Sistema');
  with v as (
    update rym.productos
    set precio_usd = coalesce(precio_anterior_usd, precio_usd), precio_anterior_usd = null, oferta_hasta = null, actualizado = now()
    where oferta_hasta is not null and oferta_hasta < rym_privado.hoy() and not es_combo
    returning sku)
  select count(*) into v_n from v;
  return jsonb_build_object('ofertas_vencidas', v_n);
end $$;

insert into rym.tareas_programadas (tarea, funcion, trabajo, horario, dominio, descripcion, manual, cada_min) values
  ('ofertas_vencidas', 'tarea_ofertas_vencidas', 'rym-ofertas-vencidas', '7 5 * * *', 'Catálogo',
   'Las ofertas cuya fecha de fin ya pasó vuelven al precio anterior.', true, 1440)
on conflict (tarea) do nothing;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform rym_privado.programar_tareas();
  end if;
end $$;

insert into rym.ajustes (clave, valor, tipo, vaciable, publico, descripcion) values
  ('chips_rapidos', '["Huevo", "Pollo", "Arroz", "Aceite", "Café", "Leche", "Frijoles", "Detergente"]', 'array', false, true,
   'Búsquedas rápidas bajo el buscador de la tienda.')
on conflict (clave) do nothing;

insert into rym.ajustes_meta (clave, grupo, etiqueta, ayuda, doble_aprobacion, esquema, orden) values
  ('chips_rapidos', 'Contenido', 'Búsquedas rápidas', 'Palabras que la tienda muestra como atajos bajo el buscador (hasta 12).',
   false, '{"tipo": "array", "max": 12, "etiqueta": "Palabras"}', 16)
on conflict (clave) do nothing;

-- ---------------------------------------------------------------------------
-- 7. La tienda recibe los campos nuevos del producto
-- ---------------------------------------------------------------------------
create function rym_privado.producto_extra_json(p rym.productos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'tipo_envio', p.tipo_envio, 'marca_propia', p.marca_propia,
    'precio_anterior_usd', case when p.es_combo or p.oferta_hasta is null or p.oferta_hasta >= rym_privado.hoy() then p.precio_anterior_usd end,
    'tope_pedido', p.tope_pedido, 'oferta_hasta', p.oferta_hasta, 'envio_gratis', p.envio_gratis,
    'contenido_neto', p.contenido_neto, 'contenido_unidad', p.contenido_unidad,
    'es_combo', p.es_combo, 'combo_contenido', p.combo_contenido)
$$;

-- Desde la de la integración de la ola 2. Cambio: el producto que ve la
-- tienda lleva también los campos de producto_extra_json (tipo de envío,
-- oferta, tope, contenido neto y el desglose del combo). Lo demás, igual.
create or replace function public.rym_cargar(p_sesion text default null, p_huella text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u rym.usuarios := rym_privado.usuario(p_sesion);
  v_uid uuid := u.id;
  v_rol text := u.rol;
  v_seller text := u.seller_id;
  v_admin boolean := coalesce(u.rol in ('superadmin', 'ops', 'finanzas'), false);
  r jsonb;
  v_h text;
  v_recortadas jsonb;
  v_abiertas integer;
  v_demo boolean := coalesce(rym_privado.cuenta_demo(u.email), false);
  v_piso bigint;
begin
  -- a una cuenta de prueba solo le llega lo reciente de la auditoría (lo
  -- suyo y lo del sistema): la búsqueda nunca recorre la tabla entera
  if v_demo and v_rol in ('superadmin', 'finanzas') then
    v_piso := coalesce((select max(id) from rym.auditoria), 0) - 20000;
  end if;
  perform rym_privado.vencer_pagos();

  r := jsonb_build_object(
    'yo', case when v_uid is null then null else rym_privado.perfil_json(u) end,
    'sesion_invalida', p_sesion is not null and v_uid is null,
    'config', (select to_jsonb(c) - 'id' from rym.config c),
    'categorias', coalesce((select jsonb_agg(to_jsonb(c) order by c.orden, c.id) from rym.categorias c where c.padre is null), '[]'::jsonb),
    'catalogo', jsonb_build_object(
      'categorias', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'icono', c.icono, 'padre', c.padre,
                                                                  'orden', c.orden) order by c.orden, c.id)
                              from rym.categorias c), '[]'::jsonb),
      'atributos', coalesce((select jsonb_agg(jsonb_build_object('categoria', a.categoria, 'clave', a.clave, 'nombre', a.nombre,
                                                                 'tipo', a.tipo, 'opciones', to_jsonb(a.opciones), 'unidad', a.unidad,
                                                                 'ayuda', a.ayuda, 'obligatorio', a.obligatorio, 'filtrable', a.filtrable,
                                                                 'orden', a.orden) order by a.categoria, a.orden, a.clave)
                             from rym.categoria_atributos a), '[]'::jsonb)),
    'sellers', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nombre', s.nombre, 'ciudad', s.ciudad, 'estado', s.estado,
                                          'rating', rs.rating, 'resenas', coalesce(rs.resenas, 0), 'desde', s.desde,
                                          'descripcion', s.descripcion, 'kyc_verificado', s.kyc_verificado,
                                          'horario', s.horario, 'politicas', s.politicas,
                                          'logo_url', rym_privado.url_publica(s.logo),
                                          'portada_url', rym_privado.url_publica(s.portada),
                                          -- comercio real ante una cuenta de prueba del equipo: sin acciones (moderación, KYC)
                                          'bloqueado', v_demo and v_admin and rym_privado.seller_real(s.id)) order by s.id)
      from rym.sellers s left join rym_privado.reputacion_sellers() rs on rs.seller_id = s.id
      where s.estado = 'aprobado' or s.id = v_seller or v_admin
         or exists (select 1 from rym.pedidos p where p.seller_id = s.id and p.comprador_id = v_uid)), '[]'::jsonb),
    'productos', coalesce((
      select jsonb_agg(
               case when p.seller_id = v_seller or v_rol = 'superadmin'
                    then (to_jsonb(p) - 'rating' - 'resenas' - 'imagenes' - 'busqueda')
                         || jsonb_build_object('rating', rp.rating, 'resenas', coalesce(rp.resenas, 0),
                                               'imagenes', rym_privado.imagenes_json(p.imagenes))
                    else jsonb_build_object(
                           'sku', p.sku, 'seller_id', p.seller_id, 'nombre', p.nombre, 'marca', p.marca, 'categoria', p.categoria,
                           'precio_usd', p.precio_usd, 'stock_fis', greatest(p.stock_fis - p.stock_res, 0), 'stock_res', 0,
                           'estado', p.estado, 'img', p.img, 'rating', rp.rating, 'resenas', coalesce(rp.resenas, 0),
                           'descripcion', p.descripcion, 'specs', p.specs, 'imagenes', rym_privado.imagenes_json(p.imagenes),
                           'padre_sku', p.padre_sku, 'variantes_por', to_jsonb(p.variantes_por), 'atributos', p.atributos,
                           'condicion', p.condicion, 'garantia_meses', p.garantia_meses, 'garantia_quien', p.garantia_quien,
                           'origen', p.origen, 'contenido_caja', p.contenido_caja, 'peso_kg', p.peso_kg,
                           'largo_cm', p.largo_cm, 'ancho_cm', p.ancho_cm, 'alto_cm', p.alto_cm, 'iva', p.iva)
                         || rym_privado.producto_extra_json(p) end
               order by p.creado desc, p.sku)
      from rym.productos p left join rym_privado.reputacion_productos() rp on rp.sku = p.sku
      where (p.estado = 'publicado'
             and exists (select 1 from rym.sellers s where s.id = p.seller_id and s.estado = 'aprobado'))
         or p.seller_id = v_seller
         or v_rol = 'superadmin'), '[]'::jsonb),
    'mas_vendidos', coalesce((
      select jsonb_agg(x.sku order by x.u desc, x.sku) from (
        select i.sku, sum(i.cant) as u
        from rym.pedido_items i
        join rym.pedidos pe on pe.id = i.pedido_id
        join rym.productos p on p.sku = i.sku and p.estado = 'publicado'
        join rym.sellers s on s.id = p.seller_id and s.estado = 'aprobado'
        where pe.estado in ('por_aceptar', 'preparando', 'listo', 'despachado', 'entregado', 'cerrado')
        group by i.sku order by 2 desc, 1 limit 12) x), '[]'::jsonb)
  );

  if v_uid is not null then
    select coalesce(jsonb_agg(x.cola order by x.cola), '[]'::jsonb) into v_recortadas
    from (select rym_privado.cola(p.estado, p.liquidacion) as cola from rym.pedidos p
          where (p.comprador_id = v_uid
                 or (p.seller_id = v_seller and v_rol in ('seller', 'operador')
                     and p.estado <> 'pago_por_verificar'
                     and not (p.estado = 'cancelado' and p.sla_horas is null))
                 or v_admin)
            and (p.estado in ('pago_por_verificar', 'por_aceptar', 'preparando', 'listo', 'despachado', 'devolucion')
                 or p.liquidacion in ('retenido', 'congelado', 'elegible'))
          group by 1 having count(*) > 500) x;
    select count(*) into v_abiertas from rym.disputas d
    where (d.comprador_id = v_uid or (d.seller_id = v_seller and v_rol = 'seller') or v_rol in ('superadmin', 'ops'))
      and d.estado <> 'resuelta';
    if v_abiertas > 2000 then
      v_recortadas := v_recortadas || '["disputas"]'::jsonb;
    end if;

    r := r || jsonb_build_object(
      'pendientes_truncados', jsonb_array_length(v_recortadas) > 0,
      'colas_recortadas', v_recortadas,
      -- El comercio solo ve pedidos con el pago ya conciliado, y el operador,
      -- sin los datos de dinero ni de reclamos.
      'pedidos', coalesce((
        select jsonb_agg(rym_privado.pedido_lectura_json(u, p, (case when v_rol = 'operador'
                               then to_jsonb(p) - 'comprador_id' - 'liquidacion' - 'liquidacion_id' - 'disputa_id'
                               else to_jsonb(p) - 'comprador_id' end) - 'ref_clave' - 'ref_numero' - 'red' || jsonb_build_object(
                 'mio', p.comprador_id = v_uid,
                 'pedido_items', coalesce((select jsonb_agg(to_jsonb(i) - 'pedido_id' order by i.sku)
                                           from rym.pedido_items i where i.pedido_id = p.id), '[]'::jsonb),
                 'pedido_eventos', coalesce((select jsonb_agg(to_jsonb(e) - 'pedido_id' order by e.fecha, e.id)
                                             from rym.pedido_eventos e
                                             where e.pedido_id = p.id
                                               and (v_rol <> 'operador'
                                                    or e.icono not in ('gavel', 'lock_open', 'undo', 'receipt_long', 'assignment_return'))),
                                            '[]'::jsonb)))
               order by p.creado desc, p.id desc)
        from rym.pedidos p
        where p.id in (
          select w.id from (
            select q.id, row_number() over (partition by rym_privado.cola(q.estado, q.liquidacion) order by q.creado, q.id) as n
            from rym.pedidos q
            where (q.comprador_id = v_uid
                   or (q.seller_id = v_seller and v_rol in ('seller', 'operador')
                       and q.estado <> 'pago_por_verificar'
                       and not (q.estado = 'cancelado' and q.sla_horas is null))
                   or v_admin)
              and (q.estado in ('pago_por_verificar', 'por_aceptar', 'preparando', 'listo', 'despachado', 'devolucion')
                   or q.liquidacion in ('retenido', 'congelado', 'elegible'))) w
          where w.n <= 500
          union all
          select h.id from (
            select q.id from rym.pedidos q
            where (q.comprador_id = v_uid
                   or (q.seller_id = v_seller and v_rol in ('seller', 'operador')
                       and q.estado <> 'pago_por_verificar'
                       and not (q.estado = 'cancelado' and q.sla_horas is null))
                   or v_admin)
              and not (q.estado in ('pago_por_verificar', 'por_aceptar', 'preparando', 'listo', 'despachado', 'devolucion')
                       or coalesce(q.liquidacion in ('retenido', 'congelado', 'elegible'), false))
            order by q.creado desc, q.id desc limit 150) h
          union all
          -- lo más reciente del propio comprador, aunque su cola esté recortada
          select m.id from (
            select q.id from rym.pedidos q
            where q.comprador_id = v_uid
            order by q.creado desc, q.id desc limit 50) m)), '[]'::jsonb),
      -- a una cuenta de prueba del equipo, el reclamo de una persona o un
      -- comercio real llega sin sus textos ni su evidencia (y bloqueado)
      'disputas', coalesce((
        select jsonb_agg(case when v_demo and ((v_admin and (rym_privado.comprador_real(d.comprador_id) or rym_privado.seller_real(d.seller_id)))
                                                 or (v_rol = 'seller' and rym_privado.comprador_real(d.comprador_id)))
                              then (to_jsonb(d) - 'comprador_id' - 'descripcion' - 'evidencia' - 'respuesta_texto' - 'respuesta_evidencia' - 'resolucion_nota')
                                   || jsonb_build_object('mio', false, 'bloqueado', true, 'evidencia', '[]'::jsonb,
                                                         'descripcion', case when v_rol = 'seller'
                                                                             then '(Reclamo de una persona real: el detalle solo lo ve una cuenta real del comercio.)'
                                                                             else '(Reclamo de una persona o un comercio real: el detalle solo lo ve una cuenta real del equipo.)' end)
                              else (to_jsonb(d) - 'comprador_id') || jsonb_build_object('mio', d.comprador_id = v_uid) end
                         order by d.creado desc, d.id desc)
        from (
          (select * from rym.disputas d
           where (d.comprador_id = v_uid or (d.seller_id = v_seller and v_rol = 'seller') or v_rol in ('superadmin', 'ops'))
             and d.estado <> 'resuelta'
           order by d.creado, d.id limit 2000)
          union all
          (select * from rym.disputas d
           where (d.comprador_id = v_uid or (d.seller_id = v_seller and v_rol = 'seller') or v_rol in ('superadmin', 'ops'))
             and d.estado = 'resuelta'
           order by d.creado desc, d.id desc limit 150)) d), '[]'::jsonb),
      'liquidaciones', coalesce((
        select jsonb_agg(to_jsonb(l) order by l.fecha desc, l.id desc)
        from (select * from rym.liquidaciones l
              where (l.seller_id = v_seller and v_rol = 'seller') or v_rol in ('superadmin', 'finanzas')
              order by l.fecha desc, l.id desc limit 200) l), '[]'::jsonb),
      -- Finanzas necesita el RIF para pagar, no las observaciones de cumplimiento.
      -- Con una cuenta de prueba, solo los expedientes de los comercios de prueba.
      'kyc', coalesce((
        select jsonb_agg(case when v_rol = 'finanzas' then to_jsonb(k) - 'observacion' else to_jsonb(k) end order by k.seller_id)
        from rym.sellers_kyc k
        where ((k.seller_id = v_seller and v_rol = 'seller') or v_rol in ('superadmin', 'finanzas'))
          and rym_privado.expediente_visible(u, k.seller_id)), '[]'::jsonb),
      'docs', coalesce((
        select jsonb_agg((to_jsonb(x) - 'archivo_id')
                         || jsonb_build_object('archivo_id', case when x.seller_id = v_seller and v_rol = 'seller' then x.archivo_id end,
                                               'archivo_nombre', a.nombre, 'archivo_tipo', a.tipo, 'archivo_listo', a.id is not null)
                         order by x.seller_id, x.orden)
        from rym.seller_documentos x
        left join rym.archivos a on a.id = x.archivo_id and a.estado = 'listo'
        where ((x.seller_id = v_seller and v_rol = 'seller') or v_rol = 'superadmin')
          and rym_privado.expediente_visible(u, x.seller_id)), '[]'::jsonb),
      'notificaciones', coalesce((
        select jsonb_agg((to_jsonb(n) - 'roles') || jsonb_build_object('leida', exists (
                 select 1 from rym.notificaciones_leidas l where l.notificacion_id = n.id and l.usuario_id = v_uid))
               order by n.fecha desc, n.id desc)
        from (select * from rym.notificaciones n
              where (n.para = 'usr:' || v_uid::text
                     or n.para = 'rol:' || v_rol
                     or (v_seller is not null and n.para = 'seller:' || v_seller))
                and (n.roles is null or v_rol = any (n.roles))
              order by n.fecha desc, n.id desc limit 100) n), '[]'::jsonb),
      'eventos', case when v_rol in ('superadmin', 'finanzas') then coalesce((
        select jsonb_agg(to_jsonb(a) - 'actor_id' order by a.fecha desc, a.id desc)
        from (
          (select * from rym.auditoria a
           where a.accion <> 'Inicio de sesión' and (a.actor_id is null or a.actor ~ '\((superadmin|ops|finanzas)\)$')
             and (not v_demo or (a.id >= v_piso and rym_privado.auditoria_visible(u, a.actor_id)))
           order by a.fecha desc, a.id desc limit 300)
          union all
          (select * from rym.auditoria a
           where a.accion <> 'Inicio de sesión' and not (a.actor_id is null or a.actor ~ '\((superadmin|ops|finanzas)\)$')
             and (not v_demo or (a.id >= v_piso and rym_privado.auditoria_visible(u, a.actor_id)))
           order by a.fecha desc, a.id desc limit 150)
          union all
          (select * from rym.auditoria a where a.accion = 'Inicio de sesión'
             and (not v_demo or (a.id >= v_piso and rym_privado.auditoria_visible(u, a.actor_id)))
           order by a.fecha desc, a.id desc limit 50)) a), '[]'::jsonb)
        else '[]'::jsonb end,
      'direcciones', coalesce((
        select jsonb_agg(to_jsonb(d) - 'usuario_id' order by d.creado, d.id) from rym.direcciones d
        where d.usuario_id = v_uid), '[]'::jsonb),
      'carrito', coalesce((
        select jsonb_agg(jsonb_build_object('sku', c.sku, 'cant', c.cant) order by c.agregado, c.sku) from rym.carrito_items c
        where c.usuario_id = v_uid), '[]'::jsonb),
      'favoritos', case when v_rol = 'comprador' then coalesce((
        select jsonb_agg(jsonb_build_object(
                 'sku', f.sku, 'nombre', p.nombre, 'img', p.img, 'creado', f.creado,
                 'visible', p.estado = 'publicado' and s.estado = 'aprobado',
                 'precio_usd', case when p.estado = 'publicado' and s.estado = 'aprobado' then p.precio_usd end,
                 'imagen', case when p.estado = 'publicado' and s.estado = 'aprobado'
                                then rym_privado.imagenes_json(p.imagenes) -> 0 ->> 'url' end)
               order by f.creado desc, f.sku)
        from rym.favoritos f join rym.productos p on p.sku = f.sku join rym.sellers s on s.id = p.seller_id
        where f.usuario_id = v_uid), '[]'::jsonb) else '[]'::jsonb end,
      'alertas', case when v_rol = 'comprador' then coalesce((
        select jsonb_agg(jsonb_build_object('id', a.id, 'sku', a.sku, 'tipo', a.tipo, 'precio_ref', a.precio_ref, 'creado', a.creado)
                         order by a.creado desc, a.id desc)
        from rym.alertas a where a.usuario_id = v_uid and a.activa), '[]'::jsonb) else '[]'::jsonb end
    );
  end if;

  v_h := md5(r::text);
  if p_huella is not null and p_huella = v_h then
    return jsonb_build_object('sin_cambios', true, 'huella', v_h);
  end if;
  return r || jsonb_build_object('huella', v_h);
end $$;

-- ---------------------------------------------------------------------------
-- 8. Semilla de la demo: la vitrina de Cuba
-- ---------------------------------------------------------------------------
-- Corre justo después de la del catálogo (orden alfabético de
-- sembrar_extensiones: catalogo < catalogo_cuba < comunicacion), así que las
-- subcategorías ya existen y crecimiento y logística ven lo de aquí:
--   · las categorías ocultas (equipos y ferretería);
--   · los productos de equipo y hogar de la semilla base, con su ilustración
--     y su subcategoría;
--   · la comida, la limpieza y el bodegón express (~40 productos en total),
--     con los precios del concepto, ofertas con fecha de fin, marca propia,
--     topes, envío gratis y contenido neto;
--   · los tres combos (precio fijo; el stock sale de sus componentes);
--   · las direcciones y los pedidos sembrados con los datos de Cuba.
-- Todo es inventado: marcas, comercios y personas de demostración.
create function rym_privado.sembrar_ext_catalogo_cuba(p_auditoria boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_hoy date := rym_privado.hoy();
  c record;
  v_destino jsonb;
begin
  update rym.categorias set visible = id not in ('energia', 'electrodomesticos', 'ferreteria')
  where padre is null;

  -- equipo y hogar (semilla base): ilustración y subcategoría
  update rym.productos p
  set img = x.img, categoria = x.cat, tipo_envio = 'regular', imagenes = '[]'::jsonb
  from (values ('SKU-MOT-0832', 'olla-multiuso', 'hogar-cocina'), ('SKU-MOT-0777', 'ventilador', 'hogar'),
               ('SKU-ELE-1045', 'horno', 'hogar-cocina'), ('SKU-MAN-0021', 'cafetera', 'hogar-utensilios'),
               ('SKU-TEC-0301', 'cocina-induccion', 'hogar-cocina'), ('SKU-TEC-0450', 'toallas', 'hogar-textil'),
               ('SKU-TEC-0512', 'olla-presion', 'hogar-utensilios'), ('SKU-HOG-0110', 'licuadora', 'hogar-cocina'),
               ('SKU-HOG-0234', 'juego-ollas', 'hogar-utensilios')) x (sku, img, cat)
  where p.sku = x.sku;

  insert into rym.productos (sku, seller_id, nombre, marca, marca_propia, categoria, precio_usd, precio_anterior_usd, oferta_hasta,
                             stock_fis, estado, img, tipo_envio, tope_pedido, envio_gratis, contenido_neto, contenido_unidad,
                             iva, descripcion, specs)
  select x.sku, x.seller, x.nombre, x.marca, x.propia, x.cat, x.precio, x.antes,
         case when x.dias is not null then v_hoy + x.dias end,
         x.stock, 'publicado', x.img, x.tipo, x.tope, x.gratis, x.neto, x.unidad, 'exento', x.descr, x.specs::jsonb
  from (values
    -- Mercado Familiar: despensa
    ('RYM-DES-0001', 'SEL-014', 'Arroz blanco 1 kg', 'Mercado Familiar', true, 'despensa-granos', 2.90, null::numeric, null::integer, 120, 'arroz', 'regular', 10, false, 1, 'kg',
     'Arroz blanco de grano largo, limpio y listo para cocinar.', '{"Presentación": "1 kg", "Grano": "Largo"}'),
    ('RYM-DES-0002', 'SEL-014', 'Aceite vegetal 1 L', 'Girasol Dorado', false, 'despensa-aceites', 4.50, 4.90, 10, 90, 'aceite', 'regular', 6, false, 1, 'L',
     'Aceite vegetal para freír y cocinar.', '{"Presentación": "1 L"}'),
    ('RYM-DES-0003', 'SEL-014', 'Frijoles negros 425 g', 'Mercado Familiar', true, 'despensa-conservas', 2.50, null, null, 150, 'frijoles', 'regular', null, false, 425, 'g',
     'Frijoles negros cocidos, listos para calentar y servir.', '{"Presentación": "Lata de 425 g"}'),
    ('RYM-DES-0004', 'SEL-014', 'Azúcar refino 1 kg', 'Dulzura', false, 'despensa-aceites', 2.50, null, null, 100, 'azucar', 'regular', null, false, 1, 'kg',
     'Azúcar blanca refinada.', '{"Presentación": "1 kg"}'),
    ('RYM-DES-0005', 'SEL-014', 'Espaguetis 500 g', 'Trigal', false, 'despensa-granos', 1.60, null, null, 80, 'espaguetis', 'regular', null, false, 500, 'g',
     'Pasta de trémola de trigo, cocción en 9 minutos.', '{"Presentación": "500 g"}'),
    ('RYM-DES-0006', 'SEL-014', 'Atún en aceite 170 g', 'Mar Azul', false, 'despensa-conservas', 2.40, 2.90, 6, 60, 'atun', 'regular', null, false, 170, 'g',
     'Lomitos de atún en aceite vegetal.', '{"Presentación": "Lata de 170 g"}'),
    ('RYM-DES-0007', 'SEL-014', 'Saco de arroz 10 kg', 'Mercado Familiar', true, 'despensa-granos', 24.90, null, null, 25, 'saco-arroz', 'pesado', 2, true, 10, 'kg',
     'Saco de arroz blanco para el mes de toda la familia. Envío gratis.', '{"Presentación": "Saco de 10 kg"}'),
    -- Mercado Familiar: lácteos, carnes, frutas, café y bebidas
    ('RYM-LAC-0001', 'SEL-014', 'Huevos frescos (30)', 'Granja Familiar', false, 'lacteos', 8.90, null, null, 40, 'huevos', 'regular', 4, false, 30, 'u',
     'Cartón de 30 huevos frescos de granja.', '{"Presentación": "30 unidades"}'),
    ('RYM-LAC-0002', 'SEL-014', 'Leche entera 1 L', 'Vaquita', false, 'lacteos', 3.20, null, null, 80, 'leche', 'regular', null, false, 1, 'L',
     'Leche entera de larga duración: no necesita frío hasta abrirla.', '{"Presentación": "1 L"}'),
    ('RYM-LAC-0003', 'SEL-014', 'Leche en polvo 1 kg', 'Vaquita', false, 'lacteos', 11.50, 12.90, 12, 35, 'leche-polvo', 'regular', 4, false, 1, 'kg',
     'Leche entera en polvo, rinde 8 litros.', '{"Presentación": "Bolsa de 1 kg"}'),
    ('RYM-LAC-0004', 'SEL-014', 'Queso gouda 1 kg', 'Vaquita', false, 'lacteos', 9.90, null, null, 20, 'queso', 'refrigerado', null, false, 1, 'kg',
     'Queso gouda en pieza, llega refrigerado.', '{"Presentación": "1 kg"}'),
    ('RYM-CAR-0001', 'SEL-014', 'Muslos de pollo 4,5 kg (caja)', 'Granja Familiar', false, 'carnes-pollo', 17.90, 19.90, 5, 30, 'pollo', 'refrigerado', 3, false, 4.5, 'kg',
     'Caja de muslos de pollo congelados, llega en frío.', '{"Presentación": "Caja de 4,5 kg", "Conservación": "Congelado"}'),
    ('RYM-CAR-0002', 'SEL-014', 'Picadillo de pollo 1 kg', 'Granja Familiar', false, 'carnes-pollo', 3.50, null, null, 50, 'picadillo', 'refrigerado', null, false, 1, 'kg',
     'Picadillo de pollo congelado, en paquete de 1 kg.', '{"Presentación": "1 kg", "Conservación": "Congelado"}'),
    ('RYM-CAR-0003', 'SEL-014', 'Lomo de cerdo 1 kg', 'Granja Familiar', false, 'carnes-cerdo', 7.90, null, null, 25, 'cerdo', 'refrigerado', null, false, 1, 'kg',
     'Lomo de cerdo limpio, llega refrigerado.', '{"Presentación": "1 kg", "Conservación": "Refrigerado"}'),
    ('RYM-CAR-0004', 'SEL-014', 'Salchichas 500 g', 'Doña Carmen', false, 'carnes-cerdo', 3.20, null, null, 45, 'salchichas', 'refrigerado', null, false, 500, 'g',
     'Salchichas de cerdo y pollo, paquete de 500 g.', '{"Presentación": "500 g", "Conservación": "Refrigerado"}'),
    ('RYM-FRU-0001', 'SEL-014', 'Papa 5 kg', 'Del Campo', false, 'frutas', 6.90, null, null, 30, 'papa', 'regular', null, false, 5, 'kg',
     'Papa fresca seleccionada, en saco de 5 kg.', '{"Presentación": "5 kg"}'),
    ('RYM-FRU-0002', 'SEL-014', 'Plátano macho 2 kg', 'Del Campo', false, 'frutas', 3.90, null, null, 35, 'platano', 'regular', null, false, 2, 'kg',
     'Plátano macho verde, para tostones o hervido.', '{"Presentación": "2 kg"}'),
    ('RYM-CAF-0001', 'SEL-014', 'Café molido 250 g', 'Cafetal Serrano', false, 'cafe-dulces', 5.50, null, null, 70, 'cafe', 'regular', 6, false, 250, 'g',
     'Café molido de tueste oscuro, para la cafetera de todos los días.', '{"Presentación": "250 g"}'),
    ('RYM-CAF-0002', 'SEL-014', 'Galletas de soda 200 g', 'Crujiente', false, 'cafe-dulces', 2.90, null, null, 90, 'galletas', 'regular', null, false, 200, 'g',
     'Galletas de soda para el desayuno o la merienda.', '{"Presentación": "200 g"}'),
    ('RYM-CAF-0003', 'SEL-014', 'Chocolate en polvo 400 g', 'Cacao Real', false, 'cafe-dulces', 4.20, null, null, 40, 'chocolate', 'regular', null, false, 400, 'g',
     'Chocolate en polvo para preparar con leche.', '{"Presentación": "400 g"}'),
    ('RYM-BEB-0001', 'SEL-014', 'Agua mineral 1,5 L (6)', 'Manantial', false, 'bebidas', 5.40, null, null, 50, 'agua', 'pesado', null, false, 9, 'L',
     'Seis botellas de agua mineral natural de 1,5 L.', '{"Presentación": "6 × 1,5 L"}'),
    ('RYM-BEB-0002', 'SEL-014', 'Refresco de cola 355 ml (24)', 'Cola Tropical', false, 'bebidas', 14.90, null, null, 30, 'refresco-caja', 'pesado', null, false, 8.52, 'L',
     'Caja de 24 latas de refresco de cola.', '{"Presentación": "24 × 355 ml"}'),
    ('RYM-BEB-0003', 'SEL-014', 'Jugo de mango 1 L', 'Huerta Dulce', false, 'bebidas', 2.30, null, null, 60, 'jugo-mango', 'regular', null, false, 1, 'L',
     'Néctar de mango de larga duración.', '{"Presentación": "1 L"}'),
    -- Limpieza y Hogar La Ceiba: todo el país
    ('RYM-LIM-0001', 'SEL-009', 'Detergente en polvo 1 kg', 'Espumita', false, 'limpieza', 3.50, null, null, 100, 'detergente', 'regular', 6, false, 1, 'kg',
     'Detergente en polvo para lavar a mano o en lavadora.', '{"Presentación": "1 kg"}'),
    ('RYM-LIM-0002', 'SEL-009', 'Jabón de lavar (3)', 'Espumita', false, 'limpieza', 2.20, null, null, 120, 'jabon-lavar', 'regular', null, false, 3, 'u',
     'Tres barras de jabón de lavar ropa.', '{"Presentación": "3 barras"}'),
    ('RYM-LIM-0003', 'SEL-009', 'Lavavajillas 750 ml', 'Brillo', false, 'limpieza', 2.60, 2.90, 8, 80, 'lavavajillas', 'regular', null, false, 750, 'ml',
     'Lavavajillas líquido con aroma a limón.', '{"Presentación": "750 ml"}'),
    ('RYM-LIM-0004', 'SEL-009', 'Cloro 1 L', 'Brillo', false, 'limpieza', 1.80, null, null, 90, 'cloro', 'regular', null, false, 1, 'L',
     'Cloro para desinfectar pisos, baños y ropa blanca.', '{"Presentación": "1 L"}'),
    ('RYM-ASE-0001', 'SEL-009', 'Papel higiénico (12)', 'Suavecito', false, 'aseo', 6.90, null, null, 60, 'papel-higienico', 'regular', null, true, 12, 'u',
     'Doce rollos de papel higiénico doble hoja. Envío gratis.', '{"Presentación": "12 rollos"}'),
    ('RYM-ASE-0002', 'SEL-009', 'Jabón de tocador (4)', 'Aroma', false, 'aseo', 3.20, null, null, 80, 'jabon-tocador', 'regular', null, false, 4, 'u',
     'Cuatro jabones de tocador con glicerina.', '{"Presentación": "4 × 90 g"}'),
    ('RYM-ASE-0003', 'SEL-009', 'Pasta dental 100 ml', 'Sonrisa', false, 'aseo', 2.10, null, null, 90, 'pasta-dental', 'regular', null, false, 100, 'ml',
     'Pasta dental con flúor.', '{"Presentación": "100 ml"}'),
    -- Bodegón Express El Vedado: Plaza de la Revolución, en el día
    ('RYM-EXP-0001', 'SEL-022', 'Pan de molde 500 g', 'Panadería del Barrio', false, 'despensa', 2.70, null, null, 25, 'pan', 'express', null, false, 500, 'g',
     'Pan de molde blanco, horneado hoy.', '{"Presentación": "500 g"}'),
    ('RYM-EXP-0002', 'SEL-022', 'Huevos frescos (12)', 'Granja Familiar', false, 'lacteos', 3.90, null, null, 30, 'huevos-12', 'express', null, false, 12, 'u',
     'Una docena de huevos frescos, en el día.', '{"Presentación": "12 unidades"}'),
    ('RYM-EXP-0003', 'SEL-022', 'Refresco de cola 1,5 L', 'Cola Tropical', false, 'bebidas', 2.20, null, null, 40, 'refresco', 'express', null, false, 1.5, 'L',
     'Refresco de cola en botella de 1,5 L.', '{"Presentación": "1,5 L"}')
  ) as x (sku, seller, nombre, marca, propia, cat, precio, antes, dias, stock, img, tipo, tope, gratis, neto, unidad, descr, specs);

  -- los combos: precio fijo; su stock y el «antes» salen de los componentes
  insert into rym.productos (sku, seller_id, nombre, marca, categoria, precio_usd, stock_fis, estado, img, tipo_envio, iva, descripcion)
  values
    ('RYM-COM-0001', 'SEL-014', 'Combo Despensa básica', 'Mercado Familiar', 'combos', 19.90, 0, 'publicado', 'combo-despensa', 'regular', 'exento',
     'Lo básico de la despensa para la semana: arroz, aceite, frijoles, azúcar y espaguetis.'),
    ('RYM-COM-0002', 'SEL-014', 'Combo Desayuno en familia', 'Mercado Familiar', 'combos', 14.90, 0, 'publicado', 'combo-desayuno', 'regular', 'exento',
     'Café, leche y galletas para los desayunos de la familia.'),
    ('RYM-COM-0003', 'SEL-009', 'Combo Limpieza esencial', 'Limpieza y Hogar La Ceiba', 'combos', 12.90, 0, 'publicado', 'combo-limpieza', 'regular', 'exento',
     'Detergente, jabón de lavar, lavavajillas y cloro para la casa.');
  insert into rym.combos (sku, por) values ('RYM-COM-0001', 'Semilla de la demo'), ('RYM-COM-0002', 'Semilla de la demo'),
                                           ('RYM-COM-0003', 'Semilla de la demo');
  insert into rym.combo_items (combo_sku, sku, cant) values
    ('RYM-COM-0001', 'RYM-DES-0001', 3), ('RYM-COM-0001', 'RYM-DES-0002', 1), ('RYM-COM-0001', 'RYM-DES-0003', 2),
    ('RYM-COM-0001', 'RYM-DES-0004', 1), ('RYM-COM-0001', 'RYM-DES-0005', 1),
    ('RYM-COM-0002', 'RYM-CAF-0001', 1), ('RYM-COM-0002', 'RYM-LAC-0002', 2), ('RYM-COM-0002', 'RYM-CAF-0002', 2),
    ('RYM-COM-0003', 'RYM-LIM-0001', 2), ('RYM-COM-0003', 'RYM-LIM-0002', 2), ('RYM-COM-0003', 'RYM-LIM-0003', 1),
    ('RYM-COM-0003', 'RYM-LIM-0004', 1);
  perform set_config('rym.combo_sync', 'on', true);
  update rym.productos set es_combo = true where sku in ('RYM-COM-0001', 'RYM-COM-0002', 'RYM-COM-0003');
  perform set_config('rym.combo_sync', '', true);
  perform rym_privado.combo_refrescar(x) from unnest(array['RYM-COM-0001', 'RYM-COM-0002', 'RYM-COM-0003']) x;

  -- las direcciones de la compradora de la demo, con los datos de Cuba
  update rym.direcciones d
  set provincia_id = x.prov, municipio_id = x.muni, entre_calles = x.entre, reparto = x.reparto,
      telefono_alterno = x.alterno, autorizado_nombre = x.aut, autorizado_telefono = x.aut_tel
  from (values ('d0000000-0000-4000-8000-000000000001'::uuid, 'HAB', 'HAB-plaza-de-la-revolucion', 'entre L y M', 'Vedado',
                '+5378301234', 'Luis Gómez Pérez', '+5354567890'),
               ('d0000000-0000-4000-8000-000000000002'::uuid, 'SCU', 'SCU-santiago-de-cuba', 'entre San Félix y Carnicería', 'Los Hoyos',
                null, null, null)) x (id, prov, muni, entre, reparto, alterno, aut, aut_tel)
  where d.id = x.id;

  -- los pedidos sembrados van a la casa de mamá (Plaza de la Revolución)
  v_destino := jsonb_build_object(
    'nombre', 'Casa de mamá', 'linea', 'Calle 23 #456, apto 3', 'entre_calles', 'entre L y M', 'reparto', 'Vedado', 'parroquia', 'Vedado',
    'municipio', 'Plaza de la Revolución', 'municipio_id', 'HAB-plaza-de-la-revolucion', 'ciudad', 'Plaza de la Revolución',
    'provincia', 'La Habana', 'provincia_id', 'HAB', 'estado', 'La Habana', 'codigo', '',
    'referencia', 'Edificio de fachada azul, frente al parque',
    'destinatario', 'Marta Gómez Pérez', 'telefono_destinatario', '+5352345678', 'telefono', '+5352345678',
    'telefono_alterno', '+5378301234', 'autorizado_nombre', 'Luis Gómez Pérez', 'autorizado_telefono', '+5354567890');
  update rym.pedidos
  set destino = v_destino, tipo_envio = 'regular', franja = '9:00 a 13:00',
      recibio_nombre = case when estado in ('entregado', 'cerrado') then 'Marta Gómez Pérez' end,
      recibio_quien = case when estado in ('entregado', 'cerrado') then 'destinatario' end
  where id in ('RM-2026-00415', 'RM-2026-00422', 'RM-2026-00428', 'RM-2026-00431', 'RM-2026-00433', 'RM-2026-00434');
  update rym.pedido_items i set img = p.img from rym.productos p
  where p.sku = i.sku and i.pedido_id in ('RM-2026-00415', 'RM-2026-00422', 'RM-2026-00428', 'RM-2026-00431', 'RM-2026-00433', 'RM-2026-00434');
end $$;

-- ---------------------------------------------------------------------------
-- Permisos: por firma exacta, solo las nuevas
-- ---------------------------------------------------------------------------
revoke all on function public.rym_producto_detalles(text, text, jsonb) from public;
grant execute on function public.rym_producto_detalles(text, text, jsonb) to anon, authenticated;
revoke all on function public.rym_combo_guardar(text, text, jsonb) from public;
grant execute on function public.rym_combo_guardar(text, text, jsonb) to anon, authenticated;
revoke all on function public.rym_mas_vendidos(text) from public;
grant execute on function public.rym_mas_vendidos(text) to anon, authenticated;
revoke all on function public.rym_carrito_mas_vendido(text, text) from public;
grant execute on function public.rym_carrito_mas_vendido(text, text) to anon, authenticated;
revoke all on function public.rym_comprar_de_nuevo(text, text) from public;
grant execute on function public.rym_comprar_de_nuevo(text, text) to anon, authenticated;
revoke all on function public.rym_sugerencias(text[], text) from public;
grant execute on function public.rym_sugerencias(text[], text) to anon, authenticated;
revoke execute on all functions in schema rym_privado from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Carga inicial: la demo queda como la deja el reinicio (sin datos reales
-- todavía, es la primera vez que se aplica).
-- ---------------------------------------------------------------------------
do $$
begin
  if rym_privado.reinicio_borra_reales() is null then
    truncate rym.notificaciones_leidas, rym.notificaciones, rym.liquidaciones,
             rym.disputas, rym.pedido_eventos, rym.pedido_items, rym.reembolsos, rym.pedidos,
             rym.carrito_items restart identity;
    delete from rym.direcciones d
    where d.usuario_id in (select u.id from rym.usuarios u where rym_privado.cuenta_demo(u.email));
    delete from rym.productos where sku is not null;
    delete from rym.seller_documentos where seller_id is not null;
    delete from rym.sellers_kyc where seller_id is not null;
    perform rym_privado.sembrar(false);
    perform rym_privado.sembrar_extensiones(false);
  end if;
end $$;

notify pgrst, 'reload schema';
