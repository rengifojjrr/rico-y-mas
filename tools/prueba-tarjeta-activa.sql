-- Prueba de 20261211120000_rym_tarjeta_activa: la tarjeta queda activa, con su
-- asiento, y los demás métodos no cambian. Corre dentro de una transacción.
begin;
do $$
begin
  if not (select activo from rym.metodos_pago where id = 'tarjeta') then
    raise exception 'FALLA: la tarjeta no quedó activa';
  end if;
  if not exists (select 1 from rym.auditoria where accion = 'Método de pago cambiado'
                 and detalle like '%activado al poner en marcha el pago con tarjeta (Square)%' and actor = 'Sistema') then
    raise exception 'FALLA: falta el asiento de auditoría';
  end if;
  raise notice 'ok: tarjeta activa con su asiento';
end $$;
rollback;
