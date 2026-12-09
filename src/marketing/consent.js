// Rastreamento automático (auto-on) — decisão do dono do site, 09/12/2026.
//
// Modelo: o rastreamento (análise, publicidade e personalização) está LIGADO
// por padrão, desde o carregamento da página. O visitante é avisado pelo
// banner (src/App.jsx CookieConsent / src/marketing/consent-banner.js) de
// que, ao continuar navegando, concorda com a captura de dados, e pode
// desligar tudo a qualquer momento com "Não quero ser rastreado" — no
// banner ou no controle do rodapé ("Privacidade e rastreamento").
//
// A única fonte de verdade da recusa é a flag de opt-out `vy_tracking_optout`
// (localStorage + cookie `vy_tracking_optout=1`, 1 ano). Escolhas explícitas
// antigas salvas em `vy_consent_v2` continuam sendo respeitadas: quem já
// tinha rejeitado tudo antes da virada continua sem rastreamento.
// `saveConsent` continua funcionando — uma escolha "só o essencial" grava
// o opt-out, e "aceitar tudo" o remove.

const CONSENT_KEY = 'vy_consent_v2';
const LEGACY_KEY = 'vy_consent';
const OPTOUT_KEY = 'vy_tracking_optout';
const NOTICE_KEY = 'vy_tracking_notice_seen';

export const TRACKING_COOKIES = ['_fbp', '_fbc', '_ga', '_gid', '_gcl_au', 'vy_vid', 'vy_sid'];

export const defaultConsent = Object.freeze({ necessary: true, analytics: true, advertising: true, personalization: true });

const ALL_OFF = Object.freeze({ necessary: true, analytics: false, advertising: false, personalization: false });

function readCookieValue(win, name) {
  try {
    const match = new RegExp(`(?:^|;\\s*)${name}=([^;]*)`).exec(win.document?.cookie || '');
    return match ? decodeURIComponent(match[1]) : null;
  } catch { return null; }
}

function writeCookie(win, name, value, maxAgeSeconds) {
  try { win.document.cookie = `${name}=${value}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Lax; Secure`; } catch { /* Cookie is optional. */ }
}

/** Verdadeiro quando o visitante optou por sair do rastreamento. */
export function isTrackingOptedOut(win = window) {
  try { if (win.localStorage.getItem(OPTOUT_KEY) === '1') return true; } catch { /* Segue para o cookie. */ }
  return readCookieValue(win, OPTOUT_KEY) === '1';
}

/** Verdadeiro quando o aviso de rastreamento já foi visto/dispensado. */
export function hasSeenTrackingNotice(win = window) {
  try { return win.localStorage.getItem(NOTICE_KEY) === '1'; } catch { return false; }
}

export function markTrackingNoticeSeen(win = window) {
  try { win.localStorage.setItem(NOTICE_KEY, '1'); } catch { /* Aviso reaparece na próxima visita. */ }
}

export function readConsent(win = window) {
  if (isTrackingOptedOut(win)) return { ...ALL_OFF };
  try {
    const stored = JSON.parse(win.localStorage.getItem(CONSENT_KEY));
    if (stored?.version === 2) return { necessary: true, analytics: stored.analytics === true, advertising: stored.advertising === true, personalization: stored.personalization === true };
  } catch { /* Storage and malformed legacy values are non-fatal. */ }
  try {
    const legacy = win.localStorage.getItem(LEGACY_KEY);
    if (legacy === 'granted') return { ...defaultConsent };
    if (legacy === 'denied') return { ...ALL_OFF };
  } catch { /* Storage is optional. */ }
  return { ...defaultConsent };
}

export function hasConsentChoice(win = window) {
  try { return Boolean(win.localStorage.getItem(CONSENT_KEY) || win.localStorage.getItem(LEGACY_KEY)); } catch { return false; }
}

function clearTrackingCookies(win, names = TRACKING_COOKIES) {
  for (const name of names) writeCookie(win, name, '', 0);
}

function clearTrackingIdentity(win) {
  try {
    win.localStorage.removeItem('vy_vid');
    win.localStorage.removeItem('vy_attribution_ledger');
    win.localStorage.removeItem('vy_last_seen');
    win.sessionStorage.removeItem('vy_sid');
    win.sessionStorage.removeItem('vy_session_started');
    win.sessionStorage.removeItem('vy_delivery_session');
  } catch { /* Storage is optional. */ }
  clearTrackingCookies(win, ['vy_vid', 'vy_sid']);
}

function updateGtagConsent(win, value) {
  win.dataLayer = win.dataLayer || [];
  const gtag = win.gtag || function () { win.dataLayer.push(arguments); };
  gtag('consent', 'update', {
    analytics_storage: value.analytics ? 'granted' : 'denied',
    ad_storage: value.advertising ? 'granted' : 'denied',
    ad_user_data: value.advertising ? 'granted' : 'denied',
    ad_personalization: value.personalization ? 'granted' : 'denied',
  });
}

function dispatchConsent(win, value) {
  win.dispatchEvent?.(new CustomEvent('vy:consent', { detail: value }));
}

/**
 * Liga/desliga o rastreamento. Ao sair, grava a flag de opt-out (localStorage
 * + cookie de 1 ano), apaga os cookies de rastreamento, nega o Consent Mode,
 * revoga o consentimento do Pixel e do Clarity e avisa os listeners. Ao
 * voltar, remove a flag e re-concede o Consent Mode; Pixel/Clarity voltam
 * a inicializar no próximo 'vy:consent' (ou no próximo load).
 * Retorna o consentimento resultante.
 */
export function setTrackingOptOut(optedOut, win = window) {
  const value = optedOut ? { ...ALL_OFF } : { ...defaultConsent };
  try {
    if (optedOut) win.localStorage.setItem(OPTOUT_KEY, '1');
    else win.localStorage.removeItem(OPTOUT_KEY);
  } catch { /* A flag do cookie continua valendo. */ }
  writeCookie(win, OPTOUT_KEY, optedOut ? '1' : '', optedOut ? 31536000 : 0);
  if (optedOut) {
    clearTrackingIdentity(win);
    clearTrackingCookies(win);
    try { if (typeof win.fbq === 'function') win.fbq('consent', 'revoke'); } catch { /* Pixel ausente ou sem API de consentimento. */ }
    try { if (typeof win.clarity === 'function') win.clarity('consent', false); } catch { /* Clarity ausente. */ }
  } else {
    try { if (typeof win.fbq === 'function') win.fbq('consent', 'grant'); } catch { /* Pixel ausente ou sem API de consentimento. */ }
    try { if (typeof win.clarity === 'function') win.clarity('consent', true); } catch { /* Clarity ausente. */ }
  }
  try {
    win.localStorage.setItem(CONSENT_KEY, JSON.stringify({ ...value, version: 2, updated_at: new Date().toISOString() }));
    win.localStorage.setItem(LEGACY_KEY, optedOut ? 'denied' : 'granted');
  } catch { /* Choice still applies for this page. */ }
  try { win.document.cookie = `vy_consent_state=a${Number(value.analytics)}d${Number(value.advertising)}p${Number(value.personalization)}; Max-Age=31536000; Path=/; SameSite=Lax; Secure`; } catch { /* Cookie is optional. */ }
  updateGtagConsent(win, value);
  dispatchConsent(win, value);
  return value;
}

export function saveConsent(choice, win = window) {
  const value = { version: 2, necessary: true, analytics: choice.analytics === true, advertising: choice.advertising === true, personalization: choice.personalization === true, updated_at: new Date().toISOString() };
  const allOff = !value.analytics && !value.advertising && !value.personalization;
  try {
    win.localStorage.setItem(CONSENT_KEY, JSON.stringify(value));
    win.localStorage.setItem(LEGACY_KEY, value.analytics && value.advertising ? 'granted' : 'denied');
    if (!value.analytics) clearTrackingIdentity(win);
    if (allOff) {
      win.localStorage.setItem(OPTOUT_KEY, '1');
      clearTrackingCookies(win);
    } else {
      win.localStorage.removeItem(OPTOUT_KEY);
    }
  } catch { /* Choice still applies for this page. */ }
  try { win.document.cookie = `vy_consent_state=a${Number(value.analytics)}d${Number(value.advertising)}p${Number(value.personalization)}; Max-Age=31536000; Path=/; SameSite=Lax; Secure`; } catch { /* Cookie is optional. */ }
  writeCookie(win, OPTOUT_KEY, allOff ? '1' : '', allOff ? 31536000 : 0);
  if (allOff) {
    try { if (typeof win.fbq === 'function') win.fbq('consent', 'revoke'); } catch { /* Pixel ausente ou sem API de consentimento. */ }
    try { if (typeof win.clarity === 'function') win.clarity('consent', false); } catch { /* Clarity ausente. */ }
  }
  updateGtagConsent(win, value);
  dispatchConsent(win, value);
  return value;
}

export function consentLabel(value) {
  if (!value.analytics && !value.advertising && !value.personalization) return 'necessary';
  return [value.analytics && 'analytics', value.advertising && 'advertising', value.personalization && 'personalization'].filter(Boolean).join('+');
}

export { CONSENT_KEY, OPTOUT_KEY, NOTICE_KEY };
