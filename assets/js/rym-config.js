/* =========================================================================
   Rico y Más — Conexión con el backend
   -------------------------------------------------------------------------
   Con `supabaseUrl` y `supabaseKey` vacíos la app funciona en modo local
   (datos en el navegador). Con ambos, usa el proyecto Supabase.

   La clave publicable está pensada para ir en el navegador: no da acceso a
   nada por sí misma. Lo que cada usuario puede ver o cambiar lo deciden las
   funciones rym_* de supabase/migrations (con la sesión de Rico y Más).
   ========================================================================= */
window.RYM_CONFIG = {
  supabaseUrl: 'https://vajbsfgojtunamhrzrpf.supabase.co',
  supabaseKey: 'sb_publishable_Xljd7Ep1GxBXSPp5F4A1hg_Qg-iESzl',
  /* lanzada (11/12/2026): sin cuentas de prueba ni avisos de beta en el acceso */
  demo: false,
  /* dónde entregamos mientras carga el ajuste del servidor (Ajustes › Entrega en
     Cuba › provincias manda): Rico y Más empieza solo en La Habana */
  provincias: ['HAB']
};
