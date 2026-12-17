import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKnowledgeGraph } from '../lib/knowledge.js';
import { hybridSearch } from '../src/lib/semantic-world-model.js';

test('archive-to-search projection preserves safe source trails and useful context', () => {
  const artifact = { id:'PTL-2026-AAAAAAAAAA', year:2026, title:'Biological prediction', problem:'Interpreting gene regulation', evidence_level:'AI-CURATED', concepts:['Life'], sources:[
    { title:'Research paper', url:'https://example.org/paper#abstract' },
    { title:'Duplicate section', url:'https://example.org/paper#results' },
    { title:'Unsafe', url:'javascript:alert(1)' },
    { title:'Credential URL', url:'https://name:secret@example.org/private' },
    null,
  ] };
  const before = structuredClone(artifact);
  const graph = buildKnowledgeGraph([artifact]);
  assert.deepEqual(graph.nodes[0].sources, [{title:'Research paper',url:'https://example.org/paper'}]);
  assert.equal(graph.nodes[0].summary, 'Interpreting gene regulation');
  assert.equal(graph.nodes[0].evidence_level, 'AI-CURATED', 'attached links do not promote evidence status');
  const nodes = graph.nodes.map(node => ({...node,type:'asset',provenance:node.sources}));
  const [match] = hybridSearch('gene regulation', nodes);
  assert.equal(match.node.id, artifact.id);
  assert.equal(match.provenance, 1/3);
  assert.deepEqual(artifact, before);
});

test('provenance alone never turns an unrelated record into a search result', () => {
  const nodes = [{id:'a',type:'asset',title:'Medieval pottery',provenance:['source1','source2','source3']}];
  assert.deepEqual(hybridSearch('protein structure', nodes), []);
  assert.equal(hybridSearch('protein structure', nodes, {semanticScorer:()=>.8})[0].node.id, 'a');
});

test('invalid and unbounded semantic scores cannot dominate search ranking', () => {
  const nodes = [{id:'a',type:'asset',title:'Unrelated',provenance:['source']}];
  for (const score of [NaN, Infinity, -1]) assert.deepEqual(hybridSearch('genome',nodes,{semanticScorer:()=>score}),[]);
  assert.equal(hybridSearch('genome',nodes,{semanticScorer:()=>9})[0].semantic,1);
});

test('dense graphs retain the exact first 120 conceptual edges without evaluating discarded pairs', () => {
  let comparisons = 0;
  const items = Array.from({length: 100}, (_, i) => {
    const concepts = ['shared'];
    concepts.includes = function (...args) {
      comparisons++;
      return Array.prototype.includes.apply(this, args);
    };
    return {id: String(i), year: 1900 + i, concepts, connections: [{target_id: '99', type: 'EXTENDS'}]};
  }).reverse();
  const expected = [];
  for (let i = 0; i < 100; i++) for (let j = i + 1; j < 100; j++) {
    if (expected.length < 120) expected.push({from: String(i), to: String(j), type: 'CONCEPTUAL_ECHO', concepts: ['shared'], strength: .35 + .2});
  }
  const graph = buildKnowledgeGraph(items);
  assert.equal(graph.nodes.length, 100);
  assert.deepEqual(graph.edges, expected);
  assert.equal(comparisons, 120, '4,950 possible pairs; only 120 can affect this dense graph output');
});

test('sparse graphs preserve explicit connection order, duplicate concepts and the edge cap', () => {
  const items = [
    {id: 'b', year: 2000, concepts: ['shared'], connections: [
      {target_id: 'b', type: 'SELF'}, {target_id: 'missing', type: 'MISSING'},
      ...Array.from({length: 130}, (_, i) => ({target_id: 'a', type: 'EXTENDS', concept: 'shared', reason: 'reason ' + i, confidence: .8}))
    ]},
    {id: 'a', year: 1900, concepts: ['shared', 'shared'], connections: []},
  ];
  const graph = buildKnowledgeGraph(items);
  assert.deepEqual(graph.edges[0], {from: 'a', to: 'b', type: 'CONCEPTUAL_ECHO', concepts: ['shared', 'shared'], strength: .35 + 2 * .2});
  assert.deepEqual(graph.edges.slice(1), Array.from({length: 119}, (_, i) => ({
    from: 'b', to: 'a', type: 'EXTENDS', concepts: ['shared'], reason: 'reason ' + i, strength: .8
  })));
});
