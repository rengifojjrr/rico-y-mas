/* =========================================================================
   Rico y Más — service worker
   -------------------------------------------------------------------------
   Lo genera tools/generar_paginas.py: no se edita a mano.
   · Solo guarda archivos estáticos del propio sitio (páginas, scripts,
     hojas, fuentes e imágenes de assets/): nunca una respuesta de la API
     (otro origen, POST), así que nunca sirve datos de una sesión a otra.
   · Al instalarse guarda el armazón de la tienda (PRECACHE); lo demás, la
     primera vez que se pide. Todo vive en la caché de VERSION, la huella
     de lo que puede guardar: si un archivo cambia (y se regenera), cambia
     la versión, el navegador instala este service worker de nuevo y borra
     las cachés viejas.
   · La configuración del backend (RED_PRIMERO: rym-config.js) se pide
     primero a la red; la copia guardada solo se usa sin señal (o si la red
     tarda más de ESPERA_RED). Cambiarla no obliga a regenerar y ningún
     navegador se queda con la dirección vieja.
   · Lo demás se sirve desde la caché (rápido y sin señal) y se revalida en
     segundo plano: si se publicó un archivo sin regenerar, la visita
     siguiente ya trae el nuevo. Una página que no está y no se puede bajar
     lleva a sin-conexion.html.
   ========================================================================= */
'use strict';
var VERSION = 'rym-54e8f4b7f3275667';
var PRECACHE = [
  "index.html",
  "sin-conexion.html",
  "manifest.webmanifest",
  "assets/css/rym-tailwind.css",
  "assets/css/rym.css",
  "assets/fuentes/fuentes.css",
  "assets/fuentes/jetbrains-500.woff2",
  "assets/fuentes/material-symbols-subset.woff2",
  "assets/fuentes/opensans-condensada-italica.woff2",
  "assets/fuentes/opensans-condensada.woff2",
  "assets/fuentes/opensans.woff2",
  "assets/img/app/icono-32.png",
  "assets/img/app/icono-180.png",
  "assets/img/app/icono-192.png",
  "assets/img/app/icono-512.png",
  "assets/js/rym-config.js",
  "assets/js/rym-plataforma.js",
  "assets/js/rym-datos.js",
  "assets/js/rym-store.js",
  "assets/js/rym-remoto.js",
  "assets/js/rym-cuba.js",
  "assets/js/rym-ui.js",
  "assets/js/rym-app.js",
  "assets/js/rym-vistas-tienda.js",
  "assets/js/vendor/qrcode-generator/qrcode.js",
  "assets/js/rym-mod-archivos.js",
  "assets/js/rym-mod-catalogo.js",
  "assets/js/rym-mod-compra-tienda.js",
  "assets/js/rym-mod-comunicacion-chat.js",
  "assets/js/rym-mod-comunicacion-confianza.js",
  "assets/js/rym-mod-comunicacion-cuenta.js",
  "assets/js/rym-mod-comunicacion-disputas.js",
  "assets/js/rym-mod-comunicacion.js",
  "assets/js/rym-mod-crecimiento-analitica.js",
  "assets/js/rym-mod-crecimiento-tienda.js",
  "assets/js/rym-mod-crecimiento.js",
  "assets/js/rym-mod-cuba-tienda.js",
  "assets/js/rym-mod-cuentas-direcciones.js",
  "assets/js/rym-mod-cuentas.js",
  "assets/js/rym-mod-logistica-base.js",
  "assets/js/rym-mod-logistica-tienda.js",
  "assets/js/rym-mod-logistica.js",
  "assets/js/rym-mod-pagos-tienda.js",
  "assets/js/rym-mod-pagos.js",
  "assets/js/rym-mod-plataforma.js",
  "assets/js/rym-mod-qr.js",
  "app/tienda/inicio.html",
  "app/tienda/resultados.html",
  "app/tienda/producto.html",
  "app/tienda/carrito.html",
  "app/tienda/checkout.html",
  "app/tienda/confirmacion.html",
  "app/tienda/pedidos.html",
  "app/tienda/pedido.html",
  "app/tienda/reclamo.html",
  "app/tienda/cuenta.html",
  "app/tienda/direcciones.html",
  "app/tienda/favoritos.html",
  "app/tienda/seller.html",
  "app/tienda/categorias.html",
  "app/tienda/combos.html",
  "app/tienda/notificaciones.html",
  "app/tienda/resenas.html",
  "app/tienda/soporte.html",
  "app/tienda/coleccion.html",
  "app/tienda/pago.html",
  "app/tienda/recibo.html",
  "app/tienda/reembolsos.html"
];
var CACHEABLE = new RegExp("^(app/[a-z0-9-]+/[a-z0-9-]+\\.html|assets/.+\\.(js|css|woff2|png|svg|webp|jpg|ico)|index\\.html|sin-conexion\\.html|manifest\\.webmanifest)$");
var RED_PRIMERO = ["assets/js/rym-config.js"];
var ESPERA_RED = 4000;

function ruta(url) {
  var base = self.registration.scope;
  if (url.indexOf(base) !== 0) return null;
  var p = url.slice(base.length).split(/[?#]/)[0];
  return p === '' ? 'index.html' : p;
}
function guardar(cache, clave, respuesta) {
  if (respuesta && respuesta.ok && respuesta.status === 200 && respuesta.type === 'basic') {
    return cache.put(clave, respuesta.clone()).catch(function () { }).then(function () { return respuesta; });
  }
  return respuesta;
}
/* La respuesta de la red si llega bien; si falla, no llega a tiempo o no
   está bien, la copia guardada (y sin copia, lo que diga la red). */
function redPrimero(cache, clave, red) {
  return new Promise(function (resolver, rechazar) {
    var listo = false;
    function dar(r) { if (!listo) { listo = true; resolver(r); } }
    function guardada(siNo) {
      return cache.match(clave).then(function (g) { if (g) dar(g); else if (siNo) siNo(); }, function () { if (siNo) siNo(); });
    }
    red.then(function (r) {
      if (r.ok) dar(r); else guardada(function () { dar(r); });
    }, function (err) {
      guardada(function () { if (!listo) { listo = true; rechazar(err); } });
    });
    setTimeout(function () { guardada(null); }, ESPERA_RED);
  });
}

self.addEventListener('install', function (ev) {
  ev.waitUntil(caches.open(VERSION).then(function (cache) {
    return Promise.all(PRECACHE.map(function (p) {
      var url = new URL(p, self.registration.scope).href;
      /* no-cache: revalida con el servidor (304 si no cambió), así no guarda
         una copia vieja del caché HTTP con la versión nueva */
      return fetch(new Request(url, { cache: 'no-cache', credentials: 'same-origin' })).then(function (r) {
        if (!r.ok) throw new Error('No se pudo guardar ' + p + ' (' + r.status + ')');
        return cache.put(url, r);
      });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(caches.keys().then(function (claves) {
    return Promise.all(claves.filter(function (k) { return k.indexOf('rym-') === 0 && k !== VERSION; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (ev) {
  if (ev.data === 'version' && ev.source) ev.source.postMessage({ version: VERSION });
});

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      /* la API y todo lo ajeno, directo a la red */
  var p = ruta(url.href);
  if (p === null || !CACHEABLE.test(p)) return;
  var clave = new URL(p, self.registration.scope).href;  /* sin la consulta: ?sku=… es la misma página */
  var abierta = caches.open(VERSION);
  if (RED_PRIMERO.indexOf(p) >= 0) {
    var red = fetch(new Request(clave, { cache: 'no-cache', credentials: 'same-origin' }));
    var guardadaRed = Promise.all([abierta, red]).then(function (x) { return guardar(x[0], clave, x[1]); });
    ev.waitUntil(guardadaRed.catch(function () { }));
    ev.respondWith(abierta.then(function (cache) { return redPrimero(cache, clave, guardadaRed); }));
    return;
  }
  var enCache = abierta.then(function (cache) { return cache.match(clave); });
  ev.respondWith(Promise.all([abierta, enCache]).then(function (x) {
    if (x[1]) return x[1];
    return fetch(req).then(function (r) { return guardar(x[0], clave, r); }, function (err) {
      if (req.mode !== 'navigate') throw err;
      return Response.redirect(new URL('sin-conexion.html?desde=' + encodeURIComponent(p + url.search), self.registration.scope).href, 302);
    });
  }));
  /* lo servido desde la caché se revalida en segundo plano (con el caché
     HTTP del navegador: sin pedirlo de nuevo mientras siga fresco) */
  ev.waitUntil(Promise.all([abierta, enCache]).then(function (x) {
    if (!x[1]) return null;
    return fetch(new Request(clave, { credentials: 'same-origin' })).then(function (r) { return guardar(x[0], clave, r); });
  }).catch(function () { }));
});
