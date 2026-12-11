-- =============================================================================
-- Rico y Más — Seguridad: registro y alertas (punto 15 de docs/SEGURIDAD.md)
-- -----------------------------------------------------------------------------
-- Antes había registro (rym.auditoria, inmutable) pero nadie se enteraba de
-- nada: ni de una ráfaga de contraseñas o de códigos incorrectos, ni de un
-- cambio de rol o una exportación de datos de madrugada.
--
--   · rym.alertas_seguridad: una fila por alerta (una por clave y hora: no
--     se repite); se guardan 1 año.
--   · rym_privado.tarea_alertas_seguridad(), cada 10 minutos (trabajo de
--     pg_cron «rym-alertas-seguridad», por nombre), mira:
--       - 20 o más contraseñas incorrectas en 15 min a una cuenta real (avisa
--         también a su dueño) y 40 o más desde una misma conexión;
--       - 5 o más códigos de la verificación en dos pasos incorrectos en 15
--         min (avisa también al dueño: alguien tiene su contraseña o su sesión);
--       - acciones sensibles de cuentas reales: cambio de rol, quitar la 2FA,
--         invitaciones, exportaciones, cerrar sesiones ajenas, ajustes,
--         métodos de pago;
--       - 20 o más documentos KYC consultados por una persona en una hora;
--       - movimientos de dinero de cuentas reales entre las 23:00 y las 6:00
--         (hora de Cuba).
--   · Cada alerta: aviso en la campana de superadministración, correo a cada
--     superadministrador real (bandeja de salida → rym-envios) y, si Juan
--     guarda un tema de ntfy en rym_privado.secretos ('alertas_ntfy',
--     https://ntfy.sh/<tema-largo-y-secreto>), un aviso al teléfono por
--     pg_net (sin datos personales: solo el título).
--   · Se registran también la sesión elevada (rym_elevar) y las
--     exportaciones de Finanzas (rym_finanzas_exportar).
-- Retención: la auditoría no se borra (inmutable; ver docs/SEGURIDAD.md);
-- las alertas, 1 año; los intentos de acceso y de códigos, 1 día.
-- Solo crea y redefine objetos de Rico y Más.
-- =============================================================================

create table rym.alertas_seguridad (
  id      bigint generated always as identity primary key,
  clave   text not null,
  ventana timestamptz not null,
  tipo    text not null,
  titulo  text not null,
  detalle text not null,
  creada  timestamptz not null default now(),
  unique (clave, ventana)
);
create index alertas_seguridad_creada_idx on rym.alertas_seguridad (creada desc);
alter table rym.alertas_seguridad enable row level security;
revoke all on rym.alertas_seguridad from public, anon, authenticated;

insert into rym.plantillas (clave, canal, asunto, cuerpo) values
  ('alerta_seguridad', 'correo', 'Aviso de seguridad de Rico y Más: {{titulo}}',
   E'Hola, {{nombre}}:\n\n{{detalle}}\n\nRevísalo aquí:\n{{enlace}}\n\nEste aviso es automático: lo manda Rico y Más cuando ve algo raro en la cuenta o en la plataforma.')
on conflict (clave, canal) do nothing;
insert into rym.avisos_tipos (plantilla, grupo, nombre, descripcion, roles, obligatorio, orden) values
  ('alerta_seguridad', 'cuenta', 'Alertas de seguridad',
   'Intentos de entrar a tu cuenta y, para superadministración, actividad rara en la plataforma (seguridad).',
   '{comprador,seller,precios,operador,superadmin,ops,finanzas}', true, 101)
on conflict do nothing;

-- Registra una alerta (una por clave y ventana) y avisa. Devuelve si era nueva.
create function rym_privado.alerta(p_clave text, p_tipo text, p_titulo text, p_detalle text,
                                    p_dueno uuid default null, p_aviso_dueno text default null,
                                    p_ventana timestamptz default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  u rym.usuarios;
  v_ntfy text := rym_privado.secreto('alertas_ntfy');
begin
  insert into rym.alertas_seguridad (clave, ventana, tipo, titulo, detalle)
  values (left(p_clave, 200), coalesce(p_ventana, date_trunc('hour', now())), p_tipo, left(p_titulo, 120), left(p_detalle, 1000))
  on conflict (clave, ventana) do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;
  perform rym_privado.notificar('rol:superadmin', 'Seguridad: ' || left(p_titulo, 80) || ' · ' || left(p_detalle, 200),
                                'gpp_maybe', 'admin/sistema.html');
  for u in select * from rym.usuarios where rol = 'superadmin' and activo and not rym_privado.cuenta_demo(email) loop
    perform rym_privado.encolar(u.id, 'alerta_seguridad', jsonb_build_object(
      'titulo', p_titulo, 'detalle', p_detalle, 'enlace', 'app/admin/sistema.html'));
  end loop;
  if p_dueno is not null and p_aviso_dueno is not null then
    select * into u from rym.usuarios where id = p_dueno and activo;
    if found then
      perform rym_privado.notificar('usr:' || u.id, p_aviso_dueno, 'gpp_maybe', rym_privado.enlace_cuenta(u.rol));
      perform rym_privado.encolar(u.id, 'alerta_seguridad', jsonb_build_object(
        'titulo', p_titulo, 'detalle', p_aviso_dueno, 'enlace', 'app/' || rym_privado.enlace_cuenta(u.rol)));
    end if;
  end if;
  -- ntfy (opcional): solo el título, sin correos ni redes (el servidor de ntfy es de un tercero)
  if v_ntfy ~ '^https://[a-z0-9.-]+/[A-Za-z0-9_-]{16,64}$'
     and to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is not null then
    begin
      execute 'select net.http_post(url := $1, body := $2)'
        using regexp_replace(v_ntfy, '/[^/]+$', ''),
              -- (en JSON literal: tools/fuentes.py toma cada palabra suelta entre comillas por un icono)
              jsonb_set('{"title": "Rico y Más · seguridad", "priority": 4, "tags": ["warning"]}'::jsonb
                          || jsonb_build_object('message', left(p_titulo, 120) || ' (detalles en admin/sistema)'),
                        '{topic}', to_jsonb(regexp_replace(v_ntfy, '^.*/', '')));
    exception when others then
      raise warning 'alerta: ntfy no respondió (%)', sqlerrm;
    end;
  end if;
  return true;
end $$;

create function rym_privado.tarea_alertas_seguridad() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_nuevas integer := 0;
  v_hora integer := extract(hour from now() at time zone 'America/Havana')::integer;
begin
  delete from rym.alertas_seguridad where creada < now() - interval '1 year';

  -- contraseñas incorrectas a una cuenta real
  for r in select i.email, count(*) as n from rym.intentos_acceso i
           where i.tipo = 'acceso' and not i.exito and i.fecha > now() - interval '15 minutes'
             and not rym_privado.cuenta_demo(i.email)
           group by i.email having count(*) >= 20 loop
    if rym_privado.alerta('acceso:' || r.email, 'contraseñas', 'Contraseñas incorrectas en una cuenta',
         r.n || ' contraseñas incorrectas en 15 minutos para ' || r.email || '.',
         (select u.id from rym.usuarios u where u.email = r.email),
         'Alguien probó ' || r.n || ' contraseñas incorrectas en tu cuenta en los últimos 15 minutos. Si no fuiste tú, usa una contraseña larga y activa la verificación en dos pasos.') then
      v_nuevas := v_nuevas + 1;
    end if;
  end loop;

  -- contraseñas incorrectas desde una misma conexión
  for r in select i.ip, count(*) as n, count(distinct i.email) as cuentas from rym.intentos_acceso i
           where i.tipo = 'acceso' and not i.exito and i.fecha > now() - interval '15 minutes'
             and i.ip <> 'desconocida' and not rym_privado.cuenta_demo(i.email)
           group by i.ip having count(*) >= 40 loop
    if rym_privado.alerta('red:' || r.ip, 'contraseñas', 'Muchos accesos fallidos desde una conexión',
         r.n || ' contraseñas incorrectas en 15 minutos desde ' || r.ip || ' a ' || r.cuentas || ' cuenta(s).') then
      v_nuevas := v_nuevas + 1;
    end if;
  end loop;

  -- códigos de la verificación en dos pasos incorrectos
  for r in select i.clave, count(*) as n, u.id as usuario, u.email from rym.intentos_seguridad i
           left join rym.usuarios u on u.id::text = i.clave
           where i.tipo = '2fa' and not i.exito and i.fecha > now() - interval '15 minutes'
           group by i.clave, u.id, u.email having count(*) >= 5 loop
    if rym_privado.alerta('2fa:' || r.clave, 'códigos', 'Códigos de verificación incorrectos',
         r.n || ' códigos de verificación incorrectos en 15 minutos en la cuenta ' || coalesce(r.email, r.clave)
           || ': alguien tiene su contraseña o una sesión abierta.',
         r.usuario,
         'Alguien escribió ' || r.n || ' códigos incorrectos de tu verificación en dos pasos: tiene tu contraseña o una sesión abierta. Cambia tu contraseña y cierra las demás sesiones.') then
      v_nuevas := v_nuevas + 1;
    end if;
  end loop;

  -- acciones sensibles de cuentas reales (una alerta por acción)
  for r in select a.id, a.fecha, a.actor, a.accion, a.detalle from rym.auditoria a
           where a.fecha > now() - interval '2 hours'
             and a.accion in ('Rol cambiado', 'Verificación en dos pasos desactivada', 'Verificación en dos pasos quitada',
                              'Invitación enviada', 'Invitación inicial de superadministrador', 'Invitación aceptada',
                              'Lote de pago exportado', 'Exportación de Finanzas', 'Sesiones cerradas por la administración',
                              'Método de pago cambiado', 'Ajuste cambiado')
             and not exists (select 1 from rym.usuarios u where u.id = a.actor_id and rym_privado.cuenta_demo(u.email))
           order by a.id loop
    if rym_privado.alerta('auditoria:' || r.id, 'acción sensible', r.accion,
         r.actor || ' · ' || r.accion || ' · ' || left(r.detalle, 300) || ' · '
           || to_char(r.fecha at time zone 'America/Havana', 'DD/MM HH24:MI') || ' (hora de Cuba)',
         null, null, date_trunc('hour', r.fecha)) then
      v_nuevas := v_nuevas + 1;
    end if;
  end loop;

  -- muchas consultas de documentos KYC por una persona
  for r in select coalesce(a.actor_id::text, a.actor) as quien, min(a.actor) as actor, count(*) as n from rym.auditoria a
           where a.accion = 'Documento KYC consultado' and a.fecha > now() - interval '1 hour'
           group by coalesce(a.actor_id::text, a.actor) having count(*) >= 20 loop
    if rym_privado.alerta('kyc:' || r.quien, 'datos sensibles', 'Muchas consultas de documentos KYC',
         r.actor || ' consultó ' || r.n || ' documentos KYC en la última hora.') then
      v_nuevas := v_nuevas + 1;
    end if;
  end loop;

  -- dinero de madrugada (cuentas reales, 23:00 a 6:00 en Cuba)
  if v_hora >= 23 or v_hora < 6 then
    for r in select a.id, a.fecha, a.actor, a.accion, a.detalle from rym.auditoria a
             where a.fecha > now() - interval '2 hours'
               and a.accion in ('Conciliación de pago', 'Liquidación ejecutada', 'Liquidación aprobada', 'Reembolso enviado',
                                'Reembolso aprobado', 'Movimiento bancario vinculado')
               and not exists (select 1 from rym.usuarios u where u.id = a.actor_id and rym_privado.cuenta_demo(u.email))
               and a.actor <> 'Sistema'
             order by a.id loop
      if rym_privado.alerta('noche:' || r.id, 'horario', 'Movimiento de dinero de madrugada',
           r.actor || ' · ' || r.accion || ' · ' || left(r.detalle, 300) || ' · '
             || to_char(r.fecha at time zone 'America/Havana', 'DD/MM HH24:MI') || ' (hora de Cuba)',
           null, null, date_trunc('hour', r.fecha)) then
        v_nuevas := v_nuevas + 1;
      end if;
    end loop;
  end if;

  return jsonb_build_object('alertas_nuevas', v_nuevas);
end $$;

revoke execute on function rym_privado.alerta(text, text, text, text, uuid, text, timestamptz) from public, anon, authenticated;
revoke execute on function rym_privado.tarea_alertas_seguridad() from public, anon, authenticated;

insert into rym.tareas_programadas (tarea, funcion, trabajo, horario, dominio, descripcion, manual, cada_min) values
  ('alertas_seguridad', 'tarea_alertas_seguridad', 'rym-alertas-seguridad', '*/10 * * * *', 'Plataforma',
   'Alertas de seguridad: ráfagas de contraseñas o códigos incorrectos, acciones sensibles y dinero de madrugada (campana, correo y ntfy).', true, 10)
on conflict (tarea) do nothing;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform rym_privado.programar_tareas();
  end if;
end $$;

-- Sesión elevada: queda en la auditoría (cuentas reales).
create or replace function public.rym_elevar(p_sesion text, p_codigo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador', 'seller', 'precios', 'operador', 'superadmin', 'ops', 'finanzas']);
  v_ok boolean;
  v_hasta timestamptz := now() + interval '10 minutes';
begin
  if rym_privado.cuenta_demo(yo.email) then
    if not rym_privado.verificar_segundo_factor(yo, p_codigo) then
      return jsonb_build_object('error', 'Código incorrecto. En las cuentas de prueba el código es 123456.');
    end if;
  else
    if not rym_privado.totp_activo(yo.id) then
      return jsonb_build_object('error', 'Activa primero la verificación en dos pasos en Mi cuenta → Seguridad.');
    end if;
    if rym_privado.intentos('2fa', yo.id::text, null, interval '15 minutes', true) >= 10 then
      return jsonb_build_object('error', 'Demasiados códigos incorrectos en esta cuenta. Espera 15 minutos e inténtalo de nuevo.');
    end if;
    v_ok := rym_privado.verificar_segundo_factor(yo, p_codigo);
    perform rym_privado.anotar_intento('2fa', yo.id::text, v_ok);
    if not v_ok then
      return jsonb_build_object('error', 'Código incorrecto. Revisa que la hora de tu teléfono esté bien o usa un código de respaldo.');
    end if;
  end if;
  if not rym_privado.cuenta_demo(yo.email) then
    perform rym_privado.auditar(yo, 'Sesión elevada', 'verificación en dos pasos');
  end if;
  update rym.sesiones set elevada_hasta = v_hasta where token_hash = rym_privado.hash_token(p_sesion);
  return jsonb_build_object('ok', true, 'hasta', v_hasta);
end $$;

-- Exportaciones de Finanzas: quedan en la auditoría.
create or replace function public.rym_finanzas_exportar(p_sesion text, p_tipo text, p_desde date, p_hasta date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir_rol(p_sesion, array['superadmin', 'finanzas', 'seller']);
  v_hasta date := coalesce(p_hasta, rym_privado.hoy_cuba());
  v_desde date := coalesce(p_desde, v_hasta - 30);
  v_seller text := case when yo.rol = 'seller' then yo.seller_id end;
  v jsonb;
begin
  if v_desde > v_hasta or v_hasta - v_desde > 400 then
    raise exception 'Elige un período de hasta 400 días.';
  end if;
  if yo.rol = 'seller' and p_tipo not in ('libro_ventas', 'liquidaciones') then
    raise exception 'Tu rol no permite esta exportación.' using errcode = '42501';
  end if;
  if p_tipo = 'libro_ventas' then
    v := rym_privado.libro_ventas(v_seller, v_desde, v_hasta, yo);
  elsif p_tipo = 'pagos' then
    select jsonb_build_object('columnas', jsonb_build_array('Pago', 'Creado', 'Estado', 'Método', 'Moneda', 'Referencia', 'Fecha del pago',
                                                            'Subtotal USD', 'Descuento USD', 'Envío USD', 'Impuestos USD', 'Recargo USD', 'Crédito USD',
                                                            'Total USD', 'Tasa', 'Total cobrado', 'Verificado', 'Verificado por', 'Pedidos', 'Tardío'),
      'filas', coalesce(jsonb_agg(jsonb_build_array(g.id, to_char(g.creado at time zone 'America/Havana', 'DD/MM/YYYY HH24:MI'), g.estado, m.nombre,
                g.moneda, coalesce(g.referencia, ''), coalesce(to_char(g.fecha_pago, 'DD/MM/YYYY'), ''), g.subtotal_usd, g.descuento_usd,
                g.envio_usd, g.iva_usd, g.igtf_usd, g.credito_usd, g.total_usd, g.tasa, g.total_bs,
                coalesce(to_char(g.verificado_el at time zone 'America/Havana', 'DD/MM/YYYY HH24:MI'), ''), coalesce(g.verificado_por, ''),
                (select string_agg(x.id, ' ' order by x.id) from rym.pedidos x where x.pago_id = g.id), case when g.tardio then 'sí' else '' end)
                order by g.creado, g.id), '[]'::jsonb))
      into v
    from rym.pagos g join rym.metodos_pago m on m.id = g.metodo
    where (g.creado at time zone 'America/Havana')::date between v_desde and v_hasta;
  elsif p_tipo = 'conciliaciones' then
    select jsonb_build_object('columnas', jsonb_build_array('Movimiento', 'Banco', 'Fecha', 'Referencia', 'Monto Bs', 'Descripción', 'Estado',
                                                            'Excepción', 'Pago', 'Nota', 'Resuelto por', 'Importado'),
      'filas', coalesce(jsonb_agg(jsonb_build_array(mv.id, mv.banco, to_char(mv.fecha, 'DD/MM/YYYY'), mv.referencia, mv.monto, mv.descripcion,
                mv.estado, coalesce(mv.excepcion, ''), coalesce(mv.pago_id, ''), coalesce(mv.nota, ''), coalesce(mv.resuelto_por, ''),
                to_char(mv.creado at time zone 'America/Havana', 'DD/MM/YYYY HH24:MI')) order by mv.fecha, mv.id), '[]'::jsonb))
      into v
    from rym.movimientos_banco mv where mv.fecha between v_desde and v_hasta;
  elsif p_tipo = 'liquidaciones' then
    select jsonb_build_object('columnas', jsonb_build_array('Liquidación', 'Comercio', 'Ciclo', 'Período', 'Pedidos', 'Bruto USD', 'Envío USD',
                                                            'Ajustes USD', 'Comisión USD', 'Tarifas USD', 'Neto USD', 'Tasa de pago', 'Neto Bs',
                                                            'Diferencial Bs', 'Referencia', 'Comprobante', 'Fecha'),
      'filas', coalesce(jsonb_agg(jsonb_build_array(l.id, l.seller_id, coalesce(l.ciclo, 'pagada'), l.periodo, array_to_string(l.pedidos, ' '),
                l.bruto_usd, l.envio_usd, l.ajustes_usd, l.comision_usd, l.tarifa_usd, l.neto_usd, l.tasa_pago, l.neto_bs, l.diferencial_bs,
                coalesce(l.referencia_pago, ''), l.comprobante, to_char(l.fecha, 'DD/MM/YYYY')) order by l.fecha, l.id), '[]'::jsonb))
      into v
    from rym.liquidaciones l where l.fecha between v_desde and v_hasta and (v_seller is null or l.seller_id = v_seller)
      and (v_seller is null or coalesce(l.ciclo, 'pagada') <> 'anulada');
  elsif p_tipo = 'comisiones' then
    select jsonb_build_object('columnas', jsonb_build_array('Pedido', 'Comercio', 'Liquidación', 'Fecha', 'Base USD', 'Comisión %', 'Comisión USD', 'Tarifa USD'),
      'filas', coalesce(jsonb_agg(jsonb_build_array(x.id, x.seller_id, l.id, to_char(l.fecha, 'DD/MM/YYYY'),
                (rym_privado.liquidacion_pedido(x) ->> 'base')::numeric, (rym_privado.liquidacion_pedido(x) ->> 'comision_pct')::numeric,
                (rym_privado.liquidacion_pedido(x) ->> 'comision')::numeric, (rym_privado.liquidacion_pedido(x) ->> 'tarifa')::numeric)
                order by l.fecha, x.id), '[]'::jsonb))
      into v
    from rym.liquidaciones l join rym.pedidos x on x.id = any (l.pedidos)
    where coalesce(l.ciclo, 'pagada') = 'pagada' and l.fecha between v_desde and v_hasta;
  elsif p_tipo = 'reembolsos' then
    select jsonb_build_object('columnas', jsonb_build_array('Reembolso', 'Pedido', 'Pago', 'Creado', 'Motivo', 'Monto USD', 'Estado', 'Destino',
                                                            'Moneda', 'Tasa de envío', 'Monto enviado', 'Referencia', 'Enviado'),
      'filas', coalesce(jsonb_agg(jsonb_build_array('R-' || r.id, r.pedido_id, coalesce(r.pago_id, ''),
                to_char(r.creado at time zone 'America/Havana', 'DD/MM/YYYY'), r.motivo, r.monto_usd, r.estado,
                coalesce(r.destino ->> 'tipo', ''), coalesce(r.moneda_envio, ''), r.tasa_envio, r.monto_enviado, coalesce(r.referencia, ''),
                coalesce(to_char(r.enviado_el at time zone 'America/Havana', 'DD/MM/YYYY'), '')) order by r.creado, r.id), '[]'::jsonb))
      into v
    from rym.reembolsos r where (r.creado at time zone 'America/Havana')::date between v_desde and v_hasta;
  elsif p_tipo = 'asientos' then
    select jsonb_build_object('columnas', jsonb_build_array('Asiento', 'Fecha', 'Evento', 'Referencia', 'Descripción', 'Cuenta', 'Seller', 'Debe USD', 'Haber USD'),
      'filas', coalesce(jsonb_agg(jsonb_build_array(a.id, to_char(a.fecha at time zone 'America/Havana', 'DD/MM/YYYY HH24:MI'), a.evento,
                a.referencia, a.descripcion, l.cuenta, coalesce(l.seller_id, ''), l.debe, l.haber) order by a.id, l.id), '[]'::jsonb))
      into v
    from rym.asientos a join rym.asiento_lineas l on l.asiento_id = a.id
    where (a.fecha at time zone 'America/Havana')::date between v_desde and v_hasta;
  else
    raise exception 'Esa exportación no existe.';
  end if;
  if jsonb_array_length(v -> 'filas') > 20000 then
    raise exception 'Son demasiadas filas: elige un período más corto.';
  end if;
  -- (queda en la auditoría: quién se llevó qué datos y de qué período)
  perform rym_privado.auditar(yo, 'Exportación de Finanzas', p_tipo || ' · ' || v_desde || ' a ' || v_hasta || ' · '
    || jsonb_array_length(v -> 'filas') || ' filas');
  return v || jsonb_build_object('tipo', p_tipo, 'desde', v_desde, 'hasta', v_hasta);
end $$;

