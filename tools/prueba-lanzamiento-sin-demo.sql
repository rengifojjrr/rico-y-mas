-- Prueba de tools/lanzamiento-sin-demo.sql en una copia de la base (todo se deshace al final).
begin;
-- =========================================================================
-- Rico y Más — lanzamiento: se apagan las cuentas demo (11/12/2026).
-- Pasos 1 y 3 de «Apagar la demo cuando se lance» (docs/PRODUCCION.md).
-- NO es una migración: solo se corre en producción (la CI y la pila local
-- siguen usando la demo). Se aplicó con apply_migration («rym_lanzamiento_sin_demo»).
--   · las 9 cuentas de prueba (contraseña pública) quedan inactivas y sus
--     sesiones se cierran al momento;
--   · el reinicio de la demo queda apagado para todos (demo_activa = false).
-- Los comercios y productos de la semilla NO se tocan (decisión de Juan:
-- se quedan hasta que llegue el inventario real; paso 2 pendiente).
-- =========================================================================
update rym.usuarios set activo = false where rym_privado.cuenta_demo(email) and activo;
delete from rym.sesiones where usuario_id in (select id from rym.usuarios where rym_privado.cuenta_demo(email));
update rym.ajustes set valor = 'false'::jsonb, actualizado = now(), por = 'lanzamiento' where clave = 'demo_activa';
select rym_privado.auditar(null::rym.usuarios, 'Demo apagada',
       'Cuentas de prueba cerradas (sin sesiones) y reinicio de la demo apagado: lanzamiento');
do $$
declare r jsonb;
begin
  if exists (select 1 from rym.usuarios where rym_privado.cuenta_demo(email) and activo) then raise exception 'FALLA: quedan cuentas demo activas'; end if;
  if exists (select 1 from rym.sesiones s join rym.usuarios u on u.id = s.usuario_id where rym_privado.cuenta_demo(u.email)) then raise exception 'FALLA: quedan sesiones demo'; end if;
  if rym_privado.ajuste('demo_activa') <> 'false'::jsonb then raise exception 'FALLA: demo_activa sigue encendida'; end if;
  r := public.rym_acceder('comprador@demo.ricoymas', 'demo1234');
  if r ? 'token' or r->>'error' is null then raise exception 'FALLA: la cuenta demo sigue entrando: %', r; end if;
  raise notice 'ok: demo apagada · el acceso demo responde: %', r->>'error';
  if (select count(*) from rym.productos) = 0 then raise exception 'FALLA: se tocaron los productos'; end if;
  raise notice 'ok: los productos de la semilla siguen (%)', (select count(*) from rym.productos);
end $$;
rollback;
