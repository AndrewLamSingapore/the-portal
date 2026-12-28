import assert from 'node:assert/strict';
import test from 'node:test';
import { neonConfig } from '@neondatabase/serverless';
import serendipity from '../api/serendipity.js';
import exhibition from '../api/exhibition.js';

async function request(handler, query = {}, method = 'GET') {
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({ method, query }, res);
  return res;
}

const artifact = (id, year = 1900, status = 'ARRIVED', concepts = []) => ({
  id, year, status, concepts, problem: ''
});

async function fixture(rows, run, configured = true) {
  const originalUrl = process.env.DATABASE_URL;
  const originalFetch = globalThis.fetch;
  const originalNeonFetch = neonConfig.fetchFunction;
  const queries = [];
  if (configured) process.env.DATABASE_URL = 'postgresql://fixture:fixture@fixture.invalid/portal';
  else delete process.env.DATABASE_URL;
  globalThis.fetch = async () => { throw new Error('Real network forbidden in archive fixture'); };
  neonConfig.fetchFunction = async (_url, options) => {
    const { query } = JSON.parse(options.body);
    queries.push(query);
    assert.match(query, /^select \* from artifacts order by created_at desc limit /i);
    const fields = ['id', 'year', 'status', 'concepts', 'problem'];
    return { ok: true, json: async () => ({
      fields: fields.map(name => ({ name, dataTypeID: name === 'year' ? 23 : name === 'concepts' ? 3802 : 25 })),
      rows: rows.map(row => fields.map(name => name === 'concepts' ? JSON.stringify(row[name]) : String(row[name]))),
    }) };
  };
  try { await run(queries); }
  finally {
    neonConfig.fetchFunction = originalNeonFetch;
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  }
}

test('serendipity returns 404 when no archive entries exist', () => fixture([], async queries => {
  const res = await request(serendipity);
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error: 'Archive empty' });
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(queries.length, 1);
}));

test('serendipity returns a clear 404 when the only artifact is the source', () => fixture([artifact('one')], async queries => {
  const res = await request(serendipity, { from: 'one' });
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error: 'No alternative artifact' });
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(queries.length, 1);
}));

test('serendipity keeps single-entry discovery for no or unknown source', () => fixture([artifact('one')], async () => {
  for (const query of [{}, { from: 'unknown' }]) {
    const res = await request(serendipity, query);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.id, 'one');
  }
}));

test('serendipity retains scoring and excludes the source in populated archives', () => fixture([
  artifact('one', 1900, 'ARRIVED', ['transit']), artifact('two', 2050, 'TOO EARLY', ['money'])
], async () => {
  const res = await request(serendipity, { from: 'one' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.id, 'two');
  assert.equal(res.body.from, 'one');
  assert.equal(res.body.serendipity_score, 1);
}));

test('exhibition rejects unknown and inherited names without querying the archive', () => fixture([artifact('one')], async queries => {
  for (const id of ['missing', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    const res = await request(exhibition, { id });
    assert.equal(res.statusCode, 404, id);
    assert.deepEqual(res.body, { error: 'Exhibition not found' }, id);
  }
  assert.equal(queries.length, 0);
}));

test('exhibition retains the default, named filters and chronological ordering', () => fixture([
  artifact('late', 2000, 'PARTIALLY ARRIVED', ['money']),
  artifact('early', 1800, 'TOO EARLY', ['transit']),
  artifact('other', 1900, 'FAILED', ['exchange'])
], async queries => {
  const defaultRes = await request(exhibition);
  assert.equal(defaultRes.statusCode, 200);
  assert.equal(defaultRes.body.id, 'late-arrivals');
  assert.deepEqual(defaultRes.body.artifacts.map(a => a.id), ['early', 'late']);
  const money = await request(exhibition, { id: 'money-machines' });
  assert.equal(money.statusCode, 200);
  assert.deepEqual(money.body.artifacts.map(a => a.id), ['other', 'late']);
  assert.equal(queries.length, 2);
}));

test('both routes retain method and unavailable archive boundaries', () => fixture([], async queries => {
  for (const handler of [serendipity, exhibition]) {
    const bad = await request(handler, {}, 'POST');
    assert.equal(bad.statusCode, 405);
    assert.equal(bad.headers.allow, 'GET');
    const unavailable = await request(handler);
    assert.equal(unavailable.statusCode, 503);
    assert.deepEqual(unavailable.body, { error: 'Archive unavailable' });
  }
  assert.equal(queries.length, 0);
}, false));
