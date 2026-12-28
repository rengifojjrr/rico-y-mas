#!/usr/bin/env node
/**
 * Pruebas en navegador de la tarjeta «te llega una compra»
 * (assets/js/rym-mod-tarjeta.js, 28/12/2026):
 *   · el día es el del pedido, en palabras, y sin fecha no se inventa;
 *   · la imagen y el mensaje no llevan precios, ni la dirección, ni el número
 *     del pedido;
 *   · nada se manda solo: solo el toque abre la lista de compartir (con la
 *     imagen) o, donde no se puede, guarda la imagen y abre WhatsApp;
 *   · sale solo mientras el pedido va en camino, no cancelado ni entregado;
 *   · un nombre raro no mete código y lo escrito sobrevive a un repintado.
 *
 *   node tools/e2e-tarjeta.js [urlBase]          # mismas variables que verificar-beta.js
 */
const { iniciar } = require('./e2e-comun');

(async () => {
  const t = await iniciar();
  const { p, prueba, abrir, login } = t;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');
  const falla = (m) => { throw new Error(m); };
  const SEC = '[data-tarjeta-llega]';
  /* lo que se escribe en el lienzo, lo que se comparte y lo que se abre */
  await p.addInitScript(() => {
    window.__escrito = []; window.__compartido = []; window.__abierto = [];
    const f = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (x) { window.__escrito.push(String(x)); return f.apply(this, arguments); };
    window.open = (u) => { window.__abierto.push(String(u)); return null; };
    window.__comparte = (si) => {
      navigator.canShare = (d) => si && !!(d && d.files);
      navigator.share = (d) => { window.__compartido.push({ texto: d.text, tipo: d.files[0].type, bytes: d.files[0].size }); return Promise.resolve(); };
    };
  });
  await login('comprador');
  await abrir('tienda/pedidos');
  await p.waitForFunction(() => window.RYM && RYM.estado.pedidos.length > 0, null, { timeout: 15000 });
  const pedidos = await p.evaluate(() => { const s = RYM.sesion(); return RYM.estado.pedidos.filter((x) => x.compradorEmail === s.email)
    .map((x) => ({ id: x.id, estado: x.estado, disputa: !!x.disputaId, n: x.items.length })); });
  const activo = pedidos.find((x) => ['por_aceptar', 'preparando', 'listo', 'despachado'].includes(x.estado) && !x.disputa);
  if (!activo) falla('no hay un pedido de prueba en camino: ' + JSON.stringify(pedidos));
  const dibujada = async () => p.waitForFunction((s) => document.querySelector(s) && document.querySelector(s).getAttribute('data-dibujada'), SEC, { timeout: 15000 });
  const irAlPedido = async (id) => { await abrir('tienda/pedido?id=' + id); await p.locator('[data-seguimiento]').waitFor({ timeout: 15000 }); };

  await prueba('el día sale del pedido, en palabras: uno, entre dos, lejos con su fecha; si ya pasó o no se sabe, no se dice', async () => {
    await irAlPedido(activo.id);
    const r = await p.evaluate(() => { const c = RYM.tarjeta.cuando, h = '2026-12-28'; return {
      uno: c('2026-12-31', '2026-12-31', h), dos: c('2026-12-31', '2027-01-01', h), hoy: c('2026-12-28', '2026-12-28', h), yaEmpezo: c('2026-12-26', '2026-12-30', h),
      lejos: c('2027-01-07', '2027-01-07', h), paso: c('2026-12-20', '2026-12-22', h), nada: c(null, null, h),
      frase: RYM.tarjeta.frase('Mamá', 'el jueves'), sin: RYM.tarjeta.frase('', '') }; });
    const bien = { uno: 'el jueves', dos: 'entre el jueves y el viernes', hoy: 'hoy', yaEmpezo: 'entre hoy y el miércoles', lejos: 'el jueves 7 de enero', paso: '', nada: '',
      frase: 'Mamá, el jueves te llega una compra', sin: 'Te llega una compra' };
    if (JSON.stringify(r) !== JSON.stringify(bien)) falla(JSON.stringify(r));
  });

  await prueba('en un pedido en camino: la imagen se dibuja con lo que va y no lleva precios, ni la dirección, ni el número del pedido', async () => {
    await p.locator(SEC).waitFor({ timeout: 15000 });
    await dibujada();
    await p.fill('[data-tarjeta-como]', 'Mamá');
    await p.waitForFunction(() => window.__escrito.some((x) => /^Mamá,/.test(x)), null, { timeout: 10000 });
    await p.waitForTimeout(400);
    const r = await p.evaluate((id) => {
      const x = RYM.pedido(id), c = document.querySelector('[data-tarjeta-llega] canvas');
      return { texto: window.__escrito.join(' | '), nombre: (RYM.producto(x.items[0].sku) || {}).nombre || '', dir: x.envio.dir || '', alt: c.getAttribute('aria-label'), w: c.width, h: c.height,
        punto: Array.from(c.getContext('2d').getImageData(540, 20, 1, 1).data) };
    }, activo.id);
    if (/\$|USD|\d+,\d{2}\b(?! ?(kg|lb|oz|g|ml|l))/i.test(r.texto) || r.texto.includes(activo.id) || (r.dir.length > 5 && r.texto.includes(r.dir))) falla('la imagen dice de más: ' + r.texto);
    if (!/^Mamá, .*te llega una compra$/.test(r.alt) || r.w !== 1080 || r.h !== 1350 || r.punto[0] < 150 || r.punto[1] > 60) falla(JSON.stringify(r));
    if (!r.texto.includes(r.nombre.split(' ')[0])) falla('no nombra lo que va: ' + r.texto);
  });

  await prueba('no se manda sola: solo el toque abre la lista de compartir, con la imagen y un mensaje sin precios', async () => {
    let x = await p.evaluate(() => { window.__comparte(true); return { c: window.__compartido.length, a: window.__abierto.length }; });
    if (x.c || x.a) falla('se compartió sin tocar nada: ' + JSON.stringify(x));
    await p.click('[data-tarjeta-enviar]');
    await p.waitForFunction(() => window.__compartido.length === 1, null, { timeout: 10000 });
    x = await p.evaluate(() => ({ c: window.__compartido[0], a: window.__abierto }));
    if (x.c.tipo !== 'image/jpeg' || x.c.bytes < 20000 || !/^Mamá, .*te llega una compra\.\n/.test(x.c.texto) || /\$|USD/.test(x.c.texto) || x.c.texto.includes(activo.id) || x.a.length) falla(JSON.stringify(x));
  });

  await prueba('donde no se comparten imágenes (la computadora): la guarda y abre WhatsApp con el mensaje, sin escoger a nadie', async () => {
    await p.evaluate(() => window.__comparte(false));
    const baja = p.waitForEvent('download', { timeout: 15000 });
    await p.click('[data-tarjeta-enviar]');
    const d = await baja;
    const abierto = await p.evaluate(() => window.__abierto);
    if (d.suggestedFilename() !== 'te-llega-una-compra.jpg' || abierto.length !== 1 || !abierto[0].startsWith('https://wa.me/?text=') || !/^Mamá, /.test(decodeURIComponent(abierto[0].split('text=')[1]))) {
      falla(JSON.stringify({ archivo: d.suggestedFilename(), abierto }));
    }
  });

  await prueba('un nombre raro no mete código, y lo escrito sobrevive a un repintado', async () => {
    const raro = '"><img src=x onerror=1>';
    await p.fill('[data-tarjeta-como]', raro);
    await p.locator('[data-tarjeta-como]').blur();
    await p.evaluate(() => RYM._avisar('externo'));
    await p.waitForTimeout(500);
    const r = await p.evaluate((s) => ({ v: document.querySelector(s + ' input').value, img: document.querySelectorAll(s + ' img').length }), SEC);
    if (r.v !== raro || r.img) falla(JSON.stringify(r));
  });

  await prueba('solo mientras va en camino: ni entregado, ni cancelado, ni por pagar', async () => {
    const mal = [];
    for (const x of pedidos.filter((y) => !['por_aceptar', 'preparando', 'listo', 'despachado'].includes(y.estado) || y.disputa).slice(0, 4)) {
      await irAlPedido(x.id);
      if (await p.locator(SEC).count()) mal.push(x.id + ' ' + x.estado);
    }
    if (mal.length) falla('sale en ' + mal.join(', '));
  });

  await prueba('en el teléfono (360 × 740) cabe entera y sus botones se tocan bien', async () => {
    await p.setViewportSize({ width: 360, height: 740 });
    try {
      await irAlPedido(activo.id);
      await dibujada();
      const r = await p.evaluate((s) => { const x = document.querySelector(s).getBoundingClientRect();
        return { izq: x.left >= 0, der: x.right <= innerWidth, ancho: document.documentElement.scrollWidth, altos: Array.from(document.querySelectorAll(s + ' button, ' + s + ' input')).map((b) => Math.round(b.getBoundingClientRect().height)) }; }, SEC);
      if (!r.izq || !r.der || r.ancho > 360 || r.altos.some((h) => h < 44)) falla(JSON.stringify(r));
    } finally { await p.setViewportSize({ width: 1440, height: 950 }); }
  });

  /* las gracias, con el pago confirmado (la respuesta del pago es de mentira: aquí no se cobra nada) */
  await t.pruebaSolo('remoto', 'en las gracias sale con el pago confirmado, y no antes', async () => {
    const pago = { id: 'PAG-2026-00077', estado: 'reportado', moneda: 'USD', metodo: { id: 'tarjeta', nombre: 'Tarjeta', campos: [] }, puede_reportar: false, vencido: false,
      montos: { esperado_usd: 20, subtotal_usd: 14, envio_usd: 6, total_usd: 20 }, pedidos: [], eventos: [], correcciones_restantes: 0 };
    const cab = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
    const url = '**/rest/v1/rpc/rym_pago_ver';
    await t.ctx.route(url, (r) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cab }) : r.fulfill({ headers: cab, body: JSON.stringify(pago) }));
    try {
      await abrir('tienda/confirmacion?ids=' + activo.id + '&pago=' + pago.id);
      await p.locator('[data-gracias]').waitFor({ timeout: 15000 });
      if (await p.locator(SEC).count()) falla('sale sin el pago confirmado');
      pago.estado = 'verificado';
      await p.reload({ waitUntil: 'domcontentloaded' });
      await p.locator('[data-gracias]').waitFor({ timeout: 15000 });
      await p.locator(SEC).waitFor({ timeout: 15000 });
      await dibujada();
    } finally { await t.ctx.unroute(url); }
  });

  await t.resumen('pruebas de la tarjeta OK');
})();
