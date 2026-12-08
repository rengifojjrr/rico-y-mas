#!/usr/bin/env node
/**
 * Renombrado de Tumbo Market a Rico y Más (una sola vez, sobre la copia de
 * Marketplace@b95edf5). Nunca un sed ciego: cada regla usa límites de
 * palabra o una lista exacta.
 *
 *   node tools/renombrar-desde-tumbo.js            # muestra lo que cambiaría
 *   node tools/renombrar-desde-tumbo.js --aplicar  # fase 1: base, Storage, cron, secretos, claves, textos
 *   node tools/renombrar-desde-tumbo.js --aplicar --fase 2  # archivos tm-*.js/css, globales TM y clases tm-
 *
 * Fase 1 (lo que puede llegar a la base o al navegador compartido):
 *   - funciones public.tm_* → public.rym_*: la lista exacta sale de los
 *     `create … function public.tm_…` de supabase/migrations y solo esos
 *     nombres se cambian, en todo el repo (SQL, JS, pruebas, documentos);
 *   - esquemas tumbo / tumbo_privado → rym / rym_privado, buckets, funciones
 *     de borde, trabajos de cron, cabeceras x-tumbo-*, cachés del service
 *     worker: «tumbo» (en minúsculas) → «rym»;
 *   - secretos de las funciones de borde: RESEND_* y WHATSAPP_* → RYM_*;
 *   - claves de localStorage/sessionStorage 'tm.…' → 'rym.…';
 *   - correos de las cuentas demo → @demo.ricoymas; los de prueba → @rym-local.test;
 *   - «Tumbo Market» y «Tumbo» en textos → «Rico y Más».
 *   Además renombra los archivos: migraciones *_tumbo_*, supabase/functions/tumbo-*,
 *   tools/retirar-tumbo.sql, tools/tumbo-entrada.css, assets/css/tumbo-tailwind.css,
 *   tokens/tumbo-theme.json.
 * Fase 2 (solo el sitio y las herramientas; no llega a la base):
 *   - assets/js/tm-*.js y assets/css/tm.css → rym-*;
 *   - el objeto global TM y las variables TM_* → RYM y RYM_*;
 *   - las clases CSS tm-* → rym-*.
 *
 * No toca: .git, node_modules, referencias/, CLAUDE.md, docs/PROMPT-INICIAL.md,
 * docs/PROGRESO.md, la huella de Tumbo (tools/huella-tumbo*, tools/comparar-huella-tumbo.*),
 * el canario y este mismo script (que necesitan nombrar a Tumbo).
 * Al terminar lista lo que sigue nombrando a tm_/tumbo para revisarlo a mano.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const RAIZ = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const APLICAR = args.includes('--aplicar');
const FASE = args.includes('--fase') ? Number(args[args.indexOf('--fase') + 1]) : 1;

const EXCLUIR_DIR = new Set(['.git', 'node_modules', 'referencias']);
const EXCLUIR_ARCH = new Set([
  'CLAUDE.md', 'docs/PROMPT-INICIAL.md', 'docs/PROGRESO.md',
  'tools/huella-tumbo.sql', 'tools/huella-tumbo-antes.json',
  'tools/comparar-huella-tumbo.sql', 'tools/comparar-huella-tumbo.js',
  'tools/renombrar-desde-tumbo.js', 'tools/canario-aislamiento.js'
]);
const TEXTO = /\.(sql|js|mjs|cjs|ts|json|html|css|svg|md|py|sh|yml|yaml|txt|xml|webmanifest|toml)$/i;

function recorrer(dir, fuera) {
  for (const n of fs.readdirSync(dir)) {
    const abs = path.join(dir, n);
    const rel = path.relative(RAIZ, abs).split(path.sep).join('/');
    const st = fs.lstatSync(abs);
    if (st.isDirectory()) { if (!EXCLUIR_DIR.has(n)) recorrer(abs, fuera); continue; }
    if (st.isFile() && TEXTO.test(n) && !EXCLUIR_ARCH.has(rel)) fuera.push(rel);
  }
  return fuera;
}

/* --- 1. La lista exacta de funciones public.tm_* de las migraciones --- */
function funcionesTumbo() {
  const dir = path.join(RAIZ, 'supabase', 'migrations');
  const nombres = new Set();
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql'))) {
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    const re = /create\s+(?:or\s+replace\s+)?function\s+public\.(tm_[a-z0-9_]+)\s*\(/gi;
    let m;
    while ((m = re.exec(sql))) nombres.add(m[1].toLowerCase());
  }
  return [...nombres].sort((a, b) => b.length - a.length);
}

/* --- 2. Reglas de contenido ---------------------------------------- */
function reglasFase1(funciones) {
  const lista = funciones.map((f) => f.slice(3)).join('|');
  return [
    /* correos de las cuentas demo y de prueba (con o sin el punto escapado de una regex) */
    ['correos demo', /([a-z0-9._-]+)@sel-014(\\?\.)demo\b/g, '$1@demo$2ricoymas'],
    ['correos demo', /@tumbomarket(\\?\.)demo\b/g, '@demo$1ricoymas'],
    ['correos demo', /@demo(\\?\.)ve\b/g, '@demo$1ricoymas'],
    ['correos prueba', /@tumbo-local(\\?\.)ve\b/g, '@rym-local$1test'],
    /* funciones public.tm_* (solo las de la lista) */
    ...(lista ? [['funciones tm_', new RegExp('\\btm_(' + lista + ')\\b', 'g'), 'rym_$1']] : []),
    /* lo que queda con el prefijo: menciones a familias («tm_archivo_*») y la
       función inexistente de una prueba; va después de la lista exacta */
    ['prefijo tm_', /\btm_(?=[a-z*])/g, 'rym_'],
    /* secretos de las funciones de borde */
    ['secretos', /\b(RESEND_API_KEY|RESEND_DE|WHATSAPP_API_VERSION|WHATSAPP_NUMERO_ID|WHATSAPP_TOKEN)\b/g, 'RYM_$1'],
    /* claves de almacenamiento del navegador */
    ['claves tm.', /(['"`])tm\.(?=[a-z])/g, '$1rym.'],
    /* textos de marca */
    ['marca', /TUMBO MARKET/g, 'RICO Y MÁS'],
    ['marca', /Tumbo Market/g, 'Rico y Más'],
    ['marca', /tumbo-market/g, 'rico-y-mas'],
    ['marca', /\bTumbo(?![A-Za-z0-9_])/g, 'Rico y Más'],
    ['identificadores', /(?<=[a-z0-9])Tumbo/g, 'Rym'],
    /* identificadores: esquemas, buckets, cron, cabeceras, cachés, clases, nombres */
    ['identificadores', /TUMBO/g, 'RYM'],
    ['identificadores', /tumbo/g, 'rym']
  ];
}

function reglasFase2() {
  return [
    ['archivos tm-', /\btm-([a-z0-9][a-z0-9-]*)\.(js|css)\b/g, 'rym-$1.$2'],
    ['archivos tm.css', /\btm\.css\b/g, 'rym.css'],
    ['globales TM_', /\bTM_([A-Z0-9_]+)\b/g, 'RYM_$1'],
    ['objeto TM', /\bTM\b(?=\s*[.([=,;:)}\]]|\s*$)/gm, 'RYM'],
    ['clases tm-', /(?<![A-Za-z0-9_\/.-])tm-(?=[a-z])/g, 'rym-']
  ];
}

/* --- 3. Archivos que cambian de nombre ------------------------------ */
function renombresFase1() {
  const r = [];
  const mig = path.join(RAIZ, 'supabase', 'migrations');
  for (const f of fs.readdirSync(mig)) if (f.includes('_tumbo_')) r.push([`supabase/migrations/${f}`, `supabase/migrations/${f.replace('_tumbo_', '_rym_')}`]);
  for (const f of ['tumbo-archivos', 'tumbo-envios']) {
    if (fs.existsSync(path.join(RAIZ, 'supabase', 'functions', f))) r.push([`supabase/functions/${f}`, `supabase/functions/${f.replace('tumbo-', 'rym-')}`]);
  }
  for (const [a, b] of [
    ['tools/retirar-tumbo.sql', 'tools/retirar-rym.sql'],
    ['tools/tumbo-entrada.css', 'tools/rym-entrada.css'],
    ['assets/css/tumbo-tailwind.css', 'assets/css/rym-tailwind.css'],
    ['tokens/tumbo-theme.json', 'tokens/rym-theme.json']
  ]) if (fs.existsSync(path.join(RAIZ, a))) r.push([a, b]);
  return r;
}
function renombresFase2() {
  const r = [];
  const js = path.join(RAIZ, 'assets', 'js');
  for (const f of fs.readdirSync(js)) if (/^tm-.+\.js$/.test(f)) r.push([`assets/js/${f}`, `assets/js/${f.replace(/^tm-/, 'rym-')}`]);
  if (fs.existsSync(path.join(RAIZ, 'assets/css/tm.css'))) r.push(['assets/css/tm.css', 'assets/css/rym.css']);
  return r;
}

/* --- 4. Ejecutar ------------------------------------------------------ */
const funciones = funcionesTumbo();
if (FASE === 1 && !funciones.length) {
  console.error('No hay funciones public.tm_* en supabase/migrations: ¿ya se aplicó la fase 1?');
}
const reglas = FASE === 1 ? reglasFase1(funciones) : reglasFase2();
const cuenta = {};
let tocados = 0;
for (const rel of recorrer(RAIZ, [])) {
  const abs = path.join(RAIZ, rel);
  const antes = fs.readFileSync(abs, 'utf8');
  let txt = antes;
  for (const [nombre, re, por] of reglas) {
    txt = txt.replace(re, function () {
      cuenta[nombre] = (cuenta[nombre] || 0) + 1;
      return por.replace(/\$(\d)/g, (_, i) => arguments[Number(i)]);
    });
  }
  if (txt !== antes) {
    tocados++;
    if (APLICAR) fs.writeFileSync(abs, txt);
  }
}
const renombres = FASE === 1 ? renombresFase1() : renombresFase2();
for (const [a, b] of renombres) {
  if (APLICAR) execFileSync('git', ['mv', a, b], { cwd: RAIZ });
}

console.log(`Fase ${FASE}${APLICAR ? '' : ' (simulacro: usa --aplicar)'}`);
if (FASE === 1) console.log(`  funciones public.tm_* en las migraciones: ${funciones.length}`);
console.log(`  archivos con cambios: ${tocados}`);
for (const [k, v] of Object.entries(cuenta)) console.log(`  ${k}: ${v}`);
console.log(`  archivos renombrados: ${renombres.length}`);
renombres.forEach(([a, b]) => console.log(`    ${a} → ${b}`));

if (APLICAR) {
  /* lo que sigue nombrando a Tumbo, para revisarlo a mano */
  const restos = [];
  for (const rel of recorrer(RAIZ, [])) {
    const txt = fs.readFileSync(path.join(RAIZ, rel), 'utf8');
    const re = FASE === 1 ? /\btm_[a-z0-9_]+|tumbo/gi : /\bTM\b|\btm-[a-z]/g;
    const m = txt.match(re);
    if (m) restos.push(`${rel}: ${[...new Set(m)].slice(0, 8).join(', ')}`);
  }
  if (restos.length) console.log('Quedan por revisar:\n  ' + restos.join('\n  '));
  else console.log('No queda nada que nombre a Tumbo.');
}
