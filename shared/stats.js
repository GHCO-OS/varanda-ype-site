// Estatísticas agregadas e anônimas do Varanda Ypê — shared/stats.js.
//
// O QUE É: contagem de visitas por página e de decisões do banner de
// cookies, sem identificar ninguém. LGPD, art. 12: dado anonimizado não é
// dado pessoal — e aqui nem chega a existir dado pessoal: o payload só
// carrega { kind, decision?, page } e a cidade aproximada é lida no
// servidor a partir do cabeçalho do Cloudflare (cf-ipcity), sem IP,
// sem user agent, sem cookie e sem identificador. Nada é guardado em
// banco: o endpoint /api/stats só registra uma linha agregada no log do
// Cloudflare, de onde o dono do site conta os totais por dia/página/cidade.
//
// O QUE NÃO É: não é rastreamento da Meta nem do Google. Nenhum evento
// daqui vai para fbq, gtag ou GTM, com ou sem consentimento. A decisão
// de cookies do visitante é contada de forma agregada (aceitou tudo /
// só o necessário / personalizou) justamente para medir a taxa de aceite
// do banner SEM medir quem recusou com identificador — o evento
// consent_reject do dataLayer nem chega ao GA4 quando a análise está
// negada, então ele não serve de denominador.
//
// Uso no cliente: sendConsentDecision() dentro de decide() no banner e
// sendPageviewAggregate() uma vez por sessão no MarketingTracker. Tudo
// fire-and-forget (sendBeacon); se falhar, o site segue normal.

export const STATS_ENDPOINT = '/api/stats';

export const STATS_KINDS = Object.freeze(['consent_decision', 'pageview']);
export const STATS_DECISIONS = Object.freeze(['all', 'necessary', 'custom']);

const PAGE_PATTERN = /^\/[A-Za-z0-9\-._~/%]*$/;

/** Normaliza o caminho da página: sem query, sem hash, no máximo 128 caracteres. */
export function normalizeStatsPage(page) {
  if (typeof page !== 'string') return null;
  const clean = page.split(/[?#]/)[0].trim();
  if (!clean.startsWith('/')) return null;
  if (clean.length > 128 || !PAGE_PATTERN.test(clean)) return null;
  return clean;
}

/**
 * Valida um payload de estatísticas. Devolve o payload normalizado ou null.
 * Qualquer chave fora da allowlist invalida o payload — é a defesa contra
 * alguém tentar contrabandear identificadores (CEP, e-mail, IP, id).
 */
export function validateStatsPayload(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const keys = Object.keys(input);
  if (keys.some((key) => !['kind', 'decision', 'page'].includes(key))) return null;
  if (!STATS_KINDS.includes(input.kind)) return null;
  const page = normalizeStatsPage(input.page);
  if (!page) return null;
  if (input.kind === 'consent_decision') {
    if (!STATS_DECISIONS.includes(input.decision)) return null;
    return { kind: 'consent_decision', decision: input.decision, page };
  }
  if ('decision' in input) return null;
  return { kind: 'pageview', page };
}

/** Mapeia o consentimento salvo (vy_consent_v2) para a decisão agregada. */
export function statsPayloadForConsent(saved, page) {
  if (!saved || typeof saved !== 'object') return null;
  const analytics = saved.analytics === true;
  const advertising = saved.advertising === true;
  const personalization = saved.personalization === true;
  const decision = analytics && advertising && personalization
    ? 'all'
    : !analytics && !advertising && !personalization
      ? 'necessary'
      : 'custom';
  return validateStatsPayload({ kind: 'consent_decision', decision, page });
}

const PAGEVIEW_SENT_KEY = 'vy_stats_pv';

/**
 * Verdadeiro uma única vez por sessão de navegação (sessionStorage).
 * Não é um identificador: o valor nunca sai do navegador.
 */
export function shouldSendPageviewAggregate(win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  if (!w) return false;
  try {
    if (w.sessionStorage?.getItem(PAGEVIEW_SENT_KEY)) return false;
    w.sessionStorage?.setItem(PAGEVIEW_SENT_KEY, '1');
    return true;
  } catch {
    return true;
  }
}

function sendStatsPayload(payload, win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  if (!w || !payload) return false;
  try {
    const body = JSON.stringify(payload);
    if (typeof w.navigator?.sendBeacon === 'function') {
      return w.navigator.sendBeacon(STATS_ENDPOINT, new Blob([body], { type: 'application/json' }));
    }
    if (typeof w.fetch === 'function') {
      w.fetch(STATS_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
      return true;
    }
  } catch {
    /* Estatística é opcional: falhar aqui nunca pode quebrar o site. */
  }
  return false;
}

/** Conta a decisão do banner de cookies, de forma agregada e anônima. */
export function sendConsentDecision(saved, win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  const page = w?.location?.pathname || '/';
  return sendStatsPayload(statsPayloadForConsent(saved, page), w);
}

/** Conta uma visita por página, uma vez por sessão, de forma agregada e anônima. */
export function sendPageviewAggregate(win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  if (!shouldSendPageviewAggregate(w)) return false;
  const page = w?.location?.pathname || '/';
  return sendStatsPayload(validateStatsPayload({ kind: 'pageview', page }), w);
}
