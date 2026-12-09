import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { platforms } from '../shared/marketing-config.js';

test('marketing landings are static, canonical, noindex and keep real hrefs without JS', () => {
  for (const platform of [null, ...Object.keys(platforms)]) {
    const path = platform ? `dist/pedir/${platform}/index.html` : 'dist/pedir/index.html';
    const html = fs.readFileSync(path, 'utf8');
    const canonical = platform ? `https://varandaype.com/pedir/${platform}/` : 'https://varandaype.com/pedir/';
    assert.ok(html.includes(`rel="canonical" href="${canonical}"`));
    assert.ok(html.includes('name="robots" content="noindex,follow'));
    assert.equal((html.match(/GTM-56F5TM96/g) || []).length, 1); // exactly one container bootstrap
    assert.ok(html.includes('href="https://') || !platform);
  }
  // Perf budget for dist/marketing-assets/client.js (gzip). Raised to 9000 on
  // 2026-12-07 for the Meta Pixel module (shared/meta-pixel.js) imported by the
  // marketing client — same adjustment as the delivery client budget
  // (6144 → 8192); raised to 9500 on 2026-12-08 for the Microsoft Clarity
  // module (shared/clarity.js); raised to 10500 on 2026-12-09 for the
  // auto-on opt-out machinery (flag vy_tracking_optout, cookie cleanup e
  // revogação em src/marketing/consent.js); bump again deliberately if it's exceeded.
  assert.ok(gzipSync(fs.readFileSync('dist/marketing-assets/client.js')).length < 10500);
});

test('campaign parameters never enter canonical or sitemap', () => {
  const html = fs.readFileSync('dist/pedir/ifood/index.html', 'utf8');
  assert.equal(/canonical[^>]+(?:utm_|gclid|fbclid)/.test(html), false);
  const sitemap = fs.readFileSync('dist/sitemap.xml', 'utf8');
  assert.equal(sitemap.includes('/pedir/'), false);
  assert.equal(/utm_|gclid|fbclid/.test(sitemap), false);
});
