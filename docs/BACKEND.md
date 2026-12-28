# Backend de Rico y Más (Supabase)

La beta funciona en dos modos con la **misma interfaz y las mismas pantallas**:

| Modo | Cuándo | Dónde viven los datos |
| --- | --- | --- |
| **Remoto** | `assets/js/rym-config.js` trae `supabaseUrl` y `supabaseKey` | Postgres de Supabase, compartido por todos los usuarios |
| **Local** | la configuración está vacía | `localStorage` de cada navegador (demo sin conexión) |

En modo remoto el distintivo del encabezado de los paneles dice **BETA** con
una nube; en modo local, **DEMO**.

## Dónde vive: aislado dentro de un proyecto compartido

Rico y Más se aloja en el proyecto Supabase **cotizaciones-interactivas**, que
también usan otras aplicaciones. Está montado para que **nadie más lo vea** y
para **no tocar nada** de lo que ya hay:

- **Esquema propio y oculto.** Los datos están en el esquema `rym`
  (ayudantes y semilla en `rym_privado`). La API no expone esos esquemas y
  los roles `anon` y `authenticated` no tienen ni permiso de uso: no se pueden
  leer ni listar por `/rest/v1`, por GraphQL ni desde el panel de otra app.
- **Cuentas propias.** Rico y Más no usa Supabase Auth: tiene `rym.usuarios`
  (contraseñas con bcrypt) y `rym.sesiones` (token aleatorio de 32 bytes; en
  la base solo su SHA-256). Así:
  - no crea filas en `auth.users`, por lo que no dispara los disparadores de
    alta de las otras aplicaciones;
  - las cuentas demo de Rico y Más (con contraseña pública) **no sirven** para
    entrar en ninguna otra aplicación del proyecto;
  - los usuarios de las otras aplicaciones no tienen cuenta en Rico y Más.
- **Una sola puerta.** Lo único visible son las funciones `public.rym_*`. Cada
  una recibe el token de sesión, valida rol, propiedad y estado, y responde
  solo con lo que ese rol puede ver. La función de archivos `rym-archivos`
  y los buckets `rym-publico`, `rym-espera` y `rym-privado` de Storage
  también pasan por ellas: quién sube o ve cada archivo lo deciden las
  `rym_archivo_*`.

Para quitar Rico y Más del proyecto basta con ejecutar
[`tools/retirar-rym.sql`](../tools/retirar-rym.sql). Antes de borrar
comprueba que los esquemas son los de Rico y Más y que ningún objeto de otra
aplicación depende de ellos (si algo no cuadra, se detiene sin tocar nada);
después borra los dos esquemas y las funciones `public.rym_*` **por firma
exacta** (una función de otra aplicación con el mismo nombre no se toca), y
de los buckets de Rico y Más sus archivos (el bucket, solo si queda vacío; donde
Storage no deja borrar por SQL, avisa para vaciarlo desde el panel; ningún
otro bucket se toca). La función `rym-archivos` se borra desde el panel o
con `supabase functions delete rym-archivos`. La
primera migración usa `create schema rym` sin `if not exists`: si el nombre
ya estuviera ocupado por otra aplicación, falla en vez de adueñarse de él.

Las migraciones solo agregan sobre la base compartida (el conector de
Supabase pide confirmación humana para borrar o reescribir). Por eso, desde
la migración 6, `rym.cuotas` y los índices `rym.pedidos_ref_idx` y
`rym.pedidos_ref_clave_idx` (y su columna `ref_clave`) quedaron sin uso; se
pueden borrar a mano cuando convenga.

Los avisos del *Security Advisor* de Supabase sobre Rico y Más son esperados:
«RLS sin políticas» en `rym.*` (nadie lee filas directamente, a propósito)
y «función `SECURITY DEFINER` ejecutable por `anon`» en `public.rym_*` (es la
API: cada función valida la sesión de Rico y Más que recibe).

## Piezas

```
supabase/migrations/
  20261022170000_rym_esquema.sql     esquemas, tablas, auditoría inmutable, IDs, RLS de respaldo
  20261022170100_rym_nucleo.sql      sesiones, ayudantes y lectura por rol (rym_cargar)
  20261022170200_rym_funciones.sql   operaciones de negocio rym_*
  20261022170300_rym_semilla.sql     datos de la demo, reinicio y privilegios
  20261022170400_rym_endurecimiento.sql  topes, vencimientos, devoluciones y lectura acotada
  20261022170500_rym_ajustes.sql     topes por red, auditoría completa, referencia única y sin interbloqueos
  20261022170600_rym_cuentas_demo.sql  cuentas demo compartidas, colas de trabajo y auditoría por tramos
  20261022170700_rym_topes_demo.sql  topes de las cuentas demo sin bloqueos cruzados
  20261022170800_rym_acceso_demo.sql  acceso a las cuentas demo sin coste de bcrypt
  20261023100000_rym_fundaciones.sql  ola 0: ajustes, archivos, bandeja de salida, reembolsos y contratos
  20261023105000_rym_semilla_extensible.sql  reinicio de la demo extensible por dominio (sembrar_ext_<dominio>)
  20261023110000_rym_cuentas.sql     ola 1: cuentas y seguridad (2FA TOTP, sesiones, invitaciones, permisos, direcciones)
  20261023120000_rym_catalogo.sql    ola 1: catálogo y comercio (búsqueda, ficha, variantes, precios, kardex, CSV, KYC)
  20261023130000_rym_pagos.sql       ola 1: pagos y finanzas (pago, checkout, conciliación, reembolsos, tasa, liquidaciones, libro mayor)
  20261023140000_rym_logistica.sql   ola 1: logística y operación (cotización, envíos, guías, SLA, devoluciones, 360)
  20261023190000_rym_integracion_ola1.sql  integración de la ola 1: lo que cada dominio le pidió a otro
  20261024150000_rym_comunicacion.sql  ola 2: comunicación y confianza (envíos, chat, preguntas, reseñas, legales, reclamos v2, denuncias, soporte)
  20261024160000_rym_crecimiento.sql   ola 2: backoffice y crecimiento (ajustes, comisiones, moderación, riesgo, marketing, métricas)
  20261024170000_rym_plataforma.sql    ola 2: plataforma (tareas programadas, observabilidad, admin/sistema, demo_activa)
  20261024190000_rym_integracion_ola2.sql  integración de la ola 2: lo que cada dominio le pidió a otro
supabase/functions/rym-archivos/     función (Deno) que firma subidas y descargas de Storage, publica lo confirmado y borra lo descartado
supabase/functions/rym-envios/       función (Deno) que envía la bandeja de salida por Resend y la API de WhatsApp (si tiene los secretos)
supabase/functions/rym-square/       función (Deno) que cobra con tarjeta en Square y recibe sus avisos firmados (/webhook)
assets/js/rym-config.js                 URL y clave publicable del proyecto
assets/js/rym-plataforma.js             errores del navegador y service worker (antes que todo lo demás)
assets/js/rym-remoto.js                 motor remoto: llama a /rest/v1/rpc/rym_* con fetch (sin librerías)
assets/js/rym-mod-*.js                 módulos por dominio (archivos, QR, cuentas, catálogo, pagos, logística, comunicación, crecimiento, plataforma)
sw.js · manifest.webmanifest           PWA: el service worker y el manifiesto (los genera tools/generar_paginas.py)
docs/dominios/*.md                     cada dominio de las olas 1 y 2 por dentro (índice abajo)
docs/PRODUCCION.md                     puesta en producción: lo que falta y depende de la persona dueña del proyecto
.github/workflows/                     CI en cada push (pruebas.yml) y respaldo diario cifrado (respaldo.yml: espera sus secretos)
tools/respaldo.sh                      volcado, restauración y simulacro del respaldo
tools/retirar-rym.sql                quita Rico y Más del proyecto sin tocar nada más
tools/supabase-local/                  Postgres + PostgREST + Storage y función simulados, en local
tools/verificar-rls.js                 permisos rol por rol contra la API
tools/api-*.js                         reglas y permisos de cada dominio por la API
tools/verificar-beta.js                recorridos completos en navegador
tools/e2e-*.js                         pruebas en navegador de cada dominio (arnés: tools/e2e-comun.js)
tools/reinicio-comun.js                reinicio de la demo en las pruebas (con datos reales, con una cuenta real de pruebas)
tools/verificar-todo.js                todas las suites, con las mismas variables
```

## Modelo de seguridad

1. **Identidad**: `rym_acceder(correo, clave)` devuelve un token de sesión que
   vive 7 días (se renueva con el uso, con tope de 30) y se invalida con
   `rym_salir`. Tras 8 intentos fallidos desde una misma conexión en 15
   minutos, esa conexión queda frenada para esa cuenta (quien ataca desde su
   red no bloquea al dueño en la suya). Hay además topes por conexión y por
   cuenta, y este último no frena al dueño en una red desde la que entró o se
   registró esa semana; en las cuentas demo, cuya contraseña es pública, ese
   techo no existe (solo serviría para bloquearlas). Los accesos correctos de
   una cuenta desde una misma red también tienen tope (60 cada 15 minutos,
   con su propio mensaje), y un techo global de 120 comprobaciones de
   contraseña por minuto acota el coste de bcrypt en la base compartida
   (cada red aporta como mucho 40 por minuto, así que una sola no lo agota).
   La contraseña de las cuentas demo es pública: su acceso no usa bcrypt ni
   cuenta para esos techos, así que un aula o un CGNAT con muchas personas
   entrando a la demo no frena a nadie. La
   conexión se identifica con `cf-connecting-ip`, que fija el borde de
   Supabase; en IPv6 se agrupa por /56 —lo que un proveedor entrega a un
   hogar— y una IPv4 escrita como IPv6 cuenta como la IPv4. Un registro desde
   la web **siempre** nace `comprador` (el rol nunca viene del navegador) y
   tiene freno por conexión y un techo global.
2. **Lectura**: `rym_cargar(sesión)` devuelve de una vez lo que el rol puede ver:

   | Rol | Ve |
   | --- | --- |
   | Visitante | catálogo publicado de sellers aprobados, categorías, configuración |
   | Comprador | lo anterior + sus direcciones, carrito, pedidos, reclamos y avisos |
   | Seller principal | su comercio completo: productos en todo estado, pedidos, reclamos, liquidaciones, KYC propio |
   | Gestor de precios | productos de su comercio (sin pedidos ni finanzas) |
   | Operador | productos y pedidos de su comercio (sin reclamos ni finanzas) |
   | Superadministrador | todo |
   | Operaciones | pedidos y disputas de todo el marketplace |
   | Finanzas | pedidos, liquidaciones, KYC fiscal y auditoría |

   Los pedidos que ve un seller no traen el identificador del comprador, y
   los avisos a un comercio declaran qué roles los ven (dinero y reclamos: solo
   el seller principal; al operador tampoco le llegan esos eventos en la línea
   de tiempo). Fuera del equipo del comercio, un producto muestra lo
   disponible, no sus reservas ni fechas internas. Lo pendiente llega por
   cola de trabajo (pagos por verificar, por aceptar, en preparación, listos,
   despachados, devoluciones y fondos retenidos, congelados o elegibles):
   hasta 500 por cola, priorizando los más antiguos, y si una cola tiene más,
   la vista que la muestra lo avisa; los reclamos abiertos, hasta 2.000; el
   historial cerrado, los 150 más recientes. Al comprador le llegan además
   siempre sus 50 pedidos más recientes (en la cuenta demo compartida, el
   recién creado nunca queda fuera). La
   auditoría llega en tres ventanas que no se tapan entre sí —decisiones del
   equipo y del sistema (300), acciones de comercios y compradores (150) e
   inicios de sesión (50)— y el historial completo se busca y se pagina con
   `rym_auditoria`, que recorre tramos de 20.000 eventos por llamada (nunca la
   tabla entera) y devuelve el cursor para seguir. Los vencimientos de pago
   dejan un solo asiento por tanda, con hasta 50 pedidos y su referencia.
3. **Escritura**: cada cambio pasa por una función `rym_*` (`SECURITY DEFINER`,
   `search_path` vacío) que, en una sola transacción:
   - exige el rol y la propiedad del recurso (un pedido ajeno responde «no
     encontrado»);
   - bloquea la fila (`FOR UPDATE`) y valida el estado de origen;
   - aplica el cambio, la línea de tiempo, las notificaciones y la auditoría.
4. **Reglas de negocio que el servidor hace cumplir**: un pedido por seller y
   reserva de stock atómica; tope de 5 pagos sin conciliar por comprador;
   Finanzas puede rechazar un pago y liberar la reserva; el stock nunca baja de
   lo reservado; el precio vigente solo lo cambian el seller principal y el
   gestor de precios; cambiar el contenido de un producto publicado lo devuelve
   a moderación; el reclamo solo dentro de la ventana; la entrega la confirma
   el comprador u Operaciones con la prueba del courier; no se liquida un neto
   negativo. Las operaciones de un mismo comprador sobre su carrito se
   serializan, así que dos pestañas a la vez no descuadran las reservas.
   Además: hasta 10 unidades por producto (también al crear el pedido); un
   pago sin verificar vence a las 48 horas y libera su reserva —en la
   siguiente lectura u operación de carrito— y ya no se puede conciliar; la
   referencia de pago solo admite letras sin tilde, números, espacios y
   `. / _ -`, debe tener al menos 4 dígitos sin contar los ceros iniciales
   (el checkout aplica las mismas reglas con los mismos mensajes) y no se
   reutiliza: se compara por su número (sin ceros a la izquierda), con
   cualquier método, aunque se cancele un pedido ya conciliado,
   y dos compras simultáneas con el mismo pago se ordenan con un candado; en
   las cuentas demo, los topes de 5 pagos por verificar y 10 pedidos por hora
   cuentan por red (con un respaldo de 100 por hora para la cuenta); el
   pedido se crea con el
   subtotal que la pantalla le mostró al comprador (si un precio cambió, se le
   avisa y el checkout se repinta con el precio vigente); la liquidación paga
   exactamente los pedidos mostrados; una devolución se cierra con el
   producto de vuelta (reembolso y stock) o sin él (fondos al seller); un
   producto pausado que se corrige vuelve pausado tras la aprobación, aunque
   pase antes por un rechazo. Los bloqueos siguen siempre el mismo orden
   (usuario → referencia → pedidos vencidos sin esperar → productos por
   SKU), así que dos operaciones no se interbloquean.
5. **Topes contra el abuso** (las cuentas demo tienen contraseña pública y
   las comparte cualquiera que visite la beta, así que los topes cuentan por
   cuenta **y por red**: quien los agota se frena a sí mismo, no a los demás):
   150 escrituras cada 10 minutos por cuenta y red, con un respaldo por
   cuenta de 600 (3.000 en las cuentas demo, para que unas pocas redes no
   dejen sin escrituras a todos; abrir la campana de avisos no cuenta), 50
   sesiones por cuenta y red y 200 por cuenta (con la cuenta llena se cierran
   primero las abandonadas —un día sin uso— y después las de uso más antiguo
   de la red con más sesiones en uso: quien acapara se desaloja a sí mismo;
   el uso se anota cada minuto y los accesos a una cuenta van de a uno), 150
   productos por comercio, un «Inicio de sesión» auditado por cuenta cada 10
   minutos y sin auditar datos triviales del comprador.

   **Límite inherente**: una cuenta con contraseña pública la comparten
   todos. Cada tope por cuenta es también una forma de que un visitante
   frene a los demás, y cada tope por red se puede esquivar con muchas
   redes. Los topes de arriba equilibran las dos cosas para una beta de
   demostración. Para un uso real hay dos caminos: que cada visitante pruebe
   con su propia cuenta (el registro ya existe; faltarían cuentas de prueba
   de seller y backoffice creadas por visitante) o que las cuentas demo sean
   de solo lectura.
6. **Auditoría** de solo agregar: los disparadores impiden editar, borrar o
   vaciar eventos (también al reiniciar la demo).
7. **Segundo factor** (ola 1, Cuentas): TOTP (RFC 6238) verificado en
   Postgres, con el secreto cifrado y códigos de respaldo; obligatorio para
   superadmin, finanzas, Operaciones y el seller principal en lo sensible. Lo que no
   admite marcha atrás pide **sesión elevada**
   (`rym_privado.exigir_elevada`: el código confirmado en los últimos 10
   minutos), que rechaza siempre a las cuentas de prueba —su contraseña y su
   código `123456` son públicos—: con ellas nadie cambia ajustes, decide un
   KYC, mueve dinero de una persona o un comercio real ni edita la
   configuración de envíos. En el navegador, `RYM.api` pide el código cuando
   el servidor responde que falta (`RMELV`) y repite la acción.
8. **Las cuentas de prueba no ven a las personas reales** (regla de todos
   los dominios): ni sus mensajes (bandeja), ni su expediente KYC, ni sus
   datos de pago o de reembolso, ni el destino de sus pedidos (lectura
   general, 360, etiquetas, recibo), ni sus asientos en la auditoría.
   Tampoco **actúan** sobre ellas: una cuenta de prueba del equipo no
   resuelve el reclamo, cierra la devolución o la ventana, cancela, confirma
   la entrega ni modera los productos de una persona o un comercio real
   (`rym_privado.exigir_cuenta_real` y `exigir_si_real`); esos pedidos,
   reclamos y comercios le llegan con `bloqueado` y sin el detalle.
9. **Defensa en profundidad**: RLS activo y sin políticas en todas las tablas
   de `rym`; aunque alguien expusiera el esquema por error, ninguna fila
   sería legible.

## API

| Función | Quién | Efecto |
| --- | --- | --- |
| `rym_acceder(email, clave)` · `rym_registrar(email, clave, nombre, teléfono, términos)` · `rym_salir` · `rym_sesion` | cualquiera | sesión (con la 2FA activa, `rym_acceder` devuelve el desafío y `rym_acceder_2fa` la abre; el registro exige la versión vigente de los términos) |
| `rym_cargar(sesión, huella)` | cualquiera | la caché del rol (visitante sin sesión); con la huella de la última respuesta, `sin_cambios` si nada cambió |
| `rym_auditoria(sesión, antes, texto)` | superadmin, finanzas | historial completo de auditoría por tramos: `{eventos, siguiente}` (hasta 200 por llamada), con búsqueda |
| `rym_carrito_poner` · `rym_carrito_quitar` · `rym_fusionar_carrito` · `rym_direccion_agregar` · `rym_direccion_quitar` | comprador | carrito y direcciones |
| `rym_crear_pedido(tipo, dirección, método, ref, total)` | comprador | el checkout de antes, sobre el pago de la ola 1 (nace reportado); el nuevo es `rym_checkout_cotizar` / `rym_checkout_crear` |
| `rym_conciliar_pago` · `rym_rechazar_pago` | superadmin, finanzas | sobre el pago completo: por aceptar, o cancelado con la reserva liberada; el de una persona real, con sesión elevada |
| `rym_aceptar_pedido` · `rym_marcar_listo` · `rym_despachar` | seller, operador | preparación y salida; el despacho descuenta el stock (con courier, la guía es obligatoria: `rym_despachar_guia`) |
| `rym_confirmar_entrega` | comprador (ops y superadmin, con la foto de la prueba: `rym_entrega_confirmar`) | abre la ventana de reclamo, fondos retenidos; no con un reclamo abierto |
| `rym_cancelar_pedido` | comprador | antes de que el comercio acepte, al momento (libera la reserva); ya aceptado, como solicitud al comercio |
| `rym_abrir_disputa` · `rym_responder_disputa` · `rym_resolver_disputa` | comprador · seller · superadmin y ops | reclamo con fondos congelados hasta la decisión (la de un pedido real, una cuenta real con sesión elevada) |
| `rym_cerrar_devolucion(pedido, recibida)` | superadmin, ops | devolución recibida (reembolso, y stock si llegó apta: después de la inspección) o no (fondos al seller) |
| `rym_cerrar_ventana` | superadmin, finanzas | adelanta el cierre de la ventana de reclamo en la demo; la de un pedido real solo se cierra al vencer (sola, en `tarea_sla`, o a mano con sesión elevada) |
| `rym_ejecutar_liquidacion(seller, pedidos)` | superadmin, finanzas | fondos elegibles → **prepara** la corrida (la aprueba otra persona y se paga después; la de un comercio real, con sesión elevada) |
| `rym_guardar_producto` · `rym_pausar_producto` | seller, operador | alta, edición, revisión, pausa |
| `rym_ajustar_producto` | precio: seller, precios · stock: seller, operador | edición en línea |
| `rym_moderar_producto` · `rym_decidir_kyc` | superadmin (el KYC, con sesión elevada) | publicación y homologación |
| `rym_marcar_notificaciones_leidas` | con sesión | lectura individual de avisos |
| `rym_reiniciar_demo` | superadmin (si hay datos de personas o comercios reales, solo una cuenta real con sesión elevada); con el ajuste `demo_activa = false`, nadie | vuelve los datos de negocio a la semilla (cuentas, ajustes, auditoría y las direcciones de las personas reales se conservan; los reembolsos y los mensajes de pedidos se van con ellos y todos los archivos se descartan); la auditoría dice qué datos reales borró |
| `rym_ajustes_publicos()` | cualquiera | los ajustes públicos `{clave: valor}` (interruptores, aviso de incidencia, soporte, datos de cobro) |
| `rym_ajuste_guardar(sesión, clave, valor)` | superadmin con sesión elevada (nunca una cuenta de prueba) | cambia un ajuste existente con su tipo (null solo en los vaciables); auditado con el valor anterior y el nuevo |
| `rym_archivo_preparar(sesión, propósito, entidad, tipo, bytes, nombre)` | según el propósito | valida permisos, tipo, tamaño y cuotas, y registra la subida: `{id, bucket, ruta}` |
| `rym_archivo_confirmar(sesión, id, firma)` | solo la función `rym-archivos` (clave de servicio) | comprueba en Storage tamaño, tipo y cuota; sin firma responde `{estado: 'verificar', bucket, ruta}` y la función vuelve con el tipo que dicen los primeros bytes (`firma.mjs`): si no coincide con el declarado, se descarta. Luego `{estado: 'listo', id, url_publica}`, `{estado: 'mover', …}` (foto pública por pasar al bucket público) o `{estado: 'descartado', error, borrar}` |
| `rym_archivo_acceso(sesión, id)` | según el propósito (los públicos, cualquiera) | `{bucket, ruta, …}` para firmar la descarga; un archivo ajeno responde «no encontrado» |
| `rym_archivos_limpiar()` | solo la clave de servicio (la función) | descarta lo no confirmado a tiempo y devuelve los objetos por borrar en Storage |
| `rym_salida_listar(sesión, estado, antes)` | superadmin, ops (las cuentas de prueba, solo los mensajes de cuentas de prueba) | bandeja de mensajes salientes, 50 por página: `{mensajes, siguiente}` (la vista sencilla `admin/bandeja`; la completa, con filtros y el envío automático, es `rym_mensajes` de Comunicación en `admin/mensajes`) |
| `rym_salida_marcar(sesión, id, estado, nota)` | superadmin, ops | `manual`, `enviado` o `descartado`; al cerrar un mensaje de seguridad se borra su código o enlace; auditado |
| `rym_reembolsos(sesión)` | comprador (los suyos), finanzas, superadmin | reembolsos creados por cancelaciones, reclamos y devoluciones |

### Lo nuevo de la ola 1 (resumen)

Cada dominio documenta su API completa, sus reglas y sus decisiones:

| Dominio | Documento | Funciones nuevas (resumen) |
| --- | --- | --- |
| Cuentas y seguridad | [dominios/cuentas.md](dominios/cuentas.md) | `rym_acceder_2fa`, `rym_elevar`, `rym_perfil` / `_guardar`, `rym_clave_cambiar` / `_recuperar` / `_enlace` / `_restablecer`, `rym_verificacion_enviar` / `_confirmar`, `rym_sesiones` / `rym_sesion_cerrar` / `rym_sesiones_cerrar_otras`, `rym_2fa_iniciar` / `_confirmar` / `_desactivar` / `_respaldo`, `rym_cuenta_eliminar`, `rym_invitar` / `rym_invitaciones` / `rym_invitacion_revocar` / `_ver` / `_aceptar`, `rym_equipo` / `_quitar`, `rym_permisos` / `rym_permiso_asignar`, `rym_admin_usuarios` / `rym_admin_usuario` / `rym_admin_bloquear` / `rym_admin_sesiones_cerrar` / `rym_admin_recuperacion` / `rym_admin_rol` / `rym_admin_2fa_quitar` / `rym_admin_baja`, `rym_direccion_editar` / `_predeterminada` |
| Catálogo y comercio | [dominios/catalogo.md](dominios/catalogo.md) | `rym_buscar`, `rym_busquedas_sin_resultado`, `rym_favorito`, `rym_alerta`, `rym_ajustar_precio`, `rym_precios_masivo` / `_deshacer`, `rym_precio_minimo`, `rym_precio_historial`, `rym_stock_movimiento` / `_umbral`, `rym_kardex`, `rym_importar_productos`, `rym_moderar_lote`, `rym_kyc_guardar` / `_documento` / `_enviar` / `_revisar` / `_archivo`, `rym_tienda_guardar` |
| Pagos y finanzas | [dominios/pagos.md](dominios/pagos.md) | `rym_tasa_vigente`, `rym_metodos_pago`, `rym_checkout_cotizar` / `_crear`, `rym_pago_ver` / `_reportar` / `_corregir` / `_tardio`, `rym_pagos_mios`, `rym_pagos_cola`, `rym_conciliacion_formatos` / `_formato_guardar` / `_importar` / `_movimientos` / `_resolver`, `rym_reembolso_destino`, `rym_credito`, `rym_reembolsos_gestion`, `rym_reembolso_procesar`, `rym_tasas` / `rym_tasa_proponer` / `_decidir`, `rym_metodo_pago_guardar`, `rym_cuentas_liquidacion` / `rym_cuenta_liquidacion_guardar` / `_verificar` / `_anular`, `rym_liquidacion_aprobar` / `_pagar` / `_fallar` / `_anular`, `rym_liquidaciones_corridas` / `_lote`, `rym_ajuste_seller`, `rym_retencion_seller`, `rym_libro_mayor`, `rym_finanzas_resumen` / `_exportar`, `rym_seller_estado_cuenta`, `rym_pedido_recibo` |
| Logística y operación | [dominios/logistica.md](dominios/logistica.md) | `rym_envio_referencias`, `rym_envio_promesa`, `rym_envio_config` / `_guardar`, `rym_envios_cola`, `rym_pedido_envio`, `rym_envio_etiquetas`, `rym_envio_metricas`, `rym_despachar_guia` / `rym_despachar_lote`, `rym_envio_en_agencia`, `rym_incidencia_reportar` / `_registrar` / `_resolver`, `rym_cancelar_seller`, `rym_cancelacion_responder`, `rym_cancelar_ops`, `rym_entrega_confirmar`, `rym_devolucion_instrucciones` / `_guia` / `_inspeccionar`, `rym_operaciones_panel`, `rym_pedido_360`, `rym_operaciones_asignar`, `rym_nota_interna`, `rym_logistica_admin`, `rym_courier_guardar`, `rym_tarifa_guardar`, `rym_oficina_guardar`, `rym_zona_estado`, `rym_feriado_guardar`, `rym_logistica_plazos_guardar`, `rym_sla_revisar` |

### Lo nuevo de la ola 2 (resumen)

| Dominio | Documento | Funciones nuevas (resumen) |
| --- | --- | --- |
| Comunicación y confianza | [dominios/comunicacion.md](dominios/comunicacion.md) | `rym_mensajes`, `rym_envios_estado`, `rym_mensaje_reintentar`, `rym_whatsapp_plantilla_guardar`, `rym_envios_autorizar` / `_tomar` / `_resultado` / `_reporte` (solo la función `rym-envios`), `rym_avisos` / `_guardar`, `rym_whatsapp_consentimiento`, `rym_chat` / `_enviar` / `_pendientes`, `rym_preguntas` / `rym_pregunta_hacer` / `_responder` / `rym_preguntas_seller`, `rym_respuesta_rapida_guardar`, `rym_reputacion`, `rym_resenas` / `_pendientes` / `_seller` / `rym_resena_crear` / `_responder`, `rym_legales` / `rym_legal_aceptar` / `_publicar` / `_texto_publicado`, `rym_denunciar`, `rym_contenido_cola` / `_moderar`, `rym_denuncia_cerrar`, `rym_ticket_crear` / `rym_tickets` / `rym_ticket` / `_responder` / `_gestionar`, `rym_soporte_macro_guardar`, `rym_disputa` / `rym_disputas_resumen` / `rym_disputa_mensaje` / `_solicitar` / `_resolver` / `_apelar` / `_apelacion_resolver` / `_envio_vuelta` / `_envio_vuelta_resolver`, `rym_comunicacion_revisar` |
| Backoffice y crecimiento | [dominios/crecimiento.md](dominios/crecimiento.md) | `rym_ajustes_admin`, `rym_config_guardar`, `rym_cambio_decidir`, `rym_comision_proponer` / `_terminar`, `rym_moderacion_panel` / `_regla` / `_marca` / `_retirar` / `_revisar_publicados`, `rym_denuncias` / `rym_denuncia_resolver`, `rym_seller_360`, `rym_comprador_360`, `rym_ficha_nota`, `rym_sancion_aplicar` / `_levantar`, `rym_niveles_recalcular` / `_publicos`, `rym_riesgo_pagos` / `_panel` / `_liberar`, `rym_lista_negra_guardar` / `_quitar`, `rym_comprador_marcar`, `rym_marketing_admin` / `rym_campana_guardar` / `rym_banner_guardar` / `rym_coleccion_guardar`, `rym_oferta_guardar`, `rym_cupon_guardar`, `rym_promocion_estado`, `rym_seller_promociones`, `rym_promos_producto` / `_skus`, `rym_marketing_portada`, `rym_coleccion`, `rym_promociones_cotizar`, `rym_analitica_registrar`, `rym_metricas_negocio`, `rym_seller_estadisticas` (y `rym_ajuste_guardar` redefinida) |
| Plataforma | [dominios/plataforma.md](dominios/plataforma.md) | `rym_salud`, `rym_error_cliente`, `rym_sistema`, `rym_tarea_correr`, `rym_tareas_programar` |

Contratos que estrenó la ola 2: `aplicar_promociones` y `riesgo_pedido`
(Crecimiento, que dejó la ola 0), `comision_vigente`, `seller_retenido`,
`seller_lista_negra` y `marketing_puede_subir` (Crecimiento), el envío real
de `encolar` y `archivo_permitido_comunicacion` (Comunicación) y
`correr_tarea` / `programar_tareas` (Plataforma: cualquier
`rym_privado.tarea_*()` sin argumentos corre con su registro). Puesta en
producción paso a paso: [PRODUCCION.md](PRODUCCION.md).

### Integración de la ola 1

La migración `20261023190000_rym_integracion_ola1.sql` une lo que cada
equipo le pidió a otro (no agrega funciones `public.rym_*`):

- **Auditoría**: las personas de fuera del equipo (comprador, comercio y su
  equipo) con cuenta propia figuran por su cuenta (`cuenta <id> (rol)`, como
  `actor_cuenta` de Cuentas), así su nombre no queda en un registro
  inmutable; el equipo interno firma con su nombre. Una cuenta de prueba solo
  lee los asientos de las cuentas de prueba y del sistema (`rym_auditoria` y
  las ventanas de `rym_cargar`, las de esta en los últimos 20.000 asientos).
- **Destino del pedido según quién mira** (`rym_privado.pedido_lectura_json`):
  `rym_cargar` y el recibo entregan al comercio sus pedidos cerrados sin el
  destino (contrato `pedido_comercio_json` de Logística) y a las cuentas de
  prueba del equipo los de una persona real sin el destino (solo ciudad y
  estado); el detalle 360 y las etiquetas, también (el destinatario
  enmascarado, `destinatario_visible`).
- **Archivos KYC**: `archivo_permitido` consulta `kyc_archivo_visible`
  (Catálogo), así la URL firmada de un documento pide lo mismo que
  `rym_kyc_archivo`.
- **Baja de la cuenta**: también la impiden el saldo a favor (crédito en
  Rico y Más) y los reembolsos sin enviar que no cuelgan de un pedido.
- **Pagos y el KYC**: las RPC de Pagos que leen `sellers_kyc` (cuentas de
  liquidación, corridas, libro de ventas, recibo) no entregan el RIF de un
  comercio real a una cuenta de prueba (`expediente_visible`).
- **Checkout y envíos**: el checkout conserva el orden de `cotizar_envio`
  (lo que entrega en el destino y se paga ahora, después el cobro en destino
  y al final el retiro en la tienda); la opción por omisión nunca es una que
  cuesta 0 por no entregar o por cobrarse al retirar.
- **En el navegador**: `RYM.api` pide el código de la sesión elevada cuando
  el servidor responde `RMELV` y repite la acción (todas las acciones de
  dinero, KYC, envíos y ajustes de una cuenta real); las vistas de pedidos de
  Logística muestran lo cobrado (`RYM.fmtTotalPedido`, con descuentos e IGTF) y
  los Bs. con la tasa congelada del pedido; la ficha ya no promete una fecha
  fija (la promesa es de Logística); en Disputas, la devolución lleva al
  detalle 360 para registrar la inspección antes del reembolso.

#### Revisión de la integración

Lo que corrigió la revisión de la integración, en la misma migración:

- **Las cuentas de prueba no actúan sobre lo real**: `seller_real` es un
  solo contrato (un comercio con alguna cuenta que no es de prueba) y
  `pedido_real` (comprador o comercio real) decide. Resolver reclamos,
  cerrar devoluciones y ventanas, cancelar como Operaciones, confirmar la
  entrega y moderar productos piden una cuenta real (con sesión elevada si
  el pedido es real); `rym_cargar` y `rym_pedido_360` entregan esos reclamos,
  comercios y pedidos con `bloqueado` y sin notas, evidencias, fotos ni
  responsables, y la línea de tiempo nombra «Comprador», no a la persona.
  Operaciones tiene la 2FA obligatoria.
- **Ventana de reclamo**: la de un pedido real no se adelanta; la cierra
  `tarea_sla` al vencer (`ventanas_cerradas` en el resumen).
- **Dinero**: un pago reportado y vencido que llega tarde queda atado al
  movimiento del banco (`movimientos_banco.reembolso_id`), así no se
  reembolsa dos veces ni se acepta como tardío uno ya devuelto; la
  liquidación pasa a `ingreso_envios` el envío que Rico y Más cobró y retiene;
  la baja la impide también un pago propio sin verificar.
- **Stock**: cancelar por quiebre, daño o falta de stock baja también el
  físico y lo registra en el kardex.
- **Datos personales**: la baja borra además el destino del pedido, el
  pagador, los destinos de reembolso y el nombre en las líneas de tiempo; el
  reinicio con datos reales lo pide una cuenta real (dice qué borra) y
  conserva las direcciones de las personas reales.
- **RIF**: se guarda normalizado y se rechaza con su motivo (letra, 8
  números, dígito verificador).
- **En el navegador**: Administración tiene la bandeja de mensajes
  salientes (`admin/bandeja.html`); el panel del seller muestra sus
  métricas reales de envío; los reclamos adjuntan evidencias reales
  (`RYM.archivos`); Disputas muestra el reembolso total con el envío; el
  expediente y la moderación de un comercio real quedan reservados para
  una cuenta de prueba.

Pruebas: `tools/api-integracion.js` (con `RYM_PGDATABASE`) y
`tools/e2e-integracion.js`. Como las suites con `RYM_PGDATABASE` crean datos
reales, reinician la demo con `tools/reinicio-comun.js` (una cuenta real de
pruebas con la 2FA, que se desactiva al terminar).

### Integración de la ola 2

Las migraciones de la ola 2 se escribieron sobre la integración de la ola 1
y van después de ella (`20261024150000`..`170000`; nacieron como
`20261023150000`..`170000`, antes de `190000` en el orden de los archivos,
pero ninguna redefine algo que defina `190000` ni la necesita al aplicarse:
aplicadas en los dos órdenes dan el mismo esquema, las mismas funciones con
sus permisos y los mismos datos). La migración
`20261024190000_rym_integracion_ola2.sql` une lo que cada equipo le pidió
a otro (no agrega funciones `public.rym_*`; ver
[PLAN-PRODUCCION.md](PLAN-PRODUCCION.md#ola-2-lo-construido)):

- **Pagos**: los contratos `completar_reembolso_total(pedido, motivo, por)`
  (lo que falta de lo pagado, con el asiento de un reembolso completo: IGTF
  y descuento de Rico y Más) y `crear_reembolso_extra(pedido, monto, motivo,
  cargo, por)` (por encima de lo pagado, a cargo del comercio —su descuento
  en la liquidación— o de Rico y Más —`devoluciones_envio`—). Comunicación los usa
  para el reembolso total de un reclamo y el reintegro del envío de vuelta;
  ya no escribe en `rym.reembolsos`. `rym_finanzas_resumen` suma
  `congelado_apelacion` y `dias_apelacion`.
- **Logística**: `devolucion_paga_texto(paga)` y el contrato
  `devolucion_pagador(pedido, paga)` (quién paga el envío de vuelta y su
  frase en las instrucciones), que usa la resolución de los reclamos v2.
- **Archivos**: `archivo_permitido` admite el propósito `marketing` de
  Crecimiento (`marketing_puede_subir`) y `tarea_archivos` reconoce los
  huérfanos de todos los propósitos de `rym.archivo_propositos`.
- **Cuentas**: la baja borra también el consentimiento de WhatsApp y las
  lecturas del chat y deja sin texto ni adjuntos los casos de soporte
  (conserva las aceptaciones legales).
- **Plataforma**: el catálogo de tareas suma `envios` y `comunicacion`
  (Comunicación) y `niveles` y `analitica` (Crecimiento) —también si pg_cron
  ya los había adoptado como «Sin asignar»— y `rym_reiniciar_demo` mira
  `demo_activa` antes que nada.
- **En el navegador**: cada módulo de la ola 2 carga solo en su superficie
  (`MODULOS_SUPERFICIE` de `generar_paginas.py`), el recorte de iconos suma
  los nuevos, el panel financiero nombra `devoluciones_envio` y explica lo
  congelado por el plazo de apelación, el pedido del comprador muestra un
  reembolso parcial como parcial (`RYM.disputaResumen`, de Comunicación) y el
  Backoffice lleva a «Mensajes salientes» (la bandeja sencilla de Cuentas
  sigue en `admin/bandeja` y remite a la nueva).

#### Revisión de la integración

Lo que corrigió la revisión, en la sección 7 de la misma migración (cada
función parte de su última definición; no hay funciones `public.rym_*`
nuevas):

- **Promociones**: `oferta_vendidas` y `cupon_uso` no cuentan el pago que
  `registrar_promociones` está registrando (`rym.promo_pago`, solo
  mientras recalcula), así un checkout de varios comercios no se cuenta a
  sí mismo; `rym_pago_tardio` comprueba las reglas de las promociones del
  pago antes de reactivarlo; `pago_cupon_cancelado` (desde
  `pedido_sincroniza_pago`) devuelve al presupuesto la parte del cupón de
  Rico y Más del pedido cancelado o, si el comprador deja el resto bajo la
  compra mínima, rechaza con `RMPAG`; `rym_cancelar_pedido` acepta el código
  del pago (`PAG-…`) para cancelar todos sus pedidos por pagar.
- **Reclamos**: `rym_disputa_apelacion_resolver` devuelve con un ajuste a
  favor el descuento del parcial que ya entró en una corrida y usa
  `devolucion_pagador`; `metricas_nivel` y `rym_metricas_negocio` cuentan los
  perdidos como `reputacion_comercio`.
- **Cuentas de prueba del comercio y compradores reales**: `chat_acceso`
  (y `rym_chat`, `rym_chat_pendientes`), `rym_disputa`, `rym_cargar` y
  `archivo_permitido` (evidencia y chat) bloquean; `rym_responder_disputa`,
  `rym_disputa_mensaje`, `rym_disputa_apelar`, `rym_pregunta_responder` y
  `rym_resena_responder` exigen una cuenta real (`exigir_cuenta_real`).
- **Ajustes**: `ajuste_seguridad`, `ajuste_doble`, `host_https` y
  `host_permitido` (dominio actual o `rym_privado.secretos`
  `hosts_<clave>`); `validar_ajuste` (direcciones y topes),
  `rym_ajuste_guardar`, `rym_cambio_decidir` y `rym_ajustes_admin` (`doble`,
  `seguridad`).
- **Riesgo**: `riesgo_pedido` y `reembolso_destino_lista_negra` comparan a
  un comprador de prueba solo con lo de la demo; `seller_lista_negra(seller,
  solo_demo)` para lo que ve una cuenta de prueba (`rym_riesgo_panel`,
  `rym_seller_360`); `rym_comprador_360` da las listas solo con «riesgo».
- **Analítica**: `rym_analitica_registrar` con techo diario (100.000) y de
  filas (un millón); `rym_metricas_negocio` con `reservado` para la demo.
- **Antiestafa**: `ocultar_contacto` con NFKC y la I, la l o la barra como 1.
- **Cliente**: `index.html` (vuelta al centro de ayuda, enlaces legales),
  `APP.puedeAbrir`, cabecera de la tienda para usuarios de panel, frase sin
  señal según la copia, fechas de Logística en hora de Cuba, menú del
  Backoffice con Soporte y Contenido por permiso, reclamos y chat bloqueados
  en el Seller Center y «Cancelar el pago completo» en el pedido.

Pruebas: `tools/api-integracion2.js` (con `RYM_PGDATABASE`) y
`tools/e2e-integracion2.js`.

## Arquitectura modular y contratos

Desde la ola 0 (ver [PLAN-PRODUCCION.md](PLAN-PRODUCCION.md)) cada dominio
crece en sus propias piezas, sin tocar las de los demás:

- **Cliente.** Cada dominio tiene `assets/js/tm-mod-<dominio>.js`, que el
  cascarón de todas las páginas carga en orden alfabético después de las
  vistas existentes. Ahí el módulo:
  - llama al servidor con `RYM.api(nombre, params, {recargar})` (con la sesión;
    `recargar: true` vuelve a pedir la caché después) o `RYM.apiPublica(nombre,
    params)` (sin sesión). En modo local ambas responden «Esta función
    necesita el servidor de Rico y Más» y `RYM.requiereServidor()` es `true`: lo
    nuevo no se simula en el navegador;
  - registra sus vistas (`APP.registrar`) y declara sus páginas en
    `tools/paginas/<dominio>.json` ([formato](../tools/paginas/README.md));
    un área nueva como `ayuda` usa el armazón de la tienda;
  - agrega entradas de menú con `APP.nav('seller' | 'admin' | 'cuenta' | 'pie',
    item)` (con `orden` opcional; en la cuenta, un `id` igual al de un mosaico
    fijo lo reemplaza);
  - pinta en puntos fijos de las vistas con `APP.gancho(nombre, fn)`:
    `producto.galeria` (reemplaza la imagen única), `producto.compra`,
    `producto.secciones`, `pedido.comprador`, `pedido.seller`,
    `inicio.secciones`, `panel.seller` y `panel.admin` (fn recibe los datos
    que la vista ya tiene: producto, pedido, sesión…; si falla, se omite);
  - enlaza eventos tras cada pintado con `APP.trasPintar(fn)`;
  - antes de pintar un enlace a otra vista, pregunta `APP.puedeAbrir(vista,
    sesión, roles)` (con los roles de la vista si la página no cargó su
    módulo), así nadie recibe enlaces a «No tienes acceso».
  Utilidades comunes: `RYM.qr(texto, tamaño)` → SVG (qrcode-generator, MIT,
  en `assets/js/vendor/`) y `RYM.archivos` (abajo).
- **Servidor.** Una migración por equipo y ola, que solo agrega, termina con
  los permisos por firma exacta de sus `rym_*` nuevas. Los equipos se hablan
  por contratos en `rym_privado` (no invocables desde la API), que la ola 0
  dejó en su versión mínima y las olas 1 y 2 completaron:

  | Contrato | Hoy | Lo completa |
  | --- | --- | --- |
  | `exigir_elevada(yo)` | **ola 1 (Cuentas)**: rechaza las cuentas de prueba; con la 2FA activa exige el código confirmado hace menos de 10 minutos (`RMELV`); superadmin, finanzas y el seller principal la necesitan activa | — |
  | `tiene_permiso(yo, permiso)` | **ola 1 (Cuentas)**: superadmin, implícito del rol o asignado (catálogo en `rym.permisos`) | Cada dominio al consultarlo (hoy solo lo usa Cuentas: `usuarios`) |
  | `cotizar_envio(seller, destino, items)` | **ola 1 (Logística)**: couriers, zonas, tarifas de referencia, delivery propio, retiro en tienda, cobro en destino, envío gratis y promesa en días hábiles; ordenadas para que la primera sea la de omisión | — |
  | `aplicar_promociones(usuario, items, cupón)` | **ola 2 (Crecimiento)**: la mejor oferta vigente de cada línea y el cupón del comercio o de Rico y Más, con vigencia, mínimo, usos, presupuesto y tope de códigos probados | — |
  | `riesgo_pedido(usuario, datos)` | **ola 2 (Crecimiento)**: puntos por regla (hasta 100), nivel y motivos; listas negras | — |
  | `crear_reembolso(pedido, monto_usd, motivo)` | **ola 1 (Pagos)**: tope de lo pagado contando todos los reembolsos del pedido, IGTF, libro mayor y aviso al comprador; desde la integración de la ola 2, con `completar_reembolso_total` y `crear_reembolso_extra` | — |
  | `encolar(usuario, plantilla, datos)` | **ola 2 (Comunicación)**: preferencias, consentimiento de WhatsApp, enlaces absolutos y variables de la plantilla aprobada; lo envía la función `rym-envios` | — |
  | `ajuste(clave)` | lee `rym.ajustes`; **ola 2 (Crecimiento)**: edición con validación, historial y doble aprobación (`admin/ajustes`) | — |

  Contratos nuevos de la ola 1 entre dominios: `actor_cuenta(u)` y
  `baja_impedida(usuario)` (Cuentas), `expediente_visible(yo, seller)`,
  `kyc_archivo_visible(yo, seller)`, `contexto_stock(…)` y
  `reputacion_productos()` / `reputacion_sellers()` (Catálogo, vacíos hasta
  la ola 2), `pedido_comercio_json(rol, pedido, json)` y
  `destinatario_visible(yo, pedido)` (Logística), `ve_comprador(yo,
  comprador)` y `exigir_si_real(yo, real)` (Pagos), y
  `pedido_lectura_json(yo, pedido, json)` (integración). Los de la ola 2,
  en [Lo nuevo de la ola 2](#lo-nuevo-de-la-ola-2-resumen).
- **Pruebas por dominio**: `tools/api-<dominio>.js` y `tools/e2e-<dominio>.js`
  (con el arnés `tools/e2e-comun.js`); `tools/verificar-todo.js` corre todo.

### Ajustes

`rym.ajustes` guarda la configuración de la plataforma como JSON. Los
marcados como públicos los lee cualquiera con `rym_ajustes_publicos()`; el
resto solo el servidor (`rym_privado.ajuste`). La semilla deja todo lo que
depende de la persona dueña del proyecto **marcado como pendiente**, nunca con
datos inventados:

| Clave | Público | Tipo | Valor inicial |
| --- | --- | --- | --- |
| `pagos_beneficiario` | sí | conjunto | `configurado: false` y, por método (Pago Móvil, Transferencia), banco, teléfono o cuenta, RIF y titular «PENDIENTE DE CONFIGURAR» |
| `checkout_activo`, `registro_activo` | sí | sí/no | `true` (los interruptores los aplica la ola 2) |
| `aviso_incidencia` | sí | texto o `null` | `null` |
| `soporte` | sí | conjunto | WhatsApp, correo y horario «PENDIENTE DE CONFIGURAR» |
| `cuotas_archivos` | no | conjunto | 100 archivos por usuario y día, 300 MB por comercio y 300 MB por cuenta sin comercio |

Solo los cambia un superadministrador con sesión elevada
(`rym_ajuste_guardar` pasa por `exigir_elevada`): **las cuentas de prueba no**,
porque su contraseña es pública y cualquiera podría poner sus propios datos
de cobro o un aviso falso en la tienda. Cada ajuste tiene su tipo en la
tabla (columna `tipo`, que también impone una restricción) y solo los
`vaciables` admiten `null`; cada cambio queda en la auditoría con el valor
anterior y el nuevo. Para cargar los datos reales hace falta una cuenta real
del equipo con la verificación en dos pasos activa. La primera se crea con
una invitación de puesta en marcha (ola 1, Cuentas), desde el SQL Editor:

```sql
select rym_privado.invitacion_inicial('dueña@dominio.com');
```

Devuelve el enlace (vence en 7 días): al abrirlo se fijan el nombre y la
contraseña; después, en Mi cuenta → Seguridad, se activa la 2FA (guarda la
clave manual y los códigos de respaldo). El resto del equipo entra por
invitación desde `admin/usuarios` ([dominios/cuentas.md](dominios/cuentas.md)).
Los ajustes nuevos de la ola 1 (`sitio_url`, `terminos_version`,
`impuestos`, `conciliacion`, `reembolsos`, `tasa_bcv`, `liquidaciones`,
`logistica`) se describen en el documento de cada dominio.

### Archivos

Fotos de productos, documentos KYC, comprobantes, evidencias, guías… viven en
Supabase Storage, en tres buckets que crea la migración (solo si el proyecto
tiene Storage): `rym-publico` (público, imágenes de hasta 5 MB),
`rym-espera` (privado, imágenes de hasta 5 MB: ahí esperan las fotos
públicas hasta confirmarse) y `rym-privado` (privado, hasta 15 MB). Cada
archivo tiene un **propósito** que fija su bucket, su tamaño, sus tipos y
quién lo sube o lo ve:

| Propósito | Bucket | Máx. | Tipos | Sube | Ve además |
| --- | --- | --- | --- | --- | --- |
| `producto` | público | 5 MB | imágenes | seller u operador del comercio dueño del SKU (nuevo: entidad = su seller) | cualquiera |
| `perfil` | público | 3 MB | imágenes | seller principal | cualquiera |
| `kyc` | privado | 8 MB | imágenes y PDF | seller principal | superadmin |
| `evidencia` | privado | 15 MB | imágenes, PDF y video MP4 | comprador y seller del reclamo o del pedido, ops y superadmin | — |
| `comprobante` | privado | 5 MB | imágenes y PDF | comprador del pedido | finanzas y superadmin |
| `guia`, `entrega` | privado | 5 / 8 MB | imágenes y PDF | seller u operador del pedido, ops y superadmin | el comprador |
| `chat` | privado | 8 MB | imágenes y PDF | comprador, seller y operador del pedido | — |
| `liquidacion` | privado | 5 MB | PDF e imágenes | finanzas y superadmin | el seller de la liquidación |

El comercio solo alcanza los pedidos que ya ve (con el pago conciliado).
El recorrido de una subida:

1. el navegador (`RYM.archivos.subir`) vuelve a codificar siempre las
   imágenes, así no sube su EXIF (la ubicación GPS de la foto): WebP —o JPEG
   con fondo blanco donde el navegador no codifica WebP—, lado mayor de
   1600 px como máximo, calidad 0,82 y la orientación de la foto aplicada
   (con `comprimir: false`, su tamaño y su formato, calidad 0,92);
2. la función `rym-archivos` llama a `rym_archivo_preparar`, que valida
   permisos, tipo, tamaño y cuotas y decide la ruta
   (`<propósito>/<seller o usuario>/<uuid>.<ext>`), y pide a Storage una URL
   de subida firmada para esa ruta (no sobrescribe); las fotos públicas se
   suben a `rym-espera`;
3. el navegador sube con `PUT` a esa URL;
4. el navegador confirma por la función (`{accion: 'confirmar'}`):
   `rym_archivo_confirmar` busca el objeto en `storage.objects` y lo deja
   «listo» solo si su tamaño y su tipo reales están autorizados, los primeros
   bytes del archivo dicen ese mismo tipo (la función los lee: una página web
   o un SVG con nombre de foto no pasa) y caben en la cuota. Solo la función
   puede confirmar: el navegador no tiene permiso sobre `rym_archivo_confirmar`. Si no, lo descarta y la función borra el objeto al momento; si es
   una foto pública, la función la mueve a `rym-publico` y vuelve a
   confirmar. Nada sin confirmar se sirve en público.

Para ver un archivo privado, la función llama a `rym_archivo_acceso` y firma
una URL de descarga de 5 minutos (`RYM.archivos.ver(id)`). Cuotas contra el
abuso del almacenamiento compartido (ajuste `cuotas_archivos`): archivos por
usuario y día —en las cuentas demo, por usuario y red, con un respaldo por
cuenta de diez veces; lo descartado también cuenta— y MB en total por
comercio o por cuenta sin comercio. En los MB, lo listo cuenta por su
tamaño; cada subida pendiente, mientras su URL vale (dos horas), por lo que
esa URL deja subir —el límite de su bucket—, no por lo que declara; y lo que
siga en Storage sin confirmar, por su tamaño real hasta que la limpieza lo
borre. **Limpieza**: Supabase no deja borrar objetos por SQL, así que
`rym_privado.tarea_archivos()` decide y la función borra por la API de
Storage: descarta las subidas que no se confirmaron a tiempo y borra los
objetos descartados y los que quedaron sin fila. La función la corre sola,
como mucho una vez por minuto, mientras recibe subidas, y con
`{accion: 'limpiar'}` (para un proyecto sin actividad se puede programar esa
llamada con pg_cron y pg_net). Para dar de baja un archivo listo basta con
marcarlo `descartado`; las galerías buscan por entidad solo lo `listo`.
`RYM.archivos.selector(opciones)` pinta un selector listo (elegir archivo y,
en el móvil, tomar foto; vista previa, progreso y quitar) que se activa solo
tras cada pintado.

La función **se despliega sin verificación de JWT**, porque autentica con la
sesión de Rico y Más (cabecera `x-rym-sesion`), no con Supabase Auth:

```bash
supabase functions deploy rym-archivos --no-verify-jwt
```

Usa las variables que Supabase da a toda función (`SUPABASE_URL` y
`SUPABASE_SERVICE_ROLE_KEY`); la clave de servicio nunca sale del servidor.
Sus llamadas a la API salen desde la red de la función, así que las hace con
la clave de servicio y pasa la conexión del navegador en la cabecera
`x-rym-red`: `rym_privado.ip_cliente()` solo la cree con esa clave (con
la publicable se ignora), y así los topes por red —escrituras y archivos de
las cuentas demo— siguen siendo por persona. `rym_archivo_confirmar` lee
`storage.objects` con los privilegios del dueño de las funciones
(`postgres`, que en Supabase no pasa por RLS). Al reiniciar la demo todos
los archivos se descartan (cuelgan de SKU y de números de pedido, reclamo y
liquidación que se vuelven a usar) y la limpieza borra sus objetos; hasta
entonces siguen contando en las cuotas, así que reiniciar no abre espacio.
`tools/retirar-rym.sql` reconoce los objetos de Rico y Más por su ruta.

### Bandeja de mensajes salientes

`rym.plantillas` tiene, por clave y canal (correo, WhatsApp, SMS), el
asunto y el cuerpo con `{{variables}}`: bienvenida, verificación de correo y
de teléfono, recuperación de contraseña, invitación, pago confirmado, pedido
despachado, listo para retiro, pago por vencer, pedido por aceptar (seller),
reclamo actualizado, reembolso enviado y liquidación pagada.
`rym_privado.encolar(usuario, plantilla, datos)` rellena cada canal en un
solo recorrido (en el correo, los datos escapados para HTML; en los demás,
sin caracteres de control), manda el correo a la cuenta y WhatsApp/SMS solo
si tiene teléfono, respeta `rym.preferencias_aviso` (salvo códigos,
recuperación e invitaciones) y deja el mensaje `pendiente` en
`rym.salida`. Desde la ola 2 lo envía la función `rym-envios` (Resend
y WhatsApp, con sus secretos; ver
[dominios/comunicacion.md](dominios/comunicacion.md)) y lo demás queda para
el envío a mano en `admin/mensajes`. Operaciones y el superadministrador ven la bandeja
(`rym_salida_listar`) y la marcan a mano (`rym_salida_marcar`: `manual`,
`enviado` o `descartado`, con nota y auditoría); los mensajes con códigos o
enlaces de seguridad solo los lee y los da por enviados el superadministrador
con su cuenta real, y al cerrarlos se borra su código o enlace (no quedan
guardados en claro). Las cuentas de prueba —contraseña pública— solo ven y
marcan los mensajes dirigidos a cuentas de prueba, nunca los correos,
teléfonos ni mensajes de las personas reales, y nunca el contenido de
seguridad.

### Reembolsos

Cancelar un pedido ya conciliado, resolver un reclamo con reembolso o
recibir una devolución crean un registro en `rym.reembolsos` (productos +
envío, en bolívares con la tasa del pedido, estado `pendiente`) y avisan a
Finanzas, en vez de solo avisar. El comprador ve los de sus pedidos y
Finanzas todos con `rym_reembolsos`. Desde la ola 1, Pagos los gestiona
(destino elegido por el comprador, doble aprobación, envío, crédito en
Rico y Más y libro mayor: [dominios/pagos.md](dominios/pagos.md)).

### Contacto, direcciones y destino

`rym.usuarios` suma teléfono, cédula, correo y teléfono verificados y último
acceso (el perfil del navegador lleva el teléfono y las verificaciones, no la
cédula); `rym.direcciones` suma estado, parroquia, referencia y los datos
del destinatario (cédula y teléfono), y `rym.pedidos.destino` guarda la
foto de la dirección al crear el pedido (desde la ola 1, el checkout de
Pagos, con la opción de envío elegida). Quién ve ese destino lo decide
`pedido_lectura_json` (ver «Integración de la ola 1»).

## Cambios de otros usuarios

Mientras la pestaña está a la vista, la app vuelve a pedir `rym_cargar` cada
20 segundos con su propia sesión (y la huella de lo que ya tiene: si nada
cambió, el servidor no repite la descarga) y se repinta solo si algo cambió —
salvo que la persona esté escribiendo, tenga un formulario a medio llenar, un
modal o un menú abierto: entonces espera a su próxima acción. Si la sesión
cambió (venció, se cerró o se abrió otra cuenta en otra pestaña), la página
se vuelve a montar con la identidad real. No se usa un canal público de
Realtime: en un proyecto compartido delataría la actividad de Rico y Más.

## Desplegar o actualizar

1. Aplicar las migraciones en orden (SQL Editor, `supabase db push` o el
   conector MCP; las grandes, en trozos de sentencias completas con
   `tools/supabase-local/partir-migracion.js … --max 30000`). La cuarta
   siembra las cuentas demo y los datos; la de fundaciones crea los buckets
   de Storage; las de la ola 1 y su integración van después, y las de la
   ola 2 (`20261024150000`..`170000`) y su integración (`20261024190000`)
   al final, en ese orden. Tras aplicar la de Pagos y otra vez al terminar,
   **reiniciar la demo** (superadmin → «Reiniciar datos de la demo») para
   sembrar pagos, libro mayor, cuentas de liquidación, envíos, marketing y
   niveles.
2. Habilitar **pg_cron** y **pg_net** si el proyecto los ofrece: las
   migraciones programan solas las tareas (`rym-pagos-*`, `rym-sla`,
   `rym-envios`, `rym-comunicacion`, `rym-crecimiento-*`,
   `rym-almacenamiento`, `rym-mantenimiento`), siempre por el envoltorio
   de la plataforma (`admin/sistema` → «Programar tareas» las vuelve a
   revisar). Sin ellas todo funciona, pero la tasa se carga a mano y los
   plazos se revisan con «Revisar SLA ahora» o desde `admin/sistema`.
3. Desplegar las funciones sin verificación de JWT:
   `supabase functions deploy rym-archivos --no-verify-jwt` y
   `supabase functions deploy rym-envios --no-verify-jwt` (con sus
   secretos, ver [dominios/comunicacion.md](dominios/comunicacion.md#dependencias-de-terceros)),
   y cargar los ajustes `funciones_url` y `envios.funcion_url`.
4. Poner la **Project URL** y la **publishable key** en
   `assets/js/rym-config.js` y publicar.
5. Crear la primera cuenta real (`invitacion_inicial`, ver
   [Ajustes](#ajustes)) y activarle la 2FA.
6. Verificar:

   ```bash
   NODE_USE_ENV_PROXY=1 RYM_SUPABASE_URL=… RYM_SUPABASE_KEY=… node tools/verificar-rls.js
   NODE_USE_ENV_PROXY=1 RYM_NUBE=1 RYM_SUPERADMIN=correo:contraseña:CLAVE_MANUAL RYM_SUPABASE_URL=… RYM_SUPABASE_KEY=… node tools/api-fundaciones.js
   RYM_NUBE=1 node tools/verificar-beta.js https://rengifojjrr.github.io/rico-y-mas
   ```

   (`RYM_SUPERADMIN` es una cuenta real del equipo con rol superadmin y la
   verificación en dos pasos activa: `correo:contraseña:CLAVE_MANUAL`, donde
   la clave manual es la que muestra Mi cuenta → Seguridad al activarla. Las
   pruebas nunca le activan la 2FA a una cuenta que no crearon: con el
   formato viejo `correo:clave` se detienen con un mensaje claro. Sin ella,
   lo que pide sesión elevada se informa como omitido.) Las pruebas
   reinician los datos de la demo; por eso, contra el sitio publicado,
   la prueba en navegador exige `RYM_NUBE=1` (o `npm run test:nube`). Desde un
   entorno con proxy, el sitio servido en local también se puede probar
   contra la nube: `NODE_USE_ENV_PROXY=1 RYM_SUPABASE_URL=… RYM_SUPABASE_KEY=…
   node tools/verificar-beta.js http://127.0.0.1:8099` (las llamadas a la API
   salen por el proceso de la prueba). Sin variables y con el sitio en local,
   `npm test` usa el modo local y no toca la nube.
7. Publicar el sitio: Cloudflare Pages lo reconstruye desde `main` (docs/CLOUDFLARE.md). Lo que
   sigue vale para GitHub Pages, que queda de respaldo. Los push
   hechos con la credencial de una integración (como la de una sesión de
   Claude) no siempre disparan la publicación: si no aparece un nuevo
   «pages-build-deployment» en Actions, un commit hecho desde la web de
   GitHub (o su API, con la cuenta de la persona) la vuelve a lanzar.

> El proyecto usa el plan gratuito: si pasa 7 días sin actividad, Supabase lo
> pausa. Si la beta muestra «No pudimos cargar Rico y Más», hay que reactivarlo
> desde el panel de Supabase.

## Probar en local sin la nube

Cada equipo levanta su propio entorno, con su base y sus puertos (tabla de
[PLAN-PRODUCCION.md](PLAN-PRODUCCION.md)); el árbol integrado usa los de la
ola 0:

```bash
npm ci                                                     # playwright y axe-core (las pruebas en navegador)
tools/supabase-local/levantar.sh rym_integ2 54350 54351  # Postgres + base + migraciones + PostgREST + pasarela
python3 -m http.server 8099 --bind 127.0.0.1               # el sitio
K=$(node tools/supabase-local/pasarela.js --clave)
RYM_PGDATABASE=rym_integ2 RYM_SUPABASE_URL=http://127.0.0.1:54351 \
  RYM_SUPABASE_KEY=$K node tools/verificar-todo.js http://localhost:8099   # todo: API, navegador con backend y en local
tools/supabase-local/levantar.sh parar 54350 54351    # detiene lo que levantó
PGDATABASE=… tools/supabase-local/reaplicar.sh        # vuelve a aplicar las migraciones desde cero
```

`levantar.sh` crea la base si no existe con lo que un proyecto Supabase trae
por base (`tools/supabase-local/base.sql`: roles de la API, `extensions` con
pgcrypto, privilegios y un esquema `storage` mínimo), aplica todas las
migraciones y arranca PostgREST y la pasarela. Guarda el PID y la hora de
arranque de lo que levanta y solo detiene un proceso si sigue siendo ese
PostgREST o esa pasarela (tras un reinicio de la máquina los PID se
reutilizan). La pasarela hace también de **Storage** (URL firmadas de subida
y de descarga, objetos públicos, mover y borrar; los archivos se guardan en
`~/.cache/rym-supabase/storage/<base>` y su fila de `storage.objects` se
escribe con psql, en la base `PGDATABASE`: si falta, la deduce de la
configuración del PostgREST de `PGRST_PORT`, y si no puede, no arranca) y de
la **función `rym-archivos`**, con la misma lógica que la real: sus RPC
salen con la clave de servicio desde una «red de la función» fija
(`FUNCION_IP`) y con la del navegador en `x-rym-red`. `RYM_PGDATABASE`
habilita en `tools/api-*.js` las comprobaciones por SQL (contratos internos,
lo que queda en Storage, los topes por red desde otras direcciones de
127.0.0.0/8 y las herramientas locales) y crea cuentas reales de pruebas
(superadministrador, finanzas, operaciones, comercios y compradoras) con su
verificación en dos pasos activa cuando su rol la exige; contra la nube,
`RYM_SUPERADMIN=correo:contraseña:CLAVE_MANUAL`. Las suites salen todas de
la misma red local y reutilizan sus cuentas: corridas una tras otra (como
en `verificar-todo.js`, cada una reinicia la demo) no se pisan; repetir una
sola enseguida puede chocar con los topes de escrituras o de accesos de la
corrida anterior (10 y 15 minutos); `verificar-todo.js`, con la base
local, vacía esos topes de las cuentas de prueba entre suite y suite. La CI
(`.github/workflows/pruebas.yml`) hace lo mismo en cada push: levanta este
stack, corre `verificar-todo.js` y el simulacro de respaldo
(`tools/respaldo.sh simulacro`).
`tools/supabase-local/iniciar.sh` sigue levantando el stack completo
original (con Auth, que Rico y Más no usa).

El stack local usa el binario oficial de PostgREST y reproduce los roles y
tiempos límite del proyecto. La pasarela pone `cf-connecting-ip` con la
dirección de origen (ignora la que mande el cliente), como el borde de
Supabase: en local todas las pruebas salen de una sola IP, así que los topes
por red se prueban de forma más estricta que en la nube.
