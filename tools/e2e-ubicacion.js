#!/usr/bin/env node
/**
 * Pruebas en navegador de «primero la ubicación» y del mapa de la dirección
 * (como en Rappi, 11/12/2026):
 *   · al entrar no se pregunta nada (28/12/2026): la ventana «¿A dónde
 *     enviamos?» sale al tocar la ubicación de la cabecera;
 *   · sin ubicación elegida, agregar al carrito la pide antes;
 *   · las listas esconden lo que no llega (con «Verlos igual»);
 *   · la dirección nueva se marca en el mapa con «Usar mi ubicación»: llena
 *     sola el municipio, la calle y el reparto; con el pin, «entre calles» es
 *     opcional, y el teléfono puede ser de otro país.
 * El mapa no sale a la red: tools/e2e-comun.js sirve teselas en blanco y un
 * buscador de mentira (un punto de Santiago de Cuba).
 *
 *   node tools/e2e-ubicacion.js [urlBase]          # mismas variables que verificar-beta.js
 */
const { iniciar } = require('./e2e-comun');

const GUINES = 'MAY-guines';
const BARACOA = 'GTM-baracoa';
const SANTIAGO = 'SCU-santiago-de-cuba';

(async () => {
  const t = await iniciar({ preguntarUbicacion: true });
  const { p, ctx, prueba, pruebaSolo, abrir, login, aviso } = t;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');

  const hoja = p.locator('.rym-modal', { hasText: '¿A dónde enviamos?' });
  async function limpio() {
    await p.goto(`${t.BASE}/entrar.html`, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  }
  async function elegirEnHoja(provincia, municipio) {
    await hoja.locator(`[data-ub-provincia="${provincia}"]`).click();
    await hoja.locator(`[data-ub-municipio="${municipio}"]`).click();
    await hoja.waitFor({ state: 'detached', timeout: 15000 });
  }

  await prueba('al entrar no sale ninguna ventana; tocando la ubicación de la cabecera se elige', async () => {
    await limpio();
    await abrir('tienda/inicio');
    await p.waitForTimeout(900);
    if (await hoja.count()) throw new Error('la tienda pregunta la ubicación nada más entrar');
    await p.locator('[data-ubicacion-cabecera]').click();
    await hoja.waitFor({ timeout: 8000 });
    if (!(await hoja.locator('[data-ub-gps]').count())) throw new Error('falta «Usar mi ubicación»');
    await elegirEnHoja('MAY', GUINES);
    await aviso('Entregamos en Güines');
    const guardada = await p.evaluate(() => JSON.parse(localStorage.getItem('rym.ubicacion.v1') || 'null'));
    if (!guardada || guardada.id !== GUINES) throw new Error('no se guardó la ubicación: ' + JSON.stringify(guardada));
    /* el aviso sale antes del repintado: se espera a que la página se ponga al día */
    await p.locator('[data-ubicacion-propuesta]').first().waitFor({ state: 'detached', timeout: 8000 })
      .catch(() => { throw new Error('sigue el aviso de la ubicación propuesta'); });
    await abrir('tienda/resultados');
    await p.waitForTimeout(700);
    if (await hoja.count()) throw new Error('volvió a preguntar con la ubicación ya elegida');
  });

  await prueba('la ventana sale al agregar el primer producto (diciendo por qué) y no vuelve a salir con el segundo', async () => {
    await limpio();
    await abrir('tienda/resultados');
    await p.waitForTimeout(700);
    if (await hoja.count()) throw new Error('la lista pregunta la ubicación al entrar');
    const mas = p.locator('[data-anadir]');
    await mas.first().waitFor({ timeout: 15000 });
    await mas.first().click();
    await hoja.waitFor({ timeout: 8000 });
    if (!/Antes de agregar/.test(await hoja.innerText())) throw new Error('la hoja no dice por qué la pide');
    await elegirEnHoja('HAB', 'HAB-plaza-de-la-revolucion');
    await aviso('Agregado al carrito');
    await p.waitForTimeout(400);
    await mas.nth(1).click();
    await p.waitForFunction(() => RYM.carrito().reduce((n, i) => n + i.cant, 0) >= 2, null, { timeout: 10000 });
    if (await hoja.count()) throw new Error('volvió a preguntar con la ubicación ya elegida');
  });

  await pruebaSolo('local', 'las listas esconden lo que no llega a la ubicación, con «Verlos igual»', async () => {
    await limpio();
    await p.evaluate((id) => localStorage.setItem('rym.ubicacion.v1', JSON.stringify({ id: id, t: Date.now() })), BARACOA);
    await abrir('tienda/resultados');
    const nota = p.locator('[data-ocultos-no-llegan]');
    await nota.waitFor({ timeout: 10000 });
    if (!/no llegan? a Baracoa/.test(await nota.innerText())) throw new Error('la nota no dice a dónde: ' + await nota.innerText());
    const comercios = await p.evaluate(() => [...document.querySelectorAll('[data-tarjeta]')].map((x) => RYM.producto(x.getAttribute('data-tarjeta')).sellerId));
    if (!comercios.length || comercios.includes('SEL-014')) throw new Error('se ven productos que no llegan a Baracoa: ' + comercios.join(', '));
    await nota.locator('[data-ver-no-llegan="1"]').click();
    await p.locator('[data-tarjeta] [data-no-llega]').first().waitFor({ timeout: 10000 });
    await p.locator('[data-ver-no-llegan="0"]').click();
    await p.locator('[data-ver-no-llegan="1"]').waitFor({ timeout: 10000 });
  });

  await prueba('dirección nueva con el pin del mapa: llena el municipio, la calle y el reparto; sin «entre calles» y con un teléfono de EE. UU.', async () => {
    await limpio();
    await login('comprador');
    await ctx.grantPermissions(['geolocation']);
    await ctx.setGeolocation({ latitude: 20.0217, longitude: -75.8294 });
    await abrir('tienda/direcciones');
    await p.locator('[data-nueva]').click();
    const f = p.locator('.rym-modal [data-form-dir]');
    await f.locator('.leaflet-container').waitFor({ timeout: 15000 });
    if (!/OpenStreetMap/.test(await f.locator('.leaflet-control-attribution').innerText())) throw new Error('el mapa no dice que es de OpenStreetMap');
    await f.locator('[data-mapa-yo]').click();
    await p.waitForFunction((id) => document.querySelector('.rym-modal #dir-municipio').value === id, SANTIAGO, { timeout: 15000 });
    if (!(await f.locator('[name=lat]').inputValue())) throw new Error('el pin no quedó marcado');
    if (!/Enramadas/.test(await f.locator('[name=linea]').inputValue()) || !/Centro Histórico/.test(await f.locator('[name=reparto]').inputValue())) {
      throw new Error('el mapa no llenó la calle y el reparto');
    }
    await f.locator('[name=destinatario]').fill('Rosa Pérez Díaz');
    await f.locator('#dir-tel-pais').selectOption('1');
    await f.locator('[name=telefono_destinatario]').fill('305 555 0199');
    if (await f.locator('[name=entre_calles]').inputValue()) throw new Error('«entre calles» no debería llenarse solo');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Dirección guardada');
    const tarjeta = p.locator('[data-direccion]', { hasText: 'Rosa Pérez Díaz' });
    await tarjeta.waitFor({ timeout: 15000 });
    const tx = await tarjeta.innerText();
    if (!/En el mapa/.test(tx) || !/\+1 305 555 0199/.test(tx) || !/Santiago de Cuba/.test(tx) || !/Casa de Rosa/.test(tx)) {
      throw new Error('la dirección guardada no es la esperada: ' + tx.replace(/\s+/g, ' '));
    }
    await ctx.clearPermissions();
  });

  /* Solo La Habana (12/12/2026): con «provincias» en la configuración (o en Ajustes › Entrega en Cuba) la hoja
     va directo a los municipios de La Habana, lo dice, y lo de otra provincia no se puede elegir. */
  await pruebaSolo('local', 'con «solo La Habana» la hoja lo dice, va directo a sus municipios y no deja elegir otra provincia', async () => {
    await p.route('**/assets/js/rym-config.js', (r) => r.fulfill({ contentType: 'application/javascript',
      body: "window.RYM_CONFIG = { supabaseUrl: '', supabaseKey: '', provincias: ['HAB'] };" }));
    try {
      await limpio();
      /* una ubicación vieja de Baracoa no vale: se vuelve a proponer La Habana */
      await p.evaluate((id) => localStorage.setItem('rym.ubicacion.v1', JSON.stringify({ id: id, t: Date.now() })), BARACOA);
      await abrir('tienda/inicio');
      await p.locator('[data-ubicacion-cabecera]').click();
      await hoja.waitFor({ timeout: 8000 });
      if (!/solo en\s+La Habana/.test(await hoja.locator('[data-ub-solo]').innerText())) throw new Error('la hoja no dice que es solo La Habana');
      if (await hoja.locator('[data-ub-volver], [data-ub-provincia]').count()) throw new Error('la hoja ofrece otras provincias');
      if (!(await hoja.locator('[data-ub-municipio="HAB-playa"]').count())) throw new Error('no están los municipios de La Habana');
      await hoja.locator('input[type=search]').fill('Baracoa');
      await hoja.locator('[data-ub-fuera]').waitFor({ timeout: 5000 });
      if (!/Todavía no entregamos en Baracoa/.test(await hoja.locator('[data-ub-fuera]').innerText())) throw new Error('no dice que a Baracoa no llega');
      await hoja.locator('input[type=search]').fill('Playa');
      await hoja.locator('[data-ub-municipio="HAB-playa"]').click();
      await hoja.waitFor({ state: 'detached', timeout: 15000 });
      const ub = await p.evaluate(() => RYM.ubicacion.actual());
      if (ub !== 'HAB-playa') throw new Error('la ubicación no quedó en Playa: ' + ub);
      const r = await p.evaluate(() => RYM.ubicacion.elegir('GTM-baracoa').then(() => 'ok', (e) => e.error));
      if (!/solo en La Habana/.test(r)) throw new Error('se pudo elegir Baracoa: ' + r);
    } finally {
      await p.unroute('**/assets/js/rym-config.js');
    }
  });

  await t.resumen('pruebas de la ubicación y el mapa OK');
})().catch((e) => { console.error(e); process.exit(1); });
