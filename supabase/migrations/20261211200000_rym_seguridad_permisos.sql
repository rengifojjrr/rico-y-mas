-- =========================================================================
-- Rico y Más — seguridad: la API la llama solo anon
-- -------------------------------------------------------------------------
-- El navegador llama a /rest/v1/rpc/rym_* con la clave publicable (rol anon)
-- y la sesión propia de Rico y Más (p_sesion); las funciones de borde, con la
-- clave de servicio; pg_cron, como postgres. Nadie las llama como
-- authenticated: ese rol es el de Supabase Auth, que usan otras apps del
-- proyecto compartido. Hasta ahora cada función tenía execute también para
-- authenticated (por los permisos por omisión de public y las migraciones),
-- y el asesor de Supabase avisaba de cada una (authenticated_security_
-- definer_function_executable). Aquí se le quita, solo a lo de esta app:
-- las funciones public.rym_* (lista blanca por prefijo; nada de iamigo_ ni
-- de otra app). Los permisos por omisión de public no se tocan (regla 4 del
-- CLAUDE.md): una función rym_* nueva debe revocar authenticated en su
-- migración; tools/api-seguridad.js falla si alguna lo puede ejecutar.
-- Lo comprueba antes, en la nube, el SELECT de lo que toca:
--   select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and p.proname like 'rym\_%'
--     and has_function_privilege('authenticated', p.oid, 'execute');
-- =========================================================================

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname like 'rym\_%'
      and p.proname not like 'iamigo\_%'
      and has_function_privilege('authenticated', p.oid, 'execute')
  loop
    execute format('revoke execute on function %s from authenticated', f);
  end loop;
end $$;
