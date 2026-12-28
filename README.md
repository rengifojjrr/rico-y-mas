# Rico y Más — beta funcional

Base copiada de Tumbo Market (Marketplace@b95edf5, 8/12/2026); desde aquí evolucionan por separado.

Marketplace de comida y hogar: se compra desde el exterior (sobre todo Miami), se
paga en dólares y se entrega a domicilio a la familia en Cuba. **Tienda**, **Seller
Center**, **Backoffice** y **Reparto**
funcionando como una sola aplicación sobre un backend real (Postgres en
Supabase, con cuentas y sesiones propias). Lo que el comprador compra llega a la cola del seller, lo
que Finanzas concilia habilita la preparación, lo que Moderación aprueba
aparece en la tienda — para todos los usuarios a la vez.

> **Beta.** No se mueve dinero ni se crean guías por la API de un courier:
> los pagos se reportan y se concilian a mano y las guías se escriben al
> despachar; los datos de cobro y las tarifas de envío dicen cuándo siguen
> pendientes de configurar. Con backend, los datos son compartidos y solo el superadministrador
> puede reiniciarlos. Sin backend configurado, la app cae al modo local: cada
> navegador guarda su propia copia.

## Enlace

**https://ricoymass.com**

La raíz es el acceso: eliges una cuenta de prueba y entras. Publicado con
Cloudflare Pages desde `main`; cada `git push` lo actualiza ([docs/CLOUDFLARE.md](docs/CLOUDFLARE.md)). Los datos viven en
Supabase, en un espacio aislado dentro de un proyecto compartido (ver
[docs/BACKEND.md](docs/BACKEND.md)): lo que hace una cuenta lo ven las demás
al instante o en el siguiente sondeo de 20 segundos.

## Cuentas de prueba

Contraseña `demo1234`. Los perfiles **MFA** piden después el código `123456`.
Como su contraseña y su código son públicos, las cuentas de prueba nunca
tienen sesión elevada: no cambian los ajustes de la plataforma, no deciden
un KYC ni tocan el dinero, el expediente, los mensajes, el destino ni la
auditoría de las personas y los comercios reales. Eso lo hace una cuenta
real del equipo con su verificación en dos pasos (TOTP).

| Superficie | Rol | Correo | MFA |
| --- | --- | --- | --- |
| Tienda | Comprador | `comprador@demo.ricoymas` | — |
| Seller Center | Seller principal | `propietario@demo.ricoymas` | Sí |
| Seller Center | Gestor de precios | `precios@demo.ricoymas` | Sí |
| Seller Center | Operador | `operador@demo.ricoymas` | — |
| Backoffice | Superadministrador | `superadmin@demo.ricoymas` | Sí |
| Backoffice | Operaciones | `operaciones@demo.ricoymas` | Sí |
| Backoffice | Finanzas | `finanzas@demo.ricoymas` | Sí |
| Reparto | Repartidor | `repartidor@demo.ricoymas` | — |

También puedes entrar **como invitado** (navegas la tienda y armas carrito) o
**registrarte** como comprador: la cuenta queda creada al instante y solo ve
sus propios pedidos. Las cuentas son de Rico y Más: no sirven en ninguna otra
aplicación.

## Un recorrido que puedes probar completo

1. **Comprador**: elige dónde se entrega (por ejemplo, Plaza de la
   Revolución, La Habana). Busca y agrega productos o un combo. Si cambia a
   un municipio adonde algo no llega, la tienda lo marca «No llega» y lo saca
   del carrito.
2. **Comprador**, en el checkout: el destinatario en Cuba, con una persona
   autorizada a recibir, y la franja de entrega. Paga (por ejemplo, con Zelle)
   y reporta la referencia. El pedido nace «pago por verificar».
3. **Finanzas**: concilia el pago en la cola de conciliación.
4. **Seller principal u Operador**: acepta el pedido, lo prepara y lo entrega
   al reparto de Rico y Más.
5. **Repartidor** (app de Reparto): entrega con foto a la persona autorizada,
   o registra que no se pudo entregar.
6. **Comprador**: ve «Entregado» con la foto y quién recibió. Si la entrega
   falló, puede reprogramarla; a los 5 días sin reprogramar se cancela con
   reembolso.
7. ¿Problema? El comprador abre un **reclamo**: congela los fondos, el seller
   responde y **Operaciones** decide.

Todo deja rastro en **Auditoría** (Backoffice) y genera notificaciones en la
campanita de cada rol.

## Decisiones de producto

- **Patrones de Amazon adaptados** (ver
  [docs/INVESTIGACION-AMAZON.md](docs/INVESTIGACION-AMAZON.md)): buscador
  dominante, PDP con caja de compra, pedidos como tarjetas con acciones,
  Seller Central orientado a tareas con edición en línea, custodia visible por
  pedido.
- **Doble moneda**: Bs. como presentación, USD como referencia, tasa demo fija
  por pedido.
- **Permisos por ocultación**: lo que tu rol no puede usar no aparece en el
  menú; la URL directa devuelve un 403 explicado. Y detrás, el servidor: RLS
  en cada tabla y cada cambio de estado validado en Postgres
  ([docs/BACKEND.md](docs/BACKEND.md)).
- **Honestidad de demo**: toda operación financiera o logística declara que es
  simulada.

## Estructura

```
index.html            Acceso (única puerta de entrada)
app/
  tienda/             20 vistas — visitante y comprador
  seller/             21 vistas — Seller Center
  admin/              28 vistas — Backoffice
  acceso/              2 vistas — contraseña nueva e invitación
  ayuda/              11 vistas — centro de ayuda y textos legales (borrador)
sw.js · manifest.webmanifest · sin-conexion.html · sitemap.xml · robots.txt   PWA y buscadores (generados)
assets/js/
  rym-config.js        Conexión con Supabase (vacía = modo local)
  rym-plataforma.js    Errores del navegador y service worker (antes que todo)
  rym-datos.js         Datos semilla del modo local
  rym-store.js         Almacén de estado: API común y motor local
  rym-remoto.js        Motor remoto: caché + funciones rym_* de Supabase (fetch, sin librerías)
  rym-ui.js            Componentes compartidos
  rym-app.js           Armazones, navegación por rol y RBAC
  rym-vistas-*.js      Las vistas de cada superficie
  rym-mod-*.js         Módulos por dominio (archivos, QR, cuentas, catálogo, pagos, logística,
                      comunicación, crecimiento, plataforma); cada página carga los de su superficie
supabase/migrations/  Esquema, RLS, funciones de negocio y semilla
supabase/functions/   rym-archivos (firma subidas y descargas de Storage) y rym-envios (correo y WhatsApp)
.github/workflows/    CI en cada push (todas las suites) y respaldo diario cifrado
prototipo/            El prototipo original de Google Stitch (referencia)
docs/                 Investigación, especificación, arquitectura y cada dominio (docs/dominios/)
tools/                Generadores, fuentes, verificación E2E y Supabase local
```

## Desarrollo

```bash
npm ci                # dependencias de desarrollo: tailwindcss, playwright y axe-core
python3 serve.py      # http://localhost:8000
npm run build         # recompila estilos y regenera las páginas, el service worker y el sitemap
npm test              # 24 pruebas E2E en Chromium sobre localhost:8000, en modo local (no toca la nube)
npm run test:nube     # las mismas contra el sitio publicado (reinicia la demo compartida)
npm run test:api      # permisos rol por rol contra la API (requiere backend)
npm run test:todo     # todas las suites (API, navegador con backend y en local)
```

Cada push corre en GitHub Actions lo mismo que `verificar-todo.js` contra un
backend local (`.github/workflows/pruebas.yml`) y comprueba que lo generado
(páginas, service worker, recorte de iconos) está al día: después de cambiar
un archivo del sitio, `npm run build` (o `python3 tools/generar_paginas.py`)
y, si usaste un icono nuevo, `python3 tools/fuentes.py --recortar`.

Contra la nube, las suites que necesitan una cuenta real del equipo la
reciben en `RYM_SUPERADMIN=correo:contraseña:CLAVE_MANUAL` (la clave manual
de su verificación en dos pasos); en local (`RYM_PGDATABASE`) crean las suyas.

Las páginas de `app/` son cascarones generados: **no se editan a mano**. El
contenido vive en `assets/js/tm-vistas-*.js` y en los módulos
`assets/js/tm-mod-*.js`; las páginas nuevas se declaran en `tools/paginas/`.

Para trabajar contra el backend sin tocar la nube hay un Supabase mínimo en
local (Postgres + PostgREST + Storage y la función de archivos simulados, sin
Docker; `tools/supabase-local/levantar.sh`): ver
[docs/BACKEND.md](docs/BACKEND.md#probar-en-local-sin-la-nube).

## Documentación

- [Backend: datos, seguridad y API](docs/BACKEND.md) · [plan por olas](docs/PLAN-PRODUCCION.md) ·
  [puesta en producción](docs/PRODUCCION.md)
- Dominios de la ola 1: [cuentas](docs/dominios/cuentas.md) · [catálogo](docs/dominios/catalogo.md) ·
  [pagos](docs/dominios/pagos.md) · [logística](docs/dominios/logistica.md)
- Dominios de la ola 2: [comunicación](docs/dominios/comunicacion.md) · [crecimiento](docs/dominios/crecimiento.md) ·
  [plataforma](docs/dominios/plataforma.md)
- [Arquitectura de la beta funcional](docs/BETA-FUNCIONAL.md)
- [Estudio de Amazon y adaptaciones](docs/INVESTIGACION-AMAZON.md)
- [Especificación funcional](docs/ESPECIFICACION-FUNCIONAL.md)
- [Sistema de diseño](docs/DESIGN.md)
- Prototipo Stitch de referencia: [`prototipo/`](prototipo/) · [su arquitectura](docs/ARQUITECTURA-BETA.md)

El nombre **Rico y Más** y su identidad visual son provisionales.
