import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEO_KEY,
  cepPrefix,
  clearGeo,
  fetchCloudflareGeo,
  getGeo,
  getVisitorId,
  lookupCep,
  maskCep,
  normalizeBairro,
  parseFirstPrice,
  roundCoord,
  saveGeo,
  slugify,
  withGeoWhatsApp,
} from '../shared/geo.js';
import { parseGeoHeaders } from '../functions/api/geo.js';

function fakeWin({ consent = null } = {}) {
  const store = {};
  const session = {};
  if (consent === 'ads') {
    store.vy_consent_v2 = JSON.stringify({ version: 2, analytics: true, advertising: true, personalization: false });
  } else if (consent === 'denied') {
    store.vy_consent_v2 = JSON.stringify({ version: 2, analytics: false, advertising: false, personalization: false });
  }
  const listeners = {};
  return {
    localStorage: {
      getItem: (key) => store[key] ?? null,
      setItem: (key, value) => { store[key] = value; },
      removeItem: (key) => { delete store[key]; },
    },
    sessionStorage: {
      getItem: (key) => session[key] ?? null,
      setItem: (key, value) => { session[key] = value; },
      removeItem: (key) => { delete session[key]; },
    },
    crypto: { randomUUID: () => '11111111-2222-4333-8444-555555555555' },
    dispatchEvent: (event) => { listeners[event.type]?.(event); },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    _store: store,
    _listeners: listeners,
  };
}

test('normalizeBairro: tira acento, maiúscula e espaços duplos', () => {
  assert.equal(normalizeBairro('Jardim Aurélia'), 'JARDIM AURELIA');
  assert.equal(normalizeBairro('  vila  nova  '), 'VILA NOVA');
  assert.equal(normalizeBairro(null), '');
});

test('cepPrefix e maskCep: só os 5 primeiros dígitos saem', () => {
  assert.equal(cepPrefix('13033-010'), '13033');
  assert.equal(cepPrefix('13033010'), '13033');
  assert.equal(cepPrefix('1234'), null);
  assert.equal(cepPrefix(''), null);
  assert.equal(maskCep('13033-010'), '13033-***');
  assert.equal(maskCep('123'), null);
});

test('roundCoord: 2 casas, fora do intervalo é null', () => {
  assert.equal(roundCoord(-22.9010251, -90, 90), -22.9);
  assert.equal(roundCoord(-47.09676, -180, 180), -47.1);
  assert.equal(roundCoord(200, -90, 90), null);
  assert.equal(roundCoord('abc', -90, 90), null);
});

test('slugify e parseFirstPrice: prato -> slug e primeiro preço', () => {
  assert.equal(slugify('Fraldinha Assada'), 'fraldinha-assada');
  assert.equal(slugify('Filé à Vilalva'), 'file-a-vilalva');
  assert.equal(parseFirstPrice('R$ 52 / R$ 99'), 52);
  assert.equal(parseFirstPrice('R$ 39,90'), 39.9);
  assert.equal(parseFirstPrice('R$ 10/un'), 10);
  assert.equal(parseFirstPrice('sob consulta'), null);
});

test('saveGeo/getGeo: salva só prefixo, rejeita CEP completo e origem inválida', () => {
  const win = fakeWin();
  const saved = saveGeo(win, { bairro: 'Jardim Aurélia', cidade: 'Campinas', uf: 'SP', cep_prefixo: '13033', origem: 'cep_digitado', lat: -22.901, lng: -47.097 });
  assert.equal(saved.bairro_norm, 'JARDIM AURELIA');
  assert.equal(saved.cep_prefixo, '13033');
  assert.equal(saved.confianca, 'alta');
  assert.equal(saved.lat, -22.9);
  assert.equal(JSON.parse(win._store[GEO_KEY]).cep_prefixo, '13033');
  assert.deepEqual(getGeo(win).cidade, 'Campinas');
  // CEP completo escondido no bairro é rejeitado.
  assert.equal(saveGeo(win, { bairro: 'Rua 13033010', cidade: 'Campinas', uf: 'SP', origem: 'cep_digitado' }), null);
  assert.equal(saveGeo(win, { bairro: 'Centro', cidade: 'Campinas', uf: 'SP', origem: 'origem_inventada' }), null);
  assert.equal(saveGeo(win, { bairro: '', cidade: 'Campinas', uf: 'SP', origem: 'cep_digitado' }), null);
  assert.equal(saveGeo(win, { cidade: 'Campinas', uf: 'SP', origem: 'cloudflare_geo' })?.bairro, null);
  clearGeo(win);
  assert.equal(getGeo(win), null);
});

test('getVisitorId: reaproveita vy_vid; sem consentimento não persiste', () => {
  const withConsent = fakeWin({ consent: 'ads' });
  withConsent._store.vy_vid = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  assert.equal(getVisitorId(withConsent), 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
  const fresh = fakeWin({ consent: 'ads' });
  assert.equal(getVisitorId(fresh), '11111111-2222-4333-8444-555555555555');
  assert.equal(fresh._store.vy_vid, '11111111-2222-4333-8444-555555555555');
  const denied = fakeWin({ consent: 'denied' });
  assert.equal(getVisitorId(denied), '11111111-2222-4333-8444-555555555555');
  assert.equal(denied._store.vy_vid, undefined);
});

test('withGeoWhatsApp: personaliza só com bairro de alta confiança, uma vez', () => {
  const geo = { bairro: 'Jardim Aurélia', cidade: 'Campinas', uf: 'SP', confianca: 'alta' };
  const base = 'https://wa.me/551931991971?text=Ol%C3%A1!%20Quero%20reservar%20uma%20mesa';
  const out = withGeoWhatsApp(base, geo);
  const text = new URL(out).searchParams.get('text');
  assert.match(text, /Sou do bairro Jardim Aurélia, em Campinas\/SP/);
  assert.equal(withGeoWhatsApp(out, geo), out); // não duplica
  assert.equal(withGeoWhatsApp(base, { ...geo, confianca: 'media' }), base);
  assert.equal(withGeoWhatsApp('https://www.google.com/maps', geo), 'https://www.google.com/maps');
});

test('lookupCep: ViaCEP ok, erro e CEP inválido', async () => {
  const ok = await lookupCep('13033-010', async () => ({
    ok: true,
    json: async () => ({ bairro: 'Jardim Aurélia', localidade: 'Campinas', uf: 'SP' }),
  }));
  assert.deepEqual(ok, { bairro: 'Jardim Aurélia', cidade: 'Campinas', uf: 'SP', cep_prefixo: '13033', origem: 'cep_digitado' });
  await assert.rejects(() => lookupCep('13033-010', async () => ({ ok: true, json: async () => ({ erro: true }) })), /cep_nao_encontrado/);
  await assert.rejects(() => lookupCep('123', async () => ({})), /cep_invalido/);
});

test('fetchCloudflareGeo: uma vez por sessão, não sobrescreve bairro digitado', async () => {
  const win = fakeWin();
  const fetchFn = async () => ({
    ok: true,
    json: async () => ({ cidade: 'Campinas', uf: 'SP', source: 'cloudflare', lat: -22.9, lng: -47.1 }),
  });
  const saved = await fetchCloudflareGeo(win, fetchFn);
  assert.equal(saved?.origem, 'cloudflare_geo');
  assert.equal(saved?.bairro, null);
  assert.equal(getGeo(win).cidade, 'Campinas');
  // Segunda chamada não refaz o fetch (flag de sessão) e não sobrescreve.
  saveGeo(win, { bairro: 'Jardim Aurélia', cidade: 'Campinas', uf: 'SP', cep_prefixo: '13033', origem: 'cep_digitado' });
  const again = await fetchCloudflareGeo(win, async () => { throw new Error('não devia chamar'); });
  assert.equal(again?.bairro, 'Jardim Aurélia');
});

test('parseGeoHeaders: headers Cloudflare, arredondamento e ausência', () => {
  const headers = new Map([
    ['cf-ipcity', 'Campinas'],
    ['cf-ipregioncode', 'SP'],
    ['cf-ipcountry', 'BR'],
    ['cf-iplatitude', '-22.9010251'],
    ['cf-iplongitude', '-47.09676'],
  ]);
  assert.deepEqual(parseGeoHeaders({ get: (name) => headers.get(name) ?? null }), {
    cidade: 'Campinas', uf: 'SP', pais: 'BR', lat: -22.9, lng: -47.1, source: 'cloudflare',
  });
  assert.deepEqual(parseGeoHeaders({ get: () => null }), { source: 'none' });
});
