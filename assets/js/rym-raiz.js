/* Rico y Más — la raíz del sitio (index.html, ricoymass.com) abre la tienda.
   El acceso vive en entrar.html; un enlace viejo a index.html con consulta
   (?volver=, ?listo=, ?registro=1, ?mfa=1, ?recuperar=1, ?correo=) sigue allí
   con la misma consulta. */
location.replace(location.search ? 'entrar.html' + location.search + location.hash : 'app/tienda/inicio.html');
