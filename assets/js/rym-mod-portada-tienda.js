/* =========================================================================
   Rico y Más — Portada de la tienda: carrusel de fotos y banners de la casa
   -------------------------------------------------------------------------
   Solo carga en la tienda (tools/generar_paginas.py, MODULOS_SUPERFICIE):
   el Seller Center y el Backoffice no bajan la portada.
   · gancho inicio.heroe: el carrusel (assets/img/portada), con el h1 de la
     página en la primera diapositiva; Nochebuena entra segunda del 1 al 22
     de diciembre, hora de La Habana.
   · gancho inicio.banners-casa: los banners de foto que llevan a una
     categoría con algo a la venta (assets/img/banners).
   Las fotos son de campaña, generadas con IA (CREDITS.md,
   referencias/fotos-ia/).
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, href = UI.href;

  /* Carrusel de la portada: fotos de campaña en assets/img/portada (generadas con IA; personas y
     escenas ficticias, ver CREDITS.md). En escritorio el texto va sobre la zona libre de la foto
     (izquierda, x 0-1000 de 2400); en el celular, encima de la foto cuadrada. La primera diapositiva
     lleva el h1 de la página y no rota de sitio: Nochebuena entra segunda. */
  var DIAPOS = [
    { id: 'portada-1', tono: 'claro', etiqueta: 'Tu mercado, más cerca', titulo: 'Sabor que une <br/>a la familia.',
      texto: 'Compra desde fuera y se lo llevamos a su casa en La Habana.', boton: 'Comprar ahora', enlace: 'app/tienda/categorias.html',
      alt: 'Caja de compra abierta con arroz, frijoles, aceite, pastas y pollo congelado sobre la encimera de una cocina de La Habana' },
    { id: 'nochebuena', tono: 'oscuro', temporada: 'nochebuena', etiqueta: 'Nochebuena', titulo: 'Nochebuena <br/>en familia.',
      texto: 'El Combo Festivo trae cerdo, pollo, arroz, frijoles y cerveza para la mesa del 24.', boton: 'Ver Combo Festivo',
      sku: 'RYM-COM-1004', enlace: 'app/tienda/combos.html',
      alt: 'Mesa de Nochebuena con cerdo asado y congrí mientras dos personas se pasan un plato' },
    { id: 'portada-2', tono: 'claro', etiqueta: 'Entrega a domicilio', titulo: 'Llega a la puerta <br/>de tu familia.',
      texto: 'Tú eliges desde fuera; nosotros lo llevamos.', boton: 'Cómo funciona', enlace: 'app/ayuda/comprar.html',
      alt: 'Un repartidor entrega una caja de compra a una señora en la puerta de su casa en La Habana' },
    { id: 'portada-3', tono: 'claro', etiqueta: 'Combos familiares', titulo: 'Combos para <br/>toda la familia.',
      texto: 'Pollo, cerdo y despensa en una sola compra.', boton: 'Ver combos', enlace: 'app/tienda/combos.html',
      alt: 'Vista desde arriba de una compra familiar con pollo, cerdo, arroz, pastas, latas y aceite junto a una caja' }
  ];
  /* Nochebuena se anuncia del 1 al 22 de diciembre, hora de La Habana: después ya no se llega al 24. */
  function enTemporada(t, ahora) {
    if (t !== 'nochebuena') return true;
    var f;
    try {
      f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Havana', month: 'numeric', day: 'numeric' }).formatToParts(ahora || new Date());
    } catch (e) { return false; }
    var mes = 0, dia = 0;
    f.forEach(function (x) { if (x.type === 'month') mes = +x.value; if (x.type === 'day') dia = +x.value; });
    return mes === 12 && dia <= 22;
  }
  function diapositivas() {
    return DIAPOS.filter(function (d) { return enTemporada(d.temporada); });
  }
  var carrusel = { idx: 0, auto: true, reloj: null };
  function diapositiva(d, i, n, activa) {
    var oscuro = d.tono === 'oscuro';
    var dir = href('assets/img/portada/' + d.id);
    var destino = d.sku && RYM.producto(d.sku) ? 'app/tienda/producto.html?sku=' + encodeURIComponent(d.sku) : d.enlace;
    var titulo = i === 0 ? 'h1' : 'p';
    return '<div data-diapo="' + i + '" data-diapo-id="' + d.id + '" role="group" aria-roledescription="diapositiva" aria-label="' + (i + 1) + ' de ' + n + '"' +
      (activa ? '' : ' aria-hidden="true"') +
      ' class="[grid-area:1/1] flex flex-col md:block md:relative transition-[opacity,visibility] duration-700 motion-reduce:transition-none ' +
      (activa ? 'opacity-100 visible' : 'opacity-0 invisible') + '">' +
      '<div class="relative z-10 flex-1 flex flex-col justify-center px-5 pt-4 pb-4 sm:p-8 md:absolute md:inset-y-0 md:left-0 md:w-[48%] lg:w-[44%] md:py-6 md:pl-8 lg:p-10 lg:pl-12 ' +
        (oscuro ? 'bg-carbon text-white md:bg-transparent' : 'bg-marfil md:bg-transparent') + '">' +
        '<p class="hidden sm:block font-label-md text-label-md font-bold uppercase tracking-wider mb-1 ' + (oscuro ? 'text-white/85' : 'text-primary') + '">' + esc(d.etiqueta) + '</p>' +
        '<' + titulo + ' class="font-titular italic font-extrabold text-[34px] sm:text-[44px] md:text-[40px] lg:text-[56px] leading-[1.02] mb-2 sm:mb-3 ' + (oscuro ? 'text-white' : 'text-primary') + '">' + d.titulo + '</' + titulo + '>' +
        '<p class="font-body-md text-body-md sm:font-body-lg sm:text-body-lg mb-4 lg:mb-5 max-w-[34ch] ' + (oscuro ? 'text-white/90' : 'text-on-surface') + '">' + esc(d.texto) + '</p>' +
        '<a tabindex="' + (activa ? '0' : '-1') + '" class="self-start inline-flex items-center gap-2 min-h-[48px] px-6 rounded-full font-label-md text-[17px] font-bold shadow-nivel-2 ' +
          (oscuro ? 'bg-white text-primary hover:bg-marfil' : 'bg-primary text-on-primary hover:bg-primary-container') + '" href="' + href(destino) + '">' +
          esc(d.boton) + ic('arrow_forward', 'text-[20px]') + '</a>' +
      '</div>' +
      /* el degradado que deja leer el texto sobre la foto (solo en escritorio) */
      '<div class="hidden md:block absolute inset-y-0 left-0 w-[68%] pointer-events-none bg-gradient-to-r ' +
        (oscuro ? 'from-black/75 via-black/45 to-transparent' : 'from-marfil/95 via-marfil/60 to-transparent') + '" aria-hidden="true"></div>' +
      '<picture class="block">' +
        '<source media="(min-width: 768px)" srcset="' + dir + '-escritorio-1200.webp 1200w, ' + dir + '-escritorio-2400.webp 2400w" sizes="(min-width: 1280px) 1232px, 100vw" width="2400" height="1000"/>' +
        '<img src="' + dir + '-movil-720.webp" srcset="' + dir + '-movil-720.webp 720w, ' + dir + '-movil-1080.webp 1080w" sizes="100vw" width="1080" height="1080" alt="' + esc(d.alt) + '" ' +
          (i === 0 ? 'fetchpriority="high"' : 'loading="lazy"') +
          ' class="block w-full aspect-square md:aspect-[12/5] object-cover"/>' +
      '</picture></div>';
  }
  function heroe() {
    var ds = diapositivas(), n = ds.length;
    if (carrusel.idx >= n) carrusel.idx = 0;
    var boton = 'inline-flex items-center justify-center w-11 h-11 rounded-full text-carbon hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
    return '<section data-heroe data-carrusel aria-roledescription="carrusel" aria-label="Destacados" class="relative overflow-hidden rounded-card bg-marfil mb-4">' +
      '<div data-diapos aria-live="' + (carrusel.auto ? 'off' : 'polite') + '" class="grid touch-pan-y">' +
      ds.map(function (d, i) { return diapositiva(d, i, n, i === carrusel.idx); }).join('') + '</div>' +
      (n > 1 ? '<div class="absolute z-20 bottom-3 right-3 flex items-center gap-0.5 rounded-full bg-white/90 shadow-nivel-2 px-1 py-0.5" data-carrusel-controles>' +
        '<button type="button" data-carrusel-anterior class="' + boton + '" aria-label="Anterior">' + ic('chevron_left', 'text-[24px]') + '</button>' +
        ds.map(function (d, i) {
          return '<button type="button" data-carrusel-ir="' + i + '" aria-label="Ir a la diapositiva ' + (i + 1) + '"' + (i === carrusel.idx ? ' aria-current="true"' : '') +
            ' class="group inline-flex items-center justify-center w-7 h-11"><span class="block h-2.5 rounded-full transition-all ' +
            (i === carrusel.idx ? 'w-6 bg-primary' : 'w-2.5 bg-carbon/40 group-hover:bg-carbon/70') + '"></span></button>';
        }).join('') +
        '<button type="button" data-carrusel-siguiente class="' + boton + '" aria-label="Siguiente">' + ic('chevron_right', 'text-[24px]') + '</button>' +
        '<button type="button" data-carrusel-pausa class="' + boton + '" aria-label="' + (carrusel.auto ? 'Pausar' : 'Reanudar') + ' el carrusel">' +
          ic(carrusel.auto ? 'pause' : 'play_arrow', 'text-[22px]') + '</button>' +
      '</div>' : '') +
    '</section>';
  }
  /* Rota cada 7 s; se detiene al pasar el ratón o el foco, del todo si la persona lo maneja, y no
     arranca con «reducir movimiento». El índice sobrevive a los repintados de la vista. */
  APP.trasPintar(function (raiz) {
    clearInterval(carrusel.reloj); carrusel.reloj = null;
    var sec = raiz.querySelector('[data-carrusel]');
    if (!sec) return;
    var diapos = [].slice.call(sec.querySelectorAll('[data-diapo]'));
    var n = diapos.length;
    if (n < 2) return;
    var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var encima = false;
    var cont = sec.querySelector('[data-diapos]');
    var pausa = sec.querySelector('[data-carrusel-pausa]');
    function ir(i) {
      carrusel.idx = (i + n) % n;
      diapos.forEach(function (d, k) {
        var a = k === carrusel.idx;
        d.classList.toggle('opacity-100', a); d.classList.toggle('visible', a);
        d.classList.toggle('opacity-0', !a); d.classList.toggle('invisible', !a);
        if (a) d.removeAttribute('aria-hidden'); else d.setAttribute('aria-hidden', 'true');
        var l = d.querySelector('a'); if (l) l.setAttribute('tabindex', a ? '0' : '-1');
      });
      sec.querySelectorAll('[data-carrusel-ir]').forEach(function (b, k) {
        var a = k === carrusel.idx, p = b.firstChild;
        if (a) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        p.className = 'block h-2.5 rounded-full transition-all ' + (a ? 'w-6 bg-primary' : 'w-2.5 bg-carbon/40 group-hover:bg-carbon/70');
      });
    }
    function pintarPausa() {
      pausa.setAttribute('aria-label', (carrusel.auto ? 'Pausar' : 'Reanudar') + ' el carrusel');
      pausa.innerHTML = ic(carrusel.auto ? 'pause' : 'play_arrow', 'text-[22px]');
      cont.setAttribute('aria-live', carrusel.auto ? 'off' : 'polite');
    }
    function detener() { carrusel.auto = false; pintarPausa(); }
    if (quieto && carrusel.auto) detener();
    carrusel.reloj = setInterval(function () {
      if (!sec.isConnected) { clearInterval(carrusel.reloj); carrusel.reloj = null; return; }
      if (carrusel.auto && !encima && !document.hidden) ir(carrusel.idx + 1);
    }, 7000);
    sec.addEventListener('mouseenter', function () { encima = true; });
    sec.addEventListener('mouseleave', function () { encima = false; });
    sec.addEventListener('focusin', function () { encima = true; });
    sec.addEventListener('focusout', function (ev) { if (!sec.contains(ev.relatedTarget)) encima = false; });
    sec.querySelector('[data-carrusel-anterior]').addEventListener('click', function () { detener(); ir(carrusel.idx - 1); });
    sec.querySelector('[data-carrusel-siguiente]').addEventListener('click', function () { detener(); ir(carrusel.idx + 1); });
    sec.querySelectorAll('[data-carrusel-ir]').forEach(function (b) {
      b.addEventListener('click', function () { detener(); ir(+b.getAttribute('data-carrusel-ir')); });
    });
    pausa.addEventListener('click', function () { carrusel.auto = !carrusel.auto; pintarPausa(); });
    /* deslizar con el dedo */
    var x0 = null, y0 = null;
    cont.addEventListener('touchstart', function (ev) { x0 = ev.changedTouches[0].clientX; y0 = ev.changedTouches[0].clientY; }, { passive: true });
    cont.addEventListener('touchend', function (ev) {
      if (x0 === null) return;
      var dx = ev.changedTouches[0].clientX - x0, dy = ev.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { detener(); ir(carrusel.idx + (dx < 0 ? 1 : -1)); }
    }, { passive: true });
    cont.addEventListener('touchcancel', function () { x0 = null; }, { passive: true });
  });
  /* Banners de la casa (assets/img/banners, fotos de campaña con la mitad izquierda libre para el
     texto): llevan a una categoría y solo salen si esa categoría tiene algo a la venta. */
  var BANNERS_CASA = [
    { cat: 'carnes', tono: 'oscuro', titulo: 'Pollo y cerdo para la mesa.', texto: 'Para toda la semana de la familia.', boton: 'Ver carnes' },
    { cat: 'bebidas', tono: 'claro', titulo: 'Para brindar en familia.', texto: 'Refrescos, maltas y jugos, también por cajas.', boton: 'Ver bebidas' }
  ];
  function bannersCasa() {
    var CO = RYM.compra || null;
    var hay = RYM.catalogoPublico().length > 0;
    var bs = BANNERS_CASA.filter(function (b) { return !hay || !CO || CO.contar(b.cat) > 0; });
    if (!bs.length) return '';
    return '<section data-banners-casa aria-label="Para la mesa de la familia" class="mb-8 grid gap-3 ' + (bs.length > 1 ? 'lg:grid-cols-2' : '') + '">' +
      bs.map(function (b) {
        var oscuro = b.tono === 'oscuro';
        return '<article data-banner-casa="' + b.cat + '" class="relative overflow-hidden rounded-card flex flex-col sm:block sm:aspect-[5/2] lg:aspect-[2/1] ' +
          (oscuro ? 'bg-carbon text-white' : 'bg-marfil text-carbon') + '">' +
          '<img src="' + href('assets/img/banners/banner-' + b.cat + '.webp') + '" alt="" loading="lazy" width="1200" height="600" class="block w-full aspect-[2/1] sm:aspect-auto sm:absolute sm:inset-0 sm:h-full object-cover"/>' +
          '<div class="hidden sm:block absolute inset-y-0 left-0 w-[72%] pointer-events-none bg-gradient-to-r ' +
            (oscuro ? 'from-black/75 via-black/40 to-transparent' : 'from-marfil/95 via-marfil/60 to-transparent') + '" aria-hidden="true"></div>' +
          '<div class="relative z-10 p-5 sm:absolute sm:inset-y-0 sm:left-0 sm:w-[52%] sm:p-6 lg:p-8 flex flex-col justify-center items-start">' +
            '<p class="font-titular italic font-extrabold text-[26px] sm:text-[30px] lg:text-[32px] leading-[1.05] mb-1.5 ' + (oscuro ? 'text-white' : 'text-primary') + '">' + esc(b.titulo) + '</p>' +
            '<p class="font-body-md text-body-md mb-3 ' + (oscuro ? 'text-white/90' : 'text-on-surface') + '">' + esc(b.texto) + '</p>' +
            '<a class="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-full font-label-md text-label-md font-bold ' +
              (oscuro ? 'bg-white text-primary hover:bg-marfil' : 'bg-primary text-on-primary hover:bg-primary-container') + '" href="' +
              href('app/tienda/resultados.html?cat=' + encodeURIComponent(b.cat)) + '">' + esc(b.boton) + ic('arrow_forward', 'text-[18px]') + '</a>' +
          '</div></article>';
      }).join('') + '</section>';
  }
  APP.gancho('inicio.heroe', heroe);
  APP.gancho('inicio.banners-casa', bannersCasa);
})();
