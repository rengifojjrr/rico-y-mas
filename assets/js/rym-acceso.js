/* =========================================================================
   Rico y Más — acceso (entrar.html): inicia sesión (Supabase Auth con
   backend; cuentas demo en modo local), exige el segundo factor donde
   corresponde y entrega la sesión al armazón. `?volver=` regresa a la
   página protegida; `?mfa=1` retoma un segundo factor pendiente. (Fuera
   del HTML: la política de contenido no deja correr scripts en línea.)
   ========================================================================= */
(function () {
  'use strict';
  var GRUPOS = [
    { nombre: 'Tienda',        icono: 'shopping_bag',    roles: ['comprador'] },
    { nombre: 'Seller Center', icono: 'storefront',      roles: ['seller', 'precios', 'operador'] },
    { nombre: 'Backoffice',    icono: 'account_balance', roles: ['superadmin', 'ops', 'finanzas'] },
    { nombre: 'Reparto',       icono: 'local_shipping',  roles: ['repartidor'] }
  ];
  var NOMBRES = { comprador: 'Comprador', seller: 'Seller principal', precios: 'Gestor de precios',
    operador: 'Operador', superadmin: 'Superadministrador', ops: 'Operaciones', finanzas: 'Finanzas', repartidor: 'Repartidor' };
  var INICIOS = { comprador: 'app/tienda/inicio.html', seller: 'app/seller/panel.html',
    precios: 'app/seller/catalogo.html', operador: 'app/seller/pedidos.html',
    superadmin: 'app/admin/panel.html', ops: 'app/admin/pedidos.html', finanzas: 'app/admin/conciliacion.html',
    repartidor: 'app/reparto/index.html' };

  var usuarios = RYM.estado.usuarios;
  var pasos = {};
  document.querySelectorAll('[data-paso]').forEach(function (f) { pasos[f.getAttribute('data-paso')] = f; });

  function mostrar(n) {
    Object.keys(pasos).forEach(function (k) { pasos[k].classList.toggle('hidden', k !== n); });
    document.querySelector('[data-cuentas]').classList.toggle('hidden', n !== 'credenciales');
    var primero = pasos[n].querySelector('input');
    if (primero) primero.focus();
  }
  /* El error de un campo va debajo de él (id «<campo>-err»): el campo queda
     marcado (aria-invalid), lo anuncia (aria-describedby) y recibe el foco. */
  function error(id, txt) {
    var p = document.getElementById(id);
    if (!p) return;
    var campo = document.getElementById(id.replace(/-err$/, ''));
    if (txt) { p.querySelector('[data-texto]').textContent = txt; p.classList.remove('hidden'); p.classList.add('flex'); }
    else { p.classList.add('hidden'); p.classList.remove('flex'); }
    if (!campo || campo === p) return;
    var desc = (campo.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (x) { return x && x !== id; });
    if (txt) {
      campo.setAttribute('aria-invalid', 'true');
      desc.unshift(id);
      if (document.activeElement !== campo) campo.focus();
    } else campo.removeAttribute('aria-invalid');
    if (desc.length) campo.setAttribute('aria-describedby', desc.join(' ')); else campo.removeAttribute('aria-describedby');
  }
  function limpiar() {
    ['ac-correo-err', 'ac-clave-err', 'ac-codigo-err', 'rg-err', 'rc-err', 'rg-nombre-err', 'rg-correo-err', 'rg-clave-err', 'rg-telefono-err', 'rg-terminos-err']
      .forEach(function (i) { error(i, ''); });
  }

  /* Solo se vuelve a páginas propias de la app y del área del rol. */
  function destino(rol) {
    var volver = new URLSearchParams(location.search).get('volver') || '';
    var area = { comprador: 'tienda', seller: 'seller', precios: 'seller', operador: 'seller',
      superadmin: 'admin', ops: 'admin', finanzas: 'admin', repartidor: 'reparto' }[rol];
    /* (el centro de ayuda, p. ej. el formulario de Contacto, es de todos los roles) */
    if (/^app\/(tienda|seller|admin|reparto|ayuda)\/[a-z][a-z-]*\.html(\?[\w=&%.,-]*)?$/.test(volver) &&
        (volver.indexOf('app/' + area + '/') === 0 || volver.indexOf('app/tienda/') === 0 || volver.indexOf('app/ayuda/') === 0)) return volver;
    return INICIOS[rol];
  }
  function entrar(s) { location.href = destino(s.rol); }

  function ocupar(form, si) {
    var b = form.querySelector('button[type=submit]');
    if (b) { b.disabled = si; if (si) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); }
  }

  /* Cuentas de prueba agrupadas por superficie */
  var lista = document.querySelector('[data-lista]');
  GRUPOS.forEach(function (g) {
    var bloque = document.createElement('div');
    bloque.className = 'mb-3 last:mb-0';
    bloque.innerHTML = '<p class="flex items-center gap-1 mb-1.5 font-label-caps text-label-caps uppercase text-on-surface-variant">' +
      '<span class="material-symbols-outlined text-[16px]" aria-hidden="true">' + g.icono + '</span>' + g.nombre + '</p>';
    var fila = document.createElement('div');
    fila.className = 'flex flex-wrap gap-1.5';
    g.roles.forEach(function (rol) {
      var u = usuarios.find(function (x) { return x.rol === rol; });
      if (!u) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-btn border border-outline-variant ' +
        'bg-surface-container-lowest font-body-sm text-body-sm hover:border-secondary hover:bg-surface-container-low transition-colors';
      b.innerHTML = NOMBRES[rol] + (u.mfa ? '<span class="px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label-sm text-label-sm">MFA</span>' : '');
      b.addEventListener('click', function () {
        limpiar();
        document.getElementById('ac-correo').value = u.email;
        document.getElementById('ac-clave').value = 'demo1234';
        document.getElementById('ac-clave').focus();
      });
      fila.appendChild(b);
    });
    bloque.appendChild(fila);
    lista.appendChild(bloque);
  });

  pasos.credenciales.addEventListener('submit', function (ev) {
    ev.preventDefault(); limpiar();
    var form = pasos.credenciales;
    var correo = document.getElementById('ac-correo').value.trim().toLowerCase();
    var clave = document.getElementById('ac-clave').value;
    if (!correo) { error('ac-correo-err', 'Escribe tu correo.'); return; }
    if (!clave) { error('ac-clave-err', 'Escribe tu contraseña.'); return; }
    ocupar(form, true);
    RYM.acceder(correo, clave).then(function (s) {
      ocupar(form, false);
      /* con la 2FA real activa el servidor aún no dio la sesión */
      if (s && s.requiere2fa) { pasoMfa(true); return; }
      if (RYM.mfaPendiente()) { pasoMfa(false); return; }
      entrar(s);
    }, function (e) {
      ocupar(form, false);
      error(e && e.campo === 'clave' ? 'ac-clave-err' : 'ac-correo-err', (e && e.error) || 'No se pudo iniciar sesión.');
    });
  });

  /* Paso del segundo factor: con la 2FA real (TOTP) el código lo pide el
     servidor antes de dar la sesión; en las cuentas de prueba con MFA es su
     código público, que también comprueba el servidor (en modo local, el
     navegador). */
  var mfaReal = false;
  /* el texto y el campo de la demo, para reponerlos si antes se vio el paso real */
  var mfaDemoHtml = document.querySelector('[data-mfa-texto]').innerHTML;
  function pasoMfa(real) {
    mfaReal = !!real;
    var texto = document.querySelector('[data-mfa-texto]');
    var campo = document.getElementById('ac-codigo');
    if (real) {
      texto.textContent = 'Tu cuenta tiene la verificación en dos pasos activa. Escribe el código de 6 dígitos de tu app de autenticación o, si no tienes el teléfono, uno de tus códigos de respaldo.';
      campo.setAttribute('maxlength', '9');
      campo.setAttribute('autocomplete', 'one-time-code');
      campo.removeAttribute('inputmode');
    } else {
      texto.innerHTML = mfaDemoHtml;
      campo.setAttribute('maxlength', '6');
      campo.setAttribute('inputmode', 'numeric');
      campo.removeAttribute('autocomplete');
    }
    campo.value = '';
    mostrar('mfa');
  }

  pasos.mfa.addEventListener('submit', function (ev) {
    ev.preventDefault(); limpiar();
    var form = pasos.mfa;
    var codigo = document.getElementById('ac-codigo').value.trim();
    if (!codigo) { error('ac-codigo-err', 'Escribe el código.'); return; }
    ocupar(form, true);
    var p = mfaReal ? RYM.acceder2fa(codigo) : Promise.resolve(RYM.confirmarMfa(codigo));
    p.then(function (r) {
      ocupar(form, false);
      if (mfaReal) { entrar(r); return; }
      if (r !== true) { error('ac-codigo-err', 'Código incorrecto. En la demo es 123456.'); return; }
      entrar(RYM.sesion());
    }, function (e) {
      ocupar(form, false);
      error('ac-codigo-err', (e && e.error) || 'Código incorrecto.');
    });
  });

  /* «¿Olvidaste tu contraseña?»: la respuesta es la misma exista o no la cuenta. */
  pasos.recuperar.addEventListener('submit', function (ev) {
    ev.preventDefault(); limpiar();
    var form = pasos.recuperar;
    var ok = form.querySelector('[data-rc-ok]');
    ok.classList.add('hidden');
    var correo = document.getElementById('rc-correo').value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(correo)) { error('rc-err', 'Escribe un correo válido.'); return; }
    if (RYM.requiereServidor()) { error('rc-err', 'Esta función necesita el servidor de Rico y Más: en el modo sin conexión las cuentas demo usan demo1234.'); return; }
    ocupar(form, true);
    RYM.apiPublica('rym_clave_recuperar', { p_email: correo }).then(function (r) {
      ocupar(form, false);
      if (r && r.error) { error('rc-err', r.error); return; }
      /* corto y sin la operación interna: en la beta el equipo envía a mano
         lo que queda en la bandeja de salida, así que puede tardar */
      ok.textContent = '';
      var linea = document.createElement('p');
      linea.className = 'font-semibold';
      /* (el servidor ya dice cuánto dura el enlace) */
      linea.textContent = (r && r.mensaje) || 'Si ese correo tiene una cuenta, te enviamos un enlace.';
      var detalle = document.createElement('p');
      detalle.className = 'mt-1';
      detalle.textContent = 'En la beta estos correos salen a mano desde nuestra bandeja de salida, así que pueden tardar un poco. Revisa también la carpeta de spam.';
      var ayuda = document.createElement('a');
      ayuda.className = 'rym-tocable mt-1 underline underline-offset-2 font-semibold';
      ayuda.href = 'app/ayuda/contacto.html';
      ayuda.textContent = '¿No te llega? Escríbenos';
      ok.appendChild(linea);
      ok.appendChild(detalle);
      ok.appendChild(ayuda);
      ok.classList.remove('hidden');
    }, function (e) {
      ocupar(form, false);
      error('rc-err', (e && e.error) || 'No se pudo enviar. Inténtalo de nuevo.');
    });
  });

  pasos.registro.addEventListener('submit', function (ev) {
    ev.preventDefault(); limpiar();
    var form = pasos.registro;
    var nombre = document.getElementById('rg-nombre').value.trim();
    var correo = document.getElementById('rg-correo').value.trim().toLowerCase();
    var clave = document.getElementById('rg-clave').value;
    var telefono = document.getElementById('rg-telefono').value.trim();
    /* cada error bajo su campo, en el orden del formulario */
    if (nombre.length < 2) { error('rg-nombre-err', 'Escribe tu nombre y apellido.'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(correo)) { error('rg-correo-err', 'Escribe un correo válido.'); return; }
    if (clave.length < 8) { error('rg-clave-err', 'La contraseña necesita al menos 8 caracteres.'); return; }
    if (telefono && !/^[+\d][\d\s().-]{6,}$/.test(telefono)) { error('rg-telefono-err', 'Escribe tu teléfono con el código del país (por ejemplo +1 305 555 0123) o déjalo vacío.'); return; }
    if (!document.getElementById('rg-terminos').checked) { error('rg-terminos-err', 'Debes aceptar los términos para continuar.'); return; }
    if (RYM.modo === 'remoto' && ajustes.registro_activo === false) { error('rg-err', 'El registro de cuentas nuevas está pausado en este momento.'); return; }
    ocupar(form, true);
    terminos().then(function (version) {
      return RYM.registrar(nombre, correo, clave, { telefono: telefono, terminos: version });
    }).then(entrar, function (e) {
      ocupar(form, false);
      error('rg-err', (e && e.error) || 'No se pudo crear la cuenta.');
    });
  });

  document.querySelectorAll('[data-ir]').forEach(function (b) {
    b.addEventListener('click', function () { limpiar(); mostrar(b.getAttribute('data-ir')); });
  });
  document.querySelector('[data-invitado]').addEventListener('click', function () {
    RYM.cerrarSesion().then(function () { location.href = 'app/tienda/inicio.html'; });
  });

  /* Ajustes públicos (versión de los términos, registro abierto o pausado). */
  var ajustes = {};
  var promesaAjustes = null;
  function terminos() {
    if (RYM.modo !== 'remoto') return Promise.resolve(null);
    if (!promesaAjustes) promesaAjustes = RYM.apiPublica('rym_ajustes_publicos', {}).then(function (a) { ajustes = a || {}; return ajustes; });
    return promesaAjustes.then(function (a) { return a.terminos_version || null; }, function () { promesaAjustes = null; return null; });
  }
  if (RYM.modo === 'remoto') {
    terminos().then(function (version) {
      var v = document.querySelector('[data-terminos-version]');
      if (version && v) v.textContent = ' (versión ' + version + ')';
      if (ajustes.registro_activo === false) {
        var aviso = document.createElement('p');
        aviso.className = 'font-body-sm text-body-sm text-on-warning-container bg-warning-container rounded-btn px-3 py-2 mb-3';
        aviso.textContent = 'El registro de cuentas nuevas está pausado en este momento. Si ya tienes cuenta, inicia sesión.';
        pasos.registro.querySelector('h2').insertAdjacentElement('afterend', aviso);
      }
    });
  }

  /* ?correo= y ?listo=: viene de aceptar una invitación o de fijar la contraseña. */
  var listo = { clave: 'Tu contraseña cambió y cerramos tus sesiones: entra con la nueva.',
    invitacion: 'Tu cuenta está lista: entra con tu correo y la contraseña que elegiste. Si tu rol exige la verificación en dos pasos, actívala después en Mi cuenta → Seguridad.' }[new URLSearchParams(location.search).get('listo')];
  if (listo) {
    var avisoListo = document.createElement('p');
    avisoListo.className = 'mb-4 p-3 rounded-btn bg-success-container text-on-success-container font-body-sm text-body-sm';
    avisoListo.setAttribute('role', 'status');
    avisoListo.setAttribute('data-listo', '');
    avisoListo.textContent = listo;
    pasos.credenciales.insertAdjacentElement('afterbegin', avisoListo);
  }
  var correoPrevio = new URLSearchParams(location.search).get('correo');
  if (correoPrevio && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(correoPrevio)) {
    document.getElementById('ac-correo').value = correoPrevio.toLowerCase();
    document.getElementById('ac-clave').focus();
  }

  /* ?recuperar=1: viene de un enlace de recuperación vencido. */
  if (new URLSearchParams(location.search).get('recuperar') === '1') mostrar('recuperar');
  /* ?registro=1: «Crear cuenta» del menú de la tienda abre el registro. */
  if (new URLSearchParams(location.search).get('registro') === '1') mostrar('registro');

  /* ?volver=: quien llega aquí desde una página que pide sesión sabe por qué
     (y, si venía del carrito, que su carrito se conserva). */
  (function () {
    var q = new URLSearchParams(location.search);
    var v = q.get('volver') || '';
    if (!v || q.get('mfa') === '1' || q.get('listo')) return;
    var texto = /^app\/tienda\/(checkout|carrito)\.html/.test(v) ? 'Inicia sesión o crea tu cuenta para terminar tu compra: tu carrito se conserva.'
      : /^app\/tienda\/pedidos?\.html/.test(v) ? 'Inicia sesión para ver tus pedidos.'
      : /^app\/seller\//.test(v) ? 'Inicia sesión para entrar al Seller Center.'
      : /^app\/admin\//.test(v) ? 'Inicia sesión para entrar al Backoffice.'
      : 'Inicia sesión para continuar: al entrar vuelves a la página donde estabas.';
    var aviso = document.createElement('p');
    aviso.className = 'flex items-start gap-2 mb-4 p-3 rounded-btn bg-secondary-container text-on-secondary-container font-body-sm text-body-sm';
    aviso.setAttribute('role', 'status');
    aviso.setAttribute('data-aviso-volver', '');
    aviso.innerHTML = '<span class="material-symbols-outlined shrink-0 text-[18px]" aria-hidden="true">info</span><span></span>';
    aviso.lastChild.textContent = texto;
    pasos.credenciales.insertAdjacentElement('afterbegin', aviso);
  })();

  /* Volver desde una página protegida con el segundo factor pendiente. */
  if (new URLSearchParams(location.search).get('mfa') === '1') {
    RYM.listoSesion().then(function () {
      if (RYM.sesion() && RYM.mfaPendiente()) pasoMfa(false);
    });
  }

  /* En modo local el registro abre la cuenta demo de comprador. */
  if (RYM.modo !== 'remoto') {
    var aviso = document.createElement('p');
    aviso.className = 'font-body-sm text-body-sm text-on-surface-variant mb-3';
    aviso.textContent = 'Modo sin conexión: el registro entra con la cuenta demo de comprador.';
    pasos.registro.querySelector('h2').insertAdjacentElement('afterend', aviso);
  }
})();
