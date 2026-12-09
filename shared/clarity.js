// Microsoft Clarity — gravação de sessão e mapas de calor.
//
// Mesmo modelo do Meta Pixel (shared/meta-pixel.js): inicializa no
// carregamento da página (auto-on, decisão do dono do site em 09/12/2026,
// risco LGPD assumido), salvo opt-out do visitante (vy_tracking_optout,
// ver src/marketing/consent.js). Ao optar por sair, o Clarity é pausado
// com clarity('consent', false) e o script não é carregado.
//
// Node-safe: tudo que toca window/document é guardado, para o prerender
// (renderToString) e os testes (node:test) não quebrarem.

import { isTrackingOptedOut } from '../src/marketing/consent.js';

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

/** Verdadeiro salvo opt-out do visitante. Sem escolha registrada, o
 *  rastreamento já nasce ligado (auto-on, 09/12/2026); uma escolha
 *  explícita antiga de rejeitar análise continua sendo respeitada. */
export function hasAnalyticsConsent(win) {
  const w = getWin(win);
  if (!w) return false;
  if (isTrackingOptedOut(w)) return false;
  try {
    const stored = JSON.parse(readStorage(w, 'vy_consent_v2'));
    if (stored && stored.version === 2) return stored.analytics === true;
  } catch {
    /* Cai para o legado abaixo. */
  }
  if (readStorage(w, 'vy_consent') === 'denied') return false;
  return true;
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
    if (granted) {
      if (win.__vyClarityRevoked && typeof win.clarity === 'function') {
        try { win.clarity('consent', true); } catch { /* Segue para o init. */ }
        win.__vyClarityRevoked = false;
      }
      initClarity(win);
      return;
    }
    // Opt-out em tempo de execução: pausa a coleta do Clarity.
    if (typeof win.clarity === 'function') {
      try { win.clarity('consent', false); } catch { /* Nada a pausar. */ }
      win.__vyClarityRevoked = true;
    }
  };
  win.addEventListener('vy:consent', onConsent);
  win.addEventListener('vy:consent-changed', onConsent);
}

/**
 * Inicializa o Clarity no carregamento da página (auto-on, 09/12/2026),
 * salvo opt-out do visitante.
 * Retorna 'initialized' | 'already-initialized' | 'opted-out' |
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
    return 'opted-out';
  }
  loadClarityScript(w);
  w.__vyClarityId = CLARITY_PROJECT_ID;
  bindConsentListeners(w);
  return 'initialized';
}
