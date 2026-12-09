// Meta Conversions API (CAPI) — mesmo dataset do pixel de navegador
// (shared/meta-pixel.js), enviado a partir do nosso próprio domínio. Isso
// não burla bloqueador nenhum: é só um segundo caminho, de primeira parte,
// que não depende do navegador conseguir carregar fbevents.js (bloqueado
// por adblock, iOS ITP, Edge tracking prevention etc.). Sem consentimento
// de publicidade, nada é enviado — mesma regra do pixel do navegador.
import { parseCookies } from './marketing-store.js';

const GRAPH_VERSION = 'v21.0';
export const DEFAULT_META_PIXEL_ID = '1385099743118536';

function consentAndIdentifiersFromCookies(request) {
  const cookies = parseCookies(request);
  const match = /^a([01])d([01])p([01])$/.exec(cookies.vy_consent_state || '');
  return {
    advertising: match?.[2] === '1',
    fbp: cookies._fbp,
    fbc: cookies._fbc,
  };
}

/**
 * Envia um evento já validado (shared/meta-capi-event.js) para a Graph API.
 * Retorna { sent: false, reason } sem consentimento, sem token configurado,
 * ou em caso de erro de rede/rejeição da Meta — nunca lança.
 */
export async function sendMetaCapiEvent(env, event, request, fetchImpl = fetch) {
  const { advertising, fbp, fbc } = consentAndIdentifiersFromCookies(request);
  if (!advertising) return { sent: false, reason: 'consent_required' };
  // Aceita os dois nomes: META_CAPI_ACCESS_TOKEN é o nosso, META_CAPI_TOKEN é o
  // nome usado pelo código revertido do Muse — se o secret já estiver salvo no
  // Cloudflare Pages sob esse nome antigo, continua funcionando sem renomear.
  const accessToken = env.META_CAPI_ACCESS_TOKEN || env.META_CAPI_TOKEN;
  if (!accessToken) return { sent: false, reason: 'token_unavailable' };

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
  // Só existe quando META_CAPI_TEST_EVENT_CODE está configurado no Cloudflare
  // Pages (uso temporário, durante a verificação na aba "Eventos de Teste" do
  // Gerenciador de Eventos). Com o código, a Meta não usa o evento para
  // otimizar anúncios — por isso o secret deve ser removido depois do teste.
  if (env.META_CAPI_TEST_EVENT_CODE) payload.test_event_code = env.META_CAPI_TEST_EVENT_CODE;

  const pixelId = env.META_PIXEL_ID || DEFAULT_META_PIXEL_ID;
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(accessToken)}`;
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
