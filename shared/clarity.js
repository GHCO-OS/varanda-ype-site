// Microsoft Clarity — heatmaps e gravações de sessão (análise, não anúncios).
//
// O que é: a Clarity grava sessões anonimizadas e gera mapas de calor de
// cliques/rolagem, para entender onde o visitante trava no site. Não é
// publicidade: nada daqui alimenta audiências nem anúncios da Meta.
//
// LGPD — este módulo SÓ inicializa após consentimento de ANALYTICS
// (vy_consent_v2, o mesmo fluxo do banner de cookies; mesmo padrão do
// Pixel, que usa publicidade). Sem aceite de analytics, nada é carregado,
// nada é gravado e nenhuma chamada à Clarity acontece. Se o visitante
// revogar depois, chamamos Clarity.consent(false) para parar a gravação.
//
// Project ID: lido de import.meta.env.VITE_CLARITY_PROJECT_ID (variável de
// ambiente do Cloudflare Pages). NUNCA hardcode um ID aqui. Sem ID, o
// módulo é no-op: não faz nada, não quebra o site, não carrega script.
//
// Privacidade:
// - Clarity.identify NÃO é chamado: nenhuma sessão é ligada a e-mail,
//   telefone, nome ou CEP. (O vy_vid anonimizado do site nem existe mais
//   na main desde a reversão do Signals — e mesmo se existisse, não seria
//   usado aqui sem revisão.)
// - Campos sensíveis são mascarados: os inputs do formulário de emprego
//   (nome, WhatsApp, CPF, bairro) levam data-clarity-mask no JSX, e
//   maskSensitiveInputs() marca em tempo de execução os inputs de
//   e-mail/telefone/WhatsApp/CPF de qualquer página (ex.: o diálogo de
//   lead do /delivery/, cujo HTML é gerado).
// - Tags e eventos carregam só rota e tipo de clique — nenhum dado pessoal.
//
// Node-safe: tudo que toca window/document é guardado, para os testes
// (node:test) e o prerender não quebrarem. A importação do pacote é
// dinâmica e só acontece no navegador, com consentimento e Project ID.

import { inferOrderProvider } from './meta-pixel.js';

export const CLARITY_PROJECT_ID_ENV = 'VITE_CLARITY_PROJECT_ID';

/** Nome dos eventos personalizados enviados à Clarity. */
export const CLARITY_EVENTS = Object.freeze({
  whatsapp: 'whatsapp_click',
  order: 'order_click',
  menuItem: 'menu_item_view',
});

/** Seletores de inputs cujo conteúdo nunca pode aparecer numa gravação. */
export const SENSITIVE_INPUT_SELECTORS = [
  'input[type="email"]',
  'input[type="tel"]',
  'input[name="whatsapp"]',
  'input[name="email"]',
  'input[name="cpf"]',
  'input[name*="nome"]',
  'input[id^="job-"]',
];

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

/** Verdadeiro somente quando o visitante aceitou analytics (LGPD). */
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

/**
 * Project ID da Clarity. Em produção vem de import.meta.env (Vite, lido do
 * Cloudflare Pages em build). Testes podem injetar via
 * win.__vyClarityProjectId ou pelo parâmetro de initClarity.
 */
export function getClarityProjectId(win) {
  const w = getWin(win);
  if (w?.__vyClarityProjectId) return String(w.__vyClarityProjectId);
  try {
    return import.meta?.env?.[CLARITY_PROJECT_ID_ENV] || '';
  } catch {
    return '';
  }
}

/**
 * Marca inputs sensíveis com data-clarity-mask para a gravação não
 * capturar o que é digitado neles. Idempotente; não faz nada sem document.
 */
export function maskSensitiveInputs(win) {
  const w = getWin(win);
  const doc = w?.document;
  if (!doc || typeof doc.querySelectorAll !== 'function') return 0;
  let tagged = 0;
  for (const selector of SENSITIVE_INPUT_SELECTORS) {
    let nodes = [];
    try {
      nodes = doc.querySelectorAll(selector) || [];
    } catch {
      continue;
    }
    for (const node of nodes) {
      try {
        if (node && typeof node.setAttribute === 'function' && !node.hasAttribute?.('data-clarity-mask')) {
          node.setAttribute('data-clarity-mask', 'true');
          tagged += 1;
        }
      } catch {
        /* Um input problemático não bloqueia os demais. */
      }
    }
  }
  return tagged;
}

/** Atualiza a tag de página da sessão (rota atual, sem dado pessoal). */
export function setClarityPageTag(win) {
  const w = getWin(win);
  const api = w?.__vyClarityApi;
  if (!w || !api || typeof api.setTag !== 'function') return false;
  try {
    api.setTag('page', String(w.location?.pathname || '/').slice(0, 100));
    return true;
  } catch {
    return false;
  }
}

/** Envia um evento personalizado — só depois de inicializado. */
export function trackClarityEvent(win, name) {
  const w = getWin(win);
  const api = w?.__vyClarityApi;
  if (!w || !api || typeof api.event !== 'function') return false;
  if (!w.__vyClarityInitialized) return false;
  try {
    api.event(name);
    return true;
  } catch {
    return false;
  }
}

function bindClickListeners(win) {
  if (!win.document || win.__vyClarityListenersBound) return;
  win.__vyClarityListenersBound = true;
  win.document.addEventListener('click', (event) => {
    const target = event?.target;
    const anchor = typeof target?.closest === 'function' ? target.closest('a[href]') : null;
    if (anchor) {
      const href = anchor.getAttribute('href') || '';
      if (href.includes('wa.me')) {
        trackClarityEvent(win, CLARITY_EVENTS.whatsapp);
        return;
      }
      if (inferOrderProvider(href)) {
        trackClarityEvent(win, CLARITY_EVENTS.order);
        return;
      }
    }
    const card = typeof target?.closest === 'function' ? target.closest('[data-item-name]') : null;
    if (card) trackClarityEvent(win, CLARITY_EVENTS.menuItem);
  });
}

function bindRouteListeners(win) {
  if (win.__vyClarityRoutesBound) return;
  win.__vyClarityRoutesBound = true;
  const onRoute = () => setClarityPageTag(win);
  try {
    win.addEventListener?.('popstate', onRoute);
  } catch {
    /* Sem addEventListener (teste mínimo): segue sem observar rotas. */
  }
  for (const method of ['pushState', 'replaceState']) {
    try {
      const history = win.history;
      const original = history?.[method];
      if (typeof original !== 'function' || history[`__vyClarityWrapped_${method}`]) continue;
      history[`__vyClarityWrapped_${method}`] = true;
      history[method] = function (...args) {
        const result = original.apply(this, args);
        onRoute();
        return result;
      };
    } catch {
      /* history indisponível ou travado: segue sem observar rotas. */
    }
  }
}

function bindConsentListeners(win, start) {
  if (win.__vyClarityConsentBound) return;
  win.__vyClarityConsentBound = true;
  const onConsent = (event) => {
    const detail = event?.detail;
    const granted = detail ? detail.analytics === true : hasAnalyticsConsent(win);
    if (granted) {
      // O detalhe do evento é a fonte da verdade no instante do aceite:
      // saveConsent() grava o storage antes de disparar o evento, mas a
      // dica evita travar se a ordem se inverter em outro painel.
      start(win, true);
      return;
    }
    const api = win.__vyClarityApi;
    if (win.__vyClarityInitialized && api && typeof api.consent === 'function') {
      try {
        api.consent(false);
      } catch {
        /* Parar a gravação falhou: nada mais a fazer aqui. */
      }
    }
  };
  // saveConsent() dispara 'vy:consent'; o banner do App.jsx e o painel do
  // /delivery/ disparam 'vy:consent-changed'. Os dois chegam aqui.
  try {
    win.addEventListener('vy:consent', onConsent);
    win.addEventListener('vy:consent-changed', onConsent);
  } catch {
    /* Sem addEventListener: o init só acontece no carregamento. */
  }
}

async function loadClarityApi(deps) {
  if (deps?.clarity) return deps.clarity;
  const mod = await import('@microsoft/clarity');
  return mod?.default ?? mod;
}

/**
 * Inicializa a Clarity quando há Project ID e consentimento de analytics.
 * Retorna 'initialized' | 'already-initialized' | 'awaiting-consent' |
 * 'no-project-id' | 'unavailable' (sem window/document, sem pacote ou com
 * erro ao carregar — nunca lança exceção).
 *
 * deps (opcional, usado pelos testes): { clarity, projectId }.
 * opts (opcional): { consentGranted: true } — aceite recém-dado, vindo do
 * detalhe do evento de consentimento; dispensa reler o storage.
 */
export async function initClarity(win, deps, opts) {
  const w = getWin(win);
  if (!w || !w.document) return 'unavailable';
  if (w.__vyClarityInitialized) {
    bindClickListeners(w);
    bindRouteListeners(w);
    return 'already-initialized';
  }
  const projectId = deps?.projectId ?? getClarityProjectId(w);
  if (!projectId) return 'no-project-id';
  if (opts?.consentGranted !== true && !hasAnalyticsConsent(w)) {
    bindConsentListeners(w, (target, grantedHint) => {
      initClarity(target, deps, { consentGranted: grantedHint === true });
    });
    return 'awaiting-consent';
  }
  let api;
  try {
    api = await loadClarityApi(deps);
    api.init(projectId);
    api.consent(true);
  } catch {
    return 'unavailable';
  }
  w.__vyClarityApi = api;
  w.__vyClarityInitialized = true;
  maskSensitiveInputs(w);
  setClarityPageTag(w);
  bindClickListeners(w);
  bindRouteListeners(w);
  bindConsentListeners(w, (target, grantedHint) => {
    initClarity(target, deps, { consentGranted: grantedHint === true });
  });
  return 'initialized';
}
