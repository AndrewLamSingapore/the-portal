/** Historical lineage helpers; paid execution retired. */



export function mapPopulation(candidates = []) {
  return candidates.map(candidate => ({
    id: candidate.id,
    statement: candidate.statement,
    epistemic_class: candidate.epistemic_class,
    state: candidate.state || 'EMERGING',
    confidence: candidate.confidence,
    predictions: candidate.predictions || [],
    falsifiers: candidate.falsifiers || [],
    hard_kill_conditions: candidate.hard_kill_conditions || [],
    ancestry: candidate.ancestry || null
  }));
}

export function nextGenerationNumber(latest) {
  return Math.max(1, (Number(latest?.result?.generation_number) || 0) + 1);
}

export function buildPriorMemory(population = []) {
  return population.map(item => ({
    id: item.id,
    layer: 'EPISTEMIC',
    content: { hypothesis: item.id, statement: item.statement, state: item.state || 'EMERGING' },
    strength: 0.5
  }));
}

export function computeFossils({ priorPopulation = [], priorFossils = [], contradictions = [] } = {}) {
  // Unreviewed contradictions are review candidates, not retirement authority.
  // Preserve historical fossils without reinterpretation.
  const existing = new Set(priorPopulation.map(item => item.id));
  const reviewCandidates = [...new Set(contradictions.map(item => item?.hypothesis_id)
    .filter(id => existing.has(id)))];
  return { fossils: structuredClone(priorFossils), rejected: [],
    dormant: priorPopulation.length, self_correction: false,
    reviewCandidates, lifecycle_mutation_allowed: false };
}

export async function runModelCycleOnce() {
  return { status: 'DISABLED', reason: 'External model cycle retired; use the deterministic engine' };
}
