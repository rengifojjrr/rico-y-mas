-- =========================================================================
-- Rico y Más — «¿Aceptas el pedido?» desde el Backoffice (11/12/2026)
-- -------------------------------------------------------------------------
-- Pagado el pedido (la tarjeta se aprueba al momento), queda «por aceptar»
-- hasta que el comercio dice sí. Mientras los comercios no usen su panel,
-- el superadministrador u Operaciones lo aceptan en su nombre desde el
-- detalle del pedido; el «no» es la cancelación por Operaciones de siempre
-- (rym_cancelar_ops: libera el stock y deja el reembolso a Finanzas).
-- Un pedido real pide una cuenta real con la sesión elevada (exigir_si_real),
-- como el resto de acciones sobre pedidos de personas reales.
-- =========================================================================

create or replace function public.rym_aceptar_pedido_ops(p_sesion text, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['superadmin', 'ops']);
  v rym.pedidos := rym_privado.bloquear_pedido(p_id, yo);
begin
  if v.id is null then
    raise exception 'No encontramos ese pedido.';
  end if;
  if v.estado <> 'por_aceptar' then
    raise exception 'El pedido % no está por aceptar.', p_id;
  end if;
  perform rym_privado.exigir_si_real(yo, rym_privado.pedido_real(v));
  update rym.pedidos set estado = 'preparando' where id = p_id;
  perform rym_privado.evento(p_id, 'Rico y Más', 'Pedido aceptado por Rico y Más en nombre del comercio, preparación iniciada', 'inventory_2');
  perform rym_privado.notificar('usr:' || v.comprador_id, 'El comercio está preparando tu pedido ' || p_id, 'inventory_2', 'tienda/pedido.html?id=' || p_id);
  perform rym_privado.notificar('seller:' || v.seller_id, 'Rico y Más aceptó en tu nombre el pedido ' || p_id || ': prepáralo', 'inventory_2', 'seller/pedido.html?id=' || p_id);
  perform rym_privado.auditar(yo, 'Pedido aceptado por Operaciones', p_id);
end $$;

revoke all on function public.rym_aceptar_pedido_ops(text, text) from public;
grant execute on function public.rym_aceptar_pedido_ops(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
