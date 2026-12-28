/* Rico y Más — la raíz del sitio (index.html, ricoymass.com) es la tienda.
   El acceso vive en entrar.html: un enlace viejo a la raíz con su consulta
   (?volver=, ?listo=, ?registro=1, ?mfa=1, ?recuperar=1, ?correo=) sigue allí
   con la misma consulta. Lo demás (?utm_source=…, ?origen=app) se queda aquí. */
if (/[?&](volver|listo|registro|mfa|recuperar|correo)=/.test(location.search)) {
  location.replace('entrar.html' + location.search + location.hash);
}
