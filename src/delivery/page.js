import { destinations, operations, deliveryPath } from '../../shared/delivery.js';
export const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const deliveryMeta = {
  hub: {
    title: 'Delivery Varanda Ypê Campinas | iFood, 99Food e pedido direto',
    description: 'Delivery do Varanda Ypê no Jardim Aurélia, em Campinas: marmitas, executivos e grelhados no iFood, 99Food ou pedido direto.',
    image: 'https://varandaype.com/pratos/chorizo.webp',
    imageAlt: 'Chorizo grelhado com acompanhamentos no Varanda Ypê em Campinas',
    imageWidth: 600,
    imageHeight: 600,
  },
  restaurante: {
    title: 'Restaurante Varanda Ypê | Delivery em Campinas',
    description: 'Peça do restaurante Varanda Ypê em Campinas: executivos, grelhados e porções no iFood, 99Food ou pedido direto.',
    image: 'https://varandaype.com/pratos/chorizo.webp',
    imageAlt: 'Chorizo grelhado com acompanhamentos no Varanda Ypê em Campinas',
    imageWidth: 600,
    imageHeight: 600,
  },
  marmitas: {
    title: 'Marmitas em Campinas | Varanda Ypê | Delivery',
    description: 'Marmitas e marmitex de comida caseira em Campinas. Marmitaria todos os dias no almoço (segunda até 14h; terça a domingo até 14h30), no Jardim Aurélia.',
    image: 'https://varandaype.com/pratos/risoto-cuiabano.webp',
    imageAlt: 'Risoto cuiabano servido no Varanda Ypê em Campinas',
    imageWidth: 600,
    imageHeight: 600,
  },
};
export function deliveryMetadata(operation = 'hub') {
  const meta = deliveryMeta[operation] || deliveryMeta.hub;
  return { ...meta, canonical: `https://varandaype.com${deliveryPath(operation)}` };
}
export function deliveryMarkup(operation = 'hub') {
  const item = operations[operation];
  if (!item && operation !== 'hub') throw new Error('Unknown operation');
  const meta = deliveryMetadata(operation);
  const schema = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: meta.title, url: meta.canonical, description: meta.description, image: meta.image, inLanguage: 'pt-BR' };
  const breadcrumb = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Início', item: 'https://varandaype.com/' }, { '@type': 'ListItem', position: 2, name: 'Delivery', item: 'https://varandaype.com/delivery/' }, ...(item ? [{ '@type': 'ListItem', position: 3, name: item.name, item: meta.canonical }] : [])] };
  return `<main class="router-shell" data-delivery-operation="${operation}">
    <a class="router-back" href="${item ? '/delivery/' : '/'}">← ${item ? 'Outras operações' : 'Voltar ao site'}</a>
    <header><p class="router-brand">${escapeHtml(item?.name || 'Varanda Ypê · Delivery')}</p><h1>${escapeHtml(item?.headline || 'O que você vai pedir hoje?')}</h1><p>${escapeHtml(item?.description || 'Escolha a operação para ver os canais de pedido.')}</p></header>
    <nav class="router-options" aria-label="${item ? 'Canais de pedido' : 'Operações de delivery'}">
    ${item ? item.destinations.map(id => { const d = destinations[id]; const link = `<a class="router-choice router-${d.partner}" data-destination="${id}" href="${escapeHtml(d.url)}"><span>${escapeHtml(d.label)}</span><span aria-hidden="true">↗</span></a>`; return d.partner === 'direct' ? `<div class="direct-order-wrapper">${link}<p class="direct-order-note" data-direct-order-note hidden></p></div>` : link; }).join('') : Object.entries(operations).map(([op, info]) => `<a class="router-choice router-operation" data-operation-link="${op}" href="${deliveryPath(op)}"><span>${escapeHtml(info.name)}</span><span aria-hidden="true">→</span></a>`).join('')}
    </nav>
    <p class="router-note">${item ? 'Cardápio, valores e entrega disponíveis no canal escolhido.' : 'Restaurante e Marmitaria têm cardápios e canais próprios.'}</p>
    ${item ? '' : '<p class="router-note router-rotisseria-note">Aos domingos: <a href="/rotisseria/">Rotisseria &amp; Assados</a>, por peso, das 11h às 15h.</p>'}
    <footer><a href="/privacidade/">Privacidade</a><details><summary>Preferências de medição</summary><p>A medição está ativa por padrão. Você pode desligar a medição e os anúncios aqui.</p><div class="router-consent"><button type="button" data-consent="denied">Não quero ser rastreado</button><button type="button" data-consent="granted">Voltar a ser rastreado</button></div><p data-consent-status role="status"></p></details></footer>
    <pre data-debug hidden></pre>
    <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
    <script type="application/ld+json">${JSON.stringify(breadcrumb).replace(/</g, '\\u003c')}</script>
  </main>`;
}
