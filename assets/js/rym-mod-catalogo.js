/* =========================================================================
   Rico y Más — Catálogo y comercio (ola 1): núcleo y tienda
   -------------------------------------------------------------------------
   · RYM.cat: ayudantes del dominio (categorías con su árbol y atributos,
     galería, familias de variantes, insignias honestas, búsqueda).
   · Reemplaza UI.imgProducto y UI.tarjetaProducto: la tarjeta usa la foto
     principal (o el marcador), agrupa las variantes («desde…», «N opciones»),
     lleva el corazón de favoritos y no muestra estrellas sin reseñas reales.
   · Vistas: tienda/inicio, tienda/resultados (búsqueda en el servidor con
     rym_buscar; en modo local, el filtro de siempre), tienda/producto
     (galería con zoom, variantes, ficha completa, favoritos y avisos),
     tienda/favoritos y tienda/seller (tienda pública del comercio).
   Lo del Seller Center y del Backoffice vive en rym-mod-catalogo-seller.js y
   rym-mod-catalogo-admin.js (cargan antes que este archivo, pero usan RYM.cat
   solo al pintar).
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, href = UI.href, btn = UI.btn;
  var CAT = {};
  var SIN_SERVIDOR = 'Esta función necesita el servidor de Rico y Más.';

  function remoto() { return RYM.modo === 'remoto'; }

  /* Estilos propios del módulo (zoom y visor de fotos). */
  (function estilos() {
    if (document.getElementById('rym-cat-estilos')) return;
    var st = document.createElement('style');
    st.id = 'rym-cat-estilos';
    st.textContent =
      '[data-zoom] img{transition:transform .12s ease-out;transform-origin:center}' +
      '@media (hover:hover){[data-zoom]{cursor:zoom-in}}' +
      '.rym-lupa{position:fixed;inset:0;z-index:9100;background:rgba(11,37,69,.92);display:flex;align-items:center;justify-content:center;padding:56px 16px}' +
      '.rym-lupa img{max-width:100%;max-height:100%;object-fit:contain;background:#fff;border-radius:12px}' +
      '.rym-lupa button{position:absolute;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border:0;border-radius:999px;background:rgba(255,255,255,.92);color:#b10b16;cursor:pointer}' +
      '.rym-lupa [data-lupa-cerrar]{top:12px;right:12px}.rym-lupa [data-lupa-ant]{left:12px;top:50%;transform:translateY(-50%)}' +
      '.rym-lupa [data-lupa-sig]{right:12px;top:50%;transform:translateY(-50%)}' +
      '.rym-lupa p{position:absolute;bottom:14px;left:0;right:0;text-align:center;color:#fff;font:500 13px/1.4 "Open Sans",system-ui,sans-serif}' +
      '.rym-fav[aria-pressed="true"] .material-symbols-outlined{font-variation-settings:"FILL" 1;color:#dc2626}';
    document.head.appendChild(st);
  })();

  /* ---------------------------------------------------------------------
     Categorías y atributos
     ------------------------------------------------------------------- */
  function categorias() {
    var t = RYM.estado.categoriasTodas;
    if (t && t.length) return t;
    return (RYM.estado.categorias || []).map(function (c) { return { id: c.id, nombre: c.nombre, icono: c.icono, padre: null }; });
  }
  function categoria(id) { return categorias().find(function (c) { return c.id === id; }) || null; }
  function raices() { return categorias().filter(function (c) { return !c.padre; }); }
  function hijas(id) { return categorias().filter(function (c) { return c.padre === id; }); }
  function raizDe(id) { var c = categoria(id); return c ? (c.padre || c.id) : id; }
  function nombreCategoria(id) { var c = categoria(id); return c ? c.nombre : (id || ''); }
  /* [raíz, subcategoría] de una categoría */
  function rutaCategoria(id) {
    var c = categoria(id);
    if (!c) return [];
    return c.padre ? [categoria(c.padre), c].filter(Boolean) : [c];
  }
  function enCategoria(p, id) { return !id || p.categoria === id || raizDe(p.categoria) === id; }

  /* Atributos de una categoría, con los heredados de su raíz (la más
     cercana gana), en su orden. */
  function atributosDe(catId) {
    var todos = RYM.estado.atributosCategoria || [];
    var cadena = [];
    var c = categoria(catId);
    while (c && cadena.length < 5) { cadena.push(c.id); c = c.padre ? categoria(c.padre) : null; }
    var vistos = {};
    var lista = [];
    cadena.forEach(function (id) {
      todos.filter(function (a) { return a.categoria === id; }).forEach(function (a) {
        if (vistos[a.clave]) return;
        vistos[a.clave] = true;
        lista.push(a);
      });
    });
    return lista.sort(function (a, b) { return (a.orden - b.orden) || (a.clave < b.clave ? -1 : 1); });
  }

  /* ---------------------------------------------------------------------
     Productos: galería, familias y textos de la ficha
     ------------------------------------------------------------------- */
  function imagenesDe(p) {
    if (!p) return [];
    if (p.imagenes && p.imagenes.length) return p.imagenes;
    /* las del principal, solo si está publicado (las de un borrador no
       pasaron moderación; igual que rym_buscar) */
    if (p.padreSku) {
      var pa = RYM.producto(p.padreSku);
      if (pa && pa.estado === 'publicado' && pa.imagenes && pa.imagenes.length) return pa.imagenes;
    }
    return [];
  }
  function principal(p) {
    if (p && p.imagen) return p.imagen;
    var l = imagenesDe(p);
    return l.length ? l[0].url : null;
  }

  function disponible(p) { return Math.max(0, (p.stockFis || 0) - (p.stockRes || 0)); }

  /* Miembros de la familia de variantes de p dentro de una lista (por
     omisión, el catálogo público). */
  function familiaDe(p, lista) {
    var raiz = p.padreSku || p.sku;
    return (lista || RYM.catalogoPublico()).filter(function (x) { return (x.padreSku || x.sku) === raiz; });
  }
  /* Agrupa una lista por familia, en el orden de aparición: el
     representante es el principal si está, o el primero. */
  function agruparFamilias(lista) {
    var idx = {};
    var res = [];
    lista.forEach(function (p) {
      var k = p.padreSku || p.sku;
      if (!(k in idx)) { idx[k] = res.length; res.push({ clave: k, miembros: [] }); }
      res[idx[k]].miembros.push(p);
    });
    res.forEach(function (f) {
      f.rep = f.miembros.find(function (m) { return m.sku === f.clave; }) || f.miembros[0];
      var precios = f.miembros.map(function (m) { return m.precioUsd; });
      f.min = Math.min.apply(null, precios);
      f.max = Math.max.apply(null, precios);
    });
    return res;
  }

  var CONDICION = { nuevo: 'Nuevo', usado: 'Usado', reacondicionado: 'Reacondicionado' };
  function textoGarantia(p) {
    if (!p.garantiaMeses) return 'Sin garantía indicada';
    var meses = p.garantiaMeses % 12 === 0 && p.garantiaMeses >= 12
      ? (p.garantiaMeses / 12) + (p.garantiaMeses === 12 ? ' año' : ' años')
      : p.garantiaMeses + (p.garantiaMeses === 1 ? ' mes' : ' meses');
    return meses + (p.garantiaQuien === 'fabricante' ? ' del fabricante' : p.garantiaQuien === 'vendedor' ? ' del vendedor' : '');
  }
  /* El IVA solo se muestra si hay uno vigente (hoy es 0 %: config.ivaPct). */
  function ivaPct() { return Number(RYM.estado.config.ivaPct) || 0; }
  function textoIva(p) { return p.iva === 'exento' ? 'Exento de IVA' : 'IVA general (' + numero(ivaPct()) + ' %)'; }
  function numero(v) { return Number(v).toLocaleString('es-ES', { maximumFractionDigits: 3 }); }
  function textoMedidas(p) {
    var m = [p.largoCm, p.anchoCm, p.altoCm];
    if (m.every(function (x) { return x; })) return m.map(numero).join(' × ') + ' cm';
    return '';
  }

  /* Estrellas solo con reseñas reales (la ola 2 las trae del contrato de
     reputación; la semilla ya no inventa valoraciones). */
  function estrellasReales(rating, resenas) {
    return resenas > 0 && rating != null ? UI.estrellas(rating, resenas) : '';
  }

  /* ---------------------------------------------------------------------
     Sellers: insignia honesta y antigüedad
     ------------------------------------------------------------------- */
  function insignia(s, grande) {
    if (!s || !s.kycVerificado) return '';
    return '<span class="inline-flex items-center gap-1 ' + (grande ? 'px-2.5 py-1 font-label-md text-label-md' : 'px-2 py-0.5 font-label-sm text-label-sm') +
      ' rounded-full bg-success-container text-on-success-container whitespace-nowrap" title="Los documentos del comercio fueron revisados por Rico y Más">' +
      ic('verified', grande ? 'text-[18px]' : 'text-[14px]') + 'Verificado por Rico y Más</span>';
  }
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function fechaDesde(s) {
    var m = String(s.desdeIso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = String(s.desde || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
  }
  function antiguedad(s) {
    var d = fechaDesde(s);
    if (!d) return '';
    var meses = (new Date().getFullYear() - d.getFullYear()) * 12 + new Date().getMonth() - d.getMonth();
    var hace = meses < 1 ? 'este mes' : meses < 12 ? 'hace ' + meses + (meses === 1 ? ' mes' : ' meses')
      : 'hace ' + Math.floor(meses / 12) + (meses < 24 ? ' año' : ' años');
    return 'En Rico y Más desde ' + MESES[d.getMonth()] + ' de ' + d.getFullYear() + ' (' + hace + ')';
  }
  function iniciales(nombre) {
    return String(nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase();
  }
  function logoSeller(s, clases) {
    clases = clases || 'w-12 h-12';
    return s.logo
      ? '<img src="' + esc(s.logo) + '" alt="Logo de ' + esc(s.nombre) + '" class="' + clases + ' rounded-full object-cover bg-white border border-outline-variant shrink-0"/>'
      : '<span class="' + clases + ' inline-flex items-center justify-center rounded-full bg-primary-container text-on-primary font-bold shrink-0" aria-hidden="true">' + esc(iniciales(s.nombre)) + '</span>';
  }

  /* ---------------------------------------------------------------------
     Avisos y llamadas
     ------------------------------------------------------------------- */
  function avisoServidor(texto) {
    return '<div data-requiere-servidor class="flex items-start gap-2 rounded-card border border-outline-variant bg-surface-container-low p-4 mb-4">' +
      ic('cloud_off', 'text-[20px] text-on-surface-variant shrink-0') +
      '<p class="font-body-sm text-body-sm text-on-surface-variant"><strong class="text-on-surface">' + esc(SIN_SERVIDOR) + '</strong> ' +
      esc(texto || 'En la demo sin conexión esta parte no se simula: pruébala con el backend de la beta.') + '</p></div>';
  }
  function api(nombre, params, recargar) { return RYM.api(nombre, params || {}, recargar ? { recargar: true } : undefined); }

  function irAlAcceso() {
    location.href = href('entrar.html') + '?volver=' + encodeURIComponent(location.pathname.split('/').slice(-3).join('/') + location.search);
  }
  function esComprador(s) { return !!(s && s.rol === 'comprador'); }

  /* Más vendidos de verdad: unidades de pedidos con el pago conciliado
     (sin cancelados ni reembolsados). Con backend, los calcula el servidor. */
  function masVendidos() {
    var pub = RYM.catalogoPublico();
    var visibles = {};
    pub.forEach(function (p) { visibles[p.sku] = p; });
    if (remoto()) return (RYM.estado.masVendidos || []).map(function (sku) { return visibles[sku]; }).filter(Boolean);
    var u = {};
    RYM.estado.pedidos.forEach(function (pe) {
      if (['por_aceptar', 'preparando', 'listo', 'despachado', 'entregado', 'cerrado'].indexOf(pe.estado) < 0) return;
      pe.items.forEach(function (i) { u[i.sku] = (u[i.sku] || 0) + i.cant; });
    });
    return pub.filter(function (p) { return u[p.sku]; })
      .sort(function (a, b) { return (u[b.sku] - u[a.sku]) || (a.sku < b.sku ? -1 : 1); });
  }

  function favoritos() { return RYM.estado.favoritos || []; }
  function esFavorito(sku) { return favoritos().some(function (f) { return f.sku === sku; }); }
  function alertaDe(sku, tipo) {
    return (RYM.estado.alertas || []).find(function (a) { return a.sku === sku && a.tipo === tipo; }) || null;
  }

  /* Corazón de favoritos (con backend; para el comprador o el visitante).
     El botón mide 44 px (blanco táctil) y el círculo que se ve, 36 px. */
  function corazon(sku, clase) {
    var s = RYM.sesion();
    if (!remoto() || (s && s.rol !== 'comprador')) return '';
    var activo = esFavorito(sku);
    return '<button type="button" data-fav="' + esc(sku) + '" aria-pressed="' + activo + '" class="rym-fav ' + (clase || '') +
      ' inline-flex items-center justify-center w-11 h-11 rounded-full text-on-surface-variant hover:text-error"' +
      ' aria-label="' + (activo ? 'Quitar de favoritos' : 'Guardar en favoritos') + '" title="' + (activo ? 'Quitar de favoritos' : 'Guardar en favoritos') + '">' +
      '<span class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-lowest/95 border border-outline-variant shadow-sm">' +
      ic('favorite', 'text-[20px]') + '</span></button>';
  }

  /* ---------------------------------------------------------------------
     Imagen y tarjeta de producto (reemplazan las de rym-ui.js)
     ------------------------------------------------------------------- */
  var imgMarcador = UI.imgProducto;
  UI.imgProducto = function (p, clases) {
    var url = principal(p);
    if (!url) return imgMarcador(p, clases);
    return '<img src="' + esc(url) + '" alt="' + esc(p.nombre) + '" loading="lazy" class="' +
      String(clases || 'w-full h-40 object-cover').replace('object-cover', 'object-contain') + ' rounded-lg bg-white"/>';
  };

  /* Contenido neto legible («1 kg», «425 g», «1,5 L») y precio por kilo o
     litro cuando ayuda a comparar (más de una unidad de peso o volumen). */
  function contenidoTexto(p) {
    if (!p || p.contenidoNeto == null || !p.contenidoUnidad) return '';
    var n = Number(p.contenidoNeto);
    return (p.contenidoUnidad === 'u' ? n + (n === 1 ? ' unidad' : ' unidades') : numero(n) + ' ' + p.contenidoUnidad);
  }
  function precioPorUnidad(p) {
    if (!p || !p.contenidoNeto || !p.contenidoUnidad || p.esCombo) return '';
    var f = { g: 1000, kg: 1, lb: 2.20462, oz: 35.274, ml: 1000, L: 1 }[p.contenidoUnidad];
    if (!f) return '';
    var unidad = /^(ml|L)$/.test(p.contenidoUnidad) ? 'L' : 'kg';
    var por = p.precioUsd / (Number(p.contenidoNeto) / f);
    return RYM.fmtUsd(por) + '/' + unidad;
  }
  /* Etiquetas del producto: Oferta (con fecha de fin), Express, Envío gratis y marca propia. */
  function ofertaVigente(p) { return !!(p && p.precioAnteriorUsd && p.precioAnteriorUsd > p.precioUsd); }
  function fechaCortaIso(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] : ''; }
  function etiquetas(p, grande) {
    var t = [];
    var cls = 'inline-flex items-center gap-0.5 px-1.5 rounded font-label-sm ' + (grande ? 'text-[12px] h-6' : 'text-[11px] h-5') + ' font-bold ';
    if (ofertaVigente(p) && !p.esCombo) t.push('<span data-etiqueta="oferta" class="' + cls + 'bg-white text-primary border-2 border-promo">Oferta' + (p.ofertaHasta ? ' · antes del ' + fechaCortaIso(p.ofertaHasta) : '') + '</span>');
    if (p.esCombo && ofertaVigente(p)) t.push('<span data-etiqueta="ahorro" class="' + cls + 'bg-white text-primary border-2 border-promo">Ahorras ' + esc(RYM.fmtUsd(p.precioAnteriorUsd - p.precioUsd)) + '</span>');
    if (p.tipoEnvio === 'express') t.push('<span data-etiqueta="express" class="' + cls + 'bg-primary-container text-on-primary">' + ic('bolt', 'text-[14px]') + 'Express</span>');
    if (p.envioGratis) t.push('<span data-etiqueta="envio-gratis" class="' + cls + 'bg-tertiary-container text-on-tertiary-container">Envío gratis</span>');
    if (p.marcaPropia) t.push('<span data-etiqueta="marca-propia" class="' + cls + 'bg-marfil text-primary border border-primary/30">Rico y Más</span>');
    return t.length ? '<span class="flex flex-wrap gap-1">' + t.join('') + '</span>' : '';
  }
  function precioConAnterior(p, grande) {
    return '<span class="flex flex-wrap items-baseline gap-x-2">' +
      '<span class="' + (grande ? 'font-headline-md text-headline-md' : 'text-[20px] leading-7') + ' font-bold text-primary">' + esc(RYM.fmtPrecio(p.precioUsd)) + '</span>' +
      (ofertaVigente(p) ? '<s class="font-body-sm text-body-sm text-on-surface-variant" aria-label="Antes ' + esc(RYM.fmtUsd(p.precioAnteriorUsd)) + '">' + esc(RYM.fmtUsd(p.precioAnteriorUsd)) + '</s>' : '') +
      '</span>';
  }

  /* o: {min, max, variantes} de la familia y origen de la visita (opcionales). La tarjeta del
     concepto: foto, nombre, contenido, precio grande, corazón y el botón «+»
     que agrega uno al carrito sin salir de la página. */
  function tarjeta(p, o) {
    o = o || {};
    var disp = disponible(p);
    var variantes = o.variantes || 1;
    var desde = variantes > 1 && o.min != null && o.max != null && o.min < o.max;
    var ub = RYM.ubicacion, nl = ub && disp > 0 ? ub.noLlega(p) : '';
    var cont = contenidoTexto(p), ppu = precioPorUnidad(p);
    var mas = disp > 0 && !nl && variantes < 2;
    return '<div class="relative" data-tarjeta="' + esc(p.sku) + '">' +
      '<a class="group flex flex-col gap-1.5 h-full rounded-card border border-outline-variant bg-surface-container-lowest p-3 pb-4 hover:border-secondary hover:shadow-nivel-2 transition" href="' +
        href('app/tienda/producto.html?sku=' + encodeURIComponent(p.sku) + (o.origen ? '&origen=' + encodeURIComponent(o.origen) : '')) + '">' +
        UI.imgProducto(p) +
        etiquetas(p) +
        '<span class="font-body-md text-body-md font-semibold text-on-surface leading-snug line-clamp-2 group-hover:text-secondary">' + esc(p.nombre) + '</span>' +
        (cont ? '<span class="font-body-sm text-body-sm text-on-surface-variant -mt-1">' + esc(cont) + (ppu ? ' · ' + esc(ppu) : '') + '</span>' : '') +
        estrellasReales(p.rating, p.resenas) +
        (variantes > 1 ? '<span class="font-body-sm text-body-sm text-secondary">' + variantes + ' opciones</span>' : '') +
        (p.condicion && p.condicion !== 'nuevo' ? '<span class="font-label-sm text-label-sm text-on-surface-variant">' + esc(CONDICION[p.condicion] || p.condicion) + '</span>' : '') +
        /* a dónde llega ya lo dice la cabecera: aquí solo lo que cambia la compra (no llega, quedan pocos, agotado) */
        (nl ? '<span data-no-llega class="flex items-start gap-1 font-body-sm text-body-sm font-semibold text-error">' + ic('block', 'text-[16px] mt-0.5 shrink-0') + 'No llega a ' + esc(nl) + '</span>'
          : disp > 3 ? '' : '<span class="font-body-sm text-[13px] leading-tight text-error">' + (disp > 1 ? 'Solo quedan ' + disp : disp > 0 ? 'Solo queda 1' : 'Agotado') + '</span>') +
        /* el precio abajo, a la izquierda del botón «+» */
        '<span class="mt-auto pt-1 pr-12 min-h-[44px] flex items-end">' + (desde ? '<span class="block"><span class="font-body-sm text-body-sm text-on-surface-variant">desde </span>' +
                 '<span class="text-[20px] leading-7 font-bold text-primary">' + esc(RYM.fmtUsd(o.min)) + '</span></span>'
               : precioConAnterior(p)) + '</span></a>' +
      corazon(p.sku, 'absolute top-3 right-3') +
      (mas ? '<button type="button" data-anadir="' + esc(p.sku) + '" class="absolute bottom-3 right-3 inline-flex items-center justify-center w-11 h-11 rounded-full bg-primary text-on-primary shadow-nivel-2 hover:bg-primary-container" aria-label="Agregar ' + esc(p.nombre) + ' al carrito">' +
        ic('add', 'text-[26px]') + '</button>' : '') +
      '</div>';
  }
  UI.tarjetaProducto = function (p) { return tarjeta(p); };
  function tarjetaFamilia(f) { return tarjeta(f.rep, { min: f.min, max: f.max, variantes: f.miembros.length }); }
  function grilla(htmlTarjetas, columnas) {
    return '<div class="grid grid-cols-2 sm:grid-cols-3 ' + (columnas || 'lg:grid-cols-4') + ' gap-3">' + htmlTarjetas.join('') + '</div>';
  }
  /* Alternativas para un producto o una colección que ya no están: los más
     vendidos (o, sin ventas, los primeros del catálogo), una tarjeta por familia. */
  function alternativas(n) {
    var lista = masVendidos();
    if (lista.length < n) lista = lista.concat(RYM.catalogoPublico().filter(function (p) { return lista.indexOf(p) < 0; }));
    var fams = agruparFamilias(lista).slice(0, n);
    return fams.length ? '<section aria-label="Alternativas" class="mt-2"><h2 class="font-headline-sm text-headline-sm text-primary-container mb-3">Te puede interesar</h2>' +
      grilla(fams.map(tarjetaFamilia)) + '</section>' : '';
  }

  /* El corazón y los avisos se enlazan tras cada pintado. */
  APP.trasPintar(function (raiz) {
    raiz.querySelectorAll('[data-fav]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var s = RYM.sesion();
        if (!s) { irAlAcceso(); return; }
        if (s.rol !== 'comprador') { UI.toast('Favoritos', 'Los favoritos son de la cuenta de comprador.', 'info'); return; }
        var sku = b.getAttribute('data-fav');
        var activar = b.getAttribute('aria-pressed') !== 'true';
        UI.accion(b, function () { return api('rym_favorito', { p_sku: sku, p_activo: activar }, true); }, function () {
          UI.toast(activar ? 'Guardado en favoritos' : 'Quitado de favoritos', (RYM.producto(sku) || {}).nombre || sku, 'favorite');
        }, 'No se pudo guardar el favorito');
      });
    });
  });

  /* ---------------------------------------------------------------------
     Visor de fotos (zoom y pantalla completa)
     ------------------------------------------------------------------- */
  function abrirVisor(fotos, indice, titulo) {
    var i = indice || 0;
    var velo = document.createElement('div');
    velo.className = 'rym-lupa';
    velo.setAttribute('role', 'dialog');
    velo.setAttribute('aria-modal', 'true');
    velo.setAttribute('aria-label', 'Fotos de ' + (titulo || 'producto'));
    velo.innerHTML = '<img alt=""/>' +
      '<button type="button" data-lupa-cerrar aria-label="Cerrar">' + ic('close') + '</button>' +
      (fotos.length > 1 ? '<button type="button" data-lupa-ant aria-label="Foto anterior">' + ic('chevron_left') + '</button>' +
        '<button type="button" data-lupa-sig aria-label="Foto siguiente">' + ic('chevron_right') + '</button>' : '') +
      '<p data-lupa-pie></p>';
    function mostrar() {
      velo.querySelector('img').src = fotos[i].url;
      velo.querySelector('img').alt = (titulo || 'Foto') + ' (' + (i + 1) + ' de ' + fotos.length + ')';
      velo.querySelector('[data-lupa-pie]').textContent = (i + 1) + ' de ' + fotos.length;
    }
    function cerrar() { velo.remove(); document.removeEventListener('keydown', teclas); }
    function mover(d) { i = (i + d + fotos.length) % fotos.length; mostrar(); }
    function teclas(ev) {
      if (ev.key === 'Escape') cerrar();
      if (ev.key === 'ArrowLeft') mover(-1);
      if (ev.key === 'ArrowRight') mover(1);
    }
    velo.addEventListener('click', function (ev) { if (ev.target === velo) cerrar(); });
    velo.querySelector('[data-lupa-cerrar]').addEventListener('click', cerrar);
    if (fotos.length > 1) {
      velo.querySelector('[data-lupa-ant]').addEventListener('click', function () { mover(-1); });
      velo.querySelector('[data-lupa-sig]').addEventListener('click', function () { mover(1); });
    }
    document.addEventListener('keydown', teclas);
    document.body.appendChild(velo);
    mostrar();
    velo.querySelector('[data-lupa-cerrar]').focus();
  }

  function galeriaHtml(p) {
    var fotos = imagenesDe(p);
    /* sin fotos subidas, la foto de la demo también se amplía */
    if (!fotos.length && UI.conFoto(p.img)) fotos = [{ url: UI.srcImg(p.img) }];
    if (!fotos.length) return UI.imgProducto(p, 'w-full h-[34svh] min-h-[180px] md:h-auto md:aspect-square object-contain');
    return '<div data-galeria>' +
      '<div data-zoom class="relative overflow-hidden rounded-lg bg-white border border-outline-variant h-[34svh] min-h-[180px] md:h-auto md:aspect-square">' +
        '<img data-foto-principal src="' + esc(fotos[0].url) + '" alt="' + esc(p.nombre) + '" class="w-full h-full object-contain"/>' +
        '<button type="button" data-ampliar class="absolute right-2 bottom-2 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-surface-container-lowest/95 border border-outline-variant font-label-sm text-label-sm text-on-surface shadow-sm" aria-label="Ver las fotos en grande">' +
        ic('zoom_in', 'text-[18px]') + 'Ampliar</button></div>' +
      (fotos.length > 1 ? '<div class="flex gap-2 mt-2 overflow-x-auto pb-1">' + fotos.map(function (f, i) {
        return '<button type="button" data-miniatura="' + i + '" aria-label="Foto ' + (i + 1) + ' de ' + fotos.length + '"' + (i === 0 ? ' aria-current="true"' : '') +
          ' class="shrink-0 w-16 h-16 rounded-lg border-2 ' + (i === 0 ? 'border-secondary' : 'border-outline-variant') + ' bg-white overflow-hidden">' +
          '<img src="' + esc(f.url) + '" alt="" loading="lazy" class="w-full h-full object-contain"/></button>';
      }).join('') + '</div>' : '') +
      '</div>';
  }

  function enlazarGaleria(raiz, p) {
    var g = raiz.querySelector('[data-galeria]');
    if (!g) return;
    var fotos = imagenesDe(p);
    var actual = 0;
    var zona = g.querySelector('[data-zoom]');
    var img = g.querySelector('[data-foto-principal]');
    g.querySelectorAll('[data-miniatura]').forEach(function (b) {
      b.addEventListener('click', function () {
        actual = parseInt(b.getAttribute('data-miniatura'), 10);
        img.src = fotos[actual].url;
        g.querySelectorAll('[data-miniatura]').forEach(function (o) {
          var es = o === b;
          o.classList.toggle('border-secondary', es);
          o.classList.toggle('border-outline-variant', !es);
          if (es) o.setAttribute('aria-current', 'true'); else o.removeAttribute('aria-current');
        });
      });
    });
    if (window.matchMedia && window.matchMedia('(hover: hover)').matches) {
      zona.addEventListener('mousemove', function (ev) {
        var r = zona.getBoundingClientRect();
        img.style.transformOrigin = ((ev.clientX - r.left) / r.width * 100) + '% ' + ((ev.clientY - r.top) / r.height * 100) + '%';
        img.style.transform = 'scale(2)';
      });
      zona.addEventListener('mouseleave', function () { img.style.transform = ''; });
    }
    zona.addEventListener('click', function () { abrirVisor(fotos, actual, p.nombre); });
  }

  /* ---------------------------------------------------------------------
     Búsqueda: parámetros, filtro local y resultados del servidor
     ------------------------------------------------------------------- */
  function norm(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /* De la URL: {texto, filtros, orden, pagina} (las claves de rym_buscar). */
  function parametros(q, fijos) {
    var f = {};
    var cat = q.get('cat'); if (cat) f.categoria = cat;
    var marcas = q.getAll('marca').filter(Boolean); if (marcas.length) f.marcas = marcas;
    var cond = q.getAll('cond').filter(Boolean); if (cond.length) f.condiciones = cond;
    var ciudades = q.getAll('ciudad').filter(Boolean); if (ciudades.length) f.ciudades = ciudades;
    if (q.get('disp') === '1') f.disponible = true;
    if (q.get('verif') === '1') f.verificados = true;
    if (/^[A-Za-z0-9-]{1,60}$/.test(q.get('vend') || '')) f.seller = q.get('vend');
    if (/^\d+(\.\d{1,2})?$/.test(q.get('pmin') || '')) f.precio_min = q.get('pmin');
    if (/^\d+(\.\d{1,2})?$/.test(q.get('pmax') || '')) f.precio_max = q.get('pmax');
    var at = {};
    q.forEach(function (v, k) { if (/^at_[a-z0-9_]+$/.test(k) && v) (at[k.slice(3)] = at[k.slice(3)] || []).push(v); });
    if (Object.keys(at).length) f.atributos = at;
    Object.keys(fijos || {}).forEach(function (k) { f[k] = fijos[k]; });
    var orden = q.get('orden') || 'relevancia';
    if (orden === 'rating') orden = 'relevancia';
    return { texto: (q.get('q') || '').trim(), filtros: f, orden: orden, pagina: Math.max(1, parseInt(q.get('pag'), 10) || 1) };
  }

  var TAM = 24;

  /* Filtro local (modo local, o vista previa mientras responde el servidor). */
  function buscarLocal(o) {
    var f = o.filtros;
    var texto = norm(o.texto);
    var base = RYM.catalogoPublico().filter(function (p) {
      if (f.seller && p.sellerId !== f.seller) return false;
      if (texto && norm(p.nombre + ' ' + p.marca + ' ' + p.sku).indexOf(texto) < 0) return false;
      return true;
    });
    var enCat = base.filter(function (p) { return enCategoria(p, f.categoria); });
    var lista = enCat.filter(function (p) {
      var s = RYM.seller(p.sellerId);
      if (f.marcas && f.marcas.map(norm).indexOf(norm(p.marca)) < 0) return false;
      if (f.condiciones && f.condiciones.indexOf(p.condicion || 'nuevo') < 0) return false;
      if (f.ciudades && f.ciudades.map(norm).indexOf(norm(s.ciudad)) < 0) return false;
      if (f.disponible && disponible(p) <= 0) return false;
      if (f.verificados && !s.kycVerificado) return false;
      if (f.precio_min && p.precioUsd < +f.precio_min) return false;
      if (f.precio_max && p.precioUsd > +f.precio_max) return false;
      if (f.atributos && Object.keys(f.atributos).some(function (k) {
        return f.atributos[k].map(norm).indexOf(norm((p.atributos || {})[k])) < 0;
      })) return false;
      return true;
    });
    var u = {};
    if (o.orden === 'vendidos') masVendidos().forEach(function (p, i) { u[p.sku] = 1000 - i; });
    var familias = agruparFamilias(lista);
    if (o.orden === 'precio_asc') familias.sort(function (a, b) { return a.min - b.min; });
    if (o.orden === 'precio_desc') familias.sort(function (a, b) { return b.max - a.max; });
    if (o.orden === 'vendidos') familias.sort(function (a, b) { return (u[b.rep.sku] || 0) - (u[a.rep.sku] || 0); });
    function contar(arr, fn) {
      var m = {};
      arr.forEach(function (p) { var v = fn(p); if (v) m[v] = (m[v] || 0) + 1; });
      return Object.keys(m).map(function (k) { return { valor: k, n: m[k] }; }).sort(function (a, b) { return b.n - a.n || (a.valor < b.valor ? -1 : 1); });
    }
    var cats = {};
    base.forEach(function (p) {
      cats[raizDe(p.categoria)] = (cats[raizDe(p.categoria)] || 0) + 1;
      if (raizDe(p.categoria) !== p.categoria) cats[p.categoria] = (cats[p.categoria] || 0) + 1;
    });
    var precios = enCat.map(function (p) { return p.precioUsd; });
    return {
      local: true, total: familias.length, pagina: o.pagina, paginas: Math.max(1, Math.ceil(familias.length / TAM)),
      familias: familias.slice((o.pagina - 1) * TAM, o.pagina * TAM),
      facetas: {
        categorias: Object.keys(cats).map(function (k) { return { id: k, n: cats[k] }; }),
        marcas: contar(enCat, function (p) { return p.marca; }),
        condiciones: contar(enCat, function (p) { return p.condicion || 'nuevo'; }),
        ciudades: contar(enCat, function (p) { return RYM.seller(p.sellerId).ciudad; }),
        precio: precios.length ? { min: Math.min.apply(null, precios), max: Math.max.apply(null, precios) } : null,
        disponibles: enCat.filter(function (p) { return disponible(p) > 0; }).length,
        atributos: []
      }
    };
  }

  /* Resultados del servidor en caché (30 s) por consulta; mientras llegan,
     se pinta el filtro local y la vista se repinta al recibirlos. */
  var BUSQUEDAS = {};
  function claveBusqueda(o) { return JSON.stringify([o.texto, o.filtros, o.orden, o.pagina]); }
  function enCache(o) {
    var c = BUSQUEDAS[claveBusqueda(o)];
    return c && Date.now() - c.t < 30000 ? c : null;
  }
  function buscarServidor(o) {
    var clave = claveBusqueda(o);
    if (BUSQUEDAS[clave] && BUSQUEDAS[clave].enCurso) return;
    BUSQUEDAS[clave] = { enCurso: true, t: Date.now() };
    RYM.apiPublica('rym_buscar', { p_texto: o.texto || null, p_filtros: o.filtros, p_orden: o.orden, p_pagina: o.pagina }).then(function (r) {
      BUSQUEDAS[clave] = { t: Date.now(), r: r };
    }, function (e) {
      BUSQUEDAS[clave] = { t: Date.now(), error: UI.mensajeError(e) };
    }).then(function () { RYM._avisar('propio'); });
  }

  /* Un resultado del servidor como producto (con lo que ya hay en caché). */
  function productoDe(r) {
    var p = RYM.producto(r.sku);
    if (p && p.estado === 'publicado') return p;
    return { sku: r.sku, nombre: r.nombre, marca: r.marca, categoria: r.categoria, sellerId: r.seller_id, precioUsd: Number(r.precio_usd),
      stockFis: r.disponible, stockRes: 0, img: r.img, imagen: r.imagen ? (String((window.RYM_CONFIG || {}).supabaseUrl || '').replace(/\/+$/, '') + r.imagen) : null,
      imagenes: [], condicion: r.condicion, estado: 'publicado', resenas: 0 };
  }

  /* Rangos de precio a un toque (los de la tira del teléfono y la columna del
     escritorio), pensados para lo que cuesta hoy el catálogo. */
  var RANGOS = [[null, 5], [5, 15], [15, 50], [50, null]];
  function nombreRango(r) {
    return r[0] == null ? 'Hasta $' + r[1] : r[1] == null ? 'Más de $' + r[0] : '$' + r[0] + ' a $' + r[1];
  }

  /* El bloque de resultados con filtros (resultados y tienda del seller). */
  function bloqueBusqueda(q, opciones) {
    opciones = opciones || {};
    var o = parametros(q, opciones.fijos);
    var datos, buscando = false, aviso = '';
    if (remoto()) {
      var c = enCache(o);
      if (c && c.r) {
        var r = c.r;
        datos = { total: r.total, pagina: r.pagina, paginas: r.paginas, aproximado: r.aproximado, facetas: r.facetas || {},
          familias: (r.resultados || []).map(function (x) {
            var p = productoDe(x);
            return { rep: p, min: Number(x.precio_min), max: Number(x.precio_max), miembros: new Array(x.variantes || 1) };
          }) };
      } else {
        datos = buscarLocal(o);
        if (c && c.error) aviso = 'No pudimos buscar en el servidor (' + c.error + '): mostramos lo que ya estaba cargado.';
        else buscando = true;
      }
    } else {
      datos = buscarLocal(o);
    }
    var base = opciones.base || 'app/tienda/resultados.html';
    function url(cambios, quitar) {
      var u = new URLSearchParams(location.search);
      (quitar || []).forEach(function (k) { u.delete(k); });
      Object.keys(cambios || {}).forEach(function (k) {
        if (cambios[k] === null) u.delete(k); else u.set(k, cambios[k]);
      });
      if (!cambios || !('pag' in cambios)) u.delete('pag');
      return '?' + u.toString();
    }
    function alternar(k, v) {
      var u = new URLSearchParams(location.search);
      var vals = u.getAll(k);
      u.delete(k);
      if (vals.indexOf(v) >= 0) vals.filter(function (x) { return x !== v; }).forEach(function (x) { u.append(k, x); });
      else vals.concat([v]).forEach(function (x) { u.append(k, x); });
      u.delete('pag');
      return '?' + u.toString();
    }
    function chipOrden(id, nombre) { return UI.chip(nombre, url({ orden: id }), o.orden === id); }
    /* (min-h-[32px]: 44 px con el dedo, ver rym.css) */
    function opcion(activa, enlace, texto, n) {
      return '<a class="flex items-center gap-2 min-h-[32px] py-1 font-body-sm text-body-sm ' + (activa ? 'text-secondary font-semibold' : 'text-on-surface hover:text-secondary') +
        '" href="' + enlace + '"' + (activa ? ' aria-current="true"' : '') + '>' + ic(activa ? 'check_box' : 'check_box_outline_blank', 'text-[18px]') + '<span class="flex-1 min-w-0">' + esc(texto) + '</span>' +
        (n != null ? '<span class="text-on-surface-variant">' + n + '</span>' : '') + '</a>';
    }
    /* Los filtros elegidos, cada uno con el enlace que lo quita (chips bajo
       el título y contador en «Filtros»); la búsqueda escrita no cuenta. */
    var activos = [];
    function activo(texto, enlace) { activos.push({ texto: texto, enlace: enlace }); }
    if (o.filtros.categoria && !opciones.sinCategorias) activo(nombreCategoria(o.filtros.categoria), url({ cat: null }));
    (o.filtros.marcas || []).forEach(function (v) { activo(v, alternar('marca', v)); });
    (o.filtros.condiciones || []).forEach(function (v) { activo(CONDICION[v] || v, alternar('cond', v)); });
    Object.keys(o.filtros.atributos || {}).forEach(function (k) {
      o.filtros.atributos[k].forEach(function (v) { activo(v, alternar('at_' + k, v)); });
    });
    (o.filtros.ciudades || []).forEach(function (v) { activo(v, alternar('ciudad', v)); });
    if (o.filtros.seller && !(opciones.fijos && opciones.fijos.seller)) {
      var vendElegido = (RYM.estado.sellers || []).find(function (x) { return x.id === o.filtros.seller; });
      activo(vendElegido ? vendElegido.nombre : 'Vendedor', url({ vend: null }));
    }
    if (o.filtros.disponible) activo('En stock', url({ disp: null }));
    if (o.filtros.verificados) activo('Vendedores verificados', url({ verif: null }));
    if (o.filtros.precio_min || o.filtros.precio_max) {
      activo('Precio ' + (o.filtros.precio_min ? 'desde $' + o.filtros.precio_min : '') + (o.filtros.precio_min && o.filtros.precio_max ? ' ' : '') +
        (o.filtros.precio_max ? 'hasta $' + o.filtros.precio_max : ''), url({ pmin: null, pmax: null }));
    }
    /* sin filtros: la misma búsqueda (y el mismo comercio) */
    var conservar = ['q', 'id'].filter(function (k) { return q.get(k); }).map(function (k) { return k + '=' + encodeURIComponent(q.get(k)); });
    var sinFiltros = base.split('?')[0] + (conservar.length ? '?' + conservar.join('&') : '');
    var fa = datos.facetas || {};
    var catActual = o.filtros.categoria || '';
    var catsN = {};
    (fa.categorias || []).forEach(function (c) { catsN[c.id] = c.n; });
    /* Cuántos productos tiene cada rango de precio. El servidor no los
       cuenta: se cuentan aquí con el catálogo cargado, y solo si ese filtro
       local da lo mismo que él (si no, el rango sale sin número: nunca uno
       inventado). */
    var fijarCuentas = !remoto() || buscarLocal(o).total === datos.total;
    var rangos = RANGOS.map(function (g) {
      var f = {};
      Object.keys(o.filtros).forEach(function (k) { if (k !== 'precio_min' && k !== 'precio_max') f[k] = o.filtros[k]; });
      if (g[0] != null) f.precio_min = String(g[0]);
      if (g[1] != null) f.precio_max = String(g[1]);
      var act = String(o.filtros.precio_min || '') === String(g[0] == null ? '' : g[0]) && String(o.filtros.precio_max || '') === String(g[1] == null ? '' : g[1]);
      return { nombre: nombreRango(g), activo: act, n: fijarCuentas ? buscarLocal({ texto: o.texto, filtros: f, orden: 'relevancia', pagina: 1 }).total : null,
        enlace: act ? url({ pmin: null, pmax: null }) : url({ pmin: g[0] == null ? null : String(g[0]), pmax: g[1] == null ? null : String(g[1]) }) };
    }).filter(function (g) { return g.activo || g.n !== 0; });
    if (rangos.length < 2 && !rangos.some(function (g) { return g.activo; })) rangos = [];
    var filtros = '';
    if (opciones.tienda) {
      /* la tienda del concepto: «Filtrar por categoría» con mosaicos grandes y chevrón */
      var raizT = catActual ? raizDe(catActual) : '';
      filtros += '<div data-filtro-categorias class="mb-4">' +
        (catActual ? '<a class="inline-flex items-center gap-1 min-h-[44px] mb-1 font-label-md text-label-md font-bold text-primary hover:underline" href="' + url({ cat: null }) + '">' +
          ic('arrow_back', 'text-[18px]') + 'Todas las categorías</a>' : '') +
        '<ul class="space-y-2">' + raices().filter(function (c) { return catsN[c.id] || c.id === raizT; }).map(function (c) {
          var act = catActual === c.id;
          var subs = c.id === raizT ? hijas(c.id).filter(function (h) { return catsN[h.id] || h.id === catActual; }) : [];
          return '<li><a class="flex items-center gap-3 min-h-[52px] px-3 rounded-btn bg-surface-container-lowest shadow-nivel-1 text-[17px] leading-tight font-bold ' +
              (act ? 'ring-2 ring-primary text-primary' : 'text-on-surface hover:text-primary') + '"' + (act ? ' aria-current="true"' : '') + ' href="' +
              url({ cat: c.id }, Array.from(q.keys()).filter(function (k) { return /^at_/.test(k); })) + '">' +
              ic(c.icono || 'category', 'text-[26px] text-primary shrink-0') + '<span class="flex-1 min-w-0">' + esc(c.nombre) + '</span>' +
              '<span class="font-body-sm text-body-sm text-on-surface-variant">' + (catsN[c.id] || 0) + '</span>' + ic('chevron_right', 'text-[22px] text-primary shrink-0') + '</a>' +
            (subs.length ? '<ul class="mt-1 ml-4 space-y-0.5">' + subs.map(function (h) {
              var actH = catActual === h.id;
              return '<li><a class="flex items-center gap-2 min-h-[44px] px-3 rounded-btn font-body-md text-body-md ' + (actH ? 'text-primary font-bold' : 'text-on-surface hover:text-primary') + '"' +
                (actH ? ' aria-current="true"' : '') + ' href="' + url({ cat: h.id }, Array.from(q.keys()).filter(function (k) { return /^at_/.test(k); })) + '">' +
                '<span class="flex-1 min-w-0">' + esc(h.nombre) + '</span><span class="font-body-sm text-body-sm text-on-surface-variant">' + (catsN[h.id] || 0) + '</span></a></li>';
            }).join('') + '</ul>' : '') + '</li>';
        }).join('') + '</ul></div>';
    } else if (!opciones.sinCategorias) {
      var raizActual = catActual ? raizDe(catActual) : '';
      var claseCat = 'flex items-center gap-1 min-h-[32px] py-1 font-body-sm text-body-sm ';
      filtros += '<div class="mb-4"><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Categoría</p>' +
        (catActual ? '<a class="' + claseCat + 'text-secondary hover:underline" href="' + url({ cat: null }) + '">' + ic('arrow_back', 'text-[16px]') + 'Todas</a>' : '') +
        raices().filter(function (c) { return catsN[c.id] || c.id === raizActual; }).map(function (c) {
          var subs = c.id === raizActual ? hijas(c.id).filter(function (h) { return catsN[h.id] || h.id === catActual; }) : [];
          return '<a class="' + claseCat + (catActual === c.id ? 'text-secondary font-semibold' : 'text-on-surface hover:text-secondary') + '" href="' +
            url({ cat: c.id }, Array.from(q.keys()).filter(function (k) { return /^at_/.test(k); })) + '"><span class="flex-1 min-w-0">' + esc(c.nombre) + '</span>' +
            '<span class="text-on-surface-variant">' + (catsN[c.id] || 0) + '</span></a>' +
            subs.map(function (h) {
              return '<a class="' + claseCat + 'pl-4 ' + (catActual === h.id ? 'text-secondary font-semibold' : 'text-on-surface hover:text-secondary') + '" href="' +
                url({ cat: h.id }, Array.from(q.keys()).filter(function (k) { return /^at_/.test(k); })) + '"><span class="flex-1 min-w-0">' + esc(h.nombre) + '</span>' +
                '<span class="text-on-surface-variant">' + (catsN[h.id] || 0) + '</span></a>';
            }).join('');
        }).join('') + '</div>';
    }
    /* en la tienda, el resto de los filtros va plegado bajo «Más filtros» */
    var filtrosCat = filtros;
    filtros = '';
    if ((fa.marcas || []).length) {
      filtros += '<div class="mb-4"><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Marca</p>' +
        fa.marcas.slice(0, 12).map(function (m) { return opcion((o.filtros.marcas || []).indexOf(m.valor) >= 0, alternar('marca', m.valor), m.valor, m.n); }).join('') + '</div>';
    }
    if ((fa.condiciones || []).length > 1 || o.filtros.condiciones) {
      filtros += '<div class="mb-4"><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Condición</p>' +
        (fa.condiciones || []).map(function (c) { return opcion((o.filtros.condiciones || []).indexOf(c.valor) >= 0, alternar('cond', c.valor), CONDICION[c.valor] || c.valor, c.n); }).join('') + '</div>';
    }
    (fa.atributos || []).forEach(function (a) {
      filtros += '<div class="mb-4"><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">' + esc(a.nombre) + '</p>' +
        (a.valores || []).slice(0, 12).map(function (v) {
          var elegidos = (o.filtros.atributos || {})[a.clave] || [];
          return opcion(elegidos.indexOf(v.valor) >= 0, alternar('at_' + a.clave, v.valor), v.valor + (a.unidad ? ' ' + a.unidad : ''), v.n);
        }).join('') + '</div>';
    });
    if (!opciones.fijos || !opciones.fijos.seller) {
      if ((fa.ciudades || []).length > 1 || o.filtros.ciudades) {
        filtros += '<div class="mb-4"><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Ciudad del vendedor</p>' +
          (fa.ciudades || []).map(function (c) { return opcion((o.filtros.ciudades || []).indexOf(c.valor) >= 0, alternar('ciudad', c.valor), c.valor, c.n); }).join('') + '</div>';
      }
    }
    filtros += '<div class="mb-4"><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Disponibilidad</p>' +
      opcion(!!o.filtros.disponible, url({ disp: o.filtros.disponible ? null : '1' }), 'En stock', fa.disponibles) +
      (remoto() && (!opciones.fijos || !opciones.fijos.seller) ? opcion(!!o.filtros.verificados, url({ verif: o.filtros.verificados ? null : '1' }), 'Vendedores verificados por Rico y Más') : '') + '</div>';
    /* (el bloque de filtros va dos veces —teléfono y escritorio—: etiquetas que envuelven el campo, sin id) */
    filtros += '<form data-precio-filtro class="mb-2"><p class="font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Precio (USD)</p>' +
      rangos.map(function (g) { return opcion(g.activo, g.enlace, g.nombre, g.n); }).join('') +
      '<div class="grid grid-cols-[1fr_1fr_auto] items-end gap-2">' +
      '<label class="block min-w-0"><span class="block font-body-sm text-body-sm text-on-surface-variant mb-0.5">Desde</span>' +
        '<input name="pmin" inputmode="decimal" value="' + esc(o.filtros.precio_min || '') + '" placeholder="' + esc(fa.precio && fa.precio.min != null ? Math.floor(fa.precio.min) : 'mín.') + '" class="w-full min-w-0 h-9 px-2 rounded-btn border border-outline-variant bg-surface-container-low font-body-sm text-body-sm"/></label>' +
      '<label class="block min-w-0"><span class="block font-body-sm text-body-sm text-on-surface-variant mb-0.5">Hasta</span>' +
        '<input name="pmax" inputmode="decimal" value="' + esc(o.filtros.precio_max || '') + '" placeholder="' + esc(fa.precio && fa.precio.max != null ? Math.ceil(fa.precio.max) : 'máx.') + '" class="w-full min-w-0 h-9 px-2 rounded-btn border border-outline-variant bg-surface-container-low font-body-sm text-body-sm"/></label>' +
      '<button class="h-9 min-w-[44px] px-3 rounded-btn bg-secondary text-on-secondary font-label-md text-label-md" aria-label="Filtrar por precio">Ir</button></div></form>';
    /* Vendedor: los comercios aprobados (sin comercio fijo, como en su tienda) */
    var vendedores = (RYM.estado.sellers || []).filter(function (x) { return x.estado === 'aprobado'; });
    if ((!opciones.fijos || !opciones.fijos.seller) && vendedores.length > 1) {
      filtros += '<label class="block mt-4 mb-2"><span class="block font-label-caps text-label-caps uppercase text-on-surface-variant mb-1">Vendedor</span>' +
        '<select data-filtro-vendedor class="w-full h-11 px-3 rounded-btn border border-outline-variant bg-surface-container-lowest font-body-sm text-body-sm">' +
        '<option value="">Todos</option>' + vendedores.map(function (x) {
          return '<option value="' + esc(x.id) + '"' + (o.filtros.seller === x.id ? ' selected' : '') + '>' + esc(x.nombre) + '</option>';
        }).join('') + '</select></label>';
    }
    filtros = opciones.tienda
      ? filtrosCat + '<details data-mas-filtros class="rounded-btn"' + (activos.some(function (a) { return a.texto !== nombreCategoria(catActual); }) ? ' open' : '') + '>' +
          '<summary class="flex items-center gap-2 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden font-label-md text-label-md font-bold text-primary">' +
          ic('tune', 'text-[20px]') + 'Más filtros</summary><div class="pt-2">' + filtros + '</div></details>'
      : filtrosCat + filtros;
    if (activos.length) {
      filtros += '<a data-limpiar-filtros class="mt-3 inline-flex items-center gap-1.5 min-h-[44px] font-label-md text-label-md font-bold text-primary hover:underline" href="' + href(sinFiltros) + '">' +
        ic('restart_alt', 'text-[20px]') + 'Limpiar filtros</a>';
    }

    /* lo que no llega a la ubicación no se muestra (se puede ver igual) */
    var UB = RYM.ubicacion, verNo = !!(UB && UB.verNoLlegan()), noLlegan = 0;
    var familiasVer = datos.familias.filter(function (f) {
      if (UB && UB.noLlega(f.rep)) { noLlegan++; return verNo; }
      return true;
    });
    var tarjetas = familiasVer.map(function (f) {
      return tarjeta(f.rep, { min: f.min, max: f.max, variantes: f.miembros.length });
    });
    var avisoNoLlegan = noLlegan ? '<p data-ocultos-no-llegan class="flex flex-wrap items-center gap-x-3 gap-y-1 mb-4 px-3 py-2 rounded-btn bg-marfil font-body-sm text-body-sm text-on-surface">' +
      ic('location_off', 'text-[18px] text-primary') + '<span>' + (verNo ? 'Ves también ' : '') + noLlegan + (noLlegan === 1 ? ' producto' : ' productos') + ' de esta lista ' +
        (noLlegan === 1 ? 'no llega' : 'no llegan') + ' a <strong>' + esc(UB.municipio().nombre) + '</strong>' + (verNo ? '.' : ': no ' + (noLlegan === 1 ? 'lo' : 'los') + ' mostramos.') + '</span>' +
      '<button type="button" data-ver-no-llegan="' + (verNo ? '0' : '1') + '" class="rym-tocable font-label-md text-label-md text-secondary hover:underline">' + (verNo ? 'Ocultarlos' : 'Verlos igual') + '</button>' +
      '<button type="button" data-ubicacion-abrir class="rym-tocable font-label-md text-label-md text-secondary hover:underline">Cambiar ubicación</button></p>' : '';
    function numeros(actual, total) {
      var n = [], i;
      for (i = 1; i <= total; i++) if (i === 1 || i === total || Math.abs(i - actual) <= 1) n.push(i);
      return n.reduce(function (r, x, k) { if (k && x - n[k - 1] > 1) r.push('…'); r.push(x); return r; }, []);
    }
    var claseFlecha = 'inline-flex items-center justify-center w-11 h-11 rounded-btn bg-marfil text-primary hover:bg-primary/10';
    var paginacion = datos.paginas > 1 ? '<nav data-paginacion class="flex flex-wrap items-center justify-center gap-2 mt-6" aria-label="Páginas">' +
      (datos.pagina > 1 ? '<a class="' + claseFlecha + '" href="' + url({ pag: String(datos.pagina - 1) }) + '" aria-label="Página anterior">' + ic('chevron_left', 'text-[22px]') + '</a>' : '') +
      numeros(datos.pagina, datos.paginas).map(function (x) {
        if (x === '…') return '<span class="px-1 text-on-surface-variant">…</span>';
        return x === datos.pagina
          ? '<span aria-current="page" class="inline-flex items-center justify-center w-11 h-11 rounded-btn bg-primary text-on-primary font-label-md text-label-md font-bold">' + x + '</span>'
          : '<a class="inline-flex items-center justify-center w-11 h-11 rounded-btn bg-marfil text-on-surface font-label-md text-label-md font-bold hover:bg-primary/10" href="' + url({ pag: String(x) }) + '" aria-label="Página ' + x + '">' + x + '</a>';
      }).join('') +
      (datos.pagina < datos.paginas ? '<a class="' + claseFlecha + '" href="' + url({ pag: String(datos.pagina + 1) }) + '" aria-label="Página siguiente">' + ic('chevron_right', 'text-[22px]') + '</a>' : '') +
      '</nav>' : '';
    /* Teléfono: los filtros que más se usan, a la vista y con su número (la
       categoría y el precio). Los demás siguen en «Filtros». */
    function tira(nombre, atributo, lista) {
      return lista.length < 2 ? '' : '<div class="rym-tira gap-2 -mx-4 px-4 mb-2" role="group" aria-label="' + nombre + '" ' + atributo + '>' + lista.map(function (x) {
        return '<a class="rym-chip border font-label-md text-[14px] font-semibold ' + (x.activo ? 'bg-primary border-primary text-on-primary' : 'bg-white border-primary/40 text-primary') + '" href="' + esc(x.enlace) + '"' +
          (x.activo ? ' aria-current="true"' : '') + '>' + esc(x.nombre) + (x.n != null ? '<span class="font-normal">· ' + x.n + '</span>' : '') + '</a>';
      }).join('') + '</div>';
    }
    var tiras = '';
    if (!opciones.tienda && !opciones.sinCategorias) {
      var sinAt = Array.from(q.keys()).filter(function (k) { return /^at_/.test(k); });
      var raizVe = catActual ? raizDe(catActual) : '';
      var hijasVe = raizVe ? hijas(raizVe).filter(function (h) { return catsN[h.id] || h.id === catActual; }) : [];
      var lista = [{ nombre: 'Todo', enlace: url({ cat: null }, sinAt), activo: !catActual }];
      (raizVe && hijasVe.length ? raices().filter(function (c) { return c.id === raizVe; }).concat(hijasVe) : raices()).forEach(function (c) {
        if (catsN[c.id] || c.id === catActual) lista.push({ nombre: c.nombre, enlace: url({ cat: c.id }, sinAt), activo: c.id === catActual, n: catsN[c.id] || 0 });
      });
      tiras = '<div data-filtros-vista class="lg:hidden mb-1">' + tira('Categoría', 'data-tira-categorias', lista) + tira('Precio', 'data-tira-precio', rangos) + '</div>';
    }
    /* los que ya se ven marcados en las tiras no se repiten debajo en el teléfono */
    var fueraDeTiras = tiras ? activos.filter(function (a) { return a.texto !== nombreCategoria(catActual) && !(/^Precio /.test(a.texto) && rangos.some(function (g) { return g.activo; })); }).length : activos.length;
    var chipsActivos = activos.length ? '<div data-filtros-activos class="' + (fueraDeTiras ? 'flex' : 'hidden lg:flex') + ' flex-wrap items-center gap-2 mb-4 rym-tira-movil" aria-label="Filtros aplicados">' +
      activos.map(function (a) {
        return '<a class="rym-chip bg-marfil text-primary font-label-md text-label-md font-bold" href="' + esc(a.enlace) + '"' +
          ' aria-label="Quitar el filtro ' + esc(a.texto) + '">' + esc(a.texto) + ic('close', 'text-[16px]') + '</a>';
      }).join('') +
      (activos.length > 1 ? UI.enlace('Quitar todos', href(sinFiltros)) : '') + '</div>' : '';
    var vacio = activos.length
      ? UI.enlace('Quitar los filtros', href(sinFiltros))
      : opciones.fijos && opciones.fijos.seller
        ? (q.get('q') ? UI.enlace('Ver todo su catálogo', href(base.split('?')[0] + '?id=' + encodeURIComponent(opciones.fijos.seller))) : '')
        : UI.enlace(q.get('q') ? 'Ver todo el catálogo' : 'Volver al inicio', href(q.get('q') ? 'app/tienda/resultados.html' : 'app/tienda/inicio.html'));
    return '<div data-busqueda="' + (remoto() ? (buscando ? 'local' : 'servidor') : 'local') + '"' + (buscando ? ' data-buscando' : '') + '>' +
      (opciones.encabezado ? opciones.encabezado(datos) : '') +
      (buscando ? '<p class="flex items-center gap-2 font-body-sm text-body-sm text-on-surface-variant mb-3">' + ic('sync', 'text-[18px]') + 'Buscando en todo el catálogo…</p>' : '') +
      (aviso ? '<p class="font-body-sm text-body-sm text-on-warning-container bg-warning-container rounded-btn px-3 py-2 mb-3">' + esc(aviso) + '</p>' : '') +
      (datos.aproximado ? '<p data-aproximado class="flex items-start gap-1.5 font-body-sm text-body-sm text-on-secondary-container bg-secondary-container rounded-btn px-3 py-2 mb-3">' +
        ic('info', 'text-[16px] mt-0.5') + 'No encontramos productos con todas las palabras: estos coinciden con parte de tu búsqueda.</p>' : '') +
      tiras + chipsActivos +
      '<div class="grid grid-cols-1 ' + (opciones.tienda ? 'lg:grid-cols-[272px_1fr]' : 'lg:grid-cols-[240px_1fr]') + ' gap-4 lg:gap-6 items-start">' +
        '<aside class="contents lg:block min-w-0">' +
          /* teléfono: «Filtros» (junto a «Ordenar por») abre esta hoja desde abajo */
          '<div id="rym-hoja-filtros" data-hoja-filtros hidden class="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="rym-hoja-filtros-t">' +
            '<div data-cerrar-filtros class="absolute inset-0 bg-carbon/50"></div>' +
            '<div class="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto overscroll-contain rounded-t-[24px] bg-surface-container-lowest shadow-nivel-3" style="padding-bottom: env(safe-area-inset-bottom)">' +
              '<div class="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 pt-2 pb-2 bg-surface-container-lowest border-b border-outline-variant">' +
                '<span class="absolute left-1/2 -translate-x-1/2 top-1.5 w-10 h-1 rounded-full bg-outline-variant" aria-hidden="true"></span>' +
                '<h2 id="rym-hoja-filtros-t" class="mt-2 font-headline-sm text-headline-sm font-bold text-primary">Filtrar productos</h2>' +
                '<button type="button" data-cerrar-filtros class="mt-2 inline-flex items-center justify-center w-11 h-11 rounded-full hover:bg-surface-container-low" aria-label="Cerrar los filtros">' + ic('close', 'text-[24px]') + '</button></div>' +
              '<div class="px-4 py-3">' + filtros + '</div>' +
              '<div class="sticky bottom-0 px-4 py-3 bg-surface-container-lowest border-t border-outline-variant"><button type="button" data-cerrar-filtros class="w-full min-h-[48px] rounded-full bg-primary text-on-primary font-label-md text-label-md font-bold">Ver ' +
                datos.total + ' producto' + (datos.total === 1 ? '' : 's') + '</button></div>' +
            '</div></div>' +
        '<div class="hidden lg:block rounded-card bg-marfil p-4"><h2 class="font-headline-sm text-headline-sm font-bold text-primary mb-3 pb-2 border-b border-primary/20">' +
          (opciones.tienda ? 'Filtrar por categoría' : 'Filtrar productos') + '</h2>' + filtros + '</div></aside>' +
        '<div class="min-w-0">' +
          '<div class="flex flex-wrap items-center justify-between ' + (opciones.tituloResultados ? '' : 'lg:justify-end ') + 'gap-x-3 gap-y-2 mb-3 lg:mb-4 min-w-0">' +
          (opciones.tituloResultados ? '<h2 class="basis-full lg:basis-auto font-titular font-extrabold text-[26px] sm:text-[32px] leading-tight text-primary">' + esc(opciones.tituloResultados) + '</h2>' : '') +
          '<button type="button" data-abrir-filtros aria-haspopup="dialog" aria-controls="rym-hoja-filtros" class="lg:hidden inline-flex items-center gap-2 min-h-[44px] px-4 rounded-btn border border-outline-variant bg-surface-container-lowest font-label-md text-label-md font-bold text-on-surface">' +
            ic('tune', 'text-[20px] text-primary') + 'Filtros' + (activos.length ? ' (' + activos.length + ')' : '') + '</button>' +
          '<label class="flex items-center gap-2 min-w-0 font-body-sm text-body-sm text-on-surface-variant"><span class="sr-only sm:not-sr-only">Ordenar por</span>' +
          '<select data-orden class="min-w-0 h-11 pl-3 pr-8 rounded-btn border border-outline-variant bg-surface-container-lowest font-label-md text-label-md text-on-surface">' +
          [['relevancia', q.get('q') ? 'Más relevantes' : 'Recomendados'], ['precio_asc', 'Menor precio'], ['precio_desc', 'Mayor precio'], ['novedades', 'Novedades'], ['vendidos', 'Más vendidos']].map(function (x) {
            return '<option value="' + x[0] + '"' + (o.orden === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
          }).join('') + '</select></label></div>' +
          avisoNoLlegan +
          (tarjetas.length ? grilla(tarjetas, opciones.tienda ? 'xl:grid-cols-3' : 'xl:grid-cols-4') + paginacion
            : noLlegan ? paginacion : UI.vacio('search_off', 'Sin resultados', opciones.vacio || (activos.length
                ? 'Ningún producto publicado coincide con la búsqueda y los filtros. Prueba quitando algún filtro.'
                : 'Ningún producto publicado coincide con la búsqueda. Prueba con otra palabra o revisa cómo se escribe.'), vacio)) +
        '</div></div></div>';
  }

  var hojaAbierta = false;
  function despuesBusqueda(raiz, q, fijos) {
    raiz.querySelectorAll('[data-ver-no-llegan]').forEach(function (b) {
      b.addEventListener('click', function () { RYM.ubicacion.verNoLlegan(b.getAttribute('data-ver-no-llegan') === '1'); RYM._avisar('propio'); });
    });
    var form = raiz.querySelector('[data-precio-filtro]');
    raiz.querySelectorAll('[data-precio-filtro]').forEach(function (fm) {
      fm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var u = new URLSearchParams(location.search);
        ['pmin', 'pmax'].forEach(function (k) {
          var v = fm.querySelector('[name=' + k + ']').value.replace(',', '.').trim();
          if (/^\d+(\.\d{1,2})?$/.test(v)) u.set(k, v); else u.delete(k);
        });
        u.delete('pag');
        location.search = u.toString();
      });
    });
    function ir(k, v) {
      var u = new URLSearchParams(location.search);
      if (v) u.set(k, v); else u.delete(k);
      u.delete('pag');
      location.search = u.toString();
    }
    var orden = raiz.querySelector('select[data-orden]');
    if (orden) orden.addEventListener('change', function () { ir('orden', orden.value === 'relevancia' ? '' : orden.value); });
    raiz.querySelectorAll('select[data-filtro-vendedor]').forEach(function (sel) {
      sel.addEventListener('change', function () { ir('vend', sel.value); });
    });
    var hoja = raiz.querySelector('[data-hoja-filtros]'), abrir = raiz.querySelector('[data-abrir-filtros]');
    if (hoja && abrir) {
      /* (un repintado por datos que llegan no la cierra: se recuerda abierta) */
      var cerrar = function () { hojaAbierta = false; hoja.hidden = true; document.body.style.overflow = ''; abrir.focus(); };
      var mostrar = function (enfocar) {
        hojaAbierta = true; hoja.hidden = false; document.body.style.overflow = 'hidden';
        var f = hoja.querySelector('h2'); if (f && enfocar) { f.setAttribute('tabindex', '-1'); f.focus(); }
      };
      abrir.addEventListener('click', function () { mostrar(true); });
      /* un filtro tocado dentro de la hoja recarga la página: se vuelve con
         la hoja abierta para seguir filtrando y ver «Ver N productos» */
      var CLAVE_HOJA = 'rym.filtros.abiertos';
      try {
        if (Date.now() - Number(sessionStorage.getItem(CLAVE_HOJA) || 0) < 15000) hojaAbierta = true;
        sessionStorage.removeItem(CLAVE_HOJA);
      } catch (e) { /* sin almacenamiento, se vuelve con la hoja cerrada */ }
      hoja.addEventListener('click', function (ev) {
        if (ev.target.closest && ev.target.closest('a[href]')) try { sessionStorage.setItem(CLAVE_HOJA, String(Date.now())); } catch (e) { /* igual */ }
      });
      if (hojaAbierta) mostrar(false);
      hoja.querySelectorAll('[data-cerrar-filtros]').forEach(function (b) { b.addEventListener('click', cerrar); });
      hoja.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') cerrar(); });
    }
    if (remoto() && raiz.querySelector('[data-buscando]')) buscarServidor(parametros(q, fijos));
    return form;
  }

  /* =====================================================================
     Inicio
     ===================================================================== */
  function mosaicoCategoria(enlace, icono, nombre, detalle) {
    return '<a class="flex flex-col items-center justify-center gap-2 text-center rounded-card border border-outline-variant bg-surface-container-lowest p-4 hover:border-secondary hover:shadow-nivel-2 transition" href="' +
      enlace + '">' +
      '<span class="inline-flex items-center justify-center w-12 h-12 rounded-full bg-secondary-container text-on-secondary-container">' + ic(icono, 'text-[24px]') + '</span>' +
      '<span class="font-label-md text-label-md text-on-surface">' + esc(nombre) + '</span>' +
      '<span class="font-body-sm text-body-sm text-on-surface-variant">' + esc(detalle) + '</span></a>';
  }
  /* Portada (pantalla 01 del concepto): héroe, barra de confianza, las 8
     categorías en círculos, las colecciones del equipo (o, sin servidor, los
     favoritos), la franja de combos, los más vendidos del municipio, la
     publicidad, los comercios y, al pie, anúnciate y las novedades. */
  function vInicio(q, s) {
    var cat = RYM.catalogoPublico();
    var CO = RYM.compra || null;
    var sellers = RYM.estado.sellers.filter(function (x) { return x.estado === 'aprobado'; });
    function titulo(t, extra) {
      return '<div class="flex flex-wrap items-end justify-between gap-2 mb-3"><h2 class="font-headline-md text-headline-md text-primary-container">' + esc(t) + '</h2>' + (extra || '') + '</div>';
    }
    var colecciones = APP.ganchos('inicio.colecciones', { sesion: s, catalogo: cat });
    /* sin servidor (modo local) no hay colecciones: los primeros del catálogo */
    if (!colecciones) {
      var favs = agruparFamilias(cat.filter(function (p) { return !(RYM.ubicacion && RYM.ubicacion.noLlega(p)); })).slice(0, 6);
      colecciones = favs.length ? '<section class="mb-8" data-favoritos-familia>' + titulo('Los favoritos de la familia',
        UI.enlace('Ver todos', href('app/tienda/resultados.html'))) + grilla(favs.map(tarjetaFamilia), 'lg:grid-cols-6') + '</section>' : '';
    }
    var circulos = CO ? CO.categoriasVisibles(CO.OCHO_INICIO) : raices().slice(0, 8);
    return '' +
    /* héroe: el carrusel de fotos (rym-mod-portada-tienda.js) */
    APP.ganchos('inicio.heroe', { sesion: s }) +
    /* barra de confianza */
    '<ul data-confianza class="grid grid-cols-3 gap-1 rounded-card bg-marfil px-2 py-2 mb-8 text-center">' +
      [['shopping_cart', 'Compra fácil', 'app/ayuda/comprar.html'], ['verified_user', 'Pago protegido', 'app/ayuda/compra-protegida.html'], ['local_shipping', 'Sigue tu pedido', 'app/ayuda/envios.html']].map(function (x, i) {
        return '<li class="' + (i ? 'border-l border-primary/30' : '') + '"><a class="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-h-[44px] px-1 font-label-md text-label-md font-bold text-on-surface hover:text-primary" href="' + href(x[2]) + '">' +
          ic(x[0], 'text-[26px] text-primary') + '<span>' + x[1] + '</span></a></li>';
      }).join('') + '</ul>' +
    /* categorías en círculos */
    (circulos.length ? '<section class="mb-8" aria-labelledby="t-compra-cat">' +
      '<div class="flex flex-wrap items-end justify-between gap-2 mb-3"><h2 id="t-compra-cat" class="font-headline-md text-headline-md text-primary-container">Compra por categoría</h2>' +
        UI.enlace('Ver todas', href('app/tienda/categorias.html')) + '</div>' +
      '<div class="grid grid-cols-4 ' + (CO ? CO.columnasCirculos(circulos.length) : 'lg:grid-cols-8') + ' gap-x-2 gap-y-4" data-circulos>' +
      circulos.map(function (c) {
        var destino = c.id === 'combos' ? 'app/tienda/combos.html' : 'app/tienda/resultados.html?cat=' + encodeURIComponent(c.id);
        return '<a data-circulo="' + esc(c.id) + '" class="group flex flex-col items-center gap-1.5 text-center" href="' + href(destino) + '">' +
          '<span class="inline-flex items-center justify-center w-[72px] h-[72px] sm:w-24 sm:h-24 lg:w-28 lg:h-28 rounded-full bg-marfil ring-2 ring-transparent group-hover:ring-primary transition overflow-hidden">' +
          '<img src="' + (CO ? CO.imgCategoria(c.id) : href('assets/img/producto-01.svg')) + '" alt="" loading="lazy" width="112" height="112" class="' + (CO && CO.fotoCategoria(c.id) ? 'w-full h-full object-cover' : 'w-[82%] h-[82%] object-contain') + '"/></span>' +
          '<span class="font-label-md text-[13px] sm:text-label-md font-bold text-on-surface group-hover:text-primary leading-tight">' + esc(c.nombre) + '</span></a>';
      }).join('') + '</div></section>' : '') +
    colecciones +
    /* franja de combos */
    '<a data-franja-combos class="group mb-8 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-card bg-primary text-on-primary px-5 py-3 sm:py-2 hover:bg-primary-container transition" href="' + href('app/tienda/combos.html') + '">' +
      '<img src="' + esc(UI.srcImg('categoria-combos')) + '" alt="" width="72" height="72" class="hidden sm:block w-[72px] h-[72px] rounded-full bg-marfil object-cover"/>' +
      '<span class="font-titular italic font-extrabold text-[24px] sm:text-[28px] leading-tight">Combos para compartir</span>' +
      '<span class="font-body-md text-body-md text-white/90 sm:border-l sm:border-white/40 sm:pl-5 flex-1 min-w-[200px]">Ahorra en tus productos favoritos para toda la familia.</span>' +
      '<span class="inline-flex items-center gap-1 min-h-[44px] px-5 rounded-full bg-white text-primary font-label-md text-label-md font-bold">Ver combos' + ic('chevron_right', 'text-[20px]') + '</span></a>' +
    /* los más vendidos del municipio, con «Añadir lo más vendido» */
    (CO ? CO.bloqueMasVendidos(6) : '') +
    APP.ganchos('inicio.banners-casa', { sesion: s }) +
    APP.ganchos('inicio.publicidad', { sesion: s }) +
    (sellers.length ? '<section id="tiendas" class="mb-8 scroll-mt-4">' + titulo('Comercios en Rico y Más') +
      '<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">' +
      sellers.map(function (x) {
        return '<a class="flex gap-3 rounded-card border border-outline-variant bg-surface-container-lowest p-4 hover:border-secondary hover:shadow-nivel-2 transition" href="' +
          href('app/tienda/seller.html?id=' + encodeURIComponent(x.id)) + '">' + logoSeller(x) +
          '<span class="min-w-0"><span class="block font-body-md text-body-md font-bold text-on-surface">' + esc(x.nombre) + '</span>' +
          '<span class="block font-body-sm text-body-sm text-on-surface-variant mb-1">' + esc(x.ciudad) + ' · ' + esc(antiguedad(x)) + '</span>' +
          insignia(x) +
          '<span class="block font-body-sm text-body-sm text-on-surface-variant mt-1.5 line-clamp-2">' + esc(x.descripcion) + '</span></span></a>';
      }).join('') + '</div></section>' : '') +
    /* anúnciate (pantalla 12) */
    '<section data-anunciate class="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card bg-marfil px-5 py-4">' +
      ic('storefront', 'text-[48px] text-primary') +
      '<div class="flex-1 min-w-[220px] sm:border-l sm:border-primary/30 sm:pl-6"><h2 class="font-headline-sm text-headline-sm font-bold text-primary">Haz crecer tu marca con nosotros</h2>' +
        '<p class="font-body-md text-body-md text-on-surface">Conecta tus productos con nuevos hogares.</p></div>' +
      '<a class="inline-flex items-center min-h-[44px] px-6 rounded-full border-2 border-primary text-primary font-label-md text-label-md font-bold hover:bg-primary/5" href="' + href('app/ayuda/vendedores.html') + '">Quiero anunciarme</a>' +
    '</section>' +
    /* novedades por correo (pantalla 12), con consentimiento expreso */
    '<section data-novedades-bloque class="rounded-card bg-primary text-on-primary px-5 py-5">' +
      '<form data-novedades class="flex flex-wrap items-center gap-x-6 gap-y-3" novalidate>' +
        '<h2 class="flex items-center gap-3 font-titular italic font-extrabold text-[24px] sm:text-[28px] leading-tight flex-1 min-w-[240px]">' + ic('mail', 'text-[36px] not-italic') + 'Las mejores novedades, directo a ti</h2>' +
        '<div class="flex flex-col gap-2 flex-1 min-w-[260px]">' +
          '<div class="flex gap-2"><label for="nov-correo" class="sr-only">Tu correo electrónico</label>' +
          '<input id="nov-correo" name="correo" type="email" autocomplete="email" required maxlength="120" placeholder="Tu correo electrónico" class="flex-1 min-w-0 min-h-[44px] rounded-full border-0 px-4 text-on-surface bg-white"/>' +
          '<button type="submit" class="min-h-[44px] px-5 rounded-full bg-marfil text-primary font-label-md text-label-md font-bold hover:bg-white">Suscribirme</button></div>' +
          '<label class="flex items-start gap-2 font-body-sm text-body-sm text-white"><input type="checkbox" name="acepta" required class="mt-0.5 w-5 h-5 shrink-0 accent-white"/>' +
          '<span>Acepto recibir por correo las novedades y ofertas de Rico y Más. Puedo darme de baja cuando quiera. <a class="underline font-semibold" href="' + href('app/ayuda/privacidad.html') + '">Privacidad</a></span></label>' +
        '</div></form></section>';
  }

  /* =====================================================================
     Resultados
     ===================================================================== */
  function vResultados(q) {
    var texto = (q.get('q') || '').trim();
    var cat = q.get('cat') || '';
    var marcas = q.getAll('marca').filter(Boolean);
    /* el título dice lo que se ve: «Bridgestone en Automotriz», «Bridgestone en todo el catálogo» */
    var titulo = texto ? 'Resultados para «' + texto + '»'
      : marcas.length ? marcas.join(', ') + ' en ' + (cat ? nombreCategoria(cat) : 'todo el catálogo')
      : cat ? nombreCategoria(cat) : 'Todo para tu casa';
    return bloqueBusqueda(q, {
      encabezado: function (d) {
        return '<nav aria-label="Ruta" class="font-body-sm text-body-sm text-on-surface-variant mb-1"><a class="text-primary font-semibold underline underline-offset-2" href="' + href('app/tienda/inicio.html') + '">Inicio</a> / ' +
          (texto || cat ? '<a class="underline underline-offset-2" href="' + href('app/tienda/resultados.html') + '">Catálogo</a>' : '<span>Catálogo</span>') + '</nav>' +
          '<div class="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 mb-3 lg:mb-4">' +
          '<h1 class="min-w-0 break-words font-titular italic font-extrabold text-[32px] sm:text-[44px] leading-tight text-primary">' + esc(titulo) + '</h1>' +
          '<span class="font-body-sm text-body-sm text-on-surface-variant">' + d.total + ' resultado' + (d.total === 1 ? '' : 's') + '</span></div>' +
          (cat && rutaCategoria(cat).length > 1 ? '<nav class="font-body-sm text-body-sm text-on-surface-variant -mt-2 mb-4"><a class="hover:text-secondary" href="' +
            href('app/tienda/resultados.html?cat=' + rutaCategoria(cat)[0].id) + '">' + esc(rutaCategoria(cat)[0].nombre) + '</a> › ' + esc(nombreCategoria(cat)) + '</nav>' : '');
      }
    });
  }
  function despuesResultados(raiz, q) { despuesBusqueda(raiz, q); }

  /* =====================================================================
     Detalle de producto
     ===================================================================== */
  function selectorVariantes(p) {
    var raiz = p.padreSku ? RYM.producto(p.padreSku) : p;
    var ejes = (raiz && raiz.variantesPor) || [];
    if (!ejes.length) return '';
    var familia = familiaDe(p);
    if (familia.length < 2) return '';
    var defs = atributosDe(p.categoria);
    var attrs = p.atributos || {};
    return '<div data-variantes class="mb-4">' + ejes.map(function (eje) {
      var def = defs.find(function (d) { return d.clave === eje; }) || { nombre: eje };
      var valores = [];
      familia.forEach(function (m) { var v = (m.atributos || {})[eje]; if (v && valores.indexOf(v) < 0) valores.push(v); });
      if (def.opciones && def.opciones.length) valores.sort(function (a, b) { return def.opciones.indexOf(a) - def.opciones.indexOf(b); });
      return '<div class="mb-3"><p class="font-body-sm text-body-sm text-on-surface mb-1.5">' + esc(def.nombre) + ': <strong>' + esc(attrs[eje] || '—') + '</strong></p>' +
        '<div class="flex flex-wrap gap-2">' + valores.map(function (v) {
          var destino = familia.find(function (m) {
            return (m.atributos || {})[eje] === v && ejes.every(function (e2) { return e2 === eje || (m.atributos || {})[e2] === attrs[e2]; });
          }) || familia.find(function (m) { return (m.atributos || {})[eje] === v; });
          var actual = attrs[eje] === v;
          var agotado = disponible(destino) <= 0;
          return '<a data-variante="' + esc(destino.sku) + '" href="' + href('app/tienda/producto.html?sku=' + encodeURIComponent(destino.sku)) + '"' +
            (actual ? ' aria-current="true"' : '') + ' title="' + (agotado ? 'Agotado' : esc(RYM.fmtUsd(destino.precioUsd))) + '"' +
            ' class="min-w-[44px] text-center px-3 py-1.5 rounded-btn border-2 font-label-md text-label-md ' +
            (actual ? 'border-secondary bg-secondary-container text-on-secondary-container' : 'border-outline-variant text-on-surface hover:border-secondary') +
            (agotado ? ' line-through opacity-60' : '') + '">' + esc(v) + (def.unidad ? ' ' + esc(def.unidad) : '') + '</a>';
        }).join('') + '</div></div>';
    }).join('') + '</div>';
  }

  function fichaTecnica(p) {
    var filas = [];
    atributosDe(p.categoria).forEach(function (a) {
      var v = (p.atributos || {})[a.clave];
      if (v) filas.push([a.nombre, v + (a.unidad ? ' ' + a.unidad : '')]);
    });
    Object.keys(p.specs || {}).forEach(function (k) {
      if (!filas.some(function (f) { return f[0] === k; })) filas.push([k, p.specs[k]]);
    });
    if (p.marca && !filas.some(function (f) { return f[0] === 'Marca'; })) filas.unshift(['Marca', p.marca]);
    filas.push(['Condición', CONDICION[p.condicion || 'nuevo']]);
    filas.push(['Código', p.sku]);
    if (p.garantiaMeses) filas.push(['Garantía', textoGarantia(p)]);
    if (p.origen) filas.push(['Origen', p.origen]);
    if (p.pesoKg) filas.push(['Peso', numero(p.pesoKg) + ' kg']);
    if (textoMedidas(p)) filas.push(['Medidas (largo × ancho × alto)', textoMedidas(p)]);
    if (remoto() && ivaPct() > 0) filas.push(['IVA', textoIva(p)]);
    return '<dl data-ficha class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 font-body-sm text-body-sm">' + filas.map(function (f) {
      return '<dt class="text-on-surface-variant">' + esc(f[0]) + '</dt><dd class="text-on-surface">' + esc(f[1]) + '</dd>';
    }).join('') + '</dl>' +
    (p.contenidoCaja ? '<h3 class="font-label-md text-label-md text-on-surface mt-4 mb-1">Contenido de la caja</h3>' +
      '<p class="font-body-sm text-body-sm text-on-surface whitespace-pre-line">' + esc(p.contenidoCaja) + '</p>' : '');
  }

  function avisoStock(p, s, disp) {
    if (s && s.rol !== 'comprador') return '';
    var html = '';
    var aStock = alertaDe(p.sku, 'stock');
    if (disp <= 0) {
      html += aStock
        ? '<p data-alerta-activa="stock" class="flex flex-wrap items-center gap-x-2 font-body-sm text-body-sm text-tertiary mb-2">' + ic('notifications_active', 'text-[18px]') +
          'Te avisaremos cuando vuelva. <button type="button" data-quitar-alerta="stock" class="rym-tocable px-1 text-secondary hover:underline">Quitar aviso</button></p>'
        : btn('Avisarme cuando vuelva', { attr: 'data-avisar', clase: 'w-full mb-2 min-h-[48px]', icono: 'notifications' });
    }
    return html;
  }
  /* El aviso de precio va abajo, lejos de los botones de comprar (los dos parecían lo mismo). */
  function avisoPrecio(p, s) {
    if (s && s.rol !== 'comprador') return '';
    var html = '';
    var aPrecio = alertaDe(p.sku, 'precio');
    if (remoto()) {
      html += aPrecio
        ? '<p data-alerta-activa="precio" class="flex flex-wrap items-center gap-x-2 font-body-sm text-body-sm text-tertiary">' + ic('trending_down', 'text-[18px]') +
          'Te avisaremos si baja de ' + esc(RYM.fmtUsd(aPrecio.precioRef)) + '. <button type="button" data-quitar-alerta="precio" class="rym-tocable px-1 text-secondary hover:underline">Quitar aviso</button></p>'
        : '<button type="button" data-alerta-precio class="inline-flex items-center gap-1.5 min-h-[44px] font-label-md text-label-md text-secondary hover:underline">' +
          ic('trending_down', 'text-[18px]') + 'Avísame si baja de precio</button>';
    }
    return html;
  }

  /* La cantidad elegida de cada producto en esta página y los atajos 1 · 2 · 4. */
  var CANT = {};
  var CLASE_ATAJO = 'inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-full border border-primary/40 bg-white text-primary font-label-md text-[17px] font-bold hover:bg-primary/5 ' +
    'aria-pressed:bg-primary aria-pressed:border-primary aria-pressed:text-on-primary';
  /* Agotado: se dice claro, se ofrece el aviso y lo que sí hay de lo mismo. */
  function agotadoHtml(p, s, disp) {
    /* lo mismo primero (otro arroz antes que unos frijoles) y luego lo de precio más cercano */
    var palabra = norm(p.nombre).split(' ')[0];
    function lejos(x) { return (norm(x.nombre).split(' ')[0] === palabra ? 0 : 10000) + Math.abs(x.precioUsd - p.precioUsd); }
    var otros = agruparFamilias(RYM.catalogoPublico().filter(function (x) {
      return x.sku !== p.sku && x.categoria === p.categoria && disponible(x) > 0 && !(RYM.ubicacion && RYM.ubicacion.noLlega(x));
    }).sort(function (a, b) { return lejos(a) - lejos(b); })).slice(0, 2);
    return '<div data-agotado class="mb-3 rounded-card border border-outline-variant p-3">' +
      '<p class="font-body-md text-body-md text-on-surface mb-2"><strong>Ahora mismo no nos queda.</strong> ' +
        (otros.length ? 'Puedes pedir que te avisemos o llevar algo parecido:' : 'Puedes pedir que te avisemos cuando vuelva.') + '</p>' +
      otros.map(function (f) {
        return '<a class="flex items-center gap-3 min-h-[56px] py-1 font-body-md text-body-md text-on-surface hover:underline" href="' + href('app/tienda/producto.html?sku=' + encodeURIComponent(f.rep.sku)) + '">' +
          '<span class="shrink-0 w-12 h-12 rounded-lg bg-white overflow-hidden">' + UI.imgProducto(f.rep, 'w-12 h-12 object-contain') + '</span>' +
          '<span class="flex-1 min-w-0">' + esc(f.rep.nombre) + '</span><strong class="text-primary rym-num">' + esc(RYM.fmtUsd(f.rep.precioUsd)) + '</strong></a>';
      }).join('') + (otros.length ? '<div class="h-2"></div>' : '') + avisoStock(p, s, disp) + '</div>';
  }

  function vProducto(q, s) {
    var p = RYM.producto(q.get('sku'));
    if (!p || !(p.estado === 'publicado')) {
      return UI.vacio('search_off', 'Producto no disponible',
        'Este producto no existe o su publicación está pausada. Debajo tienes alternativas del catálogo.',
        UI.enlace('Explorar el catálogo', href('app/tienda/resultados.html'), 'arrow_forward')) + alternativas(4);
    }
    var vend = RYM.seller(p.sellerId);
    var disp = disponible(p);
    var ruta = rutaCategoria(p.categoria);
    var raizCat = raizDe(p.categoria);
    var familia = familiaDe(p).map(function (x) { return x.sku; });
    var relacionados = agruparFamilias(RYM.catalogoPublico().filter(function (x) {
      return raizDe(x.categoria) === raizCat && familia.indexOf(x.sku) < 0;
    })).slice(0, 4);
    var ctx = { producto: p, seller: vend, sesion: s, disponible: disp };
    var galeria = APP.ganchos('producto.galeria', ctx);
    var variantes = selectorVariantes(p);

    var cont = contenidoTexto(p), ppu = precioPorUnidad(p);
    var tope = Math.max(1, Math.min(disp, p.topePedido || 10, 10));
    var topeFijo = p.topePedido > 0 && p.topePedido < 10 && disp >= p.topePedido;
    var cant0 = Math.max(1, Math.min(tope, CANT[p.sku] || 1));   /* lo elegido sobrevive a un repintado */
    /* solo lo que hay: sin marca no queda un punto suelto */
    var trae = !(p.comboContenido || []).length && RYM.compra && RYM.compra.esComboTienda(p) ? RYM.compra.loQueTrae(p) : [];
    var detalle = [cont, ppu, p.marca && p.marca !== vend.nombre ? p.marca : '', p.condicion && p.condicion !== 'nuevo' ? CONDICION[p.condicion] : ''].filter(Boolean).map(esc).join(' · ');
    var estrellas = estrellasReales(p.rating, p.resenas);
    var acordeon = function (id, titulo, cuerpo, abierto) {
      return '<details data-acordeon="' + id + '" class="group rounded-card bg-marfil"' + (abierto ? ' open' : '') + '>' +
        '<summary class="flex items-center justify-between gap-2 min-h-[48px] px-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden font-headline-sm text-[17px] font-bold text-on-surface">' +
        esc(titulo) + ic('expand_more', 'text-[22px] text-primary transition group-open:rotate-180') + '</summary>' +
        '<div class="px-4 pb-4">' + cuerpo + '</div></details>';
    };

    return '' +
    '<nav class="flex lg:flex-wrap items-center gap-x-1.5 min-w-0 font-body-sm text-body-sm text-on-surface-variant mb-2 lg:mb-3" aria-label="Ruta">' +
      '<a class="shrink-0 text-primary font-semibold hover:underline" href="' + href('app/tienda/inicio.html') + '">Inicio</a>' +
      (ruta.length ? '<span aria-hidden="true">/</span><a class="shrink-0 text-primary font-semibold hover:underline" href="' + href('app/tienda/resultados.html?cat=' + ruta[0].id) + '">' + esc(ruta[0].nombre) + '</a>' : '') +
      '<span aria-hidden="true">/</span><span class="min-w-0 truncate text-on-surface">' + esc(p.nombre) + '</span></nav>' +

    /* Galería a la izquierda; a la derecha, todo lo que decide la compra. En
       el teléfono, uno debajo del otro y medido para que la foto, el nombre,
       el precio y el botón quepan sin bajar (360 × 740 y 375 × 812). */
    '<div class="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-5 lg:gap-8 items-start">' +
      '<div class="relative min-w-0 rounded-card bg-marfil p-1.5 md:p-2">' + (galeria || galeriaHtml(p)) + corazon(p.sku, 'absolute top-2 right-2 md:top-4 md:right-4') + '</div>' +

      '<aside data-caja-compra class="min-w-0">' +
        '<h1 class="font-titular font-extrabold text-[28px] sm:text-[42px] leading-[1.05] text-primary mb-1 break-words">' + esc(p.nombre) + '</h1>' +
        (detalle ? '<p data-detalle class="font-body-md text-body-md text-on-surface mb-1">' + detalle + '</p>' : '') +
        (estrellas ? '<p class="flex items-center gap-2 mb-1 font-body-sm text-body-sm text-on-surface-variant">' + estrellas + '</p>' : '') +
        '<div class="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">' +
          '<span class="[&_span.font-headline-md]:text-[34px] sm:[&_span.font-headline-md]:text-[40px] [&_span.font-headline-md]:leading-tight">' + precioConAnterior(p, true) + '</span>' +
          '<span data-disponibilidad class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full font-label-md text-label-md font-bold ' +
            (disp > 3 ? 'bg-tertiary-container text-on-tertiary-container' : disp > 0 ? 'bg-warning-container text-on-warning-container' : 'bg-error-container text-on-error-container') + '">' +
            '<span class="w-2 h-2 rounded-full ' + (disp > 3 ? 'bg-tertiary' : disp > 0 ? 'bg-warning' : 'bg-error') + '" aria-hidden="true"></span>' +
            (disp > 3 ? 'Disponible' : disp > 1 ? 'Solo quedan ' + disp + ' unidades' : disp > 0 ? 'Solo queda 1' : 'Agotado') + '</span>' +
          etiquetas(p, true) + '</div>' +
        (variantes ? '<div class="my-3">' + variantes + '</div>' : '') +
        (disp > 0
          /* cuántos: los atajos 1 · 2 · 4 y, al lado, − y + */
          ? '<div class="flex items-center gap-2 mb-2" role="group" aria-label="Cantidad">' +
              [1, 2, 4].filter(function (n) { return n <= tope; }).map(function (n) {
                return '<button type="button" data-cant-atajo="' + n + '" aria-pressed="' + (n === cant0) + '" aria-label="' + n + (n === 1 ? ' unidad' : ' unidades') + '" class="' + CLASE_ATAJO + '">' + n + '</button>';
              }).join('') +
              '<div class="shrink-0 ml-auto sm:ml-2 inline-flex items-center rounded-btn border border-outline-variant bg-surface-container-lowest" data-cantidad>' +
                '<button type="button" data-cant-menos class="inline-flex items-center justify-center w-11 h-11 text-primary" aria-label="Uno menos">' + ic('remove', 'text-[22px]') + '</button>' +
                '<label class="sr-only" for="rym-cant">Cantidad</label>' +
                '<input id="rym-cant" data-cant type="number" inputmode="numeric" min="1" max="' + tope + '" value="' + cant0 + '" class="w-10 sm:w-12 h-11 px-0 text-center border-0 bg-transparent font-label-md text-[18px] font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"/>' +
                '<button type="button" data-cant-mas class="inline-flex items-center justify-center w-11 h-11 text-primary" aria-label="Uno más">' + ic('add', 'text-[22px]') + '</button></div>' +
            '</div>' +
            /* el máximo que puso el comercio (menos de los 10 de la casa) se dice siempre; el de la casa o las últimas que quedan, al llegar */
            '<p data-tope' + (topeFijo ? ' data-tope-fijo' : '') + ' class="font-body-sm text-body-sm text-on-surface-variant mb-2"' +
              (cant0 >= tope || topeFijo ? '' : ' hidden') + '>' +
              (disp < (p.topePedido || 10) ? (tope === 1 ? 'Es la última que queda.' : 'Son las últimas ' + tope + ' que quedan.') : 'Máximo ' + tope + ' por pedido.') + '</p>' +
            '<div class="flex flex-col sm:flex-row gap-2 mb-2">' +
              /* el total es un cartel: lo que se cobra lo calcula el servidor al cotizar */
              '<button type="button" data-agregar class="flex-1 min-w-0 inline-flex items-center justify-center gap-2 min-h-[50px] px-4 rounded-full bg-primary text-on-primary font-label-md text-[17px] font-bold whitespace-nowrap hover:bg-primary-container transition">' +
                ic('shopping_cart', 'text-[20px]') + '<span>Agregar <span class="sr-only">al carrito </span>· <span data-total-cartel class="rym-num">' + esc(RYM.fmtUsd(p.precioUsd * cant0)) + '</span></span></button>' +
              '<button type="button" data-comprar class="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 min-h-[50px] px-4 rounded-full border-2 border-primary text-primary bg-surface-container-lowest font-label-md text-[16px] font-bold whitespace-nowrap hover:bg-primary/5 transition">' +
                'Comprar ahora</button>' +
            '</div>' +
            '<p data-cant-voz role="status" class="sr-only"></p>' +
            '<p data-envio-gratis class="flex items-center gap-1.5 mb-3 font-body-sm text-body-sm text-on-surface" hidden></p>'
          : agotadoHtml(p, s, disp)) +
        /* la entrega (la promesa del gancho sube aquí); el lugar lo dice la cabecera */
        '<div data-entrega-ubicacion class="rounded-card bg-marfil px-4 py-3 mb-3"><div data-compra-arriba></div></div>' +
        '<div class="space-y-2">' +
          (p.esCombo && (p.comboContenido || []).length ? acordeon('contenido', 'Lo que trae este combo',
            '<ul data-combo-trae class="divide-y divide-outline-variant font-body-md text-body-md text-on-surface">' + p.comboContenido.map(function (x) {
              return '<li class="flex items-center gap-3 py-2"><span class="shrink-0 w-10 text-right font-data-mono text-data-mono font-bold text-primary">' + esc(String(x.cant)) + ' ×</span>' +
                '<a class="flex-1 min-w-0 min-h-[44px] inline-flex items-center hover:underline" href="' + href('app/tienda/producto.html?sku=' + encodeURIComponent(x.sku)) + '">' + esc(x.nombre) + '</a></li>';
            }).join('') + '</ul>', true) : '') +
          acordeon('descripcion', 'Descripción', '<p class="font-body-md text-body-md text-on-surface whitespace-pre-line break-words">' + esc(trae.length ? p.descripcion.replace(/\s*Trae:[^\n]*/, '').trim() : p.descripcion) + '</p>', true) +
          /* los combos que cuentan lo que traen en la descripción («Trae: a; b; c.»): en lista, no en un párrafo */
          (trae.length ? acordeon('contenido', 'Lo que trae (' + trae.length + ' cosas)', '<ul data-combo-trae class="sm:columns-2 gap-x-6 font-body-md text-body-md text-on-surface">' + trae.map(function (x) {
            return '<li class="flex items-start gap-2 py-1 break-inside-avoid">' + ic('check', 'text-[18px] text-primary shrink-0 mt-0.5') + '<span>' + esc(x.nombre) + '</span></li>';
          }).join('') + '</ul>', true) : '') +
          acordeon('caracteristicas', 'Características', fichaTecnica(p)) +
          acordeon('entrega', 'Entrega y devoluciones',
            '<ul class="space-y-2 font-body-sm text-body-sm text-on-surface">' +
            '<li class="flex items-start gap-2">' + ic('local_shipping', 'text-[18px] text-primary mt-0.5') + 'Entrega a domicilio en el municipio de tu familia, en la franja que elijas. Al entregar, el repartidor deja foto de la entrega.</li>' +
            '<li class="flex items-start gap-2">' + ic('undo', 'text-[18px] text-primary mt-0.5') + 'Devolución dentro de los ' + RYM.estado.config.ventanaReclamoDias + ' días posteriores a la entrega.</li>' +
            '<li class="flex items-start gap-2">' + ic('verified_user', 'text-[18px] text-primary mt-0.5') + 'Pago protegido: pagas en dólares y Rico y Más lo verifica antes de preparar tu pedido.</li></ul>' +
            '<p class="mt-2">' + UI.enlace('Cómo funcionan las entregas', href('app/ayuda/envios.html')) + '</p>') +
        '</div>' +
        /* quién vende, sin reseñas inventadas, y el aviso de precio */
        '<p class="flex flex-wrap items-center gap-x-3 mt-3 font-body-md text-body-md text-on-surface">' +
          '<span>Vendido por <strong>' + esc(vend.nombre) + '</strong></span>' + (insignia(vend) || '') +
          '<a data-vendido-por class="inline-flex items-center min-h-[44px] font-bold text-primary underline underline-offset-2" href="' + href('app/tienda/seller.html?id=' + encodeURIComponent(vend.id)) + '">Ver tienda</a>' +
          (estrellas ? '' : '<span class="font-body-sm text-body-sm text-on-surface-variant">Sin reseñas todavía</span>') + '</p>' +
        avisoPrecio(p, s) +
        /* Compra Protegida, compartir… (de los ganchos) */
        '<div data-compra-ganchos class="mt-1">' + APP.ganchos('producto.compra', ctx) + '</div>' +
      '</aside>' +
    '</div>' +

    APP.ganchos('producto.secciones', ctx) +

    /* sin el módulo de compra rápida, los de la misma categoría */
    (!RYM.compra && relacionados.length ? '<section class="mt-10"><div class="flex flex-wrap items-end justify-between gap-2 mb-4"><h2 class="font-headline-md text-headline-md text-primary-container">Relacionados en ' +
      esc(nombreCategoria(raizCat)) + '</h2></div>' +
      '<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">' + relacionados.map(tarjetaFamilia).join('') + '</div></section>' : '');
  }

  /* En el teléfono, cuando el botón de agregar sale de la pantalla, una barra
     fija sobre el menú de abajo con la cantidad y el mismo botón (como la del
     carrito). Se esconde al volver a verse el de verdad. */
  function barraCompra(raiz, boton, fijar, agregar) {
    raiz.insertAdjacentHTML('beforeend',
      '<div class="h-20 lg:hidden" aria-hidden="true"></div>' +
      '<div data-barra-compra hidden class="lg:hidden fixed inset-x-0 z-30 px-4 py-2 bg-surface-container-lowest border-t border-outline-variant shadow-nivel-3" style="bottom: calc(3.5rem + env(safe-area-inset-bottom))">' +
        '<div class="flex items-center gap-2 max-w-screen-sm mx-auto">' +
          '<div class="shrink-0 inline-flex items-center rounded-btn border border-outline-variant" role="group" aria-label="Cantidad">' +
            '<button type="button" data-barra-menos class="inline-flex items-center justify-center w-11 h-11 text-primary" aria-label="Uno menos">' + ic('remove', 'text-[22px]') + '</button>' +
            '<span data-barra-cant class="min-w-[1.5rem] text-center font-label-md text-[18px] font-bold">1</span>' +
            '<button type="button" data-barra-mas class="inline-flex items-center justify-center w-11 h-11 text-primary" aria-label="Uno más">' + ic('add', 'text-[22px]') + '</button></div>' +
          '<button type="button" data-barra-agregar class="flex-1 min-w-0 inline-flex items-center justify-center min-h-[48px] px-3 rounded-full bg-primary text-on-primary font-label-md text-[16px] font-bold whitespace-nowrap">' +
            '<span>Agregar <span class="sr-only">al carrito </span>· <span data-total-cartel class="rym-num"></span></span></button></div></div>');
    var barra = raiz.querySelector('[data-barra-compra]');
    var campo = raiz.querySelector('[data-cant]');
    var b = barra.querySelector('[data-barra-agregar]');
    barra.querySelector('[data-barra-menos]').addEventListener('click', function () { fijar(parseInt(campo.value, 10) - 1); });
    barra.querySelector('[data-barra-mas]').addEventListener('click', function () { fijar(parseInt(campo.value, 10) + 1); });
    b.addEventListener('click', function () { if (!boton.disabled) agregar(b); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) {
        var v = e[e.length - 1];
        /* solo al pasarlo hacia abajo (y si se puede comprar: lo que no llega apaga el botón) */
        barra.hidden = v.isIntersecting || v.boundingClientRect.top > 0 || boton.disabled;
      }).observe(boton);
    }
  }

  function despuesProducto(raiz, q, s) {
    var sku = q.get('sku');
    var p = RYM.producto(sku);
    if (p) enlazarGaleria(raiz, p);
    /* Lo que decide la compra va junto al precio (pausa de la categoría,
       ofertas y la promesa de entrega); lo demás de los ganchos, después de
       los botones. Se mueven los mismos nodos: quien los repinta los
       sigue encontrando por su atributo. */
    var arriba = raiz.querySelector('[data-compra-arriba]');
    var ganchos = raiz.querySelector('[data-compra-ganchos]');
    if (arriba && ganchos) {
      ganchos.querySelectorAll('[data-categoria-pausa], [data-oferta], [data-rym-envio-promesa]').forEach(function (n) { arriba.appendChild(n); });
    }
    var campo = raiz.querySelector('[data-cant]');
    /* La cantidad manda en un solo sitio: el campo, los atajos, la barra
       fija, el total de los botones y lo que falta para el envío gratis. */
    function fijar(n, callado) {
      if (!campo || !p) return;
      var max = parseInt(campo.max, 10) || 10;
      n = Math.max(1, Math.min(max, n || 1));
      campo.value = campo.defaultValue = String(n);
      CANT[sku] = n;
      var total = RYM.fmtUsd(p.precioUsd * n);
      raiz.querySelectorAll('[data-cant-atajo]').forEach(function (b) { b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-cant-atajo'), 10) === n)); });
      raiz.querySelectorAll('[data-total-cartel]').forEach(function (x) { x.textContent = total; });
      var enBarra = raiz.querySelector('[data-barra-cant]');
      if (enBarra) enBarra.textContent = String(n);
      var tope = raiz.querySelector('[data-tope]');
      if (tope) tope.hidden = n < max && !tope.hasAttribute('data-tope-fijo');
      var voz = raiz.querySelector('[data-cant-voz]');
      if (voz && !callado) voz.textContent = n + (n === 1 ? ' unidad' : ' unidades') + ', ' + total;
      var eg = raiz.querySelector('[data-envio-gratis]');
      if (eg) {
        var enCarrito = RYM.carrito().filter(function (i) { return i.sku !== sku; });
        var ya = RYM.carrito().find(function (i) { return i.sku === sku; });
        var g = RYM.ubicacion && RYM.ubicacion.envioGratis ? RYM.ubicacion.envioGratis(enCarrito.concat([{ sku: sku, cant: n + (ya ? ya.cant : 0) }])) : null;
        eg.hidden = !g;
        if (g) eg.innerHTML = ic('local_shipping', 'text-[18px] text-primary shrink-0') + '<span>' + (g.falta
          ? 'Con esto te faltan <strong class="rym-num">' + esc(RYM.fmtUsd(g.falta)) + '</strong> para el envío gratis.'
          : '<strong>Con esto el envío te sale gratis.</strong>') + '</span>';
      }
    }
    var menos = raiz.querySelector('[data-cant-menos]'), masUno = raiz.querySelector('[data-cant-mas]');
    if (menos) menos.addEventListener('click', function () { fijar(parseInt(campo.value, 10) - 1); });
    if (masUno) masUno.addEventListener('click', function () { fijar(parseInt(campo.value, 10) + 1); });
    if (campo) campo.addEventListener('change', function () { fijar(parseInt(campo.value, 10)); });
    raiz.querySelectorAll('[data-cant-atajo]').forEach(function (b) {
      b.addEventListener('click', function () { fijar(parseInt(b.getAttribute('data-cant-atajo'), 10)); });
    });
    function agregar(boton, cb) {
      var sel = raiz.querySelector('[data-cant]');
      var cant = sel ? Math.max(1, parseInt(sel.value, 10) || 1) : 1;
      UI.accion(boton, function () {
        delete CANT[sku];   /* agregado: la próxima vez se empieza en 1 */
        return Promise.resolve(RYM.carritoAgregar(sku, cant)).catch(function (e) { CANT[sku] = cant; throw e; });
      }, cb, 'No se pudo agregar');
    }
    function agregarYDecir(boton) {
      agregar(boton, function () {
        UI.toast('Agregado al carrito', RYM.producto(sku).nombre, 'shopping_cart', { accion: { texto: 'Ver carrito', href: href('app/tienda/carrito.html') } });
      });
    }
    var a = raiz.querySelector('[data-agregar]');
    if (a) a.addEventListener('click', function () { agregarYDecir(a); });
    if (a && p) barraCompra(raiz, a, fijar, agregarYDecir);
    /* viene del botón «Agregar al carrito» de su página (/comida/…/): se agrega
       una sola vez, por el mismo camino, y la dirección queda limpia (recargar o
       volver atrás no agrega otro) */
    if (/[?&]agregar=1(&|$)/.test(location.search) && history.replaceState) {
      history.replaceState(null, '', location.pathname + '?sku=' + encodeURIComponent(sku) + location.hash);
      if (a && !a.disabled) agregarYDecir(a);
    }
    fijar(campo ? parseInt(campo.value, 10) : 1, true);
    var c = raiz.querySelector('[data-comprar]');
    if (c) c.addEventListener('click', function () {
      agregar(c, function () {
        var ss = RYM.sesion();
        location.href = ss && ss.rol === 'comprador' ? href('app/tienda/checkout.html')
          : href('entrar.html') + '?volver=' + encodeURIComponent('app/tienda/checkout.html');
      });
    });
    function alerta(boton, tipo, activa, ok) {
      if (RYM.requiereServidor()) { UI.toast('Aviso no disponible', SIN_SERVIDOR, 'cloud_off'); return; }
      if (!RYM.sesion()) { irAlAcceso(); return; }
      UI.accion(boton, function () { return api('rym_alerta', { p_sku: sku, p_tipo: tipo, p_activa: activa }, true); }, function () {
        UI.toast(ok[0], ok[1], tipo === 'stock' ? 'notifications_active' : 'trending_down');
      }, 'No se pudo guardar el aviso');
    }
    var v = raiz.querySelector('[data-avisar]');
    if (v) v.addEventListener('click', function () {
      alerta(v, 'stock', true, ['Te avisaremos', 'Cuando vuelva a haber stock te llega el aviso a la campana (y por correo o WhatsApp, según tus preferencias de avisos).']);
    });
    var ap = raiz.querySelector('[data-alerta-precio]');
    if (ap) ap.addEventListener('click', function () {
      alerta(ap, 'precio', true, ['Te avisaremos', 'Si el precio baja de ' + RYM.fmtUsd(RYM.producto(sku).precioUsd) + ', te llega el aviso a la campana.']);
    });
    raiz.querySelectorAll('[data-quitar-alerta]').forEach(function (b) {
      b.addEventListener('click', function () {
        alerta(b, b.getAttribute('data-quitar-alerta'), false, ['Aviso quitado', RYM.producto(sku).nombre]);
      });
    });
  }

  /* =====================================================================
     Favoritos y avisos del comprador
     ===================================================================== */
  /* «2026-10-24 …» → «24/10/2026» */
  function fechaCorta(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }
  function vFavoritos(q, s) {
    var cab = '<div class="flex flex-wrap items-end justify-between gap-2 mb-4"><h1 class="font-headline-md text-headline-md text-primary-container">Favoritos y avisos</h1></div>';
    if (RYM.requiereServidor()) return cab + avisoServidor('Los favoritos y los avisos de stock y de precio se guardan en tu cuenta del servidor.');
    var favs = favoritos();
    var alertas = RYM.estado.alertas || [];
    return cab +
      '<section class="mb-8"><h2 class="font-headline-sm text-headline-sm text-primary-container mb-3">Guardados (' + favs.length + ')</h2>' +
      (favs.length ? grilla(favs.map(function (f) {
        var p = RYM.producto(f.sku);
        if (f.visible && p && p.estado === 'publicado') return tarjeta(p);
        return '<div class="relative rounded-card border border-outline-variant bg-surface-container-lowest p-3 opacity-80">' +
          UI.imgProducto({ sku: f.sku, nombre: f.nombre, img: f.img }) +
          '<p class="font-body-sm text-body-sm text-on-surface mt-2 line-clamp-2">' + esc(f.nombre) + '</p>' +
          '<p class="font-body-sm text-body-sm text-on-surface-variant">Ya no está disponible</p>' +
          '<button type="button" data-fav="' + esc(f.sku) + '" aria-pressed="true" class="rym-fav mt-2 inline-flex items-center gap-1 font-label-md text-label-md text-secondary hover:underline">' +
          ic('favorite', 'text-[18px]') + 'Quitar</button></div>';
      }))
        : '<div class="rounded-card border border-outline-variant bg-surface-container-lowest">' +
          UI.vacio('favorite', 'Aún no guardas productos', 'Toca el corazón de un producto para tenerlo a mano aquí.',
            UI.enlace('Explorar el catálogo', href('app/tienda/resultados.html')), { compacto: true }) + '</div>') + '</section>' +
      '<section><h2 class="font-headline-sm text-headline-sm text-primary-container mb-3">Avisos activos (' + alertas.length + ')</h2>' +
      (alertas.length ? '<div class="rounded-card border border-outline-variant bg-surface-container-lowest divide-y divide-outline-variant">' + alertas.map(function (a) {
        var p = RYM.producto(a.sku);
        return '<div class="flex flex-wrap items-center gap-3 p-3">' + ic(a.tipo === 'stock' ? 'notifications_active' : 'trending_down', 'text-[20px] text-secondary') +
          '<span class="flex-1 min-w-0 font-body-sm text-body-sm"><a class="text-on-surface hover:text-secondary" href="' + href('app/tienda/producto.html?sku=' + encodeURIComponent(a.sku)) + '">' + esc(p ? p.nombre : a.sku) + '</a>' +
          '<span class="block text-on-surface-variant">' + (a.tipo === 'stock' ? 'Cuando vuelva a haber stock' : 'Si baja de ' + esc(RYM.fmtUsd(a.precioRef))) + (fechaCorta(a.creado) ? ' · desde el ' + esc(fechaCorta(a.creado)) : '') + '</span></span>' +
          '<button type="button" data-quitar-aviso="' + esc(a.sku) + '" data-tipo="' + a.tipo + '" class="font-label-md text-label-md text-secondary hover:underline">Quitar</button></div>';
      }).join('') + '</div>'
        : '<div class="rounded-card border border-outline-variant bg-surface-container-lowest">' +
          UI.vacio('notifications', 'No tienes avisos', 'En un producto agotado toca «Avisarme cuando vuelva», o «Avísame si baja de precio» en cualquier producto.', '', { compacto: true }) + '</div>') +
      '<p class="mt-3 font-body-sm text-body-sm text-on-surface-variant">Los avisos llegan a tu campana al momento; por correo o WhatsApp, según tus ' +
        '<a class="text-secondary font-semibold hover:underline" href="' + href('app/tienda/notificaciones.html') + '">preferencias de avisos</a>.</p></section>';
  }
  function despuesFavoritos(raiz) {
    raiz.querySelectorAll('[data-quitar-aviso]').forEach(function (b) {
      b.addEventListener('click', function () {
        UI.accion(b, function () {
          return api('rym_alerta', { p_sku: b.getAttribute('data-quitar-aviso'), p_tipo: b.getAttribute('data-tipo'), p_activa: false }, true);
        }, function () { UI.toast('Aviso quitado', '', 'notifications_off'); }, 'No se pudo quitar el aviso');
      });
    });
  }

  /* =====================================================================
     Tienda pública del seller
     ===================================================================== */
  /* Pantalla 13 del concepto: cabecera con «Contactar tienda», pestañas
     Productos / Información / Entrega y devoluciones (#informacion, #entrega),
     filtro por categoría, «Ordenar por» y la banda «Una tienda dentro de Rico y Más». */
  var DEMO_TIENDA = !(window.RYM_CONFIG && window.RYM_CONFIG.demo === false);
  var PESTANAS_TIENDA = [['productos', 'Productos'], ['informacion', 'Información'], ['entrega', 'Entrega y devoluciones', 'Entrega']];
  function pestanaTienda() {
    var h = (location.hash || '').replace('#', '');
    return PESTANAS_TIENDA.some(function (x) { return x[0] === h; }) ? h : 'productos';
  }
  function lemaTienda(x) {
    var d = String(x.descripcion || '').split(/[\n:.]/)[0].trim();
    return d.length > 90 ? d.slice(0, 88) + '…' : d;
  }
  function panelTienda(id, actual, html) {
    return '<section role="tabpanel" id="panel-' + id + '" aria-labelledby="pt-' + id + '" data-panel-tienda="' + id + '" tabindex="0" class="outline-none"' +
      (id === actual ? '' : ' hidden') + '>' + html + '</section>';
  }
  function filaDato(icono, titulo, valor) {
    return '<div class="flex items-start gap-3 py-3">' + ic(icono, 'text-[24px] text-primary shrink-0') +
      '<div class="min-w-0"><dt class="font-body-sm text-body-sm text-on-surface-variant">' + titulo + '</dt><dd class="font-body-md text-body-md text-on-surface">' + valor + '</dd></div></div>';
  }
  function contactoTienda(x, s) {
    var soporte = s && s.rol === 'comprador' ? 'app/tienda/soporte.html?nuevo=1&categoria=otro' : 'app/ayuda/contacto.html?categoria=otro';
    function opcion(icono, titulo, texto, extra) {
      return '<li class="flex items-start gap-3 rounded-card bg-marfil p-3">' + ic(icono, 'text-[28px] text-primary shrink-0') +
        '<div class="min-w-0 flex-1"><p class="font-body-lg text-body-lg font-bold text-on-surface">' + titulo + '</p>' +
        '<p class="font-body-sm text-body-sm text-on-surface-variant mb-1">' + texto + '</p>' + extra + '</div></li>';
    }
    var claseEnlace = 'inline-flex items-center gap-1 min-h-[44px] font-label-md text-label-md font-bold text-primary underline underline-offset-2';
    return '<dialog data-dialogo-contacto aria-labelledby="contacto-tienda-t" class="w-[min(560px,calc(100vw-2rem))] rounded-card p-0 shadow-nivel-3 backdrop:bg-carbon/50">' +
      '<div class="p-5 sm:p-6">' +
        '<div class="flex items-start justify-between gap-3 mb-2"><h2 id="contacto-tienda-t" class="font-titular font-extrabold text-[26px] leading-tight text-primary">Contactar a ' + esc(x.nombre) + '</h2>' +
          '<button type="button" data-cerrar-contacto class="inline-flex items-center justify-center w-11 h-11 rounded-full hover:bg-marfil shrink-0" aria-label="Cerrar">' + ic('close', 'text-[24px]') + '</button></div>' +
        '<p class="font-body-md text-body-md text-on-surface mb-4">Para cuidar tu compra, hablas con la tienda dentro de Rico y Más. No compartas teléfonos, enlaces ni cuentas: el sistema los oculta.</p>' +
        '<ul class="space-y-2">' +
          opcion('help', 'Sobre un producto', 'Abre el producto y escribe en «Preguntas y respuestas»: la tienda te contesta ahí, a la vista de todos.',
            '<button type="button" data-ir-productos class="' + claseEnlace + '">Ver los productos' + ic('chevron_right', 'text-[18px]') + '</button>') +
          opcion('package_2', 'Sobre un pedido que ya hiciste', 'Escribe en el chat de ese pedido: lo leen la tienda y Rico y Más.',
            '<a class="' + claseEnlace + '" href="' + href('app/tienda/pedidos.html') + '">Ir a mis pedidos' + ic('chevron_right', 'text-[18px]') + '</a>') +
          opcion('support_agent', 'Otra consulta', 'Escríbenos con el nombre de la tienda y te respondemos nosotros o la ponemos al tanto.',
            '<a class="' + claseEnlace + '" href="' + href(soporte) + '">Escribir a soporte' + ic('chevron_right', 'text-[18px]') + '</a>') +
        '</ul></div></dialog>';
  }
  function vTiendaSeller(q, s) {
    var id = q.get('id');
    var x = RYM.estado.sellers.find(function (y) { return y.id === id; });
    if (!x || x.estado !== 'aprobado') {
      return UI.vacio('storefront', 'Comercio no disponible', 'Este comercio no existe o no está vendiendo en Rico y Más en este momento.',
        '<a class="font-label-md text-label-md text-secondary hover:underline" href="' + href('app/tienda/resultados.html') + '">Explorar el catálogo</a>');
    }
    var n = RYM.catalogoPublico().filter(function (p) { return p.sellerId === x.id; }).length;
    var actual = pestanaTienda();
    var lema = lemaTienda(x);
    var cabecera = '<nav aria-label="Ruta" class="mb-3 font-body-md text-body-md text-on-surface-variant">' +
        '<a class="text-primary underline underline-offset-2" href="' + href('app/tienda/inicio.html') + '">Inicio</a> / ' +
        '<a class="text-primary underline underline-offset-2" href="' + href('app/tienda/inicio.html#tiendas') + '">Tiendas</a> / ' +
        '<span aria-current="page" class="text-primary font-bold">' + esc(x.nombre) + '</span></nav>' +
      '<section data-tienda-cabecera class="rounded-card bg-marfil p-4 sm:p-6 mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 sm:gap-6">' +
        '<span class="inline-flex items-center justify-center w-16 h-16 sm:w-24 sm:h-24 rounded-card bg-surface-container-lowest shadow-nivel-1 shrink-0 overflow-hidden self-start sm:self-center">' +
          (x.logo ? '<img src="' + esc(x.logo) + '" alt="Logo de ' + esc(x.nombre) + '" class="w-full h-full object-cover"/>' : ic('storefront', 'text-[40px] sm:text-[60px] text-primary')) + '</span>' +
        '<span class="hidden sm:block w-px self-stretch bg-primary/30" aria-hidden="true"></span>' +
        '<div class="flex-1 min-w-[180px]">' +
          '<div class="flex flex-wrap items-center gap-x-3 gap-y-2"><h1 class="font-titular font-extrabold text-[30px] sm:text-[46px] leading-none text-primary break-words">' + esc(x.nombre) + '</h1>' +
            (DEMO_TIENDA ? '<span class="inline-flex items-center h-8 px-3 rounded-full bg-surface-container-lowest/80 border border-outline-variant text-on-surface font-label-md text-label-md font-bold">Tienda de ejemplo</span>' : '') + '</div>' +
          (lema ? '<p class="mt-1 font-body-lg text-body-lg text-on-surface">' + esc(lema) + '</p>' : '') +
          '<p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-body-sm text-body-sm text-on-surface-variant">' + ic('location_on', 'text-[16px]') + esc(x.ciudad) +
            ' · ' + n + ' producto' + (n === 1 ? '' : 's') + (insignia(x) ? ' ' + insignia(x) : '') + '</p>' +
        '</div>' +
        '<div class="w-full sm:w-auto flex flex-wrap items-center gap-3">' +
        '<div data-tienda-compartir class="w-full sm:w-auto"></div>' +
        '<button type="button" data-contactar-tienda aria-haspopup="dialog" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[52px] px-6 rounded-full bg-primary text-on-primary font-body-lg text-[18px] font-bold whitespace-nowrap hover:brightness-110">' +
          ic('chat_bubble', 'text-[24px]') + 'Contactar tienda</button></div>' +
      '</section>';
    var pestanas = '<div role="tablist" aria-label="Secciones de la tienda" data-pestanas-tienda class="flex gap-1 sm:gap-3 border-b border-outline-variant mb-5 overflow-x-auto rym-tira-movil">' +
      PESTANAS_TIENDA.map(function (t) {
        var a = t[0] === actual;
        return '<button type="button" role="tab" id="pt-' + t[0] + '" aria-controls="panel-' + t[0] + '" aria-selected="' + a + '" tabindex="' + (a ? '0' : '-1') + '" data-pestana="' + t[0] + '"' +
          ' class="shrink-0 min-h-[48px] px-3 sm:px-5 mb-2 rounded-full text-[16px] sm:text-[18px] font-bold whitespace-nowrap aria-selected:bg-primary aria-selected:text-on-primary text-on-surface hover:bg-marfil aria-selected:hover:bg-primary">' +
          (t[2] ? '<span class="sm:hidden">' + t[2] + '</span><span class="hidden sm:inline">' + t[1] + '</span>' : t[1]) + '</button>';
      }).join('') + '</div>';
    var productos = '<form data-buscar-tienda class="mb-4 max-w-md flex" role="search"><input name="q" value="' + esc(q.get('q') || '') + '" placeholder="Buscar en esta tienda…" aria-label="Buscar en esta tienda" class="flex-1 min-w-0 h-11 px-4 rounded-l-full border border-outline-variant bg-surface-container-lowest font-body-md text-body-md focus:border-primary outline-none"/>' +
      '<button class="inline-flex items-center justify-center h-11 w-12 shrink-0 rounded-r-full bg-primary text-on-primary" aria-label="Buscar">' + ic('search', 'text-[22px]') + '</button></form>' +
      bloqueBusqueda(q, { fijos: { seller: x.id }, base: 'app/tienda/seller.html', tienda: true, tituloResultados: 'Productos de esta tienda',
        vacio: 'Este comercio no tiene productos que coincidan.' });
    var info = '<div data-tienda-info class="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5 items-start">' +
      '<section class="rounded-card border border-outline-variant bg-surface-container-lowest p-5 shadow-nivel-1">' +
        '<h2 class="font-titular font-extrabold text-[26px] text-primary mb-2">Sobre la tienda</h2>' +
        (x.descripcion ? '<p class="font-body-md text-body-md text-on-surface whitespace-pre-line">' + esc(x.descripcion) + '</p>' : '') +
        '<dl class="mt-2 divide-y divide-outline-variant">' +
          filaDato('location_on', 'Desde', esc(x.ciudad)) +
          filaDato('storefront', 'En Rico y Más', esc(antiguedad(x))) +
          filaDato('inventory_2', 'Productos publicados', String(n)) +
          (x.horario ? filaDato('schedule', 'Horario de atención', esc(x.horario)) : '') +
          filaDato('verified_user', 'Verificación', insignia(x, true) || 'Comercio aprobado por Rico y Más · verificación de documentos en curso') +
        '</dl></section>' +
      '<div data-tienda-reputacion class="min-w-0"></div></div>';
    var entrega = '<div class="grid lg:grid-cols-2 gap-5 items-start">' +
      '<section data-tienda-entrega class="rounded-card border border-outline-variant bg-surface-container-lowest p-5 shadow-nivel-1">' +
        '<h2 class="flex items-center gap-2 font-titular font-extrabold text-[26px] text-primary mb-2">' + ic('local_shipping', 'text-[28px]') + 'Entrega en Cuba</h2>' +
        '<p class="font-body-md text-body-md text-on-surface mb-2">Los pedidos de esta tienda se entregan a domicilio a quien elijas en Cuba, en la franja que marques al comprar.</p>' +
        '<p class="font-body-md text-body-md text-on-surface mb-3">El envío depende del municipio de destino y lo ves antes de pagar. Si la tienda no llega a un municipio, te lo decimos en el producto.</p>' +
        UI.enlace('Cómo funcionan las entregas', href('app/ayuda/envios.html')) + '</section>' +
      '<section data-tienda-devoluciones class="rounded-card border border-outline-variant bg-surface-container-lowest p-5 shadow-nivel-1">' +
        '<h2 class="flex items-center gap-2 font-titular font-extrabold text-[26px] text-primary mb-2">' + ic('assignment_return', 'text-[28px]') + 'Devoluciones</h2>' +
        (x.politicas ? '<p class="font-body-md text-body-md text-on-surface whitespace-pre-line mb-3">' + esc(x.politicas) + '</p>'
          : '<p class="font-body-md text-body-md text-on-surface mb-3">Esta tienda sigue la política de devoluciones de Rico y Más. Si algo llega mal o no llega, abre un reclamo desde el pedido: la Compra Protegida te cubre.</p>') +
        '<p class="flex flex-wrap gap-x-4">' + UI.enlace('Política de devoluciones', href('app/ayuda/devoluciones.html')) + UI.enlace('Compra Protegida', href('app/ayuda/compra-protegida.html')) + '</p></section></div>';
    var banda = '<section data-banda-tienda aria-label="Rico y Más" class="mt-8 rounded-card bg-marfil px-4 py-5 flex items-center justify-center gap-4 sm:gap-6">' +
      '<img src="' + href('assets/img/marca/logo-128.webp') + '" alt="" width="64" height="64" class="w-14 h-14 sm:w-16 sm:h-16 rounded-full shrink-0"/>' +
      '<span class="w-px h-10 bg-primary/40" aria-hidden="true"></span>' +
      '<p class="font-titular italic font-extrabold text-[22px] sm:text-[32px] leading-tight text-primary">Una tienda dentro de Rico y Más</p></section>';
    return cabecera + pestanas +
      panelTienda('productos', actual, productos) +
      panelTienda('informacion', actual, info) +
      panelTienda('entrega', actual, entrega) +
      banda + contactoTienda(x, s);
  }
  function despuesTiendaSeller(raiz, q) {
    var id = q.get('id');
    var f = raiz.querySelector('[data-buscar-tienda]');
    if (f) f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var u = new URLSearchParams(location.search);
      var t = f.querySelector('[name=q]').value.trim();
      if (t) u.set('q', t); else u.delete('q');
      u.delete('pag');
      location.search = u.toString();
    });
    /* pestañas: clic o flechas; la elegida queda en el ancla sin saltar */
    var tabs = Array.prototype.slice.call(raiz.querySelectorAll('[data-pestana]'));
    function elegir(nombre, enfocar) {
      tabs.forEach(function (t) {
        var a = t.getAttribute('data-pestana') === nombre;
        t.setAttribute('aria-selected', String(a));
        t.setAttribute('tabindex', a ? '0' : '-1');
        if (a && enfocar) t.focus();
      });
      raiz.querySelectorAll('[data-panel-tienda]').forEach(function (pn) { pn.hidden = pn.getAttribute('data-panel-tienda') !== nombre; });
      if (history.replaceState) history.replaceState(null, '', location.pathname + location.search + (nombre === 'productos' ? '' : '#' + nombre));
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { elegir(t.getAttribute('data-pestana')); });
      t.addEventListener('keydown', function (ev) {
        var k = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
        if (ev.key === 'Home') k = -i; else if (ev.key === 'End') k = tabs.length - 1 - i;
        if (!k) return;
        ev.preventDefault();
        elegir(tabs[(i + k + tabs.length) % tabs.length].getAttribute('data-pestana'), true);
      });
    });
    var dlg = raiz.querySelector('[data-dialogo-contacto]');
    var abrir = raiz.querySelector('[data-contactar-tienda]');
    if (dlg && abrir) {
      abrir.addEventListener('click', function () { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); });
      dlg.addEventListener('click', function (ev) {
        if (ev.target === dlg || ev.target.closest('[data-cerrar-contacto]')) dlg.close();
        if (ev.target.closest('[data-ir-productos]')) { dlg.close(); elegir('productos'); var g = raiz.querySelector('[data-panel-tienda=productos]'); if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      });
      dlg.addEventListener('close', function () { abrir.focus(); });
    }
    if (id) despuesBusqueda(raiz, q, { seller: id });
  }

  /* =====================================================================
     Registro, menús y ganchos
     ===================================================================== */
  APP.registrar({
    'tienda/inicio':     { armazon: 'tienda', publico: true, titulo: 'Inicio', render: vInicio },
    'tienda/resultados': { armazon: 'tienda', publico: true, titulo: 'Resultados', render: vResultados, despues: despuesResultados },
    'tienda/producto':   { armazon: 'tienda', publico: true, titulo: 'Producto', render: vProducto, despues: despuesProducto },
    'tienda/favoritos':  { armazon: 'tienda', roles: ['comprador'], titulo: 'Favoritos y avisos', render: vFavoritos, despues: despuesFavoritos },
    'tienda/seller':     { armazon: 'tienda', publico: true, titulo: 'Tienda del comercio', render: vTiendaSeller, despues: despuesTiendaSeller }
  });
  APP.nav('cuenta', { id: 'favoritos', texto: 'Favoritos y avisos', descripcion: 'Lo que guardaste y tus avisos de stock y de precio',
    icono: 'favorite', href: 'app/tienda/favoritos.html', roles: ['comprador'] });

  /* API del dominio para los otros archivos del módulo y las pruebas. */
  CAT.SIN_SERVIDOR = SIN_SERVIDOR;
  CAT.remoto = remoto;
  CAT.categorias = categorias;
  CAT.categoria = categoria;
  CAT.raices = raices;
  CAT.hijas = hijas;
  CAT.raizDe = raizDe;
  CAT.nombreCategoria = nombreCategoria;
  CAT.rutaCategoria = rutaCategoria;
  CAT.atributosDe = atributosDe;
  CAT.imagenesDe = imagenesDe;
  CAT.disponible = disponible;
  CAT.familiaDe = familiaDe;
  CAT.agruparFamilias = agruparFamilias;
  CAT.CONDICION = CONDICION;
  CAT.textoGarantia = textoGarantia;
  CAT.textoIva = textoIva; CAT.ivaPct = ivaPct;
  CAT.textoMedidas = textoMedidas;
  CAT.insignia = insignia;
  CAT.antiguedad = antiguedad;
  CAT.logoSeller = logoSeller;
  CAT.avisoServidor = avisoServidor;
  CAT.api = api;
  CAT.abrirVisor = abrirVisor;
  CAT.corazon = corazon;
  CAT.tarjeta = tarjeta;
  CAT.grilla = grilla;
  CAT.etiquetas = etiquetas;
  CAT.precioConAnterior = precioConAnterior;
  CAT.contenidoTexto = contenidoTexto;
  CAT.precioPorUnidad = precioPorUnidad;
  CAT.ofertaVigente = ofertaVigente;
  CAT.masVendidos = masVendidos;
  CAT.alternativas = alternativas;
  CAT.norm = norm;
  /* Las cuentas de prueba (contraseña pública) son las de la semilla. */
  CAT.cuentaDemo = function (s) {
    return !!(s && ((window.RYM_SEED || {}).usuarios || []).some(function (u) { return u.email === s.email; }));
  };
  RYM.cat = CAT;
})();
