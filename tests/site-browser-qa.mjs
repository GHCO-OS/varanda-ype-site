import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const main = process.argv[2] || 'http://127.0.0.1:4175';
const news = process.argv[3] || 'http://127.0.0.1:4322';
const output = path.resolve('.codex/qa-corrections');
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
await context.route(/googletagmanager|google-analytics|cloudflareinsights|connect\.facebook/, route => route.abort());
const page = await context.newPage();
const report = { at: new Date().toISOString(), main, news, pages: [], hydration: [], interactions: [], failures: [] };
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error' && /hydration|#418|#423|#425|didn't match/i.test(message.text())) errors.push(message.text());
});

async function sitemap(base, pathname) {
  const response = await context.request.get(`${base}${pathname}`);
  assert.equal(response.status(), 200);
  return page.evaluate(xml => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Invalid sitemap XML');
    return [...doc.documentElement.children].map(el => [...el.children].find(child => child.tagName === 'loc')?.textContent).filter(Boolean).map(href => new URL(href).pathname);
  }, await response.text());
}

async function checkPage(base, pathname) {
  errors.length = 0;
  await page.setViewportSize({ width: 390, height: 844 });
  const response = await page.goto(`${base}${pathname}`, { waitUntil: 'networkidle' });
  const row = { url: `${base}${pathname}`, status: response.status(), layouts: [] };
  row.content = await page.evaluate(async () => {
    for (const image of document.images) image.loading = 'eager';
    await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
    return {
      h1: document.querySelectorAll('h1').length,
      canonical: document.querySelector('link[rel="canonical"]')?.href,
      brokenImages: [...document.images].filter(image => !image.naturalWidth).map(image => image.currentSrc || image.src),
    };
  });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: width > 1000 ? 1000 : 844 });
    row.layouts.push(await page.evaluate(() => ({ width: innerWidth, clientWidth: document.documentElement.clientWidth, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth })));
  }
  row.errors = [...errors];
  const passed = row.status === 200 && row.content.h1 === 1 && row.content.brokenImages.length === 0 && row.layouts.every(view => view.overflow <= 1) && row.errors.length === 0;
  if (!passed) report.failures.push(row);
  if (['/', '/menu/', '/natal/', '/grelhados-campinas/', '/happy-hour/', '/horarios/', '/news/'].includes(pathname)) {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width > 1000 ? 1000 : 844 });
      await page.screenshot({ path: path.join(output, `${pathname.replaceAll('/', '-') || 'home'}-${width}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
    }
  }
  report.pages.push(row);
  console.log(JSON.stringify({ pathname, passed, broken: row.content.brokenImages, overflow: row.layouts.filter(view => view.overflow > 1), errors: row.errors }));
}

try {
  await page.goto(main, { waitUntil: 'networkidle' });
  for (const pathname of await sitemap(main, '/sitemap.xml')) await checkPage(main, pathname);
  for (const pathname of await sitemap(news, '/news/sitemap-0.xml')) await checkPage(news, pathname);

  for (const pathname of ['/', '/menu/', '/natal/', '/trabalhe-conosco/', '/marmitaria/']) {
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/assets/index-*.js', async route => { await held; await route.continue(); });
    await page.goto(`${main}${pathname}`, { waitUntil: 'commit' });
    await page.locator('#root main').waitFor({ state: 'attached' });
    await page.evaluate(() => { window.__initialMain = document.querySelector('#root main'); });
    release();
    await page.waitForLoadState('networkidle');
    const preserved = await page.evaluate(() => window.__initialMain === document.querySelector('#root main') && window.__initialMain.isConnected);
    report.hydration.push({ pathname, preserved });
    assert.ok(preserved, `${pathname}: server-rendered main was replaced`);
    await page.unroute('**/assets/index-*.js');
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(main, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Abrir menu', exact: true }).click();
  assert.equal(await page.locator('.nav-toggle').getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.nav-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => document.body.style.overflow), '');
  assert.equal(await page.locator('a[href*="burgersnsmoke"]').count(), 0);
  const photo = page.getByRole('button', { name: /Ampliar foto:/ }).first();
  await photo.click();
  assert.ok(await page.locator('.restaurant-gallery-dialog').evaluate(el => el.open));
  await page.keyboard.press('Escape');
  assert.ok(!await page.locator('.restaurant-gallery-dialog').evaluate(el => el.open));
  report.interactions.push('mobile menu, Escape, gallery and discontinued brand');

  await page.goto(`${main}/menu/`, { waitUntil: 'networkidle' });
  const input = page.getByRole('searchbox');
  await input.fill('fraldinha');
  assert.match(await page.locator('.menu-results').innerText(), /1 opções/);
  await input.fill('zzzinexistente');
  assert.ok(await page.locator('.menu-empty-state').isVisible());
  await page.getByRole('button', { name: 'Limpar filtros', exact: true }).click();
  assert.match(await page.locator('.menu-results').innerText(), /107 opções/);
  await page.locator('.menu-category-picker select').selectOption('la-carte');
  assert.equal(await page.locator('.online-menu-section').count(), 1);
  report.interactions.push('menu search, empty state, reset and categories');

  await page.goto(`${main}/natal/`, { waitUntil: 'networkidle' });
  await page.locator('a[href="#guarnicoes"]').first().click();
  const top = await page.locator('#guarnicoes').evaluate(el => el.getBoundingClientRect().top);
  assert.ok(top >= 60 && top < 150, `Christmas category target hidden: ${top}`);
  assert.equal(await page.locator('.natal-image-note').count(), 33);
  const opaque = await page.evaluate(async () => {
    const bad = [];
    for (const image of [...document.images].filter(image => image.alt)) {
      image.loading = 'eager';
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 48;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, 48, 48);
      const data = ctx.getImageData(0, 0, 48, 48).data;
      if (!data.some((value, index) => index % 4 === 3 && value < 245)) bad.push(image.alt);
    }
    return bad;
  });
  assert.deepEqual(opaque, []);
  report.interactions.push('Christmas anchors, all 33 notices and transparent photos');

  await page.route('**/news/search-index.json', async route => {
    await new Promise(resolve => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.goto(`${news}/news/busca/?q=risoto`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#search-results').getAttribute('aria-busy') === 'false');
  assert.equal(await page.locator('#search-results li').count(), 1);
  await page.getByRole('searchbox').fill('linguica');
  assert.equal(await page.locator('#search-results li').count(), 1);
  await page.getByRole('searchbox').fill('zzzinexistente');
  assert.ok(await page.locator('#search-empty').isVisible());
  await page.getByRole('searchbox').fill('');
  assert.ok(!await page.locator('#search-empty').isVisible());
  await page.unroute('**/news/search-index.json');
  await page.route('**/news/search-index.json', route => route.fulfill({ status: 503, body: 'Unavailable' }));
  await page.goto(`${news}/news/busca/?q=risoto`, { waitUntil: 'networkidle' });
  assert.match(await page.locator('#search-empty').innerText(), /indisponível/);
  await page.getByRole('searchbox').fill('outro');
  assert.match(await page.locator('#search-empty').innerText(), /indisponível/);
  report.interactions.push('News URL query, delayed index, accents, empty state and unavailable index');

  assert.equal(report.failures.length, 0, `${report.failures.length} page(s) failed responsive/image/hydration checks`);
  console.log(JSON.stringify({ pages: report.pages.length, failures: report.failures.length, hydration: report.hydration, interactions: report.interactions }));
} finally {
  await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
