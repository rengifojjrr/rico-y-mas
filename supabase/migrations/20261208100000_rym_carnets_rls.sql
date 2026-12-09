-- =========================================================================
-- Rico y Más — RLS en las tablas de carnets de rym_privado
-- -------------------------------------------------------------------------
-- carnets_direccion y carnets_pedido guardan el carnet de identidad del
-- destinatario: el dato personal más sensible de la app. Ya estaban fuera de
-- la API (rym_privado no se expone y anon/authenticated no tienen permisos),
-- pero eran las únicas tablas de Rico y Más sin RLS. Con RLS activo y sin
-- políticas, un permiso concedido por error no las abriría.
-- Las funciones que las leen son security definer del mismo dueño (postgres),
-- que no queda sujeto a RLS (no se usa FORCE): siguen funcionando igual.
-- Solo toca estas dos tablas de rym_privado. No crea funciones.
-- =========================================================================

alter table rym_privado.carnets_direccion enable row level security;
alter table rym_privado.carnets_pedido enable row level security;
