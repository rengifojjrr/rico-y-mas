-- Quita Rico y Más de un proyecto Supabase sin tocar nada más.
--
-- Antes de borrar comprueba que los esquemas `rym` y `rym_privado` son
-- los de Rico y Más y que ningún objeto de fuera depende de ellos; si algo no
-- cuadra, se detiene sin borrar nada. Las funciones public.rym_* se borran
-- por firma exacta (una función de otra aplicación con el mismo nombre no se
-- toca). De los buckets de Storage de Rico y Más (rym-publico, rym-espera y
-- rym-privado) se borran los archivos de Rico y Más, y el bucket solo si queda
-- vacío; ningún otro bucket se toca. Donde Storage no deja borrar por SQL
-- (Supabase protege storage.objects y storage.buckets: exige su API), se
-- avisa y ese bucket queda para vaciarlo y borrarlo desde el panel, sin
-- detener el retiro. Todo lo demás ocurre en una sola sentencia: o se borra
-- todo o nada.
do $$
declare
  firmas text[] := array[
    -- Cuba y compra (migraciones rym_cuba y rym_compra)
    'public.rym_direcciones_carnet(text)', 'public.rym_ubicacion_guardar(text,text)', 'public.rym_cobertura_municipio(text)',
    'public.rym_zonas_entrega(text)', 'public.rym_zona_entrega_guardar(text,jsonb)', 'public.rym_zona_entrega_quitar(text,bigint)',
    'public.rym_cobertura(text,text)', 'public.rym_cobertura_guardar(text,text,jsonb)', 'public.rym_repartidor_entregas(text)',
    'public.rym_entrega_entregado(text,text,jsonb)', 'public.rym_entrega_fallida(text,text,text)', 'public.rym_entrega_reprogramar(text,text,date,text)',
    'public.rym_direccion_error(text,text,text)', 'public.rym_pedido_corregir_direccion(text,text,jsonb)', 'public.rym_repartidor_zona(text,uuid,text[],text[])',
    'public.rym_producto_detalles(text,text,jsonb)',
    'public.rym_combo_guardar(text,text,jsonb)', 'public.rym_mas_vendidos(text)', 'public.rym_carrito_mas_vendido(text,text)',
    'public.rym_comprar_de_nuevo(text,text)', 'public.rym_sugerencias(text[],text)',
    'public.rym_acceder(text,text)', 'public.rym_registrar(text,text,text)', 'public.rym_sesion(text)',
    'public.rym_salir(text)', 'public.rym_cargar(text)', 'public.rym_cargar(text,text)',
    'public.rym_auditoria(text,bigint,text)', 'public.rym_marcar_notificaciones_leidas(text)',
    'public.rym_carrito_poner(text,text,integer)', 'public.rym_carrito_quitar(text,text)',
    'public.rym_fusionar_carrito(text,jsonb)', 'public.rym_direccion_agregar(text,jsonb)',
    'public.rym_direccion_quitar(text,uuid)', 'public.rym_crear_pedido(text,text,uuid,text,text)',
    'public.rym_crear_pedido(text,text,uuid,text,text,numeric)', 'public.rym_conciliar_pago(text,text)',
    'public.rym_rechazar_pago(text,text,text)', 'public.rym_aceptar_pedido(text,text)', 'public.rym_aceptar_pedido_ops(text,text)',
    'public.rym_marcar_listo(text,text,numeric)', 'public.rym_despachar(text,text)',
    'public.rym_confirmar_entrega(text,text)', 'public.rym_cancelar_pedido(text,text,text)',
    'public.rym_abrir_disputa(text,text,text,text,text[])', 'public.rym_responder_disputa(text,text,text,text[])',
    'public.rym_resolver_disputa(text,text,text,text)', 'public.rym_cerrar_devolucion(text,text,boolean)',
    'public.rym_cerrar_ventana(text,text)', 'public.rym_ejecutar_liquidacion(text,text)',
    'public.rym_ejecutar_liquidacion(text,text,text[])', 'public.rym_guardar_producto(text,jsonb,boolean)',
    'public.rym_ajustar_producto(text,text,text,numeric)', 'public.rym_pausar_producto(text,text,boolean)',
    'public.rym_moderar_producto(text,text,boolean,text)', 'public.rym_decidir_kyc(text,text,text,text)',
    'public.rym_reiniciar_demo(text)',
    -- ola 0 (fundaciones)
    'public.rym_ajustes_publicos()', 'public.rym_ajuste_guardar(text,text,jsonb)',
    'public.rym_archivo_preparar(text,text,text,text,bigint,text)', 'public.rym_archivo_confirmar(text,uuid)',
    'public.rym_archivo_confirmar(text,uuid,text)',
    'public.rym_archivo_acceso(text,uuid)', 'public.rym_salida_listar(text,text,bigint)',
    'public.rym_salida_marcar(text,bigint,text,text)', 'public.rym_reembolsos(text)', 'public.rym_archivos_limpiar()',
    -- ola 1 (cuentas)
    'public.rym_acceder_2fa(text,text)', 'public.rym_elevar(text,text)', 'public.rym_registrar(text,text,text,text,text)',
    'public.rym_perfil(text)', 'public.rym_perfil_guardar(text,jsonb)', 'public.rym_clave_cambiar(text,text,text)',
    'public.rym_clave_recuperar(text)', 'public.rym_clave_enlace(text)', 'public.rym_clave_restablecer(text,text)',
    'public.rym_verificacion_enviar(text,text)', 'public.rym_verificacion_confirmar(text,text,text)',
    'public.rym_sesiones(text)', 'public.rym_sesion_cerrar(text,uuid)', 'public.rym_sesiones_cerrar_otras(text)',
    'public.rym_2fa_iniciar(text,text)', 'public.rym_2fa_confirmar(text,text)', 'public.rym_2fa_desactivar(text,text)',
    'public.rym_2fa_respaldo(text,text)', 'public.rym_cuenta_eliminar(text,text,text)',
    'public.rym_invitar(text,text,text,jsonb)', 'public.rym_invitaciones(text)', 'public.rym_invitacion_revocar(text,uuid)',
    'public.rym_invitacion_ver(text)', 'public.rym_invitacion_aceptar(text,text,text,text)',
    'public.rym_equipo(text)', 'public.rym_equipo_quitar(text,uuid)', 'public.rym_permisos(text)',
    'public.rym_permiso_asignar(text,uuid,text,boolean)', 'public.rym_admin_usuarios(text,text,text)',
    'public.rym_admin_usuario(text,uuid)', 'public.rym_admin_sesiones_cerrar(text,uuid,uuid)',
    'public.rym_admin_bloquear(text,uuid,boolean,text)', 'public.rym_admin_recuperacion(text,uuid)',
    'public.rym_admin_rol(text,uuid,text)', 'public.rym_admin_2fa_quitar(text,uuid,text)', 'public.rym_admin_baja(text,uuid,text)',
    'public.rym_direccion_editar(text,uuid,jsonb)',
    'public.rym_direccion_predeterminada(text,uuid)',
    -- ola 1 (catálogo)
    'public.rym_buscar(text,jsonb,text,integer)', 'public.rym_busquedas_sin_resultado(text)',
    'public.rym_favorito(text,text,boolean)', 'public.rym_alerta(text,text,text,boolean)',
    'public.rym_ajustar_precio(text,text,numeric,boolean)', 'public.rym_precios_masivo(text,jsonb,boolean)',
    'public.rym_precios_deshacer(text,uuid)', 'public.rym_precio_minimo(text,text,numeric)',
    'public.rym_precio_historial(text,text)', 'public.rym_stock_movimiento(text,text,text,integer,text)',
    'public.rym_stock_umbral(text,text,integer)', 'public.rym_kardex(text,text,bigint)',
    'public.rym_importar_productos(text,jsonb,text,boolean,boolean,boolean)', 'public.rym_moderar_lote(text,text[],boolean,text)',
    'public.rym_kyc_guardar(text,jsonb)', 'public.rym_kyc_documento(text,integer,uuid)', 'public.rym_kyc_enviar(text)',
    'public.rym_kyc_revisar(text,text,integer,text,text)', 'public.rym_tienda_guardar(text,jsonb)',
    'public.rym_kyc_archivo(text,text,integer)',
    -- ola 1 (pagos)
    'public.rym_tasa_vigente()', 'public.rym_metodos_pago()',
    'public.rym_checkout_cotizar(text,jsonb)', 'public.rym_checkout_crear(text,jsonb)',
    'public.rym_pago_ver(text,text)', 'public.rym_pagos_mios(text)', 'public.rym_pago_reportar(text,text,jsonb)',
    'public.rym_pago_corregir(text,text,text)', 'public.rym_pago_tardio(text,text,text,text)', 'public.rym_pagos_cola(text,text)',
    'public.rym_conciliacion_formatos(text)', 'public.rym_conciliacion_formato_guardar(text,text,jsonb)',
    'public.rym_conciliacion_importar(text,text,jsonb,text)', 'public.rym_conciliacion_movimientos(text,text,bigint)',
    'public.rym_conciliacion_resolver(text,bigint,text,text,text)',
    'public.rym_reembolso_destino(text,bigint,jsonb)', 'public.rym_credito(text)',
    'public.rym_reembolsos_gestion(text,text)', 'public.rym_reembolso_procesar(text,bigint,text,jsonb)',
    'public.rym_tasas(text)', 'public.rym_tasa_proponer(text,numeric,date,text)', 'public.rym_tasa_decidir(text,bigint,boolean)',
    'public.rym_metodo_pago_guardar(text,text,jsonb)',
    'public.rym_cuentas_liquidacion(text)', 'public.rym_cuenta_liquidacion_guardar(text,jsonb)',
    'public.rym_cuenta_liquidacion_verificar(text,bigint,boolean,text)', 'public.rym_cuenta_liquidacion_anular(text,bigint,text)',
    'public.rym_liquidacion_aprobar(text,text)', 'public.rym_liquidacion_pagar(text,text,text,uuid)',
    'public.rym_liquidacion_fallar(text,text,text)', 'public.rym_liquidacion_anular(text,text,text)',
    'public.rym_liquidaciones_corridas(text)', 'public.rym_liquidaciones_lote(text,text[])',
    'public.rym_ajuste_seller(text,text,numeric,text)', 'public.rym_retencion_seller(text,text,boolean,text)',
    'public.rym_libro_mayor(text,date,date)', 'public.rym_finanzas_resumen(text,date,date)',
    'public.rym_finanzas_exportar(text,text,date,date)', 'public.rym_seller_estado_cuenta(text,date,date)',
    'public.rym_pedido_recibo(text,text)',
    -- square (pago con tarjeta)
    'public.rym_square_preparar(text,text,boolean)', 'public.rym_square_resultado(uuid,jsonb)', 'public.rym_square_evento(text,text,jsonb)',
    -- ola 1 (logística)
    'public.rym_envio_referencias()', 'public.rym_logistica_admin(text)', 'public.rym_envio_config(text)',
    'public.rym_envio_promesa(text,text,text)', 'public.rym_envios_cola(text)', 'public.rym_pedido_envio(text,text)',
    'public.rym_envio_etiquetas(text,text[])', 'public.rym_envio_metricas(text,text)', 'public.rym_envio_config_guardar(text,jsonb)',
    'public.rym_despachar_guia(text,text,jsonb)', 'public.rym_despachar_lote(text,jsonb,uuid)', 'public.rym_envio_en_agencia(text,text,bigint)',
    'public.rym_incidencia_reportar(text,text,text,text)', 'public.rym_cancelar_seller(text,text,text,text)',
    'public.rym_cancelacion_responder(text,text,boolean,text)', 'public.rym_cancelar_ops(text,text,text,text)',
    'public.rym_incidencia_registrar(text,text,text,text,jsonb)', 'public.rym_incidencia_resolver(text,bigint,text)',
    'public.rym_entrega_confirmar(text,text,uuid,text)', 'public.rym_devolucion_instrucciones(text,text,jsonb)',
    'public.rym_devolucion_guia(text,text,text,text)', 'public.rym_devolucion_inspeccionar(text,text,text,text,uuid)',
    'public.rym_operaciones_asignar(text,text,uuid)', 'public.rym_nota_interna(text,text,text)', 'public.rym_pedido_360(text,text)',
    'public.rym_operaciones_panel(text,jsonb)', 'public.rym_courier_guardar(text,jsonb)', 'public.rym_tarifa_guardar(text,jsonb)',
    'public.rym_oficina_guardar(text,jsonb)', 'public.rym_zona_estado(text,text,text)',
    'public.rym_feriado_guardar(text,date,text,boolean)', 'public.rym_logistica_plazos_guardar(text,jsonb)', 'public.rym_sla_revisar(text)',
    -- ola 2 (comunicación)
    'public.rym_envios_autorizar(text,text)', 'public.rym_envios_tomar(text[],integer)',
    'public.rym_envios_resultado(bigint,boolean,text,text,text,boolean)', 'public.rym_envios_reporte(jsonb)',
    'public.rym_mensajes(text,jsonb)', 'public.rym_envios_estado(text)', 'public.rym_mensaje_reintentar(text,bigint)',
    'public.rym_whatsapp_plantilla_guardar(text,text,jsonb)',
    'public.rym_avisos(text)', 'public.rym_avisos_guardar(text,jsonb)', 'public.rym_whatsapp_consentimiento(text,boolean)',
    'public.rym_chat(text,text,bigint)', 'public.rym_chat_pendientes(text)', 'public.rym_chat_enviar(text,text,text,uuid[])',
    'public.rym_preguntas(text,text,integer)', 'public.rym_pregunta_hacer(text,text,text)', 'public.rym_preguntas_seller(text,text)',
    'public.rym_pregunta_responder(text,bigint,text)', 'public.rym_respuesta_rapida_guardar(text,bigint,text,text)',
    'public.rym_reputacion(text)', 'public.rym_resenas(text,text,text,integer)', 'public.rym_resenas_pendientes(text)',
    'public.rym_resena_crear(text,text,jsonb)', 'public.rym_resenas_seller(text)', 'public.rym_resena_responder(text,bigint,text)',
    'public.rym_legales(text)', 'public.rym_legal_aceptar(text,text,text)', 'public.rym_legal_publicar(text,jsonb)',
    'public.rym_legal_texto_publicado(text,text,text)',
    'public.rym_disputa_envio_vuelta(text,text,numeric,text[])', 'public.rym_disputa_envio_vuelta_resolver(text,text,jsonb)',
    'public.rym_denunciar(text,text,text,text,text)', 'public.rym_contenido_cola(text,text)',
    'public.rym_contenido_moderar(text,text,bigint,text,text)', 'public.rym_denuncia_cerrar(text,bigint,text,text)',
    'public.rym_ticket_crear(text,jsonb)', 'public.rym_tickets(text,jsonb)', 'public.rym_ticket(text,text)',
    'public.rym_ticket_responder(text,text,text,uuid[],boolean)', 'public.rym_ticket_gestionar(text,text,jsonb)',
    'public.rym_soporte_macro_guardar(text,bigint,jsonb)',
    'public.rym_disputa(text,text)', 'public.rym_disputas_resumen(text)', 'public.rym_disputa_resolver(text,text,jsonb)',
    'public.rym_disputa_mensaje(text,text,text,text[])', 'public.rym_disputa_solicitar(text,text,text,text,integer)',
    'public.rym_disputa_apelar(text,text,text,text[])', 'public.rym_disputa_apelacion_resolver(text,text,jsonb)',
    'public.rym_comunicacion_revisar(text)',
    -- ola 2 (crecimiento)
    'public.rym_ajustes_admin(text)', 'public.rym_config_guardar(text,text,jsonb)', 'public.rym_cambio_decidir(text,bigint,boolean,text)',
    'public.rym_comision_proponer(text,jsonb)', 'public.rym_comision_terminar(text,bigint,text)',
    'public.rym_moderacion_panel(text)', 'public.rym_moderacion_regla(text,jsonb)', 'public.rym_moderacion_marca(text,bigint,text,text)',
    'public.rym_moderacion_revisar_publicados(text)', 'public.rym_moderacion_retirar(text,text[],text)',
    'public.rym_denuncias(text,text)', 'public.rym_denuncia_resolver(text,bigint,text,text)',
    'public.rym_sancion_aplicar(text,text,text,text,jsonb)', 'public.rym_sancion_levantar(text,bigint,text)',
    'public.rym_niveles_recalcular(text)', 'public.rym_niveles_publicos()', 'public.rym_ficha_nota(text,text,text,text)',
    'public.rym_seller_360(text,text)', 'public.rym_comprador_360(text,uuid)',
    'public.rym_riesgo_pagos(text,text[])', 'public.rym_riesgo_liberar(text,text,text)', 'public.rym_riesgo_panel(text)',
    'public.rym_lista_negra_guardar(text,text,text,text)', 'public.rym_lista_negra_quitar(text,bigint,text)',
    'public.rym_comprador_marcar(text,uuid,boolean,text)',
    'public.rym_promos_producto(text)', 'public.rym_promos_skus(text[])', 'public.rym_promociones_cotizar(text,jsonb,text)',
    'public.rym_marketing_portada()', 'public.rym_coleccion(text)', 'public.rym_marketing_admin(text)',
    'public.rym_campana_guardar(text,jsonb)', 'public.rym_banner_guardar(text,jsonb)', 'public.rym_coleccion_guardar(text,jsonb)',
    'public.rym_oferta_guardar(text,jsonb)', 'public.rym_cupon_guardar(text,jsonb)', 'public.rym_promocion_estado(text,text,bigint,boolean)',
    'public.rym_seller_promociones(text)',
    'public.rym_novedades_suscribir(text,boolean)', 'public.rym_novedades_baja(uuid)',
    'public.rym_analitica_registrar(jsonb)', 'public.rym_metricas_negocio(text,jsonb)', 'public.rym_seller_estadisticas(text,jsonb)',
    -- ola 2 (plataforma)
    'public.rym_salud()', 'public.rym_error_cliente(jsonb)', 'public.rym_sistema(text)', 'public.rym_tarea_correr(text,text)',
    'public.rym_tareas_programar(text)'];
  f text;
  ajenos text;
  b text;
begin
  if to_regnamespace('rym') is null and to_regnamespace('rym_privado') is null then
    raise notice 'Rico y Más no está instalado en esta base.';
    return;
  end if;
  if to_regnamespace('rym') is null or to_regnamespace('rym_privado') is null
     or coalesce(obj_description('rym'::regnamespace, 'pg_namespace'), '') not like 'Rico y Más (beta)%'
     or coalesce(obj_description('rym_privado'::regnamespace, 'pg_namespace'), '') not like 'Rico y Más (beta)%'
     or to_regclass('rym.usuarios') is null then
    raise exception 'Los esquemas «rym»/«rym_privado» de esta base no parecen ser los de Rico y Más: no se borra nada.';
  end if;

  -- Objetos de fuera de Rico y Más que dependen de algo de Rico y Más: un CASCADE se
  -- los llevaría por delante, así que se avisa y no se borra nada.
  -- (los subobjetos —valores por omisión, disparadores, restricciones,
  -- reglas de vistas, políticas— cuentan en el esquema de su tabla)
  with dependientes as (
    select d.classid, d.objid, d.objsubid
    from pg_depend d
    cross join lateral pg_identify_object(d.refclassid, d.refobjid, d.refobjsubid) ref
    where d.deptype in ('n', 'a')
      and (ref.schema in ('rym', 'rym_privado')
           or (d.refclassid = 'pg_namespace'::regclass and d.refobjid in ('rym'::regnamespace, 'rym_privado'::regnamespace)))
  ), ubicados as (
    select x.*, coalesce(case x.classid
      when 'pg_attrdef'::regclass then (select c.relnamespace from pg_attrdef a join pg_class c on c.oid = a.adrelid where a.oid = x.objid)
      when 'pg_trigger'::regclass then (select c.relnamespace from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.oid = x.objid)
      when 'pg_constraint'::regclass then (select coalesce(c.relnamespace, ty.typnamespace, k.connamespace) from pg_constraint k
                                           left join pg_class c on c.oid = k.conrelid left join pg_type ty on ty.oid = k.contypid
                                           where k.oid = x.objid)
      when 'pg_rewrite'::regclass then (select c.relnamespace from pg_rewrite r join pg_class c on c.oid = r.ev_class where r.oid = x.objid)
      when 'pg_policy'::regclass then (select c.relnamespace from pg_policy pol join pg_class c on c.oid = pol.polrelid where pol.oid = x.objid)
      when 'pg_class'::regclass then (select relnamespace from pg_class where oid = x.objid)
      when 'pg_proc'::regclass then (select pronamespace from pg_proc where oid = x.objid)
      when 'pg_type'::regclass then (select typnamespace from pg_type where oid = x.objid)
    end, 0::oid) as esquema
    from dependientes x
  )
  select string_agg(distinct pg_describe_object(u.classid, u.objid, u.objsubid), '; ') into ajenos
  from ubicados u
  where u.esquema not in ('rym'::regnamespace, 'rym_privado'::regnamespace)
    and not (u.classid = 'pg_proc'::regclass and u.objid in (
      select to_regprocedure(f2)::oid from unnest(firmas) f2 where to_regprocedure(f2) is not null));
  if ajenos is not null then
    raise exception 'Hay objetos de otras aplicaciones que dependen de Rico y Más (%): revísalos antes de retirarlo.', ajenos;
  end if;

  -- Storage: solo los objetos de Rico y Más, y el bucket si queda vacío.
  if to_regclass('storage.objects') is not null and to_regclass('rym.archivos') is not null then
    foreach b in array array['rym-publico', 'rym-espera', 'rym-privado'] loop
      begin
        -- registrados en rym.archivos o con la forma de ruta que da Rico y Más
        -- (<propósito>/<seller o usuario>/<uuid>.<ext>, p. ej. los que dejó un reinicio de la demo)
        delete from storage.objects o
        where o.bucket_id = b
          and (exists (select 1 from rym.archivos a where a.ruta = o.name)
               or o.name ~ '^(producto|perfil|kyc|evidencia|comprobante|guia|entrega|chat|liquidacion|resena|soporte|marketing)/[A-Za-z0-9-]+/[0-9a-f-]{36}\.(jpg|png|webp|pdf|mp4|bin)$');
      exception when others then
        raise notice 'Storage no deja borrar los archivos de «%» por SQL (%): vacíalo desde el panel de Supabase.', b, sqlerrm;
      end;
      if not exists (select 1 from storage.objects o where o.bucket_id = b) then
        begin
          delete from storage.buckets where id = b;
        exception when others then
          raise notice 'Storage no deja borrar el bucket «%» por SQL (%): bórralo desde el panel de Supabase.', b, sqlerrm;
        end;
      else
        raise notice 'El bucket «%» no quedó vacío: se conserva.', b;
      end if;
    end loop;
  end if;

  -- Las tareas programadas de Rico y Más (pg_cron), si existe: solo las suyas
  -- (todas se llaman «rym-…»: pagos, logística, comunicación, crecimiento
  -- y las de la plataforma).
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      for b in execute $q$select jobid::text from cron.job where jobname like 'rym-%'$q$ loop
        execute 'select cron.unschedule($1::bigint)' using b;
      end loop;
    exception when others then
      raise notice 'No se pudieron quitar las tareas programadas «rym-…» (%): quítalas desde el panel.', sqlerrm;
    end;
  end if;

  foreach f in array firmas loop
    if to_regprocedure(f) is not null then
      execute format('drop function %s', to_regprocedure(f));
    end if;
  end loop;
  drop schema rym cascade;
  drop schema rym_privado cascade;
  -- el respaldo del lanzamiento con el catálogo real (tools/catalogo-real.sql), si existe
  drop schema if exists rym_respaldo_20261212 cascade;
  raise notice 'Rico y Más retirado.';
end $$;
