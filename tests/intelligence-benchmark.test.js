import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lexicalOnlyRank,
  bm25Rank,
  precisionAt,
  returnedPrecisionAt,
  recallAt,
  ndcgAt,
  runRetrievalBenchmark,
  scoreDiscoveryQuality,
  buildBenchmarkReport
} from '../lib/intelligence-benchmark.js';

const nodes = [
  { id: 'A', title: 'Machine ethics', type: 'asset', concepts: ['intelligence', 'ethics'], provenance: ['src'] },
  { id: 'B', title: 'Energy commons', type: 'asset', concepts: ['energy', 'commons'], provenance: ['src'] },
  { id: 'C', title: 'Protein folding', type: 'asset', concepts: ['life', 'biology'], provenance: ['src'] }
];

test('lexical-only retrieval ranks a relevant record above unrelated records', () => {
  const ranked = lexicalOnlyRank('machine ethics and rights', nodes, 3);
  assert.equal(ranked[0].node.id, 'A');
});

test('bm25 baseline ranks a relevant record above unrelated records', () => {
  const ranked = bm25Rank('machine ethics and rights', nodes, 3);
  assert.equal(ranked[0].node.id, 'A');
});

test('retrieval metrics behave on known ranked lists', () => {
  assert.equal(precisionAt(['A', 'B', 'C'], ['A'], 3), 1 / 3);
  assert.equal(recallAt(['A', 'B', 'C'], ['A', 'D'], 5), 0.5);
  assert.ok(ndcgAt(['A', 'B', 'C'], ['A'], 5) > 0);
});

test('the retrieval benchmark reports both baselines without claiming superiority', () => {
  const result = runRetrievalBenchmark({
    nodes,
    queries: [
      { id: 'Q1', query: 'machine ethics', relevant: ['A'] },
      { id: 'Q2', query: 'unrelated baking bread', relevant: [] }
    ],
    semanticScoresByQuery: null
  });
  assert.equal(result.semantic_scorer_supplied, false);
  assert.equal(result.mode, 'hybrid_without_semantic');
  assert.equal(result.model_calls, 0);
  assert.ok('precision_at_3' in result.aggregate.lexical);
  assert.ok('precision_at_3' in result.aggregate.hybrid);
  assert.ok('precision_at_3' in result.aggregate.bm25);
  assert.ok('contaminated_queries' in result.contamination);
  assert.ok('hybrid_ndcg_std' in result.uncertainty);
});

test('supplied semantic scores rerank paraphrases and are reported as active', () => {
  const scoresByQuery = new Map([['Q1', new Map([['A', 0.9], ['B', 0.2], ['C', 0.1]])]]);
  const result = runRetrievalBenchmark({
    nodes,
    queries: [{ id: 'Q1', query: 'machine ethics', relevant: ['A'] }],
    semanticScoresByQuery: scoresByQuery
  });
  assert.equal(result.mode, 'hybrid_with_semantic');
  assert.equal(result.semantic_scorer_supplied, true);
  assert.equal(result.per_query[0].hybrid.ranked[0], 'A');
});

test('an empty result is recorded as a correct abstention for a negative query', () => {
  const result = runRetrievalBenchmark({
    nodes,
    queries: [{ id: 'QN', query: 'baking bread', relevant: [] }],
    semanticScoresByQuery: null
  });
  assert.equal(result.per_query[0].abstained, true);
  assert.equal(result.per_query[0].abstention_correct, true);
});

test('discovery quality scores are deterministic rubrics over real outputs', () => {
  const scores = scoreDiscoveryQuality({
    population: [
      { statement: 'A survives', epistemic_class: 'INFERRED', ancestry: { parent_ids: ['OBS'], operators: ['MUTATION'] }, falsifiers: ['f'], hard_kill_conditions: ['k'] },
      { statement: 'A survives', epistemic_class: 'INFERRED', ancestry: {}, falsifiers: [], hard_kill_conditions: [] }
    ],
    fossils: [{ id: 'DEAD', superseded_by: 'A' }],
    run: { id: 'j1', generation_mode: 'DETERMINISTIC_FALLBACK' }
  });
  assert.equal(scores.novelty, 0.5);
  assert.equal(scores.falsifiability, 0.5);
  assert.equal(scores.self_correction, 1);
  assert.equal(scores.evolutionary_improvement, 1);
});

test('the benchmark report marks independent validation as pending', () => {
  const report = buildBenchmarkReport({
    productVersion: '6.10.0',
    retrieval: { aggregate: { lexical: {}, hybrid: {} }, mode: 'hybrid_without_semantic' },
    discovery: scoreDiscoveryQuality({})
  });
  assert.equal(report.validation_status, 'PENDING_INDEPENDENT_VALIDATION');
  assert.ok(report.limitations.length > 0);
});


test('abstention errors count negative false positives and positive false negatives separately', () => {
  const result = runRetrievalBenchmark({nodes, queries:[
    {id:'negative-match',query:'machine ethics',relevant:[]},
    {id:'positive-miss',query:'unrelated baking bread',relevant:['A']},
    {id:'wrong-positive',query:'machine ethics',relevant:['C']}
  ]});
  assert.equal(result.abstention.false_positives,1);
  assert.equal(result.abstention.false_negatives,1);
  assert.equal(result.abstention.positive_wrong_retrievals,1);
  assert.equal(result.abstention.negative_false_positive_rate,1);
  assert.equal(result.abstention.positive_false_negative_rate,.5);
});
test('partial embedding coverage is disclosed and not represented as full semantic retrieval',()=>{
  const queries=[{id:'Q1',query:'machine ethics',relevant:['A']},{id:'Q2',query:'energy commons',relevant:['B']}];
  const r=runRetrievalBenchmark({nodes,queries,semanticScoresByQuery:new Map([
    ['Q1',new Map([['A',.9],['B',.2],['C',.1]])],['Q2',new Map([['B',.9]])]
  ])});
  assert.equal(r.mode,'hybrid_mixed_coverage');
  assert.deepEqual(r.semantic_coverage,{complete_queries:1,total_queries:2});
  assert.equal(r.per_query[1].semantic_scores_complete,false);
  assert.equal(r.abstention.negative_false_positive_rate,null);
});

test('fixed-denominator precision differs from precision among returned hits',()=>{
 assert.equal(precisionAt(['A'],['A'],3),1/3);
 assert.equal(returnedPrecisionAt(['A'],['A'],3),1);
 assert.equal(precisionAt([],['A'],3),0);
});
test('wrong served retrieval is counted even when a relevant raw hit falls below threshold',()=>{
 const fixtures=[
  {id:'wrong',type:'asset',title:'alpha beta gamma',provenance:[]},
  {id:'right',type:'asset',title:'alpha long unrelated extra words phrase detail another record',provenance:[]}
 ];
 const r=runRetrievalBenchmark({nodes:fixtures,queries:[{id:'Q',query:'alpha beta gamma',relevant:['right']}]});
 assert.deepEqual(r.per_query[0].hybrid.ranked,['wrong','right']);
 assert.deepEqual(r.per_query[0].hybrid_served.ranked,['wrong']);
 assert.equal(r.abstention.positive_wrong_retrievals,1);
 assert.equal(r.aggregate.hybrid_served.recall_at_5,0);
 assert.equal(r.aggregate_positive.hybrid.recall_at_5,1);
});
test('positive-only metrics are null for an absent positive denominator',()=>{
 const r=runRetrievalBenchmark({nodes,queries:[{id:'Q',query:'baking bread',relevant:[]}]});
 assert.equal(r.aggregate_positive.hybrid.precision_at_3,null);
});
