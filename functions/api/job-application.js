import { validateJobApplication, jobApplicationConsent } from '../../shared/job-application-event.js';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' };
const reply = (status, body) => Response.json(body, { status, headers });

const JOTFORM_FORM_ID = '262856749417068';
const MAX_REQUEST_BYTES = 5 * 1024 * 1024;
const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const ALLOWED_RESUME_TYPES = new Set([
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg', 'image/png',
]);

// Jotform REST API field-name map for form 262856749417068 (qids extracted from the
// live public form's DOM). The public submit endpoint (submit.jotform.com) uses a
// different naming convention (q33_nomeCompleto[first] etc.) than the REST API
// (api.jotform.com), which expects `submission[<qid>]` / `submission[<qid>][sub]`.
// TODO: confirm against a real test submission once JOTFORM_API_KEY is configured:
//   - phone field: assumed `submission[4][full]` (Jotform phone widgets sometimes
//     split into `[area]`/`[phone]` instead).
//   - checkbox-group encoding: assumed repeated `submission[<qid>][]` entries.
//   - file field name: assumed `submission[16]` for the résumé question.
function buildJotformSubmission(fields, resume) {
  const out = new FormData();
  const set = (key, value) => { if (value != null && value !== '') out.append(key, value); };
  const setGroup = (qid, values) => { for (const value of values || []) out.append(`submission[${qid}][]`, value); };

  set('submission[33][first]', fields.nome_primeiro);
  set('submission[33][last]', fields.nome_ultimo);
  set('submission[4][full]', fields.whatsapp);
  set('submission[6][day]', fields.nascimento_dia);
  set('submission[6][month]', fields.nascimento_mes);
  set('submission[6][year]', fields.nascimento_ano);
  set('submission[7]', fields.cpf);
  set('submission[8]', fields.bairro);
  setGroup(11, fields.funcoes_interesse);
  set('submission[12]', fields.experiencia_previa);
  setGroup(13, fields.areas_experiencia);
  set('submission[13][other]', fields.areas_experiencia_outro);
  set('submission[15]', fields.tempo_experiencia);
  set('submission[18]', fields.horario_preferencia);
  setGroup(20, fields.dias_disponibilidade);
  set('submission[21]', fields.modalidade_trabalho);
  set('submission[23]', fields.condicoes_compativeis);
  set('submission[24]', fields.expectativa_remuneracao);
  set('submission[25]', fields.data_inicio_disponibilidade);
  set('submission[26][day]', fields.inicio_disponibilidade_dia);
  set('submission[26][month]', fields.inicio_disponibilidade_mes);
  set('submission[26][year]', fields.inicio_disponibilidade_ano);
  set('submission[29]', jobApplicationConsent.veracidade);
  set('submission[30]', jobApplicationConsent.whatsapp);
  if (resume) out.append('submission[16]', resume, resume.name);

  return out;
}

export async function submitToJotform(outboundFormData, apiKey, fetchImpl = fetch) {
  let response;
  try {
    response = await fetchImpl(`https://api.jotform.com/form/${JOTFORM_FORM_ID}/submissions`, {
      method: 'POST',
      headers: { APIKEY: apiKey },
      body: outboundFormData,
    });
  } catch {
    return { ok: false, status: 502, error: 'jotform_unreachable' };
  }
  let payload;
  try { payload = await response.json(); } catch { payload = null; }
  if (response.ok && (payload?.responseCode === 200 || payload?.responseCode === '200')) {
    return { ok: true };
  }
  return { ok: false, status: 502, error: 'jotform_submission_failed' };
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403, { error: 'origin_not_allowed' });
  if (!request.headers.get('Content-Type')?.startsWith('multipart/form-data')) return reply(415, { error: 'multipart_required' });
  if (Number(request.headers.get('Content-Length')) > MAX_REQUEST_BYTES) return reply(413, { error: 'payload_too_large' });
  if (!env.JOTFORM_API_KEY) return reply(503, { error: 'api_key_unavailable' });

  let form;
  try {
    form = await request.formData();
  } catch {
    return reply(400, { error: 'invalid_form_data' });
  }

  const resume = form.get('resume');
  const hasResume = resume && typeof resume === 'object' && 'size' in resume && resume.size > 0;
  if (hasResume) {
    if (resume.size > MAX_RESUME_BYTES) return reply(413, { error: 'resume_too_large' });
    if (!ALLOWED_RESUME_TYPES.has(resume.type)) return reply(415, { error: 'resume_type_not_allowed' });
  }

  const fields = {
    nome_primeiro: form.get('nome_primeiro'),
    nome_ultimo: form.get('nome_ultimo'),
    whatsapp: form.get('whatsapp'),
    nascimento_dia: form.get('nascimento_dia'),
    nascimento_mes: form.get('nascimento_mes'),
    nascimento_ano: form.get('nascimento_ano'),
    cpf: form.get('cpf'),
    bairro: form.get('bairro'),
    funcoes_interesse: form.getAll('funcoes_interesse'),
    experiencia_previa: form.get('experiencia_previa'),
    areas_experiencia: form.getAll('areas_experiencia'),
    areas_experiencia_outro: form.get('areas_experiencia_outro'),
    tempo_experiencia: form.get('tempo_experiencia'),
    horario_preferencia: form.get('horario_preferencia'),
    dias_disponibilidade: form.getAll('dias_disponibilidade'),
    modalidade_trabalho: form.get('modalidade_trabalho'),
    condicoes_compativeis: form.get('condicoes_compativeis'),
    expectativa_remuneracao: form.get('expectativa_remuneracao'),
    data_inicio_disponibilidade: form.get('data_inicio_disponibilidade'),
    inicio_disponibilidade_dia: form.get('inicio_disponibilidade_dia'),
    inicio_disponibilidade_mes: form.get('inicio_disponibilidade_mes'),
    inicio_disponibilidade_ano: form.get('inicio_disponibilidade_ano'),
    consent_veracidade: form.get('consent_veracidade'),
    consent_whatsapp: form.get('consent_whatsapp'),
    website: form.get('website'),
    time_to_submit: form.get('time_to_submit'),
  };

  let application;
  try {
    application = validateJobApplication(fields);
  } catch (err) {
    if (err.message === 'spam_detected') return reply(200, { ok: true });
    return reply(400, { error: 'invalid_application', reason: err.message });
  }

  const outbound = buildJotformSubmission(application, hasResume ? resume : null);
  const result = await submitToJotform(outbound, env.JOTFORM_API_KEY);
  if (!result.ok) return reply(result.status, { error: result.error });
  return reply(200, { ok: true });
}
