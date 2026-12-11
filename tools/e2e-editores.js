#!/usr/bin/env node
/**
 * Los editores de Cuba en el navegador, con backend (en modo local no hay
 * servidor que los guarde: la ficha del producto es la de siempre):
 *
 *   · el comercio guarda los detalles para Cuba de un producto (tope por
 *     pedido, oferta con precio anterior, contenido neto, envío gratis) y la
 *     tienda los muestra; un precio anterior menor que el de hoy se rechaza;
 *   · el comercio cambia lo que trae un combo (con el mínimo de 2 productos)
 *     y la ficha pública muestra el contenido nuevo;
 *   · Operaciones ve las zonas de entrega; una cuenta de prueba solo lee;
 *   · con una cuenta real (base local): cambia la tarifa de una zona y la
 *     tienda cotiza con ella, agrega una zona por municipios y la quita.
 *
 *   node tools/e2e-editores.js http://localhost:8099
 */
const { spawnSync } = require('child_process');
const { iniciar } = require('./e2e-comun');
const C2 = require('./cuentas-comun');

const BD = process.env.RYM_PGDATABASE || '';
const REAL = { email: 'superadmin-e2e-editores@rym-local.test', clave: 'clave-real-editores-1' };
/* su verificación en dos pasos: 20 bytes conocidos, en base32 para el TOTP */
const REAL_HEX = '3132333435363738393031323334353637383930';
const REAL_TOTP = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
function psql(consulta) {
  const r = spawnSync('psql', ['-h', process.env.PGHOST || '/tmp', '-p', process.env.PGPORT || '54322', '-U', 'postgres',
    '-d', BD, '-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1'], { input: consulta, encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || '').trim());
  return r.stdout.trim();
}

const PLAZA = 'HAB-plaza-de-la-revolucion';
const ARROZ = 'RYM-DES-0001';      // Mercado Familiar (SEL-014), del comercio de prueba
const COMBO = 'RYM-COM-0001';      // Combo Despensa básica, del mismo comercio

(async () => {
  const t = await iniciar();
  const { p, prueba, pruebaSolo, abrir, login, aviso, BASE } = t;
  await t.reset();
  console.log('Modo de datos: ' + t.modo + '\n');

  const texto = async (sel) => (await p.locator(sel || '#raiz').first().innerText()).replace(/\s+/g, ' ');
  const esperar = (sel, ms) => p.locator(sel).first().waitFor({ timeout: ms || 15000 });
  const usd = (n) => p.evaluate((x) => RYM.fmtUsd(x), n);
  async function elegirMunicipio(id, nombre) {
    await p.locator('[data-ubicacion-abrir]').first().click();
    await p.locator('#ub-buscar').fill(nombre.split(' ')[0]);
    await p.locator(`[data-ub-municipio="${id}"]`).first().click();
    await p.waitForFunction((m) => RYM.ubicacion && RYM.ubicacion.municipio().id === m, id, { timeout: 15000 });
  }
  async function entrarReal(cuenta) {
    await p.goto(`${BASE}/entrar.html`, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => { localStorage.clear(); try { sessionStorage.clear(); } catch (e) { } });
    await p.goto(`${BASE}/entrar.html`, { waitUntil: 'domcontentloaded' });
    await p.fill('#ac-correo', cuenta.email);
    await p.fill('#ac-clave', cuenta.clave);
    await p.locator('form[data-paso=credenciales] button[type=submit]').click();
    await p.locator('#ac-codigo').waitFor({ state: 'visible', timeout: 15000 });
    await p.fill('#ac-codigo', C2.totp(REAL_TOTP));
    await p.locator('form[data-paso=mfa] button[type=submit]').click();
    await p.waitForURL(/\/app\//, { timeout: 15000 });
  }
  function crearReal(cuenta, nombre, rol) {
    psql(`insert into rym.usuarios (email, clave_hash, nombre, rol)
            values ('${cuenta.email}', extensions.crypt('${cuenta.clave}', extensions.gen_salt('bf', 4)), '${nombre}', '${rol}')
            on conflict (email) do update set rol = '${rol}', seller_id = null, activo = true, bloqueado = false, clave_hash = excluded.clave_hash;
          delete from rym.intentos_seguridad where tipo = '2fa' and clave = (select id::text from rym.usuarios where email = '${cuenta.email}');
          delete from rym.usuarios_2fa where usuario_id = (select id from rym.usuarios where email = '${cuenta.email}');
          insert into rym.usuarios_2fa (usuario_id, secreto, activo, activado)
          select id, rym_privado.cifrar_2fa(decode('${REAL_HEX}', 'hex')), true, now() from rym.usuarios where email = '${cuenta.email}'`);
  }

  await pruebaSolo('local', 'en modo local la ficha del producto no ofrece lo que solo guarda el servidor', async () => {
    await login('seller');
    await abrir('seller/producto?sku=' + ARROZ);
    await esperar('#raiz h1');
    if (await p.locator('[data-detalles-cuba], [data-combo-editor]').count()) throw new Error('la ficha local muestra editores que no guarda');
  });

  await pruebaSolo('remoto', 'detalles para Cuba: el comercio guarda tope, oferta, contenido neto y envío gratis, y la tienda los muestra', async () => {
    await login('seller');
    await abrir('seller/producto?sku=' + ARROZ);
    await esperar('[data-detalles-cuba]');
    if (await p.locator('[data-combo-editor]').count()) throw new Error('un producto suelto ofrece armar un combo');
    const precio = await p.evaluate((s) => RYM.producto(s).precioUsd, ARROZ);
    const caja = p.locator('[data-detalles-cuba]');
    /* un precio anterior que no es mayor que el de hoy se rechaza con el motivo */
    await caja.locator('[data-det="precio_anterior_usd"]').fill(String(precio));
    await caja.locator('[data-det-guardar]').click();
    await esperar('[data-det-err]:not(.hidden)');
    if (!/mayor que el precio actual/.test(await texto('[data-det-err]'))) throw new Error('error: ' + await texto('[data-det-err]'));
    /* el contenido neto sin unidad, ni se envía */
    await caja.locator('[data-det="precio_anterior_usd"]').fill(String(Math.round((precio + 1.5) * 100) / 100));
    await caja.locator('[data-det="contenido_neto"]').fill('1');
    await caja.locator('[data-det="contenido_unidad"]').selectOption('');
    await caja.locator('[data-det-guardar]').click();
    if (!/unidad/.test(await texto('[data-det-err]'))) throw new Error('aceptó el contenido neto sin unidad');
    await caja.locator('[data-det="contenido_unidad"]').selectOption('kg');
    await caja.locator('[data-det="tope_pedido"]').fill('4');
    const hasta = await p.evaluate(() => { const d = new Date(Date.now() + 7 * 864e5); return d.toISOString().slice(0, 10); });
    await caja.locator('[data-det="oferta_hasta"]').fill(hasta);
    await caja.locator('[data-det="envio_gratis"]').check();
    await caja.locator('[data-det-guardar]').click();
    await aviso('Detalles guardados');
    await p.waitForFunction((s) => RYM.producto(s).topePedido === 4 && RYM.producto(s).envioGratis, ARROZ, { timeout: 15000 });

    await login('comprador');
    await abrir('tienda/producto?sku=' + ARROZ);
    await esperar('[data-etiqueta="oferta"]');
    await esperar('[data-etiqueta="envio-gratis"]');
    const v = await texto();
    if (!/Máximo 4 por pedido/.test(v)) throw new Error('la ficha no muestra el tope');
    if (!v.includes(await usd(Math.round((precio + 1.5) * 100) / 100))) throw new Error('la ficha no muestra el precio anterior');
    if (!/\/ ?kg|por kilo|el kg/i.test(v)) throw new Error('la ficha no muestra el precio por kilo');
  }, /400/);

  await pruebaSolo('remoto', 'combos: el comercio cambia lo que trae (mínimo 2 productos) y la ficha pública lo muestra', async () => {
    if (BD) psql(`update rym.productos set stock_res = 0 where sku = '${COMBO}'`);
    await login('seller');
    await abrir('seller/producto?sku=' + COMBO);
    await esperar('[data-combo-editor] [data-combo-item]');
    let n = await p.locator('[data-combo-item]').count();
    while (n > 1) {
      await p.locator('[data-combo-quitar="0"]').click();
      n = await p.locator('[data-combo-item]').count();
    }
    await p.locator('[data-combo-guardar]').click();
    await esperar('[data-combo-err]:not(.hidden)');
    if (!/al menos 2/.test(await texto('[data-combo-err]'))) throw new Error('error: ' + await texto('[data-combo-err]'));
    if (await p.locator(`[data-combo-nuevo] option[value="${COMBO}"]`).count()) throw new Error('el combo se ofrece como su propio contenido');
    if (await p.locator('[data-combo-nuevo] option[value="RYM-COM-0002"]').count()) throw new Error('se ofrece meter un combo dentro de otro');
    await p.locator('[data-combo-nuevo]').selectOption(ARROZ);
    await p.fill('[data-combo-nuevo-cant]', '3');
    await p.locator('[data-combo-agregar]').click();
    await esperar(`[data-combo-item="${ARROZ}"]`);
    if (!/2 de 2 a 15 productos/.test(await texto('[data-combo-suma]'))) throw new Error('suma: ' + await texto('[data-combo-suma]'));
    await p.locator('[data-combo-guardar]').click();
    await aviso('Combo guardado');
    await p.waitForFunction(([c, a]) => (RYM.producto(c).comboContenido || []).some((x) => x.sku === a && x.cant === 3), [COMBO, ARROZ], { timeout: 15000 });
    if (BD) {
      const items = psql(`select string_agg(sku || ':' || cant, ',' order by sku) from rym.combo_items where combo_sku = '${COMBO}'`);
      if (!new RegExp(ARROZ + ':3').test(items) || items.split(',').length !== 2) throw new Error('combo_items: ' + items);
    }
    const nombre = await p.evaluate((s) => RYM.producto(s).nombre, ARROZ);
    await login('comprador');
    await abrir('tienda/producto?sku=' + COMBO);
    await esperar('[data-combo-trae]');
    const trae = await texto('[data-combo-trae]');
    if (!trae.includes('3 × ' + nombre) || (trae.match(/×/g) || []).length !== 2) throw new Error('la ficha no muestra el contenido nuevo: ' + trae);
  });

  await pruebaSolo('remoto', 'zonas de entrega: Operaciones las ve y una cuenta de prueba solo lee', async () => {
    await login('ops');
    await abrir('admin/envios');
    await esperar('[data-zonas]');
    await esperar('[data-solo-lectura]');
    const v = await texto('[data-zonas]');
    for (const x of ['La Habana', 'Regular', 'Express', 'ejemplo']) if (!v.includes(x)) throw new Error('falta «' + x + '» en las zonas');
    if (!(await p.locator('[data-editar-zona]').first().isDisabled())) throw new Error('una cuenta de prueba puede editar una zona');
    if (await p.locator('[data-editar-zona=""]').count()) throw new Error('una cuenta de prueba puede agregar zonas');
    if (!/tarifa plana por tramo/.test(await texto())) throw new Error('no dice el modo de las zonas');
  });

  if (t.modo === 'remoto' && BD) {
    const zona = psql(`select id || '|' || tarifa_usd || '|' || ejemplo || '|' || coalesce(por, '') from rym.zonas_entrega
                       where tramo = 'habana' and tipo = 'regular' and activa order by orden, id limit 1`).split('|');
    try {
      await prueba('cuenta real: cambia la tarifa de una zona y la tienda cotiza con ella; agrega una zona por municipios y la quita', async () => {
        crearReal(REAL, 'Superadmin E2E Editores', 'superadmin');
        await entrarReal(REAL);
        await abrir('admin/envios?tab=zonas');
        await esperar(`[data-editar-zona="${zona[0]}"]:not([disabled])`);
        if (await p.locator('[data-solo-lectura]').count()) throw new Error('la cuenta real ve el aviso de solo lectura');
        await p.locator(`[data-editar-zona="${zona[0]}"]`).click();
        await p.fill('[data-modal-form] [name=tarifa_usd]', '7.25');
        await p.locator('[data-modal-form] [data-ok]').click();
        await aviso('Zona guardada');
        const nueva = await usd(7.25);
        await p.waitForFunction((x) => (document.querySelector('[data-zonas]') || {}).innerText.includes(x), nueva, { timeout: 15000 });

        /* una zona por municipios: se guarda, pero en el modo plano no aplica */
        await p.locator('[data-editar-zona=""]').click();
        await p.fill('[data-modal-form] [name=nombre]', 'Zona E2E Baracoa');
        await p.locator('[data-modal-form] [name=tipo]').selectOption('pesado');
        await p.locator('[data-modal-form] [name=alcance][value=municipios]').check();
        await p.locator('[data-modal-form] [name=municipios]').selectOption(['GTM-baracoa']);
        await p.fill('[data-modal-form] [name=dias_min]', '5');
        await p.fill('[data-modal-form] [name=dias_max]', '9');
        await p.fill('[data-modal-form] [name=tarifa_usd]', '12');
        await p.locator('[data-modal-form] [data-ok]').click();
        await aviso('Zona guardada');
        await p.waitForFunction(() => /Zona E2E Baracoa[\s\S]*No aplica en este modo/.test((document.querySelector('[data-zonas]') || {}).innerText || ''), null, { timeout: 15000 });
        const id = psql(`select id from rym.zonas_entrega where nombre = 'Zona E2E Baracoa'`);
        if (psql(`select municipios::text from rym.zonas_entrega where id = ${id}`) !== '{GTM-baracoa}') throw new Error('municipios mal guardados');
        await p.locator(`[data-quitar-zona="${id}"]`).click();
        await p.locator('[data-ok]').last().click();
        await aviso('Zona quitada');
        if (psql(`select count(*) from rym.zonas_entrega where nombre = 'Zona E2E Baracoa'`) !== '0') throw new Error('la zona sigue');

        /* la tienda cotiza Plaza con la tarifa nueva */
        await login('comprador');
        await abrir('tienda/producto?sku=' + ARROZ);
        await elegirMunicipio(PLAZA, 'Plaza de la Revolución');
        await p.waitForFunction((x) => (document.querySelector('#raiz') || {}).innerText.includes('envío ' + x), nueva, { timeout: 15000 });
      });
    } finally {
      psql(`update rym.zonas_entrega set tarifa_usd = ${zona[1]}, ejemplo = ${zona[2]}, por = ${zona[3] ? "'" + zona[3].replace(/'/g, "''") + "'" : 'null'} where id = ${zona[0]};
            delete from rym.zonas_entrega where nombre = 'Zona E2E Baracoa';
            delete from rym.sesiones where usuario_id = (select id from rym.usuarios where email = '${REAL.email}');
            update rym.usuarios set activo = false where email = '${REAL.email}';`);
    }
  }

  await t.resumen('pruebas E2E de los editores de Cuba en verde.');
})().catch((e) => { console.error(e); process.exit(1); });
