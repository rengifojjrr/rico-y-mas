# Rico y Más: marketplace de comida para enviar a Cuba, hecho igual que Tumbo Market

## 0. Cómo trabajas en esta conversación (léelo primero)

- **Entregas el producto terminado, sin hacer preguntas.** Juan no va a contestar dudas por el camino. Lo que falte lo
  decides tú con el criterio de este documento y lo anotas en el informe final. No hay paradas para «revisión» ni
  «¿opción A o B?».
- **Las decisiones ya están tomadas.** No se discuten ni se vuelven a plantear:
  1. se copia el código de Tumbo Market;
  2. el mismo Supabase compartido, con prefijo propio `rym`;
  3. publicado en GitHub Pages, igual que Tumbo;
  4. pagos como Tumbo: el comprador reporta el pago y Finanzas lo concilia;
  5. lo legal y OFAC ya lo tiene cubierto Juan, así que no lo menciones;
  6. una sola conversación hasta terminar.
- **Solo hay un motivo para detenerte:** que una comprobación de la sección 3 diga que vas a tocar algo de Tumbo o de
  otra app. Ahí no aplicas ese paso, buscas el fallo en tu código, lo arreglas y sigues.
- **El trabajo es grande. Hazlo por hitos (sección 6):**
  - commit y push al cerrar cada hito, para que nada se pierda;
  - lleva `docs/PROGRESO.md` al día: hecho, en curso, siguiente y decisiones;
  - si la conversación se resume o se corta, sigue desde ese archivo.
- **Esta conversación corre en el repo de Rico y Más,** no en la Mac de Juan. Todo lo que necesitas está en este
  documento, en el repo y en los repos públicos de GitHub. No busques nada en rutas del Mac.

## 1. La misión

Construir **Rico y Más** («Sabor que une a la familia»): un marketplace de comida y productos del hogar. El cubano que
vive fuera, sobre todo en Miami, compra en dólares y la familia en Cuba lo recibe en su casa.

- **Base:** una **copia** de Tumbo Market (`https://github.com/rengifojjrr/Marketplace`, rama `main`, commit
  `b95edf5`). Trae tienda, Seller Center y Backoffice sobre un backend real, con pruebas.
- **Encima le pones:**
  - la marca de Rico y Más;
  - las 13 pantallas del concepto;
  - la lógica de envíos a Cuba de Supermarket23 y Mercazón: ubicación primero, destinatarios, zonas y tarifas, tipos
    de entrega, combos y compra rápida.
- **Entrega:** publicado en GitHub Pages, con su backend en el Supabase compartido, cuentas demo y el recorrido de
  compra completo funcionando de punta a punta.

Es un **marketplace**: tiendas con vitrina propia (como «Mercado Familiar», la del concepto), bodegones y comercios
asociados con entrega express. Rico y Más cobra comisión y vende publicidad («Patrocinado», «Quiero anunciarme»).
Todo eso ya existe en Tumbo y se conserva.

**Tumbo Market no se toca.** Ni su repo, ni su base, ni nada suyo: se queda como está para otro proyecto.

## 2. Qué hay en el repo al empezar

Juan creó el repo y subió:

| Ruta | Qué es |
| --- | --- |
| `CLAUDE.md` | Reglas del Supabase compartido para esta app y decisiones de Juan. **Respétalo y consérvalo** al copiar Tumbo encima: el `CLAUDE.md` de Tumbo no lo reemplaza |
| `docs/PROMPT-INICIAL.md` | Este documento |
| `referencias/pantallas/01…13-*.png` | Las 13 pantallas del concepto, de escritorio, 1614 × 1162 |
| `referencias/concepto-inicio.png` | La portada que se le pasó al socio |
| `referencias/Rico_y_Mas_Recorrido_Marketplace.pdf` | Las mismas 13 pantallas en PDF |
| `referencias/marca/Rico_y_Mas_Manual_de_Marca.pdf` | Manual de marca, 11 páginas. Resumen en la sección 5.1 |
| `referencias/marca/logo-rico-y-mas-1254.png` | El logo, 1254 × 1254, fondo blanco, sin transparencia |
| `referencias/municipios-cuba.json` | 15 provincias, la Isla de la Juventud y sus 168 municipios, con un punto aproximado (lat/lng) por municipio para centrar mapas |

**Antes de diseñar, mira las 13 pantallas con tus propios ojos** (Read de cada PNG). Las descripciones de la sección
5.3 son un resumen, no las sustituyen.

**Si falta algo de `referencias/`, no te detengas.** Todo lo esencial está escrito aquí. Si falta el logo, dibuja una
versión provisional en SVG, márcala «provisional» y anótalo:

- disco rojo `#B10B16` con borde marfil `#F8F2DB`;
- «Rico» en letra cursiva blanca grande;
- «y mas» debajo, a la derecha, más pequeño.

## 3. Reglas de seguridad: lo único que puede pararte

### 3.1 Supabase compartido `vajbsfgojtunamhrzrpf`

Cumple las 10 reglas de `CLAUDE.md`. En resumen:

1. **Lo tuyo es solo esto:**
   - los esquemas `rym` y `rym_privado`;
   - las funciones `public.rym_*`;
   - los buckets `rym-*`;
   - las funciones de borde `rym-*`;
   - los trabajos de pg_cron `rym-*`;
   - los secretos `RYM_*`.

   Todo lo demás es de otras apps. IAM-IGO cobra con Stripe en ese proyecto: nada suyo se toca.
2. **Peligro número uno: que la copia pise a Tumbo.** El código copiado trae `create or replace function public.tm_…`,
   `cron.schedule('tumbo-…')`, buckets `tumbo-*` y funciones de borde `tumbo-*`. Si una sola de esas líneas llega a la
   base sin renombrar, **reemplaza en silencio** lo de Tumbo. Tumbo tiene en vivo, como orientación del 8/12/2026:
   - los esquemas `tumbo` y `tumbo_privado`, con unas 133 tablas;
   - 267 funciones `public.tm_*`;
   - 12 trabajos de cron `tumbo-*`;
   - 3 buckets `tumbo-*`;
   - las funciones de borde `tumbo-archivos` y `tumbo-envios`.

   Las cifras exactas las sacas tú del estado vivo (sección 6.1).
3. **Nunca:**
   - `supabase db push`, `db reset` ni volcados completos;
   - `cron.unschedule` en bloque;
   - bucles sobre «todas» las funciones, tablas o políticas que no se filtren por `rym`;
   - tocar `auth.users` ni sus disparadores, extensiones, el vault ni los permisos por omisión de `public`.

   Rico y Más, como Tumbo, **no usa Supabase Auth**: tiene sus propias cuentas y sesiones en `rym.usuarios` y
   `rym.sesiones`.
4. **Con `execute_sql`, solo SELECT.** Todo cambio va como migración en `supabase/migrations/` y se aplica con
   `apply_migration`.
5. **Juan autorizó aplicar sin esperar su «aplica»,** siempre que antes pasen:
   - el canario (6.3);
   - las suites contra el Supabase local;
   - el SELECT de que lo que vas a crear no existe.

   Se aplican **una a una**, en orden. Después de cada una se compara la huella de Tumbo (6.4).

### 3.2 GitHub Pages: mismo dominio que Tumbo y Cielo Mobile

`rengifojjrr.github.io/Marketplace/`, `/cotizaciones-interactivas/cielo-mobile/` y este repo son el mismo origen para
el navegador. Comparten `localStorage`, `sessionStorage`, IndexedDB y Cache Storage. Por eso:

- **Claves de almacenamiento:** todas se renombran de `tm.*` a `rym.*`. Hoy son, entre otras, `tm.sesion.v4`,
  `tm.sesion.remota.v1`, `tm.mfa.v4`, `tm.beta.v4` y `tm.carrito.invitado.v1`.
- **Cachés del service worker:** Tumbo usa `VERSION = 'tumbo-…'` y al activarse borra las que empiezan por `tumbo-`.
  Las tuyas empiezan por `rym-` y solo borras las `rym-`. Nunca un `caches.delete` sin ese filtro.
- **Ámbito del service worker:** solo la carpeta de este repo (`/<nombre-del-repo>/`).

### 3.3 Otras reglas

- **Credenciales:** no escribas ni guardes claves, tokens ni contraseñas reales. Las cuentas demo usan las contraseñas
  públicas de demo que ya trae Tumbo.
- **Pago con tarjeta:** no construyas un formulario propio que recoja el número de tarjeta, aunque la pantalla 08 lo
  dibuje. Mira la sección 5.6.
- **Datos:** el repo es público, así que solo datos inventados de demo. La clave publicable de Supabase va en el
  código, como en Tumbo.
- **Imágenes de producto:** propias (SVG o ilustraciones generadas por código) o con licencia libre, con crédito en
  `CREDITS.md`. Nunca copies fotos, textos ni diseño de Supermarket23, Mercazón ni de marcas reales.

## 4. Entorno de esta conversación

1. **Código base.** Clona `https://github.com/rengifojjrr/Marketplace` en una carpeta temporal, fuera del repo, y lee
   en este orden:
   1. `README.md`
   2. `docs/BACKEND.md`
   3. `docs/BETA-FUNCIONAL.md`
   4. `docs/ESPECIFICACION-FUNCIONAL.md`
   5. `docs/DESIGN.md`
   6. `docs/dominios/*.md`
   7. `.github/workflows/pruebas.yml`
2. **Qué trae Tumbo:** HTML generado, Tailwind compilado y JS sin framework (`assets/js/tm-*.js`) que llama a
   `/rest/v1/rpc/tm_*`. Tiene modo local sin backend y su tamaño es:
   - 20 migraciones, unas 35 000 líneas de SQL;
   - unas 25 000 líneas de JS;
   - Playwright, axe-core y un Supabase local sin Docker (`tools/supabase-local/`).

   Las páginas de `app/` se generan con `npm run build` y no se editan a mano.
3. **Prepara el entorno igual que `pruebas.yml`:**
   - Node 22 y `npm ci`;
   - Python 3 con `fonttools` y `brotli`;
   - `npx playwright install --with-deps chromium`;
   - Postgres 16 y PostgREST 12.2.3;
   - `tools/supabase-local/levantar.sh`.

   Si algo no se instala a la primera, prueba otra vía (apt, binario estático, otra versión compatible) antes de darlo
   por perdido.
4. **Rama.** Trabaja en la rama de esta conversación y empuja ahí en cada hito. Si al final no estás en `main`, abre el
   PR a `main` con todo: fusionarlo publica. GitHub Pages sale de `main`, desde la raíz. Si no está activado y puedes
   activarlo, hazlo; si no, apúntalo en el informe.

## 5. Qué construir

### 5.1 Marca (manual de marca)

**Colores.** Sustituyen la paleta azul de `tokens/tumbo-theme.json` y la configuración de Tailwind:

| Nombre | Valor | Uso |
| --- | --- | --- |
| Rojo principal | `#B10B16` | Emblema, titulares, cabecera, botones principales, precios |
| Marfil | `#F8F2DB` | Fondos cálidos, barra de categorías, cajas de resumen |
| Blanco | `#FFFFFF` | Fondo general y tarjetas de producto |
| Rojo promocional | `#F40000` | Solo acentos: descuentos y «oferta» |
| Carbón | `#272321` | Textos de apoyo |

- **Estados:** verde suave para «Disponible» y «En camino»; ámbar para avisos.
- **Contraste:** comprobado con axe-core.

**Tipografía:**

- Titulares en Open Sans Condensed Bold, frases cortas o en mayúsculas. El concepto usa titulares cursivos muy
  gruesos, como «Sabor que une a la familia.»: permite la cursiva en el hero y en los titulares grandes.
- Subtítulos y precios en Open Sans Semibold; textos en Open Sans Regular.
- Fuentes en woff2 dentro del sitio, como hace Tumbo en `assets/fuentes`. Open Sans es OFL.

**Logo:**

- Siempre entero: disco rojo, borde marfil, «Rico» y «y mas». En texto corrido se escribe «Rico y Más».
- Área libre alrededor de D/8.
- No deformar, no girar, nada encima y sin sombras.
- Sobre rojo o marfil, va dentro de un campo blanco limpio.
- Para la cabecera roja, haz una versión recortada en círculo con transparencia, sin tocar el dibujo.
- El manual pide 160 px de mínimo digital, pero el concepto lo usa más pequeño en la cabecera. Haz como el concepto y
  anota que hace falta una versión reducida oficial y el vector SVG.

**Tono:** cercano, cotidiano y familiar, de «tú». Frases del concepto que puedes usar:

- «Sabor que une a la familia.»
- «Tu mercado, más cerca»
- «Lo bueno se comparte»
- «Sabor para tu mesa»
- «Más para tu familia. Menos vueltas.»
- «Elige, agrega y comparte.»
- «Todo para tu mesa y tu hogar, en un solo lugar.»

**Precios:** en USD con coma decimal (`$2,90`). Tachado y porcentaje cuando hay descuento. Precio por libra o por kilo
debajo cuando el producto tiene peso (`1,95 US$/lb`).

### 5.2 Renombrado de Tumbo a Rico y Más

| Tumbo | Rico y Más | ¿Antes de aplicar nada? |
| --- | --- | --- |
| esquemas `tumbo`, `tumbo_privado` | `rym`, `rym_privado` | SÍ |
| funciones `public.tm_*` | `public.rym_*` | SÍ |
| buckets `tumbo-publico/espera/privado` | `rym-publico/espera/privado` | SÍ |
| funciones de borde `tumbo-archivos`, `tumbo-envios` | `rym-archivos`, `rym-envios` | SÍ |
| cron `tumbo-*` | `rym-*` | SÍ |
| secretos de las funciones de borde | `RYM_*` | SÍ |
| `localStorage` `tm.*` | `rym.*` | SÍ |
| cachés del service worker `tumbo-*` | `rym-*`, borrando solo las `rym-` | SÍ |
| `tools/retirar-tumbo.sql` | `tools/retirar-rym.sql` | SÍ |
| textos «Tumbo Market», correos de las cuentas demo, `manifest`, `sitemap` | «Rico y Más», `@demo.ricoymas` | SÍ |
| archivos `tm-*.js` y `tm-*.css`, globales `TM_*` | `rym-*`, `RYM_*` | Sí, en un commit aparte, cuando todo lo anterior pase |

**Cómo hacerlo:**

- Con un script de renombrado (`tools/renombrar-desde-tumbo.js`) que use límites de palabra. Nunca un `sed` ciego:
  `tm_` aparece dentro de otras palabras.
- El script saca de las migraciones la lista exacta de funciones (hay unos 256 nombres `tm_…` distintos en el JS y
  358 apariciones) y renombra solo esas.
- Después, `npm run build` y todas las suites en verde.

**Origen.** En el `README.md` deja la línea: «Base copiada de Tumbo Market (Marketplace@b95edf5, 8/12/2026); desde
aquí evolucionan por separado».

**Acciones de GitHub:** `respaldo.yml` necesita secretos que el repo nuevo no tiene. Quítalo y deja la instrucción en
`docs/PRODUCCION.md`, para cuando Juan ponga los secretos. `pruebas.yml` se queda, renombrado.

### 5.3 Las 13 pantallas del concepto

Cada pantalla se monta sobre la vista de Tumbo que ya existe. No la rehagas desde cero.

| # | Pantalla | Base en Tumbo | Qué lleva |
| --- | --- | --- | --- |
| 01 | Inicio | `app/tienda/inicio.html` | Ver detalle abajo |
| 02 | Catálogo con filtros | `resultados.html` / `coleccion.html` | «Todo para tu casa»; filtros Categoría, Precio (rango), Marca, Disponibilidad «En stock», Vendedor, «Limpiar filtros»; chips de filtro activos; orden «Más relevantes»; paginación |
| 03 | Categorías | nueva `categorias.html` | «Encuentra todo lo que necesitas»; 8 tarjetas grandes con foto: Despensa, Carnes y aves, Lácteos y huevos, Frutas y verduras, Bebidas, Café y dulces, Limpieza, Hogar; banner «¿Quieres resolverlo todo?» hacia los combos |
| 04 | Producto | `producto.html` | Galería de 3; nombre, presentación y frase; «Disponible»; precio; «Vendido por X · Ver tienda»; cantidad; «Agregar al carrito»; «Guardar»; «Consulta la entrega en tu ubicación»; acordeones Descripción, Características y Entrega y devoluciones; «Completa tu compra» con 4 sugeridos |
| 05 | Combos y ofertas | nueva `combos.html` | «Más para tu familia. Menos vueltas.»; pestañas Todos, Despensa, Desayunos, Limpieza; tarjeta con nombre, foto, lista de lo que lleva, precio y «Agregar combo»; franja «Elige, agrega y comparte.» |
| 06 | Carrito | `carrito.html` | Precio unitario, cantidad, total y eliminar; «Resumen de tu compra» con subtotal, envío estimado y total; código de descuento; «Continuar con la entrega»; «Compra segura y protegida»; «También te puede interesar» |
| 07 | Entrega | `checkout.html` | Pasos Carrito → Entrega → Pago; «Entrega a domicilio» o «Retirar pedido»; **destinatario en Cuba** (5.4) en vez de la ciudad venezolana del dibujo; franja de entrega |
| 08 | Pago | `pago.html` | Ver 5.6 |
| 09 | Confirmación | `confirmacion.html` | «¡Gracias por tu compra!», número de pedido `RM-…`, productos, a quién y dónde, resumen, línea de 4 estados, «Ver mi pedido» y «Seguir comprando» |
| 10 | Seguimiento | `pedido.html` | «Tu pedido está en camino», entrega estimada con fecha y franja, línea de tiempo con horas, productos, total, «Contactar soporte». Ver el mapa abajo |
| 11 | Mi cuenta | `cuenta.html` | «Hola, X»; Mis pedidos, Mis destinatarios y Mis favoritos; pedido más reciente con «Seguir pedido»; dirección principal; «Vuelve a comprar». Menú: Resumen, Mis pedidos, Mis destinatarios, Favoritos, Métodos de pago, Seguridad, Cerrar sesión |
| 12 | Publicidad y pie | módulos de marketing y crecimiento | «Descubre algo rico» con 2 banners «Patrocinado»; «Haz crecer tu marca con nosotros · Quiero anunciarme»; suscripción «Las mejores novedades, directo a ti» con consentimiento; pie con Compra, Ayuda, Conócenos, Privacidad y Términos |
| 13 | Tienda de vendedor | `seller.html` (vitrina) | Cabecera con «Contactar tienda»; pestañas Productos, Información y Entrega y devoluciones; filtro por categoría; «Ordenar por»; franja «Una tienda dentro de Rico y Más» |

**Pantalla 01, Inicio:**

- Hero «Sabor que une a la familia.» con «Explorar productos».
- Barra de confianza: Compra fácil, Pago protegido, Sigue tu pedido.
- «Compra por categoría»: 8 círculos.
- «Los favoritos de la familia»: tarjetas con corazón y botón +.
- Franja «Combos para compartir».

**Pantalla 10, el mapa:** OpenStreetMap sin clave, centrado en el punto del municipio de entrega que trae
`municipios-cuba.json`, o una ilustración fija. Nunca un camión que se mueve sin GPS de verdad.

**Común a todas las pantallas:**

- **Cabecera roja:** logo, «Elige tu ubicación», buscador «Buscar productos y marcas…», Mi cuenta, Mis pedidos y
  Carrito con su número.
- **Barra marfil:** Categorías ▾, Ofertas, Combos familiares, Alimentos, Bebidas, Hogar y Comprar de nuevo.

**Celular primero.** El concepto es de escritorio, pero casi todos compran desde el teléfono. En el celular:

- cabecera compacta con el buscador debajo;
- la ubicación como chip;
- barra inferior con Inicio, Categorías, Combos, Carrito y Cuenta;
- filtros en una hoja que sube desde abajo;
- botones de 44 px como mínimo.

Prueba a 375 px y a 1280 px.

**Seller Center y Backoffice** se conservan con la nueva marca: pedidos, conciliación, KYC, liquidaciones, comisiones,
moderación, reclamos, auditoría y marketing.

### 5.4 Cuba: ubicación, destinatarios, zonas y entregas

**Ubicación primero.**

- «Elige tu ubicación» abre provincia → municipio, que es el **del destinatario**. Se guarda en `rym.ubicacion.v1` y,
  con sesión, en la cuenta.
- El catálogo y el envío dependen de ese municipio. Lo que no llega se ve con «No llega a [municipio]» y no se puede
  comprar.
- Si cambias de municipio con cosas en el carrito, te avisa de cuáles no llegan.
- La primera visita propone La Habana › Plaza de la Revolución sin bloquear la navegación.

**Tablas nuevas,** con funciones `rym_*` y RLS como el resto:

`rym.provincias` y `rym.municipios`

- Semilla sacada de `referencias/municipios-cuba.json`.

`rym.zonas_entrega`

- Campos: nombre, municipios, tipo de envío, días mínimos y máximos, tarifa en USD, «envío gratis desde» (opcional) y
  si está activa.
- Se edita en Backoffice → Ajustes de logística.
- Tipos de envío: `regular`, `pesado` (electrodomésticos y cosas grandes), `refrigerado` (lácteos y congelados) y
  `express` (mismo día, bodegones y comercios asociados).
- Se puede configurar de dos maneras:
  - una tabla detallada por zona;
  - una tarifa plana con un tramo por zona: La Habana, Artemisa y Mayabeque, resto de cabeceras, resto de municipios.
- La semilla lleva tarifas de ejemplo, inventadas y redondas, marcadas «tarifas de ejemplo»:
  - capital de provincia más barata y rápida que el resto;
  - más días para los pesados;
  - refrigerado solo en algunas provincias.

**Cobertura del vendedor.**

- Cada vendedor declara a qué municipios entrega y con qué tipos de envío.
- Un producto se puede comprar en un municipio si su vendedor lo cubre.
- Los bodegones y comercios asociados cubren solo su zona y ofrecen «Express» con etiqueta amarilla.

**Destinatarios.** Sustituyen o amplían las direcciones de Tumbo. «Mis destinatarios» en la cuenta y en el checkout:

- **Obligatorios:** nombre y apellidos, teléfono en Cuba (+53, 8 dígitos para móvil), provincia, municipio y dirección:
  calle y número, entre calles, reparto o consejo popular.
- **Opcionales:**
  - teléfono alterno;
  - referencias;
  - **persona alternativa autorizada a recibir**, con nombre y teléfono.
- **Carnet de identidad:** opcional y desactivado por omisión. Un ajuste de Backoffice lo vuelve obligatorio.
  - Va en `rym_privado`.
  - Se ve enmascarado (`•••••••1234`).
  - Solo lo ven quien entrega y Operaciones.
- **En el pedido:** el destinatario queda copiado tal cual en ese momento.

**Entrega:**

- **Domicilio:** hasta la puerta, revisando los productos con quien recibe.
- **Solo recibe** el destinatario o la persona autorizada. Nunca un menor de edad.
- **Evidencia:** foto de la entrega al bucket privado, con el módulo de archivos de Tumbo, y el nombre de quien
  recibió. El comprador la ve en su pedido.
- **Plazos:** cuentan desde que el pago está **conciliado**.
- **Horario:** de 8:00 a 20:00, hora de Cuba (America/Havana).
- **Franjas:** «9:00 a 13:00» y «14:00 a 18:00», configurables.
- **Fecha elegida:** solo en Express y comercios asociados (cumpleaños y fechas señaladas).
- **Entrega fallida:**
  - se avisa al comprador;
  - el pedido vuelve al centro;
  - se puede reprogramar;
  - **a los 5 días sin entregar, se cancela y se reembolsa.**
- **Dirección con error:** se le pide corregirla. **A las 72 h sin respuesta, se cancela y se reembolsa.**
- **Pedido mixto:** si mezcla tipos de envío o comercios asociados, se parte en **entregas separadas**, cada una con su
  tarifa y su seguimiento. Tumbo ya parte por vendedor: añade el corte por tipo de envío.
- **Estados que ve el comprador:**
  - Recibido;
  - Pago confirmado;
  - En preparación;
  - En camino;
  - Entregado, con foto;
  - además: Entrega fallida, Reprogramado y Cancelado (con reembolso).

  Mapéalos a los estados internos de Tumbo y no hagas un segundo motor de estados.
- **Rol «Repartidor»:** una vista de celular con:
  - las entregas del día por zona;
  - llamar al destinatario;
  - «Entregado» con foto y quién recibió;
  - «No se pudo entregar» con motivo.

  Operaciones puede hacer lo mismo desde el Backoffice.
- **Aviso de temporada:** un banner configurable en Backoffice → Contenido, por ejemplo «Ordena antes del 22 de
  diciembre y tu familia lo recibe el 24».

### 5.5 Catálogo, combos y compra rápida

- **Categorías:** Combos, Despensa, Carnes y aves, Lácteos y huevos, Frutas y verduras, Bebidas, Café y dulces,
  Limpieza, Hogar y Aseo personal. Creadas pero ocultas hasta que haya catálogo: Energía y equipos recargables,
  Electrodomésticos y Ferretería.
- **Chips rápidos bajo la cabecera:** Huevo, Pollo, Arroz, Aceite, Café, Leche, Frijoles y Detergente. Se configuran
  en Backoffice.
- **Producto:**
  - tipo de envío;
  - peso o volumen, para el precio por libra o kilo;
  - marca;
  - «marca propia Rico y Más»;
  - precio anterior;
  - tope por pedido;
  - etiquetas: Oferta (con fecha de fin, «Antes del 31/12»), Express y Envío gratis.
- **Combos,** que Tumbo no tiene:
  - Tablas `rym.combos` y `rym.combo_items`, con producto y cantidad.
  - Precio fijo y ahorro frente a la suma de sus productos.
  - Stock igual al mínimo que permiten sus componentes. Al venderse, descuenta cada componente en la misma
    transacción.
  - Una línea en el carrito, desglosada en el pedido y en la cola del vendedor.
  - Los crea el vendedor o el Backoffice.
  - Semilla con los tres del concepto:

    | Combo | Lleva | Precio |
    | --- | --- | --- |
    | Despensa básica | arroz 1 kg, aceite 1 L, pasta corta 500 g | $19,90 |
    | Desayuno en familia | leche 1 L, café 250 g, galletas 200 g | $14,90 |
    | Limpieza esencial | detergente 2 L, lavavajillas 750 ml, esponja ×2 | $12,90 |

- **Compra rápida:**
  - «Más vendidos en la última hora»;
  - **«Añadir lo más vendido»**: un toque que mete al carrito los 6 más vendidos en el municipio elegido;
  - «Comprar de nuevo», que ya está en Tumbo;
  - favoritos;
  - «Completa tu compra» y «También te puede interesar», por misma categoría o comprados juntos.
- **Búsqueda:** sin tildes ni mayúsculas, usando la de Tumbo.

### 5.6 Pagos, igual que Tumbo

- **Moneda:** solo USD. Fuera bolívares, tasa de cambio y su cron (`tumbo-pagos-tasa*`).
- **El pago se reporta y se concilia, como en Tumbo:** el comprador elige el método, ve las instrucciones, escribe la
  referencia y Finanzas lo concilia. Ahí empiezan los plazos de entrega.
- **Métodos de la semilla,** con «datos de cobro pendientes de configurar» hasta que Juan los ponga en Backoffice:
  - Zelle;
  - transferencia bancaria;
  - Tropipay;
  - efectivo en oficina de Miami.
- **«Tarjeta de crédito o débito»** aparece como «Próximamente», sin campos de tarjeta. Deja el punto de enganche para
  una pasarela alojada: se sale a la página del procesador y se vuelve.
- **Siempre visible:** «Pago protegido» y la casilla de términos y condiciones, que hay que marcar antes de pagar.
- **Cupones:** con el módulo de Tumbo.

### 5.7 Lo de Venezuela que se va

Quita o esconde, cambiando las pruebas para la nueva lógica:

- bolívares, tasa y doble moneda;
- pago móvil;
- cédula venezolana (V-/E-) y RIF;
- estados y ciudades de Venezuela (el concepto dice «Caracas»: va provincia y municipio de Cuba);
- couriers venezolanos;
- cualquier mención a Venezuela.

El KYC de vendedores queda con documentos genéricos.

### 5.8 Demo

**Cuentas demo,** con las contraseñas y códigos públicos de demo de Tumbo y su misma política de «sin sesión
elevada»:

- comprador `comprador@demo.ricoymas`;
- vendedor principal, gestor de precios y operador de «Mercado Familiar»;
- repartidor;
- superadministrador, operaciones y finanzas.

**Vendedores:**

- «Mercado Familiar»: alimentos y esenciales; La Habana, Artemisa y Mayabeque;
- un bodegón express en Plaza de la Revolución;
- una tienda de limpieza y hogar con cobertura nacional regular.

**Catálogo:** unos 40 productos, con los precios del concepto:

| Producto | Precio |
| --- | --- |
| Arroz blanco 1 kg | $2,90 |
| Aceite vegetal 1 L | $4,50 |
| Huevos frescos (30) | $8,90 |
| Café molido 250 g | $5,50 |
| Frijoles negros 425 g | $2,50 |
| Leche entera 1 L | $3,20 |
| Galletas 200 g | $2,90 |
| Azúcar blanca 1 kg | $2,50 |

Añade los 3 combos de la sección 5.5.

**Reglas de la demo:**

- Todo marcado como demo: «Pedido de demostración», «Tienda de ejemplo», «Perfil de ejemplo».
- Imágenes propias de producto: empaques genéricos sin marcas reales, rojo y marfil, luz uniforme.

## 6. Hitos (commit, push y `docs/PROGRESO.md` al cerrar cada uno)

**H1. Base copiada.**

1. Copia Tumbo sin `.git` encima del repo, sin pisar `CLAUDE.md`, `docs/PROMPT-INICIAL.md` ni `referencias/`. Junta
   en `CLAUDE.md` lo útil del de Tumbo (cómo se trabaja y las pruebas), sin su bloque de Supabase.
2. Prepara el entorno (sección 4).
3. Corre las suites de Tumbo tal cual en local, para saber de dónde partes.

**H2. Renombrado y canario.**

1. Renombrado de la sección 5.2.
2. Canario (6.3).
3. Supabase local con las migraciones renombradas.
4. Todas las suites en verde.

**H3. Marca y limpieza de Venezuela** (5.1 y 5.7), con las suites en verde.

**H4. Lógica de Cuba** (5.4): migraciones `…_rym_cuba.sql`, pruebas de API y E2E.

**H5. Combos, compra rápida y pagos** (5.5 y 5.6): migraciones, pruebas de API y E2E.

**H6. Pantallas del concepto y celular** (5.3). Compara cada pantalla con su PNG de `referencias/pantallas/`.

**H7. Demo** (5.8) y E2E del recorrido completo:

1. elegir municipio;
2. buscar;
3. agregar un producto y un combo;
4. ver «No llega» al cambiar de municipio;
5. destinatario nuevo con persona autorizada;
6. franja;
7. reportar pago Zelle;
8. Finanzas concilia;
9. el vendedor prepara;
10. el repartidor entrega con foto;
11. el comprador ve «Entregado» con la foto.

Además, la entrega fallida con cancelación y reembolso a los 5 días, con el reloj simulado de las pruebas de Tumbo.

**H8. Nube.** Pasos de la sección 6.4 y suites contra la nube con las cuentas demo.

**H9. Publicación y entrega** (6.5).

### 6.1 Huella de Tumbo (en H2, antes de aplicar nada)

Solo con SELECT, guarda en `tools/huella-tumbo-antes.json`:

- el md5 de la definición de cada función `public.tm_*`;
- el número de tablas por esquema `tumbo` y `tumbo_privado`;
- los trabajos de cron `tumbo-*`, con nombre, horario y md5 del comando;
- los buckets `tumbo-*`;
- las funciones de borde `tumbo-*`, con su versión, sacadas con `list_edge_functions`.

Escribe `tools/comparar-huella-tumbo.sql` (o un script) que vuelva a sacarla y diga si cambió.

### 6.2 Comprobación de que el espacio está libre

Antes de la primera migración, un SELECT: no existe ningún esquema, función, bucket ni trabajo de cron con `rym` o
`rico`. Si existe algo que no creaste tú en esta conversación, no lo uses ni lo borres: cambia tu prefijo a `rym2` en
todo y anótalo.

### 6.3 Canario: `tools/canario-aislamiento.js`, dentro de `npm test` y del CI

Falla si encuentra cualquiera de estas cosas.

**En `supabase/`:**

- `tumbo` en cualquier forma;
- `\btm_`;
- `cron.schedule('` con un nombre que no empiece por `rym-`;
- un bucket con id que no empiece por `rym-`;
- un `create … function public.` cuyo nombre no empiece por `rym_`;
- `create schema` distinto de `rym` y `rym_privado`;
- `auth.users`;
- `alter default privileges`;
- `drop schema` fuera de `tools/retirar-rym.sql`.

**En el sitio** (`assets/`, `sw.js`, `app/`, `index.html`):

- claves `tm.`;
- cachés `'tumbo-`;
- `/rest/v1/rpc/tm_`.

**En `supabase/functions/`:** carpetas que no empiecen por `rym-` y secretos que no empiecen por `RYM_`.

### 6.4 Aplicar en la nube (H8)

1. Canario y suites locales en verde, y el SELECT de 6.2 hecho.
2. `apply_migration` **una a una**, en orden, con el nombre del archivo. Después de cada una, compara la huella de
   Tumbo. Si cambió algo, no sigas aplicando:
   - mira qué fue;
   - si fue tuyo, revierte solo ese objeto de Tumbo a su definición de antes, que la tienes en el volcado de su
     migración en el repo de Tumbo;
   - arregla el renombrado y sigue.
3. Despliega `rym-archivos` y `rym-envios` con la misma configuración de JWT que sus pares de Tumbo. Mírala con
   `list_edge_functions`, sin tocar las de Tumbo.
4. Sin los secretos `RYM_*`, que los pondrá Juan, la bandeja de salida guarda los avisos sin enviarlos, como en Tumbo.
5. Pon la URL del proyecto y la clave publicable (las mismas que usa Tumbo en su `tm-config.js`) en la configuración
   renombrada.
6. Corre `get_advisors`. Los avisos esperados son los de Tumbo: «RLS sin políticas» en `rym.*` y «security definer
   ejecutable por anon» en `public.rym_*`. Cualquier otro de lo tuyo se arregla.
7. Corre las suites contra la nube (`test:nube`) con las cuentas demo.

### 6.5 Publicación y entrega (H9)

1. `npm run build`, todas las suites y el canario en verde, push y PR a `main` si hace falta.
2. Si ya está en `main` y publicado, recorre el sitio publicado en celular y escritorio. Si no, el mismo recorrido en
   local contra la nube.
3. Haz capturas de: inicio, catálogo, categorías, combos, producto, carrito, entrega, pago, confirmación, seguimiento
   con foto, cuenta, tienda del vendedor y vista del repartidor.
4. Huella de Tumbo una última vez, y comprueba que `https://rengifojjrr.github.io/Marketplace/` sigue entrando con su
   cuenta demo.

## 7. Referencia: cómo lo hacen Supermarket23 y Mercazón

Leído en sus webs el 8/12/2026. Copia la lógica, no los textos ni las cifras.

### Supermarket23

**Cabecera:**

- municipio de entrega elegido;
- precios en USD;
- teléfono gratuito;
- «Comprar de nuevo»;
- chips rápidos de productos básicos.

**Portada:**

- «Más vendidos en la última hora» y «Añadir lo más vendido»;
- precio por libra;
- descuento en porcentaje con tachado;
- ofertas con fecha de fin;
- marca propia;
- banners de temporada con fecha de corte;
- «Hay bodegones disponibles en tu zona · Entrega express»: comercios asociados que entregan el mismo día, de 8:00 a
  17:00, con etiqueta amarilla, fecha elegible y entrega aparte.

**Cuenta:** Mis órdenes, **Mis destinatarios** y lista de deseos.

**Pie:** «Vende con nosotros», envío gratis, «Entregas días específicos».

**Entrega:**

- hasta la puerta, revisando con quien recibe;
- solo al destinatario o a la persona autorizada, nunca a menores;
- foto como evidencia;
- entrega fallida: aviso, vuelta al centro y cancelación con reembolso a los 5 días;
- dirección mal: 72 h.

**Tipos de envío:** regulares, pesados, lácteos con frío y comercios asociados.

**Tarifas y plazos:**

- por provincia y por grupos de municipios: la cabecera es más barata y rápida;
- los pesados tardan más;
- de lunes a domingo, de 8:00 a 20:00 hora de Cuba;
- los plazos cuentan desde que se aprueba la orden.

### Mercazón

- **Tarifa plana por zona,** sin límite de peso: La Habana, Artemisa y Mayabeque, cabeceras y municipios. Entrega en
  24 a 48 h.
- **Muchos medios de pago:** tarjetas, Zelle, Tropipay, PayPal, Revolut, Bizum, transferencia y enlace de pago.
- **Soporte:** chat todos los días de 9:00 a 23:00.
- **Catálogo:** ofertas, combos, huevos por cartón, enlatados, electrodomésticos, paneles solares e «imprescindibles».

## 8. Informe final para Juan

Corto, en el chat, con las capturas dentro de la conversación:

1. La dirección publicada (o el PR que hay que fusionar para publicar) y las cuentas demo con su contraseña de demo.
2. Una línea por pantalla, con lo hecho y lo que quedó a medias.
3. Las decisiones que tomaste.
4. Que Tumbo quedó intacto: huella igual y su sitio funcionando.
5. **Lo que falta y depende de Juan:**
   - logo en vector y versión reducida;
   - tarifas reales;
   - catálogo y vendedores reales;
   - datos de cobro (Zelle, transferencia, Tropipay);
   - secretos de correo y WhatsApp;
   - dominio propio;
   - secretos del respaldo diario;
   - si se exige el carnet de identidad.
