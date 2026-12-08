// POST /api/stats — estatísticas agregadas e anônimas do Varanda Ypê.
//
// O QUE É: contagem de visitas por página e de decisões do banner de
// cookies, para o dono do site ver o movimento sem identificar ninguém.
// LGPD, art. 12: dado anonimizado não é dado pessoal.
//
// O QUE NÃO É: não é rastreamento da Meta nem do Google e não é CAPI.
// Nenhum dado daqui sai para terceiros. NÃO reintroduz as rotas
// /api/geo e /api/signals, removidas pelo Leonardo em 08/12/2026.
//
// Privacidade, por construção:
// - O corpo aceito é só { kind, decision?, page } (allowlist estrita em
//   shared/stats.js). Qualquer outra chave invalida o payload.
// - A cidade aproximada vem do cabeçalho do Cloudflare (cf-ipcity) e só
//   aparece na linha de log agregada; IP e user agent nunca são lidos,
//   registrados ou guardados.
// - Nenhum cookie é lido nem criado, nenhum identificador é aceito e
//   nada é persistido em banco: o endpoint só escreve UMA linha
//   estruturada no log do Cloudflare (vy_stats ...), de onde se contam
//   os totais por dia, página e cidade. Sem o log, não há histórico —
//   e isso é proposital.
// - GET responde { ok: true } sem dado algum (health check).
//
// Rate limiting: corpo limitado a 2 KB; bots óbvios recebem 204 vazio.

import { validateStatsPayload } from '../../shared/stats.js';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' };
const reply = (status, error) => Response.json({ error }, { status, headers });
const BOT_PATTERN = /bot|crawler|spider|headless|lighthouse|healthcheck|uptime|monitor/i;

export async function onRequest(context) {
  const { request } = context;
  if (request.method === 'GET') {
    return Response.json({ ok: true, anonymous: true, storage: 'none' }, { status: 200, headers });
  }
  if (request.method !== 'POST') return reply(405, 'method_not_allowed');
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403, 'origin_not_allowed');
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415, 'json_required');
  if (BOT_PATTERN.test(request.headers.get('User-Agent') || '')) return new Response(null, { status: 204, headers });
  let payload;
  try {
    const text = await request.text();
    if (!text || text.length > 2048) return reply(413, 'payload_too_large');
    payload = validateStatsPayload(JSON.parse(text));
  } catch {
    return reply(400, 'invalid_payload');
  }
  if (!payload) return reply(400, 'invalid_payload');
  // Cidade aproximada do Cloudflare (ex.: "Campinas"). Nunca é um
  // identificador: é o nível de agregação que o dono do site vê.
  const city = (request.headers.get('cf-ipcity') || 'unknown').replace(/[^A-Za-zÀ-ÿ' -]/g, '').slice(0, 64) || 'unknown';
  const day = new Date().toISOString().slice(0, 10);
  const line = payload.kind === 'consent_decision'
    ? `vy_stats day=${day} kind=consent_decision decision=${payload.decision} page=${payload.page} city=${city}`
    : `vy_stats day=${day} kind=pageview page=${payload.page} city=${city}`;
  console.log(line);
  return new Response(null, { status: 204, headers });
}
