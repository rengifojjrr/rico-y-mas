# Instrucciones para Claude

## Rico y Más

Marketplace de comida y hogar: se compra desde el exterior (sobre todo Miami) y se entrega a la familia en Cuba.
Nace de una copia de Tumbo Market (`rengifojjrr/Marketplace`, commit `b95edf5`) y desde ahí evoluciona por separado.
**Tumbo no se toca nunca:** ni su repo, ni su base, ni sus buckets, cron, funciones de borde, cachés o `localStorage`.

- El encargo completo está en `docs/PROMPT-INICIAL.md`. El avance se lleva en `docs/PROGRESO.md`: léelo al empezar o
  al retomar.
- Las referencias de marca y del concepto están en `referencias/`: manual, logo, 13 pantallas en PNG, concepto de
  inicio y `municipios-cuba.json`.
- **Decisiones de Juan, que no se discuten ni se preguntan:**
  - el mismo Supabase compartido, con prefijo `rym`;
  - Cloudflare Pages (desde el 28/12/2026; antes GitHub Pages como Tumbo; ver `docs/CLOUDFLARE.md`);
  - la copia del código;
  - pagos como Tumbo (reportados y conciliados);
  - lo legal y OFAC ya está cubierto;
  - cada entrega se fusiona en `main` sin preguntar (Juan, 9/12/2026), con la CI en verde: Cloudflare Pages
    publica desde `main`;
  - la demo debe verse como la real: fotos reales y **bonitas** de producto (de bancos de fotos libres, con calidad
    de tienda; nada de fotos de aficionado) aunque no sean del producto exacto, sin marcas a la vista y con crédito
    en `CREDITS.md`.
- **Excepción a la regla 3 de abajo,** autorizada por Juan el 8/12/2026: las migraciones de esta app se aplican sin
  esperar su «aplica». Antes tienen que pasar en verde el canario (`tools/canario-aislamiento.js`), las pruebas en el
  Supabase local y el SELECT del estado vivo. Se aplican una a una y, después de cada una, se comprueba la huella de
  Tumbo.

<!-- supabase-compartido:inicio -->
## Cómo se trabaja en este repo (heredado de Tumbo)

- **Sin framework:** HTML generado, Tailwind compilado y JS plano (`assets/js/rym-*.js`) que llama a
  `/rest/v1/rpc/rym_*`. Las páginas de `app/` son cascarones generados por `tools/generar_paginas.py`:
  **no se editan a mano**. El contenido vive en `assets/js/rym-vistas-*.js` y en los módulos
  `assets/js/rym-mod-*.js`; las páginas nuevas se declaran en `tools/paginas/*.json`.
- **Generar:** `npm run build` (estilos, páginas, service worker y sitemap). Si usas un icono nuevo,
  `python3 tools/fuentes.py --recortar`. La CI comprueba que lo generado está al día
  (`generar_paginas.py --comprobar`, `fuentes.py --comprobar`).
- **Servidor:** cada cambio de datos pasa por una función `public.rym_*` (`security definer`, `search_path` vacío) que
  valida sesión, rol, propiedad y estado en una sola transacción. Las tablas viven en `rym` (RLS activo y sin
  políticas: nadie las lee directo). Los contratos entre dominios van en `rym_privado`.
- **Migraciones:** solo agregan; una por dominio y ola; terminan con los permisos por firma exacta de sus `rym_*`
  nuevas: `revoke … from public, anon, authenticated` y `grant execute … to anon` (nunca `authenticated`: la API la
  llama solo anon; lo vigila `tools/api-seguridad.js`). Se aplican una a una (ver «Excepción a la regla 3» arriba).

## Pruebas

```bash
npm ci                                                    # playwright, axe-core, tailwind
tools/supabase-local/levantar.sh rym_local 54350 54351    # Postgres 16 + migraciones + PostgREST 12.2.3 + pasarela
python3 -m http.server 8099 --bind 127.0.0.1              # el sitio
K=$(node tools/supabase-local/pasarela.js --clave)
RYM_PGDATABASE=rym_local RYM_SUPABASE_URL=http://127.0.0.1:54351 RYM_SUPABASE_KEY=$K \
  node tools/verificar-todo.js http://localhost:8099      # API, navegador con backend y modo local
node tools/canario-aislamiento.js                         # el canario: nada de Tumbo ni ajeno llega a la base
```

- `npm test` corre el canario y después las pruebas E2E en modo local (sin backend).
- `tools/api-*.js` prueban reglas y permisos por la API; `tools/e2e-*.js`, el navegador (arnés `tools/e2e-comun.js`).
- Las suites reinician la demo del backend que usan: contra la nube hace falta `RYM_NUBE=1`.
- Con la base local (`RYM_PGDATABASE`) las suites crean cuentas reales de prueba con su 2FA.
- Las suites que registran cuentas (`verificar-rls`, `api-cuentas`, `api-fundaciones`, `api-pagos`, `e2e-cuentas`; en
  `verificar-beta`, solo su prueba de registro) se niegan a correr contra la nube sin `RYM_SUPERADMIN`: para el
  servidor son personas reales y sus pedidos bloquean el reinicio de la demo (`tools/reinicio-comun.js`).
- Huella de Tumbo: `tools/comparar-huella-tumbo.sql` (solo SELECT) después de cada migración aplicada en la nube.

## Supabase compartido: cada app toca solo lo suyo

El proyecto de Supabase `vajbsfgojtunamhrzrpf` lo comparten varias apps de Juan (IAM-IGO, CEM, Tumbo (Marketplace), Pasarelas, Mi tienda, Cotizaciones interactivas, Registro forestal, FB 360, Orlando (KKG), Tabaco y otras).
**Lo de esta app (Rico y Más) es:** los esquemas `rym` y `rym_privado`, las funciones `public.rym_*`, los trabajos de pg_cron, las funciones de borde y los buckets `rym-*` y los secretos `RYM_*`. Todo lo demás, aunque esté en `public`, es de otra app.

1. Solo se crea, cambia o borra lo de esta app. Nada ajeno: ni tablas, funciones, políticas, disparadores, buckets,
   trabajos de pg_cron, funciones de borde ni secretos.
2. Nada en bloque por exclusión. Un bucle sobre funciones, tablas, políticas o permisos (revoke/grant, search_path,
   propietario, `alter default privileges`) se filtra por el prefijo o el esquema de esta app (lista blanca), nunca
   «todo `public` menos…». Antes de aplicarlo, un SELECT que liste exactamente lo que toca, sin nada ajeno.
3. Nunca `supabase db push` ni `supabase db reset` sobre este proyecto (solo contra el Supabase local de Docker), ni
   volver a correr un volcado completo. Las migraciones se aplican una a una, cuando Juan dice «aplica».
4. No se mueven, borran, recrean ni cambian las extensiones (pgcrypto, pg_net, pg_cron…), los disparadores de
   eventos, los permisos por omisión de `public` ni el vault.
5. pg_cron: solo los trabajos con el prefijo de esta app, por nombre. Nada de `cron.unschedule` en bloque ni
   `delete from cron.job`.
6. `auth.users` es de todas: cada app tiene su disparador al crear un usuario (`cem_`, `estudio_`, `forest_`). Nunca
   se toca uno ajeno, y el propio no puede lanzar un error: si falla, nadie se puede registrar en ninguna app.
7. Storage: solo los buckets y las políticas con el prefijo de esta app, y toda política filtrada por `bucket_id`.
   Una política sin ese filtro abre los archivos de todas las apps.
8. Los secretos de las funciones de borde son de todo el proyecto: nombres con el prefijo de esta app, y nunca
   `supabase secrets unset` ni sobrescribir uno ajeno.
9. `drop … cascade` solo después de un SELECT de dependencias que muestre que todo lo que arrastra es de esta app.
10. Antes de una limpieza en bloque o de «empezar de cero», listar exactamente qué se borra y comprobar que no hay
    nada de otra app. En la duda, preguntar a Juan antes de aplicar.

**Ojo en este repo.** Nace de una copia de Tumbo (Marketplace@b95edf5): nada con `tumbo`, `tm_` ni `tumbo-` puede
llegar a la base (lo vigila `tools/canario-aislamiento.js`). `tools/retirar-rym.sql` termina en
`drop schema rym cascade`: antes, el SELECT de dependencias de la regla 9.

### IAM-IGO cobra con Stripe desde aquí: no tocarlo

1. No modificar, borrar ni recrear nada de: el esquema `iamigo`, las funciones `public.iamigo_*`, los trabajos de
   pg_cron cuyo nombre empieza por `iamigo-` ni las funciones de borde `iamigo-stripe-*`.
2. Toda migración que recorra «todas las funciones», tablas o permisos (revoke/grant en bloque, search_path,
   propietarios) debe excluir `nspname = 'iamigo'` y `proname like 'iamigo\_%'`. Comprobar con un SELECT antes de
   aplicarla que no aparece ninguna de IAM-IGO.
3. No mover, borrar ni recrear las extensiones pgcrypto, pg_net ni pg_cron.
4. Nada de `cron.unschedule` en bloque, `delete from cron.job`, `supabase db push` ni `supabase db reset` sobre este
   proyecto.
5. Antes de cualquier limpieza masiva o «empezar de cero», listar exactamente qué se borra y confirmar que no hay
   nada de IAM-IGO.
6. En la duda, preguntar al dueño antes de aplicar.
7. IAM-IGO tiene un vigilante que deshace en un minuto cualquier cambio de permisos sobre sus funciones: si «no se
   queda» un cambio, es por esto. No lo quites.
<!-- supabase-compartido:fin -->
