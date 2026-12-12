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
- Fotos de campaña (portada, Nochebuena, categorías, combos familiares, banners y la vista previa al compartir):
  generadas con IA, ver «Fotos de campaña» más abajo.
- Seguimiento del pedido: ilustración propia del recorrido, sin mapa de terceros ni posición inventada de un
  repartidor.
- «Foto» de la entrega en la demo y en las capturas: ilustración propia (una caja de Rico y Más en una puerta),
  dibujada por `tools/foto-entrega-demo.js` con las ilustraciones de productos de arriba. No es una foto de nadie.

## Datos

- Provincias y municipios de Cuba (`referencias/municipios-cuba.json`): división político-administrativa vigente,
  dato público. Las coordenadas de las cabeceras son aproximadas y solo sirven para ordenar.
- Todo lo demás de la demo (comercios, productos, precios, personas, teléfonos, direcciones) es inventado.

## Fotos de campaña (generadas con IA)

Encargadas por Rico y Más según `docs/ENCARGO-FOTOS.md` y generadas con OpenAI ImageGen (la herramienta no indica la
versión del modelo), con retoques en Sharp y Canvas; el logo de Rico y Más se compuso después sobre cada imagen. Los
originales en JPEG, el texto alternativo y el prompt de cada una están en `referencias/fotos-ia/` (`manifiesto.json`).

- **Las personas y las escenas son ficticias.** No son clientes, repartidores ni entregas reales: no se usan como
  testimonios ni como prueba de una entrega.
- Los productos son ilustrativos y sin marcas a la vista; las cantidades de los combos siguen su lista, pero la foto
  no es la del paquete exacto que se entrega.

| En el sitio | Original en `referencias/fotos-ia/` |
|---|---|
| `assets/img/portada/portada-{1,2,3}-{escritorio-2400,escritorio-1200,movil-1080,movil-720}.webp` | `portada/` (la 2 es la versión con caras; `portada-2-manos-*` queda de reserva) |
| `assets/img/portada/nochebuena-*.webp` | `temporada/` |
| `assets/img/fotos/categoria-*.webp` (400 × 400) | `categorias/` |
| `assets/img/fotos/combo-familiar-*.webp` (800 × 800) | `combos/` |
| `assets/img/banners/banner-{carnes,bebidas}.webp` (1200 × 600) | `banners/` |
| `assets/img/app/compartir.jpg` (1200 × 630, Open Graph) | `compartir/compartir.jpg` (`compartir-foto.jpg`, 1080 × 1080, para redes, no se usa en el sitio) |

## Fotos de producto (`assets/img/fotos/`)

Fotos de ejemplo para que la demo se vea como la tienda real: **no son del producto exacto** que se vende (las
marcas de la demo son inventadas). Todas son fotografías reales (ninguna generada con IA), recortadas a 640 × 640 px,
y se acredita cada una, salvo las de campaña (`categoria-*.webp` y `combo-familiar-*.webp`), que se generaron con IA
y se explican en la sección siguiente. Ninguna muestra una marca a la vista. Vienen de tres sitios:

- [Foodiesfeed](https://www.foodiesfeed.com/license): CC0 (dominio público: se pueden usar y modificar sin pedir
  permiso). Es la mayor parte de la comida; se descartaron las que el propio sitio marca como generadas con IA.
- [Burst](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved), el banco de fotos de Shopify:
  licencia «Burst Some Rights Reserved». Permite usarlas y modificarlas gratis, también con fines comerciales, sin
  exigir crédito. Prohíbe venderlas como fotos, juntarlas para montar un servicio que compita con Burst y atribuir
  su autoría a otro. Son las de aseo, limpieza, hogar y algunos alimentos; el autor es el que firma en Burst.
- rawpixel a través de [Openverse](https://openverse.org): CC0.

Lo que no tiene foto todavía usa su ilustración (`assets/img/<img>.svg`).

| Archivo | Autor | Licencia | Original |
|---|---|---|---|
| `aceite-oliva.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pouring-olive-oil) |
| `aceite.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/olive-oil-with-garlic) |
| `agua-garrafon.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/water-with-mint-in-a-jug) |
| `agua.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/plastic-bottles-on-blue) |
| `aguacate.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/fresh-avocados-at-a-market) |
| `ajo.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/dirty-garlic-on-a-market) |
| `alas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/chicken-breast-steak-with-broccoli-3) |
| `arroz-5.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/5905176/free-rice-image-public-domain-food-cc0-photo) |
| `arroz.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/6032976/bag-rice-free-public-domain-cc0-photo) |
| `atun.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/tuna-poke-with-fresh-vegetables) |
| `avena.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/ingredients-for-baking-cranberry-chocolate-cookies) |
| `azucar-morena.webp` | Samantha Hurley / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/sugar-being-added-to-cup-of-coffee) |
| `azucar.webp` | Flat Lay Photos / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/sugar-and-spoons) |
| `banana.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/cuban-bananas-close-up) |
| `bolsas-basura.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/8733735/photo-image-public-domain-people-man) |
| `boniato.webp` | Matthew Henry / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/sweet-potato-pile) |
| `cafe-grano.webp` | Jakub Kapusnak / Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/premium-coffee-beans-in-packaging) |
| `cafe.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/dreamy-flatwhite-coffee-with-perfect-latte-art-3) |
| `cafetera.webp` | Avelino Calvar Martinez / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/hand-about-to-pour-stove-top-coffee) |
| `calabaza.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/decorative-pumpkins-4) |
| `cebolla.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/onions-on-onions-on-onions) |
| `cepillo-dientes.webp` | Sarah Pflug / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/eco-friendly-toothbrushes) |
| `cerdo.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/bone-in-steak-with-rosemary) |
| `cereal.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/simple-bowl-of-cereals) |
| `champu.webp` | Tomáš Hustoles / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/hand-holding-a-white-pump-bottle) |
| `chicharos.webp` | Markus Winkler / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/dried-chick-peas-on-yellow-background) |
| `chocolate.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/freshly-made-cocoa-powder) |
| `chorizo.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/sausages-at-a-market-2) |
| `chuletas.webp` | Sheila Pedraza Burk / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/prepping-and-seasoning-raw-pork-chops-with-slate-and-cleaver) |
| `cloro.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/cleaning-supply-flatlay-white) |
| `cocina-induccion.webp` | Brodie / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/hot-plate-cooking) |
| `coditos.webp` | Sheila Pedraza Burk / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/pasta-ingredients-kitchen-prep) |
| `combo-desayuno.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/easter-breakfast-of-fried-quail-eggs-on-bread-with-butter-2) |
| `combo-despensa.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/almonds-in-a-grocery-store) |
| `combo-limpieza.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/cleaning-supply-bucket-in-kitchen) |
| `comino.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/woman-filling-glass-container-with-tea-leafs) |
| `desinfectante.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/cleaning-supply-flatlay-bottom) |
| `desodorante.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/hotel-toiletries) |
| `detergente.webp` | Matthew Henry / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/clean-laundry) |
| `escoba.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/floor-cleaning-supplies) |
| `espaguetis.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pasta-spaghetti-with-basil-and-wooden-spoon-on-a-rusty-metallic-background-3) |
| `esponjas.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/pink-green-and-yellow-cleaning-sponge) |
| `frijoles-rojos.webp` | Shared Food / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/healthy-chili) |
| `frijoles.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/lentils-tricolora) |
| `galletas-dulces.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/peanut-butter-chocolate-chip-cookies) |
| `galletas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/cream-cracker-biscuit-with-apple-jam) |
| `garbanzos.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/chickpea-in-a-bowl) |
| `guayaba.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/fresh-tropical-fruits-at-a-market) |
| `harina-maiz.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/cooking-italian-polenta) |
| `harina.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/preparing-to-bake-a-cherry-pie) |
| `horno.webp` | THERESE REYES / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/person-puts-cookies-into-the-oven-to-bake) |
| `huevos-12.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/fresh-eggs-in-a-grocery-store) |
| `huevos.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/fresh-eggs-in-a-grocery-store-2) |
| `jabon-lavar.webp` | Christian Mackie / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/do-it-yourself-soap) |
| `jabon-liquido.webp` | Tomáš Hustoles / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/white-pump-bottle-sits-on-a-white-porcelain-sink) |
| `jabon-tocador.webp` | Christian Mackie / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/all-natural-handmade-soap) |
| `jamon.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/cutting-spanish-ham) |
| `juego-ollas.webp` | Avelino Calvar Martinez / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/white-onions-being-saved-in-a-frying-pan) |
| `jugo-mango.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/strawberry-mango-peach-smoothies) |
| `jugo-naranja.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pouring-orange-juice-on-picnic) |
| `lavavajillas.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/yellow-soap-and-cleaning-sponge) |
| `leche-condensada.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/vietnamese-coffee-with-condensed-milk-ca-phe-sua-da) |
| `leche-express.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/milk-and-lemons) |
| `leche-polvo.webp` | Sarah Pflug / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/milk-and-brownies) |
| `leche.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/coffee-latte-with-more-milk-aside) |
| `lentejas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/red-lentils-in-a-wooden-spoon) |
| `licuadora.webp` | Brodie / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/healthy-ginger-pear-smoothie) |
| `limon.webp` | Matthew Henry / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/lime-slices-pile) |
| `maiz-lata.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/corn-cobs) |
| `malanga.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/organic-root-crops-and-other-vegetables) |
| `malta.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/5914713/image-public-domain-free-beer) |
| `mango.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/exotic-coconut-rice-and-beans-dessert-with-mango-3) |
| `mantequilla.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/appetizer-with-toasted-bread-and-whipped-butter) |
| `mayonesa.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/5923112/photo-image-public-domain-food-free) |
| `melocotones.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/peaches-and-leaves) |
| `mermelada.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/bread-with-jam-close-up) |
| `miel.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/honey-pie-crust) |
| `mozzarella.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pizza-close-up) |
| `olla-multiuso.webp` | Avelino Calvar Martinez / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/stove-top-and-pan-filled-with-onions-and-peppers) |
| `olla-presion.webp` | Sarah Pflug / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/scooping-soup-on-stove) |
| `pan-cubano.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/whole-wheat-cereal-bread) |
| `pan.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/banana-bread-with-butter-and-milk) |
| `panales.webp` | Lisa Johnson / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/babys-room) |
| `papa.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/potatoes-at-market-aerial) |
| `papel-higienico.webp` | Matthew Henry / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/three-rolls-of-toilet-paper-on-white-tile-wall) |
| `pasta-dental.webp` | Avelino Calvar Martinez / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/person-holds-a-wooden-toothbrush-and-toothpaste-over-a-sink) |
| `pechuga.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/chicken-breast-with-spinach-and-potato-gnocchi) |
| `picadillo.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/paleo-ground-beef-with-vegetables) |
| `pimiento.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/bell-peppers-and-other-fresh-vegetables-in-a-store) |
| `platano.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/green-bananas-for-cooking) |
| `pollo-entero.webp` | Sarah Pflug / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/roasted-turkey) |
| `pollo.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/chicken-legs-with-tomatoes-peppers-and-oranges-2) |
| `pure-tomate.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/tender-beef-with-tomato-sauce) |
| `queso-crema.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/red-currant-marmalade-for-breakfast) |
| `queso.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/parmesan-cheese-close-up) |
| `refresco-caja.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/5927016/photo-image-public-domain-green-free) |
| `refresco.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/toasted-beef-pastrami-with-soda) |
| `res-molida.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/frying-ground-beef-burger-meat) |
| `saco-arroz.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/5909615/image-background-public-domain-hand) |
| `sal.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/himalayan-salt-on-a-spoon) |
| `salchichas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/man-grilling-sausages) |
| `sardinas.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/grilled-headless-sardines) |
| `suavizante.webp` | Farah / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/folded-towels-placed-on-couch) |
| `te-negro.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/afternoon-black-tea-in-a-white-teapot) |
| `toallas.webp` | Farah / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/folded-dusty-blue-and-pink-towels) |
| `tocino.webp` | Shopify Partners / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/bacon-and-eggs-breakfast) |
| `tomate.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/tomatoes-and-other-freshly-harvested-vegetables) |
| `ventilador.webp` | rawpixel | CC0 | [rawpixel](https://www.rawpixel.com/image/6029896/white-fan-free-public-domain-cc0-photo) |
| `vinagre.webp` | Sheila Pedraza Burk / Burst | Licencia Burst | [Burst](https://www.shopify.com/stock-photos/photos/home-made-garlic-salad-dressing) |
| `yogur.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/pouring-traditional-iranian-yogurt-drink-doogh) |
| `yuca.webp` | Foodiesfeed | CC0 | [Foodiesfeed](https://www.foodiesfeed.com/free-food-photo/parsley-root-and-brussel-sprouts-at-a-market) |
