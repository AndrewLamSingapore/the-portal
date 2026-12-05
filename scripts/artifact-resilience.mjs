import assert from 'node:assert/strict';
import { buildLocalArtifact } from '../lib/local-artifact.js';
const draft = buildLocalArtifact('Could shared tools reduce waste?');
assert.deepEqual(draft.sources, []);
assert.equal(draft.model_calls, 0);
assert.equal(draft.evidence_level, 'CONCEPTUAL-INFERENCE');
assert.throws(() => buildLocalArtifact('x'));
assert.throws(() => buildLocalArtifact('x'.repeat(401)));
console.log('PASS: local artifact boundaries, no historical or provider claims.');
