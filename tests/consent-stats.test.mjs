import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeStatsPage,
  statsPayloadForConsent,
  validateStatsPayload,
  shouldSendPageviewAggregate,
  sendConsentDecision,
} from '../shared/stats.js';

function fakeWindow() {
  const store = new Map();
  return {
    location: { pathname: '/menu/' },
    navigator: { sendBeacon: () => true },
    sessionStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => { store.set(key, value); },
    },
  };
}

describe('normalizeStatsPage', () => {
  it('aceita caminho simples e remove query/hash', () => {
    assert.equal(normalizeStatsPage('/menu/?utm_source=instagram#topo'), '/menu/');
    assert.equal(normalizeStatsPage('/'), '/');
  });
  it('rejeita caminho sem barra inicial, muito longo ou com caracteres estranhos', () => {
    assert.equal(normalizeStatsPage('menu'), null);
    assert.equal(normalizeStatsPage('/' + 'a'.repeat(200)), null);
    assert.equal(normalizeStatsPage('/menu<script>'), null);
    assert.equal(normalizeStatsPage(null), null);
  });
});

describe('validateStatsPayload', () => {
  it('aceita decisão de consentimento e pageview válidos', () => {
    assert.deepEqual(
      validateStatsPayload({ kind: 'consent_decision', decision: 'all', page: '/' }),
      { kind: 'consent_decision', decision: 'all', page: '/' },
    );
    assert.deepEqual(
      validateStatsPayload({ kind: 'pageview', page: '/delivery/' }),
      { kind: 'pageview', page: '/delivery/' },
    );
  });
  it('rejeita qualquer chave fora da allowlist — nenhum identificador passa', () => {
    for (const extra of [{ cep: '13033010' }, { email: 'a@b.com' }, { ip: '1.2.3.4' }, { visitor_id: 'x' }, { fbp: 'fb.1.x' }]) {
      assert.equal(validateStatsPayload({ kind: 'pageview', page: '/', ...extra }), null);
    }
    assert.equal(validateStatsPayload({ kind: 'pageview', page: '/', decision: 'all' }), null);
    assert.equal(validateStatsPayload({ kind: 'consent_decision', decision: 'maybe', page: '/' }), null);
    assert.equal(validateStatsPayload({ kind: 'purchase', page: '/' }), null);
    assert.equal(validateStatsPayload(null), null);
    assert.equal(validateStatsPayload([]), null);
  });
});

describe('statsPayloadForConsent', () => {
  it('mapeia tudo aceito, só o necessário e personalizado', () => {
    assert.equal(statsPayloadForConsent({ analytics: true, advertising: true, personalization: true }, '/').decision, 'all');
    assert.equal(statsPayloadForConsent({ analytics: false, advertising: false, personalization: false }, '/').decision, 'necessary');
    assert.equal(statsPayloadForConsent({ analytics: true, advertising: false, personalization: false }, '/').decision, 'custom');
    assert.equal(statsPayloadForConsent(null, '/'), null);
  });
});

describe('shouldSendPageviewAggregate', () => {
  it('envia só uma vez por sessão e nunca quebra sem storage', () => {
    const win = fakeWindow();
    assert.equal(shouldSendPageviewAggregate(win), true);
    assert.equal(shouldSendPageviewAggregate(win), false);
    assert.equal(shouldSendPageviewAggregate({}), true);
    assert.equal(shouldSendPageviewAggregate(null), false);
  });
});

describe('sendConsentDecision', () => {
  it('envia por beacon sem lançar erro e sem identificador', async () => {
    const calls = [];
    const win = fakeWindow();
    win.navigator.sendBeacon = (url, body) => { calls.push([url, body]); return true; };
    assert.equal(sendConsentDecision({ analytics: true, advertising: true, personalization: true }, win), true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], '/api/stats');
    const raw = typeof calls[0][1].text === 'function' ? await calls[0][1].text() : calls[0][1].toString();
    const sent = JSON.parse(raw);
    assert.deepEqual(Object.keys(sent).sort(), ['decision', 'kind', 'page']);
    assert.equal(sendConsentDecision(null, win), false);
  });
});
