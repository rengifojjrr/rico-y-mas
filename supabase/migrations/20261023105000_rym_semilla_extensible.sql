-- =========================================================================
-- Rico y Más — Reinicio de la demo extensible por dominio
-- -------------------------------------------------------------------------
-- Cada equipo de las olas siguientes aporta, si lo necesita,
-- rym_privado.sembrar_ext_<dominio>(p_auditoria boolean): limpia sus
-- propias tablas (DELETE con WHERE: el proyecto usa pg-safeupdate) y siembra
-- sus datos de demostración. El reinicio las llama todas, en orden
-- alfabético, después de la semilla base.
-- Solo agrega: redefine rym_reiniciar_demo (desde la migración de fundaciones).
-- =========================================================================

create function rym_privado.sembrar_extensiones(p_auditoria boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  f text;
begin
  for f in
    select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'rym_privado' and p.proname like 'sembrar\_ext\_%'
      and pg_get_function_identity_arguments(p.oid) = 'p_auditoria boolean'
    order by p.proname
  loop
    execute format('select rym_privado.%I($1)', f) using p_auditoria;
  end loop;
end $$;

create or replace function public.rym_reiniciar_demo(p_sesion text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['superadmin']);
begin
  truncate rym.notificaciones_leidas, rym.notificaciones, rym.liquidaciones,
           rym.disputas, rym.pedido_eventos, rym.pedido_items, rym.reembolsos, rym.pedidos,
           rym.carrito_items, rym.direcciones restart identity;
  update rym.archivos set estado = 'descartado', motivo = 'reinicio de la demo' where estado <> 'descartado';
  -- (con WHERE explícito: el proyecto usa pg-safeupdate, que rechaza DELETE sin condición)
  delete from rym.salida where plantilla in ('pago_confirmado', 'pedido_despachado', 'pedido_listo_retiro', 'pago_por_vencer',
                                               'pedido_por_aceptar', 'reclamo_actualizado', 'reembolso_enviado', 'liquidacion_pagada');
  delete from rym.productos where sku is not null;
  delete from rym.seller_documentos where seller_id is not null;
  delete from rym.sellers_kyc where seller_id is not null;
  perform rym_privado.sembrar(false);
  perform rym_privado.sembrar_extensiones(false);
  perform rym_privado.auditar(yo, 'Demo reiniciada', 'Datos de negocio restaurados a la semilla');
end $$;

revoke execute on all functions in schema rym_privado from public, anon, authenticated;

notify pgrst, 'reload schema';
