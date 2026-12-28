# Mudar ricoymass.com a Cloudflare Pages

Desde el 28/12/2026 el sitio lo publica Cloudflare Pages desde `main`; el dominio se renueva en
GoDaddy y su DNS está en Cloudflare. GitHub Pages queda de respaldo hasta el paso 16.
La base, el acceso y los cobros viven en Supabase y Square: **no se mudan**.
Durante la mudanza los dos sitios sirven lo mismo, así que no hay corte.

## Lo que ya está listo

- `tools/armar_sitio.py`: deja en `sitio/` solo lo que se publica (nada de
  `docs/`, `supabase/`, `tools/` ni las pruebas), con `_headers` y
  `_redirects`. Si lo generado no está al día, falla y no publica.
- `tools/comprobar-sitio.js`: revisa un sitio ya servido (en la Mac, en
  `*.pages.dev` o en `ricoymass.com`). Solo lee.

Probar en la computadora:

```bash
python3 tools/armar_sitio.py
npx wrangler pages dev sitio --port 8788       # déjalo abierto
node tools/comprobar-sitio.js http://127.0.0.1:8788
```

## Pasos

### A. Crear el proyecto (no toca el dominio)

1. En Cloudflare: **Workers & Pages → Create → Pages → Connect to Git**. Pide
   entrar a GitHub: autoriza solo el repo `rengifojjrr/rico-y-mas`.
2. Nombre del proyecto: `rico-y-mas`. Rama de producción: `main`.
3. Framework: ninguno. Comando: `python3 tools/armar_sitio.py`. Carpeta de
   salida: `sitio`.
4. Variable de entorno: `SKIP_DEPENDENCY_INSTALL` = `1` (el armado no necesita
   instalar nada; sin esto baja también las herramientas de prueba).
5. En **Settings → Builds → Branch control**, vistas previas: ninguna (cada
   rama gasta una publicación).
6. Al terminar, desde el repo:
   `python3 tools/armar_sitio.py && node tools/comprobar-sitio.js https://<proyecto>.pages.dev`.
   Tiene que salir todo en verde. Esa dirección lleva `noindex`: Google no la verá.
7. Abrirla en un teléfono: entrar con una cuenta, armar un carrito y llegar
   hasta el formulario de la tarjeta, **sin pagar**.

Subir la carpeta a mano (`wrangler pages deploy sitio`) también sirve para
probar, pero un proyecto creado así no se conecta después a GitHub y la acción
«Precios al día» no lo actualizaría. Para el definitivo, por GitHub.

### B. Llevar el DNS a Cloudflare (todavía sirve GitHub)

8. En Cloudflare: **Add a domain → ricoymass.com**, plan Free. Importa los
   registros de GoDaddy; revisar que estén estos y agregar los que falten:

   | Tipo | Nombre | Valor | Nube |
   |---|---|---|---|
   | A | `@` | `185.199.108.153` | gris (solo DNS) |
   | A | `@` | `185.199.109.153` | gris |
   | A | `@` | `185.199.110.153` | gris |
   | A | `@` | `185.199.111.153` | gris |
   | CNAME | `www` | `rengifojjrr.github.io` | gris |
   | TXT | `@` | `google-site-verification=…` (el que ya está: es Search Console) | — |
   | TXT | `_dmarc` | `v=DMARC1; p=quarantine; …` (el que ya está) | — |

   No hay correo en el dominio (ni un registro MX): nada más que copiar. El
   `_domainconnect` de GoDaddy no hace falta.
9. Cloudflare da dos servidores de nombres. En GoDaddy: **Mis productos →
   ricoymass.com → DNS → Servidores de nombres → Cambiar → Usaré los míos**, y
   pegar los dos. Es lo único que se toca en GoDaddy. (El dominio no usa
   DNSSEC; si algún día se enciende, apagarlo antes de este paso.)
10. Esperar el aviso «ricoymass.com is active» (de minutos a 24 horas) y que en
    **SSL/TLS → Edge Certificates** el certificado diga *Active*. El sitio
    sigue funcionando desde GitHub todo ese rato.
11. **SSL/TLS → Overview**: modo *Full (strict)*. **Edge Certificates**:
    *Always Use HTTPS* encendido.

### C. Pasar el sitio

12. En el proyecto de Pages: **Custom domains → Set up a custom domain →
    `ricoymass.com`**, y aceptar el cambio de los registros `@`. Repetir con
    `www.ricoymass.com`. Siempre desde ahí: poner el CNAME a mano en el DNS
    antes de asociar el dominio da un error 522.
13. Que `www` mande a la dirección sin `www` (hoy lo hace GitHub): **Rules →
    Redirect Rules → plantilla «Redirect from WWW to root»**, 301.
14. Comprobar: `node tools/comprobar-sitio.js https://ricoymass.com`, y en un
    teléfono que ya tuviera la app instalada, abrirla.
15. **Caching → Configuration → Browser Cache TTL**: *Respect Existing Headers*.
    Viene en 4 horas y pisa el `no-cache` de `sw.js` y de los archivos de la
    tienda: un arreglo tardaría 4 horas en llegar. (28/12: lo cazó
    `comprobar-sitio.js`; en `*.pages.dev` no pasa, solo en el dominio.)
    **Speed → Real user monitoring → Disable completely**: en el plan gratis la
    analítica viene encendida sola aunque *Speed → Settings* diga *Disabled*.
    No encender *Rocket Loader* ni *Email Address Obfuscation*: la política de
    contenido los bloquea.
16. Con uno o dos días bien: en GitHub, **Settings → Pages → Unpublish**. Hasta
    entonces, GitHub queda de respaldo.

**Estado (28/12/2026):** pasos 1 a 15 hechos. `ricoymass.com` y `www` salen de
Cloudflare Pages desde las 14:05 (Houston). Falta el 16: retirar GitHub Pages
con uno o dos días bien. En el paso 12 hubo menos de un minuto de error 522.

### Volver atrás

- Antes del paso 12: no hay nada que deshacer.
- Después: en el DNS de Cloudflare, volver a poner los cuatro A y el CNAME de
  la tabla (nube gris). En minutos contesta GitHub otra vez.
- Si el problema es Cloudflare entero: en GoDaddy, volver a sus servidores
  (`ns65.domaincontrol.com` y `ns66.domaincontrol.com`). No borrar allí los
  registros viejos hasta terminar.

## Lo que hay que permitir (y lo que no)

- **Las funciones de Supabase** (`rym-square`, `rym-archivos`, `rym-envios`)
  aceptan cualquier origen (`access-control-allow-origin: *`): no hay lista que
  tocar. Quién puede qué lo decide la sesión, no el origen.
- **El acceso** es propio de Rico y Más, no el de Supabase: no hay direcciones
  de retorno que agregar. Los enlaces de los correos salen del ajuste
  `sitio_url`, que ya es `https://ricoymass.com`: desde `*.pages.dev`, un correo
  de recuperar la clave lleva al sitio de verdad, y está bien.
- **La sesión y el carrito** se guardan por dirección: en `*.pages.dev` se
  empieza de cero. En `ricoymass.com` nadie pierde nada con la mudanza.
- **Square**: el formulario de la tarjeta pide un sitio seguro (HTTPS) y una
  política de contenido en las cabeceras: con esta mudanza las dos cosas
  quedan. El sitio solo usa la tarjeta, que no pide registrar el dominio. El
  aviso de cobros (webhook) apunta a Supabase: no cambia. Si un día se enciende
  Apple Pay, ese sí pide registrar el dominio en Square.
- Ojo al probar en `*.pages.dev`: usa **la base y el Square de verdad**. Un pago
  allí es un pago real.

## Por qué así

- **`_redirects`**: Cloudflare Pages manda `pagina.html` a `pagina` (308). El
  service worker y los enlaces usan la dirección con `.html`, y un service
  worker no puede contestar una navegación con una respuesta redirigida: la app
  instalada se quedaría en blanco sin señal. Con una regla por página, cada una
  contesta 200 en su dirección de siempre.
- **`404.html`**: sin ese archivo, Cloudflare contesta la portada con 200 a
  cualquier dirección inventada.
- **La política de contenido** va en la cabecera y sigue en la etiqueta de cada
  página: mientras convivan los dos sitios, la etiqueta es la única que tiene
  GitHub. La cabecera agrega `frame-ancestors` (nadie mete la tienda en un
  marco), que la etiqueta no admite.
