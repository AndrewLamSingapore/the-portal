import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.PORTAL_URL || 'https://the-portal-ten.vercel.app').replace(/\/$/, '');
const timeout = Number(process.env.SMOKE_TIMEOUT_MS || 15_000);
const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
const browser = await chromium.launch({
  headless: true,
  ...(proxyUrl ? { proxy: { server: proxyUrl } } : {})
});

try {
  const page = await browser.newPage({ ignoreHTTPSErrors: Boolean(proxyUrl) });
  const pageErrors = [];
  const generationRequests = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/artifact') {
      generationRequests.push(request.url());
    }
  });

  if (process.env.VERCEL_SHARE_URL) {
    await page.goto(process.env.VERCEL_SHARE_URL, { waitUntil: 'domcontentloaded', timeout });
  }

  const response = await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout });
  assert.equal(response?.status(), 200, 'browser navigation did not return HTTP 200');
  await page.waitForFunction(() => {
    const system = document.querySelector('#systemState')?.textContent || '';
    const status = document.querySelector('#status')?.textContent || '';
    return system !== 'CHECKING ARCHIVE' && !/^CONNECTING TO THE (?:STACKS|GRAPH)/.test(status);
  }, null, { timeout });

  const initialized = await page.locator('body').evaluate(() => ({
    system: document.querySelector('#systemState')?.textContent?.trim(),
    status: document.querySelector('#status')?.textContent?.trim(),
    cards: document.querySelectorAll('#grid .card').length,
    graphNodes: document.querySelectorAll('#graph .node').length
  }));
  assert.match(initialized.system || '', /^(ARCHIVE ONLINE|PRIVATE CABINET MODE)/);
  assert.doesNotMatch(initialized.status || '', /^CONNECTING TO THE (?:STACKS|GRAPH)/);
  assert.ok(initialized.cards > 0, 'browser initialized without archive cards');
  assert.ok(initialized.graphNodes > 0, 'browser initialized without graph nodes');
  assert.deepEqual(generationRequests, [], 'page initialization called POST /api/artifact');
  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join('; ')}`);

  console.log(`PASS: browser initialized (${initialized.cards} cards, ${initialized.graphNodes} graph nodes, ${initialized.system}).`);
  // Every formerly collapsed destination must remain discoverable without interaction.
  for (const width of [320, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [route, links] of [
      ['/', ['/local-discovery', '/#howToRead', '/living', '/inhabitants', 'https://github.com/AndrewLamSingapore/the-portal']],
      ['/observatory', ['/ai-biology', '/living', 'https://github.com/AndrewLamSingapore/the-portal']]
    ]) {
      await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout });
      await page.evaluate(() => document.fonts.ready);
      const header = page.locator('.public-header');
      const headerBox = await header.boundingBox();
      assert.ok(headerBox && headerBox.x >= -1 && headerBox.x + headerBox.width <= width + 1, `${route} ${width}px header: ${JSON.stringify(headerBox)}`);
      const nav = page.locator('.public-more-links');
      assert.equal(await nav.count(), 1, route);
      assert.ok(await nav.isVisible(), route);
      assert.equal(await nav.locator('a').count(), links.length, route);
      for (const href of links) {
        const link = nav.locator('a[href="' + href + '"]');
        assert.ok(await link.isVisible(), href);
        const box = await link.boundingBox();
        assert.ok(box && box.x >= -1 && box.x + box.width <= width + 1, `${route} ${width}px ${href} fits viewport: ${JSON.stringify(box)}`);
      }
      assert.equal(await page.locator('.public-header details.public-more').count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
  }
  console.log('PASS: secondary public navigation remains visible at mobile and desktop widths.');
  // Use a fresh anonymous context: a protected preview share must not certify production.
  if (!process.env.VERCEL_SHARE_URL) {
    for (const width of [320, 390, 768, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      try {
        const visitor = await context.newPage();
        const response = await visitor.goto(base + '/local-discovery', { waitUntil: 'domcontentloaded', timeout });
        assert.equal(response?.status(), 200);
        assert.equal(new URL(visitor.url()).origin, new URL(base).origin);
        assert.ok(await visitor.locator('h1').first().isVisible());
        assert.equal(await visitor.locator('main details').count(), 0);
        const concealed = await visitor.locator('main').evaluate(root => [...root.querySelectorAll('h1,h2,h3,h4,p,li,dt,dd,label,figcaption')].filter(el => {
          if (!el.textContent.trim() || el.closest('.sr-only,.visually-hidden,svg')) return false;
          for (let n=el;n;n=n.parentElement) {
            const s=getComputedStyle(n);
            if (n.hidden || n.getAttribute('aria-hidden')==='true' || s.display==='none' || ['hidden','collapse'].includes(s.visibility) || s.contentVisibility==='hidden' || Number(s.opacity)===0) return true;
          }
          return false;
        }).map(el=>el.textContent.trim().slice(0,100)));
        assert.deepEqual(concealed, [], 'Concealed public discovery content');
        assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      } finally { await context.close(); }
    }
  }


} finally {
  await browser.close();
}
