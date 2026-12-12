-- =========================================================================
-- Rico y Más — arreglos de la integración (12/12/2026)
--   · El nombre de una dirección («Casa de mamá») vuelve a admitir cualquier
--     texto sin caracteres de control: el «<>» que se le prohibió el 11/12
--     rompía la prueba de seguridad que guarda HTML y comprueba que se ve
--     como texto (la página nunca lo interpreta: UI.esc).
--   · rym_aceptar_pedido_ops solo la ejecuta anon, como todas las rym_*
--     (la sesión va en p_sesion): se le quita authenticated.
-- =========================================================================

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
  if char_length(v_nombre) > 60 or v_nombre ~ '[[:cntrl:]]' then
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

revoke all on function public.rym_aceptar_pedido_ops(text, text) from public, authenticated;
grant execute on function public.rym_aceptar_pedido_ops(text, text) to anon;
