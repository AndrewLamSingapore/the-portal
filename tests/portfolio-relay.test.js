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
