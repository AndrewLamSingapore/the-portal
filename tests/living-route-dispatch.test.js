import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../api/living.js';

async function call(route, method) {
  const state = { headers: {} };
  const res = {
    setHeader(name, value) { state.headers[name.toLowerCase()] = value; },
    status(value) { state.status = value; return this; },
    json(value) { state.body = value; return this; }
  };
  await handler({ method, query: { route }, headers: {}, body: { summary: 'must not reach observatory' } }, res);
  return state;
}

test('outbox rejects every unsupported method before observatory dispatch', async () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']) {
    const result = await call('portfolio-events', method);
    assert.equal(result.status, 405);
    assert.equal(result.headers.allow, 'GET');
  }
});

test('unknown and ambiguous route selectors fail closed', async () => {
  for (const route of ['unknown', '', ['portfolio-events', 'unknown']]) {
    for (const method of ['GET', 'POST']) {
      const result = await call(route, method);
      assert.equal(result.status, 404);
    }
  }
});
