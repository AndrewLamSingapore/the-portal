import test from 'node:test';
import assert from 'node:assert/strict';
import { localDiscovery } from '../local-discovery.js';
test('local discovery is deterministic and works with network access forbidden', () => {
  const original = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Network forbidden'); };
  try {
    const input = 'How could a city reduce water waste?';
    const a = localDiscovery(input);
    assert.deepEqual(a, localDiscovery(input));
    assert.equal(a.safety.model_calls, 0);
    assert.equal(a.grounding.mode, 'local_no_retrieval');
    assert.equal(a.grounding.matched_nodes, 0);
    assert.match(a.stages.connect.disclosure, /no archive, graph or semantic retrieval/);
    assert.equal(a.stages.hypothesize.candidates.length, 3);
    assert.ok(a.stages.experiment.proposals.every(x => !x.performed));
    assert.notDeepEqual(a, localDiscovery('I observed different conditions'));
    assert.throws(() => localDiscovery('x'));
    assert.throws(() => localDiscovery('x'.repeat(401)));
  } finally { globalThis.fetch = original; }
});

test('Chinese local discovery exports the same unperformed hypotheses without retrieval', async () => {
  const {buildLocalArtifact}=await import('../lib/local-artifact.js');
  const original=globalThis.fetch; globalThis.fetch=()=>{throw Error('network forbidden')};
  try {
    const input='如何减少城市用水浪费？', b=localDiscovery(input,'zh-CN');
    assert.deepEqual(b,localDiscovery(input,'zh-CN'));
    assert.equal(b.seed.intent,'QUESTION');
    assert.equal(localDiscovery('我观察到水位变化','zh-CN').seed.intent,'OBSERVATION');
    assert.equal(b.safety.model_calls,0);assert.equal(b.grounding.matched_nodes,0);
    assert.equal(b.stages.hypothesize.candidates.length,3);
    const a=buildLocalArtifact(input,'zh-CN');
    assert.deepEqual(a.hypotheses.map(x=>x.statement),b.stages.hypothesize.candidates.map(x=>x.statement));
    assert.equal(a.model_calls,0);assert.equal(a.archive_matches,0);
    assert.ok(a.hypotheses.every(x=>!x.performed));
    assert.match(a.hypotheses[0].statement,/减少城市用水浪费/);
    assert.throws(()=>localDiscovery('啊','zh-CN'));
    assert.throws(()=>localDiscovery('中'.repeat(401),'zh-CN'));
  } finally {globalThis.fetch=original}
});
