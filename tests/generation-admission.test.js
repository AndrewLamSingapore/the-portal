import assert from 'node:assert/strict';
import test from 'node:test';
import { neonConfig } from '@neondatabase/serverless';
import { ADMISSION_POLICY, ensureGenerationAdmission, admitGeneration, finishGeneration } from '../lib/generation-admission.js';
import { ARTIFACT_GENERATION_LIMITS } from '../lib/artifact-generation.js';

function body(rows = []) {
  const names = Object.keys(rows[0] || {});
  return { fields: names.map(name => ({ name, dataTypeID: name === 'accepted' ? 16 : name === 'retry_after_seconds' ? 23 : 25 })),
    rows: rows.map(row => names.map(name => String(row[name]))) };
}
async function fixture(run, { database = true, available = true, reason = 'admitted',
  unknown = false, malformed = false, finishFailure = false, preview = false, ledger = {} } = {}) {
  const previous = { key: process.env.OPENAI_API_KEY, database: process.env.DATABASE_URL,
    vercel: process.env.VERCEL, vercelEnv: process.env.VERCEL_ENV, fetch: globalThis.fetch,
    databaseFetch: neonConfig.fetchFunction, error: console.error, warn: console.warn };
  const state = { providerCalls: 0, queries: [], admissions: 0, reservations: 0, finishes: 0 };
  process.env.OPENAI_API_KEY = 'synthetic-provider-fixture-not-real';
  if (database) process.env.DATABASE_URL = ['postgresql:', '//fixture:fixture@fixture.invalid/portal'].join('');
  else delete process.env.DATABASE_URL;
  if (preview) { process.env.VERCEL = '1'; process.env.VERCEL_ENV = 'preview'; }
  else { delete process.env.VERCEL; process.env.VERCEL_ENV = 'production'; }
  globalThis.__portalBuckets?.clear();
  console.error = () => {}; console.warn = () => {};
  globalThis.fetch = async url => { assert.equal(url, 'https://api.openai.com/v1/responses'); state.providerCalls++; return { ok: false, status: 500 }; };
  function execute(query) {
    state.queries.push(query);
    if (!available) throw Error('Synthetic SQL unavailable');
    if (/SELECT \* FROM portal_generation_admission\.admit/.test(query.query)) {
      state.admissions++;
      assert.match(query.params[1], /^[a-f0-9]{64}$/);
      if (reason === 'admitted') state.reservations++;
      if (unknown) throw Error('Synthetic acknowledged response lost after possible commit');
      return body([{ accepted: malformed ? 'invalid' : reason === 'admitted', reason,
        retry_after_seconds: 42, request_id: query.params[0],
        allowance_micro_usd: 10000000, reserved_micro_usd: 1080000, remaining_micro_usd: 8920000, ...ledger }]);
    }
    if (/SELECT portal_generation_admission\.finish/.test(query.query)) {
      state.finishes++;
      if (finishFailure) throw Error('Synthetic lease completion unavailable');
    }
    return body();
  }
  neonConfig.fetchFunction = async (_url, options) => {
    const request = JSON.parse(options.body);
    return { ok: true, json: async () => request.queries ? { results: request.queries.map(execute) } : execute(request) };
  };
  try { await run(state); }
  finally {
    globalThis.__portalBuckets?.clear();
    globalThis.fetch = previous.fetch; neonConfig.fetchFunction = previous.databaseFetch;
    console.error = previous.error; console.warn = previous.warn;
    for (const [name, value] of [['OPENAI_API_KEY', previous.key], ['DATABASE_URL', previous.database], ['VERCEL', previous.vercel], ['VERCEL_ENV', previous.vercelEnv]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
}
const clientHash = 'a'.repeat(64);
test('retained admission rejects missing or unavailable database', async () => {
  await fixture(async state => { await assert.rejects(admitGeneration(clientHash), /Shared generation controls unavailable/); assert.equal(state.providerCalls, 0); }, { database: false });
  await fixture(async state => { await assert.rejects(admitGeneration(clientHash), /Shared generation controls unavailable/); assert.equal(state.providerCalls, 0); }, { available: false });
});
test('unknown or malformed admission is never retried', async () => {
  for (const options of [{ unknown: true }, { malformed: true }]) {
    await fixture(async state => {
      await assert.rejects(admitGeneration(clientHash), /Shared generation controls unavailable/);
      assert.equal(state.admissions, 1); assert.equal(state.providerCalls, 0); assert.equal(state.finishes, 0);
    }, options);
  }
});
for (const reason of ['credit_exhausted', 'client_rate_limited', 'global_rate_limited', 'concurrency_limited']) {
  test('retained admission reports ' + reason, async () => fixture(async state => {
    const result = await admitGeneration(clientHash);
    assert.equal(result.accepted, false); assert.equal(result.reason, reason);
    assert.equal(state.providerCalls, 0); assert.equal(state.finishes, 0);
  }, { reason }));
}
test('retained admission reserves once and completion does not call provider', async () => fixture(async state => {
  const result = await admitGeneration(clientHash);
  assert.equal(result.accepted, true); assert.equal(result.reserved_micro_usd, 1080000); assert.equal(result.remaining_micro_usd, 8920000);
  await finishGeneration(result.request_id);
  assert.equal(state.reservations, 1); assert.equal(state.finishes, 1); assert.equal(state.providerCalls, 0);
}));
test('completion failure does not undo an acknowledged reservation', async () => fixture(async state => {
  const result = await admitGeneration(clientHash);
  await assert.rejects(finishGeneration(result.request_id));
  assert.equal(state.reservations, 1); assert.equal(state.finishes, 1); assert.equal(state.providerCalls, 0);
}, { finishFailure: true }));
test('bootstrap failure is retryable later but never silently falls back to local generation', async () => {
  let calls = 0;
  const fakeSql = { query: query => query, transaction: async () => { calls++; if (calls === 1) throw Error('fixture'); return []; } };
  await assert.rejects(ensureGenerationAdmission(fakeSql), /Shared generation controls unavailable/);
  assert.equal(await ensureGenerationAdmission(fakeSql), fakeSql);
  await ensureGenerationAdmission(fakeSql);
  assert.equal(calls, 2);
});
test('cost policy identity matches exact production provider transport limits', () => {
  for (const [key, value] of Object.entries(ARTIFACT_GENERATION_LIMITS)) assert.equal(ADMISSION_POLICY[key], value);
  assert.equal(ADMISSION_POLICY.allowanceMicroUsd, 10000000);
  assert.equal(ADMISSION_POLICY.reservationMicroUsd, 1080000);
});

test('inconsistent retained credit metadata fails closed', async () => {
  for (const ledger of [{ remaining_micro_usd: 1 }, { allowance_micro_usd: 20000000 }, { reserved_micro_usd: 1, remaining_micro_usd: 9999999 }]) {
    await fixture(async state => { await assert.rejects(admitGeneration(clientHash), /Shared generation controls unavailable/); assert.equal(state.providerCalls, 0); }, { ledger });
  }
});
