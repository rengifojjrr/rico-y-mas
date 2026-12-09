#!/usr/bin/env node
/**
 * Compara en detalle dos huellas de Tumbo (la de antes y una nueva).
 *
 *   node tools/comparar-huella-tumbo.js tools/huella-tumbo-antes.json nueva.json
 *
 * La nueva es la salida de tools/huella-tumbo.sql (el objeto «huella», o la
 * fila entera tal como la devuelve execute_sql). Dice qué funciones, cron o
 * buckets de Tumbo cambiaron, aparecieron o faltan, y las funciones de borde
 * si la nueva trae «funciones_borde» (de list_edge_functions). Sale con 1 si
 * algo cambió. Solo lee archivos: no se conecta a nada.
 */
const fs = require('fs');

const [, , rutaAntes, rutaNueva] = process.argv;
if (!rutaAntes || !rutaNueva) {
  console.error('Uso: node tools/comparar-huella-tumbo.js <antes.json> <nueva.json>');
  process.exit(2);
}
const antes = JSON.parse(fs.readFileSync(rutaAntes, 'utf8'));
let nueva = JSON.parse(fs.readFileSync(rutaNueva, 'utf8'));
if (Array.isArray(nueva)) nueva = nueva[0];
if (nueva && nueva.huella) nueva = nueva.huella;

const cambios = [];
function comparaMapa(nombre, a, b) {
  a = a || {}; b = b || {};
  for (const k of Object.keys(a)) {
    if (!(k in b)) cambios.push(`${nombre}: falta ${k}`);
    else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) cambios.push(`${nombre}: cambió ${k}`);
  }
  for (const k of Object.keys(b)) if (!(k in a)) cambios.push(`${nombre}: apareció ${k}`);
}

/* funciones: la nueva trae {firma: {def, permisos}} */
const defsNuevas = {};
const permisosNuevos = {};
for (const [firma, v] of Object.entries(nueva.funciones || {})) {
  defsNuevas[firma] = v.def;
  permisosNuevos[firma] = v.permisos;
}
comparaMapa('función (definición)', antes.funciones_def, defsNuevas);
const permisosAntes = {};
for (const firma of Object.keys(antes.funciones_def)) {
  permisosAntes[firma] = antes.permisos_funciones.distintas[firma] || antes.permisos_funciones.general;
}
comparaMapa('función (permisos)', permisosAntes, permisosNuevos);
comparaMapa('tablas', antes.tablas, nueva.tablas);
const porNombre = (l, k) => Object.fromEntries((l || []).map((x) => [x[k], x]));
comparaMapa('cron', porNombre(antes.cron, 'nombre'), porNombre(nueva.cron, 'nombre'));
comparaMapa('bucket', porNombre(antes.buckets, 'id'), porNombre(nueva.buckets, 'id'));
if (nueva.politicas_storage !== undefined && nueva.politicas_storage !== antes.resumen.politicas_storage) {
  cambios.push('políticas de storage que nombran a tumbo: cambiaron');
}
if (nueva.funciones_borde) {
  const borde = (l) => porNombre((l || []).filter((f) => /^tumbo-/.test(f.slug))
    .map((f) => ({ slug: f.slug, version: f.version, verify_jwt: f.verify_jwt, ezbr_sha256: f.ezbr_sha256 })), 'slug');
  comparaMapa('función de borde', borde(antes.funciones_borde), borde(nueva.funciones_borde));
}

if (cambios.length) {
  console.log('Tumbo CAMBIÓ:\n  ' + cambios.join('\n  '));
  process.exit(1);
}
console.log('Tumbo igual: ' + Object.keys(defsNuevas).length + ' funciones, tablas, cron y buckets sin cambios.');
