-- =========================================================================
-- Rico y Más — 12 productos nuevos del inventario de Jesús (15/12/2026)
-- -------------------------------------------------------------------------
-- Los 12 que salen más baratos que Supermarket 23 (comparación del 15/12;
-- precio de venta = precio de Jesús + 10 %, como el resto del catálogo).
-- La leche evaporada queda fuera hasta tener su foto y su marca.
-- NO es una migración: solo se corre en producción, en una transacción, y
-- termina con su comprobación. Correrlo otra vez no duplica nada (upsert).
-- Los datos salen de tools/catalogo-inicial.json (los 12 últimos).
-- =========================================================================
do $$
declare n int;
begin
  perform set_config('rym.stock_tipo', 'entrada', true);
  perform set_config('rym.stock_motivo', 'Inventario de Jesús del 15/12/2026', true);
  insert into rym.productos as p (sku, seller_id, nombre, marca, categoria, precio_usd, img, descripcion, specs,
                                  contenido_neto, contenido_unidad, stock_fis, estado, iva, tipo_envio, tope_pedido,
                                  marca_propia, condicion, imagenes, precio_anterior_usd, oferta_hasta, es_combo)
  select v.sku, 'SEL-014', v.nombre, v.marca, v.categoria, v.precio, v.img, v.descripcion, v.specs, v.cn, v.cu, v.stock,
         'publicado', 'exento', 'regular', 10, false, 'nuevo', '[]'::jsonb, null, null, false
  from (values
    ('RYM-ENL-1009', 'Luncheon meat de cerdo Iberia 12 oz', 'Iberia', 'despensa-conservas', 3.3, 'iberia-luncheon-340', 'Luncheon meat de cerdo Iberia, lata de 12 oz (340 g). Para bocaditos, con arroz o frito con huevo; no necesita nevera hasta que se abre.', '{"Presentación": "Lata de 12 oz (340 g)"}'::jsonb, 12, 'oz', 3),
    ('RYM-ENL-1010', 'Leche condensada Fresko 390 g', 'Fresko', 'lacteos', 1.1, 'fresko-leche-condensada-390', 'Leche condensada azucarada Fresko, lata de 390 g. Para el flan, el dulce de leche y el café. Es rellenada: lleva grasa vegetal.', '{"Presentación": "Lata de 390 g", "Tipo": "Rellenada (con grasa vegetal)"}'::jsonb, 390, 'g', 15),
    ('RYM-BAS-1012', 'Mayonesa Yummy 32 oz', 'Yummy', 'despensa-aceites', 3.8, 'yummy-mayonesa-946', 'Mayonesa Yummy, pomo grande de 32 oz (946 ml). Para la ensalada fría, los bocaditos y las papas.', '{"Presentación": "Pomo de 32 oz (946 ml)"}'::jsonb, 32, 'oz', 7),
    ('RYM-DUL-1005', 'Caramelos duros Fresko de café o de menta 600 g', 'Fresko', 'cafe-dulces', 3.03, 'caramelos-cafe-menta-600', 'Caramelos duros Fresko, bolsa de 600 g, envueltos uno a uno. De café o de menta, según lo que haya.', '{"Presentación": "Bolsa de 600 g", "Sabor": "Café o menta"}'::jsonb, 600, 'g', 4),
    ('RYM-PAS-1005', 'Pasta tornillo tricolor Doria 16 oz', 'Doria', 'despensa-granos', 1.27, 'doria-tornillo-tricolor-454', 'Pasta tornillo tricolor Doria, paquete de 16 oz (454 g). Para la ensalada fría o con salsa.', '{"Presentación": "Paquete de 16 oz (454 g)"}'::jsonb, 16, 'oz', 19),
    ('RYM-GRA-1007', 'Arroz Canilla 20 lb', 'Canilla', 'despensa-granos', 12.65, 'canilla-arroz-20-lb', 'Arroz Canilla, saco de 20 lb (9,07 kg). Para el arroz de todos los días de toda la familia.', '{"Presentación": "Saco de 20 lb (9,07 kg)"}'::jsonb, 20, 'lb', 7),
    ('RYM-ENL-1012', 'Tomate frito Celorrio en caja', 'Celorrio', 'despensa-conservas', 1.27, 'celorrio-tomate-frito', 'Tomate frito Celorrio, hecho en España, en caja de cartón y listo para usar. Para el picadillo, el arroz con pollo o la pasta.', '{"Presentación": "Caja de cartón", "Origen": "España"}'::jsonb, null, null, 10),
    ('RYM-DUL-1006', 'Galletas María Iberia rellenas de chocolate 500 g', 'Iberia', 'cafe-dulces', 2.81, 'iberia-maria-chocolate-500', 'Galletas María Iberia con relleno sabor chocolate, paquete de 500 g. Para la merienda y el café con leche.', '{"Presentación": "Paquete de 500 g"}'::jsonb, 500, 'g', 7),
    ('RYM-PAS-1006', 'Espaguetis Doria 16 oz', 'Doria', 'despensa-granos', 1.27, 'doria-espaguetis-454', 'Espaguetis Doria, paquete de 16 oz (454 g).', '{"Presentación": "Paquete de 16 oz (454 g)"}'::jsonb, 16, 'oz', 33),
    ('RYM-SAZ-1005', 'Comino molido Badia 7 oz', 'Badia', 'despensa-aceites', 3.08, 'badia-comino-7oz', 'Comino molido Badia, pomo grande de 7 oz (198,5 g). Para los frijoles, el picadillo y el adobo.', '{"Presentación": "Pomo de 7 oz (198,5 g)"}'::jsonb, 7, 'oz', 12),
    ('RYM-BAS-1013', 'Aceite de canola Kirkland 2,84 L', 'Kirkland', 'despensa-aceites', 9.35, 'kirkland-aceite-canola', 'Aceite de canola Kirkland, garrafa de 2,84 L. Para freír y cocinar todos los días.', '{"Presentación": "Garrafa de 2,84 L"}'::jsonb, 2.84, 'L', 26),
    ('RYM-GRA-1008', 'Frijoles colorados pequeños Pipo 12 oz', 'Pipo', 'despensa-granos', 1.05, 'pipo-frijol-colorado-340', 'Frijoles colorados pequeños Pipo, paquete de 12 oz (340 g). Para el congrí y los frijoles colorados.', '{"Presentación": "Paquete de 12 oz (340 g)"}'::jsonb, 12, 'oz', 38)
  ) v (sku, nombre, marca, categoria, precio, img, descripcion, specs, cn, cu, stock)
  on conflict (sku) do update set
    nombre = excluded.nombre, marca = excluded.marca, categoria = excluded.categoria, precio_usd = excluded.precio_usd,
    img = excluded.img, descripcion = excluded.descripcion, specs = excluded.specs, contenido_neto = excluded.contenido_neto,
    contenido_unidad = excluded.contenido_unidad, estado = 'publicado', actualizado = now();

  select count(*) into n from rym.productos
   where sku in ('RYM-ENL-1009', 'RYM-ENL-1010', 'RYM-BAS-1012', 'RYM-DUL-1005', 'RYM-PAS-1005', 'RYM-GRA-1007', 'RYM-ENL-1012', 'RYM-DUL-1006', 'RYM-PAS-1006', 'RYM-SAZ-1005', 'RYM-BAS-1013', 'RYM-GRA-1008') and seller_id = 'SEL-014' and estado = 'publicado';
  if n <> 12 then raise exception 'FALLA: esperaba 12 productos nuevos publicados y hay %', n; end if;
end $$;
