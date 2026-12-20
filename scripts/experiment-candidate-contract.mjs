import assert from 'node:assert/strict';
import {
  validateExperimentCandidate
} from '../lib/experiment-candidate.js';

const candidate = validateExperimentCandidate({
  schema_version: '1.0',
  candidate_id: 'PTL-EXP-RELAY-001',
  source: 'the-portal',
  title: 'Bounded observation candidate',
  question: 'Can a candidate preserve its evidence boundary?',
  hypothesis: 'Candidate validation can preserve identity.',
  node_ids: ['PTL-A'],
  concepts: ['protocol'],
  provenance: ['contract:test'],
  evidence_boundary: 'Synthetic protocol proof only; no physical or scientific claim.',
  status: 'proposed',
  created_at: '2026-08-28T04:00:00Z'
});

assert.equal(candidate.source, 'the-portal');
assert.equal(candidate.status, 'proposed');
assert.throws(() => validateExperimentCandidate({ ...candidate, status: 'rejected' }), /proposed or accepted/);
assert.throws(() => validateExperimentCandidate({ ...candidate, unexpected: true }), /unsupported fields/);
assert.throws(() => validateExperimentCandidate({ ...candidate, concepts: ['protocol', 'protocol'] }), /duplicates/);
console.log('PASS: Independent Portal candidate validation.');
