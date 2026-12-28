export const EXPERIMENT_PROTOCOL = Object.freeze({
  id: 'PORTAL-631-DECISIVE-001',
  blind: true,
  seed_statement_leakage: false,
  max_generations: 6,
  required: Object.freeze([
    'novel_origin',
    'auditable_ancestry',
    'prospective_falsifier',
    'prediction',
    'self_correction',
    'extinction_or_supersession',
    'memory_use',
    'tool_choice',
    'clear_communication'
  ])
});
 
// A stored assertion is not a valid decisive certificate unless every declared
// gate is explicitly satisfied by the same protocol and score.
export function isDecisivePass(verdict) {
  return verdict?.protocol_id === EXPERIMENT_PROTOCOL.id
    && verdict.blind === true
    && verdict.passed === true
    && verdict.provisional === false
    && verdict.score === 1
    && EXPERIMENT_PROTOCOL.required.every(key => verdict.criteria?.[key] === true);
}
