import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const generation = fs.readFileSync('api/artifact.js', 'utf8') + fs.readFileSync('lib/local-artifact.js', 'utf8');
const meta = fs.readFileSync('api/meta.js', 'utf8');
const browser = fs.readFileSync('app.js', 'utf8');

assert.ok(generation.includes('no historical provenance asserted'));
assert.ok(!generation.includes("evidence_level: 'HISTORICALLY-VERIFIED'"));
assert.ok(generation.includes('sources: []'));
assert.ok(meta.includes('CURATOR_TOKEN'));
assert.ok(meta.includes("evidence_level='HISTORICALLY-VERIFIED'"));
assert.ok(browser.includes('safeHttpsUrl'));
assert.ok(browser.includes('rel="noopener noreferrer"'));
assert.ok(browser.includes('&quot;'));

// Exercise the actual legacy renderer, not merely the presence of a helper.
const nodes = new Map();
const document = {
  getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, { innerHTML: '', classList: { add() {}, remove() {} } });
    return nodes.get(id);
  },
  querySelectorAll() { return []; },
};
const legacy = vm.createContext({ document, URL, fetch: () => new Promise(() => {}) });
vm.runInContext(fs.readFileSync('v2.js', 'utf8'), legacy);
const fixture = {
  id: 'fixture', title: '<b>Fixture</b>', year: '<b>year</b>', status: 'OPEN',
  sources: [
    { title: '<b>Valid source</b>', url: 'https://example.com/reference' },
    { title: 'Unsafe protocol', url: 'javascript:void(0)' },
    { title: 'Invalid source', url: 'not a URL' },
    null,
  ],
};
legacy.fixture = fixture;
vm.runInContext('show(fixture); data = {artifacts:[fixture]}; render();', legacy);
const detail = nodes.get('detail').innerHTML;
assert.ok(detail.includes('href="https://example.com/reference"'));
assert.ok(detail.includes('&lt;b&gt;Valid source&lt;/b&gt;'));
assert.ok(!detail.includes('Unsafe protocol') && !detail.includes('Invalid source'));
for (const id of ['detail', 'grid', 'track']) {
  const html = nodes.get(id).innerHTML;
  assert.ok(html.includes('&lt;b&gt;year&lt;/b&gt;'));
  assert.ok(!html.includes('<b>year</b>'));
}
legacy.fixture = { ...fixture, sources: [{ title: 'Invalid', url: 'not a URL' }] };
vm.runInContext('show(fixture)', legacy);
assert.ok(nodes.get('detail').innerHTML.includes('not independently verified'));
console.log('PASS: curator verification, citation, browser escaping and outbound-link security verified.');
