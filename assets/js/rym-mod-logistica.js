/* =========================================================================
   Rico y Más — Logística (ola 1): menús y ganchos
   -------------------------------------------------------------------------
   · Menús: «Envíos» en el Seller Center; «Operaciones» y «Envíos y tarifas»
     en el Backoffice (superadmin y Operaciones).
   · La promesa de entrega de la ficha («Llega a <municipio> en X–Y días»)
     vive en rym-mod-cuba-tienda.js, solo en la tienda.
   · panel.seller: cumplimiento logístico del comercio; panel.admin: el
     semáforo de Operaciones.
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, href = UI.href;
  var L = RYM.log;

  APP.nav('seller', { vista: 'seller/envios', texto: 'Envíos', icono: 'local_shipping', roles: ['seller', 'operador'], orden: 35 });
  APP.nav('admin', { vista: 'admin/operaciones', texto: 'Operaciones', icono: 'monitor_heart', roles: ['superadmin', 'ops'], orden: 35 });
  APP.nav('admin', { vista: 'admin/envios', texto: 'Envíos y tarifas', icono: 'local_shipping', roles: ['superadmin', 'ops'], orden: 45 });

  /* ---------------------------------------------------------------------
     Paneles
     ------------------------------------------------------------------- */
  APP.gancho('panel.seller', function (ctx) {
    if (!L.remoto()) return '';
    var c = L.dato('seller:cola', 'rym_envios_cola', {});
    var m = c && c.metricas;
    if (!m) return '';
    /* sin pedidos en el período no hay porcentaje: se dice (antes, un «—» sin explicación) */
    var pct = function (a, b) { return b ? Math.round(100 * a / b) + ' %' : '<span class="font-normal text-on-surface-variant">sin pedidos aún</span>'; };
    return '<section class="rounded-card border border-outline-variant bg-surface-container-lowest p-4 mb-6" data-panel-logistica>' +
      '<div class="flex flex-wrap items-center justify-between gap-2 mb-2"><h2 class="font-headline-sm text-headline-sm text-primary-container">Cumplimiento logístico · 30 días</h2>' +
      '<a class="font-label-md text-label-md text-secondary hover:underline" href="' + href('app/seller/envios.html') + '">Configurar envíos</a></div>' +
      '<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 font-body-sm text-body-sm">' +
      '<p><span class="block text-on-surface-variant">Aceptados a tiempo</span><strong>' + pct(m.aceptados_a_tiempo, m.aceptados) + '</strong></p>' +
      '<p><span class="block text-on-surface-variant">Despachados a tiempo</span><strong>' + pct(m.despachados_a_tiempo, m.despachados) + '</strong></p>' +
      '<p><span class="block text-on-surface-variant">Cancelaciones del comercio</span><strong>' + pct(m.cancelaciones_seller, m.pedidos) + '</strong></p>' +
      '<p><span class="block text-on-surface-variant">Vencidos ahora</span><strong class="' + (m.por_aceptar_vencidos + m.despacho_vencido ? 'text-error' : '') + '">' +
        (m.por_aceptar_vencidos + m.despacho_vencido) + '</strong></p></div></section>';
  });

  APP.gancho('panel.admin', function (ctx) {
    if (!L.remoto() || !ctx.sesion || ['superadmin', 'ops'].indexOf(ctx.sesion.rol) < 0) return '';
    var f = { bucket: null, seller: null, responsable: null, q: null };
    var d = L.dato('ops:panel:' + JSON.stringify(f), 'rym_operaciones_panel', { p_filtros: f });
    if (!d) return '';
    var k = d.conteos || {};
    var rojo = (k.aceptar_vencido || 0) + (k.despacho_vencido || 0) + (k.no_llego || 0);
    var ambar = (k.aceptar_riesgo || 0) + (k.listo_sin_despacho || 0) + (k.sin_novedad || 0) + (k.devolucion || 0) + (k.incidencia || 0) + (k.solicitud || 0);
    return '<a class="flex flex-wrap items-center gap-4 rounded-card border border-outline-variant bg-surface-container-lowest p-4 mb-6 hover:border-secondary" href="' +
      href('app/admin/operaciones.html') + '" data-panel-operaciones>' + ic('monitor_heart', 'text-[26px] text-secondary') +
      '<span class="flex-1 min-w-[180px]"><span class="block font-body-md text-body-md font-bold text-on-surface">Operaciones</span>' +
      '<span class="font-body-sm text-body-sm text-on-surface-variant">Semáforo de SLA, incidencias y devoluciones</span></span>' +
      '<span class="inline-flex items-center gap-1 font-body-sm text-body-sm"><span class="w-3 h-3 rounded-full bg-error"></span>' + rojo + ' urgentes</span>' +
      '<span class="inline-flex items-center gap-1 font-body-sm text-body-sm"><span class="w-3 h-3 rounded-full bg-warning"></span>' + ambar + ' por atender</span></a>';
  });
})();
