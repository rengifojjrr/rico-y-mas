-- =========================================================================
-- Rico y Más — admin/sistema no se cae en el proyecto compartido
-- -------------------------------------------------------------------------
-- rym_sistema buscaba la última corrida de cada trabajo rym-* recorriendo
-- entero cron.job_run_details. En el proyecto compartido esa tabla es de
-- todas las apps (42 trabajos, ~460.000 filas, 122 MB) y solo tiene índice
-- por runid: la consulta tardaba 4 s y la API (anon: statement_timeout de
-- 3 s) devolvía 57014, así que admin/sistema no cargaba. Ahora lee solo las
-- últimas 50.000 corridas por un rango de la clave primaria (unos 3 días y
-- medio con el ritmo actual; 0,18 s). Si una tarea diaria quedara fuera de
-- esa ventana, su última corrida sigue en rym.tareas_ejecuciones.
-- Solo redefine public.rym_sistema (create or replace, misma firma) y
-- repite sus permisos. Solo lee cron.job_run_details: no toca nada de otra app.
-- =========================================================================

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
                   -- solo las últimas 50.000 corridas (rango de la clave primaria): la tabla es de
                   -- todas las apps del proyecto y no tiene índice por jobid ni por fecha
                   where x.runid > (select coalesce(max(y.runid), 0) - 50000 from cron.job_run_details y)
                     and x.jobid in (select jobid from j) and x.start_time > now() - interval '3 days'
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


revoke all on function public.rym_sistema(text) from public;
grant execute on function public.rym_sistema(text) to anon, authenticated;
