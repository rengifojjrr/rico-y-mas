#!/usr/bin/env node
/* Busca claves secretas en lo que se publica y en el historial de git.

   El repositorio es público y GitHub Pages sirve todo lo que hay en `main`: lo que está aquí, y lo que
   estuvo alguna vez en el historial, lo puede leer cualquiera. En el navegador solo pueden ir la clave
   publicable de Supabase (`sb_publishable_…` o un JWT con rol `anon`) y los ids públicos de pagos.

   Uso:
     node tools/escanear-secretos.js              archivos versionados (lo que publica Pages)
     node tools/escanear-secretos.js --historial  además, cada línea agregada en todo el historial
     node tools/escanear-secretos.js --probar     autoprueba: detecta claves falsas y deja pasar lo público

   Si encuentra algo, termina con error y dice dónde (archivo y línea, o commit). Nunca imprime la clave:
   solo su tipo y los primeros caracteres. Una clave que llegó al historial ya es pública: hay que
   rotarla en su proveedor (la persona dueña); borrarla del repo no basta. */
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const ESTE = path.relative(RAIZ, __filename);

/* Cada patrón: nombre y expresión. Los límites (?<![A-Za-z0-9+/]) evitan falsos positivos dentro de
   imágenes y fuentes en base64. */
const PATRONES = [
  ['clave secreta de Supabase', /(?<![A-Za-z0-9_])sb_secret_[A-Za-z0-9_-]{10,}/],
  ['clave secreta de Stripe', /(?<![A-Za-z0-9_])(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/],
  ['secreto de webhook de Stripe', /(?<![A-Za-z0-9_])whsec_[A-Za-z0-9]{20,}/],
  ['token de acceso de Square', /(?<![A-Za-z0-9+/_-])EAAA[A-Za-z0-9_-]{56,}/],
  ['secreto de aplicación de Square', /(?<![A-Za-z0-9_])sq0csp-[A-Za-z0-9_-]{20,}/],
  ['clave de Google (Gemini, Maps…)', /(?<![A-Za-z0-9+/_-])AIza[0-9A-Za-z_-]{35}(?![A-Za-z0-9_-])/],
  ['clave de Anthropic', /(?<![A-Za-z0-9_])sk-ant-[A-Za-z0-9_-]{20,}/],
  ['clave de OpenAI', /(?<![A-Za-z0-9_])sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}T3BlbkFJ[A-Za-z0-9_-]{10,}|(?<![A-Za-z0-9_])sk-proj-[A-Za-z0-9_-]{40,}/],
  ['token de Slack', /(?<![A-Za-z0-9_])xox[abposr]-[A-Za-z0-9-]{10,}/],
  ['token de GitHub', /(?<![A-Za-z0-9_])(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/],
  ['clave de AWS', /(?<![A-Z0-9])AKIA[0-9A-Z]{16}(?![A-Z0-9])/],
  ['clave de SendGrid', /(?<![A-Za-z0-9_])SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}/],
  ['clave de Resend', /(?<![A-Za-z0-9_])re_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/],
  ['clave de Twilio', /(?<![A-Za-z0-9_])SK[0-9a-f]{32}(?![0-9a-f])/],
  ['clave privada', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY( BLOCK)?-----/],
  ['cadena de conexión con contraseña', /postgres(?:ql)?:\/\/[^\s:@/'"`]+:(?!…|\.\.\.|\*+@|<|\$\{|\$[A-Z_])[^\s@'"`]{6,}@(?!localhost|127\.0\.0\.1|\[::1\])[A-Za-z0-9.-]+\.[A-Za-z]{2,}/],
];

/* Un JWT de Supabase es secreto si su rol no es `anon` (service_role, supabase_admin…). */
const JWT = /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;
function jwtSecreto(linea) {
  for (const m of linea.matchAll(JWT)) {
    try {
      const datos = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
      if (datos && datos.role && datos.role !== 'anon' && datos.role !== 'authenticated') return 'JWT con rol ' + datos.role;
    } catch (e) { /* no es JSON: no es un JWT */ }
  }
  return null;
}

/* Archivos que no se revisan por dentro: binarios y los del propio escáner. */
const BINARIO = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf|pdf|zip|gz|mp4|webm)$/i;
/* Archivos que nunca deben estar versionados, se lean o no. */
const PROHIBIDO = /(^|\/)(\.env(\.[^/]*)?|[^/]*\.pem|id_rsa[^/]*|id_ed25519[^/]*|[^/]*\.p12|[^/]*\.pfx|credentials\.json|service-account[^/]*\.json)$/i;
const PERMITIDO_ENV = /(^|\/)\.env\.(ejemplo|example|sample)$/i;

function revisarLinea(linea) {
  const hallazgos = [];
  for (const [nombre, re] of PATRONES) {
    const m = linea.match(re);
    if (m) hallazgos.push(`${nombre} (${m[0].slice(0, 6)}…)`);
  }
  const j = jwtSecreto(linea);
  if (j) hallazgos.push(j);
  return hallazgos;
}

function archivosVersionados() {
  return execFileSync('git', ['ls-files', '-z'], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 << 20 })
    .split('\0').filter(Boolean);
}

function revisarArbol() {
  const fallos = [];
  for (const rel of archivosVersionados()) {
    if (PROHIBIDO.test(rel) && !PERMITIDO_ENV.test(rel)) fallos.push(`${rel}: archivo de secretos versionado`);
    if (rel === ESTE || BINARIO.test(rel)) continue;
    const f = path.join(RAIZ, rel);
    let t;
    try { t = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
    t.split('\n').forEach((l, i) => {
      for (const h of revisarLinea(l)) fallos.push(`${rel}:${i + 1}: ${h}`);
    });
  }
  return fallos;
}

function revisarHistorial() {
  const fallos = [];
  /* Nombres de archivos de secretos que se agregaron alguna vez. */
  const nombres = execFileSync('git', ['log', '--all', '--diff-filter=A', '--name-only', '--format=%h'], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 256 << 20 });
  let commit = '';
  for (const l of nombres.split('\n')) {
    if (/^[0-9a-f]{7,}$/.test(l)) { commit = l; continue; }
    if (l && PROHIBIDO.test(l) && !PERMITIDO_ENV.test(l)) fallos.push(`commit ${commit}: se agregó ${l}`);
  }
  /* Cada línea agregada en cada commit (sin binarios). */
  const parche = execFileSync('git', ['log', '--all', '-p', '--no-color', '--no-ext-diff', '--format=@@commit %h', '--', '.', `:(exclude)${ESTE}`],
    { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 30 });
  let archivo = '';
  for (const l of parche.split('\n')) {
    if (l.startsWith('@@commit ')) { commit = l.slice(9); continue; }
    if (l.startsWith('+++ ')) { archivo = l.replace(/^\+\+\+ (b\/)?/, ''); continue; }
    if (!l.startsWith('+') || l.startsWith('+++')) continue;
    if (BINARIO.test(archivo)) continue;
    for (const h of revisarLinea(l.slice(1))) fallos.push(`commit ${commit} ${archivo}: ${h}`);
  }
  return [...new Set(fallos)];
}

/* Autoprueba: las claves falsas se arman aquí al vuelo (nunca quedan escritas enteras en el repo). */
function probar() {
  const r = (n, abc = 'aB3dE5fG7hJ9kL2mN4pQ6rS8tU0vW1xY') => abc.repeat(Math.ceil(n / abc.length)).slice(0, n);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jwt = (rol) => `eyJ${r(20)}.${b64({ iss: 'supabase', role: rol })}.${r(30)}`;
  const deben = {
    'Supabase secreta': 'const k = "sb_' + 'secret_' + r(30) + '";',
    'Stripe': 'STRIPE=' + 's' + 'k_live_' + r(24),
    'webhook Stripe': 'wh' + 'sec_' + r(32),
    'Square': 'token: "' + 'EA' + 'AA' + r(60) + '"',
    'Google': 'key=' + 'AI' + 'za' + r(35),
    'Anthropic': 'sk-' + 'ant-api03-' + r(40),
    'OpenAI': 'sk-' + 'proj-' + r(48),
    'GitHub': 'gh' + 'p_' + r(36),
    'AWS': 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP',
    'clave privada': '-----BEGIN ' + 'PRIVATE KEY-----',
    'conexión': 'postgres' + 'ql://postgres:' + 'S3cr3tLarga' + '@db.ejemplo.supabase.co:5432/postgres',
    'JWT service_role': 'const k = "' + jwt('service' + '_role') + '";',
  };
  const pasan = {
    'clave publicable': 'key: "sb_publishable_' + r(30) + '"',
    'JWT anon': 'const k = "' + jwt('anon') + '";',
    'PNG en base64': "Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')",
    'nombre del rol': "if (rol <> 'service_role') then",
    'conexión local': 'postgresql://postgres:postgres@localhost:54322/postgres',
    'conexión de ejemplo': 'PGURL="postgresql://postgres:…@db.x.supabase.co/postgres"',
  };
  const fallos = [];
  for (const [n, l] of Object.entries(deben)) if (!revisarLinea(l).length) fallos.push(`no detectó: ${n}`);
  for (const [n, l] of Object.entries(pasan)) { const h = revisarLinea(l); if (h.length) fallos.push(`falso positivo en ${n}: ${h.join(', ')}`); }
  for (const n of ['.env', 'config/.env.production', 'claves/servidor.pem', 'credentials.json'])
    if (!PROHIBIDO.test(n)) fallos.push(`no marcó el archivo ${n}`);
  if (PROHIBIDO.test('.env.ejemplo') && !PERMITIDO_ENV.test('.env.ejemplo')) fallos.push('marcó .env.ejemplo');
  if (fallos.length) { console.error('Autoprueba del escáner de secretos:\n  ✗ ' + fallos.join('\n  ✗ ')); process.exit(1); }
  console.log(`Autoprueba del escáner de secretos: detecta ${Object.keys(deben).length} tipos de clave y deja pasar ${Object.keys(pasan).length} casos públicos.`);
}

const args = process.argv.slice(2);
if (args.includes('--probar')) { probar(); process.exit(0); }
const fallos = revisarArbol();
const conHistorial = args.includes('--historial');
if (conHistorial) fallos.push(...revisarHistorial());
if (fallos.length) {
  console.error(`Escáner de secretos: ${fallos.length} hallazgo(s). Una clave que llegó a git ya es pública: rótala en su proveedor.\n`);
  for (const x of fallos.slice(0, 200)) console.error('  ✗ ' + x);
  process.exit(1);
}
console.log(`Escáner de secretos: sin claves en los archivos versionados${conHistorial ? ' ni en el historial' : ''}.`);
