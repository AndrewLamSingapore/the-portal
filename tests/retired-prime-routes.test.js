import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../api/meta.js';

function fakeResponse() {
  const state = { status: 0, headers: {}, body: null };
  return {
    state,
    setHeader(name, value) { state.headers[name.toLowerCase()] = value; },
    status(value) { state.status = value; return this; },
    json(value) { state.body = value; return this; }
  };
}

async function call(route, method = 'POST', headers = {}) {
  const req = { method, query: { route }, headers, body: {} };
  const res = fakeResponse();
  await handler(req, res);
  return res.state;
}

test('retired PRIME experiment relay is gone, with no credentials or upstream call', async () => {
  const outcome = await call('prime-experiment');
  assert.equal(outcome.status, 410);
  assert.equal(outcome.body.error, 'legacy_prime_relay_retired');
  assert.equal(outcome.body.current_system, 'ORQEVIA');
  assert.equal(outcome.headers['cache-control'], 'private, no-store, max-age=0');
});

test('retired PRIME report ingestion rejects all methods without writing', async t => {
  const outbound = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('retired route must not call any upstream');
  });
  for (const method of ['POST', 'GET', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    for (const headers of [{}, { authorization: 'Bearer synthetic-retired-publisher' }]) {
      const outcome = await call('prime-publish', method, headers);
      assert.equal(outcome.status, 410);
      assert.equal(outcome.body.error, 'legacy_prime_publisher_retired');
      assert.equal(outcome.body.historical_archive, 'read_only');
      assert.equal(outcome.headers['x-robots-tag'], 'noindex, nofollow');
      assert.equal(outcome.headers['cache-control'], 'private, no-store, max-age=0');
    }
  }
  assert.equal(outbound.mock.callCount(), 0);
});

test('retired ingestion does not remove the protected historical read surface', async () => {
  const index = await call('prime', 'GET');
  const detail = await call('prime-report', 'GET');
  assert.equal(index.status, 401);
  assert.equal(index.body.error, 'authentication_required');
  assert.equal(detail.status, 401);
  assert.equal(detail.body.error, 'authentication_required');
});
