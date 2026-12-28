#!/usr/bin/env node
/**
 * Comprueba el sitio armado para Cloudflare Pages (tools/armar_sitio.py) ya
 * servido: en wrangler, en *.pages.dev o en ricoymass.com. Solo lee: no entra
 * con ninguna cuenta, no agrega nada en el servidor y no paga.
 *
 *   npx wrangler pages dev sitio --port 8788     # en otra terminal
 *   node tools/comprobar-sitio.js http://127.0.0.1:8788
 *   node tools/comprobar-sitio.js https://<proyecto>.pages.dev
 *
 *   · cada página contesta 200 en su dirección, sin saltos;
 *   · lo que no es del sitio (docs/, supabase/, tools/…) da 404;
 *   · lo retirado manda con 301;
 *   · las cabeceras de seguridad están, y noindex en *.pages.dev;
 *   · en el navegador: la tienda pinta su catálogo sin violaciones de la
 *     política de contenido, el service worker se instala y la tienda abre sin
 *     señal (lo que hace la app instalada).
 */
const fs = require('fs'), path = require('path');
const BASE = (process.argv[2] || 'http://127.0.0.1:8788').replace(/\/+$/, '');
const SITIO = path.join(__dirname, '..', 'sitio');
const FUERA = ['docs/PROGRESO.md', 'supabase/config.toml', 'tools/armar_sitio.py', 'referencias/', 'package.json', 'CLAUDE.md', 'README.md', '.github/workflows/pruebas.yml', '.git/config', '.env', 'no-existe', 'app/tienda/no-existe.html'];
let malas = 0;
const dice = (bien, t, d) => { if (!bien) malas++; console.log((bien ? '\x1b[32m✓\x1b[0m ' : '\x1b[31m✗\x1b[0m ') + t + (bien || !d ? '' : '  → ' + d)); };
const pedir = (u) => fetch(BASE + '/' + u, { redirect: 'manual', headers: { 'user-agent': 'comprobar-sitio' } });
const caminar = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => x.isDirectory() ? caminar(path.join(d, x.name)) : [path.join(d, x.name)]);

(async () => {
  if (!fs.existsSync(SITIO)) { console.error('Falta sitio/: corre python3 tools/armar_sitio.py'); process.exit(2); }
  const paginas = caminar(SITIO).filter((f) => f.endsWith('.html')).map((f) => path.relative(SITIO, f)).filter((r) => r !== '404.html');
  const reglas = fs.readFileSync(path.join(SITIO, '_redirects'), 'utf8').trim().split('\n').map((l) => l.split(' '));
  const mandan = new Map(reglas.filter((r) => r[2] === '301').map((r) => [r[0], r[1]]));
  const direccion = (r) => r === 'index.html' ? '' : r.replace(/(^|\/)index\.html$/, '$1');

  const mal = [];
  let n = 0;
  for (let i = 0; i < paginas.length; i += 8) {
    await Promise.all(paginas.slice(i, i + 8).map(async (r) => {
      const u = direccion(r);
      if (mandan.has('/' + u)) return;
      n++;
      const x = await pedir(u), igual = x.status === 200 && (await x.text()) === fs.readFileSync(path.join(SITIO, r), 'utf8');
      if (!igual) mal.push(u + ' ' + x.status + (x.headers.get('location') ? ' → ' + x.headers.get('location') : x.status === 200 ? ' (otro contenido)' : ''));
    }));
  }
  dice(!mal.length, n + ' páginas contestan 200 en su dirección, sin saltos y con su contenido', mal.slice(0, 6).join(', '));

  const mal301 = [];
  for (const [de, a] of mandan) { const x = await pedir(de.slice(1)); if (x.status !== 301 || new URL(x.headers.get('location') || '', BASE).pathname !== a) mal301.push(de + ' ' + x.status); }
  dice(!mal301.length, mandan.size + ' direcciones retiradas mandan con 301', mal301.join(', '));

  const visibles = [];
  for (const u of FUERA) { const x = await pedir(u); if (x.status !== 404) visibles.push(u + ' ' + x.status); }
  dice(!visibles.length, 'lo que no es del sitio da 404 (documentos, base de datos, herramientas)', visibles.join(', '));

  const cab = async (u) => (await pedir(u)).headers;
  const faltan = [];
  const pago = await cab('app/tienda/pago.html'), raiz = await cab(''), comida = await cab(paginas.find((r) => r.startsWith('comida' + path.sep) && r.split(path.sep).length === 3 && !mandan.has('/' + direccion(r))).replace('index.html', ''));
  for (const [nombre, h] of [['raíz', raiz], ['pago', pago], ['comida', comida]]) {
    const csp = h.get('content-security-policy') || '';
    if (!/frame-ancestors 'none'/.test(csp) || !/object-src 'none'/.test(csp) || /127\.0\.0\.1|unsafe-eval|script-src[^;]*unsafe-inline/.test(csp) || (csp.match(/default-src/g) || []).length !== 1) faltan.push(nombre + ': política ' + csp.slice(0, 120));
    for (const [k, v] of [['x-frame-options', /DENY/], ['x-content-type-options', /nosniff/], ['referrer-policy', /strict-origin/], ['strict-transport-security', /max-age=\d{7,}/], ['permissions-policy', /geolocation=\(self\)/]]) if (!v.test(h.get(k) || '')) faltan.push(nombre + ': ' + k);
  }
  if (!/web\.squarecdn\.com/.test(pago.get('content-security-policy') || '')) faltan.push('pago: sin Square');
  if (/squarecdn/.test(raiz.get('content-security-policy') || '')) faltan.push('raíz: Square donde no hace falta');
  if (!/no-cache/.test((await cab('sw.js')).get('cache-control') || '')) faltan.push('sw.js: se queda guardado');
  if (/\.pages\.dev$/.test(new URL(BASE).hostname) !== /noindex/.test(raiz.get('x-robots-tag') || '')) faltan.push('noindex: ' + raiz.get('x-robots-tag'));
  dice(!faltan.length, 'cabeceras de seguridad en la raíz, el pago y una comida', faltan.join(' · '));

  /* ---- En el navegador (solo lecturas: lo que no es leer el catálogo o los ajustes, no sale) ---- */
  const { chromium } = require('playwright');
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } });
  const violaciones = [], frenadas = new Set();
  await ctx.route(/\/rest\/v1\/rpc\/|\/functions\/v1\//, (r) => {
    const nombre = r.request().url().split('/').pop().split('?')[0];
    if (/^rym_(cargar|.*(publicos?|publicas?|zonas|buscar|parecidos|resenas|reputacion|ver))$/.test(nombre)) return r.continue();
    frenadas.add(nombre);
    return r.abort();
  });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) violaciones.push(m.text().slice(0, 200)); });
  await p.goto(BASE + '/', { waitUntil: 'load' });
  await p.locator('main a[href*="producto.html?sku="]').first().waitFor({ timeout: 30000 });
  dice(new URL(p.url()).pathname === '/', 'la raíz pinta la tienda con su catálogo, sin saltar');
  const guardadas = await p.evaluate(async () => {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('no se instaló en 60 s')), 60000))]);
    const clave = (await caches.keys()).find((k) => k.startsWith('rym-')), c = await caches.open(clave), todas = await c.keys();
    const rs = await Promise.all(todas.map((k) => c.match(k)));
    return { alcance: new URL(reg.scope).pathname, n: todas.length, saltadas: todas.filter((k, i) => rs[i].redirected).map((k) => k.url) };
  }).catch((e) => ({ error: e.message }));
  dice(!guardadas.error && guardadas.alcance === '/' && guardadas.n > 40 && !guardadas.saltadas.length, 'el service worker se instala y guarda ' + (guardadas.n || 0) + ' archivos, ninguno redirigido', JSON.stringify(guardadas).slice(0, 300));
  await p.goto(BASE + '/app/tienda/inicio.html', { waitUntil: 'load' });
  await ctx.setOffline(true);
  const sin = [];
  for (const u of ['', 'app/tienda/inicio.html', 'app/tienda/carrito.html', 'entrar.html']) {
    try { const r = await p.goto(BASE + '/' + u, { waitUntil: 'domcontentloaded', timeout: 20000 }); if (!r || r.status() !== 200 || /sin-conexion/.test(p.url())) sin.push(u + ' ' + (r && r.status())); } catch (e) { sin.push(u + ' ' + e.message.split('\n')[0]); }
  }
  await ctx.setOffline(false);
  dice(!sin.length, 'sin señal abren la raíz, la tienda, el carrito y el acceso (la app instalada)', sin.join(', '));
  for (const u of ['app/tienda/producto.html?sku=RYM-CAR-1001', 'mercado-online-cuba/', 'app/ayuda/envios.html', 'app/admin/panel.html']) { await p.goto(BASE + '/' + u, { waitUntil: 'load' }); await p.waitForTimeout(800); }
  dice(!violaciones.length, 'ninguna página choca con la política de contenido', violaciones.slice(0, 3).join(' | '));
  if (frenadas.size) console.log('  (no se dejaron salir: ' + Array.from(frenadas).join(', ') + ')');
  await b.close();
  console.log(malas ? '\n\x1b[31mFALLOS: ' + malas + '\x1b[0m' : '\n\x1b[32mEl sitio en ' + BASE + ' está bien.\x1b[0m');
  process.exit(malas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
