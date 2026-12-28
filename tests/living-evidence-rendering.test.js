import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { EXPERIMENT_PROTOCOL } from '../lib/decisive-protocol.js';

const source = readFileSync(new URL('../living.js',import.meta.url),'utf8');
function harness() {
  const nodes = new Map();
  const get = id => {
    if (!nodes.has(id)) nodes.set(id,{innerHTML:'',textContent:'',hidden:true,addEventListener(){},focus(){},scrollIntoView(){}});
    return nodes.get(id);
  };
  const ctx = vm.createContext({ document:{getElementById:get}, fetch:()=>new Promise(()=>{}) });
  vm.runInContext(source,ctx);
  function call(name,data,summary='fixture') {
    ctx.input=data;ctx.summary=summary;return vm.runInContext(name+'(input,summary)',ctx);
  }
  return {get,call};
}
const safety = {actuation_allowed:false,production_source_mutation_allowed:false,production_database_writes_allowed:false,deployment_mutation_allowed:false};
const criteria=Object.fromEntries(EXPERIMENT_PROTOCOL.required.map(k=>[k,true]));
function fixture() {
  return {version:'fixture',generation_mode:'fixture',result:{acceptance:{test:true}},cognition:{metacognition:{should_act:false},acceptance:{criterion:'false'}}, generations:[],safety:{...safety},decisive_experiment:{protocol:EXPERIMENT_PROTOCOL,acceptance_source:'REPLAY_VERIFIED_CLEANROOM_CERTIFICATE',verdict:{protocol_id:EXPERIMENT_PROTOCOL.id,blind:true,score:1,passed:true,provisional:false,criteria:{...criteria}}}};
}
test('valid certificate renders PASS and non-boolean ancillary acceptance does not pass',()=>{
  const h=harness();h.call('render',fixture());assert.match(h.get('verdict').innerHTML,/<h2>PASS<\/h2>/);
  assert.match(h.get('acceptance').innerHTML,/PENDING · criterion/);assert.doesNotMatch(h.get('safety').innerHTML,/ALLOWED/);
});
test('contradictory and non-boolean required evidence cannot render PASS',()=>{
  for(const value of [false,'true','false',undefined]){
    const h=harness();const d=fixture();d.decisive_experiment.verdict.criteria.memory_use=value;
    assert.throws(()=>h.call('render',d));assert.doesNotMatch(h.get('verdict').innerHTML,/<h2>PASS<\/h2>/);
  }
  const h=harness();const d=fixture();d.decisive_experiment.verdict.passed='false';assert.throws(()=>h.call('render',d));
});
test('missing, string-valued or positive safety flags cannot present permission',()=>{
  for(const value of [true,'false',undefined]){
    const h=harness();const d=fixture();d.safety.actuation_allowed=value;
    assert.throws(()=>h.call('render',d));assert.doesNotMatch(h.get('meta').innerHTML,/ALLOWED/);
  }
  const h=harness();const d=fixture();d.cognition.metacognition.should_act=true;assert.throws(()=>h.call('render',d));
});
test('counterfactual probe requires explicit non-persistence and boolean decisions',()=>{
  const valid={evaluated:true,persisted:false,production_mutation:false,decision:{wake:false,change:{meaningful:false,novelty:.1},routes:[],scope:[]}};
  const h=harness();h.call('renderEvidenceResult',valid);assert.match(h.get('evidenceResult').innerHTML,/STORE · EVIDENCE EVALUATED/);
  for(const wrong of [{persisted:true},{production_mutation:'false'},{evaluated:'true'},{decision:{...valid.decision,wake:'false'}}]){
    const x=harness();assert.throws(()=>x.call('renderEvidenceResult',{...valid,...wrong}));assert.equal(x.get('evidenceResult').innerHTML,'');
  }
});
