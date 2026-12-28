/* =========================================================================
   Rico y Más — Pagos y finanzas (ola 1): tienda
   -------------------------------------------------------------------------
   · tienda/carrito: el de siempre, con los montos en dólares.
   · tienda/checkout: con el servidor, un solo pago para los pedidos de
     varios sellers: entrega (libreta de direcciones con destinatario, o
     retiro en agencia), envío por seller (cotizar_envio), método de pago
     configurable, crédito en Rico y Más, cupón (aplicar_promociones), datos
     fiscales opcionales y el desglose (subtotal, envío, impuestos solo si
     los hay y total en USD). El servidor recalcula todo y
     rechaza el pedido si el total que vio el comprador cambió. En modo
     local, el checkout de siempre (referencia al confirmar).
   · tienda/confirmacion y tienda/pago: el pago guiado (monto exacto,
     beneficiario con «copiar», cuenta regresiva, reporte con captura y la
     corrección si Finanzas lo pide).
   · tienda/reembolsos: pagos, reembolsos (con su destino) y crédito.
   · tienda/recibo: recibo y nota de entrega imprimible (no fiscal).
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, href = UI.href, btn = UI.btn;
  function P() { return RYM.pagos; }

  function tituloSeccion(t, extraHtml) {
    return '<div class="flex flex-wrap items-end justify-between gap-2 mb-4">' +
      '<h1 class="font-headline-md text-headline-md text-primary-container">' + esc(t) + '</h1>' + (extraHtml || '') + '</div>';
  }
  function caja(contenido, extra) {
    return '<section class="rounded-card border border-outline-variant bg-surface-container-lowest p-4 ' + (extra || '') + '">' + contenido + '</section>';
  }
  function paso(nro, t, contenido) {
    return caja('<h2 class="flex items-center gap-2 font-headline-sm text-headline-sm text-primary-container mb-3">' +
      '<span class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary-container text-on-primary text-[13px] font-bold">' + nro + '</span>' +
      esc(t) + '</h2>' + contenido);
  }
  var CAMPO = 'w-full h-11 px-3 rounded-btn border border-outline-variant bg-surface-container-low font-body-sm text-body-sm focus:border-secondary focus:ring-2 focus:ring-secondary/30 outline-none';
  var ETIQUETA = 'block font-label-md text-label-md text-on-surface mb-1';
  function campo(id, etiqueta, attrs, ayuda) {
    return '<div><label class="' + ETIQUETA + '" for="' + id + '">' + esc(etiqueta) + '</label>' +
      '<input id="' + id + '" ' + (attrs || '') + ' class="' + CAMPO + '"/>' +
      (ayuda ? '<p class="mt-1 font-body-sm text-body-sm text-on-surface-variant">' + esc(ayuda) + '</p>' : '') + '</div>';
  }
  var OPCION = 'flex items-start gap-2 p-3 rounded-btn border border-outline-variant mb-2 cursor-pointer has-[:checked]:border-primary has-[:checked]:bg-primary/5';
  /* Las del concepto (07 y 08): tarjetas grandes con borde rojo al elegirlas. */
  var OPCION_GRANDE = 'flex items-center gap-3 min-h-[52px] px-4 py-2 rounded-btn border-2 border-outline-variant bg-surface-container-lowest cursor-pointer transition has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40';
  var RADIO = 'w-5 h-5 shrink-0 text-primary border-outline focus:ring-primary/40';
  var DEMO_CHK = !(window.RYM_CONFIG && window.RYM_CONFIG.demo === false);

  /* El municipio al que no llega (rym-mod-cuba-tienda.js) o ''. */
  function noLlega(p) { return p && RYM.ubicacion ? RYM.ubicacion.noLlega(p) : ''; }
  function subtotalUsd(items) {
    return Math.round(items.reduce(function (t, i) { return t + RYM.producto(i.sku).precioUsd * i.cant; }, 0) * 100) / 100;
  }

  /* =====================================================================
     Carrito
     ===================================================================== */
  function resumenPedidoRail(items, costoEnvioUsd, entregas) {
    var sub = subtotalUsd(items);
    var total = sub + (costoEnvioUsd || 0);
    return '<div class="rounded-card border border-outline-variant bg-surface-container-lowest p-4 sticky top-4">' +
      '<h2 class="font-headline-sm text-headline-sm text-primary-container mb-3">Resumen</h2>' +
      '<dl class="space-y-1.5 font-body-sm text-body-sm">' +
      '<div class="flex justify-between"><dt class="text-on-surface-variant">Productos (' +
        items.reduce(function (t, i) { return t + i.cant; }, 0) + ')</dt><dd>' + esc(RYM.fmtPrecio(sub)) + '</dd></div>' +
      '<div class="flex justify-between"><dt class="text-on-surface-variant">Envío' +
        (costoEnvioUsd != null && entregas > 1 ? ' (' + entregas + ' entregas)' : '') + '</dt><dd data-envio>' +
        (costoEnvioUsd != null ? esc(RYM.fmtPrecio(costoEnvioUsd)) : 'por calcular') + '</dd></div>' +
      '<div class="flex justify-between border-t border-outline-variant pt-2 mt-2 font-bold text-body-md">' +
        '<dt>Total</dt><dd class="text-right"><span data-total-bs>' + esc(RYM.fmtUsd(total)) + '</span></dd></div>' +
      '</dl><div data-rail-accion class="mt-4"></div>' +
      '<p class="mt-3 flex items-start gap-1.5 font-body-sm text-body-sm text-on-surface-variant">' +
      ic('lock', 'text-[16px] mt-0.5') + 'Pago protegido: el dinero queda en custodia hasta que confirmes la entrega.</p></div>';
  }

  /* Productos del carrito que dejaron de estar a la venta: aparte, con su
     botón para quitarlos (el pedido no se crea mientras sigan ahí). */
  function lineasNoDisponibles() {
    var fuera = RYM.carritoNoDisponible();
    if (!fuera.length) return '';
    return '<div data-no-disponibles class="rounded-card border border-warning bg-warning-container/40 p-4 mb-4">' +
      '<p class="flex items-center gap-1.5 font-body-sm text-body-sm font-bold text-on-warning-container mb-2">' + ic('info', 'text-[18px]') +
      (fuera.length === 1 ? 'Un producto de tu carrito ya no está disponible' : fuera.length + ' productos de tu carrito ya no están disponibles') + '</p>' +
      fuera.map(function (i) {
        var p = RYM.producto(i.sku);
        return '<div class="flex items-center justify-between gap-3 py-1.5">' +
          '<span class="font-body-sm text-body-sm">' + esc(p ? p.nombre : i.sku) + ' × ' + i.cant +
          '<span class="block text-on-surface-variant">Pausado o en revisión por el seller</span></span>' +
          '<button data-quitar="' + esc(i.sku) + '" class="font-label-md text-label-md text-secondary hover:underline">Eliminar</button></div>';
      }).join('') + '</div>';
  }

  /* Envío estimado del carrito: una entrega por comercio y tipo de envío,
     con la tarifa de la zona del municipio elegido (gratis desde su monto o
     si todo lo del grupo tiene envío gratis). El servidor lo confirma al
     cotizar la entrega. null si aún no hay cobertura. */
  function envioEstimado(items) {
    var ub = RYM.ubicacion;
    var c = ub && ub.cobertura ? ub.cobertura() : null;
    if (!c || !c.zonas) return null;
    var grupos = {};
    items.forEach(function (i) {
      var p = RYM.producto(i.sku);
      var t = ub.tipo ? ub.tipo(p) : (p.tipoEnvio || 'regular');
      var k = p.sellerId + '|' + t;
      (grupos[k] = grupos[k] || { tipo: t, sub: 0, gratis: true }).sub += p.precioUsd * i.cant;
      if (!p.envioGratis) grupos[k].gratis = false;
    });
    var total = 0, falta = false;
    Object.keys(grupos).forEach(function (k) {
      var g = grupos[k], z = c.zonas[g.tipo];
      if (!z) { falta = true; return; }
      if (g.gratis || (z.gratis_desde_usd && g.sub >= z.gratis_desde_usd)) return;
      total += Number(z.tarifa_usd) || 0;
    });
    return falta ? null : { usd: Math.round(total * 100) / 100, entregas: Object.keys(grupos).length };
  }
  /* Lo que falta para el envío gratis, con el monto de la zona de entrega
     (el mismo que aplica el servidor). Sin esa regla no se dice nada; la
     barra es la cuenta de verdad, sin empujones. */
  function avanceEnvioGratis(items) {
    var g = RYM.ubicacion && RYM.ubicacion.envioGratis ? RYM.ubicacion.envioGratis(items.map(function (i) {
      var p = RYM.producto(i.sku);
      return { sku: i.sku, cant: Math.max(0, Math.min(i.cant, p.stockFis - p.stockRes)) };   /* lo que de verdad se puede llevar */
    })) : null;
    if (!g) return '';
    var pct = g.falta ? Math.min(99, Math.floor(g.sub / g.desde * 100)) : 100;
    return '<div data-avance-envio class="rounded-card bg-marfil px-4 py-3 mb-4">' +
      '<p class="flex items-center gap-2 font-body-md text-body-md text-on-surface">' + ic('local_shipping', 'text-[22px] text-primary shrink-0') + '<span>' +
        (g.falta ? 'Te faltan <strong class="rym-num">' + esc(RYM.fmtUsd(g.falta)) + '</strong> para el envío gratis.' : '<strong>El envío te sale gratis.</strong>') + '</span></p>' +
      '<div class="mt-2 h-2 rounded-full bg-surface-container-lowest overflow-hidden" role="progressbar" aria-label="Avance hacia el envío gratis" aria-valuemin="0" aria-valuemax="' + g.desde + '" aria-valuenow="' + Math.min(g.sub, g.desde) + '" aria-valuetext="' +
        esc(g.falta ? RYM.fmtUsd(g.sub) + ' de ' + RYM.fmtUsd(g.desde) : 'Envío gratis') + '"><div class="h-full rounded-full bg-primary" style="width: ' + pct + '%"></div></div></div>';
  }
  /* Lo que ya no alcanza (se agotó o quedan menos de las que pediste). */
  function sinAlcanzar(items) {
    return items.filter(function (i) { var p = RYM.producto(i.sku); return p.stockFis - p.stockRes < i.cant; });
  }
  var CUPON_GUARDADO = 'rym.cupon';
  function cuponGuardado() { try { return sessionStorage.getItem(CUPON_GUARDADO) || ''; } catch (e) { return ''; } }

  function vCarrito() {
    var items = RYM.carrito();
    var cab = '<nav aria-label="Ruta" class="font-body-sm text-body-sm text-on-surface-variant mb-1"><a class="text-primary font-semibold underline underline-offset-2" href="' + href('app/tienda/inicio.html') + '">Inicio</a> / Carrito</nav>' +
      '<div class="flex flex-wrap items-end justify-between gap-2 mb-4"><div><h1 class="font-titular font-extrabold text-[36px] sm:text-[48px] leading-none text-primary">Tu carrito</h1>' +
      '<p class="font-body-lg text-body-lg text-on-surface mt-1">Todo listo para llevar sabor a casa.</p></div>' +
      (!(window.RYM_CONFIG && window.RYM_CONFIG.demo === false) ? '<span class="inline-flex items-center h-9 px-4 rounded-full bg-marfil text-primary font-label-md text-label-md font-bold">Pedido de demostración</span>' : '') + '</div>';
    if (!items.length && RYM.carritoNoDisponible().length) {
      return cab + lineasNoDisponibles();
    }
    if (!items.length) {
      return cab + UI.vacio('shopping_cart', 'El carrito está vacío',
        'Agrega productos del catálogo o, de un toque, los más vendidos que llegan a tu familia.',
        '<a class="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-primary text-on-primary font-label-md text-label-md font-bold" href="' +
        href('app/tienda/categorias.html') + '">' + ic('search', 'text-[18px]') + 'Explorar productos</a>');
    }
    var fuera = items.filter(function (i) { return noLlega(RYM.producto(i.sku)); });
    var unidades = items.reduce(function (t, i) { return t + i.cant; }, 0);
    var etiqueta = 'block font-body-sm text-[12px] text-on-surface-variant';
    return cab + lineasNoDisponibles() +
      (fuera.length ? '<div data-carrito-no-llega class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card border border-error bg-error-container/40 px-4 py-3 mb-4 font-body-sm text-body-sm text-on-error-container">' +
        ic('block', 'text-[18px]') + '<span class="flex-1 min-w-[12rem]"><strong>' + (fuera.length === 1 ? 'Un producto no llega' : fuera.length + ' productos no llegan') + ' a ' +
        esc(RYM.ubicacion.municipio().nombre) + '.</strong> Quítalos del carrito o elige otra ubicación para pagar.</span>' +
        '<button type="button" data-ubicacion-abrir class="rym-tocable font-label-md text-label-md text-secondary hover:underline">Cambiar ubicación</button></div>' : '') +
      (sinAlcanzar(items).length ? '<p data-carrito-sin-stock role="status" class="flex items-start gap-2 rounded-card border border-error bg-error-container/40 px-4 py-3 mb-4 font-body-sm text-body-sm text-on-error-container">' +
        ic('info', 'text-[18px] shrink-0 mt-0.5') + '<span><strong>Mientras comprabas se vendió algo de tu carrito.</strong> Ajusta lo que está en rojo y sigue: lo demás está guardado.</span></p>' : '') +
      avanceEnvioGratis(items) +
      '<div class="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4 lg:gap-6 items-start">' +
      '<div class="rounded-card border border-outline-variant bg-surface-container-lowest overflow-hidden">' +
      '<p data-carrito-cuenta class="px-4 py-3 bg-marfil font-headline-sm text-[18px] font-bold text-on-surface">' + items.length + ' producto' + (items.length === 1 ? '' : 's') + ' · ' + unidades + ' unidad' + (unidades === 1 ? '' : 'es') + '</p>' +
      '<div class="divide-y divide-outline-variant">' +
      items.map(function (i) {
        var p = RYM.producto(i.sku);
        var disponible = p.stockFis - p.stockRes;
        var cont = RYM.cat && RYM.cat.contenidoTexto ? RYM.cat.contenidoTexto(p) : '';
        /* teléfono: foto | nombre, precio unitario, cantidad y total; desde
           sm, en columnas como el concepto */
        return '<div data-linea="' + esc(p.sku) + '" class="grid grid-cols-[72px_minmax(0,1fr)] sm:grid-cols-[88px_minmax(0,1fr)_auto_auto_auto_auto] items-center gap-x-4 gap-y-2 p-4">' +
          '<div class="row-span-3 sm:row-span-1">' + UI.imgProducto(p, 'w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] object-contain') + '</div>' +
          '<div class="min-w-0">' +
            '<a class="inline-block py-2 -my-2 font-body-md text-body-md font-bold text-on-surface hover:text-secondary leading-snug break-words" href="' + href('app/tienda/producto.html?sku=' + p.sku) + '">' + esc(p.nombre) + '</a>' +
            (cont ? '<span class="block font-body-sm text-body-sm text-on-surface-variant">' + esc(cont) + '</span>' : '') +
            (noLlega(p) ? '<p data-no-llega class="flex items-start gap-1 font-body-sm text-body-sm font-semibold text-error mt-0.5">' + ic('block', 'text-[16px] mt-0.5 shrink-0') +
              'No llega a ' + esc(noLlega(p)) + '</p>'
            : disponible < i.cant ? '<p data-sin-stock class="flex flex-wrap items-center gap-x-3 font-body-sm text-body-sm font-semibold text-error mt-0.5"><span>' +
                (disponible > 1 ? 'Solo quedan ' + disponible : disponible > 0 ? 'Solo queda 1' : 'Se agotó') + '</span>' +
                (disponible > 0 ? '<button type="button" data-ajustar="' + esc(p.sku) + '" data-hasta="' + disponible + '" class="inline-flex items-center min-h-[44px] font-label-md text-label-md font-bold text-primary underline underline-offset-2">Dejar ' + disponible + '</button>'
                  : '<button type="button" data-quitar="' + esc(p.sku) + '" class="inline-flex items-center min-h-[44px] font-label-md text-label-md font-bold text-primary underline underline-offset-2">Quitarlo</button>') + '</p>'
            : '<p class="font-body-sm text-body-sm ' + (disponible >= i.cant + 1 ? 'text-tertiary' : 'text-warning') + ' mt-0.5">' +
              (disponible >= i.cant + 1 ? 'Disponible' : 'Quedan pocas unidades') + '</p>') + '</div>' +
          '<div class="col-start-2 sm:col-start-auto flex flex-wrap items-end gap-x-5 gap-y-2 sm:contents">' +
            '<div class="sm:border-l sm:border-outline-variant sm:pl-4"><span class="' + etiqueta + '">Precio unitario</span><span class="font-headline-sm text-[18px] font-bold text-primary">' + esc(RYM.fmtPrecio(p.precioUsd)) + '</span></div>' +
            '<div class="sm:border-l sm:border-outline-variant sm:pl-4"><span class="' + etiqueta + '">Cantidad</span>' +
              '<span class="inline-flex items-center rounded-btn bg-marfil" role="group" aria-label="Cantidad de ' + esc(p.nombre) + '">' +
              '<button data-menos="' + p.sku + '" class="inline-flex items-center justify-center w-11 h-11 text-primary" aria-label="' + (i.cant <= 1 ? 'Quitar del carrito' : 'Restar uno') + '">' + ic('remove', 'text-[20px]') + '</button>' +
              '<span class="min-w-[2rem] text-center font-label-md text-[17px] font-bold" aria-live="polite">' + i.cant + '</span>' +
              '<button data-mas="' + p.sku + '" class="inline-flex items-center justify-center w-11 h-11 text-primary" aria-label="Sumar uno">' + ic('add', 'text-[20px]') + '</button></span></div>' +
            '<div class="sm:border-l sm:border-outline-variant sm:pl-4"><span class="' + etiqueta + '">Total</span><span class="font-headline-sm text-[18px] font-bold text-primary">' + esc(RYM.fmtPrecio(p.precioUsd * i.cant)) + '</span></div>' +
            '<button data-quitar="' + p.sku + '" class="inline-flex items-center justify-center min-h-[44px] min-w-[44px] font-label-md text-label-md font-bold text-primary underline underline-offset-2" aria-label="Eliminar ' + esc(p.nombre) + ' del carrito">Eliminar</button>' +
          '</div></div>';
      }).join('') + '</div></div>' +
      '<div>' + resumenCarrito(items) + '</div></div>';
  }
  function resumenCarrito(items) {
    var sub = subtotalUsd(items);
    var env = envioEstimado(items);
    var total = sub + (env ? env.usd : 0);
    var cupon = cuponGuardado();
    return '<div data-resumen-carrito class="rounded-card border border-outline-variant bg-surface-container-lowest p-5 lg:sticky lg:top-4">' +
      '<h2 class="font-titular font-extrabold text-[26px] leading-tight text-primary mb-3">Resumen de tu compra</h2>' +
      '<dl class="space-y-2 font-body-md text-body-md">' +
      '<div class="flex justify-between"><dt>Subtotal</dt><dd class="font-bold">' + esc(RYM.fmtPrecio(sub)) + '</dd></div>' +
      '<div class="flex justify-between gap-3"><dt>Envío estimado' + (env && env.entregas > 1 ? ' <span class="font-body-sm text-body-sm text-on-surface-variant">(' + env.entregas + ' entregas)</span>' : '') + '</dt><dd data-envio class="font-bold text-right">' +
        (env ? (env.usd ? esc(RYM.fmtPrecio(env.usd)) : 'Gratis') : 'por calcular') + '</dd></div>' +
      '<div class="flex justify-between items-center rounded-card bg-marfil px-4 py-3 mt-3"><dt class="font-titular font-extrabold text-[24px] text-primary">TOTAL</dt><dd><span data-total-bs class="font-titular font-extrabold text-[30px] text-primary">' + esc(RYM.fmtUsd(total)) + '</span></dd></div>' +
      '</dl>' +
      '<form data-cupon-carrito class="mt-4 flex gap-2"><label class="sr-only" for="carrito-cupon">Código de descuento</label>' +
        '<input id="carrito-cupon" name="cupon" value="' + esc(cupon) + '" maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Código de descuento" class="flex-1 min-w-0 h-11 px-3 rounded-btn border border-outline-variant bg-surface-container-lowest uppercase placeholder:normal-case font-body-md text-body-md"/>' +
        '<button class="h-11 px-4 rounded-btn bg-primary text-on-primary font-label-md text-label-md font-bold">Aplicar</button></form>' +
      (cupon ? '<p data-cupon-guardado class="mt-1 font-body-sm text-body-sm text-tertiary">Cupón ' + esc(cupon) + ' guardado: lo validamos y descontamos al elegir la entrega.</p>' : '') +
      '<div data-rail-accion class="mt-4"></div>' +
      '<p class="mt-3 flex items-center justify-center gap-1.5 font-body-sm text-body-sm text-on-surface">' + ic('lock', 'text-[20px] text-primary') + 'Compra segura y protegida</p>' +
      '<p class="mt-2 pt-2 border-t border-outline-variant text-center"><a class="inline-flex items-center gap-1 min-h-[44px] font-label-md text-label-md font-bold text-primary hover:underline" href="' + href('app/tienda/categorias.html') + '">' +
        ic('chevron_left', 'text-[20px]') + 'Seguir comprando</a></p></div>';
  }

  function despuesCarrito(raiz, q, s) {
    raiz.querySelectorAll('[data-mas]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sku = b.getAttribute('data-mas');
        var it = RYM.carrito().find(function (i) { return i.sku === sku; });
        UI.accion(b, function () { return RYM.carritoCambiar(sku, it.cant + 1); });
      });
    });
    raiz.querySelectorAll('[data-menos]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sku = b.getAttribute('data-menos');
        var it = RYM.carrito().find(function (i) { return i.sku === sku; });
        UI.accion(b, function () { return it.cant <= 1 ? RYM.carritoQuitar(sku) : RYM.carritoCambiar(sku, it.cant - 1); });
      });
    });
    raiz.querySelectorAll('[data-quitar]').forEach(function (b) {
      b.addEventListener('click', function () {
        UI.accion(b, function () { return RYM.carritoQuitar(b.getAttribute('data-quitar')); });
      });
    });
    raiz.querySelectorAll('[data-ajustar]').forEach(function (b) {
      b.addEventListener('click', function () {
        UI.accion(b, function () { return RYM.carritoCambiar(b.getAttribute('data-ajustar'), parseInt(b.getAttribute('data-hasta'), 10)); });
      });
    });
    var fc = raiz.querySelector('form[data-cupon-carrito]');
    if (fc) fc.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = (fc.cupon.value || '').trim().toUpperCase().slice(0, 40);
      try { if (v) sessionStorage.setItem(CUPON_GUARDADO, v); else sessionStorage.removeItem(CUPON_GUARDADO); } catch (e) { }
      UI.toast(v ? 'Cupón guardado' : 'Cupón quitado', v ? 'Lo validamos y descontamos al elegir la entrega.' : '', 'sell');
      RYM._avisar('externo');
    });
    var rail = raiz.querySelector('[data-rail-accion]');
    if (rail) {
      var noVa = RYM.carrito().some(function (i) { return noLlega(RYM.producto(i.sku)); });
      var bloqueado = noVa || sinAlcanzar(RYM.carrito()).length > 0;
      rail.innerHTML = '<button type="button" data-checkout' + (bloqueado ? ' disabled' : '') + ' class="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-5 rounded-full bg-primary text-on-primary font-label-md text-[18px] font-bold hover:bg-primary-container disabled:opacity-50 disabled:cursor-not-allowed">Continuar con la entrega</button>' +
        (bloqueado ? '<p class="mt-2 font-body-sm text-body-sm text-error">' + (noVa ? 'Quita lo que no llega a ' + esc(RYM.ubicacion.municipio().nombre) : 'Ajusta lo que está en rojo') + ' para continuar.</p>' : '');
      rail.querySelector('[data-checkout]').addEventListener('click', function () {
        if (s && s.rol === 'comprador') location.href = href('app/tienda/checkout.html');
        else location.href = href('entrar.html') + '?volver=' + encodeURIComponent('app/tienda/checkout.html');
      });
      barraPagar(raiz, rail.querySelector('[data-checkout]'), bloqueado ? '' : 'Continuar');
    }
  }

  /* En el teléfono el botón del resumen queda debajo de los productos (a
     ~1 000 px): una barra fija sobre la navegación de abajo con el total y
     el mismo botón, como en las apps de reparto. Se esconde cuando el botón
     de verdad está a la vista. */
  function barraPagar(raiz, boton, texto) {
    var vieja = raiz.querySelector('[data-barra-pagar]');
    if (vieja) vieja.parentNode.removeChild(vieja);
    if (!boton || !texto) return;
    var total = raiz.querySelector('[data-total-bs]');
    raiz.insertAdjacentHTML('beforeend',
      '<div class="h-20 lg:hidden" aria-hidden="true" data-barra-pagar-hueco></div>' +
      '<div data-barra-pagar class="lg:hidden fixed inset-x-0 z-30 px-4 py-2 bg-surface-container-lowest border-t border-outline-variant shadow-nivel-3" style="bottom: calc(3.5rem + env(safe-area-inset-bottom))">' +
        '<button type="button" class="w-full flex items-center justify-between gap-3 min-h-[52px] px-5 rounded-full bg-primary text-on-primary font-label-md text-[17px] font-bold">' +
          '<span>' + esc(texto) + '</span><span>' + esc(total ? total.textContent.trim() : '') + '</span></button></div>');
    var barra = raiz.querySelector('[data-barra-pagar]');
    barra.querySelector('button').addEventListener('click', function () { boton.click(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) {
        barra.hidden = e[e.length - 1].isIntersecting;
      }).observe(boton);
    }
  }

  /* =====================================================================
     Checkout — lo común: quién recibe en Cuba, la franja y el horario
     ===================================================================== */
  function vacioCheckout() {
    var items = RYM.carrito();
    if (RYM.carritoNoDisponible().length) {
      return tituloSeccion('Finalizar compra') + UI.vacio('remove_shopping_cart', 'Revisa tu carrito antes de pagar',
        'Algún producto dejó de estar disponible: quítalo del carrito para continuar.',
        '<a class="font-label-md text-label-md text-secondary hover:underline" href="' + href('app/tienda/carrito.html') + '">Ir al carrito</a>');
    }
    if (!items.length) {
      return UI.vacio('shopping_cart', 'No hay nada que pagar', 'Tu carrito está vacío.',
        '<a class="font-label-md text-label-md text-secondary hover:underline" href="' + href('app/tienda/resultados.html') + '">Volver al catálogo</a>');
    }
    return null;
  }

  function entregasCuba() {
    var a = RYM.crec && RYM.crec.ajustesPublicos ? RYM.crec.ajustesPublicos() : null;
    return (a && a.entregas_cuba) || {};
  }
  var FRANJAS_BASE = ['9:00 a 13:00', '14:00 a 18:00'];
  function franjasDe(cot) {
    var f = cot && cot.franjas && cot.franjas.length ? cot.franjas : entregasCuba().franjas;
    return f && f.length ? f : FRANJAS_BASE;
  }
  function textoHorario() {
    var e = entregasCuba();
    return 'Entregamos de ' + (e.hora_inicio != null ? e.hora_inicio : 8) + ':00 a ' + (e.hora_fin != null ? e.hora_fin : 20) +
      ':00 (hora de Cuba). Los plazos cuentan desde que confirmamos tu pago.';
  }
  function avisoEntrega(temporada) {
    return '<p data-chk-horario class="flex items-start gap-1.5 font-body-sm text-body-sm text-on-surface-variant mb-3">' +
      ic('schedule', 'text-[18px] shrink-0 mt-0.5') + '<span>' + esc(textoHorario()) + '</span></p>' +
      (temporada ? '<p data-aviso-temporada role="status" class="flex items-start gap-1.5 rounded-btn bg-warning-container text-on-warning-container px-3 py-2 mb-3 font-body-sm text-body-sm">' +
        ic('campaign', 'text-[18px] shrink-0 mt-0.5') + '<span>' + esc(temporada) + '</span></p>' : '');
  }
  /* «Mañana · 9:00 a 13:00»: el momento del día por la hora de inicio. */
  function momentoFranja(f) {
    var h = parseInt(String(f), 10);
    return isNaN(h) ? '' : h < 12 ? 'Mañana' : h < 19 ? 'Tarde' : 'Noche';
  }
  function htmlFranjas(franjas, elegida) {
    return '<fieldset data-chk-franjas class="mb-3"><legend class="sr-only">Franja de entrega</legend>' +
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' + franjas.map(function (f) {
        var m = momentoFranja(f);
        return '<label class="' + OPCION_GRANDE + '">' +
          '<input type="radio" name="franja" value="' + esc(f) + '"' + (f === elegida ? ' checked' : '') + ' class="' + RADIO + '"/>' +
          '<span class="font-body-md text-body-md text-on-surface">' + (m ? esc(m) + ' · ' : '') + '<strong class="rym-num">' + esc(f) + '</strong></span></label>';
      }).join('') + '</div><p class="mt-2 font-body-sm text-body-sm text-on-surface-variant">El repartidor llama al móvil de quien recibe antes de llegar.</p></fieldset>';
  }

  /* La dirección elegida: la marcada si sigue en la libreta y está completa
     (con provincia y municipio de Cuba); si no, la predeterminada o la primera
     completa. Las incompletas se ofrecen para completarlas. */
  function completa(d) { return !!RYM.direcciones.campos(d).municipioId; }
  function dirElegida(dirs, actual, recien) {
    var ok = dirs.filter(completa);
    if (actual && ok.some(function (d) { return d.id === actual; })) return actual;
    /* la que se acaba de crear: la libreta todavía se está recargando y no la
       trae; un repintado en ese momento no debe volver a la predeterminada */
    if (actual && recien != null && String(recien) === String(actual) &&
        !dirs.some(function (d) { return String(d.id) === String(actual); })) return actual;
    /* con una ubicación elegida en la tienda, primero las direcciones de ese municipio */
    var UB = RYM.ubicacion, aqui = UB && (UB.elegidaEnTienda ? UB.elegidaEnTienda() : !UB.propuesta()) ? UB.actual() : null;
    var enAqui = function (d) { return aqui && RYM.direcciones.campos(d).municipioId === aqui; };
    var pre = ok.find(function (d) { return d.predeterminada && enAqui(d); }) || ok.find(enAqui) ||
      ok.find(function (d) { return d.predeterminada; }) || ok[0];
    return pre ? pre.id : null;
  }
  /* Elegir a quién le llega también cambia la ubicación de la tienda (como en
     Rappi): así el carrito avisa enseguida de lo que no llega a esa casa. */
  function seguirDireccion(dirs, id, silencio) {
    var d = dirs.find(function (x) { return String(x.id) === String(id); });
    var m = d && RYM.direcciones.campos(d).municipioId;
    if (m && RYM.ubicacion && RYM.ubicacion.actual() !== m) RYM.ubicacion.elegir(m, silencio).catch(function () { });
  }
  /* Al abrir el checkout, la dirección ya marcada (la predeterminada, si
     no había una del municipio elegido) también manda: la cabecera y lo que
     «llega» pasan a ser los de esa casa. */
  function marcadaSigue(form, dirs) {
    var m = form && form.querySelector('input[name="dir"]:checked');
    if (m) seguirDireccion(dirs, m.value, true);
  }
  function tarjetasDestinatario(dirs, elegida) {
    var D = RYM.direcciones;
    return dirs.map(function (d) {
      var c = D.campos(d);
      var cuerpo = '<span class="min-w-0 flex-1"><span class="flex flex-wrap items-baseline gap-x-2">' +
          '<span data-destinatario-nombre class="font-body-sm text-body-sm font-bold text-on-surface">' + esc(c.destinatario || c.nombre) + '</span>' +
          (c.destinatario && c.nombre ? '<span class="font-body-sm text-body-sm text-on-surface-variant">' + esc(c.nombre) + '</span>' : '') + '</span>' +
        '<span class="block font-body-sm text-body-sm text-on-surface-variant break-words">' + esc(D.resumen(d) || d.linea || '') + '</span>' +
        (c.telefono ? '<span class="block font-body-sm text-body-sm text-on-surface-variant rym-num">' + esc(D.legible(c.telefono)) + '</span>' : '') +
        (c.autNombre ? '<span class="block font-body-sm text-body-sm text-on-surface-variant">También puede recibir: ' + esc(c.autNombre) + '</span>' : '');
      if (!c.municipioId) {
        return '<div data-dir-incompleta="' + esc(d.id) + '" class="flex flex-wrap items-start gap-2 p-3 rounded-btn border border-dashed border-outline-variant mb-2">' +
          ic('error', 'text-[18px] mt-0.5 text-error shrink-0') + cuerpo +
          '<span class="block mt-1 font-body-sm text-body-sm text-error">Le faltan la provincia y el municipio en Cuba.</span></span>' +
          btn('Completar', { attr: 'data-completar-dir="' + esc(d.id) + '"', clase: 'shrink-0 min-h-[44px]' }) + '</div>';
      }
      return '<label class="' + OPCION + '"><input type="radio" name="dir" value="' + esc(d.id) + '"' + (elegida === d.id ? ' checked' : '') +
        ' class="mt-1 text-primary focus:ring-primary/40"/>' + cuerpo + '</span></label>';
    }).join('') +
    (dirs.length ? '' : '<p class="font-body-sm text-body-sm text-on-surface-variant mb-2">Todavía no tienes a quién enviarle: agrega a la persona que recibe en Cuba.</p>') +
    btn('Agregar destinatario', { icono: 'person_add', attr: 'data-chk-nuevo-dest', clase: 'min-h-[44px]' });
  }
  function enlazarDestinatarios(raiz, dirs, alElegir) {
    var n = raiz.querySelector('[data-chk-nuevo-dest]');
    if (n) n.addEventListener('click', function () { RYM.direcciones.abrir(null, alElegir); });
    raiz.querySelectorAll('[data-completar-dir]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = dirs.find(function (x) { return String(x.id) === b.getAttribute('data-completar-dir'); });
        if (d) RYM.direcciones.abrir(d, alElegir);
      });
    });
  }

  function fechaCorta(v) { return v ? (RYM.log ? RYM.log.fecha(v) : String(v).slice(0, 10)) : ''; }
  function plazoTexto(e) {
    if (!e || e.dias_min == null) return '';
    var d = e.dias_min === e.dias_max ? String(e.dias_min) : e.dias_min + '–' + e.dias_max;
    return 'Llega en ' + d + ' día' + (String(d) === '1' ? '' : 's') +
      (e.fecha_min && e.fecha_max ? ' (entre el ' + fechaCorta(e.fecha_min) + ' y el ' + fechaCorta(e.fecha_max) + ')' : '');
  }
  var TIPO_NOMBRE = { regular: 'Envío regular', pesado: 'Envío pesado', refrigerado: 'Envío refrigerado', express: 'Envío Express' };
  function nombreTipo(t) { return TIPO_NOMBRE[t] || 'Envío'; }
  /* Una entrega (un comercio y un tipo de envío): plazo, costo, y la nota
     discreta cuando la tarifa es de ejemplo. */
  function htmlGrupo(x, extra) {
    var e = x.envio || {};
    var cant = x.items.reduce(function (t, i) { return t + (i.cant || 0); }, 0);
    var costo = e.gratis || (e.costo_usd != null && P().n(e.costo_usd) === 0) ? '<span class="text-tertiary">Gratis</span>'
      : e.costo_usd != null ? esc(P().usd(e.costo_usd)) : '';
    var notas = [];
    if (e.gratis_desde_usd && !e.gratis) notas.push('Gratis desde ' + P().usd(e.gratis_desde_usd) + ' de este comercio');
    if (e.tarifa_ejemplo) notas.push('Tarifa de ejemplo');
    return '<div data-chk-grupo="' + esc(x.grupo) + '" class="rounded-btn border border-outline-variant p-3 mb-3 last:mb-0">' +
      '<div class="flex flex-wrap items-baseline justify-between gap-x-3"><p class="font-body-sm text-body-sm font-bold text-on-surface">' +
        esc(x.nombre) + ' <span class="font-normal text-on-surface-variant">· ' + esc(TIPO_NOMBRE[x.tipo_envio] ? nombreTipo(x.tipo_envio) : x.tipo_envio_nombre || 'Envío') + '</span></p>' +
        '<p data-grupo-costo class="font-body-sm text-body-sm font-bold rym-num">' + costo + '</p></div>' +
      '<p class="font-body-sm text-body-sm text-on-surface-variant">' + cant + ' producto' + (cant === 1 ? '' : 's') +
        (plazoTexto(e) ? ' · <span data-grupo-plazo>' + esc(plazoTexto(e)) + '</span>' : '') + '</p>' +
      (notas.length ? '<p class="font-body-sm text-body-sm text-on-surface-variant opacity-80">' + esc(notas.join(' · ')) + '</p>' : '') +
      (extra || '') + '</div>';
  }
  /* Express: la fecha la elige quien compra (desde la primera posible y hasta
     los días del ajuste, sin domingos). */
  function isoDia(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function htmlFecha(x, valor) {
    var hoy = new Date();
    var min = (x.envio && x.envio.fecha_min) || isoDia(new Date(hoy.getTime() + 86400000));
    var max = isoDia(new Date(hoy.getTime() + (entregasCuba().fecha_elegida_dias || 14) * 86400000));
    return '<div class="mt-2"><label class="' + ETIQUETA + '" for="chk-fecha">Fecha de entrega (Express)</label>' +
      '<input id="chk-fecha" type="date" name="fecha-entrega" min="' + esc(String(min).slice(0, 10)) + '" max="' + max + '" value="' + esc(valor || '') + '" class="' + CAMPO.replace('w-full', 'w-full max-w-[14rem]') + '"/>' +
      '<p class="mt-1 font-body-sm text-body-sm text-on-surface-variant">Opcional. Sin domingos ni feriados; si no eliges, llega en el plazo de arriba.</p>' +
      '<p data-err-fecha class="hidden mt-1 font-body-sm text-body-sm text-error"></p></div>';
  }
  function domingo(iso) { var d = new Date(iso + 'T12:00:00'); return !isNaN(d) && d.getDay() === 0; }

  /* ---------------------------------------------------------------------
     Lo común de las pantallas 07 (Entrega) y 08 (Pago): un solo checkout en
     dos pasos (#entrega y #pago), con la línea Carrito → Entrega → Pago, el
     botón de volver y el pedido a la derecha.
     ------------------------------------------------------------------- */
  function pasoChk() { return location.hash === '#pago' ? 'pago' : 'entrega'; }
  function pasosCheckout(actual) {
    var pasos = [['Carrito', href('app/tienda/carrito.html')], ['Entrega', '#entrega'], ['Pago', null]];
    var idx = actual === 'pago' ? 2 : 1;
    return '<ol data-pasos-checkout aria-label="Pasos de la compra" class="flex items-center w-full max-w-2xl mx-auto mb-2">' + pasos.map(function (p, i) {
      var hecho = i < idx, aqui = i === idx;
      var circulo = '<span class="inline-flex items-center justify-center w-10 h-10 rounded-full shrink-0 font-label-md text-[16px] font-bold ' +
        (hecho || aqui ? 'bg-primary text-on-primary' + (aqui ? ' ring-4 ring-primary/15' : '') : 'border-2 border-outline text-on-surface-variant bg-surface-container-lowest') + '">' +
        (hecho ? ic('check', 'text-[22px]') + '<span class="sr-only">Hecho:</span>' : String(i + 1)) + '</span>';
      var nombre = '<span class="font-label-md text-[15px] ' + (aqui ? 'font-bold text-primary' : hecho ? 'font-semibold text-on-surface' : 'text-on-surface-variant') + '">' + p[0] + '</span>';
      var cuerpo = 'flex flex-col sm:flex-row items-center gap-1 sm:gap-2 min-h-[44px] shrink-0';
      var el = hecho && p[1] ? '<a href="' + p[1] + '"' + (i === 1 ? ' data-ir-entrega' : '') + ' class="' + cuerpo + ' hover:underline">' + circulo + nombre + '</a>'
        : '<span class="' + cuerpo + '"' + (aqui ? ' aria-current="step"' : '') + '>' + circulo + nombre + '</span>';
      return '<li class="flex items-center' + (i < 2 ? ' flex-1' : '') + '">' + el +
        (i < 2 ? '<span aria-hidden="true" class="flex-1 h-0.5 mx-2 sm:mx-3 rounded-full ' + (i < idx ? 'bg-primary' : 'bg-outline-variant') + '"></span>' : '') + '</li>';
    }).join('') + '</ol>';
  }
  function cabeceraCheckout(actual) {
    var pago = actual === 'pago';
    var volver = pago ? ['#entrega', 'Volver a la entrega', ' data-ir-entrega'] : [href('app/tienda/carrito.html'), 'Volver al carrito', ''];
    return '<div class="flex flex-wrap items-start justify-between gap-3 mb-4">' +
        '<h1 class="font-titular font-extrabold text-[32px] sm:text-[46px] leading-tight text-primary">' + (pago ? 'Elige cómo pagar' : '¿Dónde entregamos tu compra?') + '</h1>' +
        (DEMO_CHK ? '<span data-vista-demo class="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-marfil text-primary font-label-md text-label-md font-bold">' + ic('info', 'text-[18px]') + 'Vista de demostración</span>' : '') + '</div>' +
      pasosCheckout(actual) +
      '<a href="' + volver[0] + '"' + volver[2] + ' class="inline-flex items-center gap-1 min-h-[44px] mb-2 font-label-md text-label-md font-bold text-primary hover:underline">' +
        ic('chevron_left', 'text-[22px]') + volver[1] + '</a>';
  }
  /* Los productos del pedido, como en el concepto: foto, nombre, contenido ×
     cantidad y el importe de la línea. */
  function listaRail(items) {
    var cont = RYM.cat && RYM.cat.contenidoTexto;
    return '<ul data-chk-items class="divide-y divide-outline-variant border-b border-outline-variant max-h-[22rem] overflow-y-auto">' + items.map(function (i) {
      var p = RYM.producto(i.sku);
      var c = cont ? cont(p) : '';
      return '<li class="flex items-center gap-3 py-3">' + UI.imgProducto(p, 'w-14 h-14 rounded-btn object-contain bg-marfil/50 shrink-0') +
        '<span class="flex-1 min-w-0"><span class="block font-body-md text-body-md font-bold text-on-surface leading-snug break-words">' + esc(p.nombre) + '</span>' +
        '<span class="block font-body-sm text-body-sm text-on-surface-variant rym-num">' + (c ? esc(c) + ' ' : '') + '× ' + i.cant + '</span></span>' +
        '<span class="shrink-0 font-body-md text-body-md font-bold text-on-surface rym-num">' + esc(RYM.fmtPrecio(p.precioUsd * i.cant)) + '</span></li>';
    }).join('') + '</ul>';
  }
  function railCheckout(titulo, subtitulo, cuerpo) {
    return '<div id="chk-resumen" data-chk-rail class="rounded-card border border-outline-variant bg-surface-container-lowest overflow-hidden lg:sticky lg:top-4 scroll-mt-4 shadow-nivel-1">' +
      '<div class="bg-marfil px-5 pt-4 pb-3"><h2 class="font-titular font-extrabold text-[26px] leading-tight text-primary">' + esc(titulo) + '</h2>' +
      (subtitulo ? '<p data-carrito-cuenta class="font-body-md text-body-md text-on-surface-variant">' + subtitulo + '</p>' : '') + '</div>' +
      '<div class="px-5 pb-5">' + cuerpo + '</div></div>';
  }
  function cuentaItems(items) {
    var u = items.reduce(function (t, i) { return t + i.cant; }, 0);
    return items.length + ' producto' + (items.length === 1 ? '' : 's') + ' · ' + u + ' unidad' + (u === 1 ? '' : 'es');
  }
  function lineaProtegido() {
    return '<p data-pago-protegido class="mt-3 flex items-start gap-1.5 font-body-sm text-body-sm text-on-surface-variant">' +
      ic('verified_user', 'text-[18px] text-primary shrink-0 mt-0.5') +
      '<span><strong class="text-on-surface">Pago protegido.</strong> El dinero queda en custodia hasta que confirmes la entrega.</span></p>';
  }

  /* =====================================================================
     Checkout — modo local (tarifas de ejemplo y referencia al confirmar)
     ===================================================================== */
  /* Lo elegido sobrevive al repintado. */
  var pendiente = { ref: '', dir: null, metodo: null, franja: null, acepta: false };

  function gruposLocales(items, dirId, email) {
    var d = (RYM.estado.direcciones[email] || []).find(function (x) { return x.id === dirId; });
    var m = d ? CU().municipio(RYM.direcciones.campos(d).municipioId) : null;
    var cob = m && RYM.ubicacion ? RYM.ubicacion.emulada(m) : null;
    var g = {}, orden = [];
    items.forEach(function (i) {
      var p = RYM.producto(i.sku);
      var tipo = RYM.ubicacion ? RYM.ubicacion.tipo(p) : 'regular';
      var k = p.sellerId + ':' + tipo;
      if (!g[k]) { g[k] = { grupo: k, seller_id: p.sellerId, nombre: RYM.seller(p.sellerId).nombre, tipo_envio: tipo, items: [], sub: 0 }; orden.push(k); }
      g[k].items.push(i);
      g[k].sub += p.precioUsd * i.cant;
    });
    return orden.sort().map(function (k) {
      var x = g[k];
      var z = cob && cob.zonas[x.tipo_envio];
      x.llega = !!z && cob.llega.some(function (l) { return l.seller_id === x.seller_id && l.tipo === x.tipo_envio; });
      x.municipio = m ? m.nombre : '';
      if (z) {
        var gratis = z.gratis_desde_usd != null && x.sub >= z.gratis_desde_usd;
        x.envio = { dias_min: z.dias_min, dias_max: z.dias_max, gratis_desde_usd: z.gratis_desde_usd, tarifa_ejemplo: true,
          gratis: gratis, costo_usd: gratis ? 0 : z.tarifa_usd };
      }
      return x;
    });
  }
  function CU() { return RYM.cuba; }

  function vCheckoutLocal(q, s) {
    var vacio = vacioCheckout();
    if (vacio) return vacio;
    var items = RYM.carrito();
    var dirs = RYM.estado.direcciones[s.email] || [];
    pendiente.dir = dirElegida(dirs, pendiente.dir);
    var franjas = franjasDe(null);
    if (franjas.indexOf(pendiente.franja) < 0) pendiente.franja = franjas[0];
    var grupos = pendiente.dir ? gruposLocales(items, pendiente.dir, s.email) : [];
    var fuera = grupos.filter(function (x) { return !x.llega; });
    var envio = grupos.reduce(function (t, x) { return t + (x.envio ? x.envio.costo_usd : 0); }, 0);
    var metodo = pendiente.metodo === 'Transferencia' ? 'Transferencia' : 'Zelle';
    return tituloSeccion('Finalizar compra') +
    '<div class="grid lg:grid-cols-[1fr_340px] gap-6 items-start"><form data-checkout data-subtotal="' + subtotalUsd(items) +
      '" data-envio-total="' + envio + '" data-bloqueado="' + (!pendiente.dir || fuera.length ? '1' : '') + '" class="space-y-4 min-w-0" novalidate>' +
      paso(1, '¿Quién recibe en Cuba?', '<div data-chk-destinatarios>' + tarjetasDestinatario(dirs, pendiente.dir) + '</div>') +
      paso(2, 'Entrega',
        avisoEntrega('') + htmlFranjas(franjas, pendiente.franja) +
        (!pendiente.dir ? '<p class="font-body-sm text-body-sm text-on-surface-variant">Elige o agrega a quién le llega para calcular la entrega.</p>'
          : grupos.map(function (x) {
            return x.llega ? htmlGrupo(x)
              : '<div data-chk-no-llega="' + esc(x.grupo) + '" class="flex items-start gap-1.5 rounded-btn bg-error-container text-on-error-container px-3 py-2 mb-3 font-body-sm text-body-sm">' +
                ic('block', 'text-[18px] shrink-0 mt-0.5') + '<span>' + esc(x.nombre) + ' no llega a ' + esc(x.municipio) + ' con ' + esc(nombreTipo(x.tipo_envio).toLowerCase()) +
                '. Quita esos productos del carrito o elige otra dirección.</span></div>';
          }).join(''))) +
      paso(3, 'Pago',
        '<p class="flex items-center gap-1.5 font-body-sm text-body-sm text-on-warning-container bg-warning-container rounded-btn px-3 py-2 mb-3">' +
        ic('science', 'text-[16px]') + 'Modo demo: no se pide ningún dato bancario y no se mueve dinero real.</p>' +
        '<label class="' + OPCION + '">' +
          '<input type="radio" name="metodo" value="Zelle"' + (metodo === 'Zelle' ? ' checked' : '') + ' class="mt-1 text-primary focus:ring-primary/40"/>' +
          '<span><span class="font-body-sm text-body-sm font-bold text-on-surface">Zelle</span>' +
          '<span class="block font-body-sm text-body-sm text-on-surface-variant">Paga a la cuenta de la demo y registra el código de confirmación</span></span></label>' +
        '<label class="' + OPCION.replace(' mb-2', ' mb-3') + '">' +
          '<input type="radio" name="metodo" value="Transferencia"' + (metodo === 'Transferencia' ? ' checked' : '') + ' class="mt-1 text-primary focus:ring-primary/40"/>' +
          '<span><span class="font-body-sm text-body-sm font-bold text-on-surface">Transferencia bancaria</span>' +
          '<span class="block font-body-sm text-body-sm text-on-surface-variant">Cuenta demo del marketplace · registra la referencia</span></span></label>' +
        '<label class="' + ETIQUETA + '" for="chk-ref">Número de referencia</label>' +
        '<input id="chk-ref" name="ref" value="' + esc(pendiente.ref) + '" placeholder="Ej.: ZL-123456" class="w-full max-w-xs h-11 px-3 rounded-btn border border-outline-variant bg-surface-container-low font-data-mono text-data-mono focus:border-secondary focus:ring-2 focus:ring-secondary/30 outline-none"/>' +
        '<p data-err-ref class="hidden mt-1 font-body-sm text-body-sm text-error"></p>') +
      paso(4, 'Revisar y confirmar',
        items.map(function (i) {
          var p = RYM.producto(i.sku);
          return '<div class="flex items-center gap-3 py-2 border-b border-outline-variant last:border-0">' +
            UI.imgProducto(p, 'w-12 h-12 object-cover') +
            '<span class="flex-1 min-w-0 font-body-sm text-body-sm break-words">' + esc(p.nombre) + ' × ' + i.cant +
            '<span class="block text-on-surface-variant">Vendido por ' + esc(RYM.seller(p.sellerId).nombre) + '</span></span>' +
            '<span class="font-body-sm text-body-sm font-bold">' + esc(RYM.fmtPrecio(p.precioUsd * i.cant)) + '</span></div>';
        }).join('') +
        '<p class="mt-3 font-body-sm text-body-sm text-on-surface-variant">Los precios están en dólares (USD).</p>') +
    '</form><div>' + resumenPedidoRail(items, pendiente.dir ? envio : null, grupos.length) + '</div></div>';
  }

  function despuesCheckoutLocal(raiz, q, s) {
    var rail = raiz.querySelector('[data-rail-accion]');
    if (!rail) return;
    var form = raiz.querySelector('[data-checkout]');
    var dirs = RYM.estado.direcciones[s.email] || [];
    var subtotal = parseFloat(form.getAttribute('data-subtotal'));
    function repintar() { RYM._avisar('propio'); }
    enlazarDestinatarios(raiz, dirs, function (id) { if (id) pendiente.dir = id; repintar(); setTimeout(function () { seguirDireccion(RYM.estado.direcciones[s.email] || [], id); }, 300); });
    form.addEventListener('change', function (ev) {
      var el = ev.target;
      if (el.name === 'dir') { pendiente.dir = el.value; repintar(); seguirDireccion(dirs, el.value); }
      else if (el.name === 'franja') pendiente.franja = el.value;
      else if (el.name === 'metodo') pendiente.metodo = el.value;
    });
    marcadaSigue(form, dirs);
    form.addEventListener('input', function (ev) { if (ev.target.name === 'ref') pendiente.ref = ev.target.value; });
    form.addEventListener('submit', function (ev) { ev.preventDefault(); });
    var bloqueado = !!form.getAttribute('data-bloqueado');
    rail.innerHTML = btn('Confirmar pedido y registrar pago', { estilo: 'primario', icono: 'lock', attr: 'data-confirmar disabled', clase: 'w-full min-h-[44px] disabled:opacity-50' }) +
      '<label data-terminos class="flex items-start gap-3 mt-3 min-h-[44px] cursor-pointer font-body-md text-body-md text-on-surface">' +
        '<input type="checkbox" name="acepta-terminos" data-acepta-terminos' + (pendiente.acepta ? ' checked' : '') + ' class="mt-0.5 w-6 h-6 shrink-0 rounded text-primary border-outline focus:ring-primary/40"/>' +
        '<span>Acepto los <a class="text-primary font-semibold underline" href="' + href('app/ayuda/terminos.html') + '" target="_blank" rel="noopener">términos y condiciones</a>.</span></label>' +
      (bloqueado ? '<p class="mt-2 font-body-sm text-body-sm text-error">' + (pendiente.dir ? 'Algún producto no llega a esa dirección.' : 'Elige a quién le llega.') + '</p>' : '');
    var confirmarL = rail.querySelector('[data-confirmar]');
    var casilla = rail.querySelector('[data-acepta-terminos]');
    function habilitar() { confirmarL.disabled = bloqueado || !pendiente.acepta; }
    casilla.addEventListener('change', function () { pendiente.acepta = casilla.checked; habilitar(); });
    habilitar();
    confirmarL.addEventListener('click', function () {
      var ref = form.querySelector('[name=ref]').value.trim();
      var err = form.querySelector('[data-err-ref]');
      var malRef = RYM.errorReferencia(ref);
      if (malRef) {
        err.textContent = malRef;
        err.classList.remove('hidden');
        form.querySelector('[name=ref]').focus();
        return;
      }
      err.classList.add('hidden');
      var grupos = gruposLocales(RYM.carrito(), pendiente.dir, s.email);
      var envios = {};
      grupos.forEach(function (x) { envios[x.seller_id] = (envios[x.seller_id] || 0) + (x.envio ? x.envio.costo_usd : 0); });
      var datos = { tipo: 'domicilio', direccionId: pendiente.dir, metodo: form.querySelector('[name=metodo]:checked').value,
        ref: ref, franja: pendiente.franja, envios: envios, totalUsd: subtotal };
      UI.accion(this, function () { return RYM.crearPedido(datos); }, function (ids) {
        pendiente = { ref: '', dir: null, metodo: null, franja: null, acepta: false };
        location.href = href('app/tienda/confirmacion.html?ids=' + ids.join(','));
      }, 'No se pudo crear el pedido', function (e) {
        if (/precios de tu carrito cambiaron/.test(UI.mensajeError(e))) {
          RYM.refrescar().catch(function (e2) {
            UI.toast('No se pudieron traer los precios vigentes', UI.mensajeError(e2), 'error');
          });
        }
      });
    });
  }

  /* =====================================================================
     Checkout — con el servidor (un pago; una entrega por comercio y tipo)
     ===================================================================== */
  /* Lo elegido vive aquí (sobrevive a los repintados); la cotización del
     servidor también, con la clave de lo que se cotizó. */
  var chk = null;
  function estadoChk() {
    if (!chk) {
      var guardado = cuponGuardado();
      chk = { dir: null, metodo: null, envios: {}, franja: null, fecha: '', cupon: guardado, borradorCupon: guardado, usarCredito: false, doc: '', razon: '',
        cot: null, clave: null, error: null, enCurso: null, turno: 0, foco: null, acepta: false, paso: 'entrega' };
    }
    return chk;
  }
  function datosCot() {
    var c = estadoChk();
    return { entrega: 'domicilio', direccion_id: c.dir, metodo: c.metodo, franja: c.franja || null, fecha_entrega: c.fecha || null,
      envios: c.envios, cupon: c.cupon || null, usar_credito: !!c.usarCredito };
  }
  function claveCot() {
    return JSON.stringify([datosCot(), RYM.carrito().map(function (i) { return [i.sku, i.cant]; })]);
  }
  function cotizacionVigente() { var c = estadoChk(); return c.cot && c.clave === claveCot() ? c.cot : null; }

  function cotizar() {
    var c = estadoChk();
    if (!c.dir || !c.metodo) return;
    var clave = claveCot();
    if (c.enCurso === clave) return;
    c.enCurso = clave;
    var turno = ++c.turno;
    var raiz = document.getElementById('raiz');
    var b = raiz && raiz.querySelector('[data-confirmar], [data-continuar-pago]');
    if (b) b.disabled = true;
    var est = raiz && raiz.querySelector('[data-chk-estado]');
    if (est) est.textContent = 'Actualizando el total…';
    RYM.api('rym_checkout_cotizar', { p_datos: datosCot() }).then(function (r) {
      if (turno !== c.turno) return;
      c.cot = r; c.clave = clave; c.error = null;
      if (r && r.franja && !c.franja) c.franja = r.franja;
    }, function (e) {
      if (turno !== c.turno) return;
      c.cot = null; c.clave = clave; c.error = UI.mensajeError(e);
    }).then(function () {
      if (turno !== c.turno) return;
      c.enCurso = null;
      /* se repinta ya (lo elegido está guardado) y el foco vuelve a su sitio */
      var a = document.activeElement;
      c.foco = a && a.closest && a.closest('[data-checkout-v2]')
        ? { id: a.id, name: a.name, value: a.value, sel: /^(text|search|email)$/.test(a.type) ? a.selectionStart : null } : null;
      RYM._avisar('propio');
    });
  }

  /* Los métodos en bolívares no son de Rico y Más (se paga desde fuera, en
     dólares o USDT): no se ofrecen aunque sigan en la lista del servidor. */
  function ofrecible(x) { return x.moneda !== 'VES'; }
  function metodosActivos() {
    var m = P().metodos();
    return m.listo ? m.dato.filter(function (x) { return x.activo && ofrecible(x); }) : null;
  }

  /* «3 %», «$349,69»: sin partirse a la mitad */
  function unido(t) { return '<span class="rym-num">' + esc(t) + '</span>'; }

  function htmlDestino(cot) {
    if (!cot || !cot.destino) return '';
    var d = cot.destino;
    var tel = d.telefono_destinatario ? RYM.direcciones.legible(d.telefono_destinatario) : '';
    return '<p data-chk-destino class="mt-2 flex items-start gap-1.5 font-body-sm text-body-sm text-on-surface-variant">' + ic('person', 'text-[16px] mt-0.5 shrink-0') +
      '<span class="min-w-0">Recibe: <strong class="text-on-surface">' + esc(d.destinatario || '') + '</strong>' + (tel ? ' · ' + unido(tel) : '') +
      (d.municipio ? ' · en ' + esc(d.municipio) + (d.provincia ? ', ' + esc(d.provincia) : '') : '') +
      (d.autorizado_nombre ? ' · también puede recibir ' + esc(d.autorizado_nombre) : '') + '</span></p>';
  }

  /* Cada entrega: un comercio y un tipo de envío (con su plazo y su costo).
     Si un comercio ofrece más de una opción, se elige ahí mismo. */
  function htmlEnvios(c, cot) {
    if (!c.dir) return '<p class="font-body-sm text-body-sm text-on-surface-variant">Elige o agrega a quién le llega para calcular la entrega.</p>';
    if (!cot) return c.error ? P().fallo(c.error) : P().cargando('Calculando la entrega…');
    return cot.sellers.map(function (sv) {
      var ops = sv.opciones || [];
      var extra = '';
      if (ops.length > 1) {
        extra = '<div class="mt-2">' + ops.map(function (o) {
          var elegida = sv.envio && sv.envio.clave === o.clave;
          return '<label class="' + OPCION + '">' +
            '<input type="radio" name="envio-' + esc(sv.grupo) + '" data-envio-grupo="' + esc(sv.grupo) + '" value="' + esc(o.clave) + '"' +
              (elegida ? ' checked' : '') + ' class="mt-1 text-primary focus:ring-primary/40"/>' +
            '<span class="flex-1 min-w-0"><span class="flex flex-wrap items-baseline justify-between gap-x-3"><span class="font-body-sm text-body-sm font-bold text-on-surface">' + esc(o.descripcion || o.zona || 'Entrega a domicilio') + '</span>' +
              '<span class="font-body-sm text-body-sm font-bold rym-num">' + (o.gratis ? 'Gratis' : esc(P().usd(o.costo_usd))) + '</span></span>' +
            '<span class="block font-body-sm text-body-sm text-on-surface-variant">' + esc(plazoTexto(o)) + '</span></span></label>';
        }).join('') + '</div>';
      }
      if (sv.tipo_envio === 'express') extra += htmlFecha(sv, c.fecha);
      return htmlGrupo(sv, extra);
    }).join('');
  }

  var ICONO_METODO = { zelle: 'bolt', transferencia: 'account_balance', tropipay: 'account_balance_wallet', efectivo: 'payments', tarjeta: 'credit_card' };
  /* Los datos de cobro traen el texto de la semilla hasta que Finanzas pone
     los de verdad en Backoffice: se avisa sin esconder el método. */
  function cobroPendiente(x) {
    if (x.id === 'tarjeta') return false;
    var b = x.beneficiario;
    if (!b || typeof b !== 'object' || !Object.keys(b).length) return true;
    return Object.keys(b).some(function (k) { return /PENDIENTE/i.test(String(b[k] || '')); });
  }
  /* 08: cada método es una tarjeta; la elegida se abre con lo que pasa
     después. La tarjeta de crédito o débito sale como «Próximamente» y sin
     ningún campo: cuando haya pasarela, se paga en la página del procesador. */
  function htmlMetodos(c) {
    var m = P().metodos();
    if (!m.listo) return m.error ? P().fallo(m.error, 'metodos') : P().cargando('Cargando los métodos de pago…');
    var lista = m.dato.filter(ofrecible);
    return '<fieldset class="space-y-3"><legend class="sr-only">Método de pago</legend>' + lista.filter(function (x) { return x.activo; }).map(function (x) {
      var elegido = c.metodo === x.id;
      var recargo = x.igtf && c.cot && P().n(c.cot.igtf_pct) > 0 ? P().pct(c.cot.igtf_pct) : '';
      return '<label data-metodo="' + esc(x.id) + '" class="block rounded-card border-2 border-outline-variant bg-surface-container-lowest cursor-pointer transition has-[:checked]:border-primary has-[:checked]:bg-marfil/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40">' +
        '<span class="flex items-center gap-3 min-h-[60px] px-4">' +
          '<input type="radio" name="metodo" value="' + esc(x.id) + '"' + (elegido ? ' checked' : '') + ' class="' + RADIO + '"/>' +
          ic(ICONO_METODO[x.id] || 'payments', 'text-[28px] text-primary shrink-0') +
          '<span class="flex-1 min-w-0 font-body-lg text-body-lg font-bold text-on-surface">' + esc(x.nombre) + '</span>' +
          (elegido ? '' : ic('expand_more', 'text-[24px] text-on-surface-variant shrink-0')) + '</span>' +
        (elegido ? '<span data-metodo-detalle class="block px-4 pb-4 sm:pl-[3.25rem] space-y-2">' +
          '<span class="block font-body-sm text-body-sm text-on-surface">' + esc(x.instrucciones || '') + '</span>' +
          (recargo ? '<span class="block font-body-sm text-body-sm text-on-surface">Este método suma un recargo del ' + unido(recargo) + '.</span>' : '') +
          (cobroPendiente(x) ? '<span data-cobro-pendiente class="inline-flex items-center gap-1.5 rounded-full bg-warning-container text-on-warning-container px-3 py-1 font-label-md text-[13px] font-bold">' +
            ic('schedule', 'text-[16px]') + 'Datos de cobro pendientes de configurar</span>' : '') +
          '<span class="block font-body-sm text-body-sm text-on-surface-variant">' + (x.id === 'tarjeta'
            ? 'Al confirmar pagas con tu tarjeta en la página siguiente: el cobro se aprueba al momento y el comercio empieza a preparar.'
            : 'Al confirmar te mostramos el monto exacto y a quién pagar. Después escribes la referencia y Finanzas concilia el pago: desde ahí cuentan los días de entrega.') + '</span>' +
          '<span class="flex items-center gap-1.5 font-body-sm text-body-sm text-on-surface">' + ic('verified_user', 'text-[18px] text-primary shrink-0') + 'Tus datos de pago se mantienen protegidos</span></span>' : '') +
        '</label>';
    }).join('') + '</fieldset>';
  }

  function htmlCredito(c, cot) {
    if (!cot || !(P().n(cot.credito_disponible) > 0)) return '';
    return '<label class="flex items-start gap-3 mt-3 font-body-md text-body-md cursor-pointer min-h-[44px]">' +
      '<input type="checkbox" name="usar-credito"' + (c.usarCredito ? ' checked' : '') + ' class="mt-0.5 w-5 h-5 rounded text-primary focus:ring-primary/40"/>' +
      '<span>Usar mi crédito en Rico y Más (disponible: <strong>' + esc(P().usd(cot.credito_disponible)) + '</strong>)</span></label>';
  }

  function filaR(t, v, attr) {
    return '<div class="flex justify-between gap-3"' + (attr || '') + '><dt class="text-on-surface">' + t + '</dt><dd class="text-right font-semibold text-on-surface rym-num">' + v + '</dd></div>';
  }
  function cajaTotal(valor) {
    return '<div class="flex items-center justify-between gap-3 mt-3 rounded-btn bg-marfil px-4 py-3"><dt class="font-titular font-extrabold text-[24px] text-primary">Total</dt>' +
      '<dd class="font-titular font-extrabold text-[28px] leading-none text-primary rym-num"><span data-total-bs>' + valor + '</span></dd></div>';
  }
  function htmlResumen(c, cot, items) {
    if (!cot) {
      var sub = subtotalUsd(items), est = envioEstimado(items);
      return '<dl class="space-y-1.5 pt-3 font-body-md text-body-md">' + filaR('Subtotal', esc(RYM.fmtPrecio(sub))) +
          filaR('Envío' + (est ? ' estimado' : ''), est ? esc(RYM.fmtPrecio(est.usd)) : 'por calcular', ' data-envio') +
          cajaTotal(esc(RYM.fmtUsd(sub + (est ? est.usd : 0)))) + '</dl>' +
        (c.error ? '<p class="mt-2 font-body-sm text-body-sm text-error">' + esc(c.error) + '</p>' + btn('Reintentar', { icono: 'refresh', attr: 'data-recotizar', clase: 'mt-2 min-h-[44px]' })
          : '<p class="mt-2 font-body-sm text-body-sm text-on-surface-variant">' + (c.dir ? 'Calculando el total con la entrega…' : 'Elige a quién le llega para calcular la entrega.') + '</p>');
    }
    var lineas = filaR('Subtotal', esc(P().usd(cot.subtotal_usd)));
    if (P().n(cot.descuento_usd) > 0) lineas += filaR('Descuentos', '−' + esc(P().usd(cot.descuento_usd)));
    lineas += filaR('Envío' + (cot.sellers.length > 1 ? ' (' + cot.sellers.length + ' entregas)' : ''), esc(P().usd(cot.envio_usd)), ' data-envio');
    if (P().n(cot.igtf_usd) > 0) lineas += filaR('Recargo del método de pago (' + unido(P().pct(cot.igtf_pct)) + ')', esc(P().usd(cot.igtf_usd)));
    if (P().n(cot.credito_usd) > 0) lineas += filaR('Crédito en Rico y Más', '−' + esc(P().usd(cot.credito_usd)));
    return '<dl class="space-y-1.5 pt-3 font-body-md text-body-md">' + lineas + cajaTotal(esc(P().usd(cot.total_usd))) + '</dl>' +
      (P().n(cot.total_usd) === 0 ? '<p class="mt-2 font-body-sm text-body-sm text-on-surface"><strong>Tu crédito cubre todo el pedido.</strong></p>' : '');
  }

  var BOTON_ROJO = 'inline-flex w-full items-center justify-center gap-2 min-h-[52px] px-3 rounded-btn bg-primary text-on-primary font-body-lg text-[18px] sm:text-[20px] whitespace-nowrap font-bold shadow-nivel-1 transition hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed';
  function cotLista(c, cot) { return !!cot && !c.error && cot.checkout_activo; }

  /* 07: «Continuar al pago» cuando ya hay a quién y el total con la entrega. */
  function botonContinuar(c, cot) {
    var listo = !!c.dir && cotLista(c, cot);
    return '<button type="button" data-continuar-pago' + (listo ? '' : ' disabled') + ' class="' + BOTON_ROJO + '">Continuar al pago' + ic('chevron_right', 'text-[26px]') + '</button>' +
      '<p data-chk-estado class="mt-2 font-body-sm text-body-sm ' + (cot && !cot.checkout_activo ? 'text-error' : 'text-on-surface-variant') + '">' +
      (cot && !cot.checkout_activo ? 'Las compras están en pausa por mantenimiento. Inténtalo más tarde.'
        : !c.dir ? 'Elige a quién le llega para seguir.' : '') + '</p>';
  }
  /* 08: confirmar exige la casilla de términos, que está siempre a la vista. */
  function botonConfirmar(c, cot) {
    var listo = cotLista(c, cot) && !(cot.cupon && cot.cupon.mensaje);
    var gratis = cot && P().n(cot.total_usd) === 0;
    return '<button type="button" data-confirmar data-listo="' + (listo ? '1' : '') + '"' + (listo && c.acepta ? '' : ' disabled') + ' class="' + BOTON_ROJO + '">' +
        ic('lock', 'text-[20px]') + (gratis || !cot ? 'Confirmar pedido' : 'Confirmar y pagar <span class="rym-num">' + esc(P().usd(cot.total_usd)) + '</span>') + '</button>' +
      '<label data-terminos class="flex items-start gap-3 mt-3 min-h-[44px] cursor-pointer font-body-md text-body-md text-on-surface">' +
        '<input type="checkbox" name="acepta-terminos" data-acepta-terminos' + (c.acepta ? ' checked' : '') + ' class="mt-0.5 w-6 h-6 shrink-0 rounded text-primary border-outline focus:ring-primary/40"/>' +
        '<span>Acepto los <a class="text-primary font-semibold underline" href="' + href('app/ayuda/terminos.html') + '" target="_blank" rel="noopener">términos y condiciones</a>' +
        ' y la <a class="text-primary font-semibold underline" href="' + href('app/ayuda/devoluciones.html') + '" target="_blank" rel="noopener">política de devoluciones</a>.</span></label>' +
      '<p data-chk-estado class="mt-1 font-body-sm text-body-sm ' + (cot && !cot.checkout_activo ? 'text-error' : 'text-on-surface-variant') + '">' + textoEstadoConfirmar(c, cot) + '</p>';
  }
  function textoEstadoConfirmar(c, cot) {
    return cot && !cot.checkout_activo ? 'Las compras están en pausa por mantenimiento. Inténtalo más tarde.'
      : cot && cot.cupon && cot.cupon.mensaje ? 'Quita el cupón para continuar.'
      : cot && !c.acepta ? 'Marca la casilla de los términos para confirmar.'
      : cot ? 'Al confirmar se reservan los productos y tienes 48 horas para pagar.' : '';
  }

  /* 07: cómo recibir, a quién, la franja y cómo llega cada entrega. */
  function formEntrega(c, cot, dirs, franjas) {
    return '<section class="rounded-card border border-outline-variant bg-surface-container-lowest p-4 sm:p-5 shadow-nivel-1">' +
        '<p data-tipo-entrega class="flex items-center gap-2 mb-4 font-body-md text-body-md font-bold text-on-surface">' + ic('local_shipping', 'text-[24px] text-primary shrink-0') +
          'Entrega a domicilio en ' + esc(RYM.cuba.soloEn ? (RYM.cuba.soloEn() || 'toda Cuba') : 'toda Cuba') + ', de 8:00 a 20:00</p>' +
        '<h2 class="font-headline-sm text-headline-sm text-on-surface">¿Quién recibe en Cuba?</h2>' +
        '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">Su teléfono (de Cuba o de otro país) y la dirección: el repartidor lo llama antes de llegar.</p>' +
        '<div data-chk-destinatarios>' + tarjetasDestinatario(dirs, c.dir) + '</div>' + htmlDestino(cot) + '</section>' +
      '<section class="rounded-card border border-outline-variant bg-surface-container-lowest overflow-hidden shadow-nivel-1">' +
        '<h2 class="bg-marfil px-5 py-3 font-titular font-extrabold text-[24px] leading-tight text-primary">Elige una franja de entrega</h2>' +
        '<div class="p-4 sm:p-5">' + htmlFranjas(franjas, c.franja || (cot && cot.franja) || franjas[0]) + avisoEntrega(cot && cot.aviso_temporada) + '</div></section>' +
      '<section class="rounded-card border border-outline-variant bg-surface-container-lowest p-4 sm:p-5 shadow-nivel-1">' +
        '<h2 class="font-headline-sm text-headline-sm text-on-surface mb-3">Cómo llega</h2><div data-chk-envios>' + htmlEnvios(c, cot) + '</div></section>';
  }

  /* 08: la entrega elegida, en una línea, con «Editar». */
  function resumenEntrega(c, cot) {
    var d = cot && cot.destino;
    var partes = [];
    if (d) {
      if (d.destinatario) partes.push('Recibe ' + d.destinatario);
      if (d.municipio) partes.push(d.municipio + (d.provincia ? ', ' + d.provincia : ''));
      if (d.linea) partes.push(d.linea);
    }
    var f = c.franja || (cot && cot.franja);
    if (f) partes.push((momentoFranja(f) ? momentoFranja(f) + ' · ' : '') + f);
    return '<section data-chk-resumen-entrega class="flex flex-wrap items-center gap-3 rounded-card bg-marfil px-4 py-3">' + ic('local_shipping', 'text-[28px] text-primary shrink-0') +
      '<p class="flex-1 min-w-[12rem] font-body-md text-body-md text-on-surface break-words"><strong>Entrega a domicilio</strong>' +
        partes.map(function (x) { return ' · ' + esc(x); }).join('') + '</p>' +
      '<a href="#entrega" data-ir-entrega class="inline-flex items-center min-h-[44px] px-2 font-label-md text-label-md font-bold text-primary hover:underline">Editar</a></section>';
  }
  /* 08: métodos, crédito, cupón y datos de la factura. */
  function formPago(c, cot) {
    return '<section class="rounded-card border border-outline-variant bg-surface-container-lowest p-4 sm:p-5 shadow-nivel-1">' +
        '<div data-chk-metodos>' + htmlMetodos(c) + '</div><div data-chk-credito>' + htmlCredito(c, cot) + '</div></section>' +
      '<section class="rounded-card border border-outline-variant bg-surface-container-lowest p-4 sm:p-5 shadow-nivel-1">' +
        '<label class="' + ETIQUETA + '" for="chk-cupon">¿Tienes un cupón?</label>' +
        '<div class="flex flex-wrap gap-2"><input id="chk-cupon" name="cupon" value="' + esc(c.borradorCupon || c.cupon) + '" maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Ej.: BIENVENIDA" class="' + CAMPO.replace('w-full', 'flex-1 min-w-[10rem] uppercase placeholder:normal-case') + '"/>' +
          btn('Aplicar', { attr: 'data-aplicar-cupon', clase: 'min-h-[44px]' }) + (c.cupon ? btn('Quitar', { attr: 'data-quitar-cupon', clase: 'min-h-[44px]' }) : '') + '</div>' +
        (cot && cot.cupon && cot.cupon.mensaje ? '<p data-chk-cupon class="mt-1 font-body-sm text-body-sm text-error">' + esc(cot.cupon.mensaje) + '</p>'
          : cot && cot.cupon && cot.cupon.aplicado ? '<p data-chk-cupon class="mt-1 font-body-sm text-body-sm text-tertiary">Cupón ' + esc(cot.cupon.codigo) + ' aplicado.</p>' : '') +
        '<details data-chk-fiscal class="mt-3 group"' + (c.doc || c.fiscalAbierto ? ' open' : '') + '><summary class="inline-flex items-center gap-1 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden font-body-sm text-body-sm font-semibold text-primary">' +
          'Datos para la factura (opcional)' + ic('expand_more', 'text-[18px] transition group-open:rotate-180') + '</summary>' +
          '<div class="grid sm:grid-cols-2 gap-3 mt-3">' +
            campo('chk-doc', 'Documento de identidad o identificación fiscal', 'name="doc" value="' + esc(c.doc) + '" maxlength="20" autocapitalize="characters" spellcheck="false" placeholder="Ej.: 01234567890"') +
            campo('chk-razon', 'Nombre o razón social', 'name="razon" value="' + esc(c.razon) + '" maxlength="120"') +
          '</div><p class="mt-2 font-body-sm text-body-sm text-on-surface-variant">El comercio emite la factura con estos datos. Si los dejas vacíos, va a tu nombre.</p>' +
          '<p data-err-fiscal class="hidden mt-1 font-body-sm text-body-sm text-error"></p></details></section>' +
      resumenEntrega(c, cot) +
      '<p class="font-body-sm text-body-sm text-on-surface-variant">Se crea un pedido por comercio y tipo de envío, y un solo pago para todos, en dólares.</p>';
  }

  function vCheckoutRemoto(q, s) {
    var vacio = vacioCheckout();
    if (vacio) return vacio;
    var items = RYM.carrito();
    var c = estadoChk();
    var dirs = RYM.estado.direcciones[s.email] || [];
    var antes = c.dir;
    c.dir = dirElegida(dirs, c.dir, c.dirRecien);
    if (c.dirRecien != null && dirs.some(function (d) { return String(d.id) === String(c.dirRecien); })) c.dirRecien = null;
    if (c.dir !== antes) c.envios = {};
    var activos = metodosActivos();
    if (activos && activos.length && !activos.some(function (x) { return x.id === c.metodo; })) c.metodo = activos[0].id;
    var cot = cotizacionVigente();
    var franjas = franjasDe(cot);
    if (c.franja && franjas.indexOf(c.franja) < 0) c.franja = null;
    /* al pago solo se llega con a quién y el total con la entrega */
    var paso = pasoChk() === 'pago' && c.dir ? 'pago' : 'entrega';
    c.paso = paso;
    var pago = paso === 'pago';
    var rail = railCheckout(pago ? 'Resumen del pedido' : 'Tu pedido', cuentaItems(items),
      listaRail(items) + '<div data-chk-resumen>' + htmlResumen(c, cot, items) + '</div>' +
      '<div data-rail-accion class="mt-4">' + (pago ? botonConfirmar(c, cot) : botonContinuar(c, cot)) + '</div>' + lineaProtegido());

    return cabeceraCheckout(paso) +
    '<div class="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-4 lg:gap-8 items-start"><form data-checkout-v2 data-paso="' + paso + '" class="space-y-4 min-w-0" novalidate>' +
      (pago ? formPago(c, cot) : formEntrega(c, cot, dirs, franjas)) +
    '</form><div class="min-w-0">' + rail + '</div></div>' +
      /* En el teléfono el pedido queda al final de un formulario largo: una
         barra (encima de la navegación de abajo) muestra el total y lleva a
         él mientras no está a la vista (despuesCheckoutRemoto la muestra). */
      '<div data-chk-barra hidden class="lg:hidden fixed inset-x-0 z-30 border-t border-outline-variant bg-surface-container-lowest px-4 py-2 shadow-nivel-2" style="bottom: calc(3.5rem + env(safe-area-inset-bottom))">' +
        '<div class="flex items-center gap-3 max-w-screen-sm mx-auto"><div class="min-w-0 flex-1"><p class="font-body-sm text-body-sm text-on-surface-variant">Total</p>' +
        '<p class="font-body-md text-body-md font-bold text-on-surface rym-num">' + (cot ? esc(P().usd(cot.total_usd)) : 'Calculando…') + '</p></div>' +
        '<a href="#chk-resumen" data-ir-resumen class="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-btn bg-primary text-on-primary font-label-md text-label-md font-bold">' +
        (pago ? 'Revisar y pagar' : 'Ver mi pedido') + ic('expand_more', 'text-[18px]') + '</a></div></div>';
  }

  /* El paso vive en la dirección (#entrega o #pago): «atrás» del navegador
     vuelve a la entrega sin salir del checkout. */
  var escuchandoPaso = false;
  function escucharPaso() {
    if (escuchandoPaso) return;
    escuchandoPaso = true;
    window.addEventListener('hashchange', function () {
      if (document.body.getAttribute('data-vista') !== 'tienda/checkout') return;
      window.scrollTo(0, 0);
      RYM._avisar('propio');
    });
  }

  /* Lo marcado pasa a ser «lo pintado»: así un repintado (la cotización que
     llega) no queda en espera por un formulario a medio llenar; lo elegido
     ya está guardado y se vuelve a pintar igual. */
  function fijarComoPintado(form) {
    form.querySelectorAll('input').forEach(function (i) {
      if (i.type === 'radio' || i.type === 'checkbox') i.defaultChecked = i.checked;
      else i.defaultValue = i.value;
    });
  }

  /* La barra del total en el teléfono: visible mientras el resumen está más
     abajo de la pantalla; se oculta al llegar a él (o al pasarlo). */
  var observador = null;
  function barraTotal(raiz) {
    if (observador) { observador.disconnect(); observador = null; }
    var barra = raiz.querySelector('[data-chk-barra]');
    var rail = raiz.querySelector('[data-chk-rail]');
    if (!barra || !rail || !('IntersectionObserver' in window)) return;
    observador = new IntersectionObserver(function (entradas) {
      var e = entradas[0];
      barra.hidden = e.isIntersecting || e.boundingClientRect.top < 0;
    }, { rootMargin: '0px 0px -72px 0px' });
    observador.observe(rail);
    var ir = barra.querySelector('[data-ir-resumen]');
    if (ir) ir.addEventListener('click', function (ev) {
      ev.preventDefault();
      rail.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
  }

  function despuesCheckoutRemoto(raiz, q, s) {
    var form = raiz.querySelector('[data-checkout-v2]');
    if (!form) return;
    var c = estadoChk();
    escucharPaso();
    barraTotal(raiz);
    var seguir = raiz.querySelector('[data-continuar-pago]');
    if (seguir) seguir.addEventListener('click', function () {
      if (!cotizacionVigente()) { cotizar(); return; }
      location.hash = 'pago';
    });
    var terminos = raiz.querySelector('[data-acepta-terminos]');
    if (terminos) terminos.addEventListener('change', function () {
      c.acepta = terminos.checked;
      var b = raiz.querySelector('[data-confirmar]');
      if (b) b.disabled = !(b.getAttribute('data-listo') && c.acepta);
      var est = raiz.querySelector('[data-rail-accion] [data-chk-estado]');
      if (est) est.textContent = textoEstadoConfirmar(c, cotizacionVigente());
    });
    enlazarDestinatarios(raiz, RYM.estado.direcciones[s.email] || [], function (id) {
      if (id) { c.dir = id; c.dirRecien = id; c.envios = {}; }
      setTimeout(function () { seguirDireccion(RYM.estado.direcciones[s.email] || [], id); }, 800);
      c.clave = null; c.error = null;
      cotizar();
      /* ya: sin esperar la cotización, para que no quede a la vista el
         resumen de la persona anterior («Recibe: …») mientras se calcula */
      RYM._avisar('propio');
    });
    form.addEventListener('change', function (ev) {
      var el = ev.target;
      if (el.name === 'dir') { c.dir = el.value; c.envios = {}; seguirDireccion(RYM.estado.direcciones[s.email] || [], el.value); }
      else if (el.name === 'metodo') c.metodo = el.value;
      else if (el.name === 'franja') c.franja = el.value;
      else if (el.hasAttribute('data-envio-grupo')) c.envios[el.getAttribute('data-envio-grupo')] = el.value;
      else if (el.name === 'usar-credito') c.usarCredito = el.checked;
      else if (el.name === 'fecha-entrega') {
        var err = form.querySelector('[data-err-fecha]');
        if (el.value && domingo(el.value)) {
          err.textContent = 'Los domingos no entregamos: elige otro día.';
          err.classList.remove('hidden');
          return;
        }
        err.classList.add('hidden');
        c.fecha = el.value;
      }
      else return;
      fijarComoPintado(form);
      cotizar();
    });
    marcadaSigue(form, RYM.estado.direcciones[s.email] || []);
    form.addEventListener('input', function (ev) {
      var el = ev.target;
      if (el.name === 'doc') c.doc = el.value;
      else if (el.name === 'razon') c.razon = el.value;
      else if (el.name === 'cupon') c.borradorCupon = el.value;
      else return;
      el.defaultValue = el.value;
    });
    form.addEventListener('submit', function (ev) { ev.preventDefault(); });
    var det = form.querySelector('[data-chk-fiscal]');
    if (det) det.addEventListener('toggle', function () { c.fiscalAbierto = det.open; });
    var aplicar = raiz.querySelector('[data-aplicar-cupon]');
    if (aplicar) aplicar.addEventListener('click', function () {
      var v = raiz.querySelector('#chk-cupon').value.trim().toUpperCase();
      c.cupon = v; c.borradorCupon = v;
      raiz.querySelector('#chk-cupon').defaultValue = raiz.querySelector('#chk-cupon').value;
      cotizar();
    });
    var quitar = raiz.querySelector('[data-quitar-cupon]');
    if (quitar) quitar.addEventListener('click', function () {
      c.cupon = ''; c.borradorCupon = '';
      raiz.querySelector('#chk-cupon').value = '';
      raiz.querySelector('#chk-cupon').defaultValue = '';
      cotizar();
    });
    var confirmar = raiz.querySelector('[data-confirmar]');
    if (confirmar) confirmar.addEventListener('click', function () {
      var cot = cotizacionVigente();
      if (!cot) { cotizar(); return; }
      if (!c.acepta) { if (terminos) terminos.focus(); return; }
      var err = raiz.querySelector('[data-err-fiscal]');
      var fiscal = null;
      if (c.doc.trim()) {
        var doc = P().documento(c.doc);
        var mal = !doc ? 'Revisa el documento para la factura: de 5 a 20 letras o números, con al menos 4 cifras (p. ej. 01234567890).'
          : c.razon.trim() && c.razon.trim().length < 3 ? 'Escribe el nombre o la razón social completos para la factura.' : null;
        if (mal) {
          err.textContent = mal;
          err.classList.remove('hidden');
          raiz.querySelector('[data-chk-fiscal]').open = true;
          raiz.querySelector('#chk-doc').focus();
          return;
        }
        fiscal = { documento: doc, razon_social: c.razon.trim() };
      }
      if (err) err.classList.add('hidden');
      var datos = Object.assign(datosCot(), { franja: c.franja || cot.franja, fiscal: fiscal, acepta_terminos: true,
        esperado: { total_usd: cot.total_usd, total_bs: cot.total_bs } });
      UI.accion(confirmar, function () { return RYM.api('rym_checkout_crear', { p_datos: datos }); }, function (r) {
        chk = null;
        try { sessionStorage.removeItem(CUPON_GUARDADO); } catch (e) { }
        location.href = href('app/tienda/confirmacion.html?ids=' + (r.pedidos || []).join(',') + '&pago=' + encodeURIComponent(r.pago));
      }, 'No se pudo crear el pedido', function (e) {
        if (/total cambió|ya no está disponible|solo tiene/.test(UI.mensajeError(e))) {
          c.clave = null;
          RYM.refrescar().then(cotizar, cotizar);
        }
      });
    });
    var re = raiz.querySelector('[data-recotizar]');
    if (re) re.addEventListener('click', function () { c.clave = null; c.error = null; cotizar(); });
    if (c.foco) {
      var f = c.foco;
      c.foco = null;
      var el = f.id ? raiz.querySelector('#' + f.id) : Array.prototype.find.call(form.querySelectorAll('input'), function (i) {
        return i.name === f.name && i.value === f.value;
      });
      if (el) {
        el.focus();
        if (f.sel != null && el.setSelectionRange) { try { el.setSelectionRange(f.sel, f.sel); } catch (e) { } }
      }
    }
    if (!cotizacionVigente() && !c.error) cotizar();
    else if (c.error && c.clave !== claveCot()) cotizar();
    /* si el error fue por quedarse sin internet, se reintenta solo al volver */
    if (c.error && navigator.onLine === false) window.addEventListener('online', function () {
      if (document.body.contains(raiz.querySelector('[data-recotizar]'))) { c.clave = null; c.error = null; cotizar(); }
    }, { once: true });
  }

  function vCheckout(q, s) { return P().remoto() ? vCheckoutRemoto(q, s) : vCheckoutLocal(q, s); }
  function despuesCheckout(raiz, q, s) { return P().remoto() ? despuesCheckoutRemoto(raiz, q, s) : despuesCheckoutLocal(raiz, q, s); }

  /* =====================================================================
     Pago guiado (confirmación y tienda/pago)
     ===================================================================== */
  var ETIQ_BENEF = { banco: 'Banco', telefono: 'Teléfono', rif: 'Identificación fiscal', titular: 'Titular', cuenta: 'Cuenta',
    correo: 'Correo', direccion: 'Dirección', red: 'Red', binance_id: 'Binance Pay ID' };

  function claveP(id) { return 'pago:' + id; }
  function leerPago(id) { return P().datos(claveP(id), function () { return RYM.api('rym_pago_ver', { p_id: id }); }); }

  function bloqueBeneficiario(g) {
    var b = g.beneficiario || {};
    var d = b.datos;
    var claves = d && typeof d === 'object' ? Object.keys(d) : [];
    function pendiente(k) { return /PENDIENTE/i.test(String(d[k] == null ? '' : d[k])); }
    /* sin ningún dato cargado, el aviso de arriba lo dice una vez (antes,
       «PENDIENTE DE CONFIGURAR» en rojo en cada fila) */
    var todosPendientes = claves.length && claves.every(pendiente);
    var filas = !todosPendientes ? claves.map(function (k) {
      var v = String(d[k] == null ? '' : d[k]);
      var pendienteConf = pendiente(k);
      return '<div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5 border-b border-outline-variant last:border-0">' +
        '<span class="font-body-sm text-body-sm text-on-surface-variant">' + esc(ETIQ_BENEF[k] || k) + '</span>' +
        '<span class="flex items-center gap-2 min-w-0">' + (pendienteConf
          ? '<span class="font-body-sm text-body-sm text-error">Por configurar</span>'
          : '<span class="font-data-mono text-data-mono text-on-surface break-all">' + esc(v) + '</span>' + P().botonCopiar(v, ETIQ_BENEF[k] || k)) + '</span></div>';
    }).join('') : '';
    return caja('<h3 class="font-headline-sm text-headline-sm text-primary-container mb-2">A quién pagar</h3>' +
      (!b.configurado || !filas
        ? '<p data-beneficiario-pendiente class="flex items-start gap-1.5 rounded-btn bg-error-container text-on-error-container px-3 py-2 mb-3 font-body-sm text-body-sm">' +
          ic('warning', 'text-[18px] shrink-0') + '<span>' + esc(b.nota || 'Los datos de cobro de este método aún no están configurados.') +
          ' No hagas ningún pago real hasta que aparezcan aquí.</span></p>' : '') +
      filas +
      (g.metodo && g.metodo.instrucciones ? '<p class="mt-3 font-body-sm text-body-sm text-on-surface-variant">' + esc(g.metodo.instrucciones) + '</p>' : ''));
  }

  function formularioReporte(g) {
    var campos = (g.metodo && g.metodo.campos) || [];
    var tiene = function (k) { return campos.indexOf(k) >= 0; };
    var p = g.pagador || {};
    var etiquetaRef = g.metodo.id === 'zelle' ? 'Código de confirmación de Zelle' : g.metodo.id === 'usdt' ? 'ID de la orden o hash de la transacción' : 'Número de referencia';
    var html = '<div class="grid sm:grid-cols-2 gap-3">' +
      /* desde Miami o desde cualquier banco: el nombre, a mano (el servidor lo guarda como texto) */
      (tiene('banco') ? campo('pg-banco', 'Banco desde el que transferiste', 'name="banco" maxlength="60" autocomplete="off" placeholder="Ej.: Bank of America" value="' + esc(p.banco_nombre || p.banco || '') + '"') : '') +
      (tiene('telefono') ? campo('pg-telefono', 'Teléfono desde el que pagaste', 'name="telefono" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="+1 305 555 0123" value="' + esc(p.telefono || '') + '"') : '') +
      (tiene('cedula') ? campo('pg-cedula', 'Documento de identidad del titular', 'name="cedula" maxlength="20" autocapitalize="characters" spellcheck="false" placeholder="Ej.: 85010112345" value="' + esc(p.cedula || '') + '"') : '') +
      (tiene('correo') ? campo('pg-correo', 'Correo de la cuenta Zelle', 'name="correo" type="email" maxlength="120" value="' + esc(p.correo || '') + '"') : '') +
      (tiene('titular') ? campo('pg-titular', g.metodo.id === 'zelle' ? 'Titular de la cuenta Zelle' : 'Titular de la cuenta', 'name="titular" maxlength="80" value="' + esc(p.titular || '') + '"') : '') +
      '<div><label class="' + ETIQUETA + '" for="pg-ref">' + esc(etiquetaRef) + '</label>' +
        '<input id="pg-ref" name="referencia" maxlength="100" autocomplete="off" autocapitalize="characters" spellcheck="false" class="' + CAMPO + ' font-data-mono"/>' +
        '<p data-err-ref class="hidden mt-1 font-body-sm text-body-sm text-error"></p></div>' +
      '<div><label class="' + ETIQUETA + '" for="pg-fecha">Fecha del pago</label>' +
        '<input id="pg-fecha" name="fecha" type="date" value="' + P().hoy() + '" max="' + P().hoy() + '" class="' + CAMPO + '"/></div>' +
      '</div>';
    var archivo = RYM.archivos && g.pedidos && g.pedidos.length
      ? '<div class="mt-3">' + RYM.archivos.selector({ proposito: 'comprobante', entidad: g.pedidos[0].id, nombre: 'comprobante',
          texto: 'Adjuntar la captura (opcional)', ayuda: 'Ayuda a verificar más rápido. Las fotos se optimizan antes de subir.' }) + '</div>' : '';
    return caja('<h3 class="font-headline-sm text-headline-sm text-primary-container mb-1">' + (g.correcciones ? 'Corrige y reporta tu pago' : 'Ya pagué: reportar el pago') + '</h3>' +
      '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">Con estos datos Finanzas encuentra tu pago en el banco.</p>' +
      html + archivo +
      '<div class="rym-acciones mt-4">' + btn('Reportar pago', { estilo: 'primario', icono: 'send', attr: 'data-reportar' }) + '</div>', 'rym-no-imprimir');
  }

  function pagoGuiado(g) {
    var esp = g.montos || {};
    var moneda = g.moneda;
    var montoTxt = P().monto(esp.esperado_usd, moneda === 'USDT' ? 'USDT' : 'USD');
    var valorCopiar = P().n(esp.esperado_usd).toFixed(2);
    var aviso = '';
    if (g.estado === 'pendiente' && g.observacion) {
      aviso = '<p data-correccion class="flex items-start gap-1.5 rounded-btn bg-warning-container text-on-warning-container px-3 py-2 mb-3 font-body-sm text-body-sm">' +
        ic('edit_note', 'text-[18px] shrink-0') + '<span><strong>Finanzas pidió corregir el pago:</strong> ' + esc(g.observacion) +
        '. Revisa la referencia y repórtalo de nuevo (te quedan ' + g.correcciones_restantes + ' corrección' + (g.correcciones_restantes === 1 ? '' : 'es') + ').</span></p>';
    } else if (g.estado === 'reportado') {
      aviso = '<p class="flex items-start gap-1.5 rounded-btn bg-secondary-container text-on-secondary-container px-3 py-2 mb-3 font-body-sm text-body-sm">' +
        ic('fact_check', 'text-[18px] shrink-0') + '<span>Recibimos tu reporte (ref. <strong class="font-data-mono">' + esc(g.referencia || '') + '</strong>). Finanzas lo verifica con el banco y te avisamos al confirmarlo.</span></p>';
    } else if (g.estado === 'verificado') {
      aviso = '<p class="flex items-start gap-1.5 rounded-btn bg-success-container text-on-success-container px-3 py-2 mb-3 font-body-sm text-body-sm">' +
        ic('check_circle', 'text-[18px] shrink-0') + '<span>Pago verificado' + (g.verificado_el ? ' el ' + esc(P().fecha(g.verificado_el)) : '') + ': los comercios ya preparan tus pedidos.</span></p>';
    } else if (g.estado === 'rechazado') {
      aviso = '<p class="flex items-start gap-1.5 rounded-btn bg-error-container text-on-error-container px-3 py-2 mb-3 font-body-sm text-body-sm">' +
        ic('block', 'text-[18px] shrink-0') + '<span>No pudimos verificar el pago: ' + esc(g.observacion || '') + '. Los pedidos se cancelaron y su stock se liberó.</span></p>';
    } else if (g.estado === 'vencido' || (g.vencido && g.estado === 'pendiente')) {
      aviso = '<p class="flex items-start gap-1.5 rounded-btn bg-error-container text-on-error-container px-3 py-2 mb-3 font-body-sm text-body-sm">' +
        ic('timer_off', 'text-[18px] shrink-0') + '<span>El plazo para pagar venció: los pedidos se cancelaron y su stock se liberó. Si ya habías pagado, escríbenos con la referencia: Finanzas puede recibirlo tarde (hasta 7 días) y reactivar el pedido o reembolsarte.</span></p>';
    } else if (g.estado === 'cancelado') {
      aviso = '<p class="flex items-start gap-1.5 rounded-btn bg-surface-container-high text-on-surface-variant px-3 py-2 mb-3 font-body-sm text-body-sm">' +
        ic('cancel', 'text-[18px] shrink-0') + '<span>Cancelaste los pedidos de este pago: no hay nada que pagar.</span></p>';
    }
    var porPagar = g.estado === 'pendiente' && !g.vencido && !g.contra_entrega;
    var conTarjeta = !!(g.metodo && g.metodo.id === 'tarjeta');
    var plazo = porPagar && g.vence
      ? '<div><p class="font-label-caps text-label-caps uppercase text-on-surface-variant">Paga antes del</p>' +
        '<p class="font-body-md text-body-md font-bold text-on-surface">' + esc(P().fecha(g.vence)) + '</p>' +
        '<p class="font-body-sm text-body-sm text-on-surface-variant">Quedan <strong data-cuenta-regresiva data-hasta="' + esc(g.vence) + '">' +
          esc(P().restante(Date.parse(g.vence) - Date.now())) + '</strong> (hora de Cuba)</p></div>' : '';
    var desglose = '<details class="mt-3"><summary class="cursor-pointer font-label-md text-label-md text-secondary">Ver el desglose</summary>' +
      '<dl class="mt-2 space-y-1 font-body-sm text-body-sm max-w-sm">' +
        P().filaMonto('Productos', esc(P().usd(esp.subtotal_usd))) +
        (P().n(esp.descuento_usd) ? P().filaMonto('Descuentos', '−' + esc(P().usd(esp.descuento_usd))) : '') +
        P().filaMonto('Envío', esc(P().usd(esp.envio_usd))) +
        (P().n(esp.igtf_usd) ? P().filaMonto('IGTF (divisas)', esc(P().usd(esp.igtf_usd))) : '') +
        (P().n(esp.credito_usd) ? P().filaMonto('Crédito en Rico y Más', '−' + esc(P().usd(esp.credito_usd))) : '') +
        P().filaMonto('<strong class="text-on-surface">Total</strong>', '<strong>' + esc(P().usd(esp.total_usd)) + '</strong>') +
        (P().n(esp.iva_usd) > 0 ? P().filaMonto('IVA incluido', esc(P().usd(esp.iva_usd))) : '') +
      '</dl></details>';

    var tarjetaPrimero = porPagar && conTarjeta;
    return '<div data-pago="' + esc(g.id) + '" data-metodo="' + esc(g.metodo && g.metodo.id) + '" class="space-y-4">' +
      (tarjetaPrimero ? bloqueTarjeta(g) : '') +
      caja('<div class="flex flex-wrap items-center gap-x-2 gap-y-1"><h2 class="font-headline-sm text-headline-sm text-primary-container">Pago <span class="font-data-mono rym-id">' + esc(g.id) + '</span></h2>' +
          P().insignia('pago', g.estado) + '</div>' +
          (g.metodo ? '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">' + esc(g.metodo.nombre) + '</p>' : '<div class="mb-3"></div>') +
        aviso +
        '<div class="grid sm:grid-cols-2 gap-4 items-start">' +
          '<div><p class="font-label-caps text-label-caps uppercase text-on-surface-variant">' + (porPagar ? 'Monto exacto a pagar' : 'Monto del pago') + '</p>' +
            '<p class="flex flex-wrap items-center gap-2"><span data-monto-exacto class="font-headline-md text-headline-md font-bold text-on-surface rym-num">' + esc(montoTxt) + '</span>' +
            (porPagar ? P().botonCopiar(valorCopiar, 'el monto') : '') + '</p>' +
            (P().n(esp.igtf_usd) > 0 ? '<p class="font-body-sm text-body-sm text-on-surface-variant">Incluye el IGTF por pagar en divisas</p>' : '') + '</div>' +
          plazo + '</div>' + desglose) +
      (porPagar && !conTarjeta ? bloqueBeneficiario(g) : '') +
      (g.puede_reportar && !conTarjeta ? formularioReporte(g) : '') +
      caja('<h3 class="font-headline-sm text-headline-sm text-primary-container mb-2">Pedidos de este pago</h3>' +
        (g.pedidos || []).map(function (x) {
          return '<a class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 border-b border-outline-variant last:border-0 hover:bg-surface-container-low px-1 rounded" href="' +
            href('app/tienda/pedido.html?id=' + encodeURIComponent(x.id)) + '">' +
            '<span class="min-w-0"><span class="font-data-mono text-data-mono text-on-surface rym-id">' + esc(x.id) + '</span> <span class="font-body-sm text-body-sm text-on-surface-variant">· ' + esc(x.seller) +
              (x.envio_dias ? ' · llega en ' + unido(x.envio_dias) : '') + '</span></span>' +
            '<span class="flex items-center gap-2">' + UI.badge(porPagar && x.estado === 'pago_por_verificar' ? 'por_pagar' : x.estado) + '<span class="font-body-sm text-body-sm font-bold rym-num">' +
              esc(x.monto_bs != null ? P().bs(x.monto_bs) : P().usd(x.total_usd)) + '</span></span></a>';
        }).join('')) +
      ((g.eventos || []).length ? caja('<details data-historial-pago><summary class="cursor-pointer font-headline-sm text-headline-sm text-primary-container">Historial del pago</summary>' +
        '<ol class="space-y-2 mt-2">' + g.eventos.slice().reverse().map(function (e) {
          return '<li class="flex gap-2 font-body-sm text-body-sm">' + ic(e.icono || 'info', 'text-[16px] text-secondary mt-0.5 shrink-0') +
            '<span class="min-w-0"><span class="block text-on-surface break-words">' + esc(e.texto) + '</span><span class="block text-on-surface-variant">' + esc(P().fecha(e.fecha)) + ' · ' + esc(e.actor) + '</span></span></li>';
        }).join('') + '</ol></details>') : '') +
      '</div>';
  }

  /* ---------------------------------------------------------------------
     Pago con tarjeta (Square, Web Payments SDK). El formulario de la tarjeta
     es un iframe de Square: Rico y Más nunca ve el número. El navegador
     solo manda el token; el monto lo calcula el servidor (rym-square).
     ------------------------------------------------------------------- */
  var SQ_SDK = { sandbox: 'https://sandbox.web.squarecdn.com/v1/square.js', produccion: 'https://web.squarecdn.com/v1/square.js' };
  var sqSdk = null;

  function bloqueTarjeta(g) {
    var esp = g.montos || {};
    var monto = P().n(esp.esperado_usd).toFixed(2);
    return caja('<h3 class="font-headline-sm text-headline-sm text-primary-container mb-1">Paga con tarjeta</h3>' +
      '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">Visa, Mastercard, American Express o Discover. ' +
        'Rico y Más nunca ve ni guarda los datos de tu tarjeta: los procesa Square.</p>' +
      '<div data-sq-tarjeta class="min-h-[96px]"><p data-sq-cargando class="font-body-sm text-body-sm text-on-surface-variant">' +
        ic('hourglass_top', 'text-[16px] align-middle') + ' Cargando el formulario seguro…</p></div>' +
      '<div data-sq-error role="alert" class="hidden mt-3 rounded-btn border border-error bg-error-container/40 text-on-error-container px-3 py-2 font-body-sm text-body-sm"></div>' +
      '<div data-sq-aviso role="status" class="hidden mt-3 rounded-btn bg-secondary-container text-on-secondary-container px-3 py-2 font-body-sm text-body-sm"></div>' +
      '<div class="rym-acciones mt-4">' + btn('Pagar ' + P().monto(esp.esperado_usd, 'USD'),
        { estilo: 'primario', icono: 'lock', attr: 'data-sq-pagar data-monto="' + esc(monto) + '" disabled' }) + '</div>', 'rym-no-imprimir');
  }

  function sqLlamar(cuerpo) {
    var C = window.RYM_CONFIG || {};
    var base = String(C.supabaseUrl || '').replace(/\/+$/, '');
    if (!base) return Promise.reject(new Error('El pago con tarjeta necesita el servidor de Rico y Más.'));
    return fetch(base + '/functions/v1/rym-square', {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: C.supabaseKey, 'x-rym-sesion': RYM._sesionToken() || '' },
      body: JSON.stringify(cuerpo)
    }).catch(function () {
      /* sin respuesta: no se sabe si el servidor llegó a recibirlo */
      var e = new Error('No hay conexión con el servidor. Revisa tu internet.');
      e.sinRed = true;
      throw e;
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        if (r.ok && d && !d.error) return d;
        throw new Error((d && d.error) || 'No pudimos conectar con el pago con tarjeta. Inténtalo en un momento.');
      });
    });
  }

  function sqCargarSdk(entorno) {
    if (window.Square && window.Square.payments) return Promise.resolve(window.Square);
    if (sqSdk) return sqSdk;
    sqSdk = new Promise(function (ok, mal) {
      var s = document.createElement('script');
      s.src = SQ_SDK[entorno === 'produccion' ? 'produccion' : 'sandbox'];
      s.async = true;
      s.onload = function () { if (window.Square && window.Square.payments) ok(window.Square); else mal(new Error('No se pudo cargar el formulario de pago.')); };
      s.onerror = function () { sqSdk = null; mal(new Error('No se pudo cargar el formulario de pago. Revisa tu conexión.')); };
      document.head.appendChild(s);
    });
    return sqSdk;
  }

  /* Quien compra, para la verificación del banco (3-D Secure). */
  function sqContacto() {
    var s = (RYM.sesion && RYM.sesion()) || {};
    var partes = String(s.nombre || '').trim().split(/\s+/).filter(Boolean);
    var c = {};
    if (partes.length) { c.givenName = partes[0]; if (partes.length > 1) c.familyName = partes.slice(1).join(' '); }
    if (s.email) c.email = String(s.email);
    return c;
  }

  function montarTarjeta(c) {
    var zona = c.querySelector('[data-sq-tarjeta]');
    var boton = c.querySelector('[data-sq-pagar]');
    var err = c.querySelector('[data-sq-error]');
    var aviso = c.querySelector('[data-sq-aviso]');
    var id = c.getAttribute('data-pago');
    var tarjeta = null;
    /* título en negrita, la explicación y, si hace falta, un botón */
    function decir(el, t, titulo, boton) {
      el.innerHTML = t ? (titulo ? '<strong class="block">' + esc(titulo) + '</strong>' : '') + esc(t) +
        (boton ? '<span class="block mt-2">' + btn(boton.texto, { icono: 'refresh', attr: 'data-sq-accion', clase: 'min-h-[44px]' }) + '</span>' : '') : '';
      el.classList.toggle('hidden', !t);
      var b = boton && el.querySelector('[data-sq-accion]');
      if (b) b.addEventListener('click', boton.hacer);
    }
    /* Se cortó internet justo al cobrar: puede haber pasado o no. Se mira
       cómo quedó el pago antes de dejar pagar otra vez (el servidor tampoco
       cobra dos veces el mismo pago). */
    function comprobar() {
      P().invalidar('pago');
      return RYM.refrescar().catch(function () {
        UI.toast('Sigues sin conexión', 'Lo comprobamos solos en cuanto vuelva el internet.', 'cloud_off');
      });
    }
    function montar() {
    zona.innerHTML = '<p data-sq-cargando class="font-body-sm text-body-sm text-on-surface-variant">' + ic('hourglass_top', 'text-[16px] align-middle') + ' Cargando el formulario seguro…</p>';
    decir(err, '');
    sqLlamar({ accion: 'config' }).then(function (cfg) {
      if (!cfg.disponible) throw new Error('El pago con tarjeta todavía no está disponible. Escríbenos y te ayudamos a pagar por otro método.');
      return sqCargarSdk(cfg.entorno).then(function (Sq) {
        return Sq.payments(cfg.app_id, cfg.location_id).card();
      });
    }).then(function (card) {
      if (!document.body.contains(zona)) { card.destroy(); return; }
      tarjeta = card;
      zona.innerHTML = '';
      return card.attach(zona).then(function () { boton.disabled = false; });
    }).catch(function (e) {
      zona.innerHTML = '';
      var corte = (e && e.sinRed) || navigator.onLine === false;
      decir(err, corte ? 'Tu pedido está guardado. En cuanto vuelva el internet seguimos donde ibas.' : (e && e.message) || 'No se pudo cargar el formulario de pago.',
        corte ? 'Estás sin conexión' : '', { texto: 'Reintentar', hacer: montar });
      if (corte) window.addEventListener('online', function () { if (document.body.contains(zona) && !tarjeta) montar(); }, { once: true });
    });
    }
    montar();

    boton.addEventListener('click', function () {
      if (!tarjeta || boton.disabled) return;
      decir(err, '');
      decir(aviso, '');
      boton.disabled = true;
      boton.setAttribute('aria-busy', 'true');
      var detalles = { amount: boton.getAttribute('data-monto'), currencyCode: 'USD', intent: 'CHARGE',
        customerInitiated: true, sellerKeyedIn: false, billingContact: sqContacto() };
      tarjeta.tokenize(detalles).then(function (t) {
        if (!t || t.status !== 'OK' || !t.token) {
          var motivo = t && t.errors && t.errors[0] && t.errors[0].message;
          throw new Error(motivo ? 'Revisa los datos de la tarjeta: ' + motivo : 'Revisa los datos de la tarjeta.');
        }
        return sqLlamar({ accion: 'pagar', pago: id, token: t.token }).catch(function (e) { if (e.sinRed) e.alCobrar = true; throw e; });
      }).then(function (r) {
        if (r.estado === 'fallido') {
          decir(err, (r.mensaje || 'No pudimos cobrar con esta tarjeta. Prueba con otra.') + ' Tu pedido sigue guardado: puedes intentarlo otra vez aquí mismo.', 'El pago no pasó y no se te cobró');
          boton.disabled = false;
          return;
        }
        if (r.estado === 'completado') UI.toast('Pago aprobado', 'Tus pedidos pasan a los comercios.', 'check_circle');
        else decir(aviso, r.mensaje || 'Estamos confirmando el cobro con el banco. No vuelvas a pagar: te avisamos en unos minutos.');
        P().invalidar('pago');
        /* aprobado: la página pasa a «¡Gracias por tu compra!», que va arriba */
        return RYM.refrescar().then(function () { if (r.estado === 'completado') window.scrollTo(0, 0); });
      }).catch(function (e) {
        if (e && e.alCobrar) {
          /* el botón de pagar se queda apagado hasta saber qué pasó */
          decir(aviso, 'No sabemos todavía si el pago pasó. No vuelvas a pagar: comprueba primero cómo quedó.', 'Se cortó la conexión mientras cobrábamos',
            { texto: 'Comprobar el pago', hacer: comprobar });
          window.addEventListener('online', function () { if (document.body.contains(zona)) comprobar(); }, { once: true });
          return;
        }
        decir(err, (e && e.message) || 'No pudimos cobrar con esta tarjeta.');
        boton.disabled = false;
      }).then(function () { boton.removeAttribute('aria-busy'); });
    });
  }

  function enlazarPago(raiz) {
    raiz.querySelectorAll('[data-sq-tarjeta]').forEach(function (z) { montarTarjeta(z.closest('[data-pago]')); });
    raiz.querySelectorAll('[data-reportar]').forEach(function (b) {
      b.addEventListener('click', function () {
        var c = b.closest('[data-pago]');
        var id = c.getAttribute('data-pago');
        var metodo = c.getAttribute('data-metodo');
        function v(sel) { var el = c.querySelector(sel); return el ? el.value.trim() : undefined; }
        var ref = v('#pg-ref') || '';
        var err = c.querySelector('[data-err-ref]');
        var mal = P().errorReferencia(metodo, ref);
        if (mal) {
          err.textContent = mal;
          err.classList.remove('hidden');
          c.querySelector('#pg-ref').focus();
          return;
        }
        err.classList.add('hidden');
        if (c.querySelector('[data-rym-archivo][aria-busy]')) {
          UI.toast('Espera un momento', 'La captura todavía se está subiendo.', 'hourglass_top');
          return;
        }
        var datos = { referencia: ref, fecha: v('#pg-fecha'), banco: v('#pg-banco'), telefono: v('#pg-telefono'), cedula: v('#pg-cedula'),
          correo: v('#pg-correo'), titular: v('#pg-titular'), comprobante: v('[data-rym-archivo-id]') || null };
        UI.accion(b, function () { return P().accion('rym_pago_reportar', { p_id: id, p_datos: datos }, ['pago']); }, function () {
          UI.toast('Pago reportado', 'Finanzas lo verifica con el banco y te avisamos.', 'fact_check');
        }, 'No se pudo reportar el pago');
      });
    });
  }

  function idValido(id) { return /^(PAG|RYM)-\d{4}-\d{5,}$/.test(String(id || '')); }

  /* =====================================================================
     Confirmación
     ===================================================================== */
  /* La línea de cuatro estados que entiende quien compra (09 y 10):
     Recibido → En preparación → En camino → Entregado. */
  var CUATRO = [['check', 'Recibido'], ['inventory_2', 'En preparación'], ['local_shipping', 'En camino'], ['home', 'Entregado']];
  function indiceCuatro(p) {
    var e = p && p.estado;
    if (['por_aceptar', 'preparando', 'listo'].indexOf(e) >= 0) return 1;
    if (e === 'despachado') return 2;
    if (e === 'entregado' || e === 'cerrado') return 3;
    if (['cancelado', 'reembolsado', 'devolucion'].indexOf(e) >= 0) return -1;
    return 0;
  }
  function lineaCuatro(idx) {
    return '<ol data-linea-estados aria-label="Estado del pedido" class="grid grid-cols-4">' + CUATRO.map(function (x, i) {
      var aqui = i === idx, hecho = i < idx;
      return '<li class="relative flex flex-col items-center text-center gap-2"' + (aqui ? ' aria-current="step"' : '') + '>' +
        (i > 0 ? '<span aria-hidden="true" class="absolute top-6 right-1/2 w-full h-0.5 -translate-y-1/2 ' + (i <= idx ? 'bg-primary' : 'bg-outline-variant') + '"></span>' : '') +
        '<span class="relative z-10 inline-flex items-center justify-center w-12 h-12 rounded-full ' +
          (aqui || hecho ? 'bg-primary text-on-primary' : 'bg-surface-container-lowest border-2 border-outline-variant text-on-surface-variant') + '">' +
          ic(hecho ? 'check' : x[0], 'text-[24px]') + '</span>' +
        '<span class="font-label-md text-[13px] sm:text-label-md ' + (aqui ? 'px-3 py-1 rounded-full bg-primary text-on-primary font-bold' : hecho ? 'font-semibold text-on-surface' : 'text-on-surface-variant') + '">' +
          x[1] + (hecho ? '<span class="sr-only"> (hecho)</span>' : '') + '</span></li>';
    }).join('') + '</ol>';
  }
  RYM.lineaCompra = { cuatro: lineaCuatro, indice: indiceCuatro };

  /* 09: «¡Gracias por tu compra!» con lo comprado, a quién y dónde, el
     resumen, la línea de estados y los dos botones; debajo, el pago guiado
     (el pedido avanza cuando Finanzas concilia el pago reportado). */
  function heroConfirmacion(ids, pago, texto) {
    var peds = ids.map(function (id) { return RYM.pedido(id); }).filter(Boolean);
    var items = [];
    peds.forEach(function (p) { p.items.forEach(function (i) { items.push(i); }); });
    var g = leerPago(pago);
    var m = g.listo && g.dato && g.dato.montos;
    var sub = m ? P().n(m.subtotal_usd) : items.reduce(function (t, i) { return t + i.precioUsd * i.cant; }, 0);
    var envio = m ? P().n(m.envio_usd) : peds.reduce(function (t, p) { return t + (p.envio.costoUsd || 0); }, 0);
    var desc = m ? P().n(m.descuento_usd) : peds.reduce(function (t, p) { return t + (p.descuentoUsd || 0) + (p.descuentoRymUsd || 0); }, 0);
    var total = m ? P().n(m.total_usd) : sub - desc + envio;
    var d = (peds[0] && peds[0].destino) || {};
    var franja = peds[0] && peds[0].franja;
    var idx = peds.length ? Math.max(0, Math.min.apply(null, peds.map(indiceCuatro))) : 0;
    var tarjeta = 'rounded-card border border-outline-variant bg-surface-container-lowest p-4';
    var fila = function (t, v, fuerte) {
      return '<div class="flex justify-between gap-3' + (fuerte ? ' border-t border-outline-variant pt-2 mt-2 font-titular font-extrabold text-[24px] text-primary' : '') + '"><dt>' + t + '</dt><dd class="rym-num">' + v + '</dd></div>';
    };
    var muestra = items.slice(0, 4);
    return '<section data-gracias class="rounded-card border border-outline-variant bg-surface-container-lowest shadow-nivel-1 p-4 sm:p-8 mb-6">' +
      '<div class="flex flex-col sm:flex-row items-center justify-center gap-4 text-center sm:text-left">' +
        '<span class="inline-flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 rounded-full border-[6px] border-primary text-primary shrink-0">' + ic('check', 'text-[48px] sm:text-[56px]') + '</span>' +
        '<div><h1 class="font-titular font-extrabold italic text-[36px] sm:text-[56px] leading-none text-primary">¡Gracias por tu compra!</h1>' +
        '<p class="mt-2 font-body-lg text-body-lg text-on-surface">' + esc(texto || 'Ya recibimos tu pedido: te avisaremos cuando esté en camino.') + '</p></div></div>' +
      '<p class="flex flex-wrap justify-center mt-5"><span data-numero-pedido class="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-full bg-marfil px-5 py-2 font-body-lg text-body-lg">' +
        (DEMO_CHK ? '<span>Pedido de demostración</span><span class="w-px h-5 bg-primary/40" aria-hidden="true"></span>' : '') +
        ids.map(function (id) { return '<strong class="rym-id">' + esc(id) + '</strong>'; }).join(' · ') + '</span></p>' +
      (peds.length ? '<div class="grid grid-cols-1 md:grid-cols-[1.4fr_1fr_1fr] gap-4 mt-6">' +
        '<div class="' + tarjeta + '"><h2 class="font-titular font-extrabold text-[22px] text-primary mb-2">' + esc(cuentaItems(items)) + '</h2>' +
          '<ul class="grid grid-cols-4 gap-2">' + muestra.map(function (i) {
            var p = RYM.producto(i.sku) || { nombre: i.nombre, img: i.img };
            return '<li class="text-center">' + UI.imgProducto(p, 'w-full aspect-square object-contain rounded-btn bg-marfil/40') +
              '<span class="block mt-1 font-body-sm text-[12px] leading-tight text-on-surface line-clamp-2">' + esc(p.nombre || i.sku) + '</span></li>';
          }).join('') + '</ul>' +
          (items.length > 4 ? '<p class="mt-1 font-body-sm text-body-sm text-on-surface-variant">y ' + (items.length - 4) + ' más</p>' : '') + '</div>' +
        '<div class="' + tarjeta + '"><h2 class="flex items-center gap-2 font-body-lg text-body-lg font-bold text-on-surface mb-2">' + ic('local_shipping', 'text-[26px] text-primary') + 'Entrega a domicilio</h2>' +
          '<p class="flex items-start gap-2 font-body-md text-body-md text-on-surface mb-1">' + ic('person', 'text-[20px] text-primary shrink-0') + '<span>' + esc(d.destinatario || 'Quien recibe') + '</span></p>' +
          '<p class="flex items-start gap-2 font-body-md text-body-md text-on-surface mb-1">' + ic('location_on', 'text-[20px] text-primary shrink-0') +
            '<span class="break-words">' + esc([d.municipio, d.linea].filter(Boolean).join(' · ') || (peds[0].envio.dir || '')) + '</span></p>' +
          (franja ? '<p class="flex items-start gap-2 font-body-md text-body-md text-on-surface">' + ic('schedule', 'text-[20px] text-primary shrink-0') + '<span class="rym-num">' + esc((momentoFranja(franja) ? momentoFranja(franja) + ' · ' : '') + franja) + '</span></p>' : '') + '</div>' +
        '<div class="' + tarjeta + '"><h2 class="font-titular font-extrabold text-[22px] text-primary mb-2">Resumen</h2><dl class="space-y-1 font-body-md text-body-md">' +
          fila('Subtotal', esc(RYM.fmtPrecio(sub))) + (desc > 0 ? fila('Descuentos', '−' + esc(RYM.fmtPrecio(desc))) : '') + fila('Envío', esc(RYM.fmtPrecio(envio))) +
          fila('Total', esc(RYM.fmtUsd(total)), true) + '</dl></div></div>' : '') +
      '<div class="mt-8 max-w-3xl mx-auto">' + lineaCuatro(idx) + '</div>' +
      '<div class="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto">' +
        '<a data-ver-pedido class="inline-flex items-center justify-center min-h-[52px] px-6 rounded-btn bg-primary text-on-primary font-body-lg text-[20px] font-bold hover:brightness-110" href="' +
          href(ids.length === 1 ? 'app/tienda/pedido.html?id=' + encodeURIComponent(ids[0]) : 'app/tienda/pedidos.html') + '">Ver mi pedido</a>' +
        '<a class="inline-flex items-center justify-center min-h-[52px] px-6 rounded-btn border-2 border-primary text-primary font-body-lg text-[20px] font-bold hover:bg-primary/5" href="' +
          href('app/tienda/inicio.html') + '">Seguir comprando</a></div></section>';
  }
  function bandaSabor() {
    return '<section data-banda-sabor aria-label="Rico y Más" class="relative overflow-hidden rounded-card bg-marfil mt-6 min-h-[140px] flex items-center">' +
      '<p class="relative z-10 px-6 py-8 sm:px-10 font-titular font-extrabold italic text-[32px] sm:text-[52px] leading-none text-primary max-w-[70%]">Sabor que une a la familia.</p>' +
      '<span aria-hidden="true" class="absolute right-0 inset-y-0 w-[38%] bg-primary rounded-l-[120px]"></span>' +
      '<img src="' + esc(UI.srcImg('categoria-combos')) + '" alt="" width="128" height="128" class="absolute right-[7%] top-1/2 -translate-y-1/2 w-24 h-24 sm:w-32 sm:h-32 rounded-full bg-marfil object-cover shadow-nivel-2"/></section>';
  }

  function vConfirmacion(q) {
    var ids = (q.get('ids') || '').split(',').filter(function (id) { return /^RM-\d{4}-\d{5,}$/.test(id); });
    var pago = q.get('pago');
    if (P().remoto() && /^PAG-\d{4}-\d{5,}$/.test(pago || '')) {
      var lp = leerPago(pago), gp = lp.listo ? lp.dato || {} : null;
      var seccionPago = P().seccion(lp, claveP(pago), pagoGuiado, 'Cargando los datos del pago…');
      /* pagado (tarjeta aprobada o verificado) o reportado: las gracias arriba y el comprobante debajo */
      if (gp && (gp.estado === 'verificado' || gp.estado === 'reportado')) {
        return '<div class="max-w-5xl mx-auto">' + heroConfirmacion(ids, pago, gp.estado === 'verificado'
            ? 'Tu pago está confirmado y el comercio ya prepara tu pedido. Te avisamos cuando esté en camino.'
            : 'Recibimos tu reporte de pago: Finanzas lo verifica y te avisamos cuando el comercio empiece a preparar.') +
          /* «Mamá, el jueves te llega una compra» (rym-mod-tarjeta.js): solo con el pago confirmado */
          (gp.estado === 'verificado' && RYM.tarjeta ? '<div class="mb-6 empty:hidden">' + RYM.tarjeta.deCompra(ids, RYM.sesion()) + '</div>' : '') +
          '<div class="max-w-3xl mx-auto">' + seccionPago + '</div>' + bandaSabor() + '</div>';
      }
      /* por pagar (o vencido, rechazado, cancelado): el pago arriba, sin «gracias» todavía */
      var conTarjetaC = gp && gp.metodo && gp.metodo.id === 'tarjeta';
      var porPagarC = !gp || (gp.estado === 'pendiente' && !gp.vencido);
      return '<div class="max-w-3xl mx-auto">' +
        (porPagarC ? '<h1 class="font-titular font-extrabold text-[30px] sm:text-[40px] text-primary mb-1">Paga tu pedido</h1>' +
          '<p data-numero-pedido class="font-body-md text-body-md text-on-surface-variant mb-4">' +
            (conTarjetaC ? 'Paga con tu tarjeta para confirmarlo: el cobro se aprueba al momento y el comercio empieza a preparar. '
              : 'Paga el monto exacto y repórtalo aquí mismo: Finanzas lo concilia y el comercio empieza a preparar. ') +
            'Pedido ' + ids.map(function (id) { return '<strong class="rym-id">' + esc(id) + '</strong>'; }).join(' · ') + '.</p>'
          : '<h1 class="font-titular font-extrabold text-[30px] sm:text-[40px] text-primary mb-4">Tu pago</h1>') +
        seccionPago + '</div>';
    }
    /* sin una compra en la dirección (un enlace viejo o el historial): no se promete nada */
    if (!ids.length) {
      return UI.vacio('receipt_long', 'No hay una compra reciente que mostrar', 'Tus compras y su seguimiento están en «Mis pedidos».',
        '<div class="flex flex-wrap justify-center gap-x-6">' + UI.enlace('Ver mis pedidos', href('app/tienda/pedidos.html'), 'package_2') +
          UI.enlace('Explorar el catálogo', href('app/tienda/resultados.html'), 'arrow_forward') + '</div>');
    }
    return '<div class="max-w-xl mx-auto text-center py-8">' +
      '<span class="inline-flex items-center justify-center w-16 h-16 rounded-full bg-success-container text-on-success-container mb-4">' + ic('check_circle', 'text-[32px]') + '</span>' +
      '<h1 class="font-headline-md text-headline-md text-primary-container mb-2">¡Pedido registrado!</h1>' +
      '<p class="font-body-md text-body-md text-on-surface-variant mb-4">Tu pago quedó <strong>pendiente de verificación</strong>: Finanzas concilia la referencia y el comercio empieza a preparar. Te avisaremos en cada paso.</p>' +
      ids.map(function (id) {
        return '<a class="flex items-center justify-between gap-2 rounded-card border border-outline-variant bg-surface-container-lowest px-4 py-3 mb-2 hover:border-secondary" href="' +
          esc(href('app/tienda/pedido.html?id=' + encodeURIComponent(id))) + '">' +
          '<span class="font-data-mono text-data-mono text-on-surface">' + esc(id) + '</span>' +
          '<span class="inline-flex items-center gap-1 font-label-md text-label-md text-secondary">Seguir pedido' + ic('arrow_forward', 'text-[16px]') + '</span></a>';
      }).join('') +
      '<p class="mt-4 flex flex-wrap justify-center gap-x-6">' + UI.enlace('Ver mis pedidos', href('app/tienda/pedidos.html'), 'package_2') +
        UI.enlace('Seguir comprando', href('app/tienda/resultados.html'), 'arrow_forward') + '</p></div>';
  }

  /* =====================================================================
     Pago (uno, o la lista de los míos)
     ===================================================================== */
  /* Mis pagos: una lista de tarjetas en todos los anchos (la tabla de seis
     columnas pedía 820 px y se desplazaba a lo ancho hasta en la tableta):
     el pago y su estado, la fecha y el método, sus pedidos, el total grande
     y «Pagar» (o «Ver el pago»). */
  function tablaPagos(lista) {
    if (!lista.length) {
      /* con pedidos de antes de los pagos guiados: su pago está en cada pedido (no «aún no tienes pagos») */
      var s = RYM.sesion();
      var conPedidos = s && RYM.estado.pedidos.some(function (p) { return p.compradorEmail === s.email; });
      return '<div class="rounded-card border border-outline-variant bg-surface-container-lowest">' +
        (conPedidos
          ? UI.vacio('payments', 'Tus pagos anteriores están en cada pedido', 'Las compras hechas antes de este sistema de pagos muestran su referencia en el detalle del pedido.',
              UI.enlace('Ver mis pedidos', href('app/tienda/pedidos.html'), 'arrow_forward'), { compacto: true })
          : UI.vacio('payments', 'Aún no tienes pagos', 'Cuando confirmes una compra verás aquí su pago.', '', { compacto: true })) + '</div>';
    }
    return '<ul data-mis-pagos class="rounded-card border border-outline-variant bg-surface-container-lowest divide-y divide-outline-variant">' +
      lista.map(function (g) {
        var enlace = href('app/tienda/pago.html?id=' + encodeURIComponent(g.id));
        return '<li data-pago-fila="' + esc(g.id) + '" class="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">' +
          '<div class="min-w-0 flex-1 basis-[220px]">' +
            '<p class="flex flex-wrap items-center gap-x-2 gap-y-1"><span class="font-data-mono text-data-mono text-on-surface rym-id">' + esc(g.id) + '</span>' + P().insignia('pago', g.estado) + '</p>' +
            '<p class="mt-0.5 font-body-sm text-body-sm text-on-surface-variant">' + esc(P().fecha(g.creado)) + ' · ' + esc(g.metodo || '') + '</p>' +
            ((g.pedidos || []).length ? '<p class="font-body-sm text-body-sm text-on-surface-variant">' + ((g.pedidos || []).length === 1 ? 'Pedido ' : 'Pedidos ') +
              g.pedidos.map(function (id) { return '<span class="rym-id">' + esc(id) + '</span>'; }).join(', ') + '</p>' : '') +
          '</div>' +
          '<p class="font-body-md text-body-md font-bold text-on-surface rym-num">' + esc(P().monto(g.total_usd, g.moneda === 'USDT' ? 'USDT' : 'USD')) + '</p>' +
          (g.estado === 'pendiente'
            ? '<a class="ml-auto inline-flex items-center justify-center gap-1 min-h-[40px] px-4 rounded-btn bg-secondary text-on-secondary font-label-md text-label-md" href="' + enlace + '">' +
              'Pagar' + ic('arrow_forward', 'text-[16px]') + '</a>'
            : '<a class="ml-auto inline-flex items-center gap-1 min-h-[40px] px-2 font-label-md text-label-md text-secondary hover:underline" href="' + enlace + '" aria-label="Ver el pago ' + esc(g.id) + '">' +
              'Ver el pago' + ic('arrow_forward', 'text-[16px]') + '</a>') +
          '</li>';
      }).join('') + '</ul>';
  }

  function vPago(q) {
    if (!P().remoto()) return tituloSeccion('Pago') + P().avisoServidor('Los pagos guiados (monto exacto, datos del beneficiario y reporte del pago) viven en el servidor.');
    var id = q.get('id');
    if (!id) {
      return tituloSeccion('Mis pagos') +
        P().seccion(P().datos('pagos:mios', function () { return RYM.api('rym_pagos_mios'); }), 'pagos:mios', tablaPagos, 'Cargando tus pagos…');
    }
    if (!idValido(id)) {
      return UI.vacio('search_off', 'Pago no encontrado', 'El enlace no es válido.',
        '<a class="font-label-md text-label-md text-secondary hover:underline" href="' + href('app/tienda/pago.html') + '">Ver mis pagos</a>');
    }
    return '<a class="inline-flex items-center gap-1 font-label-md text-label-md text-secondary hover:underline mb-3" href="' + href('app/tienda/pago.html') + '">' +
      ic('arrow_back', 'text-[16px]') + 'Mis pagos</a>' +
      '<div class="max-w-3xl">' + P().seccion(leerPago(id), claveP(id), pagoGuiado, 'Cargando el pago…') + '</div>';
  }

  /* =====================================================================
     Pagos, reembolsos y crédito
     ===================================================================== */
  /* El reembolso vuelve por Zelle o queda como crédito para la próxima
     compra (no hay pago por teléfono: es de otro país). */
  var DESTINOS = [['zelle', 'Zelle', 'En dólares, a tu cuenta'],
    ['credito', 'Crédito en Rico y Más', 'Para tu próxima compra']];

  function formularioDestino(r) {
    var d = r.destino || {};
    var tipo = d.tipo === 'credito' ? 'credito' : 'zelle';
    /* lo guardado llega enmascarado (••••0101): solo se precarga el banco */
    var claro = !d.resumen;
    var val = function (k) { return claro ? (d[k] || '') : ''; };
    return '<div data-destino-form="' + r.id + '" class="mt-3 rounded-btn border border-outline-variant p-3">' +
      '<p class="font-label-md text-label-md text-on-surface mb-2">¿Dónde quieres recibirlo?</p>' +
      '<div class="grid sm:grid-cols-2 gap-2 mb-3">' + DESTINOS.map(function (o) {
        return '<label class="flex items-start gap-2 px-3 py-2 rounded-btn border border-outline-variant cursor-pointer has-[:checked]:border-secondary has-[:checked]:bg-secondary-container/30">' +
          '<input type="radio" name="dest-' + r.id + '" value="' + o[0] + '"' + (tipo === o[0] ? ' checked' : '') + ' class="mt-1 text-primary focus:ring-primary/40"/>' +
          '<span><span class="block font-body-sm text-body-sm font-bold">' + o[1] + '</span><span class="font-body-sm text-body-sm text-on-surface-variant">' + o[2] + '</span></span></label>';
      }).join('') + '</div>' +
      '<div data-campos="zelle" class="grid sm:grid-cols-2 gap-3"' + (tipo === 'zelle' ? '' : ' hidden') + '>' +
        campo('rd-correo-' + r.id, 'Correo de Zelle', 'data-c="correo" type="email" maxlength="120" value="' + esc(val('correo')) + '"') +
        campo('rd-tit-' + r.id, 'Titular', 'data-c="titular" maxlength="80" value="' + esc(val('titular')) + '"') + '</div>' +
      '<p data-campos="credito" class="font-body-sm text-body-sm text-on-surface-variant"' + (tipo === 'credito' ? '' : ' hidden') + '>' +
        (r.requiere_doble ? 'Por su monto, lo aprueba otra persona de Finanzas y después se acredita en tu cuenta para tu próxima compra.'
          : 'Se acredita al momento en tu cuenta y lo usas al pagar tu próxima compra.') + '</p>' +
      '<div class="mt-3">' + btn('Guardar destino', { estilo: 'primario', icono: 'check', attr: 'data-guardar-destino="' + r.id + '"' }) + '</div></div>';
  }

  function tarjetaReembolso(r) {
    var dest = r.destino ? (r.destino.tipo === 'pago_movil' ? 'Pago por teléfono ' + (r.destino.banco_nombre || '') + ' · ' + (r.destino.telefono || '')
      : r.destino.tipo === 'zelle' ? 'Zelle · ' + (r.destino.correo || '') : 'Crédito en Rico y Más') : null;
    return '<article data-reembolso="' + r.id + '" class="rounded-card border border-outline-variant bg-surface-container-lowest p-4 min-w-0">' +
      '<div class="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1"><span class="font-data-mono text-data-mono rym-id">R-' + r.id + '</span>' +
        P().insignia('reembolso', r.estado) +
        '<span class="font-body-sm text-body-sm text-on-surface-variant">pedido <span class="rym-id">' + esc(r.pedido_id) + '</span></span>' +
        '<span class="ml-auto font-body-md text-body-md font-bold rym-num">' + esc(P().usd(r.monto_usd)) + '</span></div>' +
      '<p class="font-body-sm text-body-sm text-on-surface break-words">' + esc(r.motivo || '') + '</p>' +
      (dest ? '<p class="font-body-sm text-body-sm text-on-surface-variant">Destino: ' + esc(dest) + '</p>' : '') +
      (r.estado === 'enviado' ? '<p class="font-body-sm text-body-sm text-tertiary">Enviado' + (r.enviado_el ? ' el ' + esc(P().fecha(r.enviado_el)) : '') +
        (r.monto_enviado != null ? ' · ' + esc(P().usd(r.monto_enviado)) : '') +
        (r.referencia ? ' · ref. ' + esc(r.referencia) : '') + '</p>' : '') +
      (r.estado === 'fallido' && r.error ? '<p class="font-body-sm text-body-sm text-error">No se pudo enviar: ' + esc(r.error) + '. Revisa el destino.</p>' : '') +
      (r.estado === 'pendiente' && !r.destino ? '<p class="font-body-sm text-body-sm text-warning font-bold">Indica dónde recibirlo para que Finanzas lo envíe.</p>' : '') +
      (r.estado === 'pendiente' || r.estado === 'fallido' ? formularioDestino(r) : '') + '</article>';
  }

  function vReembolsos() {
    if (!P().remoto()) return tituloSeccion('Pagos y reembolsos') + P().avisoServidor('Tus pagos, reembolsos y crédito en Rico y Más se consultan en el servidor.');
    var cred = P().datos('credito', function () { return RYM.api('rym_credito'); });
    var reem = P().datos('reemb:mios', function () { return RYM.api('rym_reembolsos'); });
    var pagos = P().datos('pagos:mios', function () { return RYM.api('rym_pagos_mios'); });
    /* (min-w-0 y una columna explícita: la tabla de pagos ya no ensancha la
       página; en el teléfono el crédito va primero, es el resumen) */
    return tituloSeccion('Pagos y reembolsos') +
      '<div class="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 lg:gap-6 items-start"><div class="space-y-4 min-w-0">' +
        '<h2 class="font-headline-sm text-headline-sm text-primary-container">Reembolsos</h2>' +
        P().seccion(reem, 'reemb:mios', function (lista) {
          return lista.length ? '<div class="space-y-3">' + lista.map(tarjetaReembolso).join('') + '</div>'
            : '<div class="rounded-card border border-outline-variant bg-surface-container-lowest">' +
              UI.vacio('undo', 'Sin reembolsos', 'Si cancelas un pedido ya pagado o un reclamo sale a tu favor, el reembolso aparece aquí.', '', { compacto: true }) + '</div>';
        }, 'Cargando tus reembolsos…') +
        '<h2 class="font-headline-sm text-headline-sm text-primary-container pt-2">Mis pagos</h2>' +
        P().seccion(pagos, 'pagos:mios', tablaPagos, 'Cargando tus pagos…') +
      '</div><aside class="min-w-0 order-first lg:order-none">' +
        P().seccion(cred, 'credito', function (c) {
          return caja('<p class="font-label-caps text-label-caps uppercase text-on-surface-variant">Crédito en Rico y Más</p>' +
            '<p data-saldo-credito class="font-headline-md text-headline-md font-bold text-primary-container rym-num">' + esc(P().usd(c.saldo)) + '</p>' +
            '<p class="font-body-sm text-body-sm text-on-surface-variant mb-2">Lo usas en el checkout marcando «Usar mi crédito».</p>' +
            (c.movimientos.length ? '<ul class="divide-y divide-outline-variant">' + c.movimientos.slice(0, 10).map(function (m) {
              return '<li class="py-1.5 flex justify-between gap-2 font-body-sm text-body-sm"><span class="min-w-0"><span class="block text-on-surface break-words">' + esc(m.motivo) + '</span>' +
                '<span class="text-on-surface-variant">' + esc(P().fecha(m.fecha)) + '</span></span>' +
                '<span class="font-bold rym-num ' + (m.monto_usd < 0 ? 'text-error' : 'text-tertiary') + '">' + (m.monto_usd > 0 ? '+' : '') + esc(P().usd(m.monto_usd)) + '</span></li>';
            }).join('') + '</ul>' : ''));
        }, 'Cargando tu crédito…') +
      '</aside></div>';
  }

  function despuesReembolsos(raiz) {
    raiz.querySelectorAll('[data-destino-form]').forEach(function (f) {
      f.querySelectorAll('input[type=radio]').forEach(function (r) {
        r.addEventListener('change', function () {
          f.querySelectorAll('[data-campos]').forEach(function (g) { g.hidden = g.getAttribute('data-campos') !== r.value; });
        });
      });
    });
    raiz.querySelectorAll('[data-guardar-destino]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-guardar-destino');
        var f = raiz.querySelector('[data-destino-form="' + id + '"]');
        var tipo = (f.querySelector('input[type=radio]:checked') || {}).value;
        var destino = { tipo: tipo };
        var grupo = f.querySelector('[data-campos="' + tipo + '"]');
        if (grupo) grupo.querySelectorAll('[data-c]').forEach(function (c) { destino[c.getAttribute('data-c')] = c.value.trim(); });
        UI.accion(b, function () {
          return P().accion('rym_reembolso_destino', { p_id: Number(id), p_destino: destino }, ['reemb', 'credito']);
        }, function (res) {
          var acreditado = tipo === 'credito' && res && res.estado === 'enviado';
          UI.toast(acreditado ? 'Crédito acreditado' : 'Destino guardado',
            acreditado ? 'Ya puedes usarlo en tu próxima compra.'
              : tipo === 'credito' ? 'Por su monto, lo aprueba otra persona de Finanzas antes de acreditarse.' : 'Finanzas enviará el reembolso a ese destino.', 'undo');
        }, 'No se guardó el destino');
      });
    });
  }

  /* =====================================================================
     Recibo y nota de entrega (no fiscal)
     ===================================================================== */
  function documentoRecibo(r) {
    var m = r.montos || {};
    var pe = r.pedido || {};
    var f = P().filaMonto;
    var base = P().n(m.productos) - P().n(m.descuento) - P().n(m.descuento_rym);
    return '<article data-imprimible class="max-w-3xl rounded-card border border-outline-variant bg-surface-container-lowest p-4 sm:p-6">' +
      '<div class="flex flex-wrap items-start justify-between gap-3 mb-4">' +
        '<div><p class="font-label-caps text-label-caps uppercase text-on-surface-variant">Recibo y nota de entrega</p>' +
        '<h1 class="font-headline-md text-headline-md text-primary-container">Pedido <span class="font-data-mono rym-id">' + esc(pe.id) + '</span></h1>' +
        '<p class="font-body-sm text-body-sm text-on-surface-variant">' + esc(P().fecha(pe.creado)) + ' · ' + esc(UI.nombreEstado(pe.estado)) + '</p></div>' +
        '<div class="sm:text-right"><p class="font-bold text-on-surface">Rico y Más</p><p class="font-body-sm text-body-sm text-on-surface-variant">Tu mercado, más cerca</p></div></div>' +
      '<p data-aviso-no-fiscal class="rounded-btn bg-warning-container text-on-warning-container px-3 py-2 mb-4 font-body-sm text-body-sm">' + esc(r.aviso) + '</p>' +
      '<div class="grid sm:grid-cols-2 gap-4 mb-4 font-body-sm text-body-sm">' +
        '<div><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Vende</p>' +
          '<p class="font-bold text-on-surface">' + esc((r.comercio || {}).nombre || '') + '</p>' +
          '<p>Identificación fiscal ' + esc((r.comercio || {}).rif || '—') + ' · ' + esc((r.comercio || {}).ciudad || '') + '</p></div>' +
        '<div><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Compra</p>' +
          '<p class="font-bold text-on-surface">' + esc((r.comprador || {}).nombre || '') + '</p>' +
          '<p>' + ((r.comprador || {}).documento ? 'Documento ' + esc(r.comprador.documento) : 'Sin datos fiscales') + '</p></div>' +
        '<div><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Entrega</p>' +
          '<p>' + esc(pe.envio_tipo === 'agencia' ? 'Retiro en agencia' : 'A domicilio') + ': ' + esc(pe.envio_dir || '') + '</p>' +
          '<p>' + esc(pe.courier || '') + (pe.guia ? (/^RM-GUIA-/.test(pe.guia) ? ' · etiqueta Rico y Más ' : ' · guía ') + '<span class="rym-id">' + esc(pe.guia) + '</span>' : '') + (pe.destino && pe.destino.destinatario ? ' · recibe ' + esc(pe.destino.destinatario) : '') + '</p></div>' +
        '<div><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Pago</p>' +
          '<p>' + esc((r.pago || {}).metodo || '') + ((r.pago || {}).referencia ? ' · ref. ' + esc(r.pago.referencia) : '') + '</p>' +
          '<p>' + ((r.pago || {}).id ? esc(r.pago.id) + ' · ' + esc(P().nombreInsignia('pago', r.pago.estado)) + (r.pago.verificado_el ? ' el ' + esc(P().fecha(r.pago.verificado_el)) : '') : '') + '</p></div>' +
      '</div>' +
      '<div class="overflow-x-auto"><table class="w-full font-body-sm text-body-sm mb-4"><thead><tr class="border-b border-outline-variant text-left">' +
        '<th class="py-2 pr-2">Cant.</th><th class="py-2 pr-2">Descripción</th><th class="py-2 pr-2 text-right">Precio USD</th><th class="py-2 text-right">Total USD</th></tr></thead><tbody>' +
        (r.items || []).map(function (i) {
          return '<tr class="border-b border-outline-variant"><td class="py-1.5 pr-2">' + i.cant + '</td><td class="py-1.5 pr-2">' + esc(i.nombre) +
            ' <span class="font-data-mono text-data-mono text-on-surface-variant rym-id">' + esc(i.sku) + '</span>' + (i.exento ? ' <strong>(E)</strong>' : '') + '</td>' +
            '<td class="py-1.5 pr-2 text-right rym-num">' + esc(P().usd(i.precio_usd)) + '</td><td class="py-1.5 text-right rym-num">' + esc(P().usd(i.total_usd)) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
      '<dl class="ml-auto max-w-sm space-y-1 font-body-sm text-body-sm">' +
        f('Productos', esc(P().usd(m.productos))) +
        (P().n(m.descuento) + P().n(m.descuento_rym) ? f('Descuentos', '−' + esc(P().usd(P().n(m.descuento) + P().n(m.descuento_rym)))) : '') +
        (P().n(m.exento) ? f('Exento de IVA (E)', esc(P().usd(m.exento))) : '') +
        /* el IVA, solo si hay uno vigente (hoy es 0 %) */
        ((r.pago || {}).id && P().n(m.iva) > 0
          ? f('Base imponible', esc(P().usd(base - P().n(m.exento) - P().n(m.iva)))) + f('IVA ' + esc(P().pct(m.iva_pct)) + ' (incluido)', esc(P().usd(m.iva))) : '') +
        f('Envío', esc(P().usd(m.envio))) +
        (P().n(m.igtf) ? f('IGTF (pago en divisas)', esc(P().usd(m.igtf))) : '') +
        f('<strong class="text-on-surface">Total USD</strong>', '<strong>' + esc(P().usd(m.pagado)) + '</strong>', 'border-t border-outline-variant pt-1 mt-1') +
        (P().n(m.credito) ? f('Pagado con crédito en Rico y Más', esc(P().usd(m.credito))) : '') +
      '</dl></article>';
  }

  function vRecibo(q, s) {
    var id = q.get('id');
    /* (Finanzas no abre los pedidos del Backoffice: vuelve a la conciliación) */
    var fin = s && s.rol === 'finanzas';
    var volver = s && s.rol === 'comprador' ? 'app/tienda/pedido.html?id=' : s && s.rol === 'seller' ? 'app/seller/pedido.html?id=' : 'app/admin/pedidos.html?q=';
    var atras = '<a class="rym-no-imprimir inline-flex items-center gap-1 font-label-md text-label-md text-secondary hover:underline mb-3" href="' +
      href(fin ? 'app/admin/conciliacion.html' : volver + encodeURIComponent(id || '')) + '">' + ic('arrow_back', 'text-[16px]') +
      (fin ? 'Volver a la conciliación' : 'Volver al pedido') + '</a>';
    if (!P().remoto()) return atras + tituloSeccion('Recibo') + P().avisoServidor('El recibo con su desglose se genera en el servidor.');
    if (!/^RM-\d{4}-\d{5,}$/.test(id || '')) return UI.vacio('search_off', 'Pedido no encontrado', 'El enlace no es válido.');
    var r = P().datos('recibo:' + id, function () { return RYM.api('rym_pedido_recibo', { p_id: id }); });
    return atras +
      '<div class="rym-no-imprimir flex flex-wrap items-center justify-between gap-2 mb-3"><h1 class="font-headline-md text-headline-md text-primary-container">Recibo</h1>' +
        btn('Imprimir o guardar en PDF', { icono: 'print', attr: 'data-imprimir' }) + '</div>' +
      P().seccion(r, 'recibo:' + id, documentoRecibo, 'Preparando el recibo…');
  }

  /* =====================================================================
     Registro
     ===================================================================== */
  APP.registrar({
    'tienda/carrito':      { armazon: 'tienda', publico: true, titulo: 'Carrito', render: vCarrito, despues: despuesCarrito },
    'tienda/checkout':     { armazon: 'tienda', roles: ['comprador'], titulo: 'Finalizar compra', render: vCheckout, despues: despuesCheckout },
    'tienda/confirmacion': { armazon: 'tienda', roles: ['comprador'], titulo: 'Pedido registrado', render: vConfirmacion, despues: enlazarPago },
    'tienda/pago':         { armazon: 'tienda', roles: ['comprador'], titulo: 'Pago', render: vPago, despues: enlazarPago },
    'tienda/reembolsos':   { armazon: 'tienda', roles: ['comprador'], titulo: 'Pagos y reembolsos', render: vReembolsos, despues: despuesReembolsos },
    'tienda/recibo':       { armazon: 'tienda', roles: ['comprador', 'seller', 'finanzas', 'superadmin'], titulo: 'Recibo', render: vRecibo }
  });
})();
