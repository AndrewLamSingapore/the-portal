import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSearch, searchAdmission } from '../lib/search-controls.js';
import { openAiEmbed, semanticScores } from '../lib/semantic-embeddings.js';
test('search input bounds reject ambiguous and expensive queries',()=>{
  for(const q of [['x'],{},'x'.repeat(257),'😀'.repeat(257)])assert.ok(validateSearch({q}).error);
  for(const limit of ['0','25','2.5','1e1',['1']])assert.ok(validateSearch({limit}).error);
  assert.deepEqual(validateSearch({q:'  privacy  ',limit:'24'}),{query:'privacy'});
});
test('shared admission denies exhausted budgets and storage failure',async()=>{
  const counts=new Map();
  const sql=async(strings,...values)=>{if(strings.join('').includes('returning hits')){const key=values[0];counts.set(key,(counts.get(key)||0)+1);return [{hits:counts.get(key)}];}return [];};
  for(let i=0;i<20;i++)assert.equal((await searchAdmission({socket:{remoteAddress:'fixture'}},{sql})).allowed,true);
  assert.equal((await searchAdmission({socket:{remoteAddress:'fixture'}},{sql})).status,429);
  assert.equal((await searchAdmission({}, {sql:async()=>{throw Error('offline')}})).status,503);
  assert.equal((await searchAdmission({}, {sql:null})).status,503);
});
test('retired embeddings cannot use ambient provider keys or transport',async()=>{
  await assert.rejects(openAiEmbed(['x'],{fetchImpl:async()=>{throw Error('unexpected transport')}}),/retired/i);
  const result=await semanticScores('privacy',[{id:'a',label:'Privacy'}],{sql:async()=>{throw Error('unexpected database access')},embedder:async()=>{throw Error('unexpected embedding call')}});
  assert.equal(result.status.mode,'lexical_fallback');assert.equal(result.status.degraded,true);assert.equal(result.scores.size,0);
});
