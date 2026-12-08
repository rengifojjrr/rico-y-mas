# Créditos y licencias

Todo lo que se ve en Rico y Más es propio o de licencia libre. Nada se copió de otras tiendas ni de marcas reales.

## Marca

- **Logo y paleta:** de Rico y Más, tomados del manual de marca (`referencias/marca/`). Las versiones del sitio
  (`assets/img/marca/logo-*.webp`, iconos de la app en `assets/img/app/`) se sacaron del PNG de 1254 px del logo.
  Falta el vector (SVG) y la versión reducida para tamaños pequeños: los pone Juan.

## Fuentes (`assets/fuentes/`)

- **Open Sans**, **Open Sans Condensed** y su cursiva: © The Open Sans Project Authors, SIL Open Font License 1.1.
  Recortadas a latín con `tools/fuentes.py`.
- **JetBrains Mono** (números de pedido y códigos): © JetBrains, SIL Open Font License 1.1.
- **Material Symbols Outlined** (iconos): © Google, Apache License 2.0. Subconjunto con solo los iconos que usa el
  sitio.

## Bibliotecas

- **Chart.js** (`assets/vendor/chart.umd.min.js`): MIT.
- **qrcode-generator** (`assets/js/vendor/qrcode-generator/`): © Kazuhiko Arase, MIT.
- **Tailwind CSS**, **Playwright** y **axe-core**: solo para construir y probar, no se sirven (MIT y MPL-2.0).

## Imágenes

- Productos, combos, comercios, avatares y documentos de la demo (`assets/img/*.svg`): ilustraciones propias hechas
  para este sitio, sin fotos de productos ni marcas reales. Las 45 de productos y combos se generan con
  `tools/generar_imagenes.py` (formas planas, etiquetas genéricas como «ARROZ 1 kg»).
- Seguimiento del pedido: ilustración propia del recorrido, sin mapa de terceros ni posición inventada de un
  repartidor.
- «Foto» de la entrega en la demo y en las capturas: ilustración propia (una caja de Rico y Más en una puerta),
  dibujada por `tools/foto-entrega-demo.js` con las ilustraciones de productos de arriba. No es una foto de nadie.

## Datos

- Provincias y municipios de Cuba (`referencias/municipios-cuba.json`): división político-administrativa vigente,
  dato público. Las coordenadas de las cabeceras son aproximadas y solo sirven para ordenar.
- Todo lo demás de la demo (comercios, productos, precios, personas, teléfonos, direcciones) es inventado.
