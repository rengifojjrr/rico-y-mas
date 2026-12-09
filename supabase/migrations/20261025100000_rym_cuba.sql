-- =============================================================================
-- Rico y Más · Cuba: ubicación, destinatarios, zonas de entrega y reparto
-- =============================================================================
-- Lo que hace distinta la entrega en Cuba, sobre el motor de pedidos y de
-- envíos heredado (un solo motor de estados: lo de aquí son columnas y
-- funciones que lo alimentan, no un segundo motor):
--
--   · rym.provincias y rym.municipios (15 provincias + Isla de la Juventud,
--     168 municipios), generados desde referencias/municipios-cuba.json;
--   · rym.zonas_entrega: tarifa, plazo y «gratis desde» por tipo de envío
--     (regular, pesado, refrigerado, express). Dos modos (ajuste
--     entregas_cuba.modo): «tabla» (cada zona con su lista de municipios) o
--     «plana» (por tramo: La Habana, Artemisa y Mayabeque, resto de
--     cabeceras, resto de municipios). La semilla son tarifas de EJEMPLO;
--   · rym.coberturas: a qué provincias o municipios llega cada comercio y con
--     qué tipo de envío (un bodegón express solo a su municipio);
--   · el tipo de envío del producto; un pedido mixto se parte por comercio Y
--     por tipo de envío (cada parte, su pedido y su tarifa);
--   · el destinatario en Cuba: nombre y apellidos, móvil +53, provincia,
--     municipio, calle y número, entre calles, reparto o consejo popular;
--     opcionales el teléfono alterno, las referencias y una persona
--     autorizada. El carnet de identidad es opcional (obligatorio solo con
--     el ajuste), vive en rym_privado y solo se muestra enmascarado al
--     repartidor y a Operaciones;
--   · franjas horarias (8:00 a 20:00, hora de Cuba) y fecha elegida solo
--     para Express;
--   · el rol repartidor: entregas del día, «Entregado» con foto y nombre de
--     quien recibió (destinatario o autorizado, nunca un menor) y «No se pudo
--     entregar» con motivo. Entrega fallida: vuelve al centro, se puede
--     reprogramar y a los 5 días se cancela con reembolso. Dirección con
--     error: 72 horas para corregirla o se cancela con reembolso;
--   · la ubicación de la persona (municipio) guardada en su cuenta.
--
-- El checkout (rym_privado.checkout_calcular y checkout_crear, de la
-- integración de la ola 1) ya parte el carrito por comercio y tipo de envío,
-- arma el destino con los campos de Cuba, valida la franja y la fecha
-- Express y copia el carnet: usa las tablas y funciones de esta migración.
--
-- Estados que ve el comprador (los mapea el cliente, sin estados nuevos):
--   pago_por_verificar → Recibido · por_aceptar → Pago confirmado ·
--   preparando/listo → En preparación · despachado → En camino (o Entrega
--   fallida / Reprogramado según entrega_estado) · entregado/cerrado →
--   Entregado (con foto) · cancelado/reembolsado → Cancelado (con reembolso).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Provincias y municipios
-- ---------------------------------------------------------------------------
create table rym.provincias (
  id     text primary key check (id ~ '^[A-Z]{3}$'),
  nombre text not null unique check (char_length(nombre) between 3 and 40),
  region text not null references rym.envio_zonas (codigo),
  orden  integer not null default 0
);
alter table rym.provincias enable row level security;
revoke all on rym.provincias from public, anon, authenticated;

create table rym.municipios (
  id           text primary key check (id ~ '^[A-Z]{3}-[a-z0-9-]{2,60}$'),
  provincia_id text not null references rym.provincias (id),
  nombre       text not null check (char_length(nombre) between 2 and 60),
  cabecera     boolean not null default false,
  lat          numeric(8,5),
  lng          numeric(8,5),
  unique (provincia_id, nombre)
);
alter table rym.municipios enable row level security;
revoke all on rym.municipios from public, anon, authenticated;
create index municipios_provincia_idx on rym.municipios (provincia_id);

-- geo:inicio (generado por tools/generar_cuba.py: no lo edites a mano)
insert into rym.provincias (id, nombre, region, orden) values
  ('PRI', 'Pinar del Río', 'occidente', 1),
  ('ART', 'Artemisa', 'occidente', 2),
  ('HAB', 'La Habana', 'habana', 3),
  ('MAY', 'Mayabeque', 'occidente', 4),
  ('MTZ', 'Matanzas', 'occidente', 5),
  ('CFG', 'Cienfuegos', 'centro', 6),
  ('VCL', 'Villa Clara', 'centro', 7),
  ('SSP', 'Sancti Spíritus', 'centro', 8),
  ('CAV', 'Ciego de Ávila', 'centro', 9),
  ('CMG', 'Camagüey', 'centro', 10),
  ('LTU', 'Las Tunas', 'oriente', 11),
  ('HOL', 'Holguín', 'oriente', 12),
  ('GRA', 'Granma', 'oriente', 13),
  ('SCU', 'Santiago de Cuba', 'oriente', 14),
  ('GTM', 'Guantánamo', 'oriente', 15),
  ('IJV', 'Isla de la Juventud', 'isla', 16)
on conflict (id) do nothing;

insert into rym.municipios (id, provincia_id, nombre, cabecera, lat, lng) values
  ('PRI-consolacion-del-sur', 'PRI', 'Consolación del Sur', false, 22.5054, -83.5131),
  ('PRI-guane', 'PRI', 'Guane', false, 22.204, -84.0885),
  ('PRI-la-palma', 'PRI', 'La Palma', false, 22.7482, -83.5548),
  ('PRI-los-palacios', 'PRI', 'Los Palacios', false, 22.5876, -83.2476),
  ('PRI-mantua', 'PRI', 'Mantua', false, 22.2917, -84.283),
  ('PRI-minas-de-matahambre', 'PRI', 'Minas de Matahambre', false, 22.5869, -83.9457),
  ('PRI-pinar-del-rio', 'PRI', 'Pinar del Río', true, 22.4165, -83.6966),
  ('PRI-san-juan-y-martinez', 'PRI', 'San Juan y Martínez', false, 22.2795, -83.8401),
  ('PRI-san-luis', 'PRI', 'San Luis', false, 22.2783, -83.7609),
  ('PRI-sandino', 'PRI', 'Sandino', false, 22.0802, -84.2035),
  ('PRI-vinales', 'PRI', 'Viñales', false, 22.6189, -83.7069),
  ('ART-alquizar', 'ART', 'Alquízar', false, 22.8047, -82.5838),
  ('ART-artemisa', 'ART', 'Artemisa', true, 22.8137, -82.7581),
  ('ART-bahia-honda', 'ART', 'Bahía Honda', false, 22.9033, -83.1599),
  ('ART-bauta', 'ART', 'Bauta', false, 22.9821, -82.5476),
  ('ART-caimito', 'ART', 'Caimito', false, 22.9522, -82.5982),
  ('ART-candelaria', 'ART', 'Candelaria', false, 22.7385, -82.9595),
  ('ART-guanajay', 'ART', 'Guanajay', false, 22.9261, -82.6869),
  ('ART-guira-de-melena', 'ART', 'Güira de Melena', false, 22.7969, -82.5065),
  ('ART-mariel', 'ART', 'Mariel', false, 22.9898, -82.7542),
  ('ART-san-antonio-de-los-banos', 'ART', 'San Antonio de los Baños', false, 22.889, -82.5059),
  ('ART-san-cristobal', 'ART', 'San Cristóbal', false, 22.7166, -83.0565),
  ('HAB-arroyo-naranjo', 'HAB', 'Arroyo Naranjo', true, 23.0381, -82.377),
  ('HAB-boyeros', 'HAB', 'Boyeros', true, 22.97, -82.3869),
  ('HAB-centro-habana', 'HAB', 'Centro Habana', true, 23.1349, -82.3689),
  ('HAB-cerro', 'HAB', 'Cerro', true, 23.1079, -82.3836),
  ('HAB-cotorro', 'HAB', 'Cotorro', true, 23.0325, -82.2606),
  ('HAB-diez-de-octubre', 'HAB', 'Diez de Octubre', true, 23.0881, -82.3597),
  ('HAB-guanabacoa', 'HAB', 'Guanabacoa', true, 23.1252, -82.3007),
  ('HAB-habana-del-este', 'HAB', 'Habana del Este', true, 23.1579, -82.2784),
  ('HAB-habana-vieja', 'HAB', 'Habana Vieja', true, 23.1333, -82.35),
  ('HAB-la-lisa', 'HAB', 'La Lisa', true, 23.0535, -82.4476),
  ('HAB-marianao', 'HAB', 'Marianao', true, 23.0739, -82.4297),
  ('HAB-playa', 'HAB', 'Playa', true, 23.0865, -82.4544),
  ('HAB-plaza-de-la-revolucion', 'HAB', 'Plaza de la Revolución', true, 23.1194, -82.392),
  ('HAB-regla', 'HAB', 'Regla', true, 23.1258, -82.3306),
  ('HAB-san-miguel-del-padron', 'HAB', 'San Miguel del Padrón', true, 23.0954, -82.3267),
  ('MAY-batabano', 'MAY', 'Batabanó', false, 22.7174, -82.2901),
  ('MAY-bejucal', 'MAY', 'Bejucal', false, 22.9283, -82.3888),
  ('MAY-guines', 'MAY', 'Güines', false, 22.8384, -82.0267),
  ('MAY-jaruco', 'MAY', 'Jaruco', false, 23.044, -82.0092),
  ('MAY-madruga', 'MAY', 'Madruga', false, 22.9098, -81.8566),
  ('MAY-melena-del-sur', 'MAY', 'Melena del Sur', false, 22.7881, -82.1514),
  ('MAY-nueva-paz', 'MAY', 'Nueva Paz', false, 22.762, -81.7559),
  ('MAY-quivican', 'MAY', 'Quivicán', false, 22.8234, -82.3556),
  ('MAY-san-jose-de-las-lajas', 'MAY', 'San José de las Lajas', true, 22.9612, -82.1515),
  ('MAY-san-nicolas-de-bari', 'MAY', 'San Nicolás de Bari', false, 22.7844, -81.9133),
  ('MAY-santa-cruz-del-norte', 'MAY', 'Santa Cruz del Norte', false, 23.1536, -81.9226),
  ('MTZ-calimete', 'MTZ', 'Calimete', false, 22.5342, -80.9111),
  ('MTZ-cardenas', 'MTZ', 'Cárdenas', false, 23.0363, -81.206),
  ('MTZ-cienaga-de-zapata', 'MTZ', 'Ciénaga de Zapata', false, 22.2848, -81.2053),
  ('MTZ-colon', 'MTZ', 'Colón', false, 22.7211, -80.9037),
  ('MTZ-jaguey-grande', 'MTZ', 'Jagüey Grande', false, 22.5263, -81.1286),
  ('MTZ-jovellanos', 'MTZ', 'Jovellanos', false, 22.8045, -81.1918),
  ('MTZ-limonar', 'MTZ', 'Limonar', false, 22.95, -81.4111),
  ('MTZ-los-arabos', 'MTZ', 'Los Arabos', false, 22.7296, -80.7208),
  ('MTZ-marti', 'MTZ', 'Martí', false, 22.9469, -80.9187),
  ('MTZ-matanzas', 'MTZ', 'Matanzas', true, 23.0439, -81.5828),
  ('MTZ-pedro-betancourt', 'MTZ', 'Pedro Betancourt', false, 22.7278, -81.2887),
  ('MTZ-perico', 'MTZ', 'Perico', false, 22.7689, -81.0185),
  ('MTZ-union-de-reyes', 'MTZ', 'Unión de Reyes', false, 22.7953, -81.5369),
  ('CFG-abreus', 'CFG', 'Abreus', false, 22.2778, -80.5689),
  ('CFG-aguada-de-pasajeros', 'CFG', 'Aguada de Pasajeros', false, 22.3852, -80.8479),
  ('CFG-cienfuegos', 'CFG', 'Cienfuegos', true, 22.1468, -80.4481),
  ('CFG-cruces', 'CFG', 'Cruces', false, 22.3428, -80.2708),
  ('CFG-cumanayagua', 'CFG', 'Cumanayagua', false, 22.1525, -80.2035),
  ('CFG-lajas', 'CFG', 'Lajas', false, 22.4144, -80.2936),
  ('CFG-palmira', 'CFG', 'Palmira', false, 22.2422, -80.3916),
  ('CFG-rodas', 'CFG', 'Rodas', false, 22.3419, -80.5558),
  ('VCL-caibarien', 'VCL', 'Caibarién', false, 22.5199, -79.466),
  ('VCL-camajuani', 'VCL', 'Camajuaní', false, 22.4654, -79.7232),
  ('VCL-cifuentes', 'VCL', 'Cifuentes', false, 22.6493, -80.0494),
  ('VCL-corralillo', 'VCL', 'Corralillo', false, 22.9821, -80.5853),
  ('VCL-encrucijada', 'VCL', 'Encrucijada', false, 22.6178, -79.8649),
  ('VCL-manicaragua', 'VCL', 'Manicaragua', false, 22.1502, -79.9787),
  ('VCL-placetas', 'VCL', 'Placetas', false, 22.3138, -79.6538),
  ('VCL-quemado-de-guines', 'VCL', 'Quemado de Güines', false, 22.7885, -80.2528),
  ('VCL-ranchuelo', 'VCL', 'Ranchuelo', false, 22.3727, -80.1505),
  ('VCL-remedios', 'VCL', 'Remedios', false, 22.4949, -79.5454),
  ('VCL-sagua-la-grande', 'VCL', 'Sagua la Grande', false, 22.806, -80.0742),
  ('VCL-santa-clara', 'VCL', 'Santa Clara', true, 22.4071, -79.9658),
  ('VCL-santo-domingo', 'VCL', 'Santo Domingo', false, 22.5867, -80.2426),
  ('SSP-cabaiguan', 'SSP', 'Cabaiguán', false, 22.0784, -79.4963),
  ('SSP-fomento', 'SSP', 'Fomento', false, 22.1035, -79.7198),
  ('SSP-jatibonico', 'SSP', 'Jatibonico', false, 21.9433, -79.1675),
  ('SSP-la-sierpe', 'SSP', 'La Sierpe', false, 21.7717, -79.2678),
  ('SSP-sancti-spiritus', 'SSP', 'Sancti Spíritus', true, 21.9343, -79.4398),
  ('SSP-taguasco', 'SSP', 'Taguasco', false, 22.0027, -79.2642),
  ('SSP-trinidad', 'SSP', 'Trinidad', false, 21.7996, -79.9835),
  ('SSP-yaguajay', 'SSP', 'Yaguajay', false, 22.3269, -79.2369),
  ('CAV-baragua', 'CAV', 'Baraguá', false, 21.7396, -78.5445),
  ('CAV-bolivia', 'CAV', 'Bolivia', false, 22.0844, -78.3407),
  ('CAV-chambas', 'CAV', 'Chambas', false, 22.1927, -78.9141),
  ('CAV-ciego-de-avila', 'CAV', 'Ciego de Ávila', true, 21.8422, -78.7603),
  ('CAV-ciro-redondo', 'CAV', 'Ciro Redondo', false, 22.0192, -78.7036),
  ('CAV-florencia', 'CAV', 'Florencia', false, 22.1459, -78.9722),
  ('CAV-majagua', 'CAV', 'Majagua', false, 21.9175, -79.0034),
  ('CAV-moron', 'CAV', 'Morón', false, 22.1088, -78.6269),
  ('CAV-primero-de-enero', 'CAV', 'Primero de Enero', false, 21.9455, -78.4285),
  ('CAV-venezuela', 'CAV', 'Venezuela', false, 21.7379, -78.7933),
  ('CMG-camaguey', 'CMG', 'Camagüey', true, 21.3808, -77.9169),
  ('CMG-carlos-manuel-de-cespedes', 'CMG', 'Carlos Manuel de Céspedes', false, 21.5759, -78.2826),
  ('CMG-esmeralda', 'CMG', 'Esmeralda', false, 21.8521, -78.1169),
  ('CMG-florida', 'CMG', 'Florida', false, 21.5264, -78.2255),
  ('CMG-guaimaro', 'CMG', 'Guáimaro', false, 21.0538, -77.3494),
  ('CMG-jimaguayu', 'CMG', 'Jimaguayú', false, 21.2419, -77.8257),
  ('CMG-minas', 'CMG', 'Minas', false, 21.4876, -77.6094),
  ('CMG-najasa', 'CMG', 'Najasa', false, 21.0725, -77.7442),
  ('CMG-nuevitas', 'CMG', 'Nuevitas', false, 21.5445, -77.2649),
  ('CMG-santa-cruz-del-sur', 'CMG', 'Santa Cruz del Sur', false, 20.7155, -77.9955),
  ('CMG-sibanicu', 'CMG', 'Sibanicú', false, 21.2363, -77.5256),
  ('CMG-sierra-de-cubitas', 'CMG', 'Sierra de Cubitas', false, 21.674, -77.6824),
  ('CMG-vertientes', 'CMG', 'Vertientes', false, 21.2589, -78.1493),
  ('LTU-amancio', 'LTU', 'Amancio', false, 20.8288, -77.5786),
  ('LTU-colombia', 'LTU', 'Colombia', false, 20.9855, -77.4256),
  ('LTU-jesus-menendez', 'LTU', 'Jesús Menéndez', false, 21.1615, -76.4777),
  ('LTU-jobabo', 'LTU', 'Jobabo', false, 20.9098, -77.2845),
  ('LTU-las-tunas', 'LTU', 'Las Tunas', true, 20.9613, -76.9519),
  ('LTU-majibacoa', 'LTU', 'Majibacoa', false, 20.9202, -76.8697),
  ('LTU-manati', 'LTU', 'Manatí', false, 21.3112, -76.9346),
  ('LTU-puerto-padre', 'LTU', 'Puerto Padre', false, 21.1959, -76.6035),
  ('HOL-antilla', 'HOL', 'Antilla', false, 20.8317, -75.736),
  ('HOL-baguanos', 'HOL', 'Báguanos', false, 20.7516, -76.0255),
  ('HOL-banes', 'HOL', 'Banes', false, 20.9613, -75.7231),
  ('HOL-cacocum', 'HOL', 'Cacocum', false, 20.7368, -76.3262),
  ('HOL-calixto-garcia', 'HOL', 'Calixto García', false, 20.8634, -76.639),
  ('HOL-cueto', 'HOL', 'Cueto', false, 20.6486, -75.9297),
  ('HOL-frank-pais', 'HOL', 'Frank País', false, 20.6636, -75.2686),
  ('HOL-gibara', 'HOL', 'Gibara', false, 21.1098, -76.1303),
  ('HOL-holguin', 'HOL', 'Holguín', true, 20.8872, -76.2631),
  ('HOL-mayari', 'HOL', 'Mayarí', false, 20.6552, -75.6792),
  ('HOL-moa', 'HOL', 'Moa', false, 20.6578, -74.9507),
  ('HOL-rafael-freyre', 'HOL', 'Rafael Freyre', false, 21.0292, -75.9935),
  ('HOL-sagua-de-tanamo', 'HOL', 'Sagua de Tánamo', false, 20.5828, -75.2412),
  ('HOL-urbano-noris', 'HOL', 'Urbano Noris', false, 20.5997, -76.1347),
  ('GRA-bartolome-maso', 'GRA', 'Bartolomé Masó', false, 20.1666, -76.944),
  ('GRA-bayamo', 'GRA', 'Bayamo', true, 20.3737, -76.6427),
  ('GRA-buey-arriba', 'GRA', 'Buey Arriba', false, 20.1715, -76.7565),
  ('GRA-campechuela', 'GRA', 'Campechuela', false, 20.2327, -77.2795),
  ('GRA-cauto-cristo', 'GRA', 'Cauto Cristo', false, 20.5571, -76.4727),
  ('GRA-guisa', 'GRA', 'Guisa', false, 20.2561, -76.5391),
  ('GRA-jiguani', 'GRA', 'Jiguaní', false, 20.3684, -76.4291),
  ('GRA-manzanillo', 'GRA', 'Manzanillo', false, 20.3424, -77.1193),
  ('GRA-media-luna', 'GRA', 'Media Luna', false, 20.1421, -77.4359),
  ('GRA-niquero', 'GRA', 'Niquero', false, 20.0459, -77.5804),
  ('GRA-pilon', 'GRA', 'Pilón', false, 19.9055, -77.3215),
  ('GRA-rio-cauto', 'GRA', 'Río Cauto', false, 20.5598, -76.9167),
  ('GRA-yara', 'GRA', 'Yara', false, 20.2742, -76.9523),
  ('SCU-contramaestre', 'SCU', 'Contramaestre', false, 20.2988, -76.245),
  ('SCU-guama', 'SCU', 'Guamá', false, 19.974, -76.4097),
  ('SCU-mella', 'SCU', 'Mella', false, 20.3663, -75.9099),
  ('SCU-palma-soriano', 'SCU', 'Palma Soriano', false, 20.2115, -75.9944),
  ('SCU-san-luis', 'SCU', 'San Luis', false, 20.1881, -75.8503),
  ('SCU-santiago-de-cuba', 'SCU', 'Santiago de Cuba', true, 20.0229, -75.8217),
  ('SCU-segundo-frente', 'SCU', 'Segundo Frente', false, 20.4155, -75.5309),
  ('SCU-songo-la-maya', 'SCU', 'Songo-La Maya', false, 20.1682, -75.6449),
  ('SCU-tercer-frente', 'SCU', 'Tercer Frente', false, 20.154, -76.2564),
  ('GTM-baracoa', 'GTM', 'Baracoa', false, 20.348, -74.4971),
  ('GTM-caimanera', 'GTM', 'Caimanera', false, 19.9905, -75.1518),
  ('GTM-el-salvador', 'GTM', 'El Salvador', false, 20.22, -75.2304),
  ('GTM-guantanamo', 'GTM', 'Guantánamo', true, 20.1444, -75.2092),
  ('GTM-imias', 'GTM', 'Imías', false, 20.0694, -74.6311),
  ('GTM-maisi', 'GTM', 'Maisí', false, 20.1914, -74.227),
  ('GTM-manuel-tames', 'GTM', 'Manuel Tames', false, 20.1798, -75.0534),
  ('GTM-niceto-perez', 'GTM', 'Niceto Pérez', false, 20.1168, -75.3281),
  ('GTM-san-antonio-del-sur', 'GTM', 'San Antonio del Sur', false, 20.0572, -74.8096),
  ('GTM-yateras', 'GTM', 'Yateras', false, 20.3648, -74.9698),
  ('IJV-isla-de-la-juventud-nueva-gerona', 'IJV', 'Isla de la Juventud / Nueva Gerona', true, 21.8876, -82.8066)
on conflict (id) do nothing;
-- geo:fin

-- Los municipios también ubican un destino escrito a mano (provincia de la
-- dirección): los que no se repiten en otra provincia.
insert into rym.envio_lugares (lugar, tipo, estado)
select rym_privado.lugar_clave(m.nombre), 'municipio', p.nombre
from rym.municipios m join rym.provincias p on p.id = m.provincia_id
where not exists (select 1 from rym.municipios m2 where m2.id <> m.id
                  and rym_privado.lugar_clave(m2.nombre) = rym_privado.lugar_clave(m.nombre))
on conflict do nothing;

-- Tramo de la tarifa plana de un municipio.
create function rym_privado.tramo_municipio(m rym.municipios) returns text
language sql immutable set search_path = '' as $$
  select case when m.id is null then null
              when m.provincia_id = 'HAB' then 'habana'
              when m.provincia_id in ('ART', 'MAY') then 'artemisa_mayabeque'
              when m.cabecera then 'cabeceras'
              else 'resto' end
$$;

create function rym_privado.nombre_tramo(p text) returns text
language sql immutable set search_path = '' as $$
  select case p when 'habana' then 'La Habana' when 'artemisa_mayabeque' then 'Artemisa y Mayabeque'
                when 'cabeceras' then 'Resto de cabeceras provinciales' when 'resto' then 'Resto de municipios'
                else coalesce(p, '') end
$$;

create function rym_privado.nombre_tipo_envio(p text) returns text
language sql immutable set search_path = '' as $$
  select case p when 'regular' then 'Regular' when 'pesado' then 'Pesado' when 'refrigerado' then 'Refrigerado'
                when 'express' then 'Express' else coalesce(p, '') end
$$;

-- El municipio de un destino: por su identificador o por su nombre (con la
-- provincia si el nombre se repite).
create function rym_privado.municipio_destino(p_destino jsonb) returns rym.municipios
language sql stable security definer set search_path = '' as $$
  select m.* from rym.municipios m join rym.provincias p on p.id = m.provincia_id
  where m.id = p_destino ->> 'municipio_id'
     or (coalesce(p_destino ->> 'municipio_id', '') = ''
         and rym_privado.lugar_clave(m.nombre) = rym_privado.lugar_clave(p_destino ->> 'municipio')
         and (coalesce(p_destino ->> 'provincia_id', p_destino ->> 'provincia', p_destino ->> 'estado', '') = ''
              or p.id = coalesce(p_destino ->> 'provincia_id', '')
              or rym_privado.lugar_clave(p.nombre) = rym_privado.lugar_clave(coalesce(p_destino ->> 'provincia', p_destino ->> 'estado'))))
  order by (m.id = p_destino ->> 'municipio_id') desc nulls last, m.id
  limit 1
$$;

-- ---------------------------------------------------------------------------
-- Ajustes de la entrega en Cuba (Backoffice → Ajustes de logística) y aviso
-- de temporada (Backoffice → Contenido)
-- ---------------------------------------------------------------------------
insert into rym.ajustes (clave, valor, tipo, vaciable, publico, descripcion) values
  ('entregas_cuba', '{"modo": "plana", "franjas": ["9:00 a 13:00", "14:00 a 18:00"], "hora_inicio": 8, "hora_fin": 20,
                      "carnet_obligatorio": false, "dias_fallida": 5, "horas_direccion": 72, "fecha_elegida_dias": 14}',
   'object', false, true,
   'Entrega en Cuba: modo de tarifas (tabla por municipios o plana por tramo), franjas horarias, horario de reparto, carnet obligatorio y plazos de la entrega fallida y de la dirección con error.'),
  ('aviso_temporada', '""', 'string', false, true,
   'Aviso de temporada (ciclones, fin de año, apagones…) visible en la tienda y en el checkout; vacío, no se muestra.')
on conflict (clave) do nothing;

insert into rym.ajustes_meta (clave, grupo, etiqueta, ayuda, doble_aprobacion, esquema, orden) values
  ('entregas_cuba', 'Logística', 'Entrega en Cuba',
   'Modo «plana»: una tarifa por tramo (La Habana; Artemisa y Mayabeque; resto de cabeceras; resto de municipios). Modo «tabla»: cada zona con su lista de municipios. Las tarifas se editan en Ajustes de logística.',
   false,
   '{"modo": {"tipo": "string", "etiqueta": "Modo de tarifas (plana o tabla)"},
     "franjas": {"tipo": "array", "etiqueta": "Franjas horarias"},
     "hora_inicio": {"tipo": "number", "min": 0, "max": 23, "entero": true, "etiqueta": "Reparto desde (hora)"},
     "hora_fin": {"tipo": "number", "min": 1, "max": 24, "entero": true, "etiqueta": "Reparto hasta (hora)"},
     "carnet_obligatorio": {"tipo": "boolean", "etiqueta": "Carnet de identidad obligatorio"},
     "dias_fallida": {"tipo": "number", "min": 1, "max": 30, "entero": true, "etiqueta": "Días para reprogramar una entrega fallida"},
     "horas_direccion": {"tipo": "number", "min": 12, "max": 240, "entero": true, "etiqueta": "Horas para corregir una dirección con error"},
     "fecha_elegida_dias": {"tipo": "number", "min": 1, "max": 60, "entero": true, "etiqueta": "Días hacia adelante para elegir fecha (Express)"}}',
   30),
  ('aviso_temporada', 'Contenido', 'Aviso de temporada',
   'Texto corto visible en la tienda y en el checkout (por ejemplo, demoras por ciclón). Vacío, no se muestra.', false, '{}', 15)
on conflict (clave) do nothing;

create function rym_privado.cuba(p_clave text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select rym_privado.ajuste('entregas_cuba') -> p_clave
$$;

create function rym_privado.cuba_numero(p_clave text, p_omision numeric) returns numeric
language sql stable security definer set search_path = '' as $$
  select rym_privado.numero(rym_privado.cuba(p_clave), p_omision)
$$;

create function rym_privado.franjas() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(array(select x #>> '{}' from jsonb_array_elements(
                    case when jsonb_typeof(rym_privado.cuba('franjas')) = 'array' then rym_privado.cuba('franjas') else '[]'::jsonb end) x
                    where jsonb_typeof(x) = 'string' and char_length(x #>> '{}') between 3 and 40), '{}'),
                  array['9:00 a 13:00', '14:00 a 18:00'])
$$;

-- ---------------------------------------------------------------------------
-- Zonas de entrega y cobertura de los comercios
-- ---------------------------------------------------------------------------
create table rym.zonas_entrega (
  id               bigint generated always as identity primary key,
  nombre           text not null check (char_length(nombre) between 2 and 80),
  -- tarifa plana: el tramo; tabla detallada: la lista de municipios
  tramo            text check (tramo in ('habana', 'artemisa_mayabeque', 'cabeceras', 'resto')),
  municipios       text[] not null default '{}' check (cardinality(municipios) <= 200),
  tipo             text not null check (tipo in ('regular', 'pesado', 'refrigerado', 'express')),
  dias_min         integer not null check (dias_min between 0 and 30),
  dias_max         integer not null check (dias_max between 0 and 45),
  tarifa_usd       numeric(10,2) not null check (tarifa_usd >= 0 and tarifa_usd <= 500),
  gratis_desde_usd numeric(10,2) check (gratis_desde_usd > 0 and gratis_desde_usd <= 10000),
  activa           boolean not null default true,
  ejemplo          boolean not null default false,   -- tarifas de ejemplo de la semilla
  orden            integer not null default 100,
  actualizado      timestamptz not null default now(),
  por              text,
  check (dias_max >= dias_min),
  check ((tramo is null) <> (cardinality(municipios) = 0))
);
alter table rym.zonas_entrega enable row level security;
revoke all on rym.zonas_entrega from public, anon, authenticated;
create unique index zonas_entrega_tramo_idx on rym.zonas_entrega (tramo, tipo) where tramo is not null and activa;

-- Tarifas de ejemplo (Juan las cambia por las reales en Ajustes de logística).
insert into rym.zonas_entrega (nombre, tramo, tipo, dias_min, dias_max, tarifa_usd, gratis_desde_usd, ejemplo, orden)
select rym_privado.nombre_tramo(t.tramo) || ' · ' || rym_privado.nombre_tipo_envio(k.tipo), t.tramo, k.tipo,
       t.dmin + k.extra_dias, t.dmax + k.extra_dias, round(t.base * k.factor * 10) / 10,
       case when k.tipo = 'regular' then t.gratis end, true, t.orden * 10 + k.orden
from (values ('habana', 3.5, 1, 3, 60.0, 1), ('artemisa_mayabeque', 5.0, 2, 4, 80.0, 2),
             ('cabeceras', 7.5, 3, 6, null, 3), ('resto', 9.5, 4, 8, null, 4)) t (tramo, base, dmin, dmax, gratis, orden)
cross join (values ('regular', 1.0, 0, 1), ('pesado', 1.6, 1, 2), ('refrigerado', 1.4, 0, 3)) k (tipo, factor, extra_dias, orden)
where k.tipo <> 'refrigerado' or t.tramo in ('habana', 'artemisa_mayabeque');

-- Express: solo La Habana, en el día o al siguiente.
insert into rym.zonas_entrega (nombre, tramo, tipo, dias_min, dias_max, tarifa_usd, gratis_desde_usd, ejemplo, orden) values
  ('La Habana · Express', 'habana', 'express', 0, 1, 4.9, null, true, 14);

-- Tabla detallada de ejemplo (se usa con el modo «tabla»).
insert into rym.zonas_entrega (nombre, municipios, tipo, dias_min, dias_max, tarifa_usd, gratis_desde_usd, ejemplo, orden) values
  ('La Habana centro', array['HAB-plaza-de-la-revolucion', 'HAB-centro-habana', 'HAB-habana-vieja', 'HAB-cerro', 'HAB-playa',
                             'HAB-diez-de-octubre'], 'regular', 1, 2, 3.0, 50, true, 101),
  ('La Habana periferia', array['HAB-arroyo-naranjo', 'HAB-boyeros', 'HAB-cotorro', 'HAB-guanabacoa', 'HAB-habana-del-este',
                                'HAB-la-lisa', 'HAB-marianao', 'HAB-regla', 'HAB-san-miguel-del-padron'], 'regular', 1, 3, 4.0, 60, true, 102),
  ('Express Plaza y Centro', array['HAB-plaza-de-la-revolucion', 'HAB-centro-habana', 'HAB-habana-vieja', 'HAB-cerro'],
   'express', 0, 1, 4.9, null, true, 103);

-- A qué llega cada comercio: una provincia entera (municipio_id vacío) o un
-- municipio, por tipo de envío.
create table rym.coberturas (
  id           bigint generated always as identity primary key,
  seller_id    text not null references rym.sellers (id) on delete cascade,
  provincia_id text not null references rym.provincias (id),
  municipio_id text references rym.municipios (id),
  tipo         text not null check (tipo in ('regular', 'pesado', 'refrigerado', 'express')),
  creado       timestamptz not null default now()
);
alter table rym.coberturas enable row level security;
revoke all on rym.coberturas from public, anon, authenticated;
create unique index coberturas_unica_idx on rym.coberturas (seller_id, tipo, provincia_id, coalesce(municipio_id, ''));
create index coberturas_municipio_idx on rym.coberturas (municipio_id, tipo);

create function rym_privado.cubre(p_seller text, m rym.municipios, p_tipo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select m.id is not null and exists (
    select 1 from rym.coberturas c
    where c.seller_id = p_seller and c.tipo = p_tipo and c.provincia_id = m.provincia_id
      and (c.municipio_id is null or c.municipio_id = m.id))
$$;

-- La zona que aplica a un municipio y un tipo de envío, según el modo.
create function rym_privado.zona_entrega(m rym.municipios, p_tipo text) returns rym.zonas_entrega
language sql stable security definer set search_path = '' as $$
  select z.* from rym.zonas_entrega z
  where z.activa and z.tipo = p_tipo and m.id is not null
    and case when coalesce(rym_privado.cuba('modo') #>> '{}', 'plana') = 'tabla'
             then m.id = any (z.municipios)
             else z.tramo = rym_privado.tramo_municipio(m) end
  order by z.orden, z.id limit 1
$$;

-- ---------------------------------------------------------------------------
-- Columnas nuevas: producto, dirección, cuenta y pedido
-- ---------------------------------------------------------------------------
alter table rym.productos
  add column tipo_envio text not null default 'regular' check (tipo_envio in ('regular', 'pesado', 'refrigerado', 'express'));

alter table rym.direcciones
  add column provincia_id text references rym.provincias (id),
  add column municipio_id text references rym.municipios (id),
  add column entre_calles text check (char_length(entre_calles) <= 120),
  add column reparto text check (char_length(reparto) <= 80),
  add column telefono_alterno text check (char_length(telefono_alterno) <= 20),
  add column autorizado_nombre text check (char_length(autorizado_nombre) <= 80),
  add column autorizado_telefono text check (char_length(autorizado_telefono) <= 20);

alter table rym.usuarios
  add column ubicacion_municipio text references rym.municipios (id);

-- Por pedido: el tipo de envío de esta parte, la franja y la fecha elegida,
-- y lo que pasa en la puerta (sin estados nuevos: el pedido sigue
-- «despachado» hasta que se entrega o se cancela).
alter table rym.pedidos
  add column tipo_envio text check (tipo_envio in ('regular', 'pesado', 'refrigerado', 'express')),
  add column franja text check (char_length(franja) <= 40),
  add column fecha_entrega date,
  add column repartidor_id uuid,
  add column entrega_estado text check (entrega_estado in ('fallida', 'reprogramada')),
  add column entrega_intentos integer not null default 0 check (entrega_intentos between 0 and 20),
  add column entrega_fallida_el timestamptz,
  add column entrega_motivo text check (char_length(entrega_motivo) <= 200),
  add column recibio_nombre text check (char_length(recibio_nombre) <= 80),
  add column recibio_quien text check (recibio_quien in ('destinatario', 'autorizado')),
  add column direccion_error_el timestamptz,
  add column direccion_error_detalle text check (char_length(direccion_error_detalle) <= 200);
create index pedidos_entrega_idx on rym.pedidos (entrega_estado) where entrega_estado is not null;
create index pedidos_direccion_error_idx on rym.pedidos (direccion_error_el) where direccion_error_el is not null;

-- El carnet de identidad del destinatario: fuera de rym (la API no expone
-- rym_privado). Se copia al pedido al comprar.
create table rym_privado.carnets_direccion (
  direccion_id uuid primary key references rym.direcciones (id) on delete cascade,
  carnet       text not null check (carnet ~ '^[0-9]{11}$')
);
create table rym_privado.carnets_pedido (
  pedido_id text primary key,
  carnet    text not null check (carnet ~ '^[0-9]{11}$')
);
revoke all on rym_privado.carnets_direccion, rym_privado.carnets_pedido from public, anon, authenticated;

create function rym_privado.carnet_enmascarado(p text) returns text
language sql immutable set search_path = '' as $$
  select case when p is null then null else '•••••••' || right(p, 4) end
$$;

-- Zonas del repartidor: provincias o municipios que cubre (vacío: todos).
create table rym.repartidores (
  usuario_id  uuid primary key references rym.usuarios (id) on delete cascade,
  provincias  text[] not null default '{}' check (cardinality(provincias) <= 16),
  municipios  text[] not null default '{}' check (cardinality(municipios) <= 168),
  actualizado timestamptz not null default now()
);
alter table rym.repartidores enable row level security;
revoke all on rym.repartidores from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Opciones de envío en Cuba (contrato de Logística, la misma forma)
-- ---------------------------------------------------------------------------
-- El tipo de envío de unas líneas: el de todas si coincide; si no, el más
-- exigente (refrigerado, pesado, regular; express solo si todas lo son).
create function rym_privado.tipo_envio_items(p_items jsonb) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.tipo_envio from rym.productos p
    where p.sku in (select x ->> 'sku' from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) x)
    order by array_position(array['refrigerado', 'pesado', 'regular', 'express'], p.tipo_envio) limit 1), 'regular')
$$;

-- Redefine la de Logística: una sola opción, la entrega a domicilio de Rico y
-- Más con la tarifa de la zona del municipio para el tipo de envío, si el
-- comercio llega ahí. Si no llega, ninguna opción y el motivo en «no_llega».
create or replace function rym_privado.opciones_envio(p_seller text, p_destino jsonb, p_items jsonb, p_todos boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c rym.envio_config := rym_privado.config_envio(p_seller);
  s rym.sellers;
  v_dest jsonb := case when jsonb_typeof(p_destino) = 'object' then p_destino else '{}'::jsonb end;
  m rym.municipios := rym_privado.municipio_destino(v_dest);
  pv rym.provincias;
  v_tipo text := coalesce(nullif(v_dest ->> 'tipo_envio', ''), rym_privado.tipo_envio_items(p_items));
  v_carga jsonb := rym_privado.carga_items(p_items);
  v_sub numeric := (v_carga ->> 'subtotal_usd')::numeric;
  z rym.zonas_entrega;
  k rym.couriers;
  v_ops jsonb := '[]'::jsonb;
  v_motivo text;
  v_gratis boolean := false;
begin
  select * into s from rym.sellers where id = p_seller;
  if s.id is null then
    return jsonb_build_object('opciones', '[]'::jsonb, 'error', 'El comercio no existe.');
  end if;
  select * into pv from rym.provincias where id = m.provincia_id;
  if m.id is null then
    v_motivo := 'Elige el municipio de entrega.';
  elsif not rym_privado.cubre(p_seller, m, v_tipo) then
    v_motivo := s.nombre || ' no llega a ' || m.nombre ||
                case when v_tipo <> 'regular' then ' con envío ' || lower(rym_privado.nombre_tipo_envio(v_tipo)) else '' end || '.';
  else
    z := rym_privado.zona_entrega(m, v_tipo);
    if z.id is null then
      v_motivo := 'Todavía no entregamos ' || case when v_tipo = 'regular' then '' else 'con envío ' || lower(rym_privado.nombre_tipo_envio(v_tipo)) || ' ' end ||
                  'en ' || m.nombre || '.';
    end if;
  end if;
  select * into k from rym.couriers where codigo = 'rym';
  if v_motivo is null and k.codigo is not null then
    -- gratis desde un monto de la zona, o si todo lo del grupo tiene la etiqueta «Envío gratis»
    v_gratis := (z.gratis_desde_usd is not null and v_sub >= z.gratis_desde_usd)
                or coalesce((select bool_and(coalesce((to_jsonb(p) ->> 'envio_gratis')::boolean, false))
                             from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) x
                             join rym.productos p on p.sku = x ->> 'sku'), false);
    v_ops := jsonb_build_array(rym_privado.opcion_envio('rym:' || v_tipo, 'domicilio', k,
      'Entrega a domicilio · ' || rym_privado.nombre_tipo_envio(v_tipo), z.tarifa_usd, z.dias_min, z.dias_max, false,
      'Entregamos en ' || m.nombre || ', ' || pv.nombre || ' de ' ||
        rym_privado.cuba_numero('hora_inicio', 8)::integer || ':00 a ' || rym_privado.cuba_numero('hora_fin', 20)::integer || ':00',
      v_gratis, false, null, z.ejemplo, coalesce(z.tramo, 'tabla'))
      || jsonb_build_object('tipo_envio', v_tipo, 'zona', z.nombre, 'zona_id', z.id, 'tarifa_ejemplo', z.ejemplo,
                            'gratis_desde_usd', z.gratis_desde_usd));
  end if;

  return jsonb_build_object(
    'seller', p_seller,
    'origen', jsonb_build_object('estado', c.origen_estado, 'ciudad', c.origen_ciudad),
    'destino', jsonb_build_object('estado', pv.nombre, 'provincia', pv.nombre, 'provincia_id', pv.id, 'ciudad', m.nombre,
                                  'municipio', m.nombre, 'municipio_id', m.id, 'estimado', m.id is null),
    'alcance', coalesce(rym_privado.tramo_municipio(m), 'nacional'), 'tramo', rym_privado.tramo_municipio(m),
    'tipo_envio', v_tipo, 'no_llega', v_motivo,
    'peso_kg', round((v_carga ->> 'peso_kg')::numeric, 2), 'subtotal_usd', v_sub,
    'gratis_desde_usd', z.gratis_desde_usd, 'dias_preparacion', coalesce(c.dias_preparacion, 1),
    'delivery_municipios', '[]'::jsonb, 'retiro_tienda', false,
    'vacaciones', case when rym_privado.vacaciones_activas(c) then jsonb_build_object(
                    'hasta', c.vacaciones_hasta, 'mensaje', c.vacaciones_mensaje,
                    'mensaje_compra', rym_privado.mensaje_vacaciones(s.nombre, c)) end,
    'opciones', v_ops);
end $$;

-- La promesa de la ficha (redefine la de Logística): hasta el municipio
-- elegido (p_estado admite el id del municipio, «HAB-playa»), el de la
-- ubicación de la cuenta, el de su dirección predeterminada o, si no hay
-- nada, La Habana › Plaza de la Revolución.
create or replace function public.rym_envio_promesa(p_sesion text, p_sku text, p_estado text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.usuario(p_sesion);
  p rym.productos;
  d rym.direcciones;
  v_muni text := nullif(btrim(coalesce(p_estado, '')), '');
  v_fuente text := 'elegido';
  r jsonb;
begin
  select * into p from rym.productos where sku = p_sku;
  if not found or p.estado <> 'publicado'
     or not exists (select 1 from rym.sellers s where s.id = p.seller_id and s.estado = 'aprobado') then
    raise exception 'Producto no disponible.';
  end if;
  if v_muni is not null and not exists (select 1 from rym.municipios where id = v_muni) then
    v_muni := (rym_privado.municipio_destino(jsonb_build_object('municipio', v_muni))).id;
  end if;
  if v_muni is null and yo.id is not null then
    v_muni := yo.ubicacion_municipio;
    v_fuente := 'cuenta';
    if v_muni is null then
      select * into d from rym.direcciones x where x.usuario_id = yo.id and x.municipio_id is not null
      order by x.predeterminada desc, x.creado limit 1;
      v_muni := d.municipio_id;
      v_fuente := 'direccion';
    end if;
  end if;
  if v_muni is null then
    v_muni := 'HAB-plaza-de-la-revolucion';
    v_fuente := 'omision';
  end if;
  r := rym_privado.opciones_envio(p.seller_id, jsonb_build_object('municipio_id', v_muni, 'tipo_envio', p.tipo_envio),
                                    jsonb_build_array(jsonb_build_object('sku', p.sku, 'cant', 1)), false);
  return (r - 'subtotal_usd') || jsonb_build_object('destino', (r -> 'destino') || jsonb_build_object('fuente', v_fuente));
end $$;

-- ---------------------------------------------------------------------------
-- El destinatario del pedido (redefine las de Logística)
-- ---------------------------------------------------------------------------
create or replace function rym_privado.destinatario_pedido(v rym.pedidos) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d jsonb := case when jsonb_typeof(v.destino) = 'object' then v.destino else '{}'::jsonb end;
  u rym.usuarios;
  tel text;
begin
  select * into u from rym.usuarios where id = v.comprador_id;
  tel := coalesce(nullif(btrim(d ->> 'telefono_destinatario'), ''), nullif(nullif(btrim(d ->> 'telefono'), ''), '—'));
  return jsonb_build_object(
    'nombre', coalesce(nullif(btrim(d ->> 'destinatario'), ''), u.nombre),
    'telefono', tel,
    'telefono_alterno', nullif(btrim(d ->> 'telefono_alterno'), ''),
    'direccion', coalesce(nullif(btrim(d ->> 'linea'), ''), v.envio_dir),
    'entre_calles', nullif(btrim(d ->> 'entre_calles'), ''),
    'reparto', nullif(btrim(d ->> 'reparto'), ''),
    'referencia', nullif(btrim(d ->> 'referencia'), ''),
    'municipio', nullif(btrim(d ->> 'municipio'), ''),
    'municipio_id', nullif(btrim(d ->> 'municipio_id'), ''),
    'provincia', coalesce(nullif(btrim(d ->> 'provincia'), ''), nullif(btrim(d ->> 'estado'), '')),
    'ciudad', nullif(btrim(d ->> 'municipio'), ''),
    'estado', coalesce(nullif(btrim(d ->> 'provincia'), ''), nullif(btrim(d ->> 'estado'), '')),
    'autorizado_nombre', nullif(btrim(d ->> 'autorizado_nombre'), ''),
    'autorizado_telefono', nullif(btrim(d ->> 'autorizado_telefono'), ''),
    'tiene_carnet', exists (select 1 from rym_privado.carnets_pedido c where c.pedido_id = v.id),
    'franja', v.franja, 'fecha_entrega', v.fecha_entrega,
    'fuente', case when d <> '{}'::jsonb then 'checkout' else 'pedido' end);
end $$;

-- Lo que cada quien ve del destinatario: el comprador, todo (sin el
-- carnet); el comercio y el equipo, mientras el pedido está activo (el
-- equipo también con un caso abierto); el repartidor y Operaciones, además,
-- el carnet enmascarado. Fuera de eso, solo el municipio y la provincia.
create or replace function rym_privado.destinatario_visible(p_yo rym.usuarios, v rym.pedidos) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d jsonb := rym_privado.destinatario_pedido(v);
  v_activo boolean := v.estado in ('por_aceptar', 'preparando', 'listo', 'despachado');
  v_caso boolean := v.estado = 'devolucion'
    or exists (select 1 from rym.disputas x where x.pedido_id = v.id and x.estado <> 'resuelta');
  v_carnet text;
begin
  if p_yo.id = v.comprador_id then
    return d || jsonb_build_object('oculto', false);
  end if;
  if p_yo.rol in ('repartidor', 'ops', 'superadmin') and (v_activo or (p_yo.rol <> 'repartidor' and v_caso)) then
    select carnet into v_carnet from rym_privado.carnets_pedido where pedido_id = v.id;
    return d || jsonb_build_object('oculto', false, 'carnet', rym_privado.carnet_enmascarado(v_carnet));
  end if;
  if p_yo.rol in ('seller', 'operador') and p_yo.seller_id = v.seller_id and v_activo then
    return d || jsonb_build_object('oculto', false);
  end if;
  if p_yo.rol in ('seller', 'operador', 'ops', 'superadmin', 'repartidor') then
    return jsonb_build_object('oculto', true, 'ciudad', d ->> 'municipio', 'estado', d ->> 'provincia',
      'municipio', d ->> 'municipio', 'provincia', d ->> 'provincia',
      'nombre', case when p_yo.rol in ('ops', 'superadmin') then left(d ->> 'nombre', 1) || '•••' end,
      'telefono', case when p_yo.rol in ('ops', 'superadmin') then rym_privado.ocultar(d ->> 'telefono', 4) end);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Direcciones de entrega en Cuba (redefine las de Cuentas)
-- ---------------------------------------------------------------------------
create function rym_privado.movil_cuba(p text) returns text
language sql immutable set search_path = '' as $$
  select case when x ~ '^\+535[0-9]{7}$' then x end
  from (select rym_privado.normalizar_telefono(p) as x) t
$$;

create function rym_privado.telefono_cuba(p text) returns text
language sql immutable set search_path = '' as $$
  select case when x ~ '^\+53[2-7][0-9]{7}$' then x end
  from (select rym_privado.normalizar_telefono(p) as x) t
$$;

create or replace function rym_privado.direccion_datos(p_datos jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d jsonb := case when jsonb_typeof(p_datos) = 'object' then p_datos else '{}'::jsonb end;
  v_nombre text := btrim(coalesce(d ->> 'nombre', ''));
  v_dest text := regexp_replace(btrim(coalesce(d ->> 'destinatario', '')), '\s+', ' ', 'g');
  v_tel text := rym_privado.movil_cuba(d ->> 'telefono_destinatario');
  v_tel_alt text := nullif(btrim(coalesce(d ->> 'telefono_alterno', '')), '');
  v_prov text := nullif(btrim(coalesce(d ->> 'provincia_id', '')), '');
  m rym.municipios;
  pv rym.provincias;
  v_linea text := regexp_replace(btrim(coalesce(d ->> 'linea', '')), '\s+', ' ', 'g');
  v_entre text := regexp_replace(btrim(coalesce(d ->> 'entre_calles', '')), '\s+', ' ', 'g');
  v_reparto text := regexp_replace(btrim(coalesce(d ->> 'reparto', '')), '\s+', ' ', 'g');
  v_ref text := nullif(btrim(coalesce(d ->> 'referencia', '')), '');
  v_aut text := nullif(regexp_replace(btrim(coalesce(d ->> 'autorizado_nombre', '')), '\s+', ' ', 'g'), '');
  v_aut_tel text := nullif(btrim(coalesce(d ->> 'autorizado_telefono', '')), '');
  v_carnet text := nullif(regexp_replace(coalesce(d ->> 'carnet', ''), '[\s-]', '', 'g'), '');
begin
  if char_length(v_nombre) < 1 or char_length(v_nombre) > 60 then
    raise exception 'Ponle un nombre a la dirección (Casa de mamá, Casa de mi hermano…), de hasta 60 caracteres.';
  end if;
  if v_dest !~ '^\S{2,}( \S+)+$' or char_length(v_dest) > 80 or v_dest ~ '[[:cntrl:]<>]' then
    raise exception 'Escribe el nombre y los apellidos de quien recibe.';
  end if;
  if v_tel is null then
    raise exception 'Escribe el móvil de quien recibe: 8 dígitos que empiezan por 5 (por ejemplo +53 5 123 4567).';
  end if;
  if v_tel_alt is not null then
    v_tel_alt := rym_privado.telefono_cuba(v_tel_alt);
    if v_tel_alt is null then
      raise exception 'Revisa el teléfono alterno: un número de Cuba de 8 dígitos (fijo o móvil).';
    end if;
  end if;
  select * into m from rym.municipios where id = nullif(btrim(coalesce(d ->> 'municipio_id', '')), '');
  if m.id is null or (v_prov is not null and m.provincia_id <> v_prov) then
    raise exception 'Elige la provincia y el municipio de la lista.';
  end if;
  select * into pv from rym.provincias where id = m.provincia_id;
  if char_length(v_linea) < 3 or char_length(v_linea) > 200 then
    raise exception 'Escribe la calle y el número (por ejemplo, Calle 23 #1054, apto 4).';
  end if;
  if char_length(v_entre) < 3 or char_length(v_entre) > 120 then
    raise exception 'Escribe entre qué calles queda (por ejemplo, entre 10 y 12).';
  end if;
  if char_length(v_reparto) < 2 or char_length(v_reparto) > 80 then
    raise exception 'Escribe el reparto o el consejo popular.';
  end if;
  if char_length(coalesce(v_ref, '')) > 200 then
    raise exception 'Las referencias son de hasta 200 caracteres.';
  end if;
  if (v_aut is null) <> (v_aut_tel is null) then
    raise exception 'Para la persona autorizada escribe su nombre y su teléfono (o deja los dos vacíos).';
  end if;
  if v_aut is not null then
    if v_aut !~ '^\S{2,}( \S+)+$' or char_length(v_aut) > 80 or v_aut ~ '[[:cntrl:]<>]' then
      raise exception 'Escribe el nombre y los apellidos de la persona autorizada.';
    end if;
    v_aut_tel := rym_privado.telefono_cuba(v_aut_tel);
    if v_aut_tel is null then
      raise exception 'Revisa el teléfono de la persona autorizada: un número de Cuba de 8 dígitos.';
    end if;
  end if;
  if v_carnet is not null and v_carnet !~ '^[0-9]{11}$' then
    raise exception 'El carnet de identidad son 11 dígitos.';
  end if;
  if v_carnet is null and coalesce(rym_privado.cuba('carnet_obligatorio'), 'false'::jsonb) = 'true'::jsonb then
    raise exception 'Escribe el carnet de identidad de quien recibe (11 dígitos).';
  end if;
  return jsonb_build_object(
    'nombre', v_nombre, 'linea', v_linea, 'municipio', m.nombre, 'municipio_id', m.id,
    'provincia_id', pv.id, 'provincia', pv.nombre, 'estado', pv.nombre, 'ciudad', m.nombre, 'codigo', '',
    'entre_calles', v_entre, 'reparto', v_reparto, 'parroquia', v_reparto, 'referencia', v_ref,
    'destinatario', v_dest, 'telefono_destinatario', v_tel, 'telefono', v_tel, 'telefono_alterno', v_tel_alt,
    'autorizado_nombre', v_aut, 'autorizado_telefono', v_aut_tel, 'carnet', v_carnet,
    'carnet_borrar', coalesce(d ->> 'carnet', '') = '' and coalesce((d ->> 'carnet_borrar')::boolean, false),
    'predeterminada', coalesce((d ->> 'predeterminada')::boolean, false));
exception when invalid_text_representation then
  raise exception 'Revisa los datos de la dirección.';
end $$;

create or replace function public.rym_direccion_agregar(p_sesion text, p_datos jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  v jsonb;
  v_id uuid;
begin
  perform rym_privado.bloquear_usuario(yo.id, 'direcciones');
  if (select count(*) from rym.direcciones where usuario_id = yo.id) >= 20 then
    raise exception 'Tienes 20 direcciones guardadas: borra alguna para agregar otra.';
  end if;
  v := rym_privado.direccion_datos(p_datos);
  if (v ->> 'predeterminada')::boolean then
    update rym.direcciones set predeterminada = false where usuario_id = yo.id and predeterminada;
  end if;
  insert into rym.direcciones (usuario_id, nombre, linea, municipio, ciudad, codigo, telefono, predeterminada, estado, parroquia,
                                 referencia, destinatario, cedula_destinatario, telefono_destinatario, provincia_id, municipio_id,
                                 entre_calles, reparto, telefono_alterno, autorizado_nombre, autorizado_telefono)
  values (yo.id, v ->> 'nombre', v ->> 'linea', v ->> 'municipio', v ->> 'ciudad', '', v ->> 'telefono',
          (v ->> 'predeterminada')::boolean, v ->> 'estado', v ->> 'reparto', v ->> 'referencia', v ->> 'destinatario',
          null, v ->> 'telefono_destinatario', v ->> 'provincia_id', v ->> 'municipio_id',
          v ->> 'entre_calles', v ->> 'reparto', v ->> 'telefono_alterno', v ->> 'autorizado_nombre', v ->> 'autorizado_telefono')
  returning id into v_id;
  if v ->> 'carnet' is not null then
    insert into rym_privado.carnets_direccion (direccion_id, carnet) values (v_id, v ->> 'carnet');
  end if;
  perform rym_privado.asegurar_predeterminada(yo.id);
  return v_id;
exception when check_violation then
  raise exception 'Revisa la dirección: algún dato no es válido.';
end $$;

-- Al editar, el carnet vacío deja el que estaba (nunca vuelve al navegador
-- entero); con carnet_borrar se quita.
create or replace function public.rym_direccion_editar(p_sesion text, p_id uuid, p_datos jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  v jsonb;
begin
  perform rym_privado.bloquear_usuario(yo.id, 'direcciones');
  if not exists (select 1 from rym.direcciones where id = p_id and usuario_id = yo.id) then
    raise exception 'No encontramos esa dirección.';
  end if;
  v := rym_privado.direccion_datos(p_datos || case when exists (select 1 from rym_privado.carnets_direccion where direccion_id = p_id)
                                                     and coalesce(p_datos ->> 'carnet', '') = ''
                                                     then jsonb_build_object('carnet', (select carnet from rym_privado.carnets_direccion where direccion_id = p_id))
                                                     else '{}'::jsonb end
                                    || case when coalesce((p_datos ->> 'carnet_borrar')::boolean, false)
                                            then jsonb_build_object('carnet', '') else '{}'::jsonb end);
  if (v ->> 'predeterminada')::boolean then
    update rym.direcciones set predeterminada = false where usuario_id = yo.id and predeterminada and id <> p_id;
  end if;
  update rym.direcciones
  set nombre = v ->> 'nombre', linea = v ->> 'linea', municipio = v ->> 'municipio', ciudad = v ->> 'ciudad', codigo = '',
      telefono = v ->> 'telefono', estado = v ->> 'estado', parroquia = v ->> 'reparto', referencia = v ->> 'referencia',
      destinatario = v ->> 'destinatario', cedula_destinatario = null, telefono_destinatario = v ->> 'telefono_destinatario',
      provincia_id = v ->> 'provincia_id', municipio_id = v ->> 'municipio_id', entre_calles = v ->> 'entre_calles',
      reparto = v ->> 'reparto', telefono_alterno = v ->> 'telefono_alterno', autorizado_nombre = v ->> 'autorizado_nombre',
      autorizado_telefono = v ->> 'autorizado_telefono',
      predeterminada = predeterminada or (v ->> 'predeterminada')::boolean
  where id = p_id and usuario_id = yo.id;
  if v ->> 'carnet' is null then
    delete from rym_privado.carnets_direccion where direccion_id = p_id;
  else
    insert into rym_privado.carnets_direccion (direccion_id, carnet) values (p_id, v ->> 'carnet')
    on conflict (direccion_id) do update set carnet = excluded.carnet;
  end if;
  perform rym_privado.asegurar_predeterminada(yo.id);
  return p_id;
exception when check_violation then
  raise exception 'Revisa la dirección: algún dato no es válido.';
end $$;

-- Las direcciones de la persona con el carnet enmascarado (para la libreta).
create function public.rym_direcciones_carnet(p_sesion text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
begin
  return coalesce((select jsonb_object_agg(d.id, rym_privado.carnet_enmascarado(c.carnet))
                   from rym.direcciones d join rym_privado.carnets_direccion c on c.direccion_id = d.id
                   where d.usuario_id = yo.id), '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------------
-- Ubicación de la persona y cobertura de un municipio
-- ---------------------------------------------------------------------------
create function public.rym_ubicacion_guardar(p_sesion text, p_municipio text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  m rym.municipios;
begin
  select * into m from rym.municipios where id = p_municipio;
  if m.id is null then
    raise exception 'Elige un municipio de la lista.';
  end if;
  update rym.usuarios set ubicacion_municipio = m.id where id = yo.id;
  return jsonb_build_object('municipio_id', m.id, 'municipio', m.nombre, 'provincia_id', m.provincia_id);
end $$;

-- Qué llega a un municipio: los pares (comercio, tipo de envío) con
-- cobertura y la zona de cada tipo (tarifa, plazo, gratis desde). La tienda
-- marca «No llega a [municipio]» en lo que no está aquí. Pública.
create function public.rym_cobertura_municipio(p_municipio text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m rym.municipios;
  pv rym.provincias;
  v_zonas jsonb := '{}'::jsonb;
  v_t text;
  z rym.zonas_entrega;
begin
  select * into m from rym.municipios where id = p_municipio;
  if m.id is null then
    raise exception 'Elige un municipio de la lista.';
  end if;
  select * into pv from rym.provincias where id = m.provincia_id;
  foreach v_t in array array['regular', 'pesado', 'refrigerado', 'express'] loop
    z := rym_privado.zona_entrega(m, v_t);
    if z.id is not null then
      v_zonas := v_zonas || jsonb_build_object(v_t, jsonb_build_object('tarifa_usd', z.tarifa_usd, 'dias_min', z.dias_min,
        'dias_max', z.dias_max, 'gratis_desde_usd', z.gratis_desde_usd, 'zona', z.nombre, 'ejemplo', z.ejemplo));
    end if;
  end loop;
  return jsonb_build_object(
    'municipio', jsonb_build_object('id', m.id, 'nombre', m.nombre, 'provincia_id', pv.id, 'provincia', pv.nombre,
                                    'cabecera', m.cabecera, 'tramo', rym_privado.tramo_municipio(m)),
    'zonas', v_zonas,
    'llega', coalesce((select jsonb_agg(jsonb_build_object('seller_id', c.seller_id, 'tipo', c.tipo) order by c.seller_id, c.tipo)
                       from (select distinct c.seller_id, c.tipo from rym.coberturas c
                             join rym.sellers s on s.id = c.seller_id and s.estado = 'aprobado'
                             where c.provincia_id = m.provincia_id and (c.municipio_id is null or c.municipio_id = m.id)
                               and v_zonas ? c.tipo) c), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- Ajustes de logística: zonas de entrega (Operaciones y superadmin)
-- ---------------------------------------------------------------------------
create function public.rym_zonas_entrega(p_sesion text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['superadmin', 'ops', 'finanzas']);
begin
  return jsonb_build_object(
    'modo', coalesce(rym_privado.cuba('modo') #>> '{}', 'plana'),
    'ajustes', rym_privado.ajuste('entregas_cuba'),
    'zonas', coalesce((select jsonb_agg(to_jsonb(z) || jsonb_build_object('tipo_nombre', rym_privado.nombre_tipo_envio(z.tipo),
                                                                          'tramo_nombre', rym_privado.nombre_tramo(z.tramo))
                                        order by (z.tramo is null), z.orden, z.id) from rym.zonas_entrega z), '[]'::jsonb));
end $$;

create function public.rym_zona_entrega_guardar(p_sesion text, p_datos jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['superadmin', 'ops']);
  d jsonb := case when jsonb_typeof(p_datos) = 'object' then p_datos else '{}'::jsonb end;
  v_id bigint := nullif(d ->> 'id', '')::bigint;
  v_nombre text := btrim(coalesce(d ->> 'nombre', ''));
  v_tramo text := nullif(d ->> 'tramo', '');
  v_munis text[];
  v_tipo text := d ->> 'tipo';
  v_dmin integer := (d ->> 'dias_min')::integer;
  v_dmax integer := (d ->> 'dias_max')::integer;
  v_tarifa numeric := (d ->> 'tarifa_usd')::numeric;
  v_gratis numeric := nullif(d ->> 'gratis_desde_usd', '')::numeric;
begin
  perform rym_privado.exigir_si_real(yo, true);
  select coalesce(array_agg(distinct x #>> '{}'), '{}') into v_munis
  from jsonb_array_elements(case when jsonb_typeof(d -> 'municipios') = 'array' then d -> 'municipios' else '[]'::jsonb end) x;
  if char_length(v_nombre) < 2 or char_length(v_nombre) > 80 then
    raise exception 'Ponle un nombre a la zona (entre 2 y 80 caracteres).';
  end if;
  if v_tipo is null or v_tipo not in ('regular', 'pesado', 'refrigerado', 'express') then
    raise exception 'Elige el tipo de envío: regular, pesado, refrigerado o express.';
  end if;
  if (v_tramo is null) = (cardinality(v_munis) = 0) then
    raise exception 'Una zona es de un tramo (tarifa plana) o de una lista de municipios (tabla), no de las dos cosas.';
  end if;
  if exists (select 1 from unnest(v_munis) x where not exists (select 1 from rym.municipios m where m.id = x)) then
    raise exception 'Algún municipio de la lista no existe.';
  end if;
  if v_dmin is null or v_dmax is null or v_dmin < 0 or v_dmax > 45 or v_dmax < v_dmin then
    raise exception 'Revisa los días: el mínimo y el máximo, de 0 a 45.';
  end if;
  if v_tarifa is null or v_tarifa < 0 or v_tarifa > 500 then
    raise exception 'La tarifa va de 0 a 500 USD.';
  end if;
  if v_gratis is not null and (v_gratis <= 0 or v_gratis > 10000) then
    raise exception 'El «gratis desde» va de 0,01 a 10.000 USD (o vacío).';
  end if;
  if v_id is null then
    insert into rym.zonas_entrega (nombre, tramo, municipios, tipo, dias_min, dias_max, tarifa_usd, gratis_desde_usd, activa, por)
    values (v_nombre, v_tramo, v_munis, v_tipo, v_dmin, v_dmax, v_tarifa, v_gratis, coalesce((d ->> 'activa')::boolean, true), yo.nombre)
    returning id into v_id;
  else
    update rym.zonas_entrega
    set nombre = v_nombre, tramo = v_tramo, municipios = v_munis, tipo = v_tipo, dias_min = v_dmin, dias_max = v_dmax,
        tarifa_usd = v_tarifa, gratis_desde_usd = v_gratis, activa = coalesce((d ->> 'activa')::boolean, activa),
        ejemplo = false, actualizado = now(), por = yo.nombre
    where id = v_id;
    if not found then
      raise exception 'No encontramos esa zona.';
    end if;
  end if;
  perform rym_privado.auditar(yo, 'Zona de entrega guardada', v_nombre || ' · ' || v_tipo || ' · ' || rym_privado.fmt_usd(v_tarifa));
  return v_id;
exception
  when unique_violation then
    raise exception 'Ya hay una zona activa para ese tramo y ese tipo de envío.';
  when invalid_text_representation then
    raise exception 'Revisa los números de la zona.';
end $$;

create function public.rym_zona_entrega_quitar(p_sesion text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['superadmin', 'ops']);
  z rym.zonas_entrega;
begin
  perform rym_privado.exigir_si_real(yo, true);
  delete from rym.zonas_entrega where id = p_id returning * into z;
  if z.id is null then
    raise exception 'No encontramos esa zona.';
  end if;
  perform rym_privado.auditar(yo, 'Zona de entrega quitada', z.nombre || ' · ' || z.tipo);
end $$;

-- ---------------------------------------------------------------------------
-- Cobertura del comercio (el seller principal o su operador; Operaciones)
-- ---------------------------------------------------------------------------
create function rym_privado.seller_cobertura(p_yo rym.usuarios, p_seller text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_seller text := coalesce(nullif(p_seller, ''), p_yo.seller_id);
begin
  if p_yo.rol in ('seller', 'operador') and v_seller is distinct from p_yo.seller_id then
    raise exception 'Solo puedes ver o cambiar la cobertura de tu comercio.' using errcode = '42501';
  end if;
  if v_seller is null or not exists (select 1 from rym.sellers where id = v_seller) then
    raise exception 'Elige el comercio.';
  end if;
  return v_seller;
end $$;

create function public.rym_cobertura(p_sesion text, p_seller text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['seller', 'operador', 'superadmin', 'ops']);
  v_seller text := rym_privado.seller_cobertura(yo, p_seller);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('provincia_id', c.provincia_id, 'municipio_id', c.municipio_id, 'tipo', c.tipo)
                                    order by c.tipo, c.provincia_id, c.municipio_id nulls first)
                   from rym.coberturas c where c.seller_id = v_seller), '[]'::jsonb);
end $$;

-- Reemplaza la cobertura entera del comercio: [{provincia_id, municipio_id?, tipo}].
create function public.rym_cobertura_guardar(p_sesion text, p_seller text, p_datos jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['seller', 'operador', 'superadmin', 'ops']);
  v_seller text := rym_privado.seller_cobertura(yo, p_seller);
  x jsonb;
  v_n integer := 0;
begin
  perform rym_privado.exigir_si_real(yo, rym_privado.seller_real(v_seller));
  if jsonb_typeof(p_datos) <> 'array' or jsonb_array_length(p_datos) > 400 then
    raise exception 'Envía la cobertura como una lista (hasta 400 filas).';
  end if;
  delete from rym.coberturas where seller_id = v_seller;
  for x in select * from jsonb_array_elements(p_datos) loop
    if x ->> 'tipo' is null or x ->> 'tipo' not in ('regular', 'pesado', 'refrigerado', 'express') then
      raise exception 'Elige el tipo de envío de cada fila: regular, pesado, refrigerado o express.';
    end if;
    if not exists (select 1 from rym.provincias where id = x ->> 'provincia_id') then
      raise exception 'Elige la provincia de cada fila.';
    end if;
    if nullif(x ->> 'municipio_id', '') is not null and not exists (
         select 1 from rym.municipios where id = x ->> 'municipio_id' and provincia_id = x ->> 'provincia_id') then
      raise exception 'El municipio % no es de esa provincia.', x ->> 'municipio_id';
    end if;
    insert into rym.coberturas (seller_id, provincia_id, municipio_id, tipo)
    values (v_seller, x ->> 'provincia_id', nullif(x ->> 'municipio_id', ''), x ->> 'tipo')
    on conflict do nothing;
    v_n := v_n + 1;
  end loop;
  perform rym_privado.auditar(yo, 'Cobertura de entrega guardada', v_seller || ' · ' || v_n || ' filas');
  return (select count(*) from rym.coberturas where seller_id = v_seller);
end $$;

-- ---------------------------------------------------------------------------
-- Reparto: entregas del día, entregado con foto y entrega fallida
-- ---------------------------------------------------------------------------
create function rym_privado.pedido_reparto_json(p_yo rym.usuarios, v rym.pedidos) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', v.id, 'estado', v.estado, 'seller_id', v.seller_id, 'seller', (select s.nombre from rym.sellers s where s.id = v.seller_id),
    'tipo_envio', coalesce(v.tipo_envio, 'regular'), 'franja', v.franja, 'fecha_entrega', v.fecha_entrega,
    'entrega_estado', v.entrega_estado, 'entrega_intentos', v.entrega_intentos, 'entrega_motivo', v.entrega_motivo,
    'entrega_fallida_el', v.entrega_fallida_el, 'direccion_error_el', v.direccion_error_el,
    'despachado_el', v.despachado_el, 'entregado_el', v.entregado_el, 'recibio_nombre', v.recibio_nombre,
    'destinatario', rym_privado.destinatario_visible(p_yo, v),
    'items', coalesce((select jsonb_agg(jsonb_build_object('sku', i.sku, 'nombre', i.nombre, 'cant', i.cant) order by i.sku)
                       from rym.pedido_items i where i.pedido_id = v.id), '[]'::jsonb))
$$;

-- ¿Le toca este pedido a este repartidor? (por su zona; sin zona, todos)
create function rym_privado.del_repartidor(p_yo rym.usuarios, v rym.pedidos) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_yo.rol in ('ops', 'superadmin')
      or (p_yo.rol = 'repartidor' and (v.repartidor_id is null or v.repartidor_id = p_yo.id) and coalesce((
           select (cardinality(r.provincias) = 0 and cardinality(r.municipios) = 0)
               or (v.destino ->> 'municipio_id') = any (r.municipios)
               or (v.destino ->> 'provincia_id') = any (r.provincias)
           from rym.repartidores r where r.usuario_id = p_yo.id), true))
$$;

-- Las entregas en camino de la zona (las fallidas que esperan reprogramación
-- también, para que el repartidor las vea volver), de la fecha más cercana.
create function public.rym_repartidor_entregas(p_sesion text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['repartidor', 'ops', 'superadmin']);
begin
  return jsonb_build_object(
    'hoy', rym_privado.hoy(),
    'franjas', to_jsonb(rym_privado.franjas()),
    'entregas', coalesce((
      select jsonb_agg(rym_privado.pedido_reparto_json(yo, v)
                       order by (v.entrega_estado = 'fallida'), coalesce(v.fecha_entrega, (v.despachado_el at time zone 'America/Havana')::date),
                                v.franja nulls last, v.id)
      from rym.pedidos v
      where v.estado = 'despachado' and rym_privado.del_repartidor(yo, v)), '[]'::jsonb),
    'hechas_hoy', coalesce((
      select jsonb_agg(jsonb_build_object('id', v.id, 'recibio_nombre', v.recibio_nombre, 'entregado_el', v.entregado_el) order by v.entregado_el desc)
      from rym.pedidos v
      where v.estado in ('entregado', 'cerrado') and v.repartidor_id = yo.id
        and (v.entregado_el at time zone 'America/Havana')::date = rym_privado.hoy()), '[]'::jsonb));
end $$;

-- Entregado: con la foto (archivo «entrega» del pedido) y el nombre de quien
-- recibió, que es el destinatario o la persona autorizada, mayor de edad.
create function public.rym_entrega_entregado(p_sesion text, p_pedido text, p_datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['repartidor', 'ops', 'superadmin']);
  v rym.pedidos := rym_privado.bloquear_pedido(p_pedido, yo);
  d jsonb := case when jsonb_typeof(p_datos) = 'object' then p_datos else '{}'::jsonb end;
  v_quien text := d ->> 'quien';
  v_nombre text := regexp_replace(btrim(coalesce(d ->> 'recibio_nombre', '')), '\s+', ' ', 'g');
  v_foto uuid := rym_privado.uuid_texto(d ->> 'foto');
  v_hora integer := extract(hour from now() at time zone 'America/Havana')::integer;
begin
  if v.id is null or not rym_privado.del_repartidor(yo, v) then
    raise exception 'Ese pedido no está en tus entregas.';
  end if;
  if v.estado <> 'despachado' then
    raise exception 'El pedido % no está en camino.', p_pedido;
  end if;
  if v.direccion_error_el is not null then
    raise exception 'La dirección del pedido % está marcada con error: espera a que el comprador la corrija.', p_pedido;
  end if;
  if v_quien is null or v_quien not in ('destinatario', 'autorizado') then
    raise exception 'Indica quién recibió: el destinatario o la persona autorizada.';
  end if;
  if v_quien = 'autorizado' and coalesce(v.destino ->> 'autorizado_nombre', '') = '' then
    raise exception 'Este pedido no tiene persona autorizada: solo lo recibe el destinatario.';
  end if;
  if coalesce((d ->> 'mayor_edad')::boolean, false) is not true then
    raise exception 'Confirma que quien recibió es mayor de edad: nunca se entrega a un menor.';
  end if;
  if v_nombre !~ '^\S{2,}( \S+)+$' or char_length(v_nombre) > 80 then
    raise exception 'Escribe el nombre y los apellidos de quien recibió.';
  end if;
  if v_foto is null or not exists (select 1 from rym.archivos a where a.id = v_foto and a.proposito = 'entrega'
                                    and a.entidad = p_pedido and a.estado = 'listo') then
    raise exception 'Toma la foto de la entrega para marcarla como entregada.';
  end if;
  perform rym_privado.exigir_si_real(yo, rym_privado.pedido_real(v));
  perform rym_privado.envio_asegurar(p_pedido);
  update rym.envios set entrega_foto = v_foto, entrega_nota = 'Recibió ' || v_nombre || ' (' || v_quien || ')',
         entrega_por = yo.nombre || ' (' || yo.rol || ')'
  where pedido_id = p_pedido;
  update rym.pedidos set recibio_nombre = v_nombre, recibio_quien = v_quien, entrega_estado = null,
         repartidor_id = case when yo.rol = 'repartidor' then yo.id else repartidor_id end
  where id = p_pedido;
  perform rym_privado.confirmar_entrega_interna(yo, v, 'Repartidor',
    'Entregado a ' || v_nombre || case when v_quien = 'autorizado' then ' (persona autorizada)' else ' (destinatario)' end || ' · con foto'
    -- El horario es de entrega, no de registro: sin señal se registra después.
    -- Fuera de él queda anotado para que Operaciones lo revise.
    || case when v_hora < rym_privado.cuba_numero('hora_inicio', 8) or v_hora >= rym_privado.cuba_numero('hora_fin', 20)
            then ' · registrada fuera del horario de entregas' else '' end);
end $$;

-- No se pudo entregar: el paquete vuelve al centro; el comprador lo puede
-- reprogramar y, si no, a los N días (ajuste) se cancela con reembolso.
create function public.rym_entrega_fallida(p_sesion text, p_pedido text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['repartidor', 'ops', 'superadmin']);
  v rym.pedidos := rym_privado.bloquear_pedido(p_pedido, yo);
  v_motivo text := nullif(left(regexp_replace(btrim(coalesce(p_motivo, '')), '[[:cntrl:]<>]+', ' ', 'g'), 200), '');
  v_dias integer := rym_privado.cuba_numero('dias_fallida', 5)::integer;
begin
  if v.id is null or not rym_privado.del_repartidor(yo, v) then
    raise exception 'Ese pedido no está en tus entregas.';
  end if;
  if v.estado <> 'despachado' then
    raise exception 'El pedido % no está en camino.', p_pedido;
  end if;
  if v.entrega_estado = 'fallida' then
    raise exception 'El pedido % ya está como entrega fallida.', p_pedido;
  end if;
  if v_motivo is null or char_length(v_motivo) < 4 then
    raise exception 'Escribe el motivo (por ejemplo: no había nadie, dirección no encontrada).';
  end if;
  perform rym_privado.exigir_si_real(yo, rym_privado.pedido_real(v));
  update rym.pedidos
  set entrega_estado = 'fallida', entrega_fallida_el = now(), entrega_motivo = v_motivo, entrega_intentos = entrega_intentos + 1,
      repartidor_id = case when yo.rol = 'repartidor' then yo.id else repartidor_id end
  where id = p_pedido;
  perform rym_privado.evento(p_pedido, 'Repartidor', 'No se pudo entregar: ' || v_motivo || ' · el paquete vuelve al centro', 'report');
  perform rym_privado.notificar('usr:' || v.comprador_id,
    'No pudimos entregar tu pedido ' || p_pedido || ' (' || v_motivo || '). Reprográmalo en los próximos ' || v_dias ||
    ' días; si no, se cancela y te devolvemos el dinero.', 'report', 'tienda/pedido.html?id=' || p_pedido);
  perform rym_privado.notificar('rol:ops', 'Entrega fallida ' || p_pedido || ': ' || v_motivo, 'report', 'admin/pedido.html?id=' || p_pedido);
  perform rym_privado.auditar(yo, 'Entrega fallida', p_pedido || ' · ' || v_motivo);
end $$;

-- Reprogramar una entrega fallida: el comprador (o Operaciones) elige una
-- fecha desde mañana y una franja.
create function public.rym_entrega_reprogramar(p_sesion text, p_pedido text, p_fecha date, p_franja text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador', 'ops', 'superadmin']);
  v rym.pedidos := rym_privado.bloquear_pedido(p_pedido, yo);
  v_hoy date := rym_privado.hoy();
begin
  if v.id is null or (yo.rol = 'comprador' and v.comprador_id <> yo.id) then
    raise exception 'No encontramos ese pedido.';
  end if;
  if v.estado <> 'despachado' or v.entrega_estado is distinct from 'fallida' then
    raise exception 'Solo se reprograma una entrega fallida.';
  end if;
  if p_fecha is null or p_fecha <= v_hoy or p_fecha > v_hoy + rym_privado.cuba_numero('fecha_elegida_dias', 14)::integer then
    raise exception 'Elige una fecha entre mañana y los próximos % días.', rym_privado.cuba_numero('fecha_elegida_dias', 14)::integer;
  end if;
  if extract(isodow from p_fecha) = 7 or exists (select 1 from rym.feriados f where f.fecha = p_fecha) then
    raise exception 'Ese día no repartimos (domingo o feriado): elige otro.';
  end if;
  if p_franja is null or not (p_franja = any (rym_privado.franjas())) then
    raise exception 'Elige una franja horaria de la lista.';
  end if;
  update rym.pedidos set entrega_estado = 'reprogramada', fecha_entrega = p_fecha, franja = p_franja, entrega_fallida_el = null
  where id = p_pedido;
  perform rym_privado.evento(p_pedido, case when yo.rol = 'comprador' then 'Comprador' else 'Operaciones' end,
    'Entrega reprogramada para el ' || to_char(p_fecha, 'DD/MM/YYYY') || ', de ' || p_franja, 'event');
  perform rym_privado.notificar('rol:ops', 'Entrega ' || p_pedido || ' reprogramada para el ' || to_char(p_fecha, 'DD/MM/YYYY'),
                                  'event', 'admin/pedido.html?id=' || p_pedido);
  perform rym_privado.auditar(yo, 'Entrega reprogramada', p_pedido || ' · ' || p_fecha || ' · ' || p_franja);
end $$;

-- Dirección con error (Operaciones o el repartidor): el comprador tiene 72
-- horas (ajuste) para corregirla; si no, se cancela con reembolso.
create function public.rym_direccion_error(p_sesion text, p_pedido text, p_detalle text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['repartidor', 'ops', 'superadmin']);
  v rym.pedidos := rym_privado.bloquear_pedido(p_pedido, yo);
  v_detalle text := nullif(left(regexp_replace(btrim(coalesce(p_detalle, '')), '[[:cntrl:]<>]+', ' ', 'g'), 200), '');
  v_horas integer := rym_privado.cuba_numero('horas_direccion', 72)::integer;
begin
  if v.id is null or not rym_privado.del_repartidor(yo, v) then
    raise exception 'Ese pedido no está en tus entregas.';
  end if;
  if v.estado not in ('por_aceptar', 'preparando', 'listo', 'despachado') then
    raise exception 'El pedido % ya no está activo.', p_pedido;
  end if;
  if v.direccion_error_el is not null then
    raise exception 'La dirección del pedido % ya está marcada con error.', p_pedido;
  end if;
  if v_detalle is null or char_length(v_detalle) < 4 then
    raise exception 'Escribe qué está mal en la dirección.';
  end if;
  perform rym_privado.exigir_si_real(yo, rym_privado.pedido_real(v));
  update rym.pedidos set direccion_error_el = now(), direccion_error_detalle = v_detalle where id = p_pedido;
  perform rym_privado.evento(p_pedido, case when yo.rol = 'repartidor' then 'Repartidor' else 'Operaciones' end,
    'Dirección con error: ' || v_detalle || ' · el comprador tiene ' || v_horas || ' horas para corregirla', 'wrong_location');
  perform rym_privado.notificar('usr:' || v.comprador_id,
    'Revisa la dirección de tu pedido ' || p_pedido || ' (' || v_detalle || '): corrígela en ' || v_horas ||
    ' horas o se cancela y te devolvemos el dinero.', 'wrong_location', 'tienda/pedido.html?id=' || p_pedido);
  perform rym_privado.auditar(yo, 'Dirección con error', p_pedido || ' · ' || v_detalle);
end $$;

-- El comprador corrige la dirección de un pedido marcado con error (en el
-- mismo municipio: cambiar de municipio cambia la tarifa y la cobertura).
create function public.rym_pedido_corregir_direccion(p_sesion text, p_pedido text, p_datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  v rym.pedidos := rym_privado.bloquear_pedido(p_pedido, yo);
  n jsonb;
begin
  if v.id is null or v.comprador_id <> yo.id then
    raise exception 'No encontramos ese pedido.';
  end if;
  if v.direccion_error_el is null then
    raise exception 'La dirección de este pedido no está marcada con error.';
  end if;
  n := rym_privado.direccion_datos(coalesce(p_datos, '{}'::jsonb) || jsonb_build_object('nombre', coalesce(v.destino ->> 'nombre', 'Entrega')));
  if n ->> 'municipio_id' is distinct from v.destino ->> 'municipio_id' then
    raise exception 'La corrección es en el mismo municipio (%): para otro municipio cancela y vuelve a comprar.', v.destino ->> 'municipio';
  end if;
  update rym.pedidos
  set destino = destino || (n - 'carnet' - 'carnet_borrar' - 'predeterminada' - 'nombre'),
      envio_dir = left((n ->> 'linea') || ', ' || (n ->> 'municipio') || ', ' || (n ->> 'provincia'), 300),
      direccion_error_el = null, direccion_error_detalle = null
  where id = p_pedido;
  if n ->> 'carnet' is not null then
    insert into rym_privado.carnets_pedido (pedido_id, carnet) values (p_pedido, n ->> 'carnet')
    on conflict (pedido_id) do update set carnet = excluded.carnet;
  end if;
  perform rym_privado.evento(p_pedido, 'Comprador', 'Dirección corregida', 'edit_location');
  perform rym_privado.notificar('rol:ops', 'El comprador corrigió la dirección de ' || p_pedido, 'edit_location', 'admin/pedido.html?id=' || p_pedido);
  perform rym_privado.auditar(yo, 'Dirección corregida', p_pedido);
end $$;

-- Zona del repartidor (superadmin u Operaciones).
create function public.rym_repartidor_zona(p_sesion text, p_usuario uuid, p_provincias text[], p_municipios text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['superadmin', 'ops']);
begin
  if not exists (select 1 from rym.usuarios where id = p_usuario and rol = 'repartidor') then
    raise exception 'Esa cuenta no es de un repartidor.';
  end if;
  if exists (select 1 from unnest(coalesce(p_provincias, '{}')) x where not exists (select 1 from rym.provincias p where p.id = x))
     or exists (select 1 from unnest(coalesce(p_municipios, '{}')) x where not exists (select 1 from rym.municipios m where m.id = x)) then
    raise exception 'Alguna provincia o municipio no existe.';
  end if;
  insert into rym.repartidores (usuario_id, provincias, municipios)
  values (p_usuario, coalesce(p_provincias, '{}'), coalesce(p_municipios, '{}'))
  on conflict (usuario_id) do update set provincias = excluded.provincias, municipios = excluded.municipios, actualizado = now();
  perform rym_privado.auditar(yo, 'Zona de repartidor', p_usuario::text);
end $$;

-- Motivos nuevos de cancelación (redefine el de Logística).
create or replace function rym_privado.texto_motivo(p text) returns text
language sql immutable set search_path = '' as $$
  select case p
    when 'sin_stock' then 'sin stock' when 'producto_danado' then 'producto dañado en el almacén'
    when 'no_cubre_destino' then 'el comercio no llega a ese municipio' when 'fraude' then 'posible fraude'
    when 'quiebre_stock' then 'quiebre de stock del comercio' when 'direccion_imposible' then 'dirección imposible de entregar'
    when 'perdida_courier' then 'pérdida del paquete en el reparto'
    when 'sin_aceptar' then 'el comercio no aceptó el pedido a tiempo'
    when 'entrega_fallida' then 'no se pudo entregar y no se reprogramó a tiempo'
    when 'direccion_error' then 'la dirección no se corrigió a tiempo'
    when 'solicitud_comprador' then 'a pedido del comprador' else coalesce(p, 'sin motivo') end
$$;

-- Tarea programada: cancela con reembolso las entregas fallidas sin
-- reprogramar a los N días y las direcciones con error sin corregir a las N
-- horas. Las que tienen un reclamo abierto quedan para el reclamo.
create function rym_privado.tarea_entregas_cuba() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v rym.pedidos;
  v_fallidas integer := 0;
  v_direcciones integer := 0;
begin
  for v in select p.* from rym.pedidos p
           where p.estado = 'despachado' and p.entrega_estado = 'fallida'
             and p.entrega_fallida_el < now() - make_interval(days => rym_privado.cuba_numero('dias_fallida', 5)::integer)
             and rym_privado.disputa_abierta(p.id) is null
           order by p.id for update skip locked loop
    perform rym_privado.cancelar_logistica(null::rym.usuarios, v, 'sistema', 'entrega_fallida',
      'Sin reprogramar en ' || rym_privado.cuba_numero('dias_fallida', 5)::integer || ' días');
    v_fallidas := v_fallidas + 1;
  end loop;
  for v in select p.* from rym.pedidos p
           where p.estado in ('por_aceptar', 'preparando', 'listo', 'despachado') and p.direccion_error_el is not null
             and p.direccion_error_el < now() - make_interval(hours => rym_privado.cuba_numero('horas_direccion', 72)::integer)
             and rym_privado.disputa_abierta(p.id) is null
           order by p.id for update skip locked loop
    perform rym_privado.cancelar_logistica(null::rym.usuarios, v, 'sistema', 'direccion_error',
      'Sin corregir en ' || rym_privado.cuba_numero('horas_direccion', 72)::integer || ' horas');
    v_direcciones := v_direcciones + 1;
  end loop;
  return jsonb_build_object('entregas_fallidas', v_fallidas, 'direcciones_error', v_direcciones);
end $$;

insert into rym.tareas_programadas (tarea, funcion, trabajo, horario, dominio, descripcion, manual, cada_min) values
  ('entregas_cuba', 'tarea_entregas_cuba', 'rym-entregas-cuba', '17 * * * *', 'Logística',
   'Cancela con reembolso las entregas fallidas sin reprogramar (5 días) y las direcciones con error sin corregir (72 horas).', true, 60)
on conflict (tarea) do nothing;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform rym_privado.programar_tareas();
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- La cuenta: su ubicación (redefine perfil_json de Cuentas)
-- ---------------------------------------------------------------------------
create or replace function rym_privado.perfil_json(u rym.usuarios) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'nombre', u.nombre, 'rol', u.rol,
                            'sellerId', u.seller_id,
                            'mfa', case when rym_privado.cuenta_demo(u.email) then u.mfa else rym_privado.totp_activo(u.id) end,
                            'telefono', u.telefono,
                            'correoVerificado', u.correo_verificado, 'telefonoVerificado', u.telefono_verificado,
                            'demo', rym_privado.cuenta_demo(u.email),
                            'totp', rym_privado.totp_activo(u.id),
                            'obliga2fa', rym_privado.rol_obliga_2fa(u.rol),
                            'ubicacion', u.ubicacion_municipio)
$$;

-- ---------------------------------------------------------------------------
-- Semilla de la demo: cobertura de los comercios sembrados
-- ---------------------------------------------------------------------------
create function rym_privado.sembrar_coberturas() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from rym.coberturas c where not rym_privado.seller_real(c.seller_id);
  -- el mercado de la demo: La Habana, Artemisa y Mayabeque, todo menos express
  insert into rym.coberturas (seller_id, provincia_id, tipo)
  select 'SEL-014', p.id, t.tipo from (values ('HAB'), ('ART'), ('MAY')) p (id)
  cross join (values ('regular'), ('pesado'), ('refrigerado')) t (tipo)
  where exists (select 1 from rym.sellers where id = 'SEL-014')
  on conflict do nothing;
  -- el bodegón express: solo su municipio, en el día
  insert into rym.coberturas (seller_id, provincia_id, municipio_id, tipo)
  select 'SEL-022', 'HAB', 'HAB-plaza-de-la-revolucion', 'express'
  where exists (select 1 from rym.sellers where id = 'SEL-022')
  on conflict do nothing;
  -- los demás comercios de la demo: todo el país en envío regular
  insert into rym.coberturas (seller_id, provincia_id, tipo)
  select s.id, p.id, 'regular' from rym.sellers s cross join rym.provincias p
  where s.id not in ('SEL-014', 'SEL-022') and not rym_privado.seller_real(s.id)
  on conflict do nothing;
end $$;

create or replace function rym_privado.sembrar_config_envios() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into rym.envio_config (seller_id, origen_estado, origen_ciudad, couriers, delivery, gratis_desde_usd, dias_preparacion, cobro_destino, por)
  select s.id, 'La Habana', 'La Habana', '{}'::text[], '[]'::jsonb, null, 1, false, 'Semilla de la demo'
  from rym.sellers s
  on conflict (seller_id) do nothing;
  perform rym_privado.sembrar_coberturas();
  delete from rym_privado.carnets_pedido c where not exists (select 1 from rym.pedidos p where p.id = c.pedido_id);
end $$;

do $$ begin perform rym_privado.sembrar_coberturas(); end $$;

-- ---------------------------------------------------------------------------
-- Permisos de las funciones nuevas (por firma exacta)
-- ---------------------------------------------------------------------------
revoke all on function public.rym_direcciones_carnet(text) from public;
revoke all on function public.rym_ubicacion_guardar(text, text) from public;
revoke all on function public.rym_cobertura_municipio(text) from public;
revoke all on function public.rym_zonas_entrega(text) from public;
revoke all on function public.rym_zona_entrega_guardar(text, jsonb) from public;
revoke all on function public.rym_zona_entrega_quitar(text, bigint) from public;
revoke all on function public.rym_cobertura(text, text) from public;
revoke all on function public.rym_cobertura_guardar(text, text, jsonb) from public;
revoke all on function public.rym_repartidor_entregas(text) from public;
revoke all on function public.rym_entrega_entregado(text, text, jsonb) from public;
revoke all on function public.rym_entrega_fallida(text, text, text) from public;
revoke all on function public.rym_entrega_reprogramar(text, text, date, text) from public;
revoke all on function public.rym_direccion_error(text, text, text) from public;
revoke all on function public.rym_pedido_corregir_direccion(text, text, jsonb) from public;
revoke all on function public.rym_repartidor_zona(text, uuid, text[], text[]) from public;

grant execute on function public.rym_direcciones_carnet(text) to anon, authenticated;
grant execute on function public.rym_ubicacion_guardar(text, text) to anon, authenticated;
grant execute on function public.rym_cobertura_municipio(text) to anon, authenticated;
grant execute on function public.rym_zonas_entrega(text) to anon, authenticated;
grant execute on function public.rym_zona_entrega_guardar(text, jsonb) to anon, authenticated;
grant execute on function public.rym_zona_entrega_quitar(text, bigint) to anon, authenticated;
grant execute on function public.rym_cobertura(text, text) to anon, authenticated;
grant execute on function public.rym_cobertura_guardar(text, text, jsonb) to anon, authenticated;
grant execute on function public.rym_repartidor_entregas(text) to anon, authenticated;
grant execute on function public.rym_entrega_entregado(text, text, jsonb) to anon, authenticated;
grant execute on function public.rym_entrega_fallida(text, text, text) to anon, authenticated;
grant execute on function public.rym_entrega_reprogramar(text, text, date, text) to anon, authenticated;
grant execute on function public.rym_direccion_error(text, text, text) to anon, authenticated;
grant execute on function public.rym_pedido_corregir_direccion(text, text, jsonb) to anon, authenticated;
grant execute on function public.rym_repartidor_zona(text, uuid, text[], text[]) to anon, authenticated;
revoke execute on all functions in schema rym_privado from public, anon, authenticated;

notify pgrst, 'reload schema';
