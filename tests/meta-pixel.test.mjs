import test from 'node:test';
import assert from 'node:assert/strict';
import {
  META_PIXEL_ID,
  hasAdvertisingConsent,
  inferOrderProvider,
  inferWhatsAppIntent,
  initMetaPixel,
  onItemInterest,
  onOrderClick,
  onWhatsAppClick,
  routeCategory,
  trackMetaViewContent,
} from '../shared/meta-pixel.js';

function fakeWin({ consent = null, pathname = '/menu', pixelsInState = [] } = {}) {
  const calls = [];
  const fetchCalls = [];
  const store = {};
  if (consent === 'ads') {
    store.vy_consent_v2 = JSON.stringify({ version: 2, analytics: true, advertising: true, personalization: false });
  } else if (consent === 'denied') {
    store.vy_consent_v2 = JSON.stringify({ version: 2, analytics: false, advertising: false, personalization: false });
  } else if (consent === 'legacy') {
    store.vy_consent = 'granted';
  }
  const listeners = {};
  const fbq = (...args) => { calls.push(args); };
  fbq.getState = () => ({ pixels: pixelsInState.map((id) => ({ id })) });
  return {
    win: {
      localStorage: { getItem: (key) => store[key] ?? null, setItem: (k, v) => { store[k] = v; } },
      location: { pathname, href: `https://varandaype.com${pathname}` },
      document: {
        querySelector: () => null,
        createElement: () => ({ setAttribute() {} }),
        head: { appendChild() {} },
        getElementsByTagName: () => [{ parentNode: { insertBefore() {} } }],
        addEventListener: () => {},
      },
      addEventListener: (type, fn) => { listeners[type] = fn; },
      fbq,
      fetch: (url, init) => { fetchCalls.push([url, init]); return Promise.resolve(new Response(null, { status: 202 })); },
    },
    calls,
    fetchCalls,
    listeners,
    fireConsent: (detail) => {
      // Espelha saveConsent(): grava a escolha ANTES de disparar o evento.
      if (detail?.advertising) store.vy_consent_v2 = JSON.stringify({ version: 2, analytics: true, advertising: true, personalization: false });
      listeners['vy:consent']?.({ detail });
    },
  };
}

test('inferWhatsAppIntent: reserva, natal, empresa, rotisseria, marmitas e pedido', () => {
  assert.equal(inferWhatsAppIntent('https://wa.me/551931991971?text=Ol%C3%A1!%20Quero%20reservar%20uma%20mesa', '', '/'), 'reserva');
  assert.equal(inferWhatsAppIntent('https://wa.me/551931991971?text=Ol%C3%A1!%20Quero%20encomendar%20a%20Ceia%20de%20Natal', '', '/'), 'natal');
  assert.equal(inferWhatsAppIntent('https://wa.me/551931991971?text=Ol%C3%A1%2C%20quero%20falar%20sobre%20pedido%20para%20empresa', '', '/'), 'empresa');
  assert.equal(inferWhatsAppIntent('https://wa.me/551931991971?text=Quero%20pedir%20frango%20assado', '', '/rotisseria'), 'rotisseria');
  assert.equal(inferWhatsAppIntent('https://wa.me/551931991971?text=Quero%20pedir%20uma%20marmita', '', '/'), 'marmitas');
  assert.equal(inferWhatsAppIntent('https://wa.me/551931991971', '', '/menu'), 'pedido');
  assert.equal(inferWhatsAppIntent('https://wa.me/551931991971', '', '/'), 'contato');
});

test('inferOrderProvider: Brendi, iFood e 99Food; resto é null', () => {
  assert.deepEqual(inferOrderProvider('https://pedido.brendi.com.br/varandaype/'), { provider: 'Brendi', channel: 'brendi' });
  assert.deepEqual(inferOrderProvider('https://www.ifood.com.br/delivery/link-cardapio/sitemercado/abc'), { provider: 'iFood', channel: 'ifood' });
  assert.deepEqual(inferOrderProvider('https://oia.99app.com/dlp9/C94oJv?area=BR'), { provider: '99Food', channel: '99food' });
  assert.equal(inferOrderProvider('https://www.google.com/maps?cid=1'), null);
  assert.equal(inferOrderProvider(null), null);
});

test('routeCategory: rotas conhecidas e slugs de produto caem em menu', () => {
  assert.equal(routeCategory('/'), 'home');
  assert.equal(routeCategory('/menu'), 'menu');
  assert.equal(routeCategory('/delivery/marmitas'), 'delivery');
  assert.equal(routeCategory('/pedir/ifood'), 'delivery');
  assert.equal(routeCategory('/natal'), 'natal');
  assert.equal(routeCategory('/pratos-executivos-campinas'), 'menu');
  assert.equal(routeCategory('/chef-elisangela'), 'chef-elisangela');
  assert.equal(routeCategory('/trabalhe-conosco'), 'empresa');
});

test('hasAdvertisingConsent: v2, legado e sem escolha', () => {
  assert.equal(hasAdvertisingConsent(fakeWin({ consent: 'ads' }).win), true);
  assert.equal(hasAdvertisingConsent(fakeWin({ consent: 'denied' }).win), false);
  assert.equal(hasAdvertisingConsent(fakeWin({ consent: 'legacy' }).win), true);
  assert.equal(hasAdvertisingConsent(fakeWin().win), false);
  assert.equal(hasAdvertisingConsent(), false);
});

test('initMetaPixel: sem consentimento aguarda o banner e não inicializa', () => {
  const { win, calls } = fakeWin();
  assert.equal(initMetaPixel(win), 'awaiting-consent');
  assert.ok(!calls.some(([name]) => name === 'init'));
});

test('initMetaPixel: com consentimento inicializa uma vez (init + PageView + ViewContent)', () => {
  const { win, calls } = fakeWin({ consent: 'ads', pathname: '/menu' });
  assert.equal(initMetaPixel(win), 'initialized');
  assert.ok(calls.some((c) => c[0] === 'init' && c[1] === META_PIXEL_ID));
  assert.ok(calls.some((c) => c[0] === 'track' && c[1] === 'PageView'));
  assert.ok(calls.some((c) => c[0] === 'track' && c[1] === 'ViewContent' && c[2].content_name === '/menu'));
  assert.equal(initMetaPixel(win), 'already-initialized');
  assert.equal(calls.filter((c) => c[0] === 'init').length, 1);
  assert.equal(calls.filter((c) => c[1] === 'PageView').length, 1);
});

test('initMetaPixel: pixel já inicializado por outro loader (ex.: GTM) não re-inicializa', () => {
  const { win, calls } = fakeWin({ consent: 'ads', pixelsInState: [META_PIXEL_ID] });
  assert.equal(initMetaPixel(win), 'already-initialized');
  assert.ok(!calls.some(([name]) => name === 'init'));
});

test('initMetaPixel: aceitar no banner depois do load inicializa o pixel', () => {
  const { win, calls, fireConsent } = fakeWin();
  assert.equal(initMetaPixel(win), 'awaiting-consent');
  fireConsent({ advertising: true });
  assert.ok(calls.some((c) => c[0] === 'init' && c[1] === META_PIXEL_ID));
});

test('Lead e InteressePedido: disparam uma vez e deduplicam o clique repetido', () => {
  const { win, calls } = fakeWin({ consent: 'ads', pathname: '/' });
  initMetaPixel(win);
  assert.equal(onWhatsAppClick('reserva', 'hero', win), true);
  assert.equal(onWhatsAppClick('reserva', 'hero', win), false);
  assert.equal(calls.filter((c) => c[1] === 'Lead').length, 1);
  assert.deepEqual(calls.find((c) => c[1] === 'Lead')[2], {
    content_name: 'WhatsApp — Reserva de mesa',
    content_category: 'whatsapp',
    value: 0,
    currency: 'BRL',
  });
  assert.equal(onOrderClick('iFood', 'menu', win), true);
  assert.equal(onOrderClick('iFood', 'menu', win), false);
  const interest = calls.find((c) => c[1] === 'InteressePedido');
  assert.equal(interest[0], 'trackCustom');
  assert.equal(interest[2].content_name, 'iFood');
  assert.equal(interest[2].canal, 'iFood');
  assert.equal(interest[2].content_category, 'pedido');
  assert.ok(!calls.some((c) => c[1] === 'InitiateCheckout'));
});

test('InteressePedido com item e InteresseItem', () => {
  const { win, calls } = fakeWin({ consent: 'ads', pathname: '/menu' });
  initMetaPixel(win);
  assert.equal(onOrderClick('Brendi', 'menu', win, 'Picanha Carreteira'), true);
  const interest = calls.find((c) => c[1] === 'InteressePedido');
  assert.equal(interest[2].content_name, 'Picanha Carreteira');
  assert.equal(interest[2].canal, 'Brendi');
  assert.equal(onItemInterest('Costela Varandeira', '/marmitaria', win), true);
  assert.equal(onItemInterest('Costela Varandeira', '/marmitaria', win), false);
  const item = calls.find((c) => c[1] === 'InteresseItem');
  assert.equal(item[0], 'trackCustom');
  assert.equal(item[2].content_name, 'Costela Varandeira');
});

test('trackMetaViewContent: deduplica a rota consecutiva e aceita rota nova', () => {
  const { win, calls } = fakeWin({ consent: 'ads', pathname: '/menu' });
  initMetaPixel(win); // já dispara ViewContent de /menu
  assert.equal(trackMetaViewContent('/menu', win), false);
  assert.equal(trackMetaViewContent('/natal', win), true);
  assert.equal(calls.filter((c) => c[1] === 'ViewContent').length, 2);
});

test('CAPI relay: mesmo event_id do fbq, só para eventos permitidos, nunca sem consentimento', () => {
  const { win, calls, fetchCalls } = fakeWin({ consent: 'ads', pathname: '/' });
  initMetaPixel(win);
  const pageViewFetch = fetchCalls.find(([, init]) => JSON.parse(init.body).event_name === 'PageView');
  const pageViewFbq = calls.find((c) => c[0] === 'track' && c[1] === 'PageView');
  assert.ok(pageViewFetch);
  assert.equal(JSON.parse(pageViewFetch[1].body).event_id, pageViewFbq[3].eventID);
  assert.equal(pageViewFetch[0], '/api/meta-capi');
  assert.equal(JSON.parse(pageViewFetch[1].body).event_source_url, 'https://varandaype.com/');

  onWhatsAppClick('reserva', 'hero', win);
  const leadFetch = fetchCalls.find(([, init]) => JSON.parse(init.body).event_name === 'Lead');
  const leadFbq = calls.find((c) => c[1] === 'Lead');
  assert.ok(leadFetch);
  assert.equal(JSON.parse(leadFetch[1].body).event_id, leadFbq[3].eventID);

  // Nunca envia InitiateCheckout/Purchase: o CAPI desses eventos é exclusivo do Brendi.
  assert.ok(!fetchCalls.some(([, init]) => ['InitiateCheckout', 'Purchase'].includes(JSON.parse(init.body).event_name)));
});

test('CAPI relay: sem consentimento (awaiting-consent) nunca chama fetch', () => {
  const { win, fetchCalls } = fakeWin();
  initMetaPixel(win);
  assert.equal(fetchCalls.length, 0);
});

test('initMetaPixel: sem window/document é no-op (prerender/teste)', () => {
  assert.equal(initMetaPixel(), 'unavailable');
  assert.equal(trackMetaViewContent('/menu'), false);
  assert.equal(onWhatsAppClick('reserva'), false);
});
