-- =========================================================================
-- Rico y Más — Pago con tarjeta por Square (11/12/2026)
-- -------------------------------------------------------------------------
-- El comprador paga con tarjeta en la página del pago (tienda/pago): el
-- formulario de Square (Web Payments SDK) vive en un iframe de Square, Rico y
-- Más nunca ve ni guarda el número de la tarjeta. La función de borde
-- rym-square cobra con la clave de Square, que nunca sale del servidor, y la
-- base decide todo lo que importa:
--
--   · el MONTO lo calcula la base (rym_privado.pago_esperado), nunca el
--     navegador;
--   · un cobro a la vez por pago (índice único de «enviando») y, si un
--     intento quedó sin respuesta, 10 minutos de espera para no cobrar dos
--     veces;
--   · la clave de idempotencia de Square es el id del cobro (una por intento)
--     y la referencia del pago en Square también, así el aviso de Square
--     (webhook) encuentra siempre su intento;
--   · topes contra la prueba de tarjetas robadas: 5 intentos por pago al día,
--     8 rechazos por comprador al día y 10 intentos por red a la hora;
--   · solo con el estado COMPLETED de Square, el monto exacto en USD y el pago
--     aún pendiente se verifica el pago (rym_privado.verificar_pago, el mismo
--     camino que la conciliación). Un cobro que llega con el pago ya cerrado
--     o repetido avisa a Finanzas para reembolsarlo en Square;
--   · un pago con tarjeta no se «reporta» a mano (referencia_pago lo rechaza).
--
-- Las funciones public.rym_square_* solo las ejecuta la clave de servicio (la
-- función de borde). El método «tarjeta» sigue desactivado: se activa desde
-- admin (Métodos de pago) cuando los secretos RYM_SQUARE_* están puestos.
-- Solo agrega; retiro en tools/retirar-rym.sql (bloque «square»).
-- =========================================================================

-- Cada intento de cobro con tarjeta. Su id es la clave de idempotencia y la
-- referencia (reference_id) del pago en Square.
create table rym.square_cobros (
  id             uuid primary key default gen_random_uuid(),
  pago_id        text not null references rym.pagos (id),
  comprador_id   uuid not null references rym.usuarios (id),
  estado         text not null default 'enviando' check (estado in ('enviando', 'completado', 'fallido', 'dudoso')),
  monto_centavos bigint not null check (monto_centavos > 0),
  moneda         text not null default 'USD' check (moneda = 'USD'),
  square_id      text unique check (square_id is null or square_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  tarjeta        text check (tarjeta is null or char_length(tarjeta) <= 40),
  detalle        text check (detalle is null or char_length(detalle) <= 200),
  red            text,
  creado         timestamptz not null default now(),
  actualizado    timestamptz not null default now()
);
create index square_cobros_pago_idx on rym.square_cobros (pago_id, creado desc);
create index square_cobros_comprador_idx on rym.square_cobros (comprador_id, creado desc);
create index square_cobros_red_idx on rym.square_cobros (red, creado desc);
-- un solo intento en vuelo por pago (aunque lleguen dos clics a la vez)
create unique index square_cobros_uno_en_vuelo on rym.square_cobros (pago_id) where estado = 'enviando';

-- Avisos de Square ya recibidos (el mismo evento puede llegar varias veces).
create table rym.square_eventos (
  evento_id  text primary key check (char_length(evento_id) between 1 and 100),
  tipo       text not null,
  square_id  text,
  recibido   timestamptz not null default now(),
  resultado  text
);

alter table rym.square_cobros enable row level security;
alter table rym.square_eventos enable row level security;
revoke all on rym.square_cobros from public, anon, authenticated;
revoke all on rym.square_eventos from public, anon, authenticated;

update rym.metodos_pago
set instrucciones = 'Paga con tarjeta de crédito o débito (Visa, Mastercard, American Express o Discover) en el formulario seguro de Square. Rico y Más nunca ve ni guarda los datos de tu tarjeta: el cobro se confirma al momento.',
    actualizado = now(), por = 'Sistema'
where id = 'tarjeta';

-- La tarjeta no se reporta a mano: el cobro lo confirma Square.
create or replace function rym_privado.referencia_pago(p_metodo text, p_ref text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  v_ref text := upper(trim(coalesce(p_ref, '')));
  v_num text;
begin
  if p_metodo = 'tarjeta' then
    return jsonb_build_object('error', 'El pago con tarjeta se hace en esta misma página y se confirma solo: no hace falta reportarlo.');
  end if;
  if char_length(v_ref) < 5 or char_length(v_ref) > 30 then
    return jsonb_build_object('error', 'La referencia del pago debe tener entre 5 y 30 caracteres.');
  end if;
  if v_ref !~ '^[A-Z0-9 ./_-]+$' then
    return jsonb_build_object('error', 'La referencia solo admite letras sin tilde, números, espacios y . / _ -');
  end if;
  if p_metodo in ('zelle', 'transferencia', 'tropipay', 'efectivo') then
    if char_length(regexp_replace(v_ref, '[^A-Z0-9]', '', 'g')) < 5 then
      return jsonb_build_object('error', case p_metodo
        when 'zelle' then 'Escribe el código de confirmación de Zelle completo.'
        when 'tropipay' then 'Escribe el código de la operación de Tropipay completo.'
        when 'efectivo' then 'Escribe el número del recibo completo.'
        else 'Escribe el número de confirmación de la transferencia completo.' end);
    end if;
    return jsonb_build_object('ref', v_ref,
      'clave', case p_metodo when 'zelle' then 'z:' when 'tropipay' then 't:' when 'efectivo' then 'e:' else 'b:' end
               || regexp_replace(v_ref, '[^A-Z0-9]', '', 'g'), 'numero', '');
  end if;
  v_num := ltrim(regexp_replace(v_ref, '[^0-9]', '', 'g'), '0');
  if char_length(v_num) < 4 then
    return jsonb_build_object('error', 'La referencia debe tener al menos 4 dígitos, sin contar los ceros iniciales.');
  end if;
  return jsonb_build_object('ref', v_ref, 'clave', 'n:' || v_num, 'numero', v_num);
end $$;

-- Aplica lo que dijo Square de un intento. p: {estado (COMPLETED, APPROVED,
-- PENDING, FAILED, CANCELED o DESCONOCIDO), square_id, monto_centavos,
-- moneda, tarjeta («VISA •••1111»), detalle}. Idempotente: un intento
-- completado no se vuelve a aplicar. Nunca lanza por datos de Square
-- (responde {error}) para que un aviso repetido no quede en bucle.
create function rym_privado.square_aplicar(p_cobro uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c rym.square_cobros;
  g rym.pagos;
  v_p jsonb := case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end;
  v_estado text := upper(coalesce(v_p ->> 'estado', ''));
  v_sq text := nullif(left(regexp_replace(coalesce(v_p ->> 'square_id', ''), '[^A-Za-z0-9_-]', '', 'g'), 64), '');
  v_monto bigint;
  v_moneda text := upper(left(coalesce(v_p ->> 'moneda', ''), 3));
  v_tarjeta text := nullif(left(regexp_replace(coalesce(v_p ->> 'tarjeta', ''), '[^A-Za-z0-9 •*_-]', '', 'g'), 40), '');
  v_detalle text := nullif(left(regexp_replace(coalesce(v_p ->> 'detalle', ''), '[[:cntrl:]<>]', '', 'g'), 200), '');
  v_exacto boolean;
begin
  select * into c from rym.square_cobros where id = p_cobro for update;
  if not found then
    return jsonb_build_object('error', 'Ese cobro no existe.');
  end if;
  select * into g from rym.pagos where id = c.pago_id for update;
  begin
    v_monto := (v_p ->> 'monto_centavos')::bigint;
  exception when others then
    v_monto := null;
  end;
  if v_sq is not null and c.square_id is not null and c.square_id <> v_sq then
    return jsonb_build_object('error', 'Ese intento ya corresponde a otro cobro de Square.');
  end if;
  if c.estado = 'completado' then
    return jsonb_build_object('estado', 'completado', 'pago', g.id, 'pago_estado', g.estado);
  end if;

  if v_estado = 'COMPLETED' then
    v_exacto := v_monto is not null and v_monto = c.monto_centavos and v_moneda = 'USD';
    update rym.square_cobros
    set square_id = coalesce(v_sq, square_id), tarjeta = coalesce(v_tarjeta, tarjeta), actualizado = now(),
        estado = case when v_exacto then 'completado' else 'dudoso' end,
        detalle = case when v_exacto then null
                       else 'Square cobró ' || coalesce(v_monto::text, '?') || ' ' || coalesce(nullif(v_moneda, ''), '?') ||
                            ' centavos y se esperaban ' || c.monto_centavos || ' USD' end
    where id = c.id returning * into c;
    if not v_exacto then
      perform rym_privado.pago_evento(g.id, 'Sistema', 'Cobro con tarjeta por un monto distinto al esperado: Finanzas lo revisa en Square', 'report', true);
      perform rym_privado.notificar('rol:finanzas', 'Cobro con tarjeta de ' || g.id || ' por un monto distinto: revisarlo en Square',
                                    'report', 'admin/conciliacion.html');
      return jsonb_build_object('estado', 'revision', 'pago', g.id, 'pago_estado', g.estado);
    end if;
    if g.estado in ('pendiente', 'reportado') then
      update rym.pagos
      set referencia = 'SQ ' || c.square_id, ref_clave = 'sq:' || c.square_id, fecha_pago = rym_privado.hoy_cuba(),
          reportado_el = coalesce(reportado_el, now()),
          pagador = coalesce(pagador, '{}'::jsonb) || jsonb_build_object('tarjeta', c.tarjeta, 'square', c.square_id)
      where id = g.id;
      perform rym_privado.verificar_pago(g.id, null::rym.usuarios, null,
        'con tarjeta' || coalesce(' ' || c.tarjeta, '') || ' (Square)');
      select * into g from rym.pagos where id = g.id;
      return jsonb_build_object('estado', 'completado', 'pago', g.id, 'pago_estado', g.estado);
    end if;
    -- el pago ya estaba cerrado (vencido, cancelado, rechazado) o ya cobrado
    perform rym_privado.pago_evento(g.id, 'Sistema',
      case when g.estado = 'verificado' then 'Cobro con tarjeta repetido: Finanzas lo reembolsa'
           else 'Recibimos tu pago con tarjeta después de que el pago se cerró: Finanzas lo revisa y te escribe' end,
      'report', false);
    perform rym_privado.notificar('rol:finanzas',
      case when g.estado = 'verificado' then 'Cobro con tarjeta REPETIDO en ' || g.id || ' (Square ' || c.square_id || '): reembolsarlo en Square'
           else 'Cobro con tarjeta de ' || g.id || ' con el pago ' || g.estado || ' (Square ' || c.square_id || '): reactivar o reembolsar' end,
      'report', 'admin/conciliacion.html');
    return jsonb_build_object('estado', 'revision', 'pago', g.id, 'pago_estado', g.estado);
  end if;

  if v_estado in ('FAILED', 'CANCELED') then
    update rym.square_cobros
    set estado = 'fallido', square_id = coalesce(v_sq, square_id), tarjeta = coalesce(v_tarjeta, tarjeta),
        detalle = coalesce(v_detalle, 'Tarjeta no aceptada'), actualizado = now()
    where id = c.id returning * into c;
    perform rym_privado.pago_evento(g.id, 'Sistema', 'Tarjeta no aceptada' || coalesce(': ' || v_detalle, ''), 'credit_card_off', false);
    return jsonb_build_object('estado', 'fallido', 'pago', g.id, 'pago_estado', g.estado, 'mensaje', c.detalle);
  end if;

  -- APPROVED, PENDING o sin respuesta: se espera el aviso de Square
  update rym.square_cobros
  set estado = 'dudoso', square_id = coalesce(v_sq, square_id), tarjeta = coalesce(v_tarjeta, tarjeta),
      detalle = coalesce(v_detalle, 'Esperando la confirmación de Square'), actualizado = now()
  where id = c.id;
  return jsonb_build_object('estado', 'procesando', 'pago', g.id, 'pago_estado', g.estado);
end $$;

-- La función de borde pide cobrar el pago p_pago de quien tiene la sesión.
-- Responde lo que hay que mandarle a Square (monto en centavos calculado
-- aquí, clave de idempotencia y referencia = id del intento). p_prueba: la
-- función corre con Square en sandbox, donde las tarjetas son de mentira:
-- entonces solo cobran las cuentas de la demo (un comprador real no puede
-- «pagar» un pedido de verdad con una tarjeta de prueba).
create function public.rym_square_preparar(p_sesion text, p_pago text, p_prueba boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo rym.usuarios := rym_privado.exigir(p_sesion, array['comprador']);
  g rym.pagos;
  m rym.metodos_pago;
  c rym.square_cobros;
  v_red text := rym_privado.ip_cliente();
  v_centavos bigint;
begin
  if coalesce(p_prueba, true) and not rym_privado.cuenta_demo(yo.email) then
    raise exception 'El pago con tarjeta está en modo de prueba: todavía no cobra tarjetas reales. Elige otro método de pago.';
  end if;
  perform rym_privado.bloquear_usuario(yo.id, 'pagos');
  select * into g from rym.pagos where id = p_pago and comprador_id = yo.id for update;
  if not found then
    raise exception 'No encontramos ese pago.';
  end if;
  if g.metodo <> 'tarjeta' then
    raise exception 'Este pago no es con tarjeta: sigue las instrucciones de su método.';
  end if;
  select * into m from rym.metodos_pago where id = 'tarjeta';
  if not coalesce(m.activo, false) then
    raise exception 'El pago con tarjeta no está disponible ahora. Escríbenos y te ayudamos a pagar por otro método.';
  end if;
  if exists (select 1 from rym.square_cobros where pago_id = g.id and estado = 'completado') then
    raise exception 'Este pago ya se cobró con tarjeta.';
  end if;
  if g.estado <> 'pendiente' then
    raise exception 'Este pago ya no está pendiente.';
  end if;
  if g.vence is not null and g.vence <= now() then
    raise exception 'El plazo para pagar venció.';
  end if;
  if g.moneda <> 'USD' then
    raise exception 'Este pago no es en dólares.';
  end if;
  -- un intento a la vez; uno sin respuesta de hace menos de 10 minutos
  -- puede haberse cobrado: se espera su aviso antes de otro intento
  if exists (select 1 from rym.square_cobros where pago_id = g.id and estado = 'enviando' and creado > now() - interval '10 minutes') then
    raise exception 'Ya estamos cobrando este pago: espera un momento.';
  end if;
  if exists (select 1 from rym.square_cobros where pago_id = g.id and estado = 'dudoso' and actualizado > now() - interval '10 minutes') then
    raise exception 'Estamos confirmando con el banco un intento anterior. Para no cobrarte dos veces, vuelve a intentarlo en unos minutos.';
  end if;
  update rym.square_cobros set estado = 'dudoso', detalle = 'Sin respuesta de Square', actualizado = now()
  where pago_id = g.id and estado = 'enviando';
  -- topes contra la prueba de tarjetas robadas
  if (select count(*) from rym.square_cobros where pago_id = g.id and creado > now() - interval '24 hours') >= 5
     or (select count(*) from rym.square_cobros where comprador_id = yo.id and estado = 'fallido' and creado > now() - interval '24 hours') >= 8
     or (v_red <> 'desconocida' and (select count(*) from rym.square_cobros where red = v_red and creado > now() - interval '1 hour') >= 10) then
    raise exception 'Demasiados intentos con tarjeta. Espera unas horas o escríbenos para pagar por otro método.';
  end if;
  v_centavos := round((rym_privado.pago_esperado(g) ->> 'usd')::numeric * 100)::bigint;
  if v_centavos is null or v_centavos < 100 then
    raise exception 'El monto es muy pequeño para pagarlo con tarjeta (mínimo 1 dólar).';
  end if;
  insert into rym.square_cobros (pago_id, comprador_id, monto_centavos, red)
  values (g.id, yo.id, v_centavos, v_red) returning * into c;
  return jsonb_build_object('cobro', c.id, 'monto_centavos', c.monto_centavos, 'moneda', 'USD',
                            'nota', 'Rico y Más · pago ' || g.id);
end $$;

-- La función de borde informa la respuesta de Square a un intento.
create function public.rym_square_resultado(p_cobro uuid, p_datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return rym_privado.square_aplicar(p_cobro, p_datos);
end $$;

-- Aviso de Square (webhook), ya con la firma comprobada y el pago releído de
-- la API de Square. p_pago: {square_id, referencia (= id del intento),
-- estado, monto_centavos, moneda, tarjeta, detalle}, o null si el evento no
-- es de un pago. Un evento repetido no hace nada.
create function public.rym_square_evento(p_evento text, p_tipo text, p_pago jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := left(trim(coalesce(p_evento, '')), 100);
  v_p jsonb := case when jsonb_typeof(p_pago) = 'object' then p_pago end;
  v_sq text := nullif(left(regexp_replace(coalesce(v_p ->> 'square_id', ''), '[^A-Za-z0-9_-]', '', 'g'), 64), '');
  v_ref text := coalesce(v_p ->> 'referencia', '');
  c rym.square_cobros;
  v_r jsonb;
begin
  if v_id = '' then
    raise exception 'Evento sin id.';
  end if;
  insert into rym.square_eventos (evento_id, tipo, square_id)
  values (v_id, left(coalesce(p_tipo, ''), 60), v_sq)
  on conflict (evento_id) do nothing;
  if not found then
    return jsonb_build_object('repetido', true);
  end if;
  if v_p is null then
    update rym.square_eventos set resultado = 'sin acción' where evento_id = v_id;
    return jsonb_build_object('estado', 'sin acción');
  end if;
  if v_sq is not null then
    select * into c from rym.square_cobros where square_id = v_sq;
  end if;
  if c.id is null and v_ref ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into c from rym.square_cobros where id = v_ref::uuid;
  end if;
  if c.id is null then
    update rym.square_eventos set resultado = 'sin intento' where evento_id = v_id;
    if upper(coalesce(v_p ->> 'estado', '')) = 'COMPLETED' then
      perform rym_privado.notificar('rol:finanzas',
        'Square cobró un pago que Rico y Más no reconoce (Square ' || coalesce(v_sq, '?') || '): revisarlo en Square',
        'report', 'admin/conciliacion.html');
    end if;
    return jsonb_build_object('estado', 'sin intento');
  end if;
  v_r := rym_privado.square_aplicar(c.id, v_p);
  update rym.square_eventos set resultado = coalesce(v_r ->> 'estado', v_r ->> 'error') where evento_id = v_id;
  return v_r;
end $$;

-- Solo la clave de servicio (la función de borde) las ejecuta.
do $$
declare
  f regprocedure;
  v_servicio boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  foreach f in array array[
    'public.rym_square_preparar(text,text,boolean)', 'public.rym_square_resultado(uuid,jsonb)',
    'public.rym_square_evento(text,text,jsonb)']::regprocedure[]
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if v_servicio then
      execute format('grant execute on function %s to service_role', f);
    end if;
  end loop;
  execute 'revoke execute on function rym_privado.square_aplicar(uuid,jsonb) from public, anon, authenticated';
end $$;
