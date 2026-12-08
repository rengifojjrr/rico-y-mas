# Progreso de Rico y Más

Encargo: [`PROMPT-INICIAL.md`](PROMPT-INICIAL.md). Si la conversación se corta, se sigue desde aquí.

## Estado por hito

| Hito | Estado |
| --- | --- |
| H1. Base copiada | ✅ hecho |
| H2. Renombrado y canario | ⏳ siguiente |
| H3. Marca y limpieza de Venezuela | pendiente |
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

## Decisiones

- La huella se compara por resúmenes md5 por categoría (funciones, permisos, tablas, cron, buckets, políticas de
  storage); el detalle por función queda en el JSON para diagnosticar si algo cambia.
- El número de archivos en los buckets de Tumbo no cuenta como cambio (lo mueven sus usuarios): se informa aparte.

## Siguiente

H2: `tools/renombrar-desde-tumbo.js`, canario, migraciones renombradas en local y suites.
