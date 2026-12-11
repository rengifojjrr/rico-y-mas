// Pruebas sin red de supabase/functions/rym-square/square.mjs (firma de los
// avisos de Square, lectura de un pago, mensajes de rechazo, token).
//   node --test tools/prueba-square-funcion.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  API, SDK, appIdDelEntorno, entornoDe, firmaDe, firmaValida, igualesSeguro, lecturaDelAviso, mensajeRechazo, pagoNormalizado,
  tokenValido,
} from '../supabase/functions/rym-square/square.mjs';

const URL_AVISO = 'https://ejemplo.supabase.co/functions/v1/rym-square/webhook';
const CLAVE = 'clave-de-firma-de-prueba';
const CUERPO = '{"merchant_id":"M1","type":"payment.updated","event_id":"e-1","data":{"id":"P1"}}';

test('la firma es base64(HMAC-SHA256(clave, URL + cuerpo)), igual que la calcula Square', async () => {
  const esperada = createHmac('sha256', CLAVE).update(URL_AVISO + CUERPO).digest('base64');
  assert.equal(await firmaDe(CLAVE, URL_AVISO, CUERPO), esperada);
  assert.equal(await firmaValida(CLAVE, URL_AVISO, CUERPO, esperada), true);
  assert.equal(await firmaValida(CLAVE, URL_AVISO, CUERPO, ' ' + esperada + '\n'), true);
});

test('una firma de otro cuerpo, otra URL, otra clave o vacía no vale', async () => {
  const buena = await firmaDe(CLAVE, URL_AVISO, CUERPO);
  assert.equal(await firmaValida(CLAVE, URL_AVISO, CUERPO.replace('P1', 'P2'), buena), false);
  assert.equal(await firmaValida(CLAVE, URL_AVISO + '/', CUERPO, buena), false);
  assert.equal(await firmaValida('otra', URL_AVISO, CUERPO, buena), false);
  assert.equal(await firmaValida(CLAVE, URL_AVISO, CUERPO, ''), false);
  assert.equal(await firmaValida('', URL_AVISO, CUERPO, buena), false);
});

test('la comparación no corta en la primera diferencia y distingue largos', () => {
  assert.equal(igualesSeguro('abc', 'abc'), true);
  assert.equal(igualesSeguro('abc', 'abd'), false);
  assert.equal(igualesSeguro('abc', 'abcd'), false);
  assert.equal(igualesSeguro('', ''), true);
});

test('el entorno es sandbox salvo que se diga producción, y el Application ID tiene que ser de ese entorno', () => {
  assert.equal(entornoDe(undefined), 'sandbox');
  assert.equal(entornoDe('Production'), 'produccion');
  assert.equal(entornoDe('produccion'), 'produccion');
  assert.equal(entornoDe('prod'), 'sandbox');
  assert.equal(appIdDelEntorno('sandbox-sq0idb-AbCdEfGhIjKlMnOpQrStUv', 'sandbox'), true);
  assert.equal(appIdDelEntorno('sandbox-sq0idb-AbCdEfGhIjKlMnOpQrStUv', 'produccion'), false);
  assert.equal(appIdDelEntorno('sq0idp-ZyXwVuTsRqPoNmLkJiHg', 'produccion'), true);
  assert.equal(appIdDelEntorno('sq0idp-ZyXwVuTsRqPoNmLkJiHg', 'sandbox'), false);
  assert.match(API.sandbox, /^https:\/\/connect\.squareupsandbox\.com$/);
  assert.match(SDK.produccion, /^https:\/\/web\.squarecdn\.com\//);
});

test('el token de la tarjeta se valida antes de mandarlo', () => {
  assert.equal(tokenValido('cnon:card-nonce-ok'), true);
  assert.equal(tokenValido('cnon:CBASEA1b2c3_D4-e5.f6'), true);
  assert.equal(tokenValido(''), false);
  assert.equal(tokenValido('cnon:<script>'), false);
  assert.equal(tokenValido({ token: 'x' }), false);
  assert.equal(tokenValido('a'.repeat(1025)), false);
});

test('de un pago de Square solo sale la marca y los 4 últimos de la tarjeta', () => {
  const p = pagoNormalizado({
    id: 'bP9mAsEMYPUGjjGNaNO5ZDVyLhSZY', status: 'COMPLETED', reference_id: '0b4f6c1e-1111-4222-8333-944455556666',
    location_id: 'LPRUEBA0000001', amount_money: { amount: 2599, currency: 'USD' },
    card_details: { status: 'CAPTURED', card: { card_brand: 'AMERICAN_EXPRESS', last_4: '1234', exp_month: 12, exp_year: 2030, fingerprint: 'sq-1-x', bin: '371263' } },
  });
  assert.deepEqual(p, {
    square_id: 'bP9mAsEMYPUGjjGNaNO5ZDVyLhSZY', referencia: '0b4f6c1e-1111-4222-8333-944455556666', estado: 'COMPLETED',
    monto_centavos: 2599, moneda: 'USD', tarjeta: 'AMERICAN EXPRESS •••1234', location: 'LPRUEBA0000001',
  });
  assert.equal(JSON.stringify(p).includes('371263'), false);
  assert.equal(pagoNormalizado(null), null);
  assert.equal(pagoNormalizado({ id: 'x', amount_money: { amount: '10', currency: 'USD' } }).monto_centavos, null);
});

test('los rechazos se cuentan en palabras de quien compra, lo más concreto primero', () => {
  assert.match(mensajeRechazo([{ code: 'GENERIC_DECLINE' }]), /rechazó la tarjeta/);
  assert.match(mensajeRechazo([{ code: 'GENERIC_DECLINE' }, { code: 'CVV_FAILURE' }]), /CVV/);
  assert.match(mensajeRechazo([{ code: 'INSUFFICIENT_FUNDS' }]), /fondos/);
  assert.match(mensajeRechazo([{ code: 'UNAUTHORIZED' }]), /Prueba con otra o elige otro método/);
  assert.match(mensajeRechazo(undefined), /No pudimos cobrar/);
});

test('un aviso cuyo pago Square no encuentra se guarda sin acción; una clave mala se reintenta', () => {
  assert.equal(lecturaDelAviso({ red: false, estado: 200, json: {} }), 'pago');
  assert.equal(lecturaDelAviso({ red: false, estado: 404, json: {} }), 'ajeno');
  assert.equal(lecturaDelAviso({ red: false, estado: 401, json: {} }), 'reintentar');
  assert.equal(lecturaDelAviso({ red: false, estado: 503, json: {} }), 'reintentar');
  assert.equal(lecturaDelAviso({ red: true }), 'reintentar');
  assert.equal(lecturaDelAviso(undefined), 'reintentar');
});
