import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  CAPI_EVENTS,
  enrichmentParams,
  newEventId,
  captureAttribution,
  stripFullCep,
  trackCheckDeliveryArea,
  trackDishView,
  trackMenuSearch,
  trackSignal,
} from '../shared/signals.js';
import { validateSignalEvent, buildCapiPayload, CAPI_ALLOWLIST } from '../functions/api/signals.js';

function fakeWin({ consent = null, pathname = '/menu', search = '' } = {}) {
  const store = {};
  const session = {};
  if (consent === 'ads') {
    store.vy_consent_v2 = JSON.stringify({ version: 2, analytics: true, advertising: true, personalization: false });
  } else if (consent === 'analytics') {
    store.vy_consent_v2 = JSON.stringify({ version: 2, analytics: true, advertising: false, personalization: false });
  } else if (consent === 'denied') {
    store.vy_consent_v2 = JSON.stringify({ version: 2, analytics: false, advertising: false, personalization: false });
  }
  const fbqCalls = [];
  const dataLayer = [];
  const posts = [];
  const listeners = {};
  const fbq = (...args) => { fbqCalls.push(args); };
  return {
    win: {
      localStorage: {
        getItem: (key) => store[key] ?? null,
        setItem: (key, value) => { store[key] = value; },
        removeItem: (key) => { delete store[key]; },
      },
      sessionStorage: {
        getItem: (key) => session[key] ?? null,
        setItem: (key, value) => { session[key] = value; },
      },
      crypto: { randomUUID: () => '11111111-2222-4333-8444-555555555555' },
      location: { pathname, search, href: `https://varandaype.com${pathname}${search}` },
      document: {
        cookie: '_fbp=fb.1.123; _fbc=fb.1.456',
        addEventListener: (type, fn) => { listeners[type] = fn; },
        documentElement: { scrollHeight: 2000, clientHeight: 1000 },
      },
      navigator: { sendBeacon: () => false },
      fetch: async (url, opts) => { posts.push({ url, body: opts?.body }); return { ok: true }; },
      dataLayer,
      gtag: (...args) => { dataLayer.push(['gtag', ...args]); },
      fbq,
      __vyMetaPixelId: consent === 'ads' ? '1385099743118536' : undefined,
      addEventListener: () => {},
      setTimeout: (fn) => 0,
      scrollY: 0,
    },
    store,
    fbqCalls,
    dataLayer,
    posts,
  };
}

test('newEventId: UUID v4 estável no fake', () => {
  const { win } = fakeWin();
  assert.match(newEventId(win), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});

test('captureAttribution: first fica, last atualiza', () => {
  const { win, store } = fakeWin({ search: '?utm_source=instagram&utm_medium=social&utm_campaign=natal' });
  const first = captureAttribution(win);
  assert.equal(first.first.utm_source, 'instagram');
  assert.equal(first.last.utm_campaign, 'natal');
  const win2 = fakeWin({ search: '?utm_source=google&utm_medium=cpc' });
  win2.store.vy_utm_v1 = store.vy_utm_v1;
  const second = captureAttribution(win2.win);
  assert.equal(second.first.utm_source, 'instagram');
  assert.equal(second.last.utm_source, 'google');
});

test('stripFullCep: remove parâmetro com CEP completo, mantém o resto', () => {
  assert.deepEqual(stripFullCep({ bairro: 'JARDIM AURELIA', endereco: 'Rua X 13033010', valor: 52 }), { bairro: 'JARDIM AURELIA', valor: 52 });
  assert.deepEqual(stripFullCep({ cep_prefixo: '13033' }), { cep_prefixo: '13033' });
});

test('trackSignal: sem consentimento não envia nada', () => {
  const { win, fbqCalls, posts } = fakeWin({ consent: 'denied' });
  const result = trackSignal('ViewContent', { content_name: '/menu' }, {}, win);
  assert.equal(result.meta, false);
  assert.equal(result.ga4, false);
  assert.equal(result.capi, false);
  assert.equal(fbqCalls.length, 0);
  assert.equal(posts.length, 0);
});

test('trackSignal: com consentimento envia Meta + dataLayer + CAPI, com event_id único', () => {
  const { win, store, fbqCalls, posts } = fakeWin({ consent: 'ads', search: '?utm_source=instagram&utm_medium=social' });
  store.vy_geo_v1 = JSON.stringify({ bairro: 'Jardim Aurélia', bairro_norm: 'JARDIM AURELIA', cidade: 'Campinas', uf: 'SP', cep_prefixo: '13033', origem: 'cep_digitado', confianca: 'alta' });
  const result = trackSignal('ViewContent', { content_name: '/menu', content_category: 'menu' }, {}, win);
  assert.equal(result.meta, true);
  assert.equal(result.ga4, true);
  assert.equal(result.capi, true);
  assert.match(result.event_id, /^[0-9a-f-]{36}$/);
  const fbq = fbqCalls.find((c) => c[1] === 'ViewContent');
  assert.equal(fbq[2].bairro, 'JARDIM AURELIA');
  assert.equal(fbq[2].cep_prefixo, '13033');
  assert.equal(fbq[2].utm_source, 'instagram');
  assert.equal(fbq[2].eventID, result.event_id);
  assert.equal(posts.length, 1);
  const sent = JSON.parse(posts[0].body);
  assert.equal(sent.event_id, result.event_id); // mesmo event_id: dedupe browser x CAPI
  assert.equal(sent.geo.cep_prefixo, '13033');
  assert.equal(sent.fbp, 'fb.1.123');
  // Só analytics: vai para dataLayer, não para Meta/CAPI.
  const only = fakeWin({ consent: 'analytics' });
  const r2 = trackSignal('ViewContent', { content_name: '/menu' }, {}, only.win);
  assert.equal(r2.meta, false);
  assert.equal(r2.ga4, true);
  assert.equal(r2.capi, false);
});

test('trackSignal: evento customizado usa trackCustom; CheckDeliveryArea vai para CAPI com o mesmo event_id', () => {
  const { win, fbqCalls, posts } = fakeWin({ consent: 'ads' });
  const result = trackSignal('CheckDeliveryArea', { bairro: 'JARDIM AURELIA' }, { custom: true }, win);
  assert.equal(result.meta, true);
  assert.equal(result.capi, true);
  assert.ok(fbqCalls.some((c) => c[0] === 'trackCustom' && c[1] === 'CheckDeliveryArea'));
  assert.equal(posts.length, 1);
  assert.equal(JSON.parse(posts[0].body).event_id, result.event_id);
  // Evento fora da lista não dispara nada.
  const bad = trackSignal('EventoInventado', {}, {}, win);
  assert.equal(bad.event_id, null);
  assert.equal(bad.meta, false);
  assert.equal(bad.ga4, false);
  assert.equal(bad.capi, false);
});

test('trackSignal: dedupe por chave dentro da janela', () => {
  const { win, fbqCalls } = fakeWin({ consent: 'ads' });
  trackSignal('Lead', { content_name: 'WhatsApp' }, {}, win);
  trackSignal('Lead', { content_name: 'WhatsApp' }, {}, win);
  assert.equal(fbqCalls.filter((c) => c[1] === 'Lead').length, 1);
});

test('trackDishView: slug + primeiro preço; sem preço não manda value', () => {
  const { win, fbqCalls } = fakeWin({ consent: 'ads' });
  trackDishView({ name: 'Bife Ancho', price: 'R$ 52 / R$ 99' }, 'la-carte', win);
  const call = fbqCalls.find((c) => c[1] === 'ViewContent');
  assert.deepEqual(call[2].content_ids, ['bife-ancho']);
  assert.equal(call[2].value, 52);
  trackDishView({ name: 'Item Sem Preço', price: 'sob consulta' }, 'la-carte', win);
  const second = fbqCalls.filter((c) => c[1] === 'ViewContent')[1];
  assert.equal('value' in second[2], false);
});

test('trackMenuSearch: menos de 2 letras não dispara; resto vira Search', () => {
  const { win, fbqCalls } = fakeWin({ consent: 'ads' });
  assert.equal(trackMenuSearch('a', 3, win).event_id, null);
  const result = trackMenuSearch('fraldinha', 2, win);
  assert.ok(result.event_id);
  assert.ok(fbqCalls.some((c) => c[1] === 'Search' && c[2].search_string === 'fraldinha'));
});

test('trackCheckDeliveryArea: CheckDeliveryArea com bairro e prefixo', () => {
  const { win, fbqCalls } = fakeWin({ consent: 'ads' });
  trackCheckDeliveryArea({ bairro: 'Jardim Aurélia', bairro_norm: 'JARDIM AURELIA', cidade: 'Campinas', uf: 'SP', cep_prefixo: '13033', origem: 'cep_digitado' }, win);
  const call = fbqCalls.find((c) => c[1] === 'CheckDeliveryArea');
  assert.equal(call[2].bairro, 'JARDIM AURELIA');
  assert.equal(call[2].cep_prefixo, '13033');
});

test('CAPI allowlist: só os 7 eventos; resto rejeitado', () => {
  assert.deepEqual([...CAPI_ALLOWLIST].sort(), ['AddToCart', 'CheckDeliveryArea', 'InitiateCheckout', 'Lead', 'PageView', 'Search', 'ViewContent'].sort());
  assert.ok(CAPI_EVENTS.includes('CheckDeliveryArea'));
  assert.ok(!CAPI_EVENTS.includes('ScrollDepth'));
});

test('validateSignalEvent: aceita válido, rejeita CEP completo e event_id ruim', () => {
  const base = {
    event_name: 'CheckDeliveryArea',
    event_id: '11111111-2222-4333-8444-555555555555',
    event_time: Math.floor(Date.now() / 1000),
    url: 'https://varandaype.com/delivery/',
    geo: { bairro_norm: 'JARDIM AURELIA', cidade: 'Campinas', uf: 'SP', cep_prefixo: '13033', origem: 'cep_digitado' },
    consent_advertising: true,
  };
  assert.equal(validateSignalEvent(base).event_name, 'CheckDeliveryArea');
  assert.throws(() => validateSignalEvent({ ...base, event_name: 'ScrollDepth' }), /invalid_event_name/);
  assert.throws(() => validateSignalEvent({ ...base, event_id: 'abc' }), /invalid_event_id/);
  assert.throws(() => validateSignalEvent({ ...base, geo: { ...base.geo, bairro_norm: 'Rua 13033010' } }), /invalid_geo/);
  assert.throws(() => validateSignalEvent({ ...base, geo: { ...base.geo, cep_prefixo: '13033010' } }), /invalid_geo/);
  assert.throws(() => validateSignalEvent({ ...base, geo: { ...base.geo, cep_prefixo: '1234' } }), /invalid_cep_prefixo/);
  assert.throws(() => validateSignalEvent({ ...base, url: 'https://evil.com/' }), /invalid_url/);
});

test('buildCapiPayload: external_id é SHA-256 do vy_vid; IP/UA vão, CEP completo não', async () => {
  const request = {
    headers: new Map([
      ['CF-Connecting-IP', '203.0.113.10'],
      ['User-Agent', 'TestAgent/1.0'],
    ]),
  };
  const event = {
    event_name: 'CheckDeliveryArea',
    event_time: 1796680080,
    event_id: '11111111-2222-4333-8444-555555555555',
    url: 'https://varandaype.com/delivery/',
    geo: { bairro_norm: 'JARDIM AURELIA', cidade: 'Campinas', uf: 'SP', cep_prefixo: '13033', origem: 'cep_digitado' },
    fbp: 'fb.1.123',
    fbc: null,
    custom_data: { visitor_id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', bairro: 'JARDIM AURELIA' },
  };
  const payload = await buildCapiPayload(event, request, 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
  const [item] = payload.data;
  assert.equal(item.event_name, 'CheckDeliveryArea');
  assert.equal(item.action_source, 'website');
  assert.equal(item.user_data.client_ip_address, '203.0.113.10');
  assert.equal(item.user_data.client_user_agent, 'TestAgent/1.0');
  assert.equal(item.user_data.fbp, 'fb.1.123');
  assert.equal(
    item.user_data.external_id,
    createHash('sha256').update('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee').digest('hex'),
  );
  assert.equal(item.custom_data.cep_prefixo, '13033');
  assert.equal(JSON.stringify(payload).includes('13033010'), false);
});
