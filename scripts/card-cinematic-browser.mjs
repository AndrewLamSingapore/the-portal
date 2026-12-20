/**
 * Fresh card links must be usable before any first-visit opening animation.
 * Real client/assets + deployment headers, local deterministic API fixtures.
 * Fresh browser contexts have no seeded storage; all writes/external requests
 * are blocked. No generation, account, message, or production calls occur.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = process.env.PORTAL_CARD_INTRO_REPORT_DIR || path.join(tmpdir(), 'portal-card-intro');
const artifact = {
  id: 'cinematic-regression-card',
  title: 'A Shared Signal',
  year: '1974',
  status: 'EXPLORING',
  persistence: 'ARCHIVE',
  evidence_level: 'AI-CURATED',
  description: 'The surviving specification describes a shared signal. Synthetic unsupported claim for disclosure testing.',
  provenance: 'An imagined archive record, not independently verified.',
  imagined_future: 'A shared signal arrives before a decision.',
  problem: 'Signals arrive late.',
  modern_descendant: 'Shared status displays.',
  concepts: ['coordination'],
  unresolved_question: 'Would an earlier signal change a decision?',
  sources: [], relationships: [], connections: [], lifecycle: [], recurrence_conditions: [],
};
const graph = { nodes: [artifact], edges: [] };
const config = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const securityHeaders = Object.fromEntries(
  config.headers.find(rule => rule.source === '/(.*)').headers.map(({ key, value }) => [key, value]),
);
assert.ok(securityHeaders['Content-Security-Policy'], 'test must send the deployment CSP');
const contentTypes = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg',
};
const requests = [];
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  requests.push({ method: request.method, pathname: url.pathname });
  const json = (body, status = 200) => {
    response.writeHead(status, { ...securityHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify(body));
  };
  if (request.method !== 'GET') return json({ error: 'writes prohibited in navigation fixture' }, 405);
  if (url.pathname === '/api/archive') return json({ artifacts: [artifact], count: 1, temporal_graph: graph });
  if (url.pathname === '/api/graph') return json(graph);
  if (url.pathname === '/api/health') return json({ ok: true, product_version: '6.5.0' });
  if (url.pathname === '/api/trial') return json({ counts: { FAILED: 0, TOO_EARLY: 0, ARRIVED_QUIETLY: 0 } });
  if (url.pathname.startsWith('/api/')) return json({ error: 'unexpected fixture endpoint' }, 404);
  const publicRoutes = { '/local-discovery': 'local-discovery.html', '/local-discovery-zh': 'local-discovery-zh.html', '/ai-biology': 'ai-biology.html', '/evidence-lab': 'evidence-lab.html' };
  const relative = url.pathname === '/' || url.pathname.startsWith('/card/') ? 'index.html' : (publicRoutes[url.pathname] || url.pathname.slice(1));
  const target = path.resolve(root, relative);
  if (!target.startsWith(root + path.sep)) return json({ error: 'invalid path' }, 400);
  try {
    if (!statSync(target).isFile()) throw new Error('not a file');
    response.writeHead(200, {
      ...securityHeaders, 'Content-Type': contentTypes[path.extname(target)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(readFileSync(target));
  } catch {
    json({ error: 'not found' }, 404);
  }
});

mkdirSync(output, { recursive: true });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const edge = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
const results = [], observedStates = [], blockedRequests = [], runtimeErrors = [];
const check = async (name, body) => {
  try {
    await body();
    results.push({ name, status: 'PASS' });
    console.log('PASS ' + name);
  } catch (error) {
    results.push({ name, status: 'FAIL', error: String(error.message).split('\n').slice(0, 6).join('\n') });
    console.log('FAIL ' + name + ': ' + String(error.message).split('\n')[0]);
  }
};
let browser;
try {
  browser = await chromium.launch({ headless: true, ...(edge ? { executablePath: edge } : {}) });
  async function freshPage(viewport) {
    const context = await browser.newContext({ viewport, reducedMotion: 'no-preference', serviceWorkers: 'block' });
    assert.deepEqual(await context.storageState(), { cookies: [], origins: [] });
    await context.route('**/*', route => {
      const request = route.request();
      if (request.method() !== 'GET' || new URL(request.url()).origin !== base) {
        blockedRequests.push({ method: request.method(), url: request.url() });
        return route.abort('blockedbyclient');
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.on('pageerror', error => runtimeErrors.push(error.message));
    return { context, page };
  }
  for (const width of [320, 390, 768, 1440]) {
    for (const route of ['/local-discovery', '/local-discovery-zh']) {
      const { context, page } = await freshPage({ width, height: 900 });
      try {
        await check('public discovery visibility ' + route + ' ' + width, async () => {
        const response = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 15000 });
        assert.equal(response?.status(), 200);
        assert.equal(new URL(page.url()).origin, new URL(base).origin);
        assert.ok(await page.locator('h1').first().isVisible());
        assert.equal(await page.locator('main details').count(), 0);
        const concealed = await page.locator('main').evaluate(root => [...root.querySelectorAll('h1,h2,h3,h4,p,li,dt,dd,label,figcaption')].filter(el => {
          if (!el.textContent.trim() || el.closest('.sr-only,.visually-hidden,svg')) return false;
          for (let n=el;n;n=n.parentElement) {
            const s=getComputedStyle(n);
            if (n.hidden || n.getAttribute('aria-hidden')==='true' || s.display==='none' || ['hidden','collapse'].includes(s.visibility) || s.contentVisibility==='hidden' || Number(s.opacity)===0) return true;
          }
          return false;
        }).map(el=>el.textContent.trim().slice(0,100)));
        assert.deepEqual(concealed, [], 'Concealed public discovery content');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        });
      } finally { await context.close(); }
    }
  }
  for (const [device, viewport] of Object.entries({
    desktop: { width: 1440, height: 1000 }, mobile: { width: 390, height: 844 },
  })) {
    for (const [form, route] of [
      ['path', '/card/' + artifact.id], ['query', '/?card=' + artifact.id],
    ]) {
      const label = device + ' ' + form + ' fresh card link';
      const { context, page } = await freshPage(viewport);
      try {
        await page.goto(base + route, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.getElementById('drawer').classList.contains('open'), null, { timeout: 6000 });
        const state = await page.evaluate(() => ({
          introHidden: document.getElementById('portalCinematic').hidden,
          introActive: document.getElementById('portalCinematic').classList.contains('is-active'),
          bodyLocked: document.body.classList.contains('cinematic-locked'),
          seen: sessionStorage.getItem('portal-cinematic-seen'),
          title: document.getElementById('drawerTitle').textContent.trim(),
        }));
        observedStates.push({ label, ...state });
        await check(label + ' opens the intended card', () => assert.equal(state.title, artifact.title));
        await check(label + ' bypasses automatic intro without seeding storage', () => {
          assert.equal(state.introHidden, true);
          assert.equal(state.introActive, false);
          assert.equal(state.bodyLocked, false);
          assert.equal(state.seen, null);
        });
        await check(label + ' labels unsourced archival language before the description', async () => {
          const notice = page.locator('#drawer [data-evidence-boundary]');
          assert.equal(await notice.count(), 1);
          assert.match(await notice.textContent(), /Speculative reconstruction/);
          assert.match(await notice.textContent(), /not evidence that an object or archival record exists/);
          assert.equal(await notice.evaluate(node => Boolean(node.nextElementSibling?.textContent.includes('surviving specification'))), true);
        });
        await check(label + ' does not present missing or malformed sources as verified', async () => {
          const variants = await page.evaluate(base => {
            const render = value => {
              const template = document.createElement('template');
              template.innerHTML = detailMarkup(value);
              return { notice: template.content.querySelector('[data-evidence-boundary]')?.textContent || '',
                badge: template.content.querySelector('.badge')?.textContent || '' };
            };
            return [
              render({ ...base, evidence_level: 'HISTORICALLY-VERIFIED', sources: [] }),
              render({ ...base, evidence_level: 'HISTORICALLY-VERIFIED', sources: [null, { url: 'javascript:bad' }, { url: 'http://example.invalid' }] }),
              render({ ...base, evidence_level: 'HISTORICALLY-VERIFIED', sources: [{ title: 'A supplied source', url: 'https://example.invalid/source' }] }),
              render({ ...base, sources: 'invalid source list' }),
            ];
          }, artifact);
          assert.equal(variants[0].badge, 'UNVERIFIED RECORD');
          assert.match(variants[0].notice, /Source verification incomplete/);
          assert.equal(variants[1].badge, 'UNVERIFIED RECORD');
          assert.equal(variants[2].badge, 'HISTORICALLY-VERIFIED');
          assert.equal(variants[2].notice, '');
          assert.match(variants[3].notice, /Speculative reconstruction/);
        });
        await page.screenshot({ path: path.join(output, device + '-' + form + '.png') });
        await check(label + ' supports immediate pointer copy and close', async () => {
          await page.locator('#copyCardLink').click({ timeout: 1500 });
          await page.waitForFunction(() => /Link copied|Copy this link/.test(document.getElementById('copyCardState').textContent), null, { timeout: 1500 });
          await page.locator('#closeDrawer').click({ timeout: 1500 });
          assert.equal(await page.locator('#drawer').evaluate(node => node.classList.contains('open')), false);
          assert.equal(page.url(), base + '/');
        });
      } finally {
        await context.close();
      }
    }
    const { context, page } = await freshPage(viewport);
    try {
      await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#grid .card', { timeout: 6000 });
      await check(device + ' all primary navigation links fit and receive pointer input', async () => {
        const links = page.locator('.public-links a');
        assert.equal(await links.count(), 6, 'all primary destinations must remain present');
        for (const link of await links.all()) {
          const href = await link.getAttribute('href');
          await link.scrollIntoViewIfNeeded();
          const bounds = await link.boundingBox();
          assert.ok(bounds && bounds.x >= -1 && bounds.x + bounds.width <= viewport.width + 1, href + ' outside viewport');
          assert.ok(bounds.height >= 44, href + ' target shorter than 44 CSS pixels');
          await link.click({ trial: true, timeout: 3000 });
        }
      });
      await check(device + ' keyboard skip reaches main content', async () => {
        // Trial pointer scrolling can move the sequential keyboard starting
        // point. A real new public visit must start from a fresh document.
        await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#grid .card', { timeout: 6000 });
        const skip = page.locator('a.skip-link');
        const visited = [];
        for (let i = 0; i < 15; i++) {
          await page.keyboard.press('Tab');
          visited.push(await page.evaluate(() => ({tag:document.activeElement?.tagName,id:document.activeElement?.id,href:document.activeElement?.getAttribute('href')})));
          if (await skip.evaluate(node => node === document.activeElement)) break;
        }
        assert.ok(await skip.evaluate(node => node === document.activeElement), 'skip link not keyboard reachable: ' + JSON.stringify(visited));
        assert.ok(await skip.evaluate(node => { const r = node.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'focused skip link not exposed');
        await page.keyboard.press('Enter');
        await page.waitForURL('**/#main');
        const main = page.locator('#main');
        if (!await main.evaluate(node => node.contains(document.activeElement))) await page.keyboard.press('Tab');
        assert.ok(await main.evaluate(node => node.contains(document.activeElement)), 'skip did not advance focus into main');
      });
      await check(device + ' secondary navigation exposes each destination without disclosure', async () => {
        await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#grid .card', { timeout: 6000 });
        const nav = page.locator('.public-more-links');
        assert.equal(await nav.count(), 1);
        assert.equal(await page.locator('.public-header details.public-more').count(), 0);
        const expected = ['/local-discovery', '/#howToRead', '/living', '/inhabitants', 'https://github.com/AndrewLamSingapore/the-portal'];
        assert.equal(await nav.locator('a').count(), expected.length);
        for (const href of expected) {
          const link = nav.locator('a[href="' + href + '"]');
          assert.equal(await link.count(), 1, href);
          assert.ok(await link.isVisible(), href + ' is visible without interaction');
          assert.ok((await link.innerText()).trim(), 'navigation link must be named');
          await link.click({ trial: true, timeout: 3000 });
          await link.focus();
          assert.ok(await link.evaluate(node => node === document.activeElement), href + ' is keyboard focusable');
        }
        assert.ok(await nav.isVisible(), 'navigation remains exposed');
      });
      await check(device + ' public card drawer closes via pointer and Escape and restores focus', async () => {
        await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#grid .card', { timeout: 6000 });
        const card = page.locator('#grid button[data-id]').first();
        const drawer = page.locator('#drawer');
        const close = page.locator('#closeDrawer');
        assert.ok(await drawer.evaluate(node => node.inert), 'closed drawer must be inert');
        for (const mode of ['click','escape']) {
          await card.click();
          assert.equal(await drawer.getAttribute('aria-hidden'), 'false');
          assert.ok(await close.evaluate(node => node === document.activeElement), 'drawer initial focus absent');
          if (mode === 'click') await close.click();
          else await page.keyboard.press('Escape');
          assert.ok(await drawer.evaluate(node => node.inert), 'closed drawer must be inert');
          assert.equal(await drawer.getAttribute('aria-hidden'), 'true');
          assert.ok(await card.evaluate(node => node === document.activeElement), 'card focus not restored');
        }
      });
      await check(device + ' graph drawer restores focus to the redrawn node', async () => {
        await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#grid .card', { timeout: 6000 });
        const node = page.locator('#graph button[data-node]').first();
        const drawer = page.locator('#drawer');
        const close = page.locator('#closeDrawer');
        await node.waitFor({ state: 'visible', timeout: 6000 });
        const target = await node.boundingBox();
        assert.ok(target && target.width >= 44 && target.height >= 44, 'graph node must expose a 44px square hit target');
        for (const mode of ['click', 'escape']) {
          const id = await node.getAttribute('data-node');
          await node.click({ timeout: 6000 });
          assert.equal(await drawer.getAttribute('aria-hidden'), 'false');
          assert.ok(await close.evaluate(element => element === document.activeElement));
          if (mode === 'click') await close.click();
          else await page.keyboard.press('Escape');
          assert.equal(await drawer.getAttribute('aria-hidden'), 'true');
          assert.ok(await drawer.evaluate(element => element.inert));
          assert.equal(await page.evaluate(() => document.activeElement?.dataset.node), id,
            'graph focus must return to the replacement node after redraw');
        }
      });
      await check(device + ' delayed startup never replaces a visitor-owned drawer focus target', async () => {
        const fresh = await freshPage(viewport);
        let release;
        const held = new Promise(resolve => { release = resolve; });
        let intercepted;
        const started = new Promise(resolve => { intercepted = resolve; });
        try {
          await fresh.page.route('**/api/trial?*', async route => {
            intercepted();
            await held;
            await route.abort('failed');
          });
          await fresh.page.goto(base + '/', { waitUntil: 'domcontentloaded' });
          const card = fresh.page.locator('#grid button[data-id]').first();
          await card.waitFor({ state: 'visible', timeout: 6000 });
          await Promise.race([started, new Promise((_, reject) => setTimeout(() => reject(new Error('trial request was not intercepted')), 6000))]);
          await card.click();
          assert.equal(await fresh.page.locator('#drawer').getAttribute('aria-hidden'), 'false');
          release();
          await fresh.page.getByText('Public verdicts are temporarily unavailable. The evidence remains open for inspection.', { exact: true }).waitFor({ timeout: 6000 });
          await fresh.page.keyboard.press('Escape');
          assert.equal(await fresh.page.locator('#drawer').getAttribute('aria-hidden'), 'true');
          assert.ok(await card.evaluate(node => node === document.activeElement), 'delayed startup must not replace the original opener');
        } finally {
          release();
          await fresh.context.close();
        }
      });
      for (const href of ['/ai-biology','/evidence-lab']) {
        await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#grid .card', { timeout: 6000 });
        await check(device + ' actual navigation to ' + href, async () => {
          const response = await Promise.all([
            page.waitForResponse(response => response.request().isNavigationRequest() && new URL(response.url()).pathname === href),
            page.locator('.public-links a[href="' + href + '"]').click({ timeout: 3000 }),
          ]);
          assert.equal(response[0].status(), 200);
          assert.equal(new URL(page.url()).pathname, href);
        });
      }
      await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#grid .card', { timeout: 6000 });
      await check(device + ' fresh homepage opens immediately and offers an optional opening', async () => {
        assert.equal(await page.locator('#portalCinematic').evaluate(node => node.hidden), true);
        assert.equal(await page.evaluate(() => sessionStorage.getItem('portal-cinematic-seen')), null);
        assert.equal(await page.locator('body').evaluate(node => node.classList.contains('cinematic-locked')), false);
        await page.locator('#cinematicReplay').click({ timeout: 6000 });
        await page.waitForSelector('#portalCinematic.is-active');
        await page.locator('#cinematicSkip').click({ timeout: 6000 });
        await page.waitForFunction(() => document.getElementById('portalCinematic').hidden, null, { timeout: 1800 });
        assert.equal(await page.evaluate(() => sessionStorage.getItem('portal-cinematic-seen')), '1');
      });
      await check(device + ' homepage session still suppresses repeat intro and supports replay', async () => {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#grid .card');
        assert.equal(await page.locator('#portalCinematic').evaluate(node => node.hidden), true);
        await page.locator('#cinematicReplay').click({ timeout: 6000 });
        await page.waitForSelector('#portalCinematic.is-active');
        await page.locator('#cinematicSkip').click({ timeout: 6000 });
        await page.waitForFunction(() => document.getElementById('portalCinematic').hidden, null, { timeout: 1800 });
      });
    } finally {
      await context.close();
    }
  }
  for (const width of [320,430,768,1024]) {
    const {context,page}=await freshPage({width,height:850});
    try {
      await page.goto(base+'/', {waitUntil:'domcontentloaded'});
      await page.waitForSelector('#grid .card', {timeout:6000});
      await check(width + 'px primary navigation does not overflow or hide destinations', async () => {
        const links=page.locator('.public-links a');
        assert.equal(await links.count(),6);
        for (const link of await links.all()) {
          const href=await link.getAttribute('href');
          await link.scrollIntoViewIfNeeded();
          const bounds=await link.boundingBox();
          assert.ok(bounds && bounds.x>=-1 && bounds.x+bounds.width<=width+1, href+' outside viewport at '+width);
          assert.ok(bounds.height>=44,href+' target shorter than 44 CSS pixels');
          await link.click({trial:true,timeout:3000});
        }
      });
      if (width===320) await check('320px translated navigation remains accessible', async () => {
        for (const language of ['zh','de','fr','es','ja','en']) {
          await page.locator('select.lang-switch').first().selectOption(language);
          for (const link of await page.locator('.public-links a').all()) {
            await link.scrollIntoViewIfNeeded();
            const bounds=await link.boundingBox();
            assert.ok(bounds && bounds.x>=-1 && bounds.x+bounds.width<=width+1,language+' translated link outside viewport');
            await link.click({trial:true,timeout:3000});
          }
        }
      });
    } finally {await context.close();}
  }
  for (const width of [390,1440]) {
    const {context,page}=await freshPage({width,height:850});
    try {
      await page.goto(base+'/observatory.html');
      const demo=page.locator('#comparisonDemo');
      await demo.getByRole('status').filter({hasText:'2/2 qualified tests'}).waitFor();
      assert.match(await demo.locator('.comparison-hypothesis').first().textContent(),/HYP-A: 2 matches, 0 mismatches/);
      await demo.locator('select').selectOption('fall');
      assert.match(await demo.locator('.comparison-hypothesis').last().textContent(),/HYP-B: 2 matches, 0 mismatches/);
      await demo.locator('select').selectOption('missing');
      await demo.getByRole('status').filter({hasText:'Incomplete matched plan'}).waitFor();
      assert.match(await demo.getByRole('status').textContent(),/1\/2 qualified tests/);
      assert.match(await demo.locator('.comparison-planning').textContent(),/Next missing test: signal \(could distinguish 1 unresolved pair/);
      assert.match(await demo.getByRole('status').textContent(),/0\/1 hypothesis pairs contrasted/);
      assert.ok(await demo.evaluate(n=>n.scrollWidth<=n.clientWidth+2));
    } finally {await context.close();}
  }
  {
    const {context,page}=await freshPage({width:1440,height:850});
    try {
      await page.goto(base+'/', {waitUntil:'domcontentloaded'});
      await page.waitForSelector('#grid .card', {timeout:6000});
      await check('local experiment outcomes accept only the three supported values', async () => {
        const observed = await page.evaluate(() => {
          const key = 'portal-experiment-results-v5';
          const payload = { good: 'SUPPORTED', bad: '<b data-untrusted-fixture>not markup</b>', number: 123 };
          localStorage.setItem(key, JSON.stringify(payload));
          try {
            const values = readResults();
            recordResult('another', 'not-an-outcome');
            return { good: values.good, bad: Object.hasOwn(values, 'bad'), number: Object.hasOwn(values, 'number'), inherited: Object.hasOwn(values, 'toString'), changed: JSON.parse(localStorage.getItem(key)).another !== undefined };
          } finally { localStorage.removeItem(key); }
        });
        assert.deepEqual(observed, {good:'SUPPORTED',bad:false,number:false,inherited:false,changed:false});
      });
      await page.route('**/api/living', route => route.fulfill({json:{
        result:{}, cognition:{}, decisive_experiment:{verdict:{}},
        generations:[{generation:'<b data-untrusted-fixture>generation</b>',fossil_count:'<b data-untrusted-fixture>fossils</b>'}],
      }}));
      await page.goto(base+'/living.html', {waitUntil:'domcontentloaded'});
      await check('living counters render API input as text, not HTML', async () => {
        await page.locator('#generations .gen').waitFor({timeout:6000});
        const rendered = page.locator('#generations');
        assert.equal(await rendered.locator('[data-untrusted-fixture]').count(),0);
        assert.match(await rendered.textContent(),/<b data-untrusted-fixture>generation<\/b>/);
        assert.match(await rendered.textContent(),/<b data-untrusted-fixture>fossils<\/b>/);
      });
    } finally { await context.close(); }
  }
  await check('navigation makes only local GET requests', () => {
    assert.deepEqual(blockedRequests, []);
    assert.ok(requests.some(request => request.pathname === '/api/archive'));
    assert.ok(requests.every(request => request.method === 'GET'));
  });
  await check('no client runtime errors', () => assert.deepEqual(runtimeErrors, []));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  const report = {
    status: results.length && results.every(result => result.status === 'PASS') ? 'PASS' : 'FAIL',
    fixtureOnly: true, seededStorage: false, productionCalls: 0, results, observedStates,
    blockedRequests, runtimeErrors, requests,
  };
  writeFileSync(path.join(output, 'card-cinematic-report.json'), JSON.stringify(report, null, 2));
}
process.exitCode = results.length && results.every(result => result.status === 'PASS') ? 0 : 1;
