-- =========================================================================
-- Huella de Tumbo Market en el Supabase compartido (solo lectura)
-- -------------------------------------------------------------------------
-- Rico y Más vive en el mismo proyecto que Tumbo. Esta consulta NO cambia
-- nada: solo lee el catálogo y devuelve un JSON con lo que identifica a
-- Tumbo, para comprobar que aplicar una migración de Rico y Más no lo tocó:
--   · md5 de la definición (y de los permisos) de cada función public.tm_*;
--   · número de tablas de los esquemas tumbo y tumbo_privado, y md5 de sus
--     columnas;
--   · los trabajos de pg_cron tumbo-* (nombre, horario, activo y md5 del
--     comando);
--   · los buckets tumbo-* y el md5 de las políticas de storage que los nombran.
-- Las funciones de borde tumbo-* se leen aparte, con list_edge_functions.
--
-- Uso: ejecutar con execute_sql (o psql) y guardar el resultado; después
-- `node tools/comparar-huella-tumbo.js tools/huella-tumbo-antes.json <nueva.json>`.
-- =========================================================================
with funciones as (
  select p.oid::regprocedure::text as firma,
         md5(pg_get_functiondef(p.oid)) as def,
         md5(coalesce(p.proacl::text, '') || '|' || pg_get_userbyid(p.proowner) || '|' || coalesce(array_to_string(p.proconfig, ','), '')) as permisos
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'tm\_%'
), tablas as (
  select table_schema as esquema, count(distinct table_name) as n,
         md5(string_agg(table_name || '.' || column_name || ':' || data_type || ':' || coalesce(column_default, ''), ','
                        order by table_name, ordinal_position)) as columnas
  from information_schema.columns
  where table_schema in ('tumbo', 'tumbo_privado')
    and table_name in (select tablename from pg_tables where schemaname in ('tumbo', 'tumbo_privado'))
  group by table_schema
)
select json_build_object(
  'funciones', (select json_object_agg(firma, json_build_object('def', def, 'permisos', permisos) order by firma) from funciones),
  'n_funciones', (select count(*) from funciones),
  'tablas', (select json_object_agg(esquema, json_build_object('n', n, 'columnas', columnas) order by esquema) from tablas),
  'cron', (select json_agg(json_build_object('nombre', jobname, 'horario', schedule, 'activo', active, 'comando', md5(command)) order by jobname)
           from cron.job where jobname like 'tumbo-%'),
  'buckets', (select json_agg(json_build_object('id', id, 'publico', public, 'limite', file_size_limit, 'tipos', allowed_mime_types) order by id)
              from storage.buckets where id like 'tumbo-%'),
  'politicas_storage', (select md5(coalesce(string_agg(policyname || ':' || cmd || ':' || coalesce(qual, '') || ':' || coalesce(with_check, ''), ',' order by policyname), ''))
                        from pg_policies where schemaname = 'storage' and (coalesce(qual, '') || coalesce(with_check, '') || policyname) ilike '%tumbo%')
) as huella;
