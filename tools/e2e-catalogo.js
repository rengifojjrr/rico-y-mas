#!/usr/bin/env node
/**
 * Pruebas en navegador del catálogo y comercio (ola 1): tienda honesta (sin
 * valoraciones inventadas, más vendidos reales), búsqueda con filtros,
 * galería con zoom, variantes, favoritos y avisos, Seller Center (ficha con
 * fotos y atributos, gestor de precios, inventario, carga masiva, Mi
 * comercio) y Backoffice (moderación en lote, expedientes KYC).
 *
 *   node tools/e2e-catalogo.js [urlBase]          # mismas variables que verificar-beta.js
 *
 * En modo local comprueba que lo nuevo dice que necesita el servidor y que
 * la tienda sigue funcionando. Con RYM_PGDATABASE (solo en local) sube el
 * tope diario de archivos mientras corre (lo devuelve al terminar).
 */
const { spawnSync } = require('child_process');
const { iniciar } = require('./e2e-comun');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n% Rico y Más · documento de prueba\n%%EOF\n');
const BD = process.env.RYM_PGDATABASE || '';
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}
const CUOTAS = (n) => `update rym.ajustes set valor = jsonb_set(valor, '{archivos_por_dia}', '${n}') where clave = 'cuotas_archivos'`;

(async () => {
  const t = await iniciar();
  const { p, ctx, BASE, errores, prueba, pruebaSolo, abrir, login, aviso } = t;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');
  const remoto = t.modo === 'remoto';
  if (remoto && BD) psql(CUOTAS(100000));
  const texto = async () => (await p.locator('#raiz').innerText());
  /* Espera a que la búsqueda del servidor reemplace la vista previa local. */
  const servidor = async () => { if (remoto) await p.waitForSelector('[data-busqueda="servidor"]', { timeout: 15000 }); };
  const subirEn = async (selector, nombre, tipo, cuerpo) => {
    await p.setInputFiles(selector + ' [data-rym-archivo-input]:not([capture])', { name: nombre, mimeType: tipo, buffer: cuerpo });
  };

  /* ================= Tienda (ambos modos) ================= */
  await prueba('la tienda no inventa valoraciones y «Los más vendidos» sale de ventas reales', async () => {
    await abrir('tienda/inicio');
    /* estrellas de valoración: el componente de estrellas (UI.estrellas) o un icono de estrella; el icono
       relleno de la pestaña activa de la barra inferior (Inicio) es un adorno de la navegación, no una valoración */
    const estrellas = await p.locator('#raiz .rym-estrellas, #raiz [title$=" de 5"]').count() +
      (await p.locator('#raiz .material-symbols-outlined').evaluateAll((l) => l.filter((x) => /^star(_half|_rate)?$|^grade$/.test(x.textContent.trim())).length)) +
      (await p.locator('#raiz .ic-lleno').evaluateAll((l) => l.filter((x) => !x.closest('[data-barra-inferior]')).length));
    if (estrellas) throw new Error('hay estrellas en la portada');
    /* (los nombres llevan unidades entre paréntesis, «Huevos frescos (12)»: un recuento de reseñas va tras la nota o dice «reseñas») */
    if (/\b[0-5][.,]\d\s*\(\d+\)|reseñas\)/.test(await texto())) throw new Error('hay recuentos de reseñas');
    /* los más vendidos del municipio (Plaza de la Revolución, el de omisión): con servidor, de los pedidos
       de la semilla (frijoles negros, 4 unidades); en local, de los pedidos de la demo (la olla multiuso, 2) */
    const sec = p.locator('[data-mas-vendidos]');
    await sec.waitFor({ timeout: 15000 }).catch(() => {});
    if (!await sec.count()) throw new Error('falta «Los más vendidos»');
    const primero = await sec.locator('a[href*="producto.html"]').first().innerText();
    const esperado = remoto ? /Frijoles negros 425 g/ : /Olla multiuso eléctrica 6 L/;
    if (!esperado.test(primero)) throw new Error('el más vendido no es ' + (remoto ? 'el de los frijoles negros (4 unidades)' : 'la olla multiuso (2 unidades)') + ': ' + primero.split('\n')[0]);
    if (await sec.locator('a[href*="sku=SKU-HOG-0234"]').count()) throw new Error('cuenta como vendido un pedido con el pago sin verificar (juego de ollas)');
    await abrir('tienda/producto?sku=SKU-MOT-0832');
    if (!/Sin reseñas todavía/.test(await texto())) throw new Error('la ficha no dice que no hay reseñas');
    if (/Mejor valorados/.test(await texto())) throw new Error('queda el orden por valoración');
    if (remoto && BD) {
      /* un pedido con el pago sin verificar no es una venta: el RM-2026-00433 (transferencia por
         conciliar, a Plaza de la Revolución) con 9 juegos de ollas no sube a «Los más vendidos» */
      psql(`update rym.pedido_items set cant = 9 where pedido_id = 'RM-2026-00433' and sku = 'SKU-HOG-0234'`);
      try {
        await abrir('tienda/inicio');
        await p.locator('[data-mas-vendidos]').waitFor({ timeout: 15000 });
        const lista = await p.locator('[data-mas-vendidos] [data-tarjeta]').evaluateAll((l) => l.map((x) => x.getAttribute('data-tarjeta')));
        if (lista.includes('SKU-HOG-0234')) {
          throw new Error('«Los más vendidos» cuenta un pedido con el pago sin verificar (RM-2026-00433, juego de ollas): ' + lista.join(', '));
        }
      } finally {
        psql(`update rym.pedido_items set cant = 1 where pedido_id = 'RM-2026-00433' and sku = 'SKU-HOG-0234'`);
      }
    }
  });

  await prueba('portada: carrusel accesible con Nochebuena hasta el 22, categorías con productos y banners de la casa', async () => {
    /* una pestaña propia con la fecha fijada (los relojes de la página siguen corriendo: con servidor, la
       carga de datos también usa temporizadores) */
    const abrirEl = async (cuando) => {
      const m = await ctx.newPage();
      await m.clock.setFixedTime(new Date(cuando));
      await m.goto(`${BASE}/app/tienda/inicio.html`, { waitUntil: 'domcontentloaded' });
      await m.waitForSelector('[data-carrusel] [data-diapo]');
      return m;
    };
    const estado = (m) => m.evaluate(() => {
      const ds = [...document.querySelectorAll('[data-carrusel] [data-diapo]')];
      return {
        ids: ds.map((d) => d.getAttribute('data-diapo-id')),
        visibles: ds.filter((d) => !d.hasAttribute('aria-hidden')).map((d) => d.getAttribute('data-diapo-id')),
        actual: [...document.querySelectorAll('[data-carrusel-ir]')].findIndex((b) => b.getAttribute('aria-current') === 'true'),
        pausa: (document.querySelector('[data-carrusel-pausa]') || {}).getAttribute('aria-label'),
        h1: [...document.querySelectorAll('h1')].map((h) => ({ t: h.textContent.replace(/\s+/g, ' ').trim(), enPrimera: !!h.closest('[data-diapo="0"]') }))
      };
    });
    const pulsar = (m, sel) => m.locator(sel).evaluate((b) => b.click());
    /* 12 de diciembre: Nochebuena entra segunda; un solo h1, en la primera */
    let m = await abrirEl('2026-12-12T12:00:00-05:00');
    let e = await estado(m);
    if (e.ids.join() !== 'portada-1,nochebuena,portada-2,portada-3') throw new Error('diapositivas del 12/12: ' + e.ids.join());
    if (e.h1.length !== 1 || !e.h1[0].enPrimera || e.h1[0].t !== 'Sabor que une a la familia.') throw new Error('h1 de la portada: ' + JSON.stringify(e.h1));
    if (e.visibles.join() !== 'portada-1' || e.actual !== 0) throw new Error('al cargar se ve otra cosa: ' + JSON.stringify(e));
    if (await m.locator('[data-diapo="0"] img').evaluate((i) => i.getAttribute('fetchpriority')) !== 'high') throw new Error('la primera foto no se pide con prioridad');
    /* rota sola cada 7 s (con el ratón fuera del carrusel) */
    await m.mouse.move(1, 1);
    await m.waitForFunction(() => !document.querySelector('[data-diapo="1"]').hasAttribute('aria-hidden'), null, { timeout: 9500 })
      .catch(async () => { throw new Error('no rotó a los 7 s: ' + JSON.stringify(await estado(m))); });
    e = await estado(m);
    if (e.visibles.join() !== 'nochebuena' || e.actual !== 1) throw new Error('la rotación dejó: ' + JSON.stringify(e));
    const destino = await m.locator('[data-diapo-id="nochebuena"] a').getAttribute('href');
    if (!/combos\.html$|producto\.html\?sku=RYM-COM-1004$/.test(destino)) throw new Error('Nochebuena lleva a ' + destino);
    /* quien la maneja la detiene: siguiente, y ya no rota */
    await pulsar(m, '[data-carrusel-siguiente]');
    e = await estado(m);
    if (e.visibles.join() !== 'portada-2' || e.pausa !== 'Reanudar el carrusel') throw new Error('«Siguiente» no avanzó o no detuvo: ' + JSON.stringify(e));
    await m.waitForTimeout(7600);
    if ((await estado(m)).visibles.join() !== 'portada-2') throw new Error('siguió rotando después de manejarlo');
    await pulsar(m, '[data-carrusel-ir="0"]');
    if ((await estado(m)).visibles.join() !== 'portada-1') throw new Error('el punto 1 no lleva a la primera');
    await pulsar(m, '[data-carrusel-anterior]');
    if ((await estado(m)).visibles.join() !== 'portada-3') throw new Error('«Anterior» desde la primera no va a la última');
    /* las fotos de la portada cargan */
    const rotas = await m.evaluate(() => Promise.all([...document.querySelectorAll('[data-carrusel] img, [data-banner-casa] img, [data-circulo] img')].map((i) => {
      i.loading = 'eager';
      return (i.complete ? Promise.resolve() : new Promise((r) => { i.onload = i.onerror = r; })).then(() => (i.naturalWidth ? '' : i.currentSrc || i.src));
    })).then((l) => l.filter(Boolean)));
    if (rotas.length) throw new Error('fotos que no cargan: ' + rotas.join(', '));
    /* categorías y banners de la casa: solo lo que tiene algo a la venta (con servidor, una vez cargado el catálogo) */
    const vacias = () => m.evaluate(() => {
      const cats = [...document.querySelectorAll('[data-circulo]')].map((a) => a.getAttribute('data-circulo'))
        .concat([...document.querySelectorAll('[data-banner-casa] a')].map((a) => new URL(a.href).searchParams.get('cat')));
      return RYM.catalogoPublico().length ? cats.filter((id) => !(RYM.compra.contar(id) > 0)) : ['(catálogo sin cargar)'];
    });
    await m.waitForFunction(() => RYM.catalogoPublico().length > 0 &&
      [...document.querySelectorAll('[data-circulo]')].every((a) => RYM.compra.contar(a.getAttribute('data-circulo')) > 0), null, { timeout: 15000 })
      .catch(() => {});
    const sinNada = await vacias();
    if (sinNada.length) throw new Error('la portada muestra categorías sin nada a la venta: ' + sinNada.join(', '));
    if (!await m.locator('[data-banner-casa] a').count()) throw new Error('faltan los banners de la casa');
    await m.close();
    /* el 23 de diciembre en La Habana (aunque en UTC ya sea el 23 y allí aún el 22, manda La Habana) ya no se llega al 24 */
    m = await abrirEl('2026-12-23T00:30:00-05:00');
    e = await estado(m);
    if (e.ids.includes('nochebuena')) throw new Error('Nochebuena sigue después del 22: ' + e.ids.join());
    await m.close();
    m = await abrirEl('2026-12-23T03:30:00Z');   /* 22 de diciembre, 22:30 en La Habana */
    if (!(await estado(m)).ids.includes('nochebuena')) throw new Error('Nochebuena se quitó antes de acabar el 22 en La Habana');
    await m.close();
  });

  await prueba('resultados: filtros de marca y orden por precio', async () => {
    await abrir('tienda/resultados?marca=Vaquita');
    await servidor();
    const t1 = await texto();
    if (!/Leche entera 1 L/.test(t1) || !/Queso gouda/.test(t1) || /Arroz blanco/.test(t1)) throw new Error('el filtro de marca no se aplicó');
    await abrir('tienda/resultados?orden=precio_asc');
    await servidor();
    const nombres = await p.locator('#raiz main a[href*="producto.html"] .line-clamp-2').allInnerTexts();
    if (!/Sal fina 1 kg/.test(nombres[0] || '')) throw new Error('el más barato ($0,90, del catálogo ampliado) no va primero: ' + nombres[0]);
    if (/Mejor valorados/.test(await texto())) throw new Error('queda el orden por valoración');
  });

  await prueba('«Vendido por» lleva a la tienda pública del comercio', async () => {
    await abrir('tienda/producto?sku=SKU-HOG-0110');
    const enlace = p.locator('[data-vendido-por]');
    if (!/seller\.html\?id=SEL-009/.test(await enlace.getAttribute('href'))) throw new Error('el enlace no apunta a la tienda');
    await enlace.click();
    await p.waitForURL('**/seller.html?id=SEL-009');
    await p.waitForSelector('#raiz > *');
    await servidor();
    const t2 = await texto();
    /* la licuadora es de La Ceiba; la olla multiuso, de Mercado Familiar */
    if (!/Limpieza y Hogar La Ceiba/.test(t2) || !/Licuadora/.test(t2) || /Olla multiuso/.test(t2)) throw new Error('la tienda del seller no muestra su catálogo');
    /* La Ceiba no tiene el expediente aprobado: ni la insignia en la cabecera ni en «Información», donde dice que está en curso */
    if (/Verificado por Rico y Más/.test(await p.locator('[data-tienda-cabecera]').innerText())) throw new Error('muestra una verificación que no tiene');
    await p.locator('[data-pestana="informacion"]').click();
    const info = await p.locator('[data-panel-tienda="informacion"]').innerText();
    if (/Verificado por Rico y Más/.test(info) || !/verificación de documentos en curso/.test(info)) throw new Error('muestra una verificación que no tiene: ' + info.replace(/\s+/g, ' ').slice(0, 200));
  });

  /* ================= Modo local ================= */
  await pruebaSolo('local', 'lo nuevo del catálogo dice que necesita el servidor', async () => {
    await login('seller');
    for (const r of ['seller/precios', 'seller/inventario', 'seller/carga', 'seller/comercio']) {
      await abrir(r);
      if (!/Esta función necesita el servidor de Rico y Más/.test(await texto())) throw new Error(r + ' no lo avisa');
    }
    await abrir('seller/producto');
    if (!/Esta función necesita el servidor de Rico y Más/.test(await texto()) || !(await p.locator('[data-campo=nombre]').count())) throw new Error('la ficha local no avisa o perdió sus campos');
    await login('comprador');
    await abrir('tienda/favoritos');
    if (!/Esta función necesita el servidor de Rico y Más/.test(await texto())) throw new Error('favoritos no lo avisa');
  });

  await pruebaSolo('local', '«avisarme cuando vuelva» no finge un aviso sin servidor', async () => {
    await login('operador');
    await abrir('seller/catalogo');
    await p.locator('[data-stock="SKU-MOT-0777"]').fill('1');
    await p.locator('[data-stock="SKU-MOT-0777"]').blur();
    await aviso('Stock actualizado');
    await login('comprador');
    await abrir('tienda/producto?sku=SKU-MOT-0777');
    await p.locator('[data-avisar]').click();
    await aviso('Esta función necesita el servidor');
  });

  /* ================= Con servidor ================= */
  let nuevo = null;
  /* Electrodomésticos es la categoría con un atributo obligatorio (el voltaje: en Cuba hay 110 V y 220 V);
     está oculta en la navegación de la tienda, pero sus productos se publican y se encuentran */
  await pruebaSolo('remoto', 'el seller crea un producto con fotos y los atributos (obligatorios) de su categoría', async () => {
    await login('seller');
    await abrir('seller/producto');
    await p.fill('[data-campo=nombre]', 'Arrocera eléctrica 1,8 L');
    await p.fill('[data-campo=marca]', 'Cocina Fácil');
    await p.selectOption('[data-campo=categoria]', 'electrodomesticos');
    await p.waitForSelector('[data-attr=voltaje]');
    await p.fill('[data-campo=precioUsd]', '45');
    await p.fill('[data-campo=stockFis]', '12');
    await p.fill('[data-campo=descripcion]', 'Arrocera con olla antiadherente, tapa de vidrio y función para mantener caliente.');
    await p.fill('[data-campo=contenidoCaja]', 'Arrocera, vaso medidor, cuchara y manual');
    await p.fill('[data-campo=pesoKg]', '0,6');
    /* sin el atributo obligatorio, no pasa a revisión */
    await p.locator('[data-enviar]').click();
    await aviso('No se pudo guardar');
    if (!/Voltaje/.test(await p.locator('[data-err]').innerText())) throw new Error('no dice qué atributo falta');
    await p.selectOption('[data-attr=voltaje]', '110 V');
    await subirEn('[data-fotos]', 'arrocera-1.png', 'image/png', PNG);
    await p.waitForSelector('[data-fotos] li[data-foto]', { timeout: 20000 });
    await subirEn('[data-fotos]', 'arrocera-2.png', 'image/png', PNG);
    await p.waitForFunction(() => document.querySelectorAll('[data-fotos] li[data-foto]').length === 2, null, { timeout: 20000 });
    const ids = await p.locator('[data-fotos] li[data-foto]').evaluateAll((l) => l.map((x) => x.getAttribute('data-foto')));
    await p.locator('[data-foto-principal="1"]').click();
    const ids2 = await p.locator('[data-fotos] li[data-foto]').evaluateAll((l) => l.map((x) => x.getAttribute('data-foto')));
    if (ids2[0] !== ids[1]) throw new Error('«usar como principal» no reordenó');
    await p.locator('[data-enviar]').click();
    await p.waitForURL('**/catalogo.html', { timeout: 15000 });
    await p.waitForSelector('#raiz > *');
    nuevo = await p.evaluate(() => (RYM.estado.productos.find((x) => x.nombre === 'Arrocera eléctrica 1,8 L') || {}).sku);
    const prod = await p.evaluate((sku) => RYM.producto(sku), nuevo);
    if (!prod || prod.estado !== 'en_revision' || prod.imagenes.length !== 2 || prod.imagenes[0].id !== ids[1] || prod.atributos.voltaje !== '110 V' || prod.pesoKg !== 0.6) {
      throw new Error('el producto no quedó como se cargó: ' + JSON.stringify(prod && { e: prod.estado, i: prod.imagenes.length, a: prod.atributos, p: prod.pesoKg }));
    }
  }, /status of 400/);

  await pruebaSolo('remoto', 'moderación muestra fotos y atributos y aprueba en lote', async () => {
    await login('superadmin');
    await abrir('admin/moderacion');
    const tarjeta = p.locator('[data-moderar="' + nuevo + '"]');
    if (!await tarjeta.locator('[data-fotos-moderacion] img').count()) throw new Error('no muestra la foto');
    if (!/110 V/.test(await tarjeta.locator('[data-atributos-moderacion]').innerText())) throw new Error('no muestra los atributos');
    await tarjeta.locator('[data-fotos-moderacion]').click();
    await p.waitForSelector('.rym-lupa img');
    await p.keyboard.press('Escape');
    await tarjeta.locator('[data-sel]').check();
    await p.locator('[data-aprobar-lote]').click();
    await aviso('Productos aprobados');
    if (await p.locator('[data-moderar="' + nuevo + '"]').count()) throw new Error('sigue en la cola');
  });

  await pruebaSolo('remoto', 'la ficha muestra la galería con miniaturas, zoom y ficha técnica', async () => {
    await login('comprador');
    await abrir('tienda/producto?sku=' + nuevo);
    const miniaturas = p.locator('[data-galeria] [data-miniatura]');
    if (await miniaturas.count() !== 2) throw new Error('no hay dos miniaturas');
    const antes = await p.locator('[data-foto-principal]').getAttribute('src');
    await miniaturas.nth(1).click();
    if (await p.locator('[data-foto-principal]').getAttribute('src') === antes) throw new Error('la miniatura no cambió la foto');
    await p.locator('[data-ampliar]').click();
    await p.waitForSelector('.rym-lupa img');
    await p.locator('.rym-lupa [data-lupa-sig]').click();
    await p.keyboard.press('Escape');
    if (await p.locator('.rym-lupa').count()) throw new Error('el visor no se cerró');
    /* la ficha técnica va en el acordeón «Características» (cerrado al entrar) */
    await p.locator('[data-acordeon="caracteristicas"] summary').click();
    await p.locator('[data-ficha]').waitFor({ state: 'visible' });
    const ficha = await p.locator('[data-ficha]').innerText();
    if (!/Voltaje\s+110 V/.test(ficha) || !/Peso\s+0,6 kg/.test(ficha)) throw new Error('la ficha técnica no muestra atributos y peso: ' + ficha);
    if (!/Arrocera, vaso medidor, cuchara/.test(await texto())) throw new Error('falta el contenido de la caja');
    await abrir('tienda/resultados?q=arrocera');
    await servidor();
    const img = p.locator('#raiz main a[href*="sku=' + nuevo + '"] img').first();
    if (!/\/storage\/v1\/object\/public\//.test(await img.getAttribute('src'))) throw new Error('la tarjeta no usa la foto principal');
  });

  await pruebaSolo('remoto', 'la búsqueda del servidor tolera errores, filtra y muestra los atributos como filtros', async () => {
    /* «abanco»: el sinónimo cubano «abanico» (ventilador) con un error de tipeo */
    await abrir('tienda/resultados?q=abanco');
    await servidor();
    if (!/Ventilador de pie/.test(await texto())) throw new Error('no encontró el ventilador con «abanco»');
    await abrir('tienda/resultados?q=arrocera');
    await servidor();
    if (!/Arrocera eléctrica/.test(await texto())) throw new Error('no encontró el producto nuevo');
    await abrir('tienda/resultados?cat=electrodomesticos');
    await servidor();
    const filtros = await p.locator('#raiz aside').first().innerText();
    if (!/Voltaje/i.test(filtros) || !/110 V/.test(filtros)) throw new Error('los atributos no aparecen como filtro');
    await p.locator('#raiz aside div.hidden a', { hasText: '110 V' }).first().click();
    await p.waitForURL(/at_voltaje=110(\+|%20)V/);
    await p.waitForSelector('#raiz > *');
    await servidor();
    if (!/Arrocera eléctrica/.test(await texto())) throw new Error('el filtro de atributo dejó fuera el producto que lo cumple');
    /* el filtro excluye lo que no lo cumple: con 220 V, la arrocera (110 V) no sale */
    await abrir('tienda/resultados?cat=electrodomesticos&at_voltaje=220+V');
    await servidor();
    if (/Arrocera eléctrica/.test(await texto()) || !/\b0 resultados/.test(await texto())) throw new Error('el filtro de atributo no se aplicó');
    await abrir('tienda/resultados?q=zqxwvk');
    await servidor();
    if (!/Sin resultados/.test(await texto())) throw new Error('no avisa que no hay resultados');
  });

  await pruebaSolo('remoto', 'favoritos y avisos de precio del comprador', async () => {
    await abrir('tienda/resultados?q=arrocera');
    await servidor();
    await p.locator('[data-fav="' + nuevo + '"]').first().click();
    await aviso('Guardado en favoritos');
    await abrir('tienda/producto?sku=' + nuevo);
    if (await p.locator('[data-fav="' + nuevo + '"]').getAttribute('aria-pressed') !== 'true') throw new Error('el corazón no quedó marcado');
    await p.locator('[data-alerta-precio]').click();
    await aviso('Te avisaremos');
    await p.waitForSelector('[data-alerta-activa="precio"]');
    await abrir('tienda/favoritos');
    const t3 = await texto();
    if (!/Arrocera eléctrica/.test(t3) || !/Si baja de \$45,00/.test(t3)) throw new Error('favoritos no muestra lo guardado y el aviso');
    await p.locator('[data-quitar-aviso]').first().click();
    await aviso('Aviso quitado');
  });

  await pruebaSolo('remoto', 'gestor de precios: vista previa, confirmación de cambios grandes y deshacer', async () => {
    await login('precios');
    await abrir('seller/precios');
    await p.locator('[data-sel="SKU-TEC-0450"]').check();
    await p.selectOption('[data-op]', 'subir');
    await p.fill('[data-valor]', '50');
    await p.selectOption('[data-redondeo]', 'entero');
    await p.locator('[data-vista-previa]').click();
    await p.waitForSelector('[data-nuevo="SKU-TEC-0450"]');
    /* el juego de toallas cuesta $25,00: +50 % y redondeo al entero → $38,00 */
    if (!/\$38,00/.test(await p.locator('[data-nuevo="SKU-TEC-0450"]').innerText())) throw new Error('la vista previa no calculó $38,00');
    if (!/pide confirmación/.test(await texto())) throw new Error('no avisa que pide confirmación');
    await p.locator('[data-aplicar]').click();
    await p.waitForSelector('.rym-modal [data-ok]');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Precios actualizados');
    await p.waitForSelector('[data-deshacer]');
    if (await p.evaluate(() => RYM.producto('SKU-TEC-0450').precioUsd) !== 38) throw new Error('el precio no cambió');
    await p.locator('[data-deshacer]').click();
    await aviso('Cambio deshecho');
    await p.waitForFunction(() => RYM.producto('SKU-TEC-0450').precioUsd === 25, null, { timeout: 10000 });
    await p.fill('[data-calc-precio]', '200');
    if (!/\$179,40/.test(await p.locator('[data-calc-neto]').innerText())) throw new Error('la calculadora de neto no da $179,40');
  });

  await pruebaSolo('remoto', 'inventario: entrada con motivo y kardex', async () => {
    await login('operador');
    await abrir('seller/inventario?sku=SKU-TEC-0450');
    await p.waitForSelector('[data-kardex-panel] tr[data-movimiento]', { timeout: 15000 });
    await p.locator('[data-entrada="SKU-TEC-0450"]').click();
    await p.fill('.rym-modal [data-mov-cant]', '5');
    await p.fill('.rym-modal [data-mov-motivo]', 'Reposición del proveedor');
    await p.locator('.rym-modal [data-ok]').click();
    await aviso('Entrada registrada');
    await p.waitForFunction(() => /Reposición del proveedor/.test((document.querySelector('[data-kardex-panel]') || {}).innerText || ''), null, { timeout: 15000 });
    if (!/\+5/.test(await p.locator('[data-kardex-panel] tr[data-movimiento="entrada"]').first().innerText())) throw new Error('el kardex no muestra +5');
  });

  await pruebaSolo('remoto', 'carga masiva: plantilla por categoría, validación por fila e importación', async () => {
    await login('seller');
    await abrir('seller/carga');
    /* la subcategoría trae su atributo (tipo de grano) y el heredado de Despensa (presentación) */
    await p.selectOption('[data-plantilla-cat]', 'despensa-granos');
    const [descarga] = await Promise.all([p.waitForEvent('download'), p.locator('[data-descargar-plantilla]').click()]);
    const plantilla = require('fs').readFileSync(await descarga.path(), 'utf8');
    if (!/^﻿sku;padre_sku;nombre/.test(plantilla) || !/attr:grano;attr:presentacion/.test(plantilla)) throw new Error('plantilla inesperada: ' + plantilla.slice(0, 120));
    const csv = '﻿sku;nombre;marca;categoria;precio_usd;stock;attr:grano;attr:presentacion\n' +
      ';Arroz Tinajón 5 kg importado;Tinajón;despensa-granos;8,50;20;Arroz;5 kg\n' +
      ';Sin precio;Tinajón;despensa-granos;;3;;\n';
    await p.setInputFiles('[data-csv]', { name: 'granos.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await p.waitForFunction(() => /granos\.csv: 2 fila/.test(document.querySelector('#raiz').innerText));
    await p.locator('[data-validar]').click();
    await aviso('Validación lista');
    const res = await p.locator('[data-resultado-carga]').innerText();
    if (!/1 fila\(s\) válidas/.test(res) || !/1 con error/.test(res) || !/precio/i.test(res)) throw new Error('el reporte por fila no es el esperado: ' + res);
    await p.locator('[data-importar]').click();
    await aviso('Importación terminada');
    const creado = await p.evaluate(() => RYM.estado.productos.find((x) => x.nombre === 'Arroz Tinajón 5 kg importado'));
    if (!creado || creado.precioUsd !== 8.5 || creado.atributos.grano !== 'Arroz' || creado.atributos.presentacion !== '5 kg') throw new Error('no se creó el producto del CSV');
    const [exp] = await Promise.all([p.waitForEvent('download'), p.locator('[data-exportar]').click()]);
    if (!/Arroz Tinajón 5 kg importado/.test(require('fs').readFileSync(await exp.path(), 'utf8'))) throw new Error('la exportación no trae el catálogo');
  });

  await pruebaSolo('remoto', 'Mi comercio: datos validados, documentos y envío del expediente', async () => {
    await abrir('seller/comercio');
    await p.fill('[data-kyc=razonSocial]', 'Mercado Familiar, S.R.L.');
    /* el NIT (11 dígitos) no tiene dígito verificador: se valida su forma (al menos 4 números) */
    await p.fill('[data-kyc=rif]', 'NIT-012');
    await p.fill('[data-kyc=direccionFiscal]', 'Calle 23 #1055 entre 12 y 14, Vedado, La Habana');
    await p.fill('[data-kyc=telefono]', '+53 5 555 0101');
    await p.locator('[data-guardar-kyc]').click();
    await p.waitForSelector('[data-kyc-err]:not(.hidden)');
    const errKyc = await p.locator('[data-kyc-err]').innerText();
    if (!/NIT\) no es válido/.test(errKyc) || !/al menos 4 números/.test(errKyc)) throw new Error('no explica el NIT inválido: ' + errKyc);
    await p.fill('[data-kyc=rif]', '01001234567');
    await p.locator('[data-guardar-kyc]').click();
    await aviso('Datos guardados');
    for (let n = 1; n <= 4; n++) {
      await subirEn('[data-doc-orden="' + n + '"]', 'documento-' + n + '.pdf', 'application/pdf', PDF);
      await aviso('Documento cargado');
      await p.waitForFunction((k) => /Ver/.test(document.querySelector('[data-doc-orden="' + k + '"]').innerText), n, { timeout: 15000 });
    }
    await p.locator('[data-enviar-kyc]').click();
    await aviso('Expediente enviado');
    await p.waitForSelector('[data-expediente="en_revision"]');
    if (!/contraseña es pública/.test(await p.locator('[data-privacidad-kyc="prueba"]').innerText())) throw new Error('no advierte que la cuenta de prueba es pública');
  }, /status of 400/);

  await pruebaSolo('remoto', 'el superadmin de prueba ve el expediente de un comercio de prueba (no los reales) y la exigencia de sesión elevada', async () => {
    if (BD) {
      /* un comercio de personas reales (sin cuentas de prueba) con su expediente */
      psql(`insert into rym.sellers (id, nombre, ciudad, estado, desde, descripcion) values ('SEL-990', 'Comercio Real Pruebas, S.R.L.', 'Camagüey', 'en_revision', current_date, '')
              on conflict (id) do update set estado = 'en_revision';
            insert into rym.usuarios (email, clave_hash, nombre, rol, seller_id)
            values ('cat-real@rym-local.test', extensions.crypt('clave-catalogo-pruebas-1', extensions.gen_salt('bf', 4)), 'Comercio Real Pruebas', 'seller', 'SEL-990')
              on conflict (email) do update set rol = 'seller', seller_id = 'SEL-990', activo = true;
            insert into rym.sellers_kyc (seller_id, rif, razon_social, direccion_fiscal, ciudad_despacho, telefono)
            values ('SEL-990', '02005551234', 'Comercio Real Pruebas, S.R.L.', 'Calle Real 123, reparto La Vigía, Camagüey', 'Camagüey', '+5351112233')
              on conflict (seller_id) do update set direccion_fiscal = excluded.direccion_fiscal, telefono = excluded.telefono;
            insert into rym.seller_documentos (seller_id, orden, nombre, estado) values ('SEL-990', 1, 'Identificación fiscal vigente', 'pendiente') on conflict do nothing`);
    }
    await login('superadmin');
    await abrir('admin/sellers');
    if (!/comercios de prueba/.test(await p.locator('[data-aviso-elevada]').innerText())) throw new Error('no explica qué ve una cuenta de prueba');
    if (BD) {
      const tx = await texto();
      if (/Calle Real 123|02005551234|5\D?111\D?2233/.test(tx)) throw new Error('la cuenta de prueba ve los datos fiscales de un comercio real');
      if (await p.locator('[data-seller="SEL-990"] [data-ver-doc]').count()) throw new Error('la cuenta de prueba ve los documentos de un comercio real');
    }
    const art = p.locator('[data-seller="SEL-014"]');
    if (await art.locator('[data-ver-doc]').count() !== 4) throw new Error('no están los cuatro documentos');
    if (!/En revisión/.test(await art.innerText())) throw new Error('el expediente no figura en revisión');
    /* el visor abre una pestaña con la URL firmada (5 minutos) del documento */
    const [firmada] = await Promise.all([ctx.waitForEvent('request', { predicate: (r) => /\/object\/sign\/.*token=/.test(r.url()), timeout: 15000 }),
      art.locator('[data-ver-doc]').first().click()]);
    if (!/rym-privado\/kyc\//.test(firmada.url())) throw new Error('no pidió el documento firmado: ' + firmada.url());
    for (const pg of ctx.pages()) if (pg !== p) await pg.close();
    /* la cuenta de prueba no revisa ni decide: los botones se ven deshabilitados
       (el servidor también lo rechaza: api-catalogo.js, rym_kyc_revisar con la sesión de prueba) */
    if (!(await art.locator('[data-revisar="aprobado"]').first().isDisabled())) throw new Error('la cuenta de prueba puede pulsar «Aprobar» un documento');
    if (!(await art.locator('[data-kyc]').first().isDisabled())) throw new Error('la cuenta de prueba puede pulsar una decisión sobre el comercio');
  }, /status of 40[013]/);

  await pruebaSolo('remoto', 'la tienda pública muestra lo que edita el seller', async () => {
    await login('seller');
    await abrir('seller/comercio');
    await p.fill('[data-tienda=horario]', 'Lunes a sábado, 8 a. m. a 6 p. m.');
    await subirEn('[data-imagen-tienda="logo"]', 'logo.png', 'image/png', PNG);
    await aviso('Logo listo');
    await p.locator('[data-guardar-tienda]').click();
    await aviso('Tienda guardada');
    await login('comprador');
    await abrir('tienda/seller?id=SEL-014');
    /* el horario va en la pestaña «Información» de la tienda */
    await p.locator('[data-pestana="informacion"]').click();
    const t4 = await p.locator('[data-panel-tienda="informacion"]').innerText();
    if (!/Lunes a sábado, 8 a\. m\. a 6 p\. m\./.test(t4)) throw new Error('no muestra el horario');
    if (!/\/storage\/v1\/object\/public\/rym-publico\/perfil\//.test(await p.locator('img[alt^="Logo de"]').first().getAttribute('src'))) throw new Error('no muestra el logo');
  });

  await pruebaSolo('remoto', 'las variantes se eligen en la ficha y se agrupan en el listado', async () => {
    await login('seller');
    await abrir('seller/catalogo');
    const skus = await p.evaluate(async () => {
      /* una familia de granos que se distingue por el tipo (atributo «grano» de Arroz, granos y pastas) */
      const padre = await RYM.api('rym_guardar_producto', { p_datos: { nombre: 'Granos El Guajiro 1 kg', marca: 'El Guajiro', categoria: 'despensa-granos', precioUsd: '3', stockFis: '10',
        atributos: { grano: 'Arroz', presentacion: '1 kg' }, variantesPor: ['grano'] }, p_enviar: true });
      const hijo = await RYM.api('rym_guardar_producto', { p_datos: { padreSku: padre, atributos: { grano: 'Frijoles', presentacion: '1 kg' }, precioUsd: '3.5', stockFis: '4' }, p_enviar: true });
      return [padre, hijo];
    });
    await login('superadmin');
    await abrir('admin/moderacion');
    await p.evaluate((l) => RYM.api('rym_moderar_lote', { p_skus: l, p_aprobar: true, p_motivo: null }, { recargar: true }), skus);
    await login('comprador');
    await abrir('tienda/producto?sku=' + skus[0]);
    const opciones = await p.locator('[data-variantes] [data-variante]').allInnerTexts();
    if (opciones.join() !== 'Arroz,Frijoles') throw new Error('el selector de tipo no muestra Arroz y Frijoles: ' + opciones.join());
    await p.locator('[data-variantes] [data-variante]', { hasText: 'Frijoles' }).click();
    await p.waitForURL('**/producto.html?sku=' + skus[1]);
    await p.waitForSelector('#raiz > *');
    if (!/Tipo: Frijoles/.test(await texto())) throw new Error('la variante elegida no se muestra');
    await abrir('tienda/resultados?q=guajiro');
    await servidor();
    const t5 = await texto();
    if (!/2 opciones/.test(t5) || !/desde/.test(t5)) throw new Error('el listado no agrupa la familia');
  });

  await pruebaSolo('remoto', 'el panel del superadmin muestra lo que se busca sin encontrar', async () => {
    await login('superadmin');
    await abrir('admin/panel');
    await p.waitForFunction(() => /zqxwvk/.test((document.querySelector('[data-busquedas-vacias]') || {}).innerText || ''), null, { timeout: 15000 });
  });

  /* ================= Móvil y barrido ================= */
  await prueba('móvil 390 px: búsqueda, ficha y tienda del seller sin desborde', async () => {
    const m = await ctx.newPage();
    await m.setViewportSize({ width: 390, height: 844 });
    for (const ruta of ['tienda/resultados?q=arroz', 'tienda/producto?sku=' + (nuevo || 'SKU-MOT-0832'), 'tienda/seller?id=SEL-014', 'tienda/inicio']) {
      await m.goto(`${BASE}/app/${ruta.replace('?', '.html?')}${ruta.includes('?') ? '' : '.html'}`, { waitUntil: 'domcontentloaded' });
      await m.waitForSelector('#raiz > *');
      await m.waitForTimeout(400);
      await m.evaluate(() => document.fonts.ready);
      const d = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (d > 4) throw new Error(`${ruta} desborda +${d}px`);
    }
    await m.close();
  });

  await prueba('las páginas nuevas cargan sin errores para cada rol', async () => {
    const paginas = {
      comprador: ['tienda/favoritos', 'tienda/seller?id=SEL-014', 'tienda/resultados?cat=despensa'],
      seller: ['seller/precios', 'seller/inventario', 'seller/carga', 'seller/comercio', 'seller/producto?sku=SKU-MOT-0832'],
      precios: ['seller/precios', 'seller/carga'],
      operador: ['seller/inventario', 'seller/carga'],
      superadmin: ['admin/sellers', 'admin/moderacion', 'admin/panel']
    };
    for (const rol of Object.keys(paginas)) {
      await login(rol);
      for (const ruta of paginas[rol]) {
        const antes = errores.length;
        await abrir(ruta);
        const tx = (await p.locator('#raiz').innerText({ timeout: 8000 }).catch((e) => { throw new Error(rol + ' → ' + ruta + ': ' + e.message.split('\n')[0] + ' ' + p.url()); })).trim();
        if (tx.length < 60) throw new Error(`${rol} → ${ruta}: la vista quedó vacía`);
        if (/No tienes acceso/.test(tx)) throw new Error(`${rol} → ${ruta}: 403 inesperado`);
        if (errores.length > antes) throw new Error(`${rol} → ${ruta}: ${errores[errores.length - 1]}`);
      }
    }
    await login('operador');
    await abrir('seller/precios');
    if (!/No tienes acceso/.test(await texto())) throw new Error('el operador entra al gestor de precios');
    await abrir('seller/catalogo');
    const nav = await require('./e2e-comun').textoMenu(p);
    if (/Precios|Mi comercio/.test(nav)) throw new Error('el operador ve menús ajenos: ' + nav.replace(/\n/g, ' '));
  });

  if (remoto && BD) {
    psql(CUOTAS(100));
    /* sin el comercio real de pruebas (verificar-rls cuenta sellers y expedientes) */
    psql(`update rym.usuarios set seller_id = null, rol = 'comprador', activo = false where email = 'cat-real@rym-local.test';
          delete from rym.seller_documentos where seller_id = 'SEL-990';
          delete from rym.sellers_kyc where seller_id = 'SEL-990';
          delete from rym.sellers where id = 'SEL-990' and not exists (select 1 from rym.archivos a where a.seller_id = 'SEL-990')`);
  }
  await t.resumen('pruebas E2E del catálogo y comercio en verde.');
})();
