#!/usr/bin/env node
/**
 * Pruebas en el navegador de la plataforma (ola 2).
 *
 *   node tools/e2e-plataforma.js [urlBase]          (mismas variables que verificar-beta.js)
 *
 * Con el arnés común (sin service worker, como las demás suites):
 *   · lo generado está al día (páginas, service worker, sitemap y robots) y
 *     el recorte de iconos tiene todos los que se usan; ningún icono se pinta
 *     como texto en las páginas principales;
 *   · SEO: index solo en lo público de la tienda, título, descripción y Open
 *     Graph por página; la ficha y la tienda del comercio dicen de qué se
 *     tratan (y la ficha trae sus datos estructurados);
 *   · «Compartir por WhatsApp» en la ficha y en la tienda, con el precio del día;
 *   · accesibilidad con axe-core (npm) en las páginas principales de cada rol,
 *     en escritorio y en el móvil: ninguna violación seria ni crítica; el
 *     diálogo retiene y devuelve el foco, «Saltar al contenido», los menús
 *     dicen si están abiertos y el menú lateral cerrado del móvil no recibe
 *     el foco;
 *   · rendimiento: el peso de cada superficie y que la tienda no carga los
 *     módulos del Seller Center ni del Backoffice;
 *   · con servidor: los errores del navegador, las promesas sin manejar y las
 *     RPC que fallan llegan a admin/sistema sin datos personales (los lee una
 *     cuenta real; la de prueba, solo cuántos); admin/sistema muestra las
 *     tareas y una cuenta real corre una (con RYM_PGDATABASE); la última
 *     vista de «Mis pedidos» se ve sin servidor, solo en su sesión, y cerrar
 *     sesión la borra; en modo local, nada sale del navegador;
 *   · con RYM_CONFIG.demo = false: ni cuentas de prueba, ni «beta», ni
 *     «Reiniciar datos de la demo» (con servidor).
 * Con su propio servidor estático (la configuración del backend de la prueba
 * va en rym-config.js, nunca la de la nube) y el service worker permitido:
 *   · la app es instalable (manifest e íconos, sin errores de instalación de
 *     Chromium), el service worker guarda el armazón con su versión y nada de
 *     la API; un cambio en rym-config.js llega en la visita siguiente (sin
 *     regenerar) y lo demás se revalida en segundo plano; sin señal la tienda
 *     abre desde la caché (con la última configuración) y lo no guardado
 *     lleva a sin-conexion.html.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const { iniciar } = require('./e2e-comun');

const RAIZ = path.join(__dirname, '..');
const AXE = require('axe-core').source;
const BD = process.env.RYM_PGDATABASE || '';
const REAL = 'e2e-plataforma@rym-local.test';

function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}
const lit = (v) => "'" + String(v).replace(/'/g, "''") + "'";
async function rpc(fn, args) {
  const URL_API = (process.env.RYM_SUPABASE_URL || '').replace(/\/+$/, '');
  const r = await fetch(`${URL_API}/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(args || {}),
    headers: { apikey: process.env.RYM_SUPABASE_KEY, 'content-type': 'application/json' } });
  const texto = await r.text();
  let dato = null;
  try { dato = JSON.parse(texto); } catch (e) { }
  return { ok: r.ok, status: r.status, texto, dato };
}
/* Una cuenta real de superadministración con la 2FA activa y la sesión
   elevada (solo con RYM_PGDATABASE): su ficha de sesión. cerrarReal() la
   desactiva y borra sus sesiones. */
function sesionReal() {
  return psql(`insert into rym.usuarios (email, clave_hash, nombre, rol)
      values (${lit(REAL)}, extensions.crypt(encode(extensions.gen_random_bytes(18), 'hex'), extensions.gen_salt('bf', 4)), 'Dueña E2E Plataforma', 'superadmin')
      on conflict (email) do update set rol = 'superadmin', activo = true, bloqueado = false;
    insert into rym.usuarios_2fa (usuario_id, secreto, activo, activado)
      select id, rym_privado.cifrar_2fa(extensions.gen_random_bytes(20)), true, now() from rym.usuarios where email = ${lit(REAL)}
      on conflict (usuario_id) do update set activo = true;
    select rym_privado.abrir_sesion(id) from rym.usuarios where email = ${lit(REAL)};
    update rym.sesiones set elevada_hasta = now() + interval '10 minutes' where usuario_id = (select id from rym.usuarios where email = ${lit(REAL)});`)
    .split('\n').map((l) => l.trim()).find((l) => /^[0-9a-f]{64}$/.test(l));
}
function cerrarReal() {
  psql(`delete from rym.sesiones where usuario_id = (select id from rym.usuarios where email = ${lit(REAL)});
        update rym.usuarios set activo = false where email = ${lit(REAL)};`);
}
/* hoy en Cuba (America/Havana: UTC−5 en invierno, UTC−4 en verano), «08/12/2026» */
function hoyCuba() {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Havana', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-');
  return d[2] + '/' + d[1] + '/' + d[0];
}

/* Un servidor estático propio para el service worker: rym-config.js es el de
   la prueba (el backend local o ninguno), nunca el de la nube. */
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
function servidor(sitio) {
  /* sitio.config: lo que sirve como rym-config.js; sitio.extra[ruta]: texto
     que se agrega al final de ese archivo (un archivo «publicado sin regenerar») */
  const srv = http.createServer((req, res) => {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (ruta === '/assets/js/rym-config.js') {
      res.writeHead(200, { 'content-type': TIPOS['.js'], 'cache-control': 'no-cache' });
      res.end('window.RYM_CONFIG = ' + JSON.stringify(sitio.config) + ';');
      return;
    }
    if (sitio.extra && sitio.extra[ruta] != null && fs.existsSync(path.join(RAIZ, ruta))) {
      res.writeHead(200, { 'content-type': TIPOS[path.extname(ruta)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(fs.readFileSync(path.join(RAIZ, ruta), 'utf8') + sitio.extra[ruta]);
      return;
    }
    const archivo = path.join(RAIZ, path.normalize(ruta === '/' ? '/index.html' : ruta));
    if (!archivo.startsWith(RAIZ) || /node_modules|\.git/.test(archivo) || !fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) {
      res.writeHead(404); res.end('no'); return;
    }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(archivo)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(archivo).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ srv, url: 'http://127.0.0.1:' + srv.address().port })));
}

(async () => {
  const t = await iniciar();
  const { p, ctx, prueba, pruebaSolo } = { p: t.p, ctx: t.ctx, prueba: t.prueba.bind(t), pruebaSolo: t.pruebaSolo.bind(t) };
  const abrir = (r, q) => t.abrir(r, q);
  const login = (r) => t.login(r);
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');
  const remoto = t.modo === 'remoto';

  /* un producto publicado de la demo para la ficha */
  await abrir('tienda/inicio');
  const producto = await p.evaluate(() => {
    const x = RYM.catalogoPublico().find((y) => y.sellerId === 'SEL-014') || RYM.catalogoPublico()[0];
    return { sku: x.sku, nombre: x.nombre, precio: RYM.fmtPrecio(x.precioUsd), usd: x.precioUsd, seller: x.sellerId };
  });

  /* su página para buscadores (/comida/…/) si la tiene; si no (los datos de demostración), la ficha con su SKU */
  const comida = JSON.parse(fs.readFileSync(path.join(RAIZ, 'tools', 'direcciones-comida.json'), 'utf8')).productos[producto.sku];
  const suDireccion = (x) => x.includes(remoto && comida ? '/comida/' + comida.dir + '/' : 'producto.html?sku=' + producto.sku);

  /* ================= Lo generado ================= */
  await prueba('lo generado está al día (páginas, service worker, sitemap y robots) y el recorte de iconos tiene todos los usados', async () => {
    const g = spawnSync('python3', [path.join(RAIZ, 'tools', 'generar_paginas.py'), '--comprobar'], { encoding: 'utf8' });
    if (g.status !== 0) throw new Error((g.stdout + g.stderr).trim());
    const f = spawnSync('python3', [path.join(RAIZ, 'tools', 'fuentes.py'), '--comprobar'], { encoding: 'utf8' });
    if (f.status !== 0) throw new Error((f.stdout + f.stderr).trim());
  });

  /* ================= SEO ================= */
  await prueba('index solo en lo público de la tienda; el resto con noindex; cada página con su título y descripción', async () => {
    const leer = async (r) => (await fetch(t.BASE + '/' + r)).text();
    const publicas = ['index.html', 'app/tienda/inicio.html', 'app/tienda/resultados.html', 'app/tienda/producto.html', 'app/tienda/seller.html'];
    const privadas = ['entrar.html', 'app/tienda/carrito.html', 'app/tienda/checkout.html', 'app/tienda/pedidos.html', 'app/tienda/cuenta.html',
      'app/seller/panel.html', 'app/admin/panel.html', 'app/admin/sistema.html', 'app/acceso/clave.html', 'sin-conexion.html'];
    for (const r of publicas) {
      const h = await leer(r);
      if (!/<meta name="robots" content="index, follow"\/>/.test(h)) throw new Error(r + ' no es indexable');
      if (!/<meta property="og:title"/.test(h) || !/<meta property="og:image" content="https?:\/\/[^"]+compartir\.jpg"/.test(h)) throw new Error(r + ' sin Open Graph');
      if (!/<meta name="description" content="[^"]{40,}"/.test(h)) throw new Error(r + ' sin descripción');
    }
    for (const r of privadas) {
      const h = await leer(r);
      if (!/<meta name="robots" content="noindex, nofollow"\/>/.test(h)) throw new Error(r + ' se puede indexar');
      if (/og:title/.test(h)) throw new Error(r + ' trae Open Graph');
    }
    const ini = await leer('app/tienda/inicio.html');
    if (!/<title>Rico y Más: comida y combos a domicilio en La Habana, Cuba<\/title>/.test(ini) || !/rel="canonical" href="https?:\/\/[^/"]+\/"/.test(ini)) throw new Error('inicio sin título o canónica');
    if (!/<meta name="description" content="[^"]*Cuba[^"]*"/.test(ini) || /Venezuela|bolívar/i.test(ini)) throw new Error('la descripción del inicio no habla de Cuba');
    if (/rel="canonical"/.test(await leer('app/tienda/producto.html'))) throw new Error('la ficha trae una canónica fija (juntaría todos los productos)');
    if (!/<title>Mis pedidos · Rico y Más<\/title>/.test(await leer('app/tienda/pedidos.html'))) throw new Error('título de Mis pedidos');
    const mapa = await leer('sitemap.xml');
    const robots = await leer('robots.txt');
    /* el mapa solo trae páginas que contestan una búsqueda (tools/e2e-buscadores.js las revisa una por una) */
    if (!/<loc>https?:\/\/[^/<]+\/<\/loc>/.test(mapa) || !/\/comida\//.test(mapa) || /\/app\/|carrito/.test(mapa)) throw new Error('sitemap: ' + mapa.slice(0, 600));
    if (!/Disallow: .*\/app\/admin\//.test(robots) || !/Sitemap: https?:\/\/\S+\/sitemap\.xml/.test(robots)) throw new Error('robots: ' + robots);
    /* páginas de aterrizaje (tools/aterrizajes.py): texto sin JavaScript, solo La Habana, preguntas frecuentes y en el sitemap */
    for (const slug of ['enviar-comida-a-cuba', 'combos-de-comida-para-cuba', 'delivery-la-habana', 'regalos-a-cuba', 'mercado-online-cuba', 'envios-a-cuba-desde-miami']) {
      const h = await leer(slug + '/');
      if (!/<meta name="robots" content="index, follow"\/>/.test(h) || !/<h1>[^<]{10,}<\/h1>/.test(h)) throw new Error(slug + ': no es indexable o no tiene h1');
      if (!new RegExp('rel="canonical" href="https?://[^"]+/' + slug + '/"').test(h) || !mapa.includes('/' + slug + '/</loc>')) throw new Error(slug + ': canónica o sitemap');
      if (!/solo en La Habana/.test(h) || /<script(?![^>]*application\/ld\+json)/.test(h)) throw new Error(slug + ': no dice «solo La Habana» o trae scripts');
      const ld = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      if (!ld['@graph'].some((x) => x['@type'] === 'FAQPage' && x.mainEntity.length >= 6)) throw new Error(slug + ': sin FAQPage');
    }
  });

  await prueba('la ficha dice de qué producto se trata: título, Open Graph, canónica propia y datos estructurados con su precio en dólares', async () => {
    await abrir('tienda/producto?sku=' + producto.sku);
    const m = await p.evaluate(() => ({
      titulo: document.title,
      og: (document.querySelector('meta[property="og:title"]') || {}).content,
      desc: (document.querySelector('meta[name="description"]') || {}).content,
      url: (document.querySelector('meta[property="og:url"]') || {}).content,
      canon: (document.querySelector('link[rel="canonical"]') || {}).href,
      ld: (document.querySelector('script[data-rym-ld]') || {}).textContent
    }));
    const ld = JSON.parse(m.ld || '{}');
    if (!m.titulo.startsWith(producto.nombre) || m.og !== producto.nombre || !m.desc.includes(producto.precio)) throw new Error(JSON.stringify(m).slice(0, 300));
    if (!suDireccion(m.url) || m.canon !== m.url) throw new Error('canónica: ' + m.url + ' / ' + m.canon);
    /* Rico y Más vende solo en dólares: la oferta va en USD con el precio de la ficha */
    if (ld['@type'] !== 'Product' || ld.sku !== producto.sku || ld.offers.priceCurrency !== 'USD' || !(Number(ld.offers.price) > 0) ||
        Number(ld.offers.price) !== Math.round(producto.usd * 100) / 100 ||
        !/InStock|OutOfStock/.test(ld.offers.availability) || ld.aggregateRating) throw new Error('datos estructurados: ' + m.ld);
  });

  await prueba('«Compartir por WhatsApp» en la ficha con el precio del día y el enlace al producto', async () => {
    const a = p.locator('[data-rym-compartir]').first();
    const enlace = await a.getAttribute('href');
    const texto = decodeURIComponent(enlace.replace(/^https:\/\/wa\.me\/\?text=/, ''));
    if (!/^https:\/\/wa\.me\/\?text=/.test(enlace) || !texto.includes(producto.nombre) || !texto.includes(producto.precio) ||
        !texto.includes('precio del ' + hoyCuba()) || !suDireccion(texto) || /Bs\.|bolívar|tasa/i.test(texto)) throw new Error(texto);
    if (await a.getAttribute('target') !== '_blank' || !/noopener/.test(await a.getAttribute('rel'))) throw new Error('el enlace no abre aparte');
  });

  await prueba('«Compartir por WhatsApp» en la tienda del comercio, con precios en dólares (sin tasa de cambio); su título y su vista previa son los del comercio', async () => {
    await abrir('tienda/seller?id=' + producto.seller);
    const enlace = await p.locator('[data-rym-compartir]').first().getAttribute('href');
    const texto = decodeURIComponent(enlace.replace(/^https:\/\/wa\.me\/\?text=/, ''));
    const nombre = await p.locator('main section h1').innerText();
    const og = await p.evaluate(() => (document.querySelector('meta[property="og:title"]') || {}).content);
    /* Rico y Más trabaja solo en dólares: el mensaje lo dice y no trae una tasa de cambio ni bolívares */
    if (!texto.includes(nombre) || !/precios en dólares/.test(texto) || !/entrega a tu familia en Cuba/.test(texto) ||
        /tasa|Bs\.|bolívar|por USD/i.test(texto) || !texto.includes('seller.html?id=' + producto.seller)) throw new Error(texto);
    if (og !== nombre || !(await p.title()).startsWith(nombre)) throw new Error('vista previa: ' + og);
  });

  /* ================= Accesibilidad ================= */
  const PAGINAS = {
    visitante: ['tienda/inicio', 'tienda/resultados?q=tel', 'tienda/producto?sku=' + producto.sku, 'tienda/seller?id=' + producto.seller, 'tienda/carrito'],
    comprador: ['tienda/inicio', 'tienda/pedidos', 'tienda/cuenta', 'tienda/checkout', 'tienda/direcciones', 'tienda/favoritos'],
    seller: ['seller/panel', 'seller/catalogo', 'seller/pedidos', 'seller/finanzas', 'seller/envios', 'seller/comercio'],
    superadmin: ['admin/panel', 'admin/sellers', 'admin/moderacion', 'admin/pedidos', 'admin/usuarios', 'admin/auditoria', 'admin/sistema'],
    finanzas: ['admin/conciliacion', 'admin/finanzas', 'admin/liquidaciones'],
    ops: ['admin/operaciones', 'admin/envios', 'admin/bandeja']
  };
  const MOVIL = ['tienda/inicio', 'tienda/pedidos', 'seller/panel', 'seller/finanzas', 'admin/panel', 'admin/auditoria', 'admin/sistema', 'admin/liquidaciones'];
  async function axe(nombre) {
    await p.evaluate(AXE);
    const r = await p.evaluate(() => axe.run(document, { runOnly: { type: 'tag',
      values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } }));
    return r.violations.map((v) => ({ pagina: nombre, id: v.id, impacto: v.impact, n: v.nodes.length,
      ejemplo: v.nodes[0] ? v.nodes[0].target.join(' ') : '' }));
  }
  const menores = {};
  const iconosTexto = [];
  let paginasRevisadas = 0;
  await prueba('axe-core: ninguna violación seria ni crítica en las páginas principales de cada rol (escritorio y móvil)', async () => {
    const graves = [];
    const revisar = async (nombre) => {
      for (const v of await axe(nombre)) {
        if (v.impacto === 'serious' || v.impacto === 'critical') graves.push(v);
        else menores[v.id] = (menores[v.id] || 0) + v.n;
      }
      /* de paso: un icono que no está en el recorte de la fuente se pinta como su nombre (ancho de texto) */
      await p.evaluate(() => document.fonts.ready);
      iconosTexto.push(...await p.evaluate((n) => Array.from(document.querySelectorAll('.material-symbols-outlined')).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.width > parseFloat(getComputedStyle(el).fontSize) * 1.6;
      }).map((el) => n + ': ' + el.textContent.trim()), nombre));
      paginasRevisadas++;
    };
    await p.goto(t.BASE + '/entrar.html', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-lista] button');
    await revisar('index');
    for (const [rol, paginas] of Object.entries(PAGINAS)) {
      if (rol === 'visitante') { await p.goto(t.BASE + '/entrar.html'); await p.evaluate(() => localStorage.clear()); } else await login(rol);
      for (const movil of [false, true]) {
        if (movil) await p.setViewportSize({ width: 390, height: 844 });
        for (const pg of paginas) {
          if (movil && !MOVIL.includes(pg) && pg !== paginas[0]) continue;
          await abrir(pg);
          await p.waitForTimeout(350);
          await revisar(rol + ':' + pg + (movil ? ' (móvil)' : ''));
        }
        if (movil) await p.setViewportSize({ width: 1440, height: 950 });
      }
    }
    if (graves.length) throw new Error(graves.map((v) => v.pagina + ' → ' + v.id + ' [' + v.impacto + '] ' + v.ejemplo).join(' | '));
  });
  if (Object.keys(menores).length) {
    console.log(t.amarillo('    (moderadas o menores, para revisar: ' + Object.entries(menores).map(([k, v]) => k + ' ×' + v).join(', ') + ')'));
  }

  await prueba('un diálogo toma el foco, no lo deja salir con Tab, Escape lo cierra y el foco vuelve a su botón', async () => {
    await p.goto(t.BASE + '/entrar.html');
    await p.evaluate(() => localStorage.clear());
    await abrir('tienda/inicio');
    /* con servidor, el inicio se repinta cuando llegan sus datos (y se llevaría el botón de la prueba): que termine antes */
    await p.waitForLoadState('networkidle');
    const r = await p.evaluate(async () => {
      const b = document.createElement('button');
      b.textContent = 'abrir';
      b.id = 'abrir-dialogo';
      document.querySelector('main').appendChild(b);
      b.focus();
      UI.confirmar('Confirmar algo', 'Texto del diálogo', { accion: 'Hacerlo', peligro: true, motivo: 'Motivo' }, () => { });
      const caja = document.querySelector('.rym-modal');
      return { dentro: caja.contains(document.activeElement), campo: document.activeElement.tagName,
        nombre: document.getElementById(caja.getAttribute('aria-labelledby')).textContent, inerte: document.getElementById('raiz').inert };
    });
    if (!r.dentro || r.campo !== 'TEXTAREA' || r.nombre !== 'Confirmar algo' || !r.inerte) throw new Error(JSON.stringify(r));
    for (let i = 0; i < 6; i++) await p.keyboard.press('Tab');
    if (!(await p.evaluate(() => document.querySelector('.rym-modal').contains(document.activeElement)))) throw new Error('el foco salió con Tab');
    await p.keyboard.press('Shift+Tab');
    if (!(await p.evaluate(() => document.querySelector('.rym-modal').contains(document.activeElement)))) throw new Error('el foco salió con Mayús+Tab');
    await p.keyboard.press('Escape');
    const fin = await p.evaluate(() => ({ abierto: !!document.querySelector('.rym-velo'), foco: document.activeElement.id, inerte: document.getElementById('raiz').inert }));
    if (fin.abierto || fin.foco !== 'abrir-dialogo' || fin.inerte) throw new Error(JSON.stringify(fin));
  });

  await prueba('«Saltar al contenido» es lo primero con el teclado y lleva al contenido; los menús dicen si están abiertos', async () => {
    await abrir('tienda/inicio');
    /* con servidor, el inicio se repinta cuando llegan sus datos (y el foco volvería al cuerpo): que termine antes */
    await p.waitForLoadState('networkidle');
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await p.keyboard.press('Tab');
    const primero = await p.evaluate(() => ({ texto: document.activeElement.textContent, visible: document.activeElement.getBoundingClientRect().top >= 0 }));
    if (primero.texto !== 'Saltar al contenido' || !primero.visible) throw new Error(JSON.stringify(primero));
    await p.keyboard.press('Enter');
    if (await p.evaluate(() => document.activeElement.id) !== 'contenido') throw new Error('no llevó al contenido');
    const btn = p.locator('[data-cuenta-btn]');
    if (await btn.getAttribute('aria-expanded') !== 'false') throw new Error('sin aria-expanded');
    await btn.click();
    if (await btn.getAttribute('aria-expanded') !== 'true') throw new Error('no dice que se abrió');
    await p.locator('#rym-panel-cuenta a, #rym-panel-cuenta button').first().focus();
    await p.keyboard.press('Escape');
    if (await btn.getAttribute('aria-expanded') !== 'false' || !(await p.locator('#rym-panel-cuenta').isHidden()) ||
        !(await p.evaluate(() => document.activeElement.hasAttribute('data-cuenta-btn')))) throw new Error('Escape no cerró el menú');
  });

  await prueba('en el móvil, el menú lateral cerrado no recibe el foco; abierto lo toma y Escape lo cierra', async () => {
    await login('seller');
    await p.setViewportSize({ width: 390, height: 844 });
    try {
      await abrir('seller/panel');
      const nav = p.locator('[data-nav]');
      if (!(await nav.evaluate((n) => n.inert))) throw new Error('el menú cerrado no está inerte');
      await p.locator('[data-abrir-nav]').click();
      const abierto = await p.evaluate(() => ({ inerte: document.querySelector('[data-nav]').inert,
        exp: document.querySelector('[data-abrir-nav]').getAttribute('aria-expanded'),
        foco: !!document.activeElement.closest('[data-nav]') }));
      if (abierto.inerte || abierto.exp !== 'true' || !abierto.foco) throw new Error(JSON.stringify(abierto));
      await p.keyboard.press('Escape');
      const cerrado = await p.evaluate(() => ({ inerte: document.querySelector('[data-nav]').inert,
        exp: document.querySelector('[data-abrir-nav]').getAttribute('aria-expanded'), foco: document.activeElement.hasAttribute('data-abrir-nav') }));
      if (!cerrado.inerte || cerrado.exp !== 'false' || !cerrado.foco) throw new Error(JSON.stringify(cerrado));
    } finally {
      await p.setViewportSize({ width: 1440, height: 950 });
    }
  });

  await prueba('ningún icono se pinta como texto en esas páginas (el recorte de la fuente tiene todos los que se ven)', async () => {
    if (paginasRevisadas < 30) throw new Error('solo se revisaron ' + paginasRevisadas + ' páginas');
    if (iconosTexto.length) throw new Error([...new Set(iconosTexto)].join(', '));
  });

  /* ================= Rendimiento ================= */
  await prueba('peso por superficie: la tienda no carga los módulos del Seller Center ni del Backoffice, y cada una cabe en su presupuesto', async () => {
    /* lo que baja cada página (scripts, hojas y las tres fuentes), medido en
       los archivos: en KB tal cual y comprimido con gzip (lo que viaja) */
    /* KB con gzip. Seller y admin suben 10 KB (9/12/2026) por el catálogo de demo de 112 productos de
       rym-datos.js, que va en el núcleo de todas las páginas; lo pendiente es cargarlo solo en modo local.
       La tienda sube 5 KB (12/12/2026) por el carrusel de la portada y los banners de la casa
       (rym-mod-portada-tienda.js, solo en tienda/inicio: el Seller Center y el Backoffice no lo bajan).
       Las tres suben 5 KB (28/12/2026) por la ficha nueva: barra fija de compra, atajos, filtros con su número y los
       avisos de sin conexión, que viven en rym-mod-catalogo.js, rym-app.js y rym.css (los cargan las tres) */
    const PRESUPUESTO = { tienda: 370, seller: 415, admin: 465 };
    const FUENTES = ['opensans.woff2', 'opensans-condensada.woff2', 'material-symbols-subset.woff2', 'jetbrains-500.woff2'].map((f) => path.join(RAIZ, 'assets', 'fuentes', f));
    const medidas = {};
    for (const [sup, pagina] of [['tienda', 'app/tienda/inicio.html'], ['seller', 'app/seller/panel.html'], ['admin', 'app/admin/panel.html']]) {
      const html = fs.readFileSync(path.join(RAIZ, pagina), 'utf8');
      const refs = [...html.matchAll(/<script src="([^"]+)"|<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1] || m[2]);
      const archivos = refs.map((r) => path.join(RAIZ, path.dirname(pagina), r)).concat(FUENTES);
      let crudo = 0, viaja = 0;
      for (const a of archivos) {
        const b = fs.readFileSync(a);
        crudo += b.length;
        viaja += /\.woff2$/.test(a) ? b.length : zlib.gzipSync(b, { level: 9 }).length;
      }
      medidas[sup] = { kb: Math.round(crudo / 1024), gzip: Math.round(viaja / 1024), scripts: refs.filter((r) => /\.js$/.test(r)).map((r) => path.basename(r)) };
    }
    const t1 = medidas.tienda.scripts;
    if (t1.some((x) => /-(admin|seller|ops)\.js$/.test(x) || /^rym-vistas-(admin|seller)\.js$/.test(x))) throw new Error('la tienda carga: ' + t1.join(', '));
    if (!medidas.admin.scripts.includes('rym-mod-plataforma-admin.js') || medidas.seller.scripts.includes('rym-mod-plataforma-admin.js')) throw new Error('admin/sistema fuera del Backoffice');
    console.log(t.amarillo('    peso de carga: ' + Object.entries(medidas).map(([k, v]) => k + ' ' + v.kb + ' KB (' + v.gzip + ' KB con gzip, ' + v.scripts.length + ' scripts)').join(' · ')));
    for (const k of Object.keys(PRESUPUESTO)) if (medidas[k].gzip > PRESUPUESTO[k]) throw new Error(k + ': ' + medidas[k].gzip + ' KB > ' + PRESUPUESTO[k]);
    /* en el navegador, la tienda de verdad no pide nada del Seller Center ni del Backoffice */
    const pedidos = [];
    const oir = (req) => pedidos.push(req.url());
    p.on('request', oir);
    await abrir('tienda/inicio');
    p.off('request', oir);
    if (pedidos.some((u) => /rym-mod-[a-z-]*-(admin|seller|ops)\.js|rym-vistas-(admin|seller)\.js/.test(u))) throw new Error('pidió: ' + pedidos.join(', '));
  });

  /* ================= Observabilidad ================= */
  const marca = 'e2e' + Date.now().toString(36);
  await pruebaSolo('remoto', 'los errores del navegador, las promesas sin manejar y las RPC que fallan llegan a admin/sistema sin datos personales', async () => {
    if (BD) psql(`delete from rym.topes_plataforma where tipo = 'errores'`);
    await p.goto(t.BASE + '/entrar.html');
    await p.evaluate(() => localStorage.clear());
    await abrir('tienda/inicio');
    const enviados = [];
    const oir = (req) => { if (/rym_error_cliente/.test(req.url())) enviados.push(req.postDataJSON()); };
    p.on('request', oir);
    await p.evaluate((m) => {
      setTimeout(() => { throw new Error('Fallo ' + m + ' de ana@correo.com con +53 52345678'); }, 0);
      Promise.reject(new Error('Promesa ' + m));
      RYM.api('rym_funcion_que_no_existe_' + m.replace(/[^a-z0-9]/g, ''), {}).catch(() => { });
    }, marca);
    /* el aviso de la RPC sale cuando vuelve su 404: contra la nube puede tardar más de 1,5 s */
    for (let i = 0; i < 40 && enviados.length < 3; i++) await p.waitForTimeout(200);
    await p.waitForTimeout(300);
    p.off('request', oir);
    const tipos = enviados.map((x) => x.p_datos.tipo).sort().join(',');
    if (tipos !== 'error,promesa,rpc') throw new Error('enviados: ' + JSON.stringify(enviados).slice(0, 400));
    if (/ana@|52345678/.test(JSON.stringify(enviados))) throw new Error('el navegador envió datos personales');
    const rpcFalla = enviados.find((x) => x.p_datos.tipo === 'rpc').p_datos;
    if (!/PGRST/.test(rpcFalla.codigo) || !/^rym_funcion_que_no_existe/.test(rpcFalla.rpc)) throw new Error(JSON.stringify(rpcFalla));
    /* la cuenta de prueba (contraseña pública) solo ve cuántos */
    const ses = (await rpc('rym_acceder', { p_email: 'superadmin@demo.ricoymas', p_clave: 'demo1234' })).dato.sesion;
    const sisDemo = await rpc('rym_sistema', { p_sesion: ses });
    const e = (sisDemo.dato && sisDemo.dato.errores) || {};
    if (sisDemo.dato.detalle !== false || (e.recientes || []).length || !(Number((e.por_tipo || {}).rpc) >= 1) || JSON.stringify(e).includes(marca)) {
      throw new Error('la cuenta de prueba ve el detalle: ' + JSON.stringify(e).slice(0, 300));
    }
    if (!BD) { console.log(t.amarillo('    (sin RYM_PGDATABASE: el detalle con una cuenta real se omite)')); return; }
    const real = sesionReal();
    try {
      const sis = await rpc('rym_sistema', { p_sesion: real });
      const mios = (sis.dato.errores.recientes || []).filter((x) => (x.mensaje + (x.rpc || '')).includes(marca.replace(/[^a-z0-9]/g, '')) || x.mensaje.includes(marca));
      if (mios.length < 3 || !mios.every((x) => x.vista === 'tienda/inicio' && x.pagina === '/app/tienda/inicio.html' && x.version)) {
        throw new Error('en admin/sistema: ' + JSON.stringify(mios).slice(0, 400));
      }
    } finally {
      cerrarReal();
    }
  }, /Fallo e2e|Promesa e2e|404|Not Found/);

  /* En el proyecto compartido la base se traba unos segundos con las tareas de
     pg_cron de todas las apps: una llamada que pasa el statement_timeout
     (57014) se deshizo entera y se repite sola; un 502 del gateway, no. */
  await pruebaSolo('remoto', 'una llamada que la base canceló por tiempo (57014) se repite sola; un 502 del gateway no se repite', async () => {
    const patron = '**/rest/v1/rpc/rym_cargar';
    let llamadas = 0;
    await p.route(patron, (r) => {
      llamadas++;
      if (llamadas === 1) {
        return r.fulfill({ status: 500, contentType: 'application/json',
          body: JSON.stringify({ code: '57014', details: null, hint: null, message: 'canceling statement due to statement timeout' }) });
      }
      return r.continue();
    });
    try {
      await abrir('tienda/categorias');
      await p.waitForSelector('#raiz main h1', { timeout: 15000 });
      if (llamadas !== 2) throw new Error('rym_cargar se llamó ' + llamadas + ' veces (se esperaban 2)');
      if (/tardó demasiado|no está disponible/.test(await p.locator('#raiz').innerText())) throw new Error('la página mostró el error en vez de repetir');
    } finally {
      await p.unroute(patron);
    }
    let gateway = 0;
    await p.route(patron, (r) => { gateway++; return r.fulfill({ status: 502, contentType: 'text/html', body: '<html>Bad gateway</html>' }); });
    try {
      await p.goto(t.BASE + '/app/tienda/categorias.html', { waitUntil: 'domcontentloaded' });
      await p.waitForTimeout(4500);
      if (gateway !== 1) throw new Error('un 502 se repitió: ' + gateway + ' llamadas');
    } finally {
      await p.unroute(patron);
    }
  }, /502|Bad gateway|no está disponible|status of 50[02]/);

  await pruebaSolo('local', 'en modo local los errores no salen del navegador', async () => {
    await abrir('tienda/inicio');
    const salidas = [];
    const oir = (req) => { if (!req.url().startsWith(t.BASE)) salidas.push(req.url()); };
    p.on('request', oir);
    await p.evaluate(() => { setTimeout(() => { throw new Error('Fallo local de prueba'); }, 0); });
    await p.waitForTimeout(600);
    p.off('request', oir);
    if (salidas.length) throw new Error('salió: ' + salidas.join(', '));
  }, /Fallo local de prueba/);

  /* ================= admin/sistema ================= */
  await prueba('admin/sistema: la superadministración ve el estado de las tareas (o, sin servidor, por qué no hay)', async () => {
    await login('superadmin');
    await abrir('admin/panel');
    if (!(await p.locator('aside[data-nav] a', { hasText: 'Sistema' }).count())) throw new Error('falta en el menú');
    await abrir('admin/sistema');
    if (!remoto) {
      if (!/necesita el servidor/.test(await p.locator('main').innerText())) throw new Error('sin aviso de servidor');
      return;
    }
    await p.locator('[data-sistema] table').first().waitFor({ timeout: 10000 });
    const texto = await p.locator('[data-sistema]').innerText();
    for (const x of ['sla', 'pagos', 'almacenamiento', 'mantenimiento', 'archivos', 'Moneda', 'Solo USD', 'Bandeja de salida', 'Errores recientes', 'Almacenamiento', 'pg_cron']) {
      if (!texto.includes(x)) throw new Error('falta «' + x + '»');
    }
    /* Rico y Más trabaja solo en dólares: ni la tasa del BCV ni su tarea */
    if (/BCV|bolívar|Bs\./.test(texto) || await p.locator('[data-correr="tasa"]').count()) throw new Error('admin/sistema sigue con la tasa de cambio: ' + texto.slice(0, 300));
    if (!/cada 15 minutos/.test(texto) || !/La corre su función/.test(texto)) throw new Error('horarios o estados: ' + texto.slice(0, 300));
    if (!(await p.locator('[data-correr="sla"]').isDisabled()) || !(await p.locator('[data-programar]').isDisabled())) {
      throw new Error('una cuenta de prueba puede correr o programar');
    }
    if (!(await p.locator('[data-errores-sin-detalle]').count())) throw new Error('la cuenta de prueba no dice que los errores son solo para el equipo');
  });
  await pruebaSolo('remoto', 'admin/sistema: una cuenta real con sesión elevada corre una tarea y la ve en su última corrida', async () => {
    if (!BD) { console.log(t.amarillo('    (sin RYM_PGDATABASE: se omite la cuenta real)')); return; }
    psql(`delete from rym.tareas_ejecuciones where tarea = 'mantenimiento' and origen = 'manual'`);
    const ses = sesionReal();
    try {
      await p.goto(t.BASE + '/entrar.html');
      await p.evaluate((s) => { localStorage.clear(); localStorage.setItem('rym.sesion.remota.v1', JSON.stringify({ token: s })); }, ses);
      await abrir('admin/sistema');
      const boton = p.locator('[data-correr="mantenimiento"]');
      await boton.waitFor({ timeout: 10000 });
      await boton.click();
      await t.aviso('Tarea «mantenimiento» terminada');
      await p.waitForFunction(() => /a mano \(Dueña E2E Plataforma\)/.test((document.querySelector('[data-correr="mantenimiento"]') || {}).closest
        ? document.querySelector('[data-correr="mantenimiento"]').closest('tr').innerText : ''), null, { timeout: 10000 });
      if (await p.locator('[data-errores-sin-detalle]').count()) throw new Error('la cuenta real ve los errores sin detalle');
    } finally {
      cerrarReal();
      await p.goto(t.BASE + '/entrar.html');
      await p.evaluate(() => localStorage.clear());
    }
  });

  /* ================= Sin conexión: copia de «Mis pedidos» ================= */
  await pruebaSolo('remoto', 'sin servidor, la tienda muestra la última copia de «Mis pedidos» de esta sesión; otra sesión no la ve y cerrar sesión la borra', async () => {
    await login('comprador');
    await abrir('tienda/pedidos');
    const ids = await p.evaluate(() => RYM.estado.pedidos.filter((x) => x.compradorEmail === RYM.sesion().email).slice(0, 3).map((x) => x.id));
    if (!ids.length) throw new Error('la compradora demo no tiene pedidos');
    const copia = await p.evaluate(() => JSON.parse(localStorage.getItem('rym.sinconexion.v1') || 'null'));
    if (!copia || !copia.pedidos.length || /direcci|telefono|destino/i.test(JSON.stringify(copia).replace(/"texto":"[^"]*"/g, ''))) {
      throw new Error('copia: ' + JSON.stringify(copia).slice(0, 300));
    }
    /* el servidor deja de responder */
    const api = process.env.RYM_SUPABASE_URL.replace(/\/+$/, '');
    await ctx.route(api + '/**', (r) => r.abort('internetdisconnected'));
    try {
      await p.goto(t.BASE + '/app/tienda/pedidos.html', { waitUntil: 'domcontentloaded' });
      await p.locator('[data-copia-pedidos]').waitFor({ timeout: 15000 });
      const texto = await p.locator('main').innerText();
      if (!ids.every((id) => texto.includes(id)) || !/Copia guardada en este dispositivo/.test(texto)) throw new Error(texto.slice(0, 300));
      /* otra sesión en el mismo navegador (otro token): no la ve */
      await p.evaluate(() => localStorage.setItem('rym.sesion.remota.v1', JSON.stringify({ token: 'f'.repeat(64) })));
      await p.goto(t.BASE + '/app/tienda/pedidos.html', { waitUntil: 'domcontentloaded' });
      await p.locator('[data-reintentar]').waitFor({ timeout: 15000 });
      if (await p.locator('[data-copia-pedidos]').count()) throw new Error('otra sesión ve la copia');
      const ajena = await p.evaluate(() => { localStorage.removeItem('rym.sesion.remota.v1'); return true; });
      await p.goto(t.BASE + '/sin-conexion.html?desde=app/tienda/pedidos.html', { waitUntil: 'domcontentloaded' });
      if (!ajena || await p.locator('[data-copia-pedidos]').count()) throw new Error('sin-conexion.html muestra la copia sin la sesión');
    } finally {
      await ctx.unroute(api + '/**');
    }
    await login('comprador');
    await abrir('tienda/pedidos');
    if (!(await p.evaluate(() => !!localStorage.getItem('rym.sinconexion.v1')))) throw new Error('no volvió a guardar la copia');
    await p.locator('[data-cuenta-btn]').click();
    await p.locator('[data-salir]').click();
    await p.waitForURL(/entrar\.html/);
    if (await p.evaluate(() => localStorage.getItem('rym.sinconexion.v1'))) throw new Error('cerrar sesión no borró la copia');
  }, /internetdisconnected|Failed to load|ERR_/);

  /* ================= Apagar la demo ================= */
  await prueba('con RYM_CONFIG.demo = false, el acceso no ofrece las cuentas de prueba y la tienda no dice «beta»', async () => {
    const cfg = remoto ? { supabaseUrl: process.env.RYM_SUPABASE_URL, supabaseKey: process.env.RYM_SUPABASE_KEY, tiempoReal: false, demo: false }
      : { supabaseUrl: '', supabaseKey: '', demo: false };
    const q = await ctx.newPage();
    try {
      await q.route('**/assets/js/rym-config.js', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.RYM_CONFIG = ' + JSON.stringify(cfg) + ';' }));
      await q.goto(t.BASE + '/entrar.html', { waitUntil: 'load' });
      const acceso = await q.evaluate(() => ({ cuentas: getComputedStyle(document.querySelector('[data-cuentas]')).display,
        beta: !!document.querySelector('[data-solo-demo]'), form: !!document.querySelector('form[data-paso=credenciales]') }));
      if (acceso.cuentas !== 'none' || acceso.beta || !acceso.form) throw new Error(JSON.stringify(acceso));
      await abrir('tienda/inicio', q);
      const pie = await q.locator('#raiz footer').innerText();
      if (/beta|ficticios/i.test(pie)) throw new Error('el pie dice: ' + pie.slice(0, 200));
      /* el menú de la cuenta de la superadministración (la única que reinicia
         con servidor; en la tienda su cabecera es la de un visitante): con
         servidor, sin «Reiniciar datos de la demo» (borraría los datos
         reales); en modo local (la copia de este navegador), sigue */
      await login('superadmin');
      await abrir('admin/panel', q);
      await q.locator('[data-cuenta-btn]').first().click();
      const reinicio = await q.locator('[data-reiniciar]').count();
      if (remoto ? reinicio : !reinicio) throw new Error('botón de reinicio ' + (reinicio ? 'visible' : 'ausente') + ' en modo ' + t.modo);
    } finally {
      await q.close();
      await p.goto(t.BASE + '/entrar.html');
      await p.evaluate(() => localStorage.clear());
    }
  });

  /* ================= PWA con service worker (servidor propio) ================= */
  const sitio = { config: remoto ? { supabaseUrl: process.env.RYM_SUPABASE_URL, supabaseKey: process.env.RYM_SUPABASE_KEY, tiempoReal: false }
    : { supabaseUrl: '', supabaseKey: '' }, extra: {} };
  const { srv, url: SITIO } = await servidor(sitio);
  const ctxSw = await t.navegador.newContext({ viewport: { width: 412, height: 915 }, serviceWorkers: 'allow' });
  await require('./e2e-comun').prepararContexto(ctxSw);
  /* por si acaso: nada de la nube */
  await ctxSw.route(/supabase\.co/, (r) => r.abort());
  const q = await ctxSw.newPage();
  const erroresSw = [];
  q.on('pageerror', (e) => erroresSw.push(e.message));

  await prueba('PWA: manifest con nombre, íconos (192, 512 y máscara) e inicio en la tienda; Chromium la da por instalable', async () => {
    await q.goto(SITIO + '/app/tienda/inicio.html', { waitUntil: 'load' });
    await q.waitForSelector('#raiz > *');
    const m = await (await fetch(SITIO + '/manifest.webmanifest')).json();
    const tam = (i) => i.sizes + ':' + (i.purpose || 'any');
    if (m.name !== 'Rico y Más' || m.display !== 'standalone' || !/^app\/tienda\/inicio\.html/.test(m.start_url) ||
        !['192x192:any', '512x512:any', '512x512:maskable'].every((x) => m.icons.map(tam).includes(x))) throw new Error(JSON.stringify(m));
    for (const i of m.icons) {
      const r = await fetch(SITIO + '/' + i.src);
      const b = Buffer.from(await r.arrayBuffer());
      const ancho = b.readUInt32BE(16), alto = b.readUInt32BE(20);
      if (!r.ok || ancho + 'x' + alto !== i.sizes) throw new Error(i.src + ' mide ' + ancho + 'x' + alto);
    }
    await q.evaluate(async () => { await navigator.serviceWorker.ready; return true; });
    const cdp = await ctxSw.newCDPSession(q);
    const inst = await cdp.send('Page.getInstallabilityErrors');
    const man = await cdp.send('Page.getAppManifest');
    /* «in-incognito» lo dice el contexto efímero de Playwright (las versiones
       nuevas de Chromium lo tratan como incógnito), no el manifest ni el
       service worker: no cuenta. Cualquier otro error, sí. */
    inst.installabilityErrors = (inst.installabilityErrors || []).filter((e) => e.errorId !== 'in-incognito');
    if ((inst.installabilityErrors || []).length || (man.errors || []).length) {
      throw new Error(JSON.stringify(inst.installabilityErrors) + ' ' + JSON.stringify(man.errors));
    }
  });

  await prueba('PWA: el service worker guarda el armazón con la versión de la página y nunca una respuesta de la API', async () => {
    await q.reload({ waitUntil: 'load' });
    await q.waitForSelector('#raiz > *');
    const r = await q.evaluate(async () => {
      const version = document.querySelector('meta[name="rym-version"]').content;
      const claves = await caches.keys();
      const c = await caches.open('rym-' + version);
      const urls = (await c.keys()).map((x) => x.url);
      return { controlada: !!navigator.serviceWorker.controller, version, claves, urls };
    });
    if (!r.controlada || r.claves.join() !== 'rym-' + r.version) throw new Error(JSON.stringify(r).slice(0, 300));
    for (const x of ['app/tienda/inicio.html', 'app/tienda/pedidos.html', 'assets/js/rym-app.js', 'assets/js/rym-config.js', 'sin-conexion.html', 'assets/fuentes/opensans.woff2']) {
      if (!r.urls.some((u) => u.endsWith('/' + x))) throw new Error('no guardó ' + x);
    }
    if (r.urls.some((u) => /rest\/v1|functions\/v1|rym-mod-[a-z-]*-(admin|seller|ops)\.js/.test(u) || !u.startsWith(SITIO))) {
      throw new Error('guardó de más: ' + r.urls.filter((u) => /rest|functions|admin|seller|ops/.test(u)).join(', '));
    }
  });

  await prueba('PWA: un cambio en rym-config.js (sin regenerar) llega en la visita siguiente; sin señal queda la última copia', async () => {
    const marcaConfig = 'cfg-' + Date.now().toString(36);
    sitio.config = Object.assign({}, sitio.config, { marca: marcaConfig });
    await q.reload({ waitUntil: 'load' });
    await q.waitForSelector('#raiz > *');
    const r = await q.evaluate(() => ({ marca: window.RYM_CONFIG.marca, controlada: !!navigator.serviceWorker.controller }));
    if (!r.controlada || r.marca !== marcaConfig) throw new Error('la visita siguiente usó: ' + JSON.stringify(r));
    const guardada = await q.evaluate(async () => (await (await caches.match(new URL('assets/js/rym-config.js', document.baseURI.replace(/app\/tienda\/.*$/, '')).href)).text()));
    if (!guardada.includes(marcaConfig)) throw new Error('la copia para sin señal no se actualizó: ' + guardada.slice(0, 200));
  });

  await prueba('PWA: lo servido desde la caché se revalida en segundo plano (un archivo publicado sin regenerar llega en la visita siguiente)', async () => {
    const marcaCss = '/* revalidada ' + Date.now().toString(36) + ' */';
    sitio.extra['/assets/css/rym.css'] = '\n' + marcaCss + '\n';
    try {
      const leer = () => q.evaluate(async () => (await (await caches.match(new URL('assets/css/rym.css', document.baseURI.replace(/app\/tienda\/.*$/, '')).href)).text()));
      if ((await leer()).includes(marcaCss)) throw new Error('la caché ya tenía la marca');
      await q.reload({ waitUntil: 'load' });
      await q.waitForSelector('#raiz > *');
      let revalidada = false;
      for (let i = 0; i < 40 && !revalidada; i++) {
        revalidada = (await leer()).includes(marcaCss);
        if (!revalidada) await q.waitForTimeout(250);
      }
      if (!revalidada) throw new Error('la copia guardada de rym.css no se revalidó');
      const version = await q.evaluate(() => document.querySelector('meta[name="rym-version"]').content);
      const claves = await q.evaluate(() => caches.keys());
      if (claves.join() !== 'rym-' + version) throw new Error('cachés: ' + claves.join());
    } finally {
      delete sitio.extra['/assets/css/rym.css'];
    }
  });

  await prueba('PWA: sin señal la tienda abre desde la caché y una página no guardada lleva a sin-conexion.html', async () => {
    /* sin señal de verdad: la página sin red (setOffline) y el sitio apagado (el
       service worker no hereda la emulación de Playwright, así que se apaga el servidor) */
    await ctxSw.setOffline(true);
    await new Promise((fin) => { srv.close(() => fin()); srv.closeAllConnections(); });
    try {
      await q.goto(SITIO + '/app/tienda/inicio.html?desde=prueba', { waitUntil: 'domcontentloaded' });
      await q.waitForSelector('#raiz > *', { timeout: 15000 });
      const texto = await q.locator('#raiz').innerText();
      if (remoto ? !/Estás sin conexión/.test(texto) : !/Rico y Más/.test(texto)) throw new Error(texto.slice(0, 200));
      /* «lo que ves abajo» solo cuando abajo hay una copia guardada; si no, dice que la página no está guardada */
      const copia = await q.locator('#raiz [data-copia-pedidos], #raiz [data-copia-carrito]').count();
      if (remoto && (copia ? !/Lo que ves abajo/.test(texto) : (/Lo que ves abajo/.test(texto) || !/no está guardada en este dispositivo/.test(texto)))) {
        throw new Error('sin señal, el texto no coincide con la copia (' + copia + '): ' + texto.slice(0, 200));
      }
      if (!(await q.evaluate(() => /^cfg-/.test(window.RYM_CONFIG.marca || '')))) throw new Error('sin señal no usó la última configuración guardada');
      await q.goto(SITIO + '/app/admin/sistema.html', { waitUntil: 'domcontentloaded' });
      await q.waitForURL(/sin-conexion\.html\?desde=app%2Fadmin%2Fsistema\.html|sin-conexion\.html\?desde=app\/admin\/sistema\.html/, { timeout: 10000 });
      if (!/Estás sin conexión/.test(await q.locator('main').innerText())) throw new Error('sin-conexion.html no se pintó');
    } finally {
      await ctxSw.setOffline(false);
    }
    const errores = erroresSw.filter((e) => !/Failed to fetch|NetworkError|internet/i.test(e));
    if (errores.length) throw new Error('errores: ' + errores.join(' | '));
  });

  await ctxSw.close();
  if (srv.listening) srv.close();

  await t.resumen('pruebas de la plataforma en verde.');
})().catch((e) => { console.error(e); process.exit(1); });
