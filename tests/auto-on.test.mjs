import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultConsent,
  hasSeenTrackingNotice,
  isTrackingOptedOut,
  markTrackingNoticeSeen,
  readConsent,
  saveConsent,
  setTrackingOptOut,
  TRACKING_COOKIES,
} from '../src/marketing/consent.js';
import { hasAnalyticsConsent, initClarity } from '../shared/clarity.js';
import { mountConsentBanner } from '../src/marketing/consent-banner.js';

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    has: (key) => values.has(key),
  };
}

function cookieJar(initial = {}) {
  const jar = new Map(Object.entries(initial));
  return {
    get cookie() { return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; '); },
    set cookie(raw) {
      const [pair] = String(raw).split(';');
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      const maxAge = /Max-Age=(\d+)/.exec(raw)?.[1];
      if (maxAge === '0' || value === '') jar.delete(name);
      else jar.set(name, value);
    },
    has: (name) => jar.has(name),
    get: (name) => jar.get(name),
  };
}

function fakeWin({ consent = null, optout = false, cookies = {}, gtag = true } = {}) {
  const local = storage();
  if (consent) local.setItem('vy_consent_v2', JSON.stringify(consent));
  if (optout) local.setItem('vy_tracking_optout', '1');
  const doc = cookieJar(cookies);
  const gtagCalls = [];
  const fbqCalls = [];
  const clarityCalls = [];
  const events = [];
  const listeners = {};
  const win = {
    localStorage: local,
    sessionStorage: storage(),
    document: doc,
    dataLayer: [],
    addEventListener: (type, fn) => { listeners[type] = fn; },
    dispatchEvent: (event) => { events.push(event); },
    fbq: (...args) => { fbqCalls.push(args); },
    clarity: (...args) => { clarityCalls.push(args); },
  };
  if (gtag) win.gtag = (...args) => { gtagCalls.push(args); };
  return { win, local, doc, gtagCalls, fbqCalls, clarityCalls, events, fireConsent: (detail) => listeners['vy:consent']?.({ detail }) };
}

// --- consent.js: auto-on por padrão ---

test('auto-on: default e readConsent sem escolha retornam tudo ligado', () => {
  assert.deepEqual({ ...defaultConsent }, { necessary: true, analytics: true, advertising: true, personalization: true });
  assert.deepEqual(readConsent(fakeWin().win), { necessary: true, analytics: true, advertising: true, personalization: true });
});

test('readConsent respeita escolha explícita antiga de rejeitar tudo', () => {
  const { win } = fakeWin({ consent: { version: 2, analytics: false, advertising: false, personalization: false } });
  assert.deepEqual(readConsent(win), { necessary: true, analytics: false, advertising: false, personalization: false });
});

test('setTrackingOptOut(true): desliga tudo, grava a flag e apaga os cookies de rastreamento', () => {
  const seeded = Object.fromEntries(TRACKING_COOKIES.map((name) => [name, 'x']));
  const { win, local, doc, gtagCalls, fbqCalls, clarityCalls, events } = fakeWin({ cookies: seeded });
  const saved = setTrackingOptOut(true, win);
  assert.deepEqual(saved, { necessary: true, analytics: false, advertising: false, personalization: false });
  assert.equal(isTrackingOptedOut(win), true);
  assert.equal(local.getItem('vy_tracking_optout'), '1');
  assert.equal(doc.get('vy_tracking_optout'), '1');
  for (const name of TRACKING_COOKIES) assert.equal(doc.has(name), false, `cookie ${name} deveria ter sido apagado`);
  assert.ok(gtagCalls.some(([cmd, scope, value]) => cmd === 'consent' && scope === 'update' && value.analytics_storage === 'denied' && value.ad_storage === 'denied'));
  assert.ok(fbqCalls.some(([cmd, value]) => cmd === 'consent' && value === 'revoke'));
  assert.ok(clarityCalls.some(([cmd, value]) => cmd === 'consent' && value === false));
  assert.ok(events.some((event) => event.type === 'vy:consent' && event.detail.advertising === false));
  assert.deepEqual(readConsent(win), { necessary: true, analytics: false, advertising: false, personalization: false });
});

test('setTrackingOptOut(false): volta a ligar e remove a flag (GA volta a granted)', () => {
  const { win, local, doc, gtagCalls } = fakeWin({ optout: true, cookies: { vy_tracking_optout: '1' } });
  assert.equal(isTrackingOptedOut(win), true);
  const saved = setTrackingOptOut(false, win);
  assert.deepEqual(saved, { necessary: true, analytics: true, advertising: true, personalization: true });
  assert.equal(isTrackingOptedOut(win), false);
  assert.equal(local.has('vy_tracking_optout'), false);
  assert.equal(doc.has('vy_tracking_optout'), false);
  assert.ok(gtagCalls.some(([, , value]) => value.analytics_storage === 'granted' && value.ad_storage === 'granted'));
});

test('isTrackingOptedOut: vale por cookie mesmo sem localStorage', () => {
  const { win } = fakeWin({ cookies: { vy_tracking_optout: '1' } });
  assert.equal(isTrackingOptedOut(win), true);
});

test('saveConsent: "só o essencial" grava o opt-out; "aceitar tudo" o remove', () => {
  const { win, local, doc } = fakeWin();
  saveConsent({ analytics: false, advertising: false, personalization: false }, win);
  assert.equal(isTrackingOptedOut(win), true);
  assert.equal(doc.get('vy_tracking_optout'), '1');
  saveConsent({ analytics: true, advertising: true, personalization: true }, win);
  assert.equal(isTrackingOptedOut(win), false);
  assert.equal(local.has('vy_tracking_optout'), false);
  assert.equal(doc.has('vy_tracking_optout'), false);
});

test('aviso de rastreamento: visto uma vez, não reaparece', () => {
  const { win } = fakeWin();
  assert.equal(hasSeenTrackingNotice(win), false);
  markTrackingNoticeSeen(win);
  assert.equal(hasSeenTrackingNotice(win), true);
});

// --- clarity.js: auto-on, opt-out pausa ---

function clarityWin({ optout = false } = {}) {
  const local = storage();
  if (optout) local.setItem('vy_tracking_optout', '1');
  let createdScripts = 0;
  const listeners = {};
  const clarityQueue = [];
  const win = {
    localStorage: local,
    sessionStorage: storage(),
    location: { pathname: '/', href: 'https://varandaype.com/' },
    document: {
      cookie: '',
      createElement: () => { createdScripts += 1; return {}; },
      getElementsByTagName: () => [{ parentNode: { insertBefore() {} } }],
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    dispatchEvent: () => {},
  };
  return { win, listeners, clarityQueue, createdScripts: () => createdScripts, installClarityStub: () => { win.clarity = (...args) => { clarityQueue.push(args); }; } };
}

test('Clarity: sem escolha inicializa no load (auto-on)', () => {
  const { win } = clarityWin();
  assert.equal(hasAnalyticsConsent(win), true);
  assert.equal(initClarity(win), 'initialized');
  assert.equal(initClarity(win), 'already-initialized');
});

test('Clarity: com opt-out não carrega o script', () => {
  const ctx = clarityWin({ optout: true });
  assert.equal(hasAnalyticsConsent(ctx.win), false);
  assert.equal(initClarity(ctx.win), 'opted-out');
  assert.equal(ctx.createdScripts(), 0);
});

test('Clarity: opt-out em tempo de execução pausa a coleta', () => {
  const ctx = clarityWin();
  assert.equal(initClarity(ctx.win), 'initialized');
  ctx.installClarityStub();
  ctx.listeners['vy:consent']?.({ detail: { analytics: false, advertising: false, personalization: false } });
  assert.ok(ctx.clarityQueue.some(([cmd, value]) => cmd === 'consent' && value === false));
});

// --- consent-banner.js: aviso, não trava ---

function bannerWin({ seen = false, optout = false } = {}) {
  const local = storage();
  if (seen) local.setItem('vy_tracking_notice_seen', '1');
  if (optout) local.setItem('vy_tracking_optout', '1');
  const buttons = [];
  const banner = {
    className: '',
    innerHTML: '',
    setAttribute() {},
    querySelectorAll: () => buttons,
    remove() { banner.removed = true; },
    removed: false,
  };
  for (const action of ['optout', 'dismiss']) {
    const button = { dataset: { vyConsent: action }, handlers: {}, addEventListener: (type, fn) => { button.handlers[type] = fn; } };
    buttons.push(button);
  }
  const win = {
    localStorage: local,
    sessionStorage: storage(),
    document: {
      cookie: optout ? 'vy_tracking_optout=1' : '',
      getElementById: () => null,
      createElement: (tag) => (tag === 'style' ? { id: '', textContent: '' } : banner),
      head: { appendChild() {} },
      body: { appendChild: (el) => { win._mounted = el; } },
    },
    dataLayer: [],
    addEventListener: () => {},
    dispatchEvent: () => {},
    fbq: () => {},
    clarity: () => {},
  };
  return { win, banner, buttons, click: (index) => buttons[index].handlers.click() };
}

test('banner de aviso: aparece na primeira visita, com os dois botões', () => {
  const { win, banner } = bannerWin();
  const shown = mountConsentBanner(win);
  assert.equal(shown, banner);
  assert.match(banner.innerHTML, /Ao continuar navegando/);
  assert.match(banner.innerHTML, /Não quero ser rastreado/);
  assert.match(banner.innerHTML, /Entendi/);
  assert.match(banner.innerHTML, /\/privacidade\//);
});

test('banner de aviso: não aparece depois de visto nem com opt-out', () => {
  assert.equal(mountConsentBanner(bannerWin({ seen: true }).win), null);
  assert.equal(mountConsentBanner(bannerWin({ optout: true }).win), null);
});

test('banner de aviso: "Entendi" dispensa e grava que foi visto', () => {
  const ctx = bannerWin();
  mountConsentBanner(ctx.win);
  ctx.click(1); // Entendi
  assert.equal(ctx.banner.removed, true);
  assert.equal(hasSeenTrackingNotice(ctx.win), true);
  assert.equal(isTrackingOptedOut(ctx.win), false);
});

test('banner de aviso: "Não quero ser rastreado" aplica o opt-out imediato', () => {
  const ctx = bannerWin();
  mountConsentBanner(ctx.win);
  ctx.click(0); // Não quero ser rastreado
  assert.equal(ctx.banner.removed, true);
  assert.equal(isTrackingOptedOut(ctx.win), true);
  assert.equal(hasSeenTrackingNotice(ctx.win), true);
});
