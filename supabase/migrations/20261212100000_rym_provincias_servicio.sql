-- =========================================================================
-- Rico y Más — dónde entregamos (12/12/2026)
-- -------------------------------------------------------------------------
-- Rico y Más empieza entregando solo en La Habana y se irá abriendo «con
-- orden» (Juan, 11/12/2026). Ajustes › Entrega en Cuba lleva ahora
-- «provincias»: los códigos de provincia donde entregamos (HAB, ART, MAY…).
-- Vacío = toda Cuba, como hasta hoy (así siguen la base local y las pruebas).
--   · rym_privado.provincia_atendida(p) dice si una provincia entra; los
--     códigos que no existen no cuentan (una lista solo con erratas = toda
--     Cuba, nunca «ninguna»).
--   · rym_privado.cubre() la exige: lo que no llega no se cotiza ni se vende
--     (el servidor manda, no la página); rym_cobertura_municipio dice
--     «atendida» y no lista nada fuera de ellas.
-- Solo toca lo de Rico y Más (rym, rym_privado).
-- =========================================================================

update rym.ajustes set valor = valor || '{"provincias": []}'::jsonb
where clave = 'entregas_cuba' and jsonb_typeof(valor) = 'object' and not (valor ? 'provincias');

update rym.ajustes_meta
set esquema = esquema || '{"provincias": {"tipo": "array", "etiqueta": "Provincias donde entregamos (códigos: HAB, ART, MAY…; vacío = toda Cuba)"}}'::jsonb,
    ayuda = 'Provincias: dónde entregamos hoy (HAB = La Habana; vacío = toda Cuba). ' || ayuda
where clave = 'entregas_cuba' and not (esquema ? 'provincias');

create or replace function rym_privado.provincia_atendida(p_provincia text) returns boolean
language sql stable security definer set search_path = '' as $$
  with l as (
    select x #>> '{}' as id
    from jsonb_array_elements(case when jsonb_typeof(rym_privado.cuba('provincias')) = 'array'
                                   then rym_privado.cuba('provincias') else '[]'::jsonb end) x
    where jsonb_typeof(x) = 'string')
  select not exists (select 1 from l join rym.provincias p on p.id = l.id)
      or exists (select 1 from l where l.id = p_provincia)
$$;
revoke all on function rym_privado.provincia_atendida(text) from public, anon, authenticated;

create or replace function rym_privado.cubre(p_seller text, m rym.municipios, p_tipo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select m.id is not null and rym_privado.provincia_atendida(m.provincia_id) and exists (
    select 1 from rym.coberturas c
    where c.seller_id = p_seller and c.tipo = p_tipo and c.provincia_id = m.provincia_id
      and (c.municipio_id is null or c.municipio_id = m.id))
$$;

create or replace function public.rym_cobertura_municipio(p_municipio text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m rym.municipios;
  pv rym.provincias;
  v_zonas jsonb := '{}'::jsonb;
  v_t text;
  z rym.zonas_entrega;
begin
  select * into m from rym.municipios where id = p_municipio;
  if m.id is null then
    raise exception 'Elige un municipio de la lista.';
  end if;
  select * into pv from rym.provincias where id = m.provincia_id;
  foreach v_t in array array['regular', 'pesado', 'refrigerado', 'express'] loop
    z := rym_privado.zona_entrega(m, v_t);
    if z.id is not null then
      v_zonas := v_zonas || jsonb_build_object(v_t, jsonb_build_object('tarifa_usd', z.tarifa_usd, 'dias_min', z.dias_min,
        'dias_max', z.dias_max, 'gratis_desde_usd', z.gratis_desde_usd, 'zona', z.nombre, 'ejemplo', z.ejemplo));
    end if;
  end loop;
  return jsonb_build_object(
    'municipio', jsonb_build_object('id', m.id, 'nombre', m.nombre, 'provincia_id', pv.id, 'provincia', pv.nombre,
                                    'cabecera', m.cabecera, 'tramo', rym_privado.tramo_municipio(m)),
    'zonas', v_zonas,
    'atendida', rym_privado.provincia_atendida(m.provincia_id),
    'llega', case when not rym_privado.provincia_atendida(m.provincia_id) then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('seller_id', c.seller_id, 'tipo', c.tipo) order by c.seller_id, c.tipo)
                       from (select distinct c.seller_id, c.tipo from rym.coberturas c
                             join rym.sellers s on s.id = c.seller_id and s.estado = 'aprobado'
                             where c.provincia_id = m.provincia_id and (c.municipio_id is null or c.municipio_id = m.id)
                               and v_zonas ? c.tipo) c), '[]'::jsonb) end);
end $$;
