import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evidenceHash,
  assessRelevance,
  ingestEvidence,
  applyEvidenceToPopulation
} from '../lib/living-evidence.js';

function fakeSql() {
  const rows = new Map();
  const sql = async (strings, ...values) => {
    const text = strings.join('?');
    if (text.includes('create table') || text.includes('create index')) return [];
    if (text.includes('select id,source,summary,relation,target_id')) return rows.has(values[0]) ? [rows.get(values[0])] : [];
    if (text.includes('insert into living_evidence')) {
      const [id,source,summary,relation,target_id,relevance]=values;
      if (rows.has(id)) return [];
      rows.set(id,{id,source,summary,relation,target_id,relevance});
      return [{id}];
    }
    return [];
  };
  return { sql, rows };
}

test('evidence is content-hash deduplicated', async () => {
  const { sql } = fakeSql();
  const first = await ingestEvidence(sql, { source: 'owner', summary: 'A new observation about energy commons.' });
  const second = await ingestEvidence(sql, { source: 'owner', summary: 'A new observation about energy commons.' });
  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  assert.equal(second.ok, true);
  assert.equal(second.duplicate, true);
  assert.equal(second.id, first.id);
});

test('evidence rejects empty input and overlong summaries', async () => {
  const { sql } = fakeSql();
  assert.equal((await ingestEvidence(sql, { source: '', summary: 'x' })).ok, false);
  assert.equal((await ingestEvidence(sql, { source: 'owner', summary: 'x'.repeat(1001) })).ok, false);
});

test('relevance is a bounded lexical similarity against known concepts', () => {
  const score = assessRelevance('shared ownership of energy resources', ['energy', 'commons']);
  assert.ok(score > 0);
  assert.ok(score <= 1);
  assert.equal(assessRelevance('unrelated baking', ['energy', 'commons']), 0);
});

test('unreviewed assertions propose review but never mutate hypotheses or revive fossils', () => {
  const population = [
    { id: 'HYP-1', statement: 'Machines need shared ethics.', epistemic_class: 'INFERRED', state: 'EMERGING', confidence: 0.5, predictions: [], falsifiers: [], hard_kill_conditions: [], ancestry: {} }
  ];
  const fossils = [
    { id: 'FOS-1', statement: 'Energy should be private.', final_confidence: 0.2, superseded_by: 'HYP-1', ancestry: { parent_ids: ['OBS'] } }
  ];
  const evidence = [
    { id: 'EV-1', relation: 'contradicts', target_id: 'HYP-1', summary: 'Machines have no moral standing.' },
    { id: 'EV-2', relation: 'supports', target_id: 'FOS-1', summary: 'New data favours private energy.' }
  ];
  const before=structuredClone({population,fossils,evidence});
  const outcome=applyEvidenceToPopulation({population,fossils,evidence:[...evidence,evidence[0]]});
  assert.deepEqual(outcome.population,population);
  assert.notEqual(outcome.population,population);
  assert.deepEqual(outcome.contradictions,[]);
  assert.deepEqual(outcome.rebirths,[]);
  assert.equal(outcome.lifecycle_mutation_allowed,false);
  assert.deepEqual(outcome.reviewCandidates.map(x=>x.hypothesis_id),['HYP-1','FOS-1']);
  assert.deepEqual({population,fossils,evidence},before);
});
test('concurrent exact replays insert only once; conflicting metadata and delimiter collisions fail closed',async()=>{
 const {sql,rows}=fakeSql();
 const input={source:'a',summary:'b|c',relation:'supports',targetId:'HYP-1'};
 const results=await Promise.all(Array.from({length:8},()=>ingestEvidence(sql,input)));
 assert.equal(results.filter(x=>x.ok&&!x.duplicate).length,1);
 assert.equal(results.filter(x=>x.ok&&x.duplicate).length,7);
 assert.equal(rows.size,1);
 for(const change of [{relation:'contradicts'},{targetId:'HYP-2'},{source:'a|b',summary:'c'}]){
  assert.equal((await ingestEvidence(sql,{...input,...change})).reason,'evidence_replay_conflict');
 }
 assert.equal((await ingestEvidence(sql,{...input,relation:'unknown'})).ok,false);
 assert.equal((await ingestEvidence(sql,{...input,targetId:{}})).ok,false);
 assert.equal((await ingestEvidence(sql,{...input,source:{}})).ok,false);
});
test('duplicate concept tokens cannot inflate lexical relevance',()=>{
 assert.equal(assessRelevance('energy resources',['energy','energy','energy energy']),.5);
});
