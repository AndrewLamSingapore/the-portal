/**
 * Comparative Intelligence Benchmark — deterministic, reproducible, internal
 * evaluation. It compares the Portal's hybrid retrieval (lexical + provenance,
 * plus semantic embeddings when supplied) against a lexical-only baseline on a
 * development dataset, and scores discovery quality with explicit rubrics over
 * actual recorded outputs.
 *
 * This is internal benchmarking, not independent scientific validation. Any
 * semantic component that requires paid embedding calls is measured only when
 * explicitly enabled and its cost is reported.
 */

import { hybridSearch, aboveRelevanceThreshold, MIN_RELEVANCE_SCORE } from '../src/lib/semantic-world-model.js';

export const BENCHMARK_VERSION = '1.2.0';
export const VALIDATION_STATUS = 'PENDING_INDEPENDENT_VALIDATION';

const TOKEN_RE = /[a-z0-9][a-z0-9_-]{2,}/g;
const tokens = value => new Set(String(value || '').toLowerCase().match(TOKEN_RE) || []);
const jaccard = (left, right) => {
  let overlap = 0;
  for (const token of left) if (right.has(token)) overlap += 1;
  const unionSize = left.size + right.size - overlap;
  return unionSize ? overlap / unionSize : 0;
};

export function lexicalOnlyRank(query, nodes = [], limit = 5) {
  const q = tokens(query);
  return (nodes || [])
    .map(node => {
      const text = [node.label, node.title, node.name, node.summary, node.description, node.type].filter(Boolean).join(' ');
      return { node, score: jaccard(q, tokens(text)) };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function bm25Rank(query, nodes = [], limit = 5) {
  const q = [...tokens(query)];
  if (!q.length || !(nodes || []).length) return [];
  const docs = nodes.map(node => ({ node, terms: tokens([node.label, node.title, node.name, node.summary, node.description, node.type].filter(Boolean).join(' ')) }));
  const N = docs.length;
  const avgdl = docs.reduce((sum, doc) => sum + doc.terms.size, 0) / N;
  const df = new Map();
  for (const doc of docs) for (const term of doc.terms) df.set(term, (df.get(term) || 0) + 1);
  const ranked = docs.map(doc => {
    let score = 0;
    for (const queryTerm of q) {
      const freq = doc.terms.has(queryTerm) ? 1 : 0;
      if (!freq) continue;
      const idf = Math.log(1 + (N - (df.get(queryTerm) || 0) + 0.5) / ((df.get(queryTerm) || 0) + 0.5));
      const denom = freq + 1.2 * (1 - 0.75 + 0.75 * (doc.terms.size / avgdl));
      score += idf * (freq * 2.2) / denom;
    }
    return { node: doc.node, score };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
  return ranked;
}

export function precisionAt(rankedIds, relevantIds, k = 3) {
  const top = rankedIds.slice(0, k);
  const rel = new Set(relevantIds);
  if (!Number.isInteger(k) || k <= 0) return 0;
  return top.filter(id => rel.has(id)).length / k;
}

export function returnedPrecisionAt(rankedIds, relevantIds, k = 3) {
  const top = rankedIds.slice(0, k);
  const rel = new Set(relevantIds);
  return top.length ? top.filter(id => rel.has(id)).length / top.length : 0;
}

export function recallAt(rankedIds, relevantIds, k = 3) {
  const rel = new Set(relevantIds);
  if (!rel.size) return 0;
  const top = rankedIds.slice(0, k);
  return top.filter(id => rel.has(id)).length / rel.size;
}

export function ndcgAt(rankedIds, relevantIds, k = 5) {
  const rel = new Set(relevantIds);
  const gains = rankedIds.slice(0, k).map((id, index) => (rel.has(id) ? 1 / Math.log2(index + 2) : 0));
  const idealCount = Math.min(rel.size, k);
  const ideal = Array.from({ length: idealCount }, (_, index) => 1 / Math.log2(index + 2));
  const idealDcg = ideal.reduce((sum, value) => sum + value, 0);
  const dcg = gains.reduce((sum, value) => sum + value, 0);
  return idealDcg ? dcg / idealDcg : 0;
}

function evaluateQuery(query, nodes, { semanticScoresByQuery = null, k = 5 } = {}) {
  const lexical = lexicalOnlyRank(query.query, nodes, k).map(item => item.node.id);
  const bm25 = bm25Rank(query.query, nodes, k).map(item => item.node.id);
  const queryScores = semanticScoresByQuery?.get?.(query.id);
  const semanticSupplied = queryScores instanceof Map && nodes.length > 0 && nodes.every(node => Number.isFinite(queryScores.get(node.id)));
  // Do not silently turn missing scores into zero for a partly scored query.
  const semanticScorer = semanticSupplied ? (_query, node) => queryScores.get(node.id) : null;
  const hybridItems = hybridSearch(query.query, nodes.map(node => ({ ...node, type: 'asset', provenance: node.provenance || [] })), {
    limit: k,
    semanticScorer
  });
  const hybrid = hybridItems.map(item => item.node.id);
  const served = aboveRelevanceThreshold(hybridItems).map(item => item.node.id);
  const relevant = query.relevant || [];
  const shouldAbstain = relevant.length === 0;
  const abstained = served.length === 0;
  const contamination = (relevant || []).some(id => {
    const node = nodes.find(item => item.id === id);
    if (!node) return false;
    const title = String(node.title).toLowerCase();
    const q = String(query.query).toLowerCase();
    return title.includes(q) || q.includes(title);
  });
  return {
    query_id: query.id,
    semantic_scores_complete: semanticSupplied,
    query: query.query,
    relevant,
    contamination,
    abstained,
    should_abstain: shouldAbstain,
    abstention_correct: abstained === shouldAbstain,
    lexical: {
      ranked: lexical,
      precision: Number(precisionAt(lexical, relevant, 3).toFixed(3)),
      returned_precision: Number(returnedPrecisionAt(lexical, relevant, 3).toFixed(3)),
      recall: Number(recallAt(lexical, relevant, 5).toFixed(3)),
      ndcg: Number(ndcgAt(lexical, relevant, 5).toFixed(3))
    },
    bm25: {
      ranked: bm25,
      precision: Number(precisionAt(bm25, relevant, 3).toFixed(3)),
      returned_precision: Number(returnedPrecisionAt(bm25, relevant, 3).toFixed(3)),
      recall: Number(recallAt(bm25, relevant, 5).toFixed(3)),
      ndcg: Number(ndcgAt(bm25, relevant, 5).toFixed(3))
    },
    hybrid: {
      ranked: hybrid,
      precision: Number(precisionAt(hybrid, relevant, 3).toFixed(3)),
      returned_precision: Number(returnedPrecisionAt(hybrid, relevant, 3).toFixed(3)),
      recall: Number(recallAt(hybrid, relevant, 5).toFixed(3)),
      ndcg: Number(ndcgAt(hybrid, relevant, 5).toFixed(3))
    },
    hybrid_served: {
      ranked: served,
      precision: Number(precisionAt(served, relevant, 3).toFixed(3)),
      returned_precision: Number(returnedPrecisionAt(served, relevant, 3).toFixed(3)),
      recall: Number(recallAt(served, relevant, 5).toFixed(3)),
      ndcg: Number(ndcgAt(served, relevant, 5).toFixed(3))
    }
  };
}

export function runRetrievalBenchmark({ nodes = [], queries = [], semanticScoresByQuery = null } = {}) {
  const started = Date.now();
  const results = queries.map(query => evaluateQuery(query, nodes, { semanticScoresByQuery }));
  const stddev = pick => {
    if (results.length <= 1) return 0;
    const mean = results.reduce((sum, row) => sum + pick(row), 0) / results.length;
    const variance = results.reduce((sum, row) => sum + (pick(row) - mean) ** 2, 0) / (results.length - 1);
    return Number(Math.sqrt(variance).toFixed(3));
  };
  const semanticQueries = results.filter(row => row.semantic_scores_complete).length;
  const semanticActive = semanticQueries > 0;
  const positives = results.filter(row => !row.should_abstain);
  const negatives = results.filter(row => row.should_abstain);
  const falsePositives = negatives.filter(row => !row.abstained).length;
  const falseNegatives = positives.filter(row => row.abstained).length;
  const wrongRetrievals = positives.filter(row => !row.abstained && row.hybrid_served.ranked.every(id => !row.relevant.includes(id))).length;
  const summarize = (rows, mode) => {
    const mean = key => rows.length ? Number((rows.reduce((sum,row)=>sum+row[mode][key],0)/rows.length).toFixed(3)) : null;
    return { precision_at_3: mean('precision'), returned_precision_at_3: mean('returned_precision'), recall_at_5: mean('recall'), ndcg_at_5: mean('ndcg') };
  };
  const contaminationCount = results.filter(row => row.contamination).length;
  const abstentionAccuracy = results.length
    ? Number((results.filter(row => row.abstention_correct).length / results.length).toFixed(3))
    : 0;
  return {
    version: BENCHMARK_VERSION,
    mode: !semanticActive ? 'hybrid_without_semantic' : semanticQueries === results.length ? 'hybrid_with_semantic' : 'hybrid_mixed_coverage',
    semantic_coverage: { complete_queries: semanticQueries, total_queries: results.length },
    semantic_scorer_supplied: semanticActive,
    latency_ms: Date.now() - started,
    model_calls: 0,
    query_count: results.length,
    contamination: { contaminated_queries: contaminationCount, note: 'A query is contaminated if it names a relevant record verbatim.' },
    abstention: {
      accuracy: abstentionAccuracy,
      threshold: MIN_RELEVANCE_SCORE,
      false_positives: falsePositives,
      false_negatives: falseNegatives,
      positive_queries: positives.length,
      negative_queries: negatives.length,
      negative_false_positive_rate: negatives.length ? falsePositives / negatives.length : null,
      positive_false_negative_rate: positives.length ? falseNegatives / positives.length : null,
      positive_wrong_retrievals: wrongRetrievals,
      note: 'False positives are non-abstentions on negative queries; false negatives are abstentions on positive queries. Wrong retrievals on positive queries are distinct. Missing denominators are null.'
    },
    uncertainty: {
      lexical_ndcg_std: stddev(row => row.lexical.ndcg),
      bm25_ndcg_std: stddev(row => row.bm25.ndcg),
      hybrid_ndcg_std: stddev(row => row.hybrid.ndcg),
      note: 'Standard deviation across supplied queries; not a confidence interval for the mean.'
    },
    metric_scope: { precision_at_3: 'fixed_denominator_3', bm25: 'binary_term_variant', aggregate: 'all_queries', aggregate_positive: 'positive_queries_only', hybrid_served: 'threshold_filtered_seed_hits_before_graph_expansion' },
    aggregate: Object.fromEntries(['lexical','bm25','hybrid','hybrid_served'].map(mode=>[mode,summarize(results,mode)])),
    aggregate_positive: Object.fromEntries(['lexical','bm25','hybrid','hybrid_served'].map(mode=>[mode,summarize(positives,mode)])),
    per_query: results
  };
}

function fraction(items, predicate) {
  if (!items || !items.length) return 0;
  return items.filter(predicate).length / items.length;
}

export function scoreDiscoveryQuality({ population = [], fossils = [], run = {} } = {}) {
  const uniqueStatements = new Set(population.map(item => String(item.statement || '').toLowerCase()));
  const novelty = population.length ? uniqueStatements.size / population.length : 0;
  const falsifiability = fraction(population, item => (item.falsifiers || []).length > 0 && (item.hard_kill_conditions || []).length > 0);
  const evidenceQuality = fraction(population, item => Boolean(item.epistemic_class) && Boolean(item.ancestry));
  const selfCorrection = typeof run.self_correction === 'boolean'
    ? (run.self_correction ? 1 : 0)
    : (fossils.some(item => item.superseded_by) || fossils.length > 0 ? 1 : 0);
  const evolution = typeof run.evolutionary_improvement === 'boolean'
    ? (run.evolutionary_improvement ? 1 : 0)
    : (population.some(item => item.ancestry?.operators?.includes('MUTATION')) || fossils.some(item => item.superseded_by) ? 1 : 0);
  return {
    novelty: Number(novelty.toFixed(3)),
    falsifiability: Number(falsifiability.toFixed(3)),
    evidence_quality: Number(evidenceQuality.toFixed(3)),
    self_correction: Number(selfCorrection.toFixed(3)),
    evolutionary_improvement: Number(evolution.toFixed(3)),
    generation_number: run.generation_number ?? null,
    revisions: run.revisions ?? null,
    rubric: 'Structural checks over actual recorded outputs; see benchmark/RUBRIC.md. Not proof of originality or scientific accuracy.',
    source_run: run.id || null,
    generation_mode: run.generation_mode || null
  };
}

export function buildLongitudinal({ runs = [] } = {}) {
  const modelRuns = (runs || []).filter(run => (run.generation_mode || run.result?.generation_mode) === 'MODEL_ORIGINATED');
  const latest = modelRuns[0];
  const previous = modelRuns[1];
  const population = Array.isArray(latest?.result?.population) ? latest.result.population : [];
  const falsifiable = population.filter(item => (item.falsifiers || []).length > 0 && (item.hard_kill_conditions || []).length > 0).length;
  const confidences = population.map(item => Number(item.confidence)).filter(Number.isFinite);
  return {
    generations_recorded: modelRuns.length,
    latest_generation: latest?.result?.generation_number ?? latest?.generation_number ?? null,
    previous_generation: previous?.result?.generation_number ?? previous?.generation_number ?? null,
    dormant_count: latest?.result?.dormant_count ?? null,
    revisions: latest?.result?.revisions ?? null,
    fossil_count: Array.isArray(latest?.result?.fossils) ? latest.result.fossils.length : null,
    falsifiability_coverage: population.length ? Number((falsifiable / population.length).toFixed(3)) : null,
    confidence_range: confidences.length ? [Math.min(...confidences), Math.max(...confidences)] : null,
    note: 'Longitudinal structural measures over recorded generations; they do not prove scientific accuracy or usefulness without independent evaluation.'
  };
}

export function buildBenchmarkReport({ retrieval, discovery, longitudinal = null, productVersion = '' }) {
  return {
    product: 'The Portal',
    product_version: productVersion,
    mode: 'INTELLIGENCE_BENCHMARK',
    generated_at: new Date().toISOString(),
    benchmark_version: BENCHMARK_VERSION,
    validation_status: VALIDATION_STATUS,
    disclosure: 'Internal, deterministic benchmark. It is not independent scientific validation and does not establish superiority.',
    retrieval,
    discovery,
    ...(longitudinal ? { longitudinal } : {}),
    limitations: [
      'The semantic component is measured only when embeddings are enabled; without them the hybrid is lexical plus provenance.',
      'Discovery-quality scores are deterministic proxies, not human expert review.',
      'No independent reviewers have evaluated these results yet.'
    ]
  };
}
