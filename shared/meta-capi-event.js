// Validação do payload que o navegador envia para /api/meta-capi (relay
// server-side do Meta Conversions API). Mesmo espírito de shared/marketing-event.js:
// rejeita qualquer coisa fora do esperado, sem jamais aceitar campo livre.
//
// Node-safe: sem toque em window/document, só validação de dados.

export const CAPI_EVENT_NAMES = Object.freeze(['PageView', 'ViewContent', 'Lead', 'InteressePedido', 'InteresseItem']);

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function cleanString(value, maxLength) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed || undefined;
}

function cleanCustomData(value) {
  const result = {};
  if (!value || Array.isArray(value) || typeof value !== 'object') return result;
  for (const [key, item] of Object.entries(value).slice(0, 10)) {
    const cleanKey = cleanString(key, 64);
    if (!cleanKey || !/^[a-z0-9_]+$/i.test(cleanKey)) continue;
    if (typeof item === 'number' || typeof item === 'boolean') { result[cleanKey] = item; continue; }
    const cleanValue = cleanString(item, 256);
    if (cleanValue) result[cleanKey] = cleanValue;
  }
  return result;
}

export function validateCapiEvent(input) {
  if (!input || Array.isArray(input) || typeof input !== 'object') throw new Error('object_required');
  if (!CAPI_EVENT_NAMES.includes(input.event_name)) throw new Error('invalid_event_name');
  if (!uuid.test(input.event_id)) throw new Error('invalid_event_id');
  const sourceUrl = cleanString(input.event_source_url, 512);
  if (!sourceUrl) throw new Error('invalid_source_url');
  try {
    const parsed = new URL(sourceUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('invalid_source_url');
  } catch {
    throw new Error('invalid_source_url');
  }
  return {
    event_name: input.event_name,
    event_id: input.event_id,
    event_source_url: sourceUrl,
    custom_data: cleanCustomData(input.custom_data),
  };
}
