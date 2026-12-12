/* =========================================================================
   Rico y Más — Destinatarios en Cuba (libreta de direcciones del comprador)
   -------------------------------------------------------------------------
   tienda/direcciones: cada dirección es una persona que recibe en Cuba.
   Como en Rappi (11/12/2026): arriba quién recibe y su teléfono (de Cuba o
   de otro país, con el país en una lista), luego el mapa con el pin
   (RYM.mapa: «Usar mi ubicación», buscar la calle o mover el mapa), que llena
   solo la provincia, el municipio, la calle y el reparto. Obligatorios: nombre
   y apellidos, teléfono, municipio y calle y número; «entre calles» y el
   reparto también, salvo que el pin esté marcado. Opcionales: el nombre de la
   dirección («Casa de <nombre>» si se deja vacío), las referencias y, en «Más
   datos», el teléfono alterno y la persona autorizada (nombre y teléfono, los
   dos o ninguno). El carnet de identidad (11 dígitos) solo aparece si
   entregas_cuba.carnet_obligatorio está activo o la dirección ya tiene uno.
   Los errores salen debajo de su campo (los del servidor también). El
   servidor valida lo mismo y tiene la última palabra
   (rym_direccion_agregar / _editar / _predeterminada / _quitar).
   RYM.direcciones (lo usan el checkout y «Corregir dirección»):
     campos(d) · resumen(d) · movil(v) · telefono(v, pais) · legible(t) ·
     html(c, opciones) · enlazar(form) · leer(form) · abrir(d, alGuardar).
   En modo local agregar y borrar se guardan en este navegador; editar y
   elegir la predeterminada necesitan el servidor.
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic, btn = UI.btn;
  var CU = RYM.cuba;

  /* El país del teléfono: Cuba primero, luego de donde más se compra. */
  var PAISES = [['53', 'Cuba'], ['1', 'EE. UU. y Canadá'], ['34', 'España'], ['52', 'México'], ['58', 'Venezuela'],
    ['57', 'Colombia'], ['507', 'Panamá'], ['593', 'Ecuador'], ['51', 'Perú'], ['56', 'Chile'], ['54', 'Argentina'],
    ['55', 'Brasil'], ['598', 'Uruguay'], ['506', 'Costa Rica'], ['39', 'Italia'], ['49', 'Alemania'], ['33', 'Francia'],
    ['44', 'Reino Unido'], ['7', 'Rusia']];

  function digitos(v) { return String(v || '').replace(/[^0-9]/g, '').replace(/^00/, ''); }
  /* Como rym_privado.normalizar_telefono: «+<cifras>», '' si está vacío y null
     si no vale. Con «+» (o 00) trae su código; 8 cifras que empiezan por 2–7
     son de Cuba; con otro país elegido en la lista se le pone su código. */
  function telefono(v, pais) {
    var t = String(v || '').trim();
    if (!t) return '';
    var d = t.replace(/[^0-9]/g, '');
    if (/^\+/.test(t)) { /* ya trae el código */ }
    else if (/^00[1-9]/.test(d)) d = d.slice(2);
    else if (pais && pais !== '53') { if (d.indexOf(pais) !== 0 || d.length < pais.length + 7) d = pais + d; }
    else if (/^[2-7]\d{7}$/.test(d)) d = '53' + d;
    else if (/^[2-9]\d{9}$/.test(d)) d = '1' + d;
    else if (!/^1[2-9]\d{9}$/.test(d) && !/^53[2-7]\d{7}$/.test(d)) return null;
    return /^[1-9]\d{7,14}$/.test(d) && (!/^53/.test(d) || /^53[2-7]\d{7}$/.test(d)) ? '+' + d : null;
  }
  /* (compatibilidad) un teléfono de Cuba */
  function movil(v) { var t = telefono(v, '53'); return t && /^\+53/.test(t) ? t : (t === '' ? '' : null); }
  function legible(t) {
    var m = /^\+53(\d)(\d{3})(\d{4})$/.exec(t || '');
    if (m) return '+53 ' + m[1] + ' ' + m[2] + ' ' + m[3];
    var u = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(t || '');
    return u ? '+1 ' + u[1] + ' ' + u[2] + ' ' + u[3] : (t || '');
  }
  /* «+5352345678» → {pais: '53', numero: '5 234 5678'} para el formulario */
  function partir(t) {
    t = String(t || '');
    if (!/^\+\d+$/.test(t)) return { pais: '53', numero: t };
    var d = t.slice(1);
    var p = PAISES.map(function (x) { return x[0]; }).filter(function (c) { return d.indexOf(c) === 0; })
      .sort(function (a, b) { return b.length - a.length; })[0];
    if (!p) return { pais: '', numero: t };
    var resto = d.slice(p.length);
    var m = p === '53' ? /^(\d)(\d{3})(\d{4})$/.exec(resto) : p === '1' ? /^(\d{3})(\d{3})(\d{4})$/.exec(resto) : null;
    return { pais: p, numero: m ? m.slice(1).join(' ') : resto };
  }

  /* Dirección del estado (remoto: camelCase; local: como se guardó). */
  function campos(d) {
    d = d || {};
    var m = CU.municipio(d.municipioId || d.municipio_id) || (d.municipio ? CU.buscarMunicipio(d.municipio, d.provincia || d.estado) : null);
    var lat = typeof d.lat === 'number' ? d.lat : parseFloat(d.lat), lng = typeof d.lng === 'number' ? d.lng : parseFloat(d.lng);
    return {
      id: d.id, nombre: d.nombre || '', destinatario: d.destinatario || '',
      telefono: d.telefonoDestinatario || d.telefono_destinatario || '', alterno: d.telefonoAlterno || d.telefono_alterno || '',
      provinciaId: m ? m.provincia_id : (d.provinciaId || d.provincia_id || ''), municipioId: m ? m.id : '',
      municipio: m ? m.nombre : (d.municipio || ''), provincia: m ? m.provincia : (d.provincia || d.estado || ''),
      linea: d.linea || '', entreCalles: d.entreCalles || d.entre_calles || '', reparto: d.reparto || '',
      referencia: d.referencia || '', autNombre: d.autorizadoNombre || d.autorizado_nombre || '',
      autTel: d.autorizadoTelefono || d.autorizado_telefono || '', predeterminada: !!d.predeterminada,
      lat: isFinite(lat) && isFinite(lng) ? lat : null, lng: isFinite(lat) && isFinite(lng) ? lng : null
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
        (c.predeterminada ? '<span class="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm whitespace-nowrap">Predeterminada</span>' : '') +
        (c.lat !== null ? '<span class="inline-flex items-center gap-0.5 text-tertiary">' + ic('pin_drop', 'text-[16px]') + 'En el mapa</span>' : '') + '</p>' +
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
      '<p class="mt-4 max-w-4xl font-body-sm text-body-sm text-on-surface-variant">Hasta 20 direcciones. Entregamos a domicilio en ' + esc(CU.soloEn && CU.soloEn() ? CU.soloEn() + ' (pronto en más provincias)' : 'toda Cuba') + ', a quien recibe o a la persona autorizada, siempre mayor de edad. ' +
      'El pedido guarda una copia de la dirección al crearse: editarla después no cambia los pedidos en curso.</p>';
  }

  /* El formulario. c: campos(d); o: {fijo (municipio que no se cambia), sinEtiqueta, carnet (máscara)}. */
  function html(c, o) {
    o = o || {};
    var E = RYM.cuentas.entrada, CAMPO = RYM.cuentas.CAMPO;
    var obligatorio = carnetObligatorio();
    var conCarnet = !o.sinEtiqueta && (obligatorio || o.carnet);
    /* solo las provincias donde entregamos (y la de la dirección que se edita) */
    var activas = CU.activas ? CU.activas() : CU.provincias;
    if (!c.provinciaId && activas.length === 1 && !o.fijo) c = Object.assign({}, c, { provinciaId: activas[0].id });
    var prov = CU.provincia(c.provinciaId);
    var provsDir = activas.slice();
    if (prov && provsDir.indexOf(prov) < 0) provsDir.push(prov);
    var tel = partir(c.telefono);
    var marcado = c.lat !== null && c.lat !== undefined;
    var sel = function (id, nombre, etiqueta, opciones, attr) {
      return '<div><label class="block font-label-md text-label-md text-on-surface mb-1" for="' + id + '">' + etiqueta + '</label>' +
        '<select id="' + id + '" name="' + nombre + '" class="' + CAMPO + '"' + (attr || '') + '>' + opciones + '</select></div>';
    };
    var carnet = conCarnet ? '<div class="sm:col-span-2">' + E({ nombre: 'carnet', etiqueta: 'Carnet de identidad de quien recibe', valor: '', auto: 'off',
        placeholder: o.carnet ? 'Guardado: ' + o.carnet : '11 dígitos', attr: 'inputmode="numeric" maxlength="13"', opcional: !obligatorio || !!o.carnet,
        ayuda: o.carnet ? 'Déjalo vacío para conservar el que está guardado.' : 'Lo pide la entrega en Cuba.' }) +
      (o.carnet ? '<label class="flex items-center gap-2 mt-2 min-h-[44px] cursor-pointer font-body-sm text-body-sm"><input type="checkbox" name="carnet_borrar" class="w-4 h-4 rounded border-outline text-secondary"/>Quitar carnet</label>' : '') + '</div>' : '';
    return '<form data-form-dir novalidate class="grid sm:grid-cols-2 gap-3">' +
      E({ nombre: 'destinatario', etiqueta: 'Nombre y apellidos de quien recibe', valor: c.destinatario, auto: 'off', placeholder: 'Marta González Pérez', clase: 'sm:col-span-2' }) +
      '<div class="sm:col-span-2"><label class="block font-label-md text-label-md text-on-surface mb-1" for="dir-tel">Teléfono de quien recibe</label>' +
        '<div class="flex gap-2"><label class="sr-only" for="dir-tel-pais">País del teléfono</label>' +
          '<select id="dir-tel-pais" name="telefono_pais" class="' + CAMPO + ' !w-auto max-w-[11rem] shrink-0">' +
            PAISES.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === tel.pais ? ' selected' : '') + '>' + esc(x[1]) + ' +' + x[0] + '</option>'; }).join('') +
            '<option value=""' + (tel.pais === '' ? ' selected' : '') + '>Otro (escribe +código)</option></select>' +
          '<input id="dir-tel" name="telefono_destinatario" type="tel" inputmode="tel" autocomplete="off" value="' + esc(tel.numero) + '" placeholder="5 123 4567" class="' + CAMPO + ' flex-1 min-w-0"/></div>' +
        '<p class="mt-1 font-body-sm text-body-sm text-on-surface-variant">De Cuba o de otro país (elige el país). El repartidor llama antes de llegar.</p></div>' +
      '<fieldset class="sm:col-span-2 rounded-card border border-outline-variant p-3"><legend class="px-1 font-label-md text-label-md text-on-surface">¿Dónde entregamos?</legend>' +
        '<div data-dir-mapa class="mb-1"></div>' +
        '<input type="hidden" name="lat" value="' + (marcado ? esc(String(c.lat)) : '') + '"/><input type="hidden" name="lng" value="' + (marcado ? esc(String(c.lng)) : '') + '"/>' +
      '</fieldset>' +
      sel('dir-provincia', 'provincia_id', 'Provincia', '<option value="">Elige la provincia…</option>' + provsDir.map(function (p) {
        return '<option value="' + p.id + '"' + (p.id === c.provinciaId ? ' selected' : '') + '>' + esc(p.nombre) + '</option>';
      }).join(''), o.fijo ? ' disabled' : '') +
      sel('dir-municipio', 'municipio_id', 'Municipio', opcionesMunicipio(prov, c.municipioId), o.fijo ? ' disabled' : (prov ? '' : ' disabled')) +
      E({ nombre: 'linea', etiqueta: 'Calle y número', valor: c.linea, auto: 'off', placeholder: 'Calle 23 #1054, apto 4', clase: 'sm:col-span-2' }) +
      E({ nombre: 'entre_calles', etiqueta: 'Entre calles', valor: c.entreCalles, auto: 'off', placeholder: 'entre 10 y 12', ayuda: 'Opcional si marcaste la casa en el mapa.' }) +
      E({ nombre: 'reparto', etiqueta: 'Reparto o consejo popular', valor: c.reparto, auto: 'off', placeholder: 'Vedado', ayuda: 'Opcional si marcaste la casa en el mapa.' }) +
      E({ nombre: 'referencia', etiqueta: 'Referencias', valor: c.referencia, placeholder: 'Edificio verde, portón negro…', opcional: true, clase: 'sm:col-span-2' }) +
      (o.sinEtiqueta ? '' : E({ nombre: 'nombre', etiqueta: 'Nombre de la dirección', valor: c.nombre, placeholder: 'Casa de mamá (si lo dejas vacío: «Casa de» y su nombre)', opcional: true, clase: 'sm:col-span-2' })) +
      (obligatorio ? carnet : '') +
      '<details data-dir-mas class="sm:col-span-2 rounded-card border border-outline-variant"' + (c.alterno || c.autNombre ? ' open' : '') + '>' +
        '<summary class="flex items-center gap-1 min-h-[44px] px-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden font-label-md text-label-md text-secondary">' +
          ic('add', 'text-[20px]') + 'Más datos (opcional): otro teléfono o una persona autorizada</summary>' +
        '<div class="grid sm:grid-cols-2 gap-3 px-3 pb-3">' +
          E({ nombre: 'telefono_alterno', etiqueta: 'Otro teléfono', tipo: 'tel', valor: legible(c.alterno), auto: 'off', placeholder: '+53 7 832 1234', opcional: true, attr: 'inputmode="tel"', clase: 'sm:col-span-2',
            ayuda: 'De Cuba (8 dígitos) o de otro país con +código.' }) +
          '<p class="sm:col-span-2 font-body-sm text-body-sm text-on-surface-variant">Persona autorizada: si quien recibe no está, entregamos a esta persona (mayor de edad).</p>' +
          E({ nombre: 'autorizado_nombre', etiqueta: 'Nombre y apellidos de la persona autorizada', valor: c.autNombre, auto: 'off', opcional: true }) +
          E({ nombre: 'autorizado_telefono', etiqueta: 'Teléfono de la persona autorizada', tipo: 'tel', valor: legible(c.autTel), auto: 'off', placeholder: '+53 5 765 4321', opcional: true, attr: 'inputmode="tel"' }) +
          (obligatorio ? '' : carnet) +
        '</div></details>' +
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

  /* La provincia cambia los municipios; el mapa llena la dirección; escribir
     borra el error de ese campo. Devuelve el mapa (o null) para destruirlo. */
  function enlazar(form) {
    var p = form.querySelector('[name=provincia_id]'), m = form.querySelector('[name=municipio_id]');
    var lat = form.querySelector('[name=lat]'), lng = form.querySelector('[name=lng]');
    var mapa = null;
    function elegirMunicipio(mu) {
      if (!mu || !p || !m || p.disabled) return;
      if (p.value !== mu.provincia_id) {
        p.value = mu.provincia_id;
        m.innerHTML = opcionesMunicipio(CU.provincia(mu.provincia_id), '');
        m.disabled = false;
      }
      m.value = mu.id;
    }
    if (p && m && !p.disabled) p.addEventListener('change', function () {
      var prov = CU.provincia(p.value);
      m.innerHTML = opcionesMunicipio(prov, '');
      m.disabled = !prov;
    });
    /* sin pin marcado, elegir el municipio lleva el mapa hasta él */
    if (m) m.addEventListener('change', function () {
      var mu = CU.municipio(m.value);
      if (mapa && mu && !mapa.marcado() && typeof mu.lat === 'number') mapa.centrar(mu.lat, mu.lng, 14);
    });
    form.addEventListener('input', function (ev) { limpiarError(form, ev.target && ev.target.name); });
    form.addEventListener('change', function (ev) { limpiarError(form, ev.target && ev.target.name); });
    var caja = form.querySelector('[data-dir-mapa]');
    if (caja && RYM.mapa) {
      var mu = CU.municipio(m && m.value) || (RYM.ubicacion ? RYM.ubicacion.municipio() : null);
      var marcado = !!(lat && lat.value);
      mapa = RYM.mapa.selector(caja, {
        lat: marcado ? parseFloat(lat.value) : mu && mu.lat, lng: marcado ? parseFloat(lng.value) : mu && mu.lng,
        zoom: marcado ? 17 : 14, marcado: marcado,
        alMarcar: function (pt) {
          lat.value = pt ? pt.lat : '';
          lng.value = pt ? pt.lng : '';
          limpiarError(form, 'entre_calles');
          limpiarError(form, 'reparto');
        },
        alDireccion: function (info, pt) {
          if (!info) return;
          var mu = RYM.mapa.municipio(info, pt.lat, pt.lng);
          if (mu && CU.atiende && !CU.atiende(mu.id)) {
            mostrarError(form, 'municipio_id', 'Ese punto está en ' + mu.provincia + ': por ahora entregamos solo en ' + CU.soloEn() + '.');
            return;
          }
          limpiarError(form, 'municipio_id');
          elegirMunicipio(mu);
          /* la calle y el reparto se proponen si están vacíos o los puso el mapa */
          [['linea', info.linea], ['reparto', info.reparto]].forEach(function (x) {
            var i = form.querySelector('[name=' + x[0] + ']');
            if (i && x[1] && (!i.value.trim() || i.getAttribute('data-del-mapa') === '1')) {
              i.value = x[1];
              i.setAttribute('data-del-mapa', '1');
            }
          });
        }
      });
      ['linea', 'reparto'].forEach(function (n) {
        var i = form.querySelector('[name=' + n + ']');
        if (i) i.addEventListener('input', function () { i.removeAttribute('data-del-mapa'); });
      });
    }
    return mapa;
  }

  /* El error debajo de su campo (y el campo marcado). */
  function limpiarError(form, nombre) {
    if (!nombre) return;
    if (nombre === 'telefono_pais') nombre = 'telefono_destinatario';
    var i = form.querySelector('[name="' + nombre + '"]');
    var p = form.querySelector('[data-err-campo="' + nombre + '"]');
    if (p) p.remove();
    if (i) i.removeAttribute('aria-invalid');
    var err = form.querySelector('[data-err]');
    if (err && !form.querySelector('[data-err-campo]')) err.classList.add('hidden');
  }
  function mostrarError(form, campo, texto) {
    var err = form.querySelector('[data-err]');
    form.querySelectorAll('[data-err-campo]').forEach(function (x) { x.remove(); });
    if (err) { err.textContent = texto; err.classList.remove('hidden'); }
    var i = campo && form.querySelector('[name="' + campo + '"]');
    if (!i) return;
    if (i.type === 'hidden') i = form.querySelector('[data-dir-mapa]') || i;
    var det = i.closest && i.closest('details');
    if (det) det.open = true;
    var p = document.createElement('p');
    p.setAttribute('data-err-campo', campo);
    p.setAttribute('role', 'alert');
    p.className = 'mt-1 font-body-sm text-body-sm text-error font-semibold';
    p.textContent = texto;
    var donde = i.parentNode && i.parentNode.classList && i.parentNode.classList.contains('flex') ? i.parentNode : i;
    donde.insertAdjacentElement('afterend', p);
    if (i.setAttribute) i.setAttribute('aria-invalid', 'true');
    if (err) err.classList.add('hidden');
    try { i.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { }
    if (typeof i.focus === 'function' && i.tagName !== 'DIV') i.focus({ preventScroll: true });
  }
  /* Un mensaje del servidor → el campo al que se refiere. */
  function campoDeError(texto) {
    var t = String(texto || '');
    return /apellidos de quien recibe/.test(t) ? 'destinatario'
      : /teléfono de quien recibe/.test(t) ? 'telefono_destinatario'
      : /teléfono alterno/.test(t) ? 'telefono_alterno'
      : /persona autorizada/.test(t) ? (/teléfono/.test(t) ? 'autorizado_telefono' : 'autorizado_nombre')
      : /provincia y el municipio/.test(t) ? 'municipio_id'
      : /calle y el número/.test(t) ? 'linea'
      : /entre qué calles|Entre calles/.test(t) ? 'entre_calles'
      : /reparto/.test(t) ? 'reparto'
      : /punto del mapa/.test(t) ? 'lat'
      : /referencias/i.test(t) ? 'referencia'
      : /nombre de la dirección/.test(t) ? 'nombre'
      : /carnet/.test(t) ? 'carnet' : null;
  }

  /* Lo escrito → {datos} o {error, campo} (lo mismo que valida el servidor,
     para avisar sin ir y volver; el servidor tiene la última palabra). */
  function leer(form) {
    var v = {};
    form.querySelectorAll('input[name], select[name]').forEach(function (i) { v[i.name] = i.type === 'checkbox' ? i.checked : i.value.trim(); });
    var tel = telefono(v.telefono_destinatario, v.telefono_pais);
    var alt = telefono(v.telefono_alterno), autTel = telefono(v.autorizado_telefono);
    var limpio = function (t) { return String(t || '').replace(/\s+/g, ' ').trim(); };
    var persona = function (t) { t = limpio(t); return /^\S{2,}( \S+)+$/.test(t) && t.length <= 80 && !/[<>]/.test(t); };
    var la = v.lat ? parseFloat(v.lat) : null, ln = v.lng ? parseFloat(v.lng) : null;
    var punto = la !== null && ln !== null && RYM.mapa ? RYM.mapa.enCuba(la, ln) : (la !== null && ln !== null);
    var falla = function (campo, texto) { return { error: texto, campo: campo }; };
    if (!persona(v.destinatario)) return falla('destinatario', 'Escribe el nombre y los apellidos de quien recibe.');
    if (!tel) return falla('telefono_destinatario', 'Escribe el teléfono de quien recibe: de Cuba (8 dígitos) o de otro país con su código (elige el país).');
    if (!v.municipio_id) return falla('municipio_id', 'Elige la provincia y el municipio de la lista (o marca la casa en el mapa).');
    if (CU.atiende && !CU.atiende(v.municipio_id)) return falla('municipio_id', 'Por ahora entregamos solo en ' + CU.soloEn() + ': elige un municipio de ahí o mueve el pin.');
    if (v.linea.length < 3) return falla('linea', 'Escribe la calle y el número (por ejemplo, Calle 23 #1054, apto 4).');
    if (!v.entre_calles && !punto) return falla('entre_calles', 'Escribe entre qué calles queda (por ejemplo, entre 10 y 12) o marca la casa en el mapa.');
    if (v.entre_calles.length > 120) return falla('entre_calles', 'Entre calles: hasta 120 caracteres.');
    if (!v.reparto && !punto) return falla('reparto', 'Escribe el reparto o el consejo popular, o marca la casa en el mapa.');
    if (v.reparto.length > 80) return falla('reparto', 'El reparto: hasta 80 caracteres.');
    if ((v.referencia || '').length > 200) return falla('referencia', 'Las referencias son de hasta 200 caracteres.');
    if (v.nombre && v.nombre.length > 60) return falla('nombre', 'El nombre de la dirección es de hasta 60 caracteres.');
    if (alt === null) return falla('telefono_alterno', 'Revisa el otro teléfono: de Cuba (8 dígitos) o de otro país con +código.');
    if (!!v.autorizado_nombre !== !!v.autorizado_telefono) {
      return falla(v.autorizado_nombre ? 'autorizado_telefono' : 'autorizado_nombre', 'Para la persona autorizada escribe su nombre y su teléfono (o deja los dos vacíos).');
    }
    if (v.autorizado_nombre && !persona(v.autorizado_nombre)) return falla('autorizado_nombre', 'Escribe el nombre y los apellidos de la persona autorizada.');
    if (autTel === null) return falla('autorizado_telefono', 'Revisa el teléfono de la persona autorizada: de Cuba (8 dígitos) o de otro país con +código.');
    if (v.carnet && !/^\d{11}$/.test(digitos(v.carnet))) return falla('carnet', 'El carnet de identidad son 11 dígitos.');
    var m = CU.municipio(v.municipio_id);
    var dest = limpio(v.destinatario);
    var datos = {
      destinatario: dest, telefono_destinatario: tel, telefono_alterno: alt || null,
      provincia_id: m.provincia_id, municipio_id: m.id, municipio: m.nombre, provincia: m.provincia,
      linea: v.linea, entre_calles: v.entre_calles || null, reparto: v.reparto || null, referencia: v.referencia || null,
      autorizado_nombre: v.autorizado_nombre ? limpio(v.autorizado_nombre) : null, autorizado_telefono: autTel || null,
      lat: punto ? la : null, lng: punto ? ln : null
    };
    if (v.nombre !== undefined) { datos.nombre = v.nombre || ('Casa de ' + dest.split(' ')[0]).slice(0, 60); datos.predeterminada = !!v.predeterminada; }
    if (v.carnet !== undefined) { datos.carnet = digitos(v.carnet) || null; datos.carnet_borrar = !!v.carnet_borrar; }
    return { datos: datos };
  }

  /* Agrega (d vacío) o edita una dirección en un modal. Una nueva empieza en
     la ubicación elegida en la tienda (su provincia y su municipio). */
  function abrir(d, alGuardar) {
    var c = d ? campos(d) : { predeterminada: !(RYM.estado.direcciones[(RYM.sesion() || {}).email] || []).length, lat: null, lng: null };
    if (!d && RYM.ubicacion && !RYM.ubicacion.propuesta()) {
      var u = RYM.ubicacion.municipio();
      if (u) { c.provinciaId = u.provincia_id; c.municipioId = u.id; }
    }
    var mascara = d ? carnets()[d.id] : null;
    UI.modal('<h3 class="font-headline-sm text-headline-sm text-primary-container mb-1">' + (d ? 'Editar dirección' : 'Nueva dirección') + '</h3>' +
      '<p class="font-body-sm text-body-sm text-on-surface-variant mb-3">Quién recibe en Cuba y dónde. Entregamos de 8:00 a 20:00 (hora de Cuba).</p>' +
      '<div data-dir-scroll class="max-h-[65vh] overflow-y-auto pr-1">' + html(c, { carnet: mascara }) + '</div>' +
      '<div class="rym-acciones mt-4">' + btn('Cancelar', { attr: 'data-cerrar' }) + btn('Guardar', { estilo: 'primario', attr: 'data-ok', icono: 'save' }) + '</div>',
      function (velo, cerrar) {
        var form = velo.querySelector('[data-form-dir]');
        var mapa = enlazar(form);
        document.addEventListener('rym:modal-cerrado', function fin() {
          if (velo.isConnected) return;
          document.removeEventListener('rym:modal-cerrado', fin);
          if (mapa) mapa.destruir();
        });
        var primero = form.querySelector('input:not([type=hidden])');
        if (primero && !UI.tactil()) primero.focus();
        velo.querySelector('[data-ok]').addEventListener('click', function () {
          var r = leer(form);
          if (r.error) { mostrarError(form, r.campo, r.error); return; }
          UI.accion(velo.querySelector('[data-ok]'), function () {
            if (!d) return RYM.agregarDireccion(r.datos);
            if (RYM.requiereServidor()) throw { error: 'Editar una dirección necesita el servidor de Rico y Más: en el modo sin conexión puedes borrarla y agregarla de nuevo.' };
            return RYM.api('rym_direccion_editar', { p_id: d.id, p_datos: r.datos }, { recargar: true });
          }, function (id) {
            cerrar();
            UI.toast(d ? 'Dirección actualizada' : 'Dirección guardada', r.datos.destinatario + ' · ' + r.datos.nombre, 'person_pin_circle');
            if (alGuardar) alGuardar(d ? d.id : (id || r.datos.id));
          }, null, function (e) {
            var t = UI.mensajeError(e);
            mostrarError(form, campoDeError(t), t);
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

  RYM.direcciones = { campos: campos, resumen: resumen, movil: movil, telefono: telefono, legible: legible, html: html, enlazar: enlazar, leer: leer, abrir: abrir,
    mostrarError: mostrarError, campoDeError: campoDeError };

  APP.registrar({
    'tienda/direcciones': { armazon: 'tienda', roles: ['comprador'], titulo: 'Direcciones', render: vDirecciones, despues: despuesDirecciones }
  });
})();
