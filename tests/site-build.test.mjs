import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function htmlFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? htmlFiles(file) : entry.name.endsWith('.html') ? [file] : [];
  });
}

test('prerendered image sources and fallbacks exist in the deployed build', () => {
  for (const file of htmlFiles('dist')) {
    const html = fs.readFileSync(file, 'utf8');
    for (const tag of html.matchAll(/<(?:img|source)\b[^>]*>/g)) {
      for (const attribute of tag[0].matchAll(/\b(?:src|srcset)="([^"]+)"/gi)) {
        for (const candidate of attribute[1].split(',')) {
          const url = candidate.trim().split(/\s+/)[0];
          if (url.startsWith('/') && !url.startsWith('//')) {
            assert.ok(fs.existsSync(path.join('dist', url)), `${file}: missing image ${url}`);
          }
        }
      }
    }
  }
});

test('home preloads its actual eager hero and hours does not preload below-fold art', () => {
  const home = fs.readFileSync('dist/index.html', 'utf8');
  const preload = home.match(/<link rel="preload" as="image"[^>]*>/)?.[0];
  assert.ok(preload?.includes('prato-familia-costela-picanha-varanda-ype-campinas-sm.webp'));
  assert.ok(!preload.includes('chorizo'));
  const hours = fs.readFileSync('dist/horarios/index.html', 'utf8');
  assert.ok(!/<link rel="preload" as="image"/.test(hours));
});

test('all React-prerendered pages hydrate instead of replacing their HTML', () => {
  const bootstrap = fs.readFileSync('src/main.jsx', 'utf8');
  assert.match(bootstrap, /if \(root\.hasChildNodes\(\)\)\s*\{\s*hydrateRoot\(root, app\)/);
});

test('Happy Hour uses the corrected Wednesday/Thursday art and a fresh share URL', () => {
  const html = fs.readFileSync('dist/happy-hour/index.html', 'utf8');
  assert.ok(html.includes('/promos/happy-hour-qua-qui-varanda-ype.webp'));
  assert.ok(html.includes('https://varandaype.com/promos/happy-hour-qua-qui-varanda-ype.png'));
  assert.ok(!html.includes('/promos/happy-hour-varanda-ype.'));
});

test('restaurant structured hours match the confirmed lunch and dinner schedule', () => {
  const html = fs.readFileSync('dist/index.html', 'utf8');
  const schemas = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match => JSON.parse(match[1]));
  const restaurant = schemas.find(schema => schema['@type'] === 'Restaurant');
  assert.ok(restaurant);
  const hours = restaurant.openingHoursSpecification;
  const dinner = hours.find(period => period.opens === '18:00');
  assert.deepEqual(dinner.dayOfWeek, ['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
  assert.equal(dinner.closes, '22:30');
  for (const day of ['Saturday', 'Sunday']) {
    assert.ok(hours.some(period => period.dayOfWeek === day && period.opens === '11:00' && period.closes === '15:00'));
  }
});

test('Réveillon page replaces Christmas and publishes the menu with its photos', () => {
  const html = fs.readFileSync('dist/reveillon/index.html', 'utf8');
  assert.ok(html.includes('Encomendas até 29/12, até 18h'));
  assert.ok(html.includes('Ceia Mar &amp; Massa') && html.includes('Ceia da Casa'));
  for (const [, src] of html.matchAll(/src="(\/reveillon\/[^"]+)"/g)) assert.ok(fs.statSync(`dist${src}`).size > 0, src);
  assert.ok(!fs.existsSync('dist/natal/index.html'));
  assert.match(fs.readFileSync('public/_redirects', 'utf8'), /^\/natal\/ \/reveillon\/ 302$/m);
});
