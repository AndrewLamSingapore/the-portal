import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function verifyPublicDiscovery(page, base, route, timeout = 15000) {
  const response = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout });
  assert.equal(response?.status(), 200);
  assert.equal(new URL(page.url()).origin, new URL(base).origin);
  assert.ok(await page.locator('h1').first().isVisible());
  assert.equal(await page.locator('main details').count(), 0);
  const verifyVisible = async () => {
  const concealed = await page.locator('main').evaluate(root => [...root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,dt,dd,label,figcaption')].filter(el => {
    if (!el.textContent.trim() || el.closest('.sr-only,.visually-hidden,svg')) return false;
    for (let n=el;n;n=n.parentElement) {
      const s=getComputedStyle(n);
      if (n.hidden || n.getAttribute('aria-hidden')==='true' || s.display==='none' || ['hidden','collapse'].includes(s.visibility) || s.contentVisibility==='hidden' || Number(s.opacity)===0) return true;
    }
    return false;
  }).map(el=>el.textContent.trim().slice(0,100)));
  assert.deepEqual(concealed, [], 'Concealed public discovery content');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  };
  await verifyVisible();
  const chinese = route.endsWith('-zh');
  const seed = page.locator('#seed');
  const submit = page.locator('#local-form button[type="submit"]');
  const results = page.locator('#local-results');
  const exportButton = page.locator('#local-export');
  let previous, lastQuestion;
  const requests = [];
  const observe = request => requests.push({ method: request.method(), url: request.url() });
  page.on('request', observe);
  try {
  for (const question of chinese ? ['城市如何减少水资源浪费？','植物如何适应干旱？'] : ['How can cities reduce water waste?', 'How do plants adapt to drought?']) {
    lastQuestion = question;
    await seed.fill(question);
    await submit.click();
    await results.locator('article').first().waitFor({ state: 'visible', timeout });
    assert.ok(await exportButton.isEnabled(), 'Local export must be enabled after calculation');
    const output = await results.innerText();
    assert.ok(output.trim().length > 0);
    if (previous !== undefined) assert.notEqual(output, previous, 'Changed input must change the result');
    previous = output;
    assert.match(await page.locator('#local-status').innerText(), chinese ? /模型调用次数：0。档案匹配数：0/ : /Model calls: 0\. Archive matches: 0/);
    await verifyVisible();
  }
  const [download] = await Promise.all([page.waitForEvent('download', { timeout }), exportButton.click()]);
  assert.equal(download.suggestedFilename(), 'portal-local-concept.json');
  assert.equal(await download.failure(), null);
  const artifact = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(artifact.format, 'portal.local-conceptual-artifact.v1');
  assert.equal(artifact.title, lastQuestion);
  assert.equal(artifact.generation_mode, 'DETERMINISTIC_LOCAL');
  assert.equal(artifact.model_calls, 0);
  assert.equal(artifact.archive_matches, 0);
  assert.deepEqual(artifact.sources, []);
  assert.equal(artifact.persistence, 'visitor-export-only');
  assert.ok(artifact.hypotheses.length > 0 && artifact.hypotheses.every(h => h.performed === false));
  assert.deepEqual(requests, [], 'Local calculation and export must not initiate network requests');
  } finally { page.off('request', observe); }
}
