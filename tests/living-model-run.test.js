import test from 'node:test';
import assert from 'node:assert/strict';
import { mapPopulation, nextGenerationNumber, buildPriorMemory, computeFossils, runModelCycleOnce } from '../lib/living-model-run.js';

test('model candidates map to observatory population with ancestry preserved', () => {
  const population = mapPopulation([
    {
      id: 'HYP-G1-01',
      statement: 'A machine may need shared ethics',
      epistemic_class: 'INFERRED',
      state: 'EMERGING',
      confidence: 0.3,
      predictions: ['p'],
      falsifiers: ['f'],
      hard_kill_conditions: ['k'],
      ancestry: { parent_ids: ['OBS'], operators: ['ORIGIN'] }
    }
  ]);
  assert.equal(population[0].id, 'HYP-G1-01');
  assert.equal(population[0].statement, 'A machine may need shared ethics');
  assert.deepEqual(population[0].ancestry.parent_ids, ['OBS']);
});

test('model runs fail closed when disabled', async () => {
  const previous = process.env.PORTAL_LIVING_MODEL_ENABLED;
  delete process.env.PORTAL_LIVING_MODEL_ENABLED;
  const outcome = await runModelCycleOnce({ sql: null });
  assert.equal(outcome.status, 'DISABLED');
  if (previous === undefined) delete process.env.PORTAL_LIVING_MODEL_ENABLED; else process.env.PORTAL_LIVING_MODEL_ENABLED = previous;
});

test('retired model runs cannot be reactivated by the old flag', async () => {
  const previous = process.env.PORTAL_LIVING_MODEL_ENABLED;
  process.env.PORTAL_LIVING_MODEL_ENABLED = '1';
  const outcome = await runModelCycleOnce({ sql: null });
  assert.equal(outcome.status, 'DISABLED');
  if (previous === undefined) delete process.env.PORTAL_LIVING_MODEL_ENABLED; else process.env.PORTAL_LIVING_MODEL_ENABLED = previous;
});

test('generation increments and prior hypotheses become memory for the next cycle', () => {
  const latest = { result: { generation_number: 2 } };
  assert.equal(nextGenerationNumber(latest), 3);
  assert.equal(nextGenerationNumber(null), 1);
  const memory = buildPriorMemory([{ id: 'HYP-G1-01', statement: 'A survives', state: 'EMERGING' }]);
  assert.equal(memory[0].id, 'HYP-G1-01');
  assert.equal(memory[0].layer, 'EPISTEMIC');
});

test('unreviewed contradictions cannot fossilize hypotheses', () => {
  const outcome = computeFossils({
    priorPopulation: [
      { id: 'HYP-G1-01', statement: 'kept', confidence: 0.5, ancestry: { parent_ids: ['OBS'] } },
      { id: 'HYP-G1-02', statement: 'dropped', confidence: 0.3, ancestry: { parent_ids: ['OBS'] } }
    ],
    priorFossils: [],
    contradictions: [{ hypothesis_id: 'HYP-G1-02', evidence_id: 'EV-1' }]
  });
  assert.equal(outcome.rejected.length,0);
  assert.equal(outcome.dormant,2);
  assert.equal(outcome.fossils.length,0);
  assert.equal(outcome.self_correction,false);
  assert.deepEqual(outcome.reviewCandidates,['HYP-G1-02']);
  assert.equal(outcome.lifecycle_mutation_allowed,false);
});

test('omission from a new generation is not falsification', () => {
  const outcome = computeFossils({
    priorPopulation: [{ id: 'HYP-A', statement: 'unreferenced', confidence: 0.3, ancestry: { parent_ids: ['OBS'] } }],
    priorFossils: [],
    contradictions: []
  });
  assert.equal(outcome.rejected.length, 0);
  assert.equal(outcome.dormant, 1);
  assert.equal(outcome.fossils.length, 0);
});

test('existing fossil history is preserved without treating it as new correction',()=>{
 const priorFossils=[{id:'HISTORICAL',rejection_reason:'contradicted_by_evidence'}];
 const r=computeFossils({priorFossils,contradictions:[{hypothesis_id:'HISTORICAL'}]});
 assert.deepEqual(r.fossils,priorFossils);assert.notEqual(r.fossils,priorFossils);assert.equal(r.self_correction,false);
});
