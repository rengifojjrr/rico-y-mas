-- =========================================================================
-- ¿Cambió Tumbo? (solo lectura)
-- -------------------------------------------------------------------------
-- Vuelve a sacar la huella de Tumbo Market en el Supabase compartido y la
-- compara con la de tools/huella-tumbo-antes.json (sacada el 8/12/2026,
-- antes de aplicar nada de Rico y Más). Devuelve una fila por categoría con
-- «igual» o «CAMBIÓ» y, al final, «todo_igual». Se corre después de cada
-- migración de Rico y Más (execute_sql). Si algo cambió: parar, sacar el
-- detalle con tools/huella-tumbo.sql y compararlo con
-- `node tools/comparar-huella-tumbo.js tools/huella-tumbo-antes.json <detalle.json>`.
--
-- Nota: el número de objetos de los buckets de Tumbo no entra en la
-- comparación (sus usuarios suben y borran archivos); se muestra aparte.
-- =========================================================================
with funciones as (
  select p.oid::regprocedure::text as firma,
         md5(pg_get_functiondef(p.oid)) as def,
         md5(coalesce(p.proacl::text, '') || '|' || pg_get_userbyid(p.proowner) || '|' || coalesce(array_to_string(p.proconfig, ','), '')) as permisos
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'tm\_%'
), tablas as (
  select table_schema as esquema, count(distinct table_name) as n,
         md5(string_agg(table_name || '.' || column_name || ':' || data_type || ':' || coalesce(column_default, ''), ',' order by table_name, ordinal_position)) as columnas
  from information_schema.columns
  where table_schema in ('tumbo', 'tumbo_privado')
    and table_name in (select tablename from pg_tables where schemaname in ('tumbo', 'tumbo_privado'))
  group by table_schema
), ahora(categoria, valor) as (
  values
    ('n_funciones', (select count(*)::text from funciones)),
    ('funciones_def', (select md5(string_agg(firma || ':' || def, ',' order by firma)) from funciones)),
    ('funciones_permisos', (select md5(string_agg(firma || ':' || permisos, ',' order by firma)) from funciones)),
    ('tablas', (select md5(string_agg(esquema || ':' || n || ':' || columnas, ',' order by esquema)) from tablas)),
    ('n_tablas', (select sum(n)::text from tablas)),
    ('cron', (select md5(string_agg(jobname || ':' || schedule || ':' || active || ':' || md5(command), ',' order by jobname)) from cron.job where jobname like 'tumbo-%')),
    ('n_cron', (select count(*)::text from cron.job where jobname like 'tumbo-%')),
    ('buckets', (select md5(string_agg(id || ':' || public || ':' || coalesce(file_size_limit::text, '') || ':' || coalesce(allowed_mime_types::text, ''), ',' order by id)) from storage.buckets where id like 'tumbo-%')),
    ('politicas_storage', (select md5(coalesce(string_agg(policyname || ':' || cmd || ':' || coalesce(qual, '') || ':' || coalesce(with_check, ''), ',' order by policyname), '')) from pg_policies where schemaname = 'storage' and (coalesce(qual, '') || coalesce(with_check, '') || policyname) ilike '%tumbo%'))
), antes(categoria, valor) as (
  values
    ('n_funciones', '267'),
    ('funciones_def', '67c1e3fcff731548b96afd52f2465da3'),
    ('funciones_permisos', 'ff730deff340073b89a13d058effa550'),
    ('tablas', '221e224635da0422c4f4921b8ae62247'),
    ('n_tablas', '133'),
    ('cron', '8aac3d7789cadca7e8eeb986d84edbc6'),
    ('n_cron', '12'),
    ('buckets', '97bf61dc03977f861fb7ed23bca553b7'),
    ('politicas_storage', 'd41d8cd98f00b204e9800998ecf8427e')
), cmp as (
  select a.categoria, a.valor as antes, h.valor as ahora,
         case when a.valor is not distinct from h.valor then 'igual' else 'CAMBIÓ' end as estado
  from antes a join ahora h using (categoria)
)
select categoria, estado, antes, ahora from cmp
union all
select 'todo_igual', case when bool_and(estado = 'igual') then 'igual' else 'CAMBIÓ' end, null, null from cmp
union all
select 'objetos_storage_tumbo (informativo)', 'info', '2', (select count(*)::text from storage.objects where bucket_id like 'tumbo-%');
