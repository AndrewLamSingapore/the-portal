import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { ingestEvidence, ensureEvidenceSchema, evidenceHash } from '../lib/living-evidence.js';

// Only run against the existing disposable network-isolated test container.
const container=process.env.PORTAL_ADMISSION_TEST_CONTAINER;
assert.match(container||'',/^abex-portal-admission-[a-z0-9-]+$/);
function command(args,input=''){
 return new Promise((resolve,reject)=>{
  const child=spawn('docker',args,{stdio:['pipe','pipe','pipe']});
  let out='',err='';
  child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);
  child.on('error',reject);child.on('close',c=>c===0?resolve(out.trim()):reject(Error(err.slice(-1500))));
  child.stdin.end(input);
 });
}
assert.equal(await command(['inspect','--format','{{index .Config.Labels "portal.admission-test"}}',container]),'1');
assert.equal(await command(['inspect','--format','{{.HostConfig.NetworkMode}}',container]),'none');
const database='portal_living_evidence_test';
await command(['exec',container,'createdb','-U','postgres',database]);
const psql=(query,db=database)=>command(['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',db],query);
const literal=value=>{
 if(value===null)return 'NULL';
 if(typeof value==='number'&&Number.isFinite(value))return String(value);
 if(typeof value==='string')return "'"+value.replaceAll("'","''")+"'";
 throw Error('Unsupported fixture value');
};
const adapter=db=>async(parts,...values)=>{
 const query=parts.reduce((s,p,i)=>s+p+(i<values.length?literal(values[i]):''),'').trim();
 // Schema setup emits no rows; selects and inserts use the actual SQL.
 if(/^select\b/i.test(query))return JSON.parse(await psql("SELECT coalesce(json_agg(r),'[]'::json) FROM ("+query+") r;",db));
 if(/\breturning\b/i.test(query))return JSON.parse(await psql("WITH r AS ("+query+") SELECT coalesce(json_agg(r),'[]'::json) FROM r;",db));
 await psql(query+';',db);return [];
};
const sql=adapter(database);
await ensureEvidenceSchema(sql); // Exercise data concurrency, not initial DDL races.
const input={source:'fictional source',summary:'Synthetic energy observation',relation:'supports',targetId:'HYP-1'};
const results=await Promise.all(Array.from({length:12},()=>ingestEvidence(sql,input)));
assert.equal(results.filter(r=>r.ok&&!r.duplicate).length,1);
assert.equal(results.filter(r=>r.ok&&r.duplicate).length,11);
assert.ok(results.every(r=>r.id===evidenceHash(input.source,input.summary)&&r.verification==='UNREVIEWED_ASSERTION'));
const raceInput={source:'fixture-race',summary:'Fictional changed signal'};
const race=await Promise.all([ingestEvidence(sql,{...raceInput,relation:'supports',targetId:'A'}),ingestEvidence(sql,{...raceInput,relation:'contradicts',targetId:'B'})]);
assert.equal(race.filter(r=>r.ok&&!r.duplicate).length,1);
assert.equal(race.filter(r=>r.reason==='evidence_replay_conflict').length,1);
const ambiguous={source:'a',summary:'b|c'};
assert.equal((await ingestEvidence(sql,ambiguous)).ok,true);
assert.equal((await ingestEvidence(sql,{source:'a|b',summary:'c'})).reason,'evidence_replay_conflict');
assert.equal((await ingestEvidence(sql,{...input,targetId:'changed'})).reason,'evidence_replay_conflict');
assert.equal(await psql('SELECT count(*) FROM living_evidence;'),'3');
assert.equal(await psql('SELECT count(*) FROM living_evidence WHERE consumed;'),'0');
const snapshot='SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM living_evidence r;';
const dump=await command(['exec',container,'pg_dump','-U','postgres','-d',database,'--table=living_evidence','--no-owner']);
const restored='portal_living_evidence_restore';
await command(['exec',container,'createdb','-U','postgres',restored]);
await psql(dump,restored);
assert.deepEqual(JSON.parse(await psql(snapshot,restored)),JSON.parse(await psql(snapshot)));
const replay=await ingestEvidence(adapter(restored),input);
assert.equal(replay.ok,true);assert.equal(replay.duplicate,true);
assert.equal((await ingestEvidence(adapter(restored),{...input,relation:'contradicts'})).reason,'evidence_replay_conflict');
assert.equal(await psql('SELECT count(*) FROM living_evidence;',restored),'3');
console.log('PASS: real PostgreSQL concurrent replay, conflicting metadata, legacy hash ambiguity, backup and restore. No external providers or production DB.');
