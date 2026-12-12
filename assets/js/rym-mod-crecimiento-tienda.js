/* =========================================================================
   Rico y Más — Backoffice y crecimiento (ola 2): tienda
   -------------------------------------------------------------------------
   · Portada (ganchos inicio.colecciones e inicio.publicidad): colecciones
     destacadas y banners programados del equipo de marketing.
   · tienda/coleccion?id=<slug>: la página de una colección.
   · Ficha (gancho producto.compra): las ofertas vigentes (precio anterior
     tachado, relámpago con cuenta regresiva y unidades, descuento por
     cantidad), la categoría en pausa y el nivel del comercio.
   · Carrito y checkout (tras pintar): el descuento de cada línea, el ahorro
     y, en el checkout, las promociones aplicadas y por qué no aplica un
     cupón. El servidor (aplicar_promociones) las vuelve a calcular al
     confirmar: lo que se ve aquí es informativo.
   En modo local no hay promociones: la tienda de siempre.
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, href = UI.href;
  function C() { return RYM.crec; }

  /* Precio con la oferta, en dólares: «$20,00 antes $25,00» (el de antes, tachado). */
  function precioOferta(base, oferta, grande) {
    return '<span class="block">' +
      '<span class="' + (grande ? 'font-headline-md text-headline-md' : 'font-body-md text-body-md font-bold') + ' text-on-surface">' + esc(RYM.fmtUsd(oferta)) + '</span>' +
      ' <span class="font-body-sm text-body-sm text-on-surface-variant">antes <span class="rym-crec-tachado">' + esc(RYM.fmtUsd(base)) + '</span></span></span>';
  }
  /* La misma tarjeta del catálogo (imagen, colores y corazón de favoritos),
     con la oferta y el origen de la visita. */
  function tarjeta(p, oferta, origen) {
    /* sin oferta programada: la tarjeta del catálogo (con el botón «+») */
    if (!oferta && RYM.cat && RYM.cat.tarjeta) return RYM.cat.tarjeta(p, { origen: origen || 'coleccion' });
    var disp = p.stockFis - p.stockRes;
    return '<div class="relative min-w-0">' +
      '<a data-crec-tarjeta="' + esc(p.sku) + '" class="group flex flex-col gap-2 h-full rounded-card border border-outline-variant bg-surface-container-lowest p-3 hover:border-secondary hover:shadow-nivel-2 transition min-w-0" href="' +
      href('app/tienda/producto.html?sku=' + encodeURIComponent(p.sku) + '&origen=' + encodeURIComponent(origen || 'coleccion')) + '">' +
      UI.imgProducto(p) +
      '<span class="font-body-sm text-body-sm text-on-surface leading-snug line-clamp-2 group-hover:text-secondary">' + esc(p.nombre) + '</span>' +
      (oferta ? '<span>' + C().chip(oferta.tipo === 'relampago' ? 'Relámpago' : 'Oferta', 'rojo', 'local_offer') + '</span>' + precioOferta(oferta.precio_usd, oferta.precio_oferta_usd)
              : UI.precio(p.precioUsd)) +
      '<span class="font-body-sm text-body-sm ' + (disp > 3 ? 'text-tertiary' : 'text-error') + '">' +
        (disp > 3 ? 'Envía desde ' + esc((RYM.seller(p.sellerId) || {}).ciudad || '') : disp > 0 ? 'Solo quedan ' + disp : 'Agotado') + '</span></a>' +
      (RYM.cat && RYM.cat.corazon ? RYM.cat.corazon(p.sku, 'absolute top-3 right-3') : '') + '</div>';
  }
  function ofertasDe(skus) {
    var lista = (skus || []).slice().sort();
    if (!lista.length) return {};
    var r = C().datos('promos:' + lista.join(','), function () { return RYM.apiPublica('rym_promos_skus', { p_skus: lista }); }, 60000);
    return (r.listo && r.dato) || {};
  }
  function conOrigen(enlace, origen) {
    if (!enlace) return null;
    return enlace + (enlace.indexOf('?') >= 0 ? '&' : '?') + 'origen=' + origen;
  }

  /* =====================================================================
     Portada: banners y colecciones
     ===================================================================== */
  var TONOS = {
    marca: 'bg-primary-container text-on-primary', calido: 'bg-warning-container text-on-warning-container',
    fresco: 'bg-secondary-container text-on-secondary-container', oscuro: 'bg-carbon text-white'
  };
  /* Ilustración de un banner sin imagen subida: la del producto al que lleva
     o, si lleva a los combos, la foto de la categoría Combos. */
  function ilustracionBanner(b) {
    var m = /tienda\/producto\.html\?(?:.*&)?sku=([A-Za-z0-9_-]+)/.exec(b.enlace || '');
    var p = m ? RYM.producto(decodeURIComponent(m[1])) : null;
    var cls = 'w-28 h-28 sm:w-40 sm:h-40 object-contain rounded-2xl bg-white/95 p-2 shadow-nivel-2';
    if (p) return UI.imgProducto(p, cls);
    if (/tienda\/combos\.html/.test(b.enlace || '')) return '<img src="' + esc(UI.srcImg('categoria-combos')) + '" alt="" loading="lazy" width="160" height="160" class="w-28 h-28 sm:w-40 sm:h-40 object-cover rounded-full bg-marfil shadow-nivel-2"/>';
    return '';
  }
  function banner(b) {
    var enlace = conOrigen(b.enlace, 'banner');
    var oscuro = !b.tono || b.tono === 'marca' || b.tono === 'oscuro';
    var dibujo = b.imagen ? '' : ilustracionBanner(b);
    return '<article data-banner="' + b.id + '" class="relative overflow-hidden rounded-card ' + (TONOS[b.tono] || TONOS.marca) + ' p-5 sm:p-6 min-w-0 flex items-center gap-4">' +
      (b.imagen ? '<img src="' + esc(C().urlPublica(b.imagen)) + '" alt="" ' +
        'class="absolute inset-0 w-full h-full object-cover opacity-30" loading="lazy"/>' : '') +
      '<div class="relative z-10 flex-1 min-w-0">' +
        /* lo que lleva a la vitrina de un comercio es publicidad; lo de la casa, no */
        '<p class="inline-flex items-center px-2.5 h-6 mb-2 rounded-full bg-white text-carbon font-label-sm text-[12px] font-bold">' +
          (/tienda\/(producto|seller)\.html/.test(b.enlace || '') ? 'Patrocinado' : 'Rico y Más') + '</p>' +
        '<p class="font-titular italic font-extrabold text-[26px] sm:text-[32px] leading-[1.05] mb-1.5">' + esc(b.titulo) + '</p>' +
        (b.texto ? '<p class="font-body-sm text-body-sm opacity-90 mb-3">' + esc(b.texto) + '</p>' : '') +
        (enlace ? '<a class="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-full font-label-md text-label-md font-bold ' +
          (oscuro ? 'bg-white text-primary' : 'bg-primary text-on-primary') + '" href="' +
          href(enlace) + '">' + esc(b.boton || 'Ver más') + ic('arrow_forward', 'text-[18px]') + '</a>' : '') +
      '</div>' + (dibujo ? '<div class="relative z-10 shrink-0" aria-hidden="true">' + dibujo + '</div>' : '') + '</article>';
  }
  function seccionColeccion(k, max) {
    var prods = (k.skus || []).map(function (sku) { return RYM.producto(sku); })
      .filter(function (p) { return p && p.estado === 'publicado'; }).slice(0, max || 4);
    if (!prods.length) return '';
    var of = ofertasDe(prods.map(function (p) { return p.sku; }));
    return '<section class="mb-8" data-coleccion="' + esc(k.slug) + '">' +
      '<div class="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 mb-3"><h2 class="min-w-0 font-headline-md text-headline-md text-primary-container">' + esc(k.titulo) + '</h2>' +
      UI.enlace('Ver la colección', href('app/tienda/coleccion.html?id=' + encodeURIComponent(k.slug))) + '</div>' +
      (k.descripcion ? '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">' + esc(k.descripcion) + '</p>' : '') +
      '<div class="grid grid-cols-2 sm:grid-cols-3 ' + (prods.length > 4 ? 'lg:grid-cols-6' : 'lg:grid-cols-4') + ' gap-3">' + prods.map(function (p) { return tarjeta(p, of[p.sku], 'coleccion'); }).join('') + '</div></section>';
  }
  /* El inicio pinta las colecciones después de las categorías («Los
     favoritos de la familia» es la primera) y la publicidad más abajo,
     bajo «Descubre algo rico» (pantalla 12 del concepto). */
  function portada() {
    if (!C().remoto()) return null;
    var r = C().datos('portada', function () { return RYM.apiPublica('rym_marketing_portada', {}); }, 60000);
    return r.listo && r.dato ? r.dato : null;
  }
  APP.gancho('inicio.colecciones', function () {
    var d = portada();
    if (!d) return '';
    return (d.colecciones || []).slice(0, 2).map(function (k, i) { return seccionColeccion(k, i === 0 ? 6 : 4); }).join('');
  });
  APP.gancho('inicio.publicidad', function () {
    var d = portada();
    if (!d || !(d.banners || []).length) return '';
    return '<section data-portada-banners class="mb-8"><h2 class="font-headline-md text-headline-md text-primary-container mb-3">Descubre algo rico</h2>' +
      '<div class="grid gap-3 ' + (d.banners.length > 1 ? 'md:grid-cols-2' : '') + '">' + d.banners.slice(0, 4).map(banner).join('') + '</div></section>';
  });

  /* =====================================================================
     tienda/coleccion
     ===================================================================== */
  function vColeccion(q) {
    var slug = (q.get('id') || '').toLowerCase();
    if (!C().remoto()) return C().titulo('Colección') + C().avisoServidor('Las colecciones las publica el equipo de marketing en el servidor.');
    var r = C().datos('coleccion:' + slug, function () { return RYM.apiPublica('rym_coleccion', { p_slug: slug }); }, 60000);
    return C().seccion(r, 'coleccion:' + slug, function (k) {
      if (!k) {
        return UI.vacio('collections', 'Colección no disponible', 'Esta colección ya terminó o no existe. Debajo tienes otros productos del catálogo.',
          UI.enlace('Explorar el catálogo', href('app/tienda/resultados.html'), 'arrow_forward')) + (RYM.cat ? RYM.cat.alternativas(4) : '');
      }
      var prods = (k.skus || []).map(function (sku) { return RYM.producto(sku); }).filter(function (p) { return p && p.estado === 'publicado'; });
      var of = ofertasDe(prods.map(function (p) { return p.sku; }));
      return '<p class="-mt-1 mb-1">' + UI.enlace('Inicio', href('app/tienda/inicio.html'), 'arrow_back') + '</p>' +
        C().titulo(k.titulo, k.hasta ? '<span class="font-body-sm text-body-sm text-on-surface-variant">Hasta el ' + esc(C().dia(k.hasta)) + '</span>' : '') +
        (k.descripcion ? '<p class="font-body-md text-body-md text-on-surface-variant -mt-3 mb-4">' + esc(k.descripcion) + '</p>' : '') +
        (prods.length ? '<div data-coleccion-productos class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">' +
          prods.map(function (p) { return tarjeta(p, of[p.sku], 'coleccion'); }).join('') + '</div>'
          : UI.vacio('inventory_2', 'Sin productos disponibles', 'Los productos de esta colección no están a la venta en este momento. Debajo tienes otros del catálogo.', '', { compacto: true }) +
            (RYM.cat ? RYM.cat.alternativas(4) : ''));
    }, 'Cargando la colección…');
  }

  /* =====================================================================
     Ficha: ofertas, categoría en pausa y nivel del comercio
     ===================================================================== */
  function bloqueOferta(o) {
    if (o.tipo === 'cantidad') {
      return '<div data-oferta="cantidad" class="flex items-start gap-2 rounded-btn bg-secondary-container text-on-secondary-container px-3 py-2 mt-2">' +
        ic('stacks', 'text-[18px] mt-0.5') + '<span class="font-body-sm text-body-sm">Lleva <strong>' + o.cantidad_min + ' o más</strong> y ahorra <strong>' +
        esc(C().pct(o.descuento_pct)) + '</strong> en este producto. Termina en ' + C().regresiva(o.hasta) + '.</span></div>';
    }
    var relampago = o.tipo === 'relampago';
    var vendidas = relampago ? Math.max(C().n(o.stock_oferta) - C().n(o.quedan), 0) : 0;
    return '<div data-oferta="' + esc(o.tipo) + '" class="rounded-card border border-error/40 bg-error-container/30 p-3 mt-2">' +
      '<div class="flex flex-wrap items-center gap-2 mb-1">' + C().chip(relampago ? 'Oferta relámpago' : 'Oferta', 'rojo', relampago ? 'bolt' : 'local_offer') +
        (o.ahorro_pct ? '<span class="font-label-md text-label-md text-error">−' + esc(String(o.ahorro_pct)) + ' %</span>' : '') + '</div>' +
      precioOferta(o.precio_usd, o.precio_oferta_usd, true) +
      '<p class="font-body-sm text-body-sm text-on-surface-variant mt-1">' + ic('schedule', 'text-[16px] align-middle') + ' Termina en ' + C().regresiva(o.hasta) +
        ' · el precio tachado es el de lista del comercio.</p>' +
      (relampago ? '<p data-quedan class="font-body-sm text-body-sm text-on-surface mt-1">Quedan <strong>' + esc(String(o.quedan)) + '</strong> de ' +
        esc(String(o.stock_oferta)) + ' unidades en oferta</p>' +
        '<span class="block h-1.5 mt-1 rounded-full bg-surface-container-high overflow-hidden"><span class="block h-full bg-error" style="width:' +
        Math.min(100, Math.round(100 * vendidas / Math.max(C().n(o.stock_oferta), 1))) + '%"></span></span>' : '') +
      '</div>';
  }
  APP.gancho('producto.compra', function (ctx) {
    var p = ctx.producto;
    if (!C().remoto() || !p) return '';
    var html = '';
    var pub = C().ajustesPublicos() || {};
    var cats = pub.categorias_apagadas || [];
    var cat = (RYM.estado.categoriasTodas || []).find(function (k) { return k.id === p.categoria; });
    if (cats.indexOf(p.categoria) >= 0 || (cat && cat.padre && cats.indexOf(cat.padre) >= 0)) {
      html += '<p data-categoria-pausa class="flex items-start gap-1.5 rounded-btn bg-warning-container text-on-warning-container px-3 py-2 mt-2 font-body-sm text-body-sm">' +
        ic('pause_circle', 'text-[18px] mt-0.5') + 'Las compras de esta categoría están en pausa por ahora: puedes guardarlo y comprarlo más tarde.</p>';
    }
    var r = C().datos('promo:' + p.sku, function () { return RYM.apiPublica('rym_promos_producto', { p_sku: p.sku }); }, 30000);
    if (!r.listo || !r.dato) return html;
    (r.dato.ofertas || []).forEach(function (o) { html += bloqueOferta(o); });
    if (r.dato.nivel && r.dato.nivel.nombre) {
      html += '<p class="mt-2 font-body-sm text-body-sm text-on-surface-variant">Vendedor ' + C().insigniaNivel(r.dato.nivel.nombre) + '</p>';
    }
    return html;
  });

  /* =====================================================================
     Carrito y checkout
     ===================================================================== */
  function cotizar(items, cupon) {
    var clave = 'cot:' + items.map(function (i) { return i.sku + 'x' + i.cant; }).sort().join(',') + ':' + (cupon || '');
    return C().datos(clave, function () {
      return RYM.apiPublica('rym_promociones_cotizar', { p_sesion: RYM._sesionToken() || null, p_items: items, p_cupon: cupon || null });
    }, 20000);
  }
  function lineaPromo(l) {
    var o = l.oferta || {};
    var texto = o.tipo === 'cantidad' ? 'Descuento por cantidad (' + C().pct(o.descuento_pct) + ')'
      : o.tipo === 'relampago' ? 'Oferta relámpago' + (o.unidades < l.cant ? ' en ' + o.unidades + ' de ' + l.cant + ' unidades' : '')
      : o.tipo ? 'Oferta' : 'Cupón';
    return '<p data-promo-linea class="mt-1 flex items-center gap-1 font-body-sm text-body-sm text-error">' + ic('local_offer', 'text-[16px]') +
      esc(texto) + ': −' + esc(RYM.fmtUsd(l.descuento_usd)) + '</p>';
  }
  APP.trasPintar(function (raiz, vista) {
    if (!C().remoto() || (vista !== 'tienda/carrito' && vista !== 'tienda/checkout')) return;
    var items = RYM.carrito().map(function (i) { return { sku: i.sku, cant: i.cant }; });
    if (!items.length) return;
    var cupon = '';
    if (vista === 'tienda/checkout') {
      var msj = raiz.querySelector('[data-chk-cupon]');
      var campo = raiz.querySelector('#chk-cupon');
      if (msj && campo) cupon = campo.defaultValue.trim().toUpperCase();
    }
    var r = cotizar(items, cupon);
    if (!r.listo || !r.dato) return;
    var d = r.dato;
    if (vista === 'tienda/carrito') {
      (d.lineas || []).forEach(function (l) {
        if (!(C().n(l.descuento_usd) > 0)) return;
        var a = raiz.querySelector('a[href*="producto.html?sku=' + l.sku + '"]');
        var cont = a && a.parentElement;
        if (cont && !cont.querySelector('[data-promo-linea]')) cont.insertAdjacentHTML('beforeend', lineaPromo(l));
      });
      var envio = raiz.querySelector('[data-envio]');
      var fila = envio && envio.parentElement;
      if (fila && C().n(d.descuento_usd) > 0 && !raiz.querySelector('[data-promo-ahorro]')) {
        fila.insertAdjacentHTML('beforebegin', '<div data-promo-ahorro class="flex justify-between text-error"><dt>Ofertas</dt><dd>−' +
          esc(RYM.fmtPrecio(d.descuento_usd)) + '</dd></div>');
        fila.parentElement.insertAdjacentHTML('afterend', '<p class="mt-2 font-body-sm text-body-sm text-on-surface-variant">Las ofertas se descuentan al confirmar el pedido.</p>');
      }
      return;
    }
    /* checkout: las promociones aplicadas y por qué no aplica un cupón */
    var ancla = raiz.querySelector('#chk-cupon');
    var bloque = ancla && ancla.parentElement;
    if (!bloque || raiz.querySelector('[data-crec-promos]')) return;
    var promos = (d.promociones || []);
    var html = '';
    if (d.cupon_error && cupon) {
      html += '<p data-cupon-motivo class="mt-1 font-body-sm text-body-sm text-on-surface-variant">' + esc(d.cupon_error) + '</p>';
    }
    if (promos.length) {
      html += '<div data-crec-promos class="mt-3 rounded-btn bg-surface-container-low p-3"><p class="font-label-md text-label-md text-on-surface mb-1">Promociones aplicadas</p>' +
        '<ul class="space-y-0.5 font-body-sm text-body-sm">' + promos.map(function (x) {
          return '<li class="flex justify-between gap-2"><span>' + esc(x.tipo === 'cupon' ? 'Cupón ' + x.codigo + (x.financia === 'seller' ? ' (del comercio)' : '')
            : (x.oferta === 'relampago' ? 'Oferta relámpago' : x.oferta === 'cantidad' ? 'Descuento por cantidad' : 'Oferta') + ' · ' + x.nombre) +
            '</span><span class="text-error rym-crec-num">−' + esc(RYM.fmtUsd(x.descuento_usd)) + '</span></li>';
        }).join('') + '</ul></div>';
    } else {
      html += '<div data-crec-promos hidden></div>';
    }
    bloque.insertAdjacentHTML('afterend', html);
  });

  APP.registrar({
    'tienda/coleccion': { titulo: 'Colección', publico: true, render: vColeccion }
  });
})();
