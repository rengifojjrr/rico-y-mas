/* =========================================================================
   Rico y Más — Pago con tarjeta por Square (Supabase Edge Function, Deno)
   -------------------------------------------------------------------------
   El navegador nunca ve la clave de Square ni decide el monto: pide cobrar un
   pago y la base (rym_square_preparar) dice cuánto, con qué clave de
   idempotencia y si se puede; esta función cobra en Square y le cuenta a la
   base lo que pasó (rym_square_resultado). Square avisa de cada cobro por un
   webhook firmado, que esta misma función recibe en /webhook.

     POST {accion:'config'}
       ← {disponible, entorno, app_id, location_id}   (datos públicos del SDK)
     POST {accion:'pagar', pago, token}   cabecera x-rym-sesion
       token = el de card.tokenize() del Web Payments SDK
       ← {estado: completado | fallido | procesando | revision, mensaje?}
     POST /rym-square/webhook   (Square; cabecera x-square-hmacsha256-signature)
       firma = base64(HMAC-SHA256(clave de firma, URL del aviso + cuerpo crudo)),
       comparada en tiempo constante; el pago se vuelve a leer de la API de
       Square (lo que manda la base es Square, no el cuerpo del aviso)
       ← 200 {ok} | 401 firma inválida | 503 sin configurar

   Secretos (Supabase → Edge Functions → Secrets; nunca en el repo):
     RYM_SQUARE_ENV                    sandbox | produccion
     RYM_SQUARE_ACCESS_TOKEN           el Access token del entorno
     RYM_SQUARE_APP_ID                 Application ID del mismo entorno
     RYM_SQUARE_LOCATION_ID            Location ID del mismo entorno
     RYM_SQUARE_WEBHOOK_SIGNATURE_KEY  la «Signature key» de la suscripción
     RYM_SQUARE_WEBHOOK_URL            opcional: la URL exacta registrada en
                                       Square (por omisión
                                       SUPABASE_URL/functions/v1/rym-square/webhook)
     RYM_SQUARE_VERSION                opcional: cabecera Square-Version
   Sin ellos responde «no disponible» y no cobra nada.

   Se despliega SIN verificación de JWT (autentica con la sesión de Rico y Más
   y, el webhook, con la firma de Square):
     supabase functions deploy rym-square --no-verify-jwt
   ========================================================================= */
// @ts-ignore: módulo JavaScript local sin tipos (lo comparten las pruebas)
import { API, appIdDelEntorno, entornoDe, firmaValida, lecturaDelAviso, mensajeRechazo, pagoNormalizado, tokenValido } from './square.mjs';

const URL_BASE = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '');
const SERVICIO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ENTORNO = entornoDe(Deno.env.get('RYM_SQUARE_ENV'));
const CLAVE = Deno.env.get('RYM_SQUARE_ACCESS_TOKEN') ?? '';
const APP_ID = Deno.env.get('RYM_SQUARE_APP_ID') ?? '';
const LOCATION = Deno.env.get('RYM_SQUARE_LOCATION_ID') ?? '';
const FIRMA = Deno.env.get('RYM_SQUARE_WEBHOOK_SIGNATURE_KEY') ?? '';
const URL_AVISO = Deno.env.get('RYM_SQUARE_WEBHOOK_URL') || `${URL_BASE}/functions/v1/rym-square/webhook`;
const VERSION = Deno.env.get('RYM_SQUARE_VERSION') ?? '';
const IP = /^[0-9A-Fa-f:.]{3,45}$/;
const ID_PAGO = /^[A-Za-z0-9_-]{1,64}$/;
const PLAZO_SQUARE_MS = 25_000;

const CORS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-rym-sesion',
  'access-control-max-age': '86400',
};

function responder(estado: number, dato: unknown): Response {
  return new Response(JSON.stringify(dato), { status: estado, headers: { ...CORS, 'content-type': 'application/json' } });
}

function configurado(): boolean {
  return !!(CLAVE && LOCATION && appIdDelEntorno(APP_ID, ENTORNO));
}

/* La conexión del navegador, como la ve el borde de Supabase. */
function redDe(req: Request): string {
  const candidatos = [req.headers.get('cf-connecting-ip'), req.headers.get('x-real-ip'),
    (req.headers.get('x-forwarded-for') ?? '').split(',')[0]];
  for (const c of candidatos) {
    const v = (c ?? '').trim();
    if (IP.test(v)) return v;
  }
  return '';
}

type Rpc = { ok: true; dato: Record<string, unknown> } | { ok: false; estado: number; error: string };

/* Llama a una función rym_* por PostgREST con la clave de servicio; sus
   errores ya vienen redactados para la persona. */
async function rpc(nombre: string, params: Record<string, unknown>, red: string): Promise<Rpc> {
  const cabeceras: Record<string, string> = { apikey: SERVICIO, authorization: `Bearer ${SERVICIO}`, 'content-type': 'application/json' };
  if (red) cabeceras['x-rym-red'] = red;
  try {
    const r = await fetch(`${URL_BASE}/rest/v1/rpc/${nombre}`, { method: 'POST', headers: cabeceras, body: JSON.stringify(params) });
    const texto = await r.text();
    let dato: Record<string, unknown> | null = null;
    try { dato = texto ? JSON.parse(texto) : null; } catch { /* no JSON */ }
    if (r.ok && dato) return { ok: true, dato };
    return { ok: false, estado: r.status >= 500 ? 502 : r.status, error: String(dato?.message ?? 'No se pudo completar el pago.') };
  } catch (e) {
    console.error('rym-square: base', String((e as Error)?.message ?? e));
    return { ok: false, estado: 502, error: 'No pudimos conectar con el servidor. Inténtalo en un momento.' };
  }
}

type Respuesta = { red: true } | { red: false; estado: number; json: Record<string, unknown> };

/* Una llamada a la API de Square. `red: true` = no se sabe qué pasó. */
async function square(metodo: string, ruta: string, cuerpo?: unknown): Promise<Respuesta> {
  const ctrl = new AbortController();
  const reloj = setTimeout(() => ctrl.abort(), PLAZO_SQUARE_MS);
  const cabeceras: Record<string, string> = { authorization: `Bearer ${CLAVE}`, 'content-type': 'application/json', accept: 'application/json' };
  if (VERSION) cabeceras['square-version'] = VERSION;
  try {
    const r = await fetch(API[ENTORNO as 'sandbox' | 'produccion'] + ruta, {
      method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: ctrl.signal,
    });
    let json: Record<string, unknown> = {};
    try { json = await r.json(); } catch { /* sin cuerpo */ }
    return { red: false, estado: r.status, json };
  } catch (e) {
    console.error('rym-square: Square', ruta.split('/').slice(0, 3).join('/'), String((e as Error)?.name ?? e));
    return { red: true };
  } finally {
    clearTimeout(reloj);
  }
}

function codigos(json: Record<string, unknown>): string {
  const errores = Array.isArray(json.errors) ? json.errors as Array<Record<string, unknown>> : [];
  return errores.map((e) => String(e.code ?? '')).filter(Boolean).join(',').slice(0, 120);
}

/* Lo que Square respondió a CreatePayment, en el idioma de la base. */
function resultadoDe(r: Respuesta): Record<string, unknown> {
  if (r.red) return { estado: 'DESCONOCIDO', detalle: 'Sin respuesta de Square' };
  const pago = pagoNormalizado(r.json.payment);
  if (pago && pago.square_id) {
    return { ...pago, detalle: pago.estado === 'FAILED' || pago.estado === 'CANCELED' ? mensajeRechazo(r.json.errors) : null };
  }
  if (r.estado >= 500 || r.estado === 429) return { estado: 'DESCONOCIDO', detalle: 'Square no respondió bien' };
  if (r.estado === 401 || r.estado === 403) {
    console.error('rym-square: la clave de Square no sirve', r.estado, codigos(r.json));
    return { estado: 'FAILED', detalle: 'El pago con tarjeta no está disponible ahora. Elige otro método de pago.' };
  }
  console.error('rym-square: Square rechazó el cobro', r.estado, codigos(r.json));
  return { estado: 'FAILED', detalle: mensajeRechazo(r.json.errors) };
}

async function pagar(datos: Record<string, unknown>, sesion: string | null, red: string): Promise<Response> {
  if (!configurado()) return responder(503, { error: 'El pago con tarjeta no está disponible ahora.' });
  if (typeof datos.pago !== 'string' || !/^[A-Z]{3}-\d{4}-\d{5,}$/.test(datos.pago)) return responder(400, { error: 'Ese pago no existe.' });
  if (!tokenValido(datos.token)) return responder(400, { error: 'No pudimos leer la tarjeta. Vuelve a escribirla.' });

  const prep = await rpc('rym_square_preparar', { p_sesion: sesion, p_pago: datos.pago, p_prueba: ENTORNO !== 'produccion' }, red);
  if (!prep.ok) return responder(prep.estado === 502 ? 502 : 400, { error: prep.error });
  const cobro = String(prep.dato.cobro);
  const pedido = {
    source_id: datos.token,
    idempotency_key: cobro,
    amount_money: { amount: Number(prep.dato.monto_centavos), currency: 'USD' },
    location_id: LOCATION,
    reference_id: cobro,
    note: String(prep.dato.nota ?? '').slice(0, 500),
    autocomplete: true,
  };
  let r = await square('POST', '/v2/payments', pedido);
  // sin respuesta: la misma clave de idempotencia no cobra dos veces
  if (r.red || (!r.red && r.estado >= 500)) r = await square('POST', '/v2/payments', pedido);

  const res = await rpc('rym_square_resultado', { p_cobro: cobro, p_datos: resultadoDe(r) }, red);
  if (!res.ok) {
    return responder(200, { estado: 'procesando', mensaje: 'Estamos confirmando el cobro. No vuelvas a pagar: te avisamos en unos minutos.' });
  }
  const estado = String(res.dato.estado ?? 'procesando');
  const mensaje = estado === 'completado' ? 'Pago aprobado.'
    : estado === 'fallido' ? String(res.dato.mensaje ?? 'No pudimos cobrar con esta tarjeta.')
    : 'Estamos confirmando el cobro con el banco. No vuelvas a pagar: te avisamos en unos minutos.';
  return responder(200, { estado: estado === 'revision' ? 'procesando' : estado, mensaje });
}

async function aviso(req: Request): Promise<Response> {
  if (!FIRMA || !configurado()) return responder(503, { error: 'Sin configurar.' });
  const cuerpo = await req.text();
  if (cuerpo.length > 200_000) return responder(413, { error: 'Aviso demasiado grande.' });
  const firma = req.headers.get('x-square-hmacsha256-signature') ?? '';
  if (!(await firmaValida(FIRMA, URL_AVISO, cuerpo, firma))) return responder(401, { error: 'Firma inválida.' });

  let ev: Record<string, any>;
  try { ev = JSON.parse(cuerpo); } catch { return responder(400, { error: 'Aviso inválido.' }); }
  const id = typeof ev.event_id === 'string' ? ev.event_id : '';
  const tipo = typeof ev.type === 'string' ? ev.type : '';
  if (!id) return responder(400, { error: 'Aviso sin id.' });

  let pago: Record<string, unknown> | null = null;
  if (tipo.startsWith('payment.')) {
    const pid = ev.data?.object?.payment?.id ?? ev.data?.id;
    if (typeof pid !== 'string' || !ID_PAGO.test(pid)) return responder(400, { error: 'Aviso sin pago.' });
    const r = await square('GET', `/v2/payments/${encodeURIComponent(pid)}`);
    const lectura = lecturaDelAviso(r);
    if (lectura === 'reintentar') {
      console.error('rym-square: aviso sin poder leer el pago', r.red ? 'red' : r.estado);
      return responder(502, { error: 'No se pudo leer el pago en Square.' }); // Square reintenta
    }
    const p = lectura === 'pago' ? pagoNormalizado(r.json.payment) : null;
    // solo los cobros de esta location (la cuenta puede tener otras ventas)
    pago = p && p.location === LOCATION ? p : null;
  }
  const res = await rpc('rym_square_evento', { p_evento: id, p_tipo: tipo, p_pago: pago }, '');
  if (!res.ok) return responder(500, { error: 'No se pudo guardar el aviso.' }); // Square reintenta
  return responder(200, { ok: true });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return responder(405, { error: 'Método no permitido.' });
  if (!URL_BASE || !SERVICIO) return responder(500, { error: 'La función de pagos no está configurada.' });

  if (new URL(req.url).pathname.replace(/\/+$/, '').endsWith('/webhook')) return aviso(req);

  let datos: Record<string, unknown>;
  try { datos = await req.json(); } catch { return responder(400, { error: 'Solicitud inválida.' }); }
  if (datos.accion === 'config') {
    const disponible = configurado();
    return responder(200, disponible
      ? { disponible, entorno: ENTORNO, app_id: APP_ID, location_id: LOCATION }
      : { disponible: false });
  }
  if (datos.accion === 'pagar') return pagar(datos, req.headers.get('x-rym-sesion') || null, redDe(req));
  return responder(400, { error: 'Acción desconocida.' });
});
