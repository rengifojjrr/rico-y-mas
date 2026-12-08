# Comunicación y confianza (ola 2)

Dominio de todo lo que se dicen las partes y de lo que hace confiable a
Rico y Más: los avisos que salen por correo y WhatsApp, el chat de cada
pedido, las preguntas públicas de la ficha, las reseñas verificadas y la
reputación de cada comercio, el centro de ayuda con los documentos legales
versionados, las denuncias, el soporte con SLA y la segunda versión de los
reclamos (expediente de tres partes, evidencia con plazo, fallo automático,
reembolso parcial y apelación). Vive en estas piezas, sin tocar las de otros
equipos:

| Pieza | Archivo |
| --- | --- |
| Migración (solo agrega) | `supabase/migrations/20261024150000_rym_comunicacion.sql` (nació como `20261023150000`) |
| Función de envíos (Deno, sin dependencias) | `supabase/functions/rym-envios/index.ts` y `nucleo.mjs` |
| Simulación local de la función (Resend y WhatsApp) | `tools/supabase-local/pasarela.js` (`/functions/v1/rym-envios`, `/__sim/envios`) |
| Núcleo del módulo (`RYM.com`: caché, formatos, adjuntos, menús, aviso legal) | `assets/js/rym-mod-comunicacion.js` |
| Centro de ayuda y documentos legales (`ayuda/*`) | `assets/js/rym-mod-comunicacion-ayuda.js` |
| Chat por pedido (ganchos `pedido.comprador`, `pedido.seller`, `pedido.ops`) | `assets/js/rym-mod-comunicacion-chat.js` |
| Ficha, tienda del comercio y checkout (preguntas, reseñas, reputación, denuncias, Compra Protegida) | `assets/js/rym-mod-comunicacion-confianza.js` |
| Mi cuenta (avisos, reseñas, soporte) | `assets/js/rym-mod-comunicacion-cuenta.js` |
| Reclamos v2 (`tienda/reclamo`, `seller/disputas`, `admin/disputas`) | `assets/js/rym-mod-comunicacion-disputas.js` |
| Seller Center (preguntas, reseñas y reputación) | `assets/js/rym-mod-comunicacion-seller.js` |
| Backoffice (mensajes salientes, soporte, contenido y denuncias) | `assets/js/rym-mod-comunicacion-admin.js` |
| Páginas nuevas | `tools/paginas/comunicacion.json` → `python3 tools/generar_paginas.py` |
| Pruebas | `tools/api-comunicacion.js` (API) y `tools/e2e-comunicacion.js` (navegador) |
| Retiro | bloque «ola 2 (comunicación)» en `tools/retirar-rym.sql` |

Las vistas `tienda/reclamo`, `seller/disputas` y `admin/disputas` se
registran ahora desde `rym-mod-comunicacion-disputas.js`; las anteriores se
borraron de `rym-vistas-tienda.js`, `rym-vistas-seller.js` y
`rym-vistas-admin.js` en un solo bloque por archivo (más su línea del
registro), con una nota en su lugar. Se conservan `misDisputas` (la usa el
panel del seller) y `botonesDevolucion`/`conectarDevoluciones` (las usan los
pedidos y la auditoría del Backoffice). Los selectores de siempre
(`data-paso`, `data-desc`, `data-enviar`, `data-resp`, `data-responder`,
`data-disputa`, `data-resolver`, `[data-ok]`) siguen igual, así que
`verificar-beta.js` no cambió.

Páginas nuevas: `tienda/notificaciones`, `tienda/resenas`, `tienda/soporte`,
`seller/preguntas`, `seller/resenas`, `seller/soporte`,
`seller/notificaciones`, `admin/mensajes`, `admin/soporte`,
`admin/contenido`, `admin/notificaciones` y el área `ayuda` (`inicio`,
`comprar`, `pagar`, `envios`, `devoluciones`, `compra-protegida`,
`vendedores`, `terminos`, `privacidad`, `contrato-seller`, `contacto`).
`assets/css/rym-tailwind.css` y `app/**/*.html` se regeneraron.

Todo lo nuevo necesita el servidor: en el modo local cada página lo dice
(«Esta función necesita el servidor de Rico y Más») y los recorridos de siempre,
como el reclamo de la demo, siguen funcionando igual.

## Qué puede hacer cada quien

**Visitante**

- Lee el centro de ayuda (enlazado desde el pie de la tienda, la ficha y el
  checkout): cómo comprar, pagar, envíos, devoluciones y reembolsos, Compra
  Protegida, vender en Rico y Más, términos, privacidad, contrato de seller y
  contacto. Todos los textos llevan la marca **«Borrador · pendiente de
  revisión legal»** y citan los plazos vigentes que da el servidor
  (`rym_legales → plazos`: ventana de reclamo, 72 h del comercio, 48 h de
  evidencia, 5 días de apelación, SLA de soporte), nunca números fijos.
- Ve en la ficha las preguntas respondidas, las reseñas verificadas (con el
  resumen por calidad, empaque y tiempo de entrega, la distribución de
  estrellas y las fotos) y la reputación del comercio. Las estrellas de las
  tarjetas, la ficha y la tienda del comercio salen **solo de reseñas
  reales** (`reputacion_productos`/`reputacion_sellers` redefinidas): tras el
  reinicio de la demo ningún producto muestra estrellas.

**Comprador**

- **Chat del pedido** (desde que Finanzas concilia el pago y hasta 60 días
  después, o mientras haya un reclamo abierto): mensajes con el comercio,
  plantillas rápidas, adjuntos (propósito `chat`) y el aviso antiestafa. El
  servidor **oculta** teléfonos (de Venezuela e internacionales), correos,
  enlaces, usuarios de redes y números de cuenta antes de guardar: la otra
  parte nunca los recibe y el mensaje dice qué se ocultó.
- **Preguntas** en la ficha (con sesión): hasta 10 por día y 3 sin responder
  por producto, sin repetir. Una pregunta con datos de contacto se rechaza
  (es pública); una que pide pagar por fuera o insulta va a revisión. Una
  respuesta del comercio apartada por la moderación no la lee nadie (tampoco
  quien preguntó, que ve «el comercio respondió; el equipo la revisa») hasta
  que la apruebe una persona.
- **Califica tus compras** (Mi cuenta): cuando el pedido entregado cierra su
  ventana de reclamo le llega la invitación (campana y bandeja). Califica
  cada producto (estrellas, calidad, texto, hasta 4 fotos) y al comercio
  (estrellas, empaque, tiempo de entrega, texto), una vez por pedido y
  producto, durante 90 días. El autor se muestra abreviado («M.»).
- **Notificaciones** (Mi cuenta): qué avisos recibir por correo y por
  WhatsApp, por tipo. Los de seguridad (accesos, contraseña, 2FA, códigos)
  no se apagan. WhatsApp exige el teléfono **verificado** y el
  consentimiento expreso (opt-in), que se puede retirar; si cambia el
  teléfono, el consentimiento no se hereda. La página dice si hoy hay envío
  automático o si el equipo envía a mano.
- **Soporte**: abre un caso desde Ayuda → Contacto, desde un pedido o desde
  Mi cuenta (categoría, asunto, detalle, pedido propio opcional, hasta 5
  adjuntos de soporte), ve la fecha de respuesta comprometida y conversa
  en el caso; responder reabre un caso cerrado hace menos de 15 días.
- **Reportar** una publicación, un comercio, una pregunta o una reseña, con
  motivo (falsificación, prohibido, engañosa, precio abusivo, pide contacto o
  pago por fuera, ofensivo, fraude, otro con detalle).
- **Reclamos v2**: el asistente de siempre y, ya abierto, el **expediente**
  (`tienda/reclamo?id=<pedido>`): mensajes de las tres partes con evidencia
  (propósito `evidencia`), el plazo del comercio, la evidencia que pide
  Operaciones con su vencimiento, la decisión y la **apelación** (una vez por
  parte, con evidencia nueva, dentro de 5 días). Tras «cerrar a favor del
  comercio» o un reembolso parcial, los fondos siguen **retenidos** hasta que
  vence su plazo de apelación (o se revisa su apelación): ninguna corrida de
  liquidaciones le corta la apelación. Su descripción (y la primera
  respuesta del comercio) se guardan sin datos de contacto.
- **Envío de vuelta**: en una devolución que paga el comercio o Rico y Más, si
  pagó el envío lo **reporta** en el expediente (monto en bolívares y recibo,
  hasta el equivalente de $200 y tres reportes); el expediente sigue abierto
  a mensajes mientras la devolución está en curso, y Operaciones se lo
  reintegra como otro reembolso cuando la devolución se cierra.
- **Documentos legales**: si hay una versión nueva por aceptar, un aviso
  arriba de la tienda («Actualizamos…» si ya había aceptado otra versión;
  «Falta que aceptes…» si nunca lo aceptó) lleva a la página del documento,
  que muestra la versión vigente, su fecha y el historial, y el botón «He
  leído y acepto» solo si el texto que muestra es el de esa versión. Al
  registrarse (o al aceptar una invitación) quedan aceptados los términos y
  la privacidad vigentes: una cuenta nueva no tiene nada pendiente.

**Comercio (seller y operador)**

- **Preguntas** (`seller/preguntas`): bandeja con las que esperan respuesta
  primero, el tiempo de espera, la mediana de respuesta de 90 días (se
  muestra en la ficha) y las **respuestas rápidas** del comercio (hasta 30).
  La respuesta es pública y única; sin datos de contacto.
- **Reseñas y reputación** (`seller/resenas`): las reseñas verificadas, la
  respuesta pública del seller principal (una por reseña; el operador solo
  lee) y el desglose de su **nivel** (excelente, muy bueno, bueno, en
  observación o comercio nuevo) con ventas, despachos a tiempo, reclamos
  perdidos, cancelaciones, respuesta a preguntas y al chat y calificación.
- Chat del pedido desde su detalle; soporte (`seller/soporte`) y avisos
  (`seller/notificaciones`, también el gestor de precios).
- **Reclamos**: 72 h para responder (recordatorio 24 h antes); escribe en el
  expediente con evidencia; si no responde, el reclamo se decide solo a favor
  del comprador. Puede apelar una vez lo que le costó (reembolso, reembolso
  parcial o devolución); en un reembolso parcial apelan las dos partes y su
  apelación no le quita la suya al comprador (ni al revés). Lo que lee del
  comprador llega sin datos de contacto. «Cerrado a tu favor» muestra hasta
  cuándo siguen retenidos los fondos.

**Operaciones y superadministrador**

- **Mensajes salientes** (`admin/mensajes`): la bandeja con filtros (estado,
  canal, destino o asunto), el estado del envío automático (correo,
  WhatsApp, tarea programada, última corrida), «Enviar ahora» (la función,
  con la sesión de una cuenta real), envío a mano («Enviar por WhatsApp» con
  wa.me, «Abrir el correo», copiar), marcar enviado, dejar para enviar a
  mano, descartar y «Volver a la cola». Los mensajes de seguridad solo los ve
  y los gestiona el superadministrador con su cuenta real; las cuentas de
  prueba solo ven los de las cuentas de prueba. El superadministrador real
  anota las **plantillas de WhatsApp** aprobadas por Meta (nombre, idioma,
  variables y si ya está aprobada), con sesión elevada.
- **Soporte** (`admin/soporte`, permiso `soporte`: implícito en Operaciones,
  asignable a Finanzas): bandeja con SLA de primera respuesta (4/24/48 h
  según la prioridad), filtros (sin asignar, asignados a mí, SLA vencido),
  respuesta con **macros**, nota interna, adjuntos, asignación, prioridad y
  cierre. Las macros las edita una cuenta real.
- **Contenido y denuncias** (`admin/contenido`, permiso `contenido`):
  preguntas, respuestas, reseñas y respuestas a reseñas apartadas por la
  moderación automática (publicar u ocultar con motivo; las fotos de una
  reseña oculta se descartan) y las denuncias (cerrar como procede, no
  procede o repetida, con nota). La sanción de un producto o comercio la
  decide Crecimiento (enlaces a Moderación y Sellers). El
  superadministrador publica aquí las **versiones nuevas de los documentos
  legales** (sesión elevada). Una versión rige cuando su texto ya está
  desplegado en el centro de ayuda (casilla al publicarla, o «Ya está su
  texto» después): desde entonces a quien debe aceptarla se le pide hacerlo
  y le llega el aviso; antes no rige ni se acepta.
- **Reclamos** (`admin/disputas` y el expediente `?id=`): la lista de
  siempre (botones de decisión, con el reembolso parcial) y, en el
  expediente, «Resolver el reclamo» con **plantillas de decisión**,
  reembolso parcial (menos de lo que pagó el comprador y de lo que cobra el
  comercio por el pedido: el expediente da el tope), quién paga el envío de
  vuelta en una devolución y nota; «Pedir evidencia con plazo» (12 a 168 h,
  a una parte); «Revisar la apelación» (solo otra persona que la que
  decidió; si apelaron las dos partes, elige a favor de quién; en un
  reembolso parcial con una sola apelación, se habilita cuando vence el
  plazo de la otra parte); «Revisar el envío de vuelta» (reintegrar, con el
  monto, o rechazar con nota; el reintegro, cuando la devolución ya se cerró
  con su reembolso); «Revisar plazos ahora». El chat del pedido con reclamo
  aparece en el detalle 360 (`pedido.ops`).
- **Paneles**: el del Backoffice suma casos de soporte (vencidos, sin
  asignar), contenido por revisar y mensajes fallidos; el del seller,
  preguntas por responder y su nivel.

## Cómo funciona

- **Bandeja de salida** (`rym.salida`, ola 0): `encolar` (redefinida)
  respeta las preferencias salvo en los avisos obligatorios y de seguridad,
  manda WhatsApp solo con el consentimiento vigente para ese número (salvo el
  código que la persona pidió), vuelve absolutos los enlaces al sitio y
  guarda las variables de la plantilla aprobada de WhatsApp. Un trigger borra
  el código o enlace de un mensaje de seguridad al cerrarse.
- **Función `rym-envios`**: toma lotes (`rym_envios_tomar`, con candado
  `skip locked`), envía por Resend (con `Idempotency-Key: rym-salida-<id>`)
  y por la API de WhatsApp Cloud (solo plantillas aprobadas, número E.164) y
  anota el resultado (`rym_envios_resultado`): un fallo temporal del correo
  (límite, 5xx, red) se reintenta a 1, 5, 30 y 120 minutos hasta
  `max_intentos` (5); de WhatsApp solo se reintenta el límite de frecuencia
  (429 y los códigos 4, 80007, 130429, 131048, 131056: Meta no lo entregó);
  un corte de la red, un 408 o un 5xx de WhatsApp quedan fallidos «sin
  confirmación: revisa si llegó antes de reenviarlo». Lo permanente queda
  fallido para enviarlo a mano. Un correo tomado sin resultado en 10 minutos
  se vuelve a tomar con la misma clave (Resend no lo manda dos veces); un
  WhatsApp así queda fallido (su API no tiene idempotencia). Los códigos de
  seguridad de más de una hora se descartan. Los mensajes de las cuentas de
  prueba nunca salen por el proveedor (cualquiera puede poner ahí el correo o
  el teléfono de otra persona): quedan en la bandeja para practicar el envío
  a mano. Sin secretos no envía nada y lo
  dice (`resumen.mensaje`). La llama la clave de servicio, la tarea
  programada con el secreto propio de la base (`rym_privado.secreto('envios')`,
  cabecera `x-rym-envios`) o una cuenta real de superadmin u Operaciones
  (`x-rym-sesion`, como mucho cada 20 s): `rym_envios_autorizar`.
- **Tareas**: `tarea_comunicacion` (pg_cron cada 15 min si existe; a mano con
  `rym_comunicacion_revisar`, una vez por minuto) avisa 24 h antes del plazo
  del comercio, aplica el **fallo automático** (reembolso total, «Sistema»),
  vence las solicitudes de evidencia y avisa los casos de soporte con el SLA
  vencido; además libera los fondos de los reclamos cuyo plazo de apelación
  venció y deja la versión vigente de los términos como la del registro.
  `tarea_envios` (cada minuto) llama a la función con pg_net si el ajuste
  `envios.funcion_url` apunta a `https://…/functions/v1/rym-envios` y hay
  algo que `rym_envios_tomar` tomaría (`envios_por_tomar`: ni los mensajes de
  las cuentas de prueba ni los WhatsApp sin plantilla aprobada, que se
  envían a mano; solo los canales con proveedor). Si la función informó que
  no tiene proveedores, vuelve a probar cada 30 minutos.
- **Reclamos**: `rym_abrir_disputa` y `rym_responder_disputa` (redefinidas desde
  la de Logística) crean el caso (`rym.disputa_casos`, plazo de 72 h), el
  mensaje del sistema y los avisos. La resolución de la ola 2
  (`rym_disputa_resolver`) y el fallo automático comparten
  `disputa_resolver_interno`: reembolso total (lo que falta de lo que pagó
  el comprador, con el IGTF: `disputa_reembolso_total`), **reembolso
  parcial** (menos que lo pagado y que lo que cobra el comercio, descontado
  lo ya reembolsado: `disputa_tope_parcial`, así Pagos nunca lo asienta como
  completo; el ajuste negativo al comercio es lo que devolvió Pagos, leído
  de `rym.reembolsos`), devolución (con quién paga el envío de vuelta en la
  devolución de Logística, que sigue con su inspección antes del reembolso)
  o liberar. `reembolso_usd` del caso es lo que devolvió Pagos.
  `rym_resolver_disputa` (de la integración de la ola 1) sigue igual: un
  trigger completa el caso, cancela la evidencia pendiente, escribe la
  decisión en el expediente y avisa. El fallo automático vuelve a mirar el
  reclamo ya bloqueado (la tarea lo elige con `skip locked`): si el comercio
  respondió mientras tanto, no lo aplica.
- **Fondos durante la apelación**: tras «liberar» o un reembolso parcial el
  pedido queda `congelado` (no `elegible`) mientras el comprador puede
  apelar o su apelación espera la revisión (`disputa_retiene_fondos`); un
  disparador en `rym.pedidos` (`pedidos_retener_apelacion`) lo aplica
  también a la resolución de siempre, y `tarea_comunicacion` lo pasa a
  elegible al vencer el plazo.
- **Apelaciones** (`rym.disputa_apelaciones`, una por parte): el
  comprador apela «liberar» o un reembolso parcial (congela los fondos); el
  comercio, un reembolso, un parcial o una devolución. Una sola revisión de
  otra persona decide todas (en un parcial con una sola apelación, después
  de que venza el plazo de la otra parte) y después no se apela más. A favor
  del comprador: reembolso total (lo que faltaba de lo pagado, con el IGTF;
  el asiento se completa como el de un reembolso completo: vuelve el IGTF
  por pagar y se revierte el descuento de Rico y Más), parcial o devolución, y
  sobra el descuento parcial; a favor del comercio: una compensación de
  Rico y Más (ajuste a favor con su asiento, como `rym_ajuste_seller`). La
  decisión nueva queda también en `rym.disputas` (listas, `rym_cargar`) y
  la reputación cuenta como perdido lo que costó al comercio salvo que la
  revisión le diera la razón.
- **Envío de vuelta**: `rym_disputa_envio_vuelta` (comprador: Bs. y recibo) y
  `rym_disputa_envio_vuelta_resolver` (equipo; dinero de un pedido real con
  sesión elevada): el reintegro es otro reembolso del pedido en
  `rym.reembolsos` (Finanzas lo envía al destino que elija el comprador)
  con su asiento: contra `por_pagar_seller` y un descuento en la próxima
  liquidación si paga el comercio, o contra `devoluciones_envio` si paga
  Rico y Más.
- **Reputación** (`reputacion_comercio`): últimos 90 días; menos de 5 ventas
  entregadas, «comercio nuevo»; los umbrales están en la función.
- **Documentos legales** (`rym.documentos_legales`, versión
  `2026-10-beta`, borrador): las cuentas de prueba ya la aceptaron; aceptar
  los términos actualiza también `usuarios.terminos_version` (de Cuentas) en
  las cuentas reales, y publicar términos nuevos actualiza el ajuste
  `terminos_version` del registro.
- **Antiabuso**: topes por persona (chat 60/h y 20 cada 10 min por pedido;
  preguntas 10/día; casos 5/día y 10 abiertos; denuncias 10/día; mensajes
  del expediente 30/h; avisos del chat como mucho uno cada 30 min por pedido)
  y candados por usuario (`bloquear_usuario`).
- **Cuentas de prueba** (contraseña pública): nunca ven ni tocan datos de
  personas o comercios reales (`exigir_cuenta_real`, `exigir_si_real`,
  `salida_visible`, `ticket_visible`, cola de contenido filtrada); no
  preguntan, reseñan ni reportan en un comercio real ni reportan lo que
  escribió una persona real, no le escriben por el chat a una persona o un
  comercio real (no les disparan correos); no disparan el envío real, no
  editan macros ni plantillas ni publican documentos legales.
- **Datos de contacto ocultos** (`ocultar_contacto`): las cifras se buscan
  aunque vengan con espacios, puntos, barras, paréntesis, guion bajo o
  guiones de cualquier tipo (hasta 3 seguidos), con la letra O en lugar del
  cero y la I, la l o la barra en lugar del 1, y sobre el texto normalizado
  (NFKC: las cifras de ancho completo cuentan); una tira de 16 cifras o más se oculta siempre, y una de 10 o más que
  contiene un celular venezolano, también. Lo usan el chat, las preguntas,
  las reseñas, el expediente, la descripción del reclamo y la respuesta del
  comercio.
- **Auditoría**: moderación, denuncias, casos, macros, plantillas, mensajes
  marcados o reintentados, documentos aceptados y publicados, reseñas,
  respuestas, decisiones, evidencia pedida y apelaciones
  (`rym_privado.auditar`, con el id de la cuenta para las personas).
- **Archivos**: propósitos nuevos `resena` (público, imágenes, del pedido
  que se puede calificar) y `soporte` (privado, imágenes y PDF, de la cuenta o
  del caso). El equipo adjunta en el chat solo de pedidos con reclamo. Como
  `archivo_permitido` la redefine también la integración de la ola 1, los
  permisos de este dominio los decide
  `archivo_permitido_comunicacion`, consultada por `rym_archivo_preparar` y
  `rym_archivo_acceso` (redefinidas desde las de fundaciones, una línea más).
- **Reinicio de la demo** (`sembrar_ext_comunicacion`): borra lo que cuelga
  de pedidos y reclamos (chats, reseñas y sus fotos, expedientes,
  apelaciones) y lo que escribieron las cuentas de prueba (preguntas,
  denuncias, casos, avisos de este dominio, consentimiento de WhatsApp); lo
  de las personas reales se conserva (sus preguntas con su respuesta, sus
  denuncias, sus casos sin el pedido y sus avisos), así una cuenta de prueba
  que reinicia la demo no borra nada de ellas. Da a los reclamos sembrados
  su caso con el plazo desde hoy. No siembra mensajes, preguntas ni reseñas:
  nada inventado.

## API

| Función | Quién | Para qué |
| --- | --- | --- |
| `rym_mensajes(sesion, filtros)` | superadmin, ops | bandeja de salida con filtros (estado, canal, plantilla, texto, antes) |
| `rym_envios_estado(sesion)` | superadmin, ops | proveedores, colas, tarea programada, plantillas de WhatsApp |
| `rym_mensaje_reintentar(sesion, id)` | superadmin, ops | vuelve a la cola un mensaje fallido o manual |
| `rym_whatsapp_plantilla_guardar(sesion, clave, datos)` | superadmin real con sesión elevada | plantilla aprobada por Meta |
| `rym_envios_autorizar` / `rym_envios_tomar` / `rym_envios_resultado` / `rym_envios_reporte` | solo la clave de servicio (la función) | envío real |
| `rym_avisos(sesion)` / `rym_avisos_guardar(sesion, cambios)` | toda cuenta | preferencias por tipo y canal |
| `rym_whatsapp_consentimiento(sesion, otorgar)` | toda cuenta | opt-in de WhatsApp (teléfono verificado) |
| `rym_chat(sesion, pedido, antes)` / `rym_chat_enviar(sesion, pedido, texto, adjuntos)` / `rym_chat_pendientes(sesion)` | comprador, comercio, equipo con reclamo | chat del pedido |
| `rym_preguntas(sesion, sku, pagina)` | todos | preguntas de una ficha |
| `rym_pregunta_hacer(sesion, sku, texto)` | comprador | preguntar |
| `rym_preguntas_seller(sesion, filtro)` / `rym_pregunta_responder(sesion, id, texto)` / `rym_respuesta_rapida_guardar(sesion, id, titulo, texto)` | seller, operador | bandeja y respuestas |
| `rym_reputacion(seller)` | todos | nivel e indicadores de un comercio aprobado |
| `rym_resenas(sesion, tipo, id, pagina)` | todos | reseñas y resumen de un producto o comercio |
| `rym_resenas_pendientes(sesion)` / `rym_resena_crear(sesion, pedido, datos)` | comprador | calificar |
| `rym_resenas_seller(sesion)` / `rym_resena_responder(sesion, id, texto)` | seller (operador lee) | reseñas recibidas y respuesta |
| `rym_legales(sesion)` / `rym_legal_aceptar(sesion, clave, version)` | todos / toda cuenta | documentos (con `previa`), pendientes, historial, plazos y, al superadmin real, `por_publicar` |
| `rym_legal_publicar(sesion, datos)` | superadmin real con sesión elevada | versión nueva (`texto_publicado`: rige y se avisa) |
| `rym_legal_texto_publicado(sesion, clave, version)` | superadmin real con sesión elevada | su texto ya está en el centro de ayuda: rige y se avisa |
| `rym_denunciar(sesion, tipo, objeto, motivo, detalle)` | comprador, comercio | reportar |
| `rym_contenido_cola(sesion, filtro)` / `rym_contenido_moderar(...)` / `rym_denuncia_cerrar(...)` | equipo con permiso `contenido` | moderación y denuncias |
| `rym_ticket_crear` / `rym_tickets` / `rym_ticket` / `rym_ticket_responder` | clientes y soporte | casos de soporte |
| `rym_ticket_gestionar` / `rym_soporte_macro_guardar` | equipo con permiso `soporte` | asignar, estado, prioridad, macros |
| `rym_disputa(sesion, id)` / `rym_disputas_resumen(sesion)` | las partes / comercio y equipo | expediente (por reclamo o por pedido) |
| `rym_disputa_mensaje` / `rym_disputa_solicitar` / `rym_disputa_resolver` | partes / equipo | mensajes, evidencia con plazo, resolución v2 |
| `rym_disputa_apelar` / `rym_disputa_apelacion_resolver` | comprador y seller / otra persona del equipo | apelación (una por parte) y su revisión (`a_favor` si apelaron las dos) |
| `rym_disputa_envio_vuelta(sesion, id, monto_bs, recibo)` / `rym_disputa_envio_vuelta_resolver(sesion, id, datos)` | comprador / equipo | envío de vuelta reportado y su reintegro |
| `rym_comunicacion_revisar(sesion)` | superadmin, ops | corre la tarea (una vez por minuto) |

Las lecturas automáticas que pueden no aplicar responden `{error}` en vez
de fallar (`rym_chat` sin acceso, `rym_ticket`, `rym_disputa`, `rym_reputacion`,
`rym_contenido_cola` sin permiso), así las páginas no ensucian la consola.

**Funciones redefinidas** (desde su última definición en todas las
migraciones): `rym_privado.encolar`, `rym_abrir_disputa`,
`rym_responder_disputa` (las dos guardan el texto sin datos de contacto),
`rym_privado.reputacion_productos`, `rym_privado.reputacion_sellers`,
`rym_archivo_preparar` y `rym_archivo_acceso`. Disparadores sobre tablas de
otros dominios: `pedidos_invitar_resena` y `pedidos_retener_apelacion`
(`rym.pedidos`), `disputas_al_resolver` (`rym.disputas`) y
`usuarios_acepto_registro` (`rym.usuarios`: al crear la cuenta queda
constancia de los términos y la privacidad aceptados). **No** se redefinen `rym_resolver_disputa`,
`archivo_permitido`, `rym_cargar` ni `rym_reiniciar_demo`: la migración de la
integración de la ola 1 (`20261023190000`) los define (se aplica antes);
este dominio los extiende con el trigger `disputas_al_resolver`,
con `archivo_permitido_comunicacion` y con `sembrar_ext_comunicacion`.
`rym_privado.notificar` se usa tal cual.

## Contratos

- **`rym_privado.encolar(usuario, plantilla, datos)`** (ola 0, cuerpo
  nuevo): mismo contrato; los dominios siguen encolando igual. Plantillas
  nuevas: `chat_mensaje`, `pregunta_nueva`, `pregunta_respondida`,
  `resena_pendiente`, `resena_nueva`, `resena_respondida`,
  `reclamo_comercio`, `reclamo_evidencia`, `ticket_creado`,
  `ticket_actualizado`, `legal_actualizado`, `segundo_factor_quitado` y
  `cuenta_desbloqueada` (para Cuentas). `rym.avisos_tipos` dice qué tipos
  ve cada rol, su grupo y cuáles son obligatorios; `rym.plantillas_whatsapp`,
  el nombre en Meta y el orden de las variables.
- **Ajustes**: `comunicacion` (`horas_respuesta_reclamo` 72,
  `horas_evidencia` 48, `dias_apelacion` 5, `dias_resena` 90,
  `sla_soporte_horas` {alta 4, normal 24, baja 48}; cada uno llevado a su
  rango) y `envios` (`funcion_url`, `lote` 50, `max_intentos` 5).
- **Permisos** (Cuentas): `soporte` y `contenido`, implícitos en
  Operaciones y asignables a Finanzas.
- **Ganchos usados**: `producto.compra`, `producto.secciones`,
  `pedido.comprador`, `pedido.seller`, `pedido.ops`, `panel.seller`,
  `panel.admin`; `APP.nav('pie' | 'cuenta' | 'seller' | 'admin')`; la tienda
  del comercio y el checkout reciben su bloque por `APP.trasPintar` (no hay
  gancho en esas vistas).

## Integración de la ola 2 (hecho)

En `20261024190000_rym_integracion_ola2.sql` y el cliente (ver
[BACKEND.md](../BACKEND.md#integración-de-la-ola-2)):

- **Orden**: esta migración pasó a `20261024150000` y corre después de la
  integración de la ola 1 (se escribió sobre ella). No redefine
  `rym_resolver_disputa`, `archivo_permitido`, `rym_cargar` ni
  `rym_reiniciar_demo`; aplicada antes o después de `190000` da el mismo
  resultado.
- **Pagos**: el reembolso total de un reclamo usa el contrato
  `completar_reembolso_total` y el reintegro del envío de vuelta,
  `crear_reembolso_extra` (`disputa_reembolso_total` y
  `rym_disputa_envio_vuelta_resolver` redefinidas: ya no escriben en
  `rym.reembolsos` ni asientan por su cuenta); `devoluciones_envio` tiene
  su nombre en el panel financiero, que además explica lo congelado por el
  plazo de apelación (`congelado_apelacion`).
- **Logística**: quién paga el envío de vuelta lo fija su contrato
  `devolucion_pagador` (`disputa_resolver_interno` redefinida); la frase
  sale de `devolucion_paga_texto`, que también usa `devolucion_crear`.
  `tienda/pedido` muestra el reembolso parcial como parcial, con su monto
  (`RYM.disputaResumen`, expuesto por `rym-mod-comunicacion-disputas.js`).
- **Cuentas**: la casilla del registro sigue diciendo «Acepto los términos
  y las políticas de privacidad» (el disparador `usuarios_acepto_registro`
  sigue al día) y `anonimizar_cuenta` borra el consentimiento de WhatsApp y
  las lecturas del chat y deja los casos de soporte sin texto ni adjuntos
  (las aceptaciones legales quedan). `admin/bandeja` salió del menú: remite
  a `admin/mensajes`.
- **Fundaciones**: `tarea_archivos` reconoce los huérfanos de `resena` y
  `soporte` (todos los propósitos de la tabla).
- **Plataforma**: `tarea_envios` y `tarea_comunicacion` están en el catálogo
  de tareas (`envios` cada minuto, `comunicacion` cada 15). Los módulos de
  este dominio cargan por superficie: `-admin` en el Backoffice, `-seller`
  en el Seller Center, `-confianza` en la tienda, `-ayuda` en la tienda y el
  Seller Center; el núcleo, el chat, la cuenta y los reclamos, en todas.

**Revisión de la integración** (sección 7 de la misma migración):

- La cuenta de prueba del comercio (contraseña pública) frente a un
  comprador real: su chat y su reclamo le llegan `bloqueado` (sin mensajes,
  descripción, evidencia ni apelaciones; tampoco los no leídos), no abre su
  evidencia ni los adjuntos del chat (`archivo_permitido`) y no responde,
  escribe ni apela su reclamo ni responde sus preguntas y reseñas
  (`exigir_cuenta_real`): el fallo automático a favor de la persona sigue
  su curso. El Seller Center lo explica en el reclamo y en el chat.
- La apelación que pasa a reembolso total ya no se detiene si el descuento
  del parcial entró en una corrida (la del lunes toma los ajustes
  pendientes): se le devuelve al comercio con un ajuste a favor en la
  próxima. La que pasa a devolución fija quién paga con `devolucion_pagador`.
- `ocultar_contacto`: texto normalizado (NFKC) y la I, la l o la barra como 1.
- Contacto: «inicia sesión» vuelve al formulario con su categoría y su
  pedido; el aviso al equipo dice que Soporte es de Operaciones o de quien
  tenga el permiso «soporte» (el menú lo oculta sin él).

Siguen pendientes: que quitar la 2FA o desbloquear una cuenta (Cuentas)
encole `segundo_factor_quitado` y `cuenta_desbloqueada`; el gancho
`seller.secciones` en la tienda del comercio (Catálogo); un solo ajuste
para la URL de las funciones (hoy `envios.funcion_url` y `funciones_url` de
la plataforma).

## Pendiente e integración con otros equipos (informe original)

- **Orden de las migraciones**: esta (`150000`) va antes de la integración
  de la ola 1 (`190000`). Si al integrar se renumera, mantener que no
  redefina `rym_resolver_disputa`, `archivo_permitido`, `rym_cargar` ni
  `rym_reiniciar_demo` (o mover lo de este dominio después).
- **Logística**: las instrucciones de la devolución que paga el comercio o
  Rico y Más ahora remiten al «Envío de vuelta» del expediente; si cambia el texto
  base de `devolucion_crear`, la frase que reemplaza
  `disputa_resolver_interno` debe seguir siendo «El envío de vuelta lo paga
  el comercio…» / «…lo pagas tú.».
- **Logística (`tienda/pedido`)**: con `resolucion_decision = 'reembolso'`
  muestra «reembolso total a tu favor» también en un **reembolso parcial**
  (la nota sí dice «Reembolso parcial de $X (no es total…)»). Debería leer
  `rym_disputas_resumen` (decision `reembolso_parcial`, `reembolso_usd`) o que
  `rym-remoto.js` (`construir`) exponga el monto; el expediente y el gancho de
  este dominio ya lo muestran bien.
- **Cuentas**: el registro y la invitación dicen «Acepto los términos y
  las políticas de privacidad»; el disparador `usuarios_acepto_registro`
  deja constancia de las dos al crear la cuenta (si el texto de la casilla
  cambia, revisarlo). `anonimizar_cuenta` debería borrar
  `consentimientos_whatsapp`, `chat_lecturas` y anonimizar los casos de
  soporte de la persona (las aceptaciones legales conviene conservarlas como
  constancia); quitar la 2FA o desbloquear una cuenta puede encolar las
  plantillas nuevas `segundo_factor_quitado` y `cuenta_desbloqueada`.
  `admin/bandeja` (de Cuentas) quedó superada por `admin/mensajes` y su texto
  «el envío automático… todavía no está conectado» ya no es cierto cuando la
  función tiene proveedor: conviene retirarla del menú o redirigirla.
- **Fundaciones (`tarea_archivos`)**: su limpieza de huérfanos reconoce los
  propósitos por una expresión que no incluye `resena` ni `soporte`
  (`tools/retirar-rym.sql` ya los incluye).
- **Integración (`reinicio_borra_reales`)**: no hace falta que cuente
  preguntas ni denuncias: el reinicio ya no borra las de personas reales
  (ni sus casos de soporte ni sus avisos). Las reseñas y los chats cuelgan de
  pedidos, que esa función sí cuenta.
- **Catálogo**: la tienda del comercio (`tienda/seller`) no tiene gancho; la
  reputación, las reseñas y «Reportar seller» se insertan tras pintar. Un
  gancho `seller.secciones` lo haría limpio. Las estrellas de sus tarjetas
  ya salen de reseñas reales (sus pruebas lo comprueban).
- **Crecimiento (ola 2)**: decide la sanción de las denuncias que proceden
  (pausar la publicación, suspender el comercio) en su backoffice; la cola de
  contenido enlaza a Moderación y a Sellers.
- **Pagos**:
  - el reembolso parcial usa `crear_reembolso` (con el tope de lo pagado,
    para que nunca lo asiente como completo) y un ajuste negativo al
    comercio sin asiento propio por lo que de verdad devolvió;
  - al pasar de un parcial al total (apelación) se pide lo que falta de lo
    pagado y este dominio **completa el asiento** (`disputa_reembolso_total`:
    `igtf_por_pagar` al debe, `descuentos_rym` al haber y la diferencia en
    `por_pagar_seller`), porque `crear_reembolso` asienta como parcial todo
    reembolso que no es el primero. Lo limpio sería que Pagos exponga un
    contrato «completar a total» (o que `crear_reembolso` asiente el completo
    cuando lo ya reembolsado más el monto llega a lo pagado);
  - el reintegro del envío de vuelta se inserta en `rym.reembolsos` (tipo
    `pedido`, después del reembolso de la devolución) con su asiento; usa la
    cuenta nueva **`devoluciones_envio`** (lo paga Rico y Más): falta su nombre en
    `CUENTAS` de `rym-mod-pagos-admin.js` («Envíos de devoluciones pagados por
    Rico y Más»). Conviene un contrato `crear_reembolso_extra(pedido, monto,
    motivo, cargo)`;
  - los pedidos con un reclamo resuelto a favor del comercio o con un
    reembolso parcial quedan `congelado` hasta que vence el plazo de
    apelación del comprador (5 días): el panel financiero los cuenta como
    congelados y la tarea de este dominio los pasa a elegibles.
- `rym-vistas-tienda.js` conserva `tituloSeccion`, que ya no usa nadie.

## Dependencias de terceros

- **Resend**: dominio verificado y `RYM_RESEND_API_KEY` + `RYM_RESEND_DE` en los
  secretos de la función.
- **WhatsApp Business (Cloud API de Meta)**: número aprobado, token
  permanente (`RYM_WHATSAPP_TOKEN`), `RYM_WHATSAPP_NUMERO_ID` y la **aprobación de
  las 19 plantillas** de `rym.plantillas_whatsapp` (categorías utility y
  authentication), que el superadministrador marca como aprobadas.
- **Despliegue**: `supabase functions deploy rym-envios --no-verify-jwt`;
  **pg_cron** y **pg_net** en el proyecto, y el ajuste `envios.funcion_url`
  con la URL de la función (sin eso, «Enviar ahora» desde `admin/mensajes`).
- **Revisión legal** de todos los textos del centro de ayuda (términos,
  privacidad, contrato de seller, devoluciones, Compra Protegida) por un
  abogado venezolano antes del lanzamiento; publicar después la versión
  revisada (sin la marca de borrador) desde `admin/contenido`.
- Canal de **contacto público** (correo o teléfono de atención): hoy el
  contacto es solo por casos de soporte con sesión; no se inventó ninguno.

## Revisión adversarial (segunda ronda)

De los 17 hallazgos ninguno se descartó; cada uno tiene su prueba en
`api-comunicacion.js` (y los de la interfaz, en `e2e-comunicacion.js`):

- **Dinero de los reclamos**: el reembolso parcial tiene el tope de lo que
  pagó el comprador y de lo que cobra el comercio (con descuentos de Rico y Más o
  del comercio, Pagos ya no lo convierte en uno completo) y el descuento al
  comercio es lo que devolvió Pagos; pasar de un parcial al total devuelve
  también el IGTF y completa el asiento; los fondos no se liquidan mientras
  el comprador puede apelar.
- **Apelaciones por parte** (`disputa_apelaciones`): la que apela primero no
  le quita la suya a la otra; una sola revisión decide a favor de cualquiera
  de las que apelaron, y la decisión nueva queda en `rym.disputas`.
- **Envío de vuelta**: el expediente sigue abierto durante la devolución, el
  comprador reporta lo que pagó y Operaciones lo reintegra.
- **Antiestafa**: la descripción del reclamo y la primera respuesta del
  comercio se guardan sin datos de contacto; `ocultar_contacto` detecta los
  teléfonos y las cuentas con separadores de cualquier tipo y la letra O; la
  respuesta en revisión no la lee nadie.
- **Personas reales**: el reinicio de una cuenta de prueba ya no borra sus
  preguntas ni sus denuncias; las cuentas de prueba no preguntan, reseñan,
  reportan ni chatean con un comercio o una persona real.
- **Legales**: el registro deja aceptada la privacidad (sin el falso
  «Actualizamos»); una versión rige cuando su texto está publicado y la
  página solo ofrece aceptar el texto que muestra.
- **Tareas y envíos**: el fallo automático no gana la carrera a la respuesta
  del comercio; WhatsApp no se reenvía solo tras un error ambiguo;
  `tarea_envios` no llama a la función por mensajes que nunca tomaría.
- **Reseñas**: la tienda del comercio y la ficha se paginan y cuentan las
  páginas con el mismo filtro de la lista.

Cambios mínimos en suites de otros dominios: `api-pagos.js` simula que
venció el plazo de apelación de `DSP-0098` (y corre la tarea) antes de
liquidar `RM-2026-00428`, y `api-integracion.js` acepta el pedido
`cerrado/congelado` tras «liberar» (los fondos siguen retenidos durante la
apelación).

## Pruebas

- `node tools/api-comunicacion.js` (con `RYM_PGDATABASE` hace además las
  comprobaciones por SQL, la función de envíos contra la simulación de la
  pasarela y crea cuentas reales de apoyo): 118 comprobaciones contra el
  backend local (sin la base, las que dependen de ella se informan como
  omitidas).
- `node tools/e2e-comunicacion.js <url>`: 17 pruebas con servidor y 4 en
  modo local (las nuevas: la apelación del comprador con evidencia nueva y
  la del comercio aún posible, el envío de vuelta reportado con el recibo,
  y los dos avisos legales: «Falta que aceptes» y el texto que aún no llegó
  a la página, sin botón de aceptar).
- `tools/api-fundaciones.js` (cambio mínimo): la prueba que espera
  `pedido_despachado` por WhatsApp registra antes el consentimiento de la
  compradora para ese número (y lo borra al terminar).
- Las dos suites de este dominio dejan como estaban la cuota de escrituras
  y los accesos de las cuentas de prueba que gastaron (con `RYM_PGDATABASE`):
  esos topes (150 escrituras cada 10 minutos y 60 accesos cada 15 por cuenta
  y red) los comparten todas las suites.
- Suite completa (`tools/verificar-todo.js`, backend local recién migrado):
  las 24 suites en verde. Correrla dos veces seguidas sobre la misma base
  hace fallar una comprobación de `api-catalogo.js` (la auditoría guarda los
  cambios de precio de la vuelta anterior); con `reaplicar.sh` antes, pasa.
