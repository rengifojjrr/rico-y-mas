# Progreso de Rico y Más

Encargo: [`PROMPT-INICIAL.md`](PROMPT-INICIAL.md). Si la conversación se corta, se sigue desde aquí.

## Estado por hito

| Hito | Estado |
| --- | --- |
| H1. Base copiada | ✅ hecho |
| H2. Renombrado y canario | ✅ hecho |
| H3. Marca y limpieza de Venezuela | ✅ hecho (la liquidación al comercio ya no pide datos de Venezuela) |
| H4. Lógica de Cuba | ✅ hecho |
| H5. Combos, compra rápida y pagos | ✅ hecho |
| H6. Pantallas del concepto y celular | ✅ hecho (13 pantallas y los editores de Backoffice) |
| H7. Demo y E2E del recorrido completo | ✅ recorrido y suites de navegador en verde en los dos modos |
| H8. Nube | ✅ 30 migraciones con la huella igual, funciones de borde y suites contra la nube |
| H9. Publicación y entrega | ✅ CI en verde, capturas, huella final igual y PR a `main` |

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
- Suites de navegador heredadas de Tumbo: adaptadas a Cuba (flujo de compra en dos pasos, Zelle, reparto propio) y
  en verde en los dos modos. Nueva `tools/e2e-editores.js` (detalles del producto, combos y zonas de entrega).
- Errores reales que encontraron al adaptarlas (todos corregidos):
  - «Más vendidos» contaba pedidos sin cobrar.
  - El chat no ocultaba los móviles de Cuba (`5xxxxxxx`, `+53…`) ni los de EE. UU.
  - El recibo hablaba del SENIAT; ahora es «documento no fiscal» y la factura, si corresponde, la emite el comercio.
  - El reporte de transferencia ofrecía bancos de Venezuela.
  - La tarjeta de una colección perdía el origen al abrir el producto (analítica).
  - El enlace «Cómo funciona» no pasaba el contraste de axe.
  - Las páginas pasaban el presupuesto de peso: los módulos se cargan solo donde se usan.
  - Mientras llegaban las referencias de envío, el vendedor veía los couriers de Tumbo (MRW, Zoom) y provincias
    vacías: el lote se despachaba con `mrw` y el servidor lo rechazaba.
  - La línea de tiempo decía «delivery del comercio» cuando lo lleva el reparto de Rico y Más.
  - Un repintado que llegaba con un diálogo abierto se quedaba pendiente al cerrarlo («Calculando la entrega…»).
  - La ficha del combo no decía qué trae: ahora lo lista.
  - Al crear un destinatario en el checkout, un repintado antes de que llegara la libreta recargada volvía a la
    dirección predeterminada y se perdía la elección.
  - El reinicio de la demo no olvidaba el municipio que había elegido el visitante anterior (cuentas compartidas).

## H8. Nube (método)

- Las 25 migraciones pesan ~2,5 MB: no se pueden copiar a mano en `apply_migration`. Se aplican sin copiar su texto:
  `tools/nube/preparar.py <commit>` genera (1) `descarga.sql`, que solo encola con `pg_net` un GET por archivo al
  commit fijado del repo público, y (2) un bloque por archivo que busca en `net._http_response` la respuesta con el
  **sha256** de ese archivo en ese commit y la ejecuta; si no está o no coincide, falla sin tocar nada. Cada bloque
  va en su propio `apply_migration` con el nombre del archivo y después se compara la huella de Tumbo.
- Probado en local con sustitutos de `pg_cron` y `pg_net` (la base local no los trae, así que el código que programa
  trabajos nunca se había ejecutado) y con trabajos ajenos de señuelo (`tumbo-*`, `iamigo-*`, `cem_*`, uno sin
  nombre y uno ajeno cuyo comando menciona `rym_privado`): las 25 se aplican, quedan 12 trabajos `rym-*`, las 12
  tareas corren sin error, reprogramar es idempotente, ningún señuelo cambia y la limpieza de
  `cron.job_run_details` solo borra el historial de los `rym-*`. Fuera de `rym` y `rym_privado` el catálogo solo
  cambia en `pg_trgm` y `unaccent`, que en la nube ya existen en `extensions` (`if not exists` no hace nada).
- El proyecto tiene pg-safeupdate en las conexiones de la API (rechaza `UPDATE`/`DELETE` sin `WHERE`) y la base
  local no: se revisaron las 25 migraciones y no hay ninguna sentencia así.

## H8. Nube (hecho, 8/12/2026)

- **Huella doble.** Antes de la primera migración se tomó la línea base de dos consultas de solo SELECT:
  `tools/comparar-huella-tumbo.sql` (9 categorías de Tumbo) y `tools/huella-ajena.sql` (11 categorías de todo lo que
  no es de Rico y Más: 1.916 funciones, 668 relaciones, 469 políticas, 184 disparadores, 30 trabajos de pg_cron,
  18 buckets, 10 extensiones, 6 disparadores de eventos, 27 permisos por omisión, 27 esquemas y 31 roles). Después
  de **cada** migración se compararon las 20 categorías: las 30 veces salió `TODO_IGUAL`.
- **30 migraciones aplicadas** una a una: la descarga con pg_net (`rym_descargar_migraciones`), las 25 del repo (commit `2bb09f3`, cada una
  verificada por sha256 antes de ejecutarse), `20261208100000_rym_carnets_rls`, `20261208110000_rym_comunicacion_fechas`,
  `20261208120000_rym_sistema_cron_acotado` (las tres, ver abajo; mismo md5 del código en la nube y en local) y
  `20261208130000_rym_limpiar_pruebas_nube` (solo datos: las cuentas de prueba que dejé yo, ver abajo).
- **Estado en la nube:** 143 tablas en `rym`/`rym_privado`, 700 funciones, 12 trabajos `rym-*` en pg_cron (cada uno
  solo llama a `rym_privado.correr_tarea('<tarea>')`), 3 buckets (`rym-publico` público; `rym-espera` y
  `rym-privado` privados), la demo sembrada (9 cuentas, 45 productos, 20 pedidos, 168 municipios).
- **Funciones de borde:** `rym-archivos` y `rym-envios` desplegadas con `verify_jwt = false`, como `tumbo-archivos` y
  `tumbo-envios` (autentican con la sesión de Rico y Más, el secreto de la tarea o la clave de servicio). Las 25
  funciones de borde ajenas siguen con la misma versión y el mismo hash. `rym-envios` responde 401/403 sin
  autorización; `rym-archivos` sube y firma (el recorrido E2E entrega con foto contra la nube).
- **Configuración:** `assets/js/rym-config.js` ya apunta al proyecto con la clave publicable (`sb_publishable_…`).
- **Asesores de Supabase (solo lo de `rym`):** seguridad: 0 `function_search_path_mutable`; `rls_enabled_no_policy`
  (141, por diseño: nadie lee las tablas directo) y `*_security_definer_function_executable` (285 + 285: el diseño de
  RPC, igual que Tumbo). Rendimiento: 20 claves foráneas sin índice (catálogos pequeños y columnas que casi no se
  filtran) y 114 índices «sin uso» (la base es nueva y casi no tiene tráfico): no se tocan ahora.
- **RLS en carnets.** El asesor no lo marca (`rym_privado` no se expone), pero `carnets_direccion` y `carnets_pedido`
  eran las únicas tablas de Rico y Más sin RLS y guardan el dato más sensible. La migración
  `20261208100000_rym_carnets_rls` lo activa; las funciones que las leen son `security definer` del mismo dueño y
  siguen igual (probado en local con el canario y api-cuentas, api-integracion y api-integracion2).
- **Fechas en el chat.** La CI (que aplica las migraciones en una base nueva) encontró que `ocultar_contacto`
  tomaba «23/10/2026» por un fijo de Cuba (8 cifras que empiezan por 2) y lo ocultaba; estaba también en la nube.
  En local no se veía porque `rym_local` tenía una versión anterior de la función: las bases locales de trabajo se
  habían desfasado de las migraciones. `20261208110000_rym_comunicacion_fechas` lo corrige. La CI también fallaba
  en una prueba heredada de Tumbo (la pasarela no deducía la base cuando PostgREST corre como root): corregido en
  `tools/supabase-local/pasarela.js`.

- **admin/sistema en el proyecto compartido.** `rym_sistema` recorría entero `cron.job_run_details`, que es de todas las
  apps (42 trabajos, ~460.000 filas, 122 MB, solo índice por `runid`): 4 s, y la API corta a los 3 s (`anon`), así que
  admin/sistema no cargaba en la nube. `20261208120000_rym_sistema_cron_acotado` lee solo las últimas 50.000 corridas
  por rango de la clave primaria (0,18 s; la primera llamada con la caché fría todavía ronda los 3 s).
- **La base compartida se traba unos segundos.** Los registros de Postgres muestran statement_timeout en RPC `rym_*`
  livianas (`rym_mas_vendidos`, `rym_cobertura_municipio`, `rym_acceder`, `rym_legales`…) justo cuando arrancan a la
  vez las 8 tareas de pg_cron de cada minuto de todas las apps (y un checkpoint): en esas ventanas hasta las tareas de
  IAM-IGO tardan 8 s. No es una consulta nuestra lenta (`rym-envios`: p50 0,09 s). El cliente ahora repite solo una
  llamada que la base deshizo (57014, 40P01, PGRST002), hasta dos veces; un 502/504 no se repite.
- **Suites contra la nube** (`RYM_NUBE=1`, el sitio en local con el backend de la nube): el recorrido completo,
  `verificar-beta` (25), catálogo (19), comunicación (16), crecimiento (12), editores (4), fundaciones (16),
  integración (4 + 9), logística (19), pagos (17), plataforma (23) y cuentas (14), sin fallos. Logística, pagos y
  plataforma fallaron antes por tiempos (la traba de arriba y una espera fija de 1,5 s en una prueba) y por
  `rym_sistema`; pasaron después de corregirlos. De la API, las 8 suites que no registran cuentas: catálogo (136/1),
  comunicación (62), crecimiento (83), Cuba (55), integración (2 + 3), logística (84) y plataforma (10). El único
  fallo fue el reinicio final de catálogo, cortado a los 3 s durante un checkpoint de 51 s de la instancia: el
  reinicio tarda 0,9–2,3 s en la nube (0,19 s en local), así que con la base cargada se pasa. El cliente ya lo
  repetía; ahora también `R.reiniciar` de las suites (57014/40P01, hasta dos veces: la transacción se deshace
  entera).
- **Error mío: las suites de la API no se corren en la nube sin `RYM_SUPERADMIN`.** `verificar-beta`, `e2e-cuentas` y
  `verificar-rls` registran compradores de prueba (`…@correo-demo.test`, `prueba+…@ejemplo.com`); para el servidor
  son personas reales y dos hicieron pedidos (RM-2026-00435…00439, pagos PAG-2026-00007…00011). Desde entonces el
  reinicio de la demo con `superadmin@demo.ricoymas` se niega («Hay datos de personas o comercios reales»), que es
  lo correcto en producción. Detuve el lote de la API después de `api-crecimiento` (sus fallos venían de eso).
  `20261208130000_rym_limpiar_pruebas_nube` borra solo esas cuatro cuentas por correo exacto y lo suyo (5 pedidos,
  5 pagos, sus envíos, eventos y riesgo, y libera el stock reservado); si encuentra algo más, no borra nada. Probada
  en local reproduciendo lo mismo (y que si sobra algo, falla sin borrar). Aplicada en la nube tras confirmarlo en
  el chat: borró 4 cuentas, 5 pedidos y 5 pagos, el stock reservado volvió a 0, la huella salió `TODO_IGUAL` y la
  demo se reinició con `superadmin@demo.ricoymas`. Para que no se repita, esas suites (`verificar-rls`,
  `api-cuentas`, `api-fundaciones`, `api-pagos`, `e2e-cuentas`; en `verificar-beta`, solo su prueba de registro) se
  niegan a correr contra la nube sin `RYM_SUPERADMIN` (`R.exigirRealEnNube`, en `tools/reinicio-comun.js`).
- **La CI nunca había pasado entera.** Además de las fechas: las primeras suites de la API empezaban mientras
  PostgREST cargaba el esquema (503, PGRST002) y `levantar.sh` ahora espera su 200; el simulacro de respaldo contaba
  las funciones `public.tm_` (resto del renombrado). Y las bases locales de trabajo estaban desfasadas de las
  migraciones (cuatro funciones con versiones viejas): se rehicieron y ahora coinciden función por función con una
  base nueva.

## H9. Publicación y entrega (8/12/2026)

- `npm run build` al día (`generar_paginas.py --comprobar`, `fuentes.py --comprobar`); la CI completa (canario, lo
  generado y `verificar-todo.js`: API, navegador con backend y modo local) en verde.
- Capturas de las 13 pantallas a 375 px (con el dedo) y a 1280 px en `docs/capturas/`.
- Huella final `TODO_IGUAL` (Tumbo y las 11 categorías de todo lo ajeno); las 25 funciones de borde ajenas con la
  misma versión y el mismo hash; el sitio publicado de Tumbo entra con su cuenta demo en modo remoto.
- El PR a `main` es lo último. El repo ya tiene GitHub Pages activado (`has_pages`); al fusionarlo se publica en
  https://rengifojjrr.github.io/rico-y-mas/ (lo que sirve Pages depende de la rama y carpeta elegidas en Settings →
  Pages: tiene que ser `main`, raíz).

## Catálogo de comida: curaduría (8/12/2026)

Pedido de Juan: traer todos los productos de comida de Supermarket 23 (mismos proveedores), elegir cuáles se
publican y a qué precio, y que el marketplace se vea lleno con las fotos del proveedor mientras tanto.

- **Extracción: bloqueada, sin forzar nada.** El sitio no trae productos en el HTML ni en el sitemap (245
  categorías, sin fichas); el catálogo solo sale por su API de búsqueda. Su servidor de acceso responde 403 de
  Cloudflare a este contenedor, y el sistema de permisos de la sesión negó la consulta directa a la API de búsqueda.
  No se usó la clave de cliente que su configuración publica ni se intentó saltar ningún bloqueo. Nada de sus datos
  está en este repo (es público y la regla es: solo datos inventados).
- **Herramienta de curaduría:** artefacto privado «Curaduría del catálogo» (claude.ai, del dueño). Carga un
  catálogo en JSON o CSV (id, nombre, marca, categoria, presentacion, precio, costo, foto, url, proveedor,
  descripcion); cada producto es una tarjeta con su foto, Sí/No, nuestro precio (regla: referencia ± %, terminación
  ,99) y la categoría de Rico y Más (sugerida por palabras clave, editable). Las decisiones se guardan en la base
  del artefacto (el equipo ve las mismas) o, sin ella, en el navegador. Exporta el CSV de «Carga masiva» del Seller
  Center en partes de 200 filas, y un JSON de decisiones con la foto de cada producto.
- **Comprobado:** las 40 filas de ejemplo exportadas pasan `rym_importar_productos` (simulado, local): 40/40. La
  primera prueba dio 8 errores (carnes y frutas no tienen el atributo «presentación»): ahora esa presentación va
  en la descripción.
- **Límites:** la carga por CSV no lleva fotos (se suben en la ficha o en lote aparte) y el visor de artefactos no
  muestra fotos de otros sitios (dibuja el empaque); fuera del visor, la foto por URL se ve.
- De paso: la ayuda de la carga masiva decía «IVA general (16 %)» (resto de Tumbo); ahora «hoy 0 %», como la ficha.

## Catálogo ampliado y fotos (9/12/2026)

Pedido de Juan: que la demo se vea como la tienda real, llena y con fotos reales y bonitas (no del producto exacto).

- **Catálogo: de 45 a 112 productos** (`20261209100000_rym_catalogo_ampliado.sql`): 67 productos genéricos de comida,
  aseo y limpieza de los tres comercios de la demo, con marcas inventadas. `rym_privado.sembrar_ext_catalogo_lleno`
  los vuelve a sembrar en cada reinicio de la demo. El modo local (`rym-datos.js`, versión 8) lleva los mismos.
- **Nube:** aplicada el 9/12 después de pasar el canario, las 12 suites de API sobre una base local limpia y el SELECT
  del estado vivo (sin SKU repetidos; SEL-009, SEL-014 y SEL-022 aprobados y de prueba). Después: 112 productos (109
  publicados), todos indexados, y la huella de Tumbo y de lo ajeno igual en las 20 categorías.
- **Imágenes:** `assets/img/fotos/<img>.webp` (si existe) gana sobre la ilustración `assets/img/<img>.svg`.
  `generar_paginas.py` escribe la lista de fotos en `rym-ui.js` y falla si un producto de la demo no tiene ni foto ni
  ilustración (antes eso era un 404 silencioso). Las 67 nuevas tienen ilustración de respaldo
  (`tools/generar_imagenes.py`).
- **Fotos (111 de 112):** las de Wikimedia Commons se descartaron (Juan: «están horribles»; eran fotos de
  aficionado). Las que hay son fotografía profesional y real:
  - 64 de Foodiesfeed (CC0, comida). Se descartó todo lo que el propio sitio marca como generado con IA:
    descripción «AI-generated», etiqueta «ai food photography», autor «AI-Generated Food Photography» o cuadradas de
    3072 px.
  - 39 de Burst, el banco de Shopify: aseo, limpieza, hogar, carnes de cerdo y algunos de despensa. Su licencia
    permite el uso comercial y la modificación sin exigir crédito, pero prohíbe venderlas o montar con ellas un banco
    que compita. Se acredita igual al fotógrafo. Su `robots.txt` cierra la búsqueda, pero no el sitemap ni las
    páginas de foto: se eligió desde el sitemap (24 403 fotos).
  - 8 de rawpixel por Openverse (CC0): arroz, saco de arroz, arroz de 5 lb, ventilador, bolsas de basura, latas
    de refresco (tapas verdes, sin marca), malta (botellas sin etiqueta) y mayonesa (un plato con mayonesa encima).

  Revisadas una a una a tamaño completo, sin marcas a la vista: los textos que se ven son genéricos, como «Brown
  Sugar» en el sobre de azúcar. Se descartaron las que confundían: un refresco que parecía cerveza, un ventilador
  abstracto y unos pañales revueltos (se cambiaron por un cuarto de bebé con el cambiador). Crédito de cada una en
  `CREDITS.md`. Recortes a 640 × 640 en WebP: 4,5 MB en total; el service worker no las precarga, las guarda al
  verlas.
- **Fuentes que no se usan:** StockSnap, Pexels, Pixabay, Rawpixel (su sitio) y Kaboompics bloquean a los agentes de
  Claude en su `robots.txt`, y Unsplash quedó denegado. Openverse sin clave da unas 200 consultas al día; se agotó el
  9/12 a las 00:37 UTC.
- **Lo que falta (1 producto, con su ilustración):** carne de almuerzo en lata. No hay foto libre y bonita sin marca
  en Foodiesfeed ni en Burst, y en Openverse solo salen anuncios antiguos con marca (SPAM, Liebig, Rex) y fotos de
  archivo en blanco y negro. Se descartaron también latas de refresco con marcas de cola a la vista y botellas de
  malta con etiqueta.
- **Lo aproximado (para que Juan lo sepa):**
  - malanga y yuca muestran raíces (zanahoria, chirivía), no malanga ni yuca;
  - guayaba muestra un puesto de frutas tropicales;
  - licuadora, un batido;
  - olla de presión, olla multiuso y cocina de inducción, ollas y sartenes al fuego;
  - chícharos, garbanzos secos;
  - frijoles colorados, un guiso de frijoles;
  - vinagre, un aliño casero en frasco;
  - refresco de cola en lata, tapas de latas verdes (no se ve el refresco);
  - malta, botellas ámbar sin etiqueta (parecen de cerveza);
  - mayonesa, un plato con mayonesa por encima.

  Cuando haya fotos del producto real, se cambian por las del vendedor.
- **Pruebas ajustadas al catálogo:** conteos de `verificar-rls` (42→109 y 45→112) y de `api-catalogo` (carnes 12,
  marca Cafetal Serrano con 3 productos, SEL-014 con 87). Corregido de paso: `api-cuba`, `api-integracion` y
  `api-integracion2` usaban la fecha UTC (o UTC−4 de Venezuela) como «hoy»; entre las 0:00 y las 5:00 UTC fallaban.
  Ahora usan la fecha de La Habana.

## Auditoría de seguridad (11/12/2026)

Los 16 puntos del encargo de seguridad, con su prueba cada uno: el informe es `docs/SEGURIDAD.md` (tabla, punto por
punto y la lista de lo que tiene que hacer Juan). Cinco migraciones nuevas (`20261211160000` a `20261211200000`:
subidas, reparto, fuerza bruta, alertas y permisos) y la función de borde `rym-archivos` (v5), aplicadas en la nube
una a una con la huella de Tumbo igual después de cada una. La política de contenido (CSP) va en todas las páginas
y solo las dos de pago admiten Square. Las 45 suites, en verde contra la base local.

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

- Liquidación al comercio: la pantalla ya no pide datos de Venezuela, pero falta que Juan defina cómo se le paga
  al comercio en Cuba (la cuenta en EE. UU. por ACH es un supuesto).

## Fotos de portada (12/12/2026)

- El encargo para el agente que genera las imágenes está en `docs/ENCARGO-FOTOS.md`: 25 archivos con su tamaño
  exacto, zona de texto, zona segura, prompt y control de calidad. Son las medidas que usará la integración.
- Llegaron las 25 (subidas a `main` en `rym-fotos/`, ahora en `referencias/fotos-ia/` con su `manifiesto.json`). El
  agente puso el logo como sello flotante en categorías, combos, banners y Nochebuena, aunque el encargo no lo pedía;
  Juan decidió dejarlas así («usalas como estan»).
- Integradas (WebP en `assets/img/portada`, `assets/img/banners` y `assets/img/fotos/categoria-*`):
  - carrusel de la portada (`rym-mod-portada-tienda.js`, solo en `tienda/inicio`): 3 fotos, más Nochebuena en
    segundo lugar del 1 al 22 de diciembre (hora de La Habana; después ya no se llega al 24). Rota cada 7 s, se
    detiene al pasar el ratón o el foco y del todo si la persona lo maneja; tiene pausa, no rota con «reducir
    movimiento» y en el celular admite deslizar;
  - círculos y página de categorías con la foto de campaña, solo las categorías con algo a la venta (hasta 8);
  - las fotos de los 4 combos familiares (800 px);
  - dos banners de la casa, carnes y bebidas, que solo salen si su categoría tiene productos;
  - `assets/img/app/compartir.jpg` como vista previa al compartir (sustituye a `compartir.png`).
- Prueba: `tools/e2e-catalogo.js` («portada: carrusel accesible…»). El presupuesto de peso de la tienda sube 5 KB por
  la portada (`tools/e2e-plataforma.js`).

## Ficha de producto y compra (28/12/2026)

La ficha, las listas y el pago, para que se compre sin buscar el botón. Mismo diseño, letra y colores; capturas de
antes y después en `docs/capturas/2812/`. Prueba: `tools/e2e-ficha.js`.

- **Ficha:** cabecera de una fila en el celular (el buscador, detrás de su lupa), foto que cede sitio, y nombre, precio,
  cantidad (atajos 1 · 2 · 4 y − +) y «Agregar · $23,10» sin bajar en 360 × 740 y 375 × 812. Medido con los 78
  productos del catálogo real. Al bajar, barra fija con la cantidad y el mismo botón. El total del botón es un cartel:
  el que cobra es el del servidor (`rym_pedido_cotizar` y `rym_pedido_crear`).
- **Ubicación, una vez:** arriba. La ventana ya no sale al entrar: al agregar el primer producto o al tocarla. El aviso
  es de una línea y con «Entendido» no vuelve.
- **Filtros a la vista:** categoría y precio, cada uno con su número. No hay «llega hoy o mañana»: todo el catálogo tiene
  el mismo plazo (1–2 días) y el filtro no filtraría nada.
- **Envío gratis:** «te faltan $X» sale de la regla de la zona (`rym.zonas_entrega.gratis_desde_usd`), solo cuenta lo que
  de verdad se puede llevar y sin regla no se dice.
- **Completa tu compra:** primero lo que falta para la comida (arroz, frijoles, aceite…). No dice «con esto comen 4»: el
  catálogo no trae raciones y no se inventan.
- **Lo que sale mal:** agotado en la ficha y a mitad de compra, sin resultados, sin conexión, tarjeta rechazada y corte al
  cobrar (no deja pagar dos veces: primero «Comprobar el pago»).

## Tres guías, esperando el «publica» de Juan (28/12/2026)

- `/guias/` y tres guías que escribe `tools/guias.py`: la compra del mes con
  50, 100 y 150 dólares; qué comida aguanta sin refrigerador; la carne por
  libra. Ni un precio a mano: salen del catálogo publicado y se rehacen con
  «Precios al día»; lo agotado se cae solo de las listas.
- Los tiempos de comida sin frío son de los CDC y la FDA, enlazados.
- `REVISADA` (en `tools/guias.py`) es la fecha de la última revisión del texto:
  se cambia a mano.
- Pendiente: quién las firma, y medir cuántos tocan el botón. La tienda ya
  cuenta sus pasos (`rym_analitica_registrar`), pero no conoce `guia_boton`:
  pide una migración y un script en las guías, que hoy no llevan ninguno.

## Todo listo para mudar el sitio a Cloudflare Pages (28/12/2026)

- `tools/armar_sitio.py` deja en `sitio/` (fuera de git) solo lo que se
  publica, por lista blanca, con `_headers` y `_redirects`.
- `tools/comprobar-sitio.js` revisa el sitio ya servido: cada página en su
  dirección, lo que no es del sitio en 404, cabeceras, service worker y la
  tienda sin señal.
- `404.html` propia (también para GitHub Pages).
- Los pasos, con lo que se toca en Cloudflare y en GoDaddy y cómo volver
  atrás: [CLOUDFLARE.md](CLOUDFLARE.md). El DNS no se ha tocado.

## La tarjeta «te llega una compra» (28/12/2026)

- `assets/js/rym-mod-tarjeta.js`: en las gracias (con el pago confirmado) y en
  el pedido mientras va en camino, una imagen para la familia: «Mamá, el jueves
  te llega una compra», con las fotos de lo que va y quién la manda.
- Se dibuja en el teléfono de quien compra (un `canvas`): no pasa por el
  servidor. Sin precios, sin la dirección y sin el número del pedido.
- El día es el que ya promete el pedido (`rym_pedido_envio`), en hora de Cuba;
  sin fecha, no se dice ninguna.
- No se manda sola: el botón abre la lista de compartir del teléfono; en la
  computadora guarda la imagen y abre WhatsApp con el mensaje escrito.
- No sale en pedidos por pagar, cancelados, entregados, con reclamo, con la
  dirección mal o con la cancelación pedida.
- Pruebas: `tools/e2e-tarjeta.js`.

## Buscadores: la raíz, una página por comida y precios al día (28/12/2026)

- **La raíz es la tienda.** `ricoymass.com/` ya no salta: `index.html` es la
  misma página que `app/tienda/inicio.html` (que la declara canónica), con sus
  enlaces y su texto legibles sin JavaScript. Los enlaces viejos con consulta
  de acceso (`?volver=`, `?registro=1`…) siguen yendo a `entrar.html`
  (`assets/js/rym-raiz.js`).
- **Una página por producto y combo** (`/comida/<nombre>/`) y una por
  categoría (`/categoria/<id>/`), quietas, sin JavaScript y con el aspecto de
  la tienda (`tools/maqueta.py`, `tools/paginas_comida.py`,
  `assets/css/rym-paginas.css`). El botón abre la ficha con `?agregar=1`, que
  mete **uno** en el carrito por el camino de siempre y limpia la dirección.
  Agotado: sigue y lo dice. Retirado: manda a su categoría. La dirección se
  pone una vez (`tools/direcciones-comida.json`) y no cambia aunque se corrija
  el nombre.
- **Los precios salen de la base**, no de `catalogo-inicial.json`:
  `tools/catalogo_publicado.py` lee lo que ve un visitante (clave publicable,
  solo lectura) y guarda `tools/catalogo-publicado.json`; de ahí salen también
  las seis páginas de aterrizaje. Con una respuesta vacía, un precio imposible
  o medio catálogo menos no guarda nada.
- **Acción «Precios al día»** (`.github/workflows/precios-al-dia.yml`): cada
  seis horas lee, rehace, revisa (`tools/e2e-buscadores.js --solo-archivos`) y
  publica solo si algo cambió. También a mano: Actions → Precios al día → Run.
- **Mapa del sitio limpio**: solo páginas que contestan una búsqueda, con la
  fecha de su último cambio. Fuera los resultados, las vistas de la app y la
  ayuda (se indexan por sus enlaces, pero las pinta la app).
- La ficha de la tienda y «Compartir por WhatsApp» apuntan a `/comida/…/`: el
  enlace llega con la foto y el precio del producto.
- Pruebas: `tools/e2e-buscadores.js` (precio por precio contra el catálogo,
  datos estructurados, títulos sin repetir, cero enlaces rotos, sin JavaScript,
  peso, 360 × 740 y 375 × 812, accesibilidad).
- Excepción anotada: la raíz pesa lo que la tienda (tope de 370 KB, no 300):
  es la app entera. Las páginas para buscadores pesan menos de 300 KB.

## Siguiente

Lo que depende de Juan (ver el informe del PR): logo vectorial, tarifas, catálogo y comercios reales, datos de pago,
secretos de correo y WhatsApp, dominio, respaldo (y lo de `docs/SEGURIDAD.md`), carnet, «Ley aplicable», pago al comercio en Cuba y los ajustes
`funciones_url` y `envios.funcion_url`.
