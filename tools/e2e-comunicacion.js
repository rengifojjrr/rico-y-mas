#!/usr/bin/env node
/**
 * Pruebas en navegador de la ola 2 de comunicación y confianza:
 *   · centro de ayuda (pie de la tienda, temas, documentos legales en
 *     borrador «pendiente de revisión legal») en los dos modos;
 *   · sin servidor, las páginas nuevas lo dicen (y el reclamo de siempre
 *     sigue: lo prueba verificar-beta.js);
 *   · con servidor: preguntas en la ficha y la bandeja del comercio, chat
 *     del pedido con datos ocultos, preferencias de aviso, caso de soporte
 *     de punta a punta, reclamo con expediente y reembolso parcial,
 *     denuncia y su cierre, la bandeja de mensajes salientes y, con
 *     RYM_PGDATABASE, la reseña verificada y el aviso de un documento legal
 *     nuevo por aceptar.
 *
 *   node tools/e2e-comunicacion.js [urlBase]      # mismas variables que verificar-beta.js
 */
const { spawnSync } = require('child_process');
const { iniciar } = require('./e2e-comun');

const BD = process.env.RYM_PGDATABASE || '';
const SKU = 'SKU-TEC-0450';
const CASA = 'd0000000-0000-4000-8000-000000000001';
const COMPRADOR = 'a0000000-0000-4000-8000-000000000001';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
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
async function sesionApi(email) {
  const r = await rpc('rym_acceder', { p_email: email, p_clave: 'demo1234' });
  if (!r.ok) throw new Error('acceso ' + email + ': ' + r.texto);
  return r.dato.sesion;
}

(async () => {
  const t = await iniciar();
  const { p, prueba, pruebaSolo, abrir, aviso } = t;
  /* (desde aquí, los accesos de las cuentas de prueba que haga esta suite se
     borran al final: el tope es de 60 por cuenta y red cada 15 minutos y lo
     comparten todas las suites) */
  const INICIO = BD && process.env.RYM_SUPABASE_URL && process.env.RYM_LOCAL !== '1' ? psql('select now()') : null;
  await t.reset();
  /* Entra con la cuenta del rol solo si no es la sesión actual. */
  async function login(rol) {
    const actual = await p.evaluate(() => { try { const s = RYM.sesion(); return s && s.rol; } catch (e) { return null; } }).catch(() => null);
    if (actual !== rol) await t.login(rol);
  }
  console.log('Modo de datos: ' + t.modo + '\n');
  const remoto = t.modo === 'remoto';
  const conBD = remoto && !!BD;
  const soloBD = (n, fn, permitir) => conBD ? prueba(n, fn, permitir)
    : process.stdout.write(t.amarillo('– ') + n + t.amarillo(remoto ? '  (sin RYM_PGDATABASE)' : '  (solo en modo remoto)') + '\n');
  const texto = async () => p.locator('#raiz').innerText();
  const esperarTexto = (re, ms) => p.waitForFunction((src) => new RegExp(src).test(document.querySelector('#raiz').innerText), re.source, { timeout: ms || 15000 });

  /* Sesiones de la API para preparar datos (solo con servidor) */
  const s = {};
  let refN = 500000 + Math.floor(Math.random() * 400000);
  /* (en Rico y Más se paga desde fuera en dólares: Zelle o transferencia;
     lo reparte el reparto propio, courier «rym») */
  async function pedidoPagado() {
    await rpc('rym_carrito_poner', { p_sesion: s.comprador, p_sku: SKU, p_cant: 1 });
    const r = await rpc('rym_crear_pedido', { p_sesion: s.comprador, p_envio_tipo: 'domicilio', p_direccion_id: CASA, p_metodo: 'Zelle', p_ref: 'ZL-' + (refN++), p_total_usd: null });
    if (!r.ok) throw new Error('pedido: ' + r.texto);
    const id = r.dato[0];
    const c = await rpc('rym_conciliar_pago', { p_sesion: s.finanzas, p_id: id });
    if (!c.ok) throw new Error('conciliar: ' + c.texto);
    return id;
  }
  async function pedidoEntregado() {
    const id = await pedidoPagado();
    await rpc('rym_aceptar_pedido', { p_sesion: s.operador, p_id: id });
    await rpc('rym_marcar_listo', { p_sesion: s.operador, p_id: id, p_peso: null });
    const d = await rpc('rym_despachar_guia', { p_sesion: s.operador, p_id: id, p_datos: { courier: 'rym', guia: 'RM-' + id.slice(-5) + '-' + (refN++ % 10000) } });
    const c = await rpc('rym_confirmar_entrega', { p_sesion: s.comprador, p_id: id });
    if (!d.ok || !c.ok) throw new Error('entrega: ' + d.texto + ' ' + c.texto);
    return id;
  }
  if (remoto) {
    s.comprador = await sesionApi('comprador@demo.ricoymas');
    s.finanzas = await sesionApi('finanzas@demo.ricoymas');
    s.operador = await sesionApi('operador@demo.ricoymas');
    s.ops = await sesionApi('operaciones@demo.ricoymas');
  }
  /* Sube un archivo con el selector de RYM.archivos que está dentro de `dentro`. */
  const subirEn = async (dentro, nombre) => {
    await p.setInputFiles(dentro + ' [data-rym-archivo-input]:not([capture])', { name: nombre, mimeType: 'image/png', buffer: PNG });
  };

  /* ================= Centro de ayuda (los dos modos) ================= */
  await prueba('el pie de la tienda lleva al centro de ayuda y a los documentos legales', async () => {
    await abrir('tienda/inicio');
    const enlaces = await p.locator('[data-pie-enlaces] a').allInnerTexts();
    for (const e of ['Centro de ayuda', 'Compra Protegida', 'Devoluciones', 'Términos y condiciones', 'Privacidad', 'Contacto']) {
      if (!enlaces.includes(e)) throw new Error('falta «' + e + '» en el pie: ' + enlaces.join(', '));
    }
    await p.locator('[data-pie-enlaces] a', { hasText: 'Centro de ayuda' }).click();
    await p.waitForSelector('[data-ayuda="inicio"]');
    if ((await p.locator('[data-tema]').count()) < 10) throw new Error('faltan temas en el centro de ayuda');
    await p.locator('[data-tema="compra-protegida"]').click();
    await p.waitForSelector('[data-ayuda="compra-protegida"] [data-borrador]');
    if (!/pendiente de revisión legal/.test(await texto())) throw new Error('sin la marca de borrador');
  });
  await prueba('los términos son un borrador con su versión; el visitante no tiene nada que aceptar', async () => {
    await abrir('ayuda/terminos');
    await p.waitForSelector('[data-legal-estado="terminos"]');
    const tx = await texto();
    if (!/Borrador · pendiente de revisión legal/.test(tx) || !/2026-10-beta/.test(tx)) throw new Error('sin borrador o sin versión');
    if (await p.locator('[data-aceptar-legal]').count()) throw new Error('un visitante no acepta documentos');
  });
  await prueba('contacto sin sesión pide iniciarla para abrir un caso', async () => {
    await abrir('ayuda/contacto');
    const tx = await texto();
    if (remoto ? !/inicia sesión/i.test(tx) : !/necesita el servidor/.test(tx)) throw new Error(tx.slice(0, 200));
  });

  await pruebaSolo('local', 'sin servidor, las páginas nuevas dicen que lo necesitan', async () => {
    await login('comprador');
    for (const r of ['tienda/notificaciones', 'tienda/resenas', 'tienda/soporte']) {
      await abrir(r);
      if (!(await p.locator('[data-requiere-servidor]').count())) throw new Error(r + ' no avisa que necesita el servidor');
    }
    await login('ops');
    for (const r of ['admin/mensajes', 'admin/soporte', 'admin/contenido']) {
      await abrir(r);
      if (!(await p.locator('[data-requiere-servidor]').count())) throw new Error(r + ' no avisa que necesita el servidor');
    }
  });

  /* ================= Preguntas en la ficha ================= */
  await pruebaSolo('remoto', 'el comprador pregunta en la ficha y el comercio responde desde su bandeja', async () => {
    await login('comprador');
    await abrir('tienda/producto?sku=' + SKU);
    await p.waitForSelector('[data-preguntar]');
    await p.fill('[data-preguntar] textarea', '¿Las toallas destiñen con el primer lavado?');
    await p.locator('[data-enviar-pregunta]').click();
    await aviso('Pregunta enviada');
    await login('seller');
    await abrir('seller/preguntas');
    await p.waitForSelector('[data-responder-pregunta]');
    const f = p.locator('[data-responder-pregunta]').first();
    await f.locator('textarea').fill('No destiñen: son de algodón con tinte reactivo.');
    await f.locator('[data-enviar-respuesta]').click();
    await aviso('Respuesta publicada');
    await login('comprador');
    await abrir('tienda/producto?sku=' + SKU);
    await esperarTexto(/algodón con tinte reactivo/);
  });
  /* (un móvil de Cuba: +53 y 8 cifras que empiezan por 5) */
  await pruebaSolo('remoto', 'una pregunta con un teléfono se rechaza (es pública)', async () => {
    await p.fill('[data-preguntar] textarea', '¿Me escribes al +53 5234-5678?');
    await p.locator('[data-enviar-pregunta]').click();
    await aviso('No se envió');
  }, /status of 400/);

  /* ================= Chat del pedido ================= */
  let P1 = null;
  await pruebaSolo('remoto', 'chat del pedido: el teléfono se oculta y el comercio lee el mensaje', async () => {
    P1 = await pedidoPagado();
    await login('comprador');
    await abrir('tienda/pedido?id=' + P1);
    await p.waitForSelector('[data-chat-form="' + P1 + '"]');
    await p.fill('[data-chat-form="' + P1 + '"] textarea', 'Hola, el móvil de mi mamá es +53 5234 5678 por si acaso');
    await p.locator('[data-chat-form="' + P1 + '"] [data-chat-enviar]').click();
    await aviso('Mensaje enviado con datos ocultos');
    await esperarTexto(/teléfono oculto/);
    await login('seller');
    await abrir('seller/pedido?id=' + P1);
    await p.waitForSelector('[data-chat-pedido="' + P1 + '"] [data-chat-msg]');
    const tx = await p.locator('[data-chat-pedido="' + P1 + '"]').innerText();
    if (/5234/.test(tx) || !/teléfono oculto/.test(tx)) throw new Error('el comercio vio el teléfono: ' + tx.slice(0, 200));
    await p.locator('[data-chat-form="' + P1 + '"] [data-chat-rapida]').first().click();
    await p.locator('[data-chat-form="' + P1 + '"] [data-chat-enviar]').click();
    await aviso('Mensaje enviado');
  });
  /* Como se escriben de verdad: el móvil de la familia en Cuba sin el +53 y
     el teléfono de quien compra en Miami sin el +1. */
  await pruebaSolo('remoto', 'un móvil de Cuba o un teléfono de Miami sin prefijo también se ocultan en el chat y no se publican en una pregunta', async () => {
    if (!P1) throw new Error('falta el pedido de la prueba del chat');
    const fallas = [];
    await login('comprador');
    await abrir('tienda/pedido?id=' + P1);
    await p.waitForSelector('[data-chat-form="' + P1 + '"]');
    await p.fill('[data-chat-form="' + P1 + '"] textarea', 'Mi mamá tiene el 5234 5678 y yo el (305) 555-0123');
    await p.locator('[data-chat-form="' + P1 + '"] [data-chat-enviar]').click();
    await aviso('Mensaje enviado');
    await esperarTexto(/Mi mamá tiene el/);
    const tx = await p.locator('[data-chat-pedido="' + P1 + '"]').innerText();
    if (/5234 5678/.test(tx)) fallas.push('el chat dejó a la vista el móvil cubano «5234 5678»');
    if (/555-0123/.test(tx)) fallas.push('el chat dejó a la vista el teléfono de Miami «(305) 555-0123»');
    await abrir('tienda/producto?sku=' + SKU);
    await p.waitForSelector('[data-preguntar]');
    await p.fill('[data-preguntar] textarea', '¿Me escribes al 5234-5678?');
    await p.locator('[data-enviar-pregunta]').click();
    const toast = p.locator('.rym-toast', { hasText: /No se envió|Pregunta enviada/ }).first();
    await toast.waitFor({ timeout: 15000 });
    if (!/No se envió/.test(await toast.innerText())) fallas.push('se publicó la pregunta pública con el móvil cubano «5234-5678»');
    if (fallas.length) throw new Error(fallas.join('; ') + ' (rym_privado.ocultar_contacto solo reconoce móviles de Venezuela, 04xx, o números con «+»)');
  }, /status of 400/);

  /* ================= Preferencias de aviso ================= */
  await pruebaSolo('remoto', 'el comprador apaga un aviso por correo y queda guardado; WhatsApp pide el teléfono', async () => {
    await login('comprador');
    await abrir('tienda/notificaciones');
    await p.waitForSelector('[data-form-avisos]');
    if (!/Agrega tu teléfono/.test(await p.locator('[data-bloque-whatsapp]').innerText())) throw new Error('sin el aviso del teléfono');
    const caja = p.locator('[data-aviso="chat_mensaje"][data-canal="correo"]');
    await caja.uncheck();
    await p.locator('[data-guardar-avisos]').click();
    await aviso('Preferencias guardadas');
    await abrir('tienda/notificaciones');
    await p.waitForSelector('[data-form-avisos]');
    if (await p.locator('[data-aviso="chat_mensaje"][data-canal="correo"]').isChecked()) throw new Error('la preferencia no quedó guardada');
    if (!(await p.locator('[data-aviso="pago_confirmado"][data-canal="whatsapp"]').isDisabled())) throw new Error('WhatsApp debería estar inactivo sin consentimiento');
  });

  /* ================= Soporte de punta a punta ================= */
  let TCK = null;
  await pruebaSolo('remoto', 'el comprador abre un caso desde Contacto y Operaciones responde con una macro', async () => {
    await login('comprador');
    await abrir('ayuda/contacto');
    await p.waitForSelector('[data-ticket-form]');
    await p.selectOption('[data-ticket-form] [name=categoria]', 'envio');
    await p.fill('[data-ticket-form] [name=asunto]', 'Consulta por el envío');
    await p.fill('[data-ticket-form] [name=texto]', 'Quisiera saber si el reparto de Rico y Más llega a Santiago de Cuba.');
    await p.locator('[data-enviar-ticket]').click();
    await p.waitForURL(/tienda\/soporte\.html\?id=TCK-/, { timeout: 15000 });
    TCK = new URL(p.url()).searchParams.get('id');
    await p.waitForSelector('[data-ticket-detalle="' + TCK + '"]');
    await login('ops');
    await abrir('admin/soporte');
    await p.waitForSelector('[data-ticket="' + TCK + '"]');
    await p.locator('[data-ticket="' + TCK + '"]').click();
    await p.waitForSelector('[data-ticket-responder="' + TCK + '"] [data-macro]');
    await p.selectOption('[data-ticket-responder="' + TCK + '"] [data-macro]', { label: 'Pedido en camino' });
    await p.locator('[data-ticket-responder="' + TCK + '"] [data-enviar-respuesta]').click();
    await aviso('Respuesta enviada');
    await login('comprador');
    await abrir('tienda/soporte?id=' + TCK);
    await esperarTexto(/Soporte Rico y Más/);
    await esperarTexto(/Esperando tu respuesta/);
  });

  /* ================= Reclamo con expediente ================= */
  let D1 = null, PD = null;
  await pruebaSolo('remoto', 'reclamo: el comprador lo abre y su expediente muestra el plazo del comercio', async () => {
    PD = await pedidoEntregado();
    await login('comprador');
    await abrir('tienda/reclamo?id=' + PD);
    await p.waitForSelector('[data-paso="1"]');
    await p.locator('input[name=motivo][value="Faltan piezas o accesorios"]').check();
    await p.fill('[data-desc]', 'Llegaron 3 toallas y el juego es de 4.');
    await p.locator('[data-enviar]').click();
    await p.waitForURL(/tienda\/pedido\.html/, { timeout: 15000 });
    await p.waitForSelector('[data-reclamo-expediente]');
    await p.locator('[data-ver-expediente]').click();
    await p.waitForSelector('[data-expediente] [data-plazo-seller]');
    D1 = await p.locator('[data-expediente]').getAttribute('data-expediente');
  });
  await pruebaSolo('remoto', 'el comercio escribe en el expediente y Operaciones resuelve con un reembolso parcial', async () => {
    await login('seller');
    await abrir('seller/disputas?id=' + D1);
    await p.waitForSelector('[data-mensaje-expediente="' + D1 + '"]');
    await p.fill('[data-mensaje-expediente="' + D1 + '"] textarea', 'Las 4 toallas iban dobladas juntas, adjuntamos la foto del empaque.');
    await p.locator('[data-enviar-expediente]').click();
    await aviso('Mensaje en el expediente');
    await login('ops');
    await abrir('admin/disputas?id=' + D1);
    await p.waitForSelector('[data-resolver-completo="' + D1 + '"]');
    await p.locator('[data-resolver-completo="' + D1 + '"]').click();
    await p.waitForSelector('.rym-velo [name=decision]');
    await p.selectOption('.rym-velo [name=decision]', 'reembolso_parcial');
    await p.fill('.rym-velo [name=monto]', '5');
    await p.fill('.rym-velo [name=nota]', 'Se reconoce la toalla faltante.');
    await p.locator('.rym-velo [data-ok]').click();
    await aviso('resuelta');
    await login('comprador');
    await abrir('tienda/reclamo?id=' + PD);
    await p.waitForSelector('[data-resolucion]');
    const tx = await p.locator('[data-resolucion]').innerText();
    if (!/reembolso parcial/i.test(tx) || !/\$5,00/.test(tx)) throw new Error('resolución (en dólares con coma decimal, «$5,00»): ' + tx);
    if (!(await p.locator('[data-apelar]').count())) throw new Error('falta el botón de apelar');
  });

  await pruebaSolo('remoto', 'el comprador apela el reembolso parcial con evidencia nueva y el comercio todavía puede apelar el suyo', async () => {
    await p.locator('[data-apelar]').click();
    await p.waitForSelector('.rym-velo [name=motivo]');
    await p.fill('.rym-velo [name=motivo]', 'Una toalla del juego cuesta más de 5 dólares: adjunto la factura.');
    await subirEn('.rym-velo', 'factura.png');
    await p.waitForSelector('.rym-velo [data-adjuntos-lista]', { timeout: 20000 });
    await p.locator('.rym-velo [data-ok]').click();
    await aviso('Apelación enviada');
    await p.waitForSelector('[data-apelacion] [data-apelacion-espera]');
    if (await p.locator('[data-apelar]').count()) throw new Error('el comprador puede apelar dos veces');
    await login('seller');
    await abrir('seller/disputas?id=' + D1);
    await p.waitForSelector('[data-apelar="' + D1 + '"]');
    if (!/La otra parte ya apeló/.test(await texto())) throw new Error('el comercio no ve que la otra parte apeló');
  });

  /* ================= Denuncia ================= */
  await pruebaSolo('remoto', 'el comprador reporta una publicación y Operaciones cierra la denuncia', async () => {
    await login('comprador');
    await abrir('tienda/producto?sku=' + SKU);
    await p.waitForSelector('[data-denunciar="producto"]');
    await p.locator('[data-denunciar="producto"]').click();
    await p.waitForSelector('.rym-velo [name=motivo]');
    await p.selectOption('.rym-velo [name=motivo]', 'precio');
    await p.locator('.rym-velo [data-ok]').click();
    await aviso('Reporte enviado');
    await login('ops');
    await abrir('admin/contenido');
    await p.waitForSelector('[data-pestana-contenido="denuncias"]');
    await p.locator('[data-pestana-contenido="denuncias"]').click();
    await p.waitForSelector('[data-denuncia] [data-cerrar-denuncia="no_procede"]');
    await p.locator('[data-denuncia] [data-cerrar-denuncia="no_procede"]').first().click();
    await p.waitForSelector('.rym-velo textarea, .rym-velo input[type=text]');
    await p.locator('.rym-velo textarea, .rym-velo input[type=text]').first().fill('El precio está dentro del mercado.');
    await p.locator('.rym-velo button', { hasText: 'Cerrar' }).last().click();
    await aviso('Denuncia cerrada');
  });

  /* ================= Devolución que paga Rico y Más: envío de vuelta ================= */
  await pruebaSolo('remoto', 'devolución que paga Rico y Más: el comprador reporta el envío de vuelta con el recibo y Operaciones lo revisa', async () => {
    const PV = await pedidoEntregado();
    const ab = await rpc('rym_abrir_disputa', { p_sesion: s.comprador, p_pedido: PV, p_motivo: 'Otro', p_descripcion: 'No me gustó el color que llegó.', p_evidencia: [] });
    const rs = await rpc('rym_disputa_resolver', { p_sesion: s.ops, p_id: ab.dato, p_datos: { decision: 'devolucion', paga: 'rym' } });
    if (!ab.ok || !rs.ok) throw new Error('preparación: ' + ab.texto + ' ' + rs.texto);
    await login('comprador');
    await abrir('tienda/reclamo?id=' + PV);
    await p.waitForSelector('[data-envio-vuelta] [data-reportar-vuelta]');
    await p.locator('[data-reportar-vuelta]').click();
    await p.waitForSelector('.rym-velo [name=monto]');
    await p.fill('.rym-velo [name=monto]', '12.50');   /* en dólares (hasta $200,00) */
    await subirEn('.rym-velo', 'recibo.png');
    await p.waitForSelector('.rym-velo [data-adjuntos-lista]', { timeout: 20000 });
    await p.locator('.rym-velo [data-ok]').click();
    await aviso('Envío de vuelta reportado');
    await p.waitForFunction(() => /Reportado/.test((document.querySelector('[data-envio-vuelta]') || {}).innerText || ''), null, { timeout: 15000 });
    await login('ops');
    await abrir('admin/disputas?id=' + ab.dato);
    await p.waitForSelector('[data-resolver-vuelta="' + ab.dato + '"]');
    await p.locator('[data-resolver-vuelta="' + ab.dato + '"]').click();
    await p.waitForSelector('.rym-velo [name=aprobar]');
    await p.locator('.rym-velo [data-ok]').click();
    /* la devolución no se cerró todavía: el reintegro espera su reembolso */
    await p.waitForFunction(() => /cierra la devolución/.test((document.querySelector('.rym-velo [data-error-form]') || {}).innerText || ''), null, { timeout: 15000 });
    await p.locator('.rym-velo [data-cerrar]').click();
  }, /status of 400/);

  /* ================= Mensajes salientes ================= */
  await pruebaSolo('remoto', 'Operaciones ve la bandeja de mensajes con el estado del envío y descarta uno', async () => {
    await login('ops');
    await abrir('admin/mensajes');
    await p.waitForSelector('[data-estado-envios]');
    if (!/Correo \(Resend\)[\s\S]*(Conectado|Sin conectar)/.test(await p.locator('[data-estado-envios]').innerText())) throw new Error('sin el estado de los proveedores');
    await p.waitForSelector('[data-lista-mensajes] [data-mensaje]');
    const n = await p.locator('[data-lista-mensajes] [data-mensaje]').count();
    await p.locator('[data-lista-mensajes] [data-mensaje] [data-marcar="descartado"]').first().click();
    await p.locator('.rym-velo button', { hasText: 'Descartar' }).last().click();
    await aviso('Mensaje descartado');
    await p.waitForFunction((k) => document.querySelectorAll('[data-lista-mensajes] [data-mensaje]').length < k, n, { timeout: 15000 });
  });

  /* ================= Reseña verificada (con SQL) ================= */
  await soloBD('el comprador califica un pedido cerrado y la reseña verificada aparece en la ficha', async () => {
    const E = await pedidoEntregado();
    psql(`update rym.pedidos set entregado_el = now() - interval '5 days' where id = ${lit(E)}`);
    const cv = await rpc('rym_cerrar_ventana', { p_sesion: s.finanzas, p_id: E });
    if (!cv.ok) throw new Error('cerrar ventana: ' + cv.texto);
    await login('comprador');
    await abrir('tienda/resenas');
    const f = p.locator('[data-resena-pedido="' + E + '"]');
    await f.waitFor();
    await f.locator('[data-item="' + SKU + '"] [data-estrella="5"]').first().click();
    await f.locator('[data-item="' + SKU + '"] textarea').fill('Muy suaves y absorbentes, llegaron en dos días.');
    await f.locator('[data-comercio] [data-estrella="4"]').first().click();
    await f.locator('[data-publicar-resena]').click();
    await aviso('Gracias por tu calificación');
    await abrir('tienda/producto?sku=' + SKU);
    await esperarTexto(/Muy suaves y absorbentes, llegaron en dos días/);
  });

  /* ================= Documentos legales por aceptar (con SQL) ================= */
  await soloBD('a quien nunca aceptó la privacidad se le pide aceptarla (no «actualizamos») y la acepta desde su página', async () => {
    psql(`delete from rym.aceptaciones_legales where usuario_id = ${lit(COMPRADOR)} and clave = 'privacidad'`);
    try {
      await login('comprador');
      await p.evaluate(() => { try { sessionStorage.clear(); } catch (e) { } });
      await abrir('tienda/inicio');
      await p.waitForSelector('[data-legal-pendiente]', { timeout: 15000 });
      const aviso0 = await p.locator('[data-legal-pendiente]').innerText();
      if (!/Falta que aceptes la Política de privacidad/.test(aviso0) || /Actualizamos/.test(aviso0)) throw new Error('aviso: ' + aviso0);
      await p.locator('[data-legal-pendiente] a', { hasText: 'Leer' }).first().click();
      await p.waitForSelector('[data-aceptar-legal="privacidad"]');
      await p.locator('[data-aceptar-legal="privacidad"]').click();
      await aviso('Versión aceptada');
      await p.waitForSelector('[data-legal-aceptado]');
      await abrir('tienda/inicio');
      await p.waitForTimeout(800);
      if (await p.locator('[data-legal-pendiente]').count()) throw new Error('el aviso sigue después de aceptar');
    } finally {
      psql(`insert into rym.aceptaciones_legales (usuario_id, clave, version) values (${lit(COMPRADOR)}, 'privacidad', '2026-10-beta') on conflict do nothing`);
    }
  });
  await soloBD('una versión nueva cuyo texto aún no llegó a la página se avisa, pero la página no ofrece aceptarla', async () => {
    psql(`insert into rym.documentos_legales (clave, version, titulo, vigente_desde, resumen, roles, borrador, texto_publicado, publicado_por)
          select clave, 'e2e-com-1', titulo, now() - interval '1 minute', 'Prueba del aviso', roles, true, true, 'Pruebas'
          from rym.documentos_legales where clave = 'privacidad' and version = '2026-10-beta'
          on conflict do nothing`);
    try {
      await login('comprador');
      await p.evaluate(() => { try { sessionStorage.clear(); } catch (e) { } });
      await abrir('tienda/inicio');
      await p.waitForSelector('[data-legal-pendiente]', { timeout: 15000 });
      if (!/Actualizamos la Política de privacidad/.test(await p.locator('[data-legal-pendiente]').innerText())) throw new Error('sin «Actualizamos»');
      await abrir('ayuda/privacidad');
      await p.waitForSelector('[data-legal-estado="privacidad"] [data-legal-desfase]');
      if (await p.locator('[data-aceptar-legal]').count()) throw new Error('se ofrece aceptar un texto que la página no muestra');
    } finally {
      psql(`delete from rym.aceptaciones_legales where version = 'e2e-com-1'; delete from rym.documentos_legales where version = 'e2e-com-1';`);
      await p.evaluate(() => { try { sessionStorage.clear(); } catch (e) { } });
    }
  });

  if (remoto) {
    await rpc('rym_avisos_guardar', { p_sesion: s.comprador, p_cambios: [{ plantilla: 'chat_mensaje', canal: 'correo', activo: true }] });
    await t.reset();
    /* (la preferencia apagada y la cuota de escrituras gastada no pasan a las suites que siguen) */
    if (BD) psql(`delete from rym.preferencias_aviso where usuario_id = ${lit(COMPRADOR)};
                  delete from rym.cuotas_red where usuario_id in (select id from rym.usuarios where rym_privado.cuenta_demo(email));
                  ${INICIO ? `delete from rym.intentos_acceso where exito and fecha >= ${lit(INICIO)} and rym_privado.cuenta_demo(email);` : ''}`);
  }
  await t.resumen('pruebas E2E de comunicación en verde.');
})().catch((e) => { console.error(e); process.exit(1); });
