// Meta Pixel — Garcia & Co 2026 (dataset "Garcia & Co 2026").
//
// O site institucional não disparava nada para a Meta: o pixel só vivia no
// Brendi (pedido.brendi.com.br). Este módulo instala o MESMO pixel aqui, para
// as audiências de site (Visitantes/Menu/Natal/Delivery 30d) começarem a
// popular. Não crie outro pixel.
//
// Como funciona:
// - O loader oficial (stub fbq) vive no <head> de index.html, SEM init —
//   a inicialização acontece aqui, no carregamento da página (auto-on,
//   decisão do dono do site em 09/12/2026, risco LGPD assumido), salvo
//   opt-out do visitante (vy_tracking_optout, ver src/marketing/consent.js).
// - Se o GTM passar a carregar o pixel depois, a guarda abaixo detecta que
//   o ID já foi inicializado e não re-inicializa (sem PageView duplicado).
// - Cliques em WhatsApp (Lead), em canais de pedido (evento personalizado
//   InteressePedido) e em itens do cardápio (InteresseItem) são
//   capturados por UM listener delegado no documento — cobre também âncoras
//   sem onClick e links criados dinamicamente (ex.: WhatsApp da marmitaria).
//   Não espalhe chamadas fbq pelo código; use onWhatsAppClick/onOrderClick/onItemInterest.
// - InitiateCheckout e Purchase NÃO são disparados aqui: o Brendi já envia os
//   dois para o mesmo dataset quando o pedido começa de verdade. Usar o mesmo
//   nome aqui misturaria clique no site com checkout real (decisão de 07/12/2026).
// - Purchase NÃO é disparado aqui: a compra acontece no Brendi/iFood/99,
//   fora do site.
// - CAPI (functions/api/meta-capi.js, decisão de 09/12/2026): todo evento
//   acima também é reenviado pelo nosso próprio domínio (mesmo event_id,
//   para a Meta deduplicar), SOMENTE para PageView/ViewContent/Lead/
//   InteressePedido/InteresseItem — nunca para InitiateCheckout/Purchase,
//   que continuam exclusivos do CAPI do Brendi, no mesmo dataset. Isso
//   recupera o evento quando um bloqueador de anúncios, o ITP do iOS ou a
//   prevenção de rastreamento do Edge impede fbevents.js de rodar; o relay
//   e o pixel do navegador só disparam quando não há opt-out (checado nos
//   dois lados: aqui e em functions/lib/meta-capi.js).
//
// Node-safe: tudo que toca window/document é guardado, para os testes
// (node:test) e o prerender (renderToString) não quebrarem.

import { CAPI_EVENT_NAMES } from './meta-capi-event.js';
import { isTrackingOptedOut } from '../src/marketing/consent.js';

export const META_PIXEL_ID = '1385099743118536';
export const META_PIXEL_SCRIPT_URL = 'https://connect.facebook.net/en_US/fbevents.js';
export const META_PIXEL_NO_SCRIPT_URL =
  `https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`;
export const META_CAPI_ENDPOINT = '/api/meta-capi';

const DEDUPE_WINDOW_MS = 1500;

const INTENT_LABELS = {
  reserva: 'Reserva de mesa',
  pedido: 'Pedido',
  natal: 'Ceia de Natal',
  empresa: 'Pedido para empresa',
  rotisseria: 'Rotisseria',
  marmitas: 'Marmitas',
  'happy-hour': 'Happy hour',
  delivery: 'Delivery',
  contato: 'Contato',
};

const ORDER_PROVIDERS = [
  { match: 'brendi', provider: 'Brendi', channel: 'brendi' },
  { match: 'ifood', provider: 'iFood', channel: 'ifood' },
  { match: '99app', provider: '99Food', channel: '99food' },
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

/** Verdadeiro salvo opt-out do visitante. Sem escolha registrada, o
 *  rastreamento já nasce ligado (auto-on, 09/12/2026); uma escolha
 *  explícita antiga de rejeitar publicidade continua sendo respeitada. */
export function hasAdvertisingConsent(win) {
  const w = getWin(win);
  if (!w) return false;
  if (isTrackingOptedOut(w)) return false;
  try {
    const stored = JSON.parse(readStorage(w, 'vy_consent_v2'));
    if (stored && stored.version === 2) return stored.advertising === true;
  } catch {
    /* Cai para o legado abaixo. */
  }
  if (readStorage(w, 'vy_consent') === 'denied') return false;
  return true;
}

/** Categoria Meta (content_category) a partir da rota. */
export function routeCategory(route) {
  const clean = String(route || '/').replace(/\/$/, '') || '/';
  const segment = clean.split('/').filter(Boolean)[0] || '';
  const known = {
    '': 'home',
    menu: 'menu',
    delivery: 'delivery',
    pedir: 'delivery',
    natal: 'natal',
    marmitaria: 'marmitaria',
    rotisseria: 'rotisseria',
    'happy-hour': 'happy-hour',
    horarios: 'horarios',
    empresa: 'empresa',
    'trabalhe-conosco': 'empresa',
    'chef-elisangela': 'chef-elisangela',
    privacidade: 'site',
    cookies: 'site',
  };
  if (segment in known) return known[segment];
  // Páginas de produto/descoberta (pratos-executivos-campinas, etc.) são
  // variações do cardápio; rotas internas de delivery caem no 1º segmento.
  return clean.split('/').filter(Boolean).length === 1 ? 'menu' : segment;
}

/** Intenção do clique no WhatsApp, a partir do href, do texto e da rota. */
export function inferWhatsAppIntent(href, label, route) {
  const text = `${href || ''} ${label || ''}`.toLowerCase();
  try {
    const params = new URL(href || '', 'https://varandaype.com').searchParams.get('text');
    if (params) return inferWhatsAppIntent(decodeURIComponent(params), '', route);
  } catch {
    /* href relativo ou inválido: segue com o texto cru. */
  }
  if (/reserv/.test(text)) return 'reserva';
  if (/empresa/.test(text)) return 'empresa';
  if (/natal|ceia/.test(text)) return 'natal';
  if (/marmita/.test(text)) return 'marmitas';
  if (/rotisseria|frango assado/.test(text)) return 'rotisseria';
  if (/happy/.test(text)) return 'happy-hour';
  if (/pedido|pedir|card[aá]pio/.test(text)) return 'pedido';
  const segment = String(route || '').split('/').filter(Boolean)[0] || '';
  if (segment === 'natal') return 'natal';
  if (segment === 'rotisseria') return 'rotisseria';
  if (segment === 'empresa') return 'empresa';
  if (segment === 'marmitaria') return 'marmitas';
  if (segment === 'delivery' || segment === 'menu' || segment === 'pedir') return 'pedido';
  return 'contato';
}

/** Canal de pedido a partir da URL de destino; null quando não é pedido. */
export function inferOrderProvider(href) {
  if (!href) return null;
  const lower = String(href).toLowerCase();
  const found = ORDER_PROVIDERS.find(({ match }) => lower.includes(match));
  return found ? { provider: found.provider, channel: found.channel } : null;
}

function pixelAlreadyInitialized(win) {
  if (win.__vyMetaPixelId === META_PIXEL_ID) return true;
  try {
    const state = typeof win.fbq?.getState === 'function' ? win.fbq.getState() : null;
    const pixels = state?.pixels || state?.pixelIds || [];
    if (Array.isArray(pixels) && pixels.some((p) => (p?.id ?? p) === META_PIXEL_ID)) return true;
  } catch {
    /* getState indisponível nesta versão do fbq: segue com a flag local. */
  }
  return false;
}

function ensureFbqStub(win) {
  if (typeof win.fbq === 'function') return;
  // Loader oficial da Meta, sem init: a inicialização é feita em
  // initMetaPixel, no carregamento da página (auto-on, salvo opt-out).
  const fbqLoader = (f, b, e, v, n, t, s) => {
    if (f.fbq) return;
    n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    t = b.createElement(e);
    t.async = true;
    t.src = v;
    s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
  };
  try {
    fbqLoader(win, win.document, 'script', META_PIXEL_SCRIPT_URL);
  } catch {
    /* Sem documento (prerender/teste): o stub não pode ser criado. */
  }
}

function loadPixelScript(win) {
  try {
    const doc = win.document;
    if (!doc || typeof doc.querySelector !== 'function') return;
    if (doc.querySelector('script[src*="fbevents.js"]')) return;
    const script = doc.createElement('script');
    script.async = true;
    script.src = META_PIXEL_SCRIPT_URL;
    doc.head.appendChild(script);
  } catch {
    /* O stub do loader já injeta o script; falhar aqui não bloqueia nada. */
  }
}

function recentlyTracked(win, key) {
  const now = Date.now();
  win.__vyMetaPixelRecent = win.__vyMetaPixelRecent || {};
  const last = win.__vyMetaPixelRecent[key] || 0;
  if (now - last < DEDUPE_WINDOW_MS) return true;
  win.__vyMetaPixelRecent[key] = now;
  return false;
}

export const ORDER_INTEREST_EVENT = 'InteressePedido';
export const ITEM_INTEREST_EVENT = 'InteresseItem';

function randomEventId(win) {
  try {
    if (typeof win.crypto?.randomUUID === 'function') return win.crypto.randomUUID();
  } catch {
    /* Segue para o fallback abaixo. */
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Relay server-side (Meta CAPI) do mesmo evento, pelo nosso próprio domínio.
 * Não depende de fbevents.js ter carregado: continua funcionando mesmo
 * quando um bloqueador de anúncios, o ITP do iOS ou a prevenção de
 * rastreamento do Edge impedem o script da Meta de rodar no navegador.
 * O mesmo event_id vai para os dois lados, para a Meta deduplicar.
 */
function sendCapiEvent(win, eventName, customData, eventId) {
  if (!CAPI_EVENT_NAMES.includes(eventName)) return;
  try {
    if (typeof win.fetch !== 'function' || !win.location) return;
    win.fetch(META_CAPI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true,
      body: JSON.stringify({
        event_name: eventName,
        event_id: eventId,
        event_source_url: win.location.href,
        custom_data: customData || {},
      }),
    }).catch(() => {});
  } catch {
    /* Melhor esforço: uma falha aqui nunca deve travar a navegação. */
  }
}

function track(win, eventName, params, custom = false) {
  if (!win || win.__vyMetaPixelId !== META_PIXEL_ID) return false;
  // Opt-out em tempo de execução: nada sai — nem pelo navegador, nem pelo
  // relay CAPI (que também é bloqueado aqui, antes do fetch).
  if (isTrackingOptedOut(win)) return false;
  const eventId = randomEventId(win);
  sendCapiEvent(win, eventName, params, eventId);
  if (typeof win.fbq !== 'function') return false;
  try {
    win.fbq(custom ? 'trackCustom' : 'track', eventName, params, { eventID: eventId });
    return true;
  } catch {
    return false;
  }
}

/** Lead de WhatsApp. Deduplicado por 1,5 s (onClick + listener delegado). */
export function onWhatsAppClick(intent, location, win) {
  const w = getWin(win);
  if (!w) return false;
  const normalized = INTENT_LABELS[intent] ? intent : 'contato';
  if (recentlyTracked(w, `Lead:${normalized}:${location || ''}`)) return false;
  return track(w, 'Lead', {
    content_name: `WhatsApp — ${INTENT_LABELS[normalized]}`,
    content_category: 'whatsapp',
    value: 0,
    currency: 'BRL',
  });
}

/**
 * Interesse em pedir: clique em "Pedir" ou num canal externo (Brendi/iFood/99Food).
 * Evento personalizado (InteressePedido), não InitiateCheckout. Não atrasa a navegação.
 */
export function onOrderClick(provider, location, win, item) {
  const w = getWin(win);
  if (!w) return false;
  const channel = String(provider || 'delivery').slice(0, 64);
  const itemName = item ? String(item).slice(0, 100) : '';
  if (recentlyTracked(w, `${ORDER_INTEREST_EVENT}:${channel}:${itemName}:${location || ''}`)) return false;
  return track(w, ORDER_INTEREST_EVENT, {
    content_name: itemName || channel,
    content_category: 'pedido',
    canal: channel,
    origem: String(location || '').slice(0, 64),
    value: 0,
    currency: 'BRL',
  }, true);
}

/** Interesse num item do cardápio (clique no card/item, sem ir para um canal). */
export function onItemInterest(item, location, win) {
  const w = getWin(win);
  if (!w || !item) return false;
  const itemName = String(item).slice(0, 100);
  if (recentlyTracked(w, `${ITEM_INTEREST_EVENT}:${itemName}`)) return false;
  return track(w, ITEM_INTEREST_EVENT, {
    content_name: itemName,
    content_category: 'cardapio',
    origem: String(location || '').slice(0, 64),
  }, true);
}

/** ViewContent da rota atual (SPA). Deduplicado por rota consecutiva. */
export function trackMetaViewContent(route, win) {
  const w = getWin(win);
  if (!w) return false;
  const path = String(route || w.location?.pathname || '/');
  if (w.__vyMetaLastViewContent === path) return false;
  w.__vyMetaLastViewContent = path;
  return track(w, 'ViewContent', {
    content_name: path,
    content_category: routeCategory(path),
  });
}

function bindClickListeners(win) {
  if (!win.document || win.__vyMetaPixelListenersBound) return;
  win.__vyMetaPixelListenersBound = true;
  win.document.addEventListener('click', (event) => {
    const target = event?.target;
    const anchor = typeof target?.closest === 'function' ? target.closest('a[href]') : null;
    const route = win.location?.pathname || '/';
    if (!anchor) {
      const card = typeof target?.closest === 'function' ? target.closest('[data-item-name]') : null;
      if (card) onItemInterest(card.dataset?.itemName, route, win);
      return;
    }
    const href = anchor.getAttribute('href') || '';
    if (href.includes('wa.me')) {
      const intent = inferWhatsAppIntent(href, anchor.textContent || '', route);
      onWhatsAppClick(intent, anchor.dataset?.position || route, win);
      return;
    }
    const order = inferOrderProvider(href);
    if (order) {
      const item = anchor.dataset?.item || anchor.closest?.('[data-item-name]')?.dataset?.itemName || '';
      onOrderClick(order.provider, anchor.dataset?.position || route, win, item);
    }
  });
}

function bindConsentListeners(win) {
  if (win.__vyMetaPixelConsentBound) return;
  win.__vyMetaPixelConsentBound = true;
  const onConsent = (event) => {
    const detail = event?.detail;
    const granted = detail ? detail.advertising === true : hasAdvertisingConsent(win);
    if (granted) {
      if (win.__vyMetaPixelRevoked && typeof win.fbq === 'function') {
        try { win.fbq('consent', 'grant'); } catch { /* Segue para o init. */ }
        win.__vyMetaPixelRevoked = false;
      }
      initMetaPixel(win);
      return;
    }
    // Opt-out em tempo de execução: revoga o consentimento do pixel e
    // para de disparar (track() também trava por isTrackingOptedOut).
    if (win.__vyMetaPixelId === META_PIXEL_ID && typeof win.fbq === 'function') {
      try { win.fbq('consent', 'revoke'); } catch { /* Nada a revogar. */ }
      win.__vyMetaPixelRevoked = true;
    }
  };
  // setTrackingOptOut()/saveConsent() disparam 'vy:consent'; o banner do
  // App.jsx dispara 'vy:consent-changed'. Os dois chegam aqui.
  win.addEventListener('vy:consent', onConsent);
  win.addEventListener('vy:consent-changed', onConsent);
}

/**
 * Inicializa o pixel no carregamento da página (auto-on, 09/12/2026),
 * salvo opt-out do visitante. Retorna 'initialized' | 'already-initialized' |
 * 'opted-out' | 'unavailable' (sem window/document: prerender, testes, SSR).
 */
export function initMetaPixel(win) {
  const w = getWin(win);
  if (!w || !w.document) return 'unavailable';
  if (pixelAlreadyInitialized(w)) {
    w.__vyMetaPixelId = META_PIXEL_ID;
    bindClickListeners(w);
    trackMetaViewContent(w.location?.pathname || '/', w);
    return 'already-initialized';
  }
  if (!hasAdvertisingConsent(w)) {
    bindConsentListeners(w);
    return 'opted-out';
  }
  ensureFbqStub(w);
  loadPixelScript(w);
  const pageViewEventId = randomEventId(w);
  sendCapiEvent(w, 'PageView', {}, pageViewEventId);
  try {
    w.fbq('init', META_PIXEL_ID);
    w.fbq('track', 'PageView', {}, { eventID: pageViewEventId });
  } catch {
    return 'unavailable';
  }
  w.__vyMetaPixelId = META_PIXEL_ID;
  bindClickListeners(w);
  bindConsentListeners(w);
  trackMetaViewContent(w.location?.pathname || '/', w);
  return 'initialized';
}
