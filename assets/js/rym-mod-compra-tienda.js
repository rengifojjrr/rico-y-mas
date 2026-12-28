/* =========================================================================
   Rico y Más — Compra rápida en la tienda (migración 20261025110000_rym_compra.sql)
   · El botón «+» de cada tarjeta: agrega uno al carrito sin salir.
   · «Añadir lo más vendido»: los 6 más vendidos que llegan al municipio
     elegido, de un toque (rym_carrito_mas_vendido; el visitante, en su
     carrito del navegador).
   · Los más vendidos por municipio (rym_mas_vendidos): «en la última hora»,
     «hoy», «esta semana» o «este mes», según lo que haya.
   · «Completa tu compra» en la ficha y «También te puede interesar» en el
     carrito (rym_sugerencias: comprados juntos y misma categoría).
   · Páginas: tienda/categorias (pantalla 03) y tienda/combos (pantalla 05).
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, href = UI.href;

  function remoto() { return RYM.modo === 'remoto'; }
  function CAT() { return RYM.cat; }
  function municipioId() { return RYM.ubicacion ? RYM.ubicacion.actual() : null; }
  function municipioNombre() { return RYM.ubicacion ? RYM.ubicacion.municipio().nombre : ''; }
  function comprador() { var s = RYM.sesion(); return s && s.rol === 'comprador' ? s : null; }
  /* caché con repintado al llegar (la de crecimiento; sin ella, sin datos) */
  function datos(clave, fn, ttl) {
    return RYM.crec && RYM.crec.datos ? RYM.crec.datos(clave, fn, ttl) : { listo: false, dato: null };
  }

  /* Foto de cada categoría: las de campaña (assets/img/fotos/categoria-<id>.webp, fondo marfil) y,
     para las que aún no tienen, la de un producto suyo. */
  var IMG_CATEGORIA = {
    combos: 'categoria-combos', despensa: 'categoria-despensa', carnes: 'categoria-carnes', congelados: 'categoria-congelados',
    lacteos: 'categoria-lacteos', frutas: 'platano', bebidas: 'categoria-bebidas', 'cafe-dulces': 'categoria-cafe-dulces',
    limpieza: 'detergente', hogar: 'juego-ollas', aseo: 'papel-higienico'
  };
  function imgCategoria(id) { return UI.srcImg(IMG_CATEGORIA[id] || 'producto-01'); }
  function fotoCategoria(id) { return UI.conFoto(IMG_CATEGORIA[id] || 'producto-01'); }
  /* Las de la portada y de la página de categorías, en el orden del concepto: hasta 8, y solo las
     que tienen algo a la venta (una categoría vacía en la portada es una promesa rota). Con el
     catálogo aún sin cargar no se filtra, para que la portada no salte. */
  var OCHO_INICIO = ['combos', 'despensa', 'carnes', 'congelados', 'lacteos', 'bebidas', 'cafe-dulces', 'frutas', 'limpieza', 'hogar', 'aseo'];
  var OCHO_CATEGORIAS = ['despensa', 'carnes', 'congelados', 'lacteos', 'frutas', 'bebidas', 'cafe-dulces', 'limpieza', 'hogar', 'aseo'];
  function categoriasVisibles(ids) {
    var cats = (RYM.estado.categorias || []);
    var hay = RYM.catalogoPublico().length > 0;
    return ids.map(function (id) { return cats.find(function (c) { return c.id === id; }); })
      .filter(function (c) { return c && (!hay || contar(c.id) > 0); }).slice(0, 8);
  }
  /* columnas de la fila de círculos en escritorio, escritas enteras para que Tailwind las compile */
  var COLUMNAS = { 1: 'lg:grid-cols-4', 2: 'lg:grid-cols-4', 3: 'lg:grid-cols-4', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6', 7: 'lg:grid-cols-7', 8: 'lg:grid-cols-8' };
  function columnasCirculos(n) { return COLUMNAS[n] || 'lg:grid-cols-8'; }
  function contar(id) {
    return RYM.catalogoPublico().filter(function (p) { return p.categoria === id || (CAT() && CAT().raizDe(p.categoria) === id); }).length;
  }

  /* =====================================================================
     Más vendidos por municipio
     ===================================================================== */
  var CUANDO = { 1: 'en la última hora', 24: 'hoy', 168: 'esta semana', 720: 'este mes' };
  function masVendidos() {
    var m = municipioId();
    if (!remoto()) {
      var lista = CAT() ? CAT().masVendidos() : [];
      return { listo: true, horas: null, productos: lista.slice(0, 12) };
    }
    var r = datos('mas-vendidos:' + (m || ''), function () { return RYM.apiPublica('rym_mas_vendidos', { p_municipio: m || null }); }, 60000);
    if (!r.listo || !r.dato) return { listo: false, horas: null, productos: [] };
    return {
      listo: true, horas: r.dato.horas, alcance: r.dato.alcance,
      productos: (r.dato.skus || []).map(function (sku) { return RYM.producto(sku); })
        .filter(function (p) { return p && p.estado === 'publicado'; })
    };
  }
  function tituloMasVendidos(d) {
    var cuando = CUANDO[d.horas];
    if (!cuando) return 'Los más vendidos';
    return 'Más vendidos ' + cuando + (d.alcance === 'municipio' && municipioNombre() ? ' en ' + municipioNombre() : '');
  }

  /* Bloque de compra rápida (inicio y carrito vacío). */
  function bloqueMasVendidos(max) {
    var d = masVendidos();
    var prods = d.productos.slice(0, max || 6);
    if (!prods.length) return '';
    return '<section class="mb-8" data-mas-vendidos="' + esc(d.horas || '') + '">' +
      '<div class="flex flex-wrap items-end justify-between gap-2 mb-1">' +
        '<h2 class="font-headline-md text-headline-md text-primary-container">' + esc(tituloMasVendidos(d)) + '</h2>' +
        '<button type="button" data-anadir-mas-vendido class="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-btn bg-primary text-on-primary font-label-md text-label-md">' +
          ic('bolt', 'text-[18px]') + 'Añadir lo más vendido</button></div>' +
      '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">Un toque y los ' + Math.min(6, d.productos.length) +
        ' más vendidos que llegan a ' + esc(municipioNombre() || 'tu municipio') + ' van a tu carrito.</p>' +
      CAT().grilla(prods.map(function (p) { return CAT().tarjeta(p); }), prods.length > 4 ? 'lg:grid-cols-6' : 'lg:grid-cols-4') + '</section>';
  }

  function anadirLoMasVendido(boton) {
    var m = municipioId();
    UI.accion(boton, function () {
      if (comprador() && remoto()) {
        return RYM.api('rym_carrito_mas_vendido', { p_municipio: m }, { recargar: true }).then(function (r) { return (r && r.agregados) || []; });
      }
      /* visitante (o modo local): uno por uno en el carrito del navegador */
      var d = masVendidos();
      var ub = RYM.ubicacion;
      var skus = d.productos.filter(function (p) {
        return !(ub && ub.noLlega(p)) && !RYM.carrito().some(function (i) { return i.sku === p.sku; });
      }).slice(0, 6).map(function (p) { return p.sku; });
      return skus.reduce(function (pr, sku) { return pr.then(function () { return RYM.carritoAgregar(sku, 1); }); }, Promise.resolve())
        .then(function () { return skus; });
    }, function (agregados) {
      var n = agregados.length;
      UI.toast(n ? 'Listo: ' + n + ' producto' + (n === 1 ? '' : 's') + ' al carrito' : 'Ya los tienes en el carrito',
        n ? 'Los más vendidos que llegan a ' + (municipioNombre() || 'tu municipio') : 'Revisa las cantidades en el carrito.',
        'shopping_cart', { accion: { texto: 'Ver carrito', href: href('app/tienda/carrito.html') } });
    }, 'No se pudo agregar');
  }

  /* El botón «+» y «Añadir lo más vendido»: un solo oyente para toda la página. */
  document.addEventListener('click', function (ev) {
    var mas = ev.target.closest && ev.target.closest('[data-anadir]');
    if (mas) {
      ev.preventDefault();
      var sku = mas.getAttribute('data-anadir');
      UI.accion(mas, function () { return RYM.carritoAgregar(sku, 1); }, function () {
        var p = RYM.producto(sku);
        UI.toast('Agregado al carrito', p ? p.nombre : sku, 'shopping_cart', { accion: { texto: 'Ver carrito', href: href('app/tienda/carrito.html') } });
      }, 'No se pudo agregar');
      return;
    }
    var todo = ev.target.closest && ev.target.closest('[data-anadir-mas-vendido]');
    if (todo) { ev.preventDefault(); anadirLoMasVendido(todo); }
  });

  /* Novedades por correo (pantalla 12): con la casilla marcada; el servidor
     responde lo mismo si el correo ya estaba. Sin servidor, solo se avisa. */
  document.addEventListener('submit', function (ev) {
    var f = ev.target && ev.target.closest && ev.target.closest('form[data-novedades]');
    if (!f) return;
    ev.preventDefault();
    var correo = (f.correo.value || '').trim(), acepta = f.acepta.checked;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(correo)) { UI.toast('Revisa tu correo', 'Escribe un correo válido.', 'error'); f.correo.focus(); return; }
    if (!acepta) { UI.toast('Falta tu permiso', 'Marca la casilla para aceptar recibir las novedades.', 'error'); f.acepta.focus(); return; }
    UI.accion(f.querySelector('button[type=submit]'), function () {
      return remoto() ? RYM.apiPublica('rym_novedades_suscribir', { p_correo: correo, p_acepta: true }) : Promise.resolve({ ok: true });
    }, function () {
      f.reset();
      UI.toast('¡Listo!', 'Te escribiremos con las novedades de Rico y Más.', 'mark_email_read');
    }, 'No se pudo suscribir');
  });

  /* =====================================================================
     Sugerencias: «Completa tu compra» y «También te puede interesar»
     ===================================================================== */
  function sugerencias(skus) {
    var lista = (skus || []).filter(Boolean).slice().sort();
    if (!lista.length || !remoto()) return null;
    var m = municipioId();
    var r = datos('sugerencias:' + (m || '') + ':' + lista.join(','), function () {
      return RYM.apiPublica('rym_sugerencias', { p_skus: lista, p_municipio: m || null });
    }, 60000);
    return r.listo ? r.dato : null;
  }
  /* relleno: lo de la misma categoría raíz (o, sin ella, los más vendidos) */
  function relleno(skusFuente) {
    var raices = skusFuente.map(function (sku) { var p = RYM.producto(sku); return p && CAT() ? CAT().raizDe(p.categoria) : ''; });
    return RYM.catalogoPublico().filter(function (p) {
      return raices.indexOf(CAT() ? CAT().raizDe(p.categoria) : '') >= 0 && CAT().disponible(p) > 0 && !p.padreSku;
    }).map(function (p) { return p.sku; });
  }
  function seccionSugeridos(titulo, skusFuente, n, atributo, primero) {
    var d = remoto() ? sugerencias(skusFuente) : { completa: [], interes: [] };
    if (!d) return '';
    var ya = {};
    skusFuente.forEach(function (sku) { ya[sku] = true; });
    var ub = RYM.ubicacion;
    var prods = [].concat(primero || [], d.completa || [], d.interes || [], relleno(skusFuente)).filter(function (sku) {
      if (ya[sku]) return false; ya[sku] = true; return true;
    }).map(function (sku) { return RYM.producto(sku); }).filter(function (p) {
      return p && p.estado === 'publicado' && !(ub && ub.noLlega(p));
    }).slice(0, n);
    if (!prods.length) return '';
    return '<section class="mt-8" ' + atributo + '><h2 class="font-headline-md text-headline-md text-primary-container mb-3">' + esc(titulo) + '</h2>' +
      CAT().grilla(prods.map(function (p) { return CAT().tarjeta(p); })) + '</section>';
  }
  /* «Completa tu compra»: lo que falta para poner la mesa, no más de lo mismo.
     Con una carne se propone el arroz, los frijoles, el aceite y el sazón; con
     un grano, el resto; con el café, el azúcar y la leche. Son productos de
     verdad del catálogo (los que hay y llegan), el más económico de cada
     cosa; lo que falte lo ponen las sugerencias del servidor. */
  var PIEZAS = {
    arroz: { cat: /^despensa/, nombre: /^arroz\b/i },
    frijol: { cat: /^despensa/, nombre: /^(frijol|lenteja|garbanzo|ch[ií]charo)/i },
    aceite: { cat: /^despensa/, nombre: /^aceite (vegetal|de canola|de girasol|de soya)/i },
    sazon: { cat: /^despensa/, nombre: /^(saz[oó]n|ajo|comino)/i },
    carne: { cat: /^carnes/, nombre: /pollo|cerdo|pechuga|pierna|chuleta/i },
    pasta: { cat: /^despensa/, nombre: /^(espagueti|coditos|tornillo|fideos)/i },
    tomate: { cat: /^despensa/, nombre: /tomate/i },
    azucar: { cat: /^despensa/, nombre: /^az[uú]car/i },
    leche: { cat: /^lacteos/, nombre: /^leche/i },
    galletas: { cat: /^cafe-dulces/, nombre: /^galletas/i }
  };
  var MESA = [
    ['carne', ['arroz', 'frijol', 'aceite', 'sazon']],
    ['arroz', ['frijol', 'carne', 'aceite', 'sazon']],
    ['frijol', ['arroz', 'carne', 'sazon', 'aceite']],
    ['pasta', ['tomate', 'carne', 'aceite', 'sazon']],
    ['tomate', ['pasta', 'carne', 'aceite', 'sazon']],
    ['aceite', ['arroz', 'frijol', 'carne', 'sazon']],
    ['sazon', ['carne', 'arroz', 'frijol', 'aceite']],
    ['leche', ['azucar', 'galletas']],
    ['galletas', ['leche', 'azucar']],
    ['azucar', ['leche', 'galletas']]
  ];
  function esPieza(p, k) { return PIEZAS[k].cat.test(p.categoria || '') && PIEZAS[k].nombre.test(p.nombre || ''); }
  function paraLaMesa(p) {
    var regla = MESA.find(function (m) { return esPieza(p, m[0]); });
    /* cualquier otra carne o embutido también pide arroz y frijoles */
    var faltan = regla ? regla[1] : /^(carnes|congelados)/.test(p.categoria || '') ? MESA[0][1] : [];
    var ya = {}, ub = RYM.ubicacion;
    RYM.carrito().forEach(function (i) { ya[i.sku] = true; });
    var hay = RYM.catalogoPublico().filter(function (x) {
      return x.sku !== p.sku && !x.padreSku && CAT().disponible(x) > 0 && !(ub && ub.noLlega(x));
    }).sort(function (a, b) { return a.precioUsd - b.precioUsd; });
    return faltan.map(function (k) {
      var deEsto = hay.filter(function (x) { return esPieza(x, k); });
      if (deEsto.some(function (x) { return ya[x.sku]; })) return null;   /* ya lo lleva */
      return deEsto[0] ? deEsto[0].sku : null;
    }).filter(Boolean);
  }
  APP.gancho('producto.secciones', function (ctx) {
    var p = ctx && (ctx.producto || ctx.p);
    if (!p) return '';
    return seccionSugeridos('Completa tu compra', [p.sku], 4, 'data-completa-compra', paraLaMesa(p));
  });
  /* En el carrito (vista de Pagos): al final del contenido, tras pintar. */
  APP.trasPintar(function (raiz) {
    if (document.body.getAttribute('data-vista') !== 'tienda/carrito') return;
    var main = raiz.querySelector('main') || raiz;
    if (main.querySelector('[data-tambien-interesa]')) return;
    var skus = RYM.carrito().map(function (i) { return i.sku; });
    var html = skus.length ? seccionSugeridos('También te puede interesar', skus, 4, 'data-tambien-interesa') : bloqueMasVendidos(4);
    if (html) main.insertAdjacentHTML('beforeend', html);
  });

  /* =====================================================================
     tienda/categorias (pantalla 03)
     ===================================================================== */
  function vCategorias() {
    var cats = categoriasVisibles(OCHO_CATEGORIAS);
    var resto = (RYM.estado.categorias || []).filter(function (c) {
      return !cats.some(function (x) { return x.id === c.id; }) && c.id !== 'combos' && contar(c.id) > 0;
    });
    return '<nav aria-label="Ruta" class="font-body-sm text-body-sm text-on-surface-variant mb-3"><a class="underline underline-offset-2 hover:text-secondary" href="' + href('app/tienda/inicio.html') + '">Inicio</a> / <span class="text-primary font-semibold">Categorías</span></nav>' +
      '<h1 class="font-headline-lg text-headline-lg text-primary-container mb-1">Encuentra todo lo que necesitas</h1>' +
      '<p class="font-body-md text-body-md text-on-surface-variant mb-5">Para la mesa y para la casa, con entrega a domicilio en Cuba.</p>' +
      '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6" data-categorias-grandes>' +
      cats.map(function (c) {
        var n = contar(c.id);
        return '<a data-categoria="' + esc(c.id) + '" class="group flex flex-col rounded-card border border-outline-variant bg-surface-container-lowest overflow-hidden hover:border-secondary hover:shadow-nivel-2 transition" href="' +
          href('app/tienda/resultados.html?cat=' + encodeURIComponent(c.id)) + '">' +
          '<img src="' + esc(imgCategoria(c.id)) + '" alt="" loading="lazy" class="w-full aspect-[4/3] object-contain bg-marfil"/>' +
          '<span class="flex items-center justify-between gap-2 p-3"><span class="min-w-0"><span class="block font-headline-sm text-[18px] font-bold text-on-surface group-hover:text-secondary">' + esc(c.nombre) + '</span>' +
          '<span class="block font-body-sm text-body-sm text-on-surface-variant">' + n + ' producto' + (n === 1 ? '' : 's') + '</span></span>' +
          ic('chevron_right', 'text-[24px] text-primary shrink-0') + '</span></a>';
      }).join('') + '</div>' +
      (resto.length ? '<p class="font-body-sm text-body-sm text-on-surface-variant mb-6">También: ' + resto.map(function (c) {
        return '<a class="text-secondary font-semibold hover:underline" href="' + href('app/tienda/resultados.html?cat=' + encodeURIComponent(c.id)) + '">' + esc(c.nombre) + '</a>';
      }).join(' · ') + '</p>' : '') +
      '<section class="rounded-card bg-primary-container text-on-primary p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4" data-banner-combos>' +
        '<div class="min-w-0"><p class="font-headline-md text-headline-md italic font-bold">¿Quieres resolverlo todo?</p>' +
        '<p class="font-body-md text-body-md text-white/90">Los combos familiares traen lo básico de la casa en una sola compra, listos para llegar juntos.</p></div>' +
        '<a class="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-btn bg-white text-primary font-label-md text-label-md font-bold" href="' + href('app/tienda/combos.html') + '">Ver combos' + ic('arrow_forward', 'text-[18px]') + '</a>' +
      '</section>';
  }

  /* =====================================================================
     tienda/combos (pantalla 05)
     ===================================================================== */
  /* Pestaña de un combo según lo que trae: limpieza y aseo, desayuno (café,
     leche, galletas) o despensa. */
  function pestanaDe(p) {
    var cats = (p.comboContenido || []).map(function (x) {
      var q = RYM.producto(x.sku);
      return q && CAT() ? CAT().raizDe(q.categoria) : '';
    });
    var n = function (lista) { return cats.filter(function (c) { return lista.indexOf(c) >= 0; }).length; };
    if (n(['limpieza', 'aseo', 'hogar']) * 2 >= cats.length && cats.length) return 'limpieza';
    if (n(['cafe-dulces', 'lacteos']) * 2 >= cats.length && cats.length) return 'desayunos';
    return 'despensa';
  }
  var PESTANAS = [['todos', 'Todos'], ['despensa', 'Despensa'], ['desayunos', 'Desayunos'], ['limpieza', 'Limpieza']];
  /* Lo que trae un combo: el armado (comboContenido) o, en un combo que es
     un producto de la categoría «combos» (los de Jesús, 12/12/2026), la
     lista «Trae: a; b; c.» de su descripción. */
  function loQueTrae(p) {
    if (p.comboContenido && p.comboContenido.length) return p.comboContenido;
    var m = String(p.descripcion || '').match(/Trae:\s*([^\n]+)/);
    return m ? m[1].replace(/\.\s*$/, '').split(/;\s*/).filter(Boolean).map(function (t) { return { nombre: t, cant: 1 }; }) : [];
  }
  function esComboTienda(p) { return !!p.esCombo || p.categoria === 'combos'; }
  function tarjetaCombo(p) {
    var disp = CAT().disponible(p);
    var ub = RYM.ubicacion, nl = ub && disp > 0 ? ub.noLlega(p) : '';
    return '<article data-combo="' + esc(p.sku) + '" class="relative flex flex-col rounded-card border border-outline-variant bg-surface-container-lowest p-4">' +
      '<div class="flex items-start justify-between gap-2 mb-2"><h2 class="font-headline-md text-headline-md text-primary-container pr-10">' +
        '<a class="rym-tocable hover:underline" href="' + href('app/tienda/producto.html?sku=' + encodeURIComponent(p.sku)) + '">' + esc(p.nombre.replace(/^Combo\s+(familiar\s+)?/i, '')) + '</a></h2></div>' +
      CAT().corazon(p.sku, 'absolute top-3 right-3') +
      UI.imgProducto(p, 'w-full aspect-[4/3] object-contain') +
      '<ul class="mt-3 mb-3 space-y-1" aria-label="Lo que trae">' + loQueTrae(p).map(function (x) {
        return '<li class="flex items-start gap-1.5 font-body-sm text-body-sm text-on-surface">' + ic('check', 'text-[18px] text-primary shrink-0') +
          '<span>' + esc(x.nombre) + (x.cant > 1 ? ' <strong>×' + esc(x.cant) + '</strong>' : '') + '</span></li>';
      }).join('') + '</ul>' +
      '<div class="mt-auto flex flex-wrap items-center justify-between gap-3">' +
        '<span>' + CAT().precioConAnterior(p, true) +
          (CAT().ofertaVigente(p) ? '<span class="block font-body-sm text-body-sm font-bold text-tertiary">Ahorras ' + esc(RYM.fmtUsd(p.precioAnteriorUsd - p.precioUsd)) + '</span>' : '') + '</span>' +
        (nl ? '<span class="font-body-sm text-body-sm font-semibold text-error">No llega a ' + esc(nl) + '</span>'
          : disp > 0 ? '<button type="button" data-anadir="' + esc(p.sku) + '" class="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-btn bg-primary text-on-primary font-label-md text-label-md font-bold">' +
              ic('add_shopping_cart', 'text-[18px]') + 'Agregar combo</button>'
          : '<span class="font-body-sm text-body-sm font-semibold text-error">Agotado</span>') +
      '</div></article>';
  }
  function vCombos(q) {
    var actual = q.get('tipo') || 'todos';
    var combos = RYM.catalogoPublico().filter(esComboTienda);
    var visibles = combos.filter(function (p) { return actual === 'todos' || pestanaDe(p) === actual; });
    return '<nav aria-label="Ruta" class="font-body-sm text-body-sm text-on-surface-variant mb-3"><a class="underline underline-offset-2 hover:text-secondary" href="' + href('app/tienda/inicio.html') + '">Inicio</a> / <span class="text-primary font-semibold">Combos familiares</span></nav>' +
      '<section class="rounded-card bg-marfil p-5 sm:p-8 mb-5 grid sm:grid-cols-[1fr_auto] items-center gap-4 overflow-hidden">' +
        '<div><h1 class="font-headline-lg text-[34px] sm:text-[44px] leading-tight italic font-bold text-primary">Más para tu familia.<br/>Menos vueltas.</h1>' +
        '<p class="font-body-lg text-body-lg text-on-surface mt-2">Combina tus favoritos en una sola compra.</p></div>' +
        '<img src="' + esc(UI.srcImg('categoria-combos')) + '" alt="" width="192" height="192" class="hidden sm:block w-48 h-48 object-cover rounded-full shadow-nivel-2"/></section>' +
      '<div role="tablist" aria-label="Tipo de combo" class="flex flex-wrap gap-2 mb-4 p-1.5 rounded-full bg-marfil w-fit max-w-full">' +
      PESTANAS.filter(function (t) {
        /* solo las pestañas con algún combo (y la elegida, aunque quede vacía) */
        return t[0] === 'todos' || t[0] === actual || combos.some(function (p) { return pestanaDe(p) === t[0]; });
      }).map(function (t) {
        var activo = t[0] === actual;
        return '<a role="tab" aria-selected="' + activo + '" data-pestana-combo="' + t[0] + '" class="inline-flex items-center min-h-[44px] px-5 rounded-full font-label-md text-label-md font-bold ' +
          (activo ? 'bg-primary text-on-primary' : 'text-on-surface hover:bg-primary/5') + '" href="' + href('app/tienda/combos.html' + (t[0] === 'todos' ? '' : '?tipo=' + t[0])) + '">' + esc(t[1]) + '</a>';
      }).join('') + '</div>' +
      (visibles.length ? '<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">' + visibles.map(tarjetaCombo).join('') + '</div>'
        : '<p class="font-body-md text-body-md text-on-surface-variant mb-6">No hay combos de este tipo por ahora.</p>') +
      '<p class="flex items-center justify-center gap-3 rounded-card bg-marfil p-4 font-headline-sm text-headline-sm italic font-bold text-primary">' +
        ic('shopping_cart', 'text-[28px]') + 'Elige, agrega y comparte.</p>';
  }

  APP.registrar({
    'tienda/categorias': { armazon: 'tienda', publico: true, titulo: 'Categorías', render: vCategorias },
    'tienda/combos': { armazon: 'tienda', publico: true, titulo: 'Combos familiares', render: vCombos }
  });

  RYM.compra = {
    IMG_CATEGORIA: IMG_CATEGORIA, OCHO_INICIO: OCHO_INICIO, imgCategoria: imgCategoria, fotoCategoria: fotoCategoria, categoriasVisibles: categoriasVisibles, columnasCirculos: columnasCirculos,
    masVendidos: masVendidos, bloqueMasVendidos: bloqueMasVendidos, anadirLoMasVendido: anadirLoMasVendido,
    sugerencias: sugerencias, pestanaDe: pestanaDe, contar: contar, loQueTrae: loQueTrae, esComboTienda: esComboTienda
  };
})();
