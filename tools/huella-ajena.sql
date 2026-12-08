-- =========================================================================
-- Huella de lo ajeno (solo lectura)
-- -------------------------------------------------------------------------
-- Una fila por categoría con el número de objetos y un md5 de todo lo que
-- NO es de Rico y Más en el Supabase compartido: funciones, tablas y vistas,
-- políticas, disparadores, trabajos de pg_cron, buckets, extensiones,
-- disparadores de eventos, permisos por omisión, esquemas y roles.
--
-- Se saca antes de la primera migración y después de cada una (execute_sql)
-- y se compara: si una categoría cambia, parar y ver qué fue. Complementa a
-- tools/comparar-huella-tumbo.sql, que mira solo Tumbo y con más detalle.
--
-- Excluye solo lo nuestro: los esquemas rym y rym_privado, las funciones
-- public.rym_*, los trabajos rym-* y los buckets rym-*. Las particiones
-- (realtime crea una por día) no entran: cambian solas.
-- =========================================================================
with esq_fuera(nspname) as (
  values ('rym'), ('rym_privado'), ('pg_catalog'), ('information_schema'), ('pg_toast')
), ns as (
  select n.oid, n.nspname from pg_namespace n
  where n.nspname not in (select nspname from esq_fuera)
    and n.nspname not like 'pg\_temp\_%' and n.nspname not like 'pg\_toast\_temp\_%'
), funciones as (
  select p.oid::regprocedure::text as firma,
         md5(pg_get_functiondef(p.oid) || '|' || coalesce(p.proacl::text, '') || '|' ||
             pg_get_userbyid(p.proowner) || '|' || coalesce(array_to_string(p.proconfig, ','), '')) as h
  from pg_proc p join ns on ns.oid = p.pronamespace
  where p.prokind in ('f', 'p')
    and not (ns.nspname = 'public' and p.proname like 'rym\_%')
), relaciones as (
  select ns.nspname || '.' || c.relname as nombre,
         md5(c.relkind::text || '|' || coalesce(c.relacl::text, '') || '|' || c.relrowsecurity || '|' ||
             c.relforcerowsecurity || '|' || pg_get_userbyid(c.relowner) || '|' ||
             coalesce((select string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || a.attnotnull, ',' order by a.attnum)
                       from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped), '')) as h
  from pg_class c join ns on ns.oid = c.relnamespace
  where c.relkind in ('r', 'p', 'v', 'm', 'f') and not c.relispartition
), politicas as (
  select schemaname || '.' || tablename || '.' || policyname as nombre,
         md5(cmd || '|' || coalesce(roles::text, '') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') || '|' || permissive) as h
  from pg_policies
  where schemaname not in ('rym', 'rym_privado')
), disparadores as (
  select ns.nspname || '.' || c.relname || '.' || t.tgname as nombre,
         md5(t.tgfoid::regprocedure::text || '|' || t.tgenabled::text || '|' || t.tgtype) as h
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join ns on ns.oid = c.relnamespace
  where not t.tgisinternal and not c.relispartition
), cron_ajeno as (
  select coalesce(jobname, '(sin nombre ' || jobid || ')') as nombre,
         md5(schedule || '|' || command || '|' || active || '|' || username || '|' || database) as h
  from cron.job where coalesce(jobname, '') not like 'rym-%'
), buckets as (
  select id as nombre,
         md5(public || '|' || coalesce(file_size_limit::text, '') || '|' || coalesce(allowed_mime_types::text, '')) as h
  from storage.buckets where id not like 'rym-%'
), extensiones as (
  select e.extname as nombre, md5(e.extversion || '|' || n.nspname) as h
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace
), eventos as (
  select evtname as nombre, md5(evtevent || '|' || evtfoid::regprocedure::text || '|' || evtenabled::text || '|' || coalesce(evttags::text, '')) as h
  from pg_event_trigger
), por_omision as (
  select pg_get_userbyid(d.defaclrole) || '.' || coalesce(n.nspname, '*') || '.' || d.defaclobjtype::text as nombre,
         md5(d.defaclacl::text) as h
  from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace
), esquemas as (
  select ns.nspname as nombre, md5(pg_get_userbyid(n.nspowner) || '|' || coalesce(n.nspacl::text, '')) as h
  from ns join pg_namespace n on n.oid = ns.oid
), roles as (
  select rolname as nombre,
         md5(rolsuper || '|' || rolinherit || '|' || rolcreaterole || '|' || rolcreatedb || '|' || rolcanlogin || '|' ||
             rolbypassrls || '|' || coalesce(array_to_string(rolconfig, ','), '')) as h
  from pg_roles
), todo(categoria, nombre, h) as (
  select 'funciones', firma, h from funciones
  union all select 'relaciones', nombre, h from relaciones
  union all select 'politicas', nombre, h from politicas
  union all select 'disparadores', nombre, h from disparadores
  union all select 'cron', nombre, h from cron_ajeno
  union all select 'buckets', nombre, h from buckets
  union all select 'extensiones', nombre, h from extensiones
  union all select 'eventos', nombre, h from eventos
  union all select 'por_omision', nombre, h from por_omision
  union all select 'esquemas', nombre, h from esquemas
  union all select 'roles', nombre, h from roles
)
select categoria, count(*) as n, md5(string_agg(nombre || '=' || h, ',' order by nombre)) as huella
from todo group by categoria order by categoria;
