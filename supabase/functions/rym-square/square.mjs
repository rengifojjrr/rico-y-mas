/* =========================================================================
   Rico y Más — lo que la función rym-square necesita de Square, sin red:
   firma de los avisos (webhooks), lectura de un pago de Square, mensajes de
   rechazo para quien compra y validación del token de la tarjeta. Lo usan
   index.ts (Deno) y las pruebas (node --test tools/prueba-square-funcion.mjs).
   ========================================================================= */

export const SDK = {
  sandbox: 'https://sandbox.web.squarecdn.com/v1/square.js',
  produccion: 'https://web.squarecdn.com/v1/square.js',
};
export const API = {
  sandbox: 'https://connect.squareupsandbox.com',
  produccion: 'https://connect.squareup.com',
};

/* 'produccion' (o 'production') solo si se dice; si no, sandbox. */
export function entornoDe(v) {
  const t = String(v || '').trim().toLowerCase();
  return t === 'produccion' || t === 'producción' || t === 'production' ? 'produccion' : 'sandbox';
}

/* El Application ID tiene que ser del mismo entorno que la clave: uno de
   sandbox empieza por «sandbox-sq0idb-»; uno de producción, por «sq0idp-». */
export function appIdDelEntorno(appId, entorno) {
  const a = String(appId || '');
  return entorno === 'produccion' ? /^sq0idp-[A-Za-z0-9_-]{10,}$/.test(a) : /^sandbox-sq0idb-[A-Za-z0-9_-]{10,}$/.test(a);
}

/* El token de la tarjeta que da el SDK (p. ej. «cnon:…»). */
export function tokenValido(t) {
  return typeof t === 'string' && /^[A-Za-z0-9:_.-]{8,1024}$/.test(t);
}

function base64(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}

/* Comparación en tiempo constante (para el largo de una firma). */
export function igualesSeguro(a, b) {
  const x = String(a), y = String(b);
  let dif = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) dif |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return dif === 0;
}

/* Firma de Square: base64(HMAC-SHA256(clave, URL del aviso + cuerpo crudo)),
   en la cabecera x-square-hmacsha256-signature. */
export async function firmaDe(clave, url, cuerpo) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return base64(await crypto.subtle.sign('HMAC', k, enc.encode(url + cuerpo)));
}

export async function firmaValida(clave, url, cuerpo, firma) {
  if (!clave || !url || typeof cuerpo !== 'string' || !firma) return false;
  return igualesSeguro(await firmaDe(clave, url, cuerpo), String(firma).trim());
}

/* Lo que la base necesita de un pago de Square (nunca datos de la tarjeta
   más allá de la marca y los 4 últimos). */
export function pagoNormalizado(p) {
  if (!p || typeof p !== 'object') return null;
  const tarjeta = p.card_details && p.card_details.card ? p.card_details.card : null;
  const marca = tarjeta && typeof tarjeta.card_brand === 'string' ? tarjeta.card_brand.replace(/_/g, ' ').slice(0, 20) : '';
  const ultimos = tarjeta && /^[0-9]{4}$/.test(String(tarjeta.last_4 || '')) ? String(tarjeta.last_4) : '';
  const dinero = p.amount_money || {};
  return {
    square_id: typeof p.id === 'string' ? p.id : null,
    referencia: typeof p.reference_id === 'string' ? p.reference_id : null,
    estado: typeof p.status === 'string' ? p.status : 'DESCONOCIDO',
    monto_centavos: Number.isSafeInteger(dinero.amount) ? dinero.amount : null,
    moneda: typeof dinero.currency === 'string' ? dinero.currency : null,
    tarjeta: marca || ultimos ? (marca + (ultimos ? ' •••' + ultimos : '')).trim() : null,
    location: typeof p.location_id === 'string' ? p.location_id : null,
  };
}

const MENSAJES = [
  [['INSUFFICIENT_FUNDS'], 'La tarjeta no tiene fondos suficientes. Prueba con otra.'],
  [['CVV_FAILURE', 'INVALID_CVV'], 'El código de seguridad (CVV) no coincide. Revísalo e inténtalo de nuevo.'],
  [['ADDRESS_VERIFICATION_FAILURE', 'INVALID_POSTAL_CODE'], 'El código postal no coincide con el de la tarjeta.'],
  [['INVALID_EXPIRATION', 'INVALID_EXPIRATION_DATE', 'INVALID_EXPIRATION_YEAR', 'EXPIRATION_FAILURE', 'CARD_EXPIRED'],
    'La fecha de vencimiento no es válida o la tarjeta ya venció.'],
  [['INVALID_CARD', 'INVALID_CARD_DATA', 'INVALID_ACCOUNT', 'PAN_FAILURE'], 'Revisa el número de la tarjeta.'],
  [['CARD_DECLINED_VERIFICATION_REQUIRED', 'VERIFY_CVV_FAILURE', 'VERIFY_AVS_FAILURE'],
    'El banco pidió verificar la compra y no se completó. Inténtalo de nuevo.'],
  [['CARD_NOT_SUPPORTED', 'TRANSACTION_LIMIT', 'CARD_DECLINED_CALL_ISSUER', 'VOICE_FAILURE', 'ALLOWABLE_PIN_TRIES_EXCEEDED',
    'BAD_EXPIRATION', 'CHIP_INSERTION_REQUIRED', 'UNSUPPORTED_CARD_BRAND'], 'Esta tarjeta no se puede usar para este pago. Prueba con otra.'],
  [['GENERIC_DECLINE', 'CARD_DECLINED'], 'El banco rechazó la tarjeta. Prueba con otra o llama a tu banco.'],
];

/* Qué hacer con la lectura de un pago que nombra un aviso de Square:
   200 → el pago; 404 → no es de esta cuenta (el aviso de prueba de la consola, otra
   cuenta) y se guarda sin acción; cualquier otra cosa (red, 401 por una clave mal
   puesta, 5xx, 429) → 502 para que Square lo reintente y se note en el registro. */
export function lecturaDelAviso(r) {
  if (!r || r.red) return 'reintentar';
  if (r.estado === 200) return 'pago';
  if (r.estado === 404) return 'ajeno';
  return 'reintentar';
}

/* El primer motivo que la persona entiende; los errores de configuración
   (clave, location) no se le cuentan. */
export function mensajeRechazo(errores) {
  const codigos = (Array.isArray(errores) ? errores : []).map((e) => String((e && e.code) || ''));
  for (const [lista, texto] of MENSAJES) {
    if (codigos.some((c) => lista.includes(c))) return texto;
  }
  return 'No pudimos cobrar con esta tarjeta. Prueba con otra o elige otro método de pago.';
}
