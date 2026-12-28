#!/usr/bin/env node
/**
 * Pruebas de las páginas para buscadores (/, /comida/…, /categoria/…, las de
 * aterrizaje y las guías), del mapa del sitio y de la lectura del catálogo:
 *   · cada dirección del mapa existe, se puede indexar y es su propia canónica;
 *     nada privado se puede indexar; títulos y descripciones sin repetir;
 *   · los precios escritos son los del catálogo leído de la base
 *     (tools/catalogo-publicado.json) y los datos estructurados son válidos;
 *   · se leen sin JavaScript, pesan poco y no tienen enlaces rotos;
 *   · agotado se dice, retirado manda a su categoría, la dirección no cambia
 *     con el nombre, y un nombre raro no mete código en la página;
 *   · en el navegador: la raíz es la tienda, y el botón agrega una sola vez.
 *
 *   node tools/e2e-buscadores.js [urlBase]          # mismas variables que verificar-beta.js
 *   node tools/e2e-buscadores.js --solo-archivos    # sin navegador (la acción «Precios al día»)
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const falla = (m) => { throw new Error(m); };
const leer = (r) => fs.readFileSync(path.join(RAIZ, r), 'utf8');
const CAT = JSON.parse(leer('tools/catalogo-publicado.json'));
const DIRS = JSON.parse(leer('tools/direcciones-comida.json'));
const usd = (n) => '$' + n.toFixed(2).replace('.', ',');
const sinEntidades = (t) => t.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const uno = (h, re) => { const m = re.exec(h); return m ? sinEntidades(m[1]) : null; };
const titulo = (h) => uno(h, /<title>([^<]*)<\/title>/);
const descripcion = (h) => uno(h, /<meta name="description" content="([^"]*)"/);
const canonica = (h) => uno(h, /<link rel="canonical" href="([^"]*)"/);
const indexable = (h) => /<meta name="robots" content="index, follow"\/>/.test(h);
const texto = (h) => sinEntidades(((/<main[\s\S]*<\/main>/.exec(h) || [''])[0]).replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const datos = (h) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(h)[1])['@graph'];
function paginasHtml(dir, lista = []) {
  for (const f of fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true })) {
    const r = path.posix.join(dir, f.name);
    if (f.isDirectory()) { if (!/^(\.|node_modules|prototipo|referencias|docs|supabase|tools|sitio)/.test(r)) paginasHtml(r, lista); } else if (f.name.endsWith('.html')) lista.push(r);
  }
  return lista;
}
const MAPA = [...leer('sitemap.xml').matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><\/url>/g)].map((m) => ({ url: m[1], fecha: m[2], ruta: new URL(m[1]).pathname }));
const archivoDe = (ruta) => (ruta.replace(/^\//, '') + (ruta.endsWith('/') ? 'index.html' : ''));
const estatica = (ruta) => ruta !== '/';

/* ================= Sin navegador ================= */
const deArchivos = [
  ['el mapa del sitio: cada dirección existe, se puede indexar, es su propia canónica y trae la fecha de su último cambio', () => {
    if (MAPA.length < 90 || new Set(MAPA.map((x) => x.url)).size !== MAPA.length) falla(MAPA.length + ' direcciones (o repetidas)');
    const manana = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    for (const x of MAPA) {
      if (!fs.existsSync(path.join(RAIZ, archivoDe(x.ruta)))) falla(x.ruta + ' está en el mapa y no existe');
      const h = leer(archivoDe(x.ruta));
      if (!indexable(h) || /http-equiv="refresh"/.test(h)) falla(x.ruta + ' está en el mapa y no se puede indexar o salta a otra');
      if (canonica(h) !== x.url) falla(x.ruta + ': canónica ' + canonica(h));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.fecha) || x.fecha > manana) falla(x.ruta + ': fecha ' + x.fecha);
    }
    for (const p of CAT.productos) if (!MAPA.some((x) => x.ruta === '/comida/' + DIRS.productos[p.sku].dir + '/')) falla('falta en el mapa: ' + p.nombre);
    if (/\/app\/|resultados|carrito|entrar/.test(MAPA.map((x) => x.ruta).join(' '))) falla('el mapa trae páginas que no contestan una búsqueda');
  }],
  ['ninguna página privada se puede indexar, y lo que se puede indexar está en el mapa o es una vista pública de la tienda', () => {
    const publicas = /^app\/(tienda\/(inicio|resultados|producto|seller|categorias|combos)|ayuda\/[a-z-]+|legal\/[a-z-]+)\.html$/;
    const enMapa = new Set(MAPA.map((x) => archivoDe(x.ruta)));
    const paginas = paginasHtml('.');
    if (paginas.length < 150) falla('solo ' + paginas.length + ' páginas');
    for (const r of paginas) {
      const h = leer(r);
      if (indexable(h) && !enMapa.has(r) && !publicas.test(r)) falla(r + ' se puede indexar y no debería');
      if (/^(entrar|sin-conexion)\.html$|^app\/(seller|admin|reparto|acceso)\/|^app\/tienda\/(carrito|checkout|pago|pedido|cuenta|recibo|confirmacion)/.test(r) &&
        !/<meta name="robots" content="noindex/.test(h)) falla(r + ' es privada y se puede indexar');
    }
  }],
  ['títulos y descripciones: propios de cada página, sin repetir y de un largo que se lee en los resultados', () => {
    const vistos = {};
    for (const x of MAPA) {
      const h = leer(archivoDe(x.ruta)), t = titulo(h), d = descripcion(h);
      if (!t || t.length < 20 || t.length > 110) falla(x.ruta + ': título de ' + (t || '').length + ': ' + t);
      if (!d || d.length < 60 || d.length > 210) falla(x.ruta + ': descripción de ' + (d || '').length);
      for (const v of [t, d]) { if (vistos[v]) falla(x.ruta + ' repite de ' + vistos[v] + ': ' + v); vistos[v] = x.ruta; }
      if ((h.match(/<h1[\s>]/g) || []).length !== 1) falla(x.ruta + ': debe tener un solo h1');
    }
  }],
  ['los precios escritos son los del catálogo leído de la base, uno por uno', () => {
    for (const p of CAT.productos) {
      const ruta = 'comida/' + DIRS.productos[p.sku].dir + '/index.html', h = leer(ruta);
      if (!h.includes('<strong>' + usd(p.precio_usd) + '</strong>')) falla(ruta + ' no dice ' + usd(p.precio_usd));
      const o = datos(h).find((x) => x['@type'] === 'Product').offers;
      if (Number(o.price) !== p.precio_usd || o.priceCurrency !== 'USD') falla(ruta + ': datos estructurados con ' + o.price);
      if (/InStock/.test(o.availability) !== p.disponible) falla(ruta + ': disponibilidad');
    }
    /* en cualquier otra página: ni un precio que no salga del catálogo o de la zona de envío */
    const buenos = new Set(CAT.productos.map((p) => usd(p.precio_usd)));
    for (const n of [CAT.envio.tarifa_usd, CAT.envio.gratis_desde_usd, ...CAT.productos.map((p) => p.precio_usd)]) buenos.add('$' + n);
    for (const x of MAPA.filter((y) => !/^\/(comida|categoria|guias)\//.test(y.ruta))) {
      for (const m of (texto(leer(archivoDe(x.ruta))) + ' ' + titulo(leer(archivoDe(x.ruta)))).match(/\$\d+(,\d{2})?/g) || []) if (!buenos.has(m)) falla(x.ruta + ' dice ' + m + ' y no es un precio del catálogo');
    }
    for (const p of CAT.productos) if (!leer('mercado-online-cuba/index.html').includes(p.disponible ? usd(p.precio_usd) : 'Agotado')) falla('el catálogo completo no trae ' + p.nombre);
  }],
  ['datos estructurados: producto con oferta completa, migas en orden y el negocio en la portada; ni una reseña inventada', () => {
    for (const x of MAPA) {
      const g = datos(leer(archivoDe(x.ruta)));
      if (JSON.stringify(g).match(/aggregateRating|"review"|priceValidUntil/)) falla(x.ruta + ' trae valoraciones o vencimientos que no existen');
      const migas = g.find((y) => y['@type'] === 'BreadcrumbList');
      if (estatica(x.ruta)) {
        if (!migas) falla(x.ruta + ' sin migas');
        migas.itemListElement.forEach((y, i) => {
          if (y.position !== i + 1 || !y.name || !/^https:\/\//.test(y.item)) falla(x.ruta + ': migas ' + JSON.stringify(y));
          if (!fs.existsSync(path.join(RAIZ, archivoDe(new URL(y.item).pathname)))) falla(x.ruta + ': las migas llevan a ' + y.item);
        });
        if (migas.itemListElement.slice(-1)[0].item !== x.url) falla(x.ruta + ': las migas no terminan en ella');
      }
      if (/^\/comida\//.test(x.ruta)) {
        const p = g.find((y) => y['@type'] === 'Product');
        if (!p || !p.name || !p.sku || !p.description || p.url !== x.url || !/^https:\/\/.+\.(webp|jpg|png)/.test(p.image[0]) || !(Number(p.offers.price) > 0) || p.offers.url !== x.url) falla(x.ruta + ': producto incompleto');
        if (new URL(p.image[0]).hostname === new URL(x.url).hostname && !fs.existsSync(path.join(RAIZ, new URL(p.image[0]).pathname))) falla(x.ruta + ': la foto no existe');
      }
    }
    const tienda = datos(leer('index.html')).find((y) => y['@type'] === 'OnlineStore');
    if (!tienda || tienda.areaServed.name !== 'La Habana' || !tienda.logo) falla('la portada no dice quién vende y dónde');
  }],
  ['las guías: respuesta arriba, «cuándo no te conviene», una sola llamada, firma, fecha, fuentes y las cuentas bien hechas', () => {
    const rutas = MAPA.map((x) => x.ruta).filter((r) => /^\/guias\/./.test(r));
    if (rutas.length < 3) falla('solo ' + rutas.length + ' guías en el mapa');
    const llano = (x) => x.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const n = (t) => Number(t.replace('$', '').replace(',', '.')), porDir = {}, trozos = {};
    for (const p of CAT.productos) porDir[DIRS.productos[p.sku].dir] = p;
    for (const r of rutas) {
      const h = leer(archivoDe(r)), a = h.match(/<article>([\s\S]*?)<\/article>/)[1], t = llano(a), palabras = t.match(/[\wáéíóúñü]+/gi) || [];
      /* se escriben con 600 o más; con productos agotados las tablas se encogen y eso no debe frenar los precios al día */
      if (palabras.length < 400 || palabras.length > 1800) falla(r + ' tiene ' + palabras.length + ' palabras');
      if (!/<p class="corta">/.test(a) || !/Cuándo no te conviene/.test(t)) falla(r + ' sin la respuesta arriba o sin «cuándo no te conviene»');
      if ((a.match(/class="btn/g) || []).length !== 1) falla(r + ' debe tener una sola llamada');
      if ((a.match(/<details>/g) || []).length !== 3) falla(r + ' debe tener tres preguntas');
      if (!/con ayuda de IA/.test(t) || !/Última revisión del texto: \d+ de/.test(t)) falla(r + ' sin firma o sin fecha de revisión');
      if (/\b(CDC|FDA|Ready\.gov)\b/.test(t) && !/Fuentes: /.test(t)) falla(r + ' nombra una fuente y no la enlaza');
      /* cada fila: el precio del catálogo por la cantidad; y cada total, la suma con su envío */
      for (const tabla of a.match(/<table>[\s\S]*?<\/table>/g)) {
        let suma = 0;
        const cabeza = llano(tabla.match(/<thead>[\s\S]*?<\/thead>/)[0]);
        for (const f of tabla.match(/<tbody>[\s\S]*<\/tbody>/)[0].match(/<tr>[\s\S]*?<\/tr>/g)) {
          const d = f.match(/comida\/([a-z0-9-]+)\//);
          if (!d || !/Precio/.test(cabeza)) continue;
          const p = porDir[d[1]], celdas = f.match(/<td[^>]*>[\s\S]*?<\/td>/g).map((c) => llano(c).trim());
          if (!p.disponible) falla(r + ' ofrece ' + p.nombre + ', que está agotado');
          const cant = /Cant/.test(cabeza) ? Number(celdas[1]) : 1, dice = n(/La libra/.test(cabeza) ? celdas[1] : celdas[celdas.length - 1]);
          if (Math.abs(dice - p.precio_usd * cant) > 0.005) falla(r + ': ' + p.nombre + ' × ' + cant + ' dice ' + dice);
          suma += p.precio_usd * cant;
        }
        const pie = (tabla.match(/<tfoot>[\s\S]*<\/tfoot>/) || [''])[0];
        if (!pie) continue;
        const [comida, envio, total] = pie.match(/<td class="n">[^<]*/g).map((c) => c.replace(/.*>/, ''));
        const debe = suma >= CAT.envio.gratis_desde_usd ? 0 : CAT.envio.tarifa_usd;
        if (Math.abs(n(comida) - suma) > 0.005 || (envio === 'Gratis' ? 0 : n(envio)) !== debe || Math.abs(n(total) - suma - debe) > 0.005) falla(r + ': la compra no suma: ' + [comida, envio, total].join(' '));
        if (debe && suma + debe >= CAT.envio.gratis_desde_usd) falla(r + ': una compra de ' + comida + ' cuesta más que una con envío gratis');
      }
      trozos[r] = new Set(palabras.map((x, i) => palabras.slice(i, i + 5).join(' ').toLowerCase()));
    }
    for (const a of rutas) for (const b of rutas) if (a < b) {
      const igual = [...trozos[a]].filter((x) => trozos[b].has(x)).length / Math.min(trozos[a].size, trozos[b].size);
      if (igual > 0.3) falla(a + ' y ' + b + ' se parecen un ' + Math.round(igual * 100) + ' %');
    }
  }],
  ['se leen sin JavaScript: qué es, cuánto cuesta, dónde se entrega y en cuánto tiempo; ni un script', () => {
    for (const x of MAPA) {
      const h = leer(archivoDe(x.ruta)), t = texto(h);
      if (!/La Habana/.test(t) || !/24 a 48 horas/.test(t)) falla(x.ruta + ' no dice dónde ni cuándo');
      if (t.split(' ').length < (/^\/comida\//.test(x.ruta) ? 100 : 120)) falla(x.ruta + ' tiene muy poco texto');
      if (estatica(x.ruta) && /<script(?![^>]*application\/ld\+json)|\son[a-z]+\s*=/.test(h)) falla(x.ruta + ' trae scripts');
    }
    for (const p of CAT.productos) {
      const t = texto(leer('comida/' + DIRS.productos[p.sku].dir + '/index.html'));
      if (!t.includes(p.nombre) || !t.includes(usd(p.precio_usd))) falla(p.nombre + ': la página no lo dice');
      const trae = /Trae:\s*([^\n]+)/.exec(p.descripcion || '');
      if (trae) for (const c of trae[1].replace(/\.\s*$/, '').split(';')) if (!t.includes(c.trim())) falla(p.nombre + ' no dice que trae ' + c);
    }
  }],
  ['pesan poco: cada página para buscadores, con su hoja y sus letras y sin las fotos, menos de 300 KB', () => {
    const de = (r) => fs.statSync(path.join(RAIZ, r)).size;
    const fuentes = fs.readdirSync(path.join(RAIZ, 'assets/fuentes')).filter((f) => /^opensans.*\.woff2$/.test(f)).reduce((n, f) => n + de('assets/fuentes/' + f), 0);
    const fijo = de('assets/css/rym-paginas.css') + de('assets/fuentes/fuentes.css') + fuentes + de('assets/img/marca/logo-128.webp');
    for (const x of MAPA.filter((y) => estatica(y.ruta))) { const n = fijo + de(archivoDe(x.ruta)); if (n > 300 * 1024) falla(x.ruta + ' pesa ' + Math.round(n / 1024) + ' KB'); }
  }],
  ['ni un enlace roto: cada enlace, foto y hoja de esas páginas existe en el sitio', () => {
    const rotos = [];
    for (const r of paginasHtml('.').filter((y) => !y.startsWith('app/'))) {
      for (const m of leer(r).matchAll(/\s(?:href|src)="([^"]+)"/g)) {
        const u = sinEntidades(m[1]);
        if (/^(https?:|mailto:|tel:|data:|#)/.test(u)) continue;
        const d = new URL(u, 'http://x/' + r).pathname;
        const a = path.join(RAIZ, decodeURIComponent(d));
        if (!fs.existsSync(a) || (fs.statSync(a).isDirectory() && !fs.existsSync(path.join(a, 'index.html')))) rotos.push(r + ' → ' + u);
      }
    }
    if (rotos.length) falla(rotos.length + ' enlaces rotos: ' + rotos.slice(0, 4).join(' | '));
  }],
  ['agotado se dice y no se agrega; retirado manda a su categoría; la dirección no cambia con el nombre; un nombre raro no mete código', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rym-buscadores-'));
    try {
      const j = (n, d) => { fs.writeFileSync(path.join(dir, n), JSON.stringify(d)); return path.join(dir, n); };
      const cat = JSON.parse(JSON.stringify(CAT)), dirs = JSON.parse(JSON.stringify(DIRS));
      const [agotado, malo, retirado] = cat.productos.filter((p) => p.categoria !== 'combos').slice(0, 3);
      agotado.disponible = false;
      malo.nombre = '"><script>alert(1)</script> & Cía'; malo.descripcion = '</script><img src=x onerror=alert(1)>'; malo.marca = '<b>x</b>';
      cat.productos = cat.productos.filter((p) => p !== retirado);
      const sal = path.join(dir, 'sal');
      const r = spawnSync('python3', [path.join(__dirname, 'paginas_comida.py'), '--catalogo', j('c.json', cat), '--direcciones', j('d.json', dirs), '--salida', sal], { encoding: 'utf8' });
      if (r.status !== 0) falla(r.stderr.slice(-300));
      const pag = (p) => fs.readFileSync(path.join(sal, 'comida', DIRS.productos[p.sku].dir, 'index.html'), 'utf8');
      const a = pag(agotado);
      if (!/Agotado/.test(a) || /agregar=1/.test(a) || !/OutOfStock/.test(a) || !/Avisarme cuando vuelva/.test(a) || !indexable(a)) falla('agotado: ' + texto(a).slice(0, 200));
      const x = pag(malo);
      if (/<script>alert|<img src=x|<b>x<\/b>/.test(x) || !datos(x).some((y) => y.name === malo.nombre)) falla('un nombre metió código en la página');
      const v = pag(retirado);
      if (indexable(v) || !new RegExp('http-equiv="refresh" content="0; url=\\.\\./\\.\\./categoria/' + retirado.categoria + '/"').test(v)) falla('retirado: ' + v.slice(0, 600));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }],
  ['leer el catálogo: con una respuesta vacía, un precio imposible o medio catálogo menos no guarda nada; un nombre corregido conserva su dirección', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rym-catalogo-'));
    try {
      const guardado = path.join(dir, 'c.json'), dirs = path.join(dir, 'd.json');
      const base = () => ({ cargar: { categorias: [{ id: 'carnes', nombre: 'Carnes', visible: true, orden: 1 }],
        catalogo: { categorias: [{ id: 'carnes', nombre: 'Carnes', padre: null, orden: 1 }] },
        productos: Array.from({ length: 10 }, (_, i) => ({ sku: 'RYM-PRU-' + (100 + i), nombre: 'Pollo de prueba ' + i, categoria: 'carnes', precio_usd: 5 + i, stock_fis: i, stock_res: 0, estado: 'publicado' })) },
      cobertura: { zonas: { regular: { tarifa_usd: 6, gratis_desde_usd: 100 } } } });
      const correr = (cambio) => {
        const b = base(); cambio(b.cargar.productos, b);
        fs.writeFileSync(path.join(dir, 'r.json'), JSON.stringify(b));
        return spawnSync('python3', [path.join(__dirname, 'catalogo_publicado.py'), '--desde', path.join(dir, 'r.json'), '--catalogo', guardado, '--direcciones', dirs], { encoding: 'utf8' });
      };
      if (correr(() => { }).status !== 0) falla('no guardó un catálogo bueno');
      const antes = fs.readFileSync(guardado, 'utf8');
      if (/stock/.test(antes) || JSON.parse(antes).productos[0].disponible !== false || !JSON.parse(antes).productos[1].disponible) falla('guardó existencias, o no dice qué está agotado');
      for (const [que, cambio] of [['vacío', (p) => p.splice(0)], ['gratis', (p) => { p[2].precio_usd = 0; }], ['sin precio', (p) => { p[2].precio_usd = null; }],
        ['un precio de texto', (p) => { p[2].precio_usd = '5'; }], ['la mitad', (p) => p.splice(0, 6)], ['sin envío', (p, b) => { b.cobertura = {}; }]]) {
        if (correr(cambio).status === 0 || fs.readFileSync(guardado, 'utf8') !== antes) falla('guardó un catálogo ' + que);
      }
      const d0 = JSON.parse(fs.readFileSync(dirs, 'utf8')).productos['RYM-PRU-103'].dir;
      if (correr((p) => { p[3].nombre = 'Muslo y contramuslo'; p.pop(); }).status !== 0) falla('no guardó un cambio de nombre');
      const d1 = JSON.parse(fs.readFileSync(dirs, 'utf8')).productos;
      if (d1['RYM-PRU-103'].dir !== d0 || !d1['RYM-PRU-109']) falla('cambió la dirección, u olvidó la de lo retirado');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }]
];

function soloArchivos() {
  let mal = 0;
  for (const [n, fn] of deArchivos) {
    try { fn(); console.log('✓ ' + n); } catch (e) { mal++; console.log('✗ ' + n + '  → ' + e.message.split('\n')[0]); }
  }
  console.log(mal ? '\n' + mal + ' fallaron.' : '\n' + deArchivos.length + ' comprobaciones de las páginas para buscadores en verde.');
  process.exit(mal ? 1 : 0);
}

/* ================= En el navegador ================= */
async function navegador() {
  const { iniciar } = require('./e2e-comun');
  const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const t = await iniciar();
  const { p, prueba, pruebaSolo, abrir } = t;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');
  for (const [n, fn] of deArchivos) await prueba(n, async () => fn());

  await prueba('la raíz del sitio es la tienda (sin saltar), con sus fotos y sus enlaces; lo del acceso sigue yendo a entrar.html', async () => {
    await p.goto(t.BASE + '/?utm_source=prueba', { waitUntil: 'domcontentloaded' });
    await p.locator('[data-barra-inferior]').waitFor({ state: 'attached', timeout: 20000 });
    const r = await p.evaluate(() => ({ ruta: location.pathname + location.search, h1: (document.querySelector('h1') || {}).textContent, estatico: !!document.querySelector('#raiz noscript'),
      rotas: Array.from(document.images).filter((i) => i.complete && !i.naturalWidth && i.getAttribute('src')).map((i) => i.getAttribute('src')),
      enlaces: Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href')).filter((h) => /\.\.\//.test(h)) }));
    if (r.ruta !== '/?utm_source=prueba' || !r.h1 || r.estatico || r.rotas.length || r.enlaces.length) falla(JSON.stringify(r).slice(0, 300));
    await p.locator('main a[href*="producto.html?sku="]').first().click();
    await p.waitForURL('**/app/tienda/producto.html?sku=*', { timeout: 15000 });
    await p.goto(t.BASE + '/?registro=1', { waitUntil: 'domcontentloaded' });
    await p.waitForURL('**/entrar.html?registro=1', { timeout: 15000 });
  });

  /* un producto que esté en las páginas y en los datos de esta prueba */
  await abrir('tienda/resultados');
  await p.waitForFunction(() => window.RYM && RYM.catalogoPublico().length > 0, null, { timeout: 15000 });
  const sku = await p.evaluate((skus) => (RYM.catalogoPublico().find((x) => skus.includes(x.sku) && x.stockFis - x.stockRes >= 3 && !(RYM.ubicacion && RYM.ubicacion.noLlega(x))) || {}).sku, CAT.productos.map((x) => x.sku));

  await prueba('«Agregar al carrito» de una página de comida lo mete en el carrito una sola vez: recargar o volver no agrega otro', async () => {
    if (!sku) falla('los datos de prueba no traen ningún producto del catálogo');
    await p.setViewportSize({ width: 375, height: 812 });
    try {
      await p.goto(t.BASE + '/comida/' + DIRS.productos[sku].dir + '/', { waitUntil: 'domcontentloaded' });
      await p.locator('.compra .btn').click();
      await p.waitForURL('**/app/tienda/producto.html?sku=' + sku, { timeout: 15000 });
      const enCarrito = () => p.evaluate((s) => (RYM.carrito().find((i) => i.sku === s) || {}).cant || 0, sku);
      await p.waitForFunction((s) => RYM.carrito().some((i) => i.sku === s), sku, { timeout: 10000 });
      await p.reload({ waitUntil: 'domcontentloaded' });
      await p.locator('[data-agregar]').waitFor({ timeout: 15000 });
      await p.waitForTimeout(400);
      if (await enCarrito() !== 1) falla('quedaron ' + await enCarrito());
    } finally { await p.setViewportSize({ width: 1440, height: 950 }); }
  });

  await pruebaSolo('remoto', 'la ficha de la tienda apunta a su página para buscadores, y es lo que se comparte por WhatsApp', async () => {
    await abrir('tienda/producto?sku=' + sku);
    const r = await p.evaluate(() => ({ canon: document.querySelector('link[rel="canonical"]').href, wa: decodeURIComponent(document.querySelector('[data-rym-compartir]').href) }));
    const suya = '/comida/' + DIRS.productos[sku].dir + '/';
    if (!r.canon.endsWith(suya) || !r.wa.includes(suya)) falla(JSON.stringify(r));
  });

  await prueba('en el teléfono (360 × 740 y 375 × 812) la foto, el nombre, el precio y el botón se ven sin bajar, y nada se sale de lado', async () => {
    const largo = CAT.productos.slice().sort((a, b) => b.nombre.length - a.nombre.length)[0];
    for (const [w, h] of [[360, 740], [375, 812]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const s of [CAT.productos[0].sku, largo.sku, 'RYM-COM-1003']) {
        await p.goto(t.BASE + '/comida/' + DIRS.productos[s].dir + '/', { waitUntil: 'load' });
        const r = await p.evaluate(() => {
          const piso = document.querySelector('.compra').getBoundingClientRect().top;
          const dentro = (q, tope) => { const b = document.querySelector(q).getBoundingClientRect(); return b.height > 0 && b.top >= 0 && b.bottom <= tope; };
          return { foto: dentro('.foto img', piso), nombre: dentro('h1', piso), precio: dentro('.valor', piso), boton: dentro('.compra .btn', innerHeight), ancho: document.documentElement.scrollWidth, cab: document.querySelector('header').getBoundingClientRect().height };
        });
        if (!r.foto || !r.nombre || !r.precio || !r.boton || r.ancho > w || r.cab > 66) falla(s + ' en ' + w + ': ' + JSON.stringify(r));
      }
      for (const r of ['categoria/carnes/', 'categoria/despensa/', 'mercado-online-cuba/', 'combos-de-comida-para-cuba/']) {
        await p.goto(t.BASE + '/' + r, { waitUntil: 'load' });
        const an = await p.evaluate(() => document.documentElement.scrollWidth);
        if (an > w) falla(r + ' se sale de lado en ' + w + ': ' + an);
      }
    }
    await p.setViewportSize({ width: 1440, height: 950 });
  });

  await prueba('axe-core: ninguna violación seria ni crítica en una comida, una categoría y el catálogo', async () => {
    for (const r of ['comida/' + DIRS.productos['RYM-COM-1003'].dir + '/', 'categoria/carnes/', 'mercado-online-cuba/']) {
      await p.goto(t.BASE + '/' + r, { waitUntil: 'load' });
      await p.evaluate(AXE);
      const v = await p.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })
        .then((x) => x.violations.filter((y) => /serious|critical/.test(y.impact)).map((y) => y.id + ' ' + y.nodes[0].target.join(' '))));
      if (v.length) falla(r + ': ' + v.join(' | '));
    }
  });

  await t.resumen('pruebas de las páginas para buscadores en verde.');
}

if (process.argv.includes('--solo-archivos')) soloArchivos(); else navegador();
