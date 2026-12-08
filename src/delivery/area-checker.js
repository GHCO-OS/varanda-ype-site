// Checker de CEP/bairro para as páginas /delivery/ (HTML estático, sem React).
// Mesma lógica do componente React (src/components/DeliveryAreaChecker.jsx),
// reescrita com DOM puro: ViaCEP, geolocalização + Nominatim, saveGeo() e
// CheckDeliveryArea via shared/signals.js. O CEP completo nunca é guardado.
import { clearGeo, getGeo, lookupCep, lookupGeolocation, saveGeo } from '../../shared/geo.js';
import { trackCheckDeliveryArea } from '../../shared/signals.js';

function formatCepInput(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export function mountDeliveryAreaChecker(mount, win = window) {
  if (!mount || mount.dataset.initialized) return;
  mount.dataset.initialized = 'true';
  const doc = win.document;
  const section = doc.createElement('section');
  section.className = 'delivery-area';
  section.id = 'delivery-area';
  section.setAttribute('aria-label', 'Verifique a entrega no seu bairro');
  mount.appendChild(section);

  const render = () => {
    const geo = getGeo(win);
    section.innerHTML = '';
    section.classList.toggle('delivery-area--saved', Boolean(geo?.bairro));
    if (geo?.bairro) {
      const text = doc.createElement('p');
      const strong = doc.createElement('strong');
      strong.textContent = `Entregando em ${geo.bairro} — ${geo.cidade}/${geo.uf}`;
      text.appendChild(strong);
      const change = doc.createElement('button');
      change.type = 'button';
      change.className = 'delivery-area-change';
      change.textContent = 'Trocar bairro';
      change.addEventListener('click', () => {
        clearGeo(win);
        render();
        const input = section.querySelector('#cep-input');
        input?.focus();
      });
      section.append(text, change);
      return;
    }
    const form = doc.createElement('form');
    const label = doc.createElement('label');
    label.setAttribute('for', 'cep-input');
    label.textContent = 'Digite seu CEP para ver entrega e tempo';
    const row = doc.createElement('div');
    row.className = 'delivery-area-row';
    const input = doc.createElement('input');
    input.id = 'cep-input';
    input.inputMode = 'numeric';
    input.autocomplete = 'postal-code';
    input.placeholder = '00000-000';
    input.maxLength = 9;
    input.addEventListener('input', () => { input.value = formatCepInput(input.value); });
    const submit = doc.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Ver entrega';
    const geoButton = doc.createElement('button');
    geoButton.type = 'button';
    geoButton.textContent = 'Usar minha localização';
    const error = doc.createElement('p');
    error.className = 'delivery-area-error';
    error.setAttribute('role', 'alert');
    error.hidden = true;
    const note = doc.createElement('p');
    note.className = 'delivery-area-note';
    const savedCity = getGeo(win);
    note.textContent = `Usamos seu CEP só para mostrar entrega${savedCity?.cidade ? ` em ${savedCity.cidade}/${savedCity.uf}` : ''} — guardamos só o bairro e os 5 primeiros dígitos, nunca o CEP completo.`;
    const setLoading = (loading) => {
      submit.disabled = geoButton.disabled = input.disabled = loading;
      submit.textContent = loading ? 'Buscando…' : 'Ver entrega';
    };
    const showError = (message) => {
      error.textContent = message;
      error.hidden = false;
    };
    const save = (found) => {
      const saved = saveGeo(win, found);
      if (!saved) {
        showError('Não consegui identificar seu bairro. Digite o CEP.');
        return;
      }
      trackCheckDeliveryArea(saved, win);
      render();
    };
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const digits = input.value.replace(/\D/g, '');
      if (digits.length !== 8) return showError('Digite um CEP válido com 8 números.');
      setLoading(true);
      error.hidden = true;
      try {
        save(await lookupCep(digits));
      } catch {
        showError('CEP não encontrado. Confira e tente de novo.');
      } finally {
        setLoading(false);
      }
    });
    geoButton.addEventListener('click', async () => {
      setLoading(true);
      error.hidden = true;
      try {
        save(await lookupGeolocation(win));
      } catch {
        showError('Não consegui identificar seu bairro. Digite o CEP.');
      } finally {
        setLoading(false);
      }
    });
    row.append(input, submit, geoButton);
    form.append(label, row, error, note);
    section.appendChild(form);
  };

  render();
  win.addEventListener('vy:geo', render);
}
