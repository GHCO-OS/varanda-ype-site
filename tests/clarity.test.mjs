// Testes do Microsoft Clarity (shared/clarity.js).
//
// Garantem o comportamento LGPD do módulo: sem Project ID ou sem
// consentimento de analytics, nada é carregado; nenhum dado pessoal
// (e-mail, telefone, nome, CEP) é enviado; eventos e tags só existem
// depois do init. Node-safe: tudo roda com window/document falsos.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLARITY_EVENTS,
  getClarityProjectId,
  hasAnalyticsConsent,
  initClarity,
  maskSensitiveInputs,
  setClarityPageTag,
  trackClarityEvent,
} from '../shared/clarity.js';

const PROJECT_ID = 'test-project-id';

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function makeDocument() {
  const handlers = {};
  const doc = {
    addEventListener: (type, fn) => {
      handlers[type] = handlers[type] || [];
      handlers[type].push(fn);
    },
    querySelectorAll: () => [],
    __handlers: handlers,
    __emit: (type, event) => {
      for (const fn of handlers[type] || []) fn(event);
    },
  };
  return doc;
}

function makeWindow({ consent, pathname = '/menu/' } = {}) {
  const storage = makeStorage();
  if (consent) storage.setItem('vy_consent_v2', JSON.stringify({ version: 2, ...consent }));
  const listeners = {};
  const win = {
    localStorage: storage,
    document: makeDocument(),
    location: { pathname },
    history: {
      pushState: function (...args) {
        win.location.pathname = args[2] || win.location.pathname;
      },
      replaceState: function (...args) {
        win.location.pathname = args[2] || win.location.pathname;
      },
    },
    addEventListener: (type, fn) => {
      listeners[type] = listeners[type] || [];
      listeners[type].push(fn);
    },
    __listeners: listeners,
    __emit: (type, event) => {
      for (const fn of listeners[type] || []) fn(event);
    },
    __vyClarityProjectId: PROJECT_ID,
  };
  return win;
}

function makeClarityApi() {
  const calls = { init: [], consent: [], setTag: [], event: [] };
  const api = {
    init: (id) => calls.init.push(id),
    consent: (value) => calls.consent.push(value),
    setTag: (key, value) => calls.setTag.push([key, value]),
    event: (name) => calls.event.push(name),
    __calls: calls,
  };
  return api;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('sem Project ID não inicializa e não carrega nada', async () => {
  const win = makeWindow({ consent: { analytics: true, advertising: true } });
  delete win.__vyClarityProjectId;
  const api = makeClarityApi();
  const status = await initClarity(win, { clarity: api });
  assert.equal(status, 'no-project-id');
  assert.deepEqual(api.__calls.init, []);
});

test('sem window/document retorna unavailable sem lançar', async () => {
  const api = makeClarityApi();
  assert.equal(await initClarity(undefined, { clarity: api, projectId: PROJECT_ID }), 'unavailable');
  assert.deepEqual(api.__calls.init, []);
});

test('sem consentimento de analytics aguarda e não inicializa', async () => {
  const win = makeWindow({ consent: { analytics: false, advertising: false } });
  const api = makeClarityApi();
  const status = await initClarity(win, { clarity: api });
  assert.equal(status, 'awaiting-consent');
  assert.deepEqual(api.__calls.init, []);
  assert.equal(trackClarityEvent(win, CLARITY_EVENTS.whatsapp), false);
});

test('ao aceitar analytics depois, inicializa pelo evento de consentimento', async () => {
  const win = makeWindow({ consent: { analytics: false, advertising: false } });
  const api = makeClarityApi();
  assert.equal(await initClarity(win, { clarity: api }), 'awaiting-consent');
  win.__emit('vy:consent-changed', { detail: { analytics: true, advertising: true } });
  await tick();
  assert.deepEqual(api.__calls.init, [PROJECT_ID]);
  assert.deepEqual(api.__calls.consent, [true]);
  assert.deepEqual(api.__calls.setTag, [['page', '/menu/']]);
});

test('com consentimento inicializa, marca a página e não re-inicializa', async () => {
  const win = makeWindow({ consent: { analytics: true, advertising: false } });
  const api = makeClarityApi();
  assert.equal(await initClarity(win, { clarity: api }), 'initialized');
  assert.equal(await initClarity(win, { clarity: api }), 'already-initialized');
  assert.equal(api.__calls.init.length, 1);
  assert.deepEqual(api.__calls.init, [PROJECT_ID]);
});

test('eventos só são enviados depois do init', async () => {
  const win = makeWindow({ consent: { analytics: true, advertising: true } });
  const api = makeClarityApi();
  assert.equal(trackClarityEvent(win, CLARITY_EVENTS.order), false);
  await initClarity(win, { clarity: api });
  assert.equal(trackClarityEvent(win, CLARITY_EVENTS.order), true);
  assert.deepEqual(api.__calls.event, [CLARITY_EVENTS.order]);
});

test('revogar analytics após o init chama consent(false)', async () => {
  const win = makeWindow({ consent: { analytics: true, advertising: true } });
  const api = makeClarityApi();
  await initClarity(win, { clarity: api });
  win.__emit('vy:consent-changed', { detail: { analytics: false, advertising: false } });
  await tick();
  assert.deepEqual(api.__calls.consent, [true, false]);
});

test('clique em WhatsApp vira evento Clarity após o init', async () => {
  const win = makeWindow({ consent: { analytics: true, advertising: true } });
  const api = makeClarityApi();
  await initClarity(win, { clarity: api });
  const anchor = { getAttribute: () => 'https://wa.me/551931991971?text=Oi' };
  const target = { closest: (selector) => (selector === 'a[href]' ? anchor : null) };
  win.document.__emit('click', { target });
  assert.deepEqual(api.__calls.event, [CLARITY_EVENTS.whatsapp]);
});

test('mudança de rota atualiza a tag de página', async () => {
  const win = makeWindow({ consent: { analytics: true, advertising: true }, pathname: '/' });
  const api = makeClarityApi();
  await initClarity(win, { clarity: api });
  assert.deepEqual(api.__calls.setTag, [['page', '/']]);
  win.history.pushState({}, '', '/delivery/');
  assert.deepEqual(api.__calls.setTag, [['page', '/'], ['page', '/delivery/']]);
});

test('setClarityPageTag antes do init não faz nada', () => {
  const win = makeWindow({ consent: { analytics: true, advertising: true } });
  assert.equal(setClarityPageTag(win), false);
});

test('hasAnalyticsConsent lê v2 e o legado', () => {
  const granted = makeWindow();
  granted.localStorage.setItem('vy_consent', 'granted');
  assert.equal(hasAnalyticsConsent(granted), true);

  const denied = makeWindow({ consent: { analytics: false, advertising: false } });
  assert.equal(hasAnalyticsConsent(denied), false);

  const empty = makeWindow();
  assert.equal(hasAnalyticsConsent(empty), false);
  assert.equal(hasAnalyticsConsent(undefined), false);
});

test('getClarityProjectId usa o injetado e ignora env ausente', () => {
  const win = makeWindow();
  assert.equal(getClarityProjectId(win), PROJECT_ID);
  delete win.__vyClarityProjectId;
  assert.equal(getClarityProjectId(win), '');
});

test('maskSensitiveInputs marca e-mail/telefone e ignora o resto', () => {
  const win = makeWindow({ consent: { analytics: true, advertising: true } });
  const tagged = [];
  const emailInput = {
    setAttribute: (key, value) => tagged.push(['email', key, value]),
    hasAttribute: () => false,
  };
  win.document.querySelectorAll = (selector) => (selector === 'input[type="email"]' ? [emailInput] : []);
  assert.equal(maskSensitiveInputs(win), 1);
  assert.deepEqual(tagged, [['email', 'data-clarity-mask', 'true']]);
  assert.equal(maskSensitiveInputs(undefined), 0);
});
