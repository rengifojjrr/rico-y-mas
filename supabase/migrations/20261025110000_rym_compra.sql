-- =============================================================================
-- Rico y Más · Compra: detalles del producto, combos, compra rápida y pagos
-- =============================================================================
-- Sobre el catálogo y el checkout heredados:
--   · detalles del producto que pide el concepto: tipo de envío, marca
--     propia, precio anterior (tachado con su %), tope por pedido y
--     etiquetas (Oferta con fecha de fin, Envío gratis; Express sale del
--     tipo de envío). Los guarda rym_producto_detalles (seller u operador
--     del comercio, Operaciones o superadmin), aparte de la ficha;
--   · el tope por pedido lo respeta el checkout.
-- =============================================================================

alter table rym.productos
  add column marca_propia boolean not null default false,
  add column precio_anterior_usd numeric(12,2) check (precio_anterior_usd > 0 and precio_anterior_usd <= 100000),
  add column tope_pedido integer check (tope_pedido between 1 and 99),
  add column oferta_hasta date,
  add column envio_gratis boolean not null default false;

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
  exception when others then
    raise exception 'Revisa el precio anterior, el tope o la fecha de la oferta.';
  end;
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
      actualizado = now()
  where sku = p_sku
  returning * into p;
  perform rym_privado.auditar(yo, 'Detalles del producto', p_sku || ' · ' || v_tipo);
  return jsonb_build_object('sku', p.sku, 'tipo_envio', p.tipo_envio, 'marca_propia', p.marca_propia,
                            'precio_anterior_usd', p.precio_anterior_usd, 'tope_pedido', p.tope_pedido,
                            'oferta_hasta', p.oferta_hasta, 'envio_gratis', p.envio_gratis);
end $$;

revoke all on function public.rym_producto_detalles(text, text, jsonb) from public;
grant execute on function public.rym_producto_detalles(text, text, jsonb) to anon, authenticated;
