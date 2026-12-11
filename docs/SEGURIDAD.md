# Seguridad de Rico y Más

Auditoría contra los 16 puntos del encargo de seguridad (11/12/2026). Cada arreglo tiene su prueba, que falla
sin el arreglo y pasa con él; lo que ya estaba bien tiene la prueba que lo demuestra. Las pruebas corren contra la
base local (`tools/supabase-local/`) con cuentas de prueba propias, nunca contra datos de clientes, y todas corren
en la CI en cada push (`.github/workflows/pruebas.yml`).

**En la nube:** las cinco migraciones de seguridad (`20261211160000` a `20261211200000`) y la función de borde
`rym-archivos` están aplicadas desde el 11/12/2026, una a una y comprobando después de cada una que Tumbo no
cambió (`tools/comparar-huella-tumbo.sql`: todo igual). La tienda en producción sigue respondiendo. Ese mismo día, aparte de
esta auditoría, la tienda pasó a su dominio (`ricoymass.com`), se cerraron las cuentas de prueba en producción y
entró el pago con tarjeta (Square, en sandbox).

Estados: **bien** (ya estaba bien; hay prueba) · **arreglado** (fallaba; se arregló con su prueba) · **falta algo
de Juan** (lo de la app está hecho; falta un paso que solo puede dar Juan).

| # | Punto | Estado | Prueba que lo demuestra | Qué falta |
|---|-------|--------|-------------------------|-----------|
| 1 | IDOR (ver o tocar lo ajeno cambiando un id) | arreglado | `tools/api-seguridad-roles.js` §1 · `tools/api-seguridad.js` · `tools/verificar-rls.js` | — |
| 2 | Escalada de rol en el registro | bien | `tools/api-seguridad-roles.js` §2 | — |
| 3 | El servidor valida el rol de administración | arreglado | `tools/api-seguridad.js` (1.286 llamadas con un rol no permitido: todas rechazadas) · `tools/api-seguridad-roles.js` §3 | — |
| 4 | Claves de API en el cliente | bien | `tools/escanear-secretos.js` (árbol y lo que se publica) | — |
| 5 | `.env` y secretos en el historial de git | bien | `tools/escanear-secretos.js --historial` y `--probar` | — |
| 6 | Precio puesto por el cliente | bien | `tools/api-seguridad-dinero.js` §6 | — |
| 7 | Webhooks falsificados | bien (no hay webhooks) | — (ver nota) | Decidir el «cuatro ojos» de la conciliación (nota) |
| 8 | Carreras de cupones y stock | bien | `tools/api-seguridad-dinero.js` §8 (50 a la vez → 1 éxito; sin el candado, 6 y 10 éxitos) · `tools/api-crecimiento.js` | — |
| 9 | Fuerza bruta de códigos y contraseñas | arreglado | `tools/api-seguridad-fuerza.js` · `tools/api-cuentas.js` | — |
| 10 | Inyección de instrucciones en un chatbot | bien (no hay chatbot) | — (no hay modelo de lenguaje en la app) | — |
| 11 | XSS almacenado | arreglado | `tools/e2e-seguridad.js` | Probar la verificación del banco (3-D Secure) cuando Square pase a producción |
| 12 | Web shell por la subida de archivos | arreglado | `tools/api-fundaciones.js` (subidas disfrazadas) | — |
| 13 | Inyección SQL | bien | `tools/api-seguridad-dinero.js` §13 | — |
| 14 | Respaldos cifrados, programados y fuera del proveedor | falta algo de Juan | `tools/verificar-respaldo.js` · `tools/respaldo.sh simulacro` (CI; cifra, descifra y restaura) | Los dos secretos del respaldo; los archivos de Storage |
| 15 | Registros y alertas | arreglado | `tools/api-seguridad-alertas.js` · `tools/api-plataforma.js` | El tema de ntfy y Resend para que las alertas salgan |
| 16 | Avisos del asesor de Supabase | arreglado (queda un aviso por diseño, ver nota) | `tools/api-seguridad.js` §4 · el asesor en la nube el 11/12/2026: 0 errores; 0 avisos de `authenticated` (eran 284) | — (la limpieza de 11 funciones sin uso es opcional, nota) |

## Lo que tiene que hacer Juan a mano

No hay que rotar ninguna clave: no apareció ningún secreto en el repo ni en su historial.

1. **Encender el respaldo** (GitHub → el repo → *Settings → Secrets and variables → Actions*), dos secretos:
   - `SUPABASE_DB_URL`: la cadena de conexión de la base (Supabase → *Connect → Session pooler*). Mejor con un
     usuario de **solo lectura** sobre `rym` y `rym_privado` que con `postgres`: ese secreto abre la base
     compartida de todas las apps.
   - `RESPALDO_CLAVE`: una frase al azar de 32 caracteres o más (por ejemplo, `openssl rand -base64 33`).
     **Guárdala también fuera de GitHub** (en un gestor de contraseñas): sin ella, los respaldos no se pueden abrir.
   Después, en *Actions → Respaldo → Run workflow*, una corrida a mano para ver que sale el `.tar.gpg`.
2. **Respaldar los archivos de Storage** (fotos, documentos KYC, comprobantes): el respaldo diario no los
   incluye. Una copia semanal a otro proveedor (por ejemplo, rclone hacia S3 o Backblaze).
3. **Que las alertas salgan del servidor:**
   - Correo: los secretos `RYM_RESEND_API_KEY` y `RYM_RESEND_DE` en Supabase (*Edge Functions → Secrets*), con el
     dominio verificado en Resend. Sin ellos, las alertas se quedan en la campana y en la bandeja de salida.
   - Teléfono (opcional): un tema de ntfy largo y difícil de adivinar, guardado en el editor SQL de Supabase:
     `insert into rym_privado.secretos (nombre, valor) values ('alertas_ntfy', 'https://ntfy.sh/<tema>') on conflict (nombre) do update set valor = excluded.valor;`
4. **Probar la tarjeta con la verificación del banco (3-D Secure)** antes de pasar Square a producción: en sandbox,
   con una tarjeta de prueba que la pida, y con la consola del navegador abierta. Si sale «Refused to…», avisar para
   añadir ese dominio a la política.
5. **Decidir los «cuatro ojos» en la conciliación:** que una segunda persona confirme los pagos grandes antes de
   darlos por buenos (punto 7).
6. **Para el proyecto compartido (no es de Rico y Más):** el asesor de Supabase pide activar *Leaked password
   protection* (Authentication → Policies). Rico y Más no usa Supabase Auth; lo usan otras apps del proyecto.

## Punto por punto

### 1 · IDOR
Las tablas viven en `rym` con RLS y sin políticas: nadie las lee directo; todo pasa por funciones `public.rym_*` que
toman la sesión y comprueban dueño, rol y estado. Fallaba el reparto: un repartidor sin zona veía **todos** los
pedidos en camino, y el repartidor de prueba (contraseña pública `demo1234`) veía pedidos de personas reales.
Arreglado en `20261211170000_rym_seguridad_reparto.sql`: un repartidor real solo ve los pedidos de su zona (sin
zona, ninguno); el de prueba solo ve pedidos de prueba; nadie marca «dirección con error» en un pedido que todavía
no salió. `tools/api-seguridad.js` recorre además **todas** las funciones `rym_*` sin sesión, con una inventada y
con cada rol que no les toca.

### 2 · Escalada de rol en el registro
`rym_registrar` no tiene parámetro de rol (la API ni la encuentra si se lo mandan) y siempre crea compradores;
`rym_perfil_guardar` ignora rol, comercio, 2FA y correo aunque vengan en los datos. Los roles del equipo solo se
dan por invitación de una cuenta real con sesión elevada.

### 3 · El servidor valida la administración
Cada función de administración llama a `rym_privado.exigir(sesión, roles)` y las sensibles a `exigir_si_real`
(cuenta real, 2FA y sesión elevada en los últimos minutos). Fallaba la zona del repartidor: la cambiaba la cuenta
de Operaciones de prueba, cuya contraseña es pública. Arreglado: ahora pide una cuenta real con sesión elevada.

### 4 · Claves de API en el cliente
El navegador solo recibe la URL del proyecto y la **clave publicable** (`assets/js/rym-config.js`), pensada para
ir en el navegador: no da acceso a nada por sí misma. La clave de servicio solo vive en las funciones de borde
(variable de entorno de Supabase). `tools/escanear-secretos.js` busca en todo lo que se publica claves de servicio,
JWT de `service_role`, claves de Stripe, Resend, GitHub, AWS, Google, llaves privadas y cadenas de conexión con
contraseña; corre en la CI.

### 5 · `.env` y secretos en el historial
El escáner revisa también **todo el historial** de git (la CI baja el historial completo). Está limpio: no hay que
rotar ninguna clave. `.gitignore` excluye `.env*`, llaves y volcados.

### 6 · Precio puesto por el cliente
El checkout (`rym_checkout_crear`) calcula precio, envío, descuentos, crédito y tasa en el servidor y solo usa lo
que manda el navegador para **comparar**: si el total que vio no coincide, rechaza. La prueba manda cantidades
raras (0, -1, 11, 1,5, «1e3», «abc», nula, desbordada), un total rebajado a 0,01 y precios, descuentos y crédito
colados en los datos: nada de eso pasa.

### 7 · Webhooks falsificados
La app no recibe webhooks: los pagos (Zelle y transferencia) los **reporta** el comprador y los **concilia** a
mano Finanzas contra el banco. Las dos funciones de borde exigen identidad: `rym-archivos` la sesión del usuario
(y la clave de servicio para confirmar), `rym-envios` la clave de servicio, el secreto de la tarea o una cuenta
real del equipo. Riesgo que queda: un comprador puede reportar una referencia inventada o de otra persona (el
servidor no compara el nombre de quien paga); lo frena que Finanzas mire el banco. Recomendación: que una segunda
persona confirme las conciliaciones grandes («cuatro ojos»).

### 8 · Carreras
Dentro de la misma transacción que crea el pago, el checkout bloquea las filas de los productos del carrito
(`for update`, por SKU) y la tabla prohíbe reservar más de lo que hay (`stock_res <= stock_fis`); el cupón se
bloquea (`for update`) antes de contar sus usos. La prueba lanza **50 checkouts a la vez** por la API, con 50
compradoras reales de prueba, contra la última unidad de un producto, y otros 50 con un cupón de un solo uso: en
los dos casos, exactamente 1 éxito, sin errores del servidor y el stock nunca queda en negativo.

Para saber que la prueba no pasa «de casualidad», se quitó el candado en la base local y se volvió a correr: sin el
candado del cupón, **6 de 50** lo usaron; sin el candado ni la regla del stock, **10 pedidos** se llevaron 1 sola
unidad. Con solo el candado quitado, la regla de la tabla sigue frenando la sobreventa (dos barreras).

### 9 · Fuerza bruta
Ya había topes (contraseña: 8 fallos por cuenta y red cada 15 minutos; 2FA: 10 por cuenta). Fallaban con
peticiones en paralelo (30 contraseñas a la vez dejaban 16 intentos anotados) y no había techo diario. Arreglado en
`20261211180000_rym_seguridad_fuerza_bruta.sql`: los intentos de una misma cuenta se serializan, la 2FA se pausa
hasta el día siguiente tras 20 fallos en 24 horas y la contraseña tras 200 fallos en un día desde redes que la
persona no usó esa semana (ella sigue entrando desde las suyas). Sin código de entrega (no existe en la app).

### 10 · Chatbot
No hay chatbot ni modelo de lenguaje: no aplica.

### 11 · XSS almacenado
Todo lo que escribe un usuario se pinta escapado (`esc()` en las vistas, `textContent` en los avisos). Faltaba la
segunda barrera: ahora cada página lleva una **política de contenido** (CSP) que no deja correr scripts en línea,
atributos `on…=` ni `eval` (`script-src 'self'` más la huella del único `APP.montar();`); la genera
`tools/generar_paginas.py`, también para `index.html` y `sin-conexion.html`, cuyos scripts salieron a
`assets/js/rym-acceso.js` y `assets/js/rym-sin-conexion.js`. La prueba comprueba la política de las 87 páginas,
que un `<img onerror>`, un `<script>`, un `eval` y un `setTimeout` de texto colados no corren, y que
`<img src=x onerror=alert(1)>` y `<script>` guardados en una dirección y en el chat se ven como texto. GitHub Pages
no deja poner cabeceras: la política va en `<meta>`, que no admite `frame-ancestors` (sin protección contra que
otra web la meta en un marco).

El pago con tarjeta (Square, fusionado el 11/12/2026; con las claves de sandbox solo pagan las cuentas de prueba)
carga su script y su formulario en un marco de Square. La política lo permite **solo** en las dos páginas del pago guiado (`tienda/confirmacion` y
`tienda/pago`) y solo con los dominios que Square documenta (producción y sandbox); la prueba falla si cualquier
otra página deja cargar un script o un marco de fuera, o si esas dos dejan de permitir el de Square. Square no
documenta los dominios de la verificación del banco (3-D Secure): hay que probarla con una tarjeta de prueba
que la pida y mirar si la consola del navegador muestra algo bloqueado.

**El riesgo grande se cerró el mismo día:** hasta el 11/12/2026 el sitio vivía en `rengifojjrr.github.io`, el
mismo origen que Tumbo y las demás apps publicadas desde esa cuenta, y el navegador les daba a todas el mismo
`localStorage`: un XSS en **cualquiera** de ellas podía leer la sesión de Rico y Más. Ahora vive en su dominio,
`ricoymass.com` (la dirección vieja redirige), con su propio almacenamiento. Las sesiones abiertas en la dirección
vieja se habrían quedado allí hasta caducar; un SELECT en la nube muestra que no queda ninguna de una cuenta real.

### 12 · Web shell por las subidas
Ya había lista blanca de tipos (JPEG, PNG, WebP, PDF y MP4; nunca SVG ni HTML), tope de tamaño por propósito,
nombre al azar y carpeta por usuario o comercio (`<propósito>/<dueño>/<uuid>.<ext>`), y las imágenes se re-codifican en el navegador (sin EXIF). Fallaba que el
tipo lo declaraba el navegador: un HTML subido como PNG quedaba publicado. Arreglado en
`20261211160000_rym_seguridad_archivos.sql` y `supabase/functions/rym-archivos/`: antes de aceptar un archivo, la
función lee sus primeros bytes y comprueba la firma real; si no coincide, lo borra. Confirmar una subida ya solo lo
puede hacer la función (antes se podía llamar directo). La prueba sube `.php`, `.html` y `.svg` disfrazados de
`.jpg`, `.png`, `.webp` y `.pdf`: todos rechazados y borrados. Lo que queda: el servidor no re-codifica las
imágenes (lo hace el navegador); se sirven desde el dominio de Supabase, con el tipo verificado, nunca desde el
de la app.

### 13 · Inyección SQL
Todas las funciones usan parámetros; el SQL dinámico usa `format()` con `%I`/`%L` o `using`. La prueba manda
`' or 1=1 --`, `'; drop table …` y otras al buscador de la tienda (texto, orden y filtros), al acceso y a los
buscadores del equipo: sin errores de SQL, sin devolver de más y sin borrar nada; y comprueba que las funciones
públicas con SQL dinámico siguen siendo solo las revisadas. El buscador de la tienda solo usa letras y números:
`%`, `_` o `\` no hacen de comodín (solos, son una búsqueda vacía, que muestra el catálogo público como sin texto).
Lo que queda (menor): en los buscadores del equipo un `%` o `_` en el texto funciona como comodín de `like` (solo
amplía lo que esa persona ya puede ver).

### 14 · Respaldos
`.github/workflows/respaldo.yml` (antes en `docs/plantillas/`) corre todos los días a las 03:17 de La Habana:
vuelca solo lo de Rico y Más (`tools/respaldo.sh volcar`), lo cifra con AES-256 (gpg) y guarda solo el `.gpg` como
artefacto de GitHub 30 días, fuera de Supabase. Sin los secretos termina con una nota y no respalda; con la base
pero sin una frase de 32 caracteres o más, falla (nunca guarda sin cifrar). Esto cambia la indicación del encargo
inicial («quítalo hasta que estén los secretos»): el flujo ya no falla sin ellos, y así solo falta ponerlos.

**Último simulacro de restauración: 2026-12-11** (`tools/respaldo.sh simulacro`, en la base local: vuelca, cifra
con AES-256 como el respaldo programado, comprueba que con otra clave no se abre, descifra, restaura en una base
nueva como la de un proyecto Supabase, compara tabla por tabla filas y huella del contenido —144 tablas iguales y
291 funciones `rym_*`—, comprueba que se puede entrar y que la auditoría sigue inmutable). Además corre en la CI en
cada push. Restaurar de verdad: `docs/PRODUCCION.md` («Respaldos»).

Lo que falta: los secretos (lista de abajo) y los **archivos** de Storage (fotos, documentos KYC, comprobantes),
que el respaldo no incluye (solo sus filas).

### 15 · Registros y alertas
La auditoría (`rym.auditoria`) es inmutable (dos disparadores impiden cambiarla, borrarla o vaciarla) y guarda
quién, qué y cuándo. Nuevo en `20261211190000_rym_seguridad_alertas.sql`: cada 10 minutos (`rym-alertas-seguridad`,
pg_cron) se buscan anomalías — muchas contraseñas o códigos 2FA fallidos por cuenta o por red, cambios de rol,
2FA desactivada, invitaciones, exportaciones de Finanzas, sesiones cerradas por la administración, cambios de
método de pago o de ajustes, consultas de documentos KYC en ráfaga y movimientos de dinero de madrugada — y cada
una avisa una sola vez: campana y correo a superadministración, aviso a la persona afectada y, si está configurado,
ntfy. Ahora también quedan auditadas la sesión elevada y la exportación de Finanzas. Retención: las alertas, un
año; la auditoría no se borra; los intentos fallidos de acceso y de 2FA, un día (lo que miden los topes).
En la nube desde el 11/12/2026: su primera pasada levantó dos alertas reales y correctas (la activación del pago
con tarjeta y la invitación del primer superadministrador del lanzamiento).

### 16 · Asesor de Supabase
El asesor de seguridad de Supabase, corrido en la nube el 11/12/2026 después de aplicar las cinco migraciones
de seguridad, filtrado a lo de Rico y Más (esquemas `rym` y `rym_privado`, funciones `public.rym_*`):

| Aviso | Nivel | Sobre lo de Rico y Más | Qué es |
|-------|-------|------------------------|--------|
| Errores (cualquiera) | ERROR | 0 | — |
| `authenticated_security_definer_function_executable` | WARN | **0** (eran 284) | Arreglado en `20261211200000_rym_seguridad_permisos.sql` |
| `anon_security_definer_function_executable` | WARN | 284 | Por diseño (abajo) |
| `rls_enabled_no_policy` | INFO | 146 | Por diseño: RLS sin políticas = nadie lee las tablas directo |

**Arreglado.** Las 284 funciones `rym_*` se podían ejecutar también como `authenticated`, el rol de Supabase Auth
que usan otras apps del proyecto. Rico y Más no lo usa (el navegador llama como `anon` con su propia sesión; las
funciones de borde, con la clave de servicio; pg_cron, como `postgres`). La migración se lo quita solo a
`public.rym_*`, filtrado por prefijo; antes, un SELECT en la nube mostró que tocaba exactamente 284 funciones, todas
`rym_`, ninguna de otra app. Después: 0 para `authenticated`, las mismas 284 para `anon`, las de Tumbo e IAM-IGO
sin cambios y la huella de Tumbo igual. Los permisos por omisión de `public` no se tocaron (son de todo el
proyecto): por eso la convención del `CLAUDE.md` es que cada función nueva revoque `authenticated` en su migración,
y `tools/api-seguridad.js` §4 falla si alguna lo puede ejecutar (falló con 284 antes de la migración y pasa
después).

**Por diseño: «anon puede ejecutar una función SECURITY DEFINER».** Es la forma de la API entera: el navegador
solo tiene la clave publicable (`anon`) y cada función recibe la sesión de Rico y Más y comprueba dentro quién es,
su rol, la propiedad y el estado. Quitarle `anon` apaga la tienda. El asesor no puede ver esa comprobación; la
prueba que la sustituye es `tools/api-seguridad.js`, que lee la lista de funciones de la propia API (una nueva entra
sola) y comprueba que ninguna da datos sin sesión o con una inventada, que cada función con roles rechaza a cada rol
que no le toca y que las que no piden sesión son exactamente las públicas revisadas.

**Limpieza opcional.** 11 de esas 284 funciones no las llama la página: `rym_tasas`, `rym_tasa_proponer` y
`rym_tasa_decidir` (la tasa de cambio heredada de la versión venezolana; en Cuba se cobra en dólares),
`rym_cobertura` y `rym_cobertura_guardar` (la cobertura anterior a las zonas de entrega), `rym_envio_metricas`,
`rym_chat_pendientes`, `rym_niveles_publicos`, `rym_novedades_baja`, `rym_repartidor_zona` y `rym_archivo_acceso`
(esta la usa la función de borde de archivos). No son un agujero: todas exigen sesión y rol (lo comprueba el
barrido). Sobran, y retirarlas reduce la superficie, pero algunas tienen pruebas propias y pantallas pensadas para
después: es una decisión de producto, no de seguridad.

**No son de Rico y Más (para Juan, punto 6 de su lista):** *Leaked password protection* desactivada (Supabase
Auth), 5 funciones con `search_path` sin fijar y una extensión en `public`. Son de otras apps del proyecto
compartido; no se tocaron.
