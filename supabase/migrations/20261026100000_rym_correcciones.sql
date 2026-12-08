-- =========================================================================
-- Rico y Más — Correcciones que encontraron las suites de API adaptadas a Cuba
-- -------------------------------------------------------------------------
-- Solo redefine funciones de rym_privado y public.rym_* (create or replace,
-- mismas firmas: conservan sus permisos) y reconstruye cuatro índices de rym.
-- No toca nada de otra app.
-- =========================================================================

-- 8. Privacidad: el reparto y el equipo ven el destinatario completo solo si
-- ve_comprador lo permite (las cuentas de prueba, de clave pública, no ven
-- el de una persona real). Al redefinirla para Cuba se había perdido.
create or replace function rym_privado.destinatario_visible(p_yo rym.usuarios, v rym.pedidos) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d jsonb := rym_privado.destinatario_pedido(v);
  v_activo boolean := v.estado in ('por_aceptar', 'preparando', 'listo', 'despachado');
  v_caso boolean := v.estado = 'devolucion'
    or exists (select 1 from rym.disputas x where x.pedido_id = v.id and x.estado <> 'resuelta');
  v_carnet text;
begin
  if p_yo.id = v.comprador_id then
    return d || jsonb_build_object('oculto', false);
  end if;
  if p_yo.rol in ('repartidor', 'ops', 'superadmin') and (v_activo or (p_yo.rol <> 'repartidor' and v_caso))
     and rym_privado.ve_comprador(p_yo, v.comprador_id) then
    select carnet into v_carnet from rym_privado.carnets_pedido where pedido_id = v.id;
    return d || jsonb_build_object('oculto', false, 'carnet', rym_privado.carnet_enmascarado(v_carnet));
  end if;
  if p_yo.rol in ('seller', 'operador') and p_yo.seller_id = v.seller_id and v_activo then
    return d || jsonb_build_object('oculto', false);
  end if;
  if p_yo.rol in ('seller', 'operador', 'ops', 'superadmin', 'repartidor') then
    return jsonb_build_object('oculto', true, 'ciudad', d ->> 'municipio', 'estado', d ->> 'provincia',
      'municipio', d ->> 'municipio', 'provincia', d ->> 'provincia',
      'nombre', case when p_yo.rol in ('ops', 'superadmin') then left(d ->> 'nombre', 1) || '•••' end,
      'telefono', case when p_yo.rol in ('ops', 'superadmin') then rym_privado.ocultar(d ->> 'telefono', 4) end);
  end if;
  return null;
end $$;

-- 6. Teléfono para el riesgo: un móvil cubano escrito en formato local (8
-- dígitos) y el mismo con +53 dan la misma clave.
create or replace function rym_privado.riesgo_tel(p text) returns text
language sql immutable set search_path = '' as $$
  select case when char_length(x.d) >= 7
              then case when x.d ~ '^[0-9]{8}$' then '53' || x.d else right(x.d, 10) end end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

-- 10. Documento para el riesgo: el carnet de identidad cubano (11 dígitos),
-- con o sin guiones ni espacios, como lo guarda el perfil.
create or replace function rym_privado.riesgo_doc(p text) returns text
language sql immutable set search_path = '' as $$
  select case when regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') ~ '^[0-9]{11}$'
                   and regexp_replace(coalesce(p, ''), '[0-9[:space:].-]', '', 'g') = ''
              then regexp_replace(p, '[^0-9]', '', 'g')
              else coalesce(rym_privado.documento(p),
                            case when regexp_replace(coalesce(p, ''), '[\s.-]', '', 'g') ~ '^[0-9]{5,9}$'
                                 then 'V-' || regexp_replace(p, '[\s.-]', '', 'g') end) end
$$;

-- 7. Cuenta para la lista negra: como la guarda rym_cuenta_liquidacion_guardar
-- (de 4 a 34 letras o números, en mayúsculas), no solo de 10 a 24 dígitos.
create or replace function rym_privado.valor_lista(p_tipo text, p_valor text) returns text
language sql immutable set search_path = '' as $$
  select case p_tipo
    when 'cedula' then rym_privado.riesgo_doc(p_valor)
    when 'rif' then rym_privado.documento(p_valor)
    when 'telefono' then rym_privado.riesgo_tel(p_valor)
    when 'cuenta' then case when upper(regexp_replace(coalesce(p_valor, ''), '[^0-9A-Za-z]', '', 'g')) ~ '^[0-9A-Z]{4,34}$'
                             and regexp_replace(coalesce(p_valor, ''), '[^0-9A-Za-z]', '', 'g') ~ '[0-9]{4}'
                            then upper(regexp_replace(p_valor, '[^0-9A-Za-z]', '', 'g')) end
    when 'correo' then case when lower(btrim(coalesce(p_valor, ''))) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then lower(btrim(p_valor)) end
  end
$$;

-- Los índices que usan esas dos normalizaciones (todos de rym).
reindex index rym.usuarios_riesgo_tel_crec_idx;
reindex index rym.pagos_riesgo_tel_crec_idx;
reindex index rym.usuarios_riesgo_doc_crec_idx;
reindex index rym.pagos_riesgo_doc_crec_idx;

-- 2. La promesa de entrega suma los días de preparación del comercio a los
-- de la zona (como hacía la de Logística con los del courier).
create or replace function rym_privado.opciones_envio(p_seller text, p_destino jsonb, p_items jsonb, p_todos boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c rym.envio_config := rym_privado.config_envio(p_seller);
  s rym.sellers;
  v_dest jsonb := case when jsonb_typeof(p_destino) = 'object' then p_destino else '{}'::jsonb end;
  m rym.municipios := rym_privado.municipio_destino(v_dest);
  pv rym.provincias;
  v_tipo text := coalesce(nullif(v_dest ->> 'tipo_envio', ''), rym_privado.tipo_envio_items(p_items));
  v_carga jsonb := rym_privado.carga_items(p_items);
  v_sub numeric := (v_carga ->> 'subtotal_usd')::numeric;
  z rym.zonas_entrega;
  k rym.couriers;
  v_ops jsonb := '[]'::jsonb;
  v_motivo text;
  v_gratis boolean := false;
begin
  select * into s from rym.sellers where id = p_seller;
  if s.id is null then
    return jsonb_build_object('opciones', '[]'::jsonb, 'error', 'El comercio no existe.');
  end if;
  select * into pv from rym.provincias where id = m.provincia_id;
  if m.id is null then
    v_motivo := 'Elige el municipio de entrega.';
  elsif not rym_privado.cubre(p_seller, m, v_tipo) then
    v_motivo := s.nombre || ' no llega a ' || m.nombre ||
                case when v_tipo <> 'regular' then ' con envío ' || lower(rym_privado.nombre_tipo_envio(v_tipo)) else '' end || '.';
  else
    z := rym_privado.zona_entrega(m, v_tipo);
    if z.id is null then
      v_motivo := 'Todavía no entregamos ' || case when v_tipo = 'regular' then '' else 'con envío ' || lower(rym_privado.nombre_tipo_envio(v_tipo)) || ' ' end ||
                  'en ' || m.nombre || '.';
    end if;
  end if;
  select * into k from rym.couriers where codigo = 'rym';
  if v_motivo is null and k.codigo is not null then
    -- gratis desde un monto de la zona, o si todo lo del grupo tiene la etiqueta «Envío gratis»
    v_gratis := (z.gratis_desde_usd is not null and v_sub >= z.gratis_desde_usd)
                or coalesce((select bool_and(coalesce((to_jsonb(p) ->> 'envio_gratis')::boolean, false))
                             from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) x
                             join rym.productos p on p.sku = x ->> 'sku'), false);
    v_ops := jsonb_build_array(rym_privado.opcion_envio('rym:' || v_tipo, 'domicilio', k,
      'Entrega a domicilio · ' || rym_privado.nombre_tipo_envio(v_tipo), z.tarifa_usd,
      coalesce(c.dias_preparacion, 1) + z.dias_min, coalesce(c.dias_preparacion, 1) + z.dias_max, false,
      'Entregamos en ' || m.nombre || ', ' || pv.nombre || ' de ' ||
        rym_privado.cuba_numero('hora_inicio', 8)::integer || ':00 a ' || rym_privado.cuba_numero('hora_fin', 20)::integer || ':00',
      v_gratis, false, null, z.ejemplo, coalesce(z.tramo, 'tabla'))
      || jsonb_build_object('tipo_envio', v_tipo, 'zona', z.nombre, 'zona_id', z.id, 'tarifa_ejemplo', z.ejemplo,
                            'gratis_desde_usd', z.gratis_desde_usd));
  end if;

  return jsonb_build_object(
    'seller', p_seller,
    'origen', jsonb_build_object('estado', c.origen_estado, 'ciudad', c.origen_ciudad),
    'destino', jsonb_build_object('estado', pv.nombre, 'provincia', pv.nombre, 'provincia_id', pv.id, 'ciudad', m.nombre,
                                  'municipio', m.nombre, 'municipio_id', m.id, 'estimado', m.id is null),
    'alcance', coalesce(rym_privado.tramo_municipio(m), 'nacional'), 'tramo', rym_privado.tramo_municipio(m),
    'tipo_envio', v_tipo, 'no_llega', v_motivo,
    'peso_kg', round((v_carga ->> 'peso_kg')::numeric, 2), 'subtotal_usd', v_sub,
    'gratis_desde_usd', z.gratis_desde_usd, 'dias_preparacion', coalesce(c.dias_preparacion, 1),
    'delivery_municipios', '[]'::jsonb, 'retiro_tienda', false,
    'vacaciones', case when rym_privado.vacaciones_activas(c) then jsonb_build_object(
                    'hasta', c.vacaciones_hasta, 'mensaje', c.vacaciones_mensaje,
                    'mensaje_compra', rym_privado.mensaje_vacaciones(s.nombre, c)) end,
    'opciones', v_ops);
end $$;

-- 1. En Cuba entrega el reparto de Rico y Más: el comercio puede guardar su
-- configuración sin couriers, delivery propio ni retiro. Textos con provincia
-- y municipio.
create or replace function public.rym_envio_config_guardar(p_sesion text, p_datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['seller']);
  d jsonb := case when jsonb_typeof(p_datos) = 'object' then p_datos else '{}'::jsonb end;
  v_estado text := rym_privado.lugar_estado(d ->> 'origen_estado', array['estado']);
  v_ciudad text := left(btrim(coalesce(d ->> 'origen_ciudad', '')), 60);
  v_couriers text[];
  v_delivery jsonb := '[]'::jsonb;
  x jsonb;
  v_muni text;
  v_muni_estado text;
  v_costo numeric;
  v_dias integer;
  v_prep integer;
  v_gratis numeric;
  v_hasta date;
  v_retiro boolean := coalesce((d ->> 'retiro_tienda')::boolean, false);
  v_dir text := nullif(left(btrim(coalesce(d ->> 'retiro_direccion', '')), 300), '');
  v_vac boolean := coalesce((d ->> 'vacaciones')::boolean, false);
  antes rym.envio_config := rym_privado.config_envio(yo.seller_id);
begin
  if v_estado is null then
    raise exception 'Elige la provincia desde la que envías.';
  end if;
  if char_length(v_ciudad) < 2 then
    raise exception 'Escribe el municipio desde el que envías.';
  end if;
  if jsonb_typeof(d -> 'couriers') is distinct from 'array' then
    raise exception 'Indica los couriers que aceptas.';
  end if;
  select coalesce(array_agg(distinct x2 order by x2), '{}') into v_couriers
  from jsonb_array_elements_text(d -> 'couriers') x2;
  if cardinality(v_couriers) > 10 or exists (select 1 from unnest(v_couriers) c2
       where not exists (select 1 from rym.couriers k where k.codigo = c2 and k.activo and k.tipo = 'courier')) then
    raise exception 'Algún courier no existe o no está activo.';
  end if;
  if jsonb_typeof(coalesce(d -> 'delivery', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(d -> 'delivery', '[]'::jsonb)) > 40 then
    raise exception 'El delivery propio admite hasta 40 municipios.';
  end if;
  for x in select y from jsonb_array_elements(coalesce(d -> 'delivery', '[]'::jsonb)) y loop
    v_muni := left(btrim(coalesce(x ->> 'municipio', '')), 60);
    if char_length(v_muni) < 2 then
      raise exception 'Escribe el municipio de cada zona de delivery.';
    end if;
    begin
      v_costo := round((x ->> 'costo_usd')::numeric, 2);
      v_dias := coalesce((x ->> 'dias')::integer, 1);
    exception when others then
      raise exception 'La tarifa y los días del delivery en % deben ser números.', v_muni;
    end;
    if v_costo is null or v_costo < 0 or v_costo > 100 then
      raise exception 'La tarifa del delivery en % debe estar entre 0 y 100 USD.', v_muni;
    end if;
    if v_dias < 0 or v_dias > 5 then
      raise exception 'El delivery en % debe tardar entre 0 y 5 días hábiles.', v_muni;
    end if;
    -- cada zona lleva su estado (muchos municipios se repiten en varios
    -- estados); sin indicarlo, el de origen del comercio
    v_muni_estado := case when nullif(btrim(coalesce(x ->> 'estado', '')), '') is null then v_estado
                          else rym_privado.lugar_estado(x ->> 'estado', array['estado']) end;
    if v_muni_estado is null then
      raise exception 'Elige de la lista la provincia del delivery en %.', v_muni;
    end if;
    if exists (select 1 from jsonb_array_elements(v_delivery) z
               where rym_privado.lugar_clave(z ->> 'municipio') = rym_privado.lugar_clave(v_muni) and z ->> 'estado' = v_muni_estado) then
      raise exception 'El municipio % (%) está repetido en el delivery.', v_muni, v_muni_estado;
    end if;
    v_delivery := v_delivery || jsonb_build_object('municipio', v_muni, 'costo_usd', v_costo, 'dias', v_dias, 'estado', v_muni_estado);
  end loop;
  if v_retiro and char_length(coalesce(v_dir, '')) < 10 then
    raise exception 'Para el retiro en tienda escribe la dirección del local (al menos 10 caracteres).';
  end if;
  begin
    v_prep := coalesce((d ->> 'dias_preparacion')::integer, 1);
    v_gratis := nullif(round((d ->> 'gratis_desde_usd')::numeric, 2), 0);
    -- la fecha de regreso solo cuenta con el modo vacaciones activado
    v_hasta := case when v_vac then nullif(d ->> 'vacaciones_hasta', '')::date end;
  exception when others then
    raise exception 'Revisa los días de preparación, el monto del envío gratis y la fecha de regreso.';
  end;
  if v_prep < 1 or v_prep > 10 then
    raise exception 'Los días de preparación van de 1 a 10 días hábiles.';
  end if;
  if v_gratis is not null and (v_gratis < 1 or v_gratis > 100000) then
    raise exception 'El envío gratis se ofrece desde 1 hasta 100.000 USD.';
  end if;
  -- unas vacaciones que ya terminaron (se reenvía la fecha guardada, que ya
  -- pasó) se dan por terminadas: el comercio sigue guardando sus cambios
  if v_vac and v_hasta is not null and v_hasta < rym_privado.hoy() and v_hasta = antes.vacaciones_hasta then
    v_vac := false;
    v_hasta := null;
  end if;
  if v_hasta is not null and (v_hasta < rym_privado.hoy() or v_hasta > rym_privado.hoy() + 90) then
    raise exception 'La fecha de regreso de las vacaciones debe estar entre hoy y los próximos 90 días.';
  end if;
  insert into rym.envio_config (seller_id, origen_estado, origen_ciudad, couriers, delivery, retiro_tienda, retiro_direccion,
                                  retiro_horario, gratis_desde_usd, dias_preparacion, cobro_destino, vacaciones, vacaciones_hasta,
                                  vacaciones_mensaje, actualizado, por)
  values (yo.seller_id, v_estado, v_ciudad, v_couriers, v_delivery, v_retiro, v_dir,
          nullif(left(btrim(coalesce(d ->> 'retiro_horario', '')), 120), ''), v_gratis, v_prep,
          coalesce((d ->> 'cobro_destino')::boolean, false), v_vac, case when v_vac then v_hasta end,
          case when v_vac then nullif(left(btrim(coalesce(d ->> 'vacaciones_mensaje', '')), 200), '') end,
          now(), yo.nombre || ' (' || yo.rol || ')')
  on conflict (seller_id) do update set origen_estado = excluded.origen_estado, origen_ciudad = excluded.origen_ciudad,
    couriers = excluded.couriers, delivery = excluded.delivery, retiro_tienda = excluded.retiro_tienda,
    retiro_direccion = excluded.retiro_direccion, retiro_horario = excluded.retiro_horario,
    gratis_desde_usd = excluded.gratis_desde_usd, dias_preparacion = excluded.dias_preparacion,
    cobro_destino = excluded.cobro_destino, vacaciones = excluded.vacaciones, vacaciones_hasta = excluded.vacaciones_hasta,
    vacaciones_mensaje = excluded.vacaciones_mensaje, actualizado = now(), por = excluded.por;
  perform rym_privado.auditar(yo, 'Configuración de envíos', yo.seller_id || ': origen ' || v_ciudad || ' (' || v_estado || '), ' ||
    cardinality(v_couriers) || ' couriers, ' || jsonb_array_length(v_delivery) || ' zonas de delivery, ' || v_prep || ' días de preparación' ||
    case when v_vac and not rym_privado.vacaciones_activas(antes) then ', vacaciones activadas'
         when not v_vac and rym_privado.vacaciones_activas(antes) then ', vacaciones terminadas' else '' end);
  if v_vac and not coalesce(antes.vacaciones, false) then
    perform rym_privado.notificar('rol:ops', 'El comercio ' || yo.seller_id || ' activó el modo vacaciones' ||
      coalesce(' hasta el ' || to_char(v_hasta, 'DD/MM/YYYY'), ''), 'beach_access', 'admin/operaciones.html');
  end if;
  return public.rym_envio_config(p_sesion);
end $$;

-- 3. Devoluciones en Cuba: el repartidor de Rico y Más recoge el producto en
-- la dirección de entrega; no hay agencias ni cobro en destino.
create or replace function rym_privado.devolucion_paga_texto(p_paga text) returns text
language sql immutable set search_path = '' as $$
  select case p_paga
    when 'seller' then 'La recogida la paga el comercio: quien entrega el producto no paga nada al repartidor.'
    when 'rym' then 'La recogida la paga Rico y Más: quien entrega el producto no paga nada al repartidor.'
    else 'La recogida la pagas tú, con la tarifa de envío de la zona.' end
$$;

-- Reconoce también las frases de antes de Cuba al cambiar quién paga.
create or replace function rym_privado.devolucion_pagador(p_pedido text, p_paga text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  dv rym.devoluciones;
  v_nueva text := rym_privado.devolucion_paga_texto(p_paga);
  v_frases text[] := array[rym_privado.devolucion_paga_texto('seller'), rym_privado.devolucion_paga_texto('rym'),
                           rym_privado.devolucion_paga_texto('comprador'),
                           'El envío de vuelta lo paga el comercio: pide «cobro en destino» si la agencia lo ofrece o guarda el recibo.',
                           -- (las frases de antes de Cuba, por si quedan instrucciones con ellas)
                           'El envío de vuelta lo paga el comercio: pide «cobro en destino» si la agencia lo ofrece; si no, pagas tú, guardas el recibo y lo reportas en el expediente del reclamo («Envío de vuelta») para que te lo reintegremos.',
                           'El envío de vuelta lo paga Rico y Más: guarda el recibo y repórtalo en el expediente del reclamo («Envío de vuelta») para que te lo reintegremos.',
                           'El envío de vuelta lo pagas tú.'];
  v_texto text;
  f text;
begin
  if p_paga is null or p_paga not in ('comprador', 'seller', 'rym') then
    raise exception 'Indica quién paga el envío de vuelta (comprador, comercio o Rico y Más).';
  end if;
  select * into dv from rym.devoluciones where pedido_id = p_pedido and estado <> 'cerrada' for update;
  if not found then
    return false;
  end if;
  v_texto := coalesce(dv.instrucciones, '');
  foreach f in array v_frases loop
    if position(f in v_texto) > 0 then
      v_texto := replace(v_texto, f, v_nueva);
      v_nueva := null;
      exit;
    end if;
  end loop;
  if v_nueva is not null then
    v_texto := btrim(v_texto || ' ' || v_nueva);
  end if;
  update rym.devoluciones set paga = p_paga, instrucciones = left(v_texto, 900), actualizado = now() where pedido_id = p_pedido;
  return true;
end $$;

-- 
create or replace function rym_privado.devolucion_crear(p_pedido text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v rym.pedidos;
  d rym.disputas;
  e rym.envios := rym_privado.envio_asegurar(p_pedido);
  c rym.envio_config;
  s rym.sellers;
  k rym.couriers;
  v_paga text;
  v_texto text;
begin
  select * into v from rym.pedidos where id = p_pedido;
  if not found or exists (select 1 from rym.devoluciones where pedido_id = p_pedido and estado <> 'cerrada') then
    return;
  end if;
  select * into d from rym.disputas where id = v.disputa_id;
  select * into s from rym.sellers where id = v.seller_id;
  c := rym_privado.config_envio(v.seller_id);
  -- en Cuba recoge el reparto de Rico y Más; no hay oficinas de courier
  select * into k from rym.couriers where codigo = 'rym';
  v_paga := case when d.motivo in ('Producto dañado', 'Producto incorrecto', 'Faltan piezas o accesorios',
                                   'No coincide con la descripción', 'No llegó') then 'seller' else 'comprador' end;
  v_texto := 'Que quien recibió el pedido tenga el producto empacado, con todos sus accesorios: el repartidor de ' ||
             coalesce(k.nombre, 'Rico y Más') || ' lo recoge en ' ||
             coalesce(nullif(concat_ws(', ', nullif(v.destino ->> 'municipio', ''), nullif(v.destino ->> 'provincia', '')), ''), 'la dirección de entrega') ||
             ' y lo lleva a ' || s.nombre || '. Operaciones coordina el día con esa persona. ' ||
             rym_privado.devolucion_paga_texto(v_paga) ||
             ' Cuando el repartidor se lo lleve, registra aquí la referencia que deja.';
  insert into rym.devoluciones (pedido_id, seller_id, disputa_id, motivo, paga, oficina_id, instrucciones)
  values (v.id, v.seller_id, v.disputa_id, d.motivo, v_paga, null, left(v_texto, 900))
  on conflict (pedido_id) do update set disputa_id = excluded.disputa_id, motivo = excluded.motivo, paga = excluded.paga,
    oficina_id = excluded.oficina_id, instrucciones = excluded.instrucciones, estado = 'instrucciones', courier = null, guia = null,
    enviada_en = null, recibida_en = null, inspeccion = null, inspeccion_nota = null, inspeccion_foto = null,
    inspeccionada_por = null, cerrada_en = null, actualizado = now();
  perform rym_privado.evento(v.id, 'Operaciones', 'Instrucciones de devolución listas: lo recoge ' || coalesce(k.nombre, 'el reparto de Rico y Más') ||
    ' · la recogida la paga ' || case when v_paga = 'seller' then 'el comercio' else 'el comprador' end, 'assignment_return');
end $$;

-- 4. La devolución sale con el reparto de Rico y Más (courier «rym»).
create or replace function public.rym_devolucion_guia(p_sesion text, p_id text, p_courier text, p_guia text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  v rym.pedidos := rym_privado.bloquear_pedido(p_id, yo);
  dv rym.devoluciones;
  k rym.couriers;
  v_guia text := nullif(upper(btrim(coalesce(p_guia, ''))), '');
begin
  if v.estado <> 'devolucion' then
    raise exception 'El pedido % no tiene una devolución en curso.', p_id;
  end if;
  perform rym_privado.devolucion_crear(p_id);
  select * into dv from rym.devoluciones where pedido_id = p_id for update;
  if dv.estado not in ('instrucciones', 'en_transito') then
    raise exception 'La devolución de % ya se recibió.', p_id;
  end if;
  select * into k from rym.couriers where codigo = p_courier and activo and (tipo = 'courier' or codigo = 'rym');
  if not found then
    raise exception 'Elige con quién salió el producto (en Cuba, el reparto de Rico y Más).';
  end if;
  if v_guia is null or v_guia !~ '^[A-Z0-9][A-Z0-9 ./-]{2,39}$' then
    raise exception 'Escribe la referencia que dejó el repartidor (letras, números, espacios y . / -).';
  end if;
  update rym.devoluciones set estado = 'en_transito', courier = k.codigo, guia = v_guia, enviada_en = now(), actualizado = now()
  where pedido_id = p_id;
  perform rym_privado.evento(p_id, 'Comprador', 'Devolución recogida por ' || k.nombre || ' · referencia ' || v_guia, 'assignment_return');
  perform rym_privado.notificar('seller:' || v.seller_id, 'La devolución de ' || p_id || ' salió con ' || k.nombre || ' (referencia ' || v_guia || ')',
    'assignment_return', 'seller/pedido.html?id=' || p_id, array['seller', 'operador']);
  perform rym_privado.notificar('rol:ops', 'Devolución de ' || p_id || ' en tránsito con ' || k.nombre, 'assignment_return', 'admin/pedido.html?id=' || p_id);
  perform rym_privado.auditar(yo, 'Devolución enviada', p_id || ' · ' || k.nombre || ' ' || v_guia);
end $$;

-- 5. La auditoría de una zona guarda el valor anterior y el nuevo.
create or replace function public.rym_zona_entrega_guardar(p_sesion text, p_datos jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['superadmin', 'ops']);
  d jsonb := case when jsonb_typeof(p_datos) = 'object' then p_datos else '{}'::jsonb end;
  v_id bigint := nullif(d ->> 'id', '')::bigint;
  v_nombre text := btrim(coalesce(d ->> 'nombre', ''));
  v_tramo text := nullif(d ->> 'tramo', '');
  v_munis text[];
  v_tipo text := d ->> 'tipo';
  v_dmin integer := (d ->> 'dias_min')::integer;
  v_dmax integer := (d ->> 'dias_max')::integer;
  v_tarifa numeric := (d ->> 'tarifa_usd')::numeric;
  v_gratis numeric := nullif(d ->> 'gratis_desde_usd', '')::numeric;
  antes rym.zonas_entrega;
begin
  perform rym_privado.exigir_si_real(yo, true);
  select coalesce(array_agg(distinct x #>> '{}'), '{}') into v_munis
  from jsonb_array_elements(case when jsonb_typeof(d -> 'municipios') = 'array' then d -> 'municipios' else '[]'::jsonb end) x;
  if char_length(v_nombre) < 2 or char_length(v_nombre) > 80 then
    raise exception 'Ponle un nombre a la zona (entre 2 y 80 caracteres).';
  end if;
  if v_tipo is null or v_tipo not in ('regular', 'pesado', 'refrigerado', 'express') then
    raise exception 'Elige el tipo de envío: regular, pesado, refrigerado o express.';
  end if;
  if (v_tramo is null) = (cardinality(v_munis) = 0) then
    raise exception 'Una zona es de un tramo (tarifa plana) o de una lista de municipios (tabla), no de las dos cosas.';
  end if;
  if exists (select 1 from unnest(v_munis) x where not exists (select 1 from rym.municipios m where m.id = x)) then
    raise exception 'Algún municipio de la lista no existe.';
  end if;
  if v_dmin is null or v_dmax is null or v_dmin < 0 or v_dmax > 45 or v_dmax < v_dmin then
    raise exception 'Revisa los días: el mínimo y el máximo, de 0 a 45.';
  end if;
  if v_tarifa is null or v_tarifa < 0 or v_tarifa > 500 then
    raise exception 'La tarifa va de 0 a 500 USD.';
  end if;
  if v_gratis is not null and (v_gratis <= 0 or v_gratis > 10000) then
    raise exception 'El «gratis desde» va de 0,01 a 10.000 USD (o vacío).';
  end if;
  if v_id is null then
    insert into rym.zonas_entrega (nombre, tramo, municipios, tipo, dias_min, dias_max, tarifa_usd, gratis_desde_usd, activa, por)
    values (v_nombre, v_tramo, v_munis, v_tipo, v_dmin, v_dmax, v_tarifa, v_gratis, coalesce((d ->> 'activa')::boolean, true), yo.nombre)
    returning id into v_id;
  else
    select * into antes from rym.zonas_entrega where id = v_id;
    update rym.zonas_entrega
    set nombre = v_nombre, tramo = v_tramo, municipios = v_munis, tipo = v_tipo, dias_min = v_dmin, dias_max = v_dmax,
        tarifa_usd = v_tarifa, gratis_desde_usd = v_gratis, activa = coalesce((d ->> 'activa')::boolean, activa),
        ejemplo = false, actualizado = now(), por = yo.nombre
    where id = v_id;
    if not found then
      raise exception 'No encontramos esa zona.';
    end if;
  end if;
  -- con el valor anterior y el nuevo de la tarifa, los días y el «gratis desde»
  perform rym_privado.auditar(yo, 'Zona de entrega guardada', v_nombre || ' · ' || v_tipo || ' · tarifa ' ||
    case when antes.id is not null and antes.tarifa_usd is distinct from v_tarifa then rym_privado.fmt_usd(antes.tarifa_usd) || ' → ' else '' end ||
    rym_privado.fmt_usd(v_tarifa) || ' · días ' ||
    case when antes.id is not null and (antes.dias_min, antes.dias_max) is distinct from (v_dmin, v_dmax)
         then antes.dias_min || '–' || antes.dias_max || ' → ' else '' end || v_dmin || '–' || v_dmax ||
    case when antes.id is not null and antes.gratis_desde_usd is distinct from v_gratis
         then ' · gratis desde ' || coalesce(rym_privado.fmt_usd(antes.gratis_desde_usd), 'nunca') || ' → ' || coalesce(rym_privado.fmt_usd(v_gratis), 'nunca')
         else '' end);
  return v_id;
exception
  when unique_violation then
    raise exception 'Ya hay una zona activa para ese tramo y ese tipo de envío.';
  when invalid_text_representation then
    raise exception 'Revisa los números de la zona.';
end $$;

-- 11. La liquidación sale de banco:USD (donde entran los cobros) y el monto
-- no se repite entre paréntesis.
create or replace function public.rym_liquidacion_pagar(p_sesion text, p_id text, p_referencia text, p_comprobante uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_env_retenido numeric;
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['superadmin', 'finanzas']);
  cfg rym.config;
  l rym.liquidaciones;
  c rym.cuentas_liquidacion;
  v_ret text;
  v_ref text := upper(trim(coalesce(p_referencia, '')));
  x rym.pedidos;
  lp jsonb;
  v_dif numeric := 0;
  v_neto_bs numeric;
  u record;
begin
  select * into l from rym.liquidaciones where id = p_id for update;
  if not found then
    raise exception 'Liquidación % no encontrada.', p_id;
  end if;
  if l.ciclo is null or l.ciclo not in ('aprobada', 'fallida') then
    raise exception 'Solo se paga una corrida aprobada (o una que falló).';
  end if;
  perform rym_privado.exigir_si_real(yo, rym_privado.seller_real(l.seller_id));
  -- la corrida del calendario no tiene quien la preparó: la paga otra
  -- persona que quien la aprobó (siempre intervienen dos)
  if not exists (select 1 from rym.liquidacion_eventos e where e.liquidacion_id = l.id and e.accion = 'preparar' and e.usuario_id is not null)
     and exists (select 1 from rym.liquidacion_eventos e where e.liquidacion_id = l.id and e.accion = 'aprobar' and e.usuario_id = yo.id) then
    raise exception 'Esta corrida la preparó el calendario y tú la aprobaste: la paga otra persona.';
  end if;
  v_ret := rym_privado.retencion_seller(l.seller_id);
  if v_ret is not null then
    raise exception 'Los fondos de % están retenidos (%): no se pagan.', l.seller_id, v_ret;
  end if;
  c := rym_privado.cuenta_vigente(l.seller_id);
  if c.id is null then
    raise exception 'El seller no tiene una cuenta de liquidación verificada y vigente.';
  end if;
  if char_length(v_ref) < 4 or char_length(v_ref) > 40 or v_ref !~ '^[A-Z0-9 ./_-]+$' then
    raise exception 'Escribe la referencia de la transferencia (de 4 a 40 letras sin tilde, números, espacios y . / _ -).';
  end if;
  if p_comprobante is not null and not exists (
       select 1 from rym.archivos a where a.id = p_comprobante and a.proposito = 'liquidacion' and a.entidad = l.id and a.estado = 'listo') then
    raise exception 'El comprobante no es válido: súbelo de nuevo en esta corrida.';
  end if;
  select * into cfg from rym.config;
  for x in select * from rym.pedidos where id = any (l.pedidos) order by id loop
    lp := rym_privado.liquidacion_pedido(x);
    v_dif := v_dif + round((lp ->> 'neto')::numeric * (cfg.tasa - x.tasa), 2);
  end loop;
  v_neto_bs := round(l.neto_usd * cfg.tasa, 2);
  update rym.liquidaciones
  set ciclo = 'pagada', estado = 'pagada', pagada_el = now(), fecha = rym_privado.hoy_cuba(), referencia_pago = v_ref,
      comprobante_archivo = p_comprobante, cuenta = rym_privado.cuenta_resumen(c), tasa_pago = cfg.tasa, neto_bs = v_neto_bs,
      diferencial_bs = v_dif, motivo = null
  where id = l.id;
  update rym.pedidos set liquidacion = 'liquidado', liquidacion_id = l.id where id = any (l.pedidos);
  insert into rym.pedido_eventos (pedido_id, actor, texto, icono)
  select unnest(l.pedidos), 'Finanzas', 'Incluido en la liquidación ' || l.id || ' (pagada)', 'receipt_long';
  perform rym_privado.liquidacion_evento(l.id, yo, 'pagar', v_ref);
  perform rym_privado.asentar('comision', l.id, 'Comisión y tarifas de la liquidación ' || l.id, rym_privado.actor(yo),
    jsonb_build_array(jsonb_build_object('cuenta', 'por_pagar_seller', 'seller', l.seller_id, 'debe', l.comision_usd + l.tarifa_usd),
                      jsonb_build_object('cuenta', 'ingreso_comision', 'haber', l.comision_usd + l.tarifa_usd)));
  perform rym_privado.asentar('liquidacion', l.id, 'Liquidación ' || l.id || ' pagada · ref. ' || v_ref, rym_privado.actor(yo),
    jsonb_build_array(jsonb_build_object('cuenta', 'por_pagar_seller', 'seller', l.seller_id, 'debe', l.neto_usd),
                      jsonb_build_object('cuenta', 'banco:USD', 'haber', l.neto_usd)));
  select coalesce(sum(x2.costo_envio_usd), 0) - coalesce(l.envio_usd, 0) into v_env_retenido
  from rym.pedidos x2 where x2.id = any (l.pedidos) and x2.pago_id is not null;
  if v_env_retenido > 0 then
    perform rym_privado.asentar('envio', l.id, 'Envío cobrado que retiene Rico y Más en la liquidación ' || l.id || ' (no va al comercio)',
      rym_privado.actor(yo),
      jsonb_build_array(jsonb_build_object('cuenta', 'por_pagar_seller', 'seller', l.seller_id, 'debe', v_env_retenido),
                        jsonb_build_object('cuenta', 'ingreso_envios', 'haber', v_env_retenido)));
  end if;
  -- todo es en dólares (tasa 1): el diferencial solo se asienta si existiera
  if v_dif <> 0 then
    perform rym_privado.asentar('diferencial', l.id, 'Diferencial cambiario de la liquidación ' || l.id || ' (' || rym_privado.fmt_usd(v_dif) || ')',
      rym_privado.actor(yo),
      jsonb_build_array(jsonb_build_object('cuenta', 'diferencial_cambiario', 'debe', round(v_dif / cfg.tasa, 2)),
                        jsonb_build_object('cuenta', 'banco:USD', 'haber', round(v_dif / cfg.tasa, 2))));
  end if;
  perform rym_privado.notificar('seller:' || l.seller_id,
    'Liquidación ' || l.id || ' pagada: ' || rym_privado.fmt_usd(l.neto_usd) || ' · comprobante ' || l.comprobante,
    'receipt_long', 'seller/finanzas.html');
  for u in select id from rym.usuarios where seller_id = l.seller_id and rol = 'seller' and activo loop
    perform rym_privado.encolar(u.id, 'liquidacion_pagada', jsonb_build_object(
      'liquidacion', l.id, 'monto', rym_privado.fmt_usd(l.neto_usd),
      'comprobante', l.comprobante || ' · ref. ' || v_ref, 'enlace', 'app/seller/finanzas.html'));
  end loop;
  perform rym_privado.auditar(yo, 'Liquidación ejecutada', l.id || ' → ' || l.seller_id || ' · ' || rym_privado.fmt_usd(l.neto_usd) ||
    ' · ref. ' || v_ref);
  return jsonb_build_object('id', l.id, 'ciclo', 'pagada', 'netoUsd', l.neto_usd, 'netoBs', v_neto_bs, 'comprobante', l.comprobante);
end $$;

-- La semilla de pagos asienta las liquidaciones pagadas contra banco:USD.
create or replace function rym_privado.sembrar_ext_pagos(p_auditoria boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cfg rym.config;
  x rym.pedidos;
  t rym.tasas;
  v_pago text;
  v_n integer := 0;
  v_r jsonb;
  v_verif timestamptz;
  v_rif text;
  l rym.liquidaciones;
  v_iva_pct numeric := rym_privado.numero(coalesce(rym_privado.ajuste('impuestos'), '{}'::jsonb) -> 'iva_pct', 16);
  v_iva numeric;
  v_exento numeric;
begin
  perform set_config('rym.reinicio_libro', 'si', true);
  delete from rym.asiento_lineas where id is not null;
  delete from rym.asientos where id is not null;
  delete from rym.cierres where fecha is not null;
  delete from rym.movimientos_banco where id is not null;
  delete from rym.importaciones_banco where id is not null;
  delete from rym.reembolso_eventos where id is not null;
  delete from rym.reembolso_destinos where reembolso_id is not null;
  delete from rym.salida where plantilla = 'cuenta_liquidacion';
  delete from rym.liquidacion_eventos where id is not null;
  delete from rym.ajustes_seller where id is not null;
  delete from rym.retenciones where seller_id is not null;
  delete from rym.creditos where id is not null;
  delete from rym.cuentas_liquidacion where id is not null;
  delete from rym.pago_eventos where id is not null;
  update rym.pedidos set pago_id = null where pago_id is not null;
  delete from rym.pagos where id is not null;

  -- la tasa vigente del historial (la semilla base vuelve a la de la demo)
  select * into t from rym.tasas where estado = 'aplicada' order by aplicada_el desc nulls last, id desc limit 1;
  if found then
    update rym.config set tasa = t.valor where id;
  end if;
  select * into cfg from rym.config;

  for x in select * from rym.pedidos where pago_id is null order by creado, id loop
    v_n := v_n + 1;
    v_pago := 'PAG-' || to_char(x.creado at time zone 'America/Havana', 'YYYY') || '-' || rym_privado.folio(v_n, 5);
    v_r := rym_privado.referencia_pago(coalesce((select m.id from rym.metodos_pago m where m.nombre = x.metodo), 'zelle'), x.ref);
    v_verif := case when x.estado = 'pago_por_verificar' then null else x.creado + interval '50 minutes' end;
    -- IVA incluido (informativo) y exento, como en el checkout
    select coalesce(sum(i.precio_usd * i.cant) filter (where rym_privado.iva_exento(i.sku)), 0),
           round(coalesce(sum(i.precio_usd * i.cant) filter (where not rym_privado.iva_exento(i.sku)), 0) * v_iva_pct / (100 + v_iva_pct), 2)
      into v_exento, v_iva
    from rym.pedido_items i where i.pedido_id = x.id;
    insert into rym.pagos (id, comprador_id, metodo, moneda, estado, subtotal_usd, envio_usd, iva_usd, total_usd, tasa, total_bs,
                             referencia, ref_clave, fecha_pago, creado, reportado_el, verificado_el, verificado_por)
    values (v_pago, x.comprador_id, coalesce((select m.id from rym.metodos_pago m where m.nombre = x.metodo), 'zelle'), 'USD',
            case when v_verif is null then 'reportado' else 'verificado' end,
            rym_privado.bruto_pedido(x.id), x.costo_envio_usd, v_iva, rym_privado.bruto_pedido(x.id) + x.costo_envio_usd, x.tasa,
            round((rym_privado.bruto_pedido(x.id) + x.costo_envio_usd) * x.tasa, 2),
            x.ref, v_r ->> 'clave', (x.creado at time zone 'America/Havana')::date, x.creado, x.creado, v_verif,
            case when v_verif is not null then 'Rosa Blanco (finanzas)' end);
    update rym.pedidos
    set pago_id = v_pago, monto_bs = round((rym_privado.bruto_pedido(x.id) + x.costo_envio_usd) * x.tasa, 2),
        comision_pct = cfg.comision_pct, tarifa_usd = cfg.tarifa_fija_usd, iva_usd = v_iva, exento_usd = v_exento
    where id = x.id;
    insert into rym.pago_eventos (pago_id, fecha, actor, texto, icono) values
      (v_pago, x.creado, 'María González', 'Pago registrado con la referencia ' || x.ref, 'shopping_cart');
    if v_verif is not null then
      insert into rym.pago_eventos (pago_id, fecha, actor, texto, icono) values (v_pago, v_verif, 'Finanzas', 'Pago verificado · cotejado en el banco', 'fact_check');
      perform rym_privado.asentar_pago(v_pago, 'Rosa Blanco (finanzas)');
      update rym.asientos set fecha = v_verif where referencia = v_pago;
    end if;
  end loop;
  perform setval('rym_privado.seq_pago', greatest(v_n, 1), v_n > 0);

  -- la liquidación sembrada (anterior a la regla de envío al seller): pagada
  for l in select * from rym.liquidaciones where ciclo is null order by id loop
    update rym.liquidaciones
    set ciclo = 'pagada', tasa_pago = 1, neto_bs = l.neto_usd, diferencial_bs = 0,
        referencia_pago = 'TRF-DEMO-' || right(l.id, 3), preparada_el = l.fecha::timestamptz, aprobada_el = l.fecha::timestamptz,
        pagada_el = l.fecha::timestamptz + interval '13 hours'
    where id = l.id;
    perform rym_privado.asentar('comision', l.id, 'Comisión y tarifas de la liquidación ' || l.id, 'Rosa Blanco (finanzas)',
      jsonb_build_array(jsonb_build_object('cuenta', 'por_pagar_seller', 'seller', l.seller_id, 'debe', l.comision_usd + l.tarifa_usd),
                        jsonb_build_object('cuenta', 'ingreso_comision', 'haber', l.comision_usd + l.tarifa_usd)));
    perform rym_privado.asentar('liquidacion', l.id, 'Liquidación ' || l.id || ' pagada', 'Rosa Blanco (finanzas)',
      jsonb_build_array(jsonb_build_object('cuenta', 'por_pagar_seller', 'seller', l.seller_id, 'debe', l.neto_usd),
                        jsonb_build_object('cuenta', 'banco:USD', 'haber', l.neto_usd)));
    update rym.asientos set fecha = l.fecha::timestamptz + interval '13 hours' where referencia = l.id;
    insert into rym.liquidacion_eventos (liquidacion_id, actor, accion, nota, fecha) values
      (l.id, 'Rosa Blanco (finanzas)', 'pagar', 'TRF-DEMO-' || right(l.id, 3), l.fecha::timestamptz + interval '13 hours');
    -- el envío de sus pedidos no se incluyó: queda a favor del comercio
    insert into rym.ajustes_seller (seller_id, monto_usd, motivo, por)
    select l.seller_id, sum(p.costo_envio_usd), 'Envío de ' || string_agg(p.id, ', ') || ' (liquidado en ' || l.id || ' antes de la regla de envío al seller)', 'Sistema'
    from rym.pedidos p where p.id = any (l.pedidos) and p.costo_envio_usd > 0
    having sum(p.costo_envio_usd) > 0;
  end loop;

  -- cuentas de liquidación ficticias de los sellers homologados de la semilla
  for v_rif, v_pago in select rym_privado.documento(k.rif), k.seller_id from rym.sellers_kyc k
                       join rym.sellers s on s.id = k.seller_id
                       where k.seller_id in ('SEL-014', 'SEL-009') and rym_privado.documento(k.rif) is not null loop
    insert into rym.cuentas_liquidacion (seller_id, tipo, banco, titular, rif, numero, tipo_cuenta, estado, vigente_desde,
                                           ficticia, creado, creado_por, verificada_por, verificada_el)
    values (v_pago, 'cuenta', '0101',
            (select nombre from rym.sellers where id = v_pago), v_rif,
            case v_pago when 'SEL-014' then 'ACH0000000000014' else 'ACH0000000000009' end, 'corriente', 'verificada',
            '2026-03-02 09:00-04', true, '2026-03-01 09:00-04', 'Semilla de la demo (cuenta ficticia)', 'Rosa Blanco (finanzas)', '2026-03-02 09:00-04');
  end loop;
  perform set_config('rym.reinicio_libro', '', true);
end $$;

-- 9. Rico y Más cobra en dólares (tasa 1): la tarea de la tasa del BCV queda
-- sin efecto (ya no consulta ninguna fuente externa) y el panel Sistema no la
-- cuenta como «sin catálogo». No se borra: las migraciones solo agregan.
create or replace function rym_privado.tarea_tasa_procesar() returns integer
language sql stable set search_path = '' as $$
  select 0
$$;

create or replace function rym_privado.tarea_tasa() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('procesadas', 0, 'solicitud', null,
                            'motivo', 'Rico y Más cobra en dólares: no hay tasa que actualizar')
$$;

-- 
create or replace function public.rym_sistema(p_sesion text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir_rol(p_sesion, array['superadmin']);
  v_detalle boolean := not coalesce(rym_privado.cuenta_demo(yo.email), false);
  v_cron boolean := to_regclass('cron.job') is not null;
  v_trabajos jsonb := '{}'::jsonb;
  v_cron_error text;
  v_tareas jsonb;
  v_tasa jsonb;
  v_storage jsonb := null;
  v_sin_catalogo jsonb;
  v_otros jsonb := '[]'::jsonb;
begin
  if v_cron then
    begin
      execute $q$
        with j as (select jobid, jobname, schedule, command, active from cron.job where jobname like 'rym-%'),
             d as (select distinct on (x.jobid) x.jobid, x.status, x.start_time, x.end_time, x.return_message
                   from cron.job_run_details x
                   where x.jobid in (select jobid from j) and x.start_time > now() - interval '3 days'
                   order by x.jobid, x.runid desc)
        select coalesce(jsonb_object_agg(j.jobname, jsonb_build_object(
                 'horario', j.schedule, 'orden', left(j.command, 200), 'activa', j.active,
                 'envuelta', j.command ~ '^select rym_privado\.correr_tarea\(',
                 'ultima', case when d.jobid is not null then jsonb_build_object('estado', d.status, 'inicio', d.start_time,
                                 'fin', d.end_time,
                                 'mensaje', case when $1 then rym_privado.texto_error(d.return_message, 300) end) end)), '{}'::jsonb)
        from j left join d on d.jobid = j.jobid$q$ into v_trabajos using v_detalle;
    exception when others then
      v_cron_error := rym_privado.texto_error(sqlerrm, 200);
      v_trabajos := '{}'::jsonb;
    end;
  end if;

  select coalesce(jsonb_agg(x.j order by x.dominio, x.tarea), '[]'::jsonb) into v_tareas
  from (
    select t.tarea, t.dominio, jsonb_build_object(
      'tarea', t.tarea, 'funcion', t.funcion, 'dominio', t.dominio, 'descripcion', t.descripcion, 'manual', t.manual,
      'trabajo', t.trabajo, 'cada_min', t.cada_min,
      'horario', coalesce(v_trabajos -> t.trabajo ->> 'horario', t.horario),
      'programada', t.trabajo is not null and v_trabajos ? t.trabajo,
      'cron', v_trabajos -> t.trabajo,
      'existe', rym_privado.es_tarea_invocable(t.funcion),
      'ultima', (select jsonb_build_object('inicio', e.inicio, 'fin', e.fin, 'ok', e.ok, 'origen', e.origen,
                                           'por', case when v_detalle or e.por is null
                                                            or exists (select 1 from rym.usuarios x
                                                                       where x.id = e.por_id and rym_privado.cuenta_demo(x.email))
                                                       then e.por else 'Equipo de Rico y Más' end,
                                           'resultado', case when v_detalle then e.resultado end,
                                           'error', case when v_detalle then e.error end,
                                           'ms', round(extract(epoch from e.fin - e.inicio) * 1000))
                 from rym.tareas_ejecuciones e where e.tarea = t.tarea order by e.inicio desc, e.id desc limit 1),
      'ultima_buena', (select max(e.fin) from rym.tareas_ejecuciones e where e.tarea = t.tarea and e.ok),
      'corridas_24h', (select count(*) from rym.tareas_ejecuciones e where e.tarea = t.tarea and e.inicio > now() - interval '24 hours'),
      'errores_24h', (select count(*) from rym.tareas_ejecuciones e where e.tarea = t.tarea and not e.ok and e.inicio > now() - interval '24 hours'),
      'estado', case
        when not rym_privado.es_tarea_invocable(t.funcion) then 'falta_funcion'
        when (select not e.ok from rym.tareas_ejecuciones e where e.tarea = t.tarea order by e.inicio desc, e.id desc limit 1) then 'error'
        when t.trabajo is null then 'externa'
        when not v_cron then 'sin_pg_cron'
        when not (v_trabajos ? t.trabajo) then 'sin_programar'
        when not coalesce((v_trabajos -> t.trabajo ->> 'activa')::boolean, true) then 'pausada'
        when not coalesce((v_trabajos -> t.trabajo ->> 'envuelta')::boolean, false) then 'sin_registro'
        when t.cada_min is not null
             and coalesce((select max(e.fin) from rym.tareas_ejecuciones e where e.tarea = t.tarea and e.ok), t.creado)
                 < now() - make_interval(mins => t.cada_min * 2 + 10) then 'atrasada'
        else 'al_dia' end) as j
    from rym.tareas_programadas t
  ) x;

  -- funciones tarea_* que nadie catalogó (de un dominio nuevo): las que se
  -- pueden correr sin argumentos, como las corre el envoltorio
  select coalesce(jsonb_agg(p.proname order by p.proname), '[]'::jsonb) into v_sin_catalogo
  from (select distinct p.proname::text as proname from pg_catalog.pg_proc p
        where p.pronamespace = 'rym_privado'::regnamespace and p.proname like 'tarea\_%'
          and p.prokind = 'f' and p.pronargs = p.pronargdefaults
          and p.proname not in (select funcion from rym.tareas_programadas)
          -- retiradas (la tasa del BCV no existe en Rico y Más)
          and p.proname not in ('tarea_tasa', 'tarea_tasa_procesar')) p;
  -- trabajos «rym-*» que no son de ninguna tarea del catálogo
  select coalesce(jsonb_agg(jsonb_build_object('trabajo', k, 'horario', v_trabajos -> k ->> 'horario', 'orden', v_trabajos -> k ->> 'orden')
                            order by k), '[]'::jsonb) into v_otros
  from jsonb_object_keys(v_trabajos) k
  where k not in (select trabajo from rym.tareas_programadas where trabajo is not null);

  begin
    v_tasa := public.rym_tasa_vigente();
  exception when others then
    v_tasa := null;
  end;

  if to_regclass('storage.objects') is not null then
    begin
      select coalesce(jsonb_agg(jsonb_build_object('bucket', s.bucket_id, 'objetos', s.n, 'bytes', s.b) order by s.bucket_id), '[]'::jsonb)
      into v_storage
      from (select o.bucket_id, count(*) as n, coalesce(sum((o.metadata ->> 'size')::bigint), 0) as b
            from storage.objects o where o.bucket_id = any (rym_privado.buckets_rym()) group by o.bucket_id) s;
    exception when others then
      v_storage := null;
    end;
  end if;

  return jsonb_build_object(
    'hora', now(),
    'detalle', v_detalle,
    'extensiones', jsonb_build_object('pg_cron', exists (select 1 from pg_extension where extname = 'pg_cron') or v_cron,
                                      'pg_net', exists (select 1 from pg_extension where extname = 'pg_net'),
                                      'cron_error', v_cron_error,
                                      'funciones_url', nullif(btrim(coalesce(rym_privado.ajuste('funciones_url') #>> '{}', '')), '') is not null),
    'tareas', v_tareas,
    'sin_catalogo', v_sin_catalogo,
    'otros_trabajos', v_otros,
    'tasa', v_tasa,
    'bandeja', jsonb_build_object(
      'por_estado', (select coalesce(jsonb_object_agg(s.estado, s.n), '{}'::jsonb)
                     from (select estado, count(*) as n from rym.salida group by estado) s),
      'pendientes_por_canal', (select coalesce(jsonb_object_agg(s.canal, s.n), '{}'::jsonb)
                               from (select canal, count(*) as n from rym.salida where estado in ('pendiente', 'manual', 'fallido') group by canal) s),
      'mas_antiguo', (select min(creado) from rym.salida where estado in ('pendiente', 'manual', 'fallido'))),
    'errores', jsonb_build_object(
      'distintos_24h', (select count(*) from rym.errores_cliente where ultimo > now() - interval '24 hours'),
      'veces', (select coalesce(sum(veces), 0) from rym.errores_cliente where ultimo > now() - interval '24 hours'),
      'por_tipo', (select coalesce(jsonb_object_agg(x.tipo, x.veces), '{}'::jsonb)
                   from (select tipo, sum(veces) as veces from rym.errores_cliente
                         where ultimo > now() - interval '24 hours' group by tipo) x),
      'recientes', case when v_detalle then
                     (select coalesce(jsonb_agg(to_jsonb(e) - 'huella' order by e.ultimo desc), '[]'::jsonb)
                      from (select * from rym.errores_cliente order by ultimo desc limit 40) e)
                   else '[]'::jsonb end,
      'tareas', (select coalesce(jsonb_agg(jsonb_build_object('tarea', e.tarea, 'inicio', e.inicio, 'origen', e.origen,
                                                              'error', case when v_detalle then e.error end)
                                           order by e.inicio desc), '[]'::jsonb)
                 from (select * from rym.tareas_ejecuciones where not ok order by inicio desc limit 10) e)),
    'almacenamiento', jsonb_build_object(
      'archivos', (select coalesce(jsonb_agg(jsonb_build_object('proposito', a.proposito, 'estado', a.estado, 'archivos', a.n, 'bytes', a.b)
                                             order by a.proposito, a.estado), '[]'::jsonb)
                   from (select proposito, estado, count(*) as n, coalesce(sum(bytes), 0) as b
                         from rym.archivos where eliminado is null group by proposito, estado) a),
      'storage', v_storage,
      'cuotas', rym_privado.ajuste('cuotas_archivos'),
      'base_bytes', (select coalesce(sum(pg_catalog.pg_total_relation_size(c.oid)), 0)
                     from pg_catalog.pg_class c
                     where c.relnamespace in ('rym'::regnamespace, 'rym_privado'::regnamespace) and c.relkind in ('r', 'p', 'm')),
      'tablas', (select coalesce(jsonb_agg(jsonb_build_object('tabla', x.relname, 'bytes', x.b, 'filas', x.filas) order by x.b desc), '[]'::jsonb)
                 from (select c.relname::text as relname, pg_catalog.pg_total_relation_size(c.oid) as b,
                              greatest(c.reltuples, 0)::bigint as filas
                       from pg_catalog.pg_class c
                       where c.relnamespace = 'rym'::regnamespace and c.relkind in ('r', 'p')
                       order by pg_catalog.pg_total_relation_size(c.oid) desc limit 10) x)));
end $$;

-- 11. Envío de vuelta: el comprador indica lo que pagó en dólares; el mensaje
-- del expediente ya no habla de la tasa del día.
create or replace function public.rym_disputa_envio_vuelta(p_sesion text, p_id text, p_monto_bs numeric, p_recibo text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  d rym.disputas;
  v rym.pedidos;
  c rym.disputa_casos;
  cfg rym.config;
  v_bs numeric := round(coalesce(p_monto_bs, 0), 2);
  v_usd numeric;
  v_recibo text[] := coalesce(p_recibo, '{}');
begin
  select * into d from rym.disputas where id = p_id for update;
  if not found or rym_privado.disputa_lado(yo, d) is distinct from 'comprador' then
    raise exception 'Reclamo % no encontrado.', p_id;
  end if;
  c := rym_privado.disputa_caso(d.id);
  select * into v from rym.pedidos where id = d.pedido_id;
  if c.decision is distinct from 'devolucion' or c.paga_logistica is null or c.paga_logistica not in ('seller', 'rym') then
    raise exception 'En este reclamo el envío de vuelta no se reintegra: no es una devolución que pague el comercio o Rico y Más.';
  end if;
  if v.estado not in ('devolucion', 'reembolsado') then
    raise exception 'La devolución de este pedido no se concretó: no hay envío de vuelta que reintegrar.';
  end if;
  if c.vuelta_estado = 'reportado' then
    raise exception 'Ya reportaste el envío de vuelta: Operaciones lo está revisando.';
  end if;
  if c.vuelta_estado = 'reintegrado' then
    raise exception 'El envío de vuelta ya se reintegró.';
  end if;
  if c.resuelta_en < now() - interval '60 days' then
    raise exception 'Pasaron más de 60 días desde la decisión: escríbenos a soporte desde Ayuda.';
  end if;
  if (select count(*) from rym.disputa_mensajes m where m.disputa_id = d.id and m.autor_id = yo.id and m.texto like 'Envío de vuelta:%') >= 3 then
    raise exception 'Ya reportaste el envío de vuelta tres veces: escríbenos a soporte desde Ayuda.';
  end if;
  select * into cfg from rym.config;
  v_usd := v_bs;  -- el monto llega en dólares (Rico y Más no usa bolívares)
  if v_bs <= 0 or v_usd is null or v_usd <= 0 or v_usd > 200 then
    raise exception 'Indica lo que pagaste por el envío en dólares (hasta $200,00).';
  end if;
  if cardinality(v_recibo) = 0 or cardinality(v_recibo) > 5
     or not rym_privado.archivos_propios(v_recibo, yo.id, array['evidencia'], array[d.id, d.pedido_id]) then
    raise exception 'Adjunta el recibo del envío (hasta 5 archivos de evidencia subidos para este reclamo).';
  end if;
  update rym.disputa_casos
  set vuelta_estado = 'reportado', vuelta_bs = v_bs, vuelta_usd = v_usd, vuelta_recibo = v_recibo, vuelta_reportado = now(),
      vuelta_nota = null, vuelta_por = null
  where disputa_id = d.id;
  insert into rym.disputa_mensajes (disputa_id, autor_id, lado, autor, texto, adjuntos)
  values (d.id, yo.id, 'comprador', 'Comprador', 'Envío de vuelta: pagué ' || rym_privado.fmt_usd(v_usd) || '. Adjunto el recibo para el reintegro.', v_recibo);
  perform rym_privado.notificar('rol:ops', 'El comprador reportó el envío de vuelta del reclamo ' || d.id || ' para su reintegro', 'local_shipping',
    'admin/disputas.html?id=' || d.id);
  perform rym_privado.auditar(yo, 'Envío de vuelta reportado', d.id || ' · ' || rym_privado.fmt_usd(v_bs));
  return jsonb_build_object('ok', true, 'usd', v_usd);
end $$;

-- 12. Los más vendidos cuentan solo ventas cobradas: como rym_cargar y el
-- modo local, sin los pedidos con el pago por verificar (un pedido sin pagar
-- no puede subir un producto a la portada) ni los que están en devolución.
create or replace function public.rym_mas_vendidos(p_municipio text default null) returns jsonb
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
              and pe.estado in ('por_aceptar', 'preparando', 'listo', 'despachado', 'entregado', 'cerrado')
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

-- 13. El chat, las disputas y las preguntas ocultan los teléfonos de quienes
-- usan Rico y Más: un móvil o fijo de Cuba y un teléfono de EE. UU. escritos
-- sin «+» (antes solo los de Venezuela o los que empezaban por «+»), y los
-- dominios .cu y .us.
create or replace function rym_privado.ocultar_contacto(p_texto text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  -- (NFKC: las cifras de ancho completo y otras variantes pasan a 0-9)
  v text := normalize(coalesce(p_texto, ''), NFKC);
  v_ocultos text[] := '{}';
  v_dom constant text := '\m[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.(com|net|org|ve|cu|co|us|info|io|me|app|link|ly|gl|xyz|shop|store|site|online|top|biz|page|bio)\M(/[^[:space:]]*)?';
  v_sep constant text := '[[:space:].()/_‐‑‒–—―−-]';
  v_dig constant text := '(?:[0-9]|[OoIl|](?=[0-9])|(?<=[0-9])[OoIl|])';
  v_cel constant text := '0?4(12|14|16|22|24|26)[0-9]{7}';
  m text;
  d text;
  r text;
begin
  if v ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' then
    v := regexp_replace(v, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[correo oculto]', 'g');
    v_ocultos := v_ocultos || 'correo'::text;
  end if;
  if v ~* '(https?://|www\.)[^[:space:]]+' or v ~* v_dom then
    v := regexp_replace(v, '(https?://|www\.)[^[:space:]]+', '[enlace oculto]', 'gi');
    v := regexp_replace(v, v_dom, '[enlace oculto]', 'gi');
    v_ocultos := v_ocultos || 'enlace'::text;
  end if;
  if v ~ '(^|[^[:alnum:]_.])@[A-Za-z0-9_.]{3,30}' then
    v := regexp_replace(v, '(^|[^[:alnum:]_.])@[A-Za-z0-9_.]{3,30}', '\1[usuario oculto]', 'g');
    v_ocultos := v_ocultos || 'usuario'::text;
  end if;
  for m in
    select y from (select distinct x[1] as y
                   from regexp_matches(v, '(?<![[:alnum:]])(\+?' || v_dig || '(?:' || v_sep || '{0,3}' || v_dig || '){6,})(?![[:alnum:]])', 'g') as t (x)) z
    order by char_length(y) desc, y
  loop
    d := regexp_replace(translate(m, 'OoIl|', '00111'), '[^0-9]', '', 'g');
    r := case when char_length(d) >= 16 then case when d ~ v_cel then '[teléfono oculto]' else '[número de cuenta oculto]' end
              when d ~ '^(58)?0?(2[0-9]{2}|4(12|14|16|22|24|26))[0-9]{7}$' then '[teléfono oculto]'
              when char_length(d) >= 10 and d ~ v_cel then '[teléfono oculto]'
              -- Cuba: móvil 5XXXXXXX y fijo de 8 cifras (La Habana 7…, provincias 2… a 4…), con o sin 53 / 0053
              when d ~ '^(00)?(53)?(5[0-9]{7}|7[0-9]{7}|[2-4][0-9]{7})$' then '[teléfono oculto]'
              -- EE. UU. (Miami y el resto): 10 cifras con o sin el 1
              when d ~ '^(00)?1?[2-9][0-9]{2}[2-9][0-9]{6}$' then '[teléfono oculto]'
              when m like '+%' and char_length(d) between 8 and 15 then '[teléfono oculto]' end;
    continue when r is null;
    v := replace(replace(v, '(' || m, r), m, r);   -- «(305) 555-0123»: sin el paréntesis suelto
    v_ocultos := v_ocultos || case when r like '%cuenta%' then 'cuenta' else 'telefono' end;
  end loop;
  return jsonb_build_object('texto', v,
    'ocultos', coalesce((select jsonb_agg(distinct o) from unnest(v_ocultos) o), '[]'::jsonb));
end $$;

-- 14. El aviso del recibo no remite a la autoridad fiscal de Venezuela (venía
-- de la copia): es un documento no fiscal de Rico y Más.
create or replace function public.rym_pedido_recibo(p_sesion text, p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir_rol(p_sesion, array['comprador', 'seller', 'finanzas', 'superadmin']);
  x rym.pedidos;
  g rym.pagos;
  m jsonb;
  v_ve boolean;
begin
  select * into x from rym.pedidos where id = p_id;
  if not found
     or (yo.rol = 'comprador' and x.comprador_id <> yo.id)
     or (yo.rol = 'seller' and (x.seller_id is distinct from yo.seller_id or x.estado = 'pago_por_verificar'
                                or (x.estado = 'cancelado' and x.sla_horas is null))) then
    raise exception 'Pedido % no encontrado.', p_id;
  end if;
  select * into g from rym.pagos where id = x.pago_id;
  m := rym_privado.montos_pedido(x);
  v_ve := yo.id = x.comprador_id or rym_privado.ve_comprador(yo, x.comprador_id);
  return jsonb_build_object(
    'aviso', 'Documento no fiscal: recibo y nota de entrega de Rico y Más. Si corresponde una factura, la emite el comercio.',
    'pedido', rym_privado.pedido_lectura_json(yo, x,
                jsonb_build_object('id', x.id, 'creado', x.creado, 'estado', x.estado, 'envio_tipo', x.envio_tipo, 'envio_dir', x.envio_dir,
                                   'courier', x.courier, 'guia', x.guia, 'envio_dias', x.envio_dias, 'destino', x.destino)),
    'items', coalesce((select jsonb_agg(jsonb_build_object('sku', i.sku, 'nombre', i.nombre, 'cant', i.cant, 'precio_usd', i.precio_usd,
                                                          'total_usd', i.precio_usd * i.cant, 'exento', rym_privado.iva_exento(i.sku)) order by i.sku)
                       from rym.pedido_items i where i.pedido_id = x.id), '[]'::jsonb),
    'montos', m || jsonb_build_object('exento', x.exento_usd, 'tasa', x.tasa,
                                      'total_bs', coalesce(x.monto_bs, round((m ->> 'pagado')::numeric * x.tasa, 2)),
                                      'iva_pct', rym_privado.numero(coalesce(rym_privado.ajuste('impuestos'), '{}'::jsonb) -> 'iva_pct', 16)),
    'comercio', (select jsonb_build_object('id', s.id, 'nombre', s.nombre, 'ciudad', s.ciudad,
                                           'rif', case when yo.rol in ('comprador', 'seller') or rym_privado.expediente_visible(yo, s.id) then k.rif end)
                 from rym.sellers s left join rym.sellers_kyc k on k.seller_id = s.id where s.id = x.seller_id),
    'comprador', case when v_ve then (select jsonb_build_object('nombre', coalesce(g.fiscal ->> 'razon_social', u.nombre), 'documento', g.fiscal ->> 'documento')
                                      from rym.usuarios u where u.id = x.comprador_id)
                      else jsonb_build_object('nombre', 'Cuenta real (oculta a las cuentas de prueba)', 'documento', null, 'oculto', true) end,
    'pago', case when g.id is null then jsonb_build_object('metodo', x.metodo, 'referencia', nullif(x.ref, ''))
                 else jsonb_build_object('id', g.id, 'metodo', x.metodo, 'referencia', g.referencia, 'estado', g.estado,
                                         'verificado_el', g.verificado_el, 'moneda', g.moneda) end);
end $$;

-- ---------------------------------------------------------------------------
-- 15. El reinicio de la demo también olvida el municipio que eligió quien
-- la probó antes (las cuentas de prueba son compartidas: el siguiente
-- visitante encontraba Centro Habana en vez de la ubicación por omisión).
-- Copia de rym_integracion_ola2 con esa línea.
create or replace function public.rym_reiniciar_demo(p_sesion text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios;
  v_reales text;
begin
  if coalesce(rym_privado.ajuste('demo_activa'), 'true'::jsonb) = 'false'::jsonb then
    raise exception 'La demo está apagada (ajuste demo_activa): el reinicio borraría los pedidos, productos y expedientes reales y ya no está disponible.'
      using errcode = '42501';
  end if;
  yo := rym_privado.exigir(p_sesion, array['superadmin']);
  -- (un reinicio a la vez: mientras se decide, nadie crea datos reales nuevos que se pierdan)
  perform pg_advisory_xact_lock(hashtextextended('rym:reinicio_demo', 0));
  v_reales := rym_privado.reinicio_borra_reales();
  if v_reales is not null then
    if rym_privado.cuenta_demo(yo.email) then
      raise exception 'Hay datos de personas o comercios reales (%) y el reinicio los borraría: solo lo puede pedir una cuenta real de superadministración con verificación en dos pasos.', v_reales
        using errcode = '42501';
    end if;
    perform rym_privado.exigir_elevada(yo);
  end if;
  truncate rym.notificaciones_leidas, rym.notificaciones, rym.liquidaciones,
           rym.disputas, rym.pedido_eventos, rym.pedido_items, rym.reembolsos, rym.pedidos,
           rym.carrito_items restart identity;
  -- (con WHERE explícito: el proyecto usa pg-safeupdate, que rechaza DELETE sin condición)
  delete from rym.direcciones d
  where d.usuario_id in (select u.id from rym.usuarios u where rym_privado.cuenta_demo(u.email));
  -- el municipio que eligió quien probó la demo antes (es compartida)
  update rym.usuarios u set ubicacion_municipio = null
  where rym_privado.cuenta_demo(u.email) and u.ubicacion_municipio is not null;
  update rym.archivos set estado = 'descartado', motivo = 'reinicio de la demo' where estado <> 'descartado';
  delete from rym.salida where plantilla in ('pago_confirmado', 'pedido_despachado', 'pedido_listo_retiro', 'pago_por_vencer',
                                               'pedido_por_aceptar', 'reclamo_actualizado', 'reembolso_enviado', 'liquidacion_pagada');
  delete from rym.productos where sku is not null;
  delete from rym.seller_documentos where seller_id is not null;
  delete from rym.sellers_kyc where seller_id is not null;
  perform rym_privado.sembrar(false);
  perform rym_privado.sembrar_extensiones(false);
  perform rym_privado.auditar(yo, 'Demo reiniciada', 'Datos de negocio restaurados a la semilla' ||
    case when v_reales is not null then ' · también se borraron ' || v_reales else '' end);
end $$;

-- Permisos: por firma exacta, las públicas que se redefinen aquí
-- ---------------------------------------------------------------------------
revoke all on function public.rym_envio_config_guardar(text, jsonb) from public;
grant execute on function public.rym_envio_config_guardar(text, jsonb) to anon, authenticated;
revoke all on function public.rym_devolucion_guia(text, text, text, text) from public;
grant execute on function public.rym_devolucion_guia(text, text, text, text) to anon, authenticated;
revoke all on function public.rym_zona_entrega_guardar(text, jsonb) from public;
grant execute on function public.rym_zona_entrega_guardar(text, jsonb) to anon, authenticated;
revoke all on function public.rym_liquidacion_pagar(text, text, text, uuid) from public;
grant execute on function public.rym_liquidacion_pagar(text, text, text, uuid) to anon, authenticated;
revoke all on function public.rym_disputa_envio_vuelta(text, text, numeric, text[]) from public;
grant execute on function public.rym_disputa_envio_vuelta(text, text, numeric, text[]) to anon, authenticated;
revoke all on function public.rym_sistema(text) from public;
grant execute on function public.rym_sistema(text) to anon, authenticated;

revoke all on function public.rym_pedido_recibo(text, text) from public;
grant execute on function public.rym_pedido_recibo(text, text) to anon, authenticated;
revoke all on function public.rym_mas_vendidos(text) from public;
grant execute on function public.rym_mas_vendidos(text) to anon, authenticated;
revoke all on function public.rym_reiniciar_demo(text) from public;
grant execute on function public.rym_reiniciar_demo(text) to anon, authenticated;

notify pgrst, 'reload schema';
