-- =============================================================================
-- Rico y Más — Seguridad: el reparto (puntos 1 y 3 de docs/SEGURIDAD.md)
-- -----------------------------------------------------------------------------
-- 1. del_repartidor: antes, un repartidor sin fila de zona (o con la zona
--    vacía) veía TODOS los pedidos despachados del país, con el destinatario
--    completo. Ahora:
--      · un repartidor real solo ve los pedidos de su zona; sin zona, ninguno;
--      · el repartidor de prueba (su clave es pública) solo ve los pedidos de
--        la demo, nunca los de una persona o un comercio real.
-- 2. rym_direccion_error: el repartidor solo la marca en un pedido en camino
--    (antes, también en uno por aceptar o en preparación: a las 72 horas el
--    pedido se cancelaba sin que nadie hubiera ido a la dirección).
-- 3. rym_repartidor_zona: la zona de un repartidor real solo la cambia una
--    cuenta real con sesión elevada (como las zonas de entrega). Operaciones de
--    prueba sigue pudiendo cambiar la del repartidor de prueba.
-- Solo redefine funciones de Rico y Más con su misma firma (conservan sus
-- permisos).
-- =============================================================================

-- ¿Le toca este pedido a este repartidor? (por su zona; sin zona, ninguno)
create or replace function rym_privado.del_repartidor(p_yo rym.usuarios, v rym.pedidos) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_yo.rol in ('ops', 'superadmin')
      or (p_yo.rol = 'repartidor' and (v.repartidor_id is null or v.repartidor_id = p_yo.id)
          and case
                when rym_privado.cuenta_demo(p_yo.email) then
                  -- el de prueba: solo la demo (y su zona, si Operaciones de prueba le puso una)
                  not rym_privado.pedido_real(v) and coalesce((
                    select (v.destino ->> 'municipio_id') = any (r.municipios)
                        or (v.destino ->> 'provincia_id') = any (r.provincias)
                    from rym.repartidores r where r.usuario_id = p_yo.id), true)
                else
                  coalesce((
                    select (v.destino ->> 'municipio_id') = any (r.municipios)
                        or (v.destino ->> 'provincia_id') = any (r.provincias)
                    from rym.repartidores r where r.usuario_id = p_yo.id), false)
              end)
$$;

-- Dirección con error (Operaciones o el repartidor): el comprador tiene 72
-- horas (ajuste) para corregirla; si no, se cancela con reembolso.
create or replace function public.rym_direccion_error(p_sesion text, p_pedido text, p_detalle text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['repartidor', 'ops', 'superadmin']);
  v rym.pedidos := rym_privado.bloquear_pedido(p_pedido, yo);
  v_detalle text := nullif(left(regexp_replace(btrim(coalesce(p_detalle, '')), '[[:cntrl:]<>]+', ' ', 'g'), 200), '');
  v_horas integer := rym_privado.cuba_numero('horas_direccion', 72)::integer;
begin
  if v.id is null or not rym_privado.del_repartidor(yo, v) then
    raise exception 'Ese pedido no está en tus entregas.';
  end if;
  if v.estado not in ('por_aceptar', 'preparando', 'listo', 'despachado') then
    raise exception 'El pedido % ya no está activo.', p_pedido;
  end if;
  if yo.rol = 'repartidor' and v.estado <> 'despachado' then
    raise exception 'El pedido % todavía no salió: si la dirección está mal, avisa a Operaciones.', p_pedido;
  end if;
  if v.direccion_error_el is not null then
    raise exception 'La dirección del pedido % ya está marcada con error.', p_pedido;
  end if;
  if v_detalle is null or char_length(v_detalle) < 4 then
    raise exception 'Escribe qué está mal en la dirección.';
  end if;
  perform rym_privado.exigir_si_real(yo, rym_privado.pedido_real(v));
  update rym.pedidos set direccion_error_el = now(), direccion_error_detalle = v_detalle where id = p_pedido;
  perform rym_privado.evento(p_pedido, case when yo.rol = 'repartidor' then 'Repartidor' else 'Operaciones' end,
    'Dirección con error: ' || v_detalle || ' · el comprador tiene ' || v_horas || ' horas para corregirla', 'wrong_location');
  perform rym_privado.notificar('usr:' || v.comprador_id,
    'Revisa la dirección de tu pedido ' || p_pedido || ' (' || v_detalle || '): corrígela en ' || v_horas ||
    ' horas o se cancela y te devolvemos el dinero.', 'wrong_location', 'tienda/pedido.html?id=' || p_pedido);
  perform rym_privado.auditar(yo, 'Dirección con error', p_pedido || ' · ' || v_detalle);
end $$;

-- Zona del repartidor (superadmin u Operaciones; la de un repartidor real,
-- con una cuenta real y sesión elevada).
create or replace function public.rym_repartidor_zona(p_sesion text, p_usuario uuid, p_provincias text[], p_municipios text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['superadmin', 'ops']);
  v_email text;
begin
  select email into v_email from rym.usuarios where id = p_usuario and rol = 'repartidor';
  if not found then
    raise exception 'Esa cuenta no es de un repartidor.';
  end if;
  perform rym_privado.exigir_si_real(yo, not rym_privado.cuenta_demo(v_email));
  if exists (select 1 from unnest(coalesce(p_provincias, '{}')) x where not exists (select 1 from rym.provincias p where p.id = x))
     or exists (select 1 from unnest(coalesce(p_municipios, '{}')) x where not exists (select 1 from rym.municipios m where m.id = x)) then
    raise exception 'Alguna provincia o municipio no existe.';
  end if;
  insert into rym.repartidores (usuario_id, provincias, municipios)
  values (p_usuario, coalesce(p_provincias, '{}'), coalesce(p_municipios, '{}'))
  on conflict (usuario_id) do update set provincias = excluded.provincias, municipios = excluded.municipios, actualizado = now();
  perform rym_privado.auditar(yo, 'Zona de repartidor', p_usuario::text);
end $$;
