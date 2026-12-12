/* =========================================================================
   Rico y Más — Reparto en Cuba (área del repartidor)
   -------------------------------------------------------------------------
   reparto/index: las entregas del día de su zona, agrupadas por franja, con
   lo que el repartidor necesita en la puerta (quién recibe, sus teléfonos
   para llamar con un toque, la dirección con sus entre calles y su reparto,
   las referencias, la persona autorizada y el carnet enmascarado) y tres
   acciones al alcance del pulgar:
     · Entregado: foto obligatoria (la cámara del teléfono), quién recibió
       (el destinatario o la persona autorizada), su nombre y que es mayor de
       edad → rym_entrega_entregado.
     · No se pudo entregar: el motivo → rym_entrega_fallida (el comprador la
       reprograma o, a los días del ajuste, se cancela con reembolso).
     · Dirección con error: qué está mal → rym_direccion_error (el comprador
       tiene las horas del ajuste para corregirla).
   Además, las próximas (reprogramadas o con fecha elegida), las fallidas que
   esperan reprogramación y las hechas hoy. Pensada para una mano: botones
   grandes abajo de cada tarjeta y pestañas arriba. Sin mapas.
   Solo con el servidor (en modo local lo dice).
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, btn = UI.btn;
  function L() { return RYM.log; }

  var CLAVE = 'reparto:entregas';
  var pestana = 'hoy';
  var MOTIVOS = ['No había nadie en la casa', 'No contestan el teléfono', 'Quien recibe rechazó el pedido', 'No encontré la dirección'];
  var TIPOS = { pesado: ['Pesado', 'ambar', 'weight'], refrigerado: ['Refrigerado', 'azul', 'ac_unit'], express: ['Express', 'rojo', 'bolt'] };

  function datos() { return L().dato(CLAVE, 'rym_repartidor_entregas', {}, 30000); }

  /* Las entregas en cuatro grupos: hoy (por franja), próximas, fallidas y hechas hoy. */
  function repartir(d) {
    var hoy = String(d.hoy || '').slice(0, 10);
    var g = { hoy: [], proximas: [], fallidas: [], hechas: d.hechas_hoy || [] };
    (d.entregas || []).forEach(function (e) {
      if (e.entrega_estado === 'fallida') g.fallidas.push(e);
      else if (e.fecha_entrega && String(e.fecha_entrega).slice(0, 10) > hoy) g.proximas.push(e);
      else g.hoy.push(e);
    });
    return g;
  }

  function telefono(t, grande) {
    if (!t) return '';
    var m = /^\+53(\d)(\d{3})(\d{4})$/.exec(t);
    var legible = m ? '+53 ' + m[1] + ' ' + m[2] + ' ' + m[3] : t;
    var href = 'tel:' + String(t).replace(/[^0-9+]/g, '');
    return grande
      ? '<a href="' + esc(href) + '" data-llamar class="inline-flex items-center justify-center gap-2 w-full min-h-[48px] px-4 rounded-btn border border-secondary text-secondary font-label-md text-label-md">' +
        ic('call', 'text-[20px]') + 'Llamar <span class="rym-num">' + esc(legible) + '</span></a>'
      : '<a href="' + esc(href) + '" class="rym-tocable text-secondary hover:underline rym-num">' + esc(legible) + '</a>';
  }

  function tarjeta(e, conAcciones) {
    var x = e.destinatario || {};
    var t = TIPOS[e.tipo_envio];
    var chips = (t ? L().chip(t[0], t[1], t[2]) : '') +
      (e.entrega_estado === 'reprogramada' ? L().chip('Reprogramada', 'ambar', 'event') : '') +
      (e.entrega_intentos > 0 ? L().chip('Intento ' + (e.entrega_intentos + 1), 'gris', 'replay') : '') +
      (e.fecha_entrega ? L().chip(L().fecha(e.fecha_entrega), 'gris', 'calendar_today') : '');
    var cant = (e.items || []).reduce(function (n, i) { return n + (i.cant || 0); }, 0);
    var error = !!e.direccion_error_el;
    return '<article data-entrega="' + esc(e.id) + '" class="rounded-card border ' + (error ? 'border-error' : 'border-outline-variant') + ' bg-surface-container-lowest p-4">' +
      '<div class="flex flex-wrap items-center justify-between gap-2 mb-2"><span class="font-data-mono text-data-mono text-on-surface-variant rym-id">' + esc(e.id) + '</span>' +
        '<span class="flex flex-wrap gap-1">' + chips + '</span></div>' +
      (x.oculto ? '<p class="font-body-sm text-body-sm text-on-surface-variant">Datos ocultos · ' + esc([x.municipio, x.provincia].filter(Boolean).join(', ')) + '</p>' :
        '<p class="font-headline-sm text-headline-sm text-on-surface break-words" data-recibe>' + esc(x.nombre || '') + '</p>' +
        '<p class="font-body-md text-body-md text-on-surface mt-1 break-words">' + esc(x.direccion || '') + '</p>' +
        '<p class="font-body-sm text-body-sm text-on-surface-variant break-words">' + esc([x.entre_calles, x.reparto].filter(Boolean).join(' · ')) + '</p>' +
        '<p class="font-body-sm text-body-sm text-on-surface font-semibold">' + esc([x.municipio, x.provincia].filter(Boolean).join(', ')) + '</p>' +
        (L().enlaceMapa ? L().enlaceMapa(x) : '') +
        (x.referencia ? '<p class="font-body-sm text-body-sm text-on-surface-variant mt-1 break-words">' + ic('info', 'text-[16px] align-middle') + ' ' + esc(x.referencia) + '</p>' : '') +
        '<div class="mt-3 space-y-2">' + telefono(x.telefono, true) +
          (x.telefono_alterno ? '<p class="font-body-sm text-body-sm text-on-surface-variant">Alterno: ' + telefono(x.telefono_alterno) + '</p>' : '') + '</div>' +
        (x.autorizado_nombre ? '<p class="mt-2 font-body-sm text-body-sm text-on-surface">' + ic('how_to_reg', 'text-[16px] align-middle') + ' Autorizado: <strong>' + esc(x.autorizado_nombre) + '</strong>' +
          (x.autorizado_telefono ? ' · ' + telefono(x.autorizado_telefono) : '') + '</p>' : '') +
        (x.carnet ? '<p class="font-body-sm text-body-sm text-on-surface-variant">Carnet: <span class="font-data-mono">' + esc(x.carnet) + '</span></p>' : '')) +
      '<details class="mt-2 group"><summary class="inline-flex items-center gap-1 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden font-label-md text-label-md text-secondary">' +
        cant + ' producto' + (cant === 1 ? '' : 's') + ' · ' + esc(e.seller || '') + ic('expand_more', 'text-[18px] transition group-open:rotate-180') + '</summary>' +
        '<ul class="pb-1">' + (e.items || []).map(function (i) {
          return '<li class="font-body-sm text-body-sm text-on-surface"><span class="rym-num">' + i.cant + ' ×</span> ' + esc(i.nombre) + '</li>';
        }).join('') + '</ul></details>' +
      (e.entrega_estado === 'fallida' ? '<p class="mt-2 flex items-start gap-1.5 font-body-sm text-body-sm text-error">' + ic('report', 'text-[18px] shrink-0') +
        '<span>No se pudo entregar' + (e.entrega_motivo ? ': ' + esc(e.entrega_motivo) : '') + '. Espera que el comprador la reprograme.</span></p>' : '') +
      (error ? '<p class="mt-2 flex items-start gap-1.5 font-body-sm text-body-sm text-error" data-con-error>' + ic('wrong_location', 'text-[18px] shrink-0') +
        '<span>Dirección con error: espera que el comprador la corrija.</span></p>' : '') +
      (conAcciones && !x.oculto ? '<div class="grid grid-cols-1 gap-2 mt-3">' +
        (error ? '' : btn('Entregado', { estilo: 'exito', icono: 'check_circle', attr: 'data-entregado="' + esc(e.id) + '"', clase: 'w-full min-h-[52px] text-body-md' })) +
        '<div class="grid grid-cols-2 gap-2">' +
          btn('No se pudo entregar', { estilo: 'peligro', icono: 'report', attr: 'data-fallida="' + esc(e.id) + '"', clase: 'w-full min-h-[48px] px-2 whitespace-normal' }) +
          btn('Dirección con error', { icono: 'wrong_location', attr: 'data-dir-error="' + esc(e.id) + '"' + (error ? ' disabled' : ''), clase: 'w-full min-h-[48px] px-2 whitespace-normal disabled:opacity-50' }) +
        '</div></div>' : '') +
      '</article>';
  }

  function porFranja(lista, franjas) {
    var orden = (franjas || []).slice();
    var g = {};
    lista.forEach(function (e) {
      var k = e.franja || 'Sin franja';
      if (orden.indexOf(k) < 0) orden.push(k);
      (g[k] = g[k] || []).push(e);
    });
    return orden.filter(function (k) { return g[k]; }).map(function (k) {
      return '<section data-franja="' + esc(k) + '" class="mb-5"><h2 class="flex items-center gap-2 py-2 font-headline-sm text-headline-sm text-primary-container">' +
        ic('schedule', 'text-[20px]') + '<span class="rym-num">' + esc(k) + '</span><span class="font-body-sm text-body-sm text-on-surface-variant">· ' + g[k].length + '</span></h2>' +
        '<div class="space-y-3">' + g[k].map(function (e) { return tarjeta(e, true); }).join('') + '</div></section>';
    }).join('');
  }

  function vReparto() {
    var Lg = L();
    var cab = '<div class="flex flex-wrap items-end justify-between gap-2 mb-3"><div><h1 class="font-headline-md text-headline-md text-primary-container">Entregas</h1>' +
      '<p class="font-body-sm text-body-sm text-on-surface-variant">Horario de entregas: 8:00 a 20:00 (hora de Cuba).</p></div>';
    if (!Lg.remoto()) {
      return cab + '</div>' + Lg.avisoServidor('El área de reparto trabaja con las entregas reales.') +
        UI.vacio('local_shipping', 'Sin entregas en el modo local', 'Con el servidor de Rico y Más aquí aparecen las entregas de tu zona, por franja.');
    }
    var d = datos();
    var err = Lg.error(CLAVE);
    if (!d) return cab + '</div>' + (err ? Lg.errorHtml(err) : Lg.cargandoHtml('Cargando tus entregas…'));
    var g = repartir(d);
    var tabs = [['hoy', 'Hoy', g.hoy.length], ['proximas', 'Próximas', g.proximas.length], ['fallidas', 'Fallidas', g.fallidas.length], ['hechas', 'Hechas hoy', g.hechas.length]];
    var cuerpo;
    if (pestana === 'hechas') {
      cuerpo = g.hechas.length ? '<ul class="divide-y divide-outline-variant rounded-card border border-outline-variant bg-surface-container-lowest" data-hechas>' + g.hechas.map(function (h) {
        return '<li class="flex items-center justify-between gap-3 px-4 py-3"><span class="min-w-0"><span class="block font-data-mono text-data-mono rym-id">' + esc(h.id) + '</span>' +
          '<span class="block font-body-sm text-body-sm text-on-surface-variant break-words">Recibió ' + esc(h.recibio_nombre || '—') + '</span></span>' +
          '<span class="shrink-0 font-body-sm text-body-sm text-on-surface rym-num">' + esc(Lg.fechaHora(h.entregado_el).split(' ').pop()) + '</span></li>';
      }).join('') + '</ul>' : UI.vacio('task_alt', 'Todavía nada hoy', 'Las entregas que marques como entregadas aparecen aquí.');
    } else if (pestana === 'hoy') {
      cuerpo = g.hoy.length ? porFranja(g.hoy, d.franjas) : UI.vacio('local_shipping', 'Sin entregas para hoy', 'Cuando un comercio despache a tu zona, la entrega aparece aquí.');
    } else {
      var lista = pestana === 'proximas' ? g.proximas : g.fallidas;
      cuerpo = lista.length ? '<div class="space-y-3">' + lista.map(function (e) { return tarjeta(e, pestana === 'proximas'); }).join('') + '</div>'
        : UI.vacio(pestana === 'proximas' ? 'event' : 'report', pestana === 'proximas' ? 'Nada para los próximos días' : 'Sin entregas fallidas',
          pestana === 'proximas' ? 'Las entregas reprogramadas o con fecha elegida aparecen aquí.' : 'Las que no se pudieron entregar esperan aquí a que el comprador las reprograme.');
    }
    return cab + btn('Actualizar', { icono: 'refresh', attr: 'data-actualizar', clase: 'min-h-[44px]' }) + '</div>' +
      (err ? Lg.errorHtml(err) : '') +
      '<nav aria-label="Entregas" class="mb-3"><div role="tablist" class="grid grid-cols-4 gap-1 rounded-btn bg-surface-container-low p-1">' +
      tabs.map(function (t) {
        var activa = t[0] === pestana;
        return '<button type="button" role="tab" aria-selected="' + activa + '" data-pestana="' + t[0] + '" class="min-h-[48px] px-1 rounded-btn font-label-md text-label-md leading-tight ' +
          (activa ? 'bg-secondary text-on-secondary' : 'text-on-surface hover:bg-surface-container') + '">' + esc(t[1]) +
          '<span class="block rym-num">' + t[2] + '</span></button>';
      }).join('') + '</div></nav>' +
      '<div data-lista-reparto>' + cuerpo + '</div>';
  }

  function buscar(id) {
    var d = datos();
    return d && (d.entregas || []).find(function (e) { return e.id === id; });
  }

  /* La foto de la entrega: la cámara trasera en el teléfono (o la galería). */
  function campoFoto(id) {
    var boton = 'flex items-center justify-center gap-2 w-full min-h-[52px] px-4 rounded-btn cursor-pointer font-label-md text-label-md ';
    return '<div data-foto-entrega class="mb-3"><span class="block font-label-md text-label-md text-on-surface mb-1">Foto de la entrega (obligatoria)</span>' +
      '<label class="' + boton + 'bg-secondary text-on-secondary focus-within:ring-2 focus-within:ring-secondary/40">' + ic('photo_camera', 'text-[22px]') + 'Tomar la foto' +
        '<input type="file" accept="image/*" capture="environment" data-foto-input class="sr-only"/></label>' +
      '<label class="mt-2 inline-flex items-center gap-1 min-h-[44px] cursor-pointer font-label-md text-label-md text-secondary">' + ic('photo_library', 'text-[18px]') + 'o elegirla de la galería' +
        '<input type="file" accept="image/*" data-foto-input class="sr-only"/></label>' +
      '<div data-foto-previa hidden class="mt-2 flex items-center gap-3"><img data-foto-img alt="Foto de la entrega" class="w-20 h-20 object-cover rounded-lg bg-surface-container"/>' +
        '<span data-foto-estado class="font-body-sm text-body-sm text-on-surface-variant">Subiendo…</span></div>' +
      '<input type="hidden" name="foto" value=""/><input type="hidden" name="pedido" value="' + esc(id) + '"/></div>';
  }
  function enlazarFoto(velo, id) {
    var campo = velo.querySelector('[name=foto]');
    var previa = velo.querySelector('[data-foto-previa]'), img = velo.querySelector('[data-foto-img]'), estado = velo.querySelector('[data-foto-estado]');
    var vuelta = 0;
    velo.querySelectorAll('[data-foto-input]').forEach(function (entrada) {
      entrada.addEventListener('change', function () {
        var f = entrada.files && entrada.files[0];
        if (!f) return;
        var mia = ++vuelta;
        campo.value = '';
        velo.setAttribute('data-subiendo', '');
        if (img.src && /^blob:/.test(img.src)) URL.revokeObjectURL(img.src);
        img.src = URL.createObjectURL(f);
        previa.hidden = false;
        estado.textContent = 'Subiendo la foto…';
        RYM.archivos.subir(f, { proposito: 'entrega', entidad: id, progreso: function (x) { if (mia === vuelta) estado.textContent = 'Subiendo la foto… ' + Math.round(x * 100) + ' %'; } })
          .then(function (r) {
            if (mia !== vuelta) return;
            campo.value = r.id;
            estado.textContent = 'Foto lista.';
          }, function (e) {
            if (mia !== vuelta) return;
            entrada.value = '';
            estado.textContent = 'No se subió: ' + UI.mensajeError(e);
          }).then(function () { if (mia === vuelta) velo.removeAttribute('data-subiendo'); });
      });
    });
  }

  function entregado(id) {
    var Lg = L();
    var e = buscar(id);
    if (!e) return;
    var x = e.destinatario || {};
    var opcion = function (valor, texto, marcado) {
      return '<label class="flex items-center gap-2 min-h-[48px] px-3 rounded-btn border border-outline-variant cursor-pointer has-[:checked]:border-secondary has-[:checked]:bg-secondary-container/30 font-body-sm text-body-sm">' +
        '<input type="radio" name="quien" value="' + valor + '"' + (marcado ? ' checked' : '') + ' class="text-secondary focus:ring-secondary/40"/>' + texto + '</label>';
    };
    Lg.modalFormulario('Entregado · ' + id,
      campoFoto(id) +
      '<fieldset class="mb-3"><legend class="block font-label-md text-label-md text-on-surface mb-1">¿Quién recibió?</legend><div class="grid gap-2">' +
        opcion('destinatario', '<span><strong>' + esc(x.nombre || 'Destinatario') + '</strong> (destinatario)</span>', true) +
        (x.autorizado_nombre ? opcion('autorizado', '<span><strong>' + esc(x.autorizado_nombre) + '</strong> (persona autorizada)</span>', false) : '') +
      '</div></fieldset>' +
      Lg.campo('Nombre y apellidos de quien recibió', '<input name="recibio_nombre" maxlength="80" autocomplete="off" value="' + esc(x.nombre || '') + '" class="' + Lg.CLASE_INPUT + ' h-12"/>') +
      '<label class="flex items-start gap-2 min-h-[48px] mb-2 cursor-pointer font-body-sm text-body-sm"><input type="checkbox" name="mayor_edad" class="mt-1 w-5 h-5 rounded border-outline text-secondary focus:ring-secondary/40"/>' +
        '<span>Quien recibió es <strong>mayor de edad</strong>. Nunca se entrega a un menor.</span></label>',
      'Confirmar entrega', function (velo) {
        if (velo.hasAttribute('data-subiendo')) return Lg.falla('Espera a que termine de subir la foto.');
        var foto = velo.querySelector('[name=foto]').value;
        var quien = velo.querySelector('[name=quien]:checked');
        var nombre = velo.querySelector('[name=recibio_nombre]').value.trim().replace(/\s+/g, ' ');
        if (!foto) return Lg.falla('Toma la foto de la entrega.');
        if (!quien) return Lg.falla('Indica quién recibió.');
        if (nombre.split(' ').length < 2) return Lg.falla('Escribe el nombre y los apellidos de quien recibió.');
        if (!velo.querySelector('[name=mayor_edad]').checked) return Lg.falla('Confirma que quien recibió es mayor de edad.');
        return Lg.accion('rym_entrega_entregado', { p_pedido: id, p_datos: { quien: quien.value, recibio_nombre: nombre, mayor_edad: true, foto: foto } })
          .then(function () { UI.toast('Entregado', id + ' · recibió ' + nombre, 'check_circle'); });
      }, { icono: 'check_circle', alAbrir: function (velo) {
        enlazarFoto(velo, id);
        velo.querySelectorAll('[name=quien]').forEach(function (r) {
          r.addEventListener('change', function () {
            velo.querySelector('[name=recibio_nombre]').value = r.value === 'autorizado' ? (x.autorizado_nombre || '') : (x.nombre || '');
          });
        });
      } });
  }

  function fallida(id) {
    var Lg = L();
    Lg.modalFormulario('No se pudo entregar · ' + id,
      '<fieldset class="mb-3"><legend class="block font-label-md text-label-md text-on-surface mb-1">¿Qué pasó?</legend><div class="grid gap-2">' +
        MOTIVOS.concat(['Otro motivo']).map(function (m, i) {
          return '<label class="flex items-center gap-2 min-h-[48px] px-3 rounded-btn border border-outline-variant cursor-pointer has-[:checked]:border-secondary font-body-sm text-body-sm">' +
            '<input type="radio" name="motivo" value="' + esc(i < MOTIVOS.length ? m : '') + '"' + (i === 0 ? ' checked' : '') + ' class="text-secondary focus:ring-secondary/40"/>' + esc(m) + '</label>';
        }).join('') + '</div></fieldset>' +
      Lg.campo('Detalle (opcional)', '<textarea name="detalle" rows="2" maxlength="160" class="' + Lg.CLASE_AREA + '" placeholder="Ej.: la vecina dice que vuelven el lunes"></textarea>'),
      'Registrar', function (velo) {
        var m = velo.querySelector('[name=motivo]:checked');
        var detalle = velo.querySelector('[name=detalle]').value.trim();
        var motivo = [m ? m.value : '', detalle].filter(Boolean).join(': ');
        if (motivo.length < 4) return Lg.falla('Elige el motivo o escribe qué pasó.');
        return Lg.accion('rym_entrega_fallida', { p_pedido: id, p_motivo: motivo })
          .then(function () { UI.toast('Entrega fallida registrada', 'El comprador puede reprogramarla.', 'report'); });
      }, { peligro: true, icono: 'report', texto: 'El paquete vuelve al centro. Avisamos al comprador para que la reprograme.' });
  }

  function dirError(id) {
    var Lg = L();
    Lg.modalFormulario('Dirección con error · ' + id,
      Lg.campo('¿Qué está mal en la dirección?', '<textarea name="detalle" rows="3" maxlength="200" class="' + Lg.CLASE_AREA +
        '" placeholder="Ej.: no existe el número 1054 en la calle 23"></textarea>', 'El comprador tiene un plazo para corregirla; mientras, no se entrega.'),
      'Avisar al comprador', function (velo) {
        var t = velo.querySelector('[name=detalle]').value.trim();
        if (t.length < 4) return Lg.falla('Escribe qué está mal en la dirección.');
        return Lg.accion('rym_direccion_error', { p_pedido: id, p_detalle: t })
          .then(function () { UI.toast('Aviso enviado', 'El comprador debe corregir la dirección de ' + id + '.', 'wrong_location'); });
      }, { icono: 'wrong_location' });
  }

  function despuesReparto(raiz) {
    raiz.querySelectorAll('[data-pestana]').forEach(function (b) {
      b.addEventListener('click', function () { pestana = b.getAttribute('data-pestana'); RYM._avisar('externo'); });
    });
    var a = raiz.querySelector('[data-actualizar]');
    if (a) a.addEventListener('click', function () { L().invalidar('reparto:'); datos(); UI.toast('Actualizando', 'Buscando entregas nuevas…', 'refresh'); });
    raiz.querySelectorAll('[data-entregado]').forEach(function (b) { b.addEventListener('click', function () { entregado(b.getAttribute('data-entregado')); }); });
    raiz.querySelectorAll('[data-fallida]').forEach(function (b) { b.addEventListener('click', function () { fallida(b.getAttribute('data-fallida')); }); });
    raiz.querySelectorAll('[data-dir-error]').forEach(function (b) { b.addEventListener('click', function () { dirError(b.getAttribute('data-dir-error')); }); });
  }

  APP.registrar({
    'reparto/index': { roles: ['repartidor', 'ops', 'superadmin'], titulo: 'Entregas', render: vReparto, despues: despuesReparto }
  });
})();
