import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalArtifact } from '../lib/local-artifact.js';

test('local conceptual artifact derives from actual discovery rules without a provider', () => {
  const original = globalThis.fetch;
  globalThis.fetch = () => { throw Error('Network forbidden'); };
  try {
    const a = buildLocalArtifact('How could a city reduce water waste?');
    assert.deepEqual(a, buildLocalArtifact('How could a city reduce water waste?'));
    assert.notDeepEqual(a, buildLocalArtifact('How could a city improve transport?'));
    assert.equal(a.generation_mode, 'DETERMINISTIC_LOCAL');
    assert.equal(a.evidence_level, 'CONCEPTUAL-INFERENCE');
    assert.equal(a.model_calls, 0);
    assert.equal(a.archive_matches, 0);
    assert.deepEqual(a.sources, []);
    assert.equal(a.lifecycle[0].phase, 'PROPOSED');
    assert.equal(a.hypotheses.length, 3);
    assert.ok(a.hypotheses.every(x => !x.performed && x.falsifier && x.experiment));
    assert.equal(a.persistence, 'visitor-export-only');
    assert.equal(a.year, undefined);
    assert.equal(a.id, undefined);
    assert.throws(() => buildLocalArtifact('x'));
    assert.throws(() => buildLocalArtifact('x'.repeat(401)));
  } finally { globalThis.fetch = original; }
});
