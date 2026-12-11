-- Rico y Más — se enciende el pago con tarjeta (Square).
-- Cambia UNA fila: rym.metodos_pago id 'tarjeta', activo false → true, con su
-- asiento en la auditoría. Mientras los secretos de Square sean de sandbox solo
-- las cuentas demo pueden pagar con tarjeta (rym_square_preparar, p_prueba).
-- Para apagarlo: admin → Métodos de pago → Tarjeta (rym_metodo_pago_guardar).
update rym.metodos_pago
set activo = true, actualizado = now(), por = 'Sistema (puesta en marcha de Square)'
where id = 'tarjeta' and not activo;

select rym_privado.auditar(null::rym.usuarios, 'Método de pago cambiado',
       (select nombre from rym.metodos_pago where id = 'tarjeta') || ': activado al poner en marcha el pago con tarjeta (Square)');
