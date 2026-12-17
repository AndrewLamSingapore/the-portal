import assert from 'node:assert/strict';
import {
  attachExperimentResults,
  canonicalExperimentResult,
  validatePrimeExperimentResult
} from '../lib/experiment-result.js';

const result = {
  schema_version: '1.0',
  result_id: 'PRM-RES-ABC123',
  result_version: 5,
  source: 'prime',
  experiment_id: 'PRM-EXP-ABC123',
  candidate_id: 'PTL-EXP-ABC123',
  node_ids: ['PTL-A'],
  status: 'completed',
  conclusion: 'evidence_collected',
  evidence_summary: {
    observation_count: 1,
    evidence_levels: { derived: 0, raw: 1, reference: 0 },
    provenance_complete: true,
    first_observed_at: '2026-08-28T03:05:00Z',
    last_observed_at: '2026-08-28T03:05:00Z'
  },
  safety: {
    actuation_authorized: false,
    owner_approval_inferred: false,
    scientific_support_claimed: false
  },
  updated_at: '2026-08-28T03:10:00Z'
};

assert.equal(validatePrimeExperimentResult(result).result_id, result.result_id);
assert.equal(canonicalExperimentResult(result), canonicalExperimentResult({ ...result, node_ids: ['PTL-A'] }));
assert.throws(() => validatePrimeExperimentResult({
  ...result,
  safety: { ...result.safety, actuation_authorized: true }
}), /non-actuating/);
assert.throws(() => validatePrimeExperimentResult({
  ...result,
  evidence_summary: { ...result.evidence_summary, observation_count: 2 }
}), /equal observation_count/);

const graph = attachExperimentResults({
  nodes: [{ id: 'PTL-A', year: 2026, title: 'Candidate', concepts: [] }],
  edges: []
}, [result]);
assert.ok(graph.nodes.some(node => node.id === 'RESULT-PRM-EXP-ABC123'));
assert.ok(graph.edges.some(edge => edge.from === 'PTL-A' && edge.type === 'EXPERIMENT_EVIDENCE'));
assert.equal(graph.nodes.find(node => node.id.startsWith('RESULT-')).experiment_result.safety.actuation_authorized, false);

console.log('PASS: PRIME result is validated, evidence-bound, idempotent and attached to the Portal graph.');

 // Evidence edges precede existing graph edges. Every result remains validated
 // and projected, including updates appearing after the output edge cap.
const fixtureNodes = Array.from({length: 60}, (_, i) => ({id: 'PTL-' + i, year: 2026}));
const originalEdges = [{from:'PTL-0',to:'PTL-1',type:'CONCEPTUAL_ECHO'}];
const many = Array.from({length: 3}, (_, i) => ({
  ...result, experiment_id: 'PRM-EXP-' + i, result_id: 'PRM-RES-' + i,
  node_ids: fixtureNodes.map(node => node.id)
}));
const later = {...many[0], result_version: 6, node_ids: ['PTL-1']};
const initial = {nodes: fixtureNodes, edges: originalEdges};
const before = structuredClone(initial);
const full = attachExperimentResults(initial, [...many, later]);
assert.equal(full.nodes.length, 63);
assert.equal(full.nodes[60].experiment_result.result_version, 6);
assert.equal(full.nodes[62].id, 'RESULT-PRM-EXP-2');
assert.deepEqual(full.edges, many.slice(0, 2).flatMap(item => item.node_ids.map(from => ({
  from, to: 'RESULT-' + item.experiment_id, type:'EXPERIMENT_EVIDENCE',
  concepts:['observation'], reason:item.conclusion, strength:.8
}))));
assert.deepEqual(initial, before);
assert.throws(() => attachExperimentResults(initial, [...many, {
  ...later, safety:{...later.safety, actuation_authorized:true}
}]), /non-actuating/, 'edge cap must not skip validation');

const duplicateId = 'RESULT-' + many[0].experiment_id;
const duplicateNodes = [{id: duplicateId, marker:'first'}, {id: duplicateId, marker:'second'}, ...fixtureNodes];
const sparse = attachExperimentResults({nodes:duplicateNodes, edges:originalEdges}, [
  {...many[0], node_ids:['PTL-0','missing',duplicateId]},
  {...many[1], node_ids:[duplicateId]}
]);
assert.equal(sparse.nodes[0].experiment_result.result_id, many[0].result_id);
assert.equal(sparse.nodes[1].marker, 'second');
assert.deepEqual(sparse.edges.map(e => [e.from,e.to]), [
  ['PTL-0',duplicateId], [duplicateId,duplicateId], [duplicateId,'RESULT-'+many[1].experiment_id], ['PTL-0','PTL-1']
]);
console.log('PASS: bounded evidence graph retains exact ordering, first-match replacement and late-result validation.');
