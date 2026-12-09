-- ============================================================================
-- Rico y Más · Catálogo de demo ampliado (9/12/2026)
-- ----------------------------------------------------------------------------
-- Juan quiere que la demo se vea como la tienda real: 67 productos más de
-- comida, aseo y limpieza (de 45 a 112), con foto real de ejemplo
-- (assets/img/fotos/<img>.webp, fotos libres con crédito en CREDITS.md).
--
-- Solo agrega:
--   · rym_privado.sembrar_ext_catalogo_lleno: el reinicio de la demo la llama
--     después de sembrar_ext_catalogo_cuba (orden alfabético de
--     sembrar_extensiones) y antes de crecimiento, que indexa los nombres y el
--     precio de referencia de todos los productos;
--   · la primera siembra, aquí mismo, idempotente (on conflict do nothing),
--     con su índice de nombres y su precio de referencia.
-- Todo es inventado: marcas y descripciones de demostración. Los productos
-- son de los comercios de la demo (SEL-014, SEL-009 y SEL-022).
-- ============================================================================

create function rym_privado.sembrar_ext_catalogo_lleno(p_auditoria boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_hoy date := rym_privado.hoy();
begin
  insert into rym.productos (sku, seller_id, nombre, marca, marca_propia, categoria, precio_usd, precio_anterior_usd, oferta_hasta,
                             stock_fis, estado, img, tipo_envio, tope_pedido, envio_gratis, contenido_neto, contenido_unidad,
                             iva, descripcion, specs)
  select x.sku, x.seller, x.nombre, x.marca, x.propia, x.cat, x.precio, x.antes,
         case when x.dias is not null then v_hoy + x.dias end,
         x.stock, 'publicado', x.img, x.tipo, null, false, x.neto, x.unidad, 'exento', x.descr, x.specs::jsonb
  from (values
    ('RYM-DES-0008', 'SEL-014', 'Arroz blanco 5 kg', 'Mercado Familiar', true, 'despensa-granos', 12.9, 13.9::numeric, 9::integer, 60, 'arroz-5', 'pesado', 5::numeric, 'kg', 'Arroz blanco de grano largo en bolsa de 5 kg.', '{"Presentación": "5 kg"}'),
    ('RYM-DES-0009', 'SEL-014', 'Frijoles colorados 1 kg', 'Mercado Familiar', true, 'despensa-granos', 3.9, null, null, 80, 'frijoles-rojos', 'regular', 1, 'kg', 'Frijoles colorados secos, para potaje.', '{"Presentación": "1 kg"}'),
    ('RYM-DES-0010', 'SEL-014', 'Chícharos 500 g', 'Mercado Familiar', true, 'despensa-granos', 1.7, null, null, 90, 'chicharos', 'regular', 500, 'g', 'Chícharos secos partidos.', '{"Presentación": "500 g"}'),
    ('RYM-DES-0011', 'SEL-014', 'Lentejas 500 g', 'Mercado Familiar', true, 'despensa-granos', 1.9, null, null, 70, 'lentejas', 'regular', 500, 'g', 'Lentejas pardinas secas.', '{"Presentación": "500 g"}'),
    ('RYM-DES-0012', 'SEL-014', 'Garbanzos 500 g', 'Mercado Familiar', true, 'despensa-granos', 2.2, null, null, 60, 'garbanzos', 'regular', 500, 'g', 'Garbanzos secos de grano grande.', '{"Presentación": "500 g"}'),
    ('RYM-DES-0013', 'SEL-014', 'Harina de trigo 1 kg', 'Trigal', false, 'despensa-granos', 1.8, null, null, 75, 'harina', 'regular', 1, 'kg', 'Harina de trigo para pan, dulces y rebozados.', '{"Presentación": "1 kg"}'),
    ('RYM-DES-0014', 'SEL-014', 'Harina de maíz 1 kg', 'Trigal', false, 'despensa-granos', 1.9, null, null, 65, 'harina-maiz', 'regular', 1, 'kg', 'Harina de maíz para tamales y harina con leche.', '{"Presentación": "1 kg"}'),
    ('RYM-DES-0015', 'SEL-014', 'Coditos 500 g', 'Trigal', false, 'despensa-granos', 1.5, null, null, 85, 'coditos', 'regular', 500, 'g', 'Pasta corta de coditos, cocción en 8 minutos.', '{"Presentación": "500 g"}'),
    ('RYM-DES-0016', 'SEL-014', 'Avena en hojuelas 500 g', 'Trigal', false, 'despensa-granos', 2.1, null, null, 55, 'avena', 'regular', 500, 'g', 'Avena en hojuelas para el desayuno.', '{"Presentación": "500 g"}'),
    ('RYM-DES-0017', 'SEL-014', 'Sal fina 1 kg', 'Mercado Familiar', true, 'despensa-aceites', 0.9, null, null, 120, 'sal', 'regular', 1, 'kg', 'Sal fina de mesa yodada.', '{"Presentación": "1 kg"}'),
    ('RYM-DES-0018', 'SEL-014', 'Azúcar morena 1 kg', 'Dulzura', false, 'despensa-aceites', 2.6, null, null, 70, 'azucar-morena', 'regular', 1, 'kg', 'Azúcar morena de caña.', '{"Presentación": "1 kg"}'),
    ('RYM-DES-0019', 'SEL-014', 'Vinagre blanco 1 L', 'Girasol Dorado', false, 'despensa-aceites', 1.4, null, null, 60, 'vinagre', 'regular', 1, 'L', 'Vinagre blanco para aliños y conservas.', '{"Presentación": "1 L"}'),
    ('RYM-DES-0020', 'SEL-014', 'Comino molido 50 g', 'Sazón Criollo', false, 'despensa-aceites', 1.2, null, null, 90, 'comino', 'regular', 50, 'g', 'Comino molido para el sofrito.', '{"Presentación": "50 g"}'),
    ('RYM-DES-0021', 'SEL-014', 'Aceite de oliva 500 ml', 'Girasol Dorado', false, 'despensa-aceites', 6.9, 7.5, 7, 40, 'aceite-oliva', 'regular', 500, 'ml', 'Aceite de oliva virgen extra.', '{"Presentación": "500 ml"}'),
    ('RYM-DES-0022', 'SEL-014', 'Mayonesa 400 g', 'Doña Carmen', false, 'despensa-aceites', 2.8, null, null, 50, 'mayonesa', 'regular', 400, 'g', 'Mayonesa cremosa en frasco.', '{"Presentación": "400 g"}'),
    ('RYM-DES-0023', 'SEL-014', 'Puré de tomate 400 g', 'Huerta Dulce', false, 'despensa-conservas', 1.3, null, null, 100, 'pure-tomate', 'regular', 400, 'g', 'Puré de tomate para salsas y potajes.', '{"Presentación": "400 g"}'),
    ('RYM-DES-0024', 'SEL-014', 'Sardinas en tomate 125 g', 'Mar Azul', false, 'despensa-conservas', 1.6, null, null, 90, 'sardinas', 'regular', 125, 'g', 'Sardinas en salsa de tomate, lata abre fácil.', '{"Presentación": "Lata de 125 g"}'),
    ('RYM-DES-0025', 'SEL-014', 'Maíz dulce en lata 340 g', 'Huerta Dulce', false, 'despensa-conservas', 1.4, null, null, 80, 'maiz-lata', 'regular', 340, 'g', 'Granos de maíz dulce listos para ensaladas.', '{"Presentación": "Lata de 340 g"}'),
    ('RYM-DES-0026', 'SEL-014', 'Melocotones en almíbar 820 g', 'Huerta Dulce', false, 'despensa-conservas', 3.5, null, null, 40, 'melocotones', 'regular', 820, 'g', 'Mitades de melocotón en almíbar ligero.', '{"Presentación": "Lata de 820 g"}'),
    ('RYM-DES-0027', 'SEL-014', 'Carne de almuerzo 340 g', 'Doña Carmen', false, 'despensa-conservas', 3.9, null, null, 45, 'carne-lata', 'regular', 340, 'g', 'Carne de cerdo cocida en lata, para freír o en sándwich.', '{"Presentación": "Lata de 340 g"}'),
    ('RYM-CAR-0005', 'SEL-014', 'Pechuga de pollo 2 kg', 'Granja Familiar', false, 'carnes-pollo', 9.9, null, null, 35, 'pechuga', 'refrigerado', 2, 'kg', 'Pechugas de pollo deshuesadas, congeladas.', '{"Presentación": "2 kg"}'),
    ('RYM-CAR-0006', 'SEL-014', 'Alas de pollo 2 kg', 'Granja Familiar', false, 'carnes-pollo', 7.5, null, null, 30, 'alas', 'refrigerado', 2, 'kg', 'Alitas de pollo congeladas.', '{"Presentación": "2 kg"}'),
    ('RYM-CAR-0007', 'SEL-014', 'Pollo entero 1,8 kg', 'Granja Familiar', false, 'carnes-pollo', 6.9, null, null, 25, 'pollo-entero', 'refrigerado', 1.8, 'kg', 'Pollo entero limpio, congelado.', '{"Presentación": "1,8 kg"}'),
    ('RYM-CAR-0008', 'SEL-014', 'Chuletas de cerdo 1 kg', 'Granja Familiar', false, 'carnes-cerdo', 6.5, null, null, 30, 'chuletas', 'refrigerado', 1, 'kg', 'Chuletas de cerdo con hueso, refrigeradas.', '{"Presentación": "1 kg"}'),
    ('RYM-CAR-0009', 'SEL-014', 'Jamón de pierna 500 g', 'Doña Carmen', false, 'carnes-cerdo', 5.2, null, null, 40, 'jamon', 'refrigerado', 500, 'g', 'Jamón de pierna en lonchas.', '{"Presentación": "500 g"}'),
    ('RYM-CAR-0010', 'SEL-014', 'Chorizo 250 g', 'Doña Carmen', false, 'carnes-cerdo', 3.4, null, null, 45, 'chorizo', 'refrigerado', 250, 'g', 'Chorizo ahumado para potajes.', '{"Presentación": "250 g"}'),
    ('RYM-CAR-0011', 'SEL-014', 'Carne de res molida 1 kg', 'Granja Familiar', false, 'carnes', 8.9, null, null, 25, 'res-molida', 'refrigerado', 1, 'kg', 'Carne molida de res, congelada.', '{"Presentación": "1 kg"}'),
    ('RYM-CAR-0012', 'SEL-014', 'Tocino 500 g', 'Doña Carmen', false, 'carnes-cerdo', 4.8, null, null, 35, 'tocino', 'refrigerado', 500, 'g', 'Tocino ahumado en tiras.', '{"Presentación": "500 g"}'),
    ('RYM-LAC-0005', 'SEL-014', 'Yogur natural 1 L', 'Vaquita', false, 'lacteos', 3.4, null, null, 30, 'yogur', 'refrigerado', 1, 'L', 'Yogur natural sin azúcar.', '{"Presentación": "1 L"}'),
    ('RYM-LAC-0006', 'SEL-014', 'Mantequilla 250 g', 'Vaquita', false, 'lacteos', 3.8, null, null, 35, 'mantequilla', 'refrigerado', 250, 'g', 'Mantequilla con sal en barra.', '{"Presentación": "250 g"}'),
    ('RYM-LAC-0007', 'SEL-014', 'Queso crema 227 g', 'Vaquita', false, 'lacteos', 2.9, null, null, 30, 'queso-crema', 'refrigerado', 227, 'g', 'Queso crema para untar.', '{"Presentación": "227 g"}'),
    ('RYM-LAC-0008', 'SEL-014', 'Leche condensada 395 g', 'Vaquita', false, 'lacteos', 2.4, null, null, 70, 'leche-condensada', 'regular', 395, 'g', 'Leche condensada azucarada para dulces.', '{"Presentación": "Lata de 395 g"}'),
    ('RYM-LAC-0009', 'SEL-014', 'Queso mozzarella 500 g', 'Vaquita', false, 'lacteos', 5.5, null, null, 25, 'mozzarella', 'refrigerado', 500, 'g', 'Queso mozzarella en barra, para pizza y sándwiches.', '{"Presentación": "500 g"}'),
    ('RYM-FRU-0003', 'SEL-014', 'Cebolla 2 kg', 'Del Campo', false, 'frutas', 3.2, null, null, 40, 'cebolla', 'regular', 2, 'kg', 'Cebolla blanca fresca.', '{"Presentación": "2 kg"}'),
    ('RYM-FRU-0004', 'SEL-014', 'Ajo 250 g', 'Del Campo', false, 'frutas', 1.9, null, null, 60, 'ajo', 'regular', 250, 'g', 'Cabezas de ajo seleccionadas.', '{"Presentación": "250 g"}'),
    ('RYM-FRU-0005', 'SEL-014', 'Tomate 1 kg', 'Del Campo', false, 'frutas', 2.4, null, null, 35, 'tomate', 'regular', 1, 'kg', 'Tomate maduro para ensaladas y salsas.', '{"Presentación": "1 kg"}'),
    ('RYM-FRU-0006', 'SEL-014', 'Boniato 2 kg', 'Del Campo', false, 'frutas', 2.8, null, null, 30, 'boniato', 'regular', 2, 'kg', 'Boniato fresco, para hervir o freír.', '{"Presentación": "2 kg"}'),
    ('RYM-FRU-0007', 'SEL-014', 'Yuca 2 kg', 'Del Campo', false, 'frutas', 3.1, null, null, 30, 'yuca', 'regular', 2, 'kg', 'Yuca fresca, para hervir con mojo.', '{"Presentación": "2 kg"}'),
    ('RYM-FRU-0008', 'SEL-014', 'Malanga 2 kg', 'Del Campo', false, 'frutas', 4.2, null, null, 25, 'malanga', 'regular', 2, 'kg', 'Malanga blanca, ideal para puré.', '{"Presentación": "2 kg"}'),
    ('RYM-FRU-0009', 'SEL-014', 'Aguacate (2)', 'Del Campo', false, 'frutas', 2.6, null, null, 30, 'aguacate', 'regular', 2, 'u', 'Dos aguacates de temporada.', '{"Presentación": "2 unidades"}'),
    ('RYM-FRU-0010', 'SEL-014', 'Limón 1 kg', 'Del Campo', false, 'frutas', 2.2, null, null, 35, 'limon', 'regular', 1, 'kg', 'Limones frescos y jugosos.', '{"Presentación": "1 kg"}'),
    ('RYM-FRU-0011', 'SEL-014', 'Plátano fruta 1 kg', 'Del Campo', false, 'frutas', 1.8, null, null, 40, 'banana', 'regular', 1, 'kg', 'Plátano fruta maduro.', '{"Presentación": "1 kg"}'),
    ('RYM-FRU-0012', 'SEL-014', 'Mango 1 kg', 'Del Campo', false, 'frutas', 3.4, null, null, 30, 'mango', 'regular', 1, 'kg', 'Mangos maduros de temporada.', '{"Presentación": "1 kg"}'),
    ('RYM-FRU-0013', 'SEL-014', 'Guayaba 1 kg', 'Del Campo', false, 'frutas', 2.9, null, null, 25, 'guayaba', 'regular', 1, 'kg', 'Guayabas para jugo o dulce.', '{"Presentación": "1 kg"}'),
    ('RYM-FRU-0014', 'SEL-014', 'Calabaza 2 kg', 'Del Campo', false, 'frutas', 2.5, null, null, 25, 'calabaza', 'regular', 2, 'kg', 'Calabaza en trozo, para potajes.', '{"Presentación": "2 kg"}'),
    ('RYM-FRU-0015', 'SEL-014', 'Pimiento 500 g', 'Del Campo', false, 'frutas', 1.9, null, null, 30, 'pimiento', 'regular', 500, 'g', 'Pimientos verdes para el sofrito.', '{"Presentación": "500 g"}'),
    ('RYM-BEB-0004', 'SEL-014', 'Malta 355 ml (6)', 'Cola Tropical', false, 'bebidas', 5.9, null, null, 40, 'malta', 'regular', 2.13, 'L', 'Seis latas de malta.', '{"Presentación": "6 × 355 ml"}'),
    ('RYM-BEB-0005', 'SEL-014', 'Jugo de naranja 1 L', 'Huerta Dulce', false, 'bebidas', 2.6, null, null, 50, 'jugo-naranja', 'regular', 1, 'L', 'Jugo de naranja de larga duración.', '{"Presentación": "1 L"}'),
    ('RYM-BEB-0006', 'SEL-014', 'Agua 5 L', 'Manantial', false, 'bebidas', 2.9, null, null, 40, 'agua-garrafon', 'pesado', 5, 'L', 'Garrafón de agua natural de 5 litros.', '{"Presentación": "5 L"}'),
    ('RYM-CAF-0004', 'SEL-014', 'Café en grano 500 g', 'Cafetal Serrano', false, 'cafe-dulces', 8.9, 9.9, 10, 30, 'cafe-grano', 'regular', 500, 'g', 'Café en grano de tueste medio.', '{"Presentación": "500 g"}'),
    ('RYM-CAF-0005', 'SEL-014', 'Galletas dulces 300 g', 'Crujiente', false, 'cafe-dulces', 2.4, null, null, 70, 'galletas-dulces', 'regular', 300, 'g', 'Galletas dulces de vainilla.', '{"Presentación": "300 g"}'),
    ('RYM-CAF-0006', 'SEL-014', 'Mermelada de guayaba 500 g', 'Huerta Dulce', false, 'cafe-dulces', 3.2, null, null, 40, 'mermelada', 'regular', 500, 'g', 'Mermelada de guayaba casera.', '{"Presentación": "500 g"}'),
    ('RYM-CAF-0007', 'SEL-014', 'Cereal de maíz 500 g', 'Crujiente', false, 'cafe-dulces', 3.9, null, null, 45, 'cereal', 'regular', 500, 'g', 'Hojuelas de maíz tostadas.', '{"Presentación": "500 g"}'),
    ('RYM-CAF-0008', 'SEL-014', 'Miel de abejas 500 g', 'Dulzura', false, 'cafe-dulces', 5.9, null, null, 30, 'miel', 'regular', 500, 'g', 'Miel pura de abejas.', '{"Presentación": "500 g"}'),
    ('RYM-CAF-0009', 'SEL-014', 'Té negro (25)', 'Cafetal Serrano', false, 'cafe-dulces', 1.9, null, null, 50, 'te-negro', 'regular', 25, 'u', 'Caja de 25 bolsitas de té negro.', '{"Presentación": "25 bolsitas"}'),
    ('RYM-LIM-0005', 'SEL-009', 'Suavizante 1 L', 'Espumita', false, 'limpieza', 2.7, null, null, 60, 'suavizante', 'regular', 1, 'L', 'Suavizante de ropa con aroma floral.', '{"Presentación": "1 L"}'),
    ('RYM-LIM-0006', 'SEL-009', 'Desinfectante de pisos 1 L', 'Brillo', false, 'limpieza', 2.3, null, null, 70, 'desinfectante', 'regular', 1, 'L', 'Limpiador desinfectante para pisos.', '{"Presentación": "1 L"}'),
    ('RYM-LIM-0007', 'SEL-009', 'Esponjas (3)', 'Brillo', false, 'limpieza', 1.5, null, null, 100, 'esponjas', 'regular', 3, 'u', 'Esponjas con fibra para la cocina.', '{"Presentación": "3 unidades"}'),
    ('RYM-LIM-0008', 'SEL-009', 'Bolsas de basura (30)', 'Brillo', false, 'limpieza', 2.9, null, null, 80, 'bolsas-basura', 'regular', 30, 'u', 'Bolsas de basura resistentes de 50 L.', '{"Presentación": "30 bolsas"}'),
    ('RYM-LIM-0009', 'SEL-009', 'Escoba', 'Brillo', false, 'limpieza', 4.5, null, null, 30, 'escoba', 'regular', 1, 'u', 'Escoba de cerdas suaves con palo.', '{"Presentación": "1 unidad"}'),
    ('RYM-ASE-0004', 'SEL-009', 'Champú 400 ml', 'Aroma', false, 'aseo', 3.9, null, null, 60, 'champu', 'regular', 400, 'ml', 'Champú para todo tipo de cabello.', '{"Presentación": "400 ml"}'),
    ('RYM-ASE-0005', 'SEL-009', 'Desodorante 50 ml', 'Aroma', false, 'aseo', 2.8, null, null, 70, 'desodorante', 'regular', 50, 'ml', 'Desodorante en barra, 48 horas.', '{"Presentación": "50 ml"}'),
    ('RYM-ASE-0006', 'SEL-009', 'Cepillos de dientes (2)', 'Sonrisa', false, 'aseo', 2.2, null, null, 80, 'cepillo-dientes', 'regular', 2, 'u', 'Dos cepillos de dientes de cerdas medias.', '{"Presentación": "2 unidades"}'),
    ('RYM-ASE-0007', 'SEL-009', 'Pañales talla M (36)', 'Suavecito', false, 'aseo', 11.9, 12.9, 8, 40, 'panales', 'regular', 36, 'u', 'Pañales desechables talla M.', '{"Presentación": "36 unidades"}'),
    ('RYM-ASE-0008', 'SEL-009', 'Jabón líquido de manos 500 ml', 'Aroma', false, 'aseo', 2.6, null, null, 60, 'jabon-liquido', 'regular', 500, 'ml', 'Jabón líquido para manos con dosificador.', '{"Presentación": "500 ml"}'),
    ('RYM-EXP-0004', 'SEL-022', 'Pan cubano', 'Panadería del Barrio', false, 'despensa', 1.2, null, null, 30, 'pan-cubano', 'express', 1, 'u', 'Barra de pan horneada hoy.', '{"Presentación": "1 barra"}'),
    ('RYM-EXP-0005', 'SEL-022', 'Leche fresca 1 L', 'Vaquita', false, 'lacteos', 3.4, null, null, 25, 'leche-express', 'express', 1, 'L', 'Leche entera de larga duración, en el día.', '{"Presentación": "1 L"}')
  ) as x (sku, seller, nombre, marca, propia, cat, precio, antes, dias, stock, img, tipo, neto, unidad, descr, specs)
  where exists (select 1 from rym.sellers s where s.id = x.seller)
  on conflict (sku) do nothing;
end $$;

revoke all on function rym_privado.sembrar_ext_catalogo_lleno(boolean) from public, anon, authenticated;

-- La primera siembra (el reinicio de la demo la repite desde aquí en adelante).
select rym_privado.sembrar_ext_catalogo_lleno(false);

-- Lo que crecimiento prepara al reiniciar, para los productos nuevos de una vez: los de los comercios de la demo
-- que aún no tienen nombre indexado ni precio de referencia (como hace sembrar_ext_crecimiento).
insert into rym.productos_nombres (sku, seller_id, nombre_norm)
select p.sku, p.seller_id, rym_privado.normalizar(p.nombre) from rym.productos p
where rym_privado.comercio_de_prueba(p.seller_id)
  and not exists (select 1 from rym.productos_nombres n where n.sku = p.sku)
on conflict (sku) do nothing;
insert into rym.precio_referencia (sku, precio_usd, desde)
select p.sku, p.precio_usd, now() - interval '30 days' from rym.productos p
where p.estado in ('publicado', 'pausado') and rym_privado.comercio_de_prueba(p.seller_id)
  and not exists (select 1 from rym.precio_referencia r where r.sku = p.sku)
on conflict (sku) do nothing;

notify pgrst, 'reload schema';
