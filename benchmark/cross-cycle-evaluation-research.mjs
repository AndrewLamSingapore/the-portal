// Research-only synthetic development evaluation. No production execution.
import {planMemoryFixture} from './memory-planning-research.mjs';
import {createFixtureMemory,fixtureAdapter} from './persistent-memory-research.mjs';
export function scenarios(){
 // All outcomes are authored synthetic evaluator labels, never passed to the planner.
 const base={budget:3,history:"matching",t1:"failed",t2:"usable",cost1:1,cost2:2};
 const cases=[
  ["persistent-failure",{}],
  ["persistent-failure-costly-alternative",{cost2:3}],
  ["resolved-failure-replication",{t1:"usable",t2:"usable"}],
  ["resolved-failure-alternative-fails",{t1:"usable",t2:"failed"}],
  ["both-tests-fail",{t2:"failed"}],
  ["no-history",{history:"none"}],
  ["wrong-scope",{history:"wrong-scope"}],
  ["stale-generation",{history:"stale"}],
  ["revoked-receipt",{history:"revoked"}],
  ["changed-source",{history:"changed"}],
  ["future-admission",{history:"future"}],
  ["budget-only-flagged-test",{budget:1}],
  ["no-discriminating-alternative",{samePrediction:true}],
  ["no-budget",{budget:0}]
 ];
 return cases.map(([id,changes])=>({id,...base,...changes}));
}
function runPaired({planMemoryFixture,createFixtureMemory,fixtureAdapter},suite){
 const rows=[];
 for(const c of suite){
  const task={scope:"fixture-"+c.id,revision:1,sourceRevision:"v1",cutoff:5,budget:c.budget,tests:[{id:"T1",allowed:true,performed:false,cost:c.cost1,predictions:["rise","fall"]},{id:"T2",allowed:true,performed:false,cost:c.cost2,predictions:c.samePrediction?["rise","rise"]:["rise","fall"]}]};
  const r={receiptId:"R1",scope:c.history==="wrong-scope"?"other":task.scope,revision:c.history==="stale"?0:1,sourceRevision:"v1",testId:"T1",kind:"documented_test_failure",availableAt:1,reviewedAt:2,rawRef:"synthetic:raw-1",reviewerRef:"synthetic:reviewer-1"};
  const registry=new Map([["R1",{active:true,sourceCurrent:true,record:r}]]);
  let clock=c.history==="future"?6:3;
  const adapter=fixtureAdapter();const open=a=>createFixtureMemory({...a,lookupReceipt:id=>registry.get(id),now:()=>clock});
  if(c.history!=="none"&&open(adapter).append({requestId:"Q1",receiptId:"R1",expectedRevision:0}).kind!=="committed")throw Error("fixture admission failed");
  const recovered=fixtureAdapter(JSON.parse(JSON.stringify(adapter.load())));
  if(c.history==="revoked")registry.get("R1").active=false;
  if(c.history==="changed")registry.get("R1").sourceCurrent=false;
  clock=7;
  const read=open(recovered).read({scope:task.scope,revision:task.revision,sourceRevision:task.sourceRevision,cutoff:task.cutoff});
  if(read.kind!=="synthetic_memory")throw Error("fixture read failed");
  const outcomes={T1:c.t1,T2:c.t2};
  const evaluate=records=>{
   const p=planMemoryFixture(task,records);
   if(p.kind!=="synthetic_plan"||p.mutation!==false||p.scientificVerdict!==null)throw Error("unsafe plan");
   const chosen=task.tests.find(t=>t.id===p.next);
   // One-step simulated policy: inspection pauses execution; no automatic bypass.
   const executed=!!chosen&&!p.requiresInspection;
   return {next:p.next,inspection:p.requiresInspection,executed,usable:executed&&outcomes[p.next]==="usable",failed:executed&&outcomes[p.next]==="failed",cost:executed?chosen.cost:0,verdict:p.scientificVerdict};
  };
  const C=evaluate([]),D=evaluate(read.records);
  rows.push({id:c.id,recalled:read.records.length,C,D,benefit:!C.usable&&D.usable,harm:C.usable&&!D.usable,changed:C.next!==D.next||C.inspection!==D.inspection,extraCost:D.cost-C.cost});
 }
 const agg=arm=>({usable:rows.filter(x=>x[arm].usable).length,failed:rows.filter(x=>x[arm].failed).length,inspection:rows.filter(x=>x[arm].inspection).length,executed:rows.filter(x=>x[arm].executed).length,cost:rows.reduce((n,x)=>n+x[arm].cost,0)});
 return {mode:"authored_synthetic_development",n:rows.length,C:agg("C"),D:agg("D"),benefits:rows.filter(x=>x.benefit).length,harms:rows.filter(x=>x.harm).length,changed:rows.filter(x=>x.changed).length,rows};
}
export function evaluateCrossCycleFixture(){return runPaired({planMemoryFixture,createFixtureMemory,fixtureAdapter},scenarios())}
