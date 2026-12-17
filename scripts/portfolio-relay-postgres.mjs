import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { neonConfig } from '@neondatabase/serverless';
import { handlePortfolioRelay } from '../src/lib/portfolio-relay-endpoint.js';
import { claimPortfolioEvents, acknowledgePortfolioClaims, acknowledgePortfolioEvents, redrivePortfolioEvents } from '../src/lib/portfolio-events.js';

// Reuse the existing network-isolated, task-owned PostgreSQL CI container.
const container = process.env.PORTAL_ADMISSION_TEST_CONTAINER;
assert.match(container || '', /^abex-portal-admission-[a-z0-9-]+$/);
function command(args, input = '') {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', chunk => out += chunk);
    child.stderr.on('data', chunk => err += chunk);
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(out.trimEnd()) : reject(Error(err.slice(-1500))));
    child.stdin.end(input);
  });
}
assert.equal(await command(['inspect', '--format', '{{index .Config.Labels "portal.admission-test"}}', container]), '1');
assert.equal(await command(['inspect', '--format', '{{.HostConfig.NetworkMode}}', container]), 'none');
const database = 'portal_relay_claim_test';
await command(['exec', container, 'createdb', '-U', 'postgres', database]);
const psql = sql => command(['exec', '-i', container, 'psql', '-X', '-qAt', '-F', '\t', '-P', 'null=__PORTAL_NULL__', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', database], "SET statement_timeout='10s';\n" + sql);
const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const oldTable = schema.match(/create table if not exists portfolio_event_outbox \([\s\S]*?\n\);/)?.[0];
const migration = readFileSync(new URL('../migrations/20261215_portfolio_claim_token.sql', import.meta.url), 'utf8').trim();
assert.ok(oldTable && !oldTable.includes('claim_token'));
assert.equal(migration, 'alter table portfolio_event_outbox add column if not exists claim_token uuid;');
assert.ok(schema.includes(migration));
await psql(oldTable);
await psql("INSERT INTO portfolio_event_outbox(event_id,event_json) VALUES('legacy','{\"event_id\":\"legacy\"}');");
const snapshot = () => psql("SELECT jsonb_agg(to_jsonb(o)-'claim_token' ORDER BY event_id) FROM portfolio_event_outbox o;");
const before = await snapshot();
await psql('BEGIN;\n' + migration + '\nROLLBACK;');
assert.equal(await psql("SELECT count(*) FROM information_schema.columns WHERE table_name='portfolio_event_outbox' AND column_name='claim_token';"), '0');
await psql(migration + '\n' + migration);
assert.equal(await snapshot(), before);
assert.equal(await psql("SELECT count(*) FROM portfolio_event_outbox WHERE claim_token IS NULL;"), '1');
console.log('PASS additive migration, idempotence and transactional rollback preserve existing row');

// Execute the real production SQL against PostgreSQL. Only the Neon HTTP
// transport is substituted; no real database URL or network is used.
const priorDb = process.env.DATABASE_URL;
const priorFetch = neonConfig.fetchFunction;
const literal = value => {
  if (value === null) return 'NULL';
  assert.ok(typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)));
  return "'" + String(value).replaceAll("'", "''") + "'";
};
try {
  const fixtureUrl = new URL('postgresql://fixture.invalid/portal');
  fixtureUrl.username = 'fixture';
  fixtureUrl.password = 'fixture';
  process.env.DATABASE_URL = fixtureUrl.href;
  neonConfig.fetchFunction = async (_url, request) => {
    const { query, params } = JSON.parse(request.body);
    const statement = query.replace(/\$(\d+)/g, (_, index) => literal(params[Number(index)-1]));
    const isClaim = /returning outbox\.event_json,outbox\.attempts,outbox\.claim_token\s*$/i.test(query);
    const isId = /returning (?:outbox\.)?event_id\s*$/i.test(query) || /^\s*select event_id from portfolio_event_outbox where event_id=/i.test(query);
    const isReceipt = /^\s*select jsonb_build_object\(/i.test(query);
    const isSchema = /^\s*select to_regclass\('public\.portfolio_event_outbox'\) as outbox/i.test(query);
    assert.ok(isClaim || isId || isReceipt || isSchema || /^\s*do \$outbox\$/i.test(query), 'Unexpected fixture SQL');
    const out = await psql(statement + ';');
    const fields = isClaim
      ? [{ name: 'event_json', dataTypeID: 3802 }, { name: 'attempts', dataTypeID: 23 }, { name: 'claim_token', dataTypeID: 2950 }]
      : isId ? [{ name: 'event_id', dataTypeID: 25 }]
      : isReceipt ? [{ name: 'receipt', dataTypeID: 3802 }]
      : isSchema ? [{ name: 'outbox', dataTypeID: 25 }] : [];
    const rows = out ? out.split('\n').map(row => row.split('\t').map(v => v === '__PORTAL_NULL__' ? null : v)) : [];
    return { ok: true, json: async () => ({ fields, rows }) };
  };

  const claim = () => claimPortfolioEvents({ limit: 1, visibilitySeconds: 60, fenced: true });
  const competing = await Promise.all([claim(), claim()]);
  assert.equal(competing.filter(r => r.events.length).length, 1);
  const first = competing.find(r => r.events.length).claims[0];
  assert.equal(first.event_id, 'legacy');
  assert.equal((await acknowledgePortfolioEvents(['legacy'])).acknowledged, 0);
  await psql("UPDATE portfolio_event_outbox SET next_attempt_at=now()-interval '1 second' WHERE event_id='legacy';");
  assert.equal((await acknowledgePortfolioClaims([first])).acknowledged, 0);
  const second = (await claim()).claims[0];
  assert.notEqual(second.claim_token, first.claim_token);
  assert.equal((await acknowledgePortfolioClaims([first])).acknowledged, 0);
  const outcomes = await Promise.all([acknowledgePortfolioClaims([second]), acknowledgePortfolioClaims([second])]);
  assert.equal(outcomes.reduce((n, r) => n + r.acknowledged, 0), 1);
  assert.equal(await psql("SELECT status FROM portfolio_event_outbox WHERE event_id='legacy';"), 'DELIVERED');
  console.log('PASS competing claims, expiry, stale and duplicate acknowledgments');

  await psql("INSERT INTO portfolio_event_outbox(event_id,event_json,status,attempts) VALUES('retry','{\"event_id\":\"retry\"}','RETRY',7);");
  const final = (await claim()).claims[0];
  assert.equal(final.event_id, 'retry');
  assert.deepEqual((await claim()).events, []);
  assert.equal(await psql("SELECT status||':'||attempts FROM portfolio_event_outbox WHERE event_id='retry';"), 'RETRY:8');
  await psql("UPDATE portfolio_event_outbox SET next_attempt_at=now()-interval '1 second' WHERE event_id='retry';");
  assert.deepEqual((await claim()).events, []);
  assert.equal(await psql("SELECT status||':'||attempts FROM portfolio_event_outbox WHERE event_id='retry';"), 'DEAD:8');
  assert.equal((await acknowledgePortfolioClaims([final])).acknowledged, 0);
  assert.equal((await redrivePortfolioEvents({ eventIds: ['retry'] })).redriven, 1);
  const redriven = (await claim()).claims[0];
  assert.notEqual(redriven.claim_token, final.claim_token);
  assert.equal((await acknowledgePortfolioClaims([final])).acknowledged, 0);
  assert.equal((await acknowledgePortfolioClaims([redriven])).acknowledged, 1);
  assert.equal(await psql("SELECT count(*) FROM portfolio_event_outbox WHERE status='DELIVERED' AND claim_token IS NULL;"), '2');
  console.log('PASS eighth lease, exhaustion, redrive and old claim denial');

  // Cross-repository acceptance: actual pinned Python consumer and EventFabric,
  // actual Portal endpoint and PostgreSQL SQL, with only transport substituted.
  assert.ok(process.env.PORTAL_PAIRED_CONSUMER_ROOT, 'Pinned consumer checkout required');
  const consumerRoot = resolve(process.env.PORTAL_PAIRED_CONSUMER_ROOT);
  assert.ok(readFileSync(consumerRoot + '/app/portfolio_relay.py', 'utf8').includes('claim_protocol'));
  assert.ok(process.env.PORTAL_PAIRED_PRODUCER_ROOT, 'Pinned producer checkout required');
  const producerRoot = resolve(process.env.PORTAL_PAIRED_PRODUCER_ROOT);
  const { simulateScenario, asPortfolioEvent } = await import(pathToFileURL(producerRoot + '/server/services/portfolioSimulation.js'));
  const { enqueueViaRelay, readRelayReceipt } = await import(pathToFileURL(producerRoot + '/server/services/portfolioEventClient.js'));
  const spec = { seed: 'paired-relay-fixture', iterations: 100, baseline: 10, volatility: 2 };
  const simulation = simulateScenario(spec);
  assert.deepEqual(simulateScenario(spec), simulation);
  const event = asPortfolioEvent(simulation, 'paired-living-worlds-fixture');
  assert.equal(event.source, 'game-platform');
  assert.equal(event.evidence_level, 'E1');
  assert.equal(event.payload.authoritative, false);
  assert.equal(event.payload.real_world_proof, false);
  const relayKeys = ['PORTFOLIO_RELAY_CLAIM_PROTOCOL', 'PORTFOLIO_RELAY_CONSUMER_TOKEN', 'PORTFOLIO_RELAY_PRODUCER_TOKENS', 'PORTFOLIO_RELAY_TOKEN', 'PRIME_TRUST_ABEX_RELAY_TOKEN'];
  const relaySaved = Object.fromEntries(relayKeys.map(k => [k, process.env[k]]));
  const consumerToken = 'synthetic-paired-consumer-fixture-only';
  for (const key of relayKeys) delete process.env[key];
  process.env.PORTFOLIO_RELAY_CLAIM_PROTOCOL = '2';
  process.env.PORTFOLIO_RELAY_CONSUMER_TOKEN = consumerToken;
  const producerToken = 'synthetic-paired-producer-fixture-only';
  const foreignToken = 'synthetic-paired-foreign-producer-only';
  process.env.PORTFOLIO_RELAY_PRODUCER_TOKENS = JSON.stringify({ 'game-platform': producerToken, 'velyqua': foreignToken });
  const python = [
    'import json, tempfile, os',
    'from pathlib import Path',
    'from urllib.parse import parse_qs, urlsplit',
    'from app.portfolio_relay import PortfolioRelayPoller',
    'from app.event_fabric import EventFabric',
    'class Response:',
    '    def __init__(self, payload): self.payload = payload',
    '    def __enter__(self): return self',
    '    def __exit__(self, *args): return False',
    '    def read(self): return json.dumps(self.payload).encode()',
    'def opener(request, timeout):',
    '    q = {k: v[0] for k,v in parse_qs(urlsplit(request.full_url).query).items()}',
    '    print(json.dumps({"method": request.method, "query": q, "authorization": request.get_header("Authorization"), "body": json.loads(request.data) if request.data else None}), flush=True)',
    '    reply = json.loads(input())',
    '    if reply["status"] != 200: raise OSError("synthetic interrupted settlement")',
    '    return Response(reply["body"])',
    'with tempfile.TemporaryDirectory() as tmp:',
    '    fabric = EventFabric(str(Path(tmp) / "events.db"))',
    '    poller = PortfolioRelayPoller(fabric, url="https://portal.example.invalid/api/portfolio-relay", token=os.environ["PAIR_TOKEN"], opener=opener, claim_protocol="2")',
    '    try: poller.pull_once()',
    '    except OSError: pass',
    '    else: raise AssertionError("missing interrupted ACK")',
    '    assert len(fabric.recent()) == 1',
    '    assert poller.pull_once() == {"claimed": 1, "ingested": 1, "acknowledged": 1}',
    '    assert poller.pull_once() == {"claimed": 0, "ingested": 0, "acknowledged": 0}',
    '    assert len(fabric.recent()) == 1',
    '    accepted = fabric.recent()[0]',
    '    assert accepted["event_id"] == os.environ["PAIR_EVENT_ID"]',
    '    assert accepted["correlation_id"] == "paired-living-worlds-fixture"',
    '    assert accepted["source"] == "game-platform" and accepted["evidence_level"] == "E1"',
    '    assert accepted["payload"]["authoritative"] is False and accepted["payload"]["real_world_proof"] is False',
    '    with fabric.connect() as db:',
    "        assert db.execute(\"SELECT count(*) FROM event_projections WHERE status='projected'\").fetchone()[0] == 4",
    '    with fabric.memory.connect() as db:',
    '        assert db.execute("SELECT count(*) FROM episodic_memory").fetchone()[0] == 1',
  ].join('\n');
  const requestEndpoint = async req => {
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    await handlePortfolioRelay({ method: req.method, query: req.query, headers: { authorization: req.authorization }, body: req.body }, res);
    return { status: res.code, body: res.body };
  };
  // Exercise the real pinned producer transport and response validation against
  // the real Portal handler and disposable PostgreSQL, without network access.
  const fixtureEndpoint = 'https://portal.example.invalid/api/portfolio-relay';
  const producerOptions = {
    url: fixtureEndpoint, token: producerToken,
    fetchImpl: async (url, options) => {
      assert.equal(url, fixtureEndpoint);
      assert.equal(options.method, 'POST');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers['content-type'], 'application/json');
      assert.equal(options.headers.authorization, 'Bearer ' + producerToken);
      const reply = await requestEndpoint({
        method: options.method, authorization: options.headers.authorization,
        body: JSON.parse(options.body),
      });
      return { ok: reply.status >= 200 && reply.status < 300, status: reply.status,
        json: async () => reply.body };
    },
  };
  const publish = (authorization, value) => requestEndpoint({
    method: 'POST', authorization, body: { action: 'publish', event: value },
  });
  assert.equal((await publish('Bearer invalid', event)).status, 401);
  assert.equal((await publish('Bearer ' + producerToken, { ...event, source: 'the-portal' })).status, 403);
  assert.equal((await publish('Bearer ' + consumerToken, event)).status, 403);
  assert.deepEqual(await readRelayReceipt(event, producerOptions), {
    available: false, reason: 'receipt_not_found',
  });
  assert.deepEqual(await enqueueViaRelay(event, producerOptions), {
    queued: true, event_id: event.event_id, relay: true,
  });
  const accepted = await publish('Bearer ' + producerToken, event);
  assert.deepEqual(accepted, { status: 202, body: { ok: true, queued: true, event_id: event.event_id } });
  assert.deepEqual(await publish('Bearer ' + producerToken, event), accepted);
  const changed = { ...event, correlation_id: 'changed-fixture' };
  assert.equal((await publish('Bearer ' + producerToken, changed)).status, 409);
  assert.equal(await psql('SELECT count(*) FROM portfolio_event_outbox WHERE event_id=' + literal(event.event_id)), '1');
  const readReceipt = (token, eventId = event.event_id) => requestEndpoint({
    method: 'POST', authorization: 'Bearer ' + token, body: { action: 'receipt', event_id: eventId },
  });
  const expectedReceipt = { event_id: event.event_id, correlation_id: event.correlation_id,
    source: event.source, evidence_level: 'E1', relay_state: 'PENDING', settled_at: null,
    receipt_scope: 'portal_relay_settlement', independent_execution_verified: false };
  assert.deepEqual(await readReceipt(producerToken), { status: 200, body: { ok: true, receipt: expectedReceipt } });
  assert.deepEqual(await readRelayReceipt(event, producerOptions), {
    available: true, receipt: expectedReceipt,
  });
  assert.deepEqual(await readReceipt(foreignToken), await readReceipt(producerToken, 'missing-fixture-event'));
  assert.equal((await readReceipt(foreignToken)).status, 404);
  assert.equal((await readReceipt(consumerToken)).status, 403);
  assert.equal((await readReceipt('wrong-fixture-token')).status, 401);
  let firstAck, staleChecked = false;
  const child = spawn('python3', ['-B', '-c', python], {
    cwd: consumerRoot, env: { PATH: process.env.PATH, PYTHONPATH: consumerRoot, PAIR_TOKEN: consumerToken, PAIR_EVENT_ID: event.event_id },
    stdio: ['pipe', 'pipe', 'inherit'], timeout: 60000,
  });
  const exited = new Promise((resolveExit, reject) => {
    child.on('error', reject);
    child.on('close', code => resolveExit(code));
  });
  try {
    for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
      const req = JSON.parse(line);
      assert.equal(req.authorization, 'Bearer ' + consumerToken);
      let reply;
      if (req.method === 'POST' && !firstAck) {
        firstAck = req.body;
        assert.equal(firstAck.claims.length, 1);
        await psql("UPDATE portfolio_event_outbox SET next_attempt_at=now()-interval '1 second' WHERE event_id=" + literal(event.event_id));
        reply = { status: 503, body: { error: 'synthetic_interruption_before_settlement' } };
      } else {
        reply = await requestEndpoint(req);
        if (req.method === 'GET' && firstAck && reply.body.claims?.length && !staleChecked) {
          assert.notEqual(reply.body.claims[0].claim_token, firstAck.claims[0].claim_token);
          const stale = await requestEndpoint({ method: 'POST', authorization: req.authorization, body: firstAck });
          assert.deepEqual(stale, { status: 200, body: { ok: true, acknowledged: 0 } });
          staleChecked = true;
        }
      }
      child.stdin.write(JSON.stringify(reply) + '\n');
    }
    assert.equal(await exited, 0);
    assert.ok(staleChecked);
    assert.equal(await psql("SELECT status||':'||attempts FROM portfolio_event_outbox WHERE event_id=" + literal(event.event_id)), 'DELIVERED:2');
    const deliveredReceipt = await readReceipt(producerToken);
    assert.equal(deliveredReceipt.status, 200);
    assert.ok(Number.isFinite(Date.parse(deliveredReceipt.body.receipt.settled_at)));
    assert.deepEqual(deliveredReceipt.body.receipt, { ...expectedReceipt, relay_state: 'DELIVERED',
      settled_at: deliveredReceipt.body.receipt.settled_at });
    assert.equal((await readReceipt(foreignToken)).status, 404);
    assert.deepEqual(await readRelayReceipt(event, producerOptions), {
      available: true, receipt: deliveredReceipt.body.receipt,
    });
    assert.deepEqual(await readRelayReceipt(changed, producerOptions), {
      available: false, reason: 'invalid_relay_receipt',
    });
    assert.deepEqual(await readRelayReceipt(event, producerOptions), {
      available: true, receipt: deliveredReceipt.body.receipt,
    });
    assert.equal(await psql('SELECT count(*) FROM portfolio_event_outbox WHERE event_id=' + literal(event.event_id)), '1');
    console.log(JSON.stringify({ scope: 'ISOLATED_ACTUAL_PRODUCER_CLIENT_READBACK',
      event_id: event.event_id, correlation_id: event.correlation_id,
      pending_to_delivered: true, wrong_correlation_denied: true,
      repeat_read_unchanged: true, production: false }));
    console.log(JSON.stringify({ scope: 'ISOLATED_SOURCE_SCOPED_RELAY_RECEIPT',
      event_id: event.event_id, correlation_id: event.correlation_id, pending_to_delivered: true,
      foreign_receipt_denied: true, independent_execution_verified: false, production: false }));
    console.log(JSON.stringify({ scope: 'ISOLATED_THREE_REPOSITORY_RELAY', event_id: event.event_id,
      correlation_id: event.correlation_id, source: event.source, evidence_level: 'E1', durable_rows: 1,
      projections: 4, replay_attempts: 2, source_impersonation_denied: true, stale_claim_denied: true,
      conflicting_replay_denied: true, production: false }));
  } finally {
    child.stdin.end();
    if (child.exitCode === null) child.kill();
    for (const [key, value] of Object.entries(relaySaved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }

  // Hold a competing row lock until after ACK returns. Settlement must skip
  // the locked row rather than wait and authorize against an old clock.
  await psql("INSERT INTO portfolio_event_outbox(event_id,event_json) VALUES('lock-fixture','{\"event_id\":\"lock-fixture\"}');");
  const lockedClaim = (await claim()).claims[0];
  assert.equal(lockedClaim.event_id, 'lock-fixture');
  const locker = spawn('docker', ['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',database], {
    stdio: ['pipe','pipe','inherit'], timeout: 20000,
  });
  const lockExit = new Promise((resolveExit, reject) => {
    locker.on('error', reject);
    locker.on('close', resolveExit);
  });
  const lockLines = createInterface({ input: locker.stdout, crlfDelay: Infinity });
  const ready = lockLines[Symbol.asyncIterator]();
  try {
    locker.stdin.write("SET idle_in_transaction_session_timeout='15s';\nBEGIN;\nSELECT event_id FROM portfolio_event_outbox WHERE event_id='lock-fixture' FOR UPDATE;\n");
    assert.deepEqual(await ready.next(), { value: 'lock-fixture', done: false });
    assert.equal((await acknowledgePortfolioClaims([lockedClaim])).acknowledged, 0);
    assert.equal(await psql("SELECT status FROM portfolio_event_outbox WHERE event_id='lock-fixture';"), 'RETRY');
  } finally {
    locker.stdin.end('ROLLBACK;\n');
    lockLines.close();
    assert.equal(await lockExit, 0);
  }
  await psql("UPDATE portfolio_event_outbox SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE event_id='lock-fixture';");
  assert.equal((await acknowledgePortfolioClaims([lockedClaim])).acknowledged, 0);
  const recovered = (await claim()).claims[0];
  assert.notEqual(recovered.claim_token, lockedClaim.claim_token);
  assert.equal((await acknowledgePortfolioClaims([recovered])).acknowledged, 1);
  console.log('PASS locked ACK skips competing writer, expired claim denied, fresh claim settles');

  // Rollback rehearsal retains the additive column and all delivered records.
  const delivered = await snapshot();
  await psql('BEGIN; ALTER TABLE portfolio_event_outbox DROP COLUMN claim_token; ROLLBACK;');
  assert.equal(await snapshot(), delivered);
  assert.equal(await psql("SELECT count(*) FROM information_schema.columns WHERE table_name='portfolio_event_outbox' AND column_name='claim_token';"), '1');
  console.log(JSON.stringify({ status: 'PASS', postgres: await psql('SHOW server_version;'), liveDatabaseCalls: 0, network: 'none' }));
} finally {
  neonConfig.fetchFunction = priorFetch;
  if (priorDb === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = priorDb;
}
