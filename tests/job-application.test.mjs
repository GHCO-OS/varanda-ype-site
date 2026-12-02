import test from 'node:test';
import assert from 'node:assert/strict';
import { validateJobApplication } from '../shared/job-application-event.js';
import { onRequest, submitToJotform } from '../functions/api/job-application.js';

const VALID_CPF = '11144477735';

function validPayload(overrides = {}) {
  return {
    nome_primeiro: 'Maria', nome_ultimo: 'Souza', whatsapp: '19999999999',
    nascimento_dia: '10', nascimento_mes: '5', nascimento_ano: '1995',
    cpf: VALID_CPF, bairro: 'Jardim Aurélia',
    funcoes_interesse: ['Garçom / atendimento'],
    experiencia_previa: 'Não, seria minha primeira experiência',
    horario_preferencia: 'Qualquer horário',
    dias_disponibilidade: ['Segunda-feira', 'Terça-feira'],
    modalidade_trabalho: 'CLT',
    condicoes_compativeis: 'Sim',
    data_inicio_disponibilidade: 'Imediatamente',
    consent_veracidade: true, consent_whatsapp: true,
    website: '', time_to_submit: 10,
    ...overrides,
  };
}

test('valid minimal payload passes and strips conditional fields', () => {
  const result = validateJobApplication(validPayload());
  assert.equal(result.cpf, VALID_CPF);
  assert.equal(result.areas_experiencia, undefined);
  assert.equal(result.inicio_disponibilidade_dia, undefined);
});

test('valid payload with both conditional branches passes', () => {
  const result = validateJobApplication(validPayload({
    experiencia_previa: 'Sim',
    areas_experiencia: ['Cozinha / produção', 'Outro'],
    areas_experiencia_outro: 'Hostess',
    data_inicio_disponibilidade: 'A partir de uma data',
    inicio_disponibilidade_dia: '20', inicio_disponibilidade_mes: '12', inicio_disponibilidade_ano: String(new Date().getFullYear() + 1),
  }));
  assert.deepEqual(result.areas_experiencia, ['Cozinha / produção', 'Outro']);
  assert.equal(result.areas_experiencia_outro, 'Hostess');
  assert.equal(result.inicio_disponibilidade_dia, '20');
});

test('each required field missing throws its specific code', () => {
  assert.throws(() => validateJobApplication(validPayload({ nome_primeiro: '' })), /nome_required/);
  assert.throws(() => validateJobApplication(validPayload({ whatsapp: '' })), /whatsapp_required/);
  assert.throws(() => validateJobApplication(validPayload({ whatsapp: '123' })), /invalid_whatsapp/);
  assert.throws(() => validateJobApplication(validPayload({ nascimento_dia: '31', nascimento_mes: '2', nascimento_ano: '1995' })), /invalid_birthdate/);
  assert.throws(() => validateJobApplication(validPayload({ cpf: '' })), /cpf_required/);
  assert.throws(() => validateJobApplication(validPayload({ cpf: '12345678900' })), /invalid_cpf/);
  assert.throws(() => validateJobApplication(validPayload({ bairro: '' })), /bairro_required/);
  assert.throws(() => validateJobApplication(validPayload({ funcoes_interesse: [] })), /funcoes_required/);
  assert.throws(() => validateJobApplication(validPayload({ funcoes_interesse: ['Gerente'] })), /invalid_funcoes/);
  assert.throws(() => validateJobApplication(validPayload({ experiencia_previa: 'Talvez' })), /invalid_experiencia_previa/);
  assert.throws(() => validateJobApplication(validPayload({ horario_preferencia: 'Qualquer' })), /invalid_horario/);
  assert.throws(() => validateJobApplication(validPayload({ dias_disponibilidade: [] })), /dias_required/);
  assert.throws(() => validateJobApplication(validPayload({ modalidade_trabalho: 'PJ' })), /invalid_modalidade/);
  assert.throws(() => validateJobApplication(validPayload({ condicoes_compativeis: 'Talvez' })), /invalid_condicoes/);
  assert.throws(() => validateJobApplication(validPayload({ data_inicio_disponibilidade: 'Logo' })), /invalid_inicio/);
  assert.throws(() => validateJobApplication(validPayload({ consent_veracidade: false })), /consent_required/);
  assert.throws(() => validateJobApplication(validPayload({ consent_whatsapp: false })), /consent_required/);
});

test('areas_experiencia is required only when experiencia_previa is Sim, and "Outro" requires free text', () => {
  assert.throws(() => validateJobApplication(validPayload({ experiencia_previa: 'Sim' })), /areas_experiencia_required/);
  assert.throws(() => validateJobApplication(validPayload({ experiencia_previa: 'Sim', areas_experiencia: ['Outro'] })), /areas_experiencia_outro_required/);
  assert.doesNotThrow(() => validateJobApplication(validPayload({ experiencia_previa: 'Sim', areas_experiencia: ['Bar / bebidas'] })));
});

test('start date is required only when data_inicio_disponibilidade is "A partir de uma data"', () => {
  assert.throws(() => validateJobApplication(validPayload({ data_inicio_disponibilidade: 'A partir de uma data' })), /data_inicio_required/);
  assert.doesNotThrow(() => validateJobApplication(validPayload({
    data_inicio_disponibilidade: 'A partir de uma data',
    inicio_disponibilidade_dia: '5', inicio_disponibilidade_mes: '1', inicio_disponibilidade_ano: String(new Date().getFullYear() + 1),
  })));
});

test('honeypot and time-to-submit heuristics flag spam', () => {
  assert.throws(() => validateJobApplication(validPayload({ website: 'http://spam.example' })), /spam_detected/);
  assert.throws(() => validateJobApplication(validPayload({ time_to_submit: 1 })), /spam_detected/);
});

test('unknown fields and non-object input are rejected', () => {
  assert.throws(() => validateJobApplication(validPayload({ extra_field: 'x' })), /unknown_field/);
  assert.throws(() => validateJobApplication(null), /object_required/);
  assert.throws(() => validateJobApplication([]), /object_required/);
});

function multipartRequest(fields, { origin = 'https://varandaype.com', method = 'POST', contentType = 'multipart/form-data; boundary=x' } = {}) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) if (item != null) body.append(key, item);
  }
  const request = new Request('https://varandaype.com/api/job-application', { method, headers: { Origin: origin }, body: method === 'POST' ? body : undefined });
  return request;
}

test('endpoint rejects wrong method, origin and content-type', async () => {
  assert.equal((await onRequest({ request: multipartRequest(validPayload(), { method: 'GET' }), env: { JOTFORM_API_KEY: 'k' } })).status, 405);
  assert.equal((await onRequest({ request: multipartRequest(validPayload(), { origin: 'https://evil.com' }), env: { JOTFORM_API_KEY: 'k' } })).status, 403);
  const jsonRequest = new Request('https://varandaype.com/api/job-application', { method: 'POST', headers: { Origin: 'https://varandaype.com', 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal((await onRequest({ request: jsonRequest, env: { JOTFORM_API_KEY: 'k' } })).status, 415);
});

test('endpoint returns 503 when the Jotform API key is not configured', async () => {
  assert.equal((await onRequest({ request: multipartRequest(validPayload()), env: {} })).status, 503);
});

test('endpoint returns 400 for an invalid application', async () => {
  const response = await onRequest({ request: multipartRequest(validPayload({ cpf: '' })), env: { JOTFORM_API_KEY: 'k' } });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.reason, 'cpf_required');
});

test('endpoint silently accepts (without forwarding) a honeypot-triggered submission', async () => {
  let called = false;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { called = true; return Promise.reject(new Error('should not be called')); };
  try {
    const response = await onRequest({ request: multipartRequest(validPayload({ website: 'spam' })), env: { JOTFORM_API_KEY: 'k' } });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).ok, true);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('submitToJotform reports success on a Jotform 200 responseCode', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ responseCode: 200 }), { status: 200 });
  const result = await submitToJotform(new FormData(), 'key', fetchImpl);
  assert.deepEqual(result, { ok: true });
});

test('submitToJotform reports failure on a non-success Jotform response', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ responseCode: 401, message: 'bad key' }), { status: 401 });
  const result = await submitToJotform(new FormData(), 'key', fetchImpl);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'jotform_submission_failed');
});

test('submitToJotform reports failure when the network call rejects', async () => {
  const fetchImpl = async () => { throw new Error('offline'); };
  const result = await submitToJotform(new FormData(), 'key', fetchImpl);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'jotform_unreachable');
});
