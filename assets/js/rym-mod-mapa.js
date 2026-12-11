/* =========================================================================
   Rico y Más — El mapa de la dirección (como en Rappi)
   -------------------------------------------------------------------------
   RYM.mapa
     · selector(caja, o) → pinta un mapa con un pin fijo en el centro: quien
       compra mueve el mapa (o usa «Mi ubicación», o busca la calle) hasta la
       casa de quien recibe. o: {lat, lng, zoom, marcado, alMarcar(punto),
       alDireccion(info)}. Devuelve {centrar(lat, lng, zoom), punto(),
       marcado(), destruir()}.
     · inverso(lat, lng) → la calle, el reparto, el municipio y la provincia
       de ese punto (Nominatim de OpenStreetMap), o null.
     · municipio(info, lat, lng) → el municipio de RYM.cuba de ese punto: por
       el nombre que da el mapa y, si no, el más cercano de su provincia.
     · enCuba(lat, lng), enlace(lat, lng).
   Leaflet (BSD-2, assets/js/vendor/leaflet) se carga solo cuando se abre un
   mapa. Teselas y buscador de OpenStreetMap: con su atribución, sin buscar
   letra a letra (su política: como mucho una consulta por segundo).
   El punto solo cuenta como «marcado» cuando la persona movió el mapa, usó
   su ubicación o eligió un resultado: el centro del municipio no es una casa.
   ========================================================================= */
(function () {
  'use strict';
  var esc = UI.esc, ic = UI.ic;
  var NOMINATIM = 'https://nominatim.openstreetmap.org';
  var CUBA = { latMin: 19.5, latMax: 23.5, lngMin: -85.2, lngMax: -73.9 };

  function enCuba(lat, lng) {
    return typeof lat === 'number' && typeof lng === 'number' && isFinite(lat) && isFinite(lng) &&
      lat >= CUBA.latMin && lat <= CUBA.latMax && lng >= CUBA.lngMin && lng <= CUBA.lngMax;
  }
  function redondo(x) { return Math.round(x * 1e6) / 1e6; }
  function enlace(lat, lng) {
    return 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lng + '#map=18/' + lat + '/' + lng;
  }

  /* Leaflet, una sola vez */
  var cargando = null;
  function cargar() {
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (cargando) return cargando;
    cargando = new Promise(function (ok, mal) {
      var css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = UI.href('assets/js/vendor/leaflet/leaflet.css');
      document.head.appendChild(css);
      var js = document.createElement('script');
      js.src = UI.href('assets/js/vendor/leaflet/leaflet.js');
      js.onload = function () { ok(window.L); };
      js.onerror = function () { cargando = null; mal(new Error('No se pudo cargar el mapa.')); };
      document.head.appendChild(js);
    });
    return cargando;
  }

  /* Nominatim: una consulta a la vez y como mucho una por segundo */
  var ultima = 0, cola = Promise.resolve();
  function consulta(ruta) {
    var p = cola.then(function () {
      var espera = Math.max(0, ultima + 1100 - Date.now());
      return new Promise(function (r) { setTimeout(r, espera); });
    }).then(function () {
      ultima = Date.now();
      return fetch(NOMINATIM + ruta, { headers: { Accept: 'application/json' }, referrerPolicy: 'origin' })
        .then(function (r) { if (!r.ok) throw new Error('mapa ' + r.status); return r.json(); });
    });
    cola = p.catch(function () { });
    return p;
  }
  var INVERSOS = {};
  function inverso(lat, lng) {
    var k = lat.toFixed(5) + ',' + lng.toFixed(5);
    if (INVERSOS[k]) return INVERSOS[k];
    INVERSOS[k] = consulta('/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=es&lat=' + lat + '&lon=' + lng).then(function (j) {
      var a = (j && j.address) || {};
      var calle = a.road || a.pedestrian || a.footway || a.residential || '';
      return {
        linea: calle ? calle + (a.house_number ? ' #' + a.house_number : '') : '',
        reparto: a.neighbourhood || a.suburb || a.quarter || a.hamlet || a.village || '',
        nombres: [a.city_district, a.municipality, a.county, a.town, a.city, a.suburb, a.village].filter(Boolean),
        provincia: a.state || a.province || '',
        texto: [calle, a.neighbourhood || a.suburb, a.city || a.town || a.county].filter(Boolean).join(', ')
      };
    }, function () { delete INVERSOS[k]; return null; });
    return INVERSOS[k];
  }
  function buscar(q, cerca) {
    var vista = cerca ? '&viewbox=' + [cerca.lng - 0.6, cerca.lat + 0.5, cerca.lng + 0.6, cerca.lat - 0.5].join(',') : '';
    return consulta('/search?format=jsonv2&limit=6&countrycodes=cu&accept-language=es' + vista + '&q=' + encodeURIComponent(q))
      .then(function (l) {
        return (l || []).map(function (x) { return { lat: parseFloat(x.lat), lng: parseFloat(x.lon), nombre: x.display_name || '' }; })
          .filter(function (x) { return enCuba(x.lat, x.lng); });
      });
  }

  /* El municipio de la lista para ese punto: por nombre (lo que da el mapa,
     sin «Municipio de…») y, si no, el centro más cercano de su provincia. */
  function municipio(info, lat, lng) {
    var CU = RYM.cuba, clave = CU.clave;
    var provs = CU.provincias;
    if (info && info.provincia) {
      var pc = clave(info.provincia.replace(/^provincia de\s+/i, ''));
      var hallada = provs.filter(function (p) { var k = clave(p.nombre); return k === pc || pc.indexOf(k) >= 0 || k.indexOf(pc) >= 0; });
      if (hallada.length) provs = hallada;
    }
    if (info && info.nombres && info.nombres.length) {
      var mejor = null;
      info.nombres.forEach(function (n) {
        var k = clave(String(n).replace(/^municipio( especial)? de\s+/i, ''));
        provs.forEach(function (p) {
          p.municipios.forEach(function (m) {
            var km = clave(m.nombre);
            if ((k === km || k.indexOf(km) >= 0) && (!mejor || km.length > clave(mejor.nombre).length)) mejor = m;
          });
        });
      });
      if (mejor) return mejor;
    }
    var cerca = null, dist = Infinity;
    provs.forEach(function (p) {
      p.municipios.forEach(function (m) {
        if (typeof m.lat !== 'number') return;
        var d = Math.pow(m.lat - lat, 2) + Math.pow((m.lng - lng) * Math.cos(lat * Math.PI / 180), 2);
        if (d < dist) { dist = d; cerca = m; }
      });
    });
    return cerca;
  }

  /* El mapa con el pin fijo en el centro, los botones y el buscador. */
  function selector(caja, o) {
    o = o || {};
    var marcado = !!o.marcado, mapa = null, destruido = false, tMover = null;
    caja.innerHTML =
      '<div class="flex flex-wrap gap-2 mb-2">' +
        '<button type="button" data-mapa-yo class="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-btn border border-secondary text-secondary font-label-md text-label-md hover:bg-secondary/5">' +
          ic('my_location', 'text-[20px]') + 'Usar mi ubicación</button>' +
        '<div data-mapa-buscar class="flex flex-1 min-w-[14rem] gap-2" role="search">' +
          '<label class="sr-only" for="mapa-q">Busca la calle o el lugar</label>' +
          '<input id="mapa-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Busca la calle o el lugar" ' +
            'class="flex-1 min-w-0 h-11 px-3 rounded-btn border border-outline-variant bg-surface-container-low font-body-md text-body-md focus:border-secondary focus:ring-2 focus:ring-secondary/30 outline-none"/>' +
          '<button type="button" data-mapa-ir class="inline-flex items-center justify-center min-h-[44px] px-3 rounded-btn bg-secondary text-on-secondary font-label-md text-label-md">' + ic('search', 'text-[20px]') + '<span class="sr-only">Buscar</span></button>' +
        '</div></div>' +
      '<ul data-mapa-resultados class="hidden mb-2 max-h-48 overflow-y-auto rounded-btn border border-outline-variant divide-y divide-outline-variant"></ul>' +
      '<div class="relative rounded-card overflow-hidden border border-outline-variant">' +
        '<div data-mapa-lienzo class="h-60 sm:h-72 w-full bg-surface-container-low" aria-label="Mapa: muévelo hasta la casa de quien recibe"></div>' +
        '<span aria-hidden="true" class="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full z-[500] text-primary drop-shadow">' +
          ic('location_on', 'text-[44px]') + '</span>' +
      '</div>' +
      '<p data-mapa-estado role="status" class="mt-1 font-body-sm text-body-sm text-on-surface-variant">Mueve el mapa hasta que el pin quede en la casa de quien recibe.</p>';
    var estado = caja.querySelector('[data-mapa-estado]');
    var lista = caja.querySelector('[data-mapa-resultados]');
    function decir(t, error) { estado.textContent = t; estado.classList.toggle('text-error', !!error); }

    function avisar() {
      if (!mapa || !marcado) return;
      var c = mapa.getCenter(), p = { lat: redondo(c.lat), lng: redondo(c.lng) };
      if (!enCuba(p.lat, p.lng)) { decir('Ese punto está fuera de Cuba: mueve el mapa hasta la casa de quien recibe.', true); if (o.alMarcar) o.alMarcar(null); return; }
      if (o.alMarcar) o.alMarcar(p);
      decir('Buscando la dirección de ese punto…');
      clearTimeout(tMover);
      tMover = setTimeout(function () {
        inverso(p.lat, p.lng).then(function (info) {
          if (destruido) return;
          var c2 = mapa.getCenter();
          if (Math.abs(c2.lat - p.lat) > 1e-5 || Math.abs(c2.lng - p.lng) > 1e-5) return;   // ya se movió otra vez
          decir(info && info.texto ? 'Cerca de: ' + info.texto + '. Si no es exacto, escribe la calle abajo.' : 'Punto marcado. Escribe la calle y el número abajo.');
          if (o.alDireccion) o.alDireccion(info, p);
        });
      }, 900);
    }

    cargar().then(function (L) {
      if (destruido) return;
      var lienzo = caja.querySelector('[data-mapa-lienzo]');
      mapa = L.map(lienzo, { zoomControl: true, attributionControl: true, minZoom: 6, maxBounds: [[CUBA.latMin - 1, CUBA.lngMin - 1], [CUBA.latMax + 1, CUBA.lngMax + 1]] })
        .setView([o.lat || 23.1136, o.lng || -82.3666], o.zoom || (marcado ? 17 : 14));
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
      }).addTo(mapa);
      /* solo lo que hace la persona marca el punto (no el encuadre inicial) */
      mapa.on('dragstart zoomstart', function (e) { if (e && e.originalEvent !== undefined) marcado = true; });
      lienzo.addEventListener('pointerdown', function () { marcado = true; });
      lienzo.addEventListener('wheel', function () { marcado = true; }, { passive: true });
      mapa.on('moveend', avisar);
      setTimeout(function () { if (mapa) mapa.invalidateSize(); }, 60);
      if (marcado) decir('Punto marcado. Muévelo si no es la casa.');
    }, function (e) { decir(e.message + ' Puedes escribir la dirección abajo.', true); });

    caja.querySelector('[data-mapa-yo]').addEventListener('click', function () {
      if (!navigator.geolocation) { decir('Este navegador no da tu ubicación: busca la calle o mueve el mapa.', true); return; }
      decir('Buscando tu ubicación…');
      navigator.geolocation.getCurrentPosition(function (pos) {
        var lat = pos.coords.latitude, lng = pos.coords.longitude;
        if (!enCuba(lat, lng)) { decir('Estás fuera de Cuba: busca la calle de quien recibe o mueve el mapa hasta su casa.', true); return; }
        marcado = true;
        if (mapa) mapa.setView([lat, lng], 18);
      }, function () { decir('No pudimos usar tu ubicación (revisa el permiso del navegador): busca la calle o mueve el mapa.', true); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    });
    function alBuscar(ev) {
      if (ev && ev.type === 'keydown') { if (ev.key !== 'Enter') return; ev.preventDefault(); }
      var q = caja.querySelector('#mapa-q').value.trim();
      if (q.length < 3) { decir('Escribe al menos 3 letras de la calle o del lugar.', true); return; }
      decir('Buscando «' + q + '»…');
      var c = mapa ? mapa.getCenter() : null;
      buscar(q, c ? { lat: c.lat, lng: c.lng } : null).then(function (l) {
        if (destruido) return;
        if (!l.length) { lista.classList.add('hidden'); decir('No encontramos «' + q + '» en Cuba: prueba con otra parte del nombre o mueve el mapa.', true); return; }
        decir(l.length === 1 ? 'Un resultado:' : l.length + ' resultados:');
        lista.innerHTML = l.map(function (x, i) {
          return '<li><button type="button" data-mapa-resultado="' + i + '" class="w-full min-h-[44px] px-3 py-2 text-left font-body-sm text-body-sm hover:bg-surface-container-low">' + esc(x.nombre) + '</button></li>';
        }).join('');
        lista.classList.remove('hidden');
        lista.querySelectorAll('[data-mapa-resultado]').forEach(function (b) {
          b.addEventListener('click', function () {
            var x = l[+b.getAttribute('data-mapa-resultado')];
            lista.classList.add('hidden');
            marcado = true;
            if (mapa) mapa.setView([x.lat, x.lng], 18);
          });
        });
      }, function () { decir('El buscador del mapa no respondió: mueve el mapa o escribe la dirección abajo.', true); });
    }
    caja.querySelector('[data-mapa-ir]').addEventListener('click', alBuscar);
    caja.querySelector('#mapa-q').addEventListener('keydown', alBuscar);

    return {
      centrar: function (lat, lng, zoom) { if (mapa && typeof lat === 'number') mapa.setView([lat, lng], zoom || 14); },
      punto: function () { if (!mapa || !marcado) return null; var c = mapa.getCenter(); return enCuba(c.lat, c.lng) ? { lat: redondo(c.lat), lng: redondo(c.lng) } : null; },
      marcado: function () { return marcado; },
      destruir: function () { destruido = true; clearTimeout(tMover); if (mapa) { mapa.remove(); mapa = null; } }
    };
  }

  RYM.mapa = { selector: selector, inverso: inverso, municipio: municipio, enCuba: enCuba, enlace: enlace, cargar: cargar };
})();
