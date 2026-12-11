/* =========================================================================
   Rico y Más — sin conexión (sin-conexion.html)
   -------------------------------------------------------------------------
   Vuelve a la página pedida al haber señal y muestra la última copia de
   «Mis pedidos» y del carrito que guardó este dispositivo, solo si es de
   la sesión abierta aquí. (Fuera del HTML: la política de contenido no
   deja correr scripts en línea.)
   ========================================================================= */
(function () {
  'use strict';
  /* volver a la página que se pidió (solo una del propio sitio) */
  var desde = new URLSearchParams(location.search).get('desde') || '';
  if (!/^(app\/[a-z0-9-]+\/[a-z0-9-]+\.html|index\.html)(\?[\w=&%.,-]*)?$/.test(desde)) desde = 'app/tienda/inicio.html';
  function volver() { location.href = desde; }
  document.querySelector('[data-reintentar]').addEventListener('click', volver);
  window.addEventListener('online', volver);

  function leer(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  /* la misma firma de sesión que rym-mod-plataforma.js */
  function firma() {
    var s = leer('rym.sesion.remota.v1');
    var t = s && s.token ? String(s.token) : '';
    if (!t) return 'invitado';
    var h = 2166136261;
    for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return 's' + h.toString(16);
  }
  var c = leer('rym.sinconexion.v1');
  if (!c || c.firma !== firma()) return;
  /* el formato de fecha del sitio («24/10/2026 05:35 pm», hora de Cuba) */
  var guardado = '';
  try {
    var partes = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Havana', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true })
      .formatToParts(new Date(c.guardado)).forEach(function (x) { partes[x.type] = x.value; });
    guardado = partes.day + '/' + partes.month + '/' + partes.year + ' a las ' + partes.hour + ':' + partes.minute + ' ' + String(partes.dayPeriod || '').toLowerCase();
  } catch (e) { }
  var html = '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">Copia guardada en este dispositivo' + (guardado ? ' el ' + esc(guardado) : '') +
    ': los estados pueden haber cambiado desde entonces.</p>';
  if ((c.pedidos || []).length) {
    html += '<section class="rym-sin-conexion" data-copia-pedidos><h2 class="font-headline-sm text-headline-sm text-primary-container mb-1">Tus pedidos</h2><ul>' +
      c.pedidos.map(function (p) {
        return '<li class="py-3 border-b border-outline-variant last:border-0">' +
          '<p class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-label-md text-label-md"><span class="font-data-mono whitespace-nowrap">' + esc(p.id) + '</span>' +
            '<span class="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm">' + esc(p.estado) + '</span></p>' +
          '<p class="mt-1 font-body-sm text-body-sm text-on-surface-variant break-words">' + esc(p.comercio) + (p.creado ? ' · ' + esc(p.creado) : '') +
            (p.total ? ' · <span class="whitespace-nowrap">' + esc(p.total) + '</span>' : '') + '</p>' +
          ((p.items || []).length ? '<ul class="mt-1 font-body-sm text-body-sm text-on-surface space-y-0.5">' + p.items.map(function (i) {
            return '<li class="break-words">' + esc(i.cant + ' × ' + i.nombre) + '</li>';
          }).join('') + '</ul>' : '') +
          (p.ultimo ? '<p class="mt-1 font-body-sm text-body-sm text-on-surface-variant break-words">Último paso: ' + esc(p.ultimo.texto) + '</p>' : '') + '</li>';
      }).join('') + '</ul></section>';
  }
  if ((c.carrito || []).length) {
    html += '<section class="rym-sin-conexion" data-copia-carrito><h2 class="font-headline-sm text-headline-sm text-primary-container mb-1">Tu carrito</h2><ul>' +
      c.carrito.map(function (i) {
        return '<li class="py-2 flex justify-between gap-3 border-b border-outline-variant last:border-0 font-body-sm text-body-sm"><span class="min-w-0 break-words">' +
          esc(i.cant + ' × ' + i.nombre) + '</span><span class="shrink-0 whitespace-nowrap font-semibold">' + esc(i.total) + '</span></li>';
      }).join('') + '</ul><p class="mt-2 font-body-sm text-body-sm text-on-surface-variant">Los precios se confirman con la tasa del día al pagar.</p></section>';
  }
  document.querySelector('[data-copia]').innerHTML = html;
  /* con copia, el texto de arriba no dice que no hay nada guardado */
  if ((c.pedidos || []).length || (c.carrito || []).length) {
    document.querySelector('[data-explica]').textContent = 'Lo que ves abajo es lo último que guardamos en este dispositivo. Cuando vuelva la señal, Rico y Más sigue donde lo dejaste.';
  }
})();
