#!/usr/bin/env node
// Canario de aislamiento de Rico y Más.
//
// Rico y Más nace de una copia de Tumbo Market y comparte con él (y con otras
// apps) el proyecto de Supabase y el origen de GitHub Pages. Este canario
// recorre el repo y falla si algo de Tumbo, o ajeno a Rico y Más, podría llegar
// a la base, a Storage, a pg_cron, a las funciones de borde o al almacenamiento
// del navegador que comparten las apps de rengifojjrr.github.io.
//
// Solo lee archivos. Uso: node tools/canario-aislamiento.js  (sale con 1 si falla)
'use strict';

const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const fallos = [];
const rel = (f) => path.relative(RAIZ, f).split(path.sep).join('/');

function archivos(dir, filtro) {
  const fuera = [];
  if (!fs.existsSync(dir)) return fuera;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      fuera.push(...archivos(f, filtro));
    } else if (!filtro || filtro(f)) fuera.push(f);
  }
  return fuera;
}

const TEXTO = /\.(sql|js|mjs|cjs|ts|json|html|css|svg|md|toml|txt|webmanifest|xml)$/i;
const leer = (f) => fs.readFileSync(f, 'utf8');

function lineaDe(texto, indice) {
  return texto.slice(0, indice).split('\n').length;
}

function buscar(f, texto, re, motivo, aceptar) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  let m;
  while ((m = g.exec(texto))) {
    if (aceptar && aceptar(m)) continue;
    fallos.push(`${rel(f)}:${lineaDe(texto, m.index)}  ${motivo}: «${m[0].slice(0, 80)}»`);
    if (m[0].length === 0) g.lastIndex++;
  }
}

// ---------------------------------------------------------------------------
// supabase/: migraciones y funciones de borde
// ---------------------------------------------------------------------------
const SUPABASE = path.join(RAIZ, 'supabase');
const PERMITIDOS_ESQUEMA = new Set(['rym', 'rym_privado']);

for (const f of archivos(SUPABASE, (x) => TEXTO.test(x))) {
  const t = leer(f);
  buscar(f, t, /tumbo/i, 'mención de Tumbo');
  buscar(f, t, /\btm_/, 'prefijo tm_ de Tumbo');
  buscar(f, t, /auth\.users/i, 'toca auth.users (es de todas las apps)');
  buscar(f, t, /alter\s+default\s+privileges/i, 'alter default privileges (permisos por omisión compartidos)');
  buscar(f, t, /drop\s+schema/i, 'drop schema fuera de tools/retirar-rym.sql');
  buscar(f, t, /delete\s+from\s+cron\.job\b(?!_run_details)/i, 'borrado en bloque de pg_cron');
  buscar(f, t, /\b(create|alter|drop)\s+(event\s+trigger|extension\s+(?!if\s+not\s+exists\s+(pg_trgm|unaccent)\b))/i,
    'toca extensiones o disparadores de eventos');
  buscar(f, t, /supabase\s+(db\s+(push|reset)|secrets\s+unset)/i, 'comando prohibido sobre el proyecto compartido');
  // pg_cron: solo trabajos rym-, por nombre.
  buscar(f, t, /cron\.schedule\(\s*'([^']*)'/i, 'trabajo de pg_cron sin prefijo rym-', (m) => m[1].startsWith('rym-'));
  // Un nombre no literal solo vale si sale del catálogo, que exige «rym-».
  buscar(f, t, /cron\.schedule\(\s*(?!')/i, 'cron.schedule sin nombre literal',
    () => /trabajo\s+text\s+unique\s+check\s*\(\s*trabajo\s*~\s*'\^rym-/.test(t));
  buscar(f, t, /cron\.(unschedule|alter_job)\([^)]*\)/i, 'quita o cambia un trabajo de pg_cron sin comprobar que es rym-',
    (m) => /'rym-/.test(m[0]) || /to_regprocedure\(\s*'$/.test(t.slice(Math.max(0, m.index - 20), m.index)) || /jobname\s+(like|in|=)[\s\S]{0,200}'rym-|j\.jobname\s+like\s+'rym-%'/.test(t.slice(Math.max(0, m.index - 1500), m.index)));
  buscar(f, t, /cron\.unschedule\(\s*'([^']*)'/i, 'cron.unschedule de un trabajo ajeno', (m) => m[1].startsWith('rym-'));
  // Buckets: insert into storage.buckets (...) values ('id', ...), ('id', ...)
  const ins = /insert\s+into\s+storage\.buckets[^;]*?values([\s\S]*?)(on\s+conflict|;|\$q\$)/gi;
  let m;
  while ((m = ins.exec(t))) {
    const filas = m[1].match(/\(\s*'([^']*)'/g) || [];
    if (!filas.length) fallos.push(`${rel(f)}:${lineaDe(t, m.index)}  bucket sin id literal`);
    for (const fila of filas) {
      const id = fila.replace(/^\(\s*'/, '').replace(/'$/, '');
      if (!id.startsWith('rym-')) fallos.push(`${rel(f)}:${lineaDe(t, m.index)}  bucket sin prefijo rym-: «${id}»`);
    }
  }
  buscar(f, t, /(update|delete\s+from)\s+storage\.buckets\b/i, 'cambia buckets de Storage');
  // Políticas de Storage: toda política sobre storage.objects filtra por un bucket rym-.
  const pol = /create\s+policy[\s\S]*?on\s+storage\.objects[\s\S]*?;/gi;
  while ((m = pol.exec(t))) {
    if (!/bucket_id\s*(=|in|=\s*any)\s*[\s\S]*'rym-/i.test(m[0])) {
      fallos.push(`${rel(f)}:${lineaDe(t, m.index)}  política de Storage sin filtro por bucket rym-`);
    }
  }
  // Funciones en public: solo rym_*.
  buscar(f, t, /create\s+(or\s+replace\s+)?function\s+public\."?([a-z0-9_]+)/i, 'función en public sin prefijo rym_',
    (mm) => mm[2].startsWith('rym_'));
  buscar(f, t, /(alter|drop)\s+function\s+(if\s+exists\s+)?public\."?([a-z0-9_]+)/i, 'cambia una función ajena de public',
    (mm) => mm[3].startsWith('rym_'));
  // Tablas, vistas y tipos: nunca en public.
  buscar(f, t, /create\s+(table|view|materialized\s+view|type|sequence)\s+(if\s+not\s+exists\s+)?public\./i,
    'objeto nuevo en public');
  // Esquemas: solo rym y rym_privado.
  buscar(f, t, /create\s+schema\s+(if\s+not\s+exists\s+)?"?([a-z0-9_]+)/i, 'esquema ajeno',
    (mm) => PERMITIDOS_ESQUEMA.has(mm[2].toLowerCase()));
  // Bucles en bloque sobre catálogos: tienen que filtrar por lo propio.
  buscar(f, t, /for\s+\w+\s+in\s+(execute\s+)?\$?\w*\$?\s*select[\s\S]{0,400}?from\s+(pg_proc|pg_class|pg_policies|pg_namespace|information_schema\.\w+)[\s\S]{0,600}?loop/i,
    'bucle sobre el catálogo sin filtrar por rym', (mm) => /rym/i.test(mm[0]));
}

// Funciones de borde: carpetas rym-* y secretos RYM_* (más los que pone Supabase).
const FUNCIONES = path.join(SUPABASE, 'functions');
const SECRETOS_SUPABASE = new Set(['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']);
if (fs.existsSync(FUNCIONES)) {
  for (const e of fs.readdirSync(FUNCIONES, { withFileTypes: true })) {
    if (e.isDirectory() && !e.name.startsWith('rym-')) fallos.push(`supabase/functions/${e.name}  función de borde sin prefijo rym-`);
  }
  for (const f of archivos(FUNCIONES, (x) => /\.(ts|js|mjs)$/.test(x))) {
    const t = leer(f);
    buscar(f, t, /Deno\.env\.get\(\s*['"`]([A-Za-z0-9_]+)['"`]\s*\)/, 'secreto sin prefijo RYM_',
      (m) => m[1].startsWith('RYM_') || SECRETOS_SUPABASE.has(m[1]));
    buscar(f, t, /Deno\.env\.get\(\s*(?!['"`])/, 'secreto con nombre no literal');
    buscar(f, t, /Deno\.env\.toObject\(/, 'lee todos los secretos del proyecto');
  }
}

// Nombres de las migraciones.
for (const f of archivos(path.join(SUPABASE, 'migrations'))) {
  if (!/^\d{14}_rym_[a-z0-9_]+\.sql$/.test(path.basename(f))) fallos.push(`${rel(f)}  migración sin el formato <fecha>_rym_<dominio>.sql`);
}

// tools/: el único drop schema es el de retirar-rym.sql, y solo de lo propio.
for (const f of archivos(path.join(RAIZ, 'tools'), (x) => /\.sql$/.test(x))) {
  const r = rel(f);
  if (r.startsWith('tools/supabase-local/')) continue; // solo el Postgres local de las pruebas
  const t = leer(f);
  buscar(f, t, /drop\s+schema\s+(if\s+exists\s+)?"?([a-z0-9_]+)/i, 'drop schema fuera de tools/retirar-rym.sql',
    (m) => r === 'tools/retirar-rym.sql' && PERMITIDOS_ESQUEMA.has(m[2].toLowerCase()));
  if (r !== 'tools/retirar-rym.sql' && /^(?!--).*\b(insert|update|delete|create|alter|drop|grant|revoke)\b/im.test(t)
      && /comparar-huella|huella-tumbo/.test(r)) {
    fallos.push(`${r}  la huella de Tumbo tiene que ser solo SELECT`);
  }
}

// ---------------------------------------------------------------------------
// El sitio: hasta el 11/12/2026 compartía origen (rengifojjrr.github.io) con Tumbo; hoy
// vive en ricoymass.com, pero el código sigue sin tocar nada de Tumbo (por si vuelve).
// ---------------------------------------------------------------------------
const SITIO = [
  ...archivos(path.join(RAIZ, 'assets'), (x) => /\.(js|html|css|json|webmanifest)$/.test(x)),
  ...archivos(path.join(RAIZ, 'app'), (x) => /\.html$/.test(x)),
  path.join(RAIZ, 'sw.js'),
  path.join(RAIZ, 'index.html'),
  path.join(RAIZ, 'entrar.html'),
].filter((f) => fs.existsSync(f));

for (const f of SITIO) {
  const t = leer(f);
  buscar(f, t, /(['"`])tm\.[a-z]/, 'clave de almacenamiento tm. (es de Tumbo)');
  buscar(f, t, /['"`]tumbo-/i, 'caché o nombre tumbo-');
  buscar(f, t, /\/rest\/v1\/rpc\/tm_/, 'llama a una función de Tumbo');
  buscar(f, t, /\btm_[a-z]/, 'prefijo tm_ de Tumbo');
  buscar(f, t, /(local|session)Storage\.clear\(/, 'borra el almacenamiento de todo el origen (también el de Tumbo)');
  buscar(f, t, /indexedDB\.deleteDatabase\(/, 'borra bases IndexedDB del origen');
  buscar(f, t, /\btumbo/i, 'mención de Tumbo');
  if (/caches\.delete\(/.test(t) && !/indexOf\('rym-'\)\s*===\s*0|startsWith\('rym-'\)/.test(t)) {
    fallos.push(`${rel(f)}  caches.delete sin el filtro por 'rym-'`);
  }
  buscar(f, t, /serviceWorker\.register\([^)]*scope\s*:\s*['"`]\/['"`]/, 'service worker con ámbito en la raíz del origen');
}

// La configuración del sitio apunta al proyecto compartido con la clave publicable, nunca a una secreta.
const CONFIG = path.join(RAIZ, 'assets/js/rym-config.js');
const CONFIG_VIEJA = path.join(RAIZ, 'assets/js/tm-config.js');
for (const f of [CONFIG, CONFIG_VIEJA].filter((x) => fs.existsSync(x))) {
  const t = leer(f);
  buscar(f, t, /sb_secret_|service_role/i, 'clave secreta en el sitio');
}

if (fallos.length) {
  console.error(`Canario de aislamiento: ${fallos.length} problema(s).\n`);
  for (const x of fallos) console.error('  ✗ ' + x);
  process.exit(1);
}
console.log('Canario de aislamiento: nada de Tumbo ni ajeno llega a la base, a Storage, a pg_cron, a las funciones de borde ni al origen compartido.');
