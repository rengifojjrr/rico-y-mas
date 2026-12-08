#!/usr/bin/env node
/**
 * Pruebas por la API de la ola 1 · pagos y finanzas: checkout calculado en
 * el servidor (solo en dólares, entrega a domicilio en Cuba), métodos de
 * pago (Zelle, transferencia, Tropipay y efectivo en Miami), pago guiado
 * (reporte, corrección, rechazo, vencimiento y pago tardío), crédito en Rico
 * y Más (uso y devolución), conciliación con el estado de cuenta, reembolsos
 * con destino (Zelle o crédito) y doble aprobación, cuentas de liquidación,
 * liquidaciones con ciclo y doble control, libro mayor, panel,
 * exportaciones, estado de cuenta, recibo, topes y privacidad de las
 * cuentas de prueba.
 *
 *   RYM_SUPABASE_URL=… RYM_SUPABASE_KEY=… RYM_PGDATABASE=… node tools/api-pagos.js
 *
 * Reinicia la demo (como superadmin) al empezar y al terminar. Las cuentas
 * de prueba (contraseña pública) solo actúan sobre los datos de la demo: el
 * dinero de personas y comercios reales exige una cuenta real con sesión
 * elevada. Por eso, con RYM_PGDATABASE (solo en local) la suite crea cuentas
 * reales de pruebas (finanzas, superadmin y seller), mueve fechas por SQL y
 * prueba las tareas programadas y los contratos internos; sin ella corre
 * las pruebas públicas y del comprador e informa el resto como omitido.
 *
 * Desde un entorno con proxy: NODE_USE_ENV_PROXY=1 node tools/api-pagos.js
 */
const { spawnSync } = require('child_process');
const R = require('./reinicio-comun');
const C2 = require('./cuentas-comun');

const URL_BASE = (process.env.RYM_SUPABASE_URL || '').replace(/\/+$/, '');
const CLAVE = process.env.RYM_SUPABASE_KEY;
if (!URL_BASE || !CLAVE) { console.error('Faltan RYM_SUPABASE_URL y RYM_SUPABASE_KEY'); process.exit(2); }
const LOCAL = /\/\/(localhost|127\.0\.0\.1)[:/]/.test(URL_BASE);
if (!LOCAL && process.env.RYM_NUBE !== '1') {
  console.error('Ese backend no es local y la prueba reinicia su demo para todos. Confírmalo con RYM_NUBE=1.');
  process.exit(2);
}
const BD = process.env.RYM_PGDATABASE || '';

const verde = (s) => `\x1b[32m${s}\x1b[0m`;
const rojo = (s) => `\x1b[31m${s}\x1b[0m`;
const amarillo = (s) => `\x1b[33m${s}\x1b[0m`;
const CUENTAS = {
  comprador: 'comprador@demo.ricoymas', seller: 'propietario@demo.ricoymas', precios: 'precios@demo.ricoymas',
  operador: 'operador@demo.ricoymas', superadmin: 'superadmin@demo.ricoymas',
  ops: 'operaciones@demo.ricoymas', finanzas: 'finanzas@demo.ricoymas'
};
/* Cuentas reales de pruebas (solo con RYM_PGDATABASE): nunca son cuentas demo. */
const REALES = {
  finA: { email: 'finanzas-a-pruebas@rym-local.test', nombre: 'Finanzas Uno', rol: 'finanzas', seller: null },
  finB: { email: 'finanzas-b-pruebas@rym-local.test', nombre: 'Finanzas Dos', rol: 'finanzas', seller: null },
  admin: { email: 'superadmin-pagos-pruebas@rym-local.test', nombre: 'Dueña de Pagos', rol: 'superadmin', seller: null },
  sellerReal: { email: 'seller-real-pruebas@rym-local.test', nombre: 'Jorge Real', rol: 'seller', seller: 'SEL-014' }
};
const CLAVE_REAL = 'clave-real-de-pruebas-1';
const CAB = { apikey: CLAVE, authorization: 'Bearer ' + CLAVE, 'content-type': 'application/json' };

async function rpc(fn, args, extra) {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, { method: 'POST', headers: Object.assign({}, CAB, extra || {}), body: JSON.stringify(args || {}) });
  const texto = await r.text();
  let dato = null;
  try { dato = JSON.parse(texto); } catch (e) { }
  return { ok: r.ok, status: r.status, texto, dato };
}
async function sesion(email, clave) {
  const r = await rpc('rym_acceder', { p_email: email, p_clave: clave || 'demo1234' });
  if (!r.ok || !r.dato || !r.dato.sesion) throw new Error('acceso falló para ' + email + ': ' + r.texto);
  return r.dato.sesion;
}
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}
/* Los ajustes de control (umbral de los reembolsos, conciliación, tasa)
   piden la segunda aprobación desde la revisión de la integración de la
   ola 2: aquí se fijan por SQL, como lo hace la persona dueña del proyecto
   (el editor de ajustes y su doble aprobación los prueba api-crecimiento). */
function fijarAjuste(clave, valor) {
  psql(`update rym.ajustes set valor = '${JSON.stringify(valor).replace(/'/g, "''")}'::jsonb where clave = '${clave}'`);
}
/* hoy en Cuba (AAAA-MM-DD): la fecha del pago no puede ser posterior */
const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Havana' }).format(new Date());
const redondo = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const cerca = (a, b) => Math.abs(Number(a) - Number(b)) < 0.0101;
let refN = 0;
const refNueva = (pre) => (pre || 'ZL-') + String(70000000 + (Date.now() % 10000000) + (++refN) * 137);
/* La dirección de entrega en Cuba de los compradores nuevos (los comercios de
   la semilla llegan a La Habana). */
const DIR = { nombre: 'Casa de mamá', destinatario: 'Marta Gómez Pérez', telefono_destinatario: '+5351234567', provincia_id: 'HAB',
  municipio_id: 'HAB-plaza-de-la-revolucion', linea: 'Calle 23 #456', entre_calles: 'L y M', reparto: 'Vedado' };

(async () => {
  let fallos = 0;
  const ok = (cond, texto, detalle) => {
    if (cond) process.stdout.write(verde('✓ ') + texto + '\n');
    else { fallos++; process.stdout.write(rojo('✗ ') + texto + (detalle ? rojo('  → ' + String(detalle).slice(0, 240)) : '') + '\n'); }
  };
  const omitida = (texto, motivo) => process.stdout.write(amarillo('– ') + texto + amarillo('  (' + (motivo || 'sin RYM_PGDATABASE') + ')') + '\n');

  const s = {};
  for (const [rol, email] of Object.entries(CUENTAS)) s[rol] = await sesion(email);
  const r0 = await R.reiniciar(rpc, s.superadmin);
  ok(r0.ok, 'superadmin reinicia la demo', r0.texto);

  if (BD) {
    for (const u of Object.values(REALES)) {
      psql(`insert into rym.usuarios (email, clave_hash, nombre, rol, seller_id)
            values ('${u.email}', extensions.crypt('${CLAVE_REAL}', extensions.gen_salt('bf', 4)), '${u.nombre}', '${u.rol}', ${u.seller ? `'${u.seller}'` : 'null'})
            on conflict (email) do update set rol = excluded.rol, seller_id = excluded.seller_id, activo = true, clave_hash = excluded.clave_hash`);
    }
    /* (su sesión se abre por SQL: el acceso web tiene un tope por red y minuto) */
    psql(`delete from rym.usuarios_2fa where usuario_id in (select id from rym.usuarios where email in (${Object.values(REALES).map((u) => `'${u.email}'`).join(', ')}))`);
    for (const [k, u] of Object.entries(REALES)) s[k] = psql(`select rym_privado.abrir_sesion(id) from rym.usuarios where email = '${u.email}'`);
    /* La sesión elevada de Cuentas (exigir_elevada): finanzas, la
       superadministración y el seller principal tienen la 2FA obligatoria.
       Se activa por la API (con la contraseña, como en Mi cuenta) y, como la
       elevación dura 10 minutos y esta suite tarda más, se extiende por SQL
       mientras corre. */
    for (const [k, u] of Object.entries(REALES)) {
      await C2.activar2fa(rpc, s[k], CLAVE_REAL);
      psql(`update rym.sesiones set elevada_hasta = now() + interval '3 hours' where usuario_id = (select id from rym.usuarios where email = '${u.email}')`);
    }
  }
  const SIN_REAL = 'con RYM_PGDATABASE (cuentas reales con sesión elevada)';
  const fin = s.finA, fin2 = s.finB;

  /* Compradores nuevos (personas reales, sin los topes por red de la cuenta demo). */
  /* (con RYM_PGDATABASE se crean por SQL con su sesión: el registro y el
     acceso web tienen topes por red que esta suite agotaría) */
  /* (con su dirección de entrega en Cuba, la predeterminada: Rico y Más
     entrega a domicilio y el checkout la usa si no se elige otra) */
  async function compradorNuevo(prefijo) {
    const email = prefijo + '-' + Date.now() + Math.floor(Math.random() * 1000) + '@correo-demo.test';
    let ses;
    if (BD) {
      const id = psql(`insert into rym.usuarios (email, clave_hash, nombre, rol)
            values ('${email}', extensions.crypt('clave-compra-1', extensions.gen_salt('bf', 4)), 'Prueba ${prefijo}', 'comprador') returning id`);
      ses = psql(`select rym_privado.abrir_sesion('${id.split('\n')[0]}')`);
    } else {
      /* el registro de la web exige la versión vigente de los términos (Cuentas) */
      const version = ((await rpc('rym_ajustes_publicos', {})).dato || {}).terminos_version;
      const r = await rpc('rym_registrar', { p_email: email, p_clave: 'clave-compra-1', p_nombre: 'Prueba ' + prefijo,
        p_telefono: null, p_terminos: version || null });
      if (!r.ok || !r.dato || !r.dato.sesion) throw new Error('registro falló: ' + r.texto);
      ses = r.dato.sesion;
    }
    const d = await rpc('rym_direccion_agregar', { p_sesion: ses, p_datos: DIR });
    if (!d.ok) throw new Error('dirección: ' + d.texto);
    return ses;
  }
  async function carrito(ses, lineas) {
    for (const [sku, cant] of lineas) {
      const r = await rpc('rym_carrito_poner', { p_sesion: ses, p_sku: sku, p_cant: cant });
      if (!r.ok) throw new Error('carrito: ' + r.texto);
    }
  }
  /* Cotiza y crea con el total que vio (y los términos aceptados). */
  async function checkout(ses, datos) {
    const c = await rpc('rym_checkout_cotizar', { p_sesion: ses, p_datos: datos });
    if (!c.ok) return { ok: false, texto: c.texto, cot: null };
    const r = await rpc('rym_checkout_crear', { p_sesion: ses, p_datos: Object.assign({ acepta_terminos: true }, datos,
      { esperado: { total_usd: c.dato.total_usd } }) });
    return { ok: r.ok, texto: r.texto, dato: r.dato, cot: c.dato };
  }
  /* Lo que se reporta de un pago (sirve para todos los métodos: Zelle pide
     correo y titular; la transferencia, banco y titular; Tropipay, correo). */
  async function reportar(ses, pago, ref, extra) {
    return rpc('rym_pago_reportar', { p_sesion: ses, p_id: pago, p_datos: Object.assign(
      { correo: 'Pagador@Correo.test', titular: 'Prueba Pagador', banco: 'Bank of America', referencia: ref, fecha: hoy() }, extra || {}) });
  }
  const cargar = async (ses) => (await rpc('rym_cargar', { p_sesion: ses })).dato;
  const pedido = async (ses, id) => (await cargar(ses)).pedidos.find((p) => p.id === id);
  const disponible = async (sku) => { const p = (await cargar(s.superadmin)).productos.find((x) => x.sku === sku); return p.stock_fis - p.stock_res; };
  const saldo = async (ses) => Number((await rpc('rym_credito', { p_sesion: ses })).dato.saldo);
  const reembolsosDe = async (ses) => (await rpc('rym_reembolsos', { p_sesion: ses })).dato || [];
  const estadoPago = async (ses, pago) => (await rpc('rym_pago_ver', { p_sesion: ses, p_id: pago })).dato.estado;

  /* ================= Públicas ================= */
  const tv = await rpc('rym_tasa_vigente', {});
  const cfgTasa = Number((await cargar(null)).config.tasa);
  ok(tv.ok && Number(tv.dato.valor) === 1 && cfgTasa === 1,
    'la tasa queda fija en 1: Rico y Más cobra solo en dólares (las columnas en Bs. son iguales al USD)', tv.texto);
  const mp = await rpc('rym_metodos_pago', {});
  const metodos = (mp.dato || []).map((m) => m.id + (m.activo ? '' : '(inactivo)')).join(',');
  ok(mp.ok && metodos === 'zelle,transferencia,tropipay,efectivo,tarjeta(inactivo)' &&
     /PENDIENTE/.test(JSON.stringify(mp.dato[0].beneficiario)) && mp.dato.every((m) => m.moneda === 'USD' && m.igtf === false),
    'los métodos de pago (todos en dólares y sin IGTF; la tarjeta, desactivada) y sus datos de cobro pendientes', metodos);

  /* ================= Checkout ================= */
  const c1 = await compradorNuevo('chk');
  await carrito(c1, [['SKU-HOG-0110', 1], ['SKU-TEC-0450', 2]]);
  const cot = await rpc('rym_checkout_cotizar', { p_sesion: c1, p_datos: { metodo: 'zelle' } });
  const k = cot.dato || {};
  const tasa = Number(k.tasa);
  /* el envío sale de la cotización de Logística (cotizar_envio): la prueba
     comprueba el contrato, no las tarifas de ejemplo de la zona */
  const envSeller = (x) => Number(x.envio_usd);
  const envK = (k.sellers || []).reduce((t, x) => t + envSeller(x), 0);
  ok(cot.ok && k.sellers.length === 2 && Number(k.subtotal_usd) === 105 && cerca(k.envio_usd, envK) && cerca(k.total_usd, 105 + envK) &&
     Number(k.iva_usd) === 0 && Number(k.igtf_usd) === 0 && tasa === 1 && cerca(k.total_bs, k.total_usd) &&
     k.moneda === 'USD' && Number(k.monto_esperado) === Number(k.total_usd),
    'cotizar: un envío por seller (cotizar_envio), sin impuestos, y el monto esperado en dólares', cot.texto.slice(0, 300));
  ok(k.sellers && k.sellers.every((x) => x.opciones.length >= 1 && x.opciones.every((o) => o.tipo === 'domicilio') &&
       x.envio && x.envio.clave === x.opciones[0].clave && x.envio.en_destino !== false && !x.envio.cobro_destino &&
       x.envio_dias === x.envio.dias_min + '–' + x.envio.dias_max + ' días'),
    'cada seller trae sus opciones de entrega a domicilio con su plazo; por omisión, la primera del contrato (entrega en el destino y se paga ahora)',
    JSON.stringify((k.sellers || []).map((x) => [x.envio && x.envio.clave, x.envio_dias])));
  ok(k.destino && k.destino.tipo === 'domicilio' && k.destino.municipio_id === DIR.municipio_id && k.destino.provincia_id === 'HAB' &&
     k.destino.destinatario === DIR.destinatario && k.destino.telefono_destinatario === DIR.telefono_destinatario,
    'sin dirección elegida, el checkout usa la predeterminada con el destinatario en Cuba (municipio y móvil +53)', JSON.stringify(k.destino));
  const cag = await rpc('rym_checkout_cotizar', { p_sesion: c1, p_datos: { entrega: 'agencia', metodo: 'zelle' } });
  ok(!cag.ok && /entrega a domicilio/.test(cag.texto), 'ya no hay retiro en agencia: Rico y Más entrega a domicilio', cag.texto);
  const otros = [];
  for (const m of ['transferencia', 'tropipay', 'efectivo']) otros.push(await rpc('rym_checkout_cotizar', { p_sesion: c1, p_datos: { metodo: m } }));
  ok(otros.every((o) => o.ok && cerca(o.dato.total_usd, k.total_usd) && Number(o.dato.igtf_usd) === 0 && o.dato.moneda === 'USD'),
    'transferencia, Tropipay y efectivo en Miami cobran el mismo total en dólares (sin IGTF)', otros.map((o) => o.texto.slice(0, 80)).join(' | '));
  const cdom = await rpc('rym_checkout_cotizar', { p_sesion: c1, p_datos: { entrega: 'domicilio', direccion_id: 'd0000000-0000-4000-8000-000000000001', metodo: 'zelle' } });
  ok(!cdom.ok && /dirección de entrega válida/.test(cdom.texto), 'la dirección de otra persona no sirve', cdom.texto);
  const ccup = await rpc('rym_checkout_cotizar', { p_sesion: c1, p_datos: { metodo: 'zelle', cupon: 'hola10' } });
  ok(ccup.ok && ccup.dato.cupon.aplicado === false && /no es válido/.test(ccup.dato.cupon.mensaje), 'un cupón que no aplica se avisa (aplicar_promociones)');
  const cef = await rpc('rym_checkout_cotizar', { p_sesion: c1, p_datos: { metodo: 'tarjeta' } });
  ok(!cef.ok && /método de pago disponible/.test(cef.texto), 'un método desactivado (la tarjeta) se rechaza en el servidor', cef.texto);
  const cfi = await rpc('rym_checkout_cotizar', { p_sesion: c1, p_datos: { metodo: 'zelle', fiscal: { documento: 'X123' } } });
  ok(!cfi.ok && /documento para la factura/.test(cfi.texto), 'los datos fiscales se validan', cfi.texto);
  const sinTerminos = await rpc('rym_checkout_crear', { p_sesion: c1, p_datos: { metodo: 'zelle', esperado: { total_usd: k.total_usd } } });
  ok(!sinTerminos.ok && /Acepta los términos/.test(sinTerminos.texto), 'no se confirma sin aceptar los términos y condiciones', sinTerminos.texto);
  const mal = await rpc('rym_checkout_crear', { p_sesion: c1, p_datos: { metodo: 'zelle', acepta_terminos: true, esperado: { total_usd: 100 } } });
  ok(!mal.ok && /El total cambió/.test(mal.texto), 'el servidor recalcula y rechaza si el total difiere del que vio el comprador', mal.texto);
  const conCupon = await rpc('rym_checkout_crear', { p_sesion: c1, p_datos: { metodo: 'zelle', cupon: 'HOLA10', acepta_terminos: true,
    esperado: { total_usd: k.total_usd } } });
  ok(!conCupon.ok && /Quítalo para continuar/.test(conCupon.texto), 'no se confirma con un cupón que no aplica', conCupon.texto);
  const antes0110 = await disponible('SKU-HOG-0110');
  const ch1 = await checkout(c1, { metodo: 'zelle', fiscal: { documento: ' 850101 12345 ', razon_social: 'Prueba Fiscal' } });
  const pago1 = ch1.dato && ch1.dato.pago;
  const peds1 = (ch1.dato && ch1.dato.pedidos) || [];
  ok(ch1.ok && /^PAG-\d{4}-\d{5}$/.test(pago1) && peds1.length === 2 && ch1.dato.estado === 'pendiente',
    'confirmar crea un pago que agrupa un pedido por seller', ch1.texto);
  const vista1 = await cargar(c1);
  const p1a = vista1.pedidos.find((p) => p.id === peds1[0]);
  ok(p1a && p1a.pago_id === pago1 && p1a.estado === 'pago_por_verificar' && Number(p1a.comision_pct) === 10 && Number(p1a.tarifa_usd) === 0.6 &&
     Number(p1a.tasa) === 1 && p1a.destino && p1a.destino.tipo === 'domicilio' && p1a.destino.municipio_id === DIR.municipio_id &&
     p1a.envio_tipo === 'domicilio' && vista1.carrito.length === 0,
    'cada pedido guarda su pago, su destino en Cuba, la comisión y la tarifa vigentes (en dólares)', JSON.stringify(p1a).slice(0, 300));
  const pv1 = (await rpc('rym_pago_ver', { p_sesion: c1, p_id: pago1 })).dato;
  ok(!('fiscal' in p1a) && pv1 && pv1.fiscal && pv1.fiscal.documento === '85010112345' && pv1.fiscal.razon_social === 'Prueba Fiscal',
    'los datos fiscales quedan en el pago (no en el pedido que entrega la lectura general)', JSON.stringify(pv1 && pv1.fiscal));
  ok(await disponible('SKU-HOG-0110') === antes0110 - 1, 'el checkout reserva el stock');

  if (!fin) {
    omitida('el resto de la suite (Finanzas, reembolsos, conciliación, tasa, liquidaciones y libro mayor necesitan cuentas reales con sesión elevada)', SIN_REAL);
    console.log('');
    if (fallos) { console.log(rojo(`FALLOS: ${fallos}`)); process.exit(1); }
    console.log(verde('✓ Pagos: pruebas públicas y del comprador en verde (el resto, omitido).'));
    return;
  }

  const off = await rpc('rym_ajuste_guardar', { p_sesion: s.admin, p_clave: 'checkout_activo', p_valor: false });
  await carrito(c1, [['SKU-TEC-0450', 1]]);
  const pausa = await checkout(c1, { metodo: 'zelle' });
  const vieja = await rpc('rym_crear_pedido', { p_sesion: c1, p_envio_tipo: 'domicilio', p_direccion_id: null, p_metodo: 'Zelle', p_ref: 'ZL-1234567' });
  await rpc('rym_ajuste_guardar', { p_sesion: s.admin, p_clave: 'checkout_activo', p_valor: true });
  await rpc('rym_carrito_quitar', { p_sesion: c1, p_sku: 'SKU-TEC-0450' });
  ok(off.ok && !pausa.ok && /en pausa/.test(pausa.texto) && !vieja.ok && /en pausa/.test(vieja.texto),
    'el interruptor checkout_activo se respeta en el servidor (también en el checkout de antes)', pausa.texto);

  /* ================= Pago guiado ================= */
  const v1 = await rpc('rym_pago_ver', { p_sesion: c1, p_id: pago1 });
  const pv = v1.dato || {};
  ok(v1.ok && pv.estado === 'pendiente' && pv.puede_reportar === true && Number(pv.montos.esperado_usd) === Number(k.total_usd) &&
     pv.beneficiario && pv.beneficiario.configurado === false && /PENDIENTE/.test(JSON.stringify(pv.beneficiario.datos)) &&
     pv.segundos > 40 * 3600 && pv.pedidos.length === 2 && pv.metodo.campos.includes('correo') && pv.metodo.campos.includes('titular'),
    'el pago guiado da el monto exacto, los datos del beneficiario, lo que hay que reportar y la cuenta regresiva', v1.texto.slice(0, 300));
  const vped = await rpc('rym_pago_ver', { p_sesion: c1, p_id: peds1[1] });
  ok(vped.ok && vped.dato.id === pago1, 'el pago se encuentra también por uno de sus pedidos');
  const c2 = await compradorNuevo('ajeno');
  const vaj = await rpc('rym_pago_ver', { p_sesion: c2, p_id: pago1 });
  const vse = await rpc('rym_pago_ver', { p_sesion: s.seller, p_id: pago1 });
  const vfi = await rpc('rym_pago_ver', { p_sesion: s.finanzas, p_id: pago1 });
  ok(!vaj.ok && /No encontramos/.test(vaj.texto) && !vse.ok && vfi.ok && vfi.dato.fiscal == null && JSON.stringify(vfi.dato.pagador) === '{}',
    'el pago ajeno no existe para otro comprador, el seller no lo ve y la cuenta de prueba de Finanzas lo ve sin los datos de la persona real');
  const e1 = await reportar(c1, pago1, 'Nº 1234567');
  const e2 = await reportar(c1, pago1, 'ZL-4455667', { correo: 'no-es-un-correo' });
  const e3 = await reportar(c1, pago1, 'ZL-4455667', { titular: '' });
  const e4 = await reportar(c1, pago1, 'ZL-4455667', { fecha: '2099-01-01' });
  const e5 = await reportar(c1, pago1, 'ZL-1');
  ok(!e1.ok && /solo admite letras sin tilde/.test(e1.texto) && !e2.ok && /correo de la cuenta Zelle/.test(e2.texto) && !e3.ok && /titular/.test(e3.texto) &&
     !e4.ok && /fecha/.test(e4.texto) && !e5.ok && /entre 5 y 30 caracteres/.test(e5.texto),
    'el reporte de Zelle valida la referencia (5 a 30 letras o números), el correo, el titular y la fecha',
    [e1.texto, e2.texto, e3.texto, e4.texto, e5.texto].join(' | ').slice(0, 240));
  const rp1 = await reportar(c1, pago1, 'ZL-4455667');
  ok(rp1.ok && rp1.dato.estado === 'reportado' && rp1.dato.referencia === 'ZL-4455667' && rp1.dato.pagador.correo === 'pagador@correo.test' &&
     rp1.dato.pagador.titular === 'Prueba Pagador',
    'el comprador reporta su pago (correo y titular de la cuenta Zelle, fecha y código de confirmación)', rp1.texto.slice(0, 200));
  const rp1b = await reportar(c1, pago1, 'ZL-4455668');
  ok(!rp1b.ok && /Ya reportaste/.test(rp1b.texto), 'un pago reportado no se reporta dos veces', rp1b.texto);
  ok((await pedido(c1, peds1[0])).ref === 'ZL-4455667', 'los pedidos del pago llevan la referencia reportada');
  await carrito(c2, [['SKU-TEC-0450', 1]]);
  const ch2 = await checkout(c2, { metodo: 'zelle' });
  const rp2 = await reportar(c2, ch2.dato && ch2.dato.pago, 'zl 4455667');
  ok(ch2.ok && !rp2.ok && /ya está registrada/.test(rp2.texto), 'un código de Zelle ya reportado en otro pago se rechaza (aunque cambie el formato)', rp2.texto);

  /* corrección de la referencia (máx. 2) */
  const co0 = await rpc('rym_pago_corregir', { p_sesion: c1, p_id: pago1, p_motivo: 'no' });
  const co1 = await rpc('rym_pago_corregir', { p_sesion: fin, p_id: pago1, p_motivo: '' });
  const coDemo = await rpc('rym_pago_corregir', { p_sesion: s.finanzas, p_id: pago1, p_motivo: 'Escríbeme a este número para ayudarte' });
  const co2 = await rpc('rym_pago_corregir', { p_sesion: fin, p_id: peds1[0], p_motivo: 'La referencia no aparece en el banco' });
  const tras = (await rpc('rym_pago_ver', { p_sesion: c1, p_id: pago1 })).dato;
  ok(!co0.ok && !co1.ok && !coDemo.ok && /cuentas de prueba/.test(coDemo.texto) && co2.ok && tras.estado === 'pendiente' && tras.correcciones === 1 && tras.puede_reportar &&
     /no aparece/.test(tras.observacion) && !tras.referencia,
    'Finanzas (cuenta real) pide corregir la referencia: el pago vuelve al comprador sin perder los pedidos; una cuenta de prueba no puede con una persona real', coDemo.texto);
  const rp1c = await reportar(c1, pago1, 'ZL-4455669');
  const co3 = await rpc('rym_pago_corregir', { p_sesion: fin, p_id: pago1, p_motivo: 'Tampoco aparece esta referencia' });
  const rp1d = await reportar(c1, pago1, 'ZL-4455670');
  const co4 = await rpc('rym_pago_corregir', { p_sesion: fin, p_id: pago1, p_motivo: 'Tercera vez que no aparece' });
  ok(rp1c.ok && co3.ok && rp1d.ok && !co4.ok && /2 veces/.test(co4.texto), 'el comprador corrige y reporta de nuevo, como mucho 2 veces', co4.texto);
  const otraVez = await reportar(c2, ch2.dato.pago, 'zl 4455667');
  ok(otraVez.ok, 'la referencia corregida (y no encontrada) queda libre para quien de verdad la tiene', otraVez.texto);

  /* conciliar */
  const ccDemo = await rpc('rym_conciliar_pago', { p_sesion: s.finanzas, p_id: pago1 });
  ok(!ccDemo.ok && /cuentas de prueba/.test(ccDemo.texto),
    'una cuenta de prueba (contraseña pública) no concilia el pago de una persona real: si no, cualquiera daría por pagado su pedido', ccDemo.texto);
  const cc = await rpc('rym_conciliar_pago', { p_sesion: fin, p_id: peds1[1] });
  const vc = await cargar(c1);
  ok(cc.ok && peds1.every((id) => vc.pedidos.find((p) => p.id === id).estado === 'por_aceptar') && await estadoPago(c1, pago1) === 'verificado',
    'conciliar opera sobre el pago: todos sus pedidos pasan a «por aceptar»', cc.texto);
  const cc2 = await rpc('rym_conciliar_pago', { p_sesion: fin, p_id: pago1 });
  ok(!cc2.ok && /ya no está pendiente/.test(cc2.texto), 'un pago verificado no se concilia dos veces', cc2.texto);
  const ccRol = await rpc('rym_conciliar_pago', { p_sesion: s.ops, p_id: ch2.dato.pago });
  ok(!ccRol.ok, 'operaciones no concilia pagos', ccRol.texto);
  const asi = psql(`select count(*) || '|' || bool_and(d = h) from (select a.id, sum(l.debe) d, sum(l.haber) h from rym.asientos a
                    join rym.asiento_lineas l on l.asiento_id = a.id where a.referencia = '${pago1}' group by a.id) x`);
  ok(asi === '2|t' || asi === '2|true', 'el pago verificado deja sus asientos (pago y envío) en el libro mayor, cuadrados', asi);
  const sal = psql(`select count(*) from rym.salida s join rym.usuarios u on u.id = s.usuario_id
                    where s.plantilla = 'pago_confirmado' and u.nombre = 'Prueba chk' and s.cuerpo like '%${peds1[0]}%'`);
  ok(Number(sal) >= 1, 'el pago confirmado queda en la bandeja de salida del comprador', sal);

  /* rechazar: definitivo, libera la reserva */
  const antesR = await disponible('SKU-TEC-0450');
  const rjDemo = await rpc('rym_rechazar_pago', { p_sesion: s.finanzas, p_id: ch2.dato.pago, p_motivo: 'Llama al +1 305 555 0000 para devolverte el dinero' });
  const rj = await rpc('rym_rechazar_pago', { p_sesion: fin, p_id: ch2.dato.pago, p_motivo: 'La referencia no aparece en el banco' });
  const pr2 = await pedido(c2, ch2.dato.pedidos[0]);
  ok(!rjDemo.ok && /cuentas de prueba/.test(rjDemo.texto) && rj.ok && pr2.estado === 'cancelado' && pr2.pedido_eventos.some((e) => /referencia no aparece/.test(e.texto)) &&
     await disponible('SKU-TEC-0450') === antesR + 1,
    'rechazar el pago cancela sus pedidos, libera el stock y el comprador ve el motivo (no con una cuenta de prueba)', rj.texto);

  /* las cuentas de prueba practican con los datos de la demo */
  /* (la cuenta de prueba del comprador recibe en Cuba: su dirección predeterminada, con provincia y municipio) */
  const dirDemo = await rpc('rym_direccion_agregar', { p_sesion: s.comprador, p_datos: Object.assign({}, DIR, { predeterminada: true }) });
  if (!dirDemo.ok) process.stdout.write(rojo('  (no se pudo agregar la dirección de Cuba a la cuenta de prueba: ' + dirDemo.texto.slice(0, 160) + ')') + '\n');
  await carrito(s.comprador, [['SKU-TEC-0450', 1]]);
  const chd = await checkout(s.comprador, { metodo: 'zelle' });
  const rpd = chd.ok ? await reportar(s.comprador, chd.dato.pago, refNueva()) : { ok: false, texto: chd.texto };
  const ccd = await rpc('rym_conciliar_pago', { p_sesion: s.finanzas, p_id: chd.dato && chd.dato.pago });
  ok(chd.ok && rpd.ok && ccd.ok && await estadoPago(s.comprador, chd.dato.pago) === 'verificado',
    'la cuenta de prueba de Finanzas sí concilia el pago de la cuenta de prueba del comprador', [chd.texto, rpd.texto, ccd.texto].join(' | ').slice(0, 200));
  const colaBloq = (await rpc('rym_pagos_cola', { p_sesion: s.finanzas, p_filtro: 'verificados' })).dato;
  ok(colaBloq.find((g) => g.id === pago1).bloqueado === true && colaBloq.find((g) => g.id === chd.dato.pago).bloqueado === false,
    'la cola marca «bloqueado» lo de personas reales para las cuentas de prueba');

  /* ================= Vencimiento y pago tardío ================= */
  const venc = (desde) => psql(`select to_char(rym_privado.vencimiento_pago('${desde}') at time zone 'America/Havana', 'YYYY-MM-DD HH24:MI')`);
  ok(venc('2026-10-23 10:00-04') === '2026-10-26 12:00', 'un pago que vencería en domingo pasa al lunes a las 12:00 (hora de Cuba)', venc('2026-10-23 10:00-04'));
  ok(venc('2026-10-20 10:00-04') === '2026-10-22 10:00', 'los demás días vence a las 48 horas', venc('2026-10-20 10:00-04'));
  const vencerYa = (pago) => psql(`update rym.pagos set vence = now() - interval '1 minute' where id = '${pago}';
                                   update rym.pedidos set pago_vence = now() - interval '1 minute' where pago_id = '${pago}'`);
  const c3 = await compradorNuevo('vence');
  await carrito(c3, [['SKU-HOG-0234', 1]]);
  const ch3 = await checkout(c3, { metodo: 'zelle' });
  await reportar(c3, ch3.dato.pago, 'ZL-9988776');
  const antesV = await disponible('SKU-HOG-0234');
  vencerYa(ch3.dato.pago);
  await cargar(c3);
  ok(await estadoPago(c3, ch3.dato.pago) === 'vencido' && (await pedido(c3, ch3.dato.pedidos[0])).estado === 'cancelado' && await disponible('SKU-HOG-0234') === antesV + 1,
    'un pago sin verificar a tiempo vence: sus pedidos se cancelan y liberan su stock');
  const cv = await rpc('rym_conciliar_pago', { p_sesion: fin, p_id: ch3.dato.pago });
  ok(!cv.ok && /ya no está pendiente|venció/.test(cv.texto), 'un pago vencido ya no se concilia por la vía normal', cv.texto);
  const tdDemo = await rpc('rym_pago_tardio', { p_sesion: s.finanzas, p_id: ch3.dato.pago, p_accion: 'verificar', p_nota: 'Llegó el lunes' });
  const td = await rpc('rym_pago_tardio', { p_sesion: fin, p_id: ch3.dato.pago, p_accion: 'verificar', p_nota: 'Llegó el lunes' });
  ok(!tdDemo.ok && /cuentas de prueba/.test(tdDemo.texto) && td.ok && td.dato.estado === 'verificado' && td.dato.tardio &&
     (await pedido(c3, ch3.dato.pedidos[0])).estado === 'por_aceptar' && await disponible('SKU-HOG-0234') === antesV,
    'pago recibido tarde con stock: el pedido se reactiva y vuelve a reservar', td.texto.slice(0, 200));

  const c4 = await compradorNuevo('tarde');
  await carrito(c4, [['SKU-MOT-0832', 1]]);
  const ch4 = await checkout(c4, { metodo: 'zelle' });
  vencerYa(ch4.dato.pago);
  await cargar(c4);
  const td2a = await rpc('rym_pago_tardio', { p_sesion: fin, p_id: ch4.dato.pago, p_accion: 'reembolsar', p_nota: '' });
  const td2 = await rpc('rym_pago_tardio', { p_sesion: fin, p_id: ch4.dato.pago, p_accion: 'reembolsar', p_nota: 'Visto en la cuenta de Zelle el lunes' });
  const re4 = await reembolsosDe(c4);
  const td2b = await rpc('rym_pago_tardio', { p_sesion: fin, p_id: ch4.dato.pago, p_accion: 'reembolsar', p_nota: 'Otra vez el mismo dinero' });
  ok(!td2a.ok && /nota/.test(td2a.texto) && td2.ok && td2.dato.estado === 'vencido' && re4.length === 1 && cerca(re4[0].monto_usd, ch4.cot.total_usd) &&
     re4[0].tipo === 'sin_venta' && re4[0].requiere_doble === true && !td2b.ok && /ya se registró/.test(td2b.texto),
    'pago recibido tarde sin vender: el dinero se reembolsa (sin venta, con doble aprobación), una sola vez y con nota', [td2a.texto, td2b.texto].join(' | ').slice(0, 240));
  psql(`update rym.pagos set vence = now() - interval '8 days' where id = '${ch4.dato.pago}'`);
  const c4b = await compradorNuevo('viejo');
  await carrito(c4b, [['SKU-TEC-0450', 1]]);
  const ch4b = await checkout(c4b, { metodo: 'zelle' });
  vencerYa(ch4b.dato.pago);
  await cargar(c4b);
  psql(`update rym.pagos set vence = now() - interval '9 days' where id = '${ch4b.dato.pago}'`);
  const tdv1 = await rpc('rym_pago_tardio', { p_sesion: fin, p_id: ch4b.dato.pago, p_accion: 'verificar', p_nota: 'Muy tarde' });
  const tdv2 = await rpc('rym_pago_tardio', { p_sesion: fin, p_id: ch4b.dato.pago, p_accion: 'reembolsar', p_nota: 'Llegó 9 días después' });
  const colaV = (await rpc('rym_pagos_cola', { p_sesion: fin, p_filtro: 'vencidos' })).dato.find((g) => g.id === ch4b.dato.pago);
  ok(!tdv1.ok && /7 días/.test(tdv1.texto) && tdv2.ok && (await reembolsosDe(c4b)).length === 1 && colaV && colaV.reactivable === false,
    'un pago vencido hace más de 7 días ya no se reactiva, pero su dinero sí se reembolsa', tdv1.texto);

  /* aviso 12 h antes, una sola vez */
  const c5 = await compradorNuevo('aviso');
  await carrito(c5, [['SKU-TEC-0450', 1]]);
  const ch5 = await checkout(c5, { metodo: 'zelle' });
  psql(`update rym.pagos set vence = now() + interval '6 hours' where id = '${ch5.dato.pago}'`);
  psql(`select rym_privado.tarea_pagos()`);
  psql(`select rym_privado.tarea_pagos()`);
  const avisos = psql(`select count(*) from rym.salida s join rym.pagos g on g.comprador_id = s.usuario_id
                       where g.id = '${ch5.dato.pago}' and s.plantilla = 'pago_por_vencer' and s.canal = 'correo'`);
  ok(avisos === '1', 'la tarea programada avisa «pago por vencer» 12 horas antes, una sola vez (bandeja de salida)', avisos);

  /* el comprador cancela todos los pedidos de un pago sin reportar → pago cancelado */
  const cxl = await rpc('rym_cancelar_pedido', { p_sesion: c5, p_id: ch5.dato.pedidos[0], p_motivo: 'Me arrepentí' });
  ok(cxl.ok && await estadoPago(c5, ch5.dato.pago) === 'cancelado', 'si el comprador cancela todos los pedidos de un pago sin reportar, el pago queda cancelado', cxl.texto);

  /* ================= Crédito en Rico y Más usado en un pago que no se cumple ================= */
  async function compradorConCredito(prefijo, usd) {
    const ses = await compradorNuevo(prefijo);
    psql(`insert into rym.creditos (usuario_id, monto_usd, motivo, referencia)
          values ((select id from rym.usuarios where nombre = 'Prueba ${prefijo}' order by creado desc limit 1), ${usd}, 'Reembolso anterior (prueba)', 'R-PRUEBA')`);
    return ses;
  }
  const cr1 = await compradorConCredito('credcancela', 20);
  await carrito(cr1, [['SKU-TEC-0450', 1]]);
  const chc1 = await checkout(cr1, { metodo: 'zelle', usar_credito: true });
  const saldoTras1 = await saldo(cr1);
  await rpc('rym_cancelar_pedido', { p_sesion: cr1, p_id: chc1.dato.pedidos[0], p_motivo: 'Me arrepentí' });
  psql(`select rym_privado.pago_ajustar_creditos('${chc1.dato.pago}', false)`);
  const movs1 = (await rpc('rym_credito', { p_sesion: cr1 })).dato.movimientos;
  ok(chc1.ok && Number(chc1.cot.credito_usd) === 20 && cerca(chc1.cot.total_usd, 25 + Number(chc1.cot.envio_usd) - 20) && saldoTras1 === 0 &&
     await estadoPago(cr1, chc1.dato.pago) === 'cancelado' && await saldo(cr1) === 20 && movs1.some((m) => /Devolución del crédito/.test(m.motivo)) &&
     psql(`select count(*) from rym.asientos where referencia = '${chc1.dato.pago}'`) === '0',
    'cancelar antes de pagar devuelve el crédito en Rico y Más usado (una sola vez, sin tocar el libro mayor)', JSON.stringify(movs1).slice(0, 200));

  const cr2 = await compradorConCredito('credvence', 20);
  await carrito(cr2, [['SKU-TEC-0450', 1]]);
  const chc2 = await checkout(cr2, { metodo: 'zelle', usar_credito: true });
  await reportar(cr2, chc2.dato.pago, refNueva());
  psql(`update rym.pagos set vence = now() - interval '1 minute' where id = '${chc2.dato.pago}'`);
  psql(`select rym_privado.tarea_pagos()`);
  const saldoVencido = await saldo(cr2);
  const tdc = await rpc('rym_pago_tardio', { p_sesion: fin, p_id: chc2.dato.pago, p_accion: 'verificar', p_nota: 'El dinero llegó tarde' });
  ok(await estadoPago(cr2, chc2.dato.pago) === 'verificado' && saldoVencido === 20 && tdc.ok && await saldo(cr2) === 0,
    'al vencer el pago el crédito vuelve al comprador; si llega tarde y se reactiva, se vuelve a descontar', tdc.texto.slice(0, 160));

  const cr3 = await compradorConCredito('credgasta', 20);
  await carrito(cr3, [['SKU-TEC-0450', 1]]);
  const chc3 = await checkout(cr3, { metodo: 'zelle', usar_credito: true });
  vencerYa(chc3.dato.pago);
  await cargar(cr3);
  psql(`insert into rym.creditos (usuario_id, monto_usd, motivo) values ((select comprador_id from rym.pagos where id = '${chc3.dato.pago}'), -15, 'Gastado en otra compra (prueba)')`);
  const tdg = await rpc('rym_pago_tardio', { p_sesion: fin, p_id: chc3.dato.pago, p_accion: 'verificar', p_nota: 'Llegó tarde' });
  const tdg2 = await rpc('rym_pago_tardio', { p_sesion: fin, p_id: chc3.dato.pago, p_accion: 'reembolsar', p_nota: 'Llegó tarde: se devuelve' });
  const rg = await reembolsosDe(cr3);
  ok(!tdg.ok && /ya usó el crédito/.test(tdg.texto) && tdg2.ok && rg.length === 1 && cerca(rg[0].monto_usd, 25 + Number(chc3.cot.envio_usd) - 20) && await saldo(cr3) === 5,
    'si el comprador ya gastó el crédito devuelto, el pago tardío no se reactiva: se reembolsa solo el dinero que llegó', tdg.texto);

  const cr4 = await compradorConCredito('credrechaza', 20);
  await carrito(cr4, [['SKU-TEC-0450', 1]]);
  const chc4 = await checkout(cr4, { metodo: 'zelle', usar_credito: true });
  await reportar(cr4, chc4.dato.pago, refNueva());
  const rjc = await rpc('rym_rechazar_pago', { p_sesion: fin, p_id: chc4.dato.pago, p_motivo: 'El dinero no llegó' });
  ok(rjc.ok && await estadoPago(cr4, chc4.dato.pago) === 'rechazado' && await saldo(cr4) === 20 && (await reembolsosDe(cr4)).length === 0,
    'al rechazar el pago el crédito vuelve al comprador', rjc.texto);

  const cr5 = await compradorConCredito('credparcial', 30);
  await carrito(cr5, [['SKU-HOG-0110', 1], ['SKU-TEC-0450', 1]]);
  const chc5 = await checkout(cr5, { metodo: 'zelle', usar_credito: true });
  const conCredito = chc5.cot && chc5.cot.sellers.find((x) => Number(x.credito_usd) > 0);
  const pedCred = conCredito && chc5.dato.pedidos[chc5.cot.sellers.indexOf(conCredito)];
  await rpc('rym_cancelar_pedido', { p_sesion: cr5, p_id: pedCred, p_motivo: 'Solo quiero el otro' });
  const pv5 = (await rpc('rym_pago_ver', { p_sesion: cr5, p_id: chc5.dato.pago })).dato;
  ok(conCredito && Number(conCredito.credito_usd) === 30 && pv5.estado === 'pendiente' && await saldo(cr5) === 30 &&
     cerca(pv5.montos.esperado_usd, chc5.cot.sellers.find((x) => x !== conCredito).total_usd),
    'cancelar uno de los pedidos de un pago sin pagar devuelve solo su crédito y baja el monto esperado', JSON.stringify(pv5 && pv5.montos));

  /* ================= Cancelar un pedido de un pago verificado: reembolso parcial ================= */
  const cx1 = await rpc('rym_cancelar_pedido', { p_sesion: c1, p_id: peds1[0], p_motivo: 'Ya no lo necesito' });
  const r1 = await rpc('rym_reembolsos', { p_sesion: c1 });
  const p1x = (await cargar(c1)).pedidos.find((p) => p.id === peds1[0]);
  const esperadoR = redondo(p1x.pedido_items.reduce((t, i) => t + Number(i.precio_usd) * i.cant, 0) + Number(p1x.costo_envio_usd));
  ok(cx1.ok && r1.dato.length === 1 && Number(r1.dato[0].monto_usd) === esperadoR && r1.dato[0].pago_id === pago1 && r1.dato[0].tipo === 'pedido',
    'cancelar uno de los pedidos de un pago verificado genera el reembolso de ese pedido', r1.texto.slice(0, 200));
  const rid = r1.dato[0].id;

  /* el mismo pedido cancelado se devuelve completo (productos y envío) por cualquiera de los dos caminos */
  const zA = await compradorNuevo('devola');
  await carrito(zA, [['SKU-TEC-0450', 1]]);
  const chA = await checkout(zA, { metodo: 'zelle' });
  await reportar(zA, chA.dato.pago, refNueva('ZL'), { correo: 'yo@correo.com', titular: 'Yo Mismo' });
  await rpc('rym_conciliar_pago', { p_sesion: fin, p_id: chA.dato.pago });
  await rpc('rym_cancelar_pedido', { p_sesion: zA, p_id: chA.dato.pedidos[0], p_motivo: 'Cambio de idea' });
  const zB = await compradorNuevo('devolb');
  await carrito(zB, [['SKU-TEC-0450', 1]]);
  const chB = await checkout(zB, { metodo: 'zelle' });
  await reportar(zB, chB.dato.pago, refNueva('ZL'), { correo: 'yo@correo.com', titular: 'Yo Mismo' });
  await rpc('rym_cancelar_pedido', { p_sesion: zB, p_id: chB.dato.pedidos[0], p_motivo: 'Cambio de idea' });
  await rpc('rym_conciliar_pago', { p_sesion: fin, p_id: chB.dato.pago });
  const rA = await reembolsosDe(zA), rB = await reembolsosDe(zB);
  ok(cerca(chA.cot.total_usd, 25 + Number(chA.cot.envio_usd)) && Number(chA.cot.igtf_usd) === 0 && rA.length === 1 && rB.length === 1 &&
     cerca(rA[0].monto_usd, chA.cot.total_usd) && cerca(rB[0].monto_usd, chB.cot.total_usd) &&
     psql(`select count(*) from rym.asientos a join rym.asiento_lineas l on l.asiento_id = a.id
           where a.referencia = 'R-${rA[0].id}' and l.cuenta = 'igtf_por_pagar'`) === '0',
    'el pedido cancelado se devuelve completo, productos y envío (sin IGTF), por los dos caminos (verificado y luego cancelado, o cancelado tras reportar)',
    [rA[0] && rA[0].monto_usd, rB[0] && rB[0].monto_usd].join(' | '));

  /* ================= Reembolsos ================= */
  const d0 = await rpc('rym_reembolso_destino', { p_sesion: c1, p_id: rid, p_destino: { tipo: 'zelle', correo: 'no-es-un-correo', titular: 'Prueba Reembolso' } });
  const d0b = await rpc('rym_reembolso_destino', { p_sesion: c1, p_id: rid, p_destino: { tipo: 'pago_movil', banco: '0134', telefono: '04125550101' } });
  const d1 = await rpc('rym_reembolso_destino', { p_sesion: c2, p_id: rid, p_destino: { tipo: 'credito' } });
  ok(!d0.ok && /correo de tu cuenta Zelle/.test(d0.texto) && !d0b.ok && /Zelle o crédito/.test(d0b.texto) && !d1.ok && /No encontramos/.test(d1.texto),
    'el destino del reembolso se valida (solo Zelle o crédito en Rico y Más) y solo lo elige su comprador', [d0.texto, d0b.texto].join(' | ').slice(0, 240));
  const t0 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: rid, p_accion: 'tomar', p_datos: {} });
  ok(!t0.ok && /aún no indicó/.test(t0.texto), 'Finanzas no toma un reembolso sin destino', t0.texto);
  const d2 = await rpc('rym_reembolso_destino', { p_sesion: c1, p_id: rid, p_destino: { tipo: 'zelle', correo: ' Mi.Zelle@Correo.test ', titular: 'Prueba Reembolso' } });
  ok(d2.ok && d2.dato.destino.correo === 'mi.zelle@correo.test' && d2.dato.destino.titular === 'Prueba Reembolso',
    'el comprador recibe su destino completo al guardarlo', d2.texto.slice(0, 200));
  /* privacidad: el destino completo solo sale por las funciones de Pagos */
  const olaCero = (await rpc('rym_reembolsos', { p_sesion: s.finanzas })).dato.find((r) => r.id === rid);
  const gDemo = (await rpc('rym_reembolsos_gestion', { p_sesion: s.finanzas, p_estado: 'abiertos' })).dato.reembolsos.find((r) => r.id === rid);
  const gReal = (await rpc('rym_reembolsos_gestion', { p_sesion: fin, p_estado: 'abiertos' })).dato.reembolsos.find((r) => r.id === rid);
  ok(olaCero && !JSON.stringify(olaCero.destino).includes('mi.zelle@') && !JSON.stringify(olaCero.destino).includes('Prueba Reembolso') &&
     /@correo\.test$/.test(olaCero.destino.correo) && gDemo.destino.oculto === true && gDemo.bloqueado === true &&
     gReal.destino.correo === 'mi.zelle@correo.test',
    'el destino del reembolso guarda solo un resumen enmascarado (la lectura de la ola 0 no lo filtra); el completo, solo una cuenta real', JSON.stringify(olaCero && olaCero.destino));
  const tDemo = await rpc('rym_reembolso_procesar', { p_sesion: s.finanzas, p_id: rid, p_accion: 'tomar', p_datos: {} });
  const t1 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: rid, p_accion: 'tomar', p_datos: {} });
  const eDemo = await rpc('rym_reembolso_procesar', { p_sesion: s.finanzas, p_id: rid, p_accion: 'enviar', p_datos: { referencia: 'INVENTADA-1' } });
  const en0 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: rid, p_accion: 'enviar', p_datos: { referencia: 'x' } });
  const en1 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: rid, p_accion: 'enviar', p_datos: { referencia: 'ZL-778899' } });
  const vr = (await reembolsosDe(c1)).find((r) => r.id === rid);
  ok(!tDemo.ok && /cuentas de prueba/.test(tDemo.texto) && t1.ok && !eDemo.ok && !en0.ok && en1.ok && vr.estado === 'enviado' && vr.referencia === 'ZL-778899' &&
     vr.moneda_envio === 'USD' && Number(vr.monto_enviado) === esperadoR &&
     psql(`select count(*) from rym.notificaciones where texto like '%INVENTADA-1%'`) === '0',
    'el reembolso pasa de pendiente a en proceso y a enviado por Zelle con su referencia (en dólares); una cuenta de prueba no toca el de una persona real',
    [tDemo.texto, eDemo.texto].join(' | ').slice(0, 200));
  const gst = await rpc('rym_reembolsos_gestion', { p_sesion: s.seller, p_estado: null });
  ok(!gst.ok, 'el seller no ve la cola de reembolsos');
  ok(psql(`select count(*) from rym.salida where plantilla = 'reembolso_enviado' and cuerpo like '%ZL-778899%'`) !== '0',
    'el reembolso enviado avisa al comprador por la bandeja de salida');
  ok(psql(`select string_agg(evento, ',' order by id) from rym.asientos where referencia = 'R-${rid}'`) === 'reembolso,reembolso_enviado',
    'el reembolso deja sus asientos: por pagar al crearse y enviado al pagarse');

  /* tope: un reembolso fallido sigue contando (se puede reintentar) */
  const rf = rB[0];
  await rpc('rym_reembolso_destino', { p_sesion: zB, p_id: rf.id, p_destino: { tipo: 'zelle', correo: 'yo@correo.com', titular: 'Yo Mismo' } });
  await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: rf.id, p_accion: 'tomar', p_datos: {} });
  const fl1 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: rf.id, p_accion: 'fallar', p_datos: { motivo: 'El correo de Zelle no existe' } });
  const otro = psql(`select coalesce(rym_privado.crear_reembolso('${chB.dato.pedidos[0]}', 500, 'Apelación (prueba)')::text, 'nulo')`);
  const rein = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: rf.id, p_accion: 'reintentar', p_datos: {} });
  ok(fl1.ok && otro === 'nulo' && rein.ok && psql(`select count(*) || '|' || sum(monto_usd) from rym.reembolsos where pedido_id = '${chB.dato.pedidos[0]}'`) === '1|' + Number(chB.cot.total_usd).toFixed(2),
    'con un reembolso fallido abierto no se crea otro por lo mismo: el tope cuenta todos los del pedido', otro);

  /* crédito en Rico y Más y su uso en el checkout */
  const c6 = await compradorNuevo('credito');
  await carrito(c6, [['SKU-TEC-0450', 1]]);
  const ch6 = await checkout(c6, { metodo: 'zelle' });
  await reportar(c6, ch6.dato.pago, 'ZL-6655443');
  await rpc('rym_conciliar_pago', { p_sesion: fin, p_id: ch6.dato.pago });
  await rpc('rym_cancelar_pedido', { p_sesion: c6, p_id: ch6.dato.pedidos[0], p_motivo: 'Cambio de idea' });
  const r6 = (await reembolsosDe(c6))[0];
  const dc = await rpc('rym_reembolso_destino', { p_sesion: c6, p_id: r6.id, p_destino: { tipo: 'credito' } });
  ok(dc.ok && dc.dato.estado === 'enviado' && cerca(await saldo(c6), 25 + Number(ch6.cot.envio_usd)), 'el reembolso como crédito en Rico y Más (bajo el umbral) se acredita al momento', dc.texto.slice(0, 160));
  await carrito(c6, [['SKU-TEC-0450', 1]]);
  const ch7 = await checkout(c6, { metodo: 'zelle', usar_credito: true });
  ok(ch7.ok && ch7.dato.estado === 'verificado' && cerca(ch7.cot.credito_usd, 25 + Number(ch6.cot.envio_usd)) && Number(ch7.dato.total_usd) === 0 &&
     await saldo(c6) === 0 && (await pedido(c6, ch7.dato.pedidos[0])).estado === 'por_aceptar',
    'con crédito suficiente el pedido queda pagado al instante (sin dinero por verificar)', ch7.texto.slice(0, 200));

  /* doble aprobación sobre el umbral */
  fijarAjuste('reembolsos', { umbral_doble_usd: 20 });
  const c8 = await compradorNuevo('doble');
  await carrito(c8, [['SKU-TEC-0450', 1]]);
  const ch8 = await checkout(c8, { metodo: 'zelle' });
  await reportar(c8, ch8.dato.pago, 'ZL-5544332');
  await rpc('rym_conciliar_pago', { p_sesion: fin, p_id: ch8.dato.pago });
  await rpc('rym_cancelar_pedido', { p_sesion: c8, p_id: ch8.dato.pedidos[0], p_motivo: 'No lo quiero' });
  const r8 = (await reembolsosDe(c8))[0];
  await rpc('rym_reembolso_destino', { p_sesion: c8, p_id: r8.id, p_destino: { tipo: 'zelle', correo: 'yo@correo.com', titular: 'Prueba Doble' } });
  const a1 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: r8.id, p_accion: 'tomar', p_datos: {} });
  const a2 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: r8.id, p_accion: 'enviar', p_datos: { referencia: 'ZL-112233' } });
  const a3 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: r8.id, p_accion: 'aprobar', p_datos: {} });
  const a4 = await rpc('rym_reembolso_procesar', { p_sesion: s.finanzas, p_id: r8.id, p_accion: 'aprobar', p_datos: {} });
  const a5 = await rpc('rym_reembolso_procesar', { p_sesion: fin2, p_id: r8.id, p_accion: 'aprobar', p_datos: {} });
  const a6 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: r8.id, p_accion: 'enviar', p_datos: { referencia: 'ZL-112233' } });
  ok(r8.requiere_doble && a1.ok && !a2.ok && /aprobación de otra persona/.test(a2.texto) && !a3.ok && /otra persona/.test(a3.texto) &&
     !a4.ok && /cuentas de prueba/.test(a4.texto) && a5.ok && a6.ok && a6.dato.moneda_envio === 'USD',
    'sobre el umbral, el reembolso lo aprueba otra persona con sesión elevada antes de enviarse (por Zelle, en USD)',
    [a2.texto, a3.texto, a4.texto, a5.texto, a6.texto].join(' | ').slice(0, 300));
  /* … también si el comprador elige crédito en Rico y Más */
  const c8b = await compradorNuevo('doblecred');
  await carrito(c8b, [['SKU-TEC-0450', 1]]);
  const ch8b = await checkout(c8b, { metodo: 'zelle' });
  await reportar(c8b, ch8b.dato.pago, refNueva());
  await rpc('rym_conciliar_pago', { p_sesion: fin, p_id: ch8b.dato.pago });
  await rpc('rym_cancelar_pedido', { p_sesion: c8b, p_id: ch8b.dato.pedidos[0], p_motivo: 'No lo quiero' });
  const r8b = (await reembolsosDe(c8b))[0];
  const dcb = await rpc('rym_reembolso_destino', { p_sesion: c8b, p_id: r8b.id, p_destino: { tipo: 'credito' } });
  const saldoAntes = await saldo(c8b);
  const b1 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: r8b.id, p_accion: 'tomar', p_datos: {} });
  const b2 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: r8b.id, p_accion: 'enviar', p_datos: {} });
  const b3 = await rpc('rym_reembolso_procesar', { p_sesion: fin2, p_id: r8b.id, p_accion: 'aprobar', p_datos: {} });
  const b4 = await rpc('rym_reembolso_procesar', { p_sesion: fin, p_id: r8b.id, p_accion: 'enviar', p_datos: {} });
  ok(r8b.requiere_doble && dcb.ok && dcb.dato.estado === 'pendiente' && saldoAntes === 0 && b1.ok && !b2.ok && /otra persona/.test(b2.texto) &&
     b3.ok && b4.ok && b4.dato.estado === 'enviado' && b4.dato.moneda_envio === 'CREDITO' && cerca(await saldo(c8b), 25 + Number(ch8b.cot.envio_usd)),
    'sobre el umbral, el destino crédito en Rico y Más no se acredita solo: espera la aprobación de otra persona', [dcb.texto, b2.texto].join(' | ').slice(0, 240));
  fijarAjuste('reembolsos', { umbral_doble_usd: 200 });

  /* ================= Conciliación con el estado de cuenta ================= */
  const fm = await rpc('rym_conciliacion_formatos', { p_sesion: s.finanzas });
  ok(fm.ok && fm.dato.map((f) => f.banco).sort().join(',') === 'banco,tropipay,zelle',
    'los formatos de estado de cuenta: Zelle, Tropipay y la cuenta en dólares (transferencias)', fm.texto.slice(0, 120));
  const cb = [];
  for (const n of [1, 2, 3]) {
    const c = await compradorNuevo('banco' + n);
    await carrito(c, [['SKU-TEC-0450', 1]]);
    const ch = await checkout(c, { metodo: 'zelle' });
    await reportar(c, ch.dato.pago, 'REF-0007788' + n);
    cb.push({ c, pago: ch.dato.pago, usd: Number(ch.cot.total_usd) });
  }
  /* (el código de Zelle se cruza entero, sin importar mayúsculas ni separadores) */
  const filas = [
    { fecha: hoy(), referencia: 'ref 0007788 ' + 1, monto: cb[0].usd, descripcion: 'ZELLE RECIBIDO' },
    { fecha: hoy(), referencia: 'REF00077882', monto: redondo(cb[1].usd + 50), descripcion: 'ZELLE RECIBIDO' },
    { fecha: hoy(), referencia: 'REF-00077883', monto: redondo(cb[2].usd - 10), descripcion: 'PAGO PARCIAL' },
    { fecha: hoy(), referencia: '99999999', monto: 123.45, descripcion: 'DESCONOCIDO' },
    { fecha: hoy(), referencia: '55555', monto: -50, descripcion: 'COMISION BANCO' }
  ];
  const impDemo = await rpc('rym_conciliacion_importar', { p_sesion: s.finanzas, p_banco: 'zelle', p_filas: filas, p_archivo: 'zelle-octubre.csv' });
  const fmtDemo = await rpc('rym_conciliacion_formato_guardar', { p_sesion: s.finanzas, p_banco: 'zelle', p_formato: (fm.dato.find((f) => f.banco === 'zelle') || {}).formato });
  ok(!impDemo.ok && /cuentas de prueba/.test(impDemo.texto) && !fmtDemo.ok && /cuentas de prueba/.test(fmtDemo.texto) &&
     psql(`select count(*) from rym.movimientos_banco`) === '0',
    'las cuentas de prueba no importan estados de cuenta ni cambian los formatos (el cruce verifica pagos de personas reales)', impDemo.texto);
  const imp = await rpc('rym_conciliacion_importar', { p_sesion: fin, p_banco: 'zelle', p_filas: filas, p_archivo: 'zelle-octubre.csv' });
  const d = (imp.dato || {}).detalle || {};
  ok(imp.ok && imp.dato.nuevas === 5 && d.conciliado === 1 && d.monto_distinto === 1 && d.pago_parcial === 1 && d.no_identificado === 1 && d.ignorado === 1,
    'importar el estado de cuenta cruza por la referencia (sin importar mayúsculas ni separadores) y el monto en dólares: verificado, monto distinto, parcial, no identificado y cargos ignorados', imp.texto);
  ok(await estadoPago(cb[0].c, cb[0].pago) === 'verificado', 'el cruce limpio verifica el pago solo');
  const imp2 = await rpc('rym_conciliacion_importar', { p_sesion: fin, p_banco: 'zelle', p_filas: filas, p_archivo: 'otra-vez.csv' });
  ok(imp2.ok && imp2.dato.nuevas === 0 && imp2.dato.repetidas === 5, 'importar el mismo archivo no duplica movimientos', imp2.texto);
  const impMal = await rpc('rym_conciliacion_importar', { p_sesion: fin, p_banco: 'zelle', p_filas: [{ fecha: '23/10/2026', referencia: '1', monto: 1 }], p_archivo: 'x' });
  ok(!impMal.ok && /fecha/.test(impMal.texto), 'una fila con la fecha mal leída se rechaza con su número de fila', impMal.texto);
  const impRol = await rpc('rym_conciliacion_importar', { p_sesion: s.comprador, p_banco: 'zelle', p_filas: filas, p_archivo: 'x' });
  ok(!impRol.ok, 'un comprador no importa estados de cuenta');
  /* tope de movimientos nuevos por persona cada 24 horas */
  const cfgConc = (await rpc('rym_ajustes_publicos', {})).dato;
  fijarAjuste('conciliacion', { tolerancia_bs: 1, dias: 3, digitos_sufijo: 6, filas_dia_usuario: 105, filas_dia_total: 20000 });
  const muchas = [];
  for (let i = 0; i < 101; i++) muchas.push({ fecha: hoy(), referencia: String(91000000 + i), monto: redondo(10 + i / 100), descripcion: 'ABONO PRUEBA TOPE ' + i });
  const impTope = await rpc('rym_conciliacion_importar', { p_sesion: fin, p_banco: 'banco', p_filas: muchas, p_archivo: 'muchas.csv' });
  const impOtro = await rpc('rym_conciliacion_importar', { p_sesion: fin2, p_banco: 'banco', p_filas: muchas.slice(0, 50), p_archivo: 'pocas.csv' });
  fijarAjuste('conciliacion', { tolerancia_bs: 1, dias: 3, digitos_sufijo: 6, filas_dia_usuario: 5000, filas_dia_total: 20000 });
  ok(!impTope.ok && /tope de 105 movimientos nuevos/.test(impTope.texto) && impOtro.ok && impOtro.dato.nuevas === 50 && !('conciliacion' in (cfgConc || {})),
    'la importación tiene tope de movimientos nuevos por persona cada 24 horas (y no se guarda nada si lo pasa)', impTope.texto);
  const exc = await rpc('rym_conciliacion_movimientos', { p_sesion: fin, p_estado: 'excepcion', p_antes: null });
  const movs = ((exc.dato && exc.dato.movimientos) || []).filter((m) => !/ABONO PRUEBA TOPE/.test(m.descripcion));
  const mDist = movs.find((m) => m.excepcion === 'monto_distinto');
  const mNo = movs.find((m) => m.excepcion === 'no_identificado');
  const mParc = movs.find((m) => m.excepcion === 'pago_parcial');
  ok(exc.ok && movs.length === 3 && mDist && mDist.pago_id === cb[1].pago && exc.dato.prueba === false, 'la cola de excepciones con su motivo y el pago candidato', exc.texto.slice(0, 200));
  const rsDemo = await rpc('rym_conciliacion_resolver', { p_sesion: s.finanzas, p_id: mNo.id, p_accion: 'ignorar', p_pago: null, p_nota: 'Lo ignora la demo' });
  const rsN = await rpc('rym_conciliacion_resolver', { p_sesion: fin, p_id: mNo.id, p_accion: 'ignorar', p_pago: null, p_nota: '' });
  const rsI = await rpc('rym_conciliacion_resolver', { p_sesion: fin, p_id: mNo.id, p_accion: 'ignorar', p_pago: null, p_nota: 'No es un pago de Rico y Más' });
  const rsP = await rpc('rym_conciliacion_resolver', { p_sesion: fin, p_id: mParc.id, p_accion: 'vincular', p_pago: null, p_nota: 'Intento de vincular' });
  const rsD = await rpc('rym_conciliacion_resolver', { p_sesion: fin, p_id: mDist.id, p_accion: 'vincular', p_pago: null, p_nota: 'Pagó de más por error' });
  const reExc = await reembolsosDe(cb[1].c);
  ok(!rsDemo.ok && /cuentas de prueba/.test(rsDemo.texto) && !rsN.ok && rsI.ok && !rsP.ok && /no cubre el pago/.test(rsP.texto) && rsD.ok &&
     await estadoPago(cb[1].c, cb[1].pago) === 'verificado' &&
     reExc.length === 1 && reExc[0].tipo === 'excedente' && reExc[0].requiere_doble === true && Number(reExc[0].monto_usd) === 50,
    'resolver excepciones: ignorar con nota, un pago parcial no se vincula, y vincular uno con dinero de más genera el reembolso del excedente (con doble aprobación)',
    [rsN.texto, rsP.texto, rsD.texto].join(' | ').slice(0, 300));
  /* el dinero de un pago parcial: se rechaza el pago y se reembolsa el movimiento */
  const rbAbierto = await rpc('rym_conciliacion_resolver', { p_sesion: fin, p_id: mParc.id, p_accion: 'reembolsar', p_pago: null, p_nota: 'Llegó menos' });
  await rpc('rym_rechazar_pago', { p_sesion: fin, p_id: cb[2].pago, p_motivo: 'Llegó un monto menor: te devolvemos lo recibido' });
  const rbOk = await rpc('rym_conciliacion_resolver', { p_sesion: fin, p_id: mParc.id, p_accion: 'reembolsar', p_pago: null, p_nota: 'Llegó menos: se devuelve lo recibido' });
  const reParc = await reembolsosDe(cb[2].c);
  const movParc = (await rpc('rym_conciliacion_movimientos', { p_sesion: fin, p_estado: 'reembolsado', p_antes: null })).dato.movimientos.find((m) => m.id === mParc.id);
  ok(!rbAbierto.ok && /sigue abierto/.test(rbAbierto.texto) && rbOk.ok && reParc.length === 1 && reParc[0].tipo === 'sin_venta' && reParc[0].requiere_doble &&
     Number(reParc[0].monto_usd) === redondo(cb[2].usd - 10) && movParc && movParc.estado === 'reembolsado' &&
     psql(`select string_agg(l.cuenta || ':' || l.debe || ':' || l.haber, ',' order by l.cuenta) from rym.asientos a join rym.asiento_lineas l on l.asiento_id = a.id
           where a.referencia = 'R-${reParc[0].id}'`) === `banco:USD:${Number(reParc[0].monto_usd).toFixed(2)}:0.00,reembolsos_por_pagar:0.00:${Number(reParc[0].monto_usd).toFixed(2)}`,
    'el dinero de un pago parcial (o de uno rechazado, vencido o repetido) tiene salida: se reembolsa el movimiento con doble aprobación', rbAbierto.texto);

  /* ================= Tasa fija ================= */
  /* (la tasa BCV, automática o cargada a mano, ya no existe: Rico y Más cobra en dólares) */
  ok(psql(`select count(*) from rym.tareas_programadas where tarea = 'tasa' or funcion like 'tarea_tasa%'`) === '0' &&
     Number((await cargar(null)).config.tasa) === 1 && Number((await rpc('rym_tasa_vigente', {})).dato.valor) === 1,
    'sin tasa de cambio: ninguna tarea programada la consulta y la tasa de la tienda sigue en 1 tras cobrar, reembolsar y conciliar');

  /* ================= Cuentas de liquidación ================= */
  /* (el número fiscal del comercio y su cuenta ficticia salen de la semilla: se leen, no se suponen) */
  const rif14 = psql(`select rif from rym.sellers_kyc where seller_id = 'SEL-014'`);
  const cl0 = await rpc('rym_cuenta_liquidacion_guardar', { p_sesion: s.seller, p_datos: { tipo: 'cuenta', banco: '0101', titular: 'Comercio de Prueba', rif: rif14, numero: '0101000000000099', tipo_cuenta: 'corriente' } });
  ok(!cl0.ok && /cuentas de prueba/.test(cl0.texto), 'cambiar la cuenta de liquidación exige sesión elevada (2FA): no con una cuenta de prueba', cl0.texto);
  const cls = await rpc('rym_cuentas_liquidacion', { p_sesion: s.seller });
  const cta14 = cls.ok && cls.dato.cuentas[0];
  ok(cls.ok && cls.dato.cuentas.length === 1 && cta14.vigente && cta14.estado === 'verificada' && cta14.ficticia === true &&
     cls.dato.bancos.map((b) => b.codigo).sort().join(',') === '0001,0002,0003,0101',
    'el seller ve su cuenta de liquidación (ficticia de la semilla) verificada y vigente, y los bancos de Cuba y la cuenta en EE. UU.', cls.texto.slice(0, 160));
  const num14 = cta14 && cta14.numero;
  const cl1 = await rpc('rym_cuenta_liquidacion_guardar', { p_sesion: s.sellerReal, p_datos: { tipo: 'cuenta', banco: '0101', titular: 'Comercio de Prueba', rif: rif14, numero: '12-AB', tipo_cuenta: 'corriente' } });
  const clPm = await rpc('rym_cuenta_liquidacion_guardar', { p_sesion: s.sellerReal, p_datos: { tipo: 'pago_movil', banco: '0101', titular: 'Comercio de Prueba', rif: rif14, telefono: '+5351234567' } });
  const cl2 = await rpc('rym_cuenta_liquidacion_guardar', { p_sesion: s.sellerReal, p_datos: { tipo: 'cuenta', banco: '0002', titular: 'Otra Empresa', rif: 'NIF-11111111', numero: '0002000000000777', tipo_cuenta: 'ahorro' } });
  const cl3 = await rpc('rym_cuenta_liquidacion_guardar', { p_sesion: s.sellerReal, p_datos: { tipo: 'cuenta', banco: '0001', titular: 'Comercio de Prueba', rif: rif14, numero: '0001000000000555', tipo_cuenta: 'corriente' } });
  const vfDemo = await rpc('rym_cuenta_liquidacion_verificar', { p_sesion: s.finanzas, p_id: cl2.dato && cl2.dato.id, p_aprobar: false, p_motivo: 'La demo la rechaza' });
  const vf1 = await rpc('rym_cuenta_liquidacion_verificar', { p_sesion: fin, p_id: cl2.dato && cl2.dato.id, p_aprobar: true, p_motivo: null });
  const vf2 = await rpc('rym_cuenta_liquidacion_verificar', { p_sesion: fin, p_id: cl2.dato && cl2.dato.id, p_aprobar: false, p_motivo: 'El titular no es el comercio' });
  const cl4 = await rpc('rym_cuenta_liquidacion_guardar', { p_sesion: s.sellerReal, p_datos: { tipo: 'cuenta', banco: '0101', titular: 'Comercio de Prueba', rif: rif14, numero: '0101-0000-0000-0888', tipo_cuenta: 'corriente' } });
  const vf3 = await rpc('rym_cuenta_liquidacion_verificar', { p_sesion: fin, p_id: cl4.dato && cl4.dato.id, p_aprobar: true, p_motivo: null });
  const cls2 = (await rpc('rym_cuentas_liquidacion', { p_sesion: s.sellerReal })).dato.cuentas;
  const nueva = cls2.find((c) => c.numero === '0101000000000888');
  ok(!cl1.ok && /número de la cuenta/.test(cl1.texto) && !clPm.ok && /cuenta bancaria/.test(clPm.texto) && cl2.ok && !cl3.ok && /esperando la verificación/.test(cl3.texto) &&
     !vfDemo.ok && /cuentas de prueba/.test(vfDemo.texto) && !vf1.ok && /no es el número fiscal del comercio/.test(vf1.texto) && vf2.ok && cl4.ok && vf3.ok,
    'la cuenta (solo bancaria) se valida, una por vez, y solo una cuenta real de Finanzas la verifica (la del número fiscal del comercio)',
    [cl1.texto, clPm.texto, cl3.texto, vf1.texto].join(' | ').slice(0, 300));
  ok(nueva && nueva.estado === 'verificada' && !nueva.vigente && nueva.anulable && new Date(nueva.vigente_desde) - new Date(nueva.creado) >= 48 * 3600000 - 1000 &&
     cls2.find((c) => c.vigente && c.numero === num14),
    'una cuenta nueva rige 48 horas después; mientras tanto se paga a la anterior', JSON.stringify(nueva).slice(0, 200));
  const avisosCuenta = psql(`select count(*) from rym.salida s join rym.usuarios u on u.id = s.usuario_id
                             where s.plantilla = 'cuenta_liquidacion' and s.canal = 'correo' and u.email = '${REALES.sellerReal.email}'`);
  ok(Number(avisosCuenta) >= 3, 'cada cuenta registrada o verificada avisa por correo (bandeja de salida) a las personas dueñas del comercio', avisosCuenta);
  const vistaDemo = (await rpc('rym_cuentas_liquidacion', { p_sesion: s.finanzas })).dato.cuentas;
  const vistaReal = (await rpc('rym_cuentas_liquidacion', { p_sesion: fin })).dato.cuentas;
  const enDemo = vistaDemo.find((c) => c.id === nueva.id);
  const digitosRif = rif14.replace(/[^0-9]/g, '');
  ok(enDemo && enDemo.oculta && !JSON.stringify(vistaDemo).includes('0101000000000888') && /0888$/.test(enDemo.numero) && !enDemo.rif.replace(/[^0-9]/g, '').includes(digitosRif) &&
     vistaDemo.some((c) => c.numero === num14) && vistaReal.find((c) => c.id === nueva.id).numero === '0101000000000888',
    'las cuentas de prueba ven enmascaradas las cuentas bancarias reales de los comercios (las ficticias de la semilla, completas)', JSON.stringify(enDemo).slice(0, 200));
  const anDemo = await rpc('rym_cuenta_liquidacion_anular', { p_sesion: s.seller, p_id: nueva.id, p_motivo: 'No la registré yo' });
  const an1 = await rpc('rym_cuenta_liquidacion_anular', { p_sesion: s.sellerReal, p_id: nueva.id, p_motivo: 'No la registré yo' });
  const an2 = await rpc('rym_cuenta_liquidacion_anular', { p_sesion: s.sellerReal, p_id: nueva.id, p_motivo: null });
  const anVig = await rpc('rym_cuenta_liquidacion_anular', { p_sesion: s.sellerReal, p_id: cls2.find((c) => c.vigente).id, p_motivo: null });
  ok(!anDemo.ok && /cuentas de prueba/.test(anDemo.texto) && an1.ok && an1.dato.estado === 'anulada' && !an2.ok && !anVig.ok && /ya rige/.test(anVig.texto) &&
     psql(`select count(*) from rym.salida s where s.plantilla = 'cuenta_liquidacion' and s.cuerpo like '%anuló la cuenta nueva%'`) !== '0',
    'el seller (con sesión elevada) anula un cambio de cuenta que todavía no rige; la vigente no se anula', [anDemo.texto, anVig.texto].join(' | ').slice(0, 200));

  /* ================= Liquidaciones ================= */
  const corr = await rpc('rym_liquidaciones_corridas', { p_sesion: s.finanzas });
  const sel14 = (corr.dato.por_preparar || []).find((x) => x.seller_id === 'SEL-014');
  ok(corr.ok && sel14 && sel14.pedidos.some((p) => p.id === 'RM-2026-00415') && Number(sel14.pedidos.find((p) => p.id === 'RM-2026-00415').neto) === 24.9 &&
     sel14.cuenta && sel14.retencion === null && sel14.bloqueado === true,
    'las corridas por preparar con comisión guardada, envío al seller (25 + 3 − 2,50 − 0,60 = 24,90), su cuenta y si es de un comercio real', corr.texto.slice(0, 200));
  const prepDemo = await rpc('rym_ejecutar_liquidacion', { p_sesion: s.finanzas, p_seller: 'SEL-014', p_pedidos: ['RM-2026-00415'] });
  ok(!prepDemo.ok && /cuentas de prueba/.test(prepDemo.texto), 'una cuenta de prueba no liquida a un comercio real', prepDemo.texto);
  const prep = await rpc('rym_ejecutar_liquidacion', { p_sesion: fin, p_seller: 'SEL-014', p_pedidos: ['RM-2026-00415'] });
  const liq = prep.dato && prep.dato.id;
  ok(prep.ok && prep.dato.ciclo === 'preparada' && Number(prep.dato.netoUsd) === 24.9, 'Finanzas prepara la corrida con exactamente los pedidos mostrados', prep.texto);
  const prep2 = await rpc('rym_ejecutar_liquidacion', { p_sesion: fin, p_seller: 'SEL-014', p_pedidos: ['RM-2026-00415'] });
  ok(!prep2.ok && /No hay pedidos elegibles/.test(prep2.texto), 'un pedido en una corrida no entra en otra', prep2.texto);
  const ap0 = await rpc('rym_liquidacion_aprobar', { p_sesion: fin, p_id: liq });
  const ap1 = await rpc('rym_liquidacion_aprobar', { p_sesion: s.seller, p_id: liq });
  const apDemo = await rpc('rym_liquidacion_aprobar', { p_sesion: s.superadmin, p_id: liq });
  const pg0 = await rpc('rym_liquidacion_pagar', { p_sesion: fin, p_id: liq, p_referencia: 'TRF-123456', p_comprobante: null });
  const ap2 = await rpc('rym_liquidacion_aprobar', { p_sesion: fin2, p_id: liq });
  ok(!ap0.ok && /otra persona/.test(ap0.texto) && !ap1.ok && !apDemo.ok && /cuentas de prueba/.test(apDemo.texto) && !pg0.ok && /aprobada/.test(pg0.texto) &&
     ap2.ok && ap2.dato.ciclo === 'aprobada',
    'la corrida la aprueba otra persona real (no quien la preparó ni una cuenta de prueba) y no se paga sin aprobar', [ap0.texto, apDemo.texto, pg0.texto].join(' | '));
  const lote = await rpc('rym_liquidaciones_lote', { p_sesion: s.finanzas, p_ids: [liq] });
  ok(lote.ok && lote.dato.length === 1 && lote.dato[0].cuenta.numero === num14 && lote.dato[0].cuenta.ficticia === true &&
     Number(lote.dato[0].monto_usd) === 24.9,
    'el lote para el banco trae la cuenta del seller (marcada ficticia si es de la semilla) y el monto en dólares', lote.texto.slice(0, 200));
  const pg1 = await rpc('rym_liquidacion_pagar', { p_sesion: fin, p_id: liq, p_referencia: 'x', p_comprobante: null });
  const tasaHoy = Number((await cargar(null)).config.tasa);
  const pg2 = await rpc('rym_liquidacion_pagar', { p_sesion: fin, p_id: liq, p_referencia: 'TRF-123456', p_comprobante: null });
  const vs = await cargar(s.seller);
  const lq = vs.liquidaciones.find((l) => l.id === liq);
  const p415 = vs.pedidos.find((p) => p.id === 'RM-2026-00415');
  ok(!pg1.ok && pg2.ok && lq && lq.ciclo === 'pagada' && lq.estado === 'pagada' && tasaHoy === 1 && Number(lq.tasa_pago) === 1 &&
     cerca(lq.neto_bs, 24.9) && Number(lq.diferencial_bs) === 0 &&
     lq.referencia_pago === 'TRF-123456' && lq.cuenta.oculta === true && lq.cuenta.numero.slice(-4) === num14.slice(-4) && lq.cuenta.numero !== num14 &&
     p415.liquidacion === 'liquidado',
    'pagar: en dólares (sin diferencial cambiario), con la cuenta usada (enmascarada en la corrida) y la referencia; el seller lo ve', pg2.texto);
  ok(psql(`select string_agg(evento, ',' order by id) from rym.asientos where referencia = '${liq}'`) === 'comision,liquidacion' &&
     psql(`select count(*) from rym.asientos a join rym.asiento_lineas l on l.asiento_id = a.id where a.referencia = '${liq}' and l.cuenta = 'banco:VES'`) === '0',
    'la liquidación deja sus asientos: comisión y liquidación (pagada desde la cuenta en dólares; sin diferencial cambiario)');
  ok(psql(`select count(*) from rym.salida s join rym.usuarios u on u.id = s.usuario_id where s.plantilla = 'liquidacion_pagada' and u.email = 'propietario@demo.ricoymas'`) !== '0',
    'el seller recibe «liquidación pagada» en la bandeja de salida');
  /* retención, ajustes, anulación y calendario */
  const retDemo = await rpc('rym_retencion_seller', { p_sesion: s.finanzas, p_seller: 'SEL-014', p_retener: true, p_motivo: 'La demo retiene' });
  const ret = await rpc('rym_retencion_seller', { p_sesion: fin, p_seller: 'SEL-014', p_retener: true, p_motivo: 'Revisión de reclamos' });
  /* (RM-2026-00428 es de SEL-014, un comercio real en esta suite: su disputa la resuelve una cuenta real) */
  const rd = await rpc('rym_resolver_disputa', { p_sesion: s.admin, p_id: 'DSP-0098', p_decision: 'liberar', p_nota: null });
  if (!rd.ok) process.stdout.write(rojo('  (la disputa DSP-0098 no se resolvió: ' + rd.texto.slice(0, 160) + ')') + '\n');
  /* (Comunicación retiene los fondos mientras el comprador puede apelar: se simula que venció ese plazo) */
  psql(`do $$ begin if to_regprocedure('rym_privado.tarea_comunicacion()') is not null then
          update rym.disputa_casos set resuelta_en = now() - interval '6 days' where disputa_id = 'DSP-0098';
          perform rym_privado.tarea_comunicacion(); end if; end $$`);
  const prR = await rpc('rym_ejecutar_liquidacion', { p_sesion: fin, p_seller: 'SEL-014', p_pedidos: ['RM-2026-00428'] });
  const lib = await rpc('rym_retencion_seller', { p_sesion: fin, p_seller: 'SEL-014', p_retener: false, p_motivo: 'Revisión terminada' });
  ok(!retDemo.ok && /cuentas de prueba/.test(retDemo.texto) && ret.ok && !prR.ok && /retenidos/.test(prR.texto) && lib.ok,
    'un seller retenido no se liquida hasta levantar la retención (la retención de un comercio real, solo con una cuenta real)', prR.texto);
  const ajDemo = await rpc('rym_ajuste_seller', { p_sesion: s.finanzas, p_seller: 'SEL-014', p_monto_usd: 90000, p_motivo: 'Ajuste inventado por la demo' });
  const ajDemo9 = await rpc('rym_ajuste_seller', { p_sesion: s.finanzas, p_seller: 'SEL-009', p_monto_usd: 1, p_motivo: 'Práctica en el comercio de la demo' });
  const aj = await rpc('rym_ajuste_seller', { p_sesion: fin, p_seller: 'SEL-014', p_monto_usd: -2, p_motivo: 'Guía reimpresa a cargo del comercio' });
  const ajMal = await rpc('rym_ajuste_seller', { p_sesion: fin, p_seller: 'SEL-014', p_monto_usd: 5, p_motivo: '' });
  ok(!ajDemo.ok && /cuentas de prueba/.test(ajDemo.texto) && ajDemo9.ok && aj.ok && !ajMal.ok,
    'los ajustes a un comercio real exigen una cuenta real; en el comercio de la demo las cuentas de prueba practican', ajDemo.texto);
  const pr3 = await rpc('rym_ejecutar_liquidacion', { p_sesion: fin2, p_seller: 'SEL-014', p_pedidos: ['RM-2026-00428'] });
  const liq3 = pr3.dato && pr3.dato.id;
  const ap3 = await rpc('rym_liquidacion_aprobar', { p_sesion: fin, p_id: liq3 });
  ok(pr3.ok && Number(pr3.dato.netoUsd) === redondo(140 + 5 - 14 - 0.6 - 2) && !ap3.ok && /registraste un ajuste/.test(ap3.texto),
    'los ajustes manuales entran en la corrida siguiente y quien los registró no la aprueba (segunda firma del ajuste)', [pr3.texto, ap3.texto].join(' | '));
  const an = await rpc('rym_liquidacion_anular', { p_sesion: fin, p_id: liq3, p_motivo: 'Se preparó por error' });
  const corr2 = (await rpc('rym_liquidaciones_corridas', { p_sesion: fin })).dato;
  const s14b = corr2.por_preparar.find((x) => x.seller_id === 'SEL-014');
  ok(an.ok && s14b && s14b.pedidos.some((p) => p.id === 'RM-2026-00428') && Number(s14b.ajustes) === -2,
    'anular una corrida devuelve sus pedidos y ajustes a la siguiente', an.texto);
  const aj5 = await rpc('rym_ajuste_seller', { p_sesion: fin, p_seller: 'SEL-014', p_monto_usd: 5000, p_motivo: 'Bonificación especial (prueba)' });
  const cal = JSON.parse(psql(`select rym_privado.tarea_liquidaciones()`));
  const curso = (await rpc('rym_liquidaciones_corridas', { p_sesion: fin })).dato.en_curso;
  const liqCal = curso.find((l) => l.seller_id === 'SEL-014' && l.ciclo === 'preparada');
  ok(aj5.ok && cal.preparadas.length >= 1 && liqCal && liqCal.eventos.some((e) => e.accion === 'preparar' && e.actor === 'Sistema') &&
     Number(liqCal.ajustes_usd) === 4998 && liqCal.ajuste_mio === true,
    'el calendario semanal prepara las corridas (con los ajustes pendientes) de los sellers con fondos elegibles', JSON.stringify(cal));
  const apCalA = await rpc('rym_liquidacion_aprobar', { p_sesion: fin, p_id: liqCal.id });
  const apCalB = await rpc('rym_liquidacion_aprobar', { p_sesion: fin2, p_id: liqCal.id });
  const pgCalB = await rpc('rym_liquidacion_pagar', { p_sesion: fin2, p_id: liqCal.id, p_referencia: 'TRF-777', p_comprobante: null });
  const flCal = await rpc('rym_liquidacion_fallar', { p_sesion: fin, p_id: liqCal.id, p_motivo: 'El banco devolvió la transferencia' });
  const pgCalA = await rpc('rym_liquidacion_pagar', { p_sesion: fin, p_id: liqCal.id, p_referencia: 'TRF-778', p_comprobante: null });
  ok(!apCalA.ok && /registraste un ajuste/.test(apCalA.texto) && apCalB.ok && !pgCalB.ok && /la paga otra persona/.test(pgCalB.texto) &&
     flCal.ok && flCal.dato.ciclo === 'fallida' && pgCalA.ok && pgCalA.dato.ciclo === 'pagada',
    'en la corrida del calendario siempre intervienen dos personas: no la aprueba quien hizo un ajuste ni la paga quien la aprobó', [apCalA.texto, pgCalB.texto].join(' | '));

  /* ================= Libro mayor, cierre, panel y exportaciones ================= */
  const lm = await rpc('rym_libro_mayor', { p_sesion: s.finanzas, p_desde: null, p_hasta: null });
  ok(lm.ok && Number(lm.dato.totales.debe) === Number(lm.dato.totales.haber) && Number(lm.dato.totales.debe) > 0 &&
     lm.dato.cuentas.some((c) => c.cuenta === 'ingreso_comision') && lm.dato.sellers.some((x) => x.seller_id === 'SEL-014'),
    'el libro mayor cuadra (debe = haber) con saldos por cuenta y por seller', JSON.stringify(lm.dato && lm.dato.totales));
  ok(!(await rpc('rym_libro_mayor', { p_sesion: s.seller, p_desde: null, p_hasta: null })).ok, 'el seller no ve el libro mayor');
  const ci = JSON.parse(psql(`select rym_privado.tarea_cierre_diario(rym_privado.hoy_cuba())`));
  ok(ci.cuadra === true && ci.asientos > 0 && ci.movimientos_purgados === 0, 'el cierre diario suma el día y cuadra', JSON.stringify(ci));
  psql(`insert into rym.movimientos_banco (importacion_id, banco, fecha, referencia, ref_numero, monto, descripcion, huella, estado)
        select min(id), 'banesco', current_date - 450, '1', '1', 1, 'VIEJO IGNORADO', 'viejo-ignorado', 'ignorado' from rym.importaciones_banco`);
  const ci2 = JSON.parse(psql(`select rym_privado.tarea_cierre_diario(rym_privado.hoy_cuba())`));
  ok(ci2.movimientos_purgados === 1, 'el cierre borra los movimientos ignorados de más de 400 días (la importación ya no admite esas fechas)', JSON.stringify(ci2));
  let inmutable = '';
  try { psql(`update rym.asientos set descripcion = 'cambio' where id = (select min(id) from rym.asientos)`); } catch (e) { inmutable = e.message; }
  ok(/solo admite asientos nuevos/.test(inmutable), 'el libro mayor no se edita: un error se corrige con otro asiento', inmutable);
  const rs = await rpc('rym_finanzas_resumen', { p_sesion: s.finanzas, p_desde: null, p_hasta: null });
  ok(rs.ok && rs.dato.cobrado.n >= 3 && rs.dato.reembolsos.n >= 1 && rs.dato.excepciones === 50 && 'retenido' in rs.dato && 'congelado' in rs.dato &&
     rs.dato.por_liquidar && rs.dato.tasa, 'el panel financiero: cobrado, por verificar, retenido, congelado, por liquidar, reembolsos y excepciones',
    rs.texto.slice(0, 200));
  ok(!(await rpc('rym_finanzas_resumen', { p_sesion: s.ops, p_desde: null, p_hasta: null })).ok, 'operaciones no ve el panel financiero');
  let exportOk = true;
  for (const tipo of ['pagos', 'conciliaciones', 'liquidaciones', 'comisiones', 'reembolsos', 'libro_ventas', 'asientos']) {
    const ex = await rpc('rym_finanzas_exportar', { p_sesion: s.finanzas, p_tipo: tipo, p_desde: null, p_hasta: null });
    if (!ex.ok || !Array.isArray(ex.dato.columnas) || !Array.isArray(ex.dato.filas)) { exportOk = false; console.log(tipo, ex.texto.slice(0, 200)); }
  }
  ok(exportOk, 'las exportaciones por período (pagos, conciliaciones, liquidaciones, comisiones, reembolsos, libro de ventas y asientos)');
  const lvDemo = await rpc('rym_finanzas_exportar', { p_sesion: s.finanzas, p_tipo: 'libro_ventas', p_desde: null, p_hasta: null });
  const lvF = await rpc('rym_finanzas_exportar', { p_sesion: fin, p_tipo: 'libro_ventas', p_desde: null, p_hasta: null });
  const lvS = await rpc('rym_finanzas_exportar', { p_sesion: s.sellerReal, p_tipo: 'libro_ventas', p_desde: null, p_hasta: null });
  const exS = await rpc('rym_finanzas_exportar', { p_sesion: s.seller, p_tipo: 'pagos', p_desde: null, p_hasta: null });
  const filaFiscal = lvF.dato.filas.find((f) => f[1] === peds1[1]);
  const filaDemo = lvDemo.dato.filas.find((f) => f[1] === peds1[1]);
  const nombre14 = psql(`select nombre from rym.sellers where id = 'SEL-014'`);
  ok(lvS.ok && lvS.dato.filas.length > 0 && lvS.dato.filas.every((f) => f[3] === nombre14) && lvF.dato.filas.length > lvS.dato.filas.length && !exS.ok &&
     filaFiscal && filaFiscal[5] === '85010112345' && filaFiscal[6] === 'Prueba Fiscal' && filaDemo && filaDemo[5] === 'oculto' && !/Prueba/.test(filaDemo[6]),
    'el libro de ventas (con los datos fiscales del pago) lo exporta Finanzas completo, el seller solo el suyo, y a una cuenta de prueba los de personas reales llegan ocultos', exS.texto);
  const ec = await rpc('rym_seller_estado_cuenta', { p_sesion: s.seller, p_desde: '2026-01-01', p_hasta: null });
  const lm2 = await rpc('rym_libro_mayor', { p_sesion: fin, p_desde: null, p_hasta: null });
  ok(ec.ok && ec.dato.movimientos.length > 0 && Number(ec.dato.saldo_final) === Number(lm2.dato.sellers.find((x) => x.seller_id === 'SEL-014').por_pagar) &&
     ec.dato.comercio.rif === rif14,
    'el estado de cuenta del seller coincide con su saldo en el libro mayor', ec.texto.slice(0, 200));
  ok(!(await rpc('rym_seller_estado_cuenta', { p_sesion: s.operador, p_desde: null, p_hasta: null })).ok, 'el operador no ve el estado de cuenta');

  /* ================= Recibo ================= */
  const rc1 = await rpc('rym_pedido_recibo', { p_sesion: c1, p_id: peds1[1] });
  const rc2 = await rpc('rym_pedido_recibo', { p_sesion: c2, p_id: peds1[1] });
  const sellerDe = (await pedido(c1, peds1[1])).seller_id;
  const rc3 = await rpc('rym_pedido_recibo', { p_sesion: sellerDe === 'SEL-014' ? s.seller : s.finanzas, p_id: peds1[1] });
  const rc3r = await rpc('rym_pedido_recibo', { p_sesion: sellerDe === 'SEL-014' ? s.sellerReal : fin, p_id: peds1[1] });
  const rc4 = await rpc('rym_pedido_recibo', { p_sesion: s.seller, p_id: 'RM-2026-00433' });
  ok(rc1.ok && /no fiscal/.test(rc1.dato.aviso) && rc1.dato.comprador.documento === '85010112345' && rc1.dato.comercio.rif && Number(rc1.dato.montos.iva) === 0 &&
     !rc2.ok && rc3.ok && rc3.dato.comprador.oculto === true && rc3.dato.comprador.documento == null && rc3r.ok && rc3r.dato.comprador.documento === '85010112345' && !rc4.ok,
    'el recibo (no fiscal) con desglose: lo ve su comprador, el seller del pedido pagado (con los datos para su factura) y Finanzas; a una cuenta de prueba, sin los datos de la persona real',
    rc1.texto.slice(0, 200));

  /* ================= Topes ================= */
  const c9 = await compradorNuevo('topes');
  let tope = null;
  for (let i = 0; i < 6; i++) {
    await carrito(c9, [['SKU-TEC-0450', 1]]);
    const r = await checkout(c9, { metodo: 'zelle' });
    if (!r.ok) { tope = { i, texto: r.texto }; break; }
  }
  ok(tope && tope.i === 5 && /5 pagos por verificar/.test(tope.texto), 'el tope de 5 pagos por verificar se conserva sobre la entidad pago', JSON.stringify(tope));

  /* ================= Cuentas de prueba frente a datos reales ================= */
  const cola = await rpc('rym_pagos_cola', { p_sesion: s.finanzas, p_filtro: 'verificados' });
  const colaReal = await rpc('rym_pagos_cola', { p_sesion: fin, p_filtro: 'verificados' });
  const g1 = cola.dato.find((g) => g.id === pago1);
  const g1r = colaReal.dato.find((g) => g.id === pago1);
  ok(g1 && JSON.stringify(g1.pagador) === '{}' && /oculta/.test(g1.comprador) && g1r && g1r.pagador.correo === 'pagador@correo.test' && g1r.bloqueado === false,
    'una cuenta de prueba de Finanzas no ve los datos del pagador ni el nombre de un comprador real (una cuenta real sí)');
  const pedTm = (await cargar(s.finanzas)).pedidos.find((p) => p.id === peds1[1]);
  ok(pedTm && !('fiscal' in pedTm), 'la lectura general (rym_cargar) ya no entrega datos fiscales del comprador');

  /* ================= Contratos internos ================= */
  for (const fn of ['crear_reembolso', 'crear_reembolso_interno', 'checkout_calcular', 'verificar_pago', 'pago_ajustar_creditos', 'reembolso_acreditar',
    'exigir_si_real', 'tarea_tasa', 'tarea_pagos', 'tarea_liquidaciones', 'tarea_cierre_diario', 'asentar', 'sembrar_ext_pagos', 'registrar_tasa']) {
    const r = await rpc(fn, {});
    ok(!r.ok, `la función interna ${fn} no se invoca desde la API`, `${r.status}`);
  }

  /* ================= Reinicio ================= */
  /* el seller real de pruebas se retira del comercio de la demo (sin su
     cuenta, aunque inactiva, SEL-014 sigue siendo real para Pagos): las
     suites siguientes lo usan con sus cuentas de prueba */
  psql(`update rym.usuarios set seller_id = null, rol = 'comprador', activo = false where email = '${REALES.sellerReal.email}'`);
  const r9 = await R.reiniciar(rpc, s.superadmin);
  const cola9 = await rpc('rym_pagos_cola', { p_sesion: s.finanzas, p_filtro: 'por_verificar' });
  const lm9 = await rpc('rym_libro_mayor', { p_sesion: s.finanzas, p_desde: '2026-01-01', p_hasta: null });
  ok(r9.ok && cola9.dato.length === 1 && cola9.dato[0].pedidos[0].id === 'RM-2026-00433' &&
     Number(lm9.dato.totales.debe) === Number(lm9.dato.totales.haber) && lm9.dato.asientos.length === 12 &&
     psql(`select count(*) from rym.reembolso_destinos`) === '0' && psql(`select bool_and(ficticia) from rym.cuentas_liquidacion`) === 't',
    'el reinicio deja los pagos y el libro mayor de la semilla (cuadrados) y solo las cuentas ficticias', cola9.texto.slice(0, 160));
  ok(Number((await cargar(null)).config.tasa) === 1, 'la base de pruebas sigue con la tasa fija en 1');

  console.log('');
  if (fallos) { console.log(rojo(`FALLOS: ${fallos}`)); process.exit(1); }
  console.log(verde('✓ Pagos y finanzas verificados por la API: checkout, pagos, crédito, conciliación, reembolsos, liquidaciones, libro mayor y privacidad.'));
})().catch((e) => {
  console.error(rojo(e.stack || e.message));
  /* si la suite se corta, el seller real de pruebas no se queda en SEL-014 (las suites siguientes lo usan con sus
     cuentas de prueba) */
  if (BD) try {
    psql(`update rym.usuarios set seller_id = null, rol = 'comprador', activo = false where email = '${REALES.sellerReal.email}';`);
  } catch (e2) { }
  process.exit(1);
});
