import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { test } from 'node:test';

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const brand = 'assets/brands/orqevia/';
const provenance = JSON.parse(read(`${brand}provenance.json`));

test('private pages distribute the byte-identical portfolio ORQEVIA mark, not retired rasters', () => {
  const bytes = read(provenance.asset);
  const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  assert.equal(provenance.source_revision, '805c51ebf30199ff2a75afab45b8d105b38d2c89');
  assert.equal(provenance.git_blob_sha1, 'a998b92c0ead5d7721e84d1000b755e3d87b35b5');
  assert.equal(blob, provenance.git_blob_sha1);
  assert.match(bytes.toString(), /viewBox="0 0 100 100"/);
  assert.doesNotMatch(bytes.toString(), /<script|<image|href=|onload=/i);
  assert.deepEqual(fs.readdirSync(new URL('../assets/brands/orqevia/', import.meta.url)).sort(), ['orqevia.svg', 'provenance.json']);
});

test('both ORQEVIA private pages keep noindex and private entrypoint contracts', () => {
  for (const [name, mode] of [['prime.html', 'summary'], ['reports.html', 'reports']]) {
    const page = read(name).toString();
    assert.match(page, /<title>[^<]*ORQEVIA · 奥启维亚[^<]*<\/title>/);
    assert.match(page, /name="robots" content="noindex, nofollow"/);
    assert.ok(page.includes(`data-prime-mode="${mode}"`));
    assert.match(page, /id="signInForm"/);
    assert.match(page, /src="\/prime\.js"/);
    assert.match(page, /alt="ORQEVIA · 奥启维亚"/);
    assert.match(page, /object-fit:contain;border-radius:0;filter:none/);
    assert.ok(page.includes('src="/assets/brands/orqevia/orqevia.svg"'));
    assert.ok(page.includes('<link rel="icon" type="image/svg+xml" href="/assets/brands/orqevia/orqevia.svg">'));
    assert.doesNotMatch(page, /property="og:image"|orqevia-official-v1|generated-original\.png/);
    assert.doesNotMatch(page, /PRIME/);
  }
});

test('auth client is exactly the owning baseline after reverting only three display literals', () => {
  let source = read('prime.js').toString().replaceAll('\r\n', '\n');
  for (const [current, historical] of [
    ['ORQEVIA could not reach its identity service', 'PRIME could not reach its identity service'],
    ['ORQEVIA hit an unexpected problem', 'PRIME hit an unexpected problem'],
    ['before it reached ORQEVIA. Request a new one.', 'before it reached PRIME. Request a new one.'],
  ]) {
    assert.equal(source.split(current).length - 1, 1);
    source = source.replace(current, historical);
  }
  // Owning main bcc1eea5; includes SESSION_KEY, all fetches, recovery and authorization behavior.
  assert.equal(hash(source), '93c53d7d8653011d4c68a2c6f18aa64f87ac3c98b46815e5bebd418fc76ef3ff');
});
