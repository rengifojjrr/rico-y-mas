#!/usr/bin/env node
/**
 * Pruebas en navegador de la ficha de producto y de la compra en el teléfono
 * (28/12/2026):
 *   · la foto, el nombre, el precio y el botón caben sin bajar en 360 × 740 y
 *     375 × 812, con la cabecera en una sola fila;
 *   · «Agregar · $23,10» sigue a la cantidad (atajos 1 · 2 · 4, − y +) y la
 *     barra fija sale cuando el botón se pierde de vista;
 *   · el total del botón es un cartel: cambiarlo en el navegador no cambia lo
 *     que se cobra;
 *   · la ubicación se dice una vez y «Entendido» es para siempre;
 *   · los filtros a la vista llevan el número de productos que de verdad salen;
 *   · «te faltan $X para el envío gratis» sale de la regla de la zona;
 *   · los estados malos: agotado, sin conexión, carrito que ya no alcanza,
 *     pago rechazado e internet que se corta al cobrar.
 * El cobro va contra un Square de mentira: aquí no se llama a ningún servicio.
 *
 *   node tools/e2e-ficha.js [urlBase]          # mismas variables que verificar-beta.js
 */
const { iniciar } = require('./e2e-comun');

const PAGO = 'PAG-2026-00077';
const SDK_FALSO = `window.Square = { payments: function () { return { card: function () {
  return Promise.resolve({ attach: function (z) { z.innerHTML = '<p>Tarjeta de prueba</p>'; return Promise.resolve(); }, destroy: function () {},
    tokenize: function () { return Promise.resolve({ status: 'OK', token: 'cnon:prueba' }); } }); } }; } };`;

(async () => {
  const t = await iniciar();
  const { p, ctx, prueba, pruebaSolo, abrir, login, aviso } = t;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');

  const falla = (m) => { throw new Error(m); };
  const dolares = (tx) => { const m = /\$([\d.]+,\d{2})/.exec(String(tx || '')); return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : NaN; };
  const cerca = (a, b) => Math.abs(a - b) < 0.005;
  async function limpio() {
    await p.goto(`${t.BASE}/entrar.html`, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  }
  /* Un producto suelto que se puede comprar de a 4 y que llega a la ubicación. */
  async function unProducto() {
    await abrir('tienda/resultados');
    await p.waitForFunction(() => window.RYM && RYM.catalogoPublico().length > 0, null, { timeout: 15000 });
    return p.evaluate(() => {
      const x = RYM.catalogoPublico().find((q) => q.estado === 'publicado' && q.stockFis - q.stockRes >= 8 && !q.padreSku && !(q.variantesPor || []).length &&
        (q.topePedido || 10) >= 8 && !(RYM.ubicacion && RYM.ubicacion.noLlega(q)));
      return { sku: x.sku, precio: x.precioUsd };
    });
  }
  const P1 = await unProducto();

  for (const [ancho, alto] of [[360, 740], [375, 812]]) {
    await prueba(`la ficha en ${ancho} × ${alto}: la foto, el nombre, el precio y el botón, sin bajar`, async () => {
      await p.setViewportSize({ width: ancho, height: alto });
      await abrir('tienda/producto?sku=' + P1.sku);
      await p.locator('[data-agregar]').waitFor({ timeout: 15000 });
      const r = await p.evaluate(() => {
        const nav = document.querySelector('[data-barra-inferior]');
        const piso = nav && nav.getBoundingClientRect().height ? nav.getBoundingClientRect().top : innerHeight;
        const dentro = (el) => { const b = el.getBoundingClientRect(); return b.height > 0 && b.top >= 0 && b.bottom <= piso; };
        const caja = document.querySelector('[data-caja-compra]');
        const precio = Array.from(caja.querySelectorAll('span')).find((x) => !x.children.length && /^\$[\d.,]+$/.test(x.textContent.trim()));
        const boton = document.querySelector('[data-agregar]');
        const b = boton.getBoundingClientRect();
        const encima = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return { cabecera: Math.round(document.querySelector('header').getBoundingClientRect().height),
          atajos: !!document.querySelector('[data-chips-rapidos]'),
          foto: dentro(document.querySelector('main img')), nombre: dentro(document.querySelector('h1')), precio: !!precio && dentro(precio),
          boton: dentro(boton) && boton.contains(encima), ancho: document.documentElement.scrollWidth };
      });
      if (r.atajos) falla('la ficha sigue con los atajos de búsqueda encima');
      if (r.cabecera > 72) falla('la cabecera no es de una fila: mide ' + r.cabecera + ' px');
      ['foto', 'nombre', 'precio', 'boton'].forEach((k) => { if (!r[k]) falla('sin bajar no se ve: ' + k); });
      if (r.ancho > ancho) falla('la página se sale a lo ancho: ' + r.ancho + ' px');
      const chicos = await p.evaluate(() => Array.from(document.querySelectorAll('[data-caja-compra] button, [data-buscar-abrir], [data-ubicacion-cabecera]'))
        .filter((x) => x.offsetParent && x.closest('[data-cantidad],[data-caja-compra],header') && /cant|agregar|comprar|buscar|cabecera/.test(x.getAttributeNames().join(' ')))
        .filter((x) => { const b = x.getBoundingClientRect(); return b.width < 43.5 || b.height < 43.5; }).map((x) => x.outerHTML.slice(0, 80)));
      if (chicos.length) falla('botones de menos de 44 px: ' + chicos.join(' | '));
    });
  }

  await prueba('la cantidad manda: atajos, − y +, el total del botón y la barra fija dicen lo mismo, y eso va al carrito', async () => {
    await p.setViewportSize({ width: 375, height: 812 });
    await abrir('tienda/producto?sku=' + P1.sku);
    const boton = p.locator('[data-agregar]'), barra = p.locator('[data-barra-compra]');
    await boton.waitFor({ timeout: 15000 });
    const total = async (loc) => dolares(await loc.locator('[data-total-cartel]').textContent());
    if (!cerca(await total(boton), P1.precio)) falla('el botón no arranca en el precio de una unidad');
    await p.locator('[data-cant-atajo="4"]').click();
    if (!cerca(await total(boton), P1.precio * 4)) falla('con 4, el botón no dice el total de 4');
    if (await p.locator('[data-cant-atajo="4"]').getAttribute('aria-pressed') !== 'true') falla('el atajo no queda marcado');
    await p.locator('[data-cant-menos]').click();
    if (!cerca(await total(boton), P1.precio * 3)) falla('− no bajó el total');
    if (!/3 unidades/.test(await p.locator('[data-cant-voz]').textContent())) falla('el lector de pantalla no se entera del cambio');
    if (await barra.isVisible()) falla('la barra fija sale con el botón a la vista');
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await barra.waitFor({ state: 'visible', timeout: 5000 });
    if (!cerca(await total(barra), P1.precio * 3) || (await p.locator('[data-barra-cant]').textContent()).trim() !== '3') falla('la barra fija no lleva la cantidad elegida');
    await p.locator('[data-barra-mas]').click();
    if (!cerca(await total(boton), P1.precio * 4)) falla('+ en la barra no cambió el botón de la ficha');
    await p.locator('[data-barra-agregar]').click();
    await aviso('Agregado al carrito');
    const cant = await p.evaluate((sku) => (RYM.carrito().find((i) => i.sku === sku) || {}).cant, P1.sku);
    if (cant !== 4) falla('al carrito fueron ' + cant + ' y no 4');
    await p.evaluate(() => window.scrollTo(0, 0));
    await barra.waitFor({ state: 'hidden', timeout: 5000 });
  });

  await prueba('el máximo que puso el comercio se dice desde el principio (y el botón sigue a la vista); el de la casa, al llegar', async () => {
    await p.setViewportSize({ width: 360, height: 740 });
    try {
      await abrir('tienda/producto?sku=' + P1.sku);
      await p.locator('[data-agregar]').waitFor({ timeout: 15000 });
      const ver = async (tope) => {
        await p.evaluate(([s, n]) => { RYM.producto(s).topePedido = n; RYM._avisar('propio'); }, [P1.sku, tope]);
        await p.waitForTimeout(200);
        return p.evaluate(() => {
          const t = document.querySelector('[data-tope]'), b = document.querySelector('[data-agregar]').getBoundingClientRect(), n = document.querySelector('[data-barra-inferior]').getBoundingClientRect();
          return { dice: t.hidden ? '' : t.textContent, cabe: b.top >= 0 && b.bottom <= n.top };
        });
      };
      const comercio = await ver(4), casa = await ver(null);
      if (comercio.dice !== 'Máximo 4 por pedido.' || !comercio.cabe || casa.dice) falla(JSON.stringify({ comercio, casa }));
    } finally { await p.setViewportSize({ width: 1440, height: 950 }); }
  });

  await prueba('el total del botón es un cartel: cambiarlo en el navegador no cambia el carrito', async () => {
    await limpio();
    await abrir('tienda/producto?sku=' + P1.sku);
    await p.locator('[data-agregar]').waitFor({ timeout: 15000 });
    await p.evaluate(() => document.querySelectorAll('[data-total-cartel]').forEach((x) => { x.textContent = '$0,01'; }));
    await p.locator('[data-agregar]').click();
    await aviso('Agregado al carrito');
    await abrir('tienda/carrito');
    await p.locator('[data-linea="' + P1.sku + '"]').waitFor({ timeout: 15000 });
    const tx = await p.locator('[data-linea="' + P1.sku + '"]').innerText();
    if (!cerca(dolares(tx), P1.precio)) falla('el carrito no cobra el precio del catálogo: ' + tx.replace(/\s+/g, ' '));
  });

  await pruebaSolo('remoto', 'con el precio cambiado en el navegador, el servidor cotiza y exige el suyo', async () => {
    await login('comprador');
    await abrir('tienda/producto?sku=' + P1.sku);
    await p.locator('[data-agregar]').waitFor({ timeout: 15000 });
    await p.evaluate((sku) => { RYM.producto(sku).precioUsd = 0.01; }, P1.sku);
    await p.locator('[data-agregar]').click();
    await aviso('Agregado al carrito');
    await abrir('tienda/checkout');
    await p.locator('[data-continuar-pago]:not([disabled])').waitFor({ timeout: 15000 });
    const tx = await p.locator('#raiz').innerText();
    const sub = dolares((/Subtotal\s+(\$[\d.,]+)/.exec(tx) || [])[1]);
    const real = await p.evaluate((sku) => { const i = RYM.carrito().find((x) => x.sku === sku); return RYM.producto(sku).precioUsd * i.cant; }, P1.sku);
    if (!(real >= P1.precio - 0.005) || !(sub >= P1.precio - 0.005)) falla('la compra sale por ' + sub + ' con el precio cambiado en el navegador');
    if (await p.locator('input[type=checkbox]:checked').count()) falla('hay casillas ya marcadas en la compra');
  });

  await prueba('la ubicación se dice una vez: nada al entrar, nada repetido en la ficha y «Entendido» para siempre', async () => {
    await limpio();
    await p.setViewportSize({ width: 375, height: 812 });
    await abrir('tienda/inicio');
    const nota = p.locator('[data-ubicacion-propuesta]');
    await nota.waitFor({ timeout: 15000 });
    await abrir('tienda/producto?sku=' + P1.sku);
    await p.locator('[data-rym-envio-promesa]').waitFor({ timeout: 15000 });
    if (await nota.count()) falla('la ficha repite el aviso de la ubicación');
    const veces = await p.evaluate(() => {
      const m = RYM.ubicacion.municipio().nombre;
      const w = document.createTreeWalker(document.querySelector('#raiz'), NodeFilter.SHOW_TEXT);
      let n = 0;
      while (w.nextNode()) {
        const e = w.currentNode.parentElement;
        if (w.currentNode.textContent.includes(m) && !e.closest('.sr-only, details:not([open]) > :not(summary)') && e.offsetParent && e.getClientRects().length) n++;
      }
      return n;
    });
    if (veces !== 1) falla('el municipio está escrito ' + veces + ' veces a la vista');
    await abrir('tienda/inicio');
    await nota.waitFor({ timeout: 15000 });
    await nota.locator('[data-ubicacion-ok]').click();
    await nota.waitFor({ state: 'detached', timeout: 5000 });
    await p.evaluate(() => sessionStorage.clear());
    await abrir('tienda/resultados');
    await p.waitForTimeout(500);
    if (await nota.count()) falla('el aviso volvió después de «Entendido»');
    if (await p.evaluate(() => !!localStorage.getItem('rym.ubicacion.v1'))) falla('«Entendido» eligió una ubicación que nadie eligió');
  });

  await prueba('filtros a la vista: cada uno lleva el número de productos que de verdad salen al tocarlo', async () => {
    await p.setViewportSize({ width: 375, height: 812 });
    for (const tira of ['data-tira-categorias', 'data-tira-precio']) {
      await abrir('tienda/resultados');
      await p.locator('[data-busqueda]:not([data-buscando])').waitFor({ timeout: 15000 });
      const chip = p.locator('[' + tira + '] a').nth(1);
      await chip.waitFor({ timeout: 10000 });
      const n = Number((/· (\d+)/.exec(await chip.innerText()) || [])[1]);
      if (!n) falla('el filtro no dice cuántos hay: ' + await chip.innerText());
      await chip.click();
      await p.waitForLoadState('domcontentloaded');
      await p.locator('[data-busqueda]:not([data-buscando])').waitFor({ timeout: 15000 });
      await p.locator('[' + tira + '] a[aria-current="true"]').first().waitFor({ timeout: 10000 });
      const salen = Number((/(\d+) resultados?/.exec(await p.locator('#raiz').innerText()) || [])[1]);
      if (salen !== n) falla('el filtro decía ' + n + ' y salen ' + salen);
    }
  });

  await prueba('la hoja de filtros sigue abierta al tocar un filtro y el botón dice cuántos productos quedan', async () => {
    await abrir('tienda/resultados');
    await p.locator('[data-busqueda]:not([data-buscando])').waitFor({ timeout: 15000 });
    await p.locator('[data-abrir-filtros]').click();
    const hoja = p.locator('[data-hoja-filtros]');
    await hoja.waitFor({ state: 'visible' });
    await hoja.locator('a[href*="pmax=5"]').first().click();
    await p.waitForURL(/pmax=5/);
    await p.locator('[data-busqueda]:not([data-buscando])').waitFor({ timeout: 15000 });
    await hoja.waitFor({ state: 'visible', timeout: 8000 });
    if (!/Ver \d+ productos?/.test(await hoja.innerText())) falla('la hoja no dice cuántos productos quedan');
    await hoja.locator('button[data-cerrar-filtros]').last().click();
    await hoja.waitFor({ state: 'hidden' });
  });

  await prueba('«te faltan $X para el envío gratis» sale de la regla de la zona, y sin regla no se dice', async () => {
    await limpio();
    await abrir('tienda/producto?sku=' + P1.sku);
    await p.locator('[data-agregar]').click();
    await aviso('Agregado al carrito');
    await abrir('tienda/carrito');
    await p.locator('[data-linea]').first().waitFor({ timeout: 15000 });
    await p.waitForFunction(() => !!RYM.ubicacion.cobertura(), null, { timeout: 15000 });
    await p.waitForTimeout(300);
    const g = await p.evaluate(() => {
      const i = RYM.carrito()[0], q = RYM.producto(i.sku), z = RYM.ubicacion.cobertura().zonas[RYM.ubicacion.tipo(q)];
      return { desde: z ? Number(z.gratis_desde_usd) : 0, sub: q.precioUsd * i.cant, etiqueta: !!q.envioGratis };
    });
    const avance = p.locator('[data-avance-envio]');
    if (!g.desde) { if (await avance.count()) falla('promete un envío gratis que la zona no tiene'); return; }
    /* gratis por el monto o porque el comercio lo regala (la misma regla del servidor); si no, lo que falta */
    const decir = async (gratis) => {
      const tx = (await avance.innerText()).replace(/\s+/g, ' ');
      if (gratis ? !/te sale gratis/.test(tx) || /faltan/.test(tx) : !cerca(dolares(tx), g.desde - g.sub)) falla('la cuenta no cuadra: «' + tx + '» con ' + JSON.stringify(g));
    };
    await decir(g.etiqueta || g.sub >= g.desde);
    /* y con la etiqueta al revés, lo contrario */
    const etiqueta = (v) => p.evaluate(([s, x]) => { RYM.producto(s).envioGratis = x; RYM._avisar('propio'); }, [P1.sku, v]);
    await etiqueta(!g.etiqueta);
    await p.waitForTimeout(200);
    await decir(!g.etiqueta || g.sub >= g.desde);
    await etiqueta(g.etiqueta);
    /* sin el monto en la zona no se inventa */
    const sin = await p.evaluate(() => {
      const c = JSON.parse(JSON.stringify(RYM.ubicacion.cobertura()));
      Object.keys(c.zonas).forEach((k) => { c.zonas[k].gratis_desde_usd = null; });
      return RYM.ubicacion.envioGratis(RYM.carrito(), c);
    });
    if (sin !== null) falla('sin regla en la zona igual dice algo: ' + JSON.stringify(sin));
  });

  await prueba('se agota a mitad de compra: el carrito lo dice, ofrece arreglarlo y no deja seguir hasta entonces', async () => {
    await abrir('tienda/carrito');
    await p.locator('[data-linea="' + P1.sku + '"]').waitFor({ timeout: 15000 });
    await p.locator('[data-mas="' + P1.sku + '"]').click();
    await p.waitForFunction((sku) => (RYM.carrito().find((i) => i.sku === sku) || {}).cant >= 2, P1.sku, { timeout: 10000 });
    await p.evaluate((sku) => { const q = RYM.producto(sku); q.stockFis = q.stockRes + 1; RYM._avisar('propio'); }, P1.sku);
    await p.locator('[data-carrito-sin-stock]').waitFor({ timeout: 8000 });
    if (!/Solo queda 1/.test(await p.locator('[data-sin-stock]').innerText())) falla('no dice cuántos quedan');
    if (!(await p.locator('[data-checkout]').isDisabled())) falla('deja seguir a pagar con algo que no alcanza');
    if (await p.locator('[data-barra-pagar]').count()) falla('la barra de pagar sigue ahí');
    await p.locator('[data-ajustar]').click();
    await p.waitForFunction((sku) => (RYM.carrito().find((i) => i.sku === sku) || {}).cant === 1, P1.sku, { timeout: 10000 });
    await p.locator('[data-checkout]:not([disabled])').waitFor({ timeout: 10000 });
  });

  await prueba('el combo que cuenta lo que trae en su descripción lo enseña en lista, sin repetirlo en el párrafo', async () => {
    await abrir('tienda/producto?sku=RYM-COM-0001');
    await p.locator('[data-agregar]').waitFor({ timeout: 15000 });
    await p.evaluate(() => {
      const c = RYM.producto('RYM-COM-0001');
      c.comboContenido = [];
      c.descripcion = 'Para la semana.\n\nTrae: 10 lb de pollo; 2 pomos de aceite; 5 kg de arroz.';
      RYM._avisar('propio');
    });
    await p.waitForFunction(() => document.querySelectorAll('[data-combo-trae] li').length === 3, null, { timeout: 8000 });
    const caja = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
    if (!/Lo que trae \(3 cosas\)/i.test(caja) || /Trae: 10 lb/.test(caja)) throw new Error('la lista del combo no sale bien: ' + caja.slice(0, 400));
  });

  await prueba('agotado en la ficha: se dice, sin botón de comprar, con algo parecido o el aviso de cuando vuelva', async () => {
    await abrir('tienda/producto?sku=' + P1.sku);
    await p.locator('[data-agregar]').waitFor({ timeout: 15000 });
    await p.evaluate((sku) => { const q = RYM.producto(sku); q.stockFis = q.stockRes = 0; RYM._avisar('propio'); }, P1.sku);
    await p.locator('[data-agotado]').waitFor({ timeout: 8000 });
    if (!/Agotado/.test(await p.locator('[data-disponibilidad]').innerText())) falla('no dice «Agotado» junto al precio');
    if (await p.locator('[data-agregar], [data-barra-agregar], [data-comprar]').count()) falla('se puede comprar lo agotado');
    if (!(await p.locator('[data-agotado] [data-avisar], [data-agotado] a').count())) falla('no ofrece ninguna salida');
    await p.evaluate(() => { if (RYM.modo === 'local') localStorage.clear(); });
  });

  await prueba('sin conexión: lo dice, el carrito sigue ahí y el aviso se va solo al volver', async () => {
    await limpio();
    await abrir('tienda/producto?sku=' + P1.sku);
    await p.locator('[data-agregar]').click();
    await aviso('Agregado al carrito');
    await ctx.setOffline(true);
    await p.locator('.rym-sin-red').waitFor({ timeout: 5000 });
    if (!/carrito está guardado/.test(await p.locator('.rym-sin-red').innerText())) falla('no dice que el carrito está guardado');
    await ctx.setOffline(false);
    await p.locator('.rym-sin-red').waitFor({ state: 'detached', timeout: 5000 });
    await abrir('tienda/carrito');
    await p.locator('[data-linea="' + P1.sku + '"]').waitFor({ timeout: 15000 });
  }, /ERR_INTERNET_DISCONNECTED|Failed to load resource/);

  /* El pago con tarjeta: la página de un pago pendiente de mentira (la lectura
     rym_pago_ver se responde aquí) con un SDK y una función de cobro falsos. */
  async function conPago(responderCobro, fn) {
    let cobros = 0;
    const cab = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
    const pago = { id: PAGO, estado: 'pendiente', moneda: 'USD', metodo: { id: 'tarjeta', nombre: 'Tarjeta', campos: [] }, puede_reportar: true, vencido: false,
      montos: { esperado_usd: 29.1, subtotal_usd: 23.1, envio_usd: 6, total_usd: 29.1 }, pedidos: [], eventos: [], correcciones_restantes: 3 };
    const rutas = [
      ['**/rest/v1/rpc/rym_pago_ver', (r) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cab }) : r.fulfill({ headers: cab, body: JSON.stringify(pago) })],
      ['**/functions/v1/rym-square', (r) => {
        if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cab });
        const d = r.request().postDataJSON();
        if (d.accion === 'config') return r.fulfill({ headers: cab, body: JSON.stringify({ disponible: true, entorno: 'sandbox', app_id: 'sandbox-x', location_id: 'L' }) });
        if (Object.keys(d).some((k) => /monto|total|precio/.test(k))) throw new Error('el navegador manda un monto');
        cobros++;
        return responderCobro(r, cab, cobros);
      }],
      ['https://sandbox.web.squarecdn.com/**', (r) => r.fulfill({ contentType: 'application/javascript', body: SDK_FALSO })]
    ];
    for (const [u, f] of rutas) await ctx.route(u, f);
    try {
      await abrir('tienda/pago?id=' + PAGO);
      await p.locator('[data-sq-pagar]:not([disabled])').waitFor({ timeout: 15000 });
      await fn(() => cobros, pago);
    } finally {
      for (const [u] of rutas) await ctx.unroute(u);
    }
  }

  await pruebaSolo('remoto', 'pago rechazado: dice qué pasó, que no se cobró y deja intentar otra vez ahí mismo', async () => {
    await login('comprador');
    await conPago((r, cab) => r.fulfill({ headers: cab, body: JSON.stringify({ estado: 'fallido', mensaje: 'La tarjeta no tiene fondos suficientes. Prueba con otra.' }) }), async (cobros) => {
      await p.locator('[data-sq-pagar]').click();
      const caja = p.locator('[data-sq-error]');
      await caja.waitFor({ state: 'visible', timeout: 10000 });
      const tx = await caja.innerText();
      if (!/no se te cobró/.test(tx) || !/fondos suficientes/.test(tx) || !/pedido sigue guardado/.test(tx)) falla('el rechazo no se explica: ' + tx);
      if (await caja.getAttribute('role') !== 'alert') falla('el lector de pantalla no anuncia el rechazo');
      await p.locator('[data-sq-pagar]:not([disabled])').waitFor({ timeout: 5000 });
      await p.locator('[data-sq-pagar]').click();
      await p.waitForTimeout(300);
      if (cobros() !== 2) falla('no deja intentar de nuevo');
    });
  });

  await pruebaSolo('remoto', 'internet se corta al cobrar: no deja pagar dos veces y ofrece comprobar cómo quedó', async () => {
    await conPago((r) => r.abort('connectionreset'), async (cobros, pago) => {
      await p.locator('[data-sq-pagar]').click();
      const caja = p.locator('[data-sq-aviso]');
      await caja.waitFor({ state: 'visible', timeout: 10000 });
      if (!/No vuelvas a pagar/.test(await caja.innerText())) falla('no avisa: ' + await caja.innerText());
      if (!(await p.locator('[data-sq-pagar]').isDisabled())) falla('deja pagar otra vez sin saber qué pasó');
      if (cobros() !== 1) falla('se mandaron ' + cobros() + ' cobros');
      pago.estado = 'verificado';
      await caja.locator('[data-sq-accion]').click();
      await p.locator('text=Pago verificado').first().waitFor({ timeout: 10000 });
    });
  }, /ERR_CONNECTION_RESET|Failed to load resource/);

  await t.resumen('pruebas de la ficha y la compra OK');
})().catch((e) => { console.error(e); process.exit(1); });
