import { hasConsentChoice, saveConsent } from './consent.js';

// Aviso de cookies visível na primeira visita das páginas estáticas (delivery e marketing).
// Sem escolha salva, o Consent Mode continua "denied" (index.html); o aviso só pede a escolha.
const STYLE_ID = 'vy-consent-banner-style';
const CSS = `.vy-consent-banner{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:560px;margin:0 auto;padding:16px 18px;border:1px solid #d9dfd7;border-radius:14px;background:#fff;color:#133520;box-shadow:0 12px 40px rgba(0,0,0,.18);font:inherit;font-size:.9rem;line-height:1.45}.vy-consent-banner p{margin:0 0 12px}.vy-consent-banner a{color:inherit;text-decoration:underline}.vy-consent-actions{display:flex;gap:8px;flex-wrap:wrap}.vy-consent-actions button{flex:1 1 140px;min-height:44px;padding:10px 16px;border-radius:9px;font:inherit;font-weight:700;cursor:pointer}.vy-consent-accept{border:0;background:#123d24;color:#fff}.vy-consent-reject{border:1px solid #879889;background:#fff;color:#133520}.vy-consent-actions button:focus-visible{outline:3px solid #226cba;outline-offset:3px}`;

export function mountConsentBanner(win = window, onChoice = () => {}) {
  if (hasConsentChoice(win)) return null;
  const doc = win.document;
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID; style.textContent = CSS;
    doc.head.appendChild(style);
  }
  const banner = doc.createElement('div');
  banner.className = 'vy-consent-banner';
  banner.setAttribute('role', 'dialog');
  banner.setAttribute('aria-label', 'Aviso de cookies');
  banner.innerHTML = '<p>Usamos cookies para medir visitas e melhorar nossos anúncios. Você escolhe se permite. <a href="/privacidade/">Privacidade</a></p><div class="vy-consent-actions"><button type="button" class="vy-consent-reject" data-vy-consent="denied">Rejeitar</button><button type="button" class="vy-consent-accept" data-vy-consent="granted">Aceitar</button></div>';
  banner.querySelectorAll('[data-vy-consent]').forEach(button => button.addEventListener('click', () => {
    const allowed = button.dataset.vyConsent === 'granted';
    const saved = saveConsent({ analytics: allowed, advertising: allowed, personalization: allowed }, win);
    banner.remove();
    try { onChoice(saved); } catch { /* Escolha já aplicada. */ }
  }));
  doc.body.appendChild(banner);
  return banner;
}
