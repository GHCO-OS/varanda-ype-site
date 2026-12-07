// POST /api/signals — encaminhador server-side para a Meta Conversions API.
//
// O navegador (shared/signals.js) manda cada evento com o MESMO event_id
// que usou no Pixel, e este endpoint reenvia para a Meta. A Meta deduplica
// navegador x servidor pelo event_id, então o evento conta uma vez só —
// mas sobrevive a bloqueador de anúncio e a iOS sem cookie de terceiros.
//
// Privacidade: o payload só carrega prefixo de CEP (5 dígitos), bairro,
// cidade/UF e o external_id (SHA-256 do vy_vid). NUNCA recebe CEP completo:
// validateSignalEvent rejeita qualquer campo com 8 dígitos seguidos e
// qualquer cep_prefixo fora do formato de 5 dígitos. IP e user-agent vão
// para a Meta como user_data (é o que a CAPI exige para casar o evento),
// mas nunca são logados nem persistidos aqui — e não há banco neste
// endpoint: se a Meta falhar, o evento se perde e o navegador já tinha
// enviado pelo Pixel.
//
// Configuração (fora do código, no painel do Cloudflare Pages):
//   1. Events Manager > Garcia & Co 2026 > Conversions API > Gerar token.
//   2. Cloudflare Pages > projeto varanda-ype > Settings > Environment
//      variables > META_CAPI_TOKEN = <token gerado>.
//   Sem o token, o endpoint responde 501 { ok:false, reason:'capi_not_configured' }
//   e o navegador segue só com o Pixel — nada quebra.
//
// Só aceita eventos com consentimento de publicidade (consent_advertising).
// Sem ele, responde 204 sem encaminhar: o visitante rejeitou anúncios e
// a decisão dele é respeitada no servidor também.
const DATASET_ID = '1385099743118536';
const GRAPH_URL = `https://graph.facebook.com/v21.0/${DATASET_ID}/events`;
const MAX_BODY_BYTES = 8192;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const CAPI_ALLOWLIST = Object.freeze([
  'PageView',
  'ViewContent',
  'Lead',
  'InitiateCheckout',
  'CheckDeliveryArea',
  'Search',
  'AddToCart',
]);

const headers = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
};

const reply = (status, body) => Response.json(body, { status, headers });

function isCleanString(value, max = 128) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= max &&
    !/[\u0000-\u001f]/.test(value) &&
    !/\b\d{8}\b/.test(value) // defesa: nenhum campo pode carregar um CEP completo
  );
}

/** Valida o evento do navegador; lança Error('invalid_*') quando rejeita. */
export function validateSignalEvent(input, now = Date.now()) {
  if (!input || Array.isArray(input) || typeof input !== 'object') throw new Error('invalid_event');
  if (!CAPI_ALLOWLIST.includes(input.event_name)) throw new Error('invalid_event_name');
  if (!UUID_RE.test(input.event_id || '')) throw new Error('invalid_event_id');
  if (!Number.isFinite(input.event_time) || Math.abs(now - input.event_time * 1000) > 86400000) {
    throw new Error('invalid_event_time');
  }
  if (typeof input.url !== 'string' || !input.url.startsWith('https://varandaype.com')) {
    throw new Error('invalid_url');
  }
  if (input.geo !== undefined && input.geo !== null) {
    if (typeof input.geo !== 'object' || Array.isArray(input.geo)) throw new Error('invalid_geo');
    for (const [key, value] of Object.entries(input.geo)) {
      if (value === null || value === undefined) continue;
      if (typeof value === 'number') continue;
      if (!isCleanString(String(value))) throw new Error('invalid_geo');
    }
    if (input.geo.cep_prefixo && !/^\d{5}$/.test(String(input.geo.cep_prefixo))) {
      throw new Error('invalid_cep_prefixo');
    }
  }
  if (input.custom_data !== undefined && input.custom_data !== null) {
    if (typeof input.custom_data !== 'object' || Array.isArray(input.custom_data)) {
      throw new Error('invalid_custom_data');
    }
    for (const value of Object.values(input.custom_data)) {
      if (value === null || value === undefined) continue;
      if (typeof value === 'number' || typeof value === 'boolean') continue;
      if (!isCleanString(String(value), 256)) throw new Error('invalid_custom_data');
    }
  }
  if (input.fbp !== undefined && input.fbp !== null && !isCleanString(String(input.fbp))) {
    throw new Error('invalid_fbp');
  }
  if (input.fbc !== undefined && input.fbc !== null && !isCleanString(String(input.fbc))) {
    throw new Error('invalid_fbc');
  }
  return input;
}

async function sha256Hex(value, cryptoImpl) {
  const cryptoObj = cryptoImpl || globalThis.crypto;
  const digest = await cryptoObj.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Monta o payload da Conversions API. external_id é o SHA-256 do vy_vid
 * (o visitante nunca é identificado por e-mail/telefone aqui — o site não
 * coleta esses dados neste fluxo). O CEP completo nunca entra: só o prefixo.
 */
export async function buildCapiPayload(event, request, visitorId) {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    null;
  const userAgent = request.headers.get('User-Agent') || null;
  const user_data = {};
  if (ip) user_data.client_ip_address = ip;
  if (userAgent) user_data.client_user_agent = userAgent;
  if (event.fbp) user_data.fbp = event.fbp;
  if (event.fbc) user_data.fbc = event.fbc;
  if (visitorId) user_data.external_id = await sha256Hex(visitorId);
  const custom_data = {};
  const geo = event.geo || {};
  if (geo.bairro_norm) custom_data.bairro = geo.bairro_norm;
  if (geo.cidade) custom_data.cidade = geo.cidade;
  if (geo.uf) custom_data.uf = geo.uf;
  if (geo.cep_prefixo) custom_data.cep_prefixo = geo.cep_prefixo;
  if (geo.origem) custom_data.origem_geo = geo.origem;
  for (const [key, value] of Object.entries(event.custom_data || {})) {
    if (value === null || value === undefined) continue;
    if (['bairro', 'cidade', 'uf', 'cep_prefixo', 'origem_geo', 'visitor_id'].includes(key)) continue;
    custom_data[key] = value;
  }
  return {
    data: [
      {
        event_name: event.event_name,
        event_time: event.event_time,
        event_id: event.event_id,
        action_source: 'website',
        event_source_url: event.url,
        user_data,
        custom_data,
      },
    ],
  };
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST') return reply(405, { ok: false, error: 'method_not_allowed' });
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return reply(403, { ok: false, error: 'origin_not_allowed' });
  }
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
    return reply(415, { ok: false, error: 'json_required' });
  }
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) {
    return reply(413, { ok: false, error: 'payload_too_large' });
  }
  let event;
  try {
    const text = await request.text();
    if (!text || text.length > MAX_BODY_BYTES) return reply(413, { ok: false, error: 'payload_too_large' });
    event = validateSignalEvent(JSON.parse(text));
  } catch (error) {
    return reply(400, { ok: false, error: error?.message?.startsWith('invalid_') ? error.message : 'invalid_event' });
  }
  if (event.consent_advertising !== true) return new Response(null, { status: 204, headers });
  const token = env?.META_CAPI_TOKEN;
  if (!token) return reply(501, { ok: false, reason: 'capi_not_configured' });
  const visitorId = event.custom_data?.visitor_id || null;
  let payload;
  try {
    payload = await buildCapiPayload(event, request, visitorId);
  } catch {
    return reply(500, { ok: false, error: 'payload_failed' });
  }
  try {
    const response = await fetch(GRAPH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return reply(502, { ok: false, error: 'meta_error' });
    return Response.json({ ok: true }, { headers });
  } catch {
    return reply(502, { ok: false, error: 'meta_error' });
  }
}
