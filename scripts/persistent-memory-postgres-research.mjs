import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
// Explicitly disposable database only; no production adapter or external network.
const container=process.env.PORTAL_ADMISSION_TEST_CONTAINER;
assert.match(container||'',/^abex-portal-admission-[a-z0-9-]+$/);
function command(args,input=''){return new Promise((resolve,reject)=>{
 const child=spawn('docker',args,{stdio:['pipe','pipe','pipe']});let out='',err='';
 child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);
 child.on('error',reject);child.on('close',c=>c===0?resolve(out.trim()):reject(Error(err.slice(-2000))));child.stdin.end(input);
});}
assert.equal(await command(['inspect','--format','{{index .Config.Labels "portal.admission-test"}}',container]),'1');
assert.equal(await command(['inspect','--format','{{.HostConfig.NetworkMode}}',container]),'none');
const db='portal_memory_research_test',restored='portal_memory_research_restore';
await command(['exec',container,'createdb','-U','postgres',db]);
const sql=(q,d=db)=>command(['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',d],q);
const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
const uuid=v=>lit(v)+'::uuid';
const schema='portal_memory_fixture';
const actor='10000000-0000-0000-0000-000000000001',other='10000000-0000-0000-0000-000000000002';
const outsider='10000000-0000-0000-0000-000000000003';
await sql(readFileSync(new URL('./fixtures/persistent-memory-research.sql',import.meta.url),'utf8'));
await sql(`insert into ${schema}.scopes values ('A',1,'v1',0),('B',1,'v1',0);
 insert into ${schema}.actors values ('A',${uuid(actor)},true),('A',${uuid(other)},true),('B',${uuid(outsider)},true);
 insert into ${schema}.reviewed_records values
 ('A','R1',1,'v1','T1','raw:1','reviewer:1','2020-01-01','2020-01-02',true),
 ('A','R2',1,'v1','T2','raw:2','reviewer:1','2020-01-01','2020-01-02',true),
 ('A','R3',1,'v1','T3','raw:3','reviewer:1','2020-01-01','2020-01-02',true),
 ('B','R1',1,'v1','T9','raw:9','reviewer:9','2020-01-01','2020-01-02',true);`);
const admit=(id,receipt,expected=0,who=actor,scope='A',d=db)=>sql(`select ${schema}.admit(${uuid(who)},${lit(scope)},${uuid(id)},${expected},${lit(receipt)});`,d).then(JSON.parse);
const read=(who=actor,scope='A',gen=1,source='v1',cutoff='clock_timestamp()',d=db)=>sql(`select ${schema}.read_memory(${uuid(who)},${lit(scope)},${gen},${lit(source)},${cutoff});`,d).then(JSON.parse);
const mutate=(statement,d=db)=>sql(`begin; select scope_id from ${schema}.scopes where scope_id='A' for update; ${statement}; commit;`,d);
const q1=randomUUID();
assert.equal((await admit(q1,'R1',0,outsider)).kind,'denied');
assert.equal((await read(outsider)).kind,'denied');
assert.equal((await admit(q1,'missing')).reason,'receipt_not_qualified');
const a=await admit(q1,'R1');assert.equal(a.kind,'committed');assert.equal(a.sequence,1);
assert.equal((await admit(q1,'R1')).kind,'replay');
assert.equal((await admit(q1,'R1',0,other)).kind,'conflict');
assert.equal((await admit(q1,'R2')).kind,'conflict');
assert.equal((await read()).records.length,1);
assert.equal((await read(actor,'A',1,'v1',"'2020-01-01'::timestamptz")).records.length,0);
assert.deepEqual(await read(outsider,'B'),{kind:'synthetic_memory',records:[]});
assert.equal((await read(actor,'A',2)).records.length,0);
assert.equal((await read(actor,'A',1,'v1',"clock_timestamp()+interval '1 day'")).kind,'unavailable');
const ids=[randomUUID(),randomUUID()],rs=['R2','R3'];
const race=await Promise.all(ids.map((id,i)=>admit(id,rs[i],1)));
assert.deepEqual(race.map(x=>x.kind).sort(),['committed','conflict']);
const winner=race.findIndex(x=>x.kind==='committed');
assert.equal(await sql(`select revision from ${schema}.scopes where scope_id='A';`),'2');
assert.equal(await sql(`select count(*) from ${schema}.events;`),'2');
await mutate(`update ${schema}.actors set active=false where scope_id='A' and actor_id=${uuid(actor)}`);
assert.equal((await admit(q1,'R1')).kind,'denied');assert.equal((await read()).kind,'denied');
await mutate(`update ${schema}.actors set active=true where scope_id='A' and actor_id=${uuid(actor)}`);
await mutate(`update ${schema}.reviewed_records set active=false where scope_id='A' and receipt_id='R1'`);
assert.equal((await admit(q1,'R1')).reason,'receipt_not_qualified');assert.equal((await read()).records.length,1);
await mutate(`update ${schema}.reviewed_records set active=true,raw_ref='changed' where scope_id='A' and receipt_id='R1'`);
assert.equal((await admit(q1,'R1')).kind,'conflict');assert.equal((await read()).records.length,1);
await mutate(`update ${schema}.reviewed_records set raw_ref='raw:1' where scope_id='A' and receipt_id='R1'`);
await mutate(`update ${schema}.scopes set source_revision='v2' where scope_id='A'`);
assert.equal((await read()).records.length,0);assert.equal((await admit(q1,'R1')).reason,'receipt_not_qualified');
await mutate(`update ${schema}.scopes set source_revision='v1' where scope_id='A'`);
assert.equal((await read()).records.length,2);
await sql('create role portal_memory_fixture_untrusted nologin;');
await assert.rejects(sql(`set role portal_memory_fixture_untrusted; select * from ${schema}.events;`),/permission denied/);
await assert.rejects(sql(`set role portal_memory_fixture_untrusted; select ${schema}.read_memory(${uuid(actor)},'A',1,'v1',clock_timestamp());`),/permission denied/);
// Independent in-process checkpoint over all four tables; not a production signature.
const snapshot=`select jsonb_build_object(
 'scopes',(select jsonb_agg(to_jsonb(s) order by scope_id) from ${schema}.scopes s),
 'actors',(select jsonb_agg(to_jsonb(a) order by scope_id,actor_id) from ${schema}.actors a),
 'receipts',(select jsonb_agg(to_jsonb(r) order by scope_id,receipt_id) from ${schema}.reviewed_records r),
 'events',(select jsonb_agg(to_jsonb(e) order by scope_id,sequence) from ${schema}.events e));`;
const digest=s=>createHash('sha256').update(s).digest('hex');
const checkpoint=digest(await sql(snapshot));
const dump=await command(['exec',container,'pg_dump','-U','postgres','-d',db,'--schema='+schema,'--no-owner']);
await command(['exec',container,'createdb','-U','postgres',restored]);await sql(dump,restored);
assert.equal(digest(await sql(snapshot,restored)),checkpoint);
assert.equal((await admit(q1,'R1',0,actor,'A',restored)).kind,'replay');
assert.equal((await admit(ids[winner],rs[winner],1,actor,'A',restored)).kind,'replay');
assert.equal((await read(actor,'A',1,'v1','clock_timestamp()',restored)).records.length,2);
await assert.rejects(sql(`set role portal_memory_fixture_untrusted; delete from ${schema}.events;`,restored),/permission denied/);
await mutate(`update ${schema}.actors set active=false where scope_id='A' and actor_id=${uuid(actor)}`,restored);
assert.equal((await read(actor,'A',1,'v1','clock_timestamp()',restored)).kind,'denied');
assert.notEqual(digest(await sql(snapshot,restored)),checkpoint);
assert.equal(digest(await sql(snapshot)),checkpoint);
console.log('PASS: disposable persistent-memory admission, scoped reads, replay, competing writers, revocation and checkpointed restoration');
