#!/usr/bin/env node
/**
 * Pruebas en navegador de la ola 1 · Pagos y finanzas: checkout en dos pasos
 * con un pago para varios comercios, pago guiado por Zelle (reporte,
 * corrección y conciliación) y por transferencia, estado de cuenta del banco
 * (Zelle, CSV de EE. UU.), reembolsos por Zelle o a crédito, crédito en Rico
 * y Más, liquidaciones con cuenta del comercio, panel financiero,
 * exportaciones, recibo no fiscal y montos solo en dólares («$1.234,50»: sin
 * tasa, bolívares, IGTF ni Pago Móvil).
 *
 *   node tools/e2e-pagos.js [urlBase]          # mismas variables que verificar-beta.js
 *
 * En modo local comprueba que los recorridos de siempre siguen y que lo
 * nuevo avisa que necesita el servidor.
 */
const fs = require('fs');
const { spawnSync } = require('child_process');
const { iniciar } = require('./e2e-comun');
const C2 = require('./cuentas-comun');

/* Con RYM_PGDATABASE (solo en local) se crea una cuenta real de Finanzas: las
   cuentas de prueba no importan estados de cuenta del banco real. */
const BD = process.env.RYM_PGDATABASE || '';
const REAL_FIN = { email: 'finanzas-e2e-pruebas@rym-local.test', clave: 'clave-real-e2e-1' };
/* su verificación en dos pasos (Cuentas: finanzas la tiene obligatoria para
   lo que pasa por exigir_elevada): 20 bytes conocidos, en base32 para el TOTP */
const REAL_FIN_HEX = '3132333435363738393031323334353637383930';
const REAL_FIN_TOTP = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
/* quien compra desde Miami: su cuenta Zelle */
const ZELLE = { correo: 'maria.miami@example.com', titular: 'María González' };
/* Rico y Más trabaja solo en dólares: nada de tasa ni bolívares a la vista */
const SIN_DOLARES = /\bBs\.|bol[ií]var|por USD|\btasa\b/i;
/* «$1.234,50» → 1234.5 */
const aNumero = (t) => Number(String(t).replace(/[^\d,]/g, '').replace(',', '.'));
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}

(async () => {
  const t = await iniciar();
  const { p, prueba, pruebaSolo, abrir, login, aviso, errores } = t;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');

  const texto = async (sel) => (await p.locator(sel || '#raiz').first().innerText()).replace(/\s+/g, ' ');
  const esperar = (sel, ms) => p.locator(sel).first().waitFor({ timeout: ms || 15000 });
  /* hoy en Cuba, MM/DD/AAAA (como los estados de cuenta de los bancos de EE. UU.) */
  const hoy = () => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Havana', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());

  /* Entra con la cuenta demo del rol solo si no es la sesión actual: así la
     suite no gasta el tope de accesos por cuenta y red (60 en 15 minutos)
     que comparte con las demás. */
  async function como(rol) {
    const actual = await p.evaluate(() => { try { const s = RYM.sesion(); return s && s.rol; } catch (e) { return null; } }).catch(() => null);
    if (actual !== rol) await login(rol);
  }

  async function agregar(skus) {
    for (const sku of skus) {
      await abrir('tienda/producto?sku=' + sku);
      await p.locator('[data-agregar]').click();
      await aviso('Agregado al carrito');
    }
  }
  /* Checkout en dos pasos: la entrega (el destinatario predeterminado y la
     franja que propone) y «Continuar al pago». */
  async function alPago() {
    await abrir('tienda/checkout');
    await esperar('[data-continuar-pago]:not([disabled])');
    await p.locator('[data-continuar-pago]').click();
    await p.waitForURL(/#pago/, { timeout: 10000 });
    await esperar('[name=metodo]');
  }
  /* Elige el método y espera la cotización con él (la tarjeta del método
     elegido se abre al repintar con el total nuevo). */
  async function elegirMetodo(metodo) {
    await p.locator('[name=metodo][value=' + metodo + ']').check();
    await esperar('[data-metodo="' + metodo + '"] [data-metodo-detalle]');
    await esperar('[data-confirmar][data-listo="1"]');
  }
  /* Agrega productos (como comprador) y confirma el checkout con el método
     dado; devuelve { pago, pedidos }. */
  async function comprar(skus, metodo) {
    await agregar(skus);
    await alPago();
    await elegirMetodo(metodo || 'zelle');
    await p.locator('[data-acepta-terminos]').check();
    await esperar('[data-confirmar]:not([disabled])');
    await p.locator('[data-confirmar]').click();
    await p.waitForURL('**/confirmacion.html*', { timeout: 20000 });
    const u = new URL(p.url());
    return { pago: u.searchParams.get('pago'), pedidos: u.searchParams.get('ids').split(',') };
  }
  /* Reporta el pago por Zelle (correo y titular de la cuenta, y el código de
     confirmación) desde el pago guiado abierto. */
  async function reportar(ref) {
    await esperar('#pg-ref');
    await p.fill('#pg-correo', ZELLE.correo);
    await p.fill('#pg-titular', ZELLE.titular);
    await p.fill('#pg-ref', ref);
    await p.locator('[data-reportar]').click();
    await aviso('Pago reportado');
  }
  /* Entra con una cuenta real (correo y contraseña en el formulario). */
  async function loginReal(email, clave, secreto) {
    await p.goto(`${t.BASE}/entrar.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#ac-correo', email);
    await p.fill('#ac-clave', clave);
    await p.locator('form[data-paso=credenciales] button[type=submit]').click();
    await Promise.race([
      p.waitForURL(/\/app\//, { timeout: 15000 }),
      p.locator('#ac-codigo').waitFor({ state: 'visible', timeout: 15000 })
    ]);
    if (await p.locator('#ac-codigo').isVisible().catch(() => false)) {
      await p.fill('#ac-codigo', secreto ? C2.totp(secreto) : '123456');
      await p.locator('form[data-paso=mfa] button[type=submit]').click();
    }
    await p.waitForSelector('#raiz > *', { timeout: 15000 });
  }
  async function conciliar(id) {
    await como('finanzas');
    await abrir('admin/conciliacion');
    const fila = p.locator('#raiz tr', { hasText: id });
    await fila.first().waitFor({ timeout: 15000 });
    await fila.locator('[data-conciliar]').click();
    await aviso('Pago conciliado');
  }

  /* ================= En los dos modos ================= */
  await prueba('menús: Panel financiero y Reembolsos para Finanzas; «Pagos y reembolsos» en la cuenta', async () => {
    await como('finanzas');
    const nav = (await require('./e2e-comun').textoMenu(p)).replace(/\s+/g, ' ');
    if (!/Panel financiero/.test(nav) || !/Reembolsos/.test(nav) || !/Conciliación/.test(nav)) throw new Error('faltan entradas: ' + nav);
    const pos = ['Panel financiero', 'Conciliación', 'Reembolsos', 'Liquidaciones'].map((x) => nav.indexOf(x));
    if (!(pos[0] < pos[1] && pos[1] < pos[2] && pos[2] < pos[3])) throw new Error('orden inesperado: ' + nav);
    await como('ops');
    if (/Panel financiero|Reembolsos/.test((await require('./e2e-comun').textoMenu(p)).replace(/\s+/g, ' '))) throw new Error('operaciones ve secciones de Finanzas');
    await como('comprador');
    await abrir('tienda/cuenta');
    if (!/Pagos y reembolsos/.test(await texto('#raiz main'))) throw new Error('falta el mosaico de pagos');
  });

  await prueba('las páginas de pagos cargan para cada rol sin errores ni 403', async () => {
    const paginas = {
      comprador: ['tienda/carrito', 'tienda/checkout', 'tienda/pago', 'tienda/reembolsos', 'tienda/recibo?id=RM-2026-00431'],
      seller: ['seller/finanzas', 'tienda/recibo?id=RM-2026-00431'],
      finanzas: ['admin/finanzas', 'admin/reembolsos', 'admin/conciliacion', 'admin/conciliacion?tab=banco', 'admin/conciliacion?tab=vencidos',
        'admin/conciliacion?tab=verificados', 'admin/conciliacion?tab=rechazados', 'admin/liquidaciones', 'admin/reembolsos?tab=todos'],
      superadmin: ['admin/finanzas', 'admin/reembolsos']
    };
    for (const rol of Object.keys(paginas)) {
      await como(rol);
      for (const ruta of paginas[rol]) {
        const antes = errores.length;
        await abrir(ruta);
        await p.waitForTimeout(400);
        const tx = await texto();
        if (tx.length < 80) throw new Error(`${rol} → ${ruta}: la vista quedó vacía`);
        if (/No tienes acceso/.test(tx)) throw new Error(`${rol} → ${ruta}: 403 inesperado`);
        if (errores.length > antes) throw new Error(`${rol} → ${ruta}: ${errores[errores.length - 1]}`);
      }
    }
    await como('ops');
    await abrir('admin/finanzas');
    if (!/No tienes acceso/.test(await texto())) throw new Error('operaciones entró al panel financiero');
  });

  /* (antes, la tasa del día con su fuente: Rico y Más cobra solo en dólares) */
  await prueba('la ficha de producto y el carrito están en dólares con coma decimal, sin tasa ni bolívares', async () => {
    await como('comprador');
    await abrir('tienda/producto?sku=SKU-MOT-0832');
    await p.waitForTimeout(400);
    const ficha = await texto('#raiz main');
    if (!/\$70,00/.test(ficha)) throw new Error('la ficha no dice el precio en dólares («$70,00»): ' + ficha.slice(0, 200));
    if (await p.locator('[data-tasa-info]').count() || SIN_DOLARES.test(ficha)) throw new Error('la ficha habla de una tasa o de bolívares: ' + ficha.slice(0, 300));
    await p.locator('[data-agregar]').click();
    await aviso('Agregado al carrito');
    await abrir('tienda/carrito');
    await esperar('[data-linea="SKU-MOT-0832"]');
    const carrito = await texto('#raiz main');
    if (!/\$70,00/.test(carrito)) throw new Error('el carrito no dice el precio en dólares («$70,00»): ' + carrito.slice(0, 200));
    if (await p.locator('[data-tasa-info]').count() || SIN_DOLARES.test(carrito)) throw new Error('el carrito habla de una tasa o de bolívares: ' + carrito.slice(0, 300));
    await p.evaluate(() => RYM.carritoQuitar('SKU-MOT-0832'));
  });

  /* (antes, los Bs. con la tasa congelada al venderse: en dólares, una tasa
     en la configuración no mueve ni el pedido ni la tienda) */
  await prueba('el total de un pedido y los precios son en dólares: una tasa en la configuración no los cambia', async () => {
    await como('comprador');
    await abrir('tienda/pedido?id=RM-2026-00431');
    await esperar('#raiz aside');
    const antes = await texto('#raiz aside');
    await p.evaluate(() => { RYM.estado.config.tasa = 99; RYM._avisar('propio'); });
    await p.waitForTimeout(200);
    const despues = await texto('#raiz aside');
    if (antes !== despues) throw new Error('el total del pedido cambió con la tasa');
    if (!/Total \$144,00/.test(despues)) throw new Error('total inesperado (se esperaba «Total $144,00»): ' + despues.slice(0, 200));
    if (SIN_DOLARES.test(despues)) throw new Error('el pedido habla de una tasa o de bolívares: ' + despues.slice(0, 300));
    await abrir('tienda/producto?sku=SKU-TEC-0301');
    await p.evaluate(() => { RYM.estado.config.tasa = 99; RYM._avisar('propio'); });
    await p.waitForTimeout(200);
    const ficha = await texto('#raiz main');
    if (!/\$140,00/.test(ficha) || /13\.860/.test(ficha)) throw new Error('el precio de la tienda no es el de dólares («$140,00»): ' + ficha.slice(0, 200));
  });

  await prueba('conciliación sin «Conciliar todos»: cada pago se coteja', async () => {
    await como('finanzas');
    await abrir('admin/conciliacion');
    await p.waitForTimeout(400);
    if (await p.locator('[data-conciliar-todo]').count()) throw new Error('sigue el botón de conciliación masiva');
    if (/Conciliar todos/.test(await texto())) throw new Error('sigue el texto de conciliación masiva');
  });

  await pruebaSolo('local', 'sin servidor, lo nuevo avisa que necesita el servidor y lo de siempre sigue', async () => {
    await como('comprador');
    for (const ruta of ['tienda/pago', 'tienda/reembolsos', 'tienda/recibo?id=RM-2026-00431']) {
      await abrir(ruta);
      if (!(await p.locator('[data-requiere-servidor]').count())) throw new Error(ruta + ' no avisa');
    }
    await abrir('tienda/producto?sku=SKU-MOT-0832');
    await p.locator('[data-agregar]').click();
    await aviso('Agregado al carrito');
    await abrir('tienda/checkout');
    if (!(await p.locator('#chk-ref').count())) throw new Error('el checkout local cambió');
    /* (antes, la tasa de la demo: ahora, en dólares por Zelle o transferencia) */
    const metodos = await p.locator('[name=metodo]').evaluateAll((l) => l.map((i) => i.value));
    if (metodos.join() !== 'Zelle,Transferencia') throw new Error('el checkout local no ofrece Zelle y transferencia: ' + metodos.join(', '));
    const chk = await texto();
    if (/Pago Móvil/i.test(chk) || SIN_DOLARES.test(chk) || !/\$70,00/.test(chk)) throw new Error('el checkout local no está solo en dólares o ofrece Pago Móvil: ' + chk.slice(0, 300));
    await p.evaluate(() => RYM.carritoQuitar('SKU-MOT-0832'));
    await como('finanzas');
    for (const ruta of ['admin/finanzas', 'admin/reembolsos']) {
      await abrir(ruta);
      if (!/necesita el servidor/.test(await texto())) throw new Error(ruta + ' no avisa');
    }
    await abrir('admin/liquidaciones');
    if (!/Corridas pendientes/.test(await texto())) throw new Error('las liquidaciones locales cambiaron');
    await como('seller');
    await abrir('seller/finanzas');
    const fin = await texto();
    if (!/Tu dinero, pedido por pedido/.test(fin) || !/Liquidaciones/.test(fin) || !/Congelado/.test(fin)) throw new Error('las finanzas del seller cambiaron');
  });

  /* ================= Con el servidor ================= */
  let compra = null;
  /* (antes, el IGTF de las divisas que desaparecía con Pago Móvil y el retiro
     en una agencia de courier: en Rico y Más todo se paga en dólares desde
     fuera, sin recargos, y se lleva a la casa de la familia) */
  await pruebaSolo('remoto', 'checkout: un pago para dos comercios, una entrega por comercio, en dólares, sin recargos ni Pago Móvil y sin agencias', async () => {
    await como('comprador');
    await agregar(['SKU-TEC-0450', 'SKU-HOG-0110']);
    await abrir('tienda/checkout');
    await esperar('[data-continuar-pago]:not([disabled])');
    const grupos = await p.locator('[data-chk-grupo]').evaluateAll((l) => [...new Set(l.map((x) => x.getAttribute('data-chk-grupo')))]);
    if (grupos.length !== 2) throw new Error('se esperaban las entregas de 2 comercios: ' + grupos);
    const envios = await texto('[data-chk-envios]');
    if (!/Mercado Familiar/.test(envios) || !/Limpieza y Hogar La Ceiba/.test(envios)) throw new Error('entregas inesperadas: ' + envios);
    /* solo lo que funciona: a domicilio, sin la opción apagada de retirar */
    if (await p.locator('[data-retiro-proximamente]').count() || !/Entrega a domicilio/.test(await texto('[data-tipo-entrega]'))) {
      throw new Error('la entrega debería decir solo «Entrega a domicilio», sin «Retirar pedido · Próximamente»');
    }
    if (await p.locator('[name=dir][value=__agencia__]').count() || /agencia|Zoom|MRW|Tealca/i.test(await texto('[data-checkout-v2]'))) throw new Error('el checkout ofrece retirar en una agencia de courier');
    let r = await texto('[data-chk-resumen]');
    if (!/Envío \(2 entregas\)/.test(r) || /IGTF|Recargo|IVA/.test(r) || SIN_DOLARES.test(r)) throw new Error('desglose inesperado: ' + r);
    await p.locator('[data-continuar-pago]').click();
    await p.waitForURL(/#pago/, { timeout: 10000 });
    await esperar('[name=metodo]');
    const metodos = await p.locator('[name=metodo]').evaluateAll((l) => l.map((i) => i.value));
    if (!metodos.includes('zelle') || !metodos.includes('transferencia')) throw new Error('faltan Zelle o la transferencia: ' + metodos.join(', '));
    if (metodos.includes('pago_movil') || /Pago Móvil/i.test(await texto('[data-chk-metodos]')) || SIN_DOLARES.test(await texto('[data-chk-metodos]'))) {
      throw new Error('se ofrece Pago Móvil o un método en bolívares: ' + metodos.join(', '));
    }
    /* solo los métodos activados (los demás se encienden en Backoffice → Métodos de pago) */
    if (await p.locator('[data-metodo-proximamente]').count()) throw new Error('se ofrece un método de pago apagado');
    const totales = {};
    for (const m of ['zelle', 'transferencia']) {
      await elegirMetodo(m);
      r = await texto('[data-chk-resumen]');
      if (/IGTF|Recargo/.test(r) || SIN_DOLARES.test(r)) throw new Error('con ' + m + ' el resumen tiene un recargo o bolívares: ' + r);
      if (/recargo/i.test(await texto('[data-metodo="' + m + '"] [data-metodo-detalle]'))) throw new Error(m + ' suma un recargo');
      totales[m] = await texto('[data-chk-resumen] [data-total-bs]');
      if (!/^\$\d{1,3}(\.\d{3})*,\d{2}$/.test(totales[m])) throw new Error('el total no está en dólares con coma decimal: ' + totales[m]);
    }
    if (totales.zelle !== totales.transferencia) throw new Error('el total cambia con el método: ' + JSON.stringify(totales));
    await elegirMetodo('zelle');
    await p.locator('[data-acepta-terminos]').check();
    await esperar('[data-confirmar]:not([disabled])');
    if (!(await texto('[data-confirmar]')).includes('Confirmar y pagar ' + totales.zelle)) throw new Error('el botón no dice el total: ' + await texto('[data-confirmar]'));
    await p.locator('[data-confirmar]').click();
    await p.waitForURL('**/confirmacion.html*', { timeout: 20000 });
    const u = new URL(p.url());
    compra = { pago: u.searchParams.get('pago'), pedidos: u.searchParams.get('ids').split(','), total: totales.zelle };
    if (!/^PAG-\d{4}-\d{5}$/.test(compra.pago) || compra.pedidos.length !== 2) throw new Error('confirmación inesperada: ' + p.url());
    await esperar('[data-monto-exacto]');
    if ((await texto('[data-monto-exacto]')) !== compra.total) throw new Error('el monto exacto no es el total: ' + await texto('[data-monto-exacto]') + ' / ' + compra.total);
    if (await p.locator('[data-pago][data-metodo="zelle"]').count() !== 1) throw new Error('el pago guiado no es por Zelle');
    if (!(await p.locator('[data-beneficiario-pendiente]').count())) throw new Error('no avisa que el beneficiario no está configurado');
    if (!(await p.locator('[data-cuenta-regresiva]').count())) throw new Error('falta la cuenta regresiva');
    if (!(await p.locator('[data-copiar]').count())) throw new Error('faltan los botones de copiar');
    const pg = await texto('[data-pago]');
    if (!compra.pedidos.every((id) => pg.includes(id))) throw new Error('el pago no lista sus pedidos');
  });

  await pruebaSolo('remoto', 'cupón inválido: se avisa y no deja confirmar', async () => {
    await como('comprador');
    await agregar(['SKU-MOT-0832']);
    await alPago();
    await p.locator('[data-acepta-terminos]').check();
    await esperar('[data-confirmar]:not([disabled])');
    await p.fill('#chk-cupon', 'noexiste');
    await p.locator('[data-aplicar-cupon]').click();
    await esperar('[data-chk-cupon]');
    if (!/no es válido/.test(await texto('[data-chk-cupon]'))) throw new Error('no avisa del cupón');
    if (!(await p.locator('[data-confirmar][disabled]').count())) throw new Error('deja confirmar con un cupón inválido');
    await p.locator('[data-quitar-cupon]').click();
    await esperar('[data-confirmar]:not([disabled])');
    await p.evaluate(() => RYM.carritoQuitar('SKU-MOT-0832'));
  });

  /* (antes, el reporte de Pago Móvil con banco, teléfono y cédula: ahora el
     de Zelle, con el correo y el titular de la cuenta) */
  await pruebaSolo('remoto', 'pago guiado: Finanzas pide corregir la referencia, el comprador la corrige y se concilia', async () => {
    await como('comprador');
    await abrir('tienda/pago?id=' + compra.pago);
    await reportar('ZL55500111');
    await esperar('[data-pago] >> text=Recibimos tu reporte');
    await como('finanzas');
    await abrir('admin/conciliacion');
    const fila = p.locator('#raiz tr', { hasText: compra.pago });
    await fila.first().waitFor({ timeout: 15000 });
    const reportado = await fila.first().innerText();
    if (!/ZL55500111/.test(reportado) || !reportado.includes(ZELLE.correo) || !reportado.includes(ZELLE.titular)) throw new Error('Finanzas no ve lo reportado: ' + reportado);
    await fila.locator('[data-corregir]').click();
    await p.fill('.rym-modal [data-motivo]', 'El código de Zelle no aparece en el banco');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Corrección pedida');
    await como('comprador');
    await abrir('tienda/pago?id=' + compra.pago);
    await esperar('[data-correccion]');
    if (!/no aparece en el banco/.test(await texto('[data-correccion]'))) throw new Error('el comprador no ve el motivo');
    await reportar('ZL55500222');
    await conciliar(compra.pago);
    await como('comprador');
    await abrir('tienda/pago?id=' + compra.pago);
    await esperar('[data-pago] >> text=Pago verificado');
    await abrir('tienda/pedido?id=' + compra.pedidos[0]);
    /* el comprador ve «Pago confirmado» (para el comercio, «Por aceptar») */
    if (!/Pago confirmado/.test(await texto('#raiz h1'))) throw new Error('el pedido no pasó al comercio: ' + (await texto('#raiz h1')));
    if (!(await p.locator('[data-pago-pedido] a[href*="recibo.html"]').count())) throw new Error('falta el recibo en el pedido');
  }, /status of 4\d\d/);

  /* (antes, un reembolso por Pago Móvil: ahora por Zelle, y Pago Móvil no se
     ofrece como destino) */
  await pruebaSolo('remoto', 'reembolsos: al cancelar lo pagado el comprador elige destino (Zelle o crédito, sin Pago Móvil); Finanzas lo envía o se acredita', async () => {
    await como('comprador');
    for (const id of compra.pedidos) {
      await abrir('tienda/pedido?id=' + id);
      await p.locator('[data-cancelar]').click();
      await p.locator('.rym-modal [data-ok]').click();
      await aviso('Pedido cancelado');
    }
    await abrir('tienda/reembolsos');
    await esperar('[data-reembolso]');
    const tarjetas = p.locator('[data-reembolso]');
    if (await tarjetas.count() < 2) throw new Error('se esperaban 2 reembolsos');
    for (const f of await p.locator('[data-destino-form]').all()) {
      const destinos = await f.locator('input[type=radio]').evaluateAll((l) => l.map((i) => i.value));
      if (destinos.join() !== 'zelle,credito' || /Pago Móvil/i.test(await f.innerText()) || await f.locator('[data-c=telefono], [data-c=cedula], select[data-c=banco]').count()) {
        throw new Error('el destino del reembolso no es solo Zelle o crédito: ' + destinos.join(', '));
      }
    }
    /* el primero, a crédito en Rico y Más */
    const r1 = tarjetas.nth(0);
    await r1.locator('input[value=credito]').check();
    await r1.locator('[data-guardar-destino]').click();
    await aviso('Crédito acreditado');
    await p.waitForFunction(() => /\$[1-9]/.test((document.querySelector('[data-saldo-credito]') || {}).innerText || ''), null, { timeout: 15000 });
    /* el otro, por Zelle */
    const r2 = p.locator('[data-reembolso]:has([data-guardar-destino])').first();
    const idR2 = await r2.getAttribute('data-reembolso');
    await r2.locator('input[value=zelle]').check();
    await r2.locator('[data-campos="zelle"] input[data-c=correo]').fill(ZELLE.correo);
    await r2.locator('[data-campos="zelle"] input[data-c=titular]').fill(ZELLE.titular);
    await r2.locator('[data-guardar-destino]').click();
    await aviso('Destino guardado');
    await como('finanzas');
    await abrir('admin/reembolsos');
    const caso = p.locator('[data-reembolso="' + idR2 + '"]');
    await caso.waitFor({ timeout: 15000 });
    if (!(await caso.innerText()).includes('Zelle · ' + ZELLE.correo)) throw new Error('Finanzas no ve el destino por Zelle: ' + await caso.innerText());
    await caso.locator('[data-reemb=tomar]').click();
    await aviso('Reembolso en proceso');
    await p.locator('[data-reembolso="' + idR2 + '"] [data-reemb=enviar]').click();
    await p.fill('.rym-modal [data-referencia]', 'ZL-REEMB-889900');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Reembolso enviado');
    await como('comprador');
    await abrir('tienda/reembolsos');
    await esperar('[data-reembolso]');
    const tx = await texto('#raiz main');
    if (!/ZL-REEMB-889900/.test(tx)) throw new Error('el comprador no ve el envío');
    /* el crédito se ofrece en el checkout (en el paso del pago) */
    await agregar(['SKU-MOT-0832']);
    await alPago();
    await esperar('[name=usar-credito]');
    await p.locator('[name=usar-credito]').check();
    await p.waitForFunction(() => /Crédito en Rico y Más/.test(document.querySelector('[data-chk-resumen]').innerText), null, { timeout: 15000 });
    await p.evaluate(() => RYM.carritoQuitar('SKU-MOT-0832'));
  });

  /* (antes, un estado de cuenta de Banesco en bolívares con un Pago Móvil:
     ahora el CSV de Zelle del banco en EE. UU., en dólares con punto decimal
     y fechas MM/DD/YYYY) */
  await pruebaSolo('remoto', 'estado de cuenta de Zelle: el CSV concilia el pago y lo demás va a excepciones', async () => {
    await como('comprador');
    const c = await comprar(['SKU-HOG-0234'], 'zelle');
    await esperar('[data-monto-exacto]');
    const montoTxt = await texto('[data-monto-exacto]');
    const monto = aNumero(montoTxt).toFixed(2);   /* «$85,00» → «85.00», como lo escribe el banco */
    await reportar('ZL0123456789');
    await como('finanzas');
    await abrir('admin/conciliacion?tab=banco');
    await esperar('[data-aviso-prueba]');
    if (!/cuenta real del equipo/.test(await texto('[data-aviso-prueba]'))) throw new Error('la cuenta de prueba no ve el aviso');
    if (!BD) return;   /* sin una cuenta real no se puede importar (lo de arriba basta) */
    psql(`insert into rym.usuarios (email, clave_hash, nombre, rol)
          values ('${REAL_FIN.email}', extensions.crypt('${REAL_FIN.clave}', extensions.gen_salt('bf', 4)), 'Finanzas E2E', 'finanzas')
          on conflict (email) do update set rol = 'finanzas', seller_id = null, activo = true, clave_hash = excluded.clave_hash;
          delete from rym.intentos_seguridad where tipo = '2fa' and clave = (select id::text from rym.usuarios where email = '${REAL_FIN.email}');
          delete from rym.usuarios_2fa where usuario_id = (select id from rym.usuarios where email = '${REAL_FIN.email}');
          insert into rym.usuarios_2fa (usuario_id, secreto, activo, activado)
          select id, rym_privado.cifrar_2fa(decode('${REAL_FIN_HEX}', 'hex')), true, now() from rym.usuarios where email = '${REAL_FIN.email}'`);
    await loginReal(REAL_FIN.email, REAL_FIN.clave, REAL_FIN_TOTP);
    /* la sesión nace elevada (el acceso pidió el código); se le quita para ver
       que la acción pide el código y se repite sola (RYM.api, integración) */
    psql(`update rym.sesiones set elevada_hasta = null where usuario_id = (select id from rym.usuarios where email = '${REAL_FIN.email}')`);
    await abrir('admin/conciliacion?tab=banco');
    await esperar('#imp-banco');
    if (await p.locator('[data-aviso-prueba]').count()) throw new Error('la cuenta real ve el aviso de las cuentas de prueba');
    const bancos = await p.locator('#imp-banco option').evaluateAll((l) => l.map((o) => o.textContent).join(' | '));
    if (/Banesco|Mercantil|Provincial|Banco de Venezuela|bol[ií]var/i.test(bancos)) throw new Error('se ofrecen estados de cuenta de bancos de Venezuela: ' + bancos);
    await p.selectOption('#imp-banco', 'zelle');
    await p.waitForTimeout(300);
    await esperar('#imp-archivo');
    const csv = 'Date,Description,Amount,Confirmation\n' +
      hoy() + ',Zelle payment from MARIA GONZALEZ,' + monto + ',ZL0123456789\n' +
      hoy() + ',Zelle payment from OTRO NEGOCIO,1234.00,ZL77665544\n' +
      hoy() + ',MONTHLY SERVICE FEE,-12.50,\n';
    await p.setInputFiles('#imp-archivo', { name: 'zelle-diciembre.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
    await esperar('[data-importar]');
    const previa = await texto('[data-vista-previa]');
    if (!/3 movimientos leídos/.test(previa)) throw new Error('vista previa: ' + previa);
    if (!previa.includes(montoTxt)) throw new Error('la vista previa no muestra el monto en dólares (' + montoTxt + '): ' + previa);
    await p.locator('[data-importar]').click();
    /* sin sesión elevada, el servidor responde RMELV: se pide el código
       (el del intervalo siguiente: el del acceso ya se usó) y se repite */
    await esperar('.rym-modal [data-codigo]');
    await p.fill('.rym-modal [data-codigo]', C2.totp(REAL_FIN_TOTP, 1));
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Estado de cuenta importado');
    const toast = await texto('.rym-toast');
    if (!/1 conciliados/.test(toast) || !/1 excepciones/.test(toast)) throw new Error('cruce inesperado: ' + toast);
    const exc = p.locator('#raiz tr', { hasText: 'ZL77665544' });
    await exc.first().waitFor({ timeout: 15000 });
    if (!/No identificado/.test(await exc.innerText())) throw new Error('la excepción no dice su motivo');
    await exc.locator('[data-mov-ignorar]').click();
    await p.fill('.rym-modal [data-motivo]', 'Zelle de otro negocio');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Movimiento ignorado');
    /* el mismo archivo otra vez: nada nuevo */
    await p.setInputFiles('#imp-archivo', { name: 'zelle-diciembre.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
    await esperar('[data-importar]');
    await p.locator('[data-importar]').click();
    await aviso('ya importados');
    await como('comprador');
    await abrir('tienda/pago?id=' + c.pago);
    await esperar('[data-pago] >> text=Pago verificado');
  }, /status of 400/);   /* el RMELV que pide el código (sesión elevada) */

  /* (antes, la cuenta vigente y el lote en Banesco, 0134: ahora la cuenta
     ACH en EE. UU. de la demo, 0101) */
  await pruebaSolo('remoto', 'liquidación: preparada por Finanzas, aprobada por otra persona y pagada a la cuenta verificada', async () => {
    await como('seller');
    await abrir('seller/finanzas');
    await esperar('[data-cuenta-vigente]');
    if (!/Cuenta en EE\. UU\. \(ACH\)/.test(await texto('[data-cuenta-vigente]'))) throw new Error('falta la cuenta vigente: ' + await texto('[data-cuenta-vigente]'));
    await como('finanzas');
    await abrir('admin/liquidaciones');
    const card = p.locator('[data-corrida-seller="SEL-014"]');
    await card.waitFor({ timeout: 15000 });
    if (!/10 %/.test(await card.innerText())) throw new Error('falta la comisión guardada');
    if (SIN_DOLARES.test(await card.innerText())) throw new Error('la corrida no está en dólares: ' + await card.innerText());
    await card.locator('[data-liquidar]').click();
    if (await p.locator('.rym-modal [data-codigo]').count()) throw new Error('con el servidor se pide el código de la demo, que el servidor no comprueba');
    if (!/sesión elevada/.test(await texto('.rym-modal'))) throw new Error('la confirmación no dice lo que comprueba el servidor');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('preparada');
    const curso = p.locator('[data-liquidacion]').first();
    await curso.waitFor({ timeout: 15000 });
    if (await curso.locator('[data-aprobar-liq]').count()) throw new Error('quien preparó puede aprobar');
    await como('superadmin');
    await abrir('admin/liquidaciones');
    await esperar('[data-aprobar-liq]');
    await p.locator('[data-aprobar-liq]').first().click();
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('aprobada');
    /* el lote para el banco */
    await esperar('[data-exportar-lote]');
    const [lote] = await Promise.all([p.waitForEvent('download'), p.locator('[data-exportar-lote]').click()]);
    const contenido = fs.readFileSync(await lote.path(), 'utf8');
    if (!/^﻿Liquidación;Comercio/.test(contenido) || !/0101 Cuenta en EE\. UU\. \(ACH\)/.test(contenido) || !/CUENTA FICTICIA DE LA DEMO/.test(contenido)) throw new Error('lote inesperado: ' + contenido.slice(0, 300));
    if (/Pago Móvil|Pago por teléfono/.test(contenido)) throw new Error('el lote paga por teléfono: ' + contenido.slice(0, 300));
    await p.locator('[data-pagar-liq]').first().click();
    await p.fill('.rym-modal [data-referencia]', 'TRF-777123');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('pagada');
    await como('seller');
    await abrir('seller/finanzas');
    const tx = await texto();
    if (!/TRF-777123/.test(tx) || !/Pagada/.test(tx)) throw new Error('el seller no ve el pago de su liquidación');
    await esperar('[data-estado-cuenta]');
    if (!/Liquidación pagada/.test(await texto('[data-estado-cuenta]'))) throw new Error('el estado de cuenta no tiene la liquidación');
    const [edc] = await Promise.all([p.waitForEvent('download'), p.locator('[data-edc-csv]').click()]);
    if (!/^rym-estado-de-cuenta-SEL-014/.test(edc.suggestedFilename())) throw new Error('nombre del CSV: ' + edc.suggestedFilename());
  });

  /* (antes, una cuenta del Banco de Venezuela y la tasa del BCV cargada a
     mano: ahora una cuenta de BANDEC, sin Pago Móvil, y no hay tasa) */
  await pruebaSolo('remoto', 'cuenta de liquidación: solo cuenta bancaria (Cuba o ACH), la de prueba no tiene sesión elevada; y en dólares no hay tasa que cargar', async () => {
    await como('seller');
    await abrir('seller/finanzas');
    await esperar('[data-cuenta-vigente]');
    await p.locator('summary', { hasText: 'Cambiar la cuenta' }).click();
    await esperar('[data-cuenta-form] #cl-banco');
    const form = p.locator('[data-cuenta-form]');
    if (await form.locator('#cl-telefono, [name=cl-tipo][value=pago_movil]').count() || /Pago Móvil|\bRIF\b|c[eé]dula/i.test(await form.innerText())) {
      throw new Error('la cuenta de liquidación ofrece Pago Móvil o pide datos de Venezuela');
    }
    const bancos = await p.locator('#cl-banco option').evaluateAll((l) => l.map((o) => o.value).filter(Boolean).sort());
    if (bancos.join() !== '0001,0002,0003,0101') throw new Error('bancos inesperados: ' + bancos.join(', '));
    await p.selectOption('#cl-banco', '0002');
    await p.fill('#cl-numero', '0599000000000123');
    await p.locator('[data-guardar-cuenta]').click();
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('No se registró la cuenta');
    if (!/cuentas de prueba/.test(await texto('.rym-toast'))) throw new Error('mensaje inesperado: ' + await texto('.rym-toast'));
    await como('finanzas');
    await abrir('admin/finanzas');
    await esperar('text=Cobrado en el período');
    if (await p.locator('[data-proponer-tasa], #ts-valor').count() || await p.locator('summary', { hasText: /tasa/i }).count()) throw new Error('el panel financiero ofrece cargar una tasa');
  }, /status of 4\d\d/);

  /* (antes, lo cobrado en bolívares con el IGTF de Zelle en el detalle:
     ahora, por transferencia y en dólares, sin recargos) */
  let transf = null;
  await pruebaSolo('remoto', 'el total del pedido es lo cobrado (en dólares, sin recargos) en el detalle, en «Mis pedidos» y en la sección de pago', async () => {
    await como('comprador');
    transf = await comprar(['SKU-MOT-0832'], 'transferencia');
    await abrir('tienda/pedido?id=' + transf.pedidos[0]);
    await esperar('[data-pago-pedido]');
    const aside = await texto('#detalle-pedido');
    const totalPago = (await texto('[data-pago-pedido]')).match(/Total del pedido\s*(\$[\d.,]+)/);
    const totalAside = aside.match(/Total\s*(\$[\d.,]+)/);
    if (!totalPago || !totalAside || totalPago[1] !== totalAside[1]) throw new Error('totales distintos: ' + (totalAside && totalAside[1]) + ' / ' + (totalPago && totalPago[1]));
    if (/IGTF|Recargo/.test(aside) || SIN_DOLARES.test(aside)) throw new Error('el detalle tiene un recargo o bolívares: ' + aside);
    const envio = aside.match(/Envío\s*(\$[\d.,]+)/);
    if (!envio || Math.abs(aNumero(totalAside[1]) - (70 + aNumero(envio[1]))) > 0.005) throw new Error('el total no es productos + envío: ' + aside);
    if (!/Transferencia/i.test(aside)) throw new Error('el detalle no dice el método de pago: ' + aside);
    await abrir('tienda/pedidos');
    const lista = await texto('#raiz');
    if (!lista.includes(totalPago[1])) throw new Error('«Mis pedidos» no muestra lo cobrado: ' + totalPago[1]);
  });

  /* (antes, el formulario pedía el banco de Venezuela de un Pago Móvil) */
  await pruebaSolo('remoto', 'transferencia bancaria: se reporta el banco de EE. UU. desde el que se envió (sin bancos de Venezuela) y Finanzas lo ve', async () => {
    await como('comprador');
    await abrir('tienda/pago?id=' + transf.pago);
    await esperar('[data-pago][data-metodo="transferencia"] #pg-ref');
    const problemas = [];
    const banco = p.locator('#pg-banco');
    const esLista = await banco.evaluate((e) => e.tagName === 'SELECT');
    if (esLista) {
      const ops = await banco.locator('option').evaluateAll((l) => l.map((o) => o.textContent).join(' | '));
      problemas.push('«Banco desde el que pagaste» es una lista de bancos de Venezuela (' + ops.slice(0, 120) + '…), y quien paga desde Miami no encuentra el suyo');
    }
    const etiquetaTitular = await texto('label[for=pg-titular]');
    if (/Zelle/.test(etiquetaTitular)) problemas.push('el titular de una transferencia se pide como «' + etiquetaTitular + '»');
    if (problemas.length) throw new Error(problemas.join('; ') + ' (formularioReporte en rym-mod-pagos-tienda.js usa P().opcionesBancos, los códigos de SUDEBAN, y la etiqueta de Zelle para cualquier método)');
    await p.fill('#pg-banco', 'Bank of America');
    await p.fill('#pg-titular', ZELLE.titular);
    await p.fill('#pg-ref', 'TRF-55504471');
    await p.locator('[data-reportar]').click();
    await aviso('Pago reportado');
    await como('finanzas');
    await abrir('admin/conciliacion');
    const fila = p.locator('#raiz tr', { hasText: transf.pago });
    await fila.first().waitFor({ timeout: 15000 });
    const reportado = await fila.first().innerText();
    if (!/TRF-55504471/.test(reportado) || !reportado.includes(ZELLE.titular) || !/Bank of America/.test(reportado)) throw new Error('Finanzas no ve lo reportado: ' + reportado);
  });

  await pruebaSolo('remoto', 'panel financiero: indicadores, libro mayor cuadrado y exportación CSV para Excel', async () => {
    await como('finanzas');
    await abrir('admin/finanzas');
    await esperar('text=Cobrado en el período');
    await esperar('text=Saldos por cuenta');
    if (!/· cuadra/.test(await texto())) throw new Error('el libro mayor no cuadra');
    const [d] = await Promise.all([p.waitForEvent('download'), p.locator('[data-exportar="pagos"]').click()]);
    if (!/^rym-pagos-\d{4}-\d{2}-\d{2}-a-\d{4}-\d{2}-\d{2}\.csv$/.test(d.suggestedFilename())) throw new Error('nombre: ' + d.suggestedFilename());
    const c = fs.readFileSync(await d.path(), 'utf8');
    if (!c.startsWith('\ufeffPago;Creado;Estado;Método;Moneda;Referencia')) throw new Error('CSV inesperado: ' + c.slice(0, 120));
    await aviso('Exportación lista');
  });

  /* (antes, el IVA del 16 % incluido de Venezuela: hoy el IVA es 0 % y no se
     desglosa; el aviso no puede remitir al SENIAT) */
  await pruebaSolo('remoto', 'recibo no fiscal en dólares (sin IVA ni IGTF) y neto del seller en su pedido', async () => {
    await como('comprador');
    await abrir('tienda/recibo?id=RM-2026-00431');
    await esperar('[data-aviso-no-fiscal]');
    const r = await texto('[data-imprimible]');
    if (!/no fiscal/.test(r) || !/Total USD\s*\$144,00/.test(r)) throw new Error('recibo inesperado: ' + r.slice(0, 300));
    if (/IVA \d|IGTF/.test(r) || SIN_DOLARES.test(r)) throw new Error('el recibo tiene IVA, IGTF o bolívares: ' + r.slice(0, 300));
    const avisoRecibo = await texto('[data-aviso-no-fiscal]');
    await como('seller');
    await abrir('seller/pedido?id=RM-2026-00431');
    await esperar('[data-neto-pedido]');
    if (!/Neto estimado/.test(await texto('[data-neto-pedido]'))) throw new Error('falta el neto del seller');
    if (/SENIAT/.test(avisoRecibo)) throw new Error('el aviso del recibo remite al SENIAT (Venezuela): «' + avisoRecibo + '» (rym_pedido_recibo)');
  });

  await t.resumen('pruebas de pagos y finanzas en verde.');
})();
