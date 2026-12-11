-- =============================================================================
-- Rico y Más — Seguridad: subidas (punto 12 de docs/SEGURIDAD.md)
-- -----------------------------------------------------------------------------
-- Antes, rym_archivo_confirmar aceptaba un archivo si su tamaño y su tipo
-- DECLARADO (el mimetype que guarda Storage, que escribe quien sube) eran
-- válidos. Una página web subida como «foto.png» se publicaba. Y como la
-- función estaba abierta a anon/authenticated, el navegador podía confirmar
-- por su cuenta, saltándose la función de archivos.
--
-- Ahora:
--   * rym_archivo_confirmar(sesión, id, firma): solo la llama la función de
--     borde rym-archivos (con la clave de servicio). Sin firma responde
--     {estado: 'verificar', bucket, ruta}: la función lee los primeros bytes
--     del objeto y vuelve a llamar con el tipo que dicen esos bytes
--     (supabase/functions/rym-archivos/firma.mjs). Si no coincide con el tipo
--     declarado, el archivo se descarta y la función lo borra.
--   * La versión de dos argumentos queda como envoltorio (sin firma: nunca
--     confirma) y también solo para el servicio.
-- Solo toca funciones public.rym_archivo_confirmar.
-- =============================================================================

create function public.rym_archivo_confirmar(p_sesion text, p_id uuid, p_firma text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios;
  a rym.archivos;
  pr rym.archivo_propositos;
  v_obj jsonb;
  v_bytes bigint;
  v_tipo text;
  v_error text;
  v_motivo text;
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') <> 'service_role' then
    raise exception 'Solo el servidor de archivos confirma las subidas.' using errcode = '42501';
  end if;
  yo := rym_privado.exigir(p_sesion, array['comprador', 'seller', 'precios', 'operador', 'superadmin', 'ops', 'finanzas', 'repartidor']);
  -- mismo orden de bloqueos que rym_archivo_preparar: cuenta → comercio → archivo
  perform rym_privado.bloquear_usuario(yo.id, 'archivos');
  if yo.seller_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('rym:archivos:' || yo.seller_id, 0));
  end if;
  select * into a from rym.archivos where id = p_id and propietario = yo.id for update;
  if not found then
    raise exception 'No encontramos ese archivo.';
  end if;
  select * into pr from rym.archivo_propositos where proposito = a.proposito;
  if a.estado = 'listo' then
    return jsonb_build_object('estado', 'listo', 'id', a.id, 'url_publica',
      case when pr.publico then '/storage/v1/object/public/' || a.bucket || '/' || a.ruta end);
  end if;
  if a.estado = 'descartado' then
    raise exception 'Ese archivo se descartó (%): vuelve a subirlo.', coalesce(a.motivo, 'sin motivo');
  end if;
  if to_regclass('storage.objects') is null then
    raise exception 'El almacenamiento de archivos no está disponible en este servidor.';
  end if;
  -- (el objeto solo puede estar donde se firmó la subida o, ya movido, en su bucket final)
  v_obj := rym_privado.objeto_storage(a.ruta);
  if v_obj is null or not (v_obj ->> 'bucket' in (a.bucket, pr.bucket)) then
    raise exception 'El archivo no terminó de subir. Vuelve a intentarlo.';
  end if;
  v_bytes := (v_obj ->> 'bytes')::bigint;
  v_tipo := v_obj ->> 'tipo';
  if v_bytes is null or v_bytes <= 0 or v_bytes > pr.max_bytes or not (v_tipo = any (pr.tipos)) then
    v_error := 'El archivo que llegó no coincide con el autorizado (tipo o tamaño). Vuelve a subirlo.';
    v_motivo := 'no coincide con lo autorizado';
  elsif p_firma is null then
    -- la función de archivos lee los primeros bytes y vuelve con su tipo real
    return jsonb_build_object('estado', 'verificar', 'id', a.id, 'bucket', v_obj ->> 'bucket', 'ruta', a.ruta);
  elsif p_firma is distinct from v_tipo then
    v_error := 'El contenido del archivo no es lo que dice su tipo (' || v_tipo || '): sube el archivo original.';
    v_motivo := 'el contenido no coincide con el tipo';
  else
    v_error := rym_privado.cuota_excedida(a.seller_id, a.propietario, a.id, v_bytes);
    v_motivo := 'no cabe en la cuota';
  end if;
  if v_error is not null then
    update rym.archivos set estado = 'descartado', motivo = v_motivo where id = a.id;
    return jsonb_build_object('estado', 'descartado', 'id', a.id, 'error', v_error,
                              'borrar', jsonb_build_object('bucket', v_obj ->> 'bucket', 'ruta', a.ruta));
  end if;
  if v_obj ->> 'bucket' <> pr.bucket then
    update rym.archivos set bytes = v_bytes, tipo = v_tipo where id = a.id;
    return jsonb_build_object('estado', 'mover', 'id', a.id,
      'de', jsonb_build_object('bucket', v_obj ->> 'bucket', 'ruta', a.ruta),
      'a', jsonb_build_object('bucket', pr.bucket, 'ruta', a.ruta));
  end if;
  update rym.archivos set estado = 'listo', confirmado = now(), bucket = pr.bucket, bytes = v_bytes, tipo = v_tipo
  where id = a.id;
  return jsonb_build_object('estado', 'listo', 'id', a.id, 'url_publica',
    case when pr.publico then '/storage/v1/object/public/' || pr.bucket || '/' || a.ruta end);
end $$;

-- La de dos argumentos: sin firma nunca confirma (responde «verificar»).
create or replace function public.rym_archivo_confirmar(p_sesion text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return public.rym_archivo_confirmar(p_sesion, p_id, null::text);
end $$;

-- Permisos por firma exacta: nadie desde el navegador; solo el servicio.
revoke execute on function public.rym_archivo_confirmar(text, uuid, text) from public, anon, authenticated;
revoke execute on function public.rym_archivo_confirmar(text, uuid) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.rym_archivo_confirmar(text, uuid, text) to service_role;
    grant execute on function public.rym_archivo_confirmar(text, uuid) to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
