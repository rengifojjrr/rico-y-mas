/**
 * Capturas de las 13 pantallas del concepto, en el teléfono (375 px) y en
 * escritorio (1280 px), con backend: docs/capturas/<nn>-<pantalla>-{movil,escritorio}.png.
 *
 * Antes hay que correr tools/e2e-recorrido.js contra la misma base (deja un
 * pedido entregado con foto, el de la captura del seguimiento). Esta
 * herramienta crea además un pedido por tamaño (el de la confirmación), lo
 * lleva hasta el reparto (el de la vista del repartidor) y no reinicia la
 * demo. Solo contra una base local:
 *
 *   RYM_PGDATABASE=rym_local RYM_SUPABASE_URL=http://127.0.0.1:54351 RYM_SUPABASE_KEY=$K \
 *     node tools/capturas.js http://localhost:8099
 */
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ETIQUETAS } = require('./e2e-comun');

const BASE = process.argv[2] || 'http://localhost:8099';
const API = process.env.RYM_SUPABASE_URL || '';
const BD = process.env.RYM_PGDATABASE || '';
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(API) || !BD) {
  console.error('Solo con un backend local: RYM_PGDATABASE, RYM_SUPABASE_URL (local) y RYM_SUPABASE_KEY.');
  process.exit(2);
}
const SALIDA = path.join(__dirname, '..', 'docs', 'capturas');
fs.mkdirSync(SALIDA, { recursive: true });
function psql(sql) {
  return execFileSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-v', 'ON_ERROR_STOP=1', '-qtAc', sql], { encoding: 'utf8' }).trim();
}

const PLAZA = 'HAB-plaza-de-la-revolucion';
const ARROZ = 'RYM-DES-0001';
const COMBO = 'RYM-COM-0001';

(async () => {
  const entregado = psql(`select e.pedido_id from rym.envios e join rym.pedidos p on p.id = e.pedido_id
    where e.entrega_foto is not null and p.estado in ('entregado', 'cerrado') order by p.creado desc limit 1`);
  if (!entregado) {
    console.error('No hay un pedido entregado con foto: corre antes tools/e2e-recorrido.js contra esta base.');
    process.exit(1);
  }
  psql('delete from rym.cuotas_red');
  const navegador = await chromium.launch();
  const cfg = 'window.RYM_CONFIG = ' + JSON.stringify({ supabaseUrl: API, supabaseKey: process.env.RYM_SUPABASE_KEY }) + ';';
  const errores = [];

  async function contexto(ancho, alto) {
    /* a 375 px, un teléfono de verdad: pantalla táctil (pointer: coarse, los objetivos de 44 px) */
    const movil = ancho < 1024;
    const ctx = await navegador.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2,
      hasTouch: movil, isMobile: movil, serviceWorkers: 'block', locale: 'es-ES', timezoneId: 'America/New_York' });
    await require('./e2e-comun').prepararContexto(ctx);
    await ctx.route('**/assets/js/rym-config.js', (r) => r.fulfill({ contentType: 'application/javascript', body: cfg }));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(e.message.split('\n')[0]));
    return { ctx, p };
  }
  async function abrir(p, ruta) {
    await p.goto(`${BASE}/app/${ruta.replace('?', '.html?')}${ruta.includes('?') ? '' : '.html'}`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#raiz > *', { timeout: 15000 });
    await p.waitForLoadState('networkidle').catch(() => {});
    await p.waitForTimeout(600);
  }
  async function entrar(p, rol) {
    await p.goto(`${BASE}/entrar.html`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-lista] button');
    await p.locator('[data-lista] button', { hasText: ETIQUETAS[rol] || rol }).first().click();
    await p.locator('form[data-paso=credenciales] button[type=submit]').click();
    await Promise.race([p.waitForURL(/\/app\//, { timeout: 15000 }), p.locator('#ac-codigo').waitFor({ state: 'visible', timeout: 15000 })]);
    if (await p.locator('#ac-codigo').isVisible().catch(() => false)) {
      await p.fill('#ac-codigo', '123456');
      await p.locator('form[data-paso=mfa] button[type=submit]').click();
    }
    await p.waitForSelector('#raiz > *', { timeout: 15000 });
  }
  async function aviso(p, texto) {
    await p.locator('.rym-toast', { hasText: texto }).first().waitFor({ timeout: 15000 });
  }
  /* El pedido de la confirmación sigue hasta el reparto, para que la vista del
     repartidor (13) tenga una entrega: Finanzas concilia el pago y el comercio
     lo prepara y lo entrega al reparto de Rico y Más (en escritorio). */
  async function alReparto(pago, pedido) {
    const { ctx, p } = await contexto(1280, 900);
    await entrar(p, 'finanzas');
    await abrir(p, 'admin/conciliacion');
    const fila = p.locator('tr', { hasText: pago }).first();
    await fila.waitFor({ timeout: 15000 });
    await fila.locator('[data-conciliar]').click();
    const ok = p.locator('.rym-modal [data-ok]');
    if (await ok.count()) await ok.click();
    await aviso(p, 'Pago conciliado');
    await entrar(p, 'seller');
    await abrir(p, 'seller/pedido?id=' + pedido);
    await p.locator('[data-aceptar]').click();
    await aviso(p, 'Pedido aceptado');
    await p.locator('[data-pick]').first().waitFor({ timeout: 15000 });
    for (const c of await p.locator('[data-pick]').all()) await c.check();
    await p.locator('[data-guia]').click();
    await aviso(p, 'generada');
    const form = p.locator('[data-form-despacho]');
    await form.waitFor({ timeout: 15000 });
    const courier = form.locator('[name=courier]');
    if (await courier.count() && (await courier.evaluate((s) => s.value)) !== 'rym') await courier.selectOption('rym');
    const guia = form.locator('[name=guia]');
    if (await guia.count()) await guia.fill('RM-' + pedido.slice(-5));
    await form.locator('[data-despachar]').click();
    await aviso(p, 'Entregado al courier');
    await ctx.close();
  }
  async function foto(p, nombre, sufijo) {
    const f = path.join(SALIDA, `${nombre}-${sufijo}.png`);
    /* en la captura de página entera la barra inferior (fija) va al final del
       documento, donde le reserva sitio el relleno del body, y no a 812 px tapando el contenido */
    const entera = sufijo === 'movil';
    if (entera) {
      await p.addStyleTag({ content: 'body{position:relative!important}[data-barra-inferior]{position:absolute!important;bottom:0!important}' })
        .then((h) => h.evaluate((s) => s.setAttribute('data-captura', '')));
    }
    await p.screenshot({ path: f, fullPage: entera });
    if (entera) await p.evaluate(() => document.querySelectorAll('style[data-captura]').forEach((s) => s.remove()));
    console.log('✓ ' + path.relative(process.cwd(), f));
  }

  for (const [sufijo, ancho, alto] of [['movil', 375, 812], ['escritorio', 1280, 900]]) {
    const { ctx, p } = await contexto(ancho, alto);
    await entrar(p, 'comprador');
    await p.evaluate(() => RYM.vaciarCarrito && RYM.vaciarCarrito());
    await abrir(p, 'tienda/inicio');
    await p.evaluate((m) => RYM.ubicacion && RYM.ubicacion.elegir && RYM.ubicacion.elegir(m), PLAZA);
    await abrir(p, 'tienda/inicio');
    await foto(p, '01-inicio', sufijo);
    await abrir(p, 'tienda/resultados?q=arroz');
    await foto(p, '02-catalogo', sufijo);
    await abrir(p, 'tienda/categorias');
    await foto(p, '03-categorias', sufijo);
    await abrir(p, 'tienda/combos');
    await foto(p, '04-combos', sufijo);
    await abrir(p, 'tienda/producto?sku=' + COMBO);
    await foto(p, '05-producto', sufijo);
    await p.locator('[data-agregar]').first().click();
    await abrir(p, 'tienda/producto?sku=' + ARROZ);
    await p.locator('[data-agregar]').first().click();
    await abrir(p, 'tienda/carrito');
    await foto(p, '06-carrito', sufijo);
    await abrir(p, 'tienda/checkout');
    await p.waitForSelector('[data-chk-destino]', { timeout: 20000 });
    await p.locator('[name=franja]').first().check();
    await p.waitForFunction(() => { const b = document.querySelector('[data-continuar-pago]'); return b && !b.disabled; }, null, { timeout: 15000 });
    await p.waitForTimeout(400);
    await foto(p, '07-entrega', sufijo);
    await p.locator('[data-continuar-pago]').click();
    await p.waitForURL(/#pago/, { timeout: 10000 });
    await p.locator('[name=metodo][value=zelle]').check();
    await p.waitForTimeout(600);
    await foto(p, '08-pago', sufijo);
    await p.locator('[data-acepta-terminos]').check();
    await p.waitForFunction(() => { const b = document.querySelector('[data-confirmar]'); return b && !b.disabled; }, null, { timeout: 15000 });
    await p.locator('[data-confirmar]').click();
    await p.waitForURL(/confirmacion|pago\.html/, { timeout: 20000 });
    await p.waitForLoadState('networkidle').catch(() => {});
    await p.waitForTimeout(800);
    await foto(p, '09-confirmacion', sufijo);
    const confirmacion = new URL(p.url());
    const pago = confirmacion.searchParams.get('pago');
    let pedido = (confirmacion.searchParams.get('ids') || '').split(',')[0];
    if (!pedido) pedido = await p.evaluate(() => (RYM.pedidos ? RYM.pedidos() : []).map((x) => x.id).sort().pop());
    if (await p.locator('#pg-correo').count()) await p.fill('#pg-correo', 'cliente.miami@example.com');
    if (await p.locator('#pg-titular').count()) await p.fill('#pg-titular', 'María González');
    await p.fill('#pg-ref', 'ZL' + Date.now().toString().slice(-8));
    await p.locator('[data-reportar]').click();
    await aviso(p, 'Pago reportado');
    await abrir(p, 'tienda/pedido?id=' + entregado);
    await foto(p, '10-seguimiento', sufijo);
    await abrir(p, 'tienda/cuenta');
    await foto(p, '11-cuenta', sufijo);
    await abrir(p, 'tienda/seller?id=SEL-014');
    await foto(p, '12-tienda-vendedor', sufijo);
    await alReparto(pago, pedido);
    await entrar(p, 'repartidor');
    await abrir(p, 'reparto/index');
    await foto(p, '13-repartidor', sufijo);
    await ctx.close();
  }
  await navegador.close();
  if (errores.length) {
    console.error('Errores en la página: ' + errores.slice(0, 3).join(' | '));
    process.exit(1);
  }
})().catch((e) => { console.error(e); process.exit(1); });
