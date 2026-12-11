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
