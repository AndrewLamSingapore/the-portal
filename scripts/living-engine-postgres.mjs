import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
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
