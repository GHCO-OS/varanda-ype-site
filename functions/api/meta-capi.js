import { validateCapiEvent } from '../../shared/meta-capi-event.js';
import { isObviousBot, readCapped } from '../lib/marketing-store.js';
import { sendMetaCapiEvent } from '../lib/meta-capi.js';

const MAX_BYTES = 4096;
const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' };
const reply = (status, error) => Response.json({ error }, { status, headers });

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'POST') return reply(405, 'method_not_allowed');
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403, 'origin_not_allowed');
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415, 'json_required');
  if (Number(request.headers.get('Content-Length')) > MAX_BYTES) return reply(413, 'payload_too_large');
  if (isObviousBot(request)) return new Response(null, { status: 204, headers });
  let event;
  try {
    const bytes = await readCapped(request, MAX_BYTES);
    if (bytes === null) return reply(413, 'payload_too_large');
    if (!bytes.length) return reply(400, 'invalid_event');
    event = validateCapiEvent(JSON.parse(new TextDecoder().decode(bytes)));
  } catch { return reply(400, 'invalid_event'); }
  const task = sendMetaCapiEvent(env, event, request).catch((error) => {
    console.error(JSON.stringify({ message: 'meta_capi_delivery_failed', event_id: event.event_id, error: error instanceof Error ? error.message : 'unknown_error' }));
  });
  context.waitUntil(task);
  return new Response(null, { status: 202, headers });
}
