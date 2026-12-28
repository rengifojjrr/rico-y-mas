#!/usr/bin/env node
/**
 * Pruebas en navegador de la logística y operación (ola 1): la promesa de
 * entrega de la ficha, la configuración de envíos del comercio, la cola con
 * sus plazos, el despacho con guía y foto, las etiquetas y la hoja de
 * picking, el despacho por lotes, la solicitud de cancelación, lo que ve el
 * comprador y el Backoffice de Operaciones (semáforo, detalle 360, notas,
 * responsable, novedades y la configuración de envíos en solo lectura).
 *
 *   node tools/e2e-logistica.js [urlBase]          # mismas variables que verificar-beta.js
 *
 * En modo local comprueba que lo nuevo avisa que necesita el servidor y que
 * los flujos de siempre siguen ahí.
 */
const { spawnSync } = require('child_process');
const { iniciar } = require('./e2e-comun');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const CASA = 'd0000000-0000-4000-8000-000000000001';
const SEMILLA = 'RM-2026-00434';
/* Con RYM_PGDATABASE (solo en local) se mueven fechas por SQL para lo que
   depende del tiempo; sin ella esas pruebas se informan como omitidas. */
const BD = process.env.RYM_PGDATABASE || '';
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}

(async () => {
  const t = await iniciar();
  const { p, prueba, pruebaSolo, abrir, login, aviso } = t;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');

  const texto = async (sel) => (await p.locator(sel || '#raiz').first().innerText()).replace(/\s+/g, ' ');
  const esperar = (sel, opciones) => p.locator(sel).first().waitFor(Object.assign({ timeout: 15000 }, opciones || {}));
  async function subirFoto(contenedor) {
    await p.locator(contenedor + ' input[data-rym-archivo-input]').first().setInputFiles({ name: 'recibo.png', mimeType: 'image/png', buffer: PNG });
    await p.locator(contenedor + ' [data-rym-archivo-estado]', { hasText: 'Archivo listo' }).first().waitFor({ timeout: 15000 });
  }

  /* ================= Ambos modos ================= */
  await prueba('los menús suman «Envíos» al Seller Center y «Operaciones» y «Envíos y tarifas» al Backoffice', async () => {
    await login('seller');
    await abrir('seller/panel');
    if (!/Envíos/.test((await require('./e2e-comun').textoMenu(p)).replace(/\s+/g, ' '))) throw new Error('falta «Envíos» en el Seller Center');
    await login('ops');
    await abrir('admin/pedidos');
    const nav = (await require('./e2e-comun').textoMenu(p)).replace(/\s+/g, ' ');
    if (!/Operaciones/.test(nav) || !/Envíos y tarifas/.test(nav)) throw new Error('faltan entradas del Backoffice: ' + nav);
    await login('finanzas');
    await abrir('admin/conciliacion');
    if (/Envíos y tarifas/.test((await require('./e2e-comun').textoMenu(p)).replace(/\s+/g, ' '))) throw new Error('Finanzas ve la configuración de envíos');
  });

  /* En Cuba la ficha no dice desde dónde envía el comercio sino a qué
     municipio llega (la ubicación de la familia; sin elegirla, «El Capitolio»)
     y en cuántos días, sin prometer una fecha fija. */
  await prueba('la ficha ya no promete una fecha fija de entrega', async () => {
    await abrir('tienda/producto?sku=SKU-MOT-0832');
    await esperar('[data-rym-envio-promesa] [data-promesa-texto]');
    const caja = await texto('[data-entrega-ubicacion]');
    if (/Recíbelo el|Llega el \d/.test(caja)) throw new Error('sigue la fecha fija: ' + caja.slice(0, 200));
    /* sin ubicación elegida no se nombra un municipio: «El Capitolio» (pedido de Sandy, 11/12) */
    /* (el lugar se dice una vez, en la cabecera; la caja lo lleva solo para el lector de pantalla) */
    if (!/El Capitolio/.test(await texto('[data-ubicacion-cabecera]')) || /Plaza de la Revolución/.test(caja)) throw new Error('falta a dónde entrega: ' + caja.slice(0, 200));
    if (!/Llega a El Capitolio en \d+–\d+ días/.test(await texto('[data-promesa-texto]'))) throw new Error('falta el plazo en días: ' + caja.slice(0, 200));
  });

  /* ================= Modo local ================= */
  await pruebaSolo('local', 'en modo local lo nuevo avisa que necesita el servidor (ficha, envíos, Operaciones, 360, etiquetas)', async () => {
    await abrir('tienda/producto?sku=SKU-MOT-0832');
    /* sin servidor la ficha calcula con la tarifa plana de ejemplo y lo dice */
    await esperar('[data-rym-envio-promesa] [data-promesa-texto]');
    if (!/Tarifa de ejemplo/.test(await texto('[data-rym-envio-promesa]'))) throw new Error('la ficha no avisa que la tarifa es de ejemplo');
    await login('seller');
    for (const ruta of ['seller/envios', 'seller/imprimir?tipo=etiquetas&ids=' + SEMILLA]) {
      await abrir(ruta);
      if (!(await p.locator('[data-requiere-servidor]').count())) throw new Error(ruta + ' no avisa que necesita el servidor');
    }
    await login('ops');
    for (const ruta of ['admin/operaciones', 'admin/envios', 'admin/pedido?id=' + SEMILLA]) {
      await abrir(ruta);
      if (!(await p.locator('[data-requiere-servidor]').count())) throw new Error(ruta + ' no avisa que necesita el servidor');
    }
  });

  await pruebaSolo('local', 'en modo local la hoja de picking se arma con los pedidos del navegador y el despacho de siempre sigue', async () => {
    await login('seller');
    await abrir('seller/imprimir?tipo=picking&ids=' + SEMILLA);
    const hoja = await texto('[data-picking]');
    if (!/SKU-MOT-0777/.test(hoja) || !new RegExp(SEMILLA).test(hoja)) throw new Error('la hoja no trae el pedido: ' + hoja.slice(0, 160));
    await abrir('seller/pedido?id=' + SEMILLA);
    if (!(await p.locator('[data-aceptar]').count())) throw new Error('falta aceptar el pedido');
    if (!/necesitan el servidor de Rico y Más/.test(await texto('[data-acciones-seller]'))) throw new Error('no avisa lo que necesita el servidor');
    await login('comprador');
    await abrir('tienda/pedido?id=' + SEMILLA);
    if (!(await p.locator('[data-cancelar="directo"]').count())) throw new Error('el comprador no puede cancelar como antes');
  });

  /* ================= Con servidor ================= */
  /* En Cuba la promesa es al municipio de la familia (la ubicación de la
     cuenta): plazo y tarifa de la zona del servidor; otro municipio cambia
     la promesa y se recuerda; donde el comercio no llega, «No llega» y no se
     puede agregar. El comercio de la demo (SEL-014) llega a La Habana y
     Artemisa, no a Baracoa. */
  const elegirMunicipio = async (buscar, id) => {
    await p.locator('[data-entrega-ubicacion] [data-ubicacion-abrir]').first().click();
    await p.fill('.rym-modal #ub-buscar', buscar);
    await p.locator('.rym-modal [data-ub-municipio="' + id + '"]').click();
    await p.locator('.rym-modal').waitFor({ state: 'detached', timeout: 15000 });
  };
  /* si la promesa no cambia, el error dice qué quedó en la ficha */
  const esperarPromesa = async (sel, txt) => {
    try {
      await p.locator(sel, { hasText: txt }).waitFor({ timeout: 15000 });
    } catch (e) {
      const caja = await texto('[data-rym-envio-promesa]').catch(() => '(sin promesa)');
      throw new Error('la ficha no llegó a «' + txt + '»; muestra «' + caja + '»' +
        (/Calculando/.test(caja) ? ' (la promesa llegó con el selector abierto y la ficha no se repintó: error de la app, ver el informe)' : ''));
    }
  };
  await pruebaSolo('remoto', 'la ficha promete la entrega al municipio del comprador y a otro si lo elige (y lo recuerda); donde no llega, no se agrega', async () => {
    await login('comprador');
    try {
      await abrir('tienda/producto?sku=SKU-MOT-0832');
      await esperar('[data-promesa-texto]');
      const t1 = await texto('[data-promesa-texto]');
      if (!/Llega a (Plaza de la Revolución|El Capitolio) en \d+–\d+ días · envío \$\d+,\d{2}/.test(t1)) throw new Error('promesa inesperada: ' + t1);
      await elegirMunicipio('Artemisa', 'ART-artemisa');
      await esperarPromesa('[data-promesa-texto]', 'Llega a Artemisa en');
      const t2 = await texto('[data-promesa-texto]');
      if (t2.replace(/Artemisa/, '') === t1.replace(/Plaza de la Revolución|El Capitolio/, '')) throw new Error('Artemisa promete lo mismo que La Habana: ' + t2);
      await abrir('tienda/producto?sku=SKU-MOT-0832');
      await esperarPromesa('[data-promesa-texto]', 'Llega a Artemisa en');
      await elegirMunicipio('Baracoa', 'GTM-baracoa');
      await esperarPromesa('[data-rym-envio-promesa] [data-no-llega]', 'No llega a Baracoa');
      if (!(await p.locator('[data-agregar]').first().isDisabled())) throw new Error('se puede agregar al carrito lo que no llega a Baracoa');
    } finally {
      await p.evaluate(() => RYM.ubicacion.elegir('HAB-plaza-de-la-revolucion')).catch(() => {});
    }
  });

  await pruebaSolo('remoto', 'el seller configura sus envíos: el servidor valida y el modo vacaciones pausa la venta en la ficha', async () => {
    await login('seller');
    await abrir('seller/envios');
    await esperar('[data-form-envios]');
    await p.fill('[name=dias_preparacion]', '15');
    await p.locator('[data-guardar-envios]').click();
    await p.locator('[data-err-envios]', { hasText: 'de 1 a 10' }).waitFor({ timeout: 15000 });
    await p.fill('[name=dias_preparacion]', '1');
    await p.locator('[name=vacaciones]').check();
    await p.fill('[name=vacaciones_mensaje]', 'Volvemos el lunes con más inventario');
    await p.locator('[data-guardar-envios]').click();
    await aviso('Configuración guardada');
    await esperar('[data-vacaciones-activas]');
    await login('comprador');
    await abrir('tienda/producto?sku=SKU-MOT-0832');
    await esperar('[data-vacaciones]');
    if (!/Volvemos el lunes/.test(await texto('[data-vacaciones]'))) throw new Error('la ficha no muestra el mensaje del comercio');
    if (!(await p.locator('aside [data-agregar]').first().isDisabled())) throw new Error('se puede agregar al carrito con el comercio de vacaciones');
    await login('seller');
    await abrir('seller/envios');
    await esperar('[data-form-envios]');
    await p.locator('[name=vacaciones]').uncheck();
    await p.locator('[data-guardar-envios]').click();
    await aviso('Configuración guardada');
    await p.locator('[data-vacaciones-activas]').waitFor({ state: 'detached', timeout: 15000 });
  }, /status of 400/);

  await pruebaSolo('remoto', 'el delivery propio toma la provincia de origen; el retiro en tienda dice «Próximamente»; la ficha promete los días de preparación más los de la zona', async () => {
    await login('seller');
    await abrir('seller/envios');
    await esperar('[data-form-envios]');
    if (await p.locator('[name=couriers], [name=retiro_tienda], [name=cobro_destino]').count()) throw new Error('quedan couriers, cobro en destino o retiro en tienda de Tumbo');
    if (!/Próximamente/.test(await texto('[data-retiro-pronto]'))) throw new Error('el retiro en tienda no dice «Próximamente»');
    await p.locator('[data-agregar-delivery]').click();
    const fila = p.locator('[data-delivery-fila]').last();
    if ((await fila.locator('[data-d=estado]').inputValue()) !== 'La Habana') {
      const n = await fila.locator('[data-d=estado] option').count();
      throw new Error('el municipio nuevo no toma la provincia de origen' + (n ? '' : ' (la lista de provincias sale vacía: error de la app, ver el informe)'));
    }
    if (await fila.locator('[data-d=estado] option[value=""]').count()) throw new Error('el delivery se puede dejar sin provincia');
    await fila.locator('[data-quitar-delivery]').click();
    await p.locator('[data-guardar-envios]').click();
    await aviso('Configuración guardada');
    await login('comprador');
    await p.evaluate(() => localStorage.setItem('rym.ubicacion.v1', JSON.stringify({ id: 'HAB-plaza-de-la-revolucion', t: Date.now() })));
    await abrir('tienda/producto?sku=SKU-MOT-0832');
    await p.locator('[data-promesa-texto]', { hasText: 'Plaza de la Revolución' }).waitFor({ timeout: 15000 });
    const t1 = await texto('[data-promesa-texto]');
    if (!/Llega a Plaza de la Revolución en 2–4 días/.test(t1)) throw new Error('promesa inesperada (1 día de preparación + 1–3 de la zona): ' + t1);
  });

  await pruebaSolo('remoto', 'el operador ve la configuración de envíos sin poder cambiarla', async () => {
    await login('operador');
    await abrir('seller/envios');
    await esperar('[data-form-envios]');
    if (!/Solo el seller principal/.test(await texto())) throw new Error('falta el aviso de solo lectura');
    if (await p.locator('[data-guardar-envios]').count()) throw new Error('el operador tiene el botón de guardar');
    if (!(await p.locator('[name=origen_ciudad]').isDisabled())) throw new Error('los campos se pueden editar');
  });

  await pruebaSolo('remoto', 'la cola del seller muestra la cuenta regresiva para aceptar y las métricas de cumplimiento', async () => {
    await login('seller');
    await abrir('seller/pedidos');
    await esperar('[data-metricas-logistica]');
    const fila = p.locator('#raiz tr', { hasText: SEMILLA });
    await fila.locator('[data-limite]').waitFor({ timeout: 15000 });
    if (!/Acepta en \d/.test(await fila.innerText())) throw new Error('falta la cuenta regresiva: ' + await fila.innerText());
    await abrir('seller/panel');
    await esperar('[data-panel-logistica]');
  });

  await pruebaSolo('remoto', 'aceptar, marcar listo con la referencia de Rico y Más e imprimir la etiqueta 10×15 y la hoja de picking', async () => {
    await login('seller');
    await abrir('seller/pedido?id=' + SEMILLA);
    await esperar('[data-destinatario]');
    if (!/Marta Gómez Pérez/.test(await texto('[data-destinatario]'))) throw new Error('el seller no ve el destinatario del pedido activo');
    await p.locator('[data-aceptar]').click();
    await aviso('Pedido aceptado');
    await esperar('[data-pick]');
    for (const c of await p.locator('[data-pick]').all()) await c.check();
    await p.locator('[data-guia]').click();
    await aviso('Etiqueta RM-GUIA-');
    await esperar('[data-form-despacho]');
    await p.locator('#raiz', { hasText: /Referencia\s*RM-GUIA-\d+/ }).waitFor({ timeout: 15000 });
    await abrir('seller/imprimir?tipo=etiquetas&ids=' + SEMILLA);
    await esperar('[data-etiqueta="' + SEMILLA + '"]');
    const et = await texto('[data-etiqueta="' + SEMILLA + '"]');
    if (!/Marta Gómez Pérez/.test(et) || !/RM-GUIA-\d+/.test(et) || !/Mercado Familiar/.test(et)) throw new Error('etiqueta incompleta: ' + et.slice(0, 200));
    if (!(await p.locator('[data-etiqueta="' + SEMILLA + '"] svg').count())) throw new Error('la etiqueta no lleva el QR');
    await abrir('seller/imprimir?tipo=picking&ids=' + SEMILLA);
    if (!/SKU-MOT-0777/.test(await texto('[data-picking]'))) throw new Error('la hoja de picking no trae el artículo');
  });

  /* En Cuba no hay couriers con guía (MRW, Zoom…): el comercio entrega el
     paquete al reparto de Rico y Más con una referencia opcional que el
     servidor valida, y la foto del recibo. El comprador no ve una guía de
     courier: ve que va en camino, con quién y la referencia, y cuándo llega. */
  const REF_DESPACHO = 'RM-2000001';
  await pruebaSolo('remoto', 'el despacho al reparto de Rico y Más valida la referencia y guarda la foto del recibo; el comprador ve con quién va y la referencia', async () => {
    await login('seller');
    await abrir('seller/pedido?id=' + SEMILLA);
    await esperar('[data-form-despacho] [name=courier] option[value=rym]', { state: 'attached' });
    const opciones = await p.locator('[data-form-despacho] [name=courier] option').allInnerTexts();
    if (opciones.some((x) => /MRW|Zoom|Tealca|Liberty|Domesa/.test(x))) throw new Error('el despacho ofrece couriers de Tumbo: ' + opciones.join(', '));
    if ((await p.locator('[data-form-despacho] [name=courier]').inputValue()) !== 'rym') throw new Error('no propone el reparto de Rico y Más: ' + opciones.join(', '));
    await p.fill('[data-guia-numero]', '<script>');
    await p.locator('[data-form-despacho] [data-despachar]').click();
    await p.locator('[data-err-despacho]', { hasText: 'solo admite' }).waitFor({ timeout: 15000 });
    await p.fill('[data-guia-numero]', REF_DESPACHO.toLowerCase());
    await subirFoto('[data-form-despacho]');
    await p.locator('[data-form-despacho] [data-despachar]').click();
    await aviso('Entregado al courier');
    if (BD) {
      const r = psql(`select courier || ' ' || coalesce(guia, '-') || ' ' || (guia_foto is not null) from rym.envios where pedido_id = '${SEMILLA}'`);
      if (r !== 'rym ' + REF_DESPACHO + ' true') throw new Error('el despacho no guardó el reparto, la referencia en mayúsculas y la foto: ' + r);
    }
    await login('comprador');
    await abrir('tienda/pedido?id=' + SEMILLA);
    await esperar('[data-envio-comprador] [data-promesa]');
    const env = await texto('[data-envio-comprador]');
    if (/MRW|Zoom|Tealca|Rastreo en línea/.test(env)) throw new Error('el comprador ve couriers de Tumbo: ' + env);
    if (!/Llega entre el .+ y el .+, de 9:00 a 13:00/.test(env)) throw new Error('el comprador no ve cuándo llega: ' + env);
    if (!/Tu pedido está en camino/.test(await texto('#raiz main h1'))) throw new Error('el comprador no ve que va en camino');
    const linea = await texto('#raiz main');
    if (!new RegExp('referencia ' + REF_DESPACHO).test(linea)) throw new Error('el comprador no ve la referencia del despacho');
    await esperar('[data-no-llego-desde]');
    await abrir('tienda/pedidos');
    await p.locator('article', { hasText: SEMILLA }).locator('[data-envio-resumen]', { hasText: 'Llega entre el' }).waitFor({ timeout: 15000 });
    /* con quién va: el reparto de Rico y Más, no «el delivery del comercio» */
    if (!/en camino con el reparto de Rico y Más/i.test(linea)) {
      const ev = (linea.match(/Paquete en camino[^·]*/) || [''])[0];
      throw new Error('el comprador no ve que va con el reparto de Rico y Más (lee «' + ev.trim() + '»): error de la app en rym_privado.despachar_envio');
    }
  }, /status of 400/);

  await pruebaSolo('remoto', 'el comercio reporta una incidencia: Operaciones la ve en su semáforo y el comprador solo la novedad', async () => {
    await login('seller');
    await abrir('seller/pedido?id=' + SEMILLA);
    await esperar('[data-incidencia]');
    await p.locator('[data-incidencia]').click();
    await esperar('.rym-modal [name=tipo]');
    const tipos = await p.locator('.rym-modal [name=tipo] option').allInnerTexts();
    if (tipos.join() !== 'Dirección incorrecta') throw new Error('en camino solo cabe una dirección incorrecta: ' + tipos.join());
    await p.fill('.rym-modal [name=detalle]', 'El teléfono del destinatario no responde');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Incidencia reportada');
    await p.locator('[data-incidencias]', { hasText: 'no responde' }).waitFor({ timeout: 15000 });
    await login('ops');
    await abrir('admin/operaciones?bucket=incidencia');
    await p.locator('#raiz tr', { hasText: SEMILLA }).waitFor({ timeout: 15000 });
    await login('comprador');
    await abrir('tienda/pedido?id=' + SEMILLA);
    await p.locator('[data-novedades]', { hasText: 'Dirección incorrecta' }).waitFor({ timeout: 15000 });
    if (/no responde/.test(await texto())) throw new Error('el comprador ve el detalle interno');
  });

  let nuevo = null;
  await pruebaSolo('remoto', 'ya aceptado, el comprador pide cancelar y el comercio responde explicando por qué no', async () => {
    await login('comprador');
    /* se paga en dólares desde fuera (Zelle), no con Pago Móvil */
    nuevo = await p.evaluate(async (casa) => {
      try {
        await RYM.api('rym_carrito_poner', { p_sku: 'SKU-TEC-0450', p_cant: 1 });
        const r = await RYM.api('rym_crear_pedido', { p_envio_tipo: 'domicilio', p_direccion_id: casa, p_metodo: 'Zelle',
          p_ref: 'ZL-' + (100000 + Math.floor(Math.random() * 800000)), p_total_usd: null });
        return Array.isArray(r) ? r[0] : r;
      } catch (e) { return 'error: ' + ((e && (e.error || e.message)) || JSON.stringify(e)); }
    }, CASA);
    if (!/^RM-\d{4}-\d{5}$/.test(String(nuevo))) throw new Error('no se creó el pedido: ' + nuevo);
    await login('finanzas');
    await p.evaluate((id) => RYM.api('rym_conciliar_pago', { p_id: id }), nuevo);
    await login('operador');
    await p.evaluate((id) => RYM.api('rym_aceptar_pedido', { p_id: id }), nuevo);
    await login('comprador');
    await abrir('tienda/pedido?id=' + nuevo);
    await esperar('[data-cancelar="solicitud"]');
    await p.locator('[data-cancelar="solicitud"]').click();
    await p.waitForSelector('.rym-modal [data-ok]');
    await p.fill('.rym-modal [data-motivo]', 'Lo conseguí más cerca de mi casa');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Solicitud enviada');
    await esperar('[data-solicitud]');
    await login('seller');
    await abrir('seller/pedidos?estado=preparando');
    await esperar('[data-aviso-solicitudes]');
    await abrir('seller/pedido?id=' + nuevo);
    await esperar('[data-solicitud-seller]');
    if (!/más cerca de mi casa/.test(await texto('[data-solicitud-seller]'))) throw new Error('el comercio no ve el motivo');
    await p.locator('[data-solicitud="0"]').click();
    await p.locator('.rym-modal [data-ok]').click();
    await p.locator('.rym-modal [data-modal-error]', { hasText: 'por qué' }).waitFor({ timeout: 5000 });
    await p.fill('.rym-modal [name=nota]', 'Ya está empacado y sale hoy con el reparto de Rico y Más');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Respuesta enviada');
    await p.locator('[data-solicitud-seller]').waitFor({ state: 'detached', timeout: 15000 });
  });

  /* el lote sale con el reparto de Rico y Más y la referencia de cada paquete */
  const REF_LOTE = 'RM-LOTE-3000001';
  await pruebaSolo('remoto', 'el despacho por lotes registra la referencia de cada paquete con el reparto de Rico y Más', async () => {
    if (!nuevo) throw new Error('falta el pedido de la prueba anterior');
    await login('seller');
    await abrir('seller/pedido?id=' + nuevo);
    await esperar('[data-pick]');
    for (const c of await p.locator('[data-pick]').all()) await c.check();
    await p.locator('[data-guia]').click();
    await aviso('Etiqueta');
    await abrir('seller/pedidos?estado=listo');
    await esperar('[data-sel="' + nuevo + '"]');
    if (!(await p.locator('[data-lote-despachar]').isDisabled())) throw new Error('el lote se puede despachar sin elegir pedidos');
    await p.locator('[data-sel="' + nuevo + '"]').check();
    await p.locator('[data-lote-despachar]').click();
    const fila = '.rym-modal [data-lote-fila="' + nuevo + '"]';
    await esperar(fila);
    const cour = p.locator(fila + ' [data-lote-courier]');
    const opciones = await cour.locator('option').allInnerTexts();
    if (opciones.some((x) => /MRW|Zoom|Tealca|Liberty|Domesa/.test(x)) || (await cour.inputValue()) !== 'rym') {
      throw new Error('el lote propone couriers de Tumbo (' + opciones.join(', ') + ', elegido «' + (await cour.inputValue()) +
        '») en vez del reparto de Rico y Más: error de la app (referencias de envío sin cargar)');
    }
    await p.fill(fila + ' [data-lote-guia]', REF_LOTE);
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Lote despachado');
    await login('comprador');
    await abrir('tienda/pedido?id=' + nuevo);
    await p.locator('#raiz main', { hasText: 'referencia ' + REF_LOTE }).waitFor({ timeout: 15000 });
    if (!/Tu pedido está en camino/.test(await texto('#raiz main h1'))) throw new Error('el comprador no ve que va en camino');
  });

  await pruebaSolo('remoto', 'Operaciones ve el semáforo de SLA, filtra por caso y corre la revisión a pedido (y el panel ejecutivo lo resume)', async () => {
    await login('superadmin');
    await abrir('admin/panel');
    await esperar('[data-panel-operaciones]');
    await login('ops');
    await abrir('admin/operaciones');
    await esperar('[data-semaforo]');
    if ((await p.locator('[data-semaforo] [data-bucket]').count()) !== 9) throw new Error('el semáforo no tiene los 9 casos');
    if (!/bucket=sin_novedad/.test(await p.locator('[data-bucket="sin_novedad"]').getAttribute('href'))) throw new Error('el caso no filtra el panel');
    await abrir('admin/operaciones?bucket=sin_novedad');
    await esperar('[data-semaforo] [data-bucket="sin_novedad"].border-secondary');
    await p.waitForTimeout(300);
    await p.locator('[data-sla]').click();
    await p.locator('.rym-toast', { hasText: /Revisión de SLA hecha|La revisión acaba de correr/ }).first().waitFor({ timeout: 15000 });
  });

  await pruebaSolo('remoto', 'el detalle 360: destinatario, nota interna en la línea de tiempo, responsable y novedad del courier', async () => {
    await login('ops');
    await abrir('admin/pedido?id=' + SEMILLA);
    await esperar('[data-linea-360]');
    if (!/Marta Gómez Pérez/.test(await texto('[data-destinatario]'))) throw new Error('Operaciones no ve el destinatario del pedido activo');
    await p.fill('[data-nota] [name=texto]', 'Llamé al repartidor: confirma la entrega para mañana');
    await p.locator('[data-nota] button[type=submit]').click();
    await aviso('Nota guardada');
    await p.locator('[data-notas]', { hasText: 'confirma la entrega' }).waitFor({ timeout: 15000 });
    const linea = await texto('[data-linea-360]');
    if (!/confirma la entrega/.test(linea) || !/interno/.test(linea)) throw new Error('la nota no está en la línea de tiempo como interna');
    const mio = await p.evaluate(() => {
      const o = Array.prototype.find.call(document.querySelectorAll('[data-responsable] option'), (x) => /\(tú\)/.test(x.textContent));
      return o ? o.value : null;
    });
    if (!mio) throw new Error('no aparece la persona entre los responsables');
    await p.selectOption('[data-responsable]', mio);
    await aviso('Responsable actualizado');
    await p.locator('[data-360="novedad"]').click();
    await esperar('.rym-modal [data-tipo-novedad]');
    await p.fill('.rym-modal [name=detalle]', 'El repartidor reporta lluvias en la ruta');
    await p.fill('.rym-modal [name=dias]', '2');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Novedad registrada');
    await login('comprador');
    await abrir('tienda/pedido?id=' + SEMILLA);
    await p.locator('[data-novedades]', { hasText: 'Retraso del courier' }).waitFor({ timeout: 15000 });
    const vista = await texto();
    if (/confirma la entrega/.test(vista) || /lluvias en la ruta/.test(vista)) throw new Error('el comprador ve lo interno');
  });

  /* En Cuba las tarifas son las zonas de entrega (las de la semilla, «ejemplo»)
     y el único reparto es el de Rico y Más: sin couriers, rastreo ni tarifas
     de Tumbo. */
  await pruebaSolo('remoto', 'Envíos y tarifas: una cuenta de prueba solo lee (zonas de Cuba de ejemplo, el reparto de Rico y Más, sin couriers ni oficinas inventadas)', async () => {
    await login('ops');
    await abrir('admin/envios');
    await esperar('[data-solo-lectura]');
    await esperar('[data-zonas]');
    const zonas = await texto('[data-zonas]');
    if (!/La Habana · Regular/.test(zonas) || !/ejemplo/.test(zonas)) throw new Error('las zonas de Cuba no figuran como de ejemplo: ' + zonas.slice(0, 200));
    if (!(await p.locator('[data-editar-zona]').first().isDisabled())) throw new Error('se puede editar una zona');
    if (await p.locator('[data-editar-zona=""]').count()) throw new Error('una cuenta de prueba puede agregar zonas');
    await abrir('admin/envios?tab=couriers');
    await esperar('[data-editar-courier="rym"]');
    const cour = await texto('#raiz main');
    if (!/Reparto Rico y Más/.test(cour)) throw new Error('no figura el reparto de Rico y Más');
    if (/MRW|Zoom|Tealca|Liberty|Domesa/.test(cour)) throw new Error('figuran couriers de Tumbo');
    if (!(await p.locator('[data-editar-courier="rym"]').isDisabled())) throw new Error('se puede editar el reparto');
    await abrir('admin/envios?tab=tarifas');
    await esperar('[data-filtro-tarifas]');
    const tarifas = await p.locator('[data-filtro-tarifas] [name=courier] option').allInnerTexts();
    if (tarifas.some((x) => /MRW|Zoom|Tealca|Liberty|Domesa/.test(x))) throw new Error('las tarifas ofrecen couriers de Tumbo: ' + tarifas.join(', '));
    await abrir('admin/envios?tab=oficinas');
    if (!/Aún no hay oficinas/.test(await texto())) throw new Error('aparecen oficinas que nadie cargó');
    await abrir('admin/envios?tab=plazos');
    await esperar('[data-plazos]');
    if (!(await p.locator('[data-plazos] [name=aceptar_horas]').isDisabled())) throw new Error('los plazos se pueden editar');
  });

  await pruebaSolo('remoto', 'los pedidos del marketplace enlazan al detalle 360 y se filtran por la referencia del despacho', async () => {
    await login('ops');
    await abrir('admin/pedidos?q=' + REF_DESPACHO);
    await esperar('#raiz tr a[href*="admin/pedido.html?id=' + SEMILLA + '"]');
    if ((await p.locator('#raiz tbody tr').count()) !== 1) throw new Error('el filtro por referencia no deja solo el pedido');
  });

  const noLlego = 'con un reclamo «no llegó» abierto nadie confirma la entrega: el comprador no ve «Confirmar recepción» y Operaciones no confirma ni cancela por pérdida';
  if (BD || t.modo !== 'remoto') {
    await pruebaSolo('remoto', noLlego, async () => {
      psql(`update rym.envios set fecha_prometida = rym_privado.hoy() - 10 where pedido_id = 'RM-2026-00431'`);
      await login('comprador');
      await abrir('tienda/pedido?id=RM-2026-00431');
      await esperar('[data-no-llego]');
      await p.locator('[data-no-llego]').click();
      await p.fill('.rym-modal [name=descripcion]', 'El paquete no ha llegado y el rastreo no se mueve.');
      await p.locator('.rym-modal [data-ok]').click();
      await aviso('Reclamo DSP-');
      await esperar('[data-reclamo-abierto]');
      if (await p.locator('[data-recibir]').count()) throw new Error('el comprador puede confirmar la recepción con el reclamo abierto');
      await login('ops');
      await abrir('admin/pedido?id=RM-2026-00431');
      await esperar('[data-reclamo-360]');
      if (await p.locator('[data-360="confirmar"], [data-360="perdida"]').count()) throw new Error('el 360 ofrece confirmar o cancelar por pérdida con el reclamo abierto');
      await abrir('admin/pedidos?q=00431');
      await esperar('#raiz tbody tr a[href*="RM-2026-00431"]');
      if (await p.locator('[data-entregado="RM-2026-00431"]').count()) throw new Error('la lista ofrece confirmar la entrega con el reclamo abierto');
    });
  } else process.stdout.write('\x1b[33m– \x1b[0m' + noLlego + '\x1b[33m  (sin RYM_PGDATABASE)\x1b[0m\n');

  await pruebaSolo('remoto', 'la devolución: el comercio la registra recibida cuando el comprador la envía y el reembolso se habilita tras la inspección', async () => {
    await login('ops');
    const r = await p.evaluate(() => RYM.api('rym_resolver_disputa', { p_id: 'DSP-0098', p_decision: 'devolucion', p_nota: null }).then(() => 'ok', (e) => String(e && e.message || e)));
    if (r !== 'ok') throw new Error('no se resolvió la disputa: ' + r);
    await login('seller');
    await abrir('seller/pedido?id=RM-2026-00428');
    await esperar('[data-devolucion-espera]');
    if (await p.locator('[data-inspeccionar]').count()) throw new Error('el comercio puede registrar la devolución antes de que el comprador la envíe');
    await login('comprador');
    await abrir('tienda/pedido?id=RM-2026-00428');
    /* en Cuba la recoge el reparto de Rico y Más en la casa: no se elige
       courier, solo se registra la referencia que deja el repartidor */
    await esperar('[data-devolucion-guia]');
    if (await p.locator('[data-devolucion-guia] select[name=courier]').count()) throw new Error('la devolución pide elegir un courier');
    if ((await p.locator('[data-devolucion-guia] [name=courier]').inputValue()) !== 'rym') throw new Error('la devolución no sale con el reparto de Rico y Más');
    await p.fill('[data-devolucion-guia] [name=guia]', 'RM-DEV-4001');
    await p.locator('[data-devolucion-guia] button[type=submit]').click();
    await aviso('Guía registrada');
    await p.locator('[data-devolucion]', { hasText: 'Recogida por Reparto Rico y Más · referencia RM-DEV-4001' }).waitFor({ timeout: 15000 });
    await login('seller');
    await abrir('seller/pedido?id=RM-2026-00428');
    await esperar('[data-inspeccionar]');
    await p.locator('[data-inspeccionar]').click();
    await esperar('.rym-modal [name=resultado]');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Inspección registrada');
    await login('ops');
    await abrir('admin/pedido?id=RM-2026-00428');
    await esperar('[data-360="cerrar-si"]');
    if (await p.locator('[data-360="cerrar-no"]').count()) throw new Error('se puede cerrar como «no llegó» una devolución ya recibida');
    await p.locator('[data-360="cerrar-si"]').click();
    await p.waitForSelector('.rym-modal [data-ok]');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Devolución cerrada');
  });

  await pruebaSolo('remoto', 'en un pedido cerrado el comercio no ve la dirección ni el contacto del comprador', async () => {
    await login('seller');
    await abrir('seller/pedido?id=RM-2026-00415');
    await p.locator('#raiz', { hasText: 'Los datos de contacto se ocultan' }).waitFor({ timeout: 15000 });
    const vista = await texto();
    if (/Calle 23 #456|entre L y M|\+53 ?5 ?234 ?5678|5234 ?5678/.test(vista)) throw new Error('el comercio ve la dirección o el teléfono de un pedido cerrado');
  });

  await t.resumen('pruebas E2E de logística en verde.');
})();
