#!/usr/bin/env node
/* =========================================================================
   Rico y Más — seguridad en el navegador (XSS y política de contenido)
   -------------------------------------------------------------------------
   · Cada página lleva su política de contenido (CSP) antes del primer
     script: sin 'unsafe-inline' ni 'unsafe-eval' para scripts, sin
     plugins (object-src 'none'), sin <base> ajena y con la huella de cada
     script en línea que quede. La genera tools/generar_paginas.py.
   · Aunque alguien lograra meter HTML en una página, el navegador no corre
     un <img onerror>, un <script> en línea, un eval ni un setTimeout de
     texto.
   · Lo que escribe un usuario se ve como texto: «<img src=x onerror=…>» y
     «<script>» guardados en una dirección (los dos modos) o en un mensaje
     del chat que lee el comercio (con servidor) no se ejecutan ni crean
     elementos.
   Uso: node tools/e2e-seguridad.js [URL]   (con RYM_SUPABASE_URL/KEY, contra ese backend)
   ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { iniciar } = require('./e2e-comun');

const RAIZ = path.join(__dirname, '..');
const SKU = 'SKU-TEC-0450';
const CASA = 'd0000000-0000-4000-8000-000000000001';
const IMG = '<img src=x onerror=alert(1)>';
const SCRIPT = '<script>alert(2)</script>';
/* (lo que el navegador anota cuando la política frena algo, y el 404 de «x») */
const BLOQUEOS = /Content Security Policy|Refused to|status of 404/;
/* Los únicos scripts y marcos de fuera: el formulario de tarjeta de Square,
   y solo en las dos páginas del pago guiado. */
const SQUARE = ['https://web.squarecdn.com', 'https://sandbox.web.squarecdn.com'];
const CON_SQUARE = ['app/tienda/confirmacion.html', 'app/tienda/pago.html'];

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

/* Las directivas de una política: { 'script-src': ["'self'", …], … } */
function directivas(politica) {
  const d = {};
  for (const parte of politica.split(';')) {
    const t = parte.trim().split(/\s+/).filter(Boolean);
    if (t.length) d[t[0].toLowerCase()] = t.slice(1);
  }
  return d;
}

function paginas() {
  const lista = ['index.html', 'entrar.html', 'sin-conexion.html'];
  for (const area of fs.readdirSync(path.join(RAIZ, 'app')).sort()) {
    const dir = path.join(RAIZ, 'app', area);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.html')) lista.push('app/' + area + '/' + f);
  }
  return lista;
}

/* Lo que le falta a la política de una página (vacío si está bien). */
function revisarPagina(rel) {
  const html = fs.readFileSync(path.join(RAIZ, rel), 'utf8');
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"\s*\/?>/i);
  if (!m) return ['sin política de contenido'];
  const fallas = [];
  const primerScript = html.search(/<script\b/i);
  if (primerScript >= 0 && m.index > primerScript) fallas.push('la política va después del primer script');
  const d = directivas(m[1].replace(/&#x27;|&#39;/g, "'"));
  const s = d['script-src'] || d['default-src'];
  if (!s) fallas.push('sin script-src');
  else {
    for (const malo of ["'unsafe-inline'", "'unsafe-eval'", "'unsafe-hashes'", '*', 'data:', 'blob:', 'http:', 'https:']) {
      if (s.includes(malo)) fallas.push('script-src permite ' + malo);
    }
    /* cada script en línea, con su huella */
    const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
    let x;
    while ((x = re.exec(html))) {
      const attrs = x[1] || '';
      if (/\ssrc=/i.test(attrs) || /type="application\/ld\+json"/i.test(attrs)) continue;
      const h = "'sha256-" + crypto.createHash('sha256').update(x[2], 'utf8').digest('base64') + "'";
      if (!s.includes(h)) fallas.push('un script en línea sin su huella (' + x[2].trim().slice(0, 40) + '…)');
    }
    const ajenos = s.filter((x) => x !== "'self'" && !/^'sha256-/.test(x));
    const permitidos = CON_SQUARE.includes(rel) ? SQUARE : [];
    for (const a of ajenos) if (!permitidos.includes(a)) fallas.push('script-src deja cargar ' + a);
    /* y en esas dos, que no frene el formulario de la tarjeta */
    for (const a of permitidos) if (!s.includes(a)) fallas.push('script-src no deja cargar ' + a + ' (el pago con tarjeta)');
  }
  const marcos = d['frame-src'] || [];
  const marcosOk = CON_SQUARE.includes(rel) ? marcos.every((x) => SQUARE.includes(x)) : (marcos.length === 1 && marcos[0] === "'none'");
  if (!marcosOk) fallas.push('frame-src ' + (marcos.join(' ') || 'sin poner'));
  if (CON_SQUARE.includes(rel) && !SQUARE.every((x) => marcos.includes(x) && (d['connect-src'] || []).includes(x))) {
    fallas.push('frame-src o connect-src no dejan el formulario de Square');
  }
  if (!(d['object-src'] || []).includes("'none'")) fallas.push("sin object-src 'none'");
  if (!d['base-uri']) fallas.push('sin base-uri');
  if (!d['form-action']) fallas.push('sin form-action');
  if (!d['default-src']) fallas.push('sin default-src');
  return fallas;
}

(async () => {
  const t = await iniciar();
  const { p, prueba, pruebaSolo, abrir, aviso } = t;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');
  const remoto = t.modo === 'remoto';

  const dialogos = [];
  p.on('dialog', (d) => { dialogos.push(d.message()); d.dismiss().catch(() => { }); });
  async function login(rol) {
    const actual = await p.evaluate(() => { try { const s = RYM.sesion(); return s && s.rol; } catch (e) { return null; } }).catch(() => null);
    if (actual !== rol) await t.login(rol);
  }
  /* Nada de lo escrito por el usuario se convirtió en elemento ni corrió. */
  async function sinInyeccion(donde) {
    const n = await p.evaluate(() => document.querySelectorAll('img[src="x"], #raiz script').length);
    if (n) throw new Error(donde + ': el texto del usuario creó ' + n + ' elementos <img>/<script>');
    if (dialogos.length) throw new Error(donde + ': se ejecutó ' + dialogos.join(', '));
  }

  /* ================= La política de cada página ================= */
  await prueba('cada página lleva su política de contenido sin scripts en línea ni eval', async () => {
    const todas = paginas();
    const mal = [];
    for (const rel of todas) {
      const f = revisarPagina(rel);
      if (f.length) mal.push(rel + ': ' + f.join(', '));
    }
    if (mal.length) throw new Error(mal.length + ' de ' + todas.length + ' páginas: ' + mal.slice(0, 3).join(' · ') + (mal.length > 3 ? ' …' : ''));
  });

  await prueba('HTML colado en la página no corre: ni <img onerror>, ni <script>, ni eval, ni setTimeout de texto', async () => {
    /* (el eval va en un script del propio sitio: lo que corre la herramienta
       de pruebas desde fuera no pasa por la política) */
    await t.ctx.route('**/__prueba-eval.js', (r) => r.fulfill({ contentType: 'application/javascript', body:
      "try { (0, eval)(\"window.__xss.push('eval')\"); } catch (e) { }\n" +
      "try { new Function(\"window.__xss.push('function')\")(); } catch (e) { }\n" +
      "try { setTimeout(\"window.__xss.push('timeout')\", 0); } catch (e) { }\n" +
      "var d = document.createElement('div');\n" +
      "d.innerHTML = '<img src=\"x\" onerror=\"window.__xss.push(\\'img\\')\">';\n" +
      "document.body.appendChild(d);\n" +
      "var s = document.createElement('script'); s.textContent = \"window.__xss.push('script')\"; document.body.appendChild(s);\n" +
      "window.__pruebaLista = true;" }));
    await abrir('tienda/inicio');
    await p.evaluate(() => { window.__xss = []; });
    await p.evaluate((u) => new Promise((listo) => {
      const s = document.createElement('script');
      s.src = u;
      s.onload = listo;
      s.onerror = listo;
      document.head.appendChild(s);
    }), t.BASE + '/__prueba-eval.js');
    await p.waitForFunction(() => window.__pruebaLista === true, null, { timeout: 5000 });
    await p.waitForTimeout(700);
    const corrio = await p.evaluate(() => window.__xss);
    if (corrio.length) throw new Error('el navegador corrió: ' + corrio.join(', '));
  }, BLOQUEOS);

  await prueba('la portada de acceso y la página sin conexión tampoco corren scripts colados', async () => {
    for (const ruta of ['entrar.html', 'sin-conexion.html']) {
      await p.goto(`${t.BASE}/${ruta}`, { waitUntil: 'domcontentloaded' });
      await p.waitForTimeout(150);
      await p.evaluate(() => {
        window.__xss = [];
        const d = document.createElement('div');
        d.innerHTML = '<img src="x" onerror="window.__xss.push(\'img\')">';
        document.body.appendChild(d);
      });
      await p.waitForTimeout(500);
      const corrio = await p.evaluate(() => window.__xss);
      if (corrio.length) throw new Error(ruta + ': el navegador corrió ' + corrio.join(', '));
    }
  }, BLOQUEOS);

  /* ================= Lo que escribe el usuario se ve como texto ================= */
  await prueba('una dirección con «<img src=x onerror=alert(1)>» y «<script>» se muestra como texto', async () => {
    await login('comprador');
    await abrir('tienda/direcciones');
    await p.locator('[data-nueva]').click();
    const f = p.locator('.rym-modal [data-form-dir]');
    await f.locator('[name=nombre]').fill(IMG);
    /* (el nombre de quien recibe solo admite letras: el servidor rechaza «<script>» ahí) */
    await f.locator('[name=destinatario]').fill('Marta González Pérez');
    await f.locator('[name=telefono_destinatario]').fill('55550202');
    await f.locator('#dir-provincia').selectOption('MTZ');
    await f.locator('#dir-municipio').selectOption('MTZ-cardenas');
    await f.locator('[name=linea]').fill('Calle 13 #205 ' + SCRIPT);
    await f.locator('[name=entre_calles]').fill('entre Avenida 1 y Avenida 2');
    await f.locator('[name=reparto]').fill('Varadero');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Dirección guardada');
    await sinInyeccion('el aviso de la dirección guardada');
    await abrir('tienda/direcciones');
    const tarjeta = p.locator('[data-direccion]', { hasText: '<img src=x' }).first();
    await tarjeta.waitFor({ timeout: 10000 });
    const tx = await tarjeta.innerText();
    if (!tx.includes(IMG) || !tx.includes(SCRIPT)) throw new Error('el texto no se ve tal cual: ' + tx.slice(0, 200));
    await sinInyeccion('la libreta de direcciones');
    await abrir('tienda/carrito');
    await sinInyeccion('el carrito');
  });

  await pruebaSolo('remoto', 'un mensaje del chat con «<img onerror>» y «<script>» llega al comercio como texto', async () => {
    const s = { comprador: await sesionApi('comprador@demo.ricoymas'), finanzas: await sesionApi('finanzas@demo.ricoymas') };
    await rpc('rym_carrito_poner', { p_sesion: s.comprador, p_sku: SKU, p_cant: 1 });
    const r = await rpc('rym_crear_pedido', { p_sesion: s.comprador, p_envio_tipo: 'domicilio', p_direccion_id: CASA, p_metodo: 'Zelle',
      p_ref: 'ZL-' + (700000 + Math.floor(Math.random() * 200000)), p_total_usd: null });
    if (!r.ok) throw new Error('pedido: ' + r.texto);
    const id = r.dato[0];
    const c = await rpc('rym_conciliar_pago', { p_sesion: s.finanzas, p_id: id });
    if (!c.ok) throw new Error('conciliar: ' + c.texto);
    await login('comprador');
    await abrir('tienda/pedido?id=' + id);
    await p.waitForSelector('[data-chat-form="' + id + '"]');
    await p.fill('[data-chat-form="' + id + '"] textarea', 'Hola ' + IMG + ' y ' + SCRIPT);
    await p.locator('[data-chat-form="' + id + '"] [data-chat-enviar]').click();
    await aviso('Mensaje enviado');
    await sinInyeccion('el chat del comprador');
    await login('seller');
    await abrir('seller/pedido?id=' + id);
    await p.waitForSelector('[data-chat-pedido="' + id + '"] [data-chat-msg]');
    const tx = await p.locator('[data-chat-pedido="' + id + '"]').innerText();
    if (!tx.includes(IMG) || !tx.includes(SCRIPT)) throw new Error('el comercio no ve el texto tal cual: ' + tx.slice(0, 200));
    await sinInyeccion('el chat del comercio');
  });

  await t.resumen('pruebas de XSS y política de contenido');
})().catch((e) => { console.error(e); process.exit(1); });
