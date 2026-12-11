#!/usr/bin/env node
/**
 * Seguridad, punto 15 de docs/SEGURIDAD.md: registro y alertas, en la base local.
 *
 *   RYM_PGDATABASE=… RYM_SUPABASE_URL=http://127.0.0.1:… RYM_SUPABASE_KEY=… node tools/api-seguridad-alertas.js
 *
 * Simula en la base una ráfaga de contraseñas incorrectas a una cuenta real, otra desde una misma
 * conexión, códigos 2FA incorrectos y un cambio de rol hecho por un superadministrador real; corre la
 * tarea rym_privado.tarea_alertas_seguridad() (la que pg_cron corre cada 10 minutos) y comprueba que:
 *   · cada anomalía deja una alerta, un aviso en la campana de superadministración y un correo en la
 *     bandeja de salida a cada superadministrador real;
 *   · el dueño de la cuenta atacada recibe su aviso;
 *   · correrla otra vez no repite nada;
 *   · la tarea está en el catálogo con su trabajo «rym-alertas-seguridad»;
 *   · la sesión elevada y las exportaciones de Finanzas quedan en la auditoría.
 * Solo contra el backend local. Reinicia la demo al empezar y al terminar.
 */
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const R = require('./reinicio-comun');
const C2 = require('./cuentas-comun');

const URL_BASE = (process.env.RYM_SUPABASE_URL || '').replace(/\/+$/, '');
const CLAVE = process.env.RYM_SUPABASE_KEY;
if (!URL_BASE || !CLAVE) { console.error('Faltan RYM_SUPABASE_URL y RYM_SUPABASE_KEY'); process.exit(2); }
const BD = process.env.RYM_PGDATABASE || '';
const LOCAL = /\/\/(localhost|127\.0\.0\.1)[:/]/.test(URL_BASE);

const verde = (s) => `\x1b[32m${s}\x1b[0m`;
const rojo = (s) => `\x1b[31m${s}\x1b[0m`;
const amarillo = (s) => `\x1b[33m${s}\x1b[0m`;
const CAB = { apikey: CLAVE, authorization: 'Bearer ' + CLAVE, 'content-type': 'application/json' };

async function rpc(fn, args) {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, { method: 'POST', headers: CAB, body: JSON.stringify(args || {}) });
  const texto = await r.text();
  let dato = null;
  try { dato = JSON.parse(texto); } catch (e) { }
  return { ok: r.ok && !(dato && dato.error), status: r.status, texto, dato };
}
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}
const lit = (v) => "'" + String(v).replace(/'/g, "''") + "'";
const n = (consulta) => Number(psql(consulta));
const MARCA = Date.now().toString(36);
function cuentaReal(rol, nombre) {
  const email = `${rol}-${nombre.toLowerCase().replace(/[^a-z]+/g, '-')}-${MARCA}@alertas-local.test`;
  const id = psql(`insert into rym.usuarios (email, clave_hash, nombre, rol) values (${lit(email)}, 'sin-acceso', ${lit(nombre)}, ${lit(rol)}) returning id`);
  return { id, email };
}
async function sesion(email) {
  const r = await rpc('rym_acceder', { p_email: email, p_clave: 'demo1234' });
  if (!r.ok || !r.dato || !r.dato.sesion) throw new Error('acceso falló para ' + email + ': ' + r.texto);
  return r.dato.sesion;
}

(async () => {
  if (!LOCAL || !BD) {
    console.log(amarillo('– alertas de seguridad: omitida (solo con la base local: RYM_PGDATABASE y el backend en localhost)'));
    process.exit(0);
  }
  let fallos = 0;
  const ok = (cond, texto, detalle) => {
    if (cond) process.stdout.write(verde('✓ ') + texto + '\n');
    else { fallos++; process.stdout.write(rojo('✗ ') + texto + (detalle ? rojo('  → ' + String(detalle).slice(0, 300)) : '') + '\n'); }
  };
  const sSuper = await sesion('superadmin@demo.ricoymas');
  const r0 = await R.reiniciar(rpc, sSuper);
  ok(r0.ok, 'superadmin reinicia la demo', r0.texto);

  const existe = psql(`select to_regprocedure('rym_privado.tarea_alertas_seguridad()') is not null`) === 't';
  ok(existe, 'existe la tarea de alertas de seguridad');

  /* La escena: una cuenta atacada, una conexión que prueba muchas, códigos 2FA y un cambio de rol. */
  const atacada = cuentaReal('comprador', 'Cuenta Atacada');
  const codigos = cuentaReal('comprador', 'Cuenta Codigos');
  const jefe = cuentaReal('superadmin', 'Superadmin Real');
  const ip = `10.77.${crypto.randomInt(250)}.${1 + crypto.randomInt(250)}`;
  psql(`insert into rym.intentos_acceso (tipo, email, ip, exito, fecha)
        select 'acceso', ${lit(atacada.email)}, '10.66.0.' || g, false, now() - (g * interval '20 seconds') from generate_series(1, 25) g;
        insert into rym.intentos_acceso (tipo, email, ip, exito, fecha)
        select 'acceso', 'quien-sea-' || g || '@otro.test', ${lit(ip)}, false, now() - (g * interval '10 seconds') from generate_series(1, 45) g;
        insert into rym.intentos_seguridad (tipo, clave, red, exito, fecha)
        select '2fa', ${lit(codigos.id)}, '10.55.0.1', false, now() - (g * interval '30 seconds') from generate_series(1, 6) g;`);
  const idRol = psql(`insert into rym.auditoria (actor_id, actor, accion, detalle)
        values (${lit(jefe.id)}, 'Superadmin Real (superadmin)', 'Rol cambiado', 'cuenta de prueba → finanzas') returning id`);

  const t1 = existe ? JSON.parse(psql(`select rym_privado.tarea_alertas_seguridad()`)) : {};
  const claves = existe ? psql(`select string_agg(clave, ' | ' order by clave) from rym.alertas_seguridad where creada > now() - interval '5 minutes'`) : '';
  const esperadas = ['acceso:' + atacada.email, 'red:' + ip, '2fa:' + codigos.id, 'auditoria:' + idRol];
  ok(existe && esperadas.every((k) => claves.split(' | ').includes(k)),
    'cada anomalía deja su alerta: contraseñas a una cuenta, contraseñas desde una conexión, códigos 2FA y cambio de rol',
    `${JSON.stringify(t1)} → ${claves}`);
  const campana = existe ? n(`select count(*) from rym.notificaciones where para = 'rol:superadmin' and texto like 'Seguridad:%' and fecha > now() - interval '5 minutes'`) : 0;
  ok(campana >= 4, 'superadministración las ve en la campana', campana);
  const correos = existe ? n(`select count(*) from rym.salida where plantilla = 'alerta_seguridad' and destino = ${lit(jefe.email)}`) : 0;
  ok(correos >= 4, 'y le llegan por correo a cada superadministrador real (bandeja de salida)', correos);
  const dueños = existe ? psql(`select count(*) filter (where para = 'usr:' || ${lit(atacada.id)}) || '/' || count(*) filter (where para = 'usr:' || ${lit(codigos.id)})
                                from rym.notificaciones where fecha > now() - interval '5 minutes'`) : '0/0';
  const correoDueños = existe ? n(`select count(*) from rym.salida where plantilla = 'alerta_seguridad' and destino in (${lit(atacada.email)}, ${lit(codigos.email)})`) : 0;
  ok(dueños === '1/1' && correoDueños === 2, 'el dueño de cada cuenta atacada recibe su aviso (campana y correo)', `${dueños} · ${correoDueños}`);
  const ajenas = existe ? n(`select count(*) from rym.alertas_seguridad where clave like '%@demo.ricoymas%'`) : 0;
  ok(ajenas === 0, 'las cuentas de prueba (clave pública) no generan alertas');

  const t2 = existe ? JSON.parse(psql(`select rym_privado.tarea_alertas_seguridad()`)) : {};
  ok(existe && t2.alertas_nuevas === 0, 'correrla otra vez no repite ninguna alerta', JSON.stringify(t2));

  const tarea = psql(`select coalesce((select trabajo || ' ' || horario from rym.tareas_programadas where tarea = 'alertas_seguridad'), '')`);
  ok(tarea === 'rym-alertas-seguridad */10 * * * *', 'la tarea está en el catálogo con su trabajo de pg_cron (cada 10 minutos, por nombre)', tarea);

  /* Auditoría: exportaciones de Finanzas y sesión elevada. */
  const sFin = await sesion('finanzas@demo.ricoymas');
  const antesExp = n(`select count(*) from rym.auditoria where accion = 'Exportación de Finanzas'`);
  const exp = await rpc('rym_finanzas_exportar', { p_sesion: sFin, p_tipo: 'pagos', p_desde: null, p_hasta: null });
  ok(exp.ok && n(`select count(*) from rym.auditoria where accion = 'Exportación de Finanzas'`) === antesExp + 1,
    'cada exportación de Finanzas queda en la auditoría', exp.texto);
  const version = ((await rpc('rym_ajustes_publicos', {})).dato || {}).terminos_version;
  const correo = `elevada-${MARCA}@alertas-local.test`;
  const clave = 'clave-' + crypto.randomBytes(6).toString('hex');
  const reg = await rpc('rym_registrar', { p_email: correo, p_clave: clave, p_nombre: 'Prueba Elevada', p_telefono: null, p_terminos: version });
  const sEl = reg.dato && reg.dato.sesion;
  const { secreto } = await C2.activar2fa(rpc, sEl, clave);
  await C2.elevar(rpc, sEl, secreto);
  const elevadas = n(`select count(*) from rym.auditoria a join rym.usuarios u on u.id = a.actor_id where a.accion = 'Sesión elevada' and u.email = ${lit(correo)}`);
  ok(elevadas === 1, 'la sesión elevada de una cuenta real queda en la auditoría', elevadas);

  const rf = await R.reiniciar(rpc, sSuper);
  ok(rf.ok, 'superadmin reinicia la demo al terminar', rf.texto);
  console.log(fallos ? rojo(`\n${fallos} fallo(s)`) : verde('\nTodo en verde'));
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(rojo('Error: ' + (e.stack || e.message))); process.exit(1); });
