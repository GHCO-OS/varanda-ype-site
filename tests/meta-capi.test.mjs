import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCapiEvent } from '../shared/meta-capi-event.js';
import { sendMetaCapiEvent, DEFAULT_META_PIXEL_ID } from '../functions/lib/meta-capi.js';
import { onRequest } from '../functions/api/meta-capi.js';

const VALID_EVENT_ID = '11112222-3333-4444-8555-666677778888';

function validPayload(overrides = {}) {
  return {
    event_name: 'Lead',
    event_id: VALID_EVENT_ID,
    event_source_url: 'https://varandaype.com/menu',
    custom_data: { content_name: 'WhatsApp — Reserva de mesa' },
    ...overrides,
  };
}

test('valid minimal payload passes and strips unknown custom_data shapes', () => {
  const result = validateCapiEvent(validPayload());
  assert.equal(result.event_name, 'Lead');
  assert.deepEqual(result.custom_data, { content_name: 'WhatsApp — Reserva de mesa' });
  assert.deepEqual(validateCapiEvent(validPayload({ custom_data: null })).custom_data, {});
  assert.deepEqual(validateCapiEvent(validPayload({ custom_data: ['x'] })).custom_data, {});
});

test('each required field missing or invalid throws its specific code', () => {
  assert.throws(() => validateCapiEvent(null), /object_required/);
  assert.throws(() => validateCapiEvent([]), /object_required/);
  assert.throws(() => validateCapiEvent(validPayload({ event_name: 'Purchase' })), /invalid_event_name/);
  assert.throws(() => validateCapiEvent(validPayload({ event_name: 'InitiateCheckout' })), /invalid_event_name/);
  assert.throws(() => validateCapiEvent(validPayload({ event_id: 'not-a-uuid' })), /invalid_event_id/);
  assert.throws(() => validateCapiEvent(validPayload({ event_source_url: '' })), /invalid_source_url/);
  assert.throws(() => validateCapiEvent(validPayload({ event_source_url: 'not a url' })), /invalid_source_url/);
});

test('custom_data drops unknown-shaped keys and caps at 10 entries', () => {
  const manyKeys = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`k${i}`, 'v']));
  const result = validateCapiEvent(validPayload({ custom_data: { 'bad key!': 'x', ok_key: 'v', ...manyKeys } }));
  assert.equal(result.custom_data['bad key!'], undefined);
  assert.ok(Object.keys(result.custom_data).length <= 10);
});

function fakeRequest({ cookie = '', cf = {}, headers = {} } = {}) {
  return {
    headers: {
      get: (name) => {
        if (name === 'Cookie') return cookie;
        if (name === 'CF-Connecting-IP') return headers['CF-Connecting-IP'] ?? '203.0.113.1';
        if (name === 'User-Agent') return headers['User-Agent'] ?? 'Mozilla/5.0';
        return headers[name] ?? null;
      },
    },
    cf,
  };
}

test('sendMetaCapiEvent: sem consentimento de publicidade nunca chama a Graph API', async () => {
  let called = false;
  const fetchImpl = () => { called = true; return Promise.reject(new Error('should not be called')); };
  const result = await sendMetaCapiEvent(
    { META_CAPI_ACCESS_TOKEN: 'token' },
    validPayload(),
    fakeRequest({ cookie: 'vy_consent_state=a1d0p0' }),
    fetchImpl,
  );
  assert.deepEqual(result, { sent: false, reason: 'consent_required' });
  assert.equal(called, false);
});

test('sendMetaCapiEvent: com consentimento mas sem token configurado', async () => {
  const result = await sendMetaCapiEvent(
    {},
    validPayload(),
    fakeRequest({ cookie: 'vy_consent_state=a1d1p0' }),
    () => Promise.reject(new Error('should not be called')),
  );
  assert.deepEqual(result, { sent: false, reason: 'token_unavailable' });
});

test('sendMetaCapiEvent: inclui test_event_code so quando META_CAPI_TEST_EVENT_CODE esta configurado', async () => {
  let capturedBody;
  const fetchImpl = (url, init) => { capturedBody = JSON.parse(init.body); return Promise.resolve(new Response(null, { status: 200 })); };
  await sendMetaCapiEvent(
    { META_CAPI_ACCESS_TOKEN: 'secret-token', META_CAPI_TEST_EVENT_CODE: 'TEST917' },
    validPayload(),
    fakeRequest({ cookie: 'vy_consent_state=a1d1p0' }),
    fetchImpl,
  );
  assert.equal(capturedBody.test_event_code, 'TEST917');

  await sendMetaCapiEvent(
    { META_CAPI_ACCESS_TOKEN: 'secret-token' },
    validPayload(),
    fakeRequest({ cookie: 'vy_consent_state=a1d1p0' }),
    fetchImpl,
  );
  assert.equal(capturedBody.test_event_code, undefined);
});

test('sendMetaCapiEvent: aceita o secret salvo sob o nome antigo (META_CAPI_TOKEN, do Muse)', async () => {
  let capturedUrl;
  const fetchImpl = (url) => { capturedUrl = url; return Promise.resolve(new Response(null, { status: 200 })); };
  const result = await sendMetaCapiEvent(
    { META_CAPI_TOKEN: 'legacy-token' },
    validPayload(),
    fakeRequest({ cookie: 'vy_consent_state=a1d1p0' }),
    fetchImpl,
  );
  assert.deepEqual(result, { sent: true });
  assert.ok(capturedUrl.includes('legacy-token'));
});

test('sendMetaCapiEvent: envia para a Graph API com user_data de primeira parte', async () => {
  let capturedUrl, capturedBody;
  const fetchImpl = (url, init) => {
    capturedUrl = url;
    capturedBody = JSON.parse(init.body);
    return Promise.resolve(new Response(JSON.stringify({ events_received: 1 }), { status: 200 }));
  };
  const result = await sendMetaCapiEvent(
    { META_CAPI_ACCESS_TOKEN: 'secret-token' },
    validPayload(),
    fakeRequest({ cookie: 'vy_consent_state=a1d1p0; _fbp=fb.1.123.456; _fbc=fb.1.123.789' }),
    fetchImpl,
  );
  assert.deepEqual(result, { sent: true });
  assert.ok(capturedUrl.startsWith(`https://graph.facebook.com/v21.0/${DEFAULT_META_PIXEL_ID}/events?access_token=`));
  assert.ok(capturedUrl.includes('secret-token'));
  const [event] = capturedBody.data;
  assert.equal(event.event_name, 'Lead');
  assert.equal(event.event_id, VALID_EVENT_ID);
  assert.equal(event.action_source, 'website');
  assert.equal(event.user_data.client_ip_address, '203.0.113.1');
  assert.equal(event.user_data.client_user_agent, 'Mozilla/5.0');
  assert.equal(event.user_data.fbp, 'fb.1.123.456');
  assert.equal(event.user_data.fbc, 'fb.1.123.789');
});

test('sendMetaCapiEvent: reporta rejeição da Meta e erro de rede sem lançar', async () => {
  const rejected = await sendMetaCapiEvent(
    { META_CAPI_ACCESS_TOKEN: 'token' },
    validPayload(),
    fakeRequest({ cookie: 'vy_consent_state=a1d1p0' }),
    () => Promise.resolve(new Response('bad token', { status: 401 })),
  );
  assert.deepEqual(rejected, { sent: false, reason: 'meta_rejected', status: 401 });

  const offline = await sendMetaCapiEvent(
    { META_CAPI_ACCESS_TOKEN: 'token' },
    validPayload(),
    fakeRequest({ cookie: 'vy_consent_state=a1d1p0' }),
    () => Promise.reject(new Error('offline')),
  );
  assert.deepEqual(offline, { sent: false, reason: 'network_error' });
});

function jsonRequest(body, { origin = 'https://varandaype.com', method = 'POST', headers = {} } = {}) {
  return new Request('https://varandaype.com/api/meta-capi', {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

test('endpoint rejects wrong method, origin and content-type', async () => {
  assert.equal((await onRequest({ request: jsonRequest(validPayload(), { method: 'GET' }), env: {} })).status, 405);
  assert.equal((await onRequest({ request: jsonRequest(validPayload(), { origin: 'https://evil.com' }), env: {} })).status, 403);
  const formRequest = new Request('https://varandaype.com/api/meta-capi', { method: 'POST', headers: { Origin: 'https://varandaype.com', 'Content-Type': 'text/plain' }, body: 'x' });
  assert.equal((await onRequest({ request: formRequest, env: {} })).status, 415);
});

test('endpoint returns 400 for an invalid event and 202 for a valid one (relay runs in background)', async () => {
  const invalid = await onRequest({ request: jsonRequest({ event_name: 'Purchase', event_id: VALID_EVENT_ID, event_source_url: 'https://varandaype.com/' }), env: {}, waitUntil: () => {} });
  assert.equal(invalid.status, 400);

  let waited;
  const context = { request: jsonRequest(validPayload()), env: {}, waitUntil: (p) => { waited = p; } };
  const response = await onRequest(context);
  assert.equal(response.status, 202);
  await waited; // never throws, even with no token configured
});

test('endpoint silently drops an obvious-bot request without touching Meta', async () => {
  const request = jsonRequest(validPayload(), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' } });
  const response = await onRequest({ request, env: {}, waitUntil: () => {} });
  assert.equal(response.status, 204);
});
