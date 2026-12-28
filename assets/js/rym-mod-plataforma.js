/* =========================================================================
   Rico y Más — Plataforma (ola 2): SEO, compartir y sin conexión
   -------------------------------------------------------------------------
   Carga en todas las superficies (la vista admin/sistema vive en
   rym-mod-plataforma-admin.js, solo en el Backoffice).

   · SEO: en la ficha, la tienda del comercio y los resultados, el título,
     la descripción y la vista previa al compartir (Open Graph, APP.meta)
     dicen de qué se trata; la ficha agrega sus datos estructurados
     (schema.org Product, con el precio en dólares). Las páginas
     que no son públicas siguen con noindex (lo pone el generador).
   · «Compartir por WhatsApp» en la ficha (gancho producto.compra) y en la
     tienda del comercio, con el precio en dólares.
   · Sin conexión: la última vista de «Mis pedidos» y del carrito queda en
     este dispositivo (sin direcciones, teléfonos ni nombres) atada a la
     sesión que la vio: otra sesión no la ve y cerrar sesión la borra. Si el
     servidor no responde o no hay señal, la pantalla de error la muestra
     (gancho sin.conexion) y sin-conexion.html también.
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, href = UI.href;
  var CLAVE_COPIA = 'rym.sinconexion.v1';
  var SESION = 'rym.sesion.remota.v1';

  function remoto() { return RYM.modo === 'remoto'; }
  function leer(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function escribir(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }

  /* Hoy en Cuba: «23/10/2026». */
  function hoy() {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Havana', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.day + '/' + p.month + '/' + p.year;
  }
  function absoluta(ruta) { try { return new URL(ruta, location.href).href; } catch (e) { return ruta; } }
  function recorte(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

  /* =====================================================================
     SEO: título, descripción, Open Graph y datos estructurados
     ===================================================================== */
  var IMAGEN_GENERICA = 'assets/img/app/compartir.jpg';

  function imagenProducto(p) {
    var i = (p.imagenes || []).filter(function (x) { return x && x.url; })[0];
    /* las ilustraciones SVG de la demo no sirven de vista previa: la genérica */
    return i ? i.url : href(IMAGEN_GENERICA);
  }
  function datosEstructurados(obj) {
    var viejo = document.head.querySelector('script[data-rym-ld]');
    if (viejo) viejo.remove();
    if (!obj) return;
    var s = document.createElement('script');
    s.type = 'application/ld+json';
    s.setAttribute('data-rym-ld', '');
    s.textContent = JSON.stringify(obj).replace(/</g, '\\u003c');
    document.head.appendChild(s);
  }

  /* Su página para buscadores y para compartir (/comida/…/, con su foto y su
     precio sin abrir la app): assets/js/rym-comida.js. Un producto recién
     publicado todavía no la tiene (se hacen cada noche): su ficha. */
  function direccion(p) {
    var d = RYM.modo === 'remoto' && (RYM.comida || {})[p.sku];
    return href(d ? 'comida/' + d + '/' : 'app/tienda/producto.html?sku=' + encodeURIComponent(p.sku));
  }

  function seoProducto(q) {
    var p = RYM.producto(q.get('sku') || '');
    if (!p || p.estado !== 'publicado') { datosEstructurados(null); return; }
    var vend = RYM.seller(p.sellerId);
    var url = absoluta(direccion(p));
    var disp = (p.stockFis || 0) - (p.stockRes || 0);
    APP.meta({
      titulo: p.nombre,
      descripcion: recorte(p.nombre + ' a ' + RYM.fmtUsd(p.precioUsd) + ' en Rico y Más' +
        (vend ? ', vendido por ' + vend.nombre : '') + '. ' + (p.descripcion || ''), 300),
      imagen: imagenProducto(p), url: url, tipo: 'product'
    });
    var ld = {
      '@context': 'https://schema.org', '@type': 'Product', name: p.nombre, sku: p.sku,
      description: recorte(p.descripcion, 500), image: [absoluta(imagenProducto(p))],
      offers: {
        '@type': 'Offer', url: url, priceCurrency: 'USD', price: (Math.round((p.precioUsd || 0) * 100) / 100).toFixed(2),
        availability: disp > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        itemCondition: p.condicion === 'usado' ? 'https://schema.org/UsedCondition'
          : p.condicion === 'reacondicionado' ? 'https://schema.org/RefurbishedCondition' : 'https://schema.org/NewCondition'
      }
    };
    if (p.marca) ld.brand = { '@type': 'Brand', name: p.marca };
    if (vend) ld.offers.seller = { '@type': 'Organization', name: vend.nombre };
    /* solo valoraciones reales (las sembradas se quitaron en la ola 1) */
    if (p.rating != null && p.resenas > 0) ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.resenas };
    datosEstructurados(ld);
  }

  function seoTienda(q) {
    var x = (RYM.estado.sellers || []).find(function (y) { return y.id === q.get('id'); });
    if (!x || x.estado !== 'aprobado') return;
    APP.meta({
      titulo: x.nombre,
      descripcion: recorte(x.nombre + ', comercio de ' + x.ciudad + ' en Rico y Más. ' + (x.descripcion || ''), 300),
      imagen: x.portada || x.logo || href(IMAGEN_GENERICA),
      url: absoluta(href('app/tienda/seller.html?id=' + encodeURIComponent(x.id))), tipo: 'website'
    });
  }

  function seoResultados(q) {
    var texto = (q.get('q') || '').trim();
    var cat = q.get('cat') && (RYM.estado.categoriasTodas || RYM.estado.categorias || []).find(function (c) { return c.id === q.get('cat'); });
    if (!texto && !cat) return;
    var titulo = texto ? 'Resultados para «' + recorte(texto, 60) + '»' : cat.nombre;
    APP.meta({ titulo: titulo, descripcion: titulo + ' en Rico y Más: precios en dólares y entrega a tu familia en Cuba.' });
  }

  /* =====================================================================
     Compartir por WhatsApp (precio en dólares)
     ===================================================================== */
  function enlaceWhatsApp(texto) { return 'https://wa.me/?text=' + encodeURIComponent(texto); }
  function botonCompartir(texto, extra) {
    return '<a data-rym-compartir href="' + esc(enlaceWhatsApp(texto)) + '" target="_blank" rel="noopener noreferrer" ' +
      'class="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-btn border border-outline-variant ' +
      'bg-surface-container-lowest text-on-surface font-label-md text-label-md hover:border-secondary ' + (extra || '') + '">' +
      ic('share', 'text-[18px]') + 'Compartir por WhatsApp</a>';
  }
  function textoProducto(p) {
    return p.nombre + '\n' + RYM.fmtUsd(p.precioUsd) + ', precio del ' + hoy() +
      ' en Rico y Más\n' + absoluta(direccion(p));
  }
  function textoTienda(x) {
    return 'Mira la tienda de ' + x.nombre + ' en Rico y Más: precios en dólares y entrega a tu familia en Cuba.\n' +
      absoluta(href('app/tienda/seller.html?id=' + encodeURIComponent(x.id)));
  }

  APP.gancho('producto.compra', function (ctx) {
    var p = ctx.producto;
    if (!p || p.estado !== 'publicado') return '';
    return '<div class="mt-3">' + botonCompartir(textoProducto(p), 'w-full') + '</div>';
  });

  function compartirTienda(raiz, q) {
    var x = (RYM.estado.sellers || []).find(function (y) { return y.id === q.get('id'); });
    var titulo = raiz.querySelector('main section h1');
    var hueco = raiz.querySelector('[data-tienda-compartir]');   /* la tienda del concepto le guarda sitio */
    if (!x || x.estado !== 'aprobado' || !(hueco || titulo) || raiz.querySelector('[data-rym-compartir]')) return;
    var caja = document.createElement('div');
    caja.className = hueco ? '' : 'mt-3';
    caja.innerHTML = botonCompartir(textoTienda(x));
    (hueco || titulo.parentNode).appendChild(caja);
  }

  /* =====================================================================
     Sin conexión: copia de «Mis pedidos» y del carrito
     ===================================================================== */
  /* Firma de la sesión (no es secreta: solo distingue una sesión de otra en
     este dispositivo). Sin sesión: «invitado». */
  function firma() {
    var s = leer(SESION);
    var t = s && s.token ? String(s.token) : '';
    if (!t) return 'invitado';
    var h = 2166136261;
    for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return 's' + h.toString(16);
  }

  function copiaActual(s) {
    var carrito = (RYM.carrito ? RYM.carrito() : []).map(function (i) {
      var p = RYM.producto(i.sku);
      return p ? { nombre: p.nombre, cant: i.cant, total: RYM.fmtUsd(p.precioUsd * i.cant) } : null;
    }).filter(Boolean).slice(0, 30);
    var pedidos = [];
    if (s && s.rol === 'comprador') {
      pedidos = (RYM.estado.pedidos || []).filter(function (p) { return p.compradorEmail === s.email; }).slice(0, 25).map(function (p) {
        var vend = RYM.seller(p.sellerId);
        /* el último evento que el comprador entiende (sin la contabilidad del comercio) */
        var texto = RYM.textoEventoComprador || function (x) { return x; };
        var ultimo = (p.timeline || []).filter(function (t) { return texto(t.texto); }).slice(-1)[0];
        return {
          id: p.id, estado: UI.nombreEstado(p.estado), creado: p.creado, comercio: vend ? vend.nombre : '',
          total: RYM.fmtTotalPedido ? RYM.fmtTotalPedido(p) : '',
          items: (p.items || []).slice(0, 6).map(function (i) { return { nombre: i.nombre, cant: i.cant }; }),
          ultimo: ultimo ? { texto: recorte(texto(ultimo.texto), 140), fecha: ultimo.fecha } : null
        };
      });
    }
    return { firma: firma(), guardado: new Date().toISOString(), pedidos: pedidos, carrito: carrito };
  }

  var ultimaCopia = '';
  function guardarCopia(vista, s) {
    if (!remoto() || !/^tienda\//.test(vista)) return;
    if (s && s.rol !== 'comprador') return;
    var c = copiaActual(s);
    var huella = JSON.stringify([c.firma, c.pedidos, c.carrito]);
    if (huella === ultimaCopia) return;
    ultimaCopia = huella;
    if (!c.pedidos.length && !c.carrito.length) { escribir(CLAVE_COPIA, null); return; }
    escribir(CLAVE_COPIA, c);
  }

  /* el formato del sitio («24/10/2026 05:35 pm», hora de Cuba) */
  function fechaCorta(iso) { return UI.fechaHora(iso); }

  /* La copia, si es de esta sesión. */
  function copiaVigente() {
    var c = leer(CLAVE_COPIA);
    if (!c || c.firma !== firma()) return null;
    return c;
  }

  function htmlCopia(c, vista) {
    var pedidos = (c.pedidos || []).map(function (p) {
      /* (como sin-conexion.html: el estado en un chip, un producto por línea y
         los nombres o guías largos se parten en el teléfono) */
      return '<li class="py-3 border-b border-outline-variant last:border-0">' +
        '<p class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-label-md text-label-md text-on-surface"><span class="font-data-mono whitespace-nowrap">' + esc(p.id) + '</span>' +
        '<span class="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm">' + esc(p.estado) + '</span></p>' +
        '<p class="mt-1 font-body-sm text-body-sm text-on-surface-variant break-words">' + esc(p.comercio) + (p.creado ? ' · ' + esc(p.creado) : '') +
          (p.total ? ' · <span class="whitespace-nowrap">' + esc(p.total) + '</span>' : '') + '</p>' +
        ((p.items || []).length ? '<ul class="mt-1 font-body-sm text-body-sm text-on-surface space-y-0.5">' + p.items.map(function (i) {
          return '<li class="break-words">' + esc(i.cant + ' × ' + i.nombre) + '</li>';
        }).join('') + '</ul>' : '') +
        (p.ultimo ? '<p class="mt-1 font-body-sm text-body-sm text-on-surface-variant break-words">Último paso: ' + esc(p.ultimo.texto) + (p.ultimo.fecha ? ' (' + esc(p.ultimo.fecha) + ')' : '') + '</p>' : '') +
        '</li>';
    }).join('');
    var carrito = (c.carrito || []).map(function (i) {
      return '<li class="py-2 flex justify-between gap-3 border-b border-outline-variant last:border-0 font-body-sm text-body-sm">' +
        '<span class="min-w-0 break-words">' + esc(i.cant + ' × ' + i.nombre) + '</span><span class="shrink-0 whitespace-nowrap font-semibold">' + esc(i.total) + '</span></li>';
    }).join('');
    var bloqueP = pedidos ? '<section class="rym-sin-conexion" data-copia-pedidos><h2 class="font-headline-sm text-headline-sm text-primary-container mb-1">Tus pedidos</h2>' +
      '<ul>' + pedidos + '</ul></section>' : '';
    var bloqueC = carrito ? '<section class="rym-sin-conexion" data-copia-carrito><h2 class="font-headline-sm text-headline-sm text-primary-container mb-1">Tu carrito</h2>' +
      '<ul>' + carrito + '</ul><p class="mt-2 font-body-sm text-body-sm text-on-surface-variant">Los precios se confirman al pagar.</p></section>' : '';
    return '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">' + ic('history', 'text-[16px] align-middle') +
      ' Copia guardada en este dispositivo el ' + esc(fechaCorta(c.guardado)) + ': los estados pueden haber cambiado desde entonces.</p>' +
      (vista === 'tienda/carrito' ? bloqueC + bloqueP : bloqueP + bloqueC);
  }

  APP.gancho('sin.conexion', function (ctx) {
    if (!/^tienda\//.test(ctx.vista || '') && ctx.vista) return '';
    var c = copiaVigente();
    if (!c || (!(c.pedidos || []).length && !(c.carrito || []).length)) return '';
    return htmlCopia(c, ctx.vista);
  });

  /* cerrar sesión borra la copia de esa sesión */
  document.addEventListener('rym:salir', function () { escribir(CLAVE_COPIA, null); ultimaCopia = ''; });

  /* =====================================================================
     Tras cada pintado
     ===================================================================== */
  APP.trasPintar(function (raiz, vista, q, s) {
    try {
      if (vista === 'tienda/producto') seoProducto(q); else datosEstructurados(null);
      if (vista === 'tienda/seller') { seoTienda(q); compartirTienda(raiz, q); }
      if (vista === 'tienda/resultados') seoResultados(q);
    } catch (e) {
      if (window.console) console.warn('Rico y Más: no se pudo completar la vista previa para compartir.', e);
    }
    guardarCopia(vista, s);
    /* la sesión terminó en otra parte (o se abrió otra): la copia anterior no es de esta */
    var c = leer(CLAVE_COPIA);
    if (c && c.firma !== firma()) escribir(CLAVE_COPIA, null);
    if (window.RYM_PWA) RYM_PWA.refrescar();
  });

  RYM.plataforma = { copia: copiaVigente, textoProducto: textoProducto, textoTienda: textoTienda };
})();
