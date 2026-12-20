import assert from 'node:assert/strict';

export async function verifyPublicDiscovery(page, base, route, timeout = 15000) {
  const response = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout });
  assert.equal(response?.status(), 200);
  assert.equal(new URL(page.url()).origin, new URL(base).origin);
  assert.ok(await page.locator('h1').first().isVisible());
  assert.equal(await page.locator('main details').count(), 0);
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
}
