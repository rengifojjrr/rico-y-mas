# Progreso de Rico y Más

Encargo: [`PROMPT-INICIAL.md`](PROMPT-INICIAL.md). Si la conversación se corta, se sigue desde aquí.

## Estado por hito

| Hito | Estado |
| --- | --- |
| H1. Base copiada | ✅ hecho |
| H2. Renombrado y canario | ✅ hecho |
| H3. Marca y limpieza de Venezuela | ✅ hecho en lo que ve el comprador; quedan restos en la liquidación al comercio (ver «Pendiente») |
| H4. Lógica de Cuba | ✅ hecho |
| H5. Combos, compra rápida y pagos | ✅ hecho |
| H6. Pantallas del concepto y celular | ✅ hecho (13 pantallas); quedan editores de Backoffice (ver «Pendiente») |
| H7. Demo y E2E del recorrido completo | ✅ recorrido en verde; ⏳ suites de navegador heredadas en adaptación |
| H8. Nube | pendiente |
| H9. Publicación y entrega | pendiente |

## H1. Base copiada (8/12/2026)

- Copia de Tumbo Market (`rengifojjrr/Marketplace`, commit `b95edf5`) sin `.git`, sin pisar `CLAUDE.md`,
  `docs/PROMPT-INICIAL.md` ni `referencias/`. El `CLAUDE.md` de Tumbo solo tenía su bloque de Supabase: de él no se
  trae nada; se añadieron «Cómo se trabaja» y «Pruebas» sacados de su README.
- Entorno: Node 22, `npm ci`, fontTools 4.67.0 y brotli 1.2.1, Postgres 16, PostgREST 12.2.3 (binario oficial),
  `tools/supabase-local/levantar.sh`. Chromium: Playwright 1.56.1 pide el build 1194 y este entorno trae otro; se
  enlazó el Chromium instalado en las rutas que espera (solo en el entorno, no en el repo).
- **Línea base de Tumbo tal cual (local):** 28 de 33 suites en verde. Fallan, sin tocar nada:
  - `api-crecimiento.js` (4) y `api-integracion2.js` (1): niveles de comercio; la semilla de ventas queda fuera de la
    ventana de 30 días con la fecha de hoy;
  - `e2e-crecimiento.js` (remoto, 1): panel ejecutivo (mismo origen: métricas del período);
  - `e2e-plataforma.js` (remoto y local, 1 cada una): «PWA instalable»; el Chromium de este entorno la da por
    «in-incognito». Es del entorno, no del código.
- Huella de Tumbo en vivo (solo SELECT y `list_edge_functions`), guardada en `tools/huella-tumbo-antes.json`:
  267 funciones `public.tm_*`, 132 tablas en `tumbo` y 1 en `tumbo_privado`, 12 trabajos de cron `tumbo-*`, 3 buckets
  `tumbo-*`, funciones de borde `tumbo-archivos` y `tumbo-envios` (v1, sin JWT). Comparación:
  `tools/comparar-huella-tumbo.sql` (resumen) y `tools/comparar-huella-tumbo.js` (detalle).
- Espacio libre (6.2): ningún esquema, función, bucket, cron ni función de borde con `rym` o `rico`. El prefijo `rym`
  se queda.

## H2. Renombrado y canario (8/12/2026)

- `tools/renombrar-desde-tumbo.js` (límites de palabra; la lista de `tm_…` sale de las migraciones, no de un `sed`):
  esquemas `rym`/`rym_privado`, `public.rym_*`, buckets `rym-publico/espera/privado`, funciones de borde
  `rym-archivos`/`rym-envios`, cron `rym-*`, secretos `RYM_*`, `localStorage` `rym.*`, cachés `rym-` (se borran solo
  las `rym-`), `tools/retirar-rym.sql`, textos y cuentas `@demo.ricoymas`. En un commit aparte (fase 2): archivos
  `rym-*.js`/`rym.css`, globales `RYM`/`RYM_*`, clases y atributos `rym-`.
- **Canario** `tools/canario-aislamiento.js` (corre primero en `npm test` y en la CI): en `supabase/` nada con `tumbo`,
  `tm_`, `auth.users`, `alter default privileges`, extensiones (salvo `pg_trgm`/`unaccent` si no existen),
  `db push/reset`, `secrets unset`, `delete from cron.job`; cron solo `rym-` por nombre y con guarda; buckets y
  políticas de Storage solo `rym-` y filtradas por `bucket_id`; en `public` solo funciones `rym_`; esquemas solo
  `rym`/`rym_privado`; bucles de catálogo con lista blanca. En el sitio: claves `rym.`, cachés con el filtro `rym-`,
  ámbito del service worker en la carpeta, sin `.clear()` de almacenamiento ni `deleteDatabase`.
- Arreglos que destapó: expresiones con `tm\_` escapado y `^tm_` (una rechazaba todas las RPC en `rym-remoto.js`),
  el emisor de la 2FA (`Rico%20y%20M%C3%A1s`), la URL del sitio dentro de textos, `programar_tareas` (un trabajo
  sin nombre de otra app ya no se toca: solo los `rym-%`).
- La semilla y las pruebas dejan de depender de la fecha: `rym_privado.fecha_demo()` corre las fechas de la demo al
  día de hoy (hora de Cuba) y las ventanas de 30/60/90 días se calculan desde hoy. El aviso «in-incognito» del
  contexto efímero de Playwright se filtra solo en esa prueba.
- **Resultado:** las 33 suites en verde (1.680 comprobaciones), API y navegador, con backend local y en modo local.
- Respaldo: `respaldo.yml` pasa a `docs/plantillas/` con las instrucciones en `docs/PRODUCCION.md`.

## H3. Marca y limpieza de Venezuela (8/12/2026)

- Marca: Open Sans y la titular del manual, paleta #B10B16 / #F8F2DB / #FFFFFF / #272321 (#F40000 solo en acentos de
  promoción), logo recortado en círculo con transparencia (`assets/img/marca`), favicon e íconos de la PWA.
- Solo dólares: fuera bolívares, tasa BCV, IGTF y sus tareas de cron. Montos con coma decimal («$1.234,50»), como el
  concepto. Hora de Cuba (`America/Havana`). Códigos de pedido `RM-`. Documento del comercio: licencia o NIT de 11
  dígitos; carnet de identidad de 11 dígitos; móviles de Cuba +53 5…; el comprador en el exterior, +1.
- Textos, metadatos, ayuda y correos sin Venezuela. Créditos de imágenes en `CREDITS.md`; las 45 ilustraciones de
  producto y combo son propias (empaques genéricos sin marcas).

## H4. Lógica de Cuba (`20261025100000_rym_cuba.sql`)

- Ubicación del comprador (provincia y municipio de `referencias/municipios-cuba.json`): la cabecera la pide, el
  catálogo dice «No llega a …» y el carrito avisa y bloquea el pago de lo que no llega.
- Destinatarios en Cuba con persona autorizada (mayor de edad) y carnet opcional; la dirección se copia al pedido.
- Zonas de entrega por comercio y tipo (regular, pesado, refrigerado, express), con plazos y costo; franjas
  horarias; sin domingos ni feriados.
- Reparto de Rico y Más: vista del repartidor (`app/reparto/index`), entrega con foto obligatoria y nombre de quien
  recibió, entrega fallida con motivo, reprogramación por el comprador y cancelación con reembolso a los 5 días sin
  reprogramar (tarea `rym-entregas-cuba`); dirección con error y 72 horas para corregirla.

## H5. Combos, compra rápida y pagos (`20261025110000_rym_compra.sql`, `20261025120000_rym_novedades.sql`)

- Combos con su desglose y ahorro; «Más vendidos» por municipio y «Comprar de nuevo»; tope por pedido, ofertas con
  fecha, envío gratis y precio por kilo o litro.
- Pagos como Tumbo (reportados y conciliados), solo en dólares: Zelle, transferencia bancaria, Tropipay y efectivo en
  la oficina de Miami; la tarjeta sale como «Próximamente». No hay ningún formulario que pida el número de una
  tarjeta. Los datos de cobro son de la semilla («PENDIENTE») hasta que Finanzas ponga los reales.
- `20261026100000_rym_correcciones.sql`: lo que encontraron las suites por la API en Cuba (11 arreglos).
- `20261026110000_rym_ventas_demo.sql`: historial de ventas de comida (40 a 10 días atrás) para que «Más vendidos» y
  «Recomendados» salgan de ventas, no de un orden fijo.

## H6. Pantallas del concepto (13) y celular

- Inicio, catálogo con filtros, categorías, combos, producto, carrito, entrega (07), pago (08), confirmación (09),
  seguimiento (10), mi cuenta (11), compra rápida y tienda del vendedor (13), con la cabecera común y la barra de
  abajo en el teléfono. Objetivos de 44 px.

## H7. Demo y recorrido completo

- `tools/e2e-recorrido.js` (en verde con backend local): municipio → búsqueda → producto y combo → «No llega» al
  cambiar de municipio → destinatario nuevo con autorizado → franja → Zelle → Finanzas concilia → el vendedor prepara
  y entrega al reparto → el repartidor entrega con foto al autorizado → el comprador ve «Entregado» con la foto.
  Y la entrega fallida que a los 5 días sin reprogramar se cancela con reembolso (reloj simulado en la base local).
- La semilla del modo local (`assets/js/rym-datos.js`) es la de Cuba, copiada de la del backend con los mismos SKU.
- Suites de API: las 11 en verde contra la base local (1.277 comprobaciones).
- Suites de navegador heredadas de Tumbo: en adaptación a Cuba (flujo de compra en dos pasos, Zelle, reparto propio).

## Decisiones

- La huella se compara por resúmenes md5 por categoría (funciones, permisos, tablas, cron, buckets, políticas de
  storage); el detalle por función queda en el JSON para diagnosticar si algo cambia.
- El número de archivos en los buckets de Tumbo no cuenta como cambio (lo mueven sus usuarios): se informa aparte.
- Un solo checkout con dos pasos en la dirección (`#entrega` y `#pago`); la pantalla 08 es el paso 2.
- «Retirar pedido» del concepto sale como «Próximamente»: no hay puntos de retiro reales que ofrecer.
- El mapa del seguimiento es una ilustración con un enlace a OpenStreetMap, no un mapa en vivo (no hay rastreo GPS).
- El seguimiento tiene 5 pasos (los del pedido real), no los del dibujo.
- «Contactar tienda» abre un diálogo honesto (el chat del pedido o la ayuda), no un teléfono inventado.
- En el pie, «Centro de ayuda» en vez de enlaces que no llevan a nada.
- Las devoluciones las recoge el reparto de Rico y Más en la casa de la familia; no hay envío de vuelta por agencia.
- Coma decimal en todos los montos, como el concepto.
- Los SKU heredados (p. ej. `SKU-MOT-0832`) se conservan con productos de Cuba para no romper referencias; es un
  código interno que el comprador no ve.

## Pendiente

- Liquidación al comercio: las cuentas de liquidación siguen con campos de Venezuela (Pago Móvil, RIF) en
  `rym-mod-pagos-seller.js` y `rym-mod-pagos-admin.js`. Hay que definir con Juan cómo se le paga al comercio en
  Cuba antes de rehacerlo.
- Backoffice: editor de combos y de detalles del producto para el vendedor, y «Ajustes de logística» (zonas) con
  pantalla; hoy existen solo por la API (`rym_combo_guardar`, `rym_zona_entrega_guardar`).
- CI: añadir `generar_cuba.py --comprobar` y `generar_imagenes.py --comprobar`.

## Siguiente

Suites de navegador heredadas en verde en los dos modos; H8 (migraciones en la nube una a una con la huella de
Tumbo); H9 (publicación, capturas e informe).
