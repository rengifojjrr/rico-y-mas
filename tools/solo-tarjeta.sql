-- =========================================================================
-- Rico y Más — por ahora solo se paga con tarjeta (Square) (11/12/2026).
-- Pedido de Juan: el checkout ofrece solo los métodos activados, y hoy es
-- solo la tarjeta; los demás se encienden luego desde el panel
-- (Backoffice → Métodos de pago, rym_metodo_pago_guardar).
-- NO es una migración: solo se corre en producción (la CI y la pila local
-- siguen pagando con Zelle y los demás). Se aplica con apply_migration
-- («rym_solo_tarjeta»).
-- Cambia 4 filas de rym.metodos_pago: zelle, transferencia, tropipay y
-- efectivo pasan a activo = false. La tarjeta sigue activa; el crédito
-- interno no se toca. Los pagos ya creados con esos métodos no cambian.
-- =========================================================================
update rym.metodos_pago
set activo = false, actualizado = now(), por = 'Sistema (solo tarjeta por ahora)'
where id in ('zelle', 'transferencia', 'tropipay', 'efectivo') and activo;

select rym_privado.auditar(null::rym.usuarios, 'Método de pago cambiado',
       'Zelle, transferencia, Tropipay y efectivo: apagados; por ahora solo se paga con tarjeta (se encienden desde Métodos de pago)');
