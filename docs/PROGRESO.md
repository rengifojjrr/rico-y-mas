# Progreso de Rico y Más

Encargo: [`PROMPT-INICIAL.md`](PROMPT-INICIAL.md). Si la conversación se corta, se sigue desde aquí.

## Estado por hito

| Hito | Estado |
| --- | --- |
| H1. Base copiada | ✅ hecho |
| H2. Renombrado y canario | ✅ hecho |
| H3. Marca y limpieza de Venezuela | ⏳ en curso |
| H4. Lógica de Cuba | pendiente |
| H5. Combos, compra rápida y pagos | pendiente |
| H6. Pantallas del concepto y celular | pendiente |
| H7. Demo y E2E del recorrido completo | pendiente |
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

## Decisiones

- La huella se compara por resúmenes md5 por categoría (funciones, permisos, tablas, cron, buckets, políticas de
  storage); el detalle por función queda en el JSON para diagnosticar si algo cambia.
- El número de archivos en los buckets de Tumbo no cuenta como cambio (lo mueven sus usuarios): se informa aparte.

## Siguiente

H3: marca (Open Sans, paleta, logo, íconos) y limpieza de Venezuela (moneda, impuestos, hora, documentos).
