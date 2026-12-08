// Varanda Signals — dataLayer central first-party.
//
// Um único ponto de entrada para todo evento do site. Cada evento passa
// por aqui e é enriquecido com o que já sabemos do visitante — bairro,
// cidade, prefixo de CEP, origem da geo, UTM first/last e visitor_id —
// e só então é enviado para cada destino, cada um com o seu gate de
// consentimento:
//
//   Meta Pixel (fbq)   -> só com consentimento de publicidade
//   GA4 / dataLayer    -> só com consentimento de analytics
//   POST /api/signals  -> só com consentimento de publicidade (é CAPI;
//                         o servidor devolve 204 sem o token ou sem
//                         consentimento, e o navegador segue só com Pixel)
//
// O CEP digitado é funcional e pode ser salvo localmente sem consentimento
// de publicidade; o ENVIO dele (só o prefixo de 5 dígitos, nunca o CEP
// completo) respeita o gate acima. Sem consentimento, o evento ainda pode
// ir para o dataLayer? Não — sem analytics, nem dataLayer. O clique e a
// navegação nunca são bloqueados por tracking.
//
// Dedupe: cada evento nasce com um event_id UUID v4. O mesmo event_id vai
// para o navegador (fbq) e para o servidor (/api/signals), então a Meta
// deduplica browser x CAPI. Eventos repetidos (clique duplo, scroll) são
// filtrados por chave + janela em memória.
//
// Node-safe: tudo que toca window/document é guardado (testes/prerender).

import { getGeo, getVisitorId, hasAnalyticsConsent, parseFirstPrice, slugify, withGeoWhatsApp } from './geo.js';
import { hasAdvertisingConsent, trackMetaEvent } from './meta-pixel.js';

export const META_DATASET_ID = '1385099743118536';

/** Eventos padrão Meta que o site dispara (fbq track). */
export const STANDARD_EVENTS = Object.freeze([
  'PageView',
  'ViewContent',
  'Lead',
  'InitiateCheckout',
  'Search',
  'AddToCart',
]);

/** Eventos customizados (fbq trackCustom). CheckDeliveryArea vai para a CAPI
 *  (dedupe pelo mesmo event_id); ScrollDepth/TimeOnPage não. */
export const CUSTOM_EVENTS = Object.freeze(['CheckDeliveryArea', 'ScrollDepth', 'TimeOnPage']);

/** Eventos que o /api/signals aceita encaminhar para a CAPI. */
export const CAPI_EVENTS = Object.freeze([
  'PageView',
  'ViewContent',
  'Lead',
  'InitiateCheckout',
  'CheckDeliveryArea',
  'Search',
  'AddToCart',
]);

const DEDUPE_WINDOW_MS = 1500;
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'];

function getWin(win) {
  if (win) return win;
  if (typeof window !== 'undefined') return window;
  return null;
}

export function newEventId(win) {
  const w = getWin(win);
  return w?.crypto?.randomUUID?.() ?? `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readCookie(win, name) {
  try {
    const match = String(win?.document?.cookie || '').match(
      new RegExp(`(?:^|;\\s*)${name}=([^;]*)`),
    );
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export function readMetaCookies(win) {
  const w = getWin(win);
  return { fbp: readCookie(w, '_fbp'), fbc: readCookie(w, '_fbc') };
}

/**
 * UTM first/last. Na primeira visita, grava first + last em `vy_utm_v1`;
 * nas seguintes, atualiza só last (quando a visita trouxer UTM). Sem UTM
 * na URL, devolve o que já estava salvo (ou null). fbclid/gclid entram
 * como first/last também, porque são o elo do clique pago com a sessão.
 */
export function captureAttribution(win) {
  const w = getWin(win);
  if (!w) return { first: null, last: null };
  let stored = null;
  try {
    stored = JSON.parse(w.localStorage?.getItem('vy_utm_v1') || 'null');
  } catch {
    stored = null;
  }
  const params = new URLSearchParams(w.location?.search || '');
  const current = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key);
    if (value) current[key] = value.slice(0, 256);
  }
  const next = {
    first: stored?.first || (Object.keys(current).length ? current : null),
    last: Object.keys(current).length ? current : stored?.last || null,
  };
  if (next.first || next.last) {
    try {
      w.localStorage?.setItem('vy_utm_v1', JSON.stringify(next));
    } catch {
      /* Atribuição é conveniência; falhar não bloqueia nada. */
    }
  }
  return next;
}

export function getAttribution(win) {
  const w = getWin(win);
  if (!w) return { first: null, last: null };
  try {
    const stored = JSON.parse(w.localStorage?.getItem('vy_utm_v1') || 'null');
    if (stored) return { first: stored.first || null, last: stored.last || null };
  } catch {
    /* Cai para a URL. */
  }
  return captureAttribution(w);
}

/** Parâmetros de geo/UTM anexados a TODOS os eventos (quando existirem). */
export function enrichmentParams(win) {
  const w = getWin(win);
  const geo = getGeo(w);
  const attribution = getAttribution(w);
  const params = { visitor_id: getVisitorId(w) };
  if (geo) {
    if (geo.bairro_norm) params.bairro = geo.bairro_norm;
    if (geo.cidade) params.cidade = geo.cidade;
    if (geo.uf) params.uf = geo.uf;
    if (geo.cep_prefixo) params.cep_prefixo = geo.cep_prefixo;
    if (geo.origem) params.origem_geo = geo.origem;
  }
  const last = attribution.last || attribution.first;
  if (last?.utm_source) params.utm_source = last.utm_source;
  if (last?.utm_medium) params.utm_medium = last.utm_medium;
  if (last?.utm_campaign) params.utm_campaign = last.utm_campaign;
  return params;
}

/** Defesa em profundidade: remove qualquer parâmetro de texto que contenha
 *  8 dígitos seguidos (um CEP completo). Só o prefixo de 5 dígitos sai. */
export function stripFullCep(params) {
  const clean = {};
  for (const [key, value] of Object.entries(params || {})) {
    if (typeof value === 'string' && /\b\d{8}\b/.test(value)) continue;
    clean[key] = value;
  }
  return clean;
}

function recentlyTracked(win, key, windowMs = DEDUPE_WINDOW_MS) {
  const now = Date.now();
  win.__vySignalsRecent = win.__vySignalsRecent || {};
  const last = win.__vySignalsRecent[key] || 0;
  if (now - last < windowMs) return true;
  win.__vySignalsRecent[key] = now;
  return false;
}

function postToSignals(win, payload) {
  const body = JSON.stringify(payload);
  try {
    if (win.navigator?.sendBeacon?.('/api/signals', new Blob([body], { type: 'application/json' }))) return true;
  } catch {
    /* Cai para fetch abaixo. */
  }
  try {
    void win.fetch?.('/api/signals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true,
      body,
    }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/**
 * Dispara um evento para todos os destinos, respeitando consentimento.
 * Retorna { event_id, meta, ga4, capi } com o que foi enviado (false quando
 * o destino estava sem consentimento ou indisponível). Nunca lança exceção
 * e nunca bloqueia a navegação.
 *
 * @param {string} eventName — padrão Meta ou customizado (veja as listas)
 * @param {object} params — parâmetros do evento (sem PII, sem CEP completo)
 * @param {object} opts — { dedupeKey, custom } (custom=true -> trackCustom)
 */
export function trackSignal(eventName, params = {}, opts = {}, win) {
  const w = getWin(win);
  const event_id = newEventId(w);
  const result = { event_id, meta: false, ga4: false, capi: false };
  if (!w || !eventName) return result;
  const isCustom = opts.custom === true || CUSTOM_EVENTS.includes(eventName);
  if (!STANDARD_EVENTS.includes(eventName) && !isCustom) {
    return { event_id: null, meta: false, ga4: false, capi: false };
  }
  const dedupeKey = opts.dedupeKey || `${eventName}:${JSON.stringify(params)}`;
  if (recentlyTracked(w, dedupeKey)) return { ...result, deduped: true };
  const enriched = { ...enrichmentParams(w), ...stripFullCep(params) };
  const url = w.location?.href || '';
  const eventTime = Math.floor(Date.now() / 1000);

  if (hasAdvertisingConsent(w)) {
    result.meta = trackMetaEvent(eventName, enriched, { custom: isCustom, eventId: event_id }, w);
    if (CAPI_EVENTS.includes(eventName)) {
      const { fbp, fbc } = readMetaCookies(w);
      result.capi = postToSignals(w, {
        event_name: eventName,
        event_id,
        event_time: eventTime,
        url,
        geo: getGeo(w),
        fbp,
        fbc,
        consent_advertising: true, // só chegamos aqui com consentimento de publicidade
        custom_data: enriched,
      });
    }
  }
  if (hasAnalyticsConsent(w)) {
    try {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ event: eventName, site: 'varanda_ype', ...enriched });
      if (typeof w.gtag === 'function') w.gtag('event', eventName, enriched);
      result.ga4 = true;
    } catch {
      result.ga4 = false;
    }
  }
  return result;
}

/** ViewContent de um prato do cardápio, com slug e preço (quando houver). */
export function trackDishView(item, sectionId, win) {
  const w = getWin(win);
  if (!w || !item?.name) return { event_id: null, meta: false, ga4: false, capi: false };
  const price = parseFirstPrice(item.price);
  const params = {
    content_name: item.name,
    content_category: sectionId || 'menu',
    content_ids: [slugify(item.name)],
    currency: 'BRL',
  };
  if (price !== null) params.value = price;
  return trackSignal('ViewContent', params, { dedupeKey: `dish:${item.name}`, custom: false }, w);
}

/** Busca/filtro do cardápio (debounce feito por quem chama). */
export function trackMenuSearch(query, resultCount, win) {
  const q = String(query || '').trim();
  if (q.length < 2) return { event_id: null, meta: false, ga4: false, capi: false };
  const params = { search_string: q.slice(0, 128), content_category: 'menu' };
  if (Number.isFinite(resultCount)) params.value = resultCount;
  return trackSignal('Search', params, { dedupeKey: `search:${q.toLowerCase()}`, custom: false }, win);
}

/** CEP/bairro captado (checker, geolocalização ou inferência). */
export function trackCheckDeliveryArea(geo, win) {
  if (!geo) return { event_id: null, meta: false, ga4: false, capi: false };
  return trackSignal(
    'CheckDeliveryArea',
    {
      bairro: geo.bairro_norm || geo.bairro,
      cidade: geo.cidade,
      uf: geo.uf,
      cep_prefixo: geo.cep_prefixo,
      origem_geo: geo.origem,
    },
    { dedupeKey: `cda:${geo.bairro_norm || geo.cidade}:${geo.origem}`, custom: true },
    win,
  );
}

// --- Inicialização (idempotente) -------------------------------------------

function bindWhatsAppGeo(win) {
  if (!win.document || win.__vySignalsWaGeoBound) return;
  win.__vySignalsWaGeoBound = true;
  // Fase de captura: reescreve o href ANTES da navegação e antes do
  // listener de Lead do pixel (bolha), para o texto já ir personalizado.
  // Só com bairro de alta confiança; nunca reescreve duas vezes.
  win.document.addEventListener(
    'click',
    (event) => {
      const target = event?.target;
      const anchor = typeof target?.closest === 'function' ? target.closest('a[href*="wa.me"]') : null;
      if (!anchor || anchor.dataset?.vyGeoApplied) return;
      const geo = getGeo(win);
      if (!geo?.bairro || geo.confianca !== 'alta') return;
      const href = anchor.getAttribute('href') || '';
      const rewritten = withGeoWhatsApp(href, geo);
      if (rewritten !== href) {
        anchor.setAttribute('href', rewritten);
        anchor.dataset.vyGeoApplied = '1';
      }
    },
    true,
  );
}

export function initSignals(win) {
  const w = getWin(win);
  if (!w || !w.document || w.__vySignalsInit) return false;
  w.__vySignalsInit = true;
  captureAttribution(w);
  // Personalização do WhatsApp e inferência passiva não dependem de
  // consentimento de publicidade: o CEP é funcional e o /api/geo só
  // devolve cidade/UF do IP. O envio a Meta/GA4 é gated em trackSignal.
  bindWhatsAppGeo(w);
  if (typeof w.fetch === 'function') {
    import('./geo.js')
      .then((geo) => geo.fetchCloudflareGeo(w))
      .catch(() => {});
  }
  // Scroll 50%/90% e tempo 30s, uma vez por patamar por sessão. São
  // eventos customizados (não poluem os padrões) e só disparam com
  // consentimento — trackSignal já filtra.
  const thresholds = [50, 90];
  const hit = new Set();
  const onScroll = () => {
    try {
      const doc = w.document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      if (total <= 0) return;
      const pct = Math.round(((w.scrollY || 0) / total) * 100);
      for (const t of thresholds) {
        if (pct >= t && !hit.has(t)) {
          hit.add(t);
          trackSignal('ScrollDepth', { percent: t, content_category: 'engajamento' }, { custom: true }, w);
        }
      }
      if (hit.size === thresholds.length) w.removeEventListener('scroll', onScroll);
    } catch {
      /* Scroll nunca pode quebrar a página. */
    }
  };
  try {
    w.addEventListener('scroll', onScroll, { passive: true });
  } catch {
    /* Sem listener de scroll neste ambiente. */
  }
  try {
    w.setTimeout(() => {
      if (!w.__vySignalsTime30) {
        w.__vySignalsTime30 = true;
        trackSignal('TimeOnPage', { seconds: 30, content_category: 'engajamento' }, { custom: true }, w);
      }
    }, 30000);
  } catch {
    /* Sem timer neste ambiente. */
  }
  return true;
}
