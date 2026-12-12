#!/usr/bin/env node
/**
 * Pruebas por la API de la entrega en Cuba y de la compra (migraciones
 * 20261025100000_rym_cuba.sql y 20261025110000_rym_compra.sql).
 *
 *   RYM_SUPABASE_URL=… RYM_SUPABASE_KEY=… [RYM_PGDATABASE=…] node tools/api-cuba.js
 *
 * Por la API:
 *   · la ubicación del comprador (un municipio de la lista) y qué llega a un
 *     municipio: el mercado de La Habana no llega a Baracoa; el bodegón
 *     express solo a su municipio;
 *   · las zonas de entrega: las lee Operaciones, no el comprador; una cuenta
 *     de prueba no las cambia (sesión elevada);
 *   · la compra a un municipio sin cobertura se rechaza con «no llega a…»;
 *     sin aceptar los términos, también;
 *   · el combo reserva sus productos al comprarlo; el tope por pedido recorta
 *     el carrito; las reglas del combo (2 a 15 productos del mismo comercio,
 *     sin combos dentro);
 *   · compra rápida (los más vendidos que llegan), comprar de nuevo (solo un
 *     pedido propio) y sugerencias (nunca lo que ya está en el carrito);
 *   · el repartidor: ve sus entregas; «Entregado» exige quién recibió, mayor
 *     de edad, nombre y apellidos y la foto; la entrega fallida exige motivo,
 *     el comprador la reprograma (desde mañana, sin domingos, una franja de
 *     la lista) y, con RYM_PGDATABASE, la tarea la cancela con reembolso a
 *     los 5 días;
 *   · la dirección con error: el repartidor no la entrega; el comprador la
 *     corrige en el mismo municipio (no en otro) y, con RYM_PGDATABASE, la
 *     tarea cancela con reembolso a las 72 horas sin corregir.
 * Reinicia la demo al empezar y al terminar.
 */
const { spawnSync } = require('child_process');
const R = require('./reinicio-comun');

const URL_BASE = (process.env.RYM_SUPABASE_URL || '').replace(/\/+$/, '');
const CLAVE = process.env.RYM_SUPABASE_KEY;
if (!URL_BASE || !CLAVE) { console.error('Faltan RYM_SUPABASE_URL y RYM_SUPABASE_KEY'); process.exit(2); }
const LOCAL = /\/\/(localhost|127\.0\.0\.1)[:/]/.test(URL_BASE);
if (!LOCAL && process.env.RYM_NUBE !== '1') {
  console.error('Ese backend no es local y la prueba reinicia su demo para todos. Confírmalo con RYM_NUBE=1.');
  process.exit(2);
}
const BD = LOCAL ? (process.env.RYM_PGDATABASE || '') : '';

const verde = (s) => `\x1b[32m${s}\x1b[0m`;
const rojo = (s) => `\x1b[31m${s}\x1b[0m`;
const amarillo = (s) => `\x1b[33m${s}\x1b[0m`;
const CUENTAS = {
  comprador: 'comprador@demo.ricoymas', seller: 'propietario@demo.ricoymas', ops: 'operaciones@demo.ricoymas',
  superadmin: 'superadmin@demo.ricoymas', finanzas: 'finanzas@demo.ricoymas', repartidor: 'repartidor@demo.ricoymas'
};
const CAB = { apikey: CLAVE, authorization: 'Bearer ' + CLAVE, 'content-type': 'application/json' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PLAZA = 'HAB-plaza-de-la-revolucion';
const EN_CAMINO = 'RM-2026-00431';   // despachado en la semilla
const POR_ACEPTAR = 'RM-2026-00434';  // por aceptar en la semilla

async function rpc(fn, args) {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, { method: 'POST', headers: CAB, body: JSON.stringify(args || {}) });
  const texto = await r.text();
  let dato = null;
  try { dato = JSON.parse(texto); } catch (e) { }
  return { ok: r.ok, status: r.status, texto, dato };
}
async function funcion(sesion, cuerpo) {
  const r = await fetch(`${URL_BASE}/functions/v1/rym-archivos`, {
    method: 'POST', headers: { apikey: CLAVE, 'content-type': 'application/json', 'x-rym-sesion': sesion || '' }, body: JSON.stringify(cuerpo)
  });
  const texto = await r.text();
  let dato = null;
  try { dato = JSON.parse(texto); } catch (e) { }
  return { ok: r.ok && dato && !dato.error, status: r.status, texto, dato };
}
async function subir(sesion, proposito, entidad) {
  const p = await funcion(sesion, { accion: 'subir', proposito, entidad, tipo: 'image/png', bytes: PNG.length, nombre: 'entrega.png' });
  if (!p.ok) throw new Error('no se pudo preparar la subida: ' + p.texto);
  await fetch(p.dato.url_subida, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: PNG });
  const c = await funcion(sesion, { accion: 'confirmar', id: p.dato.id });
  if (!c.ok) throw new Error('no se pudo confirmar la subida: ' + c.texto);
  return p.dato.id;
}
async function sesion(email) {
  const r = await rpc('rym_acceder', { p_email: email, p_clave: 'demo1234' });
  if (!r.ok || !r.dato || !r.dato.sesion) throw new Error('acceso falló para ' + email + ': ' + r.texto);
  return r.dato.sesion;
}
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}
const lit = (v) => "'" + String(v).replace(/'/g, "''") + "'";
const json = (consulta) => JSON.parse(psql(consulta) || 'null');
/* Fechas desde mañana (en Cuba) hasta dentro de 10 días. */
function proximas() {
  const hoy = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Havana' }));
  const r = [];
  for (let i = 1; i <= 10; i++) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i);
    r.push({ iso: [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'), domingo: d.getDay() === 0 });
  }
  return r;
}
/* Hoy en Cuba (AAAA-MM-DD): entre las 0:00 y las 5:00 UTC el día UTC ya es mañana en La Habana. */
function hoyCuba() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Havana' });
}

(async () => {
  let fallos = 0;
  const ok = (cond, texto, detalle) => {
    if (cond) process.stdout.write(verde('✓ ') + texto + '\n');
    else { fallos++; process.stdout.write(rojo('✗ ') + texto + (detalle ? rojo('  → ' + String(detalle).slice(0, 260)) : '') + '\n'); }
  };
  const omitida = (texto) => process.stdout.write(amarillo('– ') + texto + amarillo('  (sin RYM_PGDATABASE)') + '\n');

  const s = {};
  for (const [rol, email] of Object.entries(CUENTAS)) s[rol] = await sesion(email);
  const r0 = await R.reiniciar(rpc, s.superadmin);
  ok(r0.ok, 'superadmin reinicia la demo', r0.texto);
  for (const [rol, email] of Object.entries(CUENTAS)) s[rol] = await sesion(email);

  /* ================= Ubicación y cobertura ================= */
  let r = await rpc('rym_ubicacion_guardar', { p_sesion: s.comprador, p_municipio: 'HAB-no-existe' });
  ok(!r.ok && /municipio de la lista/.test(r.texto), 'la ubicación es un municipio de la lista', r.texto);
  r = await rpc('rym_ubicacion_guardar', { p_sesion: s.comprador, p_municipio: PLAZA });
  ok(r.ok && r.dato.municipio === 'Plaza de la Revolución' && r.dato.provincia_id === 'HAB', 'el comprador guarda su municipio', r.texto);
  r = await rpc('rym_ubicacion_guardar', { p_sesion: s.ops, p_municipio: PLAZA });
  ok(!r.ok, 'la ubicación es solo del comprador', r.texto);

  r = await rpc('rym_cobertura_municipio', { p_municipio: PLAZA });
  const llegaPlaza = (r.dato && r.dato.llega) || [];
  ok(r.ok && llegaPlaza.some((x) => x.seller_id === 'SEL-014' && x.tipo === 'refrigerado') &&
     llegaPlaza.some((x) => x.seller_id === 'SEL-022' && x.tipo === 'express') && r.dato.zonas.regular,
  'a Plaza de la Revolución llegan el mercado (también refrigerado) y el bodegón express', r.texto);
  r = await rpc('rym_cobertura_municipio', { p_municipio: 'GTM-baracoa' });
  const llegaBaracoa = (r.dato && r.dato.llega) || [];
  ok(r.ok && !llegaBaracoa.some((x) => x.seller_id === 'SEL-014' || x.seller_id === 'SEL-022') &&
     llegaBaracoa.some((x) => x.seller_id === 'SEL-009' && x.tipo === 'regular'),
  'a Baracoa no llegan el mercado de La Habana ni el bodegón; la limpieza sí (envío regular)', r.texto);
  r = await rpc('rym_cobertura_municipio', { p_municipio: 'HAB-playa' });
  ok(r.ok && !(r.dato.llega || []).some((x) => x.tipo === 'express'), 'el express no sale de su municipio (Playa no lo tiene)', r.texto);

  /* Dónde entregamos (Ajustes › Entrega en Cuba › provincias): Rico y Más empezó solo en La Habana */
  if (BD) {
    const provincias = (v) => psql(`update rym.ajustes set valor = jsonb_set(valor, '{provincias}', '${JSON.stringify(v)}'::jsonb) where clave = 'entregas_cuba'`);
    try {
      provincias(['HAB']);
      r = await rpc('rym_cobertura_municipio', { p_municipio: 'GTM-baracoa' });
      ok(r.ok && r.dato.atendida === false && !(r.dato.llega || []).length, 'con «solo La Habana» a Baracoa no llega nada (aunque la limpieza tenga cobertura)', r.texto);
      r = await rpc('rym_cobertura_municipio', { p_municipio: PLAZA });
      ok(r.ok && r.dato.atendida === true && (r.dato.llega || []).some((x) => x.seller_id === 'SEL-014'), 'y a Plaza de la Revolución sí', r.texto);
      const cubre = psql(`select rym_privado.cubre('SEL-009', m, 'regular') from rym.municipios m where m.id = 'GTM-baracoa'`);
      ok(cubre === 'f', 'el servidor no cotiza ni vende fuera de La Habana (cubre)', cubre);
      provincias(['XXX']);
      r = await rpc('rym_cobertura_municipio', { p_municipio: 'GTM-baracoa' });
      ok(r.ok && r.dato.atendida === true, 'una lista solo con códigos que no existen no cierra la tienda (toda Cuba)', r.texto);
      provincias(['HAB']);
      r = await rpc('rym_ajustes_publicos', {});
      ok(r.ok && r.dato && r.dato.entregas_cuba && JSON.stringify(r.dato.entregas_cuba.provincias) === '["HAB"]', 'la tienda lee las provincias en los ajustes públicos', r.texto);
    } finally {
      provincias([]);
    }
  } else omitida('con «solo La Habana» la cobertura se cierra fuera de La Habana');

  r = await rpc('rym_zonas_entrega', { p_sesion: s.ops });
  ok(r.ok && Array.isArray(r.dato.zonas) && r.dato.zonas.length > 0 && r.dato.zonas.every((z) => z.tarifa_usd !== undefined),
    'Operaciones lee las zonas de entrega con su tarifa', r.texto);
  r = await rpc('rym_zonas_entrega', { p_sesion: s.comprador });
  ok(!r.ok, 'el comprador no lee las zonas de entrega del backoffice', r.texto);
  r = await rpc('rym_zona_entrega_guardar', { p_sesion: s.superadmin,
    p_datos: { nombre: 'Prueba', tipo: 'regular', tramo: 'local', dias_min: 1, dias_max: 2, tarifa_usd: 3 } });
  ok(!r.ok, 'una cuenta de prueba no cambia las tarifas (sesión elevada)', r.texto);

  /* ================= Compra: términos, cobertura, combos, tope ================= */
  r = await rpc('rym_carrito_poner', { p_sesion: s.comprador, p_sku: 'RYM-COM-0001', p_cant: 1 });
  ok(r.ok, 'el comprador pone el combo «Despensa básica» en el carrito', r.texto);
  r = await rpc('rym_checkout_crear', { p_sesion: s.comprador, p_datos: { metodo: 'zelle' } });
  ok(!r.ok && /términos/.test(r.texto), 'sin aceptar los términos no se confirma la compra', r.texto);

  const baracoa = await rpc('rym_direccion_agregar', { p_sesion: s.comprador, p_datos: {
    nombre: 'Casa de la tía', destinatario: 'Ana Rojas Leyva', telefono_destinatario: '+5355123456', provincia_id: 'GTM',
    municipio_id: 'GTM-baracoa', linea: 'Calle Martí #12', entre_calles: 'Maceo y Flor Crombet', reparto: 'Centro' } });
  ok(baracoa.ok && baracoa.dato, 'el comprador agrega una dirección en Baracoa', baracoa.texto);
  r = await rpc('rym_checkout_cotizar', { p_sesion: s.comprador, p_datos: { metodo: 'zelle', direccion_id: baracoa.dato } });
  ok(!r.ok && /no llega a Baracoa/.test(r.texto), 'a Baracoa la compra se rechaza: «no llega a Baracoa»', r.texto);

  const antes = BD ? json(`select jsonb_object_agg(sku, stock_res) from rym.productos where sku in ('RYM-DES-0001','RYM-COM-0001')`) : null;
  r = await rpc('rym_checkout_cotizar', { p_sesion: s.comprador, p_datos: { metodo: 'zelle' } });
  ok(r.ok && Number(r.dato.total_usd) >= 19.9, 'la cotización a la dirección predeterminada (La Habana) sale bien', r.texto);
  const total = r.dato && r.dato.total_usd;
  r = await rpc('rym_checkout_crear', { p_sesion: s.comprador,
    p_datos: { metodo: 'zelle', acepta_terminos: true, esperado: { total_usd: total } } });
  ok(r.ok && r.dato.pago && (r.dato.pedidos || []).length === 1 && /^RM-/.test(r.dato.pedidos[0]),
    'con los términos aceptados se crea el pedido (código RM-…) y su pago en dólares', r.texto);
  const compra = r.dato || {};
  if (BD) {
    const desp = json(`select jsonb_object_agg(sku, stock_res) from rym.productos where sku in ('RYM-DES-0001','RYM-COM-0001')`);
    ok(desp['RYM-DES-0001'] - antes['RYM-DES-0001'] === 3, 'el combo reserva sus productos (3 de arroz)', JSON.stringify([antes, desp]));
  } else omitida('el combo reserva sus productos');
  r = await rpc('rym_pago_reportar', { p_sesion: s.comprador, p_id: compra.pago,
    p_datos: { referencia: 'ZL-CUBA-1', fecha: hoyCuba(), correo: 'tia@ejemplo.com', titular: 'Ana Rojas' } });
  ok(r.ok, 'el comprador reporta el pago por Zelle', r.texto);
  r = await rpc('rym_conciliar_pago', { p_sesion: s.finanzas, p_id: compra.pago });
  ok(r.ok, 'Finanzas concilia el pago', r.texto);

  r = await rpc('rym_carrito_poner', { p_sesion: s.comprador, p_sku: 'RYM-CAR-0001', p_cant: 9 });
  if (BD) {
    const cant = psql(`select c.cant from rym.carrito_items c join rym.usuarios u on u.id = c.usuario_id
                       where u.email = ${lit(CUENTAS.comprador)} and c.sku = 'RYM-CAR-0001'`);
    ok(r.ok && cant === '3', 'el tope por pedido recorta el carrito (muslos de pollo: 3)', cant + ' ' + r.texto);
  } else ok(r.ok, 'el carrito acepta un producto con tope', r.texto);

  r = await rpc('rym_combo_guardar', { p_sesion: s.seller, p_sku: 'RYM-COM-0002', p_items: [{ sku: 'RYM-CAF-0001', cant: 1 }] });
  ok(!r.ok && /2 a 15/.test(r.texto), 'un combo trae de 2 a 15 productos', r.texto);
  r = await rpc('rym_combo_guardar', { p_sesion: s.seller, p_sku: 'RYM-COM-0002', p_items: [{ sku: 'RYM-CAF-0001', cant: 1 }, { sku: 'RYM-LIM-0001', cant: 1 }] });
  ok(!r.ok && /no es de este comercio/.test(r.texto), 'un combo trae solo productos de su comercio', r.texto);
  r = await rpc('rym_combo_guardar', { p_sesion: s.seller, p_sku: 'RYM-COM-0002', p_items: [{ sku: 'RYM-CAF-0001', cant: 1 }, { sku: 'RYM-COM-0001', cant: 1 }] });
  ok(!r.ok && /combo/.test(r.texto), 'un combo no trae otro combo', r.texto);
  r = await rpc('rym_combo_guardar', { p_sesion: s.seller, p_sku: 'RYM-COM-0002',
    p_items: [{ sku: 'RYM-CAF-0001', cant: 1 }, { sku: 'RYM-LAC-0002', cant: 2 }, { sku: 'RYM-CAF-0002', cant: 1 }] });
  ok(r.ok, 'el comercio cambia lo que trae «Desayuno en familia»', r.texto);
  if (BD) {
    const c = json(`select jsonb_build_object('es_combo', es_combo, 'stock', stock_fis, 'contenido', combo_contenido) from rym.productos where sku = 'RYM-COM-0002'`);
    ok(c.es_combo && c.stock > 0 && /Café/.test(JSON.stringify(c.contenido)), 'el combo recalcula su existencia y su contenido', JSON.stringify(c));
  } else omitida('el combo recalcula su existencia y su contenido');

  /* ================= Compra rápida, comprar de nuevo, sugerencias ================= */
  r = await rpc('rym_mas_vendidos', { p_municipio: 'GTM-baracoa' });
  const skusBaracoa = (r.dato && r.dato.skus) || [];
  if (BD && skusBaracoa.length) {
    const de014 = psql(`select count(*) from rym.productos where seller_id in ('SEL-014','SEL-022') and sku = any (array[${skusBaracoa.map(lit).join(',')}])`);
    ok(r.ok && de014 === '0', 'los más vendidos para Baracoa no traen lo que no llega allí', skusBaracoa.join(', '));
  } else ok(r.ok && Array.isArray(skusBaracoa), 'los más vendidos responden por municipio', r.texto);
  if (BD) {
    /* un pedido sin pagar (pago por verificar) no sube nada a la portada: el
       juego de ollas de RM-2026-00433 pasa a 50 unidades y no aparece */
    psql(`update rym.pedido_items set cant = 50 where pedido_id = 'RM-2026-00433' and sku = 'SKU-HOG-0234'`);
    r = await rpc('rym_mas_vendidos', { p_municipio: PLAZA });
    psql(`update rym.pedido_items set cant = 1 where pedido_id = 'RM-2026-00433' and sku = 'SKU-HOG-0234'`);
    ok(r.ok && !(r.dato.skus || []).includes('SKU-HOG-0234'), 'los más vendidos no cuentan pedidos con el pago por verificar', JSON.stringify(r.dato));
  } else omitida('los más vendidos no cuentan pedidos con el pago por verificar');
  r = await rpc('rym_carrito_mas_vendido', { p_sesion: s.comprador, p_municipio: PLAZA });
  ok(r.ok && Array.isArray(r.dato.agregados) && r.dato.agregados.length <= 6, 'compra rápida: agrega hasta 6 de los más vendidos que llegan', r.texto);
  r = await rpc('rym_carrito_mas_vendido', { p_sesion: s.comprador, p_municipio: null });
  ok(!r.ok && /municipio/.test(r.texto), 'compra rápida: sin municipio no adivina', r.texto);
  r = await rpc('rym_comprar_de_nuevo', { p_sesion: s.comprador, p_pedido: 'RM-2026-00415' });
  ok(r.ok && (r.dato.agregados || []).length > 0, 'comprar de nuevo pone en el carrito lo de un pedido anterior', r.texto);
  r = await rpc('rym_comprar_de_nuevo', { p_sesion: s.ops, p_pedido: 'RM-2026-00415' });
  ok(!r.ok, 'comprar de nuevo es solo del comprador', r.texto);
  r = await rpc('rym_comprar_de_nuevo', { p_sesion: s.comprador, p_pedido: 'RM-2099-99999' });
  ok(!r.ok && /No encontramos/.test(r.texto), 'comprar de nuevo solo con un pedido propio', r.texto);
  r = await rpc('rym_sugerencias', { p_skus: ['RYM-DES-0001', 'RYM-DES-0002'], p_municipio: PLAZA });
  ok(r.ok && Array.isArray(r.dato.completa) && Array.isArray(r.dato.interes) &&
     ![].concat(r.dato.completa, r.dato.interes).some((x) => x === 'RYM-DES-0001' || x === 'RYM-DES-0002'),
  'las sugerencias nunca repiten lo que ya está en el carrito', r.texto);

  /* ================= Repartidor: entregado con foto ================= */
  r = await rpc('rym_repartidor_entregas', { p_sesion: s.repartidor });
  ok(r.ok && (r.dato.entregas || []).some((e) => e.id === EN_CAMINO) && (r.dato.franjas || []).includes('9:00 a 13:00'),
    'el repartidor ve el pedido en camino y las franjas de entrega', r.texto);
  r = await rpc('rym_repartidor_entregas', { p_sesion: s.comprador });
  ok(!r.ok, 'el comprador no ve las entregas del repartidor', r.texto);
  const base = { quien: 'destinatario', mayor_edad: true, recibio_nombre: 'Marta Gómez Pérez' };
  r = await rpc('rym_entrega_entregado', { p_sesion: s.repartidor, p_pedido: EN_CAMINO, p_datos: base });
  ok(!r.ok && /foto/.test(r.texto), 'sin foto no se marca entregado', r.texto);
  let foto = null;
  try { foto = await subir(s.repartidor, 'entrega', EN_CAMINO); } catch (e) { ok(false, 'el repartidor sube la foto de la entrega', e.message); }
  if (foto) {
    r = await rpc('rym_entrega_entregado', { p_sesion: s.repartidor, p_pedido: EN_CAMINO, p_datos: Object.assign({}, base, { foto, mayor_edad: false }) });
    ok(!r.ok && /mayor de edad/.test(r.texto), 'nunca se entrega a un menor', r.texto);
    r = await rpc('rym_entrega_entregado', { p_sesion: s.repartidor, p_pedido: EN_CAMINO, p_datos: Object.assign({}, base, { foto, recibio_nombre: 'Marta' }) });
    ok(!r.ok && /apellidos/.test(r.texto), 'quien recibe va con nombre y apellidos', r.texto);
    r = await rpc('rym_entrega_entregado', { p_sesion: s.repartidor, p_pedido: EN_CAMINO, p_datos: Object.assign({}, base, { foto, quien: 'vecino' }) });
    ok(!r.ok && /destinatario o la persona autorizada/.test(r.texto), 'solo recibe el destinatario o la persona autorizada', r.texto);
    r = await rpc('rym_entrega_entregado', { p_sesion: s.repartidor, p_pedido: EN_CAMINO, p_datos: Object.assign({}, base, { foto }) });
    ok(r.ok, 'con la foto, quién recibió y su nombre, el repartidor marca «Entregado»', r.texto);
    r = await rpc('rym_repartidor_entregas', { p_sesion: s.repartidor });
    ok(r.ok && (r.dato.hechas_hoy || []).some((e) => e.id === EN_CAMINO && e.recibio_nombre === 'Marta Gómez Pérez') &&
       !(r.dato.entregas || []).some((e) => e.id === EN_CAMINO), 'la entrega pasa a «hechas hoy» con el nombre de quien recibió', r.texto);
  }

  /* ================= Entrega fallida, reprogramar y cancelación a los 5 días ================= */
  const r1 = await R.reiniciar(rpc, s.superadmin);
  ok(r1.ok, 'superadmin reinicia la demo', r1.texto);
  for (const [rol, email] of Object.entries(CUENTAS)) s[rol] = await sesion(email);
  r = await rpc('rym_entrega_fallida', { p_sesion: s.repartidor, p_pedido: EN_CAMINO, p_motivo: 'no' });
  ok(!r.ok && /motivo/.test(r.texto), 'la entrega fallida lleva el motivo', r.texto);
  r = await rpc('rym_entrega_fallida', { p_sesion: s.repartidor, p_pedido: EN_CAMINO, p_motivo: 'No había nadie en casa' });
  ok(r.ok, 'el repartidor marca la entrega como fallida', r.texto);
  r = await rpc('rym_entrega_fallida', { p_sesion: s.repartidor, p_pedido: EN_CAMINO, p_motivo: 'No había nadie en casa' });
  ok(!r.ok && /ya está como entrega fallida/.test(r.texto), 'no se marca fallida dos veces', r.texto);
  if (BD) {
    const n = psql(`select count(*) from rym.notificaciones where para like 'usr:%' and texto like ${lit('%No pudimos entregar tu pedido ' + EN_CAMINO + '%')}`);
    ok(Number(n) >= 1, 'el comprador recibe el aviso para reprogramar', n);
  } else omitida('el comprador recibe el aviso para reprogramar');

  const fechas = proximas();
  const domingo = fechas.find((f) => f.domingo);
  r = await rpc('rym_entrega_reprogramar', { p_sesion: s.comprador, p_pedido: EN_CAMINO, p_fecha: hoyCuba(), p_franja: '9:00 a 13:00' });
  ok(!r.ok && /entre mañana/.test(r.texto), 'no se reprograma para hoy', r.texto);
  r = await rpc('rym_entrega_reprogramar', { p_sesion: s.comprador, p_pedido: EN_CAMINO, p_fecha: domingo.iso, p_franja: '9:00 a 13:00' });
  ok(!r.ok && /domingo/.test(r.texto), 'no se reprograma un domingo', r.texto);
  r = await rpc('rym_entrega_reprogramar', { p_sesion: s.comprador, p_pedido: EN_CAMINO, p_fecha: fechas[0].domingo ? fechas[1].iso : fechas[0].iso, p_franja: '6:00 a 7:00' });
  ok(!r.ok && /franja/.test(r.texto), 'la franja es una de la lista', r.texto);
  r = await rpc('rym_entrega_reprogramar', { p_sesion: s.ops, p_pedido: 'RM-2026-00428', p_fecha: fechas[2].iso, p_franja: '9:00 a 13:00' });
  ok(!r.ok && /fallida/.test(r.texto), 'solo se reprograma una entrega fallida', r.texto);
  let reprog = null;
  for (const f of fechas.filter((x) => !x.domingo)) {
    reprog = await rpc('rym_entrega_reprogramar', { p_sesion: s.comprador, p_pedido: EN_CAMINO, p_fecha: f.iso, p_franja: '14:00 a 18:00' });
    if (reprog.ok || !/feriado/.test(reprog.texto)) break;
  }
  ok(reprog && reprog.ok, 'el comprador reprograma la entrega (fecha y franja de la tarde)', reprog && reprog.texto);
  r = await rpc('rym_repartidor_entregas', { p_sesion: s.repartidor });
  const vuelta = ((r.dato && r.dato.entregas) || []).find((e) => e.id === EN_CAMINO);
  ok(r.ok && vuelta, 'la entrega reprogramada vuelve a la lista del repartidor', r.texto);
  r = await rpc('rym_entrega_fallida', { p_sesion: s.repartidor, p_pedido: EN_CAMINO, p_motivo: 'Dirección cerrada, nadie responde' });
  ok(r.ok, 'segundo intento fallido', r.texto);
  if (BD) {
    psql(`update rym.pedidos set entrega_fallida_el = now() - interval '4 days' where id = ${lit(EN_CAMINO)}`);
    let t = json(`select rym_privado.tarea_entregas_cuba()`);
    ok(t.entregas_fallidas === 0 && psql(`select estado from rym.pedidos where id = ${lit(EN_CAMINO)}`) === 'despachado',
      'a los 4 días la tarea todavía no cancela', JSON.stringify(t));
    psql(`update rym.pedidos set entrega_fallida_el = now() - interval '5 days 1 hour' where id = ${lit(EN_CAMINO)}`);
    t = json(`select rym_privado.tarea_entregas_cuba()`);
    const fin = json(`select jsonb_build_object('estado', p.estado, 'reembolso', c.reembolso_id is not null, 'motivo', c.motivo)
                      from rym.pedidos p join rym.cancelaciones c on c.pedido_id = p.id where p.id = ${lit(EN_CAMINO)}`);
    ok(t.entregas_fallidas === 1 && fin && fin.estado === 'cancelado' && fin.reembolso && fin.motivo === 'entrega_fallida',
      'a los 5 días sin reprogramar la tarea cancela con reembolso', JSON.stringify([t, fin]));
  } else omitida('a los 5 días sin reprogramar la tarea cancela con reembolso');

  /* ================= Dirección con error: 72 horas ================= */
  r = await rpc('rym_direccion_error', { p_sesion: s.ops, p_pedido: POR_ACEPTAR, p_detalle: 'x' });
  ok(!r.ok && /qué está mal/.test(r.texto), 'la dirección con error lleva el detalle', r.texto);
  r = await rpc('rym_direccion_error', { p_sesion: s.ops, p_pedido: POR_ACEPTAR, p_detalle: 'No existe el número 456 en Calle 23' });
  ok(r.ok, 'Operaciones marca la dirección con error', r.texto);
  r = await rpc('rym_pedido_corregir_direccion', { p_sesion: s.comprador, p_pedido: POR_ACEPTAR, p_datos: {
    destinatario: 'Marta Gómez Pérez', telefono_destinatario: '+5352345678', provincia_id: 'HAB', municipio_id: 'HAB-playa',
    linea: 'Calle 42 #1501', entre_calles: '15 y 17', reparto: 'Miramar' } });
  ok(!r.ok && /mismo municipio/.test(r.texto), 'la corrección no cambia de municipio', r.texto);
  r = await rpc('rym_pedido_corregir_direccion', { p_sesion: s.comprador, p_pedido: POR_ACEPTAR, p_datos: {
    destinatario: 'Marta Gómez Pérez', telefono_destinatario: '+5352345678', provincia_id: 'HAB', municipio_id: PLAZA,
    linea: 'Calle 23 #465, apto 3', entre_calles: 'L y M', reparto: 'Vedado' } });
  ok(r.ok, 'el comprador corrige la dirección en el mismo municipio', r.texto);
  r = await rpc('rym_pedido_corregir_direccion', { p_sesion: s.comprador, p_pedido: POR_ACEPTAR, p_datos: {} });
  ok(!r.ok && /no está marcada con error/.test(r.texto), 'una dirección sin error no se «corrige»', r.texto);
  if (BD) {
    const dir = psql(`select envio_dir from rym.pedidos where id = ${lit(POR_ACEPTAR)}`);
    ok(/Calle 23 #465/.test(dir), 'el pedido lleva la dirección corregida', dir);
    r = await rpc('rym_direccion_error', { p_sesion: s.ops, p_pedido: POR_ACEPTAR, p_detalle: 'Tampoco aparece el apartamento' });
    psql(`update rym.pedidos set direccion_error_el = now() - interval '73 hours' where id = ${lit(POR_ACEPTAR)}`);
    const t = json(`select rym_privado.tarea_entregas_cuba()`);
    const fin = json(`select jsonb_build_object('estado', p.estado, 'motivo', c.motivo)
                      from rym.pedidos p join rym.cancelaciones c on c.pedido_id = p.id where p.id = ${lit(POR_ACEPTAR)}`);
    ok(r.ok && t.direcciones_error === 1 && fin && fin.estado === 'cancelado' && fin.motivo === 'direccion_error',
      'a las 72 horas sin corregir la tarea cancela el pedido', JSON.stringify([t, fin]));
  } else omitida('a las 72 horas sin corregir la tarea cancela el pedido');

  /* ================= «¿Aceptas el pedido?» desde el Backoffice ================= */
  const r2 = await R.reiniciar(rpc, s.superadmin);
  ok(r2.ok, 'superadmin reinicia la demo antes de aceptar desde Operaciones', r2.texto);
  for (const [rol, email] of Object.entries(CUENTAS)) s[rol] = await sesion(email);
  r = await rpc('rym_aceptar_pedido_ops', { p_sesion: s.comprador, p_id: POR_ACEPTAR });
  ok(!r.ok, 'el comprador no acepta pedidos desde el Backoffice', r.texto);
  r = await rpc('rym_aceptar_pedido_ops', { p_sesion: s.ops, p_id: POR_ACEPTAR });
  ok(r.ok, 'Operaciones acepta en nombre del comercio un pedido por aceptar', r.texto);
  r = await rpc('rym_aceptar_pedido_ops', { p_sesion: s.ops, p_id: POR_ACEPTAR });
  ok(!r.ok && /no está por aceptar/.test(r.texto), 'aceptado una vez, ya no está por aceptar', r.texto);
  if (BD) {
    const est = psql(`select estado from rym.pedidos where id = ${lit(POR_ACEPTAR)}`);
    ok(est === 'preparando', 'el pedido pasa a preparación', est);
  } else omitida('el pedido pasa a preparación');

  /* ================= Permisos de las funciones nuevas ================= */
  if (BD) {
    const abiertas = psql(`select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'rym\\_%' and has_function_privilege('public', p.oid, 'execute')`);
    ok(!abiertas, 'ninguna rym_* queda ejecutable por PUBLIC', abiertas);
    const privadas = psql(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'rym_privado' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`);
    ok(privadas === '0', 'nada de rym_privado se ejecuta desde la API', privadas);
  } else omitida('permisos de las funciones nuevas');

  const rf = await R.reiniciar(rpc, s.superadmin);
  ok(rf.ok, 'superadmin reinicia la demo al terminar', rf.texto);
  console.log(fallos ? rojo(`\n${fallos} fallo(s)`) : verde('\nTodo en verde'));
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(rojo('Error: ' + (e.stack || e.message))); process.exit(1); });
