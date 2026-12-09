/**
 * Reinicio de la demo para las pruebas (rym_reiniciar_demo).
 *
 * Desde la revisión de la integración de la ola 1, si hay datos de personas
 * o comercios reales (pedidos, pagos, saldo a favor, productos, expedientes,
 * cuentas de liquidación…: los que crean las suites con RYM_PGDATABASE), el
 * reinicio no lo puede pedir una cuenta de prueba: lo pide una cuenta real
 * de superadministración con sesión elevada, que acepta borrarlos.
 * reiniciar() lo intenta con la sesión de prueba y, si el servidor lo
 * rechaza por eso, con:
 *   · RYM_PGDATABASE (solo en local): una cuenta real de pruebas
 *     (reinicio-pruebas@rym-local.test) que crea por SQL con la 2FA activa
 *     y la sesión elevada, y que vuelve a desactivar al terminar;
 *   · RYM_SUPERADMIN=correo:contraseña:CLAVE_MANUAL: esa cuenta (con su 2FA).
 * Sin ninguna de las dos devuelve el rechazo tal cual.
 *
 *   const R = require('./reinicio-comun');
 *   const r = await R.reiniciar(rpc, sesionDemo);   // { ok, texto, real }
 *   const r2 = await R.reiniciarSinSesion();          // abre la sesión demo (arnés del navegador)
 *
 * `rpc(nombre, params)` es la función de cada suite: { ok, status, texto, dato }.
 */
const { spawnSync } = require('child_process');

const CORREO = 'reinicio-pruebas@rym-local.test';
const RECHAZO = /datos de personas o comercios reales/;

function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', process.env.RYM_PGDATABASE, '-X', '-At', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}

/* La cuenta real de pruebas, activa, con la 2FA y una sesión elevada. */
function sesionRealLocal() {
  const lit = "'" + CORREO + "'";
  return psql(`insert into rym.usuarios (email, clave_hash, nombre, rol)
                 values (${lit}, extensions.crypt(encode(extensions.gen_random_bytes(18), 'hex'), extensions.gen_salt('bf', 4)),
                         'Reinicio de las Pruebas', 'superadmin')
                 on conflict (email) do update set rol = 'superadmin', seller_id = null, activo = true, bloqueado = false;
               insert into rym.usuarios_2fa (usuario_id, secreto, activo, activado)
                 select id, rym_privado.cifrar_2fa(extensions.gen_random_bytes(20)), true, now() from rym.usuarios where email = ${lit}
                 on conflict (usuario_id) do update set activo = true;
               select rym_privado.abrir_sesion(id) from rym.usuarios where email = ${lit};
               update rym.sesiones set elevada_hasta = now() + interval '10 minutes'
                 where usuario_id = (select id from rym.usuarios where email = ${lit});`)
    .split('\n').map((l) => l.trim()).find((l) => /^[0-9a-f]{64}$/.test(l));
}
function retirarRealLocal() {
  psql(`delete from rym.sesiones where usuario_id = (select id from rym.usuarios where email = '${CORREO}');
        update rym.usuarios set activo = false where email = '${CORREO}';`);
}

/* En el proyecto compartido la base a veces cancela el reinicio por tiempo
   (57014: 3 s para la API, y un checkpoint o las tareas de cada minuto de
   todas las apps lo frenan) o por un bloqueo mutuo (40P01). La transacción
   entera se deshace, así que se repite, hasta dos veces, como el cliente
   (assets/js/rym-remoto.js). */
async function pedirReinicio(rpc, sesion) {
  for (let intento = 0; ; intento++) {
    const r = await rpc('rym_reiniciar_demo', { p_sesion: sesion });
    if (r.ok || intento >= 2 || !/"code":"(57014|40P01)"/.test(r.texto || '')) return r;
    await new Promise((ok) => setTimeout(ok, 1500 * (intento + 1)));
  }
}

async function reiniciar(rpc, sesionDemo) {
  const r = await pedirReinicio(rpc, sesionDemo);
  if (r.ok || !RECHAZO.test(r.texto || '')) return Object.assign({ real: false }, r);
  if (process.env.RYM_PGDATABASE) {
    const ses = sesionRealLocal();
    try {
      const r2 = await pedirReinicio(rpc, ses);
      return Object.assign({ real: true }, r2);
    } finally {
      retirarRealLocal();
    }
  }
  if (process.env.RYM_SUPERADMIN) {
    const C = require('./cuentas-comun');
    const real = C.superadminDelEntorno();
    const { sesion } = await C.cuentaElevada(rpc, real.email, real.clave, real.secreto);
    const r2 = await pedirReinicio(rpc, sesion);
    return Object.assign({ real: true }, r2);
  }
  return Object.assign({ real: false }, r);
}

/* Para el arnés del navegador: con RYM_SUPABASE_URL y RYM_SUPABASE_KEY. */
function rpcDelEntorno() {
  const url = (process.env.RYM_SUPABASE_URL || '').replace(/\/+$/, '');
  const clave = process.env.RYM_SUPABASE_KEY;
  return async function rpc(fn, args) {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST',
      headers: { apikey: clave, authorization: 'Bearer ' + clave, 'content-type': 'application/json' }, body: JSON.stringify(args || {}) });
    const texto = await r.text();
    let dato = null;
    try { dato = JSON.parse(texto); } catch (e) { }
    return { ok: r.ok, status: r.status, texto, dato };
  };
}
/* Las suites que registran cuentas (para el servidor son personas reales)
   no se corren contra un backend compartido sin una cuenta real de
   superadministración: sus pedidos y pagos dejan el reinicio de la demo
   bloqueado para las cuentas de prueba, y sus cuentas quedan en la base con
   la contraseña publicada en este repo. Pasó el 8/12/2026 y hubo que
   limpiarlo con una migración (20261208130000_rym_limpiar_pruebas_nube).
   Contra el Supabase local (o sin backend) no exige nada. */
const LOCALHOST = /\/\/(localhost|127\.0\.0\.1)[:/]/;
function enNubeSinReal() {
  const url = process.env.RYM_SUPABASE_URL || '';
  return !!url && !LOCALHOST.test(url) && !process.env.RYM_SUPERADMIN;
}
function exigirRealEnNube(suite) {
  if (!enNubeSinReal()) return;
  console.error(suite + ' registra cuentas que para el servidor son personas reales: contra la nube necesita ' +
    'RYM_SUPERADMIN=correo:contraseña:CLAVE_MANUAL (una cuenta real de superadministración con su 2FA). ' +
    'Sin ella, córrela contra el Supabase local (tools/supabase-local/levantar.sh).');
  process.exit(2);
}

async function reiniciarSinSesion() {
  const rpc = rpcDelEntorno();
  const a = await rpc('rym_acceder', { p_email: 'superadmin@demo.ricoymas', p_clave: 'demo1234' });
  if (!a.ok || !a.dato || !a.dato.sesion) return Object.assign({ real: false }, a);
  return reiniciar(rpc, a.dato.sesion);
}

module.exports = { reiniciar, reiniciarSinSesion, RECHAZO, enNubeSinReal, exigirRealEnNube };
