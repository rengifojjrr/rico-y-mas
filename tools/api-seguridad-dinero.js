#!/usr/bin/env node
/**
 * Seguridad, puntos 6, 8 y 13 de docs/SEGURIDAD.md, por la API y con la base local:
 *
 *   RYM_PGDATABASE=… RYM_SUPABASE_URL=http://127.0.0.1:… RYM_SUPABASE_KEY=… node tools/api-seguridad-dinero.js
 *
 *   6. El precio lo pone el servidor: cantidades raras (0, -1, 11, 1,5, «1e3», «abc», nula) no entran
 *      al carrito; un total esperado rebajado no crea el pago; precios, descuentos y totales que el
 *      navegador cuele en los datos del checkout se ignoran; la compra heredada (rym_crear_pedido)
 *      rechaza un total rebajado.
 *   8. Carreras: 50 compradores confirman a la vez la última unidad de un producto → exactamente
 *      1 pedido y el stock no queda en negativo; 50 confirman a la vez con un cupón de un solo uso
 *      → exactamente 1 lo usa.
 *  13. Inyección SQL: «' or 1=1 --» y «'; drop table …» en el buscador, el acceso y los buscadores
 *      del equipo no dan error de SQL, no devuelven de más y no borran nada; las funciones públicas
 *      con SQL dinámico son solo las revisadas.
 *
 * Los 50 compradores son cuentas «reales» (correo fuera de @demo.ricoymas) creadas por SQL en la
 * base local, con su sesión: nunca se corre contra la nube. Reinicia la demo al empezar y al terminar.
 */
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const R = require('./reinicio-comun');

const URL_BASE = (process.env.RYM_SUPABASE_URL || '').replace(/\/+$/, '');
const CLAVE = process.env.RYM_SUPABASE_KEY;
if (!URL_BASE || !CLAVE) { console.error('Faltan RYM_SUPABASE_URL y RYM_SUPABASE_KEY'); process.exit(2); }
const BD = process.env.RYM_PGDATABASE || '';
const LOCAL = /\/\/(localhost|127\.0\.0\.1)[:/]/.test(URL_BASE);

const verde = (s) => `\x1b[32m${s}\x1b[0m`;
const rojo = (s) => `\x1b[31m${s}\x1b[0m`;
const amarillo = (s) => `\x1b[33m${s}\x1b[0m`;
const CAB = { apikey: CLAVE, authorization: 'Bearer ' + CLAVE, 'content-type': 'application/json' };

const CASA = 'd0000000-0000-4000-8000-000000000001';   // la dirección de la compradora de prueba
const SKU_UNO = 'SKU-TEC-0450';    // el de la última unidad
const SKU_CUPON = 'SKU-HOG-0110';  // el de la carrera del cupón
const N = 50;
const INYECCIONES = ["' or 1=1 --", "'; drop table rym.productos; --", "x' union select email, clave_hash from rym.usuarios --",
  '%', '\\', "'); delete from rym.usuarios; --"];

async function rpc(fn, args) {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, { method: 'POST', headers: CAB, body: JSON.stringify(args || {}) });
  const texto = await r.text();
  let dato = null;
  try { dato = JSON.parse(texto); } catch (e) { }
  return { ok: r.ok, status: r.status, texto, dato, codigo: dato && dato.code };
}
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}
const lit = (v) => "'" + String(v).replace(/'/g, "''") + "'";
async function sesion(email) {
  const r = await rpc('rym_acceder', { p_email: email, p_clave: 'demo1234' });
  if (!r.ok || !r.dato || !r.dato.sesion) throw new Error('acceso falló para ' + email + ': ' + r.texto);
  return r.dato.sesion;
}
/* Compradores reales creados en la base local, cada uno con su sesión y una copia de la dirección de prueba. */
const MARCA = Date.now().toString(36);
let creados = 0;
let INICIO = null;
const limpiarIntentos = () => { if (INICIO) psql(`delete from rym.intentos_acceso where not exito and fecha >= ${lit(INICIO)}`); };
function compradores(n) {
  const lista = [];
  const valores = [];
  for (let i = 0; i < n; i++) {
    const email = `comprador${creados++}-${MARCA}@seguridad-local.test`;
    const token = crypto.randomBytes(32).toString('hex');
    lista.push({ email, sesion: token });
    valores.push(`(${lit(email)}, ${lit(token)})`);
  }
  const filas = psql(`
    with datos (email, token) as (values ${valores.join(', ')}),
    u as (insert into rym.usuarios (email, clave_hash, nombre, rol)
          select email, 'sin-acceso', 'Comprador de Carrera', 'comprador' from datos returning id, email),
    s as (insert into rym.sesiones (token_hash, usuario_id, expira)
          select rym_privado.hash_token(d.token), u.id, now() + interval '1 hour' from datos d join u using (email) returning usuario_id),
    dir as (insert into rym.direcciones
            select (jsonb_populate_record(null::rym.direcciones,
                      to_jsonb(c) || jsonb_build_object('id', gen_random_uuid(), 'usuario_id', u.id, 'predeterminada', true, 'creado', now()))).*
            from u, rym.direcciones c where c.id = ${lit(CASA)} returning usuario_id, id)
    select u.email || '|' || dir.id from u join dir on dir.usuario_id = u.id`);
  const dirs = Object.fromEntries(filas.split('\n').map((l) => l.split('|')));
  for (const c of lista) c.direccion = dirs[c.email];
  return lista;
}
const datosCheckout = (c, extra) => Object.assign({ entrega: 'domicilio', direccion_id: c.direccion, metodo: 'zelle', acepta_terminos: true }, extra || {});
/* Pone el producto, cotiza y devuelve los datos con el total que vio (o null si no pudo). */
async function prepararCompra(c, sku, extra) {
  const p = await rpc('rym_carrito_poner', { p_sesion: c.sesion, p_sku: sku, p_cant: 1 });
  if (!p.ok) return { error: 'carrito: ' + p.texto };
  const q = await rpc('rym_checkout_cotizar', { p_sesion: c.sesion, p_datos: datosCheckout(c, extra) });
  if (!q.ok) return { error: 'cotizar: ' + q.texto };
  return { datos: datosCheckout(c, Object.assign({}, extra, { esperado: { total_usd: q.dato.total_usd } })), cotizado: q.dato };
}

(async () => {
  if (!LOCAL || !BD) {
    console.log(amarillo('– precio, carreras e inyección con cuentas reales: omitida (solo con la base local: RYM_PGDATABASE y el backend en localhost)'));
    process.exit(0);
  }
  /* los accesos fallidos que siembra esta suite (inyecciones en el acceso) se borran al final: si no,
     el bloqueo por red del punto 9 (40 fallos en 15 minutos) frenaría a las suites que vienen después */
  INICIO = psql(`select now()`);
  let fallos = 0;
  const ok = (cond, texto, detalle) => {
    if (cond) process.stdout.write(verde('✓ ') + texto + '\n');
    else { fallos++; process.stdout.write(rojo('✗ ') + texto + (detalle ? rojo('  → ' + String(detalle).slice(0, 400)) : '') + '\n'); }
  };
  const s = {
    comprador: await sesion('comprador@demo.ricoymas'), superadmin: await sesion('superadmin@demo.ricoymas'),
    finanzas: await sesion('finanzas@demo.ricoymas'), ops: await sesion('operaciones@demo.ricoymas'), seller: await sesion('propietario@demo.ricoymas')
  };
  const r0 = await R.reiniciar(rpc, s.superadmin);
  ok(r0.ok, 'superadmin reinicia la demo', r0.texto);

  /* ================= 6. El precio lo pone el servidor ================= */
  await rpc('rym_carrito_quitar', { p_sesion: s.comprador, p_sku: SKU_UNO });
  const raras = [0, -1, 11, 1.5, '1e3', 'abc', null, 2147483648];
  const entraron = [];
  for (const cant of raras) {
    const r = await rpc('rym_carrito_poner', { p_sesion: s.comprador, p_sku: SKU_UNO, p_cant: cant });
    if (r.ok) entraron.push(JSON.stringify(cant));
    if (r.status >= 500) entraron.push(JSON.stringify(cant) + ' dio ' + r.status);
  }
  const enCarrito = psql(`select coalesce(max(c.cant), 0) from rym.carrito_items c join rym.usuarios u on u.id = c.usuario_id
                          where u.email = 'comprador@demo.ricoymas' and c.sku = ${lit(SKU_UNO)}`);
  ok(!entraron.length && enCarrito === '0', 'cantidades raras (0, -1, 11, 1,5, «1e3», «abc», nula, desbordada) no entran al carrito', entraron.join(', ') + ' · en el carrito: ' + enCarrito);

  const [c6] = compradores(1);
  const pc = await prepararCompra(c6, SKU_UNO);
  ok(!pc.error, 'una compradora real arma su compra', pc.error);
  if (!pc.error) {
    const total = Number(pc.cotizado.total_usd);
    const rebajado = await rpc('rym_checkout_crear', { p_sesion: c6.sesion, p_datos: Object.assign({}, pc.datos, { esperado: { total_usd: 0.01 } }) });
    ok(!rebajado.ok && /El total cambió/.test(rebajado.texto) && psql(`select count(*) from rym.pagos g join rym.usuarios u on u.id = g.comprador_id where u.email = ${lit(c6.email)}`) === '0',
      'un total esperado rebajado (0,01 USD) no crea el pago', rebajado.texto);
    const colado = await rpc('rym_checkout_crear', { p_sesion: c6.sesion, p_datos: Object.assign({}, pc.datos, {
      precio_usd: 0.01, subtotal_usd: 0.01, total_usd: 0.01, descuento_usd: 9999, envio_usd: 0, credito_usd: 9999, usar_credito: true,
      items: [{ sku: SKU_UNO, cant: 1, precio_usd: 0.01 }], lineas: [{ sku: SKU_UNO, precio_usd: 0.01 }], tasa: 0.0001 }) });
    const pago = colado.ok ? psql(`select g.total_usd || '|' || g.descuento_usd || '|' || g.credito_usd from rym.pagos g join rym.usuarios u on u.id = g.comprador_id
                                   where u.email = ${lit(c6.email)} order by g.creado desc limit 1`) : '';
    const precio = Number(psql(`select precio_usd from rym.productos where sku = ${lit(SKU_UNO)}`));
    const [tot, desc, cred] = pago.split('|').map(Number);
    ok(colado.ok && Math.abs(tot - total) < 0.005 && desc === 0 && cred === 0 && tot >= precio,
      'precios, descuentos, crédito y tasa colados en el checkout se ignoran: el pago es el total que calcula el servidor',
      colado.texto.slice(0, 200) + ' · pago: ' + pago + ' · cotizado: ' + total + ' · precio: ' + precio);
  }
  const [cL] = compradores(1);
  await rpc('rym_carrito_poner', { p_sesion: cL.sesion, p_sku: SKU_CUPON, p_cant: 1 });
  const legado = await rpc('rym_crear_pedido', { p_sesion: cL.sesion, p_envio_tipo: 'domicilio', p_direccion_id: cL.direccion, p_metodo: 'Zelle',
    p_ref: 'ZL-' + Math.floor(100000 + Math.random() * 800000), p_total_usd: 0.01 });
  ok(!legado.ok && /precios de tu carrito cambiaron/.test(legado.texto), 'la compra heredada (rym_crear_pedido) rechaza un total rebajado', legado.texto);

  /* ================= 8. Carreras: 50 a la vez ================= */
  const grupo = compradores(N);
  psql(`update rym.productos set stock_fis = stock_res + ${N + 5} where sku in (${lit(SKU_UNO)}, ${lit(SKU_CUPON)})`);
  const listos = [];
  const errores = [];
  for (const c of grupo) {
    const pr = await prepararCompra(c, SKU_UNO);
    if (pr.error) errores.push(pr.error); else listos.push([c, pr.datos]);
  }
  ok(listos.length === N, `los ${N} compradores tienen la última unidad en el carrito y cotizan`, errores[0]);
  /* queda una sola unidad disponible */
  psql(`update rym.productos set stock_fis = stock_res + 1 where sku = ${lit(SKU_UNO)}`);
  const antesRes = Number(psql(`select stock_res from rym.productos where sku = ${lit(SKU_UNO)}`));
  const res1 = await Promise.all(listos.map(([c, d]) => rpc('rym_checkout_crear', { p_sesion: c.sesion, p_datos: d })));
  const ganan1 = res1.filter((r) => r.ok).length;
  const caidas1 = res1.filter((r) => r.status >= 500).map((r) => r.texto.slice(0, 120));
  const despues = psql(`select stock_fis || '|' || stock_res from rym.productos where sku = ${lit(SKU_UNO)}`).split('|').map(Number);
  const pedidos1 = psql(`select count(*) from rym.pedido_items i join rym.pedidos v on v.id = i.pedido_id join rym.usuarios u on u.id = v.comprador_id
                         where i.sku = ${lit(SKU_UNO)} and u.email in (${grupo.map((c) => lit(c.email)).join(', ')})`);
  ok(ganan1 === 1 && pedidos1 === '1' && despues[1] === antesRes + 1 && despues[0] >= despues[1] && !caidas1.length,
    `${N} compradores confirman a la vez la última unidad: exactamente 1 pedido y el stock no queda en negativo`,
    JSON.stringify({ exitos: ganan1, pedidos: pedidos1, stock: despues, reservado_antes: antesRes, caidas: caidas1.slice(0, 2),
      motivos: [...new Set(res1.filter((r) => !r.ok).map((r) => (r.dato && r.dato.message || r.texto).slice(0, 80)))].slice(0, 3) }));

  /* el cupón de un solo uso */
  const codigo = 'UNAVEZ' + crypto.randomBytes(3).toString('hex').toUpperCase();
  psql(`insert into rym.cupones (codigo, descripcion, tipo, valor, usos_max, usos_por_usuario, desde, hasta, financia, activo, demo, por)
        values (${lit(codigo)}, 'Cupón de un solo uso (pruebas de seguridad)', 'monto', 1, 1, 1, now() - interval '1 hour', now() + interval '1 day', 'rym', true, false, 'pruebas')`);
  const listos2 = [];
  const errores2 = [];
  for (const c of grupo) {
    await rpc('rym_carrito_quitar', { p_sesion: c.sesion, p_sku: SKU_UNO });
    const pr = await prepararCompra(c, SKU_CUPON, { cupon: codigo });
    if (pr.error) errores2.push(pr.error);
    else if (!(pr.cotizado.cupon && pr.cotizado.cupon.aplicado)) errores2.push('cupón no aplicado: ' + JSON.stringify(pr.cotizado.cupon));
    else listos2.push([c, pr.datos]);
  }
  ok(listos2.length === N, `los ${N} compradores cotizan con el cupón de un solo uso`, errores2[0]);
  const res2 = await Promise.all(listos2.map(([c, d]) => rpc('rym_checkout_crear', { p_sesion: c.sesion, p_datos: d })));
  const ganan2 = res2.filter((r) => r.ok).length;
  const caidas2 = res2.filter((r) => r.status >= 500).map((r) => r.texto.slice(0, 120));
  const usos = psql(`select count(*) from rym.promociones_aplicadas a join rym.cupones c on c.id = a.cupon_id where c.codigo = ${lit(codigo)}`);
  const cobrados = psql(`select count(*) from rym.pagos where cupon = ${lit(codigo)}`);
  ok(ganan2 === 1 && usos === '1' && cobrados === '1' && !caidas2.length,
    `${N} compradores confirman a la vez con un cupón de un solo uso: exactamente 1 lo usa`,
    JSON.stringify({ exitos: ganan2, usos, pagos_con_cupon: cobrados, caidas: caidas2.slice(0, 2),
      motivos: [...new Set(res2.filter((r) => !r.ok).map((r) => (r.dato && r.dato.message || r.texto).slice(0, 80)))].slice(0, 3) }));

  /* ================= 13. Inyección SQL ================= */
  const conteo = () => psql(`select (select count(*) from rym.productos) || '|' || (select count(*) from rym.usuarios) || '|' || (select count(*) from rym.pedidos)`);
  /* para el acceso, un correo que existe: el de una cuenta desechable (no una demo: sus fallos la bloquearían para las demás suites) */
  const [cA] = compradores(1);
  const antes = conteo();
  const base = await rpc('rym_buscar', { p_texto: null });
  const todos = base.ok ? Number(base.dato.total) : NaN;
  const malBuscar = [];
  for (const x of INYECCIONES) {
    for (const args of [{ p_texto: x }, { p_texto: 'arroz', p_orden: x }, { p_texto: 'arroz', p_filtros: { categoria: x, seller: x, provincia: x, precio_max: x } }]) {
      const r = await rpc('rym_buscar', args);
      if (r.status >= 500 || r.codigo === '42601' || r.codigo === '42P01') malBuscar.push(JSON.stringify(args) + ' → ' + r.status + ' ' + r.texto.slice(0, 100));
      /* el buscador solo usa letras y números: «%» o «\\» solos son una búsqueda vacía (el catálogo público
         entero, como sin texto) y no hacen de comodín; lo que lleva palabras no puede devolverlo todo */
      else if (r.ok && args.p_texto === x && /[a-z0-9]/i.test(x) && Number(r.dato.total) >= todos) malBuscar.push(JSON.stringify(args) + ' devolvió todo el catálogo (' + r.dato.total + ')');
    }
  }
  ok(base.ok && !malBuscar.length, 'el buscador de la tienda trata «\' or 1=1 --», «\'; drop table» y compañía como texto (sin error de SQL ni todo el catálogo)', malBuscar.slice(0, 2).join(' | ') || base.texto.slice(0, 120));
  const malAcceso = [];
  for (const x of INYECCIONES) {
    for (const args of [{ p_email: x, p_clave: x }, { p_email: cA.email, p_clave: x }, { p_email: cA.email + "' --", p_clave: 'x' }]) {
      const r = await rpc('rym_acceder', args);
      /* responde 200 con {error} cuando el correo o la clave no cuadran: lo malo es una sesión o un error de SQL */
      const rechazo = r.dato && typeof r.dato.error === 'string' && !r.dato.sesion;
      if (r.status >= 500 || r.codigo === '42601' || r.codigo === '42P01' || (r.dato && r.dato.sesion) || (r.ok && !rechazo)) {
        malAcceso.push(JSON.stringify(args) + ' → ' + r.status + ' ' + r.texto.slice(0, 100));
      }
    }
  }
  ok(!malAcceso.length, 'el acceso no entra ni falla por SQL con una inyección en el correo o la contraseña', malAcceso.slice(0, 2).join(' | '));
  const equipo = [
    ['rym_admin_usuarios', s.superadmin, (x) => ({ p_texto: x, p_rol: null })],
    ['rym_admin_usuarios', s.superadmin, (x) => ({ p_texto: null, p_rol: x })],
    ['rym_auditoria', s.superadmin, (x) => ({ p_antes: null, p_texto: x })],
    ['rym_pagos_cola', s.finanzas, (x) => ({ p_filtro: x })],
    ['rym_contenido_cola', s.ops, (x) => ({ p_filtro: x })],
    ['rym_preguntas_seller', s.seller, (x) => ({ p_filtro: x })]
  ];
  const usuariosDemo = await rpc('rym_admin_usuarios', { p_sesion: s.superadmin, p_texto: null, p_rol: null });
  const cuantos = (d) => (Array.isArray(d) ? d.length : d && Array.isArray(d.usuarios) ? d.usuarios.length : d && Array.isArray(d.filas) ? d.filas.length : -1);
  const malEquipo = [];
  for (const [fn, ses, armar] of equipo) {
    for (const x of INYECCIONES) {
      const r = await rpc(fn, Object.assign({ p_sesion: ses }, armar(x)));
      if (r.status >= 500 || r.codigo === '42601' || r.codigo === '42P01') malEquipo.push(fn + ' ' + JSON.stringify(x) + ' → ' + r.status + ' ' + r.texto.slice(0, 100));
      else if (fn === 'rym_admin_usuarios' && r.ok && x === "' or 1=1 --" && cuantos(r.dato) > 0 && cuantos(r.dato) >= cuantos(usuariosDemo.dato)) {
        malEquipo.push(fn + ' devolvió todas las cuentas con «\' or 1=1 --»');
      }
    }
  }
  ok(usuariosDemo.ok && !malEquipo.length, 'los buscadores del equipo (cuentas, auditoría, cola de pagos, contenido, preguntas) tratan la inyección como texto',
    malEquipo.slice(0, 2).join(' | ') || usuariosDemo.texto.slice(0, 120));
  ok(conteo() === antes && psql(`select to_regclass('rym.productos') is not null and to_regclass('rym.usuarios') is not null`) === 't',
    'después de todo eso no se borró nada: productos, cuentas y pedidos siguen igual', antes + ' → ' + conteo());
  /* el SQL dinámico de lo público: solo el revisado (rym_sistema arma consultas fijas de pg_cron con parámetros) */
  const dinamicas = psql(`select coalesce(string_agg(p.oid::regprocedure::text, ', ' order by 1), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'rym\\_%' and has_function_privilege('anon', p.oid, 'execute')
      and p.prosrc ~* '\\mexecute\\M\\s+(format|''|\\$|[a-z_]+\\s*(;|into|using))'`);
  ok(dinamicas === 'rym_sistema(text)', 'las funciones públicas con SQL dinámico son solo las revisadas (rym_sistema, con consultas fijas y parámetros)', dinamicas);

  const rf = await R.reiniciar(rpc, s.superadmin);
  ok(rf.ok, 'superadmin reinicia la demo al terminar', rf.texto);
  limpiarIntentos();
  console.log(fallos ? rojo(`\n${fallos} fallo(s)`) : verde('\nTodo en verde'));
  process.exit(fallos ? 1 : 0);
})().catch((e) => {
  console.error(rojo('Error: ' + (e.stack || e.message)));
  try { limpiarIntentos(); } catch (e2) { }
  process.exit(1);
});
