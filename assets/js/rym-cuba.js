/* Generado por tools/generar_cuba.py desde referencias/municipios-cuba.json: no lo edites a mano.
 * Provincias y municipios de Cuba (15 provincias + Isla de la Juventud, 168 municipios).
 * Cada municipio: [id, nombre, cabecera (1/0), lat, lng]. lat/lng es un punto aproximado para centrar un mapa. */
(function (RYM) {
  'use strict';
  var PROVINCIAS = [
    { id: "PRI", nombre: "Pinar del Río", region: "occidente", municipios: [
      ["PRI-consolacion-del-sur", "Consolación del Sur", 0, 22.5054, -83.5131],
      ["PRI-guane", "Guane", 0, 22.204, -84.0885],
      ["PRI-la-palma", "La Palma", 0, 22.7482, -83.5548],
      ["PRI-los-palacios", "Los Palacios", 0, 22.5876, -83.2476],
      ["PRI-mantua", "Mantua", 0, 22.2917, -84.283],
      ["PRI-minas-de-matahambre", "Minas de Matahambre", 0, 22.5869, -83.9457],
      ["PRI-pinar-del-rio", "Pinar del Río", 1, 22.4165, -83.6966],
      ["PRI-san-juan-y-martinez", "San Juan y Martínez", 0, 22.2795, -83.8401],
      ["PRI-san-luis", "San Luis", 0, 22.2783, -83.7609],
      ["PRI-sandino", "Sandino", 0, 22.0802, -84.2035],
      ["PRI-vinales", "Viñales", 0, 22.6189, -83.7069]
    ] },
    { id: "ART", nombre: "Artemisa", region: "occidente", municipios: [
      ["ART-alquizar", "Alquízar", 0, 22.8047, -82.5838],
      ["ART-artemisa", "Artemisa", 1, 22.8137, -82.7581],
      ["ART-bahia-honda", "Bahía Honda", 0, 22.9033, -83.1599],
      ["ART-bauta", "Bauta", 0, 22.9821, -82.5476],
      ["ART-caimito", "Caimito", 0, 22.9522, -82.5982],
      ["ART-candelaria", "Candelaria", 0, 22.7385, -82.9595],
      ["ART-guanajay", "Guanajay", 0, 22.9261, -82.6869],
      ["ART-guira-de-melena", "Güira de Melena", 0, 22.7969, -82.5065],
      ["ART-mariel", "Mariel", 0, 22.9898, -82.7542],
      ["ART-san-antonio-de-los-banos", "San Antonio de los Baños", 0, 22.889, -82.5059],
      ["ART-san-cristobal", "San Cristóbal", 0, 22.7166, -83.0565]
    ] },
    { id: "HAB", nombre: "La Habana", region: "habana", municipios: [
      ["HAB-arroyo-naranjo", "Arroyo Naranjo", 1, 23.0381, -82.377],
      ["HAB-boyeros", "Boyeros", 1, 22.97, -82.3869],
      ["HAB-centro-habana", "Centro Habana", 1, 23.1349, -82.3689],
      ["HAB-cerro", "Cerro", 1, 23.1079, -82.3836],
      ["HAB-cotorro", "Cotorro", 1, 23.0325, -82.2606],
      ["HAB-diez-de-octubre", "Diez de Octubre", 1, 23.0881, -82.3597],
      ["HAB-guanabacoa", "Guanabacoa", 1, 23.1252, -82.3007],
      ["HAB-habana-del-este", "Habana del Este", 1, 23.1579, -82.2784],
      ["HAB-habana-vieja", "Habana Vieja", 1, 23.1333, -82.35],
      ["HAB-la-lisa", "La Lisa", 1, 23.0535, -82.4476],
      ["HAB-marianao", "Marianao", 1, 23.0739, -82.4297],
      ["HAB-playa", "Playa", 1, 23.0865, -82.4544],
      ["HAB-plaza-de-la-revolucion", "Plaza de la Revolución", 1, 23.1194, -82.392],
      ["HAB-regla", "Regla", 1, 23.1258, -82.3306],
      ["HAB-san-miguel-del-padron", "San Miguel del Padrón", 1, 23.0954, -82.3267]
    ] },
    { id: "MAY", nombre: "Mayabeque", region: "occidente", municipios: [
      ["MAY-batabano", "Batabanó", 0, 22.7174, -82.2901],
      ["MAY-bejucal", "Bejucal", 0, 22.9283, -82.3888],
      ["MAY-guines", "Güines", 0, 22.8384, -82.0267],
      ["MAY-jaruco", "Jaruco", 0, 23.044, -82.0092],
      ["MAY-madruga", "Madruga", 0, 22.9098, -81.8566],
      ["MAY-melena-del-sur", "Melena del Sur", 0, 22.7881, -82.1514],
      ["MAY-nueva-paz", "Nueva Paz", 0, 22.762, -81.7559],
      ["MAY-quivican", "Quivicán", 0, 22.8234, -82.3556],
      ["MAY-san-jose-de-las-lajas", "San José de las Lajas", 1, 22.9612, -82.1515],
      ["MAY-san-nicolas-de-bari", "San Nicolás de Bari", 0, 22.7844, -81.9133],
      ["MAY-santa-cruz-del-norte", "Santa Cruz del Norte", 0, 23.1536, -81.9226]
    ] },
    { id: "MTZ", nombre: "Matanzas", region: "occidente", municipios: [
      ["MTZ-calimete", "Calimete", 0, 22.5342, -80.9111],
      ["MTZ-cardenas", "Cárdenas", 0, 23.0363, -81.206],
      ["MTZ-cienaga-de-zapata", "Ciénaga de Zapata", 0, 22.2848, -81.2053],
      ["MTZ-colon", "Colón", 0, 22.7211, -80.9037],
      ["MTZ-jaguey-grande", "Jagüey Grande", 0, 22.5263, -81.1286],
      ["MTZ-jovellanos", "Jovellanos", 0, 22.8045, -81.1918],
      ["MTZ-limonar", "Limonar", 0, 22.95, -81.4111],
      ["MTZ-los-arabos", "Los Arabos", 0, 22.7296, -80.7208],
      ["MTZ-marti", "Martí", 0, 22.9469, -80.9187],
      ["MTZ-matanzas", "Matanzas", 1, 23.0439, -81.5828],
      ["MTZ-pedro-betancourt", "Pedro Betancourt", 0, 22.7278, -81.2887],
      ["MTZ-perico", "Perico", 0, 22.7689, -81.0185],
      ["MTZ-union-de-reyes", "Unión de Reyes", 0, 22.7953, -81.5369]
    ] },
    { id: "CFG", nombre: "Cienfuegos", region: "centro", municipios: [
      ["CFG-abreus", "Abreus", 0, 22.2778, -80.5689],
      ["CFG-aguada-de-pasajeros", "Aguada de Pasajeros", 0, 22.3852, -80.8479],
      ["CFG-cienfuegos", "Cienfuegos", 1, 22.1468, -80.4481],
      ["CFG-cruces", "Cruces", 0, 22.3428, -80.2708],
      ["CFG-cumanayagua", "Cumanayagua", 0, 22.1525, -80.2035],
      ["CFG-lajas", "Lajas", 0, 22.4144, -80.2936],
      ["CFG-palmira", "Palmira", 0, 22.2422, -80.3916],
      ["CFG-rodas", "Rodas", 0, 22.3419, -80.5558]
    ] },
    { id: "VCL", nombre: "Villa Clara", region: "centro", municipios: [
      ["VCL-caibarien", "Caibarién", 0, 22.5199, -79.466],
      ["VCL-camajuani", "Camajuaní", 0, 22.4654, -79.7232],
      ["VCL-cifuentes", "Cifuentes", 0, 22.6493, -80.0494],
      ["VCL-corralillo", "Corralillo", 0, 22.9821, -80.5853],
      ["VCL-encrucijada", "Encrucijada", 0, 22.6178, -79.8649],
      ["VCL-manicaragua", "Manicaragua", 0, 22.1502, -79.9787],
      ["VCL-placetas", "Placetas", 0, 22.3138, -79.6538],
      ["VCL-quemado-de-guines", "Quemado de Güines", 0, 22.7885, -80.2528],
      ["VCL-ranchuelo", "Ranchuelo", 0, 22.3727, -80.1505],
      ["VCL-remedios", "Remedios", 0, 22.4949, -79.5454],
      ["VCL-sagua-la-grande", "Sagua la Grande", 0, 22.806, -80.0742],
      ["VCL-santa-clara", "Santa Clara", 1, 22.4071, -79.9658],
      ["VCL-santo-domingo", "Santo Domingo", 0, 22.5867, -80.2426]
    ] },
    { id: "SSP", nombre: "Sancti Spíritus", region: "centro", municipios: [
      ["SSP-cabaiguan", "Cabaiguán", 0, 22.0784, -79.4963],
      ["SSP-fomento", "Fomento", 0, 22.1035, -79.7198],
      ["SSP-jatibonico", "Jatibonico", 0, 21.9433, -79.1675],
      ["SSP-la-sierpe", "La Sierpe", 0, 21.7717, -79.2678],
      ["SSP-sancti-spiritus", "Sancti Spíritus", 1, 21.9343, -79.4398],
      ["SSP-taguasco", "Taguasco", 0, 22.0027, -79.2642],
      ["SSP-trinidad", "Trinidad", 0, 21.7996, -79.9835],
      ["SSP-yaguajay", "Yaguajay", 0, 22.3269, -79.2369]
    ] },
    { id: "CAV", nombre: "Ciego de Ávila", region: "centro", municipios: [
      ["CAV-baragua", "Baraguá", 0, 21.7396, -78.5445],
      ["CAV-bolivia", "Bolivia", 0, 22.0844, -78.3407],
      ["CAV-chambas", "Chambas", 0, 22.1927, -78.9141],
      ["CAV-ciego-de-avila", "Ciego de Ávila", 1, 21.8422, -78.7603],
      ["CAV-ciro-redondo", "Ciro Redondo", 0, 22.0192, -78.7036],
      ["CAV-florencia", "Florencia", 0, 22.1459, -78.9722],
      ["CAV-majagua", "Majagua", 0, 21.9175, -79.0034],
      ["CAV-moron", "Morón", 0, 22.1088, -78.6269],
      ["CAV-primero-de-enero", "Primero de Enero", 0, 21.9455, -78.4285],
      ["CAV-venezuela", "Venezuela", 0, 21.7379, -78.7933]
    ] },
    { id: "CMG", nombre: "Camagüey", region: "centro", municipios: [
      ["CMG-camaguey", "Camagüey", 1, 21.3808, -77.9169],
      ["CMG-carlos-manuel-de-cespedes", "Carlos Manuel de Céspedes", 0, 21.5759, -78.2826],
      ["CMG-esmeralda", "Esmeralda", 0, 21.8521, -78.1169],
      ["CMG-florida", "Florida", 0, 21.5264, -78.2255],
      ["CMG-guaimaro", "Guáimaro", 0, 21.0538, -77.3494],
      ["CMG-jimaguayu", "Jimaguayú", 0, 21.2419, -77.8257],
      ["CMG-minas", "Minas", 0, 21.4876, -77.6094],
      ["CMG-najasa", "Najasa", 0, 21.0725, -77.7442],
      ["CMG-nuevitas", "Nuevitas", 0, 21.5445, -77.2649],
      ["CMG-santa-cruz-del-sur", "Santa Cruz del Sur", 0, 20.7155, -77.9955],
      ["CMG-sibanicu", "Sibanicú", 0, 21.2363, -77.5256],
      ["CMG-sierra-de-cubitas", "Sierra de Cubitas", 0, 21.674, -77.6824],
      ["CMG-vertientes", "Vertientes", 0, 21.2589, -78.1493]
    ] },
    { id: "LTU", nombre: "Las Tunas", region: "oriente", municipios: [
      ["LTU-amancio", "Amancio", 0, 20.8288, -77.5786],
      ["LTU-colombia", "Colombia", 0, 20.9855, -77.4256],
      ["LTU-jesus-menendez", "Jesús Menéndez", 0, 21.1615, -76.4777],
      ["LTU-jobabo", "Jobabo", 0, 20.9098, -77.2845],
      ["LTU-las-tunas", "Las Tunas", 1, 20.9613, -76.9519],
      ["LTU-majibacoa", "Majibacoa", 0, 20.9202, -76.8697],
      ["LTU-manati", "Manatí", 0, 21.3112, -76.9346],
      ["LTU-puerto-padre", "Puerto Padre", 0, 21.1959, -76.6035]
    ] },
    { id: "HOL", nombre: "Holguín", region: "oriente", municipios: [
      ["HOL-antilla", "Antilla", 0, 20.8317, -75.736],
      ["HOL-baguanos", "Báguanos", 0, 20.7516, -76.0255],
      ["HOL-banes", "Banes", 0, 20.9613, -75.7231],
      ["HOL-cacocum", "Cacocum", 0, 20.7368, -76.3262],
      ["HOL-calixto-garcia", "Calixto García", 0, 20.8634, -76.639],
      ["HOL-cueto", "Cueto", 0, 20.6486, -75.9297],
      ["HOL-frank-pais", "Frank País", 0, 20.6636, -75.2686],
      ["HOL-gibara", "Gibara", 0, 21.1098, -76.1303],
      ["HOL-holguin", "Holguín", 1, 20.8872, -76.2631],
      ["HOL-mayari", "Mayarí", 0, 20.6552, -75.6792],
      ["HOL-moa", "Moa", 0, 20.6578, -74.9507],
      ["HOL-rafael-freyre", "Rafael Freyre", 0, 21.0292, -75.9935],
      ["HOL-sagua-de-tanamo", "Sagua de Tánamo", 0, 20.5828, -75.2412],
      ["HOL-urbano-noris", "Urbano Noris", 0, 20.5997, -76.1347]
    ] },
    { id: "GRA", nombre: "Granma", region: "oriente", municipios: [
      ["GRA-bartolome-maso", "Bartolomé Masó", 0, 20.1666, -76.944],
      ["GRA-bayamo", "Bayamo", 1, 20.3737, -76.6427],
      ["GRA-buey-arriba", "Buey Arriba", 0, 20.1715, -76.7565],
      ["GRA-campechuela", "Campechuela", 0, 20.2327, -77.2795],
      ["GRA-cauto-cristo", "Cauto Cristo", 0, 20.5571, -76.4727],
      ["GRA-guisa", "Guisa", 0, 20.2561, -76.5391],
      ["GRA-jiguani", "Jiguaní", 0, 20.3684, -76.4291],
      ["GRA-manzanillo", "Manzanillo", 0, 20.3424, -77.1193],
      ["GRA-media-luna", "Media Luna", 0, 20.1421, -77.4359],
      ["GRA-niquero", "Niquero", 0, 20.0459, -77.5804],
      ["GRA-pilon", "Pilón", 0, 19.9055, -77.3215],
      ["GRA-rio-cauto", "Río Cauto", 0, 20.5598, -76.9167],
      ["GRA-yara", "Yara", 0, 20.2742, -76.9523]
    ] },
    { id: "SCU", nombre: "Santiago de Cuba", region: "oriente", municipios: [
      ["SCU-contramaestre", "Contramaestre", 0, 20.2988, -76.245],
      ["SCU-guama", "Guamá", 0, 19.974, -76.4097],
      ["SCU-mella", "Mella", 0, 20.3663, -75.9099],
      ["SCU-palma-soriano", "Palma Soriano", 0, 20.2115, -75.9944],
      ["SCU-san-luis", "San Luis", 0, 20.1881, -75.8503],
      ["SCU-santiago-de-cuba", "Santiago de Cuba", 1, 20.0229, -75.8217],
      ["SCU-segundo-frente", "Segundo Frente", 0, 20.4155, -75.5309],
      ["SCU-songo-la-maya", "Songo-La Maya", 0, 20.1682, -75.6449],
      ["SCU-tercer-frente", "Tercer Frente", 0, 20.154, -76.2564]
    ] },
    { id: "GTM", nombre: "Guantánamo", region: "oriente", municipios: [
      ["GTM-baracoa", "Baracoa", 0, 20.348, -74.4971],
      ["GTM-caimanera", "Caimanera", 0, 19.9905, -75.1518],
      ["GTM-el-salvador", "El Salvador", 0, 20.22, -75.2304],
      ["GTM-guantanamo", "Guantánamo", 1, 20.1444, -75.2092],
      ["GTM-imias", "Imías", 0, 20.0694, -74.6311],
      ["GTM-maisi", "Maisí", 0, 20.1914, -74.227],
      ["GTM-manuel-tames", "Manuel Tames", 0, 20.1798, -75.0534],
      ["GTM-niceto-perez", "Niceto Pérez", 0, 20.1168, -75.3281],
      ["GTM-san-antonio-del-sur", "San Antonio del Sur", 0, 20.0572, -74.8096],
      ["GTM-yateras", "Yateras", 0, 20.3648, -74.9698]
    ] },
    { id: "IJV", nombre: "Isla de la Juventud", region: "isla", municipios: [
      ["IJV-isla-de-la-juventud-nueva-gerona", "Isla de la Juventud / Nueva Gerona", 1, 21.8876, -82.8066]
    ] }
  ];
  var MUNI = {};
  var PROV = {};
  PROVINCIAS.forEach(function (p) {
    PROV[p.id] = p;
    p.municipios = p.municipios.map(function (m) {
      var x = { id: m[0], nombre: m[1], cabecera: !!m[2], lat: m[3], lng: m[4], provincia_id: p.id, provincia: p.nombre };
      MUNI[x.id] = x;
      return x;
    });
  });
  function clave(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  // Tramo de la tarifa plana: La Habana, Artemisa y Mayabeque, resto de cabeceras, resto de municipios.
  function tramo(m) {
    if (!m) return null;
    if (m.provincia_id === 'HAB') return 'habana';
    if (m.provincia_id === 'ART' || m.provincia_id === 'MAY') return 'artemisa_mayabeque';
    return m.cabecera ? 'cabeceras' : 'resto';
  }
  /* Dónde entregamos hoy: Ajustes › Entrega en Cuba › «provincias» (el
     servidor lo hace cumplir en rym_privado.cubre); mientras ese ajuste no
     llega, RYM_CONFIG.provincias. Vacío o sin ninguno: toda Cuba. Rico y Más
     empezó solo en La Habana (Juan, 11/12/2026). */
  function servicio() {
    var a = RYM.crec && RYM.crec.ajustesPublicos ? RYM.crec.ajustesPublicos() : null;
    var l = a && a.entregas_cuba && Array.isArray(a.entregas_cuba.provincias) ? a.entregas_cuba.provincias : null;
    var cfg = window.RYM_CONFIG && Array.isArray(window.RYM_CONFIG.provincias) ? window.RYM_CONFIG.provincias : null;
    if (!l || !l.length) l = cfg;
    l = (l || []).filter(function (id) { return !!PROV[id]; });
    return l.length ? l : null;
  }
  function activas() {
    var s = servicio();
    return s ? PROVINCIAS.filter(function (p) { return s.indexOf(p.id) >= 0; }) : PROVINCIAS;
  }
  /* ¿Entregamos en ese municipio (o provincia)? */
  function atiende(id) {
    var s = servicio();
    if (!s) return !!(MUNI[id] || PROV[id]);
    var m = MUNI[id];
    return s.indexOf(m ? m.provincia_id : id) >= 0;
  }
  /* «La Habana», «La Habana y Artemisa»… o null si es toda Cuba. */
  function soloEn() {
    var s = servicio();
    if (!s) return null;
    var n = s.map(function (id) { return PROV[id].nombre; });
    return n.length === 1 ? n[0] : n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1];
  }
  RYM.cuba = {
    provincias: PROVINCIAS,
    activas: activas,
    atiende: atiende,
    soloEn: soloEn,
    provincia: function (id) { return PROV[id] || null; },
    municipio: function (id) { return MUNI[id] || null; },
    // por nombre (sin tildes); con la provincia si el nombre se repite
    buscarMunicipio: function (nombre, provincia) {
      var c = clave(nombre);
      var pc = clave(provincia);
      var hallado = null;
      Object.keys(MUNI).some(function (k) {
        var m = MUNI[k];
        if (clave(m.nombre) === c && (!pc || clave(m.provincia) === pc || m.provincia_id === provincia)) {
          hallado = m;
          return true;
        }
        return false;
      });
      return hallado;
    },
    tramo: tramo,
    clave: clave,
    // la primera visita propone La Habana › Plaza de la Revolución
    porOmision: 'HAB-plaza-de-la-revolucion'
  };
})(window.RYM = window.RYM || {});
