import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { neonConfig } from '@neondatabase/serverless';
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
    const isId = /returning (?:outbox\.)?event_id\s*$/i.test(query);
    assert.ok(isClaim || isId || /^\s*do \$outbox\$/i.test(query), 'Unexpected fixture SQL');
    const out = await psql(statement + ';');
    const fields = isClaim
      ? [{ name: 'event_json', dataTypeID: 3802 }, { name: 'attempts', dataTypeID: 23 }, { name: 'claim_token', dataTypeID: 2950 }]
      : isId ? [{ name: 'event_id', dataTypeID: 25 }] : [];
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
