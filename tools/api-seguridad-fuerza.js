#!/usr/bin/env node
/**
 * Seguridad, punto 9 de docs/SEGURIDAD.md: fuerza bruta contra la contraseña y el código de la
 * verificación en dos pasos, con cuentas reales de prueba registradas en la base local.
 *
 *   RYM_PGDATABASE=… RYM_SUPABASE_URL=http://127.0.0.1:… RYM_SUPABASE_KEY=… node tools/api-seguridad-fuerza.js
 *
 *   · tras 8 contraseñas incorrectas, ni la correcta entra (desde esa red, 15 minutos);
 *   · 30 contraseñas incorrectas a la vez no pasan el tope: quedan anotadas como mucho 8;
 *   · 30 códigos incorrectos a la vez no pasan el tope de 10 por cuenta;
 *   · con 20 códigos fallidos en las últimas 24 horas, ni el código correcto sirve (techo diario);
 *   · con 200 contraseñas fallidas en 24 horas desde redes desconocidas, ni la correcta entra desde
 *     otra red desconocida (techo diario por cuenta).
 * Cada prueba usa una red propia de 127.0.0.0/8 (la pasarela local toma la red de la conexión), así
 * los topes por red de una no tocan a las demás. Solo contra el backend local.
 */
const http = require('http');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const C2 = require('./cuentas-comun');

const URL_BASE = (process.env.RYM_SUPABASE_URL || '').replace(/\/+$/, '');
const CLAVE = process.env.RYM_SUPABASE_KEY;
if (!URL_BASE || !CLAVE) { console.error('Faltan RYM_SUPABASE_URL y RYM_SUPABASE_KEY'); process.exit(2); }
const BD = process.env.RYM_PGDATABASE || '';
const LOCAL = /\/\/(localhost|127\.0\.0\.1)[:/]/.test(URL_BASE);

const verde = (s) => `\x1b[32m${s}\x1b[0m`;
const rojo = (s) => `\x1b[31m${s}\x1b[0m`;
const amarillo = (s) => `\x1b[33m${s}\x1b[0m`;

/* Una red nueva por prueba: 127.x.y.z al azar (todas son de esta máquina). */
const red = () => `127.${1 + crypto.randomInt(250)}.${crypto.randomInt(250)}.${1 + crypto.randomInt(250)}`;
function rpcDesde(ip, fn, args) {
  const u = new URL(`${URL_BASE}/rest/v1/rpc/${fn}`);
  const cuerpo = JSON.stringify(args || {});
  return new Promise((ok) => {
    const r = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: 'POST', localAddress: ip,
      headers: { apikey: CLAVE, authorization: 'Bearer ' + CLAVE, 'content-type': 'application/json',
        'content-length': Buffer.byteLength(cuerpo) } }, (res) => {
      let texto = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { texto += c; });
      res.on('end', () => {
        let dato = null;
        try { dato = JSON.parse(texto); } catch (e) { }
        ok({ ok: res.statusCode < 300 && !(dato && dato.error), status: res.statusCode, texto, dato });
      });
    });
    r.on('error', (e) => ok({ ok: false, status: 0, texto: e.message, dato: null }));
    r.end(cuerpo);
  });
}
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}
const lit = (v) => "'" + String(v).replace(/'/g, "''") + "'";
const MARCA = Date.now().toString(36);

(async () => {
  if (!LOCAL || !BD) {
    console.log(amarillo('– fuerza bruta: omitida (solo con la base local: RYM_PGDATABASE y el backend en localhost)'));
    process.exit(0);
  }
  let fallos = 0;
  const ok = (cond, texto, detalle) => {
    if (cond) process.stdout.write(verde('✓ ') + texto + '\n');
    else { fallos++; process.stdout.write(rojo('✗ ') + texto + (detalle ? rojo('  → ' + String(detalle).slice(0, 300)) : '') + '\n'); }
  };
  const version = ((await rpcDesde(red(), 'rym_ajustes_publicos', {})).dato || {}).terminos_version;
  /* Una cuenta real nueva (registro de verdad), desde su propia red. */
  async function cuenta(nombre) {
    const email = `${nombre}-${MARCA}@seguridad-local.test`;
    const clave = 'clave-' + crypto.randomBytes(6).toString('hex');
    const r = await rpcDesde(red(), 'rym_registrar', { p_email: email, p_clave: clave, p_nombre: 'Prueba Fuerza',
      p_telefono: null, p_terminos: version });
    if (!r.ok || !r.dato || !r.dato.sesion) throw new Error('registro: ' + r.texto);
    return { email, clave, sesion: r.dato.sesion, id: psql(`select id from rym.usuarios where email = ${lit(email)}`) };
  }
  const fallidos = (email) => Number(psql(`select count(*) from rym.intentos_acceso where email = ${lit(email)} and not exito`));

  /* ===== La contraseña ===== */
  const a = await cuenta('acceso');
  const ipA = red();
  for (let i = 0; i < 8; i++) await rpcDesde(ipA, 'rym_acceder', { p_email: a.email, p_clave: 'incorrecta-' + i });
  const buena = await rpcDesde(ipA, 'rym_acceder', { p_email: a.email, p_clave: a.clave });
  ok(!buena.ok && /Demasiados intentos fallidos/.test(buena.texto), 'tras 8 contraseñas incorrectas, ni la correcta entra desde esa red', buena.texto);

  const b = await cuenta('paralelo');
  const ipB = red();
  await Promise.all(Array.from({ length: 30 }, (_, i) => rpcDesde(ipB, 'rym_acceder', { p_email: b.email, p_clave: 'mala-' + i })));
  const nB = fallidos(b.email);
  ok(nB <= 8, '30 contraseñas incorrectas a la vez no pasan el tope (quedan anotadas como mucho 8)', `anotadas: ${nB}`);

  const c = await cuenta('diario');
  psql(`insert into rym.intentos_acceso (tipo, email, ip, exito, fecha)
        select 'acceso', ${lit(c.email)}, '10.9.' || (g % 200) || '.' || (g / 200), false, now() - (g * interval '5 minutes') - interval '20 minutes'
        from generate_series(1, 200) g`);
  const diario = await rpcDesde(red(), 'rym_acceder', { p_email: c.email, p_clave: c.clave });
  ok(!diario.ok && /hoy/.test(diario.texto), 'con 200 contraseñas fallidas en 24 horas, ni la correcta entra desde una red desconocida', diario.texto);
  const conocida = psql(`select red from rym.redes_conocidas where email = ${lit(c.email)} limit 1`);
  const desdeLaSuya = conocida ? await rpcDesde(conocida, 'rym_acceder', { p_email: c.email, p_clave: c.clave }) : { ok: false, texto: 'sin red conocida' };
  ok(desdeLaSuya.ok, 'pero su dueño sí entra desde la red desde la que se registró', desdeLaSuya.texto);

  /* ===== El código de la verificación en dos pasos ===== */
  const d = await cuenta('codigos');
  const rpcLocal = (fn, args) => rpcDesde('127.0.0.1', fn, args);
  const { secreto } = await C2.activar2fa(rpcLocal, d.sesion, d.clave);
  const malo = (n) => String((Number(C2.totp(secreto, 0)) + 1 + n) % 1000000).padStart(6, '0');
  const ipD = red();
  await Promise.all(Array.from({ length: 30 }, (_, i) => rpcDesde(ipD, 'rym_elevar', { p_sesion: d.sesion, p_codigo: malo(i) })));
  const nD = Number(psql(`select count(*) from rym.intentos_seguridad where tipo = '2fa' and clave = ${lit(d.id)} and not exito`));
  ok(nD <= 10, '30 códigos incorrectos a la vez no pasan el tope de 10 por cuenta', `anotados: ${nD}`);

  const e = await cuenta('codigos-dia');
  const s2 = await C2.activar2fa(rpcLocal, e.sesion, e.clave);
  psql(`insert into rym.intentos_seguridad (tipo, clave, red, exito, fecha)
        select '2fa', ${lit(e.id)}, '10.8.0.' || g, false, now() - (g * interval '50 minutes')
        from generate_series(1, 20) g`);
  /* (un código válido de verdad: de un intervalo que la activación no gastó) */
  await C2.esperarPaso(Number(psql(`select coalesce(ultimo_paso, 0) from rym.usuarios_2fa where usuario_id = ${lit(e.id)}`)));
  const correcto = await rpcDesde(red(), 'rym_elevar', { p_sesion: e.sesion, p_codigo: C2.totp(s2.secreto, 0) });
  ok(!correcto.ok && /24 horas/.test(correcto.texto), 'con 20 códigos fallidos en 24 horas, ni el código correcto sirve', correcto.texto);
  const respaldo = await rpcDesde(red(), 'rym_elevar', { p_sesion: e.sesion, p_codigo: s2.respaldo[0] });
  ok(!respaldo.ok && /24 horas/.test(respaldo.texto), 'ni un código de respaldo', respaldo.texto);

  console.log(fallos ? rojo(`\n${fallos} fallo(s)`) : verde('\nTodo en verde'));
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(rojo('Error: ' + (e.stack || e.message))); process.exit(1); });
