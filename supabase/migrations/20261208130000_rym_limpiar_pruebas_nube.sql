-- =========================================================================
-- Rico y Más · limpieza de las cuentas de prueba que dejaron las suites en la nube
-- =========================================================================
-- El 8/12/2026 se corrieron contra la nube verificar-beta, e2e-cuentas y
-- verificar-rls sin RYM_SUPERADMIN. Esas suites registran compradores con
-- correos de prueba (`…@correo-demo.test`, `prueba+…@ejemplo.com`) y dos de
-- ellos hicieron pedidos. Para rym_privado.reinicio_borra_reales() son
-- personas reales (no están en rym_privado.cuenta_demo), así que el reinicio
-- de la demo que piden las cuentas de prueba quedó bloqueado («Hay datos de
-- personas o comercios reales (pedidos y pagos)…»). Es lo correcto en
-- producción: lo que falló fue correr esas suites en la nube sin la cuenta
-- real de superadministración que piden (tools/reinicio-comun.js).
--
-- Esta migración borra SOLO esas cuatro cuentas, por correo exacto, y lo que
-- cuelga de ellas: 5 pedidos con sus renglones, eventos y envíos; 5 pagos
-- con sus eventos y su evaluación de riesgo; y libera el stock que esos
-- pedidos abiertos tenían reservado. Antes, un SELECT en la nube listó
-- exactamente eso. No cambia ninguna regla: el reinicio sigue negándose
-- mientras haya datos de personas reales.
--
-- Si alguna de esas cuentas tuviera algo más (reclamos, reembolsos, saldo a
-- favor, reseñas, chats, tickets, archivos, invitaciones…), no borra nada y
-- falla: eso ya no sería solo lo que dejaron las pruebas y hay que mirarlo.
-- En una base sin esas cuentas (la local, la CI) no hace nada.
-- =========================================================================

do $$
declare
  v_t uuid[];
  v_p text[];
  v_g text[];
  v_otros text;
begin
  select array_agg(u.id) into v_t
  from rym.usuarios u
  where u.email in ('prueba+1796765919212@ejemplo.com',
                    'e2e-mxf8r657@correo-demo.test',
                    'carrera-1796768781098@correo-demo.test',
                    'precio-1796768801394@correo-demo.test')
    and not rym_privado.cuenta_demo(u.email)
    and u.rol = 'comprador' and u.seller_id is null
    and u.creado >= timestamptz '2026-12-08 00:00:00+00';
  if v_t is null then
    return;
  end if;

  select coalesce(array_agg(p.id), '{}') into v_p from rym.pedidos p where p.comprador_id = any (v_t);
  select coalesce(array_agg(g.id), '{}') into v_g from rym.pagos g where g.comprador_id = any (v_t);

  select string_agg(x.k, ', ') into v_otros
  from (
    select 'un pago de esas cuentas paga un pedido ajeno' k
      where exists (select 1 from rym.pedidos p where p.pago_id = any (v_g) and not (p.id = any (v_p)))
    union all select 'pedidos de esas cuentas pagados con un pago ajeno'
      where exists (select 1 from rym.pedidos p where p.id = any (v_p) and p.pago_id is not null and not (p.pago_id = any (v_g)))
    union all select 'disputas' where exists (select 1 from rym.disputas d where d.pedido_id = any (v_p) or d.comprador_id = any (v_t))
    union all select 'reembolsos' where exists (select 1 from rym.reembolsos r where r.pedido_id = any (v_p) or r.comprador_id = any (v_t))
    union all select 'creditos' where exists (select 1 from rym.creditos c where c.usuario_id = any (v_t))
    union all select 'cancelaciones' where exists (select 1 from rym.cancelaciones c where c.pedido_id = any (v_p))
    union all select 'solicitudes_cancelacion' where exists (select 1 from rym.solicitudes_cancelacion c where c.pedido_id = any (v_p))
    union all select 'incidencias' where exists (select 1 from rym.incidencias i where i.pedido_id = any (v_p))
    union all select 'devoluciones' where exists (select 1 from rym.devoluciones d where d.pedido_id = any (v_p))
    union all select 'chat' where exists (select 1 from rym.chat_mensajes m where m.pedido_id = any (v_p) or m.autor_id = any (v_t))
    union all select 'notas_pedido' where exists (select 1 from rym.notas_pedido n where n.pedido_id = any (v_p))
    union all select 'tickets' where exists (select 1 from rym.tickets t where t.pedido_id = any (v_p) or t.usuario_id = any (v_t))
    union all select 'resenas' where exists (select 1 from rym.resenas r where r.pedido_id = any (v_p) or r.comprador_id = any (v_t))
    union all select 'preguntas' where exists (select 1 from rym.preguntas q where q.autor_id = any (v_t))
    union all select 'denuncias' where exists (select 1 from rym.denuncias d where d.autor_id = any (v_t))
    union all select 'promociones_aplicadas' where exists (select 1 from rym.promociones_aplicadas a
                                                           where a.comprador_id = any (v_t) or a.pedido_id = any (v_p) or a.pago_id = any (v_g))
    union all select 'movimientos_banco' where exists (select 1 from rym.movimientos_banco m where m.pago_id = any (v_g))
    union all select 'compradores_riesgo' where exists (select 1 from rym.compradores_riesgo c where c.usuario_id = any (v_t))
    union all select 'invitaciones' where exists (select 1 from rym.invitaciones i where i.usuario_id = any (v_t) or i.invitado_por = any (v_t))
    union all select 'archivos' where exists (select 1 from rym.archivos a where a.propietario = any (v_t))
  ) x;
  if v_otros is not null then
    raise exception 'Limpieza de pruebas: esas cuentas tienen más de lo esperado (%); no se borra nada.', v_otros;
  end if;

  -- el stock que reservaban sus pedidos abiertos (sumado por SKU: un UPDATE … FROM
  -- con varias filas por producto aplicaría solo una; los combos los mueve su disparador)
  update rym.productos p set stock_res = greatest(0, p.stock_res - i.cant), actualizado = now()
  from (select it.sku, sum(it.cant)::integer as cant
        from rym.pedido_items it join rym.pedidos pe on pe.id = it.pedido_id
        where pe.id = any (v_p) and pe.estado in ('pago_por_verificar', 'por_aceptar', 'preparando', 'listo')
        group by it.sku) i
  where p.sku = i.sku;

  delete from rym.envios e where e.pedido_id = any (v_p);
  delete from rym.riesgo_pagos r where r.pago_id = any (v_g) or r.comprador_id = any (v_t);
  delete from rym.pedidos p where p.id = any (v_p);          -- renglones y eventos: en cascada
  delete from rym.pago_eventos e where e.pago_id = any (v_g);
  delete from rym.pagos g where g.id = any (v_g);
  delete from rym.usuarios u where u.id = any (v_t);         -- sesiones, direcciones, carrito, 2FA…: en cascada

  raise notice 'Limpieza de pruebas: % cuentas, % pedidos y % pagos borrados.',
    cardinality(v_t), cardinality(v_p), cardinality(v_g);
end $$;
