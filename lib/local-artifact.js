import { normalizeSeed, buildBriefing } from './discovery-studio.js';
import { chineseLocalBriefing } from './local-discovery-zh.js';

export function buildLocalArtifact(input, lang = 'en') {
  const query = normalizeSeed(input);
  const briefing = lang === 'zh-CN' ? chineseLocalBriefing(query) : buildBriefing({ query, semanticStatus: {
    mode: 'local_no_retrieval', degraded: true, reason: 'Local conceptual draft; no retrieval.'
  } });
  const candidates = briefing.stages.hypothesize.candidates;
  return {
    format: 'portal.local-conceptual-artifact.v1',
    evidence_level: 'CONCEPTUAL-INFERENCE',
    generation_mode: 'DETERMINISTIC_LOCAL',
    title: query,
    provenance: 'Visitor entry and deterministic discovery scaffolds; no historical provenance asserted.',
    concepts: briefing.stages.explore.shared_concepts,
    sources: [],
    archive_matches: 0,
    model_calls: 0,
    lifecycle: [{ phase: 'PROPOSED', description: 'An untested concept prepared locally by the visitor.' }],
    hypotheses: candidates.map((candidate, i) => ({
      statement: candidate.statement,
      prediction: candidate.predictions[0],
      falsifier: candidate.falsifiers[0],
      experiment: briefing.stages.experiment.proposals[i].method,
      performed: false
    })),
    persistence: 'visitor-export-only',
    limitation: 'Not a historical object, scientific finding or shared archive record. No evidence retrieved.'
  };
}
