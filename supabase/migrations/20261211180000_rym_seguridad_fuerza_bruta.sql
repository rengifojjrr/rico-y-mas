-- =============================================================================
-- Rico y Más — Seguridad: fuerza bruta (punto 9 de docs/SEGURIDAD.md)
-- -----------------------------------------------------------------------------
-- Antes:
--   · los topes contaban los fallos y después anotaban el intento, sin
--     candado: N intentos simultáneos pasaban todos el tope (tantos como
--     conexiones tiene la API);
--   · el código de la verificación en dos pasos admitía 10 fallos cada 15
--     minutos, sin más: 960 por día, que con la contraseña robada da ~65 % de
--     acertar un código en un año;
--   · la contraseña admitía 100 fallos por cuenta cada 15 minutos rotando
--     redes, sin techo diario.
-- Ahora:
--   · intentos('2fa', cuenta): cada cuenta de uno en uno (candado por cuenta
--     hasta el final de la transacción, que es donde se anota el intento) y
--     un techo de 20 fallos en 24 horas: la verificación queda en pausa hasta
--     que el más viejo cumple un día (~2 % por año, en vez de ~65 %);
--   · rym_acceder: candado por correo (las cuentas reales) antes de contar, y
--     un techo de 200 fallos por cuenta en 24 horas desde redes en las que
--     no entró esta semana (como el de 100 cada 15 minutos).
-- Solo redefine rym_privado.intentos y public.rym_acceder (misma firma:
-- conservan sus permisos).
-- =============================================================================

create or replace function rym_privado.intentos(p_tipo text, p_clave text, p_red text, p_ventana interval, p_solo_fallos boolean) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  v integer;
begin
  if p_tipo = '2fa' and p_clave is not null then
    -- de uno en uno por cuenta: contar y anotar sin que otro intento se cuele
    perform pg_advisory_xact_lock(hashtextextended('rym:2fa:' || p_clave, 0));
    if (select count(*) from rym.intentos_seguridad
        where tipo = '2fa' and clave = p_clave and not exito and fecha > now() - interval '24 hours') >= 20 then
      raise exception 'Demasiados códigos incorrectos en esta cuenta en las últimas 24 horas: por seguridad, la verificación en dos pasos queda en pausa hasta mañana. Si no fuiste tú, cambia tu contraseña.'
        using errcode = 'P0001';
    end if;
  end if;
  select count(*)::integer into v from rym.intentos_seguridad
  where tipo = p_tipo and fecha > now() - p_ventana
    and (p_clave is null or clave = p_clave) and (p_red is null or red = p_red)
    and (not p_solo_fallos or not exito);
  return v;
end $$;

create or replace function public.rym_acceder(p_email text, p_clave text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := left(lower(trim(coalesce(p_email, ''))), 120);
  v_ip text := rym_privado.ip_cliente();
  v_demo boolean := rym_privado.cuenta_demo(v_email);
  u rym.usuarios;
  v_ok boolean := false;
  v_token text;
begin
  -- de uno en uno por cuenta (las reales): contar los fallos y anotar el
  -- intento sin que otro simultáneo se cuele por el tope
  if not v_demo then
    perform pg_advisory_xact_lock(hashtextextended('rym:acceso:' || v_email, 0));
  end if;
  delete from rym.intentos_acceso where fecha < now() - interval '1 day';

  if not v_demo then
    -- Comprobaciones bcrypt por red y minuto: una sola red no agota el
    -- techo global.
    if v_ip <> 'desconocida' and (select count(*) from rym.intentos_acceso
        where tipo = 'acceso' and ip = v_ip and fecha > now() - interval '1 minute'
          and not rym_privado.cuenta_demo(email)) >= 40 then
      return jsonb_build_object('error', 'Demasiados intentos de acceso desde tu conexión. Espera un minuto.');
    end if;
    -- Techo global de comprobaciones bcrypt (aciertos y fallos) por minuto:
    -- acota la CPU que Rico y Más puede gastar en la base compartida.
    if (select count(*) from rym.intentos_acceso
        where tipo = 'acceso' and fecha > now() - interval '1 minute'
          and not rym_privado.cuenta_demo(email)) >= 120 then
      return jsonb_build_object('error', 'El acceso está muy solicitado en este momento. Inténtalo de nuevo en un minuto.');
    end if;
  end if;
  -- Aciertos repetidos de una cuenta desde una red (las cuentas demo son
  -- públicas): frena el abuso sin afectar a quien entra desde otra red.
  if v_ip <> 'desconocida' and (select count(*) from rym.intentos_acceso
      where tipo = 'acceso' and email = v_email and ip = v_ip and exito and fecha > now() - interval '15 minutes') >= 60 then
    return jsonb_build_object('error', 'Demasiados accesos seguidos a esta cuenta desde tu conexión. Espera unos minutos.');
  end if;
  if (select count(*) from rym.intentos_acceso
      where tipo = 'acceso' and email = v_email and ip = v_ip and not exito and fecha > now() - interval '15 minutes') >= 8
     or (v_ip <> 'desconocida' and (select count(*) from rym.intentos_acceso
         where tipo = 'acceso' and ip = v_ip and not exito and fecha > now() - interval '15 minutes') >= 40)
     -- techo por cuenta para quien rote redes; no frena al dueño en una red
     -- desde la que entró o se registró esta semana, ni existe en las cuentas
     -- demo (su contraseña es pública: solo serviría para bloquearlas)
     or (not v_demo
         and (select count(*) from rym.intentos_acceso
              where tipo = 'acceso' and email = v_email and not exito and fecha > now() - interval '15 minutes') >= 100
         and not exists (select 1 from rym.redes_conocidas r
                         where r.email = v_email and r.red = v_ip and r.ultimo > now() - interval '7 days')) then
    return jsonb_build_object('error', 'Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.');
  end if;
  -- techo diario por cuenta (mismas excepciones que el de 15 minutos)
  if not v_demo
     and (select count(*) from rym.intentos_acceso
          where tipo = 'acceso' and email = v_email and not exito and fecha > now() - interval '24 hours') >= 200
     and not exists (select 1 from rym.redes_conocidas r
                     where r.email = v_email and r.red = v_ip and r.ultimo > now() - interval '7 days') then
    return jsonb_build_object('error', 'Demasiados intentos fallidos en esta cuenta hoy. Inténtalo mañana o recupera tu contraseña.');
  end if;

  select * into u from rym.usuarios where email = v_email and activo;
  if found and v_demo then
    -- contraseña pública de la semilla: no hace falta bcrypt
    v_ok := coalesce(p_clave, '') = 'demo1234';
  elsif found then
    v_ok := u.clave_hash = extensions.crypt(coalesce(p_clave, ''), u.clave_hash);
  else
    -- mismo coste que una comprobación real: el tiempo no delata si el correo existe
    perform extensions.crypt(coalesce(p_clave, ''), extensions.gen_salt('bf', 10));
  end if;
  insert into rym.intentos_acceso (tipo, email, ip, exito) values ('acceso', v_email, v_ip, v_ok);

  if not v_ok then
    return jsonb_build_object('error', 'Correo o contraseña incorrectos. Las cuentas demo usan demo1234.');
  end if;
  if u.bloqueado then
    return jsonb_build_object('error', 'Tu cuenta está bloqueada. Si crees que es un error, escribe a soporte.');
  end if;
  if not v_demo and rym_privado.totp_activo(u.id) then
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    delete from rym.desafios_2fa where expira < now();
    delete from rym.desafios_2fa where token_hash in (
      select token_hash from rym.desafios_2fa where usuario_id = u.id order by creado desc offset 4);
    insert into rym.desafios_2fa (token_hash, usuario_id, expira, red)
    values (rym_privado.hash_token(v_token), u.id, now() + interval '5 minutes', v_ip);
    return jsonb_build_object('requiere2fa', true, 'desafio', v_token);
  end if;
  perform rym_privado.recordar_red(v_email, v_ip);
  v_token := rym_privado.abrir_sesion(u.id);
  if not exists (select 1 from rym.auditoria a
                 where a.accion = 'Inicio de sesión' and a.actor_id = u.id and a.fecha > now() - interval '10 minutes') then
    perform rym_privado.auditar(rym_privado.actor_cuenta(u), 'Inicio de sesión', u.rol);
  end if;
  return jsonb_build_object('sesion', v_token, 'usuario', rym_privado.perfil_json(u));
end $$;
