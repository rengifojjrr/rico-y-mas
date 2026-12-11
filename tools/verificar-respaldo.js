#!/usr/bin/env node
/* =========================================================================
   Rico y Más — el respaldo programado (sin tocar ninguna base)
   -------------------------------------------------------------------------
   · .github/workflows/respaldo.yml existe y corre solo (cron) y a mano.
   · Su primer paso, corrido de verdad con bash:
       - sin SUPABASE_DB_URL termina sin fallar y no respalda (el repo vive
         sin los secretos hasta que Juan los ponga);
       - con la base pero sin una frase de 32 caracteres o más, falla: nunca
         se guarda un respaldo sin cifrar;
       - con los dos, sigue.
   · Cifra con AES-256 (gpg --symmetric), borra el volcado sin cifrar y solo
     sube el .gpg, con días de vida contados.
   · Vuelca solo lo de Rico y Más (tools/respaldo.sh volcar).
   · El flujo no corre en pull requests (ahí no hay secretos que proteger,
     pero tampoco debe haber forma de pedirlos).
   · docs/SEGURIDAD.md anota la fecha del último simulacro de restauración.
   Uso: node tools/verificar-respaldo.js
   ========================================================================= */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const FLUJO = path.join(RAIZ, '.github', 'workflows', 'respaldo.yml');
const verde = (s) => '\x1b[32m' + s + '\x1b[0m';
const rojo = (s) => '\x1b[31m' + s + '\x1b[0m';
const amarillo = (s) => '\x1b[33m' + s + '\x1b[0m';

const pruebas = [];
function prueba(n, fn) {
  try {
    fn();
    pruebas.push([n, true]);
    console.log(verde('✓ ') + n);
  } catch (e) {
    pruebas.push([n, false]);
    console.log(rojo('✗ ') + n + rojo('  → ' + e.message));
  }
}

/* El bloque «run: |» del paso con ese nombre (sin la sangría). */
function bloqueRun(yml, nombre) {
  const lineas = yml.split('\n');
  const i = lineas.findIndex((l) => l.trim() === '- name: ' + nombre);
  if (i < 0) throw new Error('falta el paso «' + nombre + '»');
  let j = i + 1;
  while (j < lineas.length && !/^\s*run: \|\s*$/.test(lineas[j])) {
    if (/^\s*- (name|uses):/.test(lineas[j])) throw new Error('el paso «' + nombre + '» no tiene run');
    j++;
  }
  const sangria = (lineas[j + 1] || '').match(/^\s*/)[0];
  const cuerpo = [];
  for (let k = j + 1; k < lineas.length; k++) {
    if (lineas[k].trim() && !lineas[k].startsWith(sangria)) break;
    cuerpo.push(lineas[k].slice(sangria.length));
  }
  return cuerpo.join('\n');
}

/* Corre el paso de configuración con esos secretos y devuelve { status, salida, avisos }. */
function correrConfig(yml, entorno) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rym-respaldo-'));
  try {
    const out = path.join(dir, 'salida');
    fs.writeFileSync(out, '');
    const env = { PATH: process.env.PATH, GITHUB_OUTPUT: out, SUPABASE_DB_URL: '', RESPALDO_CLAVE: '' };
    Object.assign(env, entorno);
    const r = spawnSync('bash', ['-e', '-c', bloqueRun(yml, '¿Está configurado?')], { env, encoding: 'utf8' });
    return { status: r.status, salida: fs.readFileSync(out, 'utf8'), avisos: (r.stdout || '') + (r.stderr || '') };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

prueba('el flujo de respaldo está activo: corre solo cada día y se puede correr a mano', () => {
  if (!fs.existsSync(FLUJO)) throw new Error('no existe .github/workflows/respaldo.yml');
  const yml = fs.readFileSync(FLUJO, 'utf8');
  /* el bloque «on:» hasta la siguiente clave de primer nivel */
  const lineas = yml.split('\n');
  const i = lineas.findIndex((l) => /^on:\s*$/.test(l));
  if (i < 0) throw new Error('sin «on:»');
  const on = [];
  for (let k = i + 1; k < lineas.length && !/^\S/.test(lineas[k]); k++) on.push(lineas[k].trim());
  const s = on.indexOf('schedule:');
  if (s < 0 || !on.slice(s + 1).some((l) => /^- cron: '[^']+'/.test(l))) throw new Error('sin «schedule: - cron»');
  if (!on.includes('workflow_dispatch:')) throw new Error('sin workflow_dispatch');
  if (on.some((l) => /^(pull_request|pull_request_target|push|workflow_run):/.test(l))) throw new Error('el respaldo no debe correr en push ni en pull requests');
  if (!/^permissions:\s*\n\s+contents: read/m.test(yml)) throw new Error('sin «permissions: contents: read»');
});

let yml = '';
try { yml = fs.readFileSync(FLUJO, 'utf8'); } catch (e) { }

prueba('sin los secretos, el flujo termina sin fallar y no respalda nada', () => {
  if (!yml) throw new Error('no hay flujo');
  const r = correrConfig(yml, {});
  if (r.status !== 0) throw new Error('salió con ' + r.status + ': ' + r.avisos.trim());
  if (!/listo=no/.test(r.salida)) throw new Error('no marcó listo=no: ' + r.salida);
});

prueba('con la base pero sin una frase de 32 caracteres o más, falla (nunca guarda sin cifrar)', () => {
  if (!yml) throw new Error('no hay flujo');
  for (const clave of ['', 'corta', 'x'.repeat(31)]) {
    const r = correrConfig(yml, { SUPABASE_DB_URL: 'postgresql://u:p@h/db', RESPALDO_CLAVE: clave });
    if (r.status === 0) throw new Error('siguió con una frase de ' + clave.length + ' caracteres');
    if (/listo=si/.test(r.salida)) throw new Error('marcó listo=si con una frase de ' + clave.length + ' caracteres');
  }
});

prueba('con la base y una frase larga, sigue', () => {
  if (!yml) throw new Error('no hay flujo');
  const r = correrConfig(yml, { SUPABASE_DB_URL: 'postgresql://u:p@h/db', RESPALDO_CLAVE: 'k'.repeat(44) });
  if (r.status !== 0 || !/listo=si/.test(r.salida)) throw new Error('no siguió: ' + r.avisos.trim());
});

prueba('cifra con AES-256, borra el volcado sin cifrar y solo sube el .gpg, con vida contada', () => {
  if (!yml) throw new Error('no hay flujo');
  const cifrado = bloqueRun(yml, 'Cifrado (AES-256) y borrado del volcado sin cifrar');
  if (!/gpg [^\n]*--symmetric[^\n]*--cipher-algo AES256/.test(cifrado.replace(/\\\n\s*/g, ' '))) throw new Error('sin gpg --symmetric --cipher-algo AES256');
  if (!/shred -u "\$RUNNER_TEMP\/respaldo\.tar"/.test(cifrado)) throw new Error('no borra el volcado sin cifrar');
  if (/--passphrase\s+["$]/.test(cifrado)) throw new Error('la frase va en la línea de comandos (se ve en ps)');
  const subir = yml.slice(yml.indexOf('- name: Guardar el respaldo cifrado'));
  if (!/uses: actions\/upload-artifact@/.test(subir)) throw new Error('no guarda el artefacto');
  const ruta = (subir.match(/path: (.+)/) || [])[1] || '';
  if (!/\*\.tar\.gpg\s*$/.test(ruta)) throw new Error('sube algo que no es el .gpg: ' + ruta);
  const dias = parseInt((subir.match(/retention-days: (\d+)/) || [])[1], 10);
  if (!(dias >= 7 && dias <= 90)) throw new Error('días de vida del artefacto fuera de 7–90: ' + dias);
});

prueba('vuelca solo lo de Rico y Más (tools/respaldo.sh volcar)', () => {
  if (!yml) throw new Error('no hay flujo');
  const volcado = bloqueRun(yml, 'Volcado');
  if (!/tools\/respaldo\.sh volcar "\$SUPABASE_DB_URL"/.test(volcado)) throw new Error('el volcado no es tools/respaldo.sh volcar');
  const sh = fs.readFileSync(path.join(RAIZ, 'tools', 'respaldo.sh'), 'utf8');
  if (!/--schema=rym\b/.test(sh) || !/--schema=rym_privado\b/.test(sh)) throw new Error('tools/respaldo.sh no limita el volcado a rym y rym_privado');
});

prueba('docs/SEGURIDAD.md anota la fecha del último simulacro de restauración', () => {
  const doc = path.join(RAIZ, 'docs', 'SEGURIDAD.md');
  if (!fs.existsSync(doc)) throw new Error('no existe docs/SEGURIDAD.md');
  const m = fs.readFileSync(doc, 'utf8').match(/Último simulacro de restauración:\s*\*{0,2}(\d{4}-\d{2}-\d{2})/);
  if (!m) throw new Error('falta «Último simulacro de restauración: AAAA-MM-DD»');
  const dias = (Date.now() - Date.parse(m[1] + 'T00:00:00Z')) / 864e5;
  if (!(dias > -2)) throw new Error('la fecha del simulacro está en el futuro: ' + m[1]);
  if (dias > 120) console.log(amarillo('  (el último simulacro anotado tiene ' + Math.floor(dias) + ' días: toca repetirlo)'));
});

const mal = pruebas.filter(([, ok]) => !ok).length;
console.log('');
if (mal) {
  console.log(rojo('FALLOS: ' + mal + ' de ' + pruebas.length));
  process.exit(1);
}
console.log(verde('✓ ' + pruebas.length + ' pruebas del respaldo programado'));
