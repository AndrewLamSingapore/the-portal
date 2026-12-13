import { strict as assert } from 'node:assert';
import { hybridSearch, contradictions, buildWorldModel, expandGraphNeighborhood, LEXICAL_RETRIEVAL_STATUS } from '../src/lib/semantic-world-model.js';
const nodes=[{id:'a',type:'claim',title:'sensor fusion predicts aquarium risk',provenance:['p1'],evidence_level:'E2'},{id:'b',type:'evidence',title:'sensor trial found no early warning',provenance:['p2'],evidence_level:'E2'}];
assert.equal(hybridSearch('aquarium sensor risk',nodes)[0].node.id,'a');
assert.equal(contradictions(nodes,[{source:'b',target:'a',type:'contradicts',provenance:['p2']}]).length,1);
assert.equal(buildWorldModel({nodes,edges:[{source:'b',target:'a',type:'contradicts'}]}).contradictions.length,1);
const semantic=hybridSearch('unrelated',nodes,{semanticScorer:(_query,node)=>node.id==='b'?.99:.01});
assert.equal(semantic[0].node.id,'b');
assert.deepEqual(hybridSearch('ancient pottery',nodes,{semanticScorer:()=>0.2}),[],'weak embedding similarity must not surface unrelated records');
const expanded=expandGraphNeighborhood([{node:nodes[0],score:1}],{nodes,edges:[{source:'a',target:'b',type:'related_to'}]});
assert.deepEqual(expanded.map(item=>item.node.id),['a','b']);
assert.deepEqual(LEXICAL_RETRIEVAL_STATUS,{mode:'lexical_fallback',degraded:true,reason:'External embeddings retired; local lexical ranking is active',model:null});
for(const query of ['aquarium sensor risk','no early warning','ancient pottery','']) {
  assert.deepEqual(hybridSearch(query,nodes),hybridSearch(query,nodes,{semanticScorer:()=>0}),'direct ranking matches retired zero-score adapter');
}
