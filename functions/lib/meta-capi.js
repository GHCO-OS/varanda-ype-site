// Meta Conversions API (CAPI) — mesmo dataset do pixel de navegador
// (shared/meta-pixel.js), enviado a partir do nosso próprio domínio. Isso
// não burla bloqueador nenhum: é só um segundo caminho, de primeira parte,
// que não depende do navegador conseguir carregar fbevents.js (bloqueado
// por adblock, iOS ITP, Edge tracking prevention etc.). Rastreamento
// automático (auto-on, decisão do dono do site em 09/12/2026): o evento
// é enviado salvo opt-out explícito do visitante (cookie
// vy_tracking_optout=1 ou vy_consent_state com advertising=0).
import { parseCookies } from './marketing-store.js';

const GRAPH_VERSION = 'v21.0';
export const DEFAULT_META_PIXEL_ID = '1385099743118536';

function consentAndIdentifiersFromCookies(request) {
  const cookies = parseCookies(request);
  const match = /^a([01])d([01])p([01])$/.exec(cookies.vy_consent_state || '');
  return {
    // Auto-on: bloqueia só com opt-out explícito. Sem cookie de
    // consentimento, o rastreamento está ligado por padrão.
    optedOut: cookies.vy_tracking_optout === '1' || (match !== null && match[2] === '0'),
    fbp: cookies._fbp,
    fbc: cookies._fbc,
  };
}

/**
 * Envia um evento já validado (shared/meta-capi-event.js) para a Graph API.
 * Retorna { sent: false, reason } com opt-out, sem token configurado,
 * ou em caso de erro de rede/rejeição da Meta — nunca lança.
 */
export async function sendMetaCapiEvent(env, event, request, fetchImpl = fetch) {
  const { optedOut, fbp, fbc } = consentAndIdentifiersFromCookies(request);
  if (optedOut) return { sent: false, reason: 'consent_required' };
  if (!env.META_CAPI_ACCESS_TOKEN) return { sent: false, reason: 'token_unavailable' };

  const userData = {
    client_ip_address: request.headers.get('CF-Connecting-IP') || undefined,
    client_user_agent: request.headers.get('User-Agent') || undefined,
    fbp: fbp || undefined,
    fbc: fbc || undefined,
  };
  for (const key of Object.keys(userData)) if (userData[key] === undefined) delete userData[key];

  const payload = {
    data: [{
      event_name: event.event_name,
      event_time: Math.floor(Date.now() / 1000),
      event_id: event.event_id,
      event_source_url: event.event_source_url,
      action_source: 'website',
      user_data: userData,
      custom_data: event.custom_data,
    }],
  };

  const pixelId = env.META_PIXEL_ID || DEFAULT_META_PIXEL_ID;
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(env.META_CAPI_ACCESS_TOKEN)}`;
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return { sent: false, reason: 'meta_rejected', status: response.status };
    return { sent: true };
  } catch {
    return { sent: false, reason: 'network_error' };
  }
}
