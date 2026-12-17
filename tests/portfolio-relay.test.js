import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { authorized } from '../src/lib/relay-auth.js';

assert.equal(authorized('Bearer relay-secret', 'relay-secret'), true);
assert.equal(authorized('Bearer wrong-secret', 'relay-secret'), false);
assert.equal(authorized('', 'relay-secret'), false);
assert.equal(authorized('Bearer relay-secret', ''), false);
assert.equal(authorized('relay-secret', 'relay-secret'), false);
assert.equal(authorized('Basic relay-secret', 'relay-secret'), false);
assert.equal(authorized('Bearer é', 'x'), false);
assert.equal(authorized('Bearer x', 'é'), false);
assert.equal(authorized(['Bearer relay-secret'], 'relay-secret'), false);
assert.equal(authorized('Bearer relay-secret\n', 'relay-secret'), false);
assert.equal(authorized('Bearer  relay-secret', 'relay-secret'), false);
assert.equal(authorized('bearer relay-secret', 'relay-secret'), true);

const relay = readFileSync(new URL('../src/lib/portfolio-relay-endpoint.js', import.meta.url), 'utf8');
const outbox = readFileSync(new URL('../src/lib/portfolio-events.js', import.meta.url), 'utf8');
assert.match(relay, /body\.action === 'status'/);
assert.match(relay, /body\.action === 'redrive'/);
assert.match(outbox, /where status='DEAD'/);
assert.match(outbox, /status='RETRY',attempts=0/);
assert.match(outbox, /event_id=any/);
console.log('Portfolio relay authentication and DLQ controls: PASS');

const { relayPrincipal } = await import('../src/lib/relay-auth.js');
const { handlePortfolioRelay } = await import('../src/lib/portfolio-relay-endpoint.js');
const producer = 'fixture-authority-producer-credential-123';
const consumer = 'fixture-orqevia-consumer-credential-123';
const shared = 'fixture-old-shared-credential-123456789';
const env = {
  PORTFOLIO_RELAY_PRODUCER_TOKENS: JSON.stringify({ 'authority-engine': producer }),
  PORTFOLIO_RELAY_CONSUMER_TOKEN: consumer,
  PORTFOLIO_RELAY_TOKEN: shared,
};
assert.deepEqual(relayPrincipal('Bearer ' + producer, env), { configured: true, source: 'authority-engine' });
assert.deepEqual(relayPrincipal('Bearer ' + consumer, env), { configured: true, consumer: true });
assert.equal(relayPrincipal('Bearer ' + shared, env).consumer, undefined);
assert.equal(relayPrincipal('Bearer ' + shared, env).source, undefined);
assert.equal(relayPrincipal('Bearer ' + consumer, { ...env, PORTFOLIO_RELAY_PRODUCER_TOKENS: '{' }).configured, false);
assert.equal(relayPrincipal('Bearer ' + consumer, { ...env, PORTFOLIO_RELAY_PRODUCER_TOKENS: JSON.stringify({ velyqua: consumer }) }).configured, false);
assert.equal(relayPrincipal('Bearer ' + shared, { ...env, PORTFOLIO_RELAY_CONSUMER_TOKEN: shared }).configured, false);
assert.equal(relayPrincipal('Bearer ' + shared, { PORTFOLIO_RELAY_TOKEN: shared }).legacy, true);
assert.equal(relayPrincipal('Bearer ' + consumer, { PRIME_TRUST_ABEX_RELAY_TOKEN: consumer }).legacy, false);

const saved = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
async function denied(method, credential, body, expected) {
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
  await handlePortfolioRelay({ method, headers: { authorization: 'Bearer ' + credential }, body }, res);
  assert.equal(res.code, expected);
}
try {
  Object.assign(process.env, env);
  await denied('GET', producer, {}, 403);
  await denied('POST', producer, { action: 'ack', event_ids: ['fixture-id'] }, 403);
  await denied('POST', consumer, { action: 'receipt', event_id: 'fixture-id' }, 403);
  await denied('POST', producer, { action: 'receipt', event_id: 'fixture-id', source: 'velyqua' }, 422);
  for (const event_id of [null, '', 'short', [], ' fixture-id', 'x'.repeat(257)]) {
    await denied('POST', producer, { action: 'receipt', event_id }, 422);
  }
  await denied('POST', producer, { action: 'publish', event: { source: 'velyqua' } }, 403);
  await denied('POST', consumer, { action: 'publish', event: { source: 'authority-engine' } }, 403);
  await denied('POST', shared, { action: 'publish', event: { source: 'authority-engine' } }, 401);
  await denied('POST', consumer, { action: 'redrive' }, 403);
  process.env.PORTFOLIO_RELAY_PRODUCER_TOKENS = '{';
  await denied('GET', shared, {}, 503);
} finally {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
console.log('Scoped relay principal and endpoint isolation: PASS');

// No configured storage must not look like successful delivery or an empty queue.
const storageKeys = [...Object.keys(env), 'DATABASE_URL', 'PRIME_TRUST_ABEX_RELAY_TOKEN'];
const storageSaved = Object.fromEntries(storageKeys.map(key => [key, process.env[key]]));
try {
  Object.assign(process.env, env);
  delete process.env.DATABASE_URL;
  delete process.env.PRIME_TRUST_ABEX_RELAY_TOKEN;
  await denied('POST', producer, { action: 'receipt', event_id: 'fixture-id' }, 503);
  for (const [method, body] of [['GET', {}], ['POST', { action: 'ack', event_ids: ['fixture-id'] }]]) {
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
    await handlePortfolioRelay({ method, headers: { authorization: 'Bearer ' + consumer }, body }, res);
    assert.equal(res.code, 503);
    assert.deepEqual(res.body, { ok: false, error: 'relay_storage_unavailable' });
  }
  delete process.env.PORTFOLIO_RELAY_PRODUCER_TOKENS;
  delete process.env.PORTFOLIO_RELAY_CONSUMER_TOKEN;
  await denied('POST', shared, { action: 'receipt', event_id: 'fixture-id' }, 403);
  await denied('POST', shared, { action: 'redrive' }, 503);
  await denied('POST', shared, { action: 'redrive', event_ids: ['fixture-id'] }, 503);
  for (const event_ids of [null, 'fixture-id', {}, [], [''], [' '], [' fixture-id'], [7], ['fixture-id', null], Array(101).fill('fixture-id')]) {
    // Missing storage returns 503 for a valid request, so 422 proves the
    // invalid selector was rejected before attempting the outbox mutation.
    await denied('POST', shared, { action: 'redrive', event_ids }, 422);
  }
} finally {
  for (const [key, value] of Object.entries(storageSaved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

// Exercise the actual acknowledgment query with a synthetic transport.
const { neonConfig } = await import('@neondatabase/serverless');
const { acknowledgePortfolioEvents } = await import('../src/lib/portfolio-events.js');
const priorDb = process.env.DATABASE_URL;
const priorFetch = neonConfig.fetchFunction;
const fixtures = new Map([['pending', { status: 'PENDING', attempts: 0 }], ['dead', { status: 'DEAD', attempts: 8 }], ['redriven', { status: 'RETRY', attempts: 0 }], ['claimed', { status: 'RETRY', attempts: 1 }]]);
try {
  const fixtureUrl = new URL('postgresql://fixture.invalid/portal');
  fixtureUrl.username = 'fixture';
  fixtureUrl.password = 'fixture';
  process.env.DATABASE_URL = fixtureUrl.href;
  neonConfig.fetchFunction = async (_url, request) => {
    const { query, params } = JSON.parse(request.body);
    let rows = [];
    if (!/^\s*do \$outbox\$/i.test(query)) {
      assert.match(query, /status='RETRY' and attempts>0 and claim_token is null returning event_id/);
      const row = fixtures.get(params[0]);
      if (row?.status === 'RETRY' && row.attempts > 0) { row.status = 'DELIVERED'; rows = [[params[0]]]; }
    }
    return { ok: true, json: async () => ({ fields: [{ name: 'event_id', dataTypeID: 25 }], rows }) };
  };
  assert.deepEqual(await acknowledgePortfolioEvents([...fixtures.keys()]), { acknowledged: 1 });
  assert.equal(fixtures.get('pending').status, 'PENDING');
  assert.equal(fixtures.get('dead').status, 'DEAD');
  assert.equal(fixtures.get('redriven').status, 'RETRY');
  assert.equal(fixtures.get('claimed').status, 'DELIVERED');
  assert.deepEqual(await acknowledgePortfolioEvents(['claimed']), { acknowledged: 0 });
} finally {
  neonConfig.fetchFunction = priorFetch;
  if (priorDb === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = priorDb;
}
console.log('Relay storage availability and acknowledgment state guards: PASS');

// The pull path must exhaust due retries without consuming the last active lease.
// This transport fixture asserts the actual SQL predicates and models their effects.
const { claimPortfolioEvents } = await import('../src/lib/portfolio-events.js');
const retryRows = [
  { id: 'final-due', status: 'RETRY', attempts: 8, due: true },
  { id: 'final-active', status: 'RETRY', attempts: 8, due: false },
  { id: 'seventh-due', status: 'RETRY', attempts: 7, due: true },
  { id: 'fresh', status: 'PENDING', attempts: 0, due: true },
  { id: 'delivered', status: 'DELIVERED', attempts: 8, due: true },
  { id: 'redriven', status: 'RETRY', attempts: 0, due: true },
];
try {
  const fixtureUrl = new URL('postgresql://fixture.invalid/portal');
  fixtureUrl.username = 'fixture';
  fixtureUrl.password = 'fixture';
  process.env.DATABASE_URL = fixtureUrl.href;
  neonConfig.fetchFunction = async (_url, request) => {
    const { query, params } = JSON.parse(request.body);
    let rows = [];
    if (!/^\s*do \$outbox\$/i.test(query)) {
      assert.match(query, /attempts>=8 and next_attempt_at<=now\(\)/);
      assert.match(query, /attempts<8 and next_attempt_at<=now\(\)/);
      assert.equal((query.match(/for update skip locked limit/g) || []).length, 2);
      assert.match(query, /status='DEAD',last_error='delivery_attempts_exhausted'/);
      assert.match(query, /next_attempt_at=now\(\)\+\$3::integer\*interval '1 second'/);
      assert.deepEqual(params.slice(0, 3).map(Number), [2, 2, 60]);
      assert.equal(params[3], null);
      const eligible = row => ['PENDING', 'RETRY'].includes(row.status) && row.due;
      for (const row of retryRows.filter(row => eligible(row) && row.attempts >= 8).slice(0, 2)) row.status = 'DEAD';
      for (const row of retryRows.filter(row => eligible(row) && row.attempts < 8).slice(0, 2)) {
        row.status = 'RETRY'; row.attempts++; row.due = false;
        rows.push([JSON.stringify({ event_id: row.id }), String(row.attempts)]);
      }
    }
    return { ok: true, json: async () => ({ fields: [{ name: 'event_json', dataTypeID: 3802 }, { name: 'attempts', dataTypeID: 23 }], rows }) };
  };
  const first = await claimPortfolioEvents({ limit: 2.9, visibilitySeconds: 60.9 });
  assert.deepEqual(first, { events: [{ event_id: 'seventh-due' }, { event_id: 'fresh' }], lease_seconds: 60 });
  assert.equal(retryRows[0].status, 'DEAD');
  assert.equal(retryRows[1].status, 'RETRY');
  assert.equal(retryRows[2].attempts, 8);
  assert.equal(retryRows[4].status, 'DELIVERED');
  retryRows[2].due = true;
  const second = await claimPortfolioEvents({ limit: 2, visibilitySeconds: 60 });
  assert.deepEqual(second.events, [{ event_id: 'redriven' }]);
  assert.equal(retryRows[2].status, 'DEAD');
  assert.equal(retryRows[5].attempts, 1);
} finally {
  neonConfig.fetchFunction = priorFetch;
  if (priorDb === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = priorDb;
}
console.log('Bounded pull retry and final lease contract: PASS');

// Explicit protocol gate rejects legacy or malformed ACKs before storage.
const protocolKeys = [...storageKeys, 'PORTFOLIO_RELAY_CLAIM_PROTOCOL'];
const protocolSaved = Object.fromEntries(protocolKeys.map(key => [key, process.env[key]]));
try {
  Object.assign(process.env, env);
  delete process.env.DATABASE_URL;
  process.env.PORTFOLIO_RELAY_CLAIM_PROTOCOL = '2';
  await denied('GET', consumer, {}, 409);
  await denied('POST', consumer, { action: 'ack', event_ids: ['fixture-id'] }, 409);
  await denied('POST', consumer, { action: 'ack', claim_protocol: 2, claims: [] }, 422);
  await denied('POST', consumer, { action: 'ack', claim_protocol: 2, claims: [{ event_id: 'fixture-id', claim_token: 'invalid' }] }, 422);
  const claim = { event_id: 'fixture-id', claim_token: 'c5fcdb1a-49d0-46dd-88b3-2d4ce93d06ee' };
  await denied('POST', consumer, { action: 'ack', claim_protocol: 2, claims: [claim, claim] }, 422);
  await denied('POST', consumer, { action: 'ack', claim_protocol: 2, claims: [claim] }, 503);
  delete process.env.PORTFOLIO_RELAY_CLAIM_PROTOCOL;
  await denied('POST', consumer, { action: 'ack', claim_protocol: 2, claims: [claim] }, 409);
} finally {
  for (const [key, value] of Object.entries(protocolSaved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
console.log('Claim protocol cutover guards: PASS');
