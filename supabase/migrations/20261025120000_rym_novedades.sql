-- =============================================================================
-- Rico y Más — Novedades por correo (pantalla 12: «Las mejores novedades,
-- directo a ti»)
--
-- · rym.novedades_suscripciones: el correo, cuándo aceptó y con qué texto.
--   Sin cuenta: lo deja cualquier visitante. Nadie la lee por la API (RLS
--   activo y sin políticas, como todas las tablas de rym).
-- · public.rym_novedades_suscribir(p_correo, p_acepta): exige el
--   consentimiento expreso, valida el correo, frena por red (5 por hora) y
--   en total (300 por hora) y responde lo mismo si el correo ya estaba
--   (no revela quién está suscrito).
-- · public.rym_novedades_baja(p_token): la baja con el enlace de cada correo
--   (el token no se devuelve al suscribirse: viaja solo en los correos, cuando
--   haya envío configurado).
--
-- Solo agrega. Toca solo lo de esta app (rym, rym_privado, public.rym_*).
-- =============================================================================

create table rym.novedades_suscripciones (
  correo text primary key check (char_length(correo) between 6 and 120),
  acepto_at timestamptz not null default now(),
  consentimiento text not null,
  origen text not null default 'tienda' check (origen in ('tienda', 'cuenta')),
  token_baja uuid not null default gen_random_uuid() unique,
  baja_at timestamptz
);
alter table rym.novedades_suscripciones enable row level security;

create or replace function public.rym_novedades_suscribir(p_correo text, p_acepta boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_correo text := lower(btrim(coalesce(p_correo, '')));
begin
  if coalesce(p_acepta, false) is not true then
    raise exception 'Marca la casilla para aceptar recibir las novedades.' using errcode = '22023';
  end if;
  if v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or char_length(v_correo) > 120 then
    raise exception 'Escribe un correo válido.' using errcode = '22023';
  end if;
  if not rym_privado.tope_plataforma('novedades', 5, 300, interval '1 hour') then
    raise exception 'Demasiados intentos. Prueba de nuevo en un rato.' using errcode = '54000';
  end if;
  insert into rym.novedades_suscripciones as n (correo, consentimiento)
  values (v_correo, 'Acepto recibir por correo las novedades y ofertas de Rico y Más. Puedo darme de baja cuando quiera.')
  on conflict (correo) do update set baja_at = null, acepto_at = case when n.baja_at is null then n.acepto_at else now() end;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rym_novedades_baja(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update rym.novedades_suscripciones set baja_at = coalesce(baja_at, now()) where token_baja = p_token;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------------
-- Permisos: por firma exacta, solo las nuevas
-- ---------------------------------------------------------------------------
revoke all on function public.rym_novedades_suscribir(text, boolean) from public;
grant execute on function public.rym_novedades_suscribir(text, boolean) to anon, authenticated;
revoke all on function public.rym_novedades_baja(uuid) from public;
grant execute on function public.rym_novedades_baja(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
