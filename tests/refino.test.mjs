import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('src/App.jsx', 'utf8');
const css = fs.readFileSync('src/styles.css', 'utf8');
const reveal = fs.readFileSync('src/Reveal.jsx', 'utf8');

test('home tem seção Da nossa família para a sua mesa, só com fatos do repo', () => {
  assert.match(app, /id="familia"/);
  assert.match(app, /Da nossa família para a sua mesa/);
  assert.match(app, /Cozinha da Chef Elisângela/);
  assert.match(app, /Costela Família e Picanha Família, com 700 g ou mais de carne/);
  assert.match(app, /href="\/chef-elisangela\/"/);
  // Nada de história inventada na seção Família: sem fundação, datas ou prêmios.
  const start = app.indexOf('id="familia"');
  const end = app.indexOf('id="ambiente"', start);
  const family = app.slice(start, end);
  assert.doesNotMatch(family, /fundad[oa]/i);
  assert.doesNotMatch(family, /desde 19\d\d|desde 20\d\d/i);
  assert.doesNotMatch(family, /prêmio|premia/i);
  assert.doesNotMatch(family, /depoimento/i);
});

test('home tem faixa Marmitaria/Rotisseria com horários do repo e CTAs', () => {
  assert.match(app, /id="dia-a-dia"/);
  assert.match(app, /Marmitaria todos os dias, rotisseria no domingo/);
  assert.match(app, /Todos os dias, das 11h às 14h30/);
  assert.match(app, /Domingos, das 11h às 15h/);
  assert.match(app, /href="\/marmitaria\/"/);
  assert.match(app, /href="\/rotisseria\/"/);
  assert.match(app, /href="\/delivery\/marmitas\/"/);
});

test('ordem das seções na home: hero, cardápio, dia a dia, horários, Natal, família, prova social, rodapé', () => {
  const order = [
    'id="inicio"',
    'id="cardapio"',
    'id="dia-a-dia"',
    'id="horarios"',
    'natal-promo-banner',
    'id="familia"',
    'id="ambiente"',
    'social-proof-title',
    'id="contato"',
  ];
  const positions = order.map((marker) => app.indexOf(marker));
  for (const [index, position] of positions.entries()) {
    assert.ok(position > -1, `seção ausente: ${order[index]}`);
    if (index > 0) assert.ok(position > positions[index - 1], `${order[index]} fora de ordem`);
  }
});

test('Reveal usa IntersectionObserver e respeita prefers-reduced-motion', () => {
  assert.match(reveal, /IntersectionObserver/);
  assert.match(reveal, /prefers-reduced-motion: reduce/);
  assert.match(reveal, /is-visible/);
  // O conteúdo nasce sem a classe .reveal no HTML pré-renderizado.
  assert.match(reveal, /mounted \? `reveal/);
});

test('CSS tem reveal suave, scroll suave e reduced-motion', () => {
  assert.match(css, /prefers-reduced-motion: no-preference/);
  assert.match(css, /scroll-behavior: smooth/);
  assert.match(css, /\.reveal \{/);
  assert.match(css, /\.reveal\.is-visible/);
  assert.match(css, /transition:\s*opacity 0\.35s ease/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /open-dot-pulse/);
  assert.match(css, /\.site-header\.is-scrolled/);
  assert.match(css, /\.gallery-card:hover/);
  assert.match(css, /transform: translateY\(-4px\)/);
});

test('rodapé rico: colunas Navegue, A casa, Horários e Contato, e linha Garcia & Co', () => {
  assert.match(app, /<h3>Navegue<\/h3>/);
  assert.match(app, /<h3>A casa<\/h3>/);
  assert.match(app, /<h3>Horários<\/h3>/);
  assert.match(app, /<h3>Contato<\/h3>/);
  assert.match(app, /Garcia &amp; Co — Varanda Ypê, Campinas/);
  assert.match(app, /Av\. Brigadeiro Rafael Tobias de Aguiar, 1121 - Jardim Aurélia, Campinas\/SP · CEP 13033-010/);
  assert.match(app, /href="tel:\+551931991971"/);
  assert.match(app, /href="mailto:comercial@varandaype\.com"/);
  assert.match(css, /\.footer-bottom/);
});

test('preços, horários e links de pedido não foram alterados', () => {
  const delivery = fs.readFileSync('shared/delivery.js', 'utf8');
  assert.match(app, /R\$ 35,90/);
  assert.match(app, /18h às 22h30/);
  assert.match(app, /https:\/\/wa\.me\/551931991971/);
  assert.match(delivery, /pedido\.brendi\.com\.br\/varandaype/);
  assert.match(app, /initMetaPixel|trackMetaViewContent/);
});
