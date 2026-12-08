-- =========================================================================
-- Rico y Más — El chat no toma las fechas por teléfonos
-- -------------------------------------------------------------------------
-- Desde 20261026100000_rym_correcciones, ocultar_contacto oculta los fijos de
-- Cuba de 8 cifras (2… a 4…, 7…) aunque se escriban con «/» o «-»: una fecha
-- como «23/10/2026» (23102026) salía como «[teléfono oculto]». Ahora una fecha
-- con día y mes válidos no se toca; un teléfono escrito así sigue oculto.
-- Solo redefine rym_privado.ocultar_contacto (create or replace, misma firma:
-- conserva sus permisos). No toca nada de otra app.
-- =========================================================================

create or replace function rym_privado.ocultar_contacto(p_texto text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  -- (NFKC: las cifras de ancho completo y otras variantes pasan a 0-9)
  v text := normalize(coalesce(p_texto, ''), NFKC);
  v_ocultos text[] := '{}';
  v_dom constant text := '\m[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.(com|net|org|ve|cu|co|us|info|io|me|app|link|ly|gl|xyz|shop|store|site|online|top|biz|page|bio)\M(/[^[:space:]]*)?';
  v_sep constant text := '[[:space:].()/_‐‑‒–—―−-]';
  v_dig constant text := '(?:[0-9]|[OoIl|](?=[0-9])|(?<=[0-9])[OoIl|])';
  v_cel constant text := '0?4(12|14|16|22|24|26)[0-9]{7}';
  m text;
  d text;
  r text;
begin
  if v ~ '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' then
    v := regexp_replace(v, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[correo oculto]', 'g');
    v_ocultos := v_ocultos || 'correo'::text;
  end if;
  if v ~* '(https?://|www\.)[^[:space:]]+' or v ~* v_dom then
    v := regexp_replace(v, '(https?://|www\.)[^[:space:]]+', '[enlace oculto]', 'gi');
    v := regexp_replace(v, v_dom, '[enlace oculto]', 'gi');
    v_ocultos := v_ocultos || 'enlace'::text;
  end if;
  if v ~ '(^|[^[:alnum:]_.])@[A-Za-z0-9_.]{3,30}' then
    v := regexp_replace(v, '(^|[^[:alnum:]_.])@[A-Za-z0-9_.]{3,30}', '\1[usuario oculto]', 'g');
    v_ocultos := v_ocultos || 'usuario'::text;
  end if;
  for m in
    select y from (select distinct x[1] as y
                   from regexp_matches(v, '(?<![[:alnum:]])(\+?' || v_dig || '(?:' || v_sep || '{0,3}' || v_dig || '){6,})(?![[:alnum:]])', 'g') as t (x)) z
    order by char_length(y) desc, y
  loop
    -- una fecha (23/10/2026, 23-10-2026, 2026-10-23) no es un teléfono, aunque tenga 8 cifras
    continue when m ~ '^(0?[1-9]|[12][0-9]|3[01])[/.-](0?[1-9]|1[0-2])[/.-]((19|20)[0-9]{2}|[0-9]{2})$'
               or m ~ '^(19|20)[0-9]{2}[/.-](0?[1-9]|1[0-2])[/.-](0?[1-9]|[12][0-9]|3[01])$';
    d := regexp_replace(translate(m, 'OoIl|', '00111'), '[^0-9]', '', 'g');
    r := case when char_length(d) >= 16 then case when d ~ v_cel then '[teléfono oculto]' else '[número de cuenta oculto]' end
              when d ~ '^(58)?0?(2[0-9]{2}|4(12|14|16|22|24|26))[0-9]{7}$' then '[teléfono oculto]'
              when char_length(d) >= 10 and d ~ v_cel then '[teléfono oculto]'
              -- Cuba: móvil 5XXXXXXX y fijo de 8 cifras (La Habana 7…, provincias 2… a 4…), con o sin 53 / 0053
              when d ~ '^(00)?(53)?(5[0-9]{7}|7[0-9]{7}|[2-4][0-9]{7})$' then '[teléfono oculto]'
              -- EE. UU. (Miami y el resto): 10 cifras con o sin el 1
              when d ~ '^(00)?1?[2-9][0-9]{2}[2-9][0-9]{6}$' then '[teléfono oculto]'
              when m like '+%' and char_length(d) between 8 and 15 then '[teléfono oculto]' end;
    continue when r is null;
    v := replace(replace(v, '(' || m, r), m, r);   -- «(305) 555-0123»: sin el paréntesis suelto
    v_ocultos := v_ocultos || case when r like '%cuenta%' then 'cuenta' else 'telefono' end;
  end loop;
  return jsonb_build_object('texto', v,
    'ocultos', coalesce((select jsonb_agg(distinct o) from unnest(v_ocultos) o), '[]'::jsonb));
end $$;
