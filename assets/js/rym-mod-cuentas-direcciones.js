/* =========================================================================
   Rico y Más — Destinatarios en Cuba (libreta de direcciones del comprador)
   -------------------------------------------------------------------------
   tienda/direcciones: cada dirección es una persona que recibe en Cuba.
   Obligatorios, en este orden: nombre y apellidos, móvil (+53 5…),
   provincia, municipio (de RYM.cuba), calle y número, entre calles y
   reparto o consejo popular. Opcionales: teléfono alterno, referencias y
   una persona autorizada (nombre y teléfono, los dos o ninguno). El carnet
   de identidad (11 dígitos) solo aparece si entregas_cuba.carnet_obligatorio
   está activo o la dirección ya tiene uno (enmascarado, con «Quitar
   carnet»). El servidor valida todo y sus mensajes se muestran tal cual
   (rym_direccion_agregar / _editar / _predeterminada / _quitar).
   RYM.direcciones (lo usan el checkout y «Corregir dirección»):
     campos(d) · resumen(d) · movil(v) · legible(t) · html(c, opciones) ·
     leer(form) · abrir(d, alGuardar).
   En modo local agregar y borrar se guardan en este navegador; editar y
   elegir la predeterminada necesitan el servidor.
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, btn = UI.btn;
  var CU = RYM.cuba;

  function digitos(v) { return String(v || '').replace(/[^0-9]/g, '').replace(/^00/, ''); }
  /* Móvil de Cuba → «+535…» (8 cifras que empiezan por 5); '' vacío; null si no vale. */
  function movil(v) {
    var d = digitos(v);
    if (!d) return '';
    if (/^5\d{7}$/.test(d)) d = '53' + d;
    return /^535\d{7}$/.test(d) ? '+' + d : null;
  }
  /* Fijo o móvil de Cuba (+53 y 8 cifras que empiezan por 2 a 7). */
  function telCuba(v) {
    var d = digitos(v);
    if (!d) return '';
    if (/^[2-7]\d{7}$/.test(d)) d = '53' + d;
    return /^53[2-7]\d{7}$/.test(d) ? '+' + d : null;
  }
  function legible(t) {
    var m = /^\+53(\d)(\d{3})(\d{4})$/.exec(t || '');
    return m ? '+53 ' + m[1] + ' ' + m[2] + ' ' + m[3] : (t || '');
  }

  /* Dirección del estado (remoto: camelCase; local: como se guardó). */
  function campos(d) {
    d = d || {};
    var m = CU.municipio(d.municipioId || d.municipio_id) || (d.municipio ? CU.buscarMunicipio(d.municipio, d.provincia || d.estado) : null);
    return {
      id: d.id, nombre: d.nombre || '', destinatario: d.destinatario || '',
      telefono: d.telefonoDestinatario || d.telefono_destinatario || '', alterno: d.telefonoAlterno || d.telefono_alterno || '',
      provinciaId: m ? m.provincia_id : (d.provinciaId || d.provincia_id || ''), municipioId: m ? m.id : '',
      municipio: m ? m.nombre : (d.municipio || ''), provincia: m ? m.provincia : (d.provincia || d.estado || ''),
      linea: d.linea || '', entreCalles: d.entreCalles || d.entre_calles || '', reparto: d.reparto || '',
      referencia: d.referencia || '', autNombre: d.autorizadoNombre || d.autorizado_nombre || '',
      autTel: d.autorizadoTelefono || d.autorizado_telefono || '', predeterminada: !!d.predeterminada
    };
  }
  /* Una línea: «Calle 23 #1054, entre 10 y 12, Vedado, Plaza de la Revolución, La Habana». */
  function resumen(d) {
    var c = d && d.linea !== undefined && d.entreCalles !== undefined ? d : campos(d);
    return [c.linea, c.entreCalles, c.reparto, c.municipio, c.provincia].filter(Boolean).join(', ');
  }

  /* ¿Se pide el carnet? (Logística → Entrega en Cuba; por omisión, no) */
  function carnetObligatorio() {
    var a = RYM.crec && RYM.crec.ajustesPublicos ? RYM.crec.ajustesPublicos() : null;
    return !!(a && a.entregas_cuba && a.entregas_cuba.carnet_obligatorio);
  }
  /* Carnets guardados, enmascarados ({id: '•••••••1234'}). */
  function carnets() {
    return RYM.modo === 'remoto' && !RYM.requiereServidor() && RYM.log ? RYM.log.dato('dir:carnets', 'rym_direcciones_carnet', {}, 60000) || {} : {};
  }

  function tarjeta(d, mascaras) {
    var c = campos(d);
    var carnet = mascaras[c.id];
    return '<article data-direccion="' + esc(c.id) + '" class="rounded-card border ' + (c.predeterminada ? 'border-secondary' : 'border-outline-variant') +
      ' bg-surface-container-lowest p-4 flex flex-col">' +
      '<p class="flex items-start gap-2 font-body-md text-body-md font-bold text-on-surface">' + ic('person', 'text-[20px] text-secondary shrink-0') +
        '<span class="min-w-0 break-words" data-destinatario-nombre>' + esc(c.destinatario || 'Sin destinatario') + '</span></p>' +
      '<p class="flex flex-wrap items-center gap-2 mt-1 mb-1 font-body-sm text-body-sm text-on-surface-variant">' + esc(c.nombre) +
        (c.predeterminada ? '<span class="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm whitespace-nowrap">Predeterminada</span>' : '') + '</p>' +
      (c.telefono ? '<p class="font-body-sm text-body-sm text-on-surface rym-num">' + esc(legible(c.telefono)) + (c.alterno ? ' · ' + esc(legible(c.alterno)) : '') + '</p>' : '') +
      '<p class="font-body-sm text-body-sm text-on-surface-variant mt-1 break-words">' + esc(resumen(c)) + '</p>' +
      (c.referencia ? '<p class="font-body-sm text-body-sm text-on-surface-variant break-words">Referencias: ' + esc(c.referencia) + '</p>' : '') +
      (c.autNombre ? '<p class="font-body-sm text-body-sm text-on-surface-variant break-words">Autorizado: ' + esc(c.autNombre) + ' · ' + esc(legible(c.autTel)) + '</p>' : '') +
      (carnet ? '<p class="font-body-sm text-body-sm text-on-surface-variant">Carnet: <span class="font-data-mono">' + esc(carnet) + '</span></p>' : '') +
      '<div class="grow min-h-[12px]" aria-hidden="true"></div><div class="pt-2 border-t border-outline-variant"><div class="flex flex-wrap gap-x-2">' +
        '<button data-editar-dir="' + esc(c.id) + '" class="rym-tocable px-2 font-label-md text-label-md text-secondary hover:underline">' + ic('edit', 'text-[18px]') + 'Editar</button>' +
        (c.predeterminada ? '' : '<button data-predeterminar-dir="' + esc(c.id) + '" class="rym-tocable px-2 font-label-md text-label-md text-secondary hover:underline">Usar como predeterminada</button>') +
        '<button data-quitar-dir="' + esc(c.id) + '" class="rym-tocable px-2 font-label-md text-label-md text-error hover:underline">' + ic('delete', 'text-[18px]') + 'Eliminar</button>' +
      '</div></div></article>';
  }

  function vDirecciones(q, s) {
    var dirs = (RYM.estado.direcciones[s.email] || []).slice().sort(function (a, b) { return (b.predeterminada ? 1 : 0) - (a.predeterminada ? 1 : 0); });
    var m = carnets();
    return RYM.cuentas.titulo('Mis direcciones', btn('Agregar dirección', { estilo: 'primario', icono: 'person_add', attr: 'data-nueva' })) +
      (dirs.length ? '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-4xl">' + dirs.map(function (d) { return tarjeta(d, m); }).join('') + '</div>'
        : UI.vacio('person_pin_circle', 'Sin direcciones guardadas', 'Agrega a la persona que recibe en Cuba y su dirección: el checkout la propone.')) +
      '<p class="mt-4 max-w-4xl font-body-sm text-body-sm text-on-surface-variant">Hasta 20 direcciones. Entregamos a domicilio en toda Cuba, a quien recibe o a la persona autorizada, siempre mayor de edad. ' +
      'El pedido guarda una copia de la dirección al crearse: editarla después no cambia los pedidos en curso.</p>';
  }

  /* El formulario. c: campos(d); o: {editar, fijo (municipio que no se cambia), sinEtiqueta, carnet (máscara)}. */
  function html(c, o) {
    o = o || {};
    var E = RYM.cuentas.entrada, CAMPO = RYM.cuentas.CAMPO;
    var conCarnet = !o.sinEtiqueta && (carnetObligatorio() || o.carnet);
    var prov = CU.provincia(c.provinciaId);
    var sel = function (id, nombre, etiqueta, opciones, attr) {
      return '<div><label class="block font-label-md text-label-md text-on-surface mb-1" for="' + id + '">' + etiqueta + '</label>' +
        '<select id="' + id + '" name="' + nombre + '" class="' + CAMPO + '"' + (attr || '') + '>' + opciones + '</select></div>';
    };
    return '<form data-form-dir novalidate class="grid sm:grid-cols-2 gap-3">' +
      (o.sinEtiqueta ? '' : E({ nombre: 'nombre', etiqueta: 'Nombre de la dirección', valor: c.nombre, placeholder: 'Casa de mamá, Casa de mi hermano…', clase: 'sm:col-span-2' })) +
      E({ nombre: 'destinatario', etiqueta: 'Nombre y apellidos de quien recibe', valor: c.destinatario, auto: 'off', placeholder: 'Marta González Pérez' }) +
      E({ nombre: 'telefono_destinatario', etiqueta: 'Móvil de quien recibe (+53)', tipo: 'tel', valor: legible(c.telefono), auto: 'off', placeholder: '+53 5 123 4567',
        attr: 'inputmode="tel"', ayuda: '8 dígitos que empiezan por 5.' }) +
      sel('dir-provincia', 'provincia_id', 'Provincia', '<option value="">Elige la provincia…</option>' + CU.provincias.map(function (p) {
        return '<option value="' + p.id + '"' + (p.id === c.provinciaId ? ' selected' : '') + '>' + esc(p.nombre) + '</option>';
      }).join(''), o.fijo ? ' disabled' : '') +
      sel('dir-municipio', 'municipio_id', 'Municipio', opcionesMunicipio(prov, c.municipioId), o.fijo ? ' disabled' : (prov ? '' : ' disabled')) +
      E({ nombre: 'linea', etiqueta: 'Calle y número', valor: c.linea, auto: 'off', placeholder: 'Calle 23 #1054, apto 4', clase: 'sm:col-span-2' }) +
      E({ nombre: 'entre_calles', etiqueta: 'Entre calles', valor: c.entreCalles, auto: 'off', placeholder: 'entre 10 y 12' }) +
      E({ nombre: 'reparto', etiqueta: 'Reparto o consejo popular', valor: c.reparto, auto: 'off', placeholder: 'Vedado' }) +
      E({ nombre: 'telefono_alterno', etiqueta: 'Teléfono alterno', tipo: 'tel', valor: legible(c.alterno), auto: 'off', placeholder: '+53 7 832 1234', opcional: true, attr: 'inputmode="tel"' }) +
      E({ nombre: 'referencia', etiqueta: 'Referencias', valor: c.referencia, placeholder: 'Edificio verde, portón negro…', opcional: true }) +
      '<fieldset class="sm:col-span-2 grid sm:grid-cols-2 gap-3 rounded-card border border-outline-variant p-3"><legend class="px-1 font-label-md text-label-md text-on-surface">Persona autorizada (opcional)</legend>' +
        '<p class="sm:col-span-2 -mt-1 font-body-sm text-body-sm text-on-surface-variant">Si quien recibe no está, entregamos a esta persona (mayor de edad).</p>' +
        E({ nombre: 'autorizado_nombre', etiqueta: 'Nombre y apellidos', valor: c.autNombre, auto: 'off', opcional: true }) +
        E({ nombre: 'autorizado_telefono', etiqueta: 'Teléfono', tipo: 'tel', valor: legible(c.autTel), auto: 'off', placeholder: '+53 5 765 4321', opcional: true, attr: 'inputmode="tel"' }) +
      '</fieldset>' +
      (conCarnet ? '<div class="sm:col-span-2">' + E({ nombre: 'carnet', etiqueta: 'Carnet de identidad de quien recibe', valor: '', auto: 'off',
          placeholder: o.carnet ? 'Guardado: ' + o.carnet : '11 dígitos', attr: 'inputmode="numeric" maxlength="13"', opcional: !carnetObligatorio() || !!o.carnet,
          ayuda: o.carnet ? 'Déjalo vacío para conservar el que está guardado.' : 'Lo pide la entrega en Cuba.' }) +
        (o.carnet ? '<label class="flex items-center gap-2 mt-2 min-h-[44px] cursor-pointer font-body-sm text-body-sm"><input type="checkbox" name="carnet_borrar" class="w-4 h-4 rounded border-outline text-secondary"/>Quitar carnet</label>' : '') + '</div>' : '') +
      (o.sinEtiqueta ? '' : '<label class="sm:col-span-2 flex items-center gap-2 min-h-[44px] cursor-pointer font-body-sm text-body-sm"><input type="checkbox" name="predeterminada"' +
        (c.predeterminada ? ' checked disabled' : '') + ' class="w-4 h-4 rounded border-outline text-secondary focus:ring-secondary/40"/>' +
        (c.predeterminada ? 'Es tu dirección predeterminada' : 'Usar como dirección predeterminada') + '</label>') +
      '<p data-err role="alert" class="hidden sm:col-span-2 font-body-sm text-body-sm text-error"></p></form>';
  }
  function opcionesMunicipio(prov, elegido) {
    return '<option value="">' + (prov ? 'Elige el municipio…' : 'Primero la provincia') + '</option>' + (prov ? prov.municipios.map(function (m) {
      return '<option value="' + m.id + '"' + (m.id === elegido ? ' selected' : '') + '>' + esc(m.nombre) + '</option>';
    }).join('') : '');
  }
  /* La provincia cambia los municipios. */
  function enlazar(form) {
    var p = form.querySelector('[name=provincia_id]'), m = form.querySelector('[name=municipio_id]');
    if (p && m && !p.disabled) p.addEventListener('change', function () {
      var prov = CU.provincia(p.value);
      m.innerHTML = opcionesMunicipio(prov, '');
      m.disabled = !prov;
    });
  }

  /* Lo escrito → {datos} o {error} (lo mismo que valida el servidor, para
     avisar sin ir y volver; el servidor tiene la última palabra). */
  function leer(form) {
    var v = {};
    form.querySelectorAll('input[name], select[name]').forEach(function (i) { v[i.name] = i.type === 'checkbox' ? i.checked : i.value.trim(); });
    var tel = movil(v.telefono_destinatario), alt = telCuba(v.telefono_alterno), autTel = telCuba(v.autorizado_telefono);
    var dos = function (t) { return String(t || '').split(/\s+/).filter(Boolean).length >= 2; };
    var error = v.nombre === '' ? 'Ponle un nombre a la dirección (Casa de mamá, Casa de mi hermano…).'
      : !dos(v.destinatario) ? 'Escribe el nombre y los apellidos de quien recibe.'
      : !tel ? 'Escribe el móvil de quien recibe: 8 dígitos que empiezan por 5 (por ejemplo +53 5 123 4567).'
      : !v.municipio_id ? 'Elige la provincia y el municipio de la lista.'
      : v.linea.length < 3 ? 'Escribe la calle y el número (por ejemplo, Calle 23 #1054, apto 4).'
      : !v.entre_calles ? 'Escribe entre qué calles queda (por ejemplo, entre 10 y 12).'
      : !v.reparto ? 'Escribe el reparto o el consejo popular.'
      : alt === null ? 'Revisa el teléfono alterno: un número de Cuba de 8 dígitos (fijo o móvil).'
      : !!v.autorizado_nombre !== !!v.autorizado_telefono ? 'Para la persona autorizada escribe su nombre y su teléfono (o deja los dos vacíos).'
      : v.autorizado_nombre && !dos(v.autorizado_nombre) ? 'Escribe el nombre y los apellidos de la persona autorizada.'
      : autTel === null ? 'Revisa el teléfono de la persona autorizada: un número de Cuba de 8 dígitos.'
      : v.carnet && !/^\d{11}$/.test(digitos(v.carnet)) ? 'El carnet de identidad son 11 dígitos.' : '';
    if (error) return { error: error };
    var m = CU.municipio(v.municipio_id);
    var datos = {
      destinatario: v.destinatario.replace(/\s+/g, ' '), telefono_destinatario: tel, telefono_alterno: alt || null,
      provincia_id: m.provincia_id, municipio_id: m.id, municipio: m.nombre, provincia: m.provincia,
      linea: v.linea, entre_calles: v.entre_calles, reparto: v.reparto, referencia: v.referencia || null,
      autorizado_nombre: v.autorizado_nombre || null, autorizado_telefono: autTel || null
    };
    if (v.nombre !== undefined) { datos.nombre = v.nombre; datos.predeterminada = !!v.predeterminada; }
    if (v.carnet !== undefined) { datos.carnet = digitos(v.carnet) || null; datos.carnet_borrar = !!v.carnet_borrar; }
    return { datos: datos };
  }

  /* Agrega (d vacío) o edita una dirección en un modal. */
  function abrir(d, alGuardar) {
    var c = d ? campos(d) : { predeterminada: !(RYM.estado.direcciones[(RYM.sesion() || {}).email] || []).length };
    var mascara = d ? carnets()[d.id] : null;
    UI.modal('<h3 class="font-headline-sm text-headline-sm text-primary-container mb-1">' + (d ? 'Editar dirección' : 'Nueva dirección') + '</h3>' +
      '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">Quién recibe en Cuba y dónde. Entregamos de 8:00 a 20:00 (hora de Cuba).</p>' +
      '<div class="max-h-[65vh] overflow-y-auto pr-1">' + html(c, { carnet: mascara }) + '</div>' +
      '<div class="rym-acciones mt-4">' + btn('Cancelar', { attr: 'data-cerrar' }) + btn('Guardar', { estilo: 'primario', attr: 'data-ok', icono: 'save' }) + '</div>',
      function (velo, cerrar) {
        var form = velo.querySelector('[data-form-dir]');
        var err = velo.querySelector('[data-err]');
        enlazar(form);
        var primero = form.querySelector('input');
        if (primero && !UI.tactil()) primero.focus();
        velo.querySelector('[data-ok]').addEventListener('click', function () {
          var r = leer(form);
          if (r.error) { err.textContent = r.error; err.classList.remove('hidden'); return; }
          err.classList.add('hidden');
          UI.accion(velo.querySelector('[data-ok]'), function () {
            if (!d) return RYM.agregarDireccion(r.datos);
            if (RYM.requiereServidor()) throw { error: 'Editar una dirección necesita el servidor de Rico y Más: en el modo sin conexión puedes borrarla y agregarla de nuevo.' };
            return RYM.api('rym_direccion_editar', { p_id: d.id, p_datos: r.datos }, { recargar: true });
          }, function (id) {
            cerrar();
            UI.toast(d ? 'Dirección actualizada' : 'Dirección guardada', r.datos.destinatario + ' · ' + r.datos.nombre, 'person_pin_circle');
            if (alGuardar) alGuardar(d ? d.id : (id || r.datos.id));
          }, 'No se pudo guardar la dirección', function (e) {
            err.textContent = UI.mensajeError(e);
            err.classList.remove('hidden');
          });
        });
      });
  }

  function despuesDirecciones(raiz, q, s) {
    function buscar(id) { return (RYM.estado.direcciones[s.email] || []).find(function (d) { return String(d.id) === id; }); }
    var n = raiz.querySelector('[data-nueva]');
    if (n) n.addEventListener('click', function () { abrir(null); });
    raiz.querySelectorAll('[data-editar-dir]').forEach(function (b) {
      b.addEventListener('click', function () { var d = buscar(b.getAttribute('data-editar-dir')); if (d) abrir(d); });
    });
    raiz.querySelectorAll('[data-predeterminar-dir]').forEach(function (b) {
      b.addEventListener('click', function () {
        UI.accion(b, function () {
          if (RYM.requiereServidor()) throw { error: 'Elegir la dirección predeterminada necesita el servidor de Rico y Más.' };
          return RYM.api('rym_direccion_predeterminada', { p_id: b.getAttribute('data-predeterminar-dir') }, { recargar: true });
        }, function () { UI.toast('Dirección predeterminada', 'El checkout la propondrá primero.', 'place'); }, 'No se cambió');
      });
    });
    raiz.querySelectorAll('[data-quitar-dir]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = buscar(b.getAttribute('data-quitar-dir'));
        UI.confirmar('Eliminar la dirección', '«' + (d ? d.nombre : '') + '» dejará de aparecer en el checkout. Los pedidos que ya la usaron no cambian.',
          { accion: 'Eliminar', peligro: true }, function () {
            UI.accion(null, function () { return RYM.quitarDireccion(b.getAttribute('data-quitar-dir')); }, function () {
              UI.toast('Dirección eliminada', '', 'place');
            }, 'No se pudo eliminar');
          });
      });
    });
  }

  RYM.direcciones = { campos: campos, resumen: resumen, movil: movil, legible: legible, html: html, enlazar: enlazar, leer: leer, abrir: abrir };

  APP.registrar({
    'tienda/direcciones': { armazon: 'tienda', roles: ['comprador'], titulo: 'Direcciones', render: vDirecciones, despues: despuesDirecciones }
  });
})();
