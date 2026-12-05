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
  // Omission from a new generation is not falsification. A hypothesis becomes a
  // fossil only when it is explicitly contradicted by evidence; otherwise it
  // remains dormant and stays in intellectual memory for reconsideration.
  const contradicted = new Set((contradictions || []).map(item => item.hypothesis_id));
  const rejected = priorPopulation.filter(item => contradicted.has(item.id));
  const fossils = [
    ...(Array.isArray(priorFossils) ? priorFossils : []),
    ...rejected.map(item => ({
      id: item.id,
      statement: item.statement,
      final_confidence: item.confidence,
      superseded_by: null,
      ancestry: item.ancestry || null,
      rejection_reason: 'contradicted_by_evidence'
    }))
  ];
  return {
    fossils,
    rejected,
    dormant: priorPopulation.length - rejected.length,
    self_correction: rejected.length > 0 || (Array.isArray(priorFossils) && priorFossils.length > 0)
  };
}

export async function runModelCycleOnce() {
  return { status: 'DISABLED', reason: 'External model cycle retired; use the deterministic engine' };
}
