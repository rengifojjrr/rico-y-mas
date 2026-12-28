/* =========================================================================
   Rico y Más — La tarjeta «te llega una compra»
   -------------------------------------------------------------------------
   Quien compra le avisa a su familia con una imagen: «Mamá, el jueves te
   llega una compra», las fotos de lo que va y quién la manda. Nunca lleva
   precios, ni la dirección, ni el número del pedido.

   · Se dibuja en el teléfono (un <canvas>): no pasa por ningún servidor y
     nadie más la ve.
   · No se manda sola. El botón abre la lista de compartir del teléfono (ahí
     se escoge WhatsApp y a quién) y la persona toca «enviar». Donde el
     navegador no comparte imágenes (la computadora), se descarga y se abre
     WhatsApp con el mensaje escrito.
   · El día es el que ya promete el pedido (rym_pedido_envio: fecha elegida, o
     entre la mínima y la prometida), en hora de Cuba. Sin fecha, no se dice.
   · Sale con el pago confirmado y mientras el pedido va en camino: en las
     gracias (tienda/confirmacion) y en el pedido (tienda/pedido).
   ========================================================================= */
(function () {
  'use strict';
  var APP = window.APP, RYM = window.RYM, UI = window.UI;
  var esc = UI.esc, ic = UI.ic;
  var ANCHO = 1080, ALTO = 1350;
  var ROJO = '#b10b16', MARFIL = '#f8f2db', TINTA = '#2b2320', GRIS = '#5b524d';
  var ACTIVOS = ['por_aceptar', 'preparando', 'listo', 'despachado'];
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var ESCRITO = {};   /* cómo le dice, por compra (sobrevive a un repintado) */
  var CARTAS = {};    /* lo que se dibuja en cada sección, por su clave */

  /* ---- El día ---- */
  function hoyCuba() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Havana', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  function dia(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  }
  /* «el jueves», «entre el jueves y el viernes»; más lejos de seis días, con su
     fecha («el jueves 8 de enero»). Si ya pasó o no se sabe: ''. */
  function cuando(desde, hasta, hoy) {
    var a = dia(desde), b = dia(hasta) || a, h = dia(hoy || hoyCuba());
    a = a || b;
    if (!a || !b || b < h) return '';
    if (a < h) a = h;
    var lejos = (b - h) / 86400000 > 6;
    var uno = function (d) { return 'el ' + DIAS[d.getUTCDay()] + (lejos ? ' ' + d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()] : ''); };
    if (+a === +b) return +a === +h ? 'hoy' : uno(a);
    return 'entre ' + (+a === +h ? 'hoy' : uno(a)) + ' y ' + uno(b);
  }
  function frase(como, dias) {
    var x = (dias ? dias + ' ' : '') + 'te llega una compra';
    return como ? como + ', ' + x : x.charAt(0).toUpperCase() + x.slice(1);
  }
  function limpio(v) { return String(v || '').replace(/\s+/g, ' ').trim().slice(0, 24); }
  function primerNombre(v) { return limpio(String(v || '').trim().split(/\s+/)[0]); }

  /* ---- La sección ---- */
  function datosDe(pedidos, envios) {
    var items = [], desde = null, hasta = null, sinFecha = false;
    pedidos.forEach(function (p, n) {
      p.items.forEach(function (i) {
        var pr = RYM.producto(i.sku) || { nombre: i.nombre || i.sku, img: i.img };
        items.push({ nombre: pr.nombre || i.sku, img: pr.img, cant: i.cant });
      });
      var e = (envios && envios[n] && envios[n].envio) || {};
      var a = p.fechaEntrega || e.fecha_minima, b = p.fechaEntrega || e.fecha_prometida;
      if (!a || !b) { sinFecha = true; return; }
      if (!desde || a < desde) desde = a;
      if (!hasta || b > hasta) hasta = b;
    });
    return { items: items, cuando: sinFecha ? '' : cuando(desde, hasta) };
  }
  function seccion(clave, pedidos, envios, s) {
    var d = datosDe(pedidos, envios);
    if (!d.items.length) return '';
    var recibe = primerNombre(((pedidos[0] || {}).destino || {}).destinatario);
    var como = ESCRITO[clave] != null ? ESCRITO[clave] : recibe;
    CARTAS[clave] = { items: d.items, cuando: d.cuando, de: primerNombre(s && s.nombre) };
    return '<section data-tarjeta-llega="' + esc(clave) + '" class="rounded-card border border-outline-variant bg-surface-container-lowest p-4 sm:p-6">' +
      '<div class="flex flex-col sm:flex-row gap-5 sm:items-center">' +
        '<canvas width="' + ANCHO + '" height="' + ALTO + '" role="img" aria-label="' + esc(frase(como, d.cuando)) + '" class="w-[200px] sm:w-[240px] shrink-0 mx-auto sm:mx-0 rounded-card shadow-nivel-2 bg-marfil" style="aspect-ratio:4/5"></canvas>' +
        '<div class="min-w-0 flex-1 sm:max-w-md">' +
          '<h2 class="font-titular font-extrabold text-[26px] leading-tight text-primary">Avísale que le llega una compra</h2>' +
          '<p class="mt-1 mb-3 font-body-md text-body-md text-on-surface">Una tarjeta con las fotos de lo que va, sin precios.</p>' +
          '<label class="block font-label-md text-label-md text-on-surface mb-1" for="tarjeta-como">¿Cómo le dices?</label>' +
          '<input id="tarjeta-como" data-tarjeta-como type="text" maxlength="24" autocomplete="off" placeholder="Mamá, abuela, tío…" value="' + esc(como) + '" ' +
            'class="w-full h-12 px-3 mb-3 rounded-btn border border-outline-variant bg-surface-container-lowest font-body-lg text-body-lg text-on-surface"/>' +
          '<button type="button" data-tarjeta-enviar class="inline-flex w-full items-center justify-center gap-2 min-h-[52px] px-5 rounded-btn bg-primary text-on-primary font-body-lg text-body-lg font-bold hover:brightness-110">' +
            ic('share', 'text-[22px]') + 'Mandarla por WhatsApp</button>' +
          '<button type="button" data-tarjeta-bajar class="mt-1 inline-flex w-full items-center justify-center gap-1.5 min-h-[44px] px-4 font-label-md text-label-md text-primary underline underline-offset-2">Guardar la imagen</button>' +
          '<p class="font-body-sm text-body-sm text-on-surface-variant">Tú escoges a quién y tocas enviar: aquí no se manda nada solo.</p>' +
        '</div></div></section>';
  }

  /* ---- El dibujo ---- */
  var FOTOS = {};
  function foto(n) {
    if (!FOTOS[n]) FOTOS[n] = new Promise(function (listo) {
      var i = new Image();
      i.onload = function () { listo(i); };
      i.onerror = function () { delete FOTOS[n]; listo(null); };
      i.src = UI.srcImg(n);
    });
    return FOTOS[n];
  }
  function marca() {
    if (!FOTOS['*']) FOTOS['*'] = new Promise(function (listo) {
      var i = new Image();
      i.onload = function () { listo(i); };
      i.onerror = function () { delete FOTOS['*']; listo(null); };
      i.src = UI.href('assets/img/marca/logo-128.webp');
    });
    return FOTOS['*'];
  }
  function letras() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all(['800 90px "Open Sans Condensed"', 'italic 800 60px "Open Sans Condensed"', '700 30px "Open Sans"', '400 30px "Open Sans"']
      .map(function (f) { return document.fonts.load(f, 'Mamá ñ').catch(function () {}); }));
  }
  function caja(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  /* en renglones que caben; el último, con «…» si no alcanza */
  function renglones(c, texto, ancho, max) {
    var salida = [], actual = '';
    texto.split(' ').forEach(function (p) {
      var x = actual ? actual + ' ' + p : p;
      if (actual && c.measureText(x).width > ancho) { salida.push(actual); actual = p; } else actual = x;
    });
    salida.push(actual);
    if (salida.length > max) { salida = salida.slice(0, max); salida[max - 1] += '…'; }
    return salida.map(function (r) {
      while (r.length > 2 && c.measureText(r).width > ancho) r = r.replace(/…$/, '').slice(0, -1) + '…';
      return r;
    });
  }
  function dibujar(lienzo, carta, como) {
    var ver = carta.items.length > 6 ? carta.items.slice(0, 6) : carta.items;
    var mas = carta.items.length - ver.length;
    return Promise.all([letras(), marca()].concat(ver.map(function (i) { return foto(i.img); }))).then(function (r) {
      var c = lienzo.getContext('2d'), logo = r[1], fotos = r.slice(2), i, t;
      c.fillStyle = MARFIL; c.fillRect(0, 0, ANCHO, ALTO);
      /* la banda de la marca */
      c.fillStyle = ROJO; c.fillRect(0, 0, ANCHO, 130);
      if (logo) c.drawImage(logo, 48, 15, 100, 100);
      c.fillStyle = '#ffffff'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.font = 'italic 800 60px "Open Sans Condensed","Open Sans",sans-serif'; c.fillText('Rico y Más', 168, 66);
      /* el aviso */
      c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = ROJO;
      var tam = 112, lineas;
      do { tam -= 8; c.font = '800 ' + tam + 'px "Open Sans Condensed","Open Sans",sans-serif'; lineas = renglones(c, frase(como, carta.cuando), 960, 9); }
      while (lineas.length > 2 && tam > 80);
      if (lineas.length > 3) { tam = 68; c.font = '800 68px "Open Sans Condensed","Open Sans",sans-serif'; lineas = renglones(c, frase(como, carta.cuando), 960, 3); }
      /* renglones parejos: el ancho más corto que no agrega otro (que «compra» no quede sola) */
      for (var an = 920; an >= 480; an -= 40) {
        var otras = renglones(c, frase(como, carta.cuando), an, 9);
        if (otras.length > lineas.length || otras.some(function (l) { return c.measureText(l).width > an; })) break;
        lineas = otras;
      }
      var y = 170 + tam;
      lineas.forEach(function (l) { c.fillText(l, ANCHO / 2, y); y += Math.round(tam * 1.08); });
      /* las fotos: una grande, de dos a cuatro en dos columnas, y si no en tres */
      var n = ver.length, col = n === 1 ? 1 : n <= 4 ? 2 : 3, filas = Math.ceil(n / col), sep = 28;
      var arriba = y - Math.round(tam * 0.55), pie = 120 + (mas ? 56 : 0), alto = (ALTO - pie - arriba - sep * (filas - 1)) / filas;
      var ancho = col === 1 ? Math.min(760, alto) : (ANCHO - 112 - sep * (col - 1)) / col;
      alto = Math.min(alto, ancho * 1.3);
      var y0 = arriba + (ALTO - pie - arriba - alto * filas - sep * (filas - 1)) / 2;
      ver.forEach(function (it, k) {
        var fila = Math.floor(k / col), enFila = Math.min(col, n - fila * col), x0 = (ANCHO - ancho * enFila - sep * (enFila - 1)) / 2;
        var x = x0 + (k % col) * (ancho + sep), yy = y0 + fila * (alto + sep);
        c.fillStyle = '#ffffff'; caja(c, x, yy, ancho, alto, 28); c.fill();
        var letra = col === 3 ? 27 : 34;
        c.font = '700 ' + letra + 'px "Open Sans",sans-serif';
        var nombre = renglones(c, it.nombre, ancho - 36, 2), hn = nombre.length * letra * 1.22 + 26;
        var im = fotos[k];
        if (im) {
          var fw = im.naturalWidth || 512, fh = im.naturalHeight || 512, z = Math.min((ancho - 36) / fw, (alto - hn - 30) / fh);
          c.drawImage(im, x + (ancho - fw * z) / 2, yy + 18 + (alto - hn - 30 - fh * z) / 2, fw * z, fh * z);
        }
        c.fillStyle = TINTA;
        nombre.forEach(function (l, j) { c.fillText(l, x + ancho / 2, yy + alto - hn + letra + 4 + j * letra * 1.22); });
        if (it.cant > 1) {
          t = '× ' + it.cant; c.font = '700 34px "Open Sans",sans-serif';
          var w = c.measureText(t).width + 36;
          c.fillStyle = ROJO; caja(c, x + ancho - w - 14, yy + 14, w, 54, 27); c.fill();
          c.fillStyle = '#ffffff'; c.fillText(t, x + ancho - w / 2 - 14, yy + 53);
        }
      });
      c.fillStyle = TINTA;
      if (mas) { c.font = '700 36px "Open Sans",sans-serif'; c.fillText('y ' + mas + (mas === 1 ? ' producto más' : ' productos más'), ANCHO / 2, ALTO - 118); }
      if (carta.de) { c.font = '700 38px "Open Sans",sans-serif'; c.fillText('De parte de ' + carta.de, ANCHO / 2, ALTO - 66); }
      c.fillStyle = GRIS; c.font = '400 26px "Open Sans",sans-serif'; c.fillText('ricoymass.com', ANCHO / 2, ALTO - 24);
      return new Promise(function (listo) { lienzo.toBlob(listo, 'image/jpeg', 0.9); });
    });
  }

  /* ---- Mandar ---- */
  function mensaje(carta, como) {
    var x = carta.items.slice(0, 12).map(function (i) { return (i.cant > 1 ? i.cant + ' × ' : '') + i.nombre; });
    var mas = carta.items.length - x.length;
    return frase(como, carta.cuando) + '.\n\n' + x.map(function (l) { return '• ' + l; }).join('\n') + (mas ? '\ny ' + mas + ' más' : '');
  }
  function bajar(blob) {
    var a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = 'te-llega-una-compra.jpg';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
  }
  function archivo(blob) { try { return new File([blob], 'te-llega-una-compra.jpg', { type: 'image/jpeg' }); } catch (e) { return null; } }

  APP.trasPintar(function (raiz) {
    Array.prototype.forEach.call(raiz.querySelectorAll('[data-tarjeta-llega]'), function (sec) {
      var clave = sec.getAttribute('data-tarjeta-llega'), carta = CARTAS[clave];
      if (!carta || sec.hasAttribute('data-lista')) return;
      sec.setAttribute('data-lista', '');
      var lienzo = sec.querySelector('canvas'), campo = sec.querySelector('[data-tarjeta-como]');
      var hecha = null, turno = 0, espera = null;
      var como = function () { return limpio(campo.value); };
      function pintar() {
        var mio = ++turno;
        lienzo.setAttribute('aria-label', frase(como(), carta.cuando));
        hecha = dibujar(lienzo, carta, como()).then(function (b) { if (mio === turno) sec.setAttribute('data-dibujada', String(mio)); return b; });
        hecha.catch(function (e) { console.error('tarjeta', e); });
        return hecha;
      }
      pintar();
      campo.addEventListener('input', function () {
        ESCRITO[clave] = campo.value;
        clearTimeout(espera); espera = setTimeout(function () { espera = null; pintar(); }, 180);
      });
      function conImagen(fn) {
        if (espera) { clearTimeout(espera); espera = null; pintar(); }
        hecha.then(function (b) { if (!b) throw new Error('sin imagen'); return fn(b); })
          .catch(function () { UI.toast('No se pudo armar la imagen', 'Inténtalo otra vez en un momento.', 'error'); });
      }
      sec.querySelector('[data-tarjeta-bajar]').addEventListener('click', function () {
        conImagen(function (b) { bajar(b); UI.toast('Imagen guardada', 'Está en tus descargas.', 'check_circle'); });
      });
      sec.querySelector('[data-tarjeta-enviar]').addEventListener('click', function () {
        /* la ventana de WhatsApp se abre dentro del toque (si no, el navegador la bloquea) */
        var texto = mensaje(carta, como()), prueba = archivo(new Blob(['x'], { type: 'image/jpeg' }));
        var comparte = !!(prueba && navigator.share && navigator.canShare && navigator.canShare({ files: [prueba] }));
        if (!comparte) window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener');
        conImagen(function (b) {
          if (!comparte) {
            bajar(b);
            UI.toast('Guardamos la imagen', 'Agrégala al mensaje que se abrió en WhatsApp.', 'check_circle');
            return null;
          }
          return navigator.share({ files: [archivo(b)], text: texto }).catch(function (e) {
            if (e && e.name === 'AbortError') return;   /* cerró la lista: no pasó nada */
            bajar(b);
            UI.toast('Guardamos la imagen', 'Este navegador no la pudo compartir: mándala desde tus fotos o descargas.', 'info');
          });
        });
      });
    });
  });

  RYM.tarjeta = {
    cuando: cuando, frase: frase, mensaje: mensaje,
    /* en el pedido (rym-mod-logistica-tienda.js), mientras va en camino y sin nada por resolver */
    dePedido: function (p, envio, s) {
      if (!p || !s || ACTIVOS.indexOf(p.estado) < 0) return '';
      if (p.disputaId || p.entregaEstado === 'fallida' || p.direccionErrorEl) return '';
      if (envio && (envio.solicitudes || []).some(function (x) { return x.estado === 'pendiente'; })) return '';   /* pidió cancelarlo */
      return seccion(p.id, [p], [envio], s);
    },
    /* en las gracias (rym-mod-pagos-tienda.js), con el pago confirmado */
    deCompra: function (ids, s) {
      var pedidos = ids.map(function (id) { return RYM.pedido(id); }).filter(function (p) { return p && ACTIVOS.indexOf(p.estado) >= 0; });
      if (!pedidos.length || pedidos.length !== ids.length) return '';
      var L = RYM.log;
      var envios = pedidos.map(function (p) { return L && L.remoto() ? L.dato('comprador:pedido:' + p.id, 'rym_pedido_envio', { p_id: p.id }) : null; });
      return seccion(ids.join(','), pedidos, envios, s);
    }
  };
})();
