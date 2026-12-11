-- Prueba de supabase/migrations/20261211140000_rym_dominio_propio.sql en una copia (todo se deshace al final).
begin;
-- (la migración, copiada tal cual)
-- =========================================================================
-- Rico y Más ya tiene dominio propio: ricoymass.com (11/12/2026).
--
-- Los enlaces que salen en correos e invitaciones parten del ajuste
-- sitio_url (rym_privado.url_sitio). Lo cambia la persona dueña del proyecto,
-- que es el camino que la regla de sitio_url deja para un dominio nuevo; solo
-- si sigue con la dirección de GitHub Pages de antes (no pisa otra).
-- Prueba: tools/prueba-dominio-propio.sql.
-- =========================================================================
update rym.ajustes
   set valor = '"https://ricoymass.com"'::jsonb, actualizado = now(), por = 'Sistema (dominio propio)'
 where clave = 'sitio_url'
   and valor #>> '{}' = 'https://rengifojjrr.github.io/rico-y-mas';

select rym_privado.auditar(null::rym.usuarios, 'Ajuste cambiado',
  'Dirección del sitio: https://ricoymass.com (dominio propio; antes https://rengifojjrr.github.io/rico-y-mas)')
 where exists (select 1 from rym.ajustes where clave = 'sitio_url' and valor #>> '{}' = 'https://ricoymass.com'
                 and por = 'Sistema (dominio propio)');
do $$
begin
  if (select valor #>> '{}' from rym.ajustes where clave = 'sitio_url') <> 'https://ricoymass.com' then
    raise exception 'sitio_url no quedó en https://ricoymass.com';
  end if;
  if rym_privado.url_sitio('app/acceso/invitacion.html') <> 'https://ricoymass.com/app/acceso/invitacion.html' then
    raise exception 'los enlaces no parten del dominio nuevo: %', rym_privado.url_sitio('app/acceso/invitacion.html');
  end if;
  if not exists (select 1 from rym.auditoria where accion = 'Ajuste cambiado' and detalle like 'Dirección del sitio: https://ricoymass.com%') then
    raise exception 'falta la fila de auditoría';
  end if;
  raise notice 'dominio propio: ok';
end $$;
rollback;
