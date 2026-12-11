-- ===========================================================================
-- Rico y Más — La dirección con su punto en el mapa y menos preguntas
-- ---------------------------------------------------------------------------
-- Lo pidió Juan (11/12/2026), como en Rappi:
--   · La dirección puede llevar el punto del mapa (lat/lng, opcional, dentro de
--     Cuba). Con el punto, «entre calles» y el reparto pasan a opcionales: el
--     repartidor tiene el pin.
--   · El teléfono de quien recibe (y el alterno y el de la persona autorizada)
--     puede ser de cualquier país: con +código o, si son 8 cifras, de Cuba (fijo
--     o móvil). Antes exigía un móvil cubano (+53 5…), y quien compra desde
--     Estados Unidos no podía dejar su número.
--   · El nombre de la dirección es opcional: sin él, «Casa de <nombre>».
--   · «Entre calles» de 2 letras o más (antes 3: «3» o «A y B» no pasaban).
--   · El pedido copia el punto (disparador antes de insertar) y quien ve la
--     dirección completa ve también el punto; con los datos ocultos, no.
-- Solo toca lo de Rico y Más (rym, rym_privado, public.rym_*).
-- ===========================================================================

alter table rym.direcciones
  add column lat double precision,
  add column lng double precision,
  add constraint direcciones_punto_cuba check (
    (lat is null and lng is null)
    or (lat between 19.5 and 23.5 and lng between -85.2 and -73.9));

create or replace function rym_privado.direccion_datos(p_datos jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d jsonb := case when jsonb_typeof(p_datos) = 'object' then p_datos else '{}'::jsonb end;
  v_nombre text := regexp_replace(btrim(coalesce(d ->> 'nombre', '')), '\s+', ' ', 'g');
  v_dest text := regexp_replace(btrim(coalesce(d ->> 'destinatario', '')), '\s+', ' ', 'g');
  v_tel text := nullif(rym_privado.normalizar_telefono(d ->> 'telefono_destinatario'), '');
  v_tel_alt text := nullif(btrim(coalesce(d ->> 'telefono_alterno', '')), '');
  v_prov text := nullif(btrim(coalesce(d ->> 'provincia_id', '')), '');
  m rym.municipios;
  pv rym.provincias;
  v_linea text := regexp_replace(btrim(coalesce(d ->> 'linea', '')), '\s+', ' ', 'g');
  v_entre text := nullif(regexp_replace(btrim(coalesce(d ->> 'entre_calles', '')), '\s+', ' ', 'g'), '');
  v_reparto text := nullif(regexp_replace(btrim(coalesce(d ->> 'reparto', '')), '\s+', ' ', 'g'), '');
  v_ref text := nullif(btrim(coalesce(d ->> 'referencia', '')), '');
  v_aut text := nullif(regexp_replace(btrim(coalesce(d ->> 'autorizado_nombre', '')), '\s+', ' ', 'g'), '');
  v_aut_tel text := nullif(btrim(coalesce(d ->> 'autorizado_telefono', '')), '');
  v_carnet text := nullif(regexp_replace(coalesce(d ->> 'carnet', ''), '[\s-]', '', 'g'), '');
  v_lat double precision;
  v_lng double precision;
begin
  if v_dest !~ '^\S{2,}( \S+)+$' or char_length(v_dest) > 80 or v_dest ~ '[[:cntrl:]<>]' then
    raise exception 'Escribe el nombre y los apellidos de quien recibe.';
  end if;
  if v_nombre = '' then
    v_nombre := left('Casa de ' || split_part(v_dest, ' ', 1), 60);
  end if;
  if char_length(v_nombre) > 60 or v_nombre ~ '[[:cntrl:]<>]' then
    raise exception 'El nombre de la dirección es de hasta 60 caracteres (Casa de mamá, Casa de mi hermano…).';
  end if;
  if v_tel is null then
    raise exception 'Escribe el teléfono de quien recibe: de Cuba (8 dígitos) o de otro país con su código (por ejemplo +1 305 555 0123).';
  end if;
  if v_tel_alt is not null then
    v_tel_alt := nullif(rym_privado.normalizar_telefono(v_tel_alt), '');
    if v_tel_alt is null then
      raise exception 'Revisa el teléfono alterno: de Cuba (8 dígitos) o de otro país con su código.';
    end if;
  end if;
  -- el punto del mapa: los dos o ninguno, y en Cuba
  if nullif(btrim(coalesce(d ->> 'lat', '')), '') is not null or nullif(btrim(coalesce(d ->> 'lng', '')), '') is not null then
    v_lat := nullif(btrim(coalesce(d ->> 'lat', '')), '')::double precision;
    v_lng := nullif(btrim(coalesce(d ->> 'lng', '')), '')::double precision;
    if v_lat is null or v_lng is null or v_lat not between 19.5 and 23.5 or v_lng not between -85.2 and -73.9 then
      raise exception 'El punto del mapa tiene que estar en Cuba: mueve el pin hasta la casa de quien recibe.';
    end if;
    v_lat := round(v_lat::numeric, 6)::double precision;
    v_lng := round(v_lng::numeric, 6)::double precision;
  end if;
  select * into m from rym.municipios where id = nullif(btrim(coalesce(d ->> 'municipio_id', '')), '');
  if m.id is null or (v_prov is not null and m.provincia_id <> v_prov) then
    raise exception 'Elige la provincia y el municipio de la lista.';
  end if;
  select * into pv from rym.provincias where id = m.provincia_id;
  if char_length(v_linea) < 3 or char_length(v_linea) > 200 then
    raise exception 'Escribe la calle y el número (por ejemplo, Calle 23 #1054, apto 4).';
  end if;
  if v_entre is null and v_lat is null then
    raise exception 'Escribe entre qué calles queda (por ejemplo, entre 10 y 12) o marca la casa en el mapa.';
  end if;
  if char_length(coalesce(v_entre, '')) > 120 then
    raise exception 'Entre calles: hasta 120 caracteres.';
  end if;
  if v_reparto is null and v_lat is null then
    raise exception 'Escribe el reparto o el consejo popular, o marca la casa en el mapa.';
  end if;
  if char_length(coalesce(v_reparto, '')) > 80 then
    raise exception 'El reparto: hasta 80 caracteres.';
  end if;
  if char_length(coalesce(v_ref, '')) > 200 then
    raise exception 'Las referencias son de hasta 200 caracteres.';
  end if;
  if (v_aut is null) <> (v_aut_tel is null) then
    raise exception 'Para la persona autorizada escribe su nombre y su teléfono (o deja los dos vacíos).';
  end if;
  if v_aut is not null then
    if v_aut !~ '^\S{2,}( \S+)+$' or char_length(v_aut) > 80 or v_aut ~ '[[:cntrl:]<>]' then
      raise exception 'Escribe el nombre y los apellidos de la persona autorizada.';
    end if;
    v_aut_tel := nullif(rym_privado.normalizar_telefono(v_aut_tel), '');
    if v_aut_tel is null then
      raise exception 'Revisa el teléfono de la persona autorizada: de Cuba (8 dígitos) o de otro país con su código.';
    end if;
  end if;
  if v_carnet is not null and v_carnet !~ '^[0-9]{11}$' then
    raise exception 'El carnet de identidad son 11 dígitos.';
  end if;
  if v_carnet is null and coalesce(rym_privado.cuba('carnet_obligatorio'), 'false'::jsonb) = 'true'::jsonb then
    raise exception 'Escribe el carnet de identidad de quien recibe (11 dígitos).';
  end if;
  return jsonb_build_object(
    'nombre', v_nombre, 'linea', v_linea, 'municipio', m.nombre, 'municipio_id', m.id,
    'provincia_id', pv.id, 'provincia', pv.nombre, 'estado', pv.nombre, 'ciudad', m.nombre, 'codigo', '',
    'entre_calles', v_entre, 'reparto', v_reparto, 'parroquia', v_reparto, 'referencia', v_ref,
    'destinatario', v_dest, 'telefono_destinatario', v_tel, 'telefono', v_tel, 'telefono_alterno', v_tel_alt,
    'autorizado_nombre', v_aut, 'autorizado_telefono', v_aut_tel, 'carnet', v_carnet,
    'carnet_borrar', coalesce(d ->> 'carnet', '') = '' and coalesce((d ->> 'carnet_borrar')::boolean, false),
    'predeterminada', coalesce((d ->> 'predeterminada')::boolean, false))
    -- el punto solo si lo hay: «Corregir dirección» funde esto en el pedido y no
    -- debe borrar el pin que ya tenía
    || case when v_lat is not null then jsonb_build_object('lat', v_lat, 'lng', v_lng) else '{}'::jsonb end;
exception when invalid_text_representation then
  raise exception 'Revisa los datos de la dirección.';
end $$;

create or replace function public.rym_direccion_agregar(p_sesion text, p_datos jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  v jsonb;
  v_id uuid;
begin
  perform rym_privado.bloquear_usuario(yo.id, 'direcciones');
  if (select count(*) from rym.direcciones where usuario_id = yo.id) >= 20 then
    raise exception 'Tienes 20 direcciones guardadas: borra alguna para agregar otra.';
  end if;
  v := rym_privado.direccion_datos(p_datos);
  if (v ->> 'predeterminada')::boolean then
    update rym.direcciones set predeterminada = false where usuario_id = yo.id and predeterminada;
  end if;
  insert into rym.direcciones (usuario_id, nombre, linea, municipio, ciudad, codigo, telefono, predeterminada, estado, parroquia,
                                 referencia, destinatario, cedula_destinatario, telefono_destinatario, provincia_id, municipio_id,
                                 entre_calles, reparto, telefono_alterno, autorizado_nombre, autorizado_telefono, lat, lng)
  values (yo.id, v ->> 'nombre', v ->> 'linea', v ->> 'municipio', v ->> 'ciudad', '', v ->> 'telefono',
          (v ->> 'predeterminada')::boolean, v ->> 'estado', v ->> 'reparto', v ->> 'referencia', v ->> 'destinatario',
          null, v ->> 'telefono_destinatario', v ->> 'provincia_id', v ->> 'municipio_id',
          v ->> 'entre_calles', v ->> 'reparto', v ->> 'telefono_alterno', v ->> 'autorizado_nombre', v ->> 'autorizado_telefono',
          (v ->> 'lat')::double precision, (v ->> 'lng')::double precision)
  returning id into v_id;
  if v ->> 'carnet' is not null then
    insert into rym_privado.carnets_direccion (direccion_id, carnet) values (v_id, v ->> 'carnet');
  end if;
  perform rym_privado.asegurar_predeterminada(yo.id);
  return v_id;
exception when check_violation then
  raise exception 'Revisa la dirección: algún dato no es válido.';
end $$;

create or replace function public.rym_direccion_editar(p_sesion text, p_id uuid, p_datos jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  v jsonb;
begin
  perform rym_privado.bloquear_usuario(yo.id, 'direcciones');
  if not exists (select 1 from rym.direcciones where id = p_id and usuario_id = yo.id) then
    raise exception 'No encontramos esa dirección.';
  end if;
  v := rym_privado.direccion_datos(p_datos || case when exists (select 1 from rym_privado.carnets_direccion where direccion_id = p_id)
                                                     and coalesce(p_datos ->> 'carnet', '') = ''
                                                     then jsonb_build_object('carnet', (select carnet from rym_privado.carnets_direccion where direccion_id = p_id))
                                                     else '{}'::jsonb end
                                    || case when coalesce((p_datos ->> 'carnet_borrar')::boolean, false)
                                            then jsonb_build_object('carnet', '') else '{}'::jsonb end);
  if (v ->> 'predeterminada')::boolean then
    update rym.direcciones set predeterminada = false where usuario_id = yo.id and predeterminada and id <> p_id;
  end if;
  update rym.direcciones
  set nombre = v ->> 'nombre', linea = v ->> 'linea', municipio = v ->> 'municipio', ciudad = v ->> 'ciudad', codigo = '',
      telefono = v ->> 'telefono', estado = v ->> 'estado', parroquia = v ->> 'reparto', referencia = v ->> 'referencia',
      destinatario = v ->> 'destinatario', cedula_destinatario = null, telefono_destinatario = v ->> 'telefono_destinatario',
      provincia_id = v ->> 'provincia_id', municipio_id = v ->> 'municipio_id', entre_calles = v ->> 'entre_calles',
      reparto = v ->> 'reparto', telefono_alterno = v ->> 'telefono_alterno', autorizado_nombre = v ->> 'autorizado_nombre',
      autorizado_telefono = v ->> 'autorizado_telefono',
      lat = (v ->> 'lat')::double precision, lng = (v ->> 'lng')::double precision,
      predeterminada = predeterminada or (v ->> 'predeterminada')::boolean
  where id = p_id and usuario_id = yo.id;
  if v ->> 'carnet' is null then
    delete from rym_privado.carnets_direccion where direccion_id = p_id;
  else
    insert into rym_privado.carnets_direccion (direccion_id, carnet) values (p_id, v ->> 'carnet')
    on conflict (direccion_id) do update set carnet = excluded.carnet;
  end if;
  perform rym_privado.asegurar_predeterminada(yo.id);
  return p_id;
exception when check_violation then
  raise exception 'Revisa la dirección: algún dato no es válido.';
end $$;

-- El pedido copia el punto de la dirección al crearse (como copia el resto en
-- «destino»): si la dirección cambia o se borra, el pedido conserva su pin.
create or replace function rym_privado.pedido_destino_punto() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_punto jsonb;
begin
  if jsonb_typeof(new.destino) = 'object' and not (new.destino ? 'lat')
     and coalesce(new.destino ->> 'direccion_id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select jsonb_build_object('lat', d.lat, 'lng', d.lng) into v_punto
    from rym.direcciones d
    where d.id = (new.destino ->> 'direccion_id')::uuid and d.usuario_id = new.comprador_id and d.lat is not null;
    if v_punto is not null then
      new.destino := new.destino || v_punto;
    end if;
  end if;
  return new;
end $$;
revoke all on function rym_privado.pedido_destino_punto() from public;

drop trigger if exists rym_pedidos_destino_punto on rym.pedidos;
create trigger rym_pedidos_destino_punto before insert on rym.pedidos
  for each row execute function rym_privado.pedido_destino_punto();

-- Quien ve la dirección completa ve el punto (con los datos ocultos,
-- destinatario_visible arma otra lista sin él).
create or replace function rym_privado.destinatario_pedido(v rym.pedidos) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d jsonb := case when jsonb_typeof(v.destino) = 'object' then v.destino else '{}'::jsonb end;
  u rym.usuarios;
  tel text;
begin
  select * into u from rym.usuarios where id = v.comprador_id;
  tel := coalesce(nullif(btrim(d ->> 'telefono_destinatario'), ''), nullif(nullif(btrim(d ->> 'telefono'), ''), '—'));
  return jsonb_build_object(
    'nombre', coalesce(nullif(btrim(d ->> 'destinatario'), ''), u.nombre),
    'telefono', tel,
    'telefono_alterno', nullif(btrim(d ->> 'telefono_alterno'), ''),
    'direccion', coalesce(nullif(btrim(d ->> 'linea'), ''), v.envio_dir),
    'entre_calles', nullif(btrim(d ->> 'entre_calles'), ''),
    'reparto', nullif(btrim(d ->> 'reparto'), ''),
    'referencia', nullif(btrim(d ->> 'referencia'), ''),
    'municipio', nullif(btrim(d ->> 'municipio'), ''),
    'municipio_id', nullif(btrim(d ->> 'municipio_id'), ''),
    'provincia', coalesce(nullif(btrim(d ->> 'provincia'), ''), nullif(btrim(d ->> 'estado'), '')),
    'ciudad', nullif(btrim(d ->> 'municipio'), ''),
    'estado', coalesce(nullif(btrim(d ->> 'provincia'), ''), nullif(btrim(d ->> 'estado'), '')),
    'autorizado_nombre', nullif(btrim(d ->> 'autorizado_nombre'), ''),
    'autorizado_telefono', nullif(btrim(d ->> 'autorizado_telefono'), ''),
    'lat', case when jsonb_typeof(d -> 'lat') = 'number' then d -> 'lat' end,
    'lng', case when jsonb_typeof(d -> 'lng') = 'number' then d -> 'lng' end,
    'tiene_carnet', exists (select 1 from rym_privado.carnets_pedido c where c.pedido_id = v.id),
    'franja', v.franja, 'fecha_entrega', v.fecha_entrega,
    'fuente', case when d <> '{}'::jsonb then 'checkout' else 'pedido' end);
end $$;
