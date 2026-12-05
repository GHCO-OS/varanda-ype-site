const allowedFields = new Set([
  'nome_primeiro', 'nome_ultimo', 'whatsapp',
  'nascimento_dia', 'nascimento_mes', 'nascimento_ano',
  'cpf', 'bairro',
  'funcoes_interesse', 'experiencia_previa', 'areas_experiencia', 'areas_experiencia_outro',
  'tempo_experiencia', 'horario_preferencia', 'dias_disponibilidade', 'modalidade_trabalho',
  'condicoes_compativeis', 'expectativa_remuneracao', 'data_inicio_disponibilidade',
  'inicio_disponibilidade_dia', 'inicio_disponibilidade_mes', 'inicio_disponibilidade_ano',
  'consent_veracidade', 'consent_whatsapp',
  'website', 'time_to_submit',
]);

export const jobApplicationOptions = {
  funcoesInteresse: ['Auxiliar de cozinha', 'Auxiliar de copa / limpeza', 'Garçom / atendimento'],
  experienciaPrevia: ['Sim', 'Não, seria minha primeira experiência'],
  areasExperiencia: ['Cozinha / produção', 'Copa / limpeza / louça', 'Atendimento / salão', 'Bar / bebidas', 'Outro'],
  tempoExperiencia: ['Menos de 6 meses', '6 meses a 1 ano', '1 a 2 anos', 'Mais de 2 anos'],
  horario: ['Almoço - 9h as 16h', 'Jantar - 16h as 23h', 'Qualquer horário'],
  diasSemana: ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'],
  modalidade: ['Freelancer', 'CLT', 'Tenho interesse nas duas'],
  condicoesCompativeis: ['Sim', 'Gostaria de conversar / negociar'],
  inicioDisponibilidade: ['Imediatamente', 'A partir de uma data'],
};

const funcoesInteresse = new Set(jobApplicationOptions.funcoesInteresse);
const experienciaPreviaOptions = new Set(jobApplicationOptions.experienciaPrevia);
const areasExperiencia = new Set(jobApplicationOptions.areasExperiencia);
const tempoExperienciaOptions = new Set(jobApplicationOptions.tempoExperiencia);
const horarioOptions = new Set(jobApplicationOptions.horario);
const diasSemana = new Set(jobApplicationOptions.diasSemana);
const modalidadeOptions = new Set(jobApplicationOptions.modalidade);
const condicoesOptions = new Set(jobApplicationOptions.condicoesCompativeis);
const inicioOptions = new Set(jobApplicationOptions.inicioDisponibilidade);

const MIN_SECONDS_TO_SUBMIT = 3;

export const jobApplicationConsent = {
  veracidade: 'Declaro que as informações fornecidas são verdadeiras e estou ciente de que meus dados serão utilizados pela Varanda Ypê exclusivamente para recrutamento, seleção, contato e eventual contratação.',
  whatsapp: 'Autorizo contato pelo WhatsApp informado sobre esta candidatura e outras oportunidades compatíveis.',
};

const cleanString = (value, max = 256) => {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') throw new Error('invalid_string');
  const clean = value.trim().replace(/[\u0000-\u001f]/g, '').slice(0, max);
  return clean || null;
};

const asArray = value => (value == null ? [] : Array.isArray(value) ? value : [value]);
const asBoolean = value => value === true || value === 'true' || value === 'on';

function isValidCpf(digits) {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const calcDigit = (base) => {
    let sum = 0;
    for (let i = 0; i < base.length; i++) sum += Number(base[i]) * (base.length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  const d1 = calcDigit(digits.slice(0, 9));
  const d2 = calcDigit(digits.slice(0, 10));
  return d1 === Number(digits[9]) && d2 === Number(digits[10]);
}

function isValidDate(day, month, year, { allowFuture = true, allowPast = true, minAge = null } = {}) {
  const d = Number(day), m = Number(month), y = Number(year);
  if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(y)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return false;
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (!allowFuture && date > today) return false;
  if (!allowPast && date < today) return false;
  if (minAge != null) {
    const ageCutoff = new Date(Date.UTC(now.getUTCFullYear() - minAge, now.getUTCMonth(), now.getUTCDate()));
    if (date > ageCutoff) return false;
  }
  return true;
}

export function validateJobApplication(input, _now = Date.now()) {
  if (!input || Array.isArray(input) || typeof input !== 'object') throw new Error('object_required');
  if (Object.keys(input).some(key => !allowedFields.has(key))) throw new Error('unknown_field');

  if (input.website) throw new Error('spam_detected');
  const timeToSubmit = Number(input.time_to_submit);
  if (!Number.isFinite(timeToSubmit) || timeToSubmit < MIN_SECONDS_TO_SUBMIT) throw new Error('spam_detected');

  const nomePrimeiro = cleanString(input.nome_primeiro, 80);
  if (!nomePrimeiro) throw new Error('nome_required');
  const nomeUltimo = cleanString(input.nome_ultimo, 80);
  if (!nomeUltimo) throw new Error('nome_required');

  const whatsapp = cleanString(input.whatsapp, 20)?.replace(/\D/g, '') || null;
  if (!whatsapp) throw new Error('whatsapp_required');
  if (!/^\d{10,11}$/.test(whatsapp)) throw new Error('invalid_whatsapp');

  if (!isValidDate(input.nascimento_dia, input.nascimento_mes, input.nascimento_ano, { allowFuture: false, minAge: 14 })) {
    throw new Error('invalid_birthdate');
  }

  const cpf = cleanString(input.cpf, 14)?.replace(/\D/g, '') || null;
  if (!cpf) throw new Error('cpf_required');
  if (!isValidCpf(cpf)) throw new Error('invalid_cpf');

  const bairro = cleanString(input.bairro, 120);
  if (!bairro) throw new Error('bairro_required');

  const funcoes = asArray(input.funcoes_interesse);
  if (!funcoes.length) throw new Error('funcoes_required');
  if (funcoes.some(value => !funcoesInteresse.has(value))) throw new Error('invalid_funcoes');

  if (!experienciaPreviaOptions.has(input.experiencia_previa)) throw new Error('invalid_experiencia_previa');
  const experienciaPrevia = input.experiencia_previa === 'Sim';

  let areas = [];
  let areasOutro = null;
  if (experienciaPrevia) {
    areas = asArray(input.areas_experiencia);
    if (!areas.length) throw new Error('areas_experiencia_required');
    if (areas.some(value => !areasExperiencia.has(value))) throw new Error('invalid_areas_experiencia');
    if (areas.includes('Outro')) {
      areasOutro = cleanString(input.areas_experiencia_outro, 160);
      if (!areasOutro) throw new Error('areas_experiencia_outro_required');
    }
  }

  let tempoExperiencia = null;
  if (input.tempo_experiencia != null && input.tempo_experiencia !== '') {
    if (!tempoExperienciaOptions.has(input.tempo_experiencia)) throw new Error('invalid_tempo_experiencia');
    tempoExperiencia = input.tempo_experiencia;
  }

  if (!horarioOptions.has(input.horario_preferencia)) throw new Error('invalid_horario');

  const dias = asArray(input.dias_disponibilidade);
  if (!dias.length) throw new Error('dias_required');
  if (dias.some(value => !diasSemana.has(value))) throw new Error('invalid_dias');

  if (!modalidadeOptions.has(input.modalidade_trabalho)) throw new Error('invalid_modalidade');
  if (!condicoesOptions.has(input.condicoes_compativeis)) throw new Error('invalid_condicoes');

  const expectativaRemuneracao = cleanString(input.expectativa_remuneracao, 500);

  if (!inicioOptions.has(input.data_inicio_disponibilidade)) throw new Error('invalid_inicio');
  const inicioComData = input.data_inicio_disponibilidade === 'A partir de uma data';

  let inicioDia = null, inicioMes = null, inicioAno = null;
  if (inicioComData) {
    if (!isValidDate(input.inicio_disponibilidade_dia, input.inicio_disponibilidade_mes, input.inicio_disponibilidade_ano, { allowPast: false })) {
      throw new Error('data_inicio_required');
    }
    inicioDia = String(input.inicio_disponibilidade_dia);
    inicioMes = String(input.inicio_disponibilidade_mes);
    inicioAno = String(input.inicio_disponibilidade_ano);
  }

  if (!asBoolean(input.consent_veracidade) || !asBoolean(input.consent_whatsapp)) throw new Error('consent_required');

  return {
    nome_primeiro: nomePrimeiro,
    nome_ultimo: nomeUltimo,
    whatsapp,
    nascimento_dia: String(input.nascimento_dia),
    nascimento_mes: String(input.nascimento_mes),
    nascimento_ano: String(input.nascimento_ano),
    cpf,
    bairro,
    funcoes_interesse: funcoes,
    experiencia_previa: input.experiencia_previa,
    ...(areas.length ? { areas_experiencia: areas } : {}),
    ...(areasOutro ? { areas_experiencia_outro: areasOutro } : {}),
    ...(tempoExperiencia ? { tempo_experiencia: tempoExperiencia } : {}),
    horario_preferencia: input.horario_preferencia,
    dias_disponibilidade: dias,
    modalidade_trabalho: input.modalidade_trabalho,
    condicoes_compativeis: input.condicoes_compativeis,
    ...(expectativaRemuneracao ? { expectativa_remuneracao: expectativaRemuneracao } : {}),
    data_inicio_disponibilidade: input.data_inicio_disponibilidade,
    ...(inicioComData ? { inicio_disponibilidade_dia: inicioDia, inicio_disponibilidade_mes: inicioMes, inicio_disponibilidade_ano: inicioAno } : {}),
    consent_veracidade: true,
    consent_whatsapp: true,
  };
}

export const __internal = { isValidCpf, isValidDate };
