export const destinations = Object.freeze({
  expresso_varanda: { operation: 'restaurante', partner: 'direct', label: 'Pedir direto', url: 'https://pedido.brendi.com.br/varandaype/?utm_source=website' },
  ifood_restaurante: { operation: 'restaurante', partner: 'ifood', label: 'Pedir no iFood', url: 'https://www.ifood.com.br/delivery/link-cardapio/sitemercado/2ba9a14c-3df9-4725-8b6b-1294c2c1b156' },
  food99_restaurante: { operation: 'restaurante', partner: '99food', label: 'Pedir no 99Food', url: 'https://oia.99app.com/dlp9/C94oJv?area=BR' },
  brendi_marmitas: { operation: 'marmitas', partner: 'direct', label: 'Ver cardápio e pedir online', url: 'https://pedido.brendi.com.br/varandaype/?utm_source=website&utm_medium=referral&utm_campaign=marmitas_direto' },
  food99_marmitas: { operation: 'marmitas', partner: '99food', label: 'Pedir no 99Food', url: 'https://oia.99app.com/dlp9/ceXoR0?area=BR' },
});
export const operations = Object.freeze({
  restaurante: { name: 'Restaurante Varanda Ypê', headline: 'Como você prefere pedir hoje?', description: 'Escolha seu canal de pedido.', destinations: ['expresso_varanda', 'ifood_restaurante', 'food99_restaurante'] },
  marmitas: { name: 'Marmitas em Campinas | Varanda Ypê', headline: 'Marmitas no Jardim Aurélia, Campinas', description: 'Marmitas e marmitex de comida caseira em Campinas. Pedidos pelo WhatsApp do Expresso das 9h às 14h, com entregas a partir das 11h. Escreva ou mande áudio para fazer seu pedido. Consulte também nosso cardápio online e o 99Food.', destinations: ['brendi_marmitas', 'food99_marmitas'] },
});
export const campaignKeys = ['utm_source','utm_medium','utm_campaign','utm_id','utm_content','utm_term','utm_source_platform','gclid','gbraid','wbraid','fbclid','campaign_id','campaign_name','adgroup_id','adset_id','ad_id','ad_name','placement','site_source','keyword','matchtype','device','network'];
export const clickKeys = ['gclid','gbraid','wbraid','fbclid'];
export function campaignParams(search, adsAllowed = true) {
  const params = new URLSearchParams(search);
  return Object.fromEntries(campaignKeys.filter(key => adsAllowed || !clickKeys.includes(key)).flatMap(key => {
    const value = params.get(key)?.trim();
    return value ? [[key, value.slice(0, 256).replace(/[\u0000-\u001f]/g, '')]] : [];
  }));
}
export function deliveryPath(operation = 'hub') {
  return operation === 'hub' ? '/delivery/' : `/delivery/${operation}/`;
}
export function fillDestinations(template) {
  return template.replace(/\{\{delivery:([a-z0-9_]+)\}\}/g, (_, id) => {
    if (!destinations[id]) throw new Error(`Unknown destination: ${id}`);
    return destinations[id].url;
  });
}
