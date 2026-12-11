-- Prueba del pago con tarjeta por Square (migración 20261211100000_rym_square).
-- Corre sobre una base con todas las migraciones aplicadas y no deja nada:
-- todo va dentro de una transacción que se deshace al final.
--   psql -v ON_ERROR_STOP=1 -f tools/prueba-square.sql   (falla con el primer «✗»)
begin;

-- El método está desactivado hasta que se ponen los secretos: aquí se activa.
update rym.metodos_pago set activo = true where id = 'tarjeta';

create function pg_temp.comprador(p_nombre text) returns text
language plpgsql as $$
declare
  v_id uuid;
  v_ses text;
begin
  insert into rym.usuarios (email, clave_hash, nombre, rol)
  values (p_nombre || '-' || floor(random() * 1e9)::bigint || '@correo-demo.test',
          extensions.crypt('clave-compra-1', extensions.gen_salt('bf', 4)), 'Prueba ' || p_nombre, 'comprador')
  returning id into v_id;
  v_ses := rym_privado.abrir_sesion(v_id);
  perform public.rym_direccion_agregar(v_ses, '{"nombre":"Casa de mamá","destinatario":"Marta Gómez Pérez",
    "telefono_destinatario":"+5351234567","provincia_id":"HAB","municipio_id":"HAB-plaza-de-la-revolucion",
    "linea":"Calle 23 #456","entre_calles":"L y M","reparto":"Vedado"}'::jsonb);
  return v_ses;
end $$;

-- Un checkout con tarjeta de una unidad del SKU; devuelve el id del pago.
create function pg_temp.pago_tarjeta(p_ses text, p_sku text) returns text
language plpgsql as $$
declare
  v_cot jsonb;
  v_r jsonb;
begin
  perform public.rym_carrito_poner(p_ses, p_sku, 1);
  v_cot := public.rym_checkout_cotizar(p_ses, '{"metodo":"tarjeta"}'::jsonb);
  v_r := public.rym_checkout_crear(p_ses, jsonb_build_object('metodo', 'tarjeta', 'acepta_terminos', true,
                                    'esperado', jsonb_build_object('total_usd', v_cot -> 'total_usd')));
  return v_r ->> 'pago';
end $$;

-- El mensaje del error de una llamada, o null si no falló.
create function pg_temp.error_de(p_sql text) returns text
language plpgsql as $$
begin
  execute p_sql;
  return null;
exception when others then
  return sqlerrm;
end $$;

create function pg_temp.ok(p_cond boolean, p_texto text, p_detalle text default null) returns void
language plpgsql as $$
begin
  if coalesce(p_cond, false) then
    raise notice '✓ %', p_texto;
  else
    raise exception '✗ % %', p_texto, coalesce('→ ' || p_detalle, '');
  end if;
end $$;

do $$
declare
  ses1 text := pg_temp.comprador('sq1');
  ses2 text := pg_temp.comprador('sq2');
  ses3 text := pg_temp.comprador('sq3');
  pa text;
  pb text;
  pc text;
  pd text;
  r jsonb;
  c1 uuid;
  c2 uuid;
  cc uuid;
  v_total numeric;
  v_err text;
  i integer;
begin
  -- Permisos: solo la clave de servicio ejecuta las funciones de Square.
  perform pg_temp.ok(not has_function_privilege('anon', 'public.rym_square_preparar(text,text,boolean)', 'execute')
                     and not has_function_privilege('authenticated', 'public.rym_square_resultado(uuid,jsonb)', 'execute')
                     and not has_function_privilege('anon', 'public.rym_square_evento(text,text,jsonb)', 'execute')
                     and has_function_privilege('service_role', 'public.rym_square_preparar(text,text,boolean)', 'execute'),
                     'anon y authenticated no ejecutan rym_square_*; service_role sí');
  perform pg_temp.ok(not has_table_privilege('anon', 'rym.square_cobros', 'select'),
                     'nadie de fuera lee los intentos de cobro');

  -- ===== Pago A: rechazo, cobro, idempotencia =====
  pa := pg_temp.pago_tarjeta(ses1, 'SKU-HOG-0110');
  select total_usd into v_total from rym.pagos where id = pa;
  perform pg_temp.ok(pa is not null and (select metodo from rym.pagos where id = pa) = 'tarjeta', 'el checkout crea un pago con tarjeta', pa);

  r := public.rym_square_preparar(ses1, pa, false);
  c1 := (r ->> 'cobro')::uuid;
  perform pg_temp.ok((r ->> 'monto_centavos')::bigint = round(v_total * 100) and r ->> 'moneda' = 'USD',
                     'el monto en centavos lo calcula la base', r::text);
  v_err := pg_temp.error_de(format('select public.rym_square_preparar(%L, %L, false)', ses1, pa));
  perform pg_temp.ok(v_err like 'Ya estamos cobrando%', 'un segundo intento mientras el primero está en vuelo se rechaza', v_err);
  v_err := pg_temp.error_de(format('select public.rym_square_preparar(%L, %L, false)', ses2, pa));
  perform pg_temp.ok(v_err = 'No encontramos ese pago.', 'otro comprador no puede cobrar un pago ajeno', v_err);
  v_err := pg_temp.error_de(format('select public.rym_pago_reportar(%L, %L, %L::jsonb)', ses1, pa,
                                   '{"referencia":"12345678","fecha":"2026-12-11"}'));
  perform pg_temp.ok(v_err like 'El pago con tarjeta%', 'un pago con tarjeta no se reporta a mano', v_err);

  r := public.rym_square_resultado(c1, '{"estado":"FAILED","square_id":"sqA1","detalle":"La tarjeta fue rechazada"}');
  perform pg_temp.ok(r ->> 'estado' = 'fallido' and (select estado from rym.pagos where id = pa) = 'pendiente',
                     'un rechazo deja el pago pendiente', r::text);
  perform pg_temp.ok(exists (select 1 from rym.pago_eventos where pago_id = pa and texto like 'Tarjeta no aceptada%' and not interno),
                     'el comprador ve que la tarjeta no fue aceptada');

  r := public.rym_square_preparar(ses1, pa, false);
  c2 := (r ->> 'cobro')::uuid;
  perform pg_temp.ok(c2 is not null and c2 <> c1, 'tras un rechazo se puede intentar con otra tarjeta (clave nueva)');
  r := public.rym_square_resultado(c2, jsonb_build_object('estado', 'COMPLETED', 'square_id', 'sqA2',
                                    'monto_centavos', round(v_total * 100), 'moneda', 'USD', 'tarjeta', 'VISA •••1111'));
  perform pg_temp.ok(r ->> 'estado' = 'completado' and (select estado from rym.pagos where id = pa) = 'verificado',
                     'un cobro completo por el monto exacto verifica el pago', r::text);
  perform pg_temp.ok((select referencia from rym.pagos where id = pa) = 'SQ sqA2'
                     and not exists (select 1 from rym.pedidos where pago_id = pa and estado = 'pago_por_verificar'),
                     'el pago guarda la referencia de Square y sus pedidos pasan al comercio');
  r := public.rym_square_resultado(c2, jsonb_build_object('estado', 'COMPLETED', 'square_id', 'sqA2',
                                    'monto_centavos', round(v_total * 100), 'moneda', 'USD'));
  perform pg_temp.ok(r ->> 'estado' = 'completado' and (select count(*) from rym.pago_eventos where pago_id = pa and texto like 'Pago verificado%') = 1,
                     'repetir el resultado no verifica dos veces', r::text);
  r := public.rym_square_evento('ev-A', 'payment.updated', jsonb_build_object('square_id', 'sqA2', 'referencia', c2::text,
                                 'estado', 'COMPLETED', 'monto_centavos', round(v_total * 100), 'moneda', 'USD'));
  perform pg_temp.ok(r ->> 'estado' = 'completado', 'el aviso de Square de un cobro ya aplicado no cambia nada', r::text);
  r := public.rym_square_evento('ev-A', 'payment.updated', null);
  perform pg_temp.ok((r ->> 'repetido')::boolean, 'un evento repetido se ignora', r::text);
  v_err := pg_temp.error_de(format('select public.rym_square_preparar(%L, %L, false)', ses1, pa));
  perform pg_temp.ok(v_err = 'Este pago ya se cobró con tarjeta.', 'un pago cobrado no se vuelve a cobrar', v_err);

  -- ===== Pago B: monto distinto → revisión, y espera antes de otro intento =====
  pb := pg_temp.pago_tarjeta(ses2, 'SKU-TEC-0450');
  r := public.rym_square_preparar(ses2, pb, false);
  r := public.rym_square_resultado((r ->> 'cobro')::uuid, '{"estado":"COMPLETED","square_id":"sqB1","monto_centavos":1,"moneda":"USD"}');
  perform pg_temp.ok(r ->> 'estado' = 'revision' and (select estado from rym.pagos where id = pb) = 'pendiente',
                     'un cobro por otro monto no verifica el pago', r::text);
  perform pg_temp.ok(exists (select 1 from rym.notificaciones where para = 'rol:finanzas' and texto like '%' || pb || '%monto distinto%'),
                     'Finanzas recibe el aviso del monto distinto');
  v_err := pg_temp.error_de(format('select public.rym_square_preparar(%L, %L, false)', ses2, pb));
  perform pg_temp.ok(v_err like 'Estamos confirmando%', 'tras un intento dudoso se espera antes de cobrar otra vez', v_err);

  -- ===== Pago C: el aviso de Square llega antes que la respuesta =====
  pc := pg_temp.pago_tarjeta(ses3, 'SKU-HOG-0110');
  select total_usd into v_total from rym.pagos where id = pc;
  r := public.rym_square_preparar(ses3, pc, false);
  cc := (r ->> 'cobro')::uuid;
  r := public.rym_square_evento('ev-C', 'payment.created', jsonb_build_object('square_id', 'sqC1', 'referencia', cc::text,
                                 'estado', 'COMPLETED', 'monto_centavos', round(v_total * 100), 'moneda', 'USD', 'tarjeta', 'MASTERCARD •••4444'));
  perform pg_temp.ok(r ->> 'estado' = 'completado' and (select estado from rym.pagos where id = pc) = 'verificado',
                     'el aviso de Square encuentra su intento por la referencia y verifica el pago', r::text);
  r := public.rym_square_resultado(cc, jsonb_build_object('estado', 'COMPLETED', 'square_id', 'sqC1',
                                    'monto_centavos', round(v_total * 100), 'moneda', 'USD'));
  perform pg_temp.ok(r ->> 'estado' = 'completado', 'la respuesta que llega después no hace nada más', r::text);
  r := public.rym_square_resultado(cc, '{"estado":"COMPLETED","square_id":"otroId","monto_centavos":1,"moneda":"USD"}');
  perform pg_temp.ok(r ? 'error', 'un intento no acepta otro cobro de Square', r::text);

  -- ===== Avisos que no son de un intento =====
  r := public.rym_square_evento('ev-X', 'payment.updated', '{"square_id":"sqX","referencia":"no-es-un-intento","estado":"COMPLETED","monto_centavos":500,"moneda":"USD"}');
  perform pg_temp.ok(r ->> 'estado' = 'sin intento'
                     and exists (select 1 from rym.notificaciones where para = 'rol:finanzas' and texto like '%no reconoce%sqX%'),
                     'un cobro desconocido de Square avisa a Finanzas', r::text);
  r := public.rym_square_evento('ev-R', 'refund.updated', null);
  perform pg_temp.ok(r ->> 'estado' = 'sin acción', 'un evento que no es de un pago solo se anota', r::text);

  -- ===== Topes contra la prueba de tarjetas =====
  pd := pg_temp.pago_tarjeta(ses2, 'SKU-HOG-0110');
  for i in 1..5 loop
    v_err := pg_temp.error_de(format(
      'select public.rym_square_resultado((public.rym_square_preparar(%L, %L, false) ->> ''cobro'')::uuid, ''{"estado":"FAILED"}''::jsonb)', ses2, pd));
    if i < 5 then
      perform pg_temp.ok(v_err is null, 'intento ' || i || ' con tarjeta rechazada', v_err);
    end if;
  end loop;
  v_err := pg_temp.error_de(format('select public.rym_square_preparar(%L, %L, false)', ses2, pd));
  perform pg_temp.ok(v_err like 'Demasiados intentos%', 'tras 5 intentos en un día el pago no admite más tarjetas', v_err);

  -- ===== Square en sandbox: solo las cuentas de la demo =====
  v_err := pg_temp.error_de(format('select public.rym_square_preparar(%L, %L, true)', ses3, pc));
  perform pg_temp.ok(v_err like 'El pago con tarjeta está en modo de prueba%',
                     'con Square en sandbox un comprador real no puede pagar con una tarjeta de prueba', v_err);

  v_err := pg_temp.error_de(format('select public.rym_square_preparar(%L, %L, true)',
    rym_privado.abrir_sesion((select id from rym.usuarios where email = 'comprador@demo.ricoymas')), 'PAG-2026-99999'));
  perform pg_temp.ok(v_err = 'No encontramos ese pago.', 'con Square en sandbox la cuenta demo sí pasa', v_err);

  -- ===== Método desactivado =====
  update rym.metodos_pago set activo = false where id = 'tarjeta';
  v_err := pg_temp.error_de(format('select public.rym_square_preparar(%L, %L, false)', ses3, pc));
  perform pg_temp.ok(v_err like 'El pago con tarjeta no está disponible%', 'con el método desactivado no se cobra', v_err);
end $$;

rollback;
