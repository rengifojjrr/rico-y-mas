/**
 * El recorrido completo de Rico y Más en el navegador (H7), con backend:
 *
 *   1. elegir municipio;            7. reportar el pago por Zelle;
 *   2. buscar;                      8. Finanzas concilia;
 *   3. agregar un producto y un     9. el vendedor prepara (acepta, picking,
 *      combo;                          etiqueta y lo entrega al reparto);
 *   4. «No llega» al cambiar de    10. el repartidor entrega con foto;
 *      municipio;                  11. el comprador ve «Entregado» con la foto.
 *   5. destinatario nuevo con persona autorizada;
 *   6. franja;
 *
 * Y la entrega fallida: el repartidor no puede entregar, nadie reprograma y a
 * los 5 días la tarea programada cancela con reembolso (reloj simulado: la
 * fecha de la entrega fallida se corre hacia atrás en la base local, como en
 * tools/api-cuba.js). Con un backend en la nube esa parte se omite.
 *
 *   node tools/e2e-recorrido.js http://localhost:8099
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { iniciar } = require('./e2e-comun');

const BD = process.env.RYM_PGDATABASE || '';
function psql(sql) {
  return execFileSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-v', 'ON_ERROR_STOP=1', '-qtAc', sql], { encoding: 'utf8' }).trim();
}
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";

const PLAZA = 'HAB-plaza-de-la-revolucion';
const CENTRO = 'HAB-centro-habana';
const ARROZ = 'RYM-DES-0001';        // Mercado Familiar, llega a toda La Habana
const COMBO = 'RYM-COM-0001';        // Combo Despensa básica, del mismo comercio
const PAN = 'RYM-EXP-0001';          // Bodegón Express: solo reparte en Plaza

/* Una foto de verdad (PNG de 1×1) para la prueba de entrega. */
function fotoEntrega() {
  const f = path.join(os.tmpdir(), 'rym-foto-entrega.png');
  fs.writeFileSync(f, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64'));
  return f;
}

(async () => {
  const t = await iniciar();
  const p = t.p;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');
  let pedido = null;      // RM-… del recorrido
  let pago = null;        // PAG-…

  async function elegirMunicipio(id, nombre) {
    await p.locator('[data-ubicacion-abrir]').first().click();
    await p.locator('#ub-buscar').fill(nombre.split(' ')[0]);
    await p.locator(`[data-ub-municipio="${id}"]`).first().click();
    await p.waitForFunction((m) => RYM.ubicacion && RYM.ubicacion.municipio().id === m, id, { timeout: 15000 });
    await p.waitForTimeout(300);
  }

  await t.pruebaSolo('remoto', '1-3. elige Plaza, busca «arroz» y agrega el arroz, un combo y el pan del bodegón', async () => {
    await t.login('comprador');
    await p.evaluate(() => RYM.vaciarCarrito && RYM.vaciarCarrito());
    await t.abrir('tienda/inicio');
    await elegirMunicipio(PLAZA, 'Plaza de la Revolución');
    await p.locator('form[data-buscar] input[name=q]').first().fill('arroz');
    await p.locator('form[data-buscar] input[name=q]').first().press('Enter');
    await p.waitForURL(/resultados/, { timeout: 15000 });
    await p.waitForSelector(`[data-anadir="${ARROZ}"]`, { timeout: 15000 });
    await p.locator(`[data-anadir="${ARROZ}"]`).first().click();
    await t.aviso('Agregado');
    await t.abrir('tienda/producto?sku=' + COMBO);
    await p.locator('[data-agregar]').first().click();
    await t.aviso('Agregado');
    await t.abrir('tienda/producto?sku=' + PAN);
    await p.locator('[data-agregar]').first().click();
    await t.aviso('Agregado');
    const skus = await p.evaluate(() => RYM.carrito().map((i) => i.sku).sort());
    if (JSON.stringify(skus) !== JSON.stringify([COMBO, PAN, ARROZ].sort())) throw new Error('carrito: ' + skus.join(', '));
  });

  await t.pruebaSolo('remoto', '4. al cambiar a Centro Habana el pan «No llega» y se quita del carrito', async () => {
    await t.abrir('tienda/carrito');
    if (await p.locator('[data-carrito-no-llega]').count()) throw new Error('en Plaza todo llega y avisa «No llega»');
    await elegirMunicipio(CENTRO, 'Centro Habana');
    await t.abrir('tienda/carrito');
    await p.locator('[data-carrito-no-llega]').waitFor({ timeout: 10000 });
    const fila = p.locator(`[data-linea="${PAN}"]`);
    if (!/No llega a Centro Habana/.test(await fila.innerText())) throw new Error('la línea del pan no dice «No llega a Centro Habana»');
    if (/No llega/.test(await p.locator(`[data-linea="${ARROZ}"]`).innerText())) throw new Error('el arroz dice que no llega');
    await t.abrir('tienda/producto?sku=' + PAN);
    await p.locator('[data-no-llega]').first().waitFor({ timeout: 10000 });
    await t.abrir('tienda/carrito');
    await p.locator(`[data-menos="${PAN}"]`).click();
    await p.waitForFunction((s) => !RYM.carrito().some((i) => i.sku === s), PAN, { timeout: 10000 });
    await p.waitForTimeout(300);
    if (await p.locator('[data-carrito-no-llega]').count()) throw new Error('sin el pan sigue el aviso «No llega»');
  });

  await t.pruebaSolo('remoto', '5-6. destinatario nuevo con persona autorizada y franja de la tarde', async () => {
    await t.abrir('tienda/checkout');
    await p.locator('[data-chk-nuevo-dest]').first().click();
    const m = p.locator('.rym-modal');
    await m.locator('[name=nombre]').fill('Casa de tía Olga');
    await m.locator('[name=destinatario]').fill('Olga Martínez Ruiz');
    await m.locator('[name=telefono_destinatario]').fill('52345678');
    await m.locator('#dir-provincia').selectOption('HAB');
    await m.locator('#dir-municipio').selectOption(CENTRO);
    await m.locator('[name=linea]').fill('Calle Neptuno #512, apto 3');
    await m.locator('[name=entre_calles]').fill('entre Escobar y Gervasio');
    await m.locator('[name=reparto]').fill('Cayo Hueso');
    await m.locator('[name=autorizado_nombre]').fill('Rafael Martínez Ruiz');
    await m.locator('[name=autorizado_telefono]').fill('53456789');
    await m.locator('[data-ok]').click();
    await m.waitFor({ state: 'detached', timeout: 15000 });
    await p.locator('[data-chk-destino]', { hasText: 'Olga Martínez Ruiz' }).waitFor({ timeout: 15000 })
      .catch(() => {});
    const destino = await p.locator('[data-chk-destino]').innerText().catch(() => '(sin resumen)');
    if (!/Olga Martínez Ruiz/.test(destino) || !/Centro Habana/.test(destino) || !/Rafael Martínez Ruiz/.test(destino)) {
      throw new Error('el resumen de entrega no muestra a quién y dónde: ' + destino);
    }
    const franjas = await p.locator('[name=franja]').evaluateAll((l) => l.map((i) => i.value));
    const pm = franjas.find((f) => /^1[2-9]/.test(f)) || franjas[franjas.length - 1];
    if (!pm) throw new Error('no hay franjas para elegir');
    await p.locator(`[name=franja][value="${pm}"]`).check();
    await p.waitForFunction(() => { const b = document.querySelector('[data-continuar-pago]'); return b && !b.disabled; }, null, { timeout: 15000 });
    await p.locator('[data-continuar-pago]').click();
    await p.waitForURL(/#pago/, { timeout: 10000 });
  });

  await t.pruebaSolo('remoto', '7. paga con Zelle: confirma y reporta la referencia', async () => {
    await p.locator('[name=metodo][value=zelle]').check();
    await p.locator('[data-acepta-terminos]').check();
    await p.waitForFunction(() => { const b = document.querySelector('[data-confirmar]'); return b && !b.disabled; }, null, { timeout: 15000 });
    await p.locator('[data-confirmar]').click();
    await p.waitForURL(/confirmacion|pago\.html/, { timeout: 20000 });
    const url = new URL(p.url());
    pago = url.searchParams.get('pago');
    pedido = (url.searchParams.get('ids') || '').split(',')[0] || null;
    if (!pago) throw new Error('sin pago en la confirmación: ' + p.url());
    await p.waitForSelector('#pg-ref', { timeout: 15000 });
    if (await p.locator('#pg-correo').count()) await p.fill('#pg-correo', 'cliente.miami@example.com');
    if (await p.locator('#pg-titular').count()) await p.fill('#pg-titular', 'María González');
    await p.fill('#pg-ref', 'ZL' + Date.now().toString().slice(-8));
    await p.locator('[data-reportar]').click();
    await t.aviso('Pago reportado');
    if (!pedido) pedido = await p.evaluate(() => (RYM.pedidos ? RYM.pedidos() : []).map((x) => x.id).sort().pop());
    if (!/^RM-/.test(pedido || '')) throw new Error('no se supo el número del pedido: ' + pedido);
  });

  await t.pruebaSolo('remoto', '8. Finanzas concilia el pago', async () => {
    await t.login('finanzas');
    await t.abrir('admin/conciliacion');
    const fila = p.locator('tr', { hasText: pago }).first();
    await fila.waitFor({ timeout: 15000 });
    await fila.locator('[data-conciliar]').click();
    const ok = p.locator('.rym-modal [data-ok]');
    if (await ok.count()) await ok.click();
    await t.aviso('Pago conciliado');
  });

  await t.pruebaSolo('remoto', '9. el vendedor acepta, prepara y lo entrega al reparto de Rico y Más', async () => {
    await t.login('seller');
    await t.abrir('seller/pedido?id=' + pedido);
    await p.locator('[data-aceptar]').click();
    await t.aviso('Pedido aceptado');
    await p.locator('[data-pick]').first().waitFor({ timeout: 15000 });
    for (const c of await p.locator('[data-pick]').all()) await c.check();
    await p.locator('[data-guia]').click();
    await t.aviso('generada');
    const form = p.locator('[data-form-despacho]');
    await form.waitFor({ timeout: 15000 });
    const courier = form.locator('[name=courier]');
    if (await courier.count()) {
      const valor = await courier.evaluate((s) => s.value);
      if (valor !== 'rym') await courier.selectOption('rym');
    }
    const guia = form.locator('[name=guia]');
    if (await guia.count()) await guia.fill('RM-' + pedido.slice(-5));
    await form.locator('[data-despachar]').click();
    await t.aviso('Entregado al courier');
  });

  await t.pruebaSolo('remoto', '10. el repartidor entrega con foto a la persona autorizada', async () => {
    await t.login('repartidor');
    await t.abrir('reparto/index');
    await p.locator(`[data-entregado="${pedido}"]`).click();
    const m = p.locator('.rym-modal');
    await m.locator('[data-foto-input]').last().setInputFiles(fotoEntrega());
    await m.locator('[data-foto-estado]', { hasText: 'Foto lista' }).waitFor({ timeout: 20000 });
    await m.locator('[name=quien][value=autorizado]').check();
    if ((await m.locator('[name=recibio_nombre]').inputValue()) !== 'Rafael Martínez Ruiz') throw new Error('no propone el nombre del autorizado');
    await m.locator('[name=mayor_edad]').check();
    await m.locator('[data-ok]').click();
    await t.aviso('Entregado');
  });

  await t.pruebaSolo('remoto', '11. el comprador ve «Entregado» con la foto y quién recibió', async () => {
    await t.login('comprador');
    await t.abrir('tienda/pedido?id=' + pedido);
    await p.locator('img[data-foto-entrega]').waitFor({ timeout: 15000 });
    const texto = await p.locator('#raiz').innerText();
    if (!/Entregado/.test(texto)) throw new Error('no dice «Entregado»');
    if (!/Rafael Martínez Ruiz/.test(texto)) throw new Error('no dice quién recibió');
    const ok = await p.locator('img[data-foto-entrega]').evaluate((i) => new Promise((r) => {
      if (i.complete) return r(i.naturalWidth > 0);
      i.addEventListener('load', () => r(i.naturalWidth > 0)); i.addEventListener('error', () => r(false));
    }));
    if (!ok) throw new Error('la foto de la entrega no carga');
  });

  /* ---------- Entrega fallida → 5 días sin reprogramar → cancelación con reembolso ---------- */
  const FALLIDA = 'RM-2026-00431';   // despachado en la semilla
  await t.pruebaSolo('remoto', 'entrega fallida: el repartidor la registra y el comprador ve que puede reprogramar', async () => {
    await t.login('repartidor');
    await t.abrir('reparto/index');
    await p.locator(`[data-fallida="${FALLIDA}"]`).click();
    const m = p.locator('.rym-modal');
    await m.locator('[name=motivo]').first().check();
    await m.locator('[data-ok]').click();
    await t.aviso('Entrega fallida registrada');
    await t.login('comprador');
    await t.abrir('tienda/pedido?id=' + FALLIDA);
    const texto = await p.locator('#raiz').innerText();
    if (!/no pudimos entregar|entrega fallida|reprogram/i.test(texto)) throw new Error('el pedido no avisa de la entrega fallida');
  });

  await t.pruebaSolo('remoto', 'a los 5 días sin reprogramar se cancela con reembolso (reloj simulado)', async () => {
    if (!BD) { console.log('   (sin RYM_PGDATABASE: el reloj simulado necesita la base local; se omite)'); return; }
    psql(`update rym.pedidos set entrega_fallida_el = now() - interval '4 days' where id = ${lit(FALLIDA)}`);
    psql('select rym_privado.tarea_entregas_cuba()');
    if (psql(`select estado from rym.pedidos where id = ${lit(FALLIDA)}`) !== 'despachado') throw new Error('a los 4 días ya canceló');
    psql(`update rym.pedidos set entrega_fallida_el = now() - interval '5 days 1 hour' where id = ${lit(FALLIDA)}`);
    psql('select rym_privado.tarea_entregas_cuba()');
    await t.abrir('tienda/pedido?id=' + FALLIDA);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#raiz > *');
    await p.waitForTimeout(800);
    const texto = await p.locator('#raiz').innerText();
    if (!/Cancelado/i.test(texto)) throw new Error('el comprador no ve el pedido cancelado');
    if (!/reembols/i.test(texto)) throw new Error('el comprador no ve el reembolso');
  });

  await t.resumen('pasos del recorrido completo en verde.');
})().catch((e) => { console.error(e); process.exit(1); });
