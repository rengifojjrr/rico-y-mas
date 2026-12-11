#!/usr/bin/env node
/**
 * Seguridad, puntos 1 a 3 de docs/SEGURIDAD.md, con cuentas «reales» de prueba:
 *
 *   RYM_PGDATABASE=… RYM_SUPABASE_URL=http://127.0.0.1:… RYM_SUPABASE_KEY=… node tools/api-seguridad-roles.js
 *
 *   1. IDOR del reparto: un repartidor real solo ve y toca los pedidos de su zona (sin zona, ninguno);
 *      el repartidor de prueba (clave pública) no ve los pedidos de personas reales; el repartidor no
 *      marca «dirección con error» en un pedido que todavía no salió.
 *   2. Escalada de rol: el registro no acepta un rol y el perfil ignora rol, comercio y 2FA aunque
 *      vengan en los datos.
 *   3. Validación en el servidor: la zona de un repartidor real solo la cambia una cuenta real con
 *      sesión elevada (no la de Operaciones de prueba, cuya clave es pública), y nunca un comprador.
 *
 * Las cuentas «reales» (correo fuera de @demo.ricoymas) se crean por SQL en la base local, con su
 * sesión: nunca se corre contra la nube. Reinicia la demo al empezar y al terminar.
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

const CUENTAS = {
  comprador: 'comprador@demo.ricoymas', ops: 'operaciones@demo.ricoymas',
  superadmin: 'superadmin@demo.ricoymas', repartidor: 'repartidor@demo.ricoymas'
};
const EN_CAMINO = 'RM-2026-00431';   // despachado en la semilla, a Plaza (La Habana)
const POR_ACEPTAR = 'RM-2026-00434';  // por aceptar en la semilla, a Plaza (La Habana)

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
/* Una cuenta real (fuera de las de prueba) creada en la base local, con su sesión abierta. */
const MARCA = Date.now().toString(36);
function cuentaReal(rol, nombre) {
  const email = `${rol}-${MARCA}@seguridad-local.test`;
  const token = crypto.randomBytes(32).toString('hex');
  const id = psql(`with u as (insert into rym.usuarios (email, clave_hash, nombre, rol)
      values (${lit(email)}, 'sin-acceso', ${lit(nombre)}, ${lit(rol)}) returning id)
    insert into rym.sesiones (token_hash, usuario_id, expira)
    select rym_privado.hash_token(${lit(token)}), id, now() + interval '1 hour' from u returning usuario_id`);
  return { id, email, sesion: token };
}
const zona = (u, provincias, municipios) => psql(`insert into rym.repartidores (usuario_id, provincias, municipios)
  values (${lit(u.id)}, ${lit('{' + provincias.join(',') + '}')}, ${lit('{' + municipios.join(',') + '}')})
  on conflict (usuario_id) do update set provincias = excluded.provincias, municipios = excluded.municipios`);
const sinZona = (u) => psql(`delete from rym.repartidores where usuario_id = ${lit(u.id)}`);

(async () => {
  if (!LOCAL || !BD) {
    console.log(amarillo('– seguridad de accesos con cuentas reales: omitida (solo con la base local: RYM_PGDATABASE y el backend en localhost)'));
    process.exit(0);
  }
  let fallos = 0;
  const ok = (cond, texto, detalle) => {
    if (cond) process.stdout.write(verde('✓ ') + texto + '\n');
    else { fallos++; process.stdout.write(rojo('✗ ') + texto + (detalle ? rojo('  → ' + String(detalle).slice(0, 300)) : '') + '\n'); }
  };
  const s = {};
  for (const [rol, email] of Object.entries(CUENTAS)) s[rol] = await sesion(email);
  const r0 = await R.reiniciar(rpc, s.superadmin);
  ok(r0.ok, 'superadmin reinicia la demo', r0.texto);

  /* ================= 1. El reparto: cada repartidor, su zona ================= */
  const rep = cuentaReal('repartidor', 'Repartidor Real');
  const ve = async (sesionRep, pedido) => {
    const r = await rpc('rym_repartidor_entregas', { p_sesion: sesionRep });
    return r.ok && (r.dato.entregas || []).some((e) => e.id === pedido);
  };
  /* Todo lo que haría con un pedido que no es suyo, y cómo responde. */
  const toca = async (sesionRep, pedido) => {
    const intentos = [
      await rpc('rym_entrega_fallida', { p_sesion: sesionRep, p_pedido: pedido, p_motivo: 'No había nadie en casa' }),
      await rpc('rym_direccion_error', { p_sesion: sesionRep, p_pedido: pedido, p_detalle: 'No aparece la casa' }),
      await rpc('rym_archivo_preparar', { p_sesion: sesionRep, p_proposito: 'entrega', p_entidad: pedido,
        p_tipo: 'image/webp', p_bytes: 1000, p_nombre: 'entrega.webp' })
    ];
    return intentos.filter((r) => r.ok).length;
  };
  const casos = [];
  sinZona(rep);
  casos.push(['sin zona', await ve(rep.sesion, EN_CAMINO), await toca(rep.sesion, EN_CAMINO)]);
  zona(rep, [], []);
  casos.push(['zona vacía', await ve(rep.sesion, EN_CAMINO), await toca(rep.sesion, EN_CAMINO)]);
  zona(rep, ['GTM'], []);
  casos.push(['zona Guantánamo', await ve(rep.sesion, EN_CAMINO), await toca(rep.sesion, EN_CAMINO)]);
  zona(rep, [], ['HAB-playa']);
  casos.push(['zona Playa', await ve(rep.sesion, EN_CAMINO), await toca(rep.sesion, EN_CAMINO)]);
  const fuera = casos.filter(([, vio, hizo]) => vio || hizo);
  ok(!fuera.length, 'un repartidor real sin zona, con zona vacía o de otra provincia o municipio no ve ni toca un pedido de La Habana (ni entrega fallida, ni dirección con error, ni foto)',
    fuera.map(([c, vio, hizo]) => `${c}: ${vio ? 'lo ve' : ''} ${hizo ? hizo + ' acciones' : ''}`).join(' | '));
  zona(rep, ['HAB'], []);
  ok(await ve(rep.sesion, EN_CAMINO), 'con La Habana en su zona, sí lo ve');
  zona(rep, [], ['HAB-plaza-de-la-revolucion']);
  ok(await ve(rep.sesion, EN_CAMINO), 'y con el municipio de Plaza también');

  /* (cada parte empieza con la demo intacta: si una falla, no contamina a la siguiente) */
  const aislar = async () => { const r = await R.reiniciar(rpc, s.superadmin); if (!r.ok) throw new Error('reinicio: ' + r.texto); };
  await aislar();

  /* El repartidor de prueba no ve pedidos de personas reales. */
  const compradora = cuentaReal('comprador', 'Compradora Real');
  const original = psql(`select comprador_id from rym.pedidos where id = ${lit(EN_CAMINO)}`);
  psql(`update rym.pedidos set comprador_id = ${lit(compradora.id)} where id = ${lit(EN_CAMINO)}`);
  try {
    const vioDemo = await ve(s.repartidor, EN_CAMINO);
    const hizoDemo = await toca(s.repartidor, EN_CAMINO);
    ok(!vioDemo && !hizoDemo, 'el repartidor de prueba (clave pública) no ve ni toca el pedido de una persona real',
      `${vioDemo ? 'lo ve' : ''} ${hizoDemo} acciones`);
    ok(await ve(rep.sesion, EN_CAMINO), 'el repartidor real de esa zona sí lo ve');
  } finally {
    psql(`update rym.pedidos set comprador_id = ${lit(original)} where id = ${lit(EN_CAMINO)}`);
  }
  ok(await ve(s.repartidor, EN_CAMINO), 'el repartidor de prueba sigue viendo los pedidos de la demo');

  await aislar();
  /* «Dirección con error» solo cuando el pedido va en camino (si no, el pedido se cancela a las 72 h
     sin que nadie haya ido a la dirección). */
  const antes = await rpc('rym_direccion_error', { p_sesion: s.repartidor, p_pedido: POR_ACEPTAR, p_detalle: 'No aparece la casa' });
  ok(!antes.ok && /todavía no salió/.test(antes.texto), 'el repartidor no marca «dirección con error» en un pedido que todavía no salió', antes.texto);
  const opsAntes = await rpc('rym_direccion_error', { p_sesion: s.ops, p_pedido: POR_ACEPTAR, p_detalle: 'No existe el número 456' });
  ok(opsAntes.ok, 'Operaciones sí puede marcarla antes de despachar', opsAntes.texto);

  /* ================= 3. La zona la cambia una cuenta real con sesión elevada ================= */
  const zOps = await rpc('rym_repartidor_zona', { p_sesion: s.ops, p_usuario: rep.id, p_provincias: ['PRI'], p_municipios: [] });
  ok(!zOps.ok && /cuentas de prueba/.test(zOps.texto), 'Operaciones de prueba (clave pública) no cambia la zona de un repartidor real', zOps.texto);
  const zComp = await rpc('rym_repartidor_zona', { p_sesion: s.comprador, p_usuario: rep.id, p_provincias: ['PRI'], p_municipios: [] });
  ok(!zComp.ok && zComp.codigo === '42501', 'un comprador tampoco', zComp.texto);
  const zRep = await rpc('rym_repartidor_zona', { p_sesion: rep.sesion, p_usuario: rep.id, p_provincias: ['PRI'], p_municipios: [] });
  ok(!zRep.ok && zRep.codigo === '42501', 'ni el propio repartidor se agranda la zona', zRep.texto);
  const demoId = psql(`select id from rym.usuarios where email = 'repartidor@demo.ricoymas'`);
  const zDemo = await rpc('rym_repartidor_zona', { p_sesion: s.ops, p_usuario: demoId, p_provincias: ['HAB'], p_municipios: [] });
  ok(zDemo.ok, 'Operaciones de prueba sí cambia la zona del repartidor de prueba (la demo sigue funcionando)', zDemo.texto);
  psql(`delete from rym.repartidores where usuario_id = ${lit(demoId)}`);
  ok(psql(`select provincias::text from rym.repartidores where usuario_id = ${lit(rep.id)}`) === '{}',
    'la zona del repartidor real no cambió');

  /* ================= 2. Escalada de rol: registro y perfil ================= */
  const version = ((await rpc('rym_ajustes_publicos', {})).dato || {}).terminos_version;
  const correo = `escalada-${MARCA}@seguridad-local.test`;
  const conRol = await rpc('rym_registrar', { p_email: correo, p_clave: 'clave-escalada-1', p_nombre: 'Prueba Escalada',
    p_telefono: null, p_terminos: version, p_rol: 'superadmin' });
  ok(!conRol.ok && psql(`select count(*) from rym.usuarios where email = ${lit(correo)}`) === '0',
    'el registro no acepta un rol (la API no encuentra esa función) y no crea la cuenta', conRol.texto);
  const nueva = await rpc('rym_registrar', { p_email: correo, p_clave: 'clave-escalada-1', p_nombre: 'Prueba Escalada',
    p_telefono: null, p_terminos: version });
  ok(nueva.ok && nueva.dato && nueva.dato.sesion, 'el registro normal funciona', nueva.texto);
  const sNueva = nueva.dato && nueva.dato.sesion;
  const perfil = await rpc('rym_perfil_guardar', { p_sesion: sNueva, p_datos: {
    nombre: 'Prueba Escalada', rol: 'superadmin', seller_id: 'SEL-014', sellerId: 'SEL-014', mfa: true, activo: true,
    bloqueado: false, email: 'superadmin@demo.ricoymas' } });
  const fila = psql(`select rol || '|' || coalesce(seller_id, '-') || '|' || mfa || '|' || email from rym.usuarios where email = ${lit(correo)}`);
  ok(fila === `comprador|-|false|${correo}`, 'el perfil ignora rol, comercio, 2FA y correo aunque vengan en los datos',
    perfil.texto + ' → ' + fila);
  const yo = await rpc('rym_perfil', { p_sesion: sNueva });
  ok(yo.ok && JSON.stringify(yo.dato).indexOf('superadmin') < 0, 'y el servidor sigue diciendo que es comprador', yo.texto);
  /* (que un comprador no llegue a rym_admin_rol, rym_invitar, rym_decidir_kyc… lo prueba
     tools/api-seguridad.js con todas las funciones que exigen rol) */

  const rf = await R.reiniciar(rpc, s.superadmin);
  ok(rf.ok, 'superadmin reinicia la demo al terminar', rf.texto);
  console.log(fallos ? rojo(`\n${fallos} fallo(s)`) : verde('\nTodo en verde'));
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(rojo('Error: ' + (e.stack || e.message))); process.exit(1); });
