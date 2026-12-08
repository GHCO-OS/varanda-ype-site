// Varanda Signals — geolocalização first-party (bairro/CEP).
//
// O dado mais valioso do site não é o clique: é saber DE ONDE o visitante
// pede. Este módulo guarda só o mínimo necessário para personalizar entrega
// e enriquecer eventos, e nunca guarda o CEP completo.
//
// O que é salvo (localStorage `vy_geo_v1`):
//   bairro, bairro_norm, cidade, uf, cep_prefixo (5 dígitos), origem,
//   lat/lng arredondadas para 2 casas (~1 km), updated_at.
// O que NUNCA é salvo nem enviado: CEP completo (8 dígitos), endereço,
// telefone, e-mail, coordenadas exatas. ViaCEP/Nominatim são consultados
// com o CEP/posição do visitante, mas só o prefixo e o bairro voltam
// para o nosso armazenamento.
//
// Origens e confiança:
//   cep_digitado    alta   — visitante digitou o CEP (ViaCEP)
//   geolocalizacao  alta   — permissão do navegador + Nominatim
//   cloudflare_geo  média  — cidade/UF do IP (Cloudflare), SEM bairro
//
// O CEP digitado é funcional (mostrar entrega): pode ser salvo localmente
// sem consentimento de publicidade. O ENVIO para Meta/GA4/CAPI só acontece
// em shared/signals.js, e só após consentimento (veja trackSignal).
// Node-safe: tudo que toca window/document/localStorage é guardado, para
// testes (node:test) e prerender não quebrarem.

export const GEO_KEY = 'vy_geo_v1';
export const UTM_KEY = 'vy_utm_v1';

const GEO_ORIGINS = Object.freeze({
  cep_digitado: 'alta',
  geolocalizacao: 'alta',
  cloudflare_geo: 'media',
});

/** "Jardim Aurélia" -> "JARDIM AURELIA" (sem acento, maiúsculo, sem espaços duplos). */
export function normalizeBairro(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "13033010" -> "13033"; "13033-010" -> "13033"; qualquer outra coisa -> null. */
export function cepPrefix(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length >= 5 ? digits.slice(0, 5) : null;
}

/** "13033-010" -> "13033-***" (só para exibir; nunca vai para analytics). */
export function maskCep(value) {
  const prefix = cepPrefix(value);
  return prefix ? `${prefix}-***` : null;
}

/** Arredonda coordenada para 2 casas (~1 km). Fora de -90..90 / -180..180 -> null. */
export function roundCoord(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Math.round(num * 100) / 100;
}

/** Slug de prato para content_ids: "Fraldinha Assada" -> "fraldinha-assada". */
export function slugify(value) {
  return normalizeBairro(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Primeiro valor "R$ NN" de um preço em texto livre ("R$ 52 / R$ 99" -> 52). */
export function parseFirstPrice(value) {
  const match = String(value ?? '').match(/R\$\s?(\d[\d.,]*)/);
  if (!match) return null;
  const num = Number(match[1].replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(num) && num > 0 ? num : null;
}

function readStorage(win, key) {
  try {
    return win?.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStorage(win, key, value) {
  try {
    win?.localStorage?.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function getWin(win) {
  if (win) return win;
  if (typeof window !== 'undefined') return window;
  return null;
}

/** Consentimento de analytics (vy_consent_v2); sem ele, nada é persistido. */
export function hasAnalyticsConsent(win) {
  const w = getWin(win);
  if (!w) return false;
  try {
    const stored = JSON.parse(readStorage(w, 'vy_consent_v2'));
    if (stored && stored.version === 2) return stored.analytics === true;
  } catch {
    /* Cai para o legado abaixo. */
  }
  return readStorage(w, 'vy_consent') === 'granted';
}

/**
 * ID do visitante. Reaproveita o `vy_vid` que o tracking de marketing já
 * cria (src/marketing/tracking.js) — não cria um segundo identificador.
 * Sem consentimento de analytics, devolve um UUID efêmero (só em memória,
 * nunca persistido): os eventos da sessão continuam deduplicáveis, mas
 * nada fica gravado no navegador.
 */
export function getVisitorId(win) {
  const w = getWin(win);
  const stored = readStorage(w, 'vy_vid');
  if (stored) return stored;
  const fresh =
    w?.crypto?.randomUUID?.() ?? `vy-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  if (w && hasAnalyticsConsent(w)) writeStorage(w, 'vy_vid', fresh);
  return fresh;
}

export function getGeo(win) {
  const w = getWin(win);
  if (!w) return null;
  try {
    const stored = JSON.parse(readStorage(w, GEO_KEY));
    if (stored && typeof stored === 'object' && stored.cidade) return stored;
  } catch {
    /* JSON corrompido: trata como sem geo. */
  }
  return null;
}

/**
 * Valida e salva a geo. Rejeita (retorna null) se faltar cidade/UF, se a
 * origem for desconhecida, ou se qualquer campo contiver um CEP completo
 * (8 dígitos) — defesa em profundidade contra vazar o CEP inteiro.
 * Dispara `vy:geo` no window para o header/checker reagirem.
 */
export function saveGeo(win, input) {
  const w = getWin(win);
  if (!w || !input || typeof input !== 'object') return null;
  const cidade = String(input.cidade || '').trim();
  const uf = String(input.uf || '').trim().toUpperCase().slice(0, 2);
  if (!cidade || uf.length !== 2) return null;
  const origem = String(input.origem || '');
  if (!(origem in GEO_ORIGINS)) return null;
  const bairro = String(input.bairro || '').trim();
  // cloudflare_geo não tem bairro; as outras origens exigem um.
  if (origem !== 'cloudflare_geo' && !bairro) return null;
  const cep_prefixo = input.cep_prefixo ? cepPrefix(input.cep_prefixo) : null;
  const joined = [bairro, cidade, uf, String(input.cep_prefixo || '')].join(' ');
  if (/\b\d{8}\b/.test(joined)) return null;
  const geo = {
    bairro: bairro || null,
    bairro_norm: bairro ? normalizeBairro(bairro) : null,
    cidade,
    uf,
    cep_prefixo,
    origem,
    confianca: GEO_ORIGINS[origem],
    lat: roundCoord(input.lat, -90, 90),
    lng: roundCoord(input.lng, -180, 180),
    updated_at: new Date().toISOString(),
  };
  if (!writeStorage(w, GEO_KEY, JSON.stringify(geo))) return null;
  try {
    w.dispatchEvent?.(new CustomEvent('vy:geo', { detail: geo }));
  } catch {
    /* Evento é conveniência; o dado já foi salvo. */
  }
  return geo;
}

export function clearGeo(win) {
  const w = getWin(win);
  if (!w) return;
  try {
    w.localStorage?.removeItem(GEO_KEY);
  } catch {
    /* Remoção é best-effort. */
  }
  try {
    w.dispatchEvent?.(new CustomEvent('vy:geo', { detail: null }));
  } catch {
    /* Ignora. */
  }
}

/**
 * Adiciona "Sou do bairro X, em Cidade/UF." ao texto pré-preenchido de um
 * link wa.me — só quando há bairro de alta confiança (CEP digitado ou
 * geolocalização) e o texto ainda não menciona bairro. Não reescreve links
 * que já têm texto personalizado.
 */
export function withGeoWhatsApp(url, geo) {
  if (!url || !geo?.bairro || geo.confianca !== 'alta') return url;
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.includes('wa.me')) return url;
    const text = parsed.searchParams.get('text') || '';
    if (/bairro/i.test(decodeURIComponent(text))) return url;
    const suffix = ` Sou do bairro ${geo.bairro}, em ${geo.cidade}/${geo.uf}.`;
    parsed.searchParams.set('text', `${decodeURIComponent(text)}${suffix}`);
    return parsed.toString();
  } catch {
    return url;
  }
}

// --- Consultas externas (ViaCEP / Nominatim) -------------------------------
// O CEP completo é enviado a estes serviços porque é o que a consulta exige;
// a resposta é reduzida a bairro/cidade/UF/prefixo por saveGeo() antes de
// qualquer armazenamento ou envio a Meta/GA4.

export async function lookupCep(cep, fetchFn) {
  const digits = String(cep ?? '').replace(/\D/g, '');
  if (digits.length !== 8) throw new Error('cep_invalido');
  const fetchImpl = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetchImpl) throw new Error('fetch_indisponivel');
  const response = await fetchImpl(`https://viacep.com.br/ws/${digits}/json/`);
  if (!response.ok) throw new Error('viacep_indisponivel');
  const data = await response.json();
  if (data.erro || !data.bairro || !data.localidade || !data.uf) throw new Error('cep_nao_encontrado');
  return {
    bairro: data.bairro,
    cidade: data.localidade,
    uf: data.uf,
    cep_prefixo: cepPrefix(digits),
    origem: 'cep_digitado',
  };
}

export async function lookupGeolocation(win, fetchFn) {
  const w = getWin(win);
  if (!w?.navigator?.geolocation) throw new Error('geolocalizacao_indisponivel');
  const position = await new Promise((resolve, reject) => {
    w.navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 });
  });
  const fetchImpl = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetchImpl) throw new Error('fetch_indisponivel');
  const { latitude, longitude } = position.coords;
  const response = await fetchImpl(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&addressdetails=1`,
    { headers: { Accept: 'application/json' } },
  );
  if (!response.ok) throw new Error('nominatim_indisponivel');
  const data = await response.json();
  const address = data.address || {};
  const bairro = address.suburb || address.neighbourhood || address.city_district || address.town || '';
  const cidade = address.city || address.town || address.municipality || '';
  if (!bairro && !cidade) throw new Error('bairro_nao_identificado');
  return {
    bairro: bairro || cidade,
    cidade,
    uf: String(address.state_code || address.state || '').toUpperCase(),
    cep_prefixo: cepPrefix(address.postcode || ''),
    origem: 'geolocalizacao',
    lat: latitude,
    lng: longitude,
  };
}

/**
 * Inferência passiva: uma vez por sessão, pergunta ao /api/geo (headers
 * Cloudflare do IP) a cidade/UF. Só preenche cidade/UF quando ainda não há
 * geo salva — nunca sobrescreve um bairro digitado — e nunca mostra pop-up.
 */
export async function fetchCloudflareGeo(win, fetchFn) {
  const w = getWin(win);
  if (!w) return null;
  try {
    if (w.sessionStorage?.getItem('vy_geo_cf_fetched') === '1') return getGeo(w);
  } catch {
    /* sessionStorage indisponível: tenta mesmo assim, uma vez por load. */
  }
  try {
    w.sessionStorage?.setItem('vy_geo_cf_fetched', '1');
  } catch {
    /* Ignora. */
  }
  const fetchImpl = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetchImpl) return null;
  try {
    const response = await fetchImpl('/api/geo', { credentials: 'same-origin' });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || data.source !== 'cloudflare' || !data.cidade || !data.uf) return null;
    if (getGeo(w)) return getGeo(w);
    return saveGeo(w, { cidade: data.cidade, uf: data.uf, origem: 'cloudflare_geo', lat: data.lat, lng: data.lng });
  } catch {
    return null;
  }
}
