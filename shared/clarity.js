// Microsoft Clarity — gravação de sessão e mapas de calor.
//
// Mesmo fluxo de consentimento do Meta Pixel (shared/meta-pixel.js): só
// inicializa após o visitante aceitar (vy_consent_v2.analytics, o mesmo
// banner de cookies LGPD). Sem consentimento, fica esperando o evento de
// consentimento (vy:consent / vy:consent-changed) e nunca carrega o script.
//
// Node-safe: tudo que toca window/document é guardado, para o prerender
// (renderToString) e os testes (node:test) não quebrarem.

export const CLARITY_PROJECT_ID = 'zpo0zutnpr';

function getWin(win) {
  if (win) return win;
  if (typeof window !== 'undefined') return window;
  return null;
}

function readStorage(win, key) {
  try {
    return win?.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Verdadeiro somente quando o visitante aceitou análise (LGPD). */
export function hasAnalyticsConsent(win) {
  const w = getWin(win);
  if (!w) return false;
  try {
    const stored = JSON.parse(readStorage(w, 'vy_consent_v2'));
    if (stored && stored.version === 2) return stored.analytics === true;
  } catch {
    /* Cai para o legado abaixo. */
  }
  return readStorage(w, 'vy_consent') === 'granted';
}

function clarityAlreadyInitialized(win) {
  return win.__vyClarityId === CLARITY_PROJECT_ID || typeof win.clarity === 'function';
}

function loadClarityScript(win) {
  try {
    const doc = win.document;
    if (!doc || typeof doc.createElement !== 'function') return;
    (function (c, l, a, r, i, t, y) {
      if (c[a]) return;
      c[a] = function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r);
      t.async = 1;
      t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0];
      y.parentNode.insertBefore(t, y);
    })(win, doc, 'clarity', 'script', CLARITY_PROJECT_ID);
  } catch {
    /* Sem documento (prerender/teste): não há o que carregar. */
  }
}

function bindConsentListeners(win) {
  if (win.__vyClarityConsentBound) return;
  win.__vyClarityConsentBound = true;
  const onConsent = (event) => {
    const detail = event?.detail;
    const granted = detail ? detail.analytics === true : hasAnalyticsConsent(win);
    if (granted) initClarity(win);
  };
  win.addEventListener('vy:consent', onConsent);
  win.addEventListener('vy:consent-changed', onConsent);
}

/**
 * Inicializa o Clarity quando há consentimento de análise.
 * Retorna 'initialized' | 'already-initialized' | 'awaiting-consent' |
 * 'unavailable' (sem window/document: prerender, testes, SSR).
 */
export function initClarity(win) {
  const w = getWin(win);
  if (!w || !w.document) return 'unavailable';
  if (clarityAlreadyInitialized(w)) {
    w.__vyClarityId = CLARITY_PROJECT_ID;
    return 'already-initialized';
  }
  if (!hasAnalyticsConsent(w)) {
    bindConsentListeners(w);
    return 'awaiting-consent';
  }
  loadClarityScript(w);
  w.__vyClarityId = CLARITY_PROJECT_ID;
  bindConsentListeners(w);
  return 'initialized';
}
