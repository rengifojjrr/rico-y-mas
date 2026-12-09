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

- Comercios, avatares y documentos de la demo (`assets/img/*.svg`): ilustraciones propias hechas para este sitio.
  Las de productos y combos (`tools/generar_imagenes.py`, formas planas con etiquetas genéricas como «ARROZ 1 kg»)
  quedan como respaldo: la tienda usa la foto de `assets/img/fotos/` cuando existe.
- Fotos de producto (`assets/img/fotos/`): ver la tabla de abajo.
- Seguimiento del pedido: ilustración propia del recorrido, sin mapa de terceros ni posición inventada de un
  repartidor.
- «Foto» de la entrega en la demo y en las capturas: ilustración propia (una caja de Rico y Más en una puerta),
  dibujada por `tools/foto-entrega-demo.js` con las ilustraciones de productos de arriba. No es una foto de nadie.

## Datos

- Provincias y municipios de Cuba (`referencias/municipios-cuba.json`): división político-administrativa vigente,
  dato público. Las coordenadas de las cabeceras son aproximadas y solo sirven para ordenar.
- Todo lo demás de la demo (comercios, productos, precios, personas, teléfonos, direcciones) es inventado.

## Fotos de producto (`assets/img/fotos/`)

Fotos de ejemplo para que la demo se vea como la tienda real: **no son del producto exacto** que se vende (las
marcas de la demo son inventadas). Todas son fotografías reales (ninguna generada con IA), CC0 (dominio público: se
pueden usar y modificar sin pedir permiso), recortadas a 640 × 640 px; igual se acredita cada una. Vienen de
[Foodiesfeed](https://www.foodiesfeed.com/license) (comida; se descartaron las que el propio sitio marca como
generadas con IA) y de rawpixel a través de [Openverse](https://openverse.org). Ninguna muestra una marca a la vista.
Lo que no tiene foto todavía usa su ilustración (`assets/img/<img>.svg`).

| Archivo | Autor | Licencia | Original |
|---|---|---|---|
| `aceite-oliva.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pouring-olive-oil) |
| `aceite.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/olive-oil-with-garlic) |
| `agua-garrafon.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/water-with-mint-in-a-jug) |
| `aguacate.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/fresh-avocados-at-a-market) |
| `ajo.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/dirty-garlic-on-a-market) |
| `alas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/chicken-breast-steak-with-broccoli-3) |
| `arroz-5.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/5905176/free-rice-image-public-domain-food-cc0-photo) |
| `arroz.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/6032976/bag-rice-free-public-domain-cc0-photo) |
| `atun.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/tuna-poke-with-fresh-vegetables) |
| `avena.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/ingredients-for-baking-cranberry-chocolate-cookies) |
| `banana.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/cuban-bananas-close-up) |
| `cafe-grano.webp` | Jakub Kapusnak / Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/premium-coffee-beans-in-packaging) |
| `cafe.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/dreamy-flatwhite-coffee-with-perfect-latte-art-3) |
| `calabaza.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/decorative-pumpkins-4) |
| `cebolla.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/onions-on-onions-on-onions) |
| `cereal.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/simple-bowl-of-cereals) |
| `chocolate.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/freshly-made-cocoa-powder) |
| `chorizo.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/sausages-at-a-market-2) |
| `combo-desayuno.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/easter-breakfast-of-fried-quail-eggs-on-bread-with-butter-2) |
| `combo-despensa.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/almonds-in-a-grocery-store) |
| `comino.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/woman-filling-glass-container-with-tea-leafs) |
| `espaguetis.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pasta-spaghetti-with-basil-and-wooden-spoon-on-a-rusty-metallic-background-3) |
| `frijoles.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/lentils-tricolora) |
| `galletas-dulces.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/peanut-butter-chocolate-chip-cookies) |
| `galletas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/cream-cracker-biscuit-with-apple-jam) |
| `garbanzos.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/chickpea-in-a-bowl) |
| `harina.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/preparing-to-bake-a-cherry-pie) |
| `huevos-12.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/fresh-eggs-in-a-grocery-store) |
| `huevos.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/fresh-eggs-in-a-grocery-store-2) |
| `jamon.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/cutting-spanish-ham) |
| `jugo-mango.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/strawberry-mango-peach-smoothies) |
| `jugo-naranja.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pouring-orange-juice-on-picnic) |
| `leche-condensada.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/vietnamese-coffee-with-condensed-milk-ca-phe-sua-da) |
| `leche-express.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/milk-and-lemons) |
| `leche.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/coffee-latte-with-more-milk-aside) |
| `lentejas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/red-lentils-in-a-wooden-spoon) |
| `maiz-lata.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/corn-cobs) |
| `mango.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/exotic-coconut-rice-and-beans-dessert-with-mango-3) |
| `mantequilla.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/appetizer-with-toasted-bread-and-whipped-butter) |
| `melocotones.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/peaches-and-leaves) |
| `mermelada.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/bread-with-jam-close-up) |
| `mozzarella.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pizza-close-up) |
| `pan-cubano.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/whole-wheat-cereal-bread) |
| `pan.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/banana-bread-with-butter-and-milk) |
| `papa.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/potatoes-at-market-aerial) |
| `pechuga.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/chicken-breast-with-spinach-and-potato-gnocchi) |
| `picadillo.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/paleo-ground-beef-with-vegetables) |
| `pimiento.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/bell-peppers-and-other-fresh-vegetables-in-a-store) |
| `platano.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/green-bananas-for-cooking) |
| `pollo.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/chicken-legs-with-tomatoes-peppers-and-oranges-2) |
| `pure-tomate.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/tender-beef-with-tomato-sauce) |
| `queso-crema.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/red-currant-marmalade-for-breakfast) |
| `queso.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/parmesan-cheese-close-up) |
| `res-molida.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/frying-ground-beef-burger-meat) |
| `saco-arroz.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/5909615/image-background-public-domain-hand) |
| `sal.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/himalayan-salt-on-a-spoon) |
| `salchichas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/man-grilling-sausages) |
| `sardinas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/grilled-headless-sardines) |
| `te-negro.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/afternoon-black-tea-in-a-white-teapot) |
| `tomate.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/tomatoes-and-other-freshly-harvested-vegetables) |
| `yogur.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pouring-traditional-iranian-yogurt-drink-doogh) |
