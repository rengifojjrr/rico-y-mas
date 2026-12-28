/* =========================================================================
   Rico y Más — Entrega en Cuba en la tienda: ubicación y «No llega»
   -------------------------------------------------------------------------
   RYM.ubicacion
     · actual() → id del municipio: el de la cuenta del comprador gana; si
       no, el elegido en este navegador (rym.ubicacion.v1); si no, la
       propuesta (La Habana › Plaza de la Revolución), con un aviso discreto.
     · elegir(id): lo guarda aquí y, con sesión de comprador, en la cuenta
       (rym_ubicacion_guardar); avisa qué productos del carrito no llegan.
     · abrir(): el selector provincia → municipio con búsqueda sin tildes.
     · cobertura(id) → rym_cobertura_municipio (en memoria por municipio):
       {municipio, zonas: {regular|pesado|refrigerado|express}, llega}.
     · llega(p) → true | false | null (aún no se sabe); noLlega(p) → el
       municipio o ''. Lo que no llega no se agrega ni se paga.
   La ficha (gancho producto.compra) promete «Llega a <municipio> en X–Y
   días · envío $…, gratis desde $…» con la tarifa de la zona y el tipo de
   envío real del producto (rym_envio_promesa, que también dice si el
   comercio está de vacaciones).
   La ubicación se dice una vez, en la cabecera, y no se pregunta al entrar
   (28/12/2026; antes salía una ventana nada más llegar): la ventana «¿A
   dónde enviamos?» sale al agregar el primer producto (pedir()) o cuando la
   persona toca la ubicación. Con una dirección predeterminada se usa esa sin
   preguntar. El aviso de la propuesta se va para siempre con «Entendido»
   (rym.ubicacion.aviso) y solo sale donde se
   mira el catálogo (nunca en la ficha ni al pagar). Las listas esconden lo que no
   llega (verNoLlegan() lo muestra igual). Las pruebas se saltan la ventana
   con window.RYM_SIN_PREGUNTAR_UBICACION.
     · envioGratis(items) → {desde, sub, falta} con el monto de envío gratis
       de la zona (rym.zonas_entrega, el mismo que cobra el servidor), o null
       si la zona no lo tiene o la compra va en varias entregas.
   Sin servidor, la cobertura se emula: el comercio de la demo (SEL-014)
   llega a La Habana, Artemisa y Mayabeque; los demás, a todo el país en
   envío regular; las tarifas son las de ejemplo de la tarifa plana.
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, btn = UI.btn;
  var CU = RYM.cuba;
  var CLAVE = 'rym.ubicacion.v1';
  var TIPOS = { regular: 'Regular', pesado: 'Pesado', refrigerado: 'Refrigerado', express: 'Express' };

  function remoto() { return RYM.modo === 'remoto' && !RYM.requiereServidor(); }
  function leer() { try { return JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; } }
  /* o: 'dir' cuando la ubicación la puso el checkout al seguir a la casa
     elegida (no el comprador en la tienda): así no le gana a la dirección
     predeterminada la próxima vez. */
  function escribir(id, o) { try { localStorage.setItem(CLAVE, JSON.stringify(o ? { id: id, t: Date.now(), o: o } : { id: id, t: Date.now() })); } catch (e) { } }
  function comprador() { var s = RYM.sesion(); return s && s.rol === 'comprador' ? s : null; }

  function actual() {
    var s = comprador(), l = leer();
    if (s && s.ubicacion && CU.municipio(s.ubicacion) && CU.atiende(s.ubicacion)) {
      if (!l || l.id !== s.ubicacion) escribir(s.ubicacion);
      return s.ubicacion;
    }
    /* una ubicación de una provincia donde (todavía) no entregamos no cuenta */
    if (l && CU.municipio(l.id) && CU.atiende(l.id)) return l.id;
    if (CU.atiende(CU.porOmision)) return CU.porOmision;
    var a = CU.activas()[0];
    return a ? a.municipios[0].id : CU.porOmision;
  }
  function propuesta() {
    var s = comprador(), l = leer();
    return !(l && CU.atiende(l.id)) && !(s && s.ubicacion && CU.atiende(s.ubicacion));
  }
  /* ¿La eligió el comprador en la tienda (y no el checkout al seguir a una casa)? */
  function elegidaEnTienda() { var l = leer(); return !propuesta() && !(l && l.o === 'dir' && l.id === actual()); }
  /* Sin ubicación elegida no se nombra un municipio (Sandy, 11/12/2026: nada
     de «Plaza de la Revolución»): se dice «El Capitolio, La Habana». La
     cobertura de la propuesta sigue siendo la de su municipio de omisión. */
  var NOMBRE_PROPUESTA = 'El Capitolio';
  function municipio(id) {
    var m = CU.municipio(id || actual());
    return !id && m && propuesta() ? Object.assign({}, m, { nombre: NOMBRE_PROPUESTA }) : m;
  }

  /* ---------------------------------------------------------------------
     Cobertura por municipio
     ------------------------------------------------------------------- */
  var ZONAS = {   /* tarifa plana de ejemplo: [tarifa, días mín., días máx., gratis desde] */
    habana: { regular: [3.5, 1, 3, 60], pesado: [5.6, 2, 4], refrigerado: [4.9, 1, 3], express: [4.9, 0, 1] },
    artemisa_mayabeque: { regular: [5, 2, 4, 80], pesado: [8, 3, 5], refrigerado: [7, 2, 4] },
    cabeceras: { regular: [7.5, 3, 6], pesado: [12, 4, 7] },
    resto: { regular: [9.5, 4, 8], pesado: [15.2, 5, 9] }
  };
  function emulada(m) {
    var tramo = CU.tramo(m), zonas = {}, llega = [];
    Object.keys(ZONAS[tramo]).forEach(function (t) {
      var z = ZONAS[tramo][t];
      zonas[t] = { tarifa_usd: z[0], dias_min: z[1], dias_max: z[2], gratis_desde_usd: z[3] || null, ejemplo: true };
    });
    (RYM.estado.sellers || []).forEach(function (s) {
      if (s.id !== 'SEL-014') llega.push({ seller_id: s.id, tipo: 'regular' });
      else if (/^(HAB|ART|MAY)$/.test(m.provincia_id)) ['regular', 'pesado', 'refrigerado'].forEach(function (t) { llega.push({ seller_id: s.id, tipo: t }); });
    });
    return { municipio: { id: m.id, nombre: m.nombre, provincia_id: m.provincia_id, provincia: m.provincia, tramo: tramo }, zonas: zonas, llega: llega };
  }
  var COB = {};
  function cargar(id) {
    var m = CU.municipio(id);
    if (!m) return Promise.resolve(null);
    if (!remoto()) return Promise.resolve(emulada(m));
    var c = COB[id];
    if (c && c.promesa && Date.now() - c.t < 300000) return c.promesa;
    c = COB[id] = { t: Date.now(), dato: c && c.dato };
    c.promesa = RYM.apiPublica('rym_cobertura_municipio', { p_municipio: id }).then(function (d) {
      var cambio = JSON.stringify(d) !== JSON.stringify(c.dato);
      c.dato = d;
      if (cambio) RYM._avisar('externo');
      return d;
    }, function () { c.t = 0; return c.dato || null; });
    return c.promesa;
  }
  /* Lo que hay ya (o null mientras llega: la vista se repinta sola). */
  function cobertura(id) {
    id = id || actual();
    var m = CU.municipio(id);
    if (!m) return null;
    if (!remoto()) return emulada(m);
    cargar(id);
    return COB[id].dato || null;
  }
  /* El tipo de envío de cada producto: el catálogo público aún no lo trae;
     la ficha lo aprende de rym_envio_promesa. */
  var APRENDIDO = {};
  function tipoDe(p) { return APRENDIDO[p.sku] || p.tipoEnvio || 'regular'; }
  function llega(p, id) {
    var c = p ? cobertura(id) : null;
    if (!c) return null;
    var t = tipoDe(p);
    return (c.llega || []).some(function (x) { return x.seller_id === p.sellerId && x.tipo === t; });
  }
  function noLlega(p, id) { return llega(p, id) === false ? municipio(id).nombre : ''; }

  /* Lo que no llega tampoco entra al carrito; sin ubicación elegida, se pide antes. */
  var agregarOriginal = RYM.carritoAgregar;
  function agregarSiLlega(sku) {
    var p = RYM.producto(sku);
    if (p && llega(p) === false) {
      return Promise.reject({ error: '«' + p.nombre + '» no llega a ' + municipio().nombre + ': elige otra ubicación para comprarlo.' });
    }
    return agregarOriginal.apply(this, arguments);
  }
  RYM.carritoAgregar = function () {
    var self = this, args = arguments;
    return pedir('Antes de agregar, dinos a dónde enviamos: así sabes si llega y cuánto cuesta el envío.')
      .then(function () { return agregarSiLlega.apply(self, args); });
  };

  /* ¿Se pregunta? (las pruebas y los buscadores, no) */
  function sinPreguntar() {
    return !!window.RYM_SIN_PREGUNTAR_UBICACION || /bot|crawl|spider|lighthouse|slurp|bingpreview/i.test(navigator.userAgent || '');
  }
  var pidiendo = null;
  function pedir(motivo) {
    if (!propuesta() || sinPreguntar()) return Promise.resolve();
    if (!pidiendo) {
      pidiendo = new Promise(function (ok, mal) {
        abrir({ motivo: motivo,
          alElegir: function () { pidiendo = null; ok(); },
          alCerrar: function () { pidiendo = null; mal({ error: 'Elige a dónde enviamos para agregar productos: así solo ves lo que llega a tu familia.' }); } });
      });
    }
    return pidiendo;
  }
  /* Las direcciones guardadas del comprador (con municipio). */
  function guardadas() {
    var s = comprador(), D = RYM.direcciones;
    return s && D ? (RYM.estado.direcciones[s.email] || []).filter(function (d) { return D.campos(d).municipioId; }) : [];
  }
  /* Ver también lo que no llega en las listas (en esta pestaña). */
  function verNoLlegan(v) {
    try {
      if (v === undefined) return sessionStorage.getItem('rym.verNoLlegan') === '1';
      if (v) sessionStorage.setItem('rym.verNoLlegan', '1'); else sessionStorage.removeItem('rym.verNoLlegan');
    } catch (e) { }
    return !!v;
  }

  /* ---------------------------------------------------------------------
     Elegir la ubicación
     ------------------------------------------------------------------- */
  function elegir(id, silencio) {
    var m = CU.municipio(id);
    if (!m) return Promise.reject({ error: 'Elige un municipio de la lista.' });
    if (!CU.atiende(id)) return Promise.reject({ error: 'Por ahora entregamos solo en ' + CU.soloEn() + '.' });
    escribir(id, silencio ? 'dir' : null);
    var s = comprador();
    var guardar = s && remoto() && s.ubicacion !== id
      ? RYM.api('rym_ubicacion_guardar', { p_municipio: id }, { recargar: true }).catch(function () { }) : Promise.resolve();
    return guardar.then(function () { return cargar(id); }).then(function () {
      var fuera = RYM.carrito().map(function (i) { return RYM.producto(i.sku); }).filter(function (p) { return p && llega(p, id) === false; });
      if (!silencio || fuera.length) UI.toast('Entregamos en ' + m.nombre + ', ' + m.provincia,
        fuera.length ? (fuera.length === 1 ? '«' + fuera[0].nombre + '» no llega' : fuera.length + ' productos de tu carrito no llegan') + ' a ' + m.nombre + ': quítalos o elige otra ubicación.'
          : 'Te mostramos lo que llega a tu familia.', fuera.length ? 'warning' : 'location_on');
      RYM._avisar('externo');
    });
  }

  var CLASE_ITEM = 'w-full flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-btn text-left font-body-sm text-body-sm hover:bg-surface-container-low';
  function lista(items, elegido) {
    return items.length ? '<ul class="divide-y divide-outline-variant">' + items.map(function (x) {
      var marcado = x.id === elegido;
      return '<li><button type="button" class="' + CLASE_ITEM + (marcado ? ' font-bold text-secondary' : ' text-on-surface') + '" ' + x.attr + (marcado ? ' aria-current="true"' : '') + '>' +
        '<span class="min-w-0"><span class="block break-words">' + esc(x.nombre) + '</span>' +
        (x.sub ? '<span class="block text-on-surface-variant font-normal">' + esc(x.sub) + '</span>' : '') + '</span>' +
        ic(marcado ? 'check' : 'chevron_right', 'text-[20px] shrink-0') + '</button></li>';
    }).join('') + '</ul>' : '<p class="py-4 font-body-sm text-body-sm text-on-surface-variant">No encontramos ese municipio: prueba con otra parte del nombre.</p>';
  }
  /* o: {motivo, alElegir(id), alCerrar()} (opcionales). */
  function abrir(o) {
    o = o && o.target ? {} : (o || {});
    var m = municipio(), elegido = false;
    var D = RYM.direcciones;
    var dirs = guardadas().filter(function (d) { return CU.atiende(D.campos(d).municipioId); });
    var provs = CU.activas(), una = provs.length === 1 ? provs[0] : null, solo = CU.soloEn();
    var conDirs = dirs.length ? '<p class="mt-1 mb-1 font-label-md text-label-md text-on-surface-variant">Tus direcciones</p>' +
      lista(dirs.map(function (d) {
        var c = D.campos(d);
        return { id: c.municipioId, nombre: (c.destinatario || c.nombre) + (c.nombre && c.destinatario ? ' · ' + c.nombre : ''), sub: c.municipio + ', ' + c.provincia,
          attr: 'data-ub-municipio="' + c.municipioId + '" data-ub-direccion="' + esc(d.id) + '"' };
      }), propuesta() ? null : m.id) +
      '<p class="mt-3 mb-1 font-label-md text-label-md text-on-surface-variant">Otro lugar</p>' : '';
    UI.modal('<h3 class="font-headline-sm text-headline-sm text-primary-container mb-1">¿A dónde enviamos?</h3>' +
      (solo ? '<p data-ub-solo class="flex items-start gap-1.5 mb-2 px-3 py-2 rounded-btn bg-secondary/10 font-body-sm text-body-sm text-on-surface">' +
        ic('info', 'text-[18px] text-secondary shrink-0') + '<span>Por ahora entregamos solo en <strong>' + esc(solo) + '</strong>. Pronto llegaremos a más provincias.</span></p>' : '') +
      '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">' + esc(o.motivo || (una ? 'Elige el municipio donde recibe tu familia: te mostramos lo que llega, con el plazo y el envío.'
        : 'Dinos dónde recibe tu familia en Cuba: te mostramos solo lo que llega ahí, con el plazo y el envío.')) + '</p>' +
      conDirs +
      '<button type="button" data-ub-gps class="' + CLASE_ITEM + ' text-secondary font-semibold mb-1">' +
        '<span class="flex items-center gap-2">' + ic('my_location', 'text-[20px]') + 'Usar mi ubicación (si estás en Cuba)</span>' + ic('chevron_right', 'text-[20px] shrink-0') + '</button>' +
      '<p data-ub-estado role="status" class="hidden mb-2 font-body-sm text-body-sm text-on-surface-variant"></p>' +
      '<label class="sr-only" for="ub-buscar">Busca tu municipio</label>' +
      '<input id="ub-buscar" data-ub-buscar type="search" autocomplete="off" enterkeyhint="search" placeholder="Busca el municipio (por ejemplo, ' + (una ? esc(una.municipios[Math.min(5, una.municipios.length - 1)].nombre) : 'Baracoa') + ')" ' +
        'class="w-full h-11 px-3 mb-2 rounded-btn border border-outline-variant bg-surface-container-low font-body-md text-body-md focus:border-secondary focus:ring-2 focus:ring-secondary/30 outline-none"/>' +
      '<div data-ub-lista class="max-h-[45vh] overflow-y-auto overscroll-contain -mx-1 px-1" aria-live="polite"></div>' +
      '<div class="rym-acciones mt-3">' + btn(propuesta() ? 'Ahora no' : 'Cerrar', { attr: 'data-cerrar' }) + '</div>',
      function (velo, cerrar) {
        var caja = velo.querySelector('[data-ub-lista]'), buscar = velo.querySelector('[data-ub-buscar]');
        var estado = velo.querySelector('[data-ub-estado]');
        var prov = una ? una.id : (propuesta() ? null : m.provincia_id);
        function decir(t) { estado.textContent = t; estado.classList.toggle('hidden', !t); }
        function tomar(boton, id) {
          UI.accion(boton, function () { return elegir(id); }, function () {
            elegido = true;
            cerrar();
            if (o.alElegir) o.alElegir(id);
          }, 'No se cambió la ubicación');
        }
        document.addEventListener('rym:modal-cerrado', function fin() {
          if (velo.isConnected) return;
          document.removeEventListener('rym:modal-cerrado', fin);
          if (!elegido && o.alCerrar) o.alCerrar();
        });
        function enlazarMunicipios(dentro) {
          dentro.querySelectorAll('[data-ub-municipio]').forEach(function (b) {
            b.addEventListener('click', function () { tomar(b, b.getAttribute('data-ub-municipio')); });
          });
        }
        function pintar() {
          var q = CU.clave(buscar.value);
          if (q) {
            var hallados = [];
            provs.forEach(function (p) {
              p.municipios.forEach(function (x) { if (CU.clave(x.nombre).indexOf(q) >= 0 || CU.clave(p.nombre).indexOf(q) === 0) hallados.push(x); });
            });
            var otro = null;
            if (!hallados.length && solo) {
              CU.provincias.some(function (p) {
                return p.municipios.some(function (x) { if (CU.clave(x.nombre).indexOf(q) >= 0 || CU.clave(p.nombre).indexOf(q) === 0) { otro = x; return true; } return false; });
              });
            }
            caja.innerHTML = otro ? '<p data-ub-fuera class="py-4 font-body-sm text-body-sm text-on-surface-variant">Todavía no entregamos en ' + esc(otro.nombre) + ', ' + esc(otro.provincia) +
                ': por ahora solo en ' + esc(solo) + '. Pronto llegaremos a más lugares.</p>'
              : lista(hallados.slice(0, 40).map(function (x) {
                return { id: x.id, nombre: x.nombre, sub: x.provincia, attr: 'data-ub-municipio="' + x.id + '"' };
              }), m.id);
          } else if (prov) {
            var p = CU.provincia(prov);
            caja.innerHTML = (una ? '' : '<button type="button" data-ub-volver class="inline-flex items-center gap-1 min-h-[44px] px-2 mb-1 font-label-md text-label-md text-secondary hover:underline">' +
              ic('chevron_left', 'text-[18px]') + 'Provincias</button>') +
              '<p class="px-3 pb-1 font-label-md text-label-md text-on-surface-variant">' + esc(p.nombre) + '</p>' +
              lista(p.municipios.map(function (x) { return { id: x.id, nombre: x.nombre, attr: 'data-ub-municipio="' + x.id + '"' }; }), m.id);
          } else {
            caja.innerHTML = lista(provs.map(function (p) {
              return { id: p.id, nombre: p.nombre, sub: p.municipios.length + ' municipios', attr: 'data-ub-provincia="' + p.id + '"' };
            }), propuesta() ? null : m.provincia_id);
          }
          caja.querySelectorAll('[data-ub-provincia]').forEach(function (b) {
            b.addEventListener('click', function () { prov = b.getAttribute('data-ub-provincia'); pintar(); caja.scrollTop = 0; });
          });
          var v = caja.querySelector('[data-ub-volver]');
          if (v) v.addEventListener('click', function () { prov = null; pintar(); });
          enlazarMunicipios(caja);
        }
        enlazarMunicipios(velo.querySelector('.rym-modal'));   // las direcciones guardadas
        var gps = velo.querySelector('[data-ub-gps]');
        gps.addEventListener('click', function () {
          if (!navigator.geolocation) { decir('Este navegador no da tu ubicación: busca el municipio abajo.'); return; }
          decir('Buscando tu ubicación…');
          navigator.geolocation.getCurrentPosition(function (pos) {
            var lat = pos.coords.latitude, lng = pos.coords.longitude, M = RYM.mapa;
            if (!M || !M.enCuba(lat, lng)) { decir('Estás fuera de Cuba: busca abajo el municipio donde recibe tu familia.'); return; }
            M.inverso(lat, lng).then(function (info) {
              var mu = M.municipio(info, lat, lng);
              if (!mu) { decir('No reconocimos el municipio de tu ubicación: búscalo abajo.'); return; }
              if (!CU.atiende(mu.id)) { decir('Estás en ' + mu.provincia + ': por ahora entregamos solo en ' + solo + '. Elige abajo dónde recibe tu familia.'); return; }
              decir('');
              tomar(gps, mu.id);
            });
          }, function () { decir('No pudimos usar tu ubicación (revisa el permiso del navegador): busca el municipio abajo.'); },
          { timeout: 12000, maximumAge: 300000 });
        });
        buscar.addEventListener('input', pintar);
        pintar();
        if (!UI.tactil() && !dirs.length) buscar.focus();
      });
  }

  /* ---------------------------------------------------------------------
     Ficha: la promesa de entrega a la ubicación
     ------------------------------------------------------------------- */
  var PROMESAS = {};
  function promesa(p) {
    if (!remoto()) return null;
    var id = actual(), k = p.sku + '|' + id, c = PROMESAS[k];
    if (!c) {
      c = PROMESAS[k] = { dato: null };
      RYM.api('rym_envio_promesa', { p_sku: p.sku, p_estado: id }).then(function (d) {
        c.dato = d || {};
        if (d && d.tipo_envio) APRENDIDO[p.sku] = d.tipo_envio;
        RYM._avisar('externo');
      }, function () { c.dato = {}; });
    }
    return c.dato;
  }
  /* Cuánto falta para el envío gratis. La regla es la de la zona de entrega
     en la base (gratis_desde_usd); si no existe, no se dice nada. Con más de
     una entrega (varios comercios o tipos de envío) cada una tiene su cuenta
     y un solo número mentiría: tampoco se dice. */
  function envioGratis(items, cob) {
    var c = cob || cobertura();
    if (!c || !c.zonas || !items || !items.length) return null;
    var grupo = null, sub = 0, todos = true, varios = false;
    items.forEach(function (i) {
      var p = RYM.producto(i.sku);
      if (!p) return;
      var k = p.sellerId + '|' + tipoDe(p);
      if (grupo && grupo !== k) varios = true;
      grupo = k;
      sub += p.precioUsd * i.cant;
      if (!p.envioGratis) todos = false;
    });
    var z = grupo && c.zonas[grupo.split('|')[1]];
    var desde = z ? Number(z.gratis_desde_usd) : 0;
    if (varios || !desde) return null;
    sub = Math.round(sub * 100) / 100;
    return { desde: desde, sub: sub, falta: todos ? 0 : Math.max(0, Math.round((desde - sub) * 100) / 100) };
  }
  function zonaTexto(z) {
    return 'envío ' + RYM.fmtUsd(z.tarifa_usd) + (z.gratis_desde_usd ? ', gratis desde ' + RYM.fmtUsd(z.gratis_desde_usd) : '');
  }
  function promesaHtml(p) {
    var m = municipio(), c = cobertura(), r = promesa(p);
    var cambiar = '<button type="button" data-ubicacion-abrir class="rym-tocable font-label-md text-label-md font-bold text-primary underline underline-offset-2">Cambiar ubicación</button>';
    /* el lugar ya está a la vista en la cabecera: aquí lo lee el lector de pantalla */
    var lugar = '<span class="sr-only"> a ' + esc(m.nombre) + '</span>';
    if (!c || (remoto() && !r)) {
      return '<p class="flex items-center gap-1.5 font-body-sm text-body-sm text-on-surface-variant">' + ic('progress_activity', 'text-[18px] animate-spin') +
        'Calculando la entrega' + lugar + '…</p>';
    }
    var t = tipoDe(p), z = (c.zonas || {})[t];
    if (llega(p) === false || (r && r.no_llega)) {
      return '<p class="flex items-start gap-1.5 font-body-sm text-body-sm font-bold text-error" data-no-llega>' + ic('block', 'text-[18px] shrink-0') +
        '<span>No llega a ' + esc(m.nombre) + '</span></p>' +
        '<p class="ml-6 font-body-sm text-body-sm text-on-surface-variant">Este comercio no entrega ' + (t === 'regular' ? '' : 'productos de envío ' + esc(TIPOS[t].toLowerCase()) + ' ') +
        'en ' + esc(m.nombre) + ', ' + esc(m.provincia) + '. ' + cambiar + '</p>';
    }
    if (r && r.vacaciones) {
      return '<p class="flex items-start gap-1.5 font-body-sm text-body-sm text-on-warning-container bg-warning-container rounded-btn px-3 py-2" data-vacaciones>' +
        ic('beach_access', 'text-[18px] shrink-0') + '<span>El comercio está de vacaciones' + (r.vacaciones.hasta ? ' hasta el ' + esc(RYM.log.fecha(r.vacaciones.hasta, true)) : '') +
        ' y no recibe pedidos por ahora.' + (r.vacaciones.mensaje ? ' «' + esc(r.vacaciones.mensaje) + '»' : '') + '</span></p>';
    }
    /* Los días: los del servidor (preparación del comercio + zona), los mismos
       que promete el checkout; sin él, los de la zona. */
    var o = r && r.opciones && r.opciones[0];
    var dias = o ? { min: o.dias_min, max: o.dias_max } : { min: z && z.dias_min, max: z && z.dias_max };
    return '<p class="flex items-start gap-1.5 font-body-sm text-body-sm text-tertiary font-semibold" data-promesa-texto>' + ic('local_shipping', 'text-[18px] shrink-0') +
      '<span>Llega' + lugar + (z ? ' en ' + dias.min + '–' + dias.max + ' días · ' + zonaTexto(z) : '') + '</span></p>' +
      '<p class="ml-6 font-body-sm text-body-sm text-on-surface-variant">' + (t !== 'regular' ? 'Envío ' + esc(TIPOS[t].toLowerCase()) + ' · ' : '') +
        'A domicilio de 8:00 a 20:00. ' + (z && z.ejemplo ? '<span class="text-[12px]">Tarifa de ejemplo.</span> ' : '') + cambiar + '</p>';
  }
  APP.gancho('producto.compra', function (ctx) {
    var p = ctx.producto;
    return p ? '<div data-rym-envio-promesa data-sku="' + esc(p.sku) + '" class="mt-3">' + promesaHtml(p) + '</div>' : '';
  });

  /* ---------------------------------------------------------------------
     Tras pintar: botones de la cabecera, aviso de la propuesta y la ficha
     ------------------------------------------------------------------- */
  /* Al entrar no se pregunta nada: si la cuenta tiene una dirección de
     siempre (la predeterminada, o la única), se usa esa en silencio. */
  var VISTAS_TIENDA = /^tienda\/(inicio|resultados|categorias|coleccion|combos|producto|seller|carrito|favoritos)$/;
  var usada = false;
  function usarLaDeSiempre(vista) {
    if (usada || !propuesta() || sinPreguntar() || !VISTAS_TIENDA.test(vista || '') || !comprador()) return;
    var g = guardadas(), pre = g.find(function (d) { return d.predeterminada; }) || (g.length === 1 ? g[0] : null);
    if (!pre) return;
    usada = true;
    elegir(RYM.direcciones.campos(pre).municipioId, true).catch(function () { });
  }
  var CLAVE_AVISO = 'rym.ubicacion.aviso';
  function avisoVisto(v) {
    try {
      if (v) localStorage.setItem(CLAVE_AVISO, '1');
      return localStorage.getItem(CLAVE_AVISO) === '1';
    } catch (e) { return !!v; }
  }

  APP.trasPintar(function (raiz, vista) {
    raiz.querySelectorAll('[data-ubicacion-abrir]').forEach(function (b) { b.addEventListener('click', function () { abrir(); }); });
    usarLaDeSiempre(vista);
    var main = raiz.querySelector('main');
    if (main && propuesta() && !avisoVisto() && !main.querySelector('[data-ubicacion-propuesta]') && /^tienda\/(inicio|resultados|categorias|coleccion|combos)$/.test(vista || '')) {
      /* una línea: el lugar ya está escrito en la cabecera */
      main.insertAdjacentHTML('afterbegin', '<p data-ubicacion-propuesta class="flex items-center gap-x-3 mb-3 lg:mb-4 px-3 rounded-btn bg-marfil font-body-sm text-body-sm text-on-surface">' +
        ic('location_on', 'text-[18px] text-primary hidden sm:inline-block') + '<span>¿Envías a otro lugar?</span>' +
        '<button type="button" data-ubicacion-abrir class="rym-tocable font-label-md text-label-md text-secondary hover:underline">Cambiar</button>' +
        '<button type="button" data-ubicacion-ok class="rym-tocable ml-auto font-label-md text-label-md text-on-surface-variant hover:underline">Entendido</button></p>');
      var aviso = main.querySelector('[data-ubicacion-propuesta]');
      aviso.querySelector('[data-ubicacion-abrir]').addEventListener('click', function () { abrir(); });
      aviso.querySelector('[data-ubicacion-ok]').addEventListener('click', function () { avisoVisto(true); aviso.remove(); });
    }
    if (vista === 'tienda/producto') {
      var caja = raiz.querySelector('[data-rym-envio-promesa]');
      var p = caja && RYM.producto(caja.getAttribute('data-sku'));
      var r = p && PROMESAS[p.sku + '|' + actual()];
      if (p && (llega(p) === false || (r && r.dato && (r.dato.no_llega || r.dato.vacaciones)))) {
        (caja.closest('aside') || raiz).querySelectorAll('[data-agregar],[data-comprar]').forEach(function (b) {
          b.disabled = true;
          b.classList.add('opacity-50', 'cursor-not-allowed');
          b.title = r && r.dato && r.dato.vacaciones && !r.dato.no_llega ? 'El comercio está de vacaciones' : 'No llega a ' + municipio().nombre;
        });
      }
    }
  });

  /* Con sesión y sin ubicación en la cuenta, la de este navegador pasa a la cuenta (una vez). */
  var subida = false;
  RYM.suscribir(function () {
    var s = comprador(), l = leer();
    if (subida || !s || s.ubicacion || !l || !remoto() || !CU.municipio(l.id)) return;
    subida = true;
    RYM.api('rym_ubicacion_guardar', { p_municipio: l.id }).catch(function () { });
  });

  RYM.ubicacion = { actual: actual, municipio: municipio, propuesta: propuesta, elegidaEnTienda: elegidaEnTienda, elegir: elegir, abrir: abrir, pedir: pedir, verNoLlegan: verNoLlegan,
    cobertura: cobertura, cargar: cargar, llega: llega, noLlega: noLlega, envioGratis: envioGratis, tipo: tipoDe, TIPOS: TIPOS, emulada: emulada };
})();
