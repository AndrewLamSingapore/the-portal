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
