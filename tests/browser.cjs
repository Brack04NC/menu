'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { before, after, test } = require('node:test');
const { chromium } = require('playwright');

const dist = path.resolve(__dirname, '../dist');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf'
};
const fixtureQuery = '?q=orari&category=eventi&sort=recenti&ref=home#orari';
let browser;
let origin;
let server;
let moduleMarkup;
let manifest;
let configuredOrigin;

async function serve(request, response) {
  const { pathname } = new URL(request.url, origin);
  if (pathname === '/ristorante/') {
    response.writeHead(200, { 'Content-Type': mime['.html'] });
    response.end(`<!doctype html>
      <html lang="it">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Ristorante</title>
        <link rel="stylesheet" href="/${manifest.css}">
        <style>
          body { margin: 0; }
          h2 { color: #35365c; }
          .colonna { width: 620px; max-width: 100%; margin-inline: auto; }
        </style>
      </head>
      <body><h2 id="orari">Orari del ristorante</h2>
        <button id="host-contact">Contatti</button>
        <div class="colonna">${moduleMarkup}</div>
      </body></html>`);
    return;
  }
  const filename = path.resolve(dist, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
  if (!filename.startsWith(dist + path.sep)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const data = await fs.readFile(filename);
    response.writeHead(200, { 'Content-Type': mime[path.extname(filename)] || 'application/octet-stream' });
    response.end(data);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
}

before(async () => {
  manifest = JSON.parse(await fs.readFile(path.join(dist, 'asset-manifest.json'), 'utf8'));
  moduleMarkup = await fs.readFile(path.join(dist, 'menu/module.html'), 'utf8');
  configuredOrigin = new URL(manifest.canonical.it).origin;
  server = http.createServer(serve);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});

after(async () => {
  try {
    await browser?.close();
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
  }
});

async function withPage(options, run) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options });
  try {
    await context.route('**/*', async route => {
      const target = new URL(route.request().url());
      if (target.origin === origin) return route.continue();
      // Serve requests for the fragment's configured host from the same local build.
      if (target.origin === configuredOrigin) {
        const response = await context.request.get(origin + target.pathname, { maxRedirects: 0 });
        return route.fulfill({ response });
      }
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await run(page);
    assert.deepEqual(errors, [], 'Browser errors');
  } finally {
    await context.close();
  }
}

async function open(page, route, { interactive = true } = {}) {
  const response = await page.goto(origin + route);
  assert.equal(response.status(), 200);
  if (interactive) await page.locator('#lume-menu[data-mounted="true"]').waitFor();
}

async function closeModuleDish(page) {
  await page.evaluate(() => {
    window.moduleRestored = false;
    window.addEventListener('popstate', () => {
      requestAnimationFrame(() => { window.moduleRestored = true; });
    }, { once: true });
  });
  await page.keyboard.press('Escape');
  await page.locator('#lm-dish-dialog[open]').waitFor({ state: 'detached' });
  await page.waitForFunction(() => window.moduleRestored === true);
}

test('opening the QR at 320px and choosing a category returns to its dishes', { timeout: 20000 }, async () => {
  await withPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }, async page => {
    await open(page, '/menu/?mode=table');
    assert.equal(await page.locator('#lume-menu.lm-compact').count(), 1);
    assert.equal(await page.locator('.lm-feature:visible').count(), 0);
    const firstDish = page.locator('#lm-item-burrata');
    await page.locator('#lm-section-vini').scrollIntoViewIfNeeded();
    assert.ok((await firstDish.boundingBox()).y < 0, 'Start with the first dish above the viewport');
    await page.locator('.lm-mobile-categories [data-category="antipasti"]').tap();
    await page.waitForFunction(() => {
      const card = document.querySelector('#lm-item-burrata')?.getBoundingClientRect();
      const bar = document.querySelector('.lm-category-shell').getBoundingClientRect();
      return card && card.top >= bar.bottom && card.top < window.innerHeight;
    }, null, { timeout: 4000 });
    assert.equal(await page.locator('.lm-card').count(), 3);
    assert.equal(await page.locator('.lm-mobile-categories [data-category="antipasti"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  });
});

test('the 620px module fits a desktop column and preserves its landing URL', { timeout: 20000 }, async () => {
  await withPage({ viewport: { width: 1366, height: 800 }, colorScheme: 'light' }, async page => {
    const route = '/ristorante/' + fixtureQuery;
    await page.addInitScript(() => {
      window.addEventListener('popstate', () => {
        if (window.focusHostOnBack) requestAnimationFrame(() => document.getElementById('host-contact').focus());
      });
    });
    await open(page, route);
    const root = page.locator('#lume-menu');
    const allDishes = await root.locator('.lm-card').count();
    assert.equal(allDishes, 27);
    assert.equal(page.url(), origin + route);
    const geometry = await root.evaluate(element => {
      const column = element.parentElement.getBoundingClientRect();
      const actions = element.querySelector('.lm-topbar-actions').getBoundingClientRect();
      const feature = element.querySelector('.lm-feature');
      return {
        width: column.width,
        fits: element.scrollWidth <= column.width && actions.right <= column.right,
        hostColor: getComputedStyle(document.getElementById('orari')).color,
        featureColor: getComputedStyle(feature).color,
        titleColor: getComputedStyle(feature.querySelector('h2')).color
      };
    });
    assert.equal(geometry.width, 620);
    assert.equal(geometry.fits, true);
    assert.equal(geometry.hostColor, 'rgb(53, 54, 92)');
    assert.equal(geometry.titleColor, geometry.featureColor);
    assert.notEqual(geometry.titleColor, geometry.hostColor);

    await root.locator('[data-field="query"]').fill('tagliatelle');
    await page.waitForFunction(count =>
      document.querySelectorAll('.lm-card').length < count && document.querySelector('#lm-item-tagliatelle'),
      allDishes);
    const opener = root.locator('#lm-item-tagliatelle .lm-card-title a');
    await opener.click();
    await root.locator('#lm-dish-dialog[open]').waitFor();
    assert.equal(page.url(), origin + route);
    await closeModuleDish(page);
    assert.equal(await opener.evaluate(element => element === document.activeElement), true);

    await opener.click();
    await root.locator('#lm-dish-dialog[open]').waitFor();
    await page.evaluate(() => { window.focusHostOnBack = true; });
    await closeModuleDish(page);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'host-contact');
    assert.equal(page.url(), origin + route);
  });
});

for (const language of ['it', 'en']) {
  const menuPath = language === 'it' ? '/menu/' : '/menu/en/';

  test(`printing the dark ${language.toUpperCase()} menu includes all dishes, even with a search active`, { timeout: 20000 }, async () => {
    await withPage({ colorScheme: 'dark', viewport: { width: 1280, height: 900 } }, async page => {
      await open(page, menuPath);
      assert.equal(await page.locator('#lume-menu').getAttribute('data-theme'), 'dark');
      const query = page.locator('[data-field="query"]');
      await query.fill('burrata');
      await page.waitForFunction(() => {
        const cards = document.querySelectorAll('.lm-card');
        return cards.length > 0 && cards.length < 27 && document.querySelector('#lm-item-burrata');
      });
      const filtered = await page.locator('.lm-card').count();
      await page.emulateMedia({ media: 'print' });
      await page.evaluate(() => {
        window.addEventListener('beforeprint', () => {
          const titles = [...document.querySelectorAll('.lm-card-title .lm-static-only')];
          window.printLayout = {
            visibleTitles: titles
              .filter(title => title.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
              .map(title => title.textContent.trim()),
            skipHidden: getComputedStyle(document.querySelector('.lm-skip')).display === 'none',
            backdrop: getComputedStyle(document.body).backgroundColor,
            cardBackdrop: getComputedStyle(document.querySelector('.lm-card')).backgroundColor,
            expandedDetails: document.querySelectorAll('.lm-fallback-details[open]').length
          };
        }, { once: true });
      });

      const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true });
      assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
      const layout = await page.evaluate(() => window.printLayout);
      assert.equal(layout.visibleTitles.length, 27);
      assert.match(layout.visibleTitles[0], /^Burrata/);
      assert.equal(layout.expandedDetails, 27);
      assert.equal(layout.skipHidden, true);
      assert.equal(layout.backdrop, 'rgb(255, 255, 255)');
      assert.equal(layout.cardBackdrop, 'rgb(255, 255, 255)');
      assert.equal(await page.locator('.lm-card').count(), filtered, 'Restore the search after printing');
      assert.equal(await query.inputValue(), 'burrata');
    });
  });

  test(`the ${language.toUpperCase()} QR page has a working static menu without JavaScript`, { timeout: 20000 }, async () => {
    await withPage({ javaScriptEnabled: false, viewport: { width: 320, height: 568 } }, async page => {
      await open(page, menuPath + '?mode=table', { interactive: false });
      assert.equal(await page.locator('#lume-menu').getAttribute('lang'), language);
      assert.equal(await page.locator('.lm-card:visible').count(), 27);
      const summary = page.locator('#lm-summary-burrata');
      await summary.focus();
      await summary.press('Enter');
      assert.equal(await page.locator('#lm-details-burrata[open]').count(), 1);
      assert.equal(await page.locator('#lm-details-burrata .lm-detail-allergens:visible').count(), 1);
    });
  });
}
