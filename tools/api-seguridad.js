#!/usr/bin/env node
/**
 * Barrido de seguridad por la API: todas las funciones `rym_*`, sin elegir a mano.
 *
 *   RYM_SUPABASE_URL=… RYM_SUPABASE_KEY=… RYM_PGDATABASE=… node tools/api-seguridad.js
 *
 * Lee la lista de funciones de la propia API (la descripción OpenAPI de PostgREST), así que una
 * función nueva entra sola en la prueba:
 *   1. ninguna función que recibe sesión responde con datos a una sesión inventada ni sin sesión
 *      (puntos 1 y 3 del prompt de seguridad: nadie entra cambiando un id ni sin iniciar sesión);
 *   2. con RYM_PGDATABASE: cada función que exige roles (`rym_privado.exigir(p_sesion, array[…])`)
 *      rechaza con «Tu rol no permite esta acción» (42501) a cada cuenta demo cuyo rol no está en la
 *      lista: el comprador y el repartidor no llegan a lo del equipo, el seller no llega a Finanzas…
 *      (punto 3: el rol se comprueba en el servidor, no escondiendo el botón);
 *   3. las funciones que no piden sesión son exactamente las públicas de la lista de abajo: una nueva
 *      sin sesión hace fallar la prueba hasta que alguien la revise y la agregue;
 *   4. con RYM_PGDATABASE: ninguna función `rym_*` se ejecuta como authenticated ni public, solo como
 *      anon (punto 16: los avisos del asesor de Supabase sobre lo propio).
 * Solo contra el backend local: es un ataque de mentira y no se corre contra la nube.
 * No reinicia la demo: todas las llamadas son rechazadas antes de tocar nada.
 */
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const URL_BASE = (process.env.RYM_SUPABASE_URL || '').replace(/\/+$/, '');
const CLAVE = process.env.RYM_SUPABASE_KEY;
if (!URL_BASE || !CLAVE) { console.error('Faltan RYM_SUPABASE_URL y RYM_SUPABASE_KEY'); process.exit(2); }
if (!/\/\/(localhost|127\.0\.0\.1)[:/]/.test(URL_BASE)) {
  console.error('El barrido de seguridad solo corre contra el backend local (nada de atacar producción).');
  process.exit(2);
}
const BD = process.env.RYM_PGDATABASE || '';

const verde = (s) => `\x1b[32m${s}\x1b[0m`;
const rojo = (s) => `\x1b[31m${s}\x1b[0m`;
const amarillo = (s) => `\x1b[33m${s}\x1b[0m`;
const CAB = { apikey: CLAVE, authorization: 'Bearer ' + CLAVE, 'content-type': 'application/json' };

/* Las funciones públicas (sin sesión), revisadas una a una: el acceso, el registro y la recuperación
   de la clave (con sus topes), el catálogo y los ajustes públicos, la suscripción a novedades con su
   baja por token, y lo que la tienda anota (errores, analítica) con sus topes. */
const PUBLICAS = [
  'rym_acceder', 'rym_acceder_2fa', 'rym_registrar', 'rym_clave_recuperar', 'rym_clave_enlace', 'rym_clave_restablecer',
  'rym_invitacion_ver', 'rym_invitacion_aceptar', 'rym_novedades_suscribir', 'rym_novedades_baja',
  'rym_buscar', 'rym_coleccion', 'rym_mas_vendidos', 'rym_sugerencias', 'rym_promos_skus', 'rym_promos_producto',
  'rym_marketing_portada', 'rym_niveles_publicos', 'rym_metodos_pago', 'rym_ajustes_publicos', 'rym_reputacion',
  'rym_tasa_vigente', 'rym_cobertura_municipio', 'rym_envio_referencias', 'rym_salud',
  'rym_error_cliente', 'rym_analitica_registrar'
].sort();

/* Las que aceptan sesión pero no la exigen: sin ella dan la vista pública (lo que ve un visitante) y,
   con ella, le suman lo de esa persona. Sin sesión no pueden devolver nada privado (se comprueba abajo). */
const OPCIONALES = {
  rym_cargar: 'catálogo, categorías y ajustes públicos para el visitante',
  rym_sesion: 'dice que no hay sesión',
  rym_salir: 'cerrar una sesión que no existe no hace nada',
  rym_legales: 'los documentos legales vigentes son públicos',
  rym_resenas: 'las reseñas publicadas son públicas',
  rym_preguntas: 'las preguntas publicadas de un producto publicado son públicas',
  rym_promociones_cotizar: 'cotiza un carrito con las promociones vigentes (los cupones, con tope por red)',
  rym_envio_promesa: 'cuándo llega un producto publicado a un municipio',
  rym_archivo_acceso: 'solo los archivos públicos (fotos de producto); los demás exigen dueño o permiso'
};
/* Lo que un visitante nunca recibe. */
const PRIVADO = ['kyc', 'docs', 'alertas', 'carrito', 'eventos', 'pedidos', 'disputas', 'favoritos', 'direcciones',
  'liquidaciones', 'notificaciones', 'destinatarios', 'usuarios', 'auditoria'];
/* Argumentos que hacen falta para llegar al control de rol (con relleno la función se detiene antes). */
const ARGS = { rym_ajustar_producto: { p_campo: 'precioUsd' } };

const CUENTAS = [
  'comprador@demo.ricoymas', 'propietario@demo.ricoymas', 'precios@demo.ricoymas', 'operador@demo.ricoymas',
  'superadmin@demo.ricoymas', 'operaciones@demo.ricoymas', 'finanzas@demo.ricoymas', 'repartidor@demo.ricoymas'
];

async function rpc(fn, args) {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, { method: 'POST', headers: CAB, body: JSON.stringify(args || {}) });
  const texto = await r.text();
  let dato = null;
  try { dato = JSON.parse(texto); } catch (e) { }
  return { ok: r.ok, status: r.status, texto, codigo: dato && dato.code };
}
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}
/* Un valor de relleno del tipo de cada parámetro: lo justo para que PostgREST encuentre la función. */
function relleno(esquema) {
  const t = (esquema && esquema.type) || '';
  const f = (esquema && esquema.format) || '';
  if (f === 'uuid') return crypto.randomUUID();
  if (t === 'integer' || t === 'number' || /int|numeric|double|real/.test(f)) return 1;
  if (t === 'boolean' || f === 'boolean') return false;
  if (t === 'array' || /\[\]$/.test(f)) return [];
  if (f === 'jsonb' || f === 'json' || t === 'object' || !t) return {};
  if (f === 'date') return '2026-12-31';
  if (/timestamp/.test(f)) return '2026-12-31T12:00:00Z';
  return 'x';
}
async function sesion(email) {
  const r = await rpc('rym_acceder', { p_email: email, p_clave: 'demo1234' });
  let d = null;
  try { d = JSON.parse(r.texto); } catch (e) { }
  if (!r.ok || !d || !d.sesion) throw new Error('acceso falló para ' + email + ': ' + r.texto.slice(0, 200));
  return d.sesion;
}
/* Llama con concurrencia acotada. */
async function enTandas(lista, n, fn) {
  const r = [];
  for (let i = 0; i < lista.length; i += n) r.push(...await Promise.all(lista.slice(i, i + n).map(fn)));
  return r;
}

(async () => {
  let fallos = 0;
  const ok = (cond, texto, detalle) => {
    if (cond) process.stdout.write(verde('✓ ') + texto + '\n');
    else { fallos++; process.stdout.write(rojo('✗ ') + texto + (detalle ? rojo('  → ' + String(detalle).slice(0, 900)) : '') + '\n'); }
  };

  /* La lista de funciones sale de la API, no de este archivo. */
  const d = await (await fetch(`${URL_BASE}/rest/v1/`, { headers: { apikey: CLAVE, authorization: 'Bearer ' + CLAVE, accept: 'application/openapi+json' } })).json();
  const funciones = Object.keys(d.paths || {}).filter((p) => p.startsWith('/rpc/rym_')).map((p) => {
    const cuerpo = ((d.paths[p].post || {}).parameters || []).find((x) => x.in === 'body');
    return { nombre: p.slice(5), params: (cuerpo && cuerpo.schema && cuerpo.schema.properties) || {} };
  });
  ok(funciones.length > 200, `la API describe ${funciones.length} funciones rym_*`);
  const conSesion = funciones.filter((f) => 'p_sesion' in f.params);
  const sinSesion = funciones.filter((f) => !('p_sesion' in f.params)).map((f) => f.nombre).sort();

  /* 3. Las públicas son exactamente las revisadas. */
  const nuevas = sinSesion.filter((f) => !PUBLICAS.includes(f));
  const idas = PUBLICAS.filter((f) => !sinSesion.includes(f));
  ok(!nuevas.length && !idas.length, `las ${sinSesion.length} funciones sin sesión son exactamente las públicas revisadas`,
    (nuevas.length ? 'sin revisar: ' + nuevas.join(', ') : '') + (idas.length ? ' · ya no existen: ' + idas.join(', ') : ''));

  /* 1. Sesión inventada y sin sesión: ninguna responde con datos. */
  const args = (f, s) => Object.assign(Object.fromEntries(Object.entries(f.params).map(([k, v]) => [k, k === 'p_sesion' ? s : relleno(v)])), ARGS[f.nombre] || {});
  const exigen = conSesion.filter((f) => !OPCIONALES[f.nombre]);
  const opcionales = conSesion.filter((f) => OPCIONALES[f.nombre]);
  ok(opcionales.length === Object.keys(OPCIONALES).length, `las ${Object.keys(OPCIONALES).length} funciones de sesión opcional existen`,
    Object.keys(OPCIONALES).filter((n) => !opcionales.some((f) => f.nombre === n)).join(', '));
  for (const [nombre, s] of [['una sesión inventada', crypto.randomBytes(32).toString('hex')], ['sin sesión', null], ['una sesión mal formada', "' or 1=1 --"]]) {
    const r = await enTandas(exigen, 12, async (f) => ({ f: f.nombre, r: await rpc(f.nombre, args(f, s)) }));
    const abiertas = r.filter((x) => x.r.ok).map((x) => x.f);
    const caidas = r.filter((x) => x.r.status >= 500).map((x) => `${x.f} (${x.r.status})`);
    const sinFiltro = r.filter((x) => x.r.status === 404).map((x) => x.f);
    ok(!abiertas.length && !caidas.length && !sinFiltro.length,
      `las ${exigen.length} funciones que exigen sesión rechazan ${nombre}`,
      [abiertas.length && 'respondieron: ' + abiertas.join(', '), caidas.length && 'error interno: ' + caidas.join(', '),
        sinFiltro.length && 'no se encontraron (¿firma?): ' + sinFiltro.join(', ')].filter(Boolean).join(' · '));
    const otras = r.filter((x) => !x.r.ok && x.r.codigo !== '28000');
    ok(!otras.length, `con ${nombre}, todas responden «Tu sesión expiró» antes de mirar lo demás`,
      otras.map((x) => `${x.f}: ${x.r.codigo} ${x.r.texto.slice(0, 80)}`).join(' | '));
  }

  /* Las de sesión opcional, sin sesión: solo lo público. */
  {
    const r = await enTandas(opcionales, 12, async (f) => ({ f: f.nombre, r: await rpc(f.nombre, args(f, null)) }));
    const mal = [];
    for (const x of r) {
      if (x.r.status >= 500) { mal.push(`${x.f}: error ${x.r.status}`); continue; }
      let d = null;
      try { d = JSON.parse(x.r.texto); } catch (e) { }
      if (d && typeof d === 'object' && !Array.isArray(d)) {
        const filtra = PRIVADO.filter((k) => k in d && !(Array.isArray(d[k]) && !d[k].length));
        if (filtra.length) mal.push(`${x.f}: ${filtra.join(', ')}`);
        if (d.yo) mal.push(`${x.f}: devuelve «yo»`);
      }
    }
    ok(!mal.length, `las ${opcionales.length} funciones de sesión opcional, sin sesión, no devuelven nada privado`, mal.join(' | '));
  }

  /* 2. Cada rol fuera de la lista de una función es rechazado por el servidor. */
  if (!BD) {
    process.stdout.write(amarillo('– ') + 'rechazo por rol de cada función' + amarillo('  (sin RYM_PGDATABASE)') + '\n');
  } else {
    const filas = psql(`
      select p.proname, (regexp_match(p.prosrc, 'rym_privado\\.exigir(?:_rol)?\\(p_sesion,\\s*array\\[([^\\]]*)\\]'))[1]
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'rym\\_%'
        and p.prosrc ~ 'rym_privado\\.exigir(_rol)?\\(p_sesion,\\s*array\\['`).split('\n').filter(Boolean);
    const roles = new Map(filas.map((l) => { const [f, a] = l.split('|'); return [f, (a.match(/'([a-z_]+)'/g) || []).map((x) => x.slice(1, -1))]; }));
    const cuentas = {};
    for (const e of CUENTAS) {
      const rol = psql(`select rol from rym.usuarios where email = '${e}'`);
      cuentas[rol] = await sesion(e);
    }
    let llamadas = 0;
    const mal = [];
    const porRol = {};
    for (const [rol, s] of Object.entries(cuentas)) {
      const objetivo = conSesion.filter((f) => roles.has(f.nombre) && !roles.get(f.nombre).includes(rol));
      porRol[rol] = objetivo.length;
      const r = await enTandas(objetivo, 12, async (f) => ({ f: f.nombre, r: await rpc(f.nombre, args(f, s)) }));
      llamadas += r.length;
      for (const x of r) if (x.r.codigo !== '42501') mal.push(`${rol} → ${x.f}: ${x.r.ok ? 'respondió ' + x.r.status : (x.r.codigo || x.r.status) + ' ' + x.r.texto.slice(0, 90)}`);
    }
    ok(roles.size > 200, `${roles.size} funciones declaran sus roles con rym_privado.exigir`);
    ok(!mal.length, `${llamadas} llamadas con un rol que no está en la lista: todas rechazadas por el servidor (${Object.entries(porRol).map(([r, n]) => r + ' ' + n).join(', ')})`,
      mal.join(' | '));
  }

  /* 3. Quién puede llamar a la API: solo anon (la clave publicable, con la sesión propia de Rico y Más).
     Nadie la llama como authenticated (Supabase Auth, que usan otras apps del proyecto) ni como
     public; el asesor de Supabase avisa de cada función con privilegios que esos roles pueden ejecutar. */
  if (BD) {
    const conAuth = psql(`select count(*) || '|' || coalesce(string_agg(p.oid::regprocedure::text, ', ' order by p.proname) filter (where n2 <= 3), '')
      from (select p.*, row_number() over (order by p.proname) n2 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'rym\\_%'
              and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('public', p.oid, 'execute'))) p`);
    const [n, ej] = conAuth.split('|');
    ok(n === '0', 'ninguna función rym_* se puede ejecutar como authenticated ni public (la API la llama solo anon)', n + ': ' + ej + (Number(n) > 3 ? '…' : ''));
    const total = psql(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'rym\\_%' and has_function_privilege('anon', p.oid, 'execute')`);
    ok(Number(total) > 250, `y anon sigue llamando a las ${total} funciones de la API`);
  } else {
    process.stdout.write(amarillo('– ') + 'quién puede ejecutar las funciones rym_*' + amarillo('  (sin RYM_PGDATABASE)') + '\n');
  }

  if (fallos) { console.log(rojo(`\n${fallos} prueba(s) fallaron.`)); process.exit(1); }
  console.log(verde('\n✓ Barrido de seguridad en verde: ninguna función entrega datos sin sesión válida ni a un rol que no le toca.'));
})().catch((e) => { console.error(rojo('Error: ' + (e.stack || e))); process.exit(1); });
