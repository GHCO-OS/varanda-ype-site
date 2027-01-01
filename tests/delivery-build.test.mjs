import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { destinations, operations } from '../shared/delivery.js';
test('SSG canonical, one GTM, no React/fonts, native destinations and minimal payload',()=>{
  for(const op of ['hub',...Object.keys(operations)]) {
    const path=op==='hub'?'/delivery/':`/delivery/${op}/`;
    const html=fs.readFileSync(`dist${path}index.html`,'utf8');
    assert.equal((html.match(/<h1>/g)||[]).length,1);
    assert.ok(html.includes(`rel="canonical" href="https://varandaype.com${path}"`));
    assert.equal((html.match(/'GTM-56F5TM96'/g)||[]).length,1);
    assert.ok(!html.includes('/assets/index-')); assert.ok(!html.includes('fonts.googleapis.com'));
    assert.ok(!html.includes('{{delivery:'));
    for(const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) assert.ok(['CollectionPage','BreadcrumbList'].includes(JSON.parse(match[1])['@type']));
    for(const id of operations[op]?.destinations || []) assert.ok(html.includes(destinations[id].url.replace(/&/g,'&amp;')));
    // Meta Pixel loader (index.html <head>) sobrevive ao strip de head das
    // páginas de delivery: sem ele, as audiências de site não populam.
    assert.ok(html.includes('1385099743118536'));
    assert.ok(html.includes('connect.facebook.net/en_US/fbevents.js'));
  }
  // Perf budget for dist/delivery-assets/client.js (gzip). Started at 4096 bytes;
  // legitimate feature growth already pushed it past that twice (WhatsApp ordering +
  // opening hours, then the 2026-12-02 LGPD consent banner fix) without anyone revisiting
  // the number, so CI stayed red for unrelated reasons. Raised to 6144 on 2026-12-05 to
  // match current size (~5.7 KB) with headroom; raised to 8192 on 2026-12-07 for the
  // Meta Pixel module (shared/meta-pixel.js) imported by the delivery client; raised to
  // 8500 on 2026-12-09 for the Meta CAPI relay (shared/meta-capi-event.js) added to the
  // same module — bump again deliberately if it's exceeded.
  assert.ok(gzipSync(fs.readFileSync('dist/delivery-assets/client.js')).length<8500);
});
test('HomePage preserves existing content and links to vacancies',()=>{
  const after=fs.readFileSync('src/App.jsx','utf8');
  const section=s=>s.slice(s.indexOf('export function HomePage()'),s.indexOf('export function PrivacyPage()')).replace(/\r\n/g,'\n');
  // Reviewed Home changes: trabalhe-conosco link, accessible restaurant photo gallery, the
  // 2026-11-03 home simplification (single hero CTA, "O que a casa tem" gallery, "Onde
  // atende e quando" visit section), the 2026-11-03 removal of all Burgers N' Smoke
  // mentions (brand discontinued), the 2026-11-03 removal of TripAdvisor plus the
  // icon-led footer "Siga e fale com a gente" social grid (Instagram highlighted), the
  // 2026-11-03 photo/layout refresh (costela hero photo, bento-style "O que a casa
  // tem" with real photography only, dead stock-photo arrays removed), and the
  // 2026-11-06 nav cleanup (drop Empresas/Pedido online/Contato, add Marmitaria) plus
  // the footer commercial email, and the 2026-11-12 hero CTA rename ("Pedir delivery")
  // plus the "ou reserve sua mesa pelo WhatsApp" secondary link, and the
  // 2026-11-30 responsive -sm photos for the 3 "O que a casa tem" bento cards
  // PageSpeed flagged as oversized on mobile (espaço kids, Chopp/porções,
  // Grelhados e executivos), and the 2026-12-05 "Ceia de Natal" launch (nav link,
  // and the natal-promo-banner section linking to /natal/), followed by the
  // supplied boneless-roast photo with a responsive, versioned image component, and the
  // 2026-12-07 Monday marmitaria hours fix (segunda 11h–14h; terça a domingo 11h–14h30), and the
  // 2026-12-08 editorial refresh (family tagline, delivery-first hero, two colored cards for
  // delivery/retirada vs. salão, no order-benefits strip, no discovery-links or payments
  // blocks on the home, no Pinterest, Empresas parked for 2027), and the 2026-12-09
  // footer "Gerenciar cookies" link (reopens the consent dialog via
  // vy:open-cookie-settings instead of a permanent floating pill), and the 2026-12-10
  // happy-hour-promo-banner section (the home page had no link at all to the existing
  // /happy-hour/ page — this gives it the same promo-banner treatment as Natal), revised
  // same day to drop the promo-art image in favor of real, readable text (a price list)
  // instead of leaving the offer prices baked into a flat picture.
  assert.ok(section(after).includes('<a href="/trabalhe-conosco/">Trabalhe Conosco</a>'));
  const preserved = section(after).replace('            <a href="/trabalhe-conosco/">Trabalhe Conosco</a>\n', '');
  assert.ok(section(after).includes('<AmbienceGallery />'));
  assert.ok(!section(after).toLowerCase().includes('burger'));
  assert.ok(!section(after).toLowerCase().includes('tripadvisor'));
  // 2026-12-25: Christmas nav link and banner replaced by the Réveillon ones.
  // 2026-12-26: banner now announces the published Réveillon menu.
  // 2027-01-01: Réveillon link and banner removed.
  // 2026-12-26: plus the year-end hours cards (YearEndHours).
  assert.equal(createHash('sha256').update(preserved).digest('hex'),'6b24cb0f5395f5205f9ec0d50e628d197542e95fc0fd44240b4298a708b0a7e4');
});
