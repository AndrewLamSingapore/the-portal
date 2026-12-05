import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildLocalArtifact } from '../lib/local-artifact.js';

const script=fileURLToPath(new URL('../scripts/portable-discovery.py',import.meta.url));
const cases=[
 ['en','How could a city reduce water waste?'],
 ['en','I observed different conditions'],
 ['en','aa'],
 ['en','one two three four five four'],
 ['en','  a_long-word   with\tother\n words  '],
 ['en','x'.repeat(71)+'😀 after'],
 ['en','x'.repeat(400)],
 ['zh-CN','如何减少城市用水浪费？'],
 ['zh-CN','我观察到水位变化，水温上升；水温上升。'],
 ['zh-CN','假设，😀，长时间观察数据'],
 ['zh-CN','中'.repeat(73)],
 ['zh-CN','水质\ufeff检测\u3000记录'],
 ['zh-CN','中'.repeat(400)]
];
function run(input,language){
 return spawnSync(process.env.PYTHON||'python3',['-I','-S',script,'--language',language],
 {input:Buffer.from(input,'utf8'),encoding:'utf8',timeout:15000,maxBuffer:1024*1024});
}
test('standalone Python export exactly matches existing bilingual browser artifact',()=>{
 for(const [language,input] of cases){
  const result=run(input,language);
  assert.equal(result.status,0,result.stderr||String(result.error));
  assert.deepEqual(JSON.parse(result.stdout),buildLocalArtifact(input,language),language+' '+input.slice(0,30));
 }
});
test('portable export rejects invalid input and stays unperformed',()=>{
 for(const input of ['','x','中'.repeat(401),'😀'.repeat(201)]){
  assert.throws(()=>buildLocalArtifact(input,'zh-CN'));
  assert.equal(run(input,'zh-CN').status,2);
 }
 const out=JSON.parse(run('如何检验假设？','zh-CN').stdout);
 assert.equal(out.model_calls,0);assert.equal(out.archive_matches,0);
 assert.deepEqual(out.sources,[]);
 assert.ok(out.hypotheses.every(x=>x.performed===false));
});
