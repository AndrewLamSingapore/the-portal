import assert from 'node:assert/strict';
import { emitToPrime, portalEvent } from '../src/lib/portfolio-events.js';
const event=portalEvent('portal.experiment.completed',{verdict:'bounded'},{eventId:'portal-experiment-contract',evidenceLevel:'E2',provenance:['run:1']});
let request;
const fetchImpl=async(url,options)=>{request={url,options};return {ok:true,json:async()=>({accepted:true,projected:true,event_id:event.event_id})};};
const result=await emitToPrime(event,{baseUrl:'https://prime.example',token:'test',fetchImpl});
assert.equal(result.delivered,true);assert.equal(request.url,'https://prime.example/api/cognitive/events');assert.equal(JSON.parse(request.options.body).schema_version,'1.0.0');
for (const receipt of [
  null,
  {},
  {accepted:true},
  {accepted:true,projected:false,event_id:event.event_id},
  {accepted:false,projected:true,event_id:event.event_id},
  {accepted:true,projected:true,event_id:'different-event'},
  {accepted:'true',projected:true,event_id:event.event_id},
]) {
  const attempt=await emitToPrime(event,{baseUrl:'https://prime.example',token:'test',fetchImpl:async()=>({ok:true,json:async()=>receipt})});
  assert.equal(attempt.delivered,false);
}
await assert.rejects(emitToPrime(event,{baseUrl:'https://prime.example',token:'test',fetchImpl:async()=>({ok:false,status:503})}),/503/);
assert.equal(request.options.redirect, 'error');
assert.ok(request.options.signal instanceof AbortSignal);
for (const baseUrl of ['http://prime.example', 'ftp://prime.example', 'https://user:password@prime.example', 'https://prime.example?query=1', 'https://prime.example#fragment']) {
  await assert.rejects(emitToPrime(event, { baseUrl, token: 'test', fetchImpl: async () => assert.fail('Unsafe URL must not reach transport') }), /Invalid direct portfolio delivery endpoint/);
}
console.log('Portfolio outbox contract: OK');

const { deliverPortfolioOutbox, enqueuePortfolioEvent } = await import('../src/lib/portfolio-events.js');
const { neonConfig } = await import('@neondatabase/serverless');
const relayKeys = ['PORTFOLIO_RELAY_PRODUCER_TOKENS', 'PORTFOLIO_RELAY_CONSUMER_TOKEN', 'PORTFOLIO_RELAY_TOKEN', 'PRIME_TRUST_ABEX_RELAY_TOKEN'];
const keys = ['DATABASE_URL', 'PRIME_BASE_URL', 'PRIME_SPINE_TOKEN', ...relayKeys];
const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
const oldFetch = neonConfig.fetchFunction;
let stored = null;
let queries = 0;
const reply = rows => ({
  ok: true,
  json: async () => ({
    fields: [{ name: 'event_id', dataTypeID: 25 }],
    rows: rows.map(id => [id]),
  }),
});
try {
  const fixtureUrl = new URL('postgresql://fixture.invalid/portal');
  fixtureUrl.username = 'fixture';
  fixtureUrl.password = 'fixture';
  process.env.DATABASE_URL = fixtureUrl.href;
  process.env.PRIME_BASE_URL = 'https://retired.fixture.invalid';
  delete process.env.PRIME_SPINE_TOKEN;
  for (const key of relayKeys) delete process.env[key];
  neonConfig.fetchFunction = async (_url, request) => {
    queries++;
    const { query, params } = JSON.parse(request.body);
    if (/^\s*do \$outbox\$/i.test(query)) return reply([]);
    if (/^\s*insert\b/i.test(query)) {
      assert.match(query, /on conflict\(event_id\) do nothing returning event_id/i);
      if (stored) return reply([]);
      stored = JSON.parse(params[1]);
      return reply([params[0]]);
    }
    if (/^\s*select\b/i.test(query)) {
      assert.match(query, /event_json=\$2::jsonb/i);
      return reply(stored && stored.event_id === params[0] && JSON.stringify(stored) === JSON.stringify(JSON.parse(params[1])) ? [params[0]] : []);
    }
    throw new Error('Unexpected query');
  };
  assert.deepEqual(await deliverPortfolioOutbox({ fetchImpl: async () => assert.fail('Disabled direct sender made a request') }),
    { processed: 0, delivered: 0, dead: 0, mode: 'pull_relay' });
  assert.equal(queries, 0, 'Disabled sender must not touch the database or burn retries');
  process.env.PRIME_SPINE_TOKEN = 'fixture-direct-token';
  for (const key of relayKeys) {
    for (const value of ['', 'fixture-relay-config']) {
      process.env[key] = value;
      assert.deepEqual(await deliverPortfolioOutbox({ fetchImpl: async () => assert.fail('Competing direct sender made a request') }),
        { processed: 0, delivered: 0, dead: 0, mode: 'pull_relay' });
      assert.equal(queries, 0, 'Relay configuration must prevent all direct delivery database work');
    }
    delete process.env[key];
  }
  delete process.env.PRIME_SPINE_TOKEN;
  assert.equal((await enqueuePortfolioEvent(event)).queued, true);
  assert.equal((await enqueuePortfolioEvent(event)).queued, true);
  const conflict = await enqueuePortfolioEvent({ ...event, payload: { verdict: 'different' } });
  assert.equal(conflict.queued, false);
  assert.equal(conflict.conflict, true);
  assert.deepEqual(stored, event);
} finally {
  neonConfig.fetchFunction = oldFetch;
  for (const key of keys) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
}
console.log('Disabled direct delivery and canonical outbox collision checks: PASS');
