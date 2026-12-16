import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { neonConfig } from '@neondatabase/serverless';
import { runAutonomyCycle, ensureAutonomySchema } from '../lib/autonomy.js';
import { enqueueJob, claimNextJob, checkpointJob, completeJob } from '../lib/living-engine.js';

// Deliberately isolated integration test using the existing disposable CI DB.
// Only fixed test fixtures are sent through the tagged SQL adapter.
const container = process.env.PORTAL_ADMISSION_TEST_CONTAINER;
assert.match(container || '', /^abex-portal-admission-[a-z0-9-]+$/);
function command(args, input = '') {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', chunk => out += chunk);
    child.stderr.on('data', chunk => err += chunk);
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(out.trim()) : reject(Error(err.slice(-1500))));
    child.stdin.end(input);
  });
}
assert.equal(await command(['inspect','--format','{{index .Config.Labels "portal.admission-test"}}',container]),'1');
assert.equal(await command(['inspect','--format','{{.HostConfig.NetworkMode}}',container]),'none');
const database = 'portal_living_engine_test';
await command(['exec',container,'createdb','-U','postgres',database]);
const psql = text => command(['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',database],text);
function literal(value) {
  if (value === null) return 'NULL';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return "'" + value.replaceAll("'", "''") + "'";
  throw Error('Unsupported fixture value');
}
async function sql(parts, ...values) {
  const query = parts.reduce((s, part, i) => s + part + (i < values.length ? literal(values[i]) : ''), '').trim();
  if (/\breturning\b/i.test(query)) {
    // PostgreSQL does not permit data-modifying CTEs nested inside another CTE.
    // For terminal writes, use the existing top-level CTE and wrap its INSERT
    // with a second top-level CTE to capture the actual returned receipt.
    const marker = /\)\s*insert into living_audit/i;
    const statement = /^with finished as/i.test(query)
      ? query.replace(marker, '), receipt AS (insert into living_audit') + ') SELECT coalesce(json_agg(receipt), \'[]\'::json) FROM receipt;'
      : 'WITH receipt AS (' + query + ') SELECT coalesce(json_agg(receipt), \'[]\'::json) FROM receipt;';
    return JSON.parse(await psql(statement));
  }
  await psql(query + ';');
  return [];
}
await enqueueJob(sql,{kind:'OTHER',idempotencyKey:'other'});
const expected = await enqueueJob(sql,{idempotencyKey:'expected'});
const claims = await Promise.all([claimNextJob(sql,{owner:'same-worker',kind:'LIVING_CYCLE'}),claimNextJob(sql,{owner:'rival',kind:'LIVING_CYCLE'})]);
assert.equal(claims.filter(Boolean).length,1);
const first = claims.find(Boolean);
assert.equal(first.id,expected.id);
assert.equal(await checkpointJob(sql,first,{first:true}),true);
await psql("UPDATE living_jobs SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE id="+literal(first.id)+";");
assert.equal(await checkpointJob(sql,first,{stale:true}),false);
assert.equal(await completeJob(sql,first),false);
const second = await claimNextJob(sql,{owner:first.lease_owner,kind:'LIVING_CYCLE'});
assert.equal(second.attempt,first.attempt+1);
assert.equal(await completeJob(sql,first),false);
assert.equal(await completeJob(sql,{...second,lease_owner:'wrong'}),false);
assert.equal(await checkpointJob(sql,second,{fresh:true}),true);
const outcomes = await Promise.all([completeJob(sql,second,{result:{winner:true}}),completeJob(sql,second,{result:{winner:true}})]);
assert.equal(outcomes.filter(Boolean).length,1);
assert.equal(await psql("SELECT count(*) FROM living_audit WHERE event='job.completed';"),'1');
assert.equal(await psql("SELECT count(*) FROM living_jobs WHERE kind='OTHER' AND status='QUEUED';"),'1');
assert.equal(await psql("SELECT count(*) FROM living_jobs WHERE status='COMPLETED' AND result->>'winner'='true' AND NOT (checkpoint ? 'stale');"),'1');
console.log(JSON.stringify({status:'PASS',providerCalls:0,liveDatabaseCalls:0}));

// Exercise the actual daily autonomy handler's SQL on this same isolated database.
// The first two reads are deliberately released together after both see no row.
const originalUrl = process.env.DATABASE_URL;
const originalEnabled = process.env.PORTAL_AUTONOMY_ENABLED;
const originalFetch = neonConfig.fetchFunction;
let firstReads = 0;
let releaseReads;
const bothRead = new Promise(resolve => { releaseReads = resolve; });
try {
  const fixtureUrl = new URL('postgresql://fixture.invalid/portal');
  fixtureUrl.username = 'fixture';
  fixtureUrl.password = 'fixture';
  process.env.DATABASE_URL = fixtureUrl.href;
  process.env.PORTAL_AUTONOMY_ENABLED = '1';
  await psql('CREATE TABLE artifacts(id text PRIMARY KEY, created_at timestamptz NOT NULL);');
  const receiptFields = [
    {name:'run_id',dataTypeID:25},{name:'status',dataTypeID:25},
    {name:'item_count',dataTypeID:23},{name:'digest_json',dataTypeID:3802},
    {name:'created_at',dataTypeID:1184}
  ];
  neonConfig.fetchFunction = async (_url, request) => {
    const {query,params} = JSON.parse(request.body);
    const statement = query.replace(/\$(\d+)/g, (_, index) => literal(params[Number(index)-1]));
    let fields = [], rows = [];
    if (/^\s*create table if not exists portal_autonomy_runs/i.test(query)) {
      await psql(statement + ';');
    } else if (/^\s*select \* from artifacts/i.test(query)) {
      assert.equal(await psql(statement + ';'), '');
    } else if (/^\s*(select run_id,status,item_count,digest_json,created_at from portal_autonomy_runs|insert into portal_autonomy_runs)/i.test(query)) {
      const insert = /^\s*insert/i.test(query);
      const result = await psql("WITH receipt AS (" + statement + ") SELECT coalesce(json_agg(receipt),'[]'::json) FROM receipt;");
      fields = receiptFields;
      rows = JSON.parse(result).map(row => fields.map(({name}) => name === 'digest_json' ? JSON.stringify(row[name]) : String(row[name])));
      if (!insert && firstReads < 2) {
        assert.equal(rows.length,0);
        if (++firstReads === 2) releaseReads();
        await bothRead;
      }
    } else throw Error('Unexpected autonomy fixture SQL');
    return {ok:true,json:async()=>({fields,rows})};
  };
  await ensureAutonomySchema();
  const now = new Date('2026-12-16T00:00:00.000Z');
  const results = await Promise.all([runAutonomyCycle({now}),runAutonomyCycle({now})]);
  assert.deepEqual(results.map(r=>r.status).sort(),['COMPLETED','IDEMPOTENT_REPLAY']);
  assert.equal(results[0].run.run_id,results[1].run.run_id);
  assert.equal(await psql('SELECT count(*) FROM portal_autonomy_runs;'),'1');
  const replay = await runAutonomyCycle({now});
  assert.equal(replay.status,'IDEMPOTENT_REPLAY');
  assert.equal(replay.run.run_id,results[0].run.run_id);
  console.log('PASS daily autonomy competing inserts and durable replay (actual PostgreSQL)');
} finally {
  neonConfig.fetchFunction = originalFetch;
  if (originalUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = originalUrl;
  if (originalEnabled === undefined) delete process.env.PORTAL_AUTONOMY_ENABLED; else process.env.PORTAL_AUTONOMY_ENABLED = originalEnabled;
}
