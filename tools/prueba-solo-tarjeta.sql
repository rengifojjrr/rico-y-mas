begin;
update rym.metodos_pago
set activo = false, actualizado = now(), por = 'Sistema (solo tarjeta por ahora)'
where id in ('zelle', 'transferencia', 'tropipay', 'efectivo') and activo;

select rym_privado.auditar(null::rym.usuarios, 'Método de pago cambiado',
       'Zelle, transferencia, Tropipay y efectivo: apagados; por ahora solo se paga con tarjeta (se encienden desde Métodos de pago)');
do $$
begin
  if exists (select 1 from rym.metodos_pago where id in ('zelle', 'transferencia', 'tropipay', 'efectivo') and activo) then raise exception 'FALLA: queda un método encendido'; end if;
  if not (select activo from rym.metodos_pago where id = 'tarjeta') then raise exception 'FALLA: la tarjeta se apagó'; end if;
  if not (select activo from rym.metodos_pago where id = 'credito') then raise exception 'FALLA: se tocó el crédito interno'; end if;
  raise notice 'ok: solo tarjeta (y el crédito interno)';
end $$;
rollback;
